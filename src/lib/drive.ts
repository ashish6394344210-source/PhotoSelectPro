import { DriveApiFile, DriveApiFolder } from '../types';
import { clearDriveAccessToken, DriveAuthError, DriveAuthErrorCode } from './firebase';

export const SUPPORTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

interface DriveErrorBody {
  code?: string;
  error?: string;
}

async function throwParsedDriveError(res: Response, fallbackMessage: string): Promise<never> {
  let body: DriveErrorBody = {};
  try {
    body = (await res.json()) as DriveErrorBody;
  } catch {
    // ignore non-JSON error body
  }

  const code = body.code;
  const message = body.error || `${fallbackMessage} (${res.status})`;

  if (res.status === 401 || code === 'DRIVE_TOKEN_EXPIRED') {
    clearDriveAccessToken();
    throw new DriveAuthError(
      'DRIVE_TOKEN_EXPIRED',
      body.error || 'Your Google Drive session expired. Please reconnect Google Drive.'
    );
  }

  if (
    code === 'DRIVE_INSUFFICIENT_SCOPE' ||
    (res.status === 403 && message.toLowerCase().includes('insufficient'))
  ) {
    clearDriveAccessToken();
    throw new DriveAuthError(
      'DRIVE_INSUFFICIENT_SCOPE',
      body.error ||
        'Google Drive read permission was not granted. Please click "Reconnect Google Drive" and ensure the Google Drive access checkbox is selected on Google’s consent screen.'
    );
  }

  if (code === 'DRIVE_API_DISABLED') {
    throw new DriveAuthError('DRIVE_API_DISABLED', message);
  }

  throw new DriveAuthError((code as DriveAuthErrorCode) || 'DRIVE_AUTH_FAILED', message);
}

export interface PaginatedFoldersResult {
  folders: DriveApiFolder[];
  nextPageToken: string | null;
}

export async function listDriveFoldersPage(
  accessToken: string,
  parentId = 'root',
  searchQuery = '',
  pageToken?: string | null,
  pageSize = 200
): Promise<PaginatedFoldersResult> {
  const params = new URLSearchParams({
    parentId,
    pageSize: String(pageSize),
  });
  if (searchQuery.trim()) {
    params.set('search', searchQuery.trim());
  }
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`/api/drive/folders?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    await throwParsedDriveError(res, 'Google Drive folder listing failed');
  }

  const data = (await res.json()) as {
    files?: DriveApiFolder[];
    nextPageToken?: string | null;
  };
  return {
    folders: data.files || [],
    nextPageToken: data.nextPageToken || null,
  };
}

export async function listDriveFolders(
  accessToken: string,
  parentId = 'root',
  searchQuery = '',
  maxPages = 15
): Promise<DriveApiFolder[]> {
  const allFolders: DriveApiFolder[] = [];
  let pageToken: string | null | undefined = null;
  let pages = 0;

  while (pages < maxPages) {
    const page = await listDriveFoldersPage(accessToken, parentId, searchQuery, pageToken, 250);
    allFolders.push(...page.folders);
    pageToken = page.nextPageToken;
    pages += 1;
    if (!pageToken) break;
  }

  return allFolders;
}

export interface PaginatedImagesResult {
  files: DriveApiFile[];
  nextPageToken: string | null;
}

export async function listDriveImagesPage(
  accessToken: string,
  folderId: string,
  folderName: string,
  pageToken?: string | null,
  pageSize = 200
): Promise<PaginatedImagesResult> {
  const params = new URLSearchParams({
    pageSize: String(pageSize),
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(
    `/api/drive/folders/${encodeURIComponent(folderId)}/images?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    await throwParsedDriveError(res, 'Failed to fetch Drive images');
  }

  const data = (await res.json()) as {
    files?: DriveApiFile[];
    nextPageToken?: string | null;
  };

  const files = (data.files || []).map((f) => ({
    ...f,
    folderId,
    folderName,
  }));

  return {
    files,
    nextPageToken: data.nextPageToken || null,
  };
}

export async function listDriveImagesInFolder(
  accessToken: string,
  folderId: string,
  folderName: string,
  maxPages = 25,
  onPageLoaded?: (loadedCount: number) => void
): Promise<DriveApiFile[]> {
  const allFiles: DriveApiFile[] = [];
  let pageToken: string | null | undefined = null;
  let pages = 0;

  while (pages < maxPages) {
    // Use maximum Drive API pageSize (1000) so folders with hundreds or thousands of photos list efficiently
    const page = await listDriveImagesPage(accessToken, folderId, folderName, pageToken, 1000);
    allFiles.push(...page.files);
    onPageLoaded?.(allFiles.length);
    pageToken = page.nextPageToken;
    pages += 1;
    if (!pageToken) break;
  }

  return allFiles;
}

export async function cacheDrivePreviewOnServer(
  accessToken: string,
  payload: {
    galleryToken: string;
    photoId: string;
    driveFileId: string;
    thumbnailLink?: string;
  }
): Promise<string | null> {
  try {
    const res = await fetch('/api/drive/cache-preview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.cachedUrl === 'string' ? data.cachedUrl : null;
  } catch {
    return null;
  }
}

export async function fetchAuthorizedDriveBlob(
  accessToken: string,
  driveFileId: string
): Promise<Blob> {
  const res = await fetch(`/api/drive/download/${encodeURIComponent(driveFileId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    await throwParsedDriveError(res, `Failed to download original file ${driveFileId}`);
  }
  return res.blob();
}

export function formatFileSize(bytes?: number | string): string {
  const num = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!num || Number.isNaN(num)) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}
