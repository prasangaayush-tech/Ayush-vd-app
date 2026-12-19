import {spawn} from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type {MediaInspectResult} from '../src/types.ts';
import {
  AUDIO_TIERS,
  DOWNLOAD_BASE_DIR,
  VIDEO_TIERS,
  removeFileSafely,
  resolveFfmpegPath,
  sanitizeFilename,
  validatePublicHttpUrl,
} from './security.ts';
import type {EngineDownloadContext, EngineInspectContext, MediaEngine} from './types.ts';

const MEDIA_EXT_REGEX = /\.(mp4|m4v|webm|mov|mp3|m4a|aac|ogg|wav)$/i;
const MAX_TRANSIENT_RETRIES = 2;

export async function probeDirectMediaStream(rawUrl: string): Promise<MediaInspectResult | null> {
  const parsedUrl = await validatePublicHttpUrl(rawUrl);
  const pathLower = parsedUrl.pathname.toLowerCase();
  const hasMediaExt = MEDIA_EXT_REGEX.test(pathLower);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
      },
    });
    if (res.url) {
      await validatePublicHttpUrl(res.url);
    }
    if (!res.ok) {
      return null;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isMediaMime = contentType.startsWith('video/') || contentType.startsWith('audio/');
    if (!isMediaMime && !hasMediaExt) {
      return null;
    }

    const contentLengthHeader = res.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
    const validSize = contentLength && Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null;
    const acceptRanges = (res.headers.get('accept-ranges') || '').toLowerCase() === 'bytes';

    const isAudioOnly = contentType.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|wav)$/i.test(pathLower);
    const rawName = decodeURIComponent(path.basename(parsedUrl.pathname) || 'Direct_Media');
    const title = sanitizeFilename(rawName.replace(/\.[^.]+$/, ''));

    return {
      url: parsedUrl.toString(),
      title,
      uploader: parsedUrl.hostname,
      durationSeconds: null,
      thumbnailUrl: null,
      platform: 'direct',
      isDirectMedia: true,
      directContentType: contentType || (isAudioOnly ? 'audio/mpeg' : 'video/mp4'),
      resolvedMediaUrl: parsedUrl.toString(),
      videoQualities: [
        ...VIDEO_TIERS.map((tier) => ({
          value: tier.value,
          label: tier.label,
          available: false,
          estimatedSizeBytes: null,
          note: 'Direct stream',
        })),
        {
          value: 'original',
          label: 'Original',
          available: !isAudioOnly,
          estimatedSizeBytes: !isAudioOnly ? validSize : null,
          note: !isAudioOnly ? 'Original stream' : 'Audio only file',
        },
      ],
      audioQualities: AUDIO_TIERS.map((tier) => ({
        value: tier.value,
        label: tier.label,
        available: tier.value === '192',
        estimatedSizeBytes: isAudioOnly && tier.value === '192' ? validSize : null,
        note: tier.value === '192' ? (isAudioOnly ? 'Original audio' : 'Extract audio') : 'Uses source bitrate',
      })),
      sourceMaxHeight: null,
      sourceAudioBitrateKbps: null,
      supportsRange: acceptRanges,
      engineId: 'direct-http',
      engineName: 'Direct HTTP Stream',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function streamUrlToDiskWithRetry(ctx: EngineDownloadContext, targetUrl: string): Promise<string> {
  const {job, broadcast, isCanceled} = ctx;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
    if (isCanceled(job)) {
      throw new Error('Canceled by user');
    }

    if (attempt > 0) {
      job.retryCount = attempt;
      broadcast(job);
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }

    const parsed = await validatePublicHttpUrl(targetUrl);
    const controller = new AbortController();
    job.abortController = controller;

    const rawExt = path.extname(parsed.pathname).toLowerCase() || (job.format === 'mp3' ? '.mp3' : '.mp4');
    const safeExt = /\.(mp4|m4v|webm|mov|mp3|m4a|aac|ogg|wav)$/i.test(rawExt)
      ? rawExt
      : job.format === 'mp3'
        ? '.mp3'
        : '.mp4';
    const tempDownloadPath = path.join(DOWNLOAD_BASE_DIR, `${job.jobId}-raw${safeExt}`);

    try {
      const res = await fetch(parsed.toString(), {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
        },
      });
      if (res.url) {
        await validatePublicHttpUrl(res.url);
      }

      if (!res.ok || !res.body) {
        const retryable = res.status >= 500 || res.status === 429;
        const err = new Error(`Remote server returned HTTP ${res.status}`);
        if (retryable && attempt < MAX_TRANSIENT_RETRIES) {
          lastError = err;
          continue;
        }
        throw err;
      }

      const totalHeader = res.headers.get('content-length');
      const total = totalHeader ? Number(totalHeader) : null;
      job.totalBytes = total && Number.isFinite(total) ? total : null;

      const outStream = fs.createWriteStream(tempDownloadPath);
      const reader = res.body.getReader();
      let downloaded = 0;
      let lastTickTime = Date.now();
      let lastTickBytes = 0;

      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (value) {
          outStream.write(Buffer.from(value));
          downloaded += value.byteLength;
          const now = Date.now();
          const elapsed = (now - lastTickTime) / 1000;
          if (elapsed >= 0.35) {
            const speed = (downloaded - lastTickBytes) / elapsed;
            job.downloadedBytes = downloaded;
            job.speedBytesPerSec = Math.round(speed);
            if (job.totalBytes && job.totalBytes > 0) {
              job.percent = Math.min(99, Math.round((downloaded / job.totalBytes) * 100));
              job.etaSeconds = speed > 0 ? Math.round((job.totalBytes - downloaded) / speed) : null;
            }
            lastTickTime = now;
            lastTickBytes = downloaded;
            broadcast(job);
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        outStream.end(() => resolve());
        outStream.on('error', reject);
      });

      return tempDownloadPath;
    } catch (err) {
      await removeFileSafely(tempDownloadPath);
      if (isCanceled(job)) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Direct download stream failed.');
      if (attempt >= MAX_TRANSIENT_RETRIES) {
        throw lastError;
      }
    }
  }

  throw lastError || new Error('Direct download stream failed.');
}

