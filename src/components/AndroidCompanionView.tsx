import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Copy,
  FolderKanban,
  Home,
  Image as ImageIcon,
  MessageCircle,
  Moon,
  Plus,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { GENERATED_ASSETS, NotificationItem, PhotographerProfile, Project } from '../types';
import { buildGalleryShareUrl, buildWhatsAppMessage } from '../lib/exportUtils';
import { formatTimestamp } from '../lib/firestoreService';

interface AndroidCompanionViewProps {
  profile: PhotographerProfile;
  projects: Project[];
  notifications: NotificationItem[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenProject: (projectId: string) => void;
  onCreateProject: () => void;
  onPreviewGallery: (galleryToken: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string) => void;
}

type AndroidTab = 'home' | 'projects' | 'gallery' | 'notifications' | 'profile';

export function AndroidCompanionView({
  profile,
  projects,
  notifications,
  theme,
  onToggleTheme,
  onOpenProject,
  onCreateProject,
  onPreviewGallery,
  onNotify,
}: AndroidCompanionViewProps) {
  const [mobileTab, setMobileTab] = useState<AndroidTab>('home');

  const totalSelected = projects.reduce((sum, p) => sum + (p.selectedCount || 0), 0);
  const totalPhotos = projects.reduce((sum, p) => sum + (p.totalPhotos || 0), 0);
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const copyLink = async (token: string) => {
    await navigator.clipboard.writeText(buildGalleryShareUrl(token));
    onNotify('success', 'Client link copied');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold">Android Studio App</h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          Live interactive Android photographer app connected to the exact same Firestore database and Google Drive backend. Clients never install an app—they browse directly in mobile Chrome.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Interactive Live Android Viewport */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-full max-w-[375px] h-[720px] rounded-[36px] border-[6px] border-neutral-800 dark:border-neutral-700 bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] shadow-2xl overflow-hidden flex flex-col">
            {/* Android Top App Bar */}
            <div className="px-5 pt-4 pb-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-neutral-900 dark:bg-[#1A1A1F] border border-[#C6A87C]/50 flex items-center justify-center shrink-0">
                  <Camera className="w-3.5 h-3.5 text-[#C6A87C]" />
                </div>
                <span className="font-serif font-semibold text-base truncate">
                  {profile.studioName}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  aria-label="Toggle Android theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={onCreateProject}
                  className="w-8 h-8 rounded-lg bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] flex items-center justify-center"
                  aria-label="Create project"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Android Scrollable Screen Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {mobileTab === 'home' && (
                <>
                  <div className="space-y-0.5">
                    <p className="text-[11px] text-neutral-500">Welcome back,</p>
                    <h2 className="font-serif text-2xl font-semibold">{profile.photographerName}</h2>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      ['Projects', projects.length],
                      ['Photos', totalPhotos],
                      ['Selected', totalSelected],
                      ['Alerts', unreadNotifs],
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-3"
                      >
                        <p className="text-[11px] text-neutral-500">{String(label)}</p>
                        <p className="font-mono tabular-nums text-xl font-semibold text-[#9E7D4A] dark:text-[#C6A87C]">
                          {String(val)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold">Recent Projects</h3>
                      <button
                        type="button"
                        onClick={() => setMobileTab('projects')}
                        className="text-[11px] text-[#C6A87C]"
                      >
                        See all
                      </button>
                    </div>
                    {projects.length === 0 ? (
                      <p className="text-xs text-neutral-500 py-4 text-center">
                        Tap + to create your first studio project.
                      </p>
                    ) : (
                      projects.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onOpenProject(p.id)}
                          className="w-full text-left p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] flex items-center gap-3"
                        >
                          <img
                            src={p.coverImageUrl || GENERATED_ASSETS.heroWedding}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{p.name}</p>
                            <p className="text-[11px] text-neutral-500 truncate">{p.clientName}</p>
                            <p className="text-[10px] font-mono tabular-nums text-[#C6A87C] mt-0.5">
                              {p.selectedCount} / {p.selectionLimit} selected
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}

              {mobileTab === 'projects' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl font-semibold">My Projects</h2>
                    <button
                      type="button"
                      onClick={onCreateProject}
                      className="text-xs font-medium text-[#C6A87C]"
                    >
                      + New
                    </button>
                  </div>
                  {projects.map((p) => {
                    const url = buildGalleryShareUrl(p.galleryToken);
                    const wa = buildWhatsAppMessage({
                      clientName: p.clientName,
                      projectName: p.name,
                      studioName: profile.studioName,
                      galleryUrl: url,
                      selectionLimit: p.selectionLimit,
                    });
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{p.name}</p>
                            <p className="text-[11px] text-neutral-500">
                              {p.clientName} · {p.category}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-[#C6A87C] shrink-0">
                            {p.selectedCount}/{p.selectionLimit}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyLink(p.galleryToken)}
                            className="flex-1 py-1.5 rounded-lg text-[11px] font-medium border border-neutral-300 dark:border-neutral-700 inline-flex items-center justify-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Link
                          </button>
                          <a
                            href={`https://wa.me/${(p.clientPhone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                              wa
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-1.5 rounded-lg text-[11px] font-medium border border-emerald-600/40 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp
                          </a>
                          <button
                            type="button"
                            onClick={() => onOpenProject(p.id)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {mobileTab === 'gallery' && (
                <div className="space-y-3">
                  <h2 className="font-serif text-xl font-semibold">Client Galleries</h2>
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417]"
                    >
                      <img
                        src={p.coverImageUrl || GENERATED_ASSETS.weddingCeremony}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-32 object-cover"
                      />
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{p.name}</p>
                          <p className="text-[11px] text-neutral-500">
                            {p.totalPhotos} photos · {p.isLocked ? 'Locked' : 'Active'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onPreviewGallery(p.galleryToken)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] shrink-0"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {mobileTab === 'notifications' && (
                <div className="space-y-2.5">
                  <h2 className="font-serif text-xl font-semibold">Notifications</h2>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-8 text-center">
                      No client notifications yet.
                    </p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] space-y-0.5"
                      >
                        <p className="text-xs font-semibold">{n.title}</p>
                        <p className="text-[11px] text-neutral-500">{n.message}</p>
                        <p className="text-[10px] font-mono text-neutral-400">
                          {formatTimestamp(n.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {mobileTab === 'profile' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={profile.profilePictureUrl || GENERATED_ASSETS.photographerAvatar}
                      alt={profile.photographerName}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-full object-cover border border-[#C6A87C]/50"
                    />
                    <div>
                      <p className="font-serif text-xl font-semibold">{profile.studioName}</p>
                      <p className="text-xs text-neutral-500">{profile.photographerName}</p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] divide-y divide-neutral-200/70 dark:divide-neutral-800/70 text-xs">
                    <div className="p-3 flex justify-between">
                      <span className="text-neutral-500">Email</span>
                      <span className="truncate ml-2">{profile.email}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-neutral-500">WhatsApp</span>
                      <span>{profile.whatsapp || 'Not set'}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-neutral-500">Plan</span>
                      <span className="capitalize">{profile.planTier}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Android 5-Tab Bottom Navigation Bar */}
            <nav className="h-16 px-2 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] grid grid-cols-5 shrink-0">
              {(
                [
                  ['home', 'Home', Home],
                  ['projects', 'Projects', FolderKanban],
                  ['gallery', 'Gallery', ImageIcon],
                  ['notifications', 'Alerts', Bell],
                  ['profile', 'Profile', User],
                ] as const
              ).map(([key, label, Icon]) => {
                const active = mobileTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMobileTab(key)}
                    className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
                      active ? 'text-[#9E7D4A] dark:text-[#C6A87C]' : 'text-neutral-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Right: Shared Backend & React Native Expo Companion Architecture */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-[#C6A87C]" />
              <h2 className="text-base font-semibold">Unified Web &amp; Android Architecture</h2>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              The live Android simulator on the left reads and writes directly to the same Firestore database, Google Drive OAuth flow, and private gallery token engine as your desktop dashboard. On physical Android phones, opening PhotoSelect Pro automatically adapts to the native 5-tab mobile bottom bar.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                ['Photographer App', '5-tab bottom navigation: Home, Projects, Gallery, Notifications, Profile'],
                ['Client Experience', 'Zero app install — opens smoothly in Android Chrome via private WhatsApp link'],
                ['Real-Time Sync', 'Live Firestore listeners sync Likes, Rejects, and Final Submissions instantly'],
                ['Shared Auth & Drive', 'Google Sign-In + Read-Only Google Drive API shared across Web & Expo'],
              ].map(([title, desc]) => (
                <div
                  key={title}
                  className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800 space-y-1"
                >
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100">{title}</p>
                  <p className="text-neutral-500 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-3">
            <h3 className="text-sm font-semibold">Expo / React Native Android Target Summary</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Backend</p>
                <p className="mt-0.5">Firebase + Express</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Navigation</p>
                <p className="mt-0.5">5-Tab Bottom Bar</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-200 dark:border-neutral-800">
                <p className="text-neutral-500 font-sans text-[11px]">Share Target</p>
                <p className="mt-0.5">WhatsApp &amp; QR</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
