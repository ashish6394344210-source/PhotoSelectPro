import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderSync,
  Heart,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ActivityLog,
  DriveConnection,
  Gallery,
  GalleryPhoto,
  PhotographerProfile,
  PhotoState,
  Project,
  SelectionSubmission,
} from '../types';
import {
  deleteProjectAndGallery,
  fetchGallerySubmissions,
  formatShortDate,
  formatTimestamp,
  setPhotoSelectionState,
  subscribeGallery,
  subscribeGalleryActivities,
  subscribeGalleryPhotos,
  syncDriveFilesToProject,
  syncGalleryStatsToProject,
  updateProjectAndGallerySettings,
} from '../lib/firestoreService';
import {
  buildGalleryShareUrl,
  buildWhatsAppMessage,
  downloadSelectedPhotosZip,
  exportCsvSelectionReport,
  exportPdfSelectionReport,
  exportSelectedDriveFileIds,
  exportSelectedFilenames,
} from '../lib/exportUtils';
import { formatFileSize, listDriveImagesInFolder } from '../lib/drive';
import { authorizeGoogleDrive, getDriveAccessToken } from '../lib/firebase';
import { DriveBrowser } from './DriveBrowser';

interface ProjectDetailViewProps {
  project: Project;
  profile: PhotographerProfile;
  driveConnection: DriveConnection | null;
  onDriveConnectionChange: (conn: DriveConnection | null) => void;
  onBack: () => void;
  onPreviewGallery: (galleryToken: string) => void;
  onDeleted: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function ProjectDetailView({
  project,
  profile,
  driveConnection,
  onDriveConnectionChange,
  onBack,
  onPreviewGallery,
  onDeleted,
  onNotify,
}: ProjectDetailViewProps) {
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [submissions, setSubmissions] = useState<SelectionSubmission[]>([]);

  const [activeTab, setActiveTab] = useState<
    'all' | 'selected' | 'rejected' | 'pending' | 'activity'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'filename' | 'state'>('order');

  // Share & Settings modals/panels
  const [showQrModal, setShowQrModal] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showDriveSyncModal, setShowDriveSyncModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Settings form state
  const [limitInput, setLimitInput] = useState(project.selectionLimit);
  const [allowExtra, setAllowExtra] = useState(Boolean(project.allowExtraSelections));
  const [deadlineInput, setDeadlineInput] = useState(project.selectionDeadline || '');
  const [expiryInput, setExpiryInput] = useState(project.galleryExpiryDate || '');
  const [passwordInput, setPasswordInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Action states
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [zipProgress, setZipProgress] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const unsubGallery = subscribeGallery(project.galleryToken, (g) => {
      setGallery(g);
      if (g) {
        setLimitInput(g.selectionLimit);
        setAllowExtra(Boolean(g.allowExtraSelections));
        setDeadlineInput(g.selectionDeadline || '');
        setExpiryInput(g.galleryExpiryDate || '');
        // Keep parent project mirrored whenever counts/status diverge
        if (
          g.selectedCount !== project.selectedCount ||
          g.rejectedCount !== project.rejectedCount ||
          g.isLocked !== project.isLocked
        ) {
          syncGalleryStatsToProject(project.id, g).catch(() => {});
        }
      }
    });
    const unsubPhotos = subscribeGalleryPhotos(project.galleryToken, setPhotos);
    const unsubActivities = subscribeGalleryActivities(project.galleryToken, setActivities);
    fetchGallerySubmissions(project.galleryToken)
      .then(setSubmissions)
      .catch(() => {});

    return () => {
      unsubGallery();
      unsubPhotos();
      unsubActivities();
    };
  }, [project.id, project.galleryToken]);

  const galleryUrl = buildGalleryShareUrl(project.galleryToken);
  const whatsappMessage = buildWhatsAppMessage({
    clientName: project.clientName,
    projectName: project.name,
    studioName: profile.studioName,
    galleryUrl,
    selectionLimit: gallery?.selectionLimit ?? project.selectionLimit,
    deadline: gallery?.selectionDeadline
      ? formatShortDate(gallery.selectionDeadline)
      : undefined,
  });

