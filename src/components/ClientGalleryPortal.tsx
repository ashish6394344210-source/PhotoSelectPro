import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Instagram,
  Loader2,
  Lock,
  Maximize2,
  Moon,
  Search,
  Send,
  Sun,
  X,
  XCircle,
} from 'lucide-react';
import { Gallery, GalleryPhoto, PhotoState } from '../types';
import {
  createNotification,
  formatShortDate,
  hashPasswordSha256,
  logGalleryActivity,
  setPhotoSelectionState,
  submitFinalClientSelection,
  subscribeGallery,
  subscribeGalleryPhotos,
} from '../lib/firestoreService';

interface ClientGalleryPortalProps {
  galleryToken: string;
  isPreviewMode?: boolean;
  onExitPreview?: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const PAGE_SIZE = 48;

export function ClientGalleryPortal({
  galleryToken,
  isPreviewMode = false,
  onExitPreview,
  theme,
  onToggleTheme,
}: ClientGalleryPortalProps) {
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Password gate
  const [unlocked, setUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Filters & pagination
  const [filterTab, setFilterTab] = useState<'all' | PhotoState>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Lightbox
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Selection mutation state & feedback
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'warning' | 'success' | 'error';
    text: string;
  } | null>(null);

  // Final submission modal
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [clientNote, setClientNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openedLoggedRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsubGallery = subscribeGallery(
      galleryToken,
      (data) => {
        setGallery(data);
        setLoading(false);
        if (data && !data.passwordRequired) {
          setUnlocked(true);
        }
      },
      () => {
        setLoadError('This private gallery link could not be found or is no longer accessible.');
        setLoading(false);
      }
    );

    const unsubPhotos = subscribeGalleryPhotos(
      galleryToken,
      (list) => setPhotos(list),
      () => {}
    );

    return () => {
      unsubGallery();
      unsubPhotos();
    };
  }, [galleryToken]);

  // Log client gallery open once per session (skip in photographer preview)
  useEffect(() => {
    if (!gallery || !unlocked || isPreviewMode || openedLoggedRef.current || !gallery.isEnabled) {
      return;
    }
    openedLoggedRef.current = true;
    logGalleryActivity({
      galleryToken: gallery.galleryToken,
      projectId: gallery.projectId,
      photographerId: gallery.photographerId,
      actor: 'client',
      type: 'gallery_opened',
      message: `${gallery.clientName} opened the private gallery.`,
    }).catch(() => {});

    createNotification({
      photographerId: gallery.photographerId,
      projectId: gallery.projectId,
      galleryToken: gallery.galleryToken,
      projectName: gallery.projectName,
      clientName: gallery.clientName,
      type: 'gallery_opened',
      title: `${gallery.clientName} opened gallery`,
      message: `${gallery.clientName} is viewing ${gallery.projectName}.`,
    }).catch(() => {});
  }, [gallery, unlocked, isPreviewMode]);

