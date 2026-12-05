import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
  linkWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut,
  User,
  UserCredential,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Preserve the provisioned Firestore database ID even if OAuth config regeneration omits firestoreDatabaseId
const PROVISIONED_FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-photoselectpro-9e0d1fb7-1835-4a6e-b4ec-af60c8abd66f';

export const db = getFirestore(app, PROVISIONED_FIRESTORE_DATABASE_ID);

export const REQUIRED_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

export const GOOGLE_DRIVE_SCOPES = [
  'openid',
  'email',
  'profile',
  REQUIRED_DRIVE_SCOPE,
] as const;

export type DriveAuthErrorCode =
  | 'DRIVE_INSUFFICIENT_SCOPE'
  | 'DRIVE_TOKEN_EXPIRED'
  | 'DRIVE_POPUP_CLOSED'
  | 'DRIVE_ACCOUNT_MISMATCH'
  | 'DRIVE_API_DISABLED'
  | 'DRIVE_AUTH_FAILED';

export class DriveAuthError extends Error {
  code: DriveAuthErrorCode;
  grantedScopes?: string[];

  constructor(code: DriveAuthErrorCode, message: string, grantedScopes?: string[]) {
    super(message);
    this.name = 'DriveAuthError';
    this.code = code;
    this.grantedScopes = grantedScopes;
  }
}

export interface VerifiedDriveSession {
  email: string | null;
  grantedScopes: string[];
  expiresAt: number;
  ownerUid: string;
}

// Volatile in-memory Google Drive OAuth session (never persisted to localStorage, sessionStorage, cookies, or Firestore)
let cachedDriveAccessToken: string | null = null;
let cachedDriveSession: VerifiedDriveSession | null = null;
let isSigningIn = false;

function createGoogleProvider(options: {
  includeDriveScope: boolean;
  forceConsent?: boolean;
  loginHint?: string | null;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  if (options.includeDriveScope) {
    GOOGLE_DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
  } else {
    provider.addScope('openid');
    provider.addScope('email');
    provider.addScope('profile');
  }

  const customParams: Record<string, string> = {};
  if (options.forceConsent) {
    customParams.prompt = options.loginHint ? 'consent' : 'consent select_account';
  } else {
    customParams.prompt = 'select_account';
  }
  if (options.loginHint) {
    customParams.login_hint = options.loginHint;
  }
  provider.setCustomParameters(customParams);
  return provider;
}

export function getDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken || !cachedDriveSession) return null;
  // Strictly isolate Drive tokens to the currently authenticated photographer UID
  const activeUid = auth.currentUser?.uid;
  if (!activeUid || cachedDriveSession.ownerUid !== activeUid) {
    clearDriveAccessToken();
    return null;
  }
  if (Date.now() >= cachedDriveSession.expiresAt) {
    clearDriveAccessToken();
    return null;
  }
  return cachedDriveAccessToken;
}

export function getVerifiedDriveSession(): VerifiedDriveSession | null {
  if (!getDriveAccessToken()) return null;
  return cachedDriveSession;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveSession = null;
}

