import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import type {
  AudioQualityOption,
  AudioQualityValue,
  DetectedSource,
  VideoQualityOption,
  VideoQualityValue,
} from '../src/types.ts';

export const DOWNLOAD_BASE_DIR = path.join(os.tmpdir(), 'ayush-vd-downloads');
export const MAX_COOKIES_BYTES = 512 * 1024;
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

export const VIDEO_TIERS: Array<{value: Exclude<VideoQualityValue, 'original'>; label: string; height: number}> = [
  {value: '360', label: '360p', height: 360},
  {value: '480', label: '480p', height: 480},
  {value: '720', label: '720p HD', height: 720},
  {value: '1080', label: '1080p Full HD', height: 1080},
  {value: '1440', label: '1440p 2K', height: 1440},
  {value: '2160', label: '2160p 4K', height: 2160},
];

export const AUDIO_TIERS: Array<{value: AudioQualityValue; label: string; kbps: number}> = [
  {value: '64', label: '64 kbps', kbps: 64},
  {value: '128', label: '128 kbps', kbps: 128},
  {value: '192', label: '192 kbps', kbps: 192},
  {value: '256', label: '256 kbps', kbps: 256},
  {value: '320', label: '320 kbps', kbps: 320},
];

export interface RawYtDlpFormat {
  format_id?: string;
  ext?: string;
  vcodec?: string;
  acodec?: string;
  height?: number | null;
  width?: number | null;
  abr?: number | null;
  tbr?: number | null;
  filesize?: number | null;
  filesize_approx?: number | null;
}

export interface RawYtDlpInfo {
  title?: string;
  uploader?: string;
  channel?: string;
  creator?: string;
  duration?: number | null;
  thumbnail?: string | null;
  ext?: string;
  formats?: RawYtDlpFormat[];
  requested_formats?: RawYtDlpFormat[];
}

export function isBlockedIp(ipRaw: string): boolean {
  const ip = ipRaw.replace(/^::ffff:/i, '').toLowerCase();
  if (!net.isIP(ip)) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }

  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
    return true;
  }
  if (ip.startsWith('ff')) return true;
  return false;
}

export async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0 || rawUrl.length > 2048) {
    throw new Error('Please enter a valid web URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('The URL format looks invalid. Include https:// or http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are not permitted.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Private or loopback IP addresses are not permitted.');
    }
    return parsed;
  }

  let resolved: Array<{address: string}>;
  try {
    resolved = await dns.lookup(host, {all: true});
  } catch {
    throw new Error('Could not resolve that domain name. Check the link and try again.');
  }

  if (!resolved.length || resolved.some((r) => isBlockedIp(r.address))) {
    throw new Error('Target address resolves to a restricted network range.');
  }

  return parsed;
}

export async function validateProxyUrl(rawProxy: unknown): Promise<string | null> {
  if (typeof rawProxy !== 'string' || !rawProxy.trim()) {
    return null;
  }
  const trimmed = rawProxy.trim();
  if (trimmed.length > 512) {
    throw new Error('Proxy URL is too long.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Proxy URL format is invalid (example: http://user:pass@host:port).');
  }

  const allowedSchemes = new Set(['http:', 'https:', 'socks4:', 'socks5:', 'socks5h:']);
  if (!allowedSchemes.has(parsed.protocol)) {
    throw new Error('Proxy URL must start with http://, https://, socks5://, or socks5h://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Proxy hostname cannot point to localhost or local network services.');
  }
  if (net.isIP(host) && isBlockedIp(host)) {
    throw new Error('Proxy IP cannot point to a private or loopback address.');
  }
  try {
    const resolved = await dns.lookup(host, {all: true});
    if (!resolved.length || resolved.some((r) => isBlockedIp(r.address))) {
      throw new Error('Proxy hostname resolves to a restricted network range.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) {
      throw err;
    }
    throw new Error('Could not resolve proxy hostname.');
  }

  return parsed.toString();
}

export function detectPlatformFromUrl(urlStr: string): DetectedSource {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be' || host.endsWith('.youtu.be')) {
      return 'youtube';
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      return 'tiktok';
    }
    if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am' || host.endsWith('.instagr.am')) {
      return 'instagram';
    }
    if (
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.watch' ||
      host.endsWith('.fb.watch') ||
      host === 'fb.com' ||
      host.endsWith('.fb.com')
    ) {
      return 'facebook';
    }
    if (host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
      return 'twitter';
    }
    if (
      host === 'reddit.com' ||
      host.endsWith('.reddit.com') ||
      host === 'redd.it' ||
      host === 'v.redd.it'
    ) {
      return 'reddit';
    }
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com') || host === 'player.vimeo.com') {
      return 'vimeo';
    }
  } catch {
    // Ignore parse error here
  }
  return 'direct';
}

