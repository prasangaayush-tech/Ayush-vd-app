import {spawn} from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type {MediaInspectResult} from '../src/types.ts';
import {
  DOWNLOAD_BASE_DIR,
  type RawYtDlpInfo,
  buildQualityCatalog,
  classifyYtDlpError,
  ensureYtDlpBinary,
  resolveFfmpegPath,
  sanitizeFilename,
} from './security.ts';
import type {EngineDownloadContext, EngineInspectContext, MediaEngine} from './types.ts';

function runYtDlpInspect(
  ytDlpPath: string,
  url: string,
  cookiePath: string | null,
  proxyUrl: string | null,
): Promise<RawYtDlpInfo> {
  return new Promise((resolve, reject) => {
    const args = [
      '--dump-single-json',
      '--no-playlist',
      '--no-warnings',
      '--no-color',
      '--socket-timeout',
      '15',
      '--js-runtimes',
      `node:${process.execPath}`,
    ];
    if (cookiePath) {
      args.push('--cookies', cookiePath);
    }
    if (proxyUrl) {
      args.push('--proxy', proxyUrl);
    }
    args.push('--', url);

    const child = spawn(ytDlpPath, args, {shell: false});
    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Inspection timed out after 40 seconds.'));
    }, 40000);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout.trim()) {
        const err = new Error(stderr || `yt-dlp exited with code ${code}`);
        (err as Error & {stderr?: string}).stderr = stderr;
        reject(err);
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as RawYtDlpInfo;
        resolve(parsed);
      } catch {
        reject(new Error('Failed to parse media metadata from source.'));
      }
    });
  });
}

const TRANSIENT_NON_RETRY_CODES = new Set([
  'AUTH_OR_BOT_CHECK',
  'MEDIA_PRIVATE',
  'DRM_PROTECTED',
  'UNSUPPORTED_URL',
]);

function isTransientYtDlpError(code?: string): boolean {
  return !code || !TRANSIENT_NON_RETRY_CODES.has(code);
}

