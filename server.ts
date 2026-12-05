import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Securely confined local disk cache for authorized Google Drive gallery previews
const MEDIA_CACHE_ROOT = path.resolve(__dirname, '.cache', 'gallery-media');
fs.mkdirSync(MEDIA_CACHE_ROOT, { recursive: true });

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_TOKEN_REGEX = /^[a-zA-Z0-9_-]{16,128}$/;

function isSafeId(val: string): boolean {
  return SAFE_ID_REGEX.test(val);
}

function isSafeToken(val: string): boolean {
  return SAFE_TOKEN_REGEX.test(val);
}

function resolveCachePath(galleryToken: string, photoId: string): string | null {
  if (!isSafeToken(galleryToken) || !isSafeId(photoId)) return null;
  const dir = path.resolve(MEDIA_CACHE_ROOT, galleryToken);
  if (!dir.startsWith(MEDIA_CACHE_ROOT + path.sep)) return null;
  const filePath = path.resolve(dir, `${photoId}.img`);
  if (!filePath.startsWith(dir + path.sep)) return null;
  return filePath;
}

// Simple in-memory rate limiter for media endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxReq: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxReq) return false;
  entry.count += 1;
  return true;
}

const REQUIRED_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const SUPPORTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096 || /\s/.test(token)) return null;
  return token;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

interface VerifiedTokenInfo {
  valid: boolean;
  hasDriveScope: boolean;
  grantedScopes: string[];
  email?: string;
  expiresIn: number;
}

async function verifyGoogleAccessToken(token: string): Promise<VerifiedTokenInfo> {
  const body = new URLSearchParams({ access_token: token });
  const res = await fetch('https://oauth2.googleapis.com/tokeninfo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    return { valid: false, hasDriveScope: false, grantedScopes: [], expiresIn: 0 };
  }

  const data = (await res.json()) as {
    scope?: string;
    email?: string;
    expires_in?: string | number;
  };
  const grantedScopes =
    typeof data.scope === 'string'
      ? data.scope.split(/\s+/).map((s) => s.trim()).filter(Boolean)
      : [];
  const hasDriveScope =
    grantedScopes.includes(REQUIRED_DRIVE_SCOPE) ||
    grantedScopes.includes('https://www.googleapis.com/auth/drive');
  const expiresIn = Number(data.expires_in) || 0;

  return {
    valid: expiresIn > 0,
    hasDriveScope,
    grantedScopes,
    email: typeof data.email === 'string' ? data.email : undefined,
    expiresIn,
  };
}