  const showBanner = useCallback((type: 'warning' | 'success' | 'error', text: string) => {
    setBannerMessage({ type, text });
    setTimeout(() => {
      setBannerMessage((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const counts = useMemo(() => {
    let selected = 0;
    let rejected = 0;
    let pending = 0;
    for (const p of photos) {
      if (p.state === 'selected') selected += 1;
      else if (p.state === 'rejected') rejected += 1;
      else pending += 1;
    }
    const total = photos.length || gallery?.totalPhotos || 0;
    const limit = gallery?.selectionLimit || 1;
    const remaining = Math.max(0, limit - selected);
    const progress = Math.min(100, Math.round((selected / limit) * 100));
    return { total, selected, rejected, pending, limit, remaining, progress };
  }, [photos, gallery]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return photos.filter((p) => {
      if (filterTab !== 'all' && p.state !== filterTab) return false;
      if (q && !p.filename.toLowerCase().includes(q) && !(p.folderName || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [photos, filterTab, searchQuery]);

  const visiblePhotos = useMemo(
    () => filteredPhotos.slice(0, visibleCount),
    [filteredPhotos, visibleCount]
  );

  const isExpired = useMemo(() => {
    if (!gallery?.galleryExpiryDate) return false;
    const exp = new Date(gallery.galleryExpiryDate);
    if (Number.isNaN(exp.getTime())) return false;
    exp.setHours(23, 59, 59, 999);
    return Date.now() > exp.getTime();
  }, [gallery?.galleryExpiryDate]);

  const isReadOnly = Boolean(!gallery || !gallery.isEnabled || gallery.isLocked || isExpired);

  const handleToggleState = useCallback(
    async (photo: GalleryPhoto, targetState: 'selected' | 'rejected') => {
      if (!gallery) return;
      if (gallery.isLocked) {
        showBanner('warning', 'Selections have already been submitted and locked by your photographer.');
        return;
      }
      if (!gallery.isEnabled || isExpired) {
        showBanner('warning', 'This gallery is currently closed for editing.');
        return;
      }

      const nextState: PhotoState = photo.state === targetState ? 'pending' : targetState;

      if (
        nextState === 'selected' &&
        !gallery.allowExtraSelections &&
        counts.selected >= gallery.selectionLimit
      ) {
        showBanner(
          'warning',
          `You have reached your maximum selection limit of ${gallery.selectionLimit} photographs.`
        );
        return;
      }

      setBusyPhotoId(photo.id);
      try {
        await setPhotoSelectionState({
          gallery,
          photo,
          nextState,
          allPhotos: photos,
          actor: 'client',
        });
      } catch (err: unknown) {
        showBanner(
          'error',
          err instanceof Error ? err.message : 'Unable to save selection change.'
        );
      } finally {
        setBusyPhotoId(null);
      }
    },
    [gallery, isExpired, counts.selected, photos, showBanner]
  );

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) =>
          i === null ? null : Math.min(filteredPhotos.length - 1, i + 1)
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
      } else if ((e.key === 'l' || e.key === 'L') && filteredPhotos[lightboxIndex]) {
        handleToggleState(filteredPhotos[lightboxIndex], 'selected');
      } else if ((e.key === 'r' || e.key === 'R') && filteredPhotos[lightboxIndex]) {
        handleToggleState(filteredPhotos[lightboxIndex], 'rejected');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, filteredPhotos, handleToggleState]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gallery) return;
    setPasswordError(null);
    const hashed = await hashPasswordSha256(passwordInput);
    if (hashed === gallery.passwordHash) {
      setUnlocked(true);
    } else {
      setPasswordError('Incorrect gallery password. Please check with your photographer.');
    }
  };

  const handleConfirmFinalSubmission = async () => {
    if (!gallery) return;
    setSubmitting(true);
    try {
      await submitFinalClientSelection({
        gallery,
        photos,
        note: clientNote,
      });
      setShowSubmitModal(false);
      showBanner(
        'success',
        'Your final photo selections have been submitted and sent to your photographer.'
      );
    } catch (err: unknown) {
      showBanner(
        'error',
        err instanceof Error ? err.message : 'Unable to submit selections right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#C6A87C]" />
        <p className="text-xs text-neutral-500">Opening private gallery...</p>
      </div>
    );
  }

  if (loadError || !gallery) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] p-6">
        <div className="max-w-md w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-8 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-[#C6A87C]" />
          <h1 className="font-serif text-2xl font-semibold">Private Gallery Unavailable</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            {loadError || 'This gallery link is invalid or has been removed by the studio.'}
          </p>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
            >
              Return to Studio
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!gallery.isEnabled && !isPreviewMode) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] p-6">
        <div className="max-w-md w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-8 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-[#C6A87C]" />
          <p className="text-xs tracking-[0.18em] text-[#9E7D4A] dark:text-[#C6A87C]">
            {gallery.studioName}
          </p>
          <h1 className="font-serif text-2xl font-semibold">Gallery Link Disabled</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            This private gallery is currently paused by {gallery.studioName}. Please contact your photographer to re-enable access.
          </p>
        </div>
      </div>
    );
  }

  // Optional Password Gate
  if (gallery.passwordRequired && !unlocked && !isPreviewMode) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D0D0F] text-[#F5F5F3] p-6">
        <div className="max-w-md w-full rounded-2xl border border-neutral-800 bg-[#141417] p-8 space-y-6">
          <div className="text-center space-y-2">
            {gallery.studioLogoUrl ? (
              <img
                src={gallery.studioLogoUrl}
                alt={gallery.studioName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover mx-auto border border-[#C6A87C]/40"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#1A1A1F] border border-[#C6A87C]/40 flex items-center justify-center mx-auto">
                <Camera className="w-5 h-5 text-[#C6A87C]" />
              </div>
            )}
            <p className="text-xs tracking-[0.18em] text-[#C6A87C]">{gallery.studioName}</p>
            <h1 className="font-serif text-3xl font-semibold">{gallery.projectName}</h1>
            <p className="text-xs text-neutral-400">
              Enter the private access password provided by your photographer.
            </p>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <input
              type="password"
              required
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Gallery password"
              className="w-full px-4 py-3 rounded-xl text-sm bg-[#0D0D0F] border border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
            />
            {passwordError && (
              <p className="text-xs text-red-400">{passwordError}</p>
            )}
            <button
              type="submit"
              className="w-full py-3 rounded-xl text-sm font-semibold bg-[#C6A87C] text-[#0D0D0F] hover:opacity-90 transition-opacity"
            >
              Unlock Private Gallery
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeLightboxPhoto =
    lightboxIndex !== null ? filteredPhotos[lightboxIndex] || null : null;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3]">
      {/* Compact Sticky Top Selection Bar (keeps mobile sticky height < 12% of viewport) */}
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 dark:border-neutral-800/80 bg-[#FAF9F6]/95 dark:bg-[#0D0D0F]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {isPreviewMode && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            {gallery.studioLogoUrl ? (
              <img
                src={gallery.studioLogoUrl}
                alt={gallery.studioName}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-md object-cover border border-[#C6A87C]/40 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-md bg-neutral-900 dark:bg-[#1A1A1F] border border-[#C6A87C]/40 flex items-center justify-center shrink-0">
                <Camera className="w-3.5 h-3.5 text-[#C6A87C]" />
              </div>
            )}
            <span className="font-serif font-semibold text-base truncate">
              {gallery.studioName}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
              <span className="font-semibold text-[#9E7D4A] dark:text-[#C6A87C]">
                {counts.selected}
              </span>
              <span className="text-neutral-400"> / {counts.limit}</span>
              <span className="hidden sm:inline text-neutral-400"> · {counts.progress}%</span>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {gallery.isLocked ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4" />
                Submitted
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                disabled={isReadOnly}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Selection
              </button>
            )}
          </div>
        </div>
        {/* Hairline Selection Progress Track */}
        <div className="h-[2px] w-full bg-neutral-200 dark:bg-neutral-800">
          <div
            className="h-full bg-[#C6A87C] transition-all duration-300"
            style={{ width: `${counts.progress}%` }}
          />
        </div>
      </header>

      {/* Toast / Limit Notification Banner */}
      {bannerMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-lg text-xs font-medium flex items-start gap-2.5 bg-white dark:bg-[#18181D] border-neutral-200 dark:border-neutral-700">
          {bannerMessage.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          ) : bannerMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{bannerMessage.text}</span>
        </div>
      )}

      {/* Editorial Client Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 flex-wrap">
              <span className="text-[#9E7D4A] dark:text-[#C6A87C] font-medium">
                {gallery.studioName}
              </span>
              {gallery.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{gallery.category}</span>
                </>
              )}
              {gallery.eventDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatShortDate(gallery.eventDate)}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Prepared for {gallery.clientName}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-neutral-950 dark:text-[#F5F5F3]">
              {gallery.projectName}
            </h1>
            {gallery.welcomeMessage && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {gallery.welcomeMessage}
              </p>
            )}
          </div>

          {(gallery.studioWebsite || gallery.studioInstagram) && (
            <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400 shrink-0">
              {gallery.studioInstagram && /^https?:\/\//i.test(gallery.studioInstagram) && (
                <a
                  href={gallery.studioInstagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#C6A87C] transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5" /> Instagram
                </a>
              )}
              {gallery.studioWebsite && /^https?:\/\//i.test(gallery.studioWebsite) && (
                <a
                  href={gallery.studioWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#C6A87C] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Website
                </a>
              )}
            </div>
          )}
        </div>

        {/* Locked / Submitted Banner */}
        {gallery.isLocked && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Final selection submitted ({counts.selected} photographs selected). Editing is now locked. Contact {gallery.studioName} if you need to reopen selection.
              </span>
            </div>
            {gallery.submittedAt && (
              <span className="font-mono tabular-nums shrink-0 opacity-80">
                {new Date(gallery.submittedAt).toLocaleString()}
              </span>
            )}
          </div>
        )}

        {isExpired && !gallery.isLocked && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              This gallery expired on {formatShortDate(gallery.galleryExpiryDate)}. Photographs remain viewable, while selection edits are closed.
            </span>
          </div>
        )}

