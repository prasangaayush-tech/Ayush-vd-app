import type {DetectedSource, SocialPlatform} from '../types';

export interface UrlDetectionResult {
  isValid: boolean;
  normalizedUrl: string;
  platform: DetectedSource | null;
  socialMatch: SocialPlatform | null;
  platformDisplayName: string;
  error: string | null;
}

const DIRECT_MEDIA_REGEX = /\.(mp4|m4v|webm|mov|mp3|m4a|aac|ogg|wav)(\?.*)?$/i;

export function detectUrlPlatform(rawInput: string): UrlDetectionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      isValid: false,
      normalizedUrl: '',
      platform: null,
      socialMatch: null,
      platformDisplayName: '',
      error: null,
    };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      platform: null,
      socialMatch: null,
      platformDisplayName: '',
      error: 'Enter a valid link starting with https:// or http://',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      platform: null,
      socialMatch: null,
      platformDisplayName: '',
      error: 'Only http:// and https:// links are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.includes('.')) {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      platform: null,
      socialMatch: null,
      platformDisplayName: '',
      error: 'Please enter a complete web address (e.g. https://tiktok.com/...).',
    };
  }

  if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host.endsWith('.youtu.be')
  ) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'youtube',
      socialMatch: 'youtube',
      platformDisplayName: 'YouTube',
      error: null,
    };
  }

  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'tiktok',
      socialMatch: 'tiktok',
      platformDisplayName: 'TikTok',
      error: null,
    };
  }

  if (
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am' ||
    host.endsWith('.instagr.am')
  ) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'instagram',
      socialMatch: 'instagram',
      platformDisplayName: 'Instagram',
      error: null,
    };
  }

  if (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.watch' ||
    host.endsWith('.fb.watch') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com')
  ) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'facebook',
      socialMatch: 'facebook',
      platformDisplayName: 'Facebook',
      error: null,
    };
  }

  if (
    host === 'x.com' ||
    host.endsWith('.x.com') ||
    host === 'twitter.com' ||
    host.endsWith('.twitter.com')
  ) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'twitter',
      socialMatch: null,
      platformDisplayName: 'X (Twitter)',
      error: null,
    };
  }

  if (
    host === 'reddit.com' ||
    host.endsWith('.reddit.com') ||
    host === 'redd.it' ||
    host === 'v.redd.it'
  ) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'reddit',
      socialMatch: null,
      platformDisplayName: 'Reddit',
      error: null,
    };
  }

  if (host === 'vimeo.com' || host.endsWith('.vimeo.com') || host === 'player.vimeo.com') {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'vimeo',
      socialMatch: null,
      platformDisplayName: 'Vimeo',
      error: null,
    };
  }

  if (DIRECT_MEDIA_REGEX.test(parsed.pathname)) {
    return {
      isValid: true,
      normalizedUrl: parsed.toString(),
      platform: 'direct',
      socialMatch: null,
      platformDisplayName: 'Direct Media File',
      error: null,
    };
  }

  return {
    isValid: true,
    normalizedUrl: parsed.toString(),
    platform: 'direct',
    socialMatch: null,
    platformDisplayName: 'Web Media Link',
    error: null,
  };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