export async function downloadDirectStreamToJob(
  ctx: EngineDownloadContext,
  overrideMediaUrl?: string,
): Promise<void> {
  const {job, broadcast, isCanceled} = ctx;
  await fsp.mkdir(DOWNLOAD_BASE_DIR, {recursive: true});

  job.status = 'downloading';
  broadcast(job);

  const sourceUrl = overrideMediaUrl || job.resolvedMediaUrl || job.url;
  const tempDownloadPath = await streamUrlToDiskWithRetry(ctx, sourceUrl);

  if (isCanceled(job)) {
    await removeFileSafely(tempDownloadPath);
    return;
  }

  const rawExt = path.extname(tempDownloadPath).toLowerCase();
  if (job.format === 'mp3' && rawExt !== '.mp3') {
    job.status = 'processing';
    job.percent = 95;
    broadcast(job);
    const mp3Path = path.join(DOWNLOAD_BASE_DIR, `${job.jobId}.mp3`);
    await new Promise<void>((resolve, reject) => {
      const ff = spawn(
        resolveFfmpegPath(),
        ['-y', '-i', tempDownloadPath, '-vn', '-ab', `${job.qualityValue}k`, '-f', 'mp3', mp3Path],
        {shell: false},
      );
      ff.on('error', reject);
      ff.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error('Audio conversion with ffmpeg failed.'));
      });
    });
    await removeFileSafely(tempDownloadPath);
    job.filePath = mp3Path;
    job.mimeType = 'audio/mpeg';
    job.fileName = `${sanitizeFilename(job.title)}.mp3`;
  } else {
    job.filePath = tempDownloadPath;
    job.mimeType = job.format === 'mp3' ? 'audio/mpeg' : 'video/mp4';
    const finalExt = job.format === 'mp3' ? '.mp3' : '.mp4';
    job.fileName = `${sanitizeFilename(job.title)}${finalExt}`;
  }

  const stats = await fsp.stat(job.filePath);
  job.fileSizeBytes = stats.size;
  job.downloadedBytes = stats.size;
  job.totalBytes = stats.size;
  job.percent = 100;
  job.speedBytesPerSec = null;
  job.etaSeconds = 0;
  job.status = 'completed';
  job.completedAt = Date.now();
  broadcast(job);
}

export const directHttpEngine: MediaEngine = {
  id: 'direct-http',
  name: 'Direct HTTP Stream',
  role: 'primary',
  priority: 10,
  description: 'Direct MP4/MP3/WebM HTTP streams with Range probing, automatic transient retries, and MP3 extraction.',
  supportedPlatforms: ['Direct MP4/MP3', 'Public CDN Streams'],
  isConfigured: () => true,
  supportsInspect: (ctx: EngineInspectContext) => {
    const pathLower = new URL(ctx.url).pathname.toLowerCase();
    return ctx.platform === 'direct' || MEDIA_EXT_REGEX.test(pathLower);
  },
  supportsDownload: (ctx: EngineDownloadContext) => {
    return Boolean(ctx.job.resolvedMediaUrl) || ctx.job.platform === 'direct';
  },
  inspect: async (ctx: EngineInspectContext) => {
    return probeDirectMediaStream(ctx.url);
  },
  download: async (ctx: EngineDownloadContext) => {
    await downloadDirectStreamToJob(ctx);
  },
  getStatus: () => ({
    id: 'direct-http',
    name: 'Direct HTTP Stream',
    role: 'primary',
    configured: true,
    status: 'online',
    description: 'Direct MP4/MP3 media probing & streaming with automatic retries.',
    supportedPlatforms: ['Direct MP4/MP3', 'CDN Video/Audio'],
  }),
};