export function platformDisplayName(platform: DetectedSource): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'instagram':
      return 'Instagram';
    case 'facebook':
      return 'Facebook';
    case 'tiktok':
      return 'TikTok';
    case 'twitter':
      return 'X (Twitter)';
    case 'reddit':
      return 'Reddit';
    case 'vimeo':
      return 'Vimeo';
    default:
      return 'Direct Media';
  }
}

let ytDlpInitPromise: Promise<string> | null = null;

export function resolveFfmpegPath(): string {
  if (typeof ffmpegStatic === 'string' && ffmpegStatic.length > 0 && fs.existsSync(ffmpegStatic)) {
    try {
      fs.chmodSync(ffmpegStatic, 0o755);
    } catch {
      // Ignore if read-only filesystem
    }
    return ffmpegStatic;
  }
  return 'ffmpeg';
}

export async function ensureYtDlpBinary(): Promise<string> {
  const binName = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  const localBin = path.resolve(process.cwd(), 'bin', binName);
  if (fs.existsSync(localBin)) {
    try {
      await fsp.chmod(localBin, 0o755);
    } catch {
      // Ignore if read-only
    }
    return localBin;
  }

  const tmpBinDir = path.join(os.tmpdir(), 'ayush-vd-bin');
  const tmpBin = path.join(tmpBinDir, binName);
  if (fs.existsSync(tmpBin)) {
    try {
      await fsp.chmod(tmpBin, 0o755);
    } catch {
      // Ignore
    }
    return tmpBin;
  }

  if (!ytDlpInitPromise) {
    ytDlpInitPromise = (async () => {
      await fsp.mkdir(tmpBinDir, {recursive: true});
      const res = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${binName}`);
      if (!res.ok) {
        throw new Error('Media engine binary is unavailable and could not be downloaded.');
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const partPath = `${tmpBin}.part-${crypto.randomUUID()}`;
      await fsp.writeFile(partPath, buf, {mode: 0o755});
      await fsp.rename(partPath, tmpBin);
      await fsp.chmod(tmpBin, 0o755);
      return tmpBin;
    })().catch((err) => {
      ytDlpInitPromise = null;
      throw err;
    });
  }

  return ytDlpInitPromise;
}

export async function createTempCookieFile(cookiesText: unknown): Promise<string | null> {
  if (typeof cookiesText !== 'string' || !cookiesText.trim()) {
    return null;
  }
  const normalized = cookiesText.replace(/\r\n/g, '\n').trim();
  if (Buffer.byteLength(normalized, 'utf8') > MAX_COOKIES_BYTES) {
    throw new Error('Cookies text exceeds 512 KB limit.');
  }
  await fsp.mkdir(DOWNLOAD_BASE_DIR, {recursive: true});
  const cookiePath = path.join(DOWNLOAD_BASE_DIR, `cookies-${crypto.randomUUID()}.txt`);
  await fsp.writeFile(cookiePath, normalized + '\n', {encoding: 'utf8', mode: 0o600});
  return cookiePath;
}

export async function removeFileSafely(filePath: string | null) {
  if (!filePath) return;
  try {
    await fsp.unlink(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 90) || 'AYUSH_VD_Media';
}

export function classifyYtDlpError(
  stderr: string,
  platform: DetectedSource,
): {code: string; message: string} {
  const lower = stderr.toLowerCase();
  if (
    lower.includes('sign in to confirm') ||
    lower.includes('not a bot') ||
    lower.includes('login required') ||
    lower.includes('cookies') ||
    lower.includes('requested content is not available, rate-limit') ||
    lower.includes('http error 429') ||
    lower.includes('empty media response')
  ) {
    const label = platformDisplayName(platform);
    return {
      code: 'AUTH_OR_BOT_CHECK',
      message: `${label} requested sign-in verification or rate-limited this server IP. Add optional cookies.txt or a proxy URL in Settings, or use the platform's official export/download option.`,
    };
  }

  if (lower.includes('private video') || lower.includes('this video is private')) {
    return {
      code: 'MEDIA_PRIVATE',
      message: 'This video is private or restricted. Only public or authorized videos can be downloaded.',
    };
  }

  if (lower.includes('drm') || lower.includes('widevine') || lower.includes('encrypted')) {
    return {
      code: 'DRM_PROTECTED',
      message: 'This media is DRM-protected. AYUSH VD does not bypass DRM or platform copy protections.',
    };
  }

  if (lower.includes('unsupported url')) {
    return {
      code: 'UNSUPPORTED_URL',
      message: 'This URL does not point to a supported video or direct media stream.',
    };
  }

  const firstErrorLine =
    stderr
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.startsWith('ERROR:')) || 'Could not inspect this link.';

  return {
    code: 'EXTRACTION_FAILED',
    message: firstErrorLine.replace(/^ERROR:\s*/i, ''),
  };
}

