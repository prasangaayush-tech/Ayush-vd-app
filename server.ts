import express from 'express';
import type {Request, Response} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import 'dotenv/config';
import type {
  DownloadJobSnapshot,
  EngineAttempt,
  MediaFormat,
} from './src/types.ts';
import {
  getEngineStatuses,
  inspectWithMultiEngine,
  runJobWithMultiEngineFallback,
} from './engines/engineManager.ts';
import {
  DOWNLOAD_BASE_DIR,
  MAX_THUMBNAIL_BYTES,
  createTempCookieFile,
  detectPlatformFromUrl,
  removeFileSafely,
  sanitizeFilename,
  validateProxyUrl,
  validatePublicHttpUrl,
} from './engines/security.ts';
import type {InternalJob} from './engines/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const JOB_TTL_MS = 30 * 60 * 1000;

const jobs = new Map<string, InternalJob>();

function toSnapshot(job: InternalJob): DownloadJobSnapshot {
  return {
    jobId: job.jobId,
    url: job.url,
    title: job.title,
    thumbnailUrl: job.thumbnailUrl,
    platform: job.platform,
    format: job.format,
    qualityLabel: job.qualityLabel,
    qualityValue: job.qualityValue,
    status: job.status,
    percent: job.percent,
    speedBytesPerSec: job.speedBytesPerSec,
    downloadedBytes: job.downloadedBytes,
    totalBytes: job.totalBytes,
    etaSeconds: job.etaSeconds,
    fileName: job.fileName,
    fileSizeBytes: job.fileSizeBytes,
    errorMessage: job.errorMessage,
    errorCode: job.errorCode,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    engineId: job.engineId,
    engineName: job.engineName,
    fallbackTriggered: job.fallbackTriggered,
    fallbackReason: job.fallbackReason,
    retryCount: job.retryCount,
    engineAttempts: job.engineAttempts,
  };
}

function broadcastJob(job: InternalJob) {
  const payload = `data: ${JSON.stringify(toSnapshot(job))}\n\n`;
  for (const res of job.sseListeners) {
    try {
      res.write(payload);
    } catch {
      job.sseListeners.delete(res);
    }
  }
}

function isJobCanceled(job: InternalJob): boolean {
  return job.status === 'canceled';
}

function scheduleJobCleanup(job: InternalJob) {
  if (job.cleanupTimer) clearTimeout(job.cleanupTimer);
  job.cleanupTimer = setTimeout(async () => {
    await removeFileSafely(job.filePath);
    await removeFileSafely(job.cookieFilePath);
    jobs.delete(job.jobId);
  }, JOB_TTL_MS);
}

async function resolveEffectiveProxy(userProxyUrl: unknown): Promise<string | null> {
  if (typeof userProxyUrl === 'string' && userProxyUrl.trim()) {
    return validateProxyUrl(userProxyUrl);
  }
  const envProxy = (process.env.MEDIA_PROXY_URL || '').trim();
  if (!envProxy || !/^(https?|socks[45]h?):\/\//i.test(envProxy)) {
    return null;
  }
  try {
    return await validateProxyUrl(envProxy);
  } catch {
    return null;
  }
}