async function cleanupJobTempArtifacts(jobId: string) {
  try {
    const files = await fsp.readdir(DOWNLOAD_BASE_DIR);
    for (const file of files) {
      if (file.startsWith(`${jobId}.`)) {
        await fsp.unlink(path.join(DOWNLOAD_BASE_DIR, file)).catch(() => {});
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

export const ytDlpPrimaryEngine: MediaEngine = {
  id: 'yt-dlp-primary',
  name: 'Primary Extractor (yt-dlp)',
  role: 'primary',
  priority: 20,
  description: 'Multi-platform media extractor for YouTube, TikTok, Instagram, Facebook, X, Reddit, and Vimeo.',
  supportedPlatforms: ['YouTube', 'Facebook', 'TikTok', 'Instagram', 'X (Twitter)', 'Reddit', 'Vimeo'],
  isConfigured: () => true,
  supportsInspect: () => true,
  supportsDownload: () => true,
  inspect: async (ctx: EngineInspectContext): Promise<MediaInspectResult> => {
    const ytDlpPath = await ensureYtDlpBinary();
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= 1; attempt++) {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 700));
      }
      try {
        const info = await runYtDlpInspect(ytDlpPath, ctx.url, ctx.cookiePath, ctx.proxyUrl);
        const catalog = buildQualityCatalog(info);
        const parsedUrl = new URL(ctx.url);

        const safeTitle = sanitizeFilename(info.title || 'AYUSH_VD_Media');
        const uploader = info.uploader || info.channel || info.creator || parsedUrl.hostname;
        const thumbRaw = typeof info.thumbnail === 'string' && info.thumbnail.startsWith('http') ? info.thumbnail : null;
        const proxiedThumbnail = thumbRaw ? `/api/thumbnail?url=${encodeURIComponent(thumbRaw)}` : null;

        return {
          url: ctx.url,
          title: safeTitle,
          uploader,
          durationSeconds: typeof info.duration === 'number' ? Math.round(info.duration) : null,
          thumbnailUrl: proxiedThumbnail,
          platform: ctx.platform,
          isDirectMedia: false,
          directContentType: null,
          videoQualities: catalog.videoQualities,
          audioQualities: catalog.audioQualities,
          sourceMaxHeight: catalog.sourceMaxHeight,
          sourceAudioBitrateKbps: catalog.sourceAudioBitrateKbps,
          supportsRange: true,
          engineId: 'yt-dlp-primary',
          engineName: 'Primary Extractor (yt-dlp)',
        };
      } catch (err) {
        const e = err as Error & {stderr?: string; code?: string};
        let mapped = e;
        if (e.stderr) {
          const classified = classifyYtDlpError(e.stderr, ctx.platform);
          const wrapped = new Error(classified.message);
          (wrapped as Error & {code?: string}).code = classified.code;
          mapped = wrapped;
        }
        lastErr = mapped;
        if (!isTransientYtDlpError((mapped as Error & {code?: string}).code) || attempt >= 1) {
          throw mapped;
        }
      }
    }
    throw lastErr || new Error('Could not inspect this link.');
  },
  download: async (ctx: EngineDownloadContext): Promise<void> => {
    const {job, proxyUrl, broadcast, isCanceled} = ctx;
    const ytDlpPath = await ensureYtDlpBinary();

    await fsp.mkdir(DOWNLOAD_BASE_DIR, {recursive: true});
    const outTemplate = path.join(DOWNLOAD_BASE_DIR, `${job.jobId}.%(ext)s`);

    const buildArgs = () => {
      const args = [
        '--no-playlist',
        '--no-warnings',
        '--no-color',
        '--newline',
        '--progress-template',
        'download:AYUSH_PROG|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s',
        '--socket-timeout',
        '20',
        '--retries',
        '2',
        '--js-runtimes',
        `node:${process.execPath}`,
        '--ffmpeg-location',
        resolveFfmpegPath(),
        '-o',
        outTemplate,
      ];

      if (job.cookieFilePath) {
        args.push('--cookies', job.cookieFilePath);
      }
      if (proxyUrl) {
        args.push('--proxy', proxyUrl);
      }

      if (job.format === 'mp3') {
        const bitrate = ['64', '128', '192', '256', '320'].includes(job.qualityValue)
          ? job.qualityValue
          : '192';
        args.push('-x', '--audio-format', 'mp3', '--audio-quality', `${bitrate}K`);
      } else if (job.qualityValue === 'original') {
        args.push(
          '-f',
          'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best',
          '--merge-output-format',
          'mp4',
        );
      } else {
        const height = Number(job.qualityValue) || 720;
        args.push(
          '-f',
          `bestvideo[height<=${height}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${height}]+bestaudio/best[height<=${height}]/best`,
          '--merge-output-format',
          'mp4',
        );
      }

      args.push('--', job.url);
      return args;
    };

    const maxAttempts = 3;
    let lastError: (Error & {code?: string}) | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (isCanceled(job)) {
        return;
      }
      if (attempt > 0) {
        job.retryCount = attempt;
        job.speedBytesPerSec = null;
        job.status = 'downloading';
        broadcast(job);
        await cleanupJobTempArtifacts(job.jobId);
        await new Promise((r) => setTimeout(r, 1000 * attempt));
        if (isCanceled(job)) {
          return;
        }
      }

      job.status = 'downloading';
      broadcast(job);

      const child = spawn(ytDlpPath, buildArgs(), {shell: false});
      job.process = child;
      let stderrBuf = '';

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        for (const line of text.split(/\r?\n/)) {
          if (line.startsWith('AYUSH_PROG|')) {
            const [, , dlRaw, totalRaw, estRaw, speedRaw, etaRaw] = line.split('|');
            const downloaded = Number(dlRaw);
            const total = Number(totalRaw) || Number(estRaw) || null;
            const speed = Number(speedRaw) || null;
            const eta = Number(etaRaw) || null;

            if (Number.isFinite(downloaded)) job.downloadedBytes = downloaded;
            if (total && Number.isFinite(total)) job.totalBytes = total;
            if (speed && Number.isFinite(speed)) job.speedBytesPerSec = Math.round(speed);
            if (eta && Number.isFinite(eta)) job.etaSeconds = Math.round(eta);
            if (job.totalBytes && job.totalBytes > 0) {
              job.percent = Math.min(95, Math.round((job.downloadedBytes / job.totalBytes) * 95));
            }
            broadcast(job);
          } else if (
            line.includes('[ExtractAudio]') ||
            line.includes('[Merger]') ||
            line.includes('Merging formats')
          ) {
            job.status = 'processing';
            job.percent = Math.max(job.percent, 96);
            job.speedBytesPerSec = null;
            broadcast(job);
          }
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString('utf8');
      });

      try {
        await new Promise<void>((resolve, reject) => {
          child.on('error', reject);
          child.on('close', (code) => {
            job.process = null;
            if (isCanceled(job)) {
              resolve();
              return;
            }
            if (code === 0) {
              resolve();
            } else {
              const classified = classifyYtDlpError(stderrBuf, job.platform);
              const err = new Error(classified.message);
              (err as Error & {code?: string}).code = classified.code;
              reject(err);
            }
          });
        });

        if (isCanceled(job)) {
          return;
        }
        lastError = null;
        break;
      } catch (err) {
        if (isCanceled(job)) {
          return;
        }
        const e = err as Error & {code?: string};
        lastError = e;
        if (!isTransientYtDlpError(e.code) || attempt >= maxAttempts - 1) {
          await cleanupJobTempArtifacts(job.jobId);
          throw e;
        }
      }
    }

    if (lastError) {
      throw lastError;
    }

    const targetExt = job.format === 'mp3' ? '.mp3' : '.mp4';
    const files = await fsp.readdir(DOWNLOAD_BASE_DIR);
    const produced = files.find((f) => f.startsWith(`${job.jobId}.`) && !f.endsWith('.part'));
    if (!produced) {
      throw new Error('Finished file could not be located on the server.');
    }

    const resolvedPath = path.resolve(DOWNLOAD_BASE_DIR, produced);
    if (!resolvedPath.startsWith(path.resolve(DOWNLOAD_BASE_DIR) + path.sep)) {
      throw new Error('Invalid output file location.');
    }

    const stats = await fsp.stat(resolvedPath);
    job.filePath = resolvedPath;
    job.mimeType = job.format === 'mp3' ? 'audio/mpeg' : 'video/mp4';
    const producedExt = path.extname(produced) || targetExt;
    job.fileName = `${sanitizeFilename(job.title)}${producedExt}`;
    job.fileSizeBytes = stats.size;
    job.downloadedBytes = stats.size;
    job.totalBytes = stats.size;
    job.percent = 100;
    job.speedBytesPerSec = null;
    job.etaSeconds = 0;
    job.status = 'completed';
    job.completedAt = Date.now();
    broadcast(job);
  },
  getStatus: () => ({
    id: 'yt-dlp-primary',
    name: 'Primary Extractor (yt-dlp)',
    role: 'primary',
    configured: true,
    status: 'online',
    description: 'Standalone yt-dlp_linux + bundled ffmpeg-static engine.',
    supportedPlatforms: ['YouTube', 'Facebook', 'TikTok', 'Instagram', 'X (Twitter)', 'Reddit', 'Vimeo'],
  }),
};