export function buildQualityCatalog(info: RawYtDlpInfo): {
  videoQualities: VideoQualityOption[];
  audioQualities: AudioQualityOption[];
  sourceMaxHeight: number | null;
  sourceAudioBitrateKbps: number | null;
} {
  const formats = Array.isArray(info.formats) ? info.formats : [];
  const duration = typeof info.duration === 'number' && info.duration > 0 ? info.duration : null;

  let maxDetectedHeight = 0;
  const videoCandidates = formats.filter((f) => f.vcodec && f.vcodec !== 'none' && typeof f.height === 'number');
  for (const f of videoCandidates) {
    if (f.height && f.height > maxDetectedHeight) {
      maxDetectedHeight = f.height;
    }
  }

  const audioOnlyFormats = formats.filter(
    (f) => (!f.vcodec || f.vcodec === 'none') && f.acodec && f.acodec !== 'none',
  );
  const allAudioCandidates =
    audioOnlyFormats.length > 0
      ? audioOnlyFormats
      : formats.filter((f) => f.acodec && f.acodec !== 'none');

  let bestAudioSize = 0;
  let bestAudioKbps: number | null = null;
  for (const af of allAudioCandidates) {
    const size = af.filesize || af.filesize_approx || 0;
    if (size > bestAudioSize) bestAudioSize = size;
    const abr = af.abr || af.tbr || null;
    if (abr && (!bestAudioKbps || abr > bestAudioKbps)) {
      bestAudioKbps = Math.round(abr);
    }
  }

  const videoQualities: VideoQualityOption[] = VIDEO_TIERS.map((tier) => {
    const matching = videoCandidates.filter(
      (f) => f.height && f.height <= tier.height && f.height >= tier.height * 0.75,
    );
    const exactOrUnder =
      matching.length > 0
        ? matching
        : maxDetectedHeight > 0 && tier.height <= maxDetectedHeight
          ? videoCandidates.filter((f) => f.height && f.height <= tier.height)
          : [];

    const available = maxDetectedHeight > 0 && exactOrUnder.length > 0 && tier.height <= maxDetectedHeight + 20;

    let bestVideoSize: number | null = null;
    if (available) {
      const sorted = [...exactOrUnder].sort((a, b) => (b.height || 0) - (a.height || 0));
      const top = sorted[0];
      const vSize = top?.filesize || top?.filesize_approx || null;
      if (vSize) {
        bestVideoSize = top.acodec && top.acodec !== 'none' ? vSize : vSize + bestAudioSize;
      } else if (top?.tbr && duration) {
        bestVideoSize = Math.round(((top.tbr + (bestAudioKbps || 128)) * 1000 * duration) / 8);
      }
    }

    return {
      value: tier.value,
      label: tier.label,
      available,
      estimatedSizeBytes: bestVideoSize,
      note: !available && maxDetectedHeight > 0 ? `Max source: ${maxDetectedHeight}p` : undefined,
    };
  });

  if (maxDetectedHeight > 0 && !videoQualities.some((q) => q.available)) {
    const fallbackTier =
      videoQualities.find((q) => Number(q.value) >= maxDetectedHeight) || videoQualities[0];
    fallbackTier.available = true;
    fallbackTier.note = `${maxDetectedHeight}p`;
  }

  let bestOriginalSize: number | null = null;
  if (videoCandidates.length > 0) {
    const sortedTop = [...videoCandidates].sort((a, b) => (b.height || 0) - (a.height || 0));
    const topFmt = sortedTop[0];
    const topSize = topFmt?.filesize || topFmt?.filesize_approx || null;
    if (topSize) {
      bestOriginalSize = topFmt.acodec && topFmt.acodec !== 'none' ? topSize : topSize + bestAudioSize;
    } else if (topFmt?.tbr && duration) {
      bestOriginalSize = Math.round(((topFmt.tbr + (bestAudioKbps || 128)) * 1000 * duration) / 8);
    }
  }

  videoQualities.push({
    value: 'original',
    label: 'Original',
    available: maxDetectedHeight > 0 || videoCandidates.length > 0,
    estimatedSizeBytes: bestOriginalSize,
    note: maxDetectedHeight > 0 ? `Source ${maxDetectedHeight}p` : 'Best source',
  });

  const effectiveAudioCeiling = bestAudioKbps
    ? Math.max(128, Math.min(320, Math.ceil(bestAudioKbps / 64) * 64 + 64))
    : 192;

  const audioQualities: AudioQualityOption[] = AUDIO_TIERS.map((tier) => {
    const hasAudio = allAudioCandidates.length > 0;
    const withinSource = hasAudio && (!bestAudioKbps || tier.kbps <= effectiveAudioCeiling);
    const estBytes =
      withinSource && duration ? Math.round((duration * tier.kbps * 1000) / 8) : null;

    return {
      value: tier.value,
      label: tier.label,
      available: withinSource,
      estimatedSizeBytes: estBytes,
      note: !hasAudio
        ? 'No audio track'
        : !withinSource
          ? `Source max ~${bestAudioKbps} kbps`
          : undefined,
    };
  });

  return {
    videoQualities,
    audioQualities,
    sourceMaxHeight: maxDetectedHeight > 0 ? maxDetectedHeight : null,
    sourceAudioBitrateKbps: bestAudioKbps,
  };
}