async function parseGoogleApiError(
  driveRes: Response
): Promise<{ status: number; code: string; error: string }> {
  let rawMessage = '';
  let reason = '';
  try {
    const json = (await driveRes.json()) as {
      error?: {
        message?: string;
        status?: string;
        errors?: { reason?: string; message?: string }[];
        details?: { reason?: string }[];
      };
    };
    rawMessage = json.error?.message || '';
    reason =
      json.error?.errors?.[0]?.reason ||
      json.error?.details?.[0]?.reason ||
      json.error?.status ||
      '';
  } catch {
    rawMessage = await driveRes.text().catch(() => '');
  }

  const combined = `${reason} ${rawMessage}`.toLowerCase();

  if (driveRes.status === 401 || combined.includes('unauthenticated') || combined.includes('invalid credentials')) {
    return {
      status: 401,
      code: 'DRIVE_TOKEN_EXPIRED',
      error: 'Your Google Drive authorization expired. Please reconnect Google Drive.',
    };
  }

  if (
    driveRes.status === 403 &&
    (combined.includes('insufficient') ||
      combined.includes('access_token_scope_insufficient') ||
      combined.includes('insufficientpermissions'))
  ) {
    return {
      status: 403,
      code: 'DRIVE_INSUFFICIENT_SCOPE',
      error:
        'Google Drive read permission was not granted for this token. Click "Reconnect Google Drive" and make sure the Google Drive access checkbox is checked on the Google consent screen.',
    };
  }

  if (
    driveRes.status === 403 &&
    (combined.includes('accessnotconfigured') || combined.includes('api has not been used'))
  ) {
    return {
      status: 403,
      code: 'DRIVE_API_DISABLED',
      error: 'Google Drive API is not enabled on the linked Google Cloud project.',
    };
  }

  return {
    status: driveRes.status,
    code: 'DRIVE_API_ERROR',
    error: rawMessage
      ? `Google Drive request failed (${driveRes.status}): ${rawMessage.slice(0, 180)}`
      : `Google Drive request failed (${driveRes.status}).`,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // 0a. Verify Google OAuth Access Token & Granted Drive Scopes (token sent in POST form body to Google, never in URLs/logs)
  app.post('/api/drive/verify-scopes', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`verify:${ip}`, 60, 60_000)) {
      return res.status(429).json({ error: 'Too many verification requests.' });
    }

    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        valid: false,
        hasDriveScope: false,
        grantedScopes: [],
        code: 'DRIVE_TOKEN_EXPIRED',
        error: 'Missing Google Drive authorization token.',
      });
    }

    try {
      const info = await verifyGoogleAccessToken(token);
      if (!info.valid) {
        return res.status(401).json({
          valid: false,
          hasDriveScope: false,
          grantedScopes: [],
          code: 'DRIVE_TOKEN_EXPIRED',
          error: 'Google authorization token is invalid or expired.',
        });
      }

      return res.json({
        valid: true,
        hasDriveScope: info.hasDriveScope,
        requiredScope: REQUIRED_DRIVE_SCOPE,
        grantedScopes: info.grantedScopes,
        email: info.email || null,
        expiresIn: info.expiresIn,
      });
    } catch {
      return res.status(502).json({
        valid: false,
        hasDriveScope: false,
        grantedScopes: [],
        code: 'SCOPE_VERIFY_FAILED',
        error: 'Unable to verify Google Drive permissions with Google OAuth.',
      });
    }
  });

  // 0b. Best-effort Google OAuth Token Revocation on Disconnect / Forced Reconnect
  app.post('/api/drive/revoke', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`revoke:${ip}`, 30, 60_000)) {
      return res.status(429).json({ error: 'Too many requests.' });
    }

    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      try {
        const body = new URLSearchParams({ token });
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });
      } catch {
        // Ignore network/already-revoked errors so disconnect always completes cleanly
      }
    }
    return res.json({ revoked: true });
  });

  // 0c. Paginated Google Drive Folder Listing (supports nextPageToken for large Drives)
  app.get('/api/drive/folders', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`folders:${ip}`, 180, 60_000)) {
      return res.status(429).json({ error: 'Too many requests.' });
    }

    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        code: 'DRIVE_TOKEN_EXPIRED',
        error: 'Missing Google Drive authorization token.',
      });
    }

    const rawParentId = typeof req.query.parentId === 'string' ? req.query.parentId.trim() : 'root';
    if (rawParentId !== 'root' && !isSafeId(rawParentId)) {
      return res.status(400).json({ error: 'Invalid parent folder ID.' });
    }

    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const pageToken =
      typeof req.query.pageToken === 'string' && req.query.pageToken.length <= 512
        ? req.query.pageToken
        : '';
    const rawPageSize = Number(req.query.pageSize) || 200;
    const pageSize = Math.max(1, Math.min(1000, Math.floor(rawPageSize)));

    let q = `mimeType='application/vnd.google-apps.folder' and trashed=false`;
    if (rawSearch) {
      q += ` and name contains '${escapeDriveQueryValue(rawSearch)}'`;
    } else {
      q += ` and '${escapeDriveQueryValue(rawParentId)}' in parents`;
    }

    const params = new URLSearchParams({
      q,
      fields: 'nextPageToken, files(id, name, modifiedTime, parents)',
      orderBy: 'name',
      pageSize: String(pageSize),
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    try {
      const driveRes = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!driveRes.ok) {
        const parsed = await parseGoogleApiError(driveRes);
        return res.status(parsed.status).json({ code: parsed.code, error: parsed.error });
      }

      const data = (await driveRes.json()) as {
        files?: unknown[];
        nextPageToken?: string;
      };
      return res.json({
        files: data.files || [],
        nextPageToken: data.nextPageToken || null,
      });
    } catch {
      return res.status(502).json({
        code: 'DRIVE_NETWORK_ERROR',
        error: 'Unable to reach Google Drive API.',
      });
    }
  });

  // 0d. Paginated Google Drive Folder Image Listing (supports hundreds/thousands of images via nextPageToken)
  app.get('/api/drive/folders/:folderId/images', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`images:${ip}`, 180, 60_000)) {
      return res.status(429).json({ error: 'Too many requests.' });
    }

    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        code: 'DRIVE_TOKEN_EXPIRED',
        error: 'Missing Google Drive authorization token.',
      });
    }

    const { folderId } = req.params;
    if (folderId !== 'root' && !isSafeId(folderId)) {
      return res.status(400).json({ error: 'Invalid folder ID.' });
    }

    const pageToken =
      typeof req.query.pageToken === 'string' && req.query.pageToken.length <= 512
        ? req.query.pageToken
        : '';
    const rawPageSize = Number(req.query.pageSize) || 500;
    const pageSize = Math.max(1, Math.min(1000, Math.floor(rawPageSize)));

    const mimeQuery = SUPPORTED_IMAGE_MIME_TYPES.map((m) => `mimeType='${m}'`).join(' or ');
    const q = `'${escapeDriveQueryValue(folderId)}' in parents and trashed=false and (${mimeQuery})`;

    const params = new URLSearchParams({
      q,
      fields:
        'nextPageToken, files(id, name, mimeType, size, modifiedTime, thumbnailLink, imageMediaMetadata(width, height))',
      orderBy: 'name',
      pageSize: String(pageSize),
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    try {
      const driveRes = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!driveRes.ok) {
        const parsed = await parseGoogleApiError(driveRes);
        return res.status(parsed.status).json({ code: parsed.code, error: parsed.error });
      }

      const data = (await driveRes.json()) as {
        files?: unknown[];
        nextPageToken?: string;
      };
      return res.json({
        files: data.files || [],
        nextPageToken: data.nextPageToken || null,
      });
    } catch {
      return res.status(502).json({
        code: 'DRIVE_NETWORK_ERROR',
        error: 'Unable to reach Google Drive API.',
      });
    }
  });

  // 1. Authorized Google Drive Preview Caching (never exposes OAuth token or raw Drive link to clients)
  app.post('/api/drive/cache-preview', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing Google Drive authorization token.' });
    }

    const { galleryToken, photoId, driveFileId, thumbnailLink } = req.body as {
      galleryToken?: string;
      photoId?: string;
      driveFileId?: string;
      thumbnailLink?: string;
    };

    if (!galleryToken || !photoId || !driveFileId) {
      return res.status(400).json({ error: 'Missing required parameters.' });
    }

    if (!isSafeToken(galleryToken) || !isSafeId(photoId) || !isSafeId(driveFileId)) {
      return res.status(400).json({ error: 'Invalid identifier format.' });
    }

    const targetPath = resolveCachePath(galleryToken, photoId);
    if (!targetPath) {
      return res.status(400).json({ error: 'Invalid cache path.' });
    }

    try {
      let imageBuffer: Buffer | null = null;
      let contentType = 'image/jpeg';

      // Prefer Drive high-res thumbnailLink if from allowlisted Google host
      if (thumbnailLink && typeof thumbnailLink === 'string') {
        try {
          const parsed = new URL(thumbnailLink);
          const allowedHost =
            parsed.protocol === 'https:' &&
            (parsed.hostname.endsWith('.googleusercontent.com') ||
              parsed.hostname === 'drive.google.com' ||
              parsed.hostname === 'www.googleapis.com');
          if (allowedHost) {
            const upgradedUrl = thumbnailLink.replace(/=s\d+$/, '=s1400');
            const thumbRes = await fetch(upgradedUrl, {
              headers: { Authorization: authHeader },
            });
            if (thumbRes.ok) {
              const ct = thumbRes.headers.get('content-type') || 'image/jpeg';
              if (ct.startsWith('image/')) {
                contentType = ct;
                imageBuffer = Buffer.from(await thumbRes.arrayBuffer());
              }
            }
          }
        } catch {
          // Fall back to Drive API media endpoint
        }
      }

      if (!imageBuffer) {
        const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`;
        const mediaRes = await fetch(mediaUrl, {
          headers: { Authorization: authHeader },
        });
        if (!mediaRes.ok) {
          return res.status(502).json({ error: 'Unable to fetch image from Google Drive.' });
        }
        const ct = mediaRes.headers.get('content-type') || 'image/jpeg';
        if (!ct.startsWith('image/')) {
          return res.status(415).json({ error: 'Drive file is not a supported image.' });
        }
        contentType = ct;
        imageBuffer = Buffer.from(await mediaRes.arrayBuffer());
      }

      if (imageBuffer.length > 25 * 1024 * 1024) {
        return res.status(413).json({ error: 'Image preview exceeds maximum cache limit.' });
      }

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, imageBuffer);
      fs.writeFileSync(`${targetPath}.meta`, JSON.stringify({ contentType }));

      return res.json({
        cachedUrl: `/api/media/${encodeURIComponent(galleryToken)}/${encodeURIComponent(photoId)}`,
        size: imageBuffer.length,
      });
    } catch {
      return res.status(500).json({ error: 'Failed to cache image preview.' });
    }
  });

  // 2. Public Capability-Token Media Delivery (Clients only see proxied images, never OAuth tokens)
  app.get('/api/media/:galleryToken/:photoId', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`media:${ip}`, 600, 60_000)) {
      return res.status(429).json({ error: 'Too many requests.' });
    }

    const { galleryToken, photoId } = req.params;
    const targetPath = resolveCachePath(galleryToken, photoId);
    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Preview not found.' });
    }

    let contentType = 'image/jpeg';
    try {
      if (fs.existsSync(`${targetPath}.meta`)) {
        const meta = JSON.parse(fs.readFileSync(`${targetPath}.meta`, 'utf-8'));
        if (typeof meta.contentType === 'string' && meta.contentType.startsWith('image/')) {
          contentType = meta.contentType;
        }
      }
    } catch {
      // default image/jpeg
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(targetPath);
  });

  // 3. Authorized Original Drive File Download Proxy (for Photographer ZIP Export)
  app.get('/api/drive/download/:fileId', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        code: 'DRIVE_TOKEN_EXPIRED',
        error: 'Missing Google Drive authorization token.',
      });
    }

    const { fileId } = req.params;
    if (!isSafeId(fileId)) {
      return res.status(400).json({ error: 'Invalid Drive file ID.' });
    }

    try {
      const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
      const driveRes = await fetch(mediaUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!driveRes.ok) {
        const parsed = await parseGoogleApiError(driveRes);
        return res.status(parsed.status).json({ code: parsed.code, error: parsed.error });
      }

      const contentType = driveRes.headers.get('content-type') || 'application/octet-stream';
      const arrayBuf = await driveRes.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(Buffer.from(arrayBuf));
    } catch {
      return res.status(500).json({ error: 'Failed to proxy original file from Google Drive.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhotoSelect Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
