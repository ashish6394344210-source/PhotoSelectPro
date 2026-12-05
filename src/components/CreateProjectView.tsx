import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  FolderCheck,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  DriveApiFile,
  DriveConnection,
  EVENT_CATEGORIES,
  PhotographerProfile,
} from '../types';
import { DriveBrowser } from './DriveBrowser';
import { createProjectWithGallery } from '../lib/firestoreService';
import { getDriveAccessToken } from '../lib/firebase';

interface CreateProjectViewProps {
  profile: PhotographerProfile;
  driveConnection: DriveConnection | null;
  onDriveConnectionChange: (conn: DriveConnection | null) => void;
  initialDriveFolders?: { id: string; name: string }[];
  initialDriveFiles?: DriveApiFile[];
  onCancel: () => void;
  onCreated: (projectId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function CreateProjectView({
  profile,
  driveConnection,
  onDriveConnectionChange,
  initialDriveFolders = [],
  initialDriveFiles = [],
  onCancel,
  onCreated,
  onNotify,
}: CreateProjectViewProps) {
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [category, setCategory] = useState<string>('Wedding');
  const [eventDate, setEventDate] = useState('');
  const [description, setDescription] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [selectionLimit, setSelectionLimit] = useState<number>(200);
  const [allowExtraSelections, setAllowExtraSelections] = useState(false);
  const [selectionDeadline, setSelectionDeadline] = useState('');
  const [galleryExpiryDate, setGalleryExpiryDate] = useState('');
  const [galleryPassword, setGalleryPassword] = useState('');

  const [photoSource, setPhotoSource] = useState<'drive' | 'sample'>(
    initialDriveFiles.length > 0 ? 'drive' : 'drive'
  );
  const [selectedFolders, setSelectedFolders] = useState<{ id: string; name: string }[]>(
    initialDriveFolders
  );
  const [driveFiles, setDriveFiles] = useState<DriveApiFile[]>(initialDriveFiles);
  const [showDrivePicker, setShowDrivePicker] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !clientName.trim()) {
      setError('Project Name and Client Name are required.');
      return;
    }
    if (selectionLimit < 1) {
      setError('Selection limit must be at least 1 photograph.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await createProjectWithGallery({
        photographerId: profile.uid,
        profile,
        name: name.trim(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        category,
        eventDate,
        description: description.trim(),
        welcomeMessage: welcomeMessage.trim(),
        selectionLimit: Number(selectionLimit),
        allowExtraSelections,
        selectionDeadline,
        galleryExpiryDate,
        galleryPassword: galleryPassword.trim() || undefined,
        driveFolders: photoSource === 'drive' ? selectedFolders : [],
        driveFiles: photoSource === 'drive' ? driveFiles : [],
        driveAccessToken: getDriveAccessToken(),
        useSampleShowcase: photoSource === 'sample',
        onImportProgress: (done, total) => setImportProgress({ done, total }),
      });

      onNotify(
        'success',
        'Project & private gallery created',
        `${name.trim()} is live and ready to share with ${clientName.trim()}.`
      );
      onCreated(result.projectId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to create project.';
      setError(msg);
      onNotify('error', 'Project creation failed', msg);
    } finally {
      setSubmitting(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Back to projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-serif text-3xl font-semibold">Create New Project</h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Configure client details, album selection limits, and private gallery access.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Project & Client Information */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-5">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-[#F5F5F3]">
            01. Project &amp; Client Details
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Satyam & Shashi Wedding"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Event Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Client Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Satyam Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-neutral-400" /> Event Date
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Client Email (private, studio-only)
              </label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="client@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Client Phone / WhatsApp (private, studio-only)
              </label>
              <input
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Project Description (internal notes)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Package deliverables, album spread count, ceremony notes..."
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Client Welcome Message (shown at top of gallery)
              </label>
              <textarea
                rows={3}
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                placeholder="Your wedding photographs are ready! Tap the heart icon on your favorite frames for the final album."
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Selection Rules & Security */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-5">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-[#F5F5F3]">
            02. Selection Limits, Deadlines &amp; Gallery Access
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Client Selection Limit *
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={selectionLimit}
                onChange={(e) => setSelectionLimit(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono tabular-nums bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Selection Deadline
              </label>
              <input
                type="date"
                value={selectionDeadline}
                onChange={(e) => setSelectionDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Gallery Expiry Date
              </label>
              <input
                type="date"
                value={galleryExpiryDate}
                onChange={(e) => setGalleryExpiryDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-neutral-400" /> Gallery Password (optional)
              </label>
              <input
                type="password"
                value={galleryPassword}
                onChange={(e) => setGalleryPassword(e.target.value)}
                placeholder="Leave blank for open link"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={allowExtraSelections}
              onChange={(e) => setAllowExtraSelections(e.target.checked)}
              className="rounded border-neutral-400 accent-[#C6A87C]"
            />
            Allow client to select additional photographs beyond the target limit
          </label>
        </div>

        {/* Section 3: Photograph Source (Google Drive Folder Import or Local Showcase) */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                03. Photograph Source
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Import folders directly from your authorized Google Drive account, or test with local editorial sample portraits.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#0D0D0F] w-fit">
              <button
                type="button"
                onClick={() => setPhotoSource('drive')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  photoSource === 'drive'
                    ? 'bg-white dark:bg-[#222228] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-500'
                }`}
              >
                Google Drive Folders
              </button>
              <button
                type="button"
                onClick={() => setPhotoSource('sample')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  photoSource === 'sample'
                    ? 'bg-white dark:bg-[#222228] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-500'
                }`}
              >
                Local Sample Showcase (8 Photos)
              </button>
            </div>
          </div>

          {photoSource === 'drive' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6] dark:bg-[#0D0D0F] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {selectedFolders.length > 0 ? (
                    <FolderCheck className="w-5 h-5 text-[#C6A87C] shrink-0" />
                  ) : (
                    <HardDrive className="w-5 h-5 text-neutral-400 shrink-0" />
                  )}
                  <div className="text-xs">
                    {selectedFolders.length > 0 ? (
                      <>
                        <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {selectedFolders.map((f) => f.name).join(', ')}
                        </p>
                        <p className="text-neutral-500 font-mono tabular-nums">
                          {driveFiles.length} photographs ready to import
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-medium text-neutral-700 dark:text-neutral-300">
                          No Google Drive folders selected yet
                        </p>
                        <p className="text-neutral-500">
                          You can pick Drive folders now or create the project and sync Drive folders later.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDrivePicker((v) => !v)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  {showDrivePicker ? 'Hide Drive Browser' : 'Browse Google Drive'}
                </button>
              </div>

              {showDrivePicker && (
                <DriveBrowser
                  uid={profile.uid}
                  userEmail={profile.email}
                  driveConnection={driveConnection}
                  onDriveConnectionChange={onDriveConnectionChange}
                  mode="picker"
                  selectedFolders={selectedFolders}
                  onSelectionConfirm={(folders, files) => {
                    setSelectedFolders(folders);
                    setDriveFiles(files);
                    setShowDrivePicker(false);
                    onNotify(
                      'success',
                      'Folders staged for import',
                      `${files.length} photographs across ${folders.length} folder(s).`
                    );
                  }}
                  onNotify={onNotify}
                />
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[#C6A87C]/35 bg-[#C6A87C]/5 flex items-start gap-3 text-xs">
              <Sparkles className="w-4 h-4 text-[#C6A87C] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                  Local Editorial Wedding Showcase (8 sample photographs)
                </p>
                <p className="text-neutral-600 dark:text-neutral-400">
                  Populates this project with local studio-generated editorial images so you can test the private client gallery, Like/Reject states, selection limits, and PDF/CSV/ZIP exports immediately. You can still sync real Google Drive folders into this project anytime.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Submit Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="text-xs text-neutral-500">
            {importProgress ? (
              <span className="font-mono tabular-nums text-[#C6A87C]">
                Caching secure Drive previews: {importProgress.done} / {importProgress.total}...
              </span>
            ) : (
              <span>A unique, unguessable private client gallery URL will be generated automatically.</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              {submitting ? 'Creating Project...' : 'Create Project & Generate Link'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