        {/* Live Selection Statistics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2">
          {[
            { label: 'Total Photos', value: counts.total },
            { label: 'Selected', value: counts.selected, accent: true },
            { label: 'Rejected', value: counts.rejected },
            { label: 'Pending', value: counts.pending },
            { label: 'Required', value: counts.limit },
            { label: 'Remaining', value: counts.remaining },
            { label: 'Progress', value: `${counts.progress}%`, accent: true },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] px-3.5 py-3"
            >
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{stat.label}</p>
              <p
                className={`font-mono tabular-nums text-lg font-semibold mt-0.5 ${
                  stat.accent
                    ? 'text-[#9E7D4A] dark:text-[#C6A87C]'
                    : 'text-neutral-950 dark:text-[#F5F5F3]'
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Filter Bar & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#16161A] w-fit">
            {(
              [
                ['all', `All (${counts.total})`],
                ['selected', `Selected (${counts.selected})`],
                ['rejected', `Rejected (${counts.rejected})`],
                ['pending', `Pending (${counts.pending})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFilterTab(key);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  filterTab === key
                    ? 'bg-white dark:bg-[#24242A] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filename or folder..."
              className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C6A87C]"
            />
          </div>
        </div>
      </section>

      {/* Responsive Photo Grid (2 cols mobile, 3 tablet, 4-5 desktop) */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        {filteredPhotos.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-14 text-center space-y-2">
            <Camera className="w-8 h-8 mx-auto text-neutral-400" />
            <p className="text-sm font-medium">No photographs match this filter.</p>
            <p className="text-xs text-neutral-500">
              Try switching tabs or clearing your filename search.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
              {visiblePhotos.map((photo, idx) => {
                const isSelected = photo.state === 'selected';
                const isRejected = photo.state === 'rejected';
                const isBusy = busyPhotoId === photo.id;

                return (
                  <div
                    key={photo.id}
                    className={`group rounded-xl overflow-hidden border transition-all bg-white dark:bg-[#141417] ${
                      isSelected
                        ? 'border-[#C6A87C] ring-1 ring-[#C6A87C]/60'
                        : isRejected
                          ? 'border-red-500/40 opacity-70'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                    }`}
                  >
                    <div
                      onClick={() => setLightboxIndex(idx)}
                      className="relative aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden cursor-pointer"
                    >
                      <img
                        src={photo.thumbnailUrl}
                        alt={photo.filename}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIndex(idx);
                        }}
                        aria-label={`Preview ${photo.filename}`}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/80"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>

                      {/* State Text + Icon Indicator */}
                      {(isSelected || isRejected) && (
                        <div
                          className={`absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            isSelected
                              ? 'bg-[#C6A87C] text-[#0D0D0F]'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Heart className="w-3 h-3 fill-current" /> Selected
                            </>
                          ) : (
                            <>
                              <X className="w-3 h-3" /> Rejected
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate text-neutral-900 dark:text-neutral-100">
                          {photo.filename}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-neutral-500">
                          #{photo.sortOrder}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isReadOnly || isBusy}
                          onClick={() => handleToggleState(photo, 'selected')}
                          aria-label={`Select ${photo.filename}`}
                          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40 ${
                            isSelected
                              ? 'bg-[#C6A87C] text-[#0D0D0F]'
                              : 'bg-neutral-100 dark:bg-[#1E1E24] text-neutral-600 dark:text-neutral-300 hover:text-[#C6A87C]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isSelected ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          disabled={isReadOnly || isBusy}
                          onClick={() => handleToggleState(photo, 'rejected')}
                          aria-label={`Reject ${photo.filename}`}
                          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40 ${
                            isRejected
                              ? 'bg-red-600 text-white'
                              : 'bg-neutral-100 dark:bg-[#1E1E24] text-neutral-600 dark:text-neutral-300 hover:text-red-500'
                          }`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleCount < filteredPhotos.length && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  Load More Photographs ({filteredPhotos.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Fullscreen Lightbox Viewer */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col"
          role="dialog"
          aria-modal="true"
        >
          <div className="h-14 px-4 sm:px-6 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono tabular-nums text-xs text-[#C6A87C] shrink-0">
                {lightboxIndex + 1} / {filteredPhotos.length}
              </span>
              <span className="text-xs sm:text-sm font-medium truncate">
                {activeLightboxPhoto.filename}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-[11px] text-neutral-400 mr-2">
                Keys: ← / → Navigate · L Select · R Reject · Esc Close
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 relative flex items-center justify-center p-4 sm:p-10 min-h-0">
            <button
              type="button"
              disabled={lightboxIndex === 0}
              onClick={() => setLightboxIndex((i) => (i !== null ? Math.max(0, i - 1) : null))}
              aria-label="Previous photo"
              className="absolute left-3 sm:left-6 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 flex items-center justify-center disabled:opacity-25"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <img
              src={activeLightboxPhoto.previewUrl}
              alt={activeLightboxPhoto.filename}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain rounded-lg select-none"
            />

            <button
              type="button"
              disabled={lightboxIndex >= filteredPhotos.length - 1}
              onClick={() =>
                setLightboxIndex((i) =>
                  i !== null ? Math.min(filteredPhotos.length - 1, i + 1) : null
                )
              }
              aria-label="Next photo"
              className="absolute right-3 sm:right-6 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 flex items-center justify-center disabled:opacity-25"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="h-16 px-4 sm:px-6 border-t border-white/10 flex items-center justify-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isReadOnly || busyPhotoId === activeLightboxPhoto.id}
              onClick={() => handleToggleState(activeLightboxPhoto, 'selected')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                activeLightboxPhoto.state === 'selected'
                  ? 'bg-[#C6A87C] text-[#0D0D0F]'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${
                  activeLightboxPhoto.state === 'selected' ? 'fill-current' : ''
                }`}
              />
              {activeLightboxPhoto.state === 'selected' ? 'Selected' : 'Like / Select'}
            </button>
            <button
              type="button"
              disabled={isReadOnly || busyPhotoId === activeLightboxPhoto.id}
              onClick={() => handleToggleState(activeLightboxPhoto, 'rejected')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                activeLightboxPhoto.state === 'rejected'
                  ? 'bg-red-600 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <X className="w-4 h-4" />
              {activeLightboxPhoto.state === 'rejected' ? 'Rejected' : 'Reject'}
            </button>
          </div>
        </div>
      )}

      {/* Submit Final Selection Confirmation Modal */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-semibold">Submit Final Selection?</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Once submitted, your final choices are saved as a permanent snapshot and sent to {gallery.studioName}. Editing will lock until the studio reopens it.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums text-xs">
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Total Photos</p>
                <p className="text-lg font-semibold mt-0.5">{counts.total}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-[#C6A87C]/50">
                <p className="text-[#9E7D4A] dark:text-[#C6A87C] font-sans text-[11px]">Selected Photos</p>
                <p className="text-lg font-semibold text-[#9E7D4A] dark:text-[#C6A87C] mt-0.5">
                  {counts.selected} / {counts.limit}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Rejected Photos</p>
                <p className="text-lg font-semibold mt-0.5">{counts.rejected}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Pending Photos</p>
                <p className="text-lg font-semibold mt-0.5">{counts.pending}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Optional Note for {gallery.studioName}
              </label>
              <textarea
                rows={3}
                value={clientNote}
                onChange={(e) => setClientNote(e.target.value)}
                placeholder="Any album cover preference or retouching notes..."
                className="w-full px-3.5 py-2 rounded-xl text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmFinalSubmission}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                {submitting ? 'Submitting...' : 'Confirm Final Selection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
