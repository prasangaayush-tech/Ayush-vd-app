import type {MediaInspectResult} from '../src/types.ts';
import {downloadDirectStreamToJob, probeDirectMediaStream} from './directEngine.ts';
import {
  AUDIO_TIERS,
  VIDEO_TIERS,
  sanitizeFilename,
  validatePublicHttpUrl,
} from './security.ts';
import type {EngineDownloadContext, EngineInspectContext, MediaEngine} from './types.ts';

interface CobaltResponse {
  status?: string;
  url?: string;
  filename?: string;
  picker?: Array<{url?: string; thumb?: string; type?: string}>;
  error?: {code?: string; context?: unknown} | string;
}

function getApiConfig(): {apiUrl: string; apiKey: string | null} | null {
  const rawUrl = (process.env.SECONDARY_MEDIA_API_URL || '').trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'api.example.com' || parsed.hostname === 'example.com') {
      return null;
    }
    const rawKey = (process.env.SECONDARY_MEDIA_API_KEY || '').trim();
    const validKey = rawKey && !/^MY_/i.test(rawKey) ? rawKey : null;
    return {
      apiUrl: parsed.toString().replace(/\/+$/, ''),
      apiKey: validKey,
    };
  } catch {
    return null;
  }
}

async function callSecondaryApi(
  targetUrl: string,
  options: {format: 'mp4' | 'mp3'; videoQuality: string; audioBitrate: string},
): Promise<{resolvedUrl: string; filename?: string}> {
  const cfg = getApiConfig();
  if (!cfg) {
    throw new Error('Secondary API engine is not configured on the server.');
  }
  const validatedApi = await validatePublicHttpUrl(cfg.apiUrl);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }

  // Never send user cookies to third-party APIs
  const payload = {
    url: targetUrl,
    videoQuality: options.videoQuality,
    audioFormat: 'mp3',
    audioBitrate: options.audioBitrate,
    downloadMode: options.format === 'mp3' ? 'audio' : 'auto',
    filenameStyle: 'pretty',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(validatedApi.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as CobaltResponse;
    if (!res.ok) {
      const errCode = typeof data.error === 'object' ? data.error?.code : data.error;
      throw new Error(errCode ? `Secondary API error: ${errCode}` : `Secondary API HTTP ${res.status}`);
    }

    const candidateUrl =
      data.url ||
      (Array.isArray(data.picker) ? data.picker.find((p) => typeof p.url === 'string')?.url : undefined);

    if (!candidateUrl) {
      const errCode = typeof data.error === 'object' ? data.error?.code : data.error;
      throw new Error(errCode ? `Secondary API returned ${errCode}` : 'Secondary API returned no media URL.');
    }

    const safeResolved = await validatePublicHttpUrl(candidateUrl);
    return {
      resolvedUrl: safeResolved.toString(),
      filename: data.filename,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const secondaryApiEngine: MediaEngine = {
  id: 'secondary-api',
  name: 'Secondary API Engine',
  role: 'secondary',
  priority: 30,
  description: 'Server-configured Cobalt-compatible REST API fallback (API key stays server-side, never shares user cookies).',
  supportedPlatforms: ['YouTube', 'Facebook', 'TikTok', 'Instagram', 'X (Twitter)', 'Reddit', 'Vimeo'],
  isConfigured: () => Boolean(getApiConfig()),
  supportsInspect: (ctx: EngineInspectContext) => Boolean(getApiConfig()) && ctx.platform !== 'direct',
  supportsDownload: () => Boolean(getApiConfig()),
  inspect: async (ctx: EngineInspectContext): Promise<MediaInspectResult | null> => {
    const result = await callSecondaryApi(ctx.url, {
      format: 'mp4',
      videoQuality: '720',
      audioBitrate: '192',
    });

    const probed = await probeDirectMediaStream(result.resolvedUrl).catch(() => null);
    const title = sanitizeFilename(
      result.filename?.replace(/\.[^.]+$/, '') || probed?.title || `${ctx.platform}_Media`,
    );

    return {
      url: ctx.url,
      title,
      uploader: new URL(ctx.url).hostname,
      durationSeconds: null,
      thumbnailUrl: null,
      platform: ctx.platform,
      isDirectMedia: true,
      directContentType: probed?.directContentType || 'video/mp4',
      resolvedMediaUrl: result.resolvedUrl,
      videoQualities: [
        ...VIDEO_TIERS.map((tier) => ({
          value: tier.value,
          label: tier.label,
          available: ['360', '480', '720', '1080'].includes(tier.value),
          estimatedSizeBytes:
            tier.value === '720'
              ? probed?.videoQualities.find((q) => q.value === 'original')?.estimatedSizeBytes || null
              : null,
          note: 'Via Secondary API',
        })),
        {
          value: 'original',
          label: 'Original',
          available: true,
          estimatedSizeBytes:
            probed?.videoQualities.find((q) => q.value === 'original')?.estimatedSizeBytes || null,
          note: 'Best via API',
        },
      ],
      audioQualities: AUDIO_TIERS.map((tier) => ({
        value: tier.value,
        label: tier.label,
        available: ['128', '192', '256', '320'].includes(tier.value),
        estimatedSizeBytes: null,
        note: 'Via Secondary API',
      })),
      sourceMaxHeight: 1080,
      sourceAudioBitrateKbps: 192,
      supportsRange: probed?.supportsRange ?? false,
      engineId: 'secondary-api',
      engineName: 'Secondary API Engine',
    };
  },
  download: async (ctx: EngineDownloadContext): Promise<void> => {
    const {job} = ctx;
    const apiVideoQual =
      job.format === 'mp4'
        ? job.qualityValue === 'original'
          ? 'max'
          : job.qualityValue
        : '720';
    const resolved = await callSecondaryApi(job.url, {
      format: job.format,
      videoQuality: apiVideoQual,
      audioBitrate: job.format === 'mp3' ? job.qualityValue : '192',
    });
    await downloadDirectStreamToJob(ctx, resolved.resolvedUrl);
  },
  getStatus: () => {
    const configured = Boolean(getApiConfig());
    return {
      id: 'secondary-api',
      name: 'Secondary API Engine',
      role: 'secondary',
      configured,
      status: configured ? 'standby' : 'unconfigured',
      description: configured
        ? 'Configured via server environment; triggers automatically on primary failure.'
        : 'Optional. Configure SECONDARY_MEDIA_API_URL in server environment to enable.',
      supportedPlatforms: ['YouTube', 'Facebook', 'TikTok', 'Instagram', 'X (Twitter)', 'Reddit', 'Vimeo'],
    };
  },
};