  const liveStats = useMemo(() => {
    const selected = photos.filter((p) => p.state === 'selected').length;
    const rejected = photos.filter((p) => p.state === 'rejected').length;
    const pending = photos.filter((p) => p.state === 'pending').length;
    const total = photos.length;
    const limit = gallery?.selectionLimit ?? project.selectionLimit;
    const pct = limit > 0 ? Math.min(100, Math.round((selected / limit) * 100)) : 0;
    return { total, selected, rejected, pending, limit, pct };
  }, [photos, gallery, project.selectionLimit]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = photos.filter((p) => {
      if (activeTab === 'selected' && p.state !== 'selected') return false;
      if (activeTab === 'rejected' && p.state !== 'rejected') return false;
      if (activeTab === 'pending' && p.state !== 'pending') return false;
      if (q && !p.filename.toLowerCase().includes(q) && !(p.folderName || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'filename') return a.filename.localeCompare(b.filename);
      if (sortBy === 'state') return a.state.localeCompare(b.state);
      return a.sortOrder - b.sortOrder;
    });
  }, [photos, activeTab, searchQuery, sortBy]);

  const copyToClipboard = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify('success', `${label} copied`, 'Ready to paste and share with your client.');
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      onNotify('error', 'Clipboard unavailable', 'Please copy the text manually.');
    }
  };

  const handlePhotographerOverride = async (photo: GalleryPhoto, nextState: PhotoState) => {
    if (!gallery) return;
    try {
      await setPhotoSelectionState({
        gallery,
        photo,
        nextState,
        allPhotos: photos,
        actor: 'photographer',
      });
    } catch (err: unknown) {
      onNotify('error', 'Update failed', err instanceof Error ? err.message : 'Unable to update photo.');
    }
  };

  const handleToggleGalleryEnabled = async () => {
    const nextEnabled = !(gallery?.isEnabled ?? project.galleryEnabled);
    await updateProjectAndGallerySettings(project, { galleryEnabled: nextEnabled });
    onNotify(
      'info',
      nextEnabled ? 'Client gallery link enabled' : 'Client gallery link disabled'
    );
  };

  const handleToggleLock = async () => {
    const currentlyLocked = gallery?.isLocked ?? project.isLocked;
    await updateProjectAndGallerySettings(project, {
      isLocked: !currentlyLocked,
      status: currentlyLocked ? 'active' : 'submitted',
    });
    onNotify(
      'success',
      currentlyLocked ? 'Selection reopened' : 'Selection locked',
      currentlyLocked
        ? 'Client can now resume modifying photo selections.'
        : 'Client editing is now locked.'
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateProjectAndGallerySettings(project, {
        selectionLimit: Number(limitInput),
        allowExtraSelections: allowExtra,
        selectionDeadline: deadlineInput,
        galleryExpiryDate: expiryInput,
        ...(passwordInput.trim() ? { newPassword: passwordInput.trim() } : {}),
      });
      setPasswordInput('');
      setShowSettingsDrawer(false);
      onNotify('success', 'Gallery settings saved');
    } catch (err: unknown) {
      onNotify('error', 'Save failed', err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRemovePassword = async () => {
    await updateProjectAndGallerySettings(project, { newPassword: null });
    onNotify('info', 'Gallery password removed', 'Clients can now access directly via the link.');
  };

  const handleQuickResyncDrive = async () => {
    if (!gallery) return;
    const folderIds = project.driveFolderIds || [];
    const folderNames = project.driveFolderNames || [];
    if (folderIds.length === 0) {
      setShowDriveSyncModal(true);
      return;
    }

    setSyncingDrive(true);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await authorizeGoogleDrive({ forceReconnect: true });
        token = res.accessToken;
      }
      const allFiles = [];
      for (let i = 0; i < folderIds.length; i++) {
        const list = await listDriveImagesInFolder(
          token,
          folderIds[i],
          folderNames[i] || 'Google Drive',
          25
        );
        allFiles.push(...list);
      }
      const { added, skippedDuplicates } = await syncDriveFilesToProject({
        project,
        gallery,
        driveFiles: allFiles,
        folders: folderIds.map((id, i) => ({ id, name: folderNames[i] || 'Folder' })),
        driveAccessToken: token,
      });
      onNotify(
        'success',
        'Google Drive synchronized',
        `Added ${added} new photographs (${skippedDuplicates} existing files skipped).`
      );
    } catch (err: unknown) {
      onNotify(
        'error',
        'Drive sync failed',
        err instanceof Error ? err.message : 'Unable to sync folders.'
      );
    } finally {
      setSyncingDrive(false);
    }
  };

  const handleDownloadZip = async () => {
    setZipProgress('Preparing selected photographs...');
    try {
      let token = getDriveAccessToken();
      const needsDrive = photos.some(
        (p) => p.state === 'selected' && p.source === 'google_drive' && p.driveFileId
      );
      if (needsDrive && !token) {
        const authRes = await authorizeGoogleDrive();
        token = authRes.accessToken;
      }
      const res = await downloadSelectedPhotosZip({
        project: { ...project, submittedAt: gallery?.submittedAt || project.submittedAt },
        photos,
        driveAccessToken: token,
        onProgress: (done, total, file) => setZipProgress(`${done}/${total} · ${file}`),
      });
      onNotify(
        'success',
        'ZIP archive downloaded',
        `Included ${res.downloaded} selected original photo(s).`
      );
    } catch (err: unknown) {
      onNotify(
        'error',
        'ZIP download failed',
        err instanceof Error ? err.message : 'Unable to create ZIP archive.'
      );
    } finally {
      setZipProgress(null);
    }
  };

  const handleDeleteProject = async () => {
    try {
      await deleteProjectAndGallery(project);
      onNotify('info', 'Project deleted', `"${project.name}" and its gallery have been removed.`);
      onDeleted();
    } catch (err: unknown) {
      onNotify('error', 'Delete failed', err instanceof Error ? err.message : 'Unable to delete.');
    }
  };

  const isLocked = gallery?.isLocked ?? project.isLocked;
  const isEnabled = gallery?.isEnabled ?? project.galleryEnabled;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-1 p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
            aria-label="Back to projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 flex-wrap">
              <span>{project.category}</span>
              <span aria-hidden="true">·</span>
              <span>Client: {project.clientName}</span>
              {project.eventDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatShortDate(project.eventDate)}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span
                className={
                  isLocked
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 'text-[#9E7D4A] dark:text-[#C6A87C] font-medium'
                }
              >
                {isLocked ? 'Selection Submitted & Locked' : isEnabled ? 'Gallery Active' : 'Link Disabled'}
              </span>
            </div>
            <h1 className="font-serif text-3xl font-semibold mt-0.5">{project.name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onPreviewGallery(project.galleryToken)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview Client Gallery
          </button>
          <button
            type="button"
            onClick={handleQuickResyncDrive}
            disabled={syncingDrive}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingDrive ? 'animate-spin' : ''}`} />
            {project.driveFolderIds?.length ? 'Sync Drive' : 'Import Drive'}
          </button>
          <button
            type="button"
            onClick={handleToggleLock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            {isLocked ? <RotateCcw className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {isLocked ? 'Reopen Selection' : 'Lock Gallery'}
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsDrawer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Settings
          </button>
        </div>
      </div>

      {/* Live Project Stats + Progress */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total Photos', value: liveStats.total },
          { label: 'Selected', value: `${liveStats.selected} / ${liveStats.limit}`, highlight: true },
          { label: 'Rejected', value: liveStats.rejected },
          { label: 'Pending', value: liveStats.pending },
          { label: 'Completion', value: `${liveStats.pct}%`, highlight: true },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-4"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.label}</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                item.highlight ? 'text-[#9E7D4A] dark:text-[#C6A87C]' : ''
              }`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Client Gallery Link & Share Panel */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              <Link2 className="w-4 h-4 text-[#C6A87C]" />
              Private Client Gallery Link
              {gallery?.passwordRequired && (
                <span className="text-neutral-500 font-normal">· Password Protected</span>
              )}
              {gallery?.galleryExpiryDate && (
                <span className="text-neutral-500 font-normal">
                  · Expires {formatShortDate(gallery.galleryExpiryDate)}
                </span>
              )}
            </div>
            <p className="font-mono text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {galleryUrl}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => copyToClipboard('link', galleryUrl, 'Gallery link')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              Copy Link
            </button>
            <button
              type="button"
              onClick={() => copyToClipboard('wa', whatsappMessage, 'WhatsApp message')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {copiedKey === 'wa' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />}
              Copy WhatsApp Message
            </button>
            <a
              href={`https://wa.me/${(project.clientPhone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                whatsappMessage
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Share WhatsApp
            </a>
            <a
              href={`mailto:${encodeURIComponent(project.clientEmail || '')}?subject=${encodeURIComponent(
                `${project.name} — Private Photo Selection Gallery`
              )}&body=${encodeURIComponent(whatsappMessage)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </a>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <QrCode className="w-3.5 h-3.5" />
              QR Code
            </button>
            <button
              type="button"
              onClick={handleToggleGalleryEnabled}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {isEnabled ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {isEnabled ? 'Disable Link' : 'Re-enable Link'}
            </button>
          </div>
        </div>

        {/* Quick Export Strip */}
        <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-3 flex-wrap">
            <span>
              Drive Folders:{' '}
              <strong className="text-neutral-800 dark:text-neutral-200 font-medium">
                {project.driveFolderNames?.length ? project.driveFolderNames.join(', ') : 'None linked'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Last Activity: {formatTimestamp(gallery?.lastActivityAt || project.lastActivityAt)}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => exportPdfSelectionReport(project, photos, profile)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => exportCsvSelectionReport(project, photos)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => exportSelectedFilenames(project, photos)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Filenames
            </button>
            <button
              type="button"
              onClick={() => exportSelectedDriveFileIds(project, photos)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              File IDs
            </button>
            <button
              type="button"
              disabled={Boolean(zipProgress) || liveStats.selected === 0}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] disabled:opacity-40"
            >
              {zipProgress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {zipProgress || 'Download ZIP'}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Gallery Settings Drawer */}
      {showSettingsDrawer && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-[#C6A87C]/40 bg-white dark:bg-[#141417] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Project &amp; Gallery Controls</h3>
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(false)}
              className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-500">Selection Limit</label>
              <input
                type="number"
                min={1}
                value={limitInput}
                onChange={(e) => setLimitInput(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-500">Selection Deadline</label>
              <input
                type="date"
                value={deadlineInput}
                onChange={(e) => setDeadlineInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-500">Gallery Expiry</label>
              <input
                type="date"
                value={expiryInput}
                onChange={(e) => setExpiryInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-500">Set / Change Gallery Password</label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={gallery?.passwordRequired ? '•••••••• (set new)' : 'Set password'}
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowExtra}
                  onChange={(e) => setAllowExtra(e.target.checked)}
                  className="accent-[#C6A87C]"
                />
                Allow selections beyond limit
              </label>
              {gallery?.passwordRequired && (
                <button
                  type="button"
                  onClick={handleRemovePassword}
                  className="text-xs text-red-500 hover:underline"
                >
                  Remove gallery password
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Project
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
              >
                {savingSettings ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabs: All Photos / Selected / Rejected / Pending / Client Activity */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#16161A] overflow-x-auto">
          {(
            [
              ['all', `All Photos (${liveStats.total})`],
              ['selected', `Selected (${liveStats.selected})`],
              ['rejected', `Rejected (${liveStats.rejected})`],
              ['pending', `Pending (${liveStats.pending})`],
              ['activity', `Client Activity (${activities.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === key
                  ? 'bg-white dark:bg-[#24242A] text-neutral-950 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab !== 'activity' && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter filename..."
                className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'order' | 'filename' | 'state')}
              className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800"
            >
              <option value="order">Sort: Gallery Order</option>
              <option value="filename">Sort: Filename A–Z</option>
              <option value="state">Sort: Status</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'activity' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="text-sm font-semibold">Live Client &amp; Studio Activity</h3>
            </div>
            {activities.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                Activity events will appear here as soon as your client opens the gallery.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                {activities.map((act) => (
                  <div key={act.id} className="px-5 py-3.5 flex items-start justify-between gap-4 text-xs">
                    <div className="space-y-0.5">
                      <p className="text-neutral-900 dark:text-neutral-100">{act.message}</p>
                      <p className="text-[11px] text-neutral-500">
                        {act.actor === 'client' ? project.clientName : 'Photographer'} ·{' '}
                        {act.type.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-neutral-500 shrink-0">
                      {formatTimestamp(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="text-sm font-semibold">Immutable Submission Snapshots</h3>
            </div>
            {submissions.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500 space-y-1">
                <Clock className="w-6 h-6 mx-auto text-neutral-400 mb-2" />
                <p>No final submission received yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                {submissions.map((sub, idx) => (
                  <div key={sub.id} className="p-5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#9E7D4A] dark:text-[#C6A87C]">
                        Snapshot #{submissions.length - idx}
                      </span>
                      <span className="font-mono tabular-nums text-neutral-500">
                        {formatTimestamp(sub.submittedAt)}
                      </span>
                    </div>
                    <p className="font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                      Selected: {sub.selectedCount} · Rejected: {sub.rejectedCount} · Pending:{' '}
                      {sub.pendingCount}
                    </p>
                    {sub.note && (
                      <p className="text-neutral-600 dark:text-neutral-400 italic">
                        &ldquo;{sub.note}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-12 text-center space-y-3">
          <FolderSync className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-medium">No photographs in this view yet.</p>
          <button
            type="button"
            onClick={() => setShowDriveSyncModal(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
          >
            Import Photos from Google Drive
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {filteredPhotos.map((photo) => {
            const isSelected = photo.state === 'selected';
            const isRejected = photo.state === 'rejected';
            return (
              <div
                key={photo.id}
                className={`rounded-xl overflow-hidden border bg-white dark:bg-[#141417] ${
                  isSelected
                    ? 'border-[#C6A87C]'
                    : isRejected
                      ? 'border-red-500/40 opacity-75'
                      : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="relative aspect-[4/3] bg-neutral-200 dark:bg-neutral-900">
                  <img
                    src={photo.thumbnailUrl}
                    alt={photo.filename}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {(isSelected || isRejected) && (
                    <div
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-semibold ${
                        isSelected ? 'bg-[#C6A87C] text-[#0D0D0F]' : 'bg-red-600 text-white'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Rejected'}
                    </div>
                  )}
                </div>
                <div className="p-2.5 space-y-2">
                  <div>
                    <p className="text-xs font-medium truncate">{photo.filename}</p>
                    <p className="text-[10px] font-mono tabular-nums text-neutral-500">
                      {formatFileSize(photo.fileSize)}
                      {photo.folderName ? ` · ${photo.folderName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-neutral-200/70 dark:border-neutral-800/70">
                    <button
                      type="button"
                      onClick={() =>
                        handlePhotographerOverride(photo, isSelected ? 'pending' : 'selected')
                      }
                      className={`flex-1 py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                        isSelected
                          ? 'bg-[#C6A87C] text-[#0D0D0F]'
                          : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500'
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${isSelected ? 'fill-current' : ''}`} />
                      Select
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePhotographerOverride(photo, isRejected ? 'pending' : 'rejected')
                      }
                      className={`flex-1 py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                        isRejected
                          ? 'bg-red-600 text-white'
                          : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500'
                      }`}
                    >
                      <X className="w-3 h-3" />
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QR Code Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold">Client Gallery QR Code</h3>
              <button type="button" onClick={() => setShowQrModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 rounded-xl bg-white inline-block mx-auto border border-neutral-200">
              <QRCodeSVG value={galleryUrl} size={200} level="M" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">{project.name}</p>
              <p className="text-xs text-neutral-500">
                Scan with any phone camera to open the private client selection portal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyToClipboard('qrlink', galleryUrl, 'Gallery link')}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
            >
              Copy Private Link
            </button>
          </div>
        </div>
      )}

      {/* Drive Sync Modal */}
      {showDriveSyncModal && gallery && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-4xl w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6] dark:bg-[#0D0D0F] p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-semibold">
                Import Google Drive Folders into {project.name}
              </h3>
              <button type="button" onClick={() => setShowDriveSyncModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <DriveBrowser
              uid={profile.uid}
              userEmail={profile.email}
              driveConnection={driveConnection}
              onDriveConnectionChange={onDriveConnectionChange}
              mode="picker"
              onSelectionConfirm={async (folders, files) => {
                const token = getDriveAccessToken();
                if (!token) return;
                const res = await syncDriveFilesToProject({
                  project,
                  gallery,
                  driveFiles: files,
                  folders,
                  driveAccessToken: token,
                });
                setShowDriveSyncModal(false);
                onNotify(
                  'success',
                  'Google Drive import complete',
                  `Imported ${res.added} new photo(s) (${res.skippedDuplicates} duplicates skipped).`
                );
              }}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}

      {/* Delete Project Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-4">
            <h3 className="font-serif text-2xl font-semibold">Delete Project?</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              This will permanently remove &ldquo;{project.name}&rdquo; and disable its private client gallery link. Your original files in Google Drive will not be touched.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
