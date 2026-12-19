export type SocialPlatform = 'facebook' | 'instagram' | 'tiktok' | 'youtube';
export type ExtendedPlatform = 'twitter' | 'reddit' | 'vimeo';
export type DetectedSource = SocialPlatform | ExtendedPlatform | 'direct';
export type MediaFormat = 'mp4' | 'mp3';

export type VideoQualityValue = '360' | '480' | '720' | '1080' | '1440' | '2160' | 'original';
export type AudioQualityValue = '64' | '128' | '192' | '256' | '320';

export type EngineId =
  | 'direct-http'
  | 'yt-dlp-primary'
  | 'yt-dlp-android'
  | 'secondary-api'
  | 'public-web-fallback';

export interface EngineAttempt {
  engineId: EngineId;
  engineName: string;
  status: 'succeeded' | 'failed' | 'skipped';
  errorCode?: string;
  errorMessage?: string;
  durationMs: number;
}

export interface EngineStatusSummary {
  id: EngineId;
  name: string;
  role: 'primary' | 'secondary' | 'fallback';
  configured: boolean;
  status: 'online' | 'standby' | 'unconfigured';
  description: string;
  supportedPlatforms: string[];
}

export interface VideoQualityOption {
  value: VideoQualityValue;
  label: string;
  available: boolean;
  estimatedSizeBytes: number | null;
  note?: string;
}

export interface AudioQualityOption {
  value: AudioQualityValue;
  label: string;
  available: boolean;
  estimatedSizeBytes: number | null;
  note?: string;
}

export interface MediaInspectResult {
  url: string;
  title: string;
  uploader: string;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  platform: DetectedSource;
  isDirectMedia: boolean;
  directContentType: string | null;
  resolvedMediaUrl?: string | null;
  videoQualities: VideoQualityOption[];
  audioQualities: AudioQualityOption[];
  sourceMaxHeight: number | null;
  sourceAudioBitrateKbps: number | null;
  supportsRange: boolean;
  engineId?: EngineId;
  engineName?: string;
  fallbackTriggered?: boolean;
  fallbackReason?: string | null;
  engineAttempts?: EngineAttempt[];
}

export type JobStatus =
  | 'queued'
  | 'downloading'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'canceled';

export interface DownloadJobSnapshot {
  jobId: string;
  url: string;
  title: string;
  thumbnailUrl: string | null;
  platform: DetectedSource;
  format: MediaFormat;
  qualityLabel: string;
  qualityValue: string;
  status: JobStatus;
  percent: number;
  speedBytesPerSec: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  etaSeconds: number | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  errorMessage: string | null;
  errorCode: string | null;
  createdAt: number;
  completedAt: number | null;
  engineId?: EngineId;
  engineName?: string;
  fallbackTriggered?: boolean;
  fallbackReason?: string | null;
  retryCount?: number;
  engineAttempts?: EngineAttempt[];
}

export interface HistoryItem {
  id: string;
  jobId: string;
  sourceUrl: string;
  title: string;
  fileName: string;
  thumbnailUrl: string | null;
  platform: DetectedSource;
  format: MediaFormat;
  qualityLabel: string;
  fileSizeBytes: number | null;
  downloadedAt: number;
  status: 'completed' | 'failed' | 'canceled';
  engineName?: string;
}

export type AppLanguage = 'en' | 'si';

export interface AppSettings {
  language: AppLanguage;
  surfaceTheme: 'navy' | 'obsidian';
  defaultFormat: MediaFormat;
  defaultVideoQuality: VideoQualityValue;
  defaultAudioQuality: AudioQualityValue;
  autoFallback: boolean;
  engineMode: 'auto' | 'primary-only';
  cookiesText: string;
  proxyUrl: string;
  soundEffects: boolean;
}
