import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { GalleryPhoto, PhotographerProfile, Project } from '../types';
import { fetchAuthorizedDriveBlob, formatFileSize } from './drive';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'project';
}

function escapeCsv(val: string | number | undefined): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCsvSelectionReport(project: Project, photos: GalleryPhoto[]) {
  const headers = [
    'Order',
    'Filename',
    'Status',
    'Google Drive File ID',
    'Folder',
    'Dimensions',
    'File Size',
    'Source',
  ];
  const rows = photos.map((p, idx) => [
    idx + 1,
    p.filename,
    p.state.toUpperCase(),
    p.driveFileId || '',
    p.folderName || '',
    p.width && p.height ? `${p.width}x${p.height}` : '',
    formatFileSize(p.fileSize),
    p.source,
  ]);
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
    '\n'
  );
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${safeSlug(project.name)}_selection_report.csv`
  );
}

export function exportSelectedFilenames(project: Project, photos: GalleryPhoto[]) {
  const selected = photos.filter((p) => p.state === 'selected');
  const content = selected.map((p) => p.filename).join('\n');
  triggerDownload(
    new Blob([content], { type: 'text/plain;charset=utf-8;' }),
    `${safeSlug(project.name)}_selected_filenames.txt`
  );
}

export function exportSelectedDriveFileIds(project: Project, photos: GalleryPhoto[]) {
  const selected = photos.filter((p) => p.state === 'selected');
  const lines = selected.map((p) => `${p.driveFileId || p.id}\t${p.filename}`).join('\n');
  triggerDownload(
    new Blob([lines], { type: 'text/plain;charset=utf-8;' }),
    `${safeSlug(project.name)}_selected_file_ids.txt`
  );
}

export function exportPdfSelectionReport(
  project: Project,
  photos: GalleryPhoto[],
  profile?: PhotographerProfile | null
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;

  const selected = photos.filter((p) => p.state === 'selected');
  const rejected = photos.filter((p) => p.state === 'rejected');
  const pending = photos.filter((p) => p.state === 'pending');
  const pct =
    project.selectionLimit > 0
      ? Math.min(100, Math.round((selected.length / project.selectionLimit) * 100))
      : 0;

  // Header band
  doc.setFillColor(18, 18, 22);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setTextColor(198, 168, 124);
  doc.setFontSize(10);
  doc.text((profile?.studioName || 'PHOTOSELECT PRO').toUpperCase(), margin, 36);
  doc.setTextColor(245, 245, 243);
  doc.setFontSize(20);
  doc.text(project.name, margin, 64);
  doc.setTextColor(170, 170, 178);
  doc.setFontSize(10);
  doc.text(
    `Client: ${project.clientName}  |  Category: ${project.category}  |  Event Date: ${project.eventDate || 'TBD'}`,
    margin,
    86
  );

  // KPI strip
  let y = 138;
  doc.setTextColor(30, 30, 36);
  doc.setFontSize(12);
  doc.text('Selection Summary', margin, y);
  y += 18;

  const kpis = [
    ['Total Photos', String(photos.length)],
    ['Selected', String(selected.length)],
    ['Rejected', String(rejected.length)],
    ['Pending', String(pending.length)],
    ['Selection Target', `${selected.length} / ${project.selectionLimit} (${pct}%)`],
    ['Submission Date', project.submittedAt ? new Date(project.submittedAt).toLocaleString() : 'In Progress'],
  ];

  doc.setFontSize(10);
  kpis.forEach(([label, val], idx) => {
    const col = idx % 2 === 0 ? margin : pageWidth / 2 + 12;
    const rowY = y + Math.floor(idx / 2) * 24;
    doc.setTextColor(110, 110, 118);
    doc.text(`${label}:`, col, rowY);
    doc.setTextColor(20, 20, 24);
    doc.text(val, col + 108, rowY);
  });

  y += 96;
  doc.setDrawColor(215, 212, 205);
  doc.line(margin, y, pageWidth - margin, y);
  y += 24;

  doc.setFontSize(12);
  doc.setTextColor(20, 20, 24);
  doc.text(`Selected Photographs (${selected.length})`, margin, y);
  y += 20;

  doc.setFontSize(9);
  doc.setTextColor(100, 100, 108);
  doc.text('#', margin, y);
  doc.text('Filename', margin + 28, y);
  doc.text('Folder', margin + 260, y);
  doc.text('Drive File ID', margin + 390, y);
  y += 12;
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  doc.setTextColor(30, 30, 36);
  selected.forEach((p, i) => {
    if (y > 780) {
      doc.addPage();
      y = 56;
    }
    doc.text(String(i + 1), margin, y);
    doc.text(p.filename.slice(0, 38), margin + 28, y);
    doc.text((p.folderName || 'Gallery').slice(0, 22), margin + 260, y);
    doc.text((p.driveFileId || p.id).slice(0, 22), margin + 390, y);
    y += 16;
  });

  doc.save(`${safeSlug(project.name)}_selection_report.pdf`);
}

export async function downloadSelectedPhotosZip(params: {
  project: Project;
  photos: GalleryPhoto[];
  driveAccessToken: string | null;
  onProgress?: (completed: number, total: number, currentFile: string) => void;
}): Promise<{ downloaded: number; skipped: number }> {
  const { project, photos, driveAccessToken, onProgress } = params;
  const selected = photos.filter((p) => p.state === 'selected');
  if (selected.length === 0) {
    throw new Error('There are no selected photographs to download yet.');
  }

  const needsDrive = selected.some((p) => p.source === 'google_drive' && p.driveFileId);
  if (needsDrive && !driveAccessToken) {
    throw new Error(
      'Google Drive authorization is required to download original Drive files. Connect Google Drive first.'
    );
  }

  const zip = new JSZip();
  const folder = zip.folder(`${safeSlug(project.name)}_selected`) || zip;
  let downloaded = 0;
  let skipped = 0;

  for (let i = 0; i < selected.length; i++) {
    const p = selected[i];
    onProgress?.(i, selected.length, p.filename);
    try {
      let blob: Blob;
      if (p.source === 'google_drive' && p.driveFileId && driveAccessToken) {
        blob = await fetchAuthorizedDriveBlob(driveAccessToken, p.driveFileId);
      } else {
        const res = await fetch(p.previewUrl);
        if (!res.ok) throw new Error('Asset fetch failed');
        blob = await res.blob();
      }
      folder.file(p.filename, blob);
      downloaded += 1;
    } catch {
      skipped += 1;
    }
  }

  onProgress?.(selected.length, selected.length, 'Building ZIP archive...');
  const archive = await zip.generateAsync({ type: 'blob' });
  triggerDownload(archive, `${safeSlug(project.name)}_selected_photos.zip`);

  return { downloaded, skipped };
}

export function buildGalleryShareUrl(galleryToken: string): string {
  const origin = window.location.origin;
  return `${origin}/?gallery=${encodeURIComponent(galleryToken)}`;
}

export function buildWhatsAppMessage(params: {
  clientName: string;
  projectName: string;
  studioName: string;
  galleryUrl: string;
  selectionLimit: number;
  deadline?: string;
}): string {
  const deadlineLine = params.deadline ? `\nPlease complete your selections by ${params.deadline}.` : '';
  return `Hello ${params.clientName},\n\nYour photographs for ${params.projectName} are ready for selection.\n\nPlease open your private gallery link below and select up to ${params.selectionLimit} favorite photographs:${deadlineLine}\n\n${params.galleryUrl}\n\nThank you,\n${params.studioName} · Powered by PhotoSelect Pro`;
}
