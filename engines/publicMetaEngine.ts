import type {MediaInspectResult, VideoQualityOption} from '../src/types.ts';
import {downloadDirectStreamToJob, probeDirectMediaStream} from './directEngine.ts';
import {
  AUDIO_TIERS,
  VIDEO_TIERS,
  sanitizeFilename,
  validatePublicHttpUrl,
} from './security.ts';
import type {EngineDownloadContext, EngineInspectContext, MediaEngine} from './types.ts';

const MAX_HTML_BYTES = 1.5 * 1024 * 1024;
const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

function extractMetaContent(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];
  for (const re of patterns) {
    const match = re.exec(html);
    if (match?.[1]) {
      return match[1].replace(/&amp;/g, '&').trim();
    }
  }
  return null;
}

async function inspectRedditPublicJson(rawUrl: string): Promise<MediaInspectResult | null> {
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase();
  if (!host.includes('reddit.com') && host !== 'redd.it') return null;

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const jsonUrl = `${parsed.origin}${cleanPath}.json?raw_json=1`;
  await validatePublicHttpUrl(jsonUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(jsonUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'AYUSH-VD-MediaInspector/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    if (res.url) await validatePublicHttpUrl(res.url);

    const json = (await res.json()) as Array<{
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            author?: string;
            thumbnail?: string;
            secure_media?: {reddit_video?: {fallback_url?: string; height?: number; duration?: number}};
            media?: {reddit_video?: {fallback_url?: string; height?: number; duration?: number}};
            crosspost_parent_list?: Array<{
              secure_media?: {reddit_video?: {fallback_url?: string; height?: number; duration?: number}};
            }>;
          };
        }>;
      };
    }>;

    const post = json?.[0]?.data?.children?.[0]?.data;
    if (!post) return null;

    const rVideo =
      post.secure_media?.reddit_video ||
      post.media?.reddit_video ||
      post.crosspost_parent_list?.[0]?.secure_media?.reddit_video;
    if (!rVideo?.fallback_url) return null;

    const safeStream = await validatePublicHttpUrl(rVideo.fallback_url);
    const height = typeof rVideo.height === 'number' ? rVideo.height : 720;
    const probed = await probeDirectMediaStream(safeStream.toString()).catch(() => null);

    const thumb =
      typeof post.thumbnail === 'string' && post.thumbnail.startsWith('http')
        ? `/api/thumbnail?url=${encodeURIComponent(post.thumbnail)}`
        : null;

    const videoQualities: VideoQualityOption[] = [
      ...VIDEO_TIERS.map((tier) => ({
        value: tier.value,
        label: tier.label,
        available: tier.height <= Math.max(height, 360),
        estimatedSizeBytes:
          tier.height <= height ? probed?.videoQualities.find((q) => q.value === 'original')?.estimatedSizeBytes || null : null,
        note: tier.height <= height ? 'Reddit MP4' : `Max source: ${height}p`,
      })),
      {
        value: 'original',
        label: 'Original',
        available: true,
        estimatedSizeBytes: probed?.videoQualities.find((q) => q.value === 'original')?.estimatedSizeBytes || null,
        note: `Source ${height}p`,
      },
    ];

    return {
      url: rawUrl,
      title: sanitizeFilename(post.title || 'Reddit_Video'),
      uploader: post.author ? `u/${post.author}` : 'Reddit',
      durationSeconds: typeof rVideo.duration === 'number' ? Math.round(rVideo.duration) : null,
      thumbnailUrl: thumb,
      platform: 'reddit',
      isDirectMedia: true,
      directContentType: 'video/mp4',
      resolvedMediaUrl: safeStream.toString(),
      videoQualities,
      audioQualities: AUDIO_TIERS.map((tier) => ({
        value: tier.value,
        label: tier.label,
        available: tier.value === '192',
        estimatedSizeBytes: null,
        note: tier.value === '192' ? 'Extract audio if present' : 'Uses source track',
      })),
      sourceMaxHeight: height,
      sourceAudioBitrateKbps: null,
      supportsRange: probed?.supportsRange ?? true,
      engineId: 'public-web-fallback',
      engineName: 'Public Web Fallback',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function inspectOpenGraphVideo(
  rawUrl: string,
  platform: MediaInspectResult['platform'],
): Promise<MediaInspectResult | null> {
  const parsed = await validatePublicHttpUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(parsed.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return null;
    if (res.url) await validatePublicHttpUrl(res.url);

    const cType = (res.headers.get('content-type') || '').toLowerCase();
    if (!cType.includes('text/html')) return null;

    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_HTML_BYTES) return null;

    const html = (await res.text()).slice(0, MAX_HTML_BYTES);
    const ogVideo =
      extractMetaContent(html, 'og:video:secure_url') ||
      extractMetaContent(html, 'og:video:url') ||
      extractMetaContent(html, 'og:video') ||
      extractMetaContent(html, 'twitter:player:stream');

    if (!ogVideo) return null;
    const resolvedVideo = await validatePublicHttpUrl(ogVideo);
    const probed = await probeDirectMediaStream(resolvedVideo.toString());
    if (!probed) return null;

    const ogTitle = extractMetaContent(html, 'og:title') || probed.title;
    const ogImage = extractMetaContent(html, 'og:image');
    let safeThumb: string | null = null;
    if (ogImage) {
      try {
        const validatedThumb = await validatePublicHttpUrl(ogImage);
        safeThumb = `/api/thumbnail?url=${encodeURIComponent(validatedThumb.toString())}`;
      } catch {
        safeThumb = null;
      }
    }

    return {
      ...probed,
      url: rawUrl,
      title: sanitizeFilename(ogTitle),
      platform,
      thumbnailUrl: safeThumb,
      resolvedMediaUrl: resolvedVideo.toString(),
      engineId: 'public-web-fallback',
      engineName: 'Public Web Fallback',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const publicMetaFallbackEngine: MediaEngine = {
  id: 'public-web-fallback',
  name: 'Public Web Fallback',
  role: 'fallback',
  priority: 40,
  description: 'Built-in fallback for public Reddit JSON streams and HTML5 OpenGraph video metadata.',
  supportedPlatforms: ['Reddit', 'Public OpenGraph Video Pages'],
  isConfigured: () => true,
  supportsInspect: (ctx: EngineInspectContext) => {
    return ctx.platform !== 'youtube' && ctx.platform !== 'direct';
  },
  supportsDownload: (ctx: EngineDownloadContext) => {
    return ctx.job.platform !== 'youtube';
  },
  inspect: async (ctx: EngineInspectContext): Promise<MediaInspectResult | null> => {
    if (ctx.platform === 'reddit') {
      const redditRes = await inspectRedditPublicJson(ctx.url);
      if (redditRes) return redditRes;
    }
    return inspectOpenGraphVideo(ctx.url, ctx.platform);
  },
  download: async (ctx: EngineDownloadContext): Promise<void> => {
    const inspected = await publicMetaFallbackEngine.inspect({
      url: ctx.job.url,
      platform: ctx.job.platform,
      cookiePath: ctx.job.cookieFilePath,
      proxyUrl: ctx.proxyUrl,
    });
    if (!inspected?.resolvedMediaUrl) {
      throw new Error('Public Web Fallback could not resolve a direct downloadable stream.');
    }
    ctx.job.resolvedMediaUrl = inspected.resolvedMediaUrl;
    await downloadDirectStreamToJob(ctx, inspected.resolvedMediaUrl);
  },
  getStatus: () => ({
    id: 'public-web-fallback',
    name: 'Public Web Fallback',
    role: 'fallback',
    configured: true,
    status: 'standby',
    description: 'Built-in fallback for public Reddit videos and HTML5 OpenGraph media streams.',
    supportedPlatforms: ['Reddit', 'Public OpenGraph Video'],
  }),
};
