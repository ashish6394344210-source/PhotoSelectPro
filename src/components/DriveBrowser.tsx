import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  ChevronRight,
  Folder,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Square,
  Unlink,
  Download,
  AlertCircle,
} from 'lucide-react';
import { DriveApiFile, DriveApiFolder, DriveConnection, DriveFolderRecord, Project } from '../types';
import {
  authorizeGoogleDrive,
  clearDriveAccessToken,
  DriveAuthError,
  getDriveAccessToken,
  getVerifiedDriveSession,
  revokeDriveAccessToken,
  verifyDriveTokenScopes,
} from '../lib/firebase';
import {
  formatFileSize,
  listDriveFoldersPage,
  listDriveImagesInFolder,
  listDriveImagesPage,
} from '../lib/drive';
import {
  formatTimestamp,
  listTrackedDriveFolders,
  saveDriveConnection,
} from '../lib/firestoreService';

interface DriveBrowserProps {
  uid: string;
  userEmail: string;
  driveConnection: DriveConnection | null;
  onDriveConnectionChange: (conn: DriveConnection | null) => void;
  projects?: Project[];
  mode?: 'standalone' | 'picker';
  selectedFolders?: { id: string; name: string }[];
  onSelectionConfirm?: (
    folders: { id: string; name: string }[],
    files: DriveApiFile[]
  ) => void;
  onImportToProject?: (
    projectId: string,
    folders: { id: string; name: string }[],
    files: DriveApiFile[]
  ) => Promise<void>;
  onCreateProjectWithFolders?: (
    folders: { id: string; name: string }[],
    files: DriveApiFile[]
  ) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function DriveBrowser({
  uid,
  userEmail,
  driveConnection,
  onDriveConnectionChange,
  projects = [],
  mode = 'standalone',
  selectedFolders: initialSelected = [],
  onSelectionConfirm,
  onImportToProject,
  onCreateProjectWithFolders,
  onNotify,
}: DriveBrowserProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() => getDriveAccessToken());
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(
    () => getVerifiedDriveSession()?.email || null
  );
  const [connecting, setConnecting] = useState(false);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [loadingMoreFolders, setLoadingMoreFolders] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingMorePreview, setLoadingMorePreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [scanProgressCount, setScanProgressCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);

  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string; name: string }[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [folders, setFolders] = useState<DriveApiFolder[]>([]);
  const [foldersNextPageToken, setFoldersNextPageToken] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolderMap, setSelectedFolderMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    initialSelected.forEach((f) => {
      map[f.id] = f.name;
    });
    return map;
  });

  const [activePreviewFolder, setActivePreviewFolder] = useState<DriveApiFolder | null>(null);
  const [previewImages, setPreviewImages] = useState<DriveApiFile[]>([]);
  const [previewNextPageToken, setPreviewNextPageToken] = useState<string | null>(null);
  const [trackedFolders, setTrackedFolders] = useState<DriveFolderRecord[]>([]);
  const [targetProjectId, setTargetProjectId] = useState<string>(projects[0]?.id || '');

  const currentParent = breadcrumbs[breadcrumbs.length - 1];

  const handleDriveFailure = useCallback((err: unknown, fallback: string) => {
    if (err instanceof DriveAuthError) {
      if (
        err.code === 'DRIVE_INSUFFICIENT_SCOPE' ||
        err.code === 'DRIVE_TOKEN_EXPIRED'
      ) {
        clearDriveAccessToken();
        setAccessToken(null);
        setVerifiedEmail(null);
        setFolders([]);
        setFoldersNextPageToken(null);
        setPreviewImages([]);
        setPreviewNextPageToken(null);
        setNeedsReconnect(true);
      }
      setError(err.message);
      return err.message;
    }

    const msg = err instanceof Error ? err.message : fallback;
    if (
      msg === 'DRIVE_TOKEN_EXPIRED' ||
      msg.toLowerCase().includes('insufficient') ||
      msg.includes('(403)')
    ) {
      clearDriveAccessToken();
      setAccessToken(null);
      setVerifiedEmail(null);
      setFolders([]);
      setFoldersNextPageToken(null);
      setPreviewImages([]);
      setPreviewNextPageToken(null);
      setNeedsReconnect(true);
      const friendly =
        'Google Drive read permission is missing or expired. Please click "Reconnect Google Drive" and ensure the Google Drive permission checkbox is checked on Google’s consent screen.';
      setError(friendly);
      return friendly;
    }

    setError(msg);
    return msg;
  }, []);

  const loadFolders = useCallback(
    async (token: string, parentId: string, queryStr = '', pageToken?: string | null) => {
      const append = Boolean(pageToken);
      if (append) {
        setLoadingMoreFolders(true);
      } else {
        setLoadingFolders(true);
        setError(null);
      }
      try {
        const result = await listDriveFoldersPage(token, parentId, queryStr, pageToken, 200);
        setFolders((prev) => (append ? [...prev, ...result.folders] : result.folders));
        setFoldersNextPageToken(result.nextPageToken);
        setNeedsReconnect(false);
      } catch (err: unknown) {
        handleDriveFailure(err, 'Unable to load Google Drive folders.');
      } finally {
        setLoadingFolders(false);
        setLoadingMoreFolders(false);
      }
    },
    [handleDriveFailure]
  );

  // Verify any pre-existing in-memory token before making Drive API calls
  useEffect(() => {
    let cancelled = false;
    const activeToken = getDriveAccessToken();
    if (!activeToken) {
      setAccessToken(null);
      setVerifiedEmail(null);
      return;
    }

    setVerifyingSession(true);
    verifyDriveTokenScopes(activeToken)
      .then((info) => {
        if (cancelled) return;
        if (!info.valid || !info.hasDriveScope) {
          clearDriveAccessToken();
          setAccessToken(null);
          setVerifiedEmail(null);
          setNeedsReconnect(true);
          setError(
            'Your previous Google authorization does not include Google Drive read permission. Please click "Reconnect Google Drive" to grant read-only Drive access.'
          );
          return;
        }
        setVerifiedEmail(info.email || userEmail);
        setAccessToken(activeToken);
      })
      .catch(() => {
        if (cancelled) return;
        clearDriveAccessToken();
        setAccessToken(null);
        setNeedsReconnect(true);
      })
      .finally(() => {
        if (!cancelled) setVerifyingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [uid, userEmail]);

  useEffect(() => {
    if (accessToken && !verifyingSession) {
      loadFolders(accessToken, currentParent.id, searchQuery);
    }
  }, [accessToken, verifyingSession, currentParent.id, loadFolders]);

  useEffect(() => {
    if (mode === 'standalone') {
      listTrackedDriveFolders(uid)
        .then(setTrackedFolders)
        .catch(() => {});
    }
  }, [uid, mode]);

  useEffect(() => {
    if (!targetProjectId && projects.length > 0) {
      setTargetProjectId(projects[0].id);
    }
  }, [projects, targetProjectId]);

  const handleConnectDrive = async (forceReconnect = false) => {
    setConnecting(true);
    setError(null);
    setNeedsReconnect(false);
    try {
      const result = await authorizeGoogleDrive({ forceReconnect });
      setAccessToken(result.accessToken);
      const gmail = result.email || result.user.email || userEmail;
      setVerifiedEmail(gmail);
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
      setSearchQuery('');
      setActivePreviewFolder(null);
      setPreviewImages([]);
      setPreviewNextPageToken(null);

      await saveDriveConnection(uid, {
        gmailAccount: gmail,
        displayName: result.user.displayName || '',
        status: 'connected',
        syncedFoldersCount: driveConnection?.syncedFoldersCount || trackedFolders.length,
        importedPhotosCount: driveConnection?.importedPhotosCount || 0,
      });
      onDriveConnectionChange({
        photographerId: uid,
        gmailAccount: gmail,
        displayName: result.user.displayName || '',
        status: 'connected',
        syncedFoldersCount: driveConnection?.syncedFoldersCount || trackedFolders.length,
        importedPhotosCount: driveConnection?.importedPhotosCount || 0,
        updatedAt: driveConnection?.updatedAt as never,
      });
      onNotify(
        'success',
        forceReconnect ? 'Google Drive reconnected' : 'Google Drive connected',
        `Verified read-only Google Drive access for ${gmail}`
      );
      await loadFolders(result.accessToken, 'root', '');
    } catch (err: unknown) {
      const msg = handleDriveFailure(err, 'Failed to connect Google Drive.');
      if (err instanceof DriveAuthError && err.code === 'DRIVE_INSUFFICIENT_SCOPE') {
        setNeedsReconnect(true);
      }
      onNotify('error', 'Google Drive authorization failed', msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectDrive = async () => {
    await revokeDriveAccessToken();
    setAccessToken(null);
    setVerifiedEmail(null);
    setFolders([]);
    setFoldersNextPageToken(null);
    setPreviewImages([]);
    setPreviewNextPageToken(null);
    setActivePreviewFolder(null);
    setSelectedFolderMap({});
    setNeedsReconnect(false);
    setError(null);
    await saveDriveConnection(uid, {
      gmailAccount: driveConnection?.gmailAccount || '',
      displayName: driveConnection?.displayName || '',
      status: 'disconnected',
      syncedFoldersCount: driveConnection?.syncedFoldersCount || 0,
      importedPhotosCount: driveConnection?.importedPhotosCount || 0,
    });
    onDriveConnectionChange(null);
    onNotify('info', 'Google Drive disconnected', 'Previous authorization cleared and token revoked.');
  };

  const loadFolderPreview = async (
    folder: DriveApiFolder,
    pageToken?: string | null
  ) => {
    if (!accessToken) return;
    const append = Boolean(pageToken);
    if (append) {
      setLoadingMorePreview(true);
    } else {
      setLoadingPreview(true);
      setError(null);
    }
    try {
      const result = await listDriveImagesPage(
        accessToken,
        folder.id,
        folder.name,
        pageToken,
        120
      );
      setPreviewImages((prev) => (append ? [...prev, ...result.files] : result.files));
      setPreviewNextPageToken(result.nextPageToken);
    } catch (err: unknown) {
      handleDriveFailure(err, 'Unable to preview images in this Google Drive folder.');
    } finally {
      setLoadingPreview(false);
      setLoadingMorePreview(false);
    }
  };

  const handleOpenFolder = async (folder: DriveApiFolder) => {
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    setSearchQuery('');
    setActivePreviewFolder(folder);
    setPreviewImages([]);
    setPreviewNextPageToken(null);
    await loadFolderPreview(folder);
  };

  const handlePreviewFolderOnly = async (folder: DriveApiFolder) => {
    setActivePreviewFolder(folder);
    setPreviewImages([]);
    setPreviewNextPageToken(null);
    await loadFolderPreview(folder);
  };

  const toggleFolderSelection = (folder: DriveApiFolder) => {
    setSelectedFolderMap((prev) => {
      const next = { ...prev };
      if (next[folder.id]) {
        delete next[folder.id];
      } else {
        next[folder.id] = folder.name;
      }
      return next;
    });
  };

  const selectedFoldersList = Object.entries(selectedFolderMap).map(([id, name]) => ({ id, name }));

  const gatherSelectedFiles = async (): Promise<DriveApiFile[]> => {
    if (!accessToken) {
      throw new DriveAuthError('DRIVE_TOKEN_EXPIRED', 'Please connect Google Drive first.');
    }
    const allFiles: DriveApiFile[] = [];
    const seen = new Set<string>();
    setScanProgressCount(0);
    try {
      for (const f of selectedFoldersList) {
        const imgs = await listDriveImagesInFolder(
          accessToken,
          f.id,
          f.name,
          25,
          (folderCount) => setScanProgressCount(allFiles.length + folderCount)
        );
        for (const img of imgs) {
          if (!seen.has(img.id)) {
            seen.add(img.id);
            allFiles.push(img);
          }
        }
        setScanProgressCount(allFiles.length);
      }
      return allFiles;
    } finally {
      setScanProgressCount(null);
    }
  };

  const handleConfirmPicker = async () => {
    if (selectedFoldersList.length === 0) {
      setError('Select at least one Google Drive folder to import.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const files = await gatherSelectedFiles();
      onSelectionConfirm?.(selectedFoldersList, files);
    } catch (err: unknown) {
      handleDriveFailure(err, 'Failed to fetch images from selected folders.');
    } finally {
      setImporting(false);
    }
  };

  const handleImportExistingProject = async () => {
    if (!targetProjectId || selectedFoldersList.length === 0 || !onImportToProject) return;
    setImporting(true);
    setError(null);
    try {
      const files = await gatherSelectedFiles();
      if (files.length === 0) {
        onNotify('info', 'No supported images found', 'Supported formats: JPG, JPEG, PNG, WEBP, HEIC.');
        return;
      }
      await onImportToProject(targetProjectId, selectedFoldersList, files);
      setSelectedFolderMap({});
      listTrackedDriveFolders(uid).then(setTrackedFolders).catch(() => {});
    } catch (err: unknown) {
      handleDriveFailure(err, 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleStartNewProject = async () => {
    if (selectedFoldersList.length === 0 || !onCreateProjectWithFolders) return;
    setImporting(true);
    setError(null);
    try {
      const files = await gatherSelectedFiles();
      onCreateProjectWithFolders(selectedFoldersList, files);
    } catch (err: unknown) {
      handleDriveFailure(err, 'Failed to read selected Drive folders.');
    } finally {
      setImporting(false);
    }
  };

  const isLiveConnected = Boolean(accessToken) && !verifyingSession;
  const connectedAccountDisplay = verifiedEmail || driveConnection?.gmailAccount || userEmail;

  return (
    <div className="space-y-6">
      {/* Connection Status Card */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl border border-[#C6A87C]/35 bg-[#C6A87C]/10 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5 text-[#9E7D4A] dark:text-[#C6A87C]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                  Google Drive Integration
                </h2>
                <span className="inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {verifyingSession ? (
                    'Verifying Drive permissions...'
                  ) : isLiveConnected ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Connected · Read-Only Verified
                    </>
                  ) : needsReconnect ? (
                    'Reconnection Required'
                  ) : (
                    'Authorization Required'
                  )}
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                {isLiveConnected
                  ? `Connected account: ${connectedAccountDisplay} · Supports JPG, JPEG, PNG, WEBP, HEIC`
                  : 'Connect your Google Drive account to browse your private studio folders and list photographs. Permissions are verified before any Drive request runs.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {isLiveConnected ? (
              <>
                <button
                  type="button"
                  onClick={() => accessToken && loadFolders(accessToken, currentParent.id, searchQuery)}
                  disabled={loadingFolders}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFolders ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => handleConnectDrive(true)}
                  disabled={connecting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#C6A87C]/40 text-[#9E7D4A] dark:text-[#C6A87C] hover:bg-[#C6A87C]/10 transition-colors"
                >
                  {connecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  Reconnect Drive
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectDrive}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleConnectDrive(needsReconnect || Boolean(driveConnection))}
                disabled={connecting || verifyingSession}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {connecting || verifyingSession ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : needsReconnect ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5" />
                )}
                {connecting
                  ? 'Authorizing...'
                  : verifyingSession
                    ? 'Checking access...'
                    : needsReconnect || driveConnection?.status === 'connected'
                      ? 'Reconnect Google Drive'
                      : 'Connect Google Drive'}
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">{error}</p>
              {needsReconnect && (
                <p className="text-[11px] opacity-90">
                  Tip: On the Google permission dialog, make sure the checkbox for &ldquo;See and download all your Google Drive files&rdquo; is checked before clicking Continue.
                </p>
              )}
            </div>
          </div>
          {needsReconnect && (
            <button
              type="button"
              onClick={() => handleConnectDrive(true)}
              disabled={connecting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] shrink-0 hover:opacity-90"
            >
              {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              Reconnect Google Drive
            </button>
          )}
        </div>
      )}

      {/* Live Folder Browser (Only shown when verified Drive OAuth session is active) */}
      {isLiveConnected ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Folder Navigator */}
          <div className="lg:col-span-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400 overflow-x-auto pb-0.5">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.id}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                    <button
                      type="button"
                      onClick={() => {
                        setBreadcrumbs((prev) => prev.slice(0, idx + 1));
                        setSearchQuery('');
                      }}
                      className={`whitespace-nowrap hover:text-neutral-950 dark:hover:text-white ${
                        idx === breadcrumbs.length - 1
                          ? 'font-semibold text-neutral-950 dark:text-[#F5F5F3]'
                          : ''
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              <div className="relative flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && accessToken) {
                      e.preventDefault();
                      loadFolders(accessToken, currentParent.id, searchQuery);
                    }
                  }}
                  placeholder="Search folders in Google Drive..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C6A87C]"
                />
                <button
                  type="button"
                  onClick={() => accessToken && loadFolders(accessToken, currentParent.id, searchQuery)}
                  className="px-3 py-2 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
                >
                  Find
                </button>
              </div>
            </div>

            <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70 max-h-[420px] overflow-y-auto">
              {loadingFolders ? (
                <div className="p-8 text-center text-xs text-neutral-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#C6A87C]" />
                  <span>Loading Google Drive folders...</span>
                </div>
              ) : folders.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500 space-y-1">
                  <FolderOpen className="w-6 h-6 mx-auto text-neutral-400 mb-2" />
                  <p className="font-medium text-neutral-700 dark:text-neutral-300">
                    No subfolders in {currentParent.name}
                  </p>
                  <p>Select this folder or navigate back up to choose another directory.</p>
                </div>
              ) : (
                <>
                  {folders.map((folder) => {
                    const isChecked = Boolean(selectedFolderMap[folder.id]);
                    const isPreviewing = activePreviewFolder?.id === folder.id;
                    return (
                      <div
                        key={folder.id}
                        className={`px-4 py-3 flex items-center justify-between gap-2 text-xs transition-colors ${
                          isPreviewing
                            ? 'bg-[#C6A87C]/10'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => toggleFolderSelection(folder)}
                            className="text-neutral-500 hover:text-[#C6A87C] shrink-0"
                            aria-label={`Select folder ${folder.name}`}
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[#C6A87C]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePreviewFolderOnly(folder)}
                            onDoubleClick={() => handleOpenFolder(folder)}
                            className="flex items-center gap-2 min-w-0 text-left flex-1"
                          >
                            <Folder className="w-4 h-4 text-[#C6A87C] shrink-0" />
                            <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                              {folder.name}
                            </span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenFolder(folder)}
                          className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-white px-2 py-1 rounded hover:bg-neutral-200/60 dark:hover:bg-neutral-700/60 shrink-0"
                        >
                          Open
                        </button>
                      </div>
                    );
                  })}

                  {foldersNextPageToken && (
                    <div className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          accessToken &&
                          loadFolders(accessToken, currentParent.id, searchQuery, foldersNextPageToken)
                        }
                        disabled={loadingMoreFolders}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        {loadingMoreFolders && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Load More Folders
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Selected Folders Action Bar */}
            {selectedFoldersList.length > 0 && (
              <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6] dark:bg-[#111114] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {selectedFoldersList.length} folder{selectedFoldersList.length > 1 ? 's' : ''} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFolderMap({})}
                    className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    Clear
                  </button>
                </div>

                {mode === 'picker' ? (
                  <button
                    type="button"
                    onClick={handleConfirmPicker}
                    disabled={importing}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {importing
                      ? scanProgressCount !== null
                        ? `Scanning Drive Photos (${scanProgressCount.toLocaleString()} found)...`
                        : 'Scanning Drive Photos...'
                      : 'Use Selected Folders'}
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    {projects.length > 0 && onImportToProject && (
                      <div className="flex items-center gap-2">
                        <select
                          value={targetProjectId}
                          onChange={(e) => setTargetProjectId(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              Sync into: {p.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleImportExistingProject}
                          disabled={importing}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                        >
                          {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                          {importing && scanProgressCount !== null ? `${scanProgressCount}` : 'Sync'}
                        </button>
                      </div>
                    )}
                    {onCreateProjectWithFolders && (
                      <button
                        type="button"
                        onClick={handleStartNewProject}
                        disabled={importing}
                        className="w-full py-2 px-3 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                      >
                        {importing && scanProgressCount !== null
                          ? `Scanning ${scanProgressCount.toLocaleString()} Photos...`
                          : 'Create New Project from Selected Folders'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Live Image Preview & Metadata Inspector */}
          <div className="lg:col-span-7 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                  {activePreviewFolder ? activePreviewFolder.name : 'Folder Image Preview'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {activePreviewFolder
                    ? `${previewImages.length.toLocaleString()}${previewNextPageToken ? '+' : ''} supported photographs detected`
                    : 'Click any folder on the left to inspect filenames, dimensions, file sizes, and previews.'}
                </p>
              </div>
            </div>

            <div className="p-4 max-h-[480px] overflow-y-auto space-y-4">
              {loadingPreview ? (
                <div className="py-16 text-center text-xs text-neutral-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#C6A87C]" />
                  <span>Fetching image metadata and previews from Google Drive...</span>
                </div>
              ) : previewImages.length === 0 ? (
                <div className="py-16 text-center text-xs text-neutral-500 space-y-2">
                  <ImageIcon className="w-8 h-8 mx-auto text-neutral-400" />
                  <p>
                    {activePreviewFolder
                      ? 'No JPG, PNG, WEBP, or HEIC images found directly in this folder.'
                      : 'Select a folder to preview its photographs.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {previewImages.map((img) => (
                      <div
                        key={img.id}
                        className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-[#FAF9F6] dark:bg-[#0D0D0F]"
                      >
                        <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden flex items-center justify-center">
                          {img.thumbnailLink ? (
                            <img
                              src={img.thumbnailLink}
                              alt={img.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-neutral-500" />
                          )}
                        </div>
                        <div className="p-2.5 space-y-0.5">
                          <p className="text-xs font-medium truncate text-neutral-900 dark:text-neutral-100">
                            {img.name}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                            {formatFileSize(img.size)}
                            {img.imageMediaMetadata?.width && img.imageMediaMetadata?.height
                              ? ` · ${img.imageMediaMetadata.width}×${img.imageMediaMetadata.height}`
                              : ''}
                          </p>
                          <p className="text-[10px] font-mono text-neutral-400 truncate">
                            ID: {img.id}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {previewNextPageToken && activePreviewFolder && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => loadFolderPreview(activePreviewFolder, previewNextPageToken)}
                        disabled={loadingMorePreview}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        {loadingMorePreview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Load More Photographs
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Clear, honest disconnected/reconnect state */
        <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/60 dark:bg-[#141417]/60 p-10 text-center space-y-4">
          <HardDrive className="w-9 h-9 mx-auto text-[#C6A87C]" />
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-serif text-2xl font-semibold text-neutral-950 dark:text-[#F5F5F3]">
              {needsReconnect
                ? 'Reconnect Google Drive with read-only permission'
                : 'Authorize Google Drive to browse your studio folders'}
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              PhotoSelect Pro requests read-only Google Drive access, verifies the granted permissions before querying Drive, and supports folders with hundreds or thousands of wedding photographs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleConnectDrive(true)}
            disabled={connecting || verifyingSession}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50"
          >
            {connecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : needsReconnect ? (
              <RotateCcw className="w-4 h-4" />
            ) : (
              <HardDrive className="w-4 h-4" />
            )}
            {needsReconnect ? 'Reconnect Google Drive' : 'Connect Google Drive Account'}
          </button>
        </div>
      )}

      {/* Synced Drive Folders History (Standalone mode) */}
      {mode === 'standalone' && trackedFolders.length > 0 && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
          <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-[#F5F5F3]">
              Synchronized Drive Folders
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <th className="py-3 px-6 font-medium">Folder</th>
                  <th className="py-3 px-4 font-medium">Linked Project</th>
                  <th className="py-3 px-4 font-medium text-right">Imported Photos</th>
                  <th className="py-3 px-6 font-medium text-right">Last Synced</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                {trackedFolders.map((item) => (
                  <tr key={item.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                    <td className="py-3 px-6 font-medium text-neutral-900 dark:text-neutral-100">
                      {item.folderName}
                    </td>
                    <td className="py-3 px-4 text-neutral-600 dark:text-neutral-300">
                      {item.projectName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {item.photoCount}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-neutral-500">
                      {formatTimestamp(item.lastSyncedAt || item.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
