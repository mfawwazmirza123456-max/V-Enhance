export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type SocialPlatform =
  | 'YouTube'
  | 'YouTube Shorts'
  | 'TikTok'
  | 'Instagram Reels'
  | 'X'
  | 'LinkedIn'
  | 'Facebook Reels';

export type VisibilityOption = 'Public' | 'Unlisted' | 'Draft';
export type ExportResolution = '720p' | '1080p' | '4K';

export interface VideoAdjustments {
  brightness: number; // 100 = normal (50..160)
  contrast: number; // 100 = normal (60..160)
  saturation: number; // 100 = normal (0..200)
  warmth: number; // 0 = normal (-50..50)
  sharpness: number; // 0..100
  vignette: number; // 0..100
  volume: number; // 0..150
  playbackRate: number; // 0.5..2.0
  aspectRatio: AspectRatio;
  trimStart: number;
  trimEnd: number;
  captionText: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  studioName: string;
  defaultExportResolution: ExportResolution;
  defaultExportFormat: 'webm' | 'mp4-ready';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConnectedChannel {
  id: string;
  ownerId: string;
  platform: SocialPlatform;
  channelName: string;
  accountHandle: string;
  accountEmail: string;
  channelUrl: string;
  credentialLabel: string;
  defaultVisibility: VisibilityOption;
  defaultHashtags: string;
  isDefault: boolean;
  status: 'connected' | 'paused';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VideoProject {
  id: string;
  ownerId: string;
  title: string;
  fileName: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  trimStart: number;
  trimEnd: number;
  playbackRate: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  sharpness: number;
  vignette: number;
  volume: number;
  captionText: string;
  aiSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiShortClip {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  hookText: string;
  startTime: number;
  endTime: number;
  aspectRatio: AspectRatio;
  suggestedPlatform: string;
  viralityReason: string;
  hashtags: string;
  createdAt?: unknown;
}

export interface ExportRecord {
  id: string;
  ownerId: string;
  projectId: string;
  channelId: string;
  channelName: string;
  accountHandle: string;
  platform: string;
  exportTitle: string;
  caption: string;
  visibility: VisibilityOption;
  resolution: ExportResolution;
  aspectRatio: AspectRatio;
  clipTitle: string;
  durationSec: number;
  status: 'packaged' | 'downloaded';
  createdAt?: unknown;
}

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'YouTube',
  'YouTube Shorts',
  'TikTok',
  'Instagram Reels',
  'X',
  'LinkedIn',
  'Facebook Reels',
];

export const DEFAULT_ADJUSTMENTS: VideoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  sharpness: 0,
  vignette: 0,
  volume: 100,
  playbackRate: 1,
  aspectRatio: '16:9',
  trimStart: 0,
  trimEnd: 0,
  captionText: '',
};
