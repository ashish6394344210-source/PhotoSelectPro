import { Timestamp } from 'firebase/firestore';

export const EVENT_CATEGORIES = [
  'Wedding',
  'Pre-Wedding',
  'Engagement',
  'Reception',
  'Birthday',
  'Maternity',
  'Baby Shoot',
  'Fashion Shoot',
  'Product Photography',
  'Corporate Event',
  'Other',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export type PhotoState = 'pending' | 'selected' | 'rejected';
export type ProjectStatus = 'draft' | 'active' | 'submitted' | 'completed' | 'expired';
export type GalleryStatus = 'active' | 'submitted' | 'expired';
export type PlanTier = 'starter' | 'professional' | 'studio';

export const GENERATED_ASSETS = {
  heroWedding: '/src/assets/images/hero_wedding_editorial_1796500026624.jpg',
  weddingCeremony: '/src/assets/images/wedding_ceremony_gold_1796500027197.jpg',
  preweddingPortrait: '/src/assets/images/prewedding_portrait_minimal_1796500027284.jpg',
  bridalDetail: '/src/assets/images/bridal_detail_macro_1796500027555.jpg',
  photographerAvatar: '/src/assets/images/photographer_studio_avatar_1796500027926.jpg',
} as const;

export interface PhotographerProfile {
  uid: string;
  photographerName: string;
  studioName: string;
  profilePictureUrl?: string;
  studioLogoUrl?: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  studioAddress?: string;
  website?: string;
  instagramUrl?: string;
  businessDescription?: string;
  planTier: PlanTier;
  themePreference?: 'dark' | 'light';
  emailNotifications?: boolean;
  onboardingCompleted: boolean;
  sessionEpoch?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ClientRecord {
  id: string;
  photographerId: string;
  name: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DriveConnection {
  photographerId: string;
  gmailAccount?: string;
  displayName?: string;
  status: 'connected' | 'disconnected';
  syncedFoldersCount?: number;
  importedPhotosCount?: number;
  lastSyncedAt?: Timestamp;
  updatedAt: Timestamp;
}

export interface DriveFolderRecord {
  id: string;
  photographerId: string;
  driveFolderId: string;
  folderName: string;
  projectId?: string;
  projectName?: string;
  photoCount: number;
  lastSyncedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Project {
  id: string;
  photographerId: string;
  name: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  category: string;
  eventDate?: string;
  description?: string;
  welcomeMessage?: string;
  driveFolderIds?: string[];
  driveFolderNames?: string[];
  galleryToken: string;
  coverImageUrl?: string;
  totalPhotos: number;
  selectedCount: number;
  rejectedCount: number;
  pendingCount: number;
  selectionLimit: number;
  allowExtraSelections?: boolean;
  selectionDeadline?: string;
  galleryExpiryDate?: string;
  passwordRequired?: boolean;
  galleryEnabled: boolean;
  isLocked: boolean;
  status: ProjectStatus;
  submittedAt?: string;
  lastActivityAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Gallery {
  galleryToken: string;
  projectId: string;
  photographerId: string;
  studioName: string;
  studioLogoUrl?: string;
  studioWebsite?: string;
  studioInstagram?: string;
  projectName: string;
  clientName: string;
  category?: string;
  eventDate?: string;
  welcomeMessage?: string;
  coverImageUrl?: string;
  totalPhotos: number;
  selectedCount: number;
  rejectedCount: number;
  pendingCount: number;
  selectionLimit: number;
  allowExtraSelections?: boolean;
  selectionDeadline?: string;
  galleryExpiryDate?: string;
  passwordRequired?: boolean;
  passwordHash?: string;
  isEnabled: boolean;
  isLocked: boolean;
  status: GalleryStatus;
  submittedAt?: string;
  lastActivityAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GalleryPhoto {
  id: string;
  galleryToken: string;
  projectId: string;
  photographerId: string;
  driveFileId?: string;
  filename: string;
  mimeType?: string;
  thumbnailUrl: string;
  previewUrl: string;
  fileSize?: number;
  width?: number;
  height?: number;
  modifiedTime?: string;
  folderId?: string;
  folderName?: string;
  source: 'google_drive' | 'sample';
  state: PhotoState;
  sortOrder: number;
  stateUpdatedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SelectionSubmission {
  id: string;
  galleryToken: string;
  projectId: string;
  photographerId: string;
  clientName: string;
  totalPhotos: number;
  selectedCount: number;
  rejectedCount: number;
  pendingCount: number;
  selectedPhotoIds?: string[];
  selectedFilenames?: string[];
  selectedDriveFileIds?: string[];
  note?: string;
  submittedAt: Timestamp;
}

export interface ActivityLog {
  id: string;
  galleryToken: string;
  projectId: string;
  photographerId: string;
  actor: 'client' | 'photographer';
  type:
    | 'gallery_opened'
    | 'selection_started'
    | 'photo_selected'
    | 'photo_rejected'
    | 'photo_reset'
    | 'selection_completed'
    | 'selection_submitted'
    | 'selection_reopened'
    | 'drive_synced'
    | 'project_created';
  message: string;
  photoFilename?: string;
  createdAt: Timestamp;
}

export interface NotificationItem {
  id: string;
  photographerId: string;
  projectId: string;
  galleryToken: string;
  projectName: string;
  clientName: string;
  type:
    | 'gallery_opened'
    | 'selection_started'
    | 'photo_selected'
    | 'photo_rejected'
    | 'selection_completed'
    | 'selection_submitted'
    | 'expiry_reminder'
    | 'deadline_reminder';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface DriveApiFolder {
  id: string;
  name: string;
  modifiedTime?: string;
  parents?: string[];
}

export interface DriveApiFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
  };
  folderId?: string;
  folderName?: string;
}

export type DashboardTab =
  | 'dashboard'
  | 'projects'
  | 'create-project'
  | 'project-detail'
  | 'galleries'
  | 'clients'
  | 'drive'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'billing'
  | 'android';

export type PublicRoute =
  | 'landing'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'gallery';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