export async function revokeDriveAccessToken(): Promise<void> {
  const tokenToRevoke = cachedDriveAccessToken;
  clearDriveAccessToken();
  if (!tokenToRevoke) return;
  try {
    await fetch('/api/drive/revoke', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenToRevoke}` },
    });
  } catch {
    // Best-effort revocation; local in-memory state is already cleared
  }
}

export interface ScopeVerificationResult {
  valid: boolean;
  hasDriveScope: boolean;
  grantedScopes: string[];
  email: string | null;
  expiresIn: number;
  error?: string;
}

export async function verifyDriveTokenScopes(
  accessToken: string
): Promise<ScopeVerificationResult> {
  const res = await fetch('/api/drive/verify-scopes', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ScopeVerificationResult>;
  return {
    valid: Boolean(res.ok && data.valid),
    hasDriveScope: Boolean(data.hasDriveScope),
    grantedScopes: Array.isArray(data.grantedScopes) ? data.grantedScopes : [],
    email: typeof data.email === 'string' ? data.email : null,
    expiresIn: typeof data.expiresIn === 'number' ? data.expiresIn : 0,
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}

export function isSigningInNow(): boolean {
  return isSigningIn;
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user || (cachedDriveSession && cachedDriveSession.ownerUid !== user.uid)) {
      clearDriveAccessToken();
    }
    callback(user);
  });
}

function storeVerifiedToken(
  uid: string,
  accessToken: string,
  verification: ScopeVerificationResult,
  fallbackEmail: string | null
): VerifiedDriveSession {
  const safeTtlSec = Math.max(60, Math.min(verification.expiresIn || 3000, 3500) - 90);
  const session: VerifiedDriveSession = {
    ownerUid: uid,
    email: verification.email || fallbackEmail,
    grantedScopes: verification.grantedScopes,
    expiresAt: Date.now() + safeTtlSec * 1000,
  };
  cachedDriveAccessToken = accessToken;
  cachedDriveSession = session;
  return session;
}

function mapPopupAuthError(err: unknown, currentEmail?: string | null): DriveAuthError {
  if (err instanceof DriveAuthError) return err;
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : 'Google authorization failed.';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new DriveAuthError(
      'DRIVE_POPUP_CLOSED',
      'Google authorization window was closed before granting access. Please try again.'
    );
  }
  if (code === 'auth/popup-blocked') {
    return new DriveAuthError(
      'DRIVE_AUTH_FAILED',
      'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.'
    );
  }
  if (code === 'auth/user-mismatch') {
    return new DriveAuthError(
      'DRIVE_ACCOUNT_MISMATCH',
      currentEmail
        ? `Please select your signed-in Google account (${currentEmail}) so photographer accounts remain isolated.`
        : 'Selected Google account does not match your signed-in photographer account.'
    );
  }
  if (code === 'auth/credential-already-in-use') {
    return new DriveAuthError(
      'DRIVE_ACCOUNT_MISMATCH',
      'That Google account is already linked to another PhotoSelect Pro photographer account. Sign in directly with that Google account instead.'
    );
  }
  return new DriveAuthError('DRIVE_AUTH_FAILED', msg);
}

export async function signInWithGoogle(requestDriveScope = true): Promise<{
  user: User;
  driveAccessToken: string | null;
  driveScopeGranted: boolean;
  grantedScopes: string[];
}> {
  isSigningIn = true;
  clearDriveAccessToken();
  try {
    const provider = createGoogleProvider({
      includeDriveScope: requestDriveScope,
      forceConsent: requestDriveScope,
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);

    if (requestDriveScope && credential?.accessToken) {
      const verification = await verifyDriveTokenScopes(credential.accessToken);
      if (verification.valid && verification.hasDriveScope) {
        storeVerifiedToken(
          result.user.uid,
          credential.accessToken,
          verification,
          result.user.email
        );
        return {
          user: result.user,
          driveAccessToken: credential.accessToken,
          driveScopeGranted: true,
          grantedScopes: verification.grantedScopes,
        };
      }
      // Do not cache an access token that lacks drive.readonly
      clearDriveAccessToken();
      return {
        user: result.user,
        driveAccessToken: null,
        driveScopeGranted: false,
        grantedScopes: verification.grantedScopes,
      };
    }

    return {
      user: result.user,
      driveAccessToken: null,
      driveScopeGranted: false,
      grantedScopes: [],
    };
  } catch (err: unknown) {
    throw mapPopupAuthError(err);
  } finally {
    isSigningIn = false;
  }
}

export async function authorizeGoogleDrive(options?: {
  forceReconnect?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
  email: string | null;
  grantedScopes: string[];
}> {
  isSigningIn = true;
  const currentUser = auth.currentUser;

  // Always clear stale token state (and revoke old token if reconnecting) before requesting fresh consent
  if (options?.forceReconnect || cachedDriveAccessToken) {
    await revokeDriveAccessToken();
  } else {
    clearDriveAccessToken();
  }

  try {
    let result: UserCredential;

    if (currentUser) {
      const hasGoogleProvider = currentUser.providerData.some(
        (p) => p.providerId === 'google.com'
      );
      const googleProviderEmail =
        currentUser.providerData.find((p) => p.providerId === 'google.com')?.email ||
        currentUser.email;

      if (hasGoogleProvider) {
        // Re-authenticate the exact signed-in photographer with forced consent so accounts stay isolated
        const provider = createGoogleProvider({
          includeDriveScope: true,
          forceConsent: true,
          loginHint: googleProviderEmail,
        });
        result = await reauthenticateWithPopup(currentUser, provider);
      } else {
        // Email/password photographer linking their own Google Drive account to their existing UID
        const provider = createGoogleProvider({
          includeDriveScope: true,
          forceConsent: true,
        });
        try {
          result = await linkWithPopup(currentUser, provider);
        } catch (linkErr: unknown) {
          const linkCode = (linkErr as { code?: string })?.code;
          if (linkCode === 'auth/provider-already-linked') {
            result = await reauthenticateWithPopup(currentUser, provider);
          } else {
            throw linkErr;
          }
        }
      }
    } else {
      const provider = createGoogleProvider({
        includeDriveScope: true,
        forceConsent: true,
      });
      result = await signInWithPopup(auth, provider);
    }

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new DriveAuthError(
        'DRIVE_AUTH_FAILED',
        'Google authorization completed without returning a Drive access token. Please try reconnecting.'
      );
    }

    // Verify granted scopes before caching or issuing any Google Drive API requests
    const verification = await verifyDriveTokenScopes(credential.accessToken);
    if (!verification.valid) {
      clearDriveAccessToken();
      throw new DriveAuthError(
        'DRIVE_TOKEN_EXPIRED',
        verification.error || 'The Google access token could not be verified. Please reconnect Google Drive.'
      );
    }

    if (!verification.hasDriveScope) {
      clearDriveAccessToken();
      throw new DriveAuthError(
        'DRIVE_INSUFFICIENT_SCOPE',
        'Google Drive read permission was not granted. Please click "Reconnect Google Drive" and make sure the checkbox for "See and download all your Google Drive files" is checked on the Google consent screen.',
        verification.grantedScopes
      );
    }

    const session = storeVerifiedToken(
      result.user.uid,
      credential.accessToken,
      verification,
      result.user.email
    );

    return {
      user: result.user,
      accessToken: credential.accessToken,
      email: session.email,
      grantedScopes: session.grantedScopes,
    };
  } catch (err: unknown) {
    clearDriveAccessToken();
    throw mapPopupAuthError(err, currentUser?.email);
  } finally {
    isSigningIn = false;
  }
}

export async function signInEmailPassword(email: string, password: string) {
  clearDriveAccessToken();
  return signInWithEmailAndPassword(auth, email, password);
}

export async function registerEmailPassword(email: string, password: string) {
  clearDriveAccessToken();
  return createUserWithEmailAndPassword(auth, email, password);
}

export async function requestPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function logoutPhotographer() {
  await revokeDriveAccessToken();
  await signOut(auth);
}

// Startup Firestore connectivity check (per firebase-integration-rpc guidelines)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connectivity check failed: client is offline. Verify Firebase configuration.');
    }
  }
}
testConnection();

// Structured Firestore Error Handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
