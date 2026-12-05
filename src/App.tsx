import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FolderKanban,
  HardDrive,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Smartphone,
  Sun,
  User as UserIcon,
  Users,
  X,
  XCircle,
  Clock,
  FolderOpen,
} from 'lucide-react';
import {
  ClientRecord,
  DashboardTab,
  DriveApiFile,
  DriveConnection,
  GENERATED_ASSETS,
  NotificationItem,
  PhotographerProfile,
  Project,
  PublicRoute,
  ToastMessage,
} from './types';
import {
  auth,
  getDriveAccessToken,
  logoutPhotographer,
  subscribeAuth,
} from './lib/firebase';
import {
  createInitialProfile,
  formatShortDate,
  formatTimestamp,
  getDriveConnection,
  getGalleryByToken,
  getPhotographerProfile,
  saveDriveConnection,
  subscribeClients,
  subscribeNotifications,
  subscribeProjects,
  syncDriveFilesToProject,
  updatePhotographerProfile,
} from './lib/firestoreService';
import { BrandLogo, ErrorBoundary } from './components/BrandLogo';
import { LandingPage } from './components/LandingPage';
import { AuthViews } from './components/AuthViews';
import { ProfileSetupWizard } from './components/ProfileSetupWizard';
import { DriveBrowser } from './components/DriveBrowser';
import { CreateProjectView } from './components/CreateProjectView';
import { ProjectDetailView } from './components/ProjectDetailView';
import { ClientGalleryPortal } from './components/ClientGalleryPortal';
import { ReportsAndExportsView } from './components/ReportsAndExportsView';
import {
  ClientsDirectoryView,
  GalleriesManagerView,
  NotificationsView,
  PhotographerProfileView,
  SettingsView,
  SubscriptionView,
} from './components/StudioPages';
import { AndroidCompanionView } from './components/AndroidCompanionView';

function parseGalleryTokenFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('gallery');
  if (queryToken && /^[a-zA-Z0-9_-]{16,128}$/.test(queryToken)) {
    return queryToken;
  }
  const pathMatch = window.location.pathname.match(/^\/gallery\/([a-zA-Z0-9_-]{16,128})$/);
  if (pathMatch) {
    return pathMatch[1];
  }
  return null;
}

