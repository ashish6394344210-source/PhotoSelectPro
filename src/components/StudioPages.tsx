import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Globe,
  Instagram,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  Plus,
  QrCode,
  Shield,
  Sun,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ClientRecord,
  GENERATED_ASSETS,
  NotificationItem,
  PhotographerProfile,
  PlanTier,
  Project,
} from '../types';
import {
  createClientRecord,
  deleteClientRecord,
  formatShortDate,
  formatTimestamp,
  markAllNotificationsRead,
  markNotificationRead,
  updatePhotographerProfile,
  updateProjectAndGallerySettings,
} from '../lib/firestoreService';
import { buildGalleryShareUrl, buildWhatsAppMessage } from '../lib/exportUtils';

// =============================================================================
// 1. Photo Galleries Manager
// =============================================================================
export function GalleriesManagerView({
  projects,
  profile,
  onOpenProject,
  onPreviewGallery,
  onNotify,
}: {
  projects: Project[];
  profile: PhotographerProfile;
  onOpenProject: (id: string) => void;
  onPreviewGallery: (token: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [qrProject, setQrProject] = useState<Project | null>(null);

  const copyLink = async (token: string) => {
    await navigator.clipboard.writeText(buildGalleryShareUrl(token));
    onNotify('success', 'Private gallery link copied');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold">Photo Galleries</h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          Manage private client gallery links, QR codes, passwords, expiry dates, and instant previews.
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-12 text-center text-xs text-neutral-500">
          No galleries created yet. Create your first project to generate a private client gallery link.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((p) => {
            const url = buildGalleryShareUrl(p.galleryToken);
            const waText = buildWhatsAppMessage({
              clientName: p.clientName,
              projectName: p.name,
              studioName: profile.studioName,
              galleryUrl: url,
              selectionLimit: p.selectionLimit,
            });
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden flex flex-col"
              >
                <div className="relative h-44 bg-neutral-900">
                  <img
                    src={p.coverImageUrl || GENERATED_ASSETS.heroWedding}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute bottom-3 inset-x-4 text-white">
                    <p className="text-[11px] text-[#E5D0AD]">
                      {p.category} · {p.clientName}
                    </p>
                    <h3 className="font-serif text-xl font-semibold truncate">{p.name}</h3>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-neutral-500">
                      <span>Access Status</span>
                      <span
                        className={
                          p.galleryEnabled
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-red-500 font-medium'
                        }
                      >
                        {p.galleryEnabled ? (p.isLocked ? 'Submitted (Locked)' : 'Live & Open') : 'Disabled'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-neutral-500 font-mono tabular-nums">
                      <span className="font-sans">Selected / Limit</span>
                      <span>
                        {p.selectedCount} / {p.selectionLimit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-neutral-500">
                      <span>Security &amp; Expiry</span>
                      <span>
                        {p.passwordRequired ? 'Password · ' : 'Open Token · '}
                        {p.galleryExpiryDate ? formatShortDate(p.galleryExpiryDate) : 'No Expiry'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() => onPreviewGallery(p.galleryToken)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => copyLink(p.galleryToken)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Link
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrProject(p)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <QrCode className="w-3.5 h-3.5" /> QR Code
                    </button>
                    <a
                      href={`https://wa.me/${(p.clientPhone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                        waText
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-500" /> WhatsApp
                    </a>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenProject(p.id)}
                      className="text-[#9E7D4A] dark:text-[#C6A87C] font-medium hover:underline"
                    >
                      Manage Photos &amp; Settings
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateProjectAndGallerySettings(p, { galleryEnabled: !p.galleryEnabled });
                        onNotify('info', !p.galleryEnabled ? 'Gallery link enabled' : 'Gallery link disabled');
                      }}
                      className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1"
                    >
                      {p.galleryEnabled ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      {p.galleryEnabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrProject && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold">{qrProject.name}</h3>
              <button type="button" onClick={() => setQrProject(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-white inline-block border border-neutral-200">
              <QRCodeSVG value={buildGalleryShareUrl(qrProject.galleryToken)} size={200} />
            </div>
            <button
              type="button"
              onClick={() => copyLink(qrProject.galleryToken)}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
            >
              Copy Private Gallery Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 2. Clients Directory
// =============================================================================
export function ClientsDirectoryView({
  uid,
  clients,
  projects,
  onNotify,
}: {
  uid: string;
  clients: ClientRecord[];
  projects: Project[];
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await createClientRecord(uid, { name, email, phone, whatsapp: phone, notes });
      setName('');
      setEmail('');
      setPhone('');
      setNotes('');
      setShowAdd(false);
      onNotify('success', 'Client added to studio directory');
    } catch (err: unknown) {
      onNotify('error', 'Failed to add client', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Clients</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Private studio client directory. Clients never log in—contact details remain strictly visible only to you.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5" /> Add Client
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-[#C6A87C]/40 bg-white dark:bg-[#141417] p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold">New Client Contact</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Client full name *"
              className="px-3.5 py-2.5 rounded-xl text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="px-3.5 py-2.5 rounded-xl text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone / WhatsApp"
              className="px-3.5 py-2.5 rounded-xl text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (venue, package tier, preferences)"
            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg text-xs border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
            >
              {saving ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      )}

      {clients.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-12 text-center space-y-2">
          <Users className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-medium">No clients saved yet.</p>
          <p className="text-xs text-neutral-500">
            Clients are added automatically when you create a project, or you can add them manually here.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <th className="py-3.5 px-6 font-medium">Client</th>
                  <th className="py-3.5 px-4 font-medium">Email</th>
                  <th className="py-3.5 px-4 font-medium">Phone / WhatsApp</th>
                  <th className="py-3.5 px-4 font-medium text-right">Projects</th>
                  <th className="py-3.5 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                {clients.map((c) => {
                  const linkedCount = projects.filter(
                    (p) => p.clientId === c.id || p.clientName.toLowerCase() === c.name.toLowerCase()
                  ).length;
                  return (
                    <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-neutral-900 dark:text-neutral-100">{c.name}</p>
                        {c.notes && <p className="text-[11px] text-neutral-500 truncate max-w-xs">{c.notes}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-300">
                        {c.email || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                        {c.phone || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">{linkedCount}</td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {c.phone && (
                            <a
                              href={`https://wa.me/${c.phone.replace(/[^\d]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="WhatsApp client"
                              className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-emerald-500"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {c.email && (
                            <a
                              href={`mailto:${c.email}`}
                              aria-label="Email client"
                              className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteClientRecord(c.id);
                              onNotify('info', 'Client removed');
                            }}
                            aria-label="Delete client"
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-neutral-400 hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 3. Notifications Center
// =============================================================================
export function NotificationsView({
  notifications,
  onOpenProject,
  onNotify,
}: {
  notifications: NotificationItem[];
  onOpenProject: (projectId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const visible = notifications.filter((n) => (filter === 'unread' ? !n.isRead : true));
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Notifications</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Live client activity alerts for gallery opens, selections, target completions, and final submissions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#16161A]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                filter === 'all' ? 'bg-white dark:bg-[#24242A] shadow-sm' : 'text-neutral-500'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                filter === 'unread' ? 'bg-white dark:bg-[#24242A] shadow-sm' : 'text-neutral-500'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                await markAllNotificationsRead(notifications);
                onNotify('success', 'All notifications marked as read');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-12 text-center space-y-2">
          <Bell className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-medium">You&rsquo;re all caught up.</p>
          <p className="text-xs text-neutral-500">
            Alerts appear here automatically whenever a client opens or submits their private gallery.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
          {visible.map((item) => (
            <div
              key={item.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                item.isRead ? '' : 'bg-[#C6A87C]/[0.06]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                    {item.title}
                  </span>
                  {!item.isRead && (
                    <span className="text-[11px] font-medium text-[#9E7D4A] dark:text-[#C6A87C]">
                      · Unread
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">{item.message}</p>
                <p className="text-[11px] font-mono tabular-nums text-neutral-500">
                  {item.projectName} · {formatTimestamp(item.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (!item.isRead) await markNotificationRead(item.id);
                    onOpenProject(item.projectId);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Open Project
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 4. Photographer Profile Editor
// =============================================================================
export function PhotographerProfileView({
  profile,
  onProfileUpdated,
  onNotify,
}: {
  profile: PhotographerProfile;
  onProfileUpdated: (updated: PhotographerProfile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string) => void;
}) {
  const [form, setForm] = useState({
    photographerName: profile.photographerName || '',
    studioName: profile.studioName || '',
    profilePictureUrl: profile.profilePictureUrl || GENERATED_ASSETS.photographerAvatar,
    studioLogoUrl: profile.studioLogoUrl || '',
    email: profile.email || '',
    phone: profile.phone || '',
    whatsapp: profile.whatsapp || '',
    studioAddress: profile.studioAddress || '',
    website: profile.website || '',
    instagramUrl: profile.instagramUrl || '',
    businessDescription: profile.businessDescription || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePhotographerProfile(profile.uid, form);
      onProfileUpdated({ ...profile, ...form });
      onNotify('success', 'Studio profile updated');
    } catch {
      onNotify('error', 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-serif text-3xl font-semibold">My Studio Profile</h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          Your studio branding and links are displayed at the top of every client photo gallery.
        </p>
      </div>

      {/* Live Branding Preview */}
      <div className="rounded-2xl border border-neutral-800 bg-[#121215] text-[#F5F5F3] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {form.studioLogoUrl ? (
            <img
              src={form.studioLogoUrl}
              alt={form.studioName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-[#C6A87C]/50"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#1A1A1F] border border-[#C6A87C]/40 flex items-center justify-center">
              <Camera className="w-5 h-5 text-[#C6A87C]" />
            </div>
          )}
          <div>
            <p className="text-[11px] tracking-[0.18em] text-[#C6A87C]">
              Client Gallery Header Preview
            </p>
            <h2 className="font-serif text-2xl font-semibold">
              {form.studioName || 'Your Studio Name'}
            </h2>
            <p className="text-xs text-neutral-400">{form.photographerName}</p>
          </div>
        </div>
        <img
          src={form.profilePictureUrl || GENERATED_ASSETS.photographerAvatar}
          alt={form.photographerName}
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-full object-cover border border-neutral-700"
        />
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            ['photographerName', 'Photographer Name *', 'text', true],
            ['studioName', 'Studio Name *', 'text', true],
            ['email', 'Email Address', 'email', false],
            ['phone', 'Phone Number', 'tel', false],
            ['whatsapp', 'WhatsApp Number', 'tel', false],
            ['studioAddress', 'Studio Address', 'text', false],
            ['website', 'Website URL', 'url', false],
            ['instagramUrl', 'Instagram URL', 'url', false],
            ['profilePictureUrl', 'Profile Picture URL', 'url', false],
            ['studioLogoUrl', 'Studio Logo URL', 'url', false],
          ].map(([key, label, type, req]) => (
            <div key={String(key)} className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {String(label)}
              </label>
              <input
                type={String(type)}
                required={Boolean(req)}
                value={form[key as keyof typeof form]}
                onChange={(e) => setForm((f) => ({ ...f, [String(key)]: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Business Description
          </label>
          <textarea
            rows={4}
            value={form.businessDescription}
            onChange={(e) => setForm((f) => ({ ...f, businessDescription: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
          >
            {saving ? 'Saving Profile...' : 'Save Studio Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// 5. Settings & Security View
// =============================================================================
export function SettingsView({
  profile,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onLogoutAllDevices,
  onNotify,
}: {
  profile: PhotographerProfile;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onProfileUpdated: (updated: PhotographerProfile) => void;
  onLogoutAllDevices: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}) {
  const [emailNotifs, setEmailNotifs] = useState(profile.emailNotifications ?? true);
  const [saving, setSaving] = useState(false);

  const handleToggleNotifs = async () => {
    const next = !emailNotifs;
    setEmailNotifs(next);
    setSaving(true);
    try {
      await updatePhotographerProfile(profile.uid, { emailNotifications: next });
      onProfileUpdated({ ...profile, emailNotifications: next });
      onNotify('success', 'Notification preferences saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-serif text-3xl font-semibold">Settings</h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          Configure interface appearance, notifications, and photographer session security.
        </p>
      </div>

      {/* Appearance */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Interface Theme</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Switch between editorial Dark Charcoal and crisp Studio Light Mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[#C6A87C]" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        </button>
      </div>

      {/* Notifications */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">In-App &amp; Email Alerts</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Receive real-time alerts when clients open galleries, hit selection targets, or submit final picks.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleToggleNotifs}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
            emailNotifs
              ? 'bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]'
              : 'border border-neutral-300 dark:border-neutral-700'
          }`}
        >
          {emailNotifs ? 'Enabled' : 'Paused'}
        </button>
      </div>

      {/* Security & Session Management */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-[#C6A87C] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold">Session Security &amp; Access Control</h2>
            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
              Signed in as <strong className="text-neutral-900 dark:text-neutral-200">{profile.email}</strong>. Google Drive access tokens remain exclusively in volatile browser memory and are never written to local storage or the database.
            </p>
          </div>
        </div>
        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-neutral-500">
            Active Session Epoch: #{profile.sessionEpoch || 1}
          </span>
          <button
            type="button"
            onClick={onLogoutAllDevices}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout from All Devices
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 6. Subscription & Billing (Preview Mode)
// =============================================================================
export function SubscriptionView({
  profile,
  projectCount,
  totalPhotosCount,
  onProfileUpdated,
  onNotify,
}: {
  profile: PhotographerProfile;
  projectCount: number;
  totalPhotosCount: number;
  onProfileUpdated: (updated: PhotographerProfile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string) => void;
}) {
  const [updatingTier, setUpdatingTier] = useState<PlanTier | null>(null);

  const plans: Array<{
    tier: PlanTier;
    name: string;
    audience: string;
    price: string;
    projectsLimit: string;
    photosLimit: string;
    features: string[];
  }> = [
    {
      tier: 'starter',
      name: 'Starter',
      audience: 'For solo portrait photographers',
      price: '$19 / mo',
      projectsLimit: '10 Projects',
      photosLimit: '5,000 Photos',
      features: [
        'Private client gallery links & QR codes',
        'Mobile-first selection portal',
        'CSV & filename list exports',
      ],
    },
    {
      tier: 'professional',
      name: 'Professional',
      audience: 'For wedding & event studios',
      price: '$49 / mo',
      projectsLimit: '60 Projects',
      photosLimit: '50,000 Photos',
      features: [
        'Multi-folder Google Drive sync',
        'PDF selection reports & ZIP downloads',
        'Gallery password & expiry controls',
      ],
    },
    {
      tier: 'studio',
      name: 'Studio',
      audience: 'For multi-editor photography houses',
      price: '$99 / mo',
      projectsLimit: 'Unlimited Projects',
      photosLimit: '250,000 Photos',
      features: [
        'Multi-member studio workflows',
        'High-volume 3,000+ photo galleries',
        'Priority Drive caching & custom branding',
      ],
    },
  ];

  const handleSelectPlan = async (tier: PlanTier) => {
    setUpdatingTier(tier);
    try {
      await updatePhotographerProfile(profile.uid, { planTier: tier });
      onProfileUpdated({ ...profile, planTier: tier });
      onNotify('success', `Switched preview plan to ${tier.charAt(0).toUpperCase() + tier.slice(1)}`);
    } finally {
      setUpdatingTier(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Subscription &amp; Billing</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Billing integration is in preview mode—switch tiers freely to test workspace quotas without charges.
          </p>
        </div>
        <div className="font-mono tabular-nums text-xs text-neutral-500">
          Usage: {projectCount} projects · {totalPhotosCount} photos
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((p) => {
          const isCurrent = profile.planTier === p.tier;
          return (
            <div
              key={p.tier}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
                isCurrent
                  ? 'border-[#C6A87C] bg-white dark:bg-[#17171B]'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417]'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-neutral-500">{p.audience}</p>
                  <div className="flex items-center justify-between mt-1">
                    <h2 className="font-serif text-2xl font-semibold">{p.name}</h2>
                    {isCurrent && (
                      <span className="text-xs font-medium text-[#9E7D4A] dark:text-[#C6A87C]">
                        Active Plan
                      </span>
                    )}
                  </div>
                </div>
                <p className="font-mono tabular-nums text-2xl font-semibold">{p.price}</p>
                <div className="text-xs font-mono tabular-nums text-neutral-500 flex items-center gap-2">
                  <span>{p.projectsLimit}</span>
                  <span>·</span>
                  <span>{p.photosLimit}</span>
                </div>
                <ul className="space-y-2 pt-3 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-300">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#C6A87C] mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || updatingTier !== null}
                onClick={() => handleSelectPlan(p.tier)}
                className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-opacity ${
                  isCurrent
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 cursor-default'
                    : 'bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90'
                }`}
              >
                {isCurrent
                  ? 'Current Preview Plan'
                  : updatingTier === p.tier
                    ? 'Updating...'
                    : `Select ${p.name} (Preview)`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