async function startServer() {
  await fsp.mkdir(DOWNLOAD_BASE_DIR, {recursive: true});

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/engines', (_req: Request, res: Response) => {
    const engines = getEngineStatuses();
    res.json({
      engines,
      secondaryApiConfigured: engines.some((e) => e.id === 'secondary-api' && e.configured),
    });
  });

  app.post('/api/inspect', async (req: Request, res: Response) => {
    let cookiePath: string | null = null;
    try {
      const {url, cookiesText, proxyUrl, autoFallback, engineMode} = (req.body || {}) as {
        url?: string;
        cookiesText?: string;
        proxyUrl?: string;
        autoFallback?: boolean;
        engineMode?: 'auto' | 'primary-only';
      };

      const parsedUrl = await validatePublicHttpUrl(url || '');
      const cleanUrl = parsedUrl.toString();
      const platform = detectPlatformFromUrl(cleanUrl);
      const validProxy = await resolveEffectiveProxy(proxyUrl);
      cookiePath = await createTempCookieFile(cookiesText);

      const result = await inspectWithMultiEngine({
        url: cleanUrl,
        platform,
        cookiePath,
        proxyUrl: validProxy,
        autoFallback: autoFallback !== false,
        engineMode: engineMode === 'primary-only' ? 'primary-only' : 'auto',
      });

      res.json(result);
    } catch (err) {
      const e = err as Error & {code?: string; attempts?: EngineAttempt[]};
      const status =
        e.code === 'AUTH_OR_BOT_CHECK' ||
        e.code === 'MEDIA_PRIVATE' ||
        e.code === 'DRM_PROTECTED' ||
        e.code === 'UNSUPPORTED_URL' ||
        e.code === 'EXTRACTION_FAILED'
          ? 422
          : 400;
      res.status(status).json({
        error: e.message || 'Failed to inspect URL.',
        code: e.code || 'INVALID_REQUEST',
        attempts: e.attempts || [],
      });
    } finally {
      await removeFileSafely(cookiePath);
    }
  });

  app.post('/api/prepare', async (req: Request, res: Response) => {
    let cookiePath: string | null = null;
    try {
      const {
        url,
        format,
        qualityValue,
        qualityLabel,
        title,
        thumbnailUrl,
        isDirectMedia,
        resolvedMediaUrl,
        cookiesText,
        proxyUrl,
        autoFallback,
        engineMode,
      } = (req.body || {}) as {
        url?: string;
        format?: MediaFormat;
        qualityValue?: string;
        qualityLabel?: string;
        title?: string;
        thumbnailUrl?: string | null;
        isDirectMedia?: boolean;
        resolvedMediaUrl?: string | null;
        cookiesText?: string;
        proxyUrl?: string;
        autoFallback?: boolean;
        engineMode?: 'auto' | 'primary-only';
      };

      const parsedUrl = await validatePublicHttpUrl(url || '');
      const cleanUrl = parsedUrl.toString();
      let safeResolvedMediaUrl: string | null = null;
      if (typeof resolvedMediaUrl === 'string' && resolvedMediaUrl.trim()) {
        safeResolvedMediaUrl = (await validatePublicHttpUrl(resolvedMediaUrl)).toString();
      }

      const platform = detectPlatformFromUrl(cleanUrl);
      const validFormat: MediaFormat = format === 'mp3' ? 'mp3' : 'mp4';
      const validProxy = await resolveEffectiveProxy(proxyUrl);
      cookiePath = await createTempCookieFile(cookiesText);

      const jobId = crypto.randomUUID();
      const job: InternalJob = {
        jobId,
        url: cleanUrl,
        title: sanitizeFilename(title || 'AYUSH_VD_Media'),
        thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : null,
        platform,
        format: validFormat,
        qualityLabel: String(qualityLabel || (validFormat === 'mp3' ? '192 kbps' : '720p HD')),
        qualityValue: String(qualityValue || (validFormat === 'mp3' ? '192' : '720')),
        status: 'queued',
        percent: 0,
        speedBytesPerSec: null,
        downloadedBytes: 0,
        totalBytes: null,
        etaSeconds: null,
        fileName: null,
        fileSizeBytes: null,
        errorMessage: null,
        errorCode: null,
        createdAt: Date.now(),
        completedAt: null,
        filePath: null,
        mimeType: null,
        process: null,
        abortController: null,
        cookieFilePath: cookiePath,
        resolvedMediaUrl: safeResolvedMediaUrl,
        sseListeners: new Set(),
        cleanupTimer: null,
        fallbackTriggered: false,
        fallbackReason: null,
        retryCount: 0,
        engineAttempts: [],
      };

      jobs.set(jobId, job);
      res.status(202).json(toSnapshot(job));

      void runJobWithMultiEngineFallback({
        job,
        proxyUrl: validProxy,
        broadcast: broadcastJob,
        isCanceled: isJobCanceled,
        isDirectMedia: Boolean(isDirectMedia),
        autoFallback: autoFallback !== false,
        engineMode: engineMode === 'primary-only' ? 'primary-only' : 'auto',
        scheduleCleanup: scheduleJobCleanup,
      });
    } catch (err) {
      await removeFileSafely(cookiePath);
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not start download job.',
        code: 'INVALID_REQUEST',
      });
    }
  });

  app.get('/api/jobs/:jobId', (req: Request, res: Response) => {
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({error: 'Download job not found or expired.'});
      return;
    }
    res.json(toSnapshot(job));
  });

  app.get('/api/jobs/:jobId/events', (req: Request, res: Response) => {
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({error: 'Download job not found.'});
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    job.sseListeners.add(res);
    res.write(`data: ${JSON.stringify(toSnapshot(job))}\n\n`);

    req.on('close', () => {
      job.sseListeners.delete(res);
    });
  });

  app.post('/api/jobs/:jobId/cancel', async (req: Request, res: Response) => {
    const job = jobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({error: 'Download job not found.'});
      return;
    }
    job.status = 'canceled';
    job.speedBytesPerSec = null;
    if (job.process) {
      job.process.kill('SIGTERM');
      job.process = null;
    }
    if (job.abortController) {
      job.abortController.abort();
      job.abortController = null;
    }
    await removeFileSafely(job.filePath);
    await removeFileSafely(job.cookieFilePath);
    job.filePath = null;
    job.cookieFilePath = null;
    broadcastJob(job);
    scheduleJobCleanup(job);
    res.json(toSnapshot(job));
  });

  app.get('/api/jobs/:jobId/file', async (req: Request, res: Response) => {
    const job = jobs.get(req.params.jobId);
    if (!job || job.status !== 'completed' || !job.filePath || !job.fileName) {
      res.status(404).json({error: 'Completed file not found or expired.'});
      return;
    }

    const resolvedBase = path.resolve(DOWNLOAD_BASE_DIR);
    const resolvedFile = path.resolve(job.filePath);
    if (!resolvedFile.startsWith(resolvedBase + path.sep) || !fs.existsSync(resolvedFile)) {
      res.status(404).json({error: 'File is no longer available.'});
      return;
    }

    const stat = await fsp.stat(resolvedFile);
    const fileSize = stat.size;
    const safeDownloadName = job.fileName.replace(/["\\]/g, '');

    res.setHeader('Content-Type', job.mimeType || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeDownloadName}"; filename*=UTF-8''${encodeURIComponent(safeDownloadName)}`,
    );

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
      if (start >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolvedFile, {start, end}).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(resolvedFile).pipe(res);
  });

  app.get('/api/thumbnail', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      const parsed = await validatePublicHttpUrl(rawUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(parsed.toString(), {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
          },
        });
        if (upstream.url) {
          await validatePublicHttpUrl(upstream.url);
        }
        const cType = (upstream.headers.get('content-type') || '').toLowerCase();
        if (!upstream.ok || !cType.startsWith('image/')) {
          res.status(404).end();
          return;
        }
        const len = Number(upstream.headers.get('content-length') || 0);
        if (len > MAX_THUMBNAIL_BYTES) {
          res.status(413).end();
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.byteLength > MAX_THUMBNAIL_BYTES) {
          res.status(413).end();
          return;
        }
        res.setHeader('Content-Type', cType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.status(400).end();
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.sendFile(path.resolve(__dirname, 'dist', 'manifest.webmanifest'), (err) => {
        if (err && !res.headersSent) {
          res.json({
            id: '/',
            name: 'AYUSH VD — Video & Audio Downloader',
            short_name: 'AYUSH VD',
            start_url: '/',
            display: 'standalone',
            background_color: '#070B14',
            theme_color: '#070B14',
            icons: [
              {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
              {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
              {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
            ],
          });
        }
      });
    });

    // Prevent stale cached dev SW / pwa-entry-point-loaded from calling undefined HMR .send() when HMR is disabled
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send('export default function registerDevSW() {}\n');
    });

    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(
        [
          "self.addEventListener('install', () => { self.skipWaiting(); });",
          "self.addEventListener('activate', (event) => {",
          '  event.waitUntil((async () => {',
          '    try {',
          '      const keys = await caches.keys();',
          '      await Promise.all(keys.map((k) => caches.delete(k)));',
          '      await self.registration.unregister();',
          '    } catch {}',
          '  })());',
          '});',
        ].join('\n'),
      );
    });

    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {server: httpServer},
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AYUSH VD Multi-Engine server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
