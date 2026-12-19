import type {
  EngineAttempt,
  EngineStatusSummary,
  MediaInspectResult,
} from '../src/types.ts';
import {directHttpEngine} from './directEngine.ts';
import {publicMetaFallbackEngine} from './publicMetaEngine.ts';
import {removeFileSafely} from './security.ts';
import {secondaryApiEngine} from './secondaryApiEngine.ts';
import type {
  EngineDownloadContext,
  EngineInspectContext,
  InternalJob,
  MediaEngine,
} from './types.ts';
import {ytDlpPrimaryEngine} from './ytDlpEngine.ts';

const ALL_ENGINES: MediaEngine[] = [
  directHttpEngine,
  ytDlpPrimaryEngine,
  secondaryApiEngine,
  publicMetaFallbackEngine,
].sort((a, b) => a.priority - b.priority);

export function getEngineStatuses(): EngineStatusSummary[] {
  return ALL_ENGINES.map((engine) => engine.getStatus());
}

export interface InspectManagerOptions extends EngineInspectContext {
  autoFallback: boolean;
  engineMode: 'auto' | 'primary-only';
}

export async function inspectWithMultiEngine(
  opts: InspectManagerOptions,
): Promise<MediaInspectResult> {
  const attempts: EngineAttempt[] = [];
  let primaryFailure: (Error & {code?: string}) | null = null;
  let lastError: (Error & {code?: string}) | null = null;

  const allowSecondary = opts.engineMode === 'auto' && opts.autoFallback;

  for (const engine of ALL_ENGINES) {
    if (!engine.isConfigured()) {
      attempts.push({
        engineId: engine.id,
        engineName: engine.name,
        status: 'skipped',
        errorCode: 'NOT_CONFIGURED',
        errorMessage: 'Not configured on server.',
        durationMs: 0,
      });
      continue;
    }

    if (engine.role !== 'primary' && !allowSecondary) {
      continue;
    }

    if (!engine.supportsInspect(opts)) {
      continue;
    }

    const startedAt = Date.now();
    try {
      const result = await engine.inspect(opts);
      const elapsed = Date.now() - startedAt;

      if (result) {
        attempts.push({
          engineId: engine.id,
          engineName: engine.name,
          status: 'succeeded',
          durationMs: elapsed,
        });

        const fallbackTriggered = Boolean(primaryFailure);
        return {
          ...result,
          engineId: engine.id,
          engineName: engine.name,
          fallbackTriggered,
          fallbackReason: primaryFailure ? primaryFailure.message : null,
          engineAttempts: attempts,
        };
      }

      // Clean "not applicable" return (e.g. webpage is not a direct MP4 stream)
      attempts.push({
        engineId: engine.id,
        engineName: engine.name,
        status: 'skipped',
        errorCode: 'NOT_APPLICABLE',
        errorMessage: 'No direct media header detected; handing off to extractor.',
        durationMs: elapsed,
      });
    } catch (err) {
      const elapsed = Date.now() - startedAt;
      const e = err as Error & {code?: string};
      attempts.push({
        engineId: engine.id,
        engineName: engine.name,
        status: 'failed',
        errorCode: e.code || 'ENGINE_FAILED',
        errorMessage: e.message || 'Engine failed.',
        durationMs: elapsed,
      });
      if (!primaryFailure && engine.id === 'yt-dlp-primary') {
        primaryFailure = e;
      }
      lastError = e;
    }
  }

  const finalError = primaryFailure || lastError || new Error('All compatible engines failed to inspect this link.');
  (finalError as Error & {attempts?: EngineAttempt[]}).attempts = attempts;
  throw finalError;
}

export async function runJobWithMultiEngineFallback(
  ctx: EngineDownloadContext & {
    isDirectMedia: boolean;
    autoFallback: boolean;
    engineMode: 'auto' | 'primary-only';
    scheduleCleanup: (job: InternalJob) => void;
  },
): Promise<void> {
  const {job, broadcast, isCanceled, isDirectMedia, autoFallback, engineMode, scheduleCleanup} = ctx;
  const attempts: EngineAttempt[] = [];
  const allowSecondary = engineMode === 'auto' && autoFallback;

  const candidateEngines: MediaEngine[] = [];
  if (isDirectMedia || job.resolvedMediaUrl) {
    candidateEngines.push(directHttpEngine);
  }
  if (job.platform !== 'direct') {
    candidateEngines.push(ytDlpPrimaryEngine);
  } else if (!isDirectMedia && !job.resolvedMediaUrl) {
    candidateEngines.push(ytDlpPrimaryEngine);
  }

  if (allowSecondary) {
    if (secondaryApiEngine.isConfigured() && secondaryApiEngine.supportsDownload(ctx)) {
      candidateEngines.push(secondaryApiEngine);
    }
    if (publicMetaFallbackEngine.supportsDownload(ctx)) {
      candidateEngines.push(publicMetaFallbackEngine);
    }
  }

  let primaryFailure: (Error & {code?: string}) | null = null;
  let lastError: (Error & {code?: string}) | null = null;

  try {
    for (let i = 0; i < candidateEngines.length; i++) {
      const engine = candidateEngines[i];
      if (isCanceled(job)) {
        scheduleCleanup(job);
        return;
      }

      job.engineId = engine.id;
      job.engineName = engine.name;
      if (i > 0 && primaryFailure) {
        job.fallbackTriggered = true;
        job.fallbackReason = primaryFailure.message;
        job.percent = 0;
        job.downloadedBytes = 0;
        job.speedBytesPerSec = null;
      }
      broadcast(job);

      const startedAt = Date.now();
      try {
        await engine.download(ctx);
        if (isCanceled(job)) {
          scheduleCleanup(job);
          return;
        }
        attempts.push({
          engineId: engine.id,
          engineName: engine.name,
          status: 'succeeded',
          durationMs: Date.now() - startedAt,
        });
        job.engineAttempts = attempts;
        broadcast(job);
        scheduleCleanup(job);
        return;
      } catch (err) {
        if (isCanceled(job)) {
          scheduleCleanup(job);
          return;
        }
        const e = err as Error & {code?: string};
        attempts.push({
          engineId: engine.id,
          engineName: engine.name,
          status: 'failed',
          errorCode: e.code || 'DOWNLOAD_FAILED',
          errorMessage: e.message || 'Engine download failed.',
          durationMs: Date.now() - startedAt,
        });
        if (!primaryFailure) {
          primaryFailure = e;
        }
        lastError = e;
      }
    }

    const finalError: Error & {code?: string} =
      primaryFailure || lastError || new Error('All download engines failed.');
    job.status = 'failed';
    job.errorCode = finalError.code || 'DOWNLOAD_FAILED';
    job.errorMessage = finalError.message || 'Download failed.';
    job.engineAttempts = attempts;
    broadcast(job);
    scheduleCleanup(job);
  } finally {
    await removeFileSafely(job.cookieFilePath);
    job.cookieFilePath = null;
  }
}
