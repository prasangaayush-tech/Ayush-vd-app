import type {ChildProcess} from 'node:child_process';
import type {Response} from 'express';
import type {
  DetectedSource,
  DownloadJobSnapshot,
  EngineId,
  EngineStatusSummary,
  MediaInspectResult,
} from '../src/types.ts';

export interface InternalJob extends DownloadJobSnapshot {
  filePath: string | null;
  mimeType: string | null;
  process: ChildProcess | null;
  abortController: AbortController | null;
  cookieFilePath: string | null;
  resolvedMediaUrl: string | null;
  sseListeners: Set<Response>;
  cleanupTimer: NodeJS.Timeout | null;
}

export interface EngineInspectContext {
  url: string;
  platform: DetectedSource;
  cookiePath: string | null;
  proxyUrl: string | null;
}

export interface EngineDownloadContext {
  job: InternalJob;
  proxyUrl: string | null;
  broadcast: (job: InternalJob) => void;
  isCanceled: (job: InternalJob) => boolean;
}

export interface MediaEngine {
  id: EngineId;
  name: string;
  role: 'primary' | 'secondary' | 'fallback';
  priority: number;
  description: string;
  supportedPlatforms: string[];
  isConfigured: () => boolean;
  supportsInspect: (ctx: EngineInspectContext) => boolean;
  supportsDownload: (ctx: EngineDownloadContext) => boolean;
  inspect: (ctx: EngineInspectContext) => Promise<MediaInspectResult | null>;
  download: (ctx: EngineDownloadContext) => Promise<void>;
  getStatus: () => EngineStatusSummary;
}
