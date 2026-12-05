import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Hash,
  ListChecks,
  Loader2,
  BarChart3,
} from 'lucide-react';
import { GalleryPhoto, PhotographerProfile, Project } from '../types';
import { fetchGalleryPhotos, formatShortDate } from '../lib/firestoreService';
import {
  downloadSelectedPhotosZip,
  exportCsvSelectionReport,
  exportPdfSelectionReport,
  exportSelectedDriveFileIds,
  exportSelectedFilenames,
} from '../lib/exportUtils';
import { formatFileSize } from '../lib/drive';
import { authorizeGoogleDrive, getDriveAccessToken } from '../lib/firebase';

interface ReportsAndExportsViewProps {
  projects: Project[];
  profile: PhotographerProfile;
  onOpenProject: (projectId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function ReportsAndExportsView({
  projects,
  profile,
  onOpenProject,
  onNotify,
}: ReportsAndExportsViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [zipStatus, setZipStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (!activeProject) {
      setPhotos([]);
      return;
    }
    setLoadingPhotos(true);
    fetchGalleryPhotos(activeProject.galleryToken)
      .then(setPhotos)
      .catch(() => setPhotos([]))
      .finally(() => setLoadingPhotos(false));
  }, [activeProject?.galleryToken]);

  const stats = useMemo(() => {
    const selected = photos.filter((p) => p.state === 'selected');
    const rejected = photos.filter((p) => p.state === 'rejected');
    const pending = photos.filter((p) => p.state === 'pending');
    const total = photos.length;
    const limit = activeProject?.selectionLimit || 1;
    const pct = Math.min(100, Math.round((selected.length / limit) * 100));
    return { selected, rejected, pending, total, limit, pct };
  }, [photos, activeProject]);

  const handleZipDownload = async () => {
    if (!activeProject) return;
    setZipStatus('Preparing archive...');
    try {
      let token = getDriveAccessToken();
      const needsDrive = stats.selected.some((p) => p.source === 'google_drive' && p.driveFileId);
      if (needsDrive && !token) {
        const res = await authorizeGoogleDrive();
        token = res.accessToken;
      }
      const res = await downloadSelectedPhotosZip({
        project: activeProject,
        photos,
        driveAccessToken: token,
        onProgress: (done, total, file) => setZipStatus(`${done}/${total} · ${file}`),
      });
      onNotify(
        'success',
        'ZIP download complete',
        `Packaged ${res.downloaded} original selected photo(s).`
      );
    } catch (err: unknown) {
      onNotify(
        'error',
        'ZIP archive failed',
        err instanceof Error ? err.message : 'Unable to package selected photographs.'
      );
    } finally {
      setZipStatus(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Selection Reports &amp; Exports</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Generate client sign-off PDFs, Lightroom filename lists, CSV logs, and on-demand ZIP archives of selected originals.
          </p>
        </div>

        {projects.length > 0 && (
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-white dark:bg-[#141417] border border-neutral-300 dark:border-neutral-700 min-w-[240px]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.clientName})
              </option>
            ))}
          </select>
        )}
      </div>

      {!activeProject ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-14 text-center space-y-2">
          <BarChart3 className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-medium">No projects available for reporting yet.</p>
          <p className="text-xs text-neutral-500">
            Create a project and collect client selections to generate reports and exports.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Photographs', value: stats.total },
              { label: 'Selected Photos', value: stats.selected.length, accent: true },
              { label: 'Rejected Photos', value: stats.rejected.length },
              { label: 'Pending Photos', value: stats.pending.length },
              { label: 'Selection Progress', value: `${stats.pct}%`, accent: true },
              {
                label: 'Submission Date',
                value: activeProject.submittedAt
                  ? formatShortDate(activeProject.submittedAt)
                  : 'In Progress',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-4"
              >
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{card.label}</p>
                <p
                  className={`font-mono tabular-nums text-xl font-semibold mt-1 truncate ${
                    card.accent ? 'text-[#9E7D4A] dark:text-[#C6A87C]' : ''
                  }`}
                >
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          {/* Export Action Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => {
                exportPdfSelectionReport(activeProject, photos, profile);
                onNotify('success', 'PDF report exported');
              }}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] hover:border-[#C6A87C] text-left space-y-2 transition-colors"
            >
              <FileText className="w-5 h-5 text-[#C6A87C]" />
              <div>
                <p className="text-xs font-semibold">PDF Selection Report</p>
                <p className="text-[11px] text-neutral-500">Studio-branded summary &amp; list</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                exportCsvSelectionReport(activeProject, photos);
                onNotify('success', 'CSV report exported');
              }}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] hover:border-[#C6A87C] text-left space-y-2 transition-colors"
            >
              <FileSpreadsheet className="w-5 h-5 text-[#C6A87C]" />
              <div>
                <p className="text-xs font-semibold">CSV Selection Report</p>
                <p className="text-[11px] text-neutral-500">Full status &amp; metadata sheet</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                exportSelectedFilenames(activeProject, photos);
                onNotify('success', 'Selected filenames exported');
              }}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] hover:border-[#C6A87C] text-left space-y-2 transition-colors"
            >
              <ListChecks className="w-5 h-5 text-[#C6A87C]" />
              <div>
                <p className="text-xs font-semibold">Selected Filenames</p>
                <p className="text-[11px] text-neutral-500">Ready for Lightroom filter</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                exportSelectedDriveFileIds(activeProject, photos);
                onNotify('success', 'Selected File IDs exported');
              }}
              className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] hover:border-[#C6A87C] text-left space-y-2 transition-colors"
            >
              <Hash className="w-5 h-5 text-[#C6A87C]" />
              <div>
                <p className="text-xs font-semibold">Selected Drive File IDs</p>
                <p className="text-[11px] text-neutral-500">API &amp; archival automation IDs</p>
              </div>
            </button>

            <button
              type="button"
              disabled={Boolean(zipStatus) || stats.selected.length === 0}
              onClick={handleZipDownload}
              className="p-4 rounded-2xl border border-[#C6A87C]/60 bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-45 text-left space-y-2 transition-opacity"
            >
              {zipStatus ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
              <div>
                <p className="text-xs font-semibold">
                  {zipStatus || 'Download Selected ZIP'}
                </p>
                <p className="text-[11px] opacity-80">On-demand archive from Drive</p>
              </div>
            </button>
          </div>

          {/* Selected Photographs Table */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold">
                  Final Selected Photographs ({stats.selected.length})
                </h2>
                <p className="text-xs text-neutral-500">
                  {activeProject.name} · Client: {activeProject.clientName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenProject(activeProject.id)}
                className="text-xs font-medium text-[#9E7D4A] dark:text-[#C6A87C] hover:underline"
              >
                Open Full Project
              </button>
            </div>

            {loadingPhotos ? (
              <div className="p-10 text-center text-xs text-neutral-500 flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#C6A87C]" />
                Loading selection records...
              </div>
            ) : stats.selected.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                No photographs have been selected in this project yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                      <th className="py-3 px-6 font-medium">#</th>
                      <th className="py-3 px-4 font-medium">Preview</th>
                      <th className="py-3 px-4 font-medium">Filename</th>
                      <th className="py-3 px-4 font-medium">Folder</th>
                      <th className="py-3 px-4 font-medium">Drive File ID</th>
                      <th className="py-3 px-6 font-medium text-right">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                    {stats.selected.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                        <td className="py-2.5 px-6 font-mono tabular-nums text-neutral-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <img
                            src={p.thumbnailUrl}
                            alt={p.filename}
                            referrerPolicy="no-referrer"
                            className="w-12 h-9 rounded object-cover border border-neutral-200 dark:border-neutral-800"
                          />
                        </td>
                        <td className="py-2.5 px-4 font-medium">{p.filename}</td>
                        <td className="py-2.5 px-4 text-neutral-500">{p.folderName || 'Gallery'}</td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-neutral-500">
                          {p.driveFileId || 'Local Showcase'}
                        </td>
                        <td className="py-2.5 px-6 text-right font-mono tabular-nums text-neutral-500">
                          {formatFileSize(p.fileSize)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
