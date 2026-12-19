import React from 'react';
import type {DetectedSource} from '../types';

const DEPTH_SLICES_Z = [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4];

export const BrandLogoMark: React.FC<{
  className?: string;
  spin?: 'slow' | 'fast' | 'none';
}> = ({className = 'w-7 h-7', spin = 'slow'}) => {
  const spinClass =
    spin === 'fast'
      ? 'animate-logo-spin-fast'
      : spin === 'slow'
        ? 'animate-logo-spin-slow'
        : '';

  return (
    <span className={`logo-3d-stage relative inline-flex items-center justify-center shrink-0 ${className}`}>
      <span className={`logo-3d-spinner relative block h-full w-full ${spinClass}`}>
        {DEPTH_SLICES_Z.map((z) => (
          <span
            key={z}
            aria-hidden="true"
            className="logo-3d-edge-slice"
            style={{transform: `translateZ(${z}px)`}}
          />
        ))}
        <span className="logo-3d-face absolute inset-0 overflow-hidden rounded-[22%] bg-[#220508] ring-1 ring-white/25">
          <img
            src="/app-logo.png"
            alt="AYUSH VD"
            className="h-full w-full scale-[1.03] object-cover"
          />
          <span
            aria-hidden="true"
            className="logo-3d-glint pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
          />
        </span>
        <span
          aria-hidden="true"
          className="logo-3d-face-back absolute inset-0 overflow-hidden rounded-[22%] bg-[#220508] ring-1 ring-red-300/35"
        >
          <img
            src="/app-logo.png"
            alt=""
            className="h-full w-full scale-[1.03] object-cover brightness-110"
          />
          <span className="logo-3d-glint pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
        </span>
      </span>
    </span>
  );
};

export const PlatformBrandIcon: React.FC<{platform: DetectedSource; className?: string}> = ({
  platform,
  className = 'w-7 h-7',
}) => {
  switch (platform) {
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#1877F2" />
          <path
            d="M15.12 12.82l.48-3.12h-2.99V7.68c0-.85.42-1.69 1.76-1.69h1.36V3.33S14.5 3.12 13.32 3.12c-2.46 0-4.07 1.49-4.07 4.19V9.7H6.5v3.12h2.75v7.55c.55.09 1.12.13 1.69.13.57 0 1.14-.04 1.69-.13v-7.55h2.49z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F58529" />
              <stop offset="45%" stopColor="#DD2A7B" />
              <stop offset="100%" stopColor="#515BD4" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#igGrad)" />
          <rect
            x="5.5"
            y="5.5"
            width="13"
            height="13"
            rx="4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="3.1" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="15.8" cy="8.2" r="1" fill="#FFFFFF" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#111827" stroke="#334155" strokeWidth="1" />
          <path
            d="M14.7 5.2c.4 1.6 1.5 2.7 3.1 3v2.3c-1.1 0-2.1-.3-3.1-.9v4.6a4.4 4.4 0 11-3.8-4.3v2.4a2.1 2.1 0 101.5 2V5.2h2.3z"
            fill="#25F4EE"
            transform="translate(-0.4, -0.3)"
          />
          <path
            d="M14.7 5.2c.4 1.6 1.5 2.7 3.1 3v2.3c-1.1 0-2.1-.3-3.1-.9v4.6a4.4 4.4 0 11-3.8-4.3v2.4a2.1 2.1 0 101.5 2V5.2h2.3z"
            fill="#FE2C55"
            transform="translate(0.4, 0.3)"
          />
          <path
            d="M14.7 5.2c.4 1.6 1.5 2.7 3.1 3v2.3c-1.1 0-2.1-.3-3.1-.9v4.6a4.4 4.4 0 11-3.8-4.3v2.4a2.1 2.1 0 101.5 2V5.2h2.3z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#FF0000" />
          <path d="M10 8.8l6 3.2-6 3.2V8.8z" fill="#FFFFFF" />
        </svg>
      );
    case 'twitter':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#0F172A" stroke="#334155" strokeWidth="1" />
          <path
            d="M16.9 6h2.2l-4.8 5.5L20 18h-4.4l-3.4-4.5L8.2 18H6l5.1-5.8L5.8 6h4.5l3.1 4.1L16.9 6zm-.8 10.7h1.2L9.8 7.2H8.5l7.6 9.5z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'reddit':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#FF4500" />
          <circle cx="12" cy="13" r="4.8" fill="#FFFFFF" />
          <circle cx="10.2" cy="12.8" r="0.9" fill="#FF4500" />
          <circle cx="13.8" cy="12.8" r="0.9" fill="#FF4500" />
          <path d="M10.1 15c.6.6 3.2.6 3.8 0" stroke="#FF4500" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <path d="M12 8.2l1-2.5 2.3.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <circle cx="15.8" cy="6.3" r="1" fill="#FFFFFF" />
        </svg>
      );
    case 'vimeo':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#1AB7EA" />
          <path
            d="M17.8 9.2c-.1 1.9-1.4 4.5-4 7.7-2.6 3.3-4.8 5-6.6 5-1.1 0-2-.9-2.8-2.9l-1.5-5.5c-.6-1.9-1.2-2.9-1.9-2.9-.2 0-.8.3-1.7 1l-1-1.3c1.1-.9 2.1-1.9 3.2-2.8 1.4-1.2 2.5-1.9 3.2-2 1.7-.2 2.7 1 3.1 3.5.4 2.7.7 4.4.9 5 .5 2.2 1.1 3.4 1.7 3.4.5 0 1.2-.8 2.2-2.4 1-1.6 1.5-2.8 1.6-3.6.1-1.3-.4-2-1.6-2-.6 0-1.2.1-1.8.4 1.2-3.9 3.4-5.7 6.8-5.6 2.5.1 3.6 1.7 3.2 4.9z"
            fill="#FFFFFF"
            transform="scale(0.88) translate(1.8, -0.4)"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#1D4ED8" />
          <path
            d="M8 12h8m-4-4v8"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};