function PhotoSelectApp() {
  // Theme state synced cleanly with documentElement.classList
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('psp_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('psp_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Public Gallery Token (completely bypasses photographer login!)
  const [publicGalleryToken, setPublicGalleryToken] = useState<string | null>(() =>
    parseGalleryTokenFromUrl()
  );
  const [previewGalleryToken, setPreviewGalleryToken] = useState<string | null>(null);
  const [publicRoute, setPublicRoute] = useState<PublicRoute>('landing');

  // Token entry modal for clients opening a link manually
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  // Photographer Auth & Data State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PhotographerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [driveConnection, setDriveConnection] = useState<DriveConnection | null>(null);

  // Dashboard Navigation
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState<string>('all');

  // Staged Drive selection when creating project from Google Drive page
  const [stagedDriveFolders, setStagedDriveFolders] = useState<{ id: string; name: string }[]>([]);
  const [stagedDriveFiles, setStagedDriveFiles] = useState<DriveApiFile[]>([]);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Listen to browser navigation (back/forward)
  useEffect(() => {
    const onPop = () => {
      setPublicGalleryToken(parseGalleryTokenFromUrl());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setLoadingProfile(true);
        try {
          let existing = await getPhotographerProfile(user.uid);
          if (!existing) {
            existing = await createInitialProfile({
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName,
              photoURL: user.photoURL,
            });
          }
          setProfile(existing);
          const conn = await getDriveConnection(user.uid).catch(() => null);
          setDriveConnection(conn);
        } catch (err) {
          console.error('Profile load error:', err);
        } finally {
          setLoadingProfile(false);
        }
      } else {
        setProfile(null);
        setProjects([]);
        setClients([]);
        setNotifications([]);
        setDriveConnection(null);
      }
    });
    return unsub;
  }, []);

  // Live Firestore subscriptions once photographer is authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const uid = firebaseUser.uid;
    const unsubProjects = subscribeProjects(uid, setProjects);
    const unsubClients = subscribeClients(uid, setClients);
    const unsubNotifs = subscribeNotifications(uid, setNotifications);
    return () => {
      unsubProjects();
      unsubClients();
      unsubNotifs();
    };
  }, [authReady, firebaseUser?.uid]);

  const handleAuthSuccess = async (driveToken: string | null) => {
    const activeUser = auth.currentUser || firebaseUser;
    if (driveToken && activeUser) {
      await saveDriveConnection(activeUser.uid, {
        gmailAccount: activeUser.email || '',
        displayName: activeUser.displayName || '',
        status: 'connected',
      }).catch(() => {});
      notify('success', 'Signed in to PhotoSelect Pro', 'Google Drive read-only access verified.');
    } else {
      notify('success', 'Signed in to PhotoSelect Pro');
    }
  };

  const handleLogout = async () => {
    await logoutPhotographer();
    setActiveTab('dashboard');
    setActiveProjectId(null);
    setPublicRoute('landing');
    notify('info', 'Signed out cleanly');
  };

  const handleLogoutAllDevices = async () => {
    if (profile) {
      await updatePhotographerProfile(profile.uid, {
        sessionEpoch: (profile.sessionEpoch || 1) + 1,
      }).catch(() => {});
    }
    await handleLogout();
    notify('info', 'Signed out across devices', 'Session epoch rotated.');
  };

  const handleOpenClientToken = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw) return;
    let extracted = raw;
    try {
      const parsed = new URL(raw);
      const q = parsed.searchParams.get('gallery');
      if (q) extracted = q;
      else {
        const m = parsed.pathname.match(/\/gallery\/([a-zA-Z0-9_-]+)/);
        if (m) extracted = m[1];
      }
    } catch {
      // Raw token entered directly
    }
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(extracted)) {
      notify('error', 'Invalid gallery link', 'Please paste the complete private gallery link sent by your photographer.');
      return;
    }
    window.history.pushState({}, '', `/?gallery=${encodeURIComponent(extracted)}`);
    setPublicGalleryToken(extracted);
    setShowTokenModal(false);
    setTokenInput('');
  };

  // Dashboard Aggregate KPIs
  const dashboardStats = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    let totalPhotos = 0;
    let totalSelected = 0;
    let totalRejected = 0;
    let pendingSelections = 0;

    for (const p of projects) {
      if (p.status === 'submitted' || p.status === 'completed' || p.isLocked) {
        completedCount += 1;
      } else {
        activeCount += 1;
      }
      totalPhotos += p.totalPhotos || 0;
      totalSelected += p.selectedCount || 0;
      totalRejected += p.rejectedCount || 0;
      pendingSelections += p.pendingCount || 0;
    }

    return {
      totalProjects: projects.length,
      activeProjects: activeCount,
      completedProjects: completedCount,
      totalClients: clients.length,
      totalPhotos,
      totalSelected,
      totalRejected,
      pendingSelections,
    };
  }, [projects, clients]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (projectStatusFilter === 'active' && (p.isLocked || p.status === 'submitted' || p.status === 'completed')) {
        return false;
      }
      if (projectStatusFilter === 'submitted' && !p.isLocked && p.status !== 'submitted' && p.status !== 'completed') {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.clientName.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [projects, projectSearch, projectStatusFilter]);

  // 1. PUBLIC CLIENT GALLERY ROUTE (Zero Login Required!)
  if (publicGalleryToken) {
    return (
      <ClientGalleryPortal
        galleryToken={publicGalleryToken}
        theme={theme}
        onToggleTheme={toggleTheme}
        onExitPreview={() => {
          window.history.pushState({}, '', '/');
          setPublicGalleryToken(null);
        }}
      />
    );
  }

  // 2. PHOTOGRAPHER PREVIEWING A CLIENT GALLERY
  if (previewGalleryToken) {
    return (
      <ClientGalleryPortal
        galleryToken={previewGalleryToken}
        isPreviewMode
        theme={theme}
        onToggleTheme={toggleTheme}
        onExitPreview={() => setPreviewGalleryToken(null)}
      />
    );
  }

  // 3. AUTH INITIALIZING
  if (!authReady || (firebaseUser && loadingProfile && !profile)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0D0D0F] text-[#F5F5F3] gap-4">
        <BrandLogo size="md" />
        <Loader2 className="w-5 h-5 animate-spin text-[#C6A87C]" />
      </div>
    );
  }

  // 4. UNAUTHENTICATED PUBLIC ROUTES (Landing / Login / Register / Forgot Password)
  if (!firebaseUser || !profile) {
    return (
      <>
        {publicRoute === 'landing' ? (
          <LandingPage
            theme={theme}
            onToggleTheme={toggleTheme}
            onNavigateAuth={(view) => setPublicRoute(view)}
            onOpenTokenModal={() => setShowTokenModal(true)}
          />
        ) : (
          <AuthViews
            mode={publicRoute === 'register' || publicRoute === 'forgot-password' ? publicRoute : 'login'}
            onSwitchMode={(m) => setPublicRoute(m)}
            onBackToLanding={() => setPublicRoute('landing')}
            onOpenClientLink={() => setShowTokenModal(true)}
            onAuthSuccess={handleAuthSuccess}
          />
        )}

        {/* Open Client Gallery Link Modal */}
        {showTokenModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleOpenClientToken}
              className="max-w-md w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl font-semibold">Open Client Gallery</h2>
                <button type="button" onClick={() => setShowTokenModal(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Clients do not need an account. Paste the private gallery link or token shared by your photographer below.
              </p>
              <input
                type="text"
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste private gallery link or token..."
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#FAF9F6] dark:bg-[#0D0D0F] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTokenModal(false)}
                  className="px-4 py-2 rounded-xl text-xs border border-neutral-300 dark:border-neutral-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                >
                  Open Gallery
                </button>
              </div>
            </form>
          </div>
        )}

        <ToastContainer toasts={toasts} />
      </>
    );
  }

  // 5. FIRST-TIME PHOTOGRAPHER PROFILE SETUP WIZARD
  if (!profile.onboardingCompleted) {
    return (
      <>
        <ProfileSetupWizard
          profile={profile}
          onComplete={(updated) => {
            setProfile(updated);
            notify('success', 'Studio profile completed', 'Welcome to PhotoSelect Pro.');
          }}
        />
        <ToastContainer toasts={toasts} />
      </>
    );
  }

  // 6. AUTHENTICATED PHOTOGRAPHER WEB DASHBOARD
  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'projects', label: 'My Projects', icon: FolderKanban },
    { id: 'galleries', label: 'Photo Galleries', icon: ImageIcon },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'drive', label: 'Google Drive', icon: HardDrive },
    { id: 'reports', label: 'Selection Reports', icon: BarChart3 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotificationsCount },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'billing', label: 'Subscription & Billing', icon: CreditCard },
    { id: 'android', label: 'Android Studio App', icon: Smartphone },
  ];

  const handleOpenProject = (id: string) => {
    setActiveProjectId(id);
    setActiveTab('project-detail');
    setMobileDrawerOpen(false);
  };

  const handleImportDriveIntoProject = async (
    projectId: string,
    folders: { id: string; name: string }[],
    files: DriveApiFile[]
  ) => {
    const proj = projects.find((p) => p.id === projectId);
    const token = getDriveAccessToken();
    if (!proj || !token) return;
    const gal = await getGalleryByToken(proj.galleryToken);
    if (!gal) return;
    const res = await syncDriveFilesToProject({
      project: proj,
      gallery: gal,
      driveFiles: files,
      folders,
      driveAccessToken: token,
    });
    notify(
      'success',
      'Google Drive synchronized',
      `Imported ${res.added} new photo(s) into ${proj.name} (${res.skippedDuplicates} duplicates skipped).`
    );
    handleOpenProject(proj.id);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111114] z-20">
        <div className="h-16 px-5 flex items-center border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <BrandLogo size="sm" />
        </div>

        <div className="p-3.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setStagedDriveFolders([]);
              setStagedDriveFiles([]);
              setActiveTab('create-project');
            }}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id ||
              (item.id === 'projects' &&
                (activeTab === 'project-detail' || activeTab === 'create-project'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-[#1E1E24] dark:text-[#C6A87C]'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#18181D] hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#C6A87C]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2 shrink-0">
          <div className="flex items-center gap-2.5 px-2 py-1">
            <img
              src={profile.profilePictureUrl || GENERATED_ASSETS.photographerAvatar}
              alt={profile.photographerName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-neutral-300 dark:border-neutral-700 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{profile.studioName}</p>
              <p className="text-[11px] text-neutral-500 truncate">{profile.photographerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-[#111114] h-full flex flex-col border-r border-neutral-200 dark:border-neutral-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800">
              <BrandLogo size="sm" />
              <button type="button" onClick={() => setMobileDrawerOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium ${
                      activeTab === item.id
                        ? 'bg-neutral-900 text-white dark:bg-[#1E1E24] dark:text-[#C6A87C]'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge ? <span className="font-mono text-[#C6A87C]">{item.badge}</span> : null}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-red-500"
              >
                <LogOut className="w-4 h-4" /> Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Context Header */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 border-b border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6]/90 dark:bg-[#0D0D0F]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2 truncate">
              <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                {profile.studioName}
              </span>
              <span>/</span>
              <span className="capitalize truncate">
                {activeTab === 'project-detail' && activeProject
                  ? activeProject.name
                  : activeTab.replace('-', ' ')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Open notifications"
              className="relative p-2 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C6A87C] text-[#0D0D0F] font-mono text-[10px] font-bold flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setStagedDriveFolders([]);
                setStagedDriveFiles([]);
                setActiveTab('create-project');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium tracking-[0.16em] text-[#9E7D4A] dark:text-[#C6A87C]">
                    Studio Overview
                  </p>
                  <h1 className="font-serif text-3xl sm:text-4xl font-semibold mt-1">
                    Welcome back, {profile.photographerName}
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('drive')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-[#C6A87C]" />
                    Google Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create-project')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Project
                  </button>
                </div>
              </div>

              {/* 8 Live Database KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Projects', value: dashboardStats.totalProjects, icon: FolderKanban },
                  { label: 'Active Projects', value: dashboardStats.activeProjects, icon: FolderOpen },
                  { label: 'Completed Projects', value: dashboardStats.completedProjects, icon: CheckCircle2 },
                  { label: 'Total Clients', value: dashboardStats.totalClients, icon: Users },
                  { label: 'Total Photos', value: dashboardStats.totalPhotos, icon: ImageIcon },
                  { label: 'Selected Photos', value: dashboardStats.totalSelected, icon: Heart, accent: true },
                  { label: 'Rejected Photos', value: dashboardStats.totalRejected, icon: XCircle },
                  { label: 'Pending Selections', value: dashboardStats.pendingSelections, icon: Clock },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-5 flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">{kpi.label}</p>
                        <p
                          className={`font-mono tabular-nums text-2xl sm:text-3xl font-semibold mt-1.5 ${
                            kpi.accent ? 'text-[#9E7D4A] dark:text-[#C6A87C]' : ''
                          }`}
                        >
                          {kpi.value.toLocaleString()}
                        </p>
                      </div>
                      <Icon className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                    </div>
                  );
                })}
              </div>

              {/* Recent Projects & Recent Activities */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
                  <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Recent Projects</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('projects')}
                      className="text-xs text-[#9E7D4A] dark:text-[#C6A87C] font-medium hover:underline"
                    >
                      View all projects
                    </button>
                  </div>

                  {projects.length === 0 ? (
                    <div className="p-10 text-center space-y-4">
                      <Camera className="w-8 h-8 mx-auto text-[#C6A87C]" />
                      <div className="space-y-1">
                        <p className="font-serif text-xl font-semibold">Create your first photography project</p>
                        <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                          Connect a Google Drive wedding folder or try a local editorial showcase to generate a private client selection link.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('create-project')}
                        className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                      >
                        Create First Project
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                      {projects.slice(0, 6).map((p) => {
                        const pct =
                          p.selectionLimit > 0
                            ? Math.min(100, Math.round((p.selectedCount / p.selectionLimit) * 100))
                            : 0;
                        return (
                          <div
                            key={p.id}
                            onClick={() => handleOpenProject(p.id)}
                            className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-neutral-50 dark:hover:bg-neutral-800/30 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <img
                                src={p.coverImageUrl || GENERATED_ASSETS.heroWedding}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className="w-14 h-11 rounded-lg object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{p.name}</p>
                                <p className="text-xs text-neutral-500 truncate">
                                  {p.clientName} · {p.category} · {p.totalPhotos} photos
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-5 shrink-0">
                              <div className="w-32 space-y-1">
                                <div className="flex justify-between font-mono tabular-nums text-[11px]">
                                  <span className="text-[#9E7D4A] dark:text-[#C6A87C]">
                                    {p.selectedCount}/{p.selectionLimit}
                                  </span>
                                  <span className="text-neutral-500">{pct}%</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                                  <div
                                    className="h-full bg-[#C6A87C]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                              <span
                                className={`text-xs font-medium w-20 text-right ${
                                  p.isLocked
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-neutral-500'
                                }`}
                              >
                                {p.isLocked ? 'Submitted' : 'Active'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recent Activities / Notifications Feed */}
                <div className="xl:col-span-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden">
                  <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Recent Client Activity</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notifications')}
                      className="text-xs text-[#9E7D4A] dark:text-[#C6A87C] hover:underline"
                    >
                      All alerts
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-neutral-500">
                      Real-time client opens, selections, and submissions will stream here.
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                      {notifications.slice(0, 6).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleOpenProject(n.projectId)}
                          className="w-full text-left px-5 py-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/30 transition-colors space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-neutral-500 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] font-mono tabular-nums text-neutral-400">
                            {formatTimestamp(n.createdAt)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'projects' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-serif text-3xl font-semibold">My Projects</h1>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    Track client selection progress, deadlines, and private gallery links across your studio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStagedDriveFolders([]);
                    setStagedDriveFiles([]);
                    setActiveTab('create-project');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> New Project
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#16161A] w-fit">
                  {(
                    [
                      ['all', `All (${projects.length})`],
                      ['active', `Active (${dashboardStats.activeProjects})`],
                      ['submitted', `Submitted (${dashboardStats.completedProjects})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setProjectStatusFilter(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        projectStatusFilter === key
                          ? 'bg-white dark:bg-[#24242A] shadow-sm'
                          : 'text-neutral-500'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="Search project, client, or category..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800"
                  />
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] p-12 text-center space-y-3">
                  <FolderKanban className="w-8 h-8 mx-auto text-neutral-400" />
                  <p className="text-sm font-medium">No matching projects found.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create-project')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                  >
                    Create New Project
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredProjects.map((p) => {
                    const pct =
                      p.selectionLimit > 0
                        ? Math.min(100, Math.round((p.selectedCount / p.selectionLimit) * 100))
                        : 0;
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] overflow-hidden flex flex-col"
                      >
                        <div
                          onClick={() => handleOpenProject(p.id)}
                          className="relative h-44 bg-neutral-900 cursor-pointer group"
                        >
                          <img
                            src={p.coverImageUrl || GENERATED_ASSETS.heroWedding}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                          <div className="absolute bottom-3 inset-x-4 text-white">
                            <p className="text-[11px] text-[#E5D0AD]">
                              {p.category} · {p.eventDate ? formatShortDate(p.eventDate) : 'Date TBD'}
                            </p>
                            <h3 className="font-serif text-xl font-semibold truncate">{p.name}</h3>
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-neutral-500">Client: {p.clientName}</span>
                              <span
                                className={
                                  p.isLocked
                                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                    : 'text-[#9E7D4A] dark:text-[#C6A87C] font-medium'
                                }
                              >
                                {p.isLocked ? 'Submitted' : 'Active'}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between font-mono tabular-nums text-[11px]">
                                <span>
                                  Selected {p.selectedCount} / {p.selectionLimit}
                                </span>
                                <span className="text-neutral-500">{p.totalPhotos} total</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                                <div className="h-full bg-[#C6A87C]" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                            <button
                              type="button"
                              onClick={() => handleOpenProject(p.id)}
                              className="flex-1 py-2 rounded-lg text-xs font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]"
                            >
                              Open Project
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewGalleryToken(p.galleryToken)}
                              aria-label="Preview client gallery"
                              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'create-project' && (
            <CreateProjectView
              profile={profile}
              driveConnection={driveConnection}
              onDriveConnectionChange={setDriveConnection}
              initialDriveFolders={stagedDriveFolders}
              initialDriveFiles={stagedDriveFiles}
              onCancel={() => setActiveTab('projects')}
              onCreated={(id) => handleOpenProject(id)}
              onNotify={notify}
            />
          )}

          {activeTab === 'project-detail' && activeProject && (
            <ProjectDetailView
              project={activeProject}
              profile={profile}
              driveConnection={driveConnection}
              onDriveConnectionChange={setDriveConnection}
              onBack={() => setActiveTab('projects')}
              onPreviewGallery={(token) => setPreviewGalleryToken(token)}
              onDeleted={() => {
                setActiveProjectId(null);
                setActiveTab('projects');
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'galleries' && (
            <GalleriesManagerView
              projects={projects}
              profile={profile}
              onOpenProject={handleOpenProject}
              onPreviewGallery={(token) => setPreviewGalleryToken(token)}
              onNotify={notify}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsDirectoryView
              uid={profile.uid}
              clients={clients}
              projects={projects}
              onNotify={notify}
            />
          )}

          {activeTab === 'drive' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl font-semibold">Google Drive</h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Browse your Google Drive folders, inspect photo metadata, and import or synchronize folders into projects without duplicates.
                </p>
              </div>
              <DriveBrowser
                uid={profile.uid}
                userEmail={profile.email}
                driveConnection={driveConnection}
                onDriveConnectionChange={setDriveConnection}
                projects={projects}
                mode="standalone"
                onImportToProject={handleImportDriveIntoProject}
                onCreateProjectWithFolders={(folders, files) => {
                  setStagedDriveFolders(folders);
                  setStagedDriveFiles(files);
                  setActiveTab('create-project');
                }}
                onNotify={notify}
              />
            </div>
          )}

          {activeTab === 'reports' && (
            <ReportsAndExportsView
              projects={projects}
              profile={profile}
              onOpenProject={handleOpenProject}
              onNotify={notify}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onOpenProject={handleOpenProject}
              onNotify={notify}
            />
          )}

          {activeTab === 'profile' && (
            <PhotographerProfileView
              profile={profile}
              onProfileUpdated={setProfile}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              profile={profile}
              theme={theme}
              onToggleTheme={toggleTheme}
              onProfileUpdated={setProfile}
              onLogoutAllDevices={handleLogoutAllDevices}
              onNotify={notify}
            />
          )}

          {activeTab === 'billing' && (
            <SubscriptionView
              profile={profile}
              projectCount={projects.length}
              totalPhotosCount={dashboardStats.totalPhotos}
              onProfileUpdated={setProfile}
              onNotify={notify}
            />
          )}

          {activeTab === 'android' && (
            <AndroidCompanionView
              profile={profile}
              projects={projects}
              notifications={notifications}
              theme={theme}
              onToggleTheme={toggleTheme}
              onOpenProject={handleOpenProject}
              onCreateProject={() => setActiveTab('create-project')}
              onPreviewGallery={(token) => setPreviewGalleryToken(token)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Responsive Android / Mobile 5-Tab Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md grid grid-cols-5">
        {(
          [
            ['dashboard', 'Home', LayoutDashboard],
            ['projects', 'Projects', FolderKanban],
            ['galleries', 'Gallery', ImageIcon],
            ['notifications', 'Alerts', Bell],
            ['profile', 'Profile', UserIcon],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#9E7D4A] dark:text-[#C6A87C]' : 'text-neutral-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <ToastContainer toasts={toasts} />
    </div>
  );
}

function ToastContainer({ toasts }: { toasts: ToastMessage[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-16 lg:bottom-5 right-4 z-50 space-y-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#18181D] text-neutral-900 dark:text-[#F5F5F3] px-4 py-3 shadow-lg text-xs"
        >
          <p className="font-semibold">{t.title}</p>
          {t.description && (
            <p className="text-neutral-500 dark:text-neutral-400 mt-0.5">{t.description}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PhotoSelectApp />
    </ErrorBoundary>
  );
}
