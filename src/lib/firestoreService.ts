import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ActivityLog,
  ClientRecord,
  DriveApiFile,
  DriveConnection,
  DriveFolderRecord,
  Gallery,
  GalleryPhoto,
  GENERATED_ASSETS,
  NotificationItem,
  PhotographerProfile,
  PhotoState,
  Project,
  SelectionSubmission,
} from '../types';
import { cacheDrivePreviewOnServer } from './drive';

// Cryptographic random token generator (alphanumeric + underscore/hyphen, matches Firestore rules regex)
export function generateSecureId(length = 24): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export async function hashPasswordSha256(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function clampStr(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.trim().slice(0, max);
}

// -----------------------------------------------------------------------------
// 1. Photographer Profile
// -----------------------------------------------------------------------------
export async function getPhotographerProfile(uid: string): Promise<PhotographerProfile | null> {
  const path = `photographers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'photographers', uid));
    if (!snap.exists()) return null;
    return snap.data() as PhotographerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInitialProfile(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<PhotographerProfile> {
  const path = `photographers/${params.uid}`;
  try {
    const payload = {
      uid: params.uid,
      photographerName: clampStr(params.displayName || params.email.split('@')[0], 120) || 'Studio Photographer',
      studioName: clampStr(params.displayName ? `${params.displayName} Studio` : 'Atelier Photography', 140),
      profilePictureUrl: clampStr(params.photoURL || GENERATED_ASSETS.photographerAvatar, 1000),
      studioLogoUrl: '',
      email: clampStr(params.email, 200),
      phone: '',
      whatsapp: '',
      studioAddress: '',
      website: '',
      instagramUrl: '',
      businessDescription: '',
      planTier: 'professional' as const,
      themePreference: 'dark' as const,
      emailNotifications: true,
      onboardingCompleted: false,
      sessionEpoch: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'photographers', params.uid), payload);
    const created = await getDoc(doc(db, 'photographers', params.uid));
    return created.data() as PhotographerProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePhotographerProfile(
  uid: string,
  updates: Partial<Omit<PhotographerProfile, 'uid' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `photographers/${uid}`;
  try {
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.photographerName !== undefined)
      sanitized.photographerName = clampStr(updates.photographerName, 120) || 'Photographer';
    if (updates.studioName !== undefined)
      sanitized.studioName = clampStr(updates.studioName, 140) || 'Photography Studio';
    if (updates.profilePictureUrl !== undefined)
      sanitized.profilePictureUrl = clampStr(updates.profilePictureUrl, 1000);
    if (updates.studioLogoUrl !== undefined)
      sanitized.studioLogoUrl = clampStr(updates.studioLogoUrl, 1000);
    if (updates.email !== undefined) sanitized.email = clampStr(updates.email, 200);
    if (updates.phone !== undefined) sanitized.phone = clampStr(updates.phone, 40);
    if (updates.whatsapp !== undefined) sanitized.whatsapp = clampStr(updates.whatsapp, 40);
    if (updates.studioAddress !== undefined)
      sanitized.studioAddress = clampStr(updates.studioAddress, 300);
    if (updates.website !== undefined) sanitized.website = clampStr(updates.website, 300);
    if (updates.instagramUrl !== undefined)
      sanitized.instagramUrl = clampStr(updates.instagramUrl, 300);
    if (updates.businessDescription !== undefined)
      sanitized.businessDescription = clampStr(updates.businessDescription, 1200);
    if (updates.planTier !== undefined) sanitized.planTier = updates.planTier;
    if (updates.themePreference !== undefined) sanitized.themePreference = updates.themePreference;
    if (updates.emailNotifications !== undefined)
      sanitized.emailNotifications = Boolean(updates.emailNotifications);
    if (updates.onboardingCompleted !== undefined)
      sanitized.onboardingCompleted = Boolean(updates.onboardingCompleted);
    if (updates.sessionEpoch !== undefined) sanitized.sessionEpoch = updates.sessionEpoch;

    await updateDoc(doc(db, 'photographers', uid), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// 2. Drive Connection & Synced Folders
// -----------------------------------------------------------------------------
export async function getDriveConnection(uid: string): Promise<DriveConnection | null> {
  const path = `driveConnections/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'driveConnections', uid));
    return snap.exists() ? (snap.data() as DriveConnection) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDriveConnection(
  uid: string,
  data: {
    gmailAccount?: string;
    displayName?: string;
    status: 'connected' | 'disconnected';
    syncedFoldersCount?: number;
    importedPhotosCount?: number;
  }
): Promise<void> {
  const path = `driveConnections/${uid}`;
  try {
    await setDoc(
      doc(db, 'driveConnections', uid),
      {
        photographerId: uid,
        gmailAccount: clampStr(data.gmailAccount, 200),
        displayName: clampStr(data.displayName, 120),
        status: data.status,
        syncedFoldersCount: data.syncedFoldersCount ?? 0,
        importedPhotosCount: data.importedPhotosCount ?? 0,
        lastSyncedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listTrackedDriveFolders(uid: string): Promise<DriveFolderRecord[]> {
  const path = 'driveFolders';
  try {
    const q = query(
      collection(db, 'driveFolders'),
      where('photographerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DriveFolderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// -----------------------------------------------------------------------------
// 3. Clients Directory
// -----------------------------------------------------------------------------
export function subscribeClients(
  uid: string,
  onData: (clients: ClientRecord[]) => void
) {
  const path = 'clients';
  const q = query(collection(db, 'clients'), where('photographerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createClientRecord(
  uid: string,
  data: { name: string; email?: string; phone?: string; whatsapp?: string; notes?: string }
): Promise<string> {
  const id = generateSecureId(20);
  const path = `clients/${id}`;
  try {
    await setDoc(doc(db, 'clients', id), {
      photographerId: uid,
      name: clampStr(data.name, 120) || 'Client',
      email: clampStr(data.email, 200),
      phone: clampStr(data.phone, 40),
      whatsapp: clampStr(data.whatsapp || data.phone, 40),
      notes: clampStr(data.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClientRecord(
  clientId: string,
  data: { name?: string; email?: string; phone?: string; whatsapp?: string; notes?: string }
): Promise<void> {
  const path = `clients/${clientId}`;
  try {
    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (data.name !== undefined) updates.name = clampStr(data.name, 120) || 'Client';
    if (data.email !== undefined) updates.email = clampStr(data.email, 200);
    if (data.phone !== undefined) updates.phone = clampStr(data.phone, 40);
    if (data.whatsapp !== undefined) updates.whatsapp = clampStr(data.whatsapp, 40);
    if (data.notes !== undefined) updates.notes = clampStr(data.notes, 1000);
    await updateDoc(doc(db, 'clients', clientId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClientRecord(clientId: string): Promise<void> {
  const path = `clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// 4. Projects & Public Galleries
// -----------------------------------------------------------------------------
export function subscribeProjects(
  uid: string,
  onData: (projects: Project[]) => void
) {
  const path = 'projects';
  const q = query(collection(db, 'projects'), where('photographerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export interface CreateProjectInput {
  photographerId: string;
  profile: PhotographerProfile;
  name: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  category: string;
  eventDate?: string;
  description?: string;
  welcomeMessage?: string;
  selectionLimit: number;
  allowExtraSelections?: boolean;
  selectionDeadline?: string;
  galleryExpiryDate?: string;
  galleryPassword?: string;
  driveFolders?: { id: string; name: string }[];
  driveFiles?: DriveApiFile[];
  driveAccessToken?: string | null;
  useSampleShowcase?: boolean;
  onImportProgress?: (done: number, total: number) => void;
}

const SAMPLE_WEDDING_CATALOG = [
  {
    filename: 'PSP_WED_0001_Courtyard_Walk.jpg',
    url: GENERATED_ASSETS.heroWedding,
    width: 1920,
    height: 1080,
    fileSize: 4820400,
    folderName: '01_Editorial_Portraits',
  },
  {
    filename: 'PSP_WED_0002_Palace_Reception.jpg',
    url: GENERATED_ASSETS.weddingCeremony,
    width: 1600,
    height: 1200,
    fileSize: 5140200,
    folderName: '02_Evening_Ceremony',
  },
  {
    filename: 'PSP_WED_0003_Travertine_Arch_Portrait.jpg',
    url: GENERATED_ASSETS.preweddingPortrait,
    width: 1200,
    height: 1600,
    fileSize: 3960800,
    folderName: '01_Editorial_Portraits',
  },
  {
    filename: 'PSP_WED_0004_Heirloom_Details.jpg',
    url: GENERATED_ASSETS.bridalDetail,
    width: 1600,
    height: 1200,
    fileSize: 3420100,
    folderName: '03_Bridal_Details',
  },
  {
    filename: 'PSP_WED_0005_Golden_Hour_Cloister.jpg',
    url: GENERATED_ASSETS.heroWedding,
    width: 1920,
    height: 1080,
    fileSize: 4910500,
    folderName: '01_Editorial_Portraits',
  },
  {
    filename: 'PSP_WED_0006_Candlelit_Mandap.jpg',
    url: GENERATED_ASSETS.weddingCeremony,
    width: 1600,
    height: 1200,
    fileSize: 5280900,
    folderName: '02_Evening_Ceremony',
  },
  {
    filename: 'PSP_WED_0007_Monochrome_Arches.jpg',
    url: GENERATED_ASSETS.preweddingPortrait,
    width: 1200,
    height: 1600,
    fileSize: 4120300,
    folderName: '01_Editorial_Portraits',
  },
  {
    filename: 'PSP_WED_0008_Veil_and_Gold.jpg',
    url: GENERATED_ASSETS.bridalDetail,
    width: 1600,
    height: 1200,
    fileSize: 3580700,
    folderName: '03_Bridal_Details',
  },
];

export async function createProjectWithGallery(input: CreateProjectInput): Promise<{
  projectId: string;
  galleryToken: string;
}> {
  const projectId = generateSecureId(20);
  const galleryToken = generateSecureId(32);

  // Deduplicate incoming Drive files by ID
  const uniqueDriveFiles = new Map<string, DriveApiFile>();
  for (const f of input.driveFiles || []) {
    if (f.id && !uniqueDriveFiles.has(f.id)) {
      uniqueDriveFiles.set(f.id, f);
    }
  }
  const driveFilesList = Array.from(uniqueDriveFiles.values());

  const photosToCreate: Array<{
    photoId: string;
    driveFileId: string;
    filename: string;
    mimeType: string;
    thumbnailUrl: string;
    previewUrl: string;
    fileSize: number;
    width: number;
    height: number;
    modifiedTime: string;
    folderId: string;
    folderName: string;
    source: 'google_drive' | 'sample';
    sortOrder: number;
  }> = [];

  if (driveFilesList.length > 0) {
    let processed = 0;
    for (let i = 0; i < driveFilesList.length; i++) {
      const f = driveFilesList[i];
      const photoId = generateSecureId(20);
      let cachedUrl: string | null = null;
      if (input.driveAccessToken) {
        cachedUrl = await cacheDrivePreviewOnServer(input.driveAccessToken, {
          galleryToken,
          photoId,
          driveFileId: f.id,
          thumbnailLink: f.thumbnailLink,
        });
      }
      const resolvedUrl = cachedUrl || GENERATED_ASSETS.weddingCeremony;
      photosToCreate.push({
        photoId,
        driveFileId: f.id,
        filename: clampStr(f.name, 260) || `Photo_${i + 1}.jpg`,
        mimeType: clampStr(f.mimeType, 100) || 'image/jpeg',
        thumbnailUrl: resolvedUrl,
        previewUrl: resolvedUrl,
        fileSize: Number(f.size) || 0,
        width: f.imageMediaMetadata?.width || 1600,
        height: f.imageMediaMetadata?.height || 1200,
        modifiedTime: clampStr(f.modifiedTime, 64),
        folderId: clampStr(f.folderId, 200),
        folderName: clampStr(f.folderName, 200),
        source: 'google_drive',
        sortOrder: i + 1,
      });
      processed += 1;
      input.onImportProgress?.(processed, driveFilesList.length);
    }
  } else if (input.useSampleShowcase) {
    SAMPLE_WEDDING_CATALOG.forEach((item, i) => {
      photosToCreate.push({
        photoId: generateSecureId(20),
        driveFileId: '',
        filename: item.filename,
        mimeType: 'image/jpeg',
        thumbnailUrl: item.url,
        previewUrl: item.url,
        fileSize: item.fileSize,
        width: item.width,
        height: item.height,
        modifiedTime: new Date().toISOString(),
        folderId: '',
        folderName: item.folderName,
        source: 'sample',
        sortOrder: i + 1,
      });
    });
  }

  const totalPhotos = photosToCreate.length;
  const coverImageUrl = photosToCreate[0]?.previewUrl || GENERATED_ASSETS.heroWedding;
  const passwordRequired = Boolean(input.galleryPassword && input.galleryPassword.trim().length > 0);
  const passwordHash = passwordRequired ? await hashPasswordSha256(input.galleryPassword!) : '';

  const folderIds = (input.driveFolders || []).map((f) => f.id).slice(0, 30);
  const folderNames = (input.driveFolders || []).map((f) => clampStr(f.name, 200)).slice(0, 30);

  // Optional client record creation
  let clientId = '';
  if (input.clientName.trim()) {
    clientId = await createClientRecord(input.photographerId, {
      name: input.clientName,
      email: input.clientEmail,
      phone: input.clientPhone,
      whatsapp: input.clientPhone,
      notes: `Client for ${input.name}`,
    });
  }

  const defaultWelcome =
    input.welcomeMessage?.trim() ||
    `Welcome ${input.clientName}. Your curated ${input.category.toLowerCase()} gallery is ready. Tap the heart icon on your favorite photographs and submit when finished.`;

  const batch = writeBatch(db);

  // 1. Private Project doc
  batch.set(doc(db, 'projects', projectId), {
    photographerId: input.photographerId,
    name: clampStr(input.name, 160),
    clientId,
    clientName: clampStr(input.clientName, 120),
    clientEmail: clampStr(input.clientEmail, 200),
    clientPhone: clampStr(input.clientPhone, 40),
    category: clampStr(input.category, 60),
    eventDate: clampStr(input.eventDate, 40),
    description: clampStr(input.description, 1500),
    welcomeMessage: clampStr(defaultWelcome, 800),
    driveFolderIds: folderIds,
    driveFolderNames: folderNames,
    galleryToken,
    coverImageUrl: clampStr(coverImageUrl, 1000),
    totalPhotos,
    selectedCount: 0,
    rejectedCount: 0,
    pendingCount: totalPhotos,
    selectionLimit: Math.max(1, Math.min(100000, Math.floor(input.selectionLimit || 50))),
    allowExtraSelections: Boolean(input.allowExtraSelections),
    selectionDeadline: clampStr(input.selectionDeadline, 40),
    galleryExpiryDate: clampStr(input.galleryExpiryDate, 40),
    passwordRequired,
    galleryEnabled: true,
    isLocked: false,
    status: 'active',
    submittedAt: '',
    lastActivityAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2. Public Token-Addressed Gallery doc (NO client PII!)
  batch.set(doc(db, 'galleries', galleryToken), {
    galleryToken,
    projectId,
    photographerId: input.photographerId,
    studioName: clampStr(input.profile.studioName, 140),
    studioLogoUrl: clampStr(input.profile.studioLogoUrl, 1000),
    studioWebsite: clampStr(input.profile.website, 300),
    studioInstagram: clampStr(input.profile.instagramUrl, 300),
    projectName: clampStr(input.name, 160),
    clientName: clampStr(input.clientName, 120),
    category: clampStr(input.category, 60),
    eventDate: clampStr(input.eventDate, 40),
    welcomeMessage: clampStr(defaultWelcome, 800),
    coverImageUrl: clampStr(coverImageUrl, 1000),
    totalPhotos,
    selectedCount: 0,
    rejectedCount: 0,
    pendingCount: totalPhotos,
    selectionLimit: Math.max(1, Math.min(100000, Math.floor(input.selectionLimit || 50))),
    allowExtraSelections: Boolean(input.allowExtraSelections),
    selectionDeadline: clampStr(input.selectionDeadline, 40),
    galleryExpiryDate: clampStr(input.galleryExpiryDate, 40),
    passwordRequired,
    passwordHash,
    isEnabled: true,
    isLocked: false,
    status: 'active',
    submittedAt: '',
    lastActivityAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Tracked Google Drive folders
  for (const folder of input.driveFolders || []) {
    const folderDocId = generateSecureId(20);
    const folderPhotosCount = photosToCreate.filter((p) => p.folderId === folder.id).length;
    batch.set(doc(db, 'driveFolders', folderDocId), {
      photographerId: input.photographerId,
      driveFolderId: clampStr(folder.id, 200),
      folderName: clampStr(folder.name, 200),
      projectId,
      projectName: clampStr(input.name, 200),
      photoCount: folderPhotosCount,
      lastSyncedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}`);
  }

  // 3. Batch-write photos in chunks of 400 (parent gallery now exists for Master Gate rule!)
  const CHUNK_SIZE = 400;
  for (let start = 0; start < photosToCreate.length; start += CHUNK_SIZE) {
    const chunk = photosToCreate.slice(start, start + CHUNK_SIZE);
    const photoBatch = writeBatch(db);
    for (const p of chunk) {
      photoBatch.set(doc(db, 'galleries', galleryToken, 'photos', p.photoId), {
        galleryToken,
        projectId,
        photographerId: input.photographerId,
        driveFileId: p.driveFileId,
        filename: p.filename,
        mimeType: p.mimeType,
        thumbnailUrl: p.thumbnailUrl,
        previewUrl: p.previewUrl,
        fileSize: p.fileSize,
        width: p.width,
        height: p.height,
        modifiedTime: p.modifiedTime,
        folderId: p.folderId,
        folderName: p.folderName,
        source: p.source,
        state: 'pending',
        sortOrder: p.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await photoBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `galleries/${galleryToken}/photos`);
    }
  }

  // 4. Log project creation activity
  await logGalleryActivity({
    galleryToken,
    projectId,
    photographerId: input.photographerId,
    actor: 'photographer',
    type: 'project_created',
    message: `Created project "${input.name}" with ${totalPhotos} photographs.`,
  });

  return { projectId, galleryToken };
}

// Synchronize new/modified Google Drive images into an existing project without duplicates
export async function syncDriveFilesToProject(params: {
  project: Project;
  gallery: Gallery;
  driveFiles: DriveApiFile[];
  folders: { id: string; name: string }[];
  driveAccessToken: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ added: number; skippedDuplicates: number }> {
  const { project, gallery, driveFiles, folders, driveAccessToken, onProgress } = params;

  // Fetch existing photos to detect duplicates by driveFileId
  const existingPhotos = await fetchGalleryPhotos(project.galleryToken);
  const existingDriveIds = new Set(existingPhotos.map((p) => p.driveFileId).filter(Boolean));
  const newFiles = driveFiles.filter((f) => f.id && !existingDriveIds.has(f.id));
  const skippedDuplicates = driveFiles.length - newFiles.length;

  if (newFiles.length === 0) {
    return { added: 0, skippedDuplicates };
  }

  let sortCursor = existingPhotos.length;
  const toInsert: Array<{ photoId: string; payload: Record<string, unknown> }> = [];
  let processed = 0;

  for (const f of newFiles) {
    sortCursor += 1;
    const photoId = generateSecureId(20);
    const cachedUrl =
      (await cacheDrivePreviewOnServer(driveAccessToken, {
        galleryToken: project.galleryToken,
        photoId,
        driveFileId: f.id,
        thumbnailLink: f.thumbnailLink,
      })) || GENERATED_ASSETS.weddingCeremony;

    toInsert.push({
      photoId,
      payload: {
        galleryToken: project.galleryToken,
        projectId: project.id,
        photographerId: project.photographerId,
        driveFileId: f.id,
        filename: clampStr(f.name, 260) || `Photo_${sortCursor}.jpg`,
        mimeType: clampStr(f.mimeType, 100) || 'image/jpeg',
        thumbnailUrl: cachedUrl,
        previewUrl: cachedUrl,
        fileSize: Number(f.size) || 0,
        width: f.imageMediaMetadata?.width || 1600,
        height: f.imageMediaMetadata?.height || 1200,
        modifiedTime: clampStr(f.modifiedTime, 64),
        folderId: clampStr(f.folderId, 200),
        folderName: clampStr(f.folderName, 200),
        source: 'google_drive',
        state: 'pending',
        sortOrder: sortCursor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
    processed += 1;
    onProgress?.(processed, newFiles.length);
  }

  for (let start = 0; start < toInsert.length; start += 400) {
    const chunk = toInsert.slice(start, start + 400);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, 'galleries', project.galleryToken, 'photos', item.photoId), item.payload);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `galleries/${project.galleryToken}/photos`);
    }
  }

  const newTotal = gallery.totalPhotos + toInsert.length;
  const newPending = gallery.pendingCount + toInsert.length;
  const mergedFolderIds = Array.from(
    new Set([...(project.driveFolderIds || []), ...folders.map((f) => f.id)])
  ).slice(0, 30);
  const mergedFolderNames = Array.from(
    new Set([...(project.driveFolderNames || []), ...folders.map((f) => clampStr(f.name, 200))])
  ).slice(0, 30);

  const metaBatch = writeBatch(db);
  metaBatch.update(doc(db, 'projects', project.id), {
    totalPhotos: newTotal,
    pendingCount: newPending,
    driveFolderIds: mergedFolderIds,
    driveFolderNames: mergedFolderNames,
    coverImageUrl:
      existingPhotos.length === 0 && toInsert[0]
        ? String(toInsert[0].payload.previewUrl)
        : project.coverImageUrl,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  metaBatch.update(doc(db, 'galleries', project.galleryToken), {
    totalPhotos: newTotal,
    pendingCount: newPending,
    coverImageUrl:
      existingPhotos.length === 0 && toInsert[0]
        ? String(toInsert[0].payload.previewUrl)
        : gallery.coverImageUrl,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await metaBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
  }

  await logGalleryActivity({
    galleryToken: project.galleryToken,
    projectId: project.id,
    photographerId: project.photographerId,
    actor: 'photographer',
    type: 'drive_synced',
    message: `Synchronized ${toInsert.length} new photographs from Google Drive (${skippedDuplicates} duplicates skipped).`,
  });

  return { added: toInsert.length, skippedDuplicates };
}

// -----------------------------------------------------------------------------
// 5. Public Gallery Reads & Real-Time Subscriptions
// -----------------------------------------------------------------------------
export async function getGalleryByToken(galleryToken: string): Promise<Gallery | null> {
  const path = `galleries/${galleryToken}`;
  try {
    const snap = await getDoc(doc(db, 'galleries', galleryToken));
    return snap.exists() ? (snap.data() as Gallery) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeGallery(
  galleryToken: string,
  onData: (gallery: Gallery | null) => void,
  onError?: (err: Error) => void
) {
  const path = `galleries/${galleryToken}`;
  return onSnapshot(
    doc(db, 'galleries', galleryToken),
    (snap) => {
      onData(snap.exists() ? (snap.data() as Gallery) : null);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

export async function fetchGalleryPhotos(galleryToken: string): Promise<GalleryPhoto[]> {
  const path = `galleries/${galleryToken}/photos`;
  try {
    const q = query(
      collection(db, 'galleries', galleryToken, 'photos'),
      orderBy('sortOrder', 'asc'),
      limit(1000)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryPhoto, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGalleryPhotos(
  galleryToken: string,
  onData: (photos: GalleryPhoto[]) => void,
  onError?: (err: Error) => void
) {
  const path = `galleries/${galleryToken}/photos`;
  const q = query(
    collection(db, 'galleries', galleryToken, 'photos'),
    orderBy('sortOrder', 'asc'),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snap) => {
      const photos = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryPhoto, 'id'>) }));
      onData(photos);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

// -----------------------------------------------------------------------------
// 6. Client & Photographer Photo Selection Mutations
// -----------------------------------------------------------------------------
export async function setPhotoSelectionState(params: {
  gallery: Gallery;
  photo: GalleryPhoto;
  nextState: PhotoState;
  allPhotos: GalleryPhoto[];
  actor: 'client' | 'photographer';
}): Promise<{ selectedCount: number; rejectedCount: number; pendingCount: number }> {
  const { gallery, photo, nextState, allPhotos, actor } = params;
  if (photo.state === nextState) {
    return {
      selectedCount: gallery.selectedCount,
      rejectedCount: gallery.rejectedCount,
      pendingCount: gallery.pendingCount,
    };
  }

  let selectedCount = 0;
  let rejectedCount = 0;
  let pendingCount = 0;

  for (const p of allPhotos) {
    const effective = p.id === photo.id ? nextState : p.state;
    if (effective === 'selected') selectedCount += 1;
    else if (effective === 'rejected') rejectedCount += 1;
    else pendingCount += 1;
  }

  if (
    actor === 'client' &&
    nextState === 'selected' &&
    !gallery.allowExtraSelections &&
    selectedCount > gallery.selectionLimit
  ) {
    throw new Error(
      `You have reached your maximum selection limit of ${gallery.selectionLimit} photographs.`
    );
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'galleries', gallery.galleryToken, 'photos', photo.id), {
    state: nextState,
    stateUpdatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'galleries', gallery.galleryToken), {
    selectedCount,
    rejectedCount,
    pendingCount,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (actor === 'photographer') {
    batch.update(doc(db, 'projects', gallery.projectId), {
      selectedCount,
      rejectedCount,
      pendingCount,
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `galleries/${gallery.galleryToken}/photos/${photo.id}`);
  }

  // Log activity (non-blocking best-effort)
  const actType =
    nextState === 'selected'
      ? 'photo_selected'
      : nextState === 'rejected'
        ? 'photo_rejected'
        : 'photo_reset';
  const actorLabel = actor === 'client' ? gallery.clientName : 'Photographer';
  logGalleryActivity({
    galleryToken: gallery.galleryToken,
    projectId: gallery.projectId,
    photographerId: gallery.photographerId,
    actor,
    type: actType,
    photoFilename: photo.filename,
    message: `${actorLabel} marked ${photo.filename} as ${nextState}.`,
  }).catch(() => {});

  // Notify photographer on milestone events from client
  if (actor === 'client') {
    const prevSelected = gallery.selectedCount;
    if (prevSelected === 0 && nextState === 'selected') {
      createNotification({
        photographerId: gallery.photographerId,
        projectId: gallery.projectId,
        galleryToken: gallery.galleryToken,
        projectName: gallery.projectName,
        clientName: gallery.clientName,
        type: 'selection_started',
        title: `${gallery.clientName} started selecting`,
        message: `${gallery.clientName} began selecting photographs in ${gallery.projectName}.`,
      }).catch(() => {});
    } else if (selectedCount === gallery.selectionLimit && nextState === 'selected') {
      createNotification({
        photographerId: gallery.photographerId,
        projectId: gallery.projectId,
        galleryToken: gallery.galleryToken,
        projectName: gallery.projectName,
        clientName: gallery.clientName,
        type: 'selection_completed',
        title: `Selection target reached`,
        message: `${gallery.clientName} reached ${selectedCount}/${gallery.selectionLimit} selected photos in ${gallery.projectName}.`,
      }).catch(() => {});
    }
  }

  return { selectedCount, rejectedCount, pendingCount };
}

export async function submitFinalClientSelection(params: {
  gallery: Gallery;
  photos: GalleryPhoto[];
  note?: string;
}): Promise<string> {
  const { gallery, photos, note } = params;
  const selectedPhotos = photos.filter((p) => p.state === 'selected');
  const rejectedPhotos = photos.filter((p) => p.state === 'rejected');
  const pendingPhotos = photos.filter((p) => p.state === 'pending');

  if (!gallery.allowExtraSelections && selectedPhotos.length > gallery.selectionLimit) {
    throw new Error(
      `Selection exceeds the allowed limit of ${gallery.selectionLimit} photographs.`
    );
  }

  const submissionId = generateSecureId(20);
  const submittedIso = new Date().toISOString();

  const batch = writeBatch(db);

  // 1. Immutable Submission Snapshot
  batch.set(doc(db, 'galleries', gallery.galleryToken, 'submissions', submissionId), {
    galleryToken: gallery.galleryToken,
    projectId: gallery.projectId,
    photographerId: gallery.photographerId,
    clientName: gallery.clientName,
    totalPhotos: photos.length,
    selectedCount: selectedPhotos.length,
    rejectedCount: rejectedPhotos.length,
    pendingCount: pendingPhotos.length,
    selectedPhotoIds: selectedPhotos.map((p) => p.id).slice(0, 500),
    selectedFilenames: selectedPhotos.map((p) => p.filename).slice(0, 500),
    selectedDriveFileIds: selectedPhotos
      .map((p) => p.driveFileId || '')
      .filter(Boolean)
      .slice(0, 500),
    note: clampStr(note, 1000),
    submittedAt: serverTimestamp(),
  });

  // 2. Lock gallery atomically
  batch.update(doc(db, 'galleries', gallery.galleryToken), {
    selectedCount: selectedPhotos.length,
    rejectedCount: rejectedPhotos.length,
    pendingCount: pendingPhotos.length,
    status: 'submitted',
    isLocked: true,
    submittedAt: submittedIso,
    lastActivityAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `galleries/${gallery.galleryToken}/submissions/${submissionId}`);
  }

  await logGalleryActivity({
    galleryToken: gallery.galleryToken,
    projectId: gallery.projectId,
    photographerId: gallery.photographerId,
    actor: 'client',
    type: 'selection_submitted',
    message: `${gallery.clientName} submitted final selections (${selectedPhotos.length} selected, ${rejectedPhotos.length} rejected).`,
  }).catch(() => {});

  await createNotification({
    photographerId: gallery.photographerId,
    projectId: gallery.projectId,
    galleryToken: gallery.galleryToken,
    projectName: gallery.projectName,
    clientName: gallery.clientName,
    type: 'selection_submitted',
    title: `Final selection submitted`,
    message: `${gallery.clientName} finalized ${selectedPhotos.length} of ${photos.length} photos for ${gallery.projectName}.`,
  }).catch(() => {});

  return submissionId;
}

// -----------------------------------------------------------------------------
// 7. Photographer Project & Gallery Management Controls
// -----------------------------------------------------------------------------
export async function updateProjectAndGallerySettings(
  project: Project,
  updates: {
    selectionLimit?: number;
    allowExtraSelections?: boolean;
    selectionDeadline?: string;
    galleryExpiryDate?: string;
    galleryEnabled?: boolean;
    isLocked?: boolean;
    status?: Project['status'];
    welcomeMessage?: string;
    newPassword?: string | null; // string sets password, null removes password, undefined leaves unchanged
  }
): Promise<void> {
  const batch = writeBatch(db);
  const projectPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const galleryPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.selectionLimit !== undefined) {
    const safeLimit = Math.max(1, Math.min(100000, Math.floor(updates.selectionLimit)));
    projectPatch.selectionLimit = safeLimit;
    galleryPatch.selectionLimit = safeLimit;
  }
  if (updates.allowExtraSelections !== undefined) {
    projectPatch.allowExtraSelections = updates.allowExtraSelections;
    galleryPatch.allowExtraSelections = updates.allowExtraSelections;
  }
  if (updates.selectionDeadline !== undefined) {
    projectPatch.selectionDeadline = clampStr(updates.selectionDeadline, 40);
    galleryPatch.selectionDeadline = clampStr(updates.selectionDeadline, 40);
  }
  if (updates.galleryExpiryDate !== undefined) {
    projectPatch.galleryExpiryDate = clampStr(updates.galleryExpiryDate, 40);
    galleryPatch.galleryExpiryDate = clampStr(updates.galleryExpiryDate, 40);
  }
  if (updates.galleryEnabled !== undefined) {
    projectPatch.galleryEnabled = updates.galleryEnabled;
    galleryPatch.isEnabled = updates.galleryEnabled;
  }
  if (updates.isLocked !== undefined) {
    projectPatch.isLocked = updates.isLocked;
    galleryPatch.isLocked = updates.isLocked;
  }
  if (updates.status !== undefined) {
    projectPatch.status = updates.status;
    galleryPatch.status =
      updates.status === 'submitted' || updates.status === 'completed'
        ? 'submitted'
        : updates.status === 'expired'
          ? 'expired'
          : 'active';
  }
  if (updates.welcomeMessage !== undefined) {
    projectPatch.welcomeMessage = clampStr(updates.welcomeMessage, 800);
    galleryPatch.welcomeMessage = clampStr(updates.welcomeMessage, 800);
  }
  if (updates.newPassword !== undefined) {
    if (updates.newPassword && updates.newPassword.trim().length > 0) {
      const hash = await hashPasswordSha256(updates.newPassword);
      projectPatch.passwordRequired = true;
      galleryPatch.passwordRequired = true;
      galleryPatch.passwordHash = hash;
    } else {
      projectPatch.passwordRequired = false;
      galleryPatch.passwordRequired = false;
      galleryPatch.passwordHash = '';
    }
  }

  batch.update(doc(db, 'projects', project.id), projectPatch);
  batch.update(doc(db, 'galleries', project.galleryToken), galleryPatch);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
  }

  if (updates.isLocked === false && updates.status === 'active') {
    await logGalleryActivity({
      galleryToken: project.galleryToken,
      projectId: project.id,
      photographerId: project.photographerId,
      actor: 'photographer',
      type: 'selection_reopened',
      message: `Photographer reopened client selection for ${project.name}.`,
    }).catch(() => {});
  }
}

export async function syncGalleryStatsToProject(projectId: string, gallery: Gallery): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      totalPhotos: gallery.totalPhotos,
      selectedCount: gallery.selectedCount,
      rejectedCount: gallery.rejectedCount,
      pendingCount: gallery.pendingCount,
      isLocked: gallery.isLocked,
      status: gallery.status === 'submitted' ? 'submitted' : gallery.status === 'expired' ? 'expired' : 'active',
      submittedAt: gallery.submittedAt || '',
      lastActivityAt: gallery.lastActivityAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal mirror sync
  }
}

export async function deleteProjectAndGallery(project: Project): Promise<void> {
  // Delete photos subcollection first
  const photos = await fetchGalleryPhotos(project.galleryToken);
  for (let start = 0; start < photos.length; start += 400) {
    const chunk = photos.slice(start, start + 400);
    const b = writeBatch(db);
    chunk.forEach((p) => b.delete(doc(db, 'galleries', project.galleryToken, 'photos', p.id)));
    await b.commit();
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'projects', project.id));
  batch.delete(doc(db, 'galleries', project.galleryToken));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${project.id}`);
  }
}

// -----------------------------------------------------------------------------
// 8. Submissions, Activities & Notifications
// -----------------------------------------------------------------------------
export async function fetchGallerySubmissions(galleryToken: string): Promise<SelectionSubmission[]> {
  const path = `galleries/${galleryToken}/submissions`;
  try {
    const q = query(
      collection(db, 'galleries', galleryToken, 'submissions'),
      orderBy('submittedAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SelectionSubmission, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGalleryActivities(
  galleryToken: string,
  onData: (activities: ActivityLog[]) => void
) {
  const path = `galleries/${galleryToken}/activities`;
  const q = query(
    collection(db, 'galleries', galleryToken, 'activities'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function logGalleryActivity(params: {
  galleryToken: string;
  projectId: string;
  photographerId: string;
  actor: 'client' | 'photographer';
  type: ActivityLog['type'];
  message: string;
  photoFilename?: string;
}): Promise<void> {
  const id = generateSecureId(20);
  const path = `galleries/${params.galleryToken}/activities/${id}`;
  try {
    await setDoc(doc(db, 'galleries', params.galleryToken, 'activities', id), {
      galleryToken: params.galleryToken,
      projectId: params.projectId,
      photographerId: params.photographerId,
      actor: params.actor,
      type: params.type,
      message: clampStr(params.message, 300),
      photoFilename: clampStr(params.photoFilename, 260),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createNotification(params: {
  photographerId: string;
  projectId: string;
  galleryToken: string;
  projectName: string;
  clientName: string;
  type: NotificationItem['type'];
  title: string;
  message: string;
}): Promise<void> {
  const id = generateSecureId(20);
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      photographerId: params.photographerId,
      projectId: params.projectId,
      galleryToken: params.galleryToken,
      projectName: clampStr(params.projectName, 160),
      clientName: clampStr(params.clientName, 120),
      type: params.type,
      title: clampStr(params.title, 160),
      message: clampStr(params.message, 400),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
) {
  const path = 'notifications';
  const q = query(
    collection(db, 'notifications'),
    where('photographerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.slice(0, 400).forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { isRead: true });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export function formatTimestamp(ts?: Timestamp | string | null): string {
  if (!ts) return '—';
  const date = typeof ts === 'string' ? new Date(ts) : ts.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
