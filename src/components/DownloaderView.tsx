import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Cpu,
  Download,
  FileAudio,
  FileVideo,
  KeyRound,
  Loader2,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {Translations} from '../i18n/translations';
import type {
  AppSettings,
  AudioQualityOption,
  AudioQualityValue,
  DownloadJobSnapshot,
  EngineAttempt,
  EngineStatusSummary,
  MediaFormat,
  MediaInspectResult,
  SocialPlatform,
  VideoQualityOption,
  VideoQualityValue,
} from '../types';
import {
  cancelDownloadJob,
  inspectMediaUrl,
  isNativeAndroid,
  type MediaClientError,
  startAndWatchDownload,
} from '../utils/mediaClient';
import {playErrorSound, playSuccessSound} from '../utils/soundFx';
import {detectUrlPlatform, formatBytes, formatDuration} from '../utils/urlDetect';
import {PlatformBrandIcon} from './PlatformIcons';

interface DownloaderViewProps {
  urlInput: string;
  onChangeUrl: (next: string) => void;
  settings: AppSettings;
  engines: EngineStatusSummary[];
  t: Translations['downloader'];
  cardSurfaceClass: string;
  onJobCompleted: (job: DownloadJobSnapshot) => void;
  onJobEndedWithFailure: (job: DownloadJobSnapshot) => void;
  onOpenSettings: () => void;
  onActivityChange?: (busy: boolean) => void;
  externalInspectTrigger: number;
}

const PLATFORMS: Array<{id: SocialPlatform; name: string; domains: string}> = [
  {id: 'facebook', name: 'Facebook', domains: 'facebook.com · fb.watch'},
  {id: 'instagram', name: 'Instagram', domains: 'instagram.com · Reels'},
  {id: 'tiktok', name: 'TikTok', domains: 'tiktok.com · vm.tiktok'},
  {id: 'youtube', name: 'YouTube', domains: 'youtube.com · youtu.be'},
];

const DEFAULT_VIDEO_OPTIONS: VideoQualityOption[] = [
  {value: '360', label: '360p', available: true, estimatedSizeBytes: null},
  {value: '480', label: '480p', available: true, estimatedSizeBytes: null},
  {value: '720', label: '720p HD', available: true, estimatedSizeBytes: null},
  {value: '1080', label: '1080p Full HD', available: true, estimatedSizeBytes: null},
  {value: '1440', label: '1440p 2K', available: true, estimatedSizeBytes: null},
  {value: '2160', label: '2160p 4K', available: true, estimatedSizeBytes: null},
  {value: 'original', label: 'Original', available: true, estimatedSizeBytes: null},
];

const DEFAULT_AUDIO_OPTIONS: AudioQualityOption[] = [
  {value: '64', label: '64 kbps', available: true, estimatedSizeBytes: null},
  {value: '128', label: '128 kbps', available: true, estimatedSizeBytes: null},
  {value: '192', label: '192 kbps', available: true, estimatedSizeBytes: null},
  {value: '256', label: '256 kbps', available: true, estimatedSizeBytes: null},
  {value: '320', label: '320 kbps', available: true, estimatedSizeBytes: null},
];

function triggerBrowserSave(jobId: string, fileName: string) {
  const link = document.createElement('a');
  link.href = `/api/jobs/${encodeURIComponent(jobId)}/file`;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const DownloaderView: React.FC<DownloaderViewProps> = ({
  urlInput,
  onChangeUrl,
  settings,
  engines,
  t,
  cardSurfaceClass,
  onJobCompleted,
  onJobEndedWithFailure,
  onOpenSettings,
  onActivityChange,
  externalInspectTrigger,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatform | null>(null);
  const [format, setFormat] = useState<MediaFormat>(settings.defaultFormat);
  const [videoQuality, setVideoQuality] = useState<VideoQualityValue>(settings.defaultVideoQuality);
  const [audioQuality, setAudioQuality] = useState<AudioQualityValue>(settings.defaultAudioQuality);

  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<{
    message: string;
    code?: string;
    attempts?: EngineAttempt[];
  } | null>(null);
  const [inspectedMedia, setInspectedMedia] = useState<MediaInspectResult | null>(null);

  const [activeJob, setActiveJob] = useState<DownloadJobSnapshot | null>(null);
  const [clipboardFeedback, setClipboardFeedback] = useState<string | null>(null);
  const [showEngineStatus, setShowEngineStatus] = useState(false);

  const jobCleanupRef = useRef<(() => void) | null>(null);
  const autoSavedJobIdRef = useRef<string | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const nativeAndroid = isNativeAndroid();

  const detection = useMemo(() => detectUrlPlatform(urlInput), [urlInput]);

  useEffect(() => {
    if (!urlInput.trim()) {
      setInspectError(null);
      setInspectedMedia(null);
      return;
    }
    if (detection.socialMatch) {
      setSelectedPlatform(detection.socialMatch);
    } else if (detection.platform === 'direct') {
      setSelectedPlatform(null);
    }
    if (inspectedMedia && detection.normalizedUrl !== inspectedMedia.url) {
      setInspectedMedia(null);
    }
  }, [urlInput, detection.socialMatch, detection.platform, detection.normalizedUrl, inspectedMedia]);

  useEffect(() => {
    if (!inspectedMedia) {
      setFormat(settings.defaultFormat);
      setVideoQuality(settings.defaultVideoQuality);
      setAudioQuality(settings.defaultAudioQuality);
    }
  }, [
    settings.defaultFormat,
    settings.defaultVideoQuality,
    settings.defaultAudioQuality,
    inspectedMedia,
  ]);

  useEffect(() => {
    return () => {
      if (jobCleanupRef.current) {
        jobCleanupRef.current();
        jobCleanupRef.current = null;
      }
    };
  }, []);

  const videoOptions = inspectedMedia
    ? inspectedMedia.videoQualities.filter((q) => q.available)
    : DEFAULT_VIDEO_OPTIONS;
  const audioOptions = inspectedMedia
    ? inspectedMedia.audioQualities.filter((a) => a.available)
    : DEFAULT_AUDIO_OPTIONS;

  useEffect(() => {
    if (!inspectedMedia) return;
    if (format === 'mp4') {
      const current = inspectedMedia.videoQualities.find((q) => q.value === videoQuality);
      if (!current?.available) {
        const numericAvail = inspectedMedia.videoQualities.filter(
          (q) => q.available && q.value !== 'original',
        );
        const bestAvail =
          numericAvail[numericAvail.length - 1] ||
          inspectedMedia.videoQualities.find((q) => q.available);
        if (bestAvail) {
          setVideoQuality(bestAvail.value);
        } else if (inspectedMedia.audioQualities.some((a) => a.available)) {
          setFormat('mp3');
        }
      }
    } else {
      const currentAudio = inspectedMedia.audioQualities.find((q) => q.value === audioQuality);
      if (!currentAudio?.available) {
        const bestAvail = [...inspectedMedia.audioQualities]
          .reverse()
          .find((q) => q.available);
        if (bestAvail) setAudioQuality(bestAvail.value);
      }
    }
  }, [inspectedMedia, format, videoQuality, audioQuality]);

  const handleInspect = async (targetUrl?: string) => {
    const raw = targetUrl ?? urlInput;
    const check = detectUrlPlatform(raw);
    if (!raw.trim() || !check.isValid) {
      setInspectError({
        message: check.error || t.enterValidFirst,
      });
      return;
    }

    setInspecting(true);
    setInspectError(null);
    setInspectedMedia(null);

    try {
      const data = await inspectMediaUrl({
        url: check.normalizedUrl,
        cookiesText: settings.cookiesText || undefined,
        proxyUrl: settings.proxyUrl || undefined,
        autoFallback: settings.autoFallback,
        engineMode: settings.engineMode,
      });
      playSuccessSound(settings.soundEffects);
      setInspectedMedia(data);
    } catch (err) {
      playErrorSound(settings.soundEffects);
      const clientErr = err as MediaClientError | undefined;
      if (clientErr && (clientErr.code || clientErr.attempts || clientErr.message)) {
        setInspectError({
          message: clientErr.message || t.unableToInspect,
          code: clientErr.code,
          attempts: clientErr.attempts,
        });
      } else {
        setInspectError({
          message: t.networkInspectError,
        });
      }
    } finally {
      setInspecting(false);
    }
  };

  useEffect(() => {
    if (externalInspectTrigger > 0 && urlInput.trim()) {
      void handleInspect(urlInput);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalInspectTrigger]);

  const handlePaste = async () => {
    setClipboardFeedback(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardFeedback(t.clipboardEmpty);
        urlInputRef.current?.focus();
        return;
      }
      onChangeUrl(text.trim());
    } catch {
      setClipboardFeedback(t.clipboardBlocked);
      urlInputRef.current?.focus();
    }
  };

  const handleClear = () => {
    onChangeUrl('');
    setInspectError(null);
    setInspectedMedia(null);
    setClipboardFeedback(null);
  };

  const handleJobSnapshot = (snapshot: DownloadJobSnapshot) => {
    setActiveJob(snapshot);

    if (snapshot.status === 'completed') {
      jobCleanupRef.current = null;
      playSuccessSound(settings.soundEffects);
      onJobCompleted(snapshot);
      if (!nativeAndroid && autoSavedJobIdRef.current !== snapshot.jobId && snapshot.fileName) {
        autoSavedJobIdRef.current = snapshot.jobId;
        triggerBrowserSave(snapshot.jobId, snapshot.fileName);
      }
    } else if (snapshot.status === 'failed' || snapshot.status === 'canceled') {
      jobCleanupRef.current = null;
      if (snapshot.status === 'failed') {
        playErrorSound(settings.soundEffects);
      }
      onJobEndedWithFailure(snapshot);
    }
  };

  const handleStartDownload = async () => {
    const check = detectUrlPlatform(urlInput);
    if (!check.isValid) {
      setInspectError({
        message: check.error || t.enterValidBeforeDownload,
      });
      return;
    }

    const selectedVideoOpt = videoOptions.find((q) => q.value === videoQuality);
    const selectedAudioOpt = audioOptions.find((q) => q.value === audioQuality);

    if (format === 'mp4' && inspectedMedia && !selectedVideoOpt?.available) {
      setInspectError({message: t.videoQualUnavailable});
      return;
    }
    if (format === 'mp3' && inspectedMedia && !selectedAudioOpt?.available) {
      setInspectError({message: t.audioQualUnavailable});
      return;
    }

    const qualityVal = format === 'mp4' ? videoQuality : audioQuality;
    const qualityLbl =
      format === 'mp4'
        ? selectedVideoOpt?.label || (videoQuality === 'original' ? 'Original' : `${videoQuality}p`)
        : selectedAudioOpt?.label || `${audioQuality} kbps`;

    setInspectError(null);
    autoSavedJobIdRef.current = null;

    if (jobCleanupRef.current) {
      jobCleanupRef.current();
      jobCleanupRef.current = null;
    }

    const {initialPromise, cleanup} = startAndWatchDownload(
      {
        url: inspectedMedia?.url || check.normalizedUrl,
        format,
        qualityValue: qualityVal,
        qualityLabel: qualityLbl,
        title: inspectedMedia?.title || `${check.platformDisplayName}_Media`,
        thumbnailUrl: inspectedMedia?.thumbnailUrl || null,
        isDirectMedia: inspectedMedia?.isDirectMedia || false,
        resolvedMediaUrl: inspectedMedia?.resolvedMediaUrl || undefined,
        cookiesText: settings.cookiesText || undefined,
        proxyUrl: settings.proxyUrl || undefined,
        autoFallback: settings.autoFallback,
        engineMode: settings.engineMode,
      },
      handleJobSnapshot,
    );
    jobCleanupRef.current = cleanup;

    try {
      await initialPromise;
    } catch (err) {
      cleanup();
      jobCleanupRef.current = null;
      const clientErr = err as MediaClientError | undefined;
      setInspectError({
        message: clientErr?.message || t.networkStartError,
        code: clientErr?.code,
      });
    }
  };

  const handleCancelJob = async () => {
    if (!activeJob) return;
    const snap = await cancelDownloadJob(activeJob.jobId);
    if (snap) {
      setActiveJob(snap);
    }
  };

  const isJobRunning =
    activeJob?.status === 'queued' ||
    activeJob?.status === 'downloading' ||
    activeJob?.status === 'processing';

  useEffect(() => {
    onActivityChange?.(inspecting || isJobRunning);
  }, [inspecting, isJobRunning, onActivityChange]);

  const currentQualityLabel =
    format === 'mp4'
      ? videoOptions.find((q) => q.value === videoQuality)?.label ||
        (videoQuality === 'original' ? 'Original' : `${videoQuality}p`)
      : audioOptions.find((q) => q.value === audioQuality)?.label || `${audioQuality} kbps`;

  const detectedLabel =
    detection.platform === 'direct'
      ? detection.platformDisplayName === 'Direct Media File'
        ? t.directMediaFile
        : t.webMediaLink
      : detection.platformDisplayName;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Column: Platform Grid + URL Input */}
      <div className="min-w-0 space-y-6 lg:col-span-6">
        <section aria-labelledby="platforms-heading">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="platforms-heading" className="text-base font-semibold text-white">
              {t.supportedPlatforms}
            </h2>
            <span className="text-xs text-slate-400">
              {detection.socialMatch
                ? `${t.autoDetected}: ${detection.platformDisplayName}`
                : selectedPlatform
                  ? `${t.selectedPrefix}: ${PLATFORMS.find((p) => p.id === selectedPlatform)?.name}`
                  : t.selectOrPaste}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {PLATFORMS.map((platform) => {
              const isSelected = selectedPlatform === platform.id;
              return (
                <motion.button
                  key={platform.id}
                  type="button"
                  whileTap={{scale: 0.96}}
                  transition={{type: 'spring', stiffness: 450, damping: 28}}
                  onClick={() => setSelectedPlatform(platform.id)}
                  aria-pressed={isSelected}
                  className={`btn-hover-shine relative flex min-h-[82px] flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500/[0.08] shadow-[0_0_24px_-6px_rgba(34,197,94,0.5)]'
                      : `border-slate-800/90 hover:border-slate-700 ${cardSurfaceClass}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBrandIcon platform={platform.id} className="h-8 w-8 shrink-0" />
                    {isSelected && (
                      <span className="text-[11px] font-bold tracking-wide text-emerald-400">
                        {t.selectedBadge}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5">
                    <div className="text-sm font-semibold text-white leading-tight">
                      {platform.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {platform.domains}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
          <p className="mt-2.5 text-xs text-slate-400">{t.morePlatformsNote}</p>
        </section>

        {/* URL Input Card */}
        <section className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurfaceClass}`}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="media-url-input" className="text-sm font-semibold text-white">
              {t.mediaUrlLabel}
            </label>
            {detection.isValid && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400">
                {detection.platform && !detection.socialMatch && detection.platform !== 'direct' && (
                  <PlatformBrandIcon platform={detection.platform} className="h-4 w-4 shrink-0" />
                )}
                <span>{detectedLabel}</span>
              </span>
            )}
          </div>

          <div className="relative flex items-center">
            <input
              ref={urlInputRef}
              id="media-url-input"
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={urlInput}
              onChange={(e) => {
                onChangeUrl(e.target.value);
                setClipboardFeedback(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleInspect();
                }
              }}
              placeholder={t.urlPlaceholder}
              className="w-full min-h-[48px] rounded-xl border border-slate-700/80 bg-[#070B14] pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {urlInput && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={t.clearUrl}
                className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {urlInput.trim() && detection.error && (
            <p className="text-xs text-red-400" role="alert">
              {detection.error}
            </p>
          )}

          {clipboardFeedback && (
            <p className="text-xs text-amber-300" role="status">
              {clipboardFeedback}
            </p>
          )}

          <div className="flex flex-wrap items-stretch gap-2.5">
            <motion.button
              type="button"
              whileTap={{scale: 0.96}}
              onClick={handlePaste}
              className="btn-hover-shine inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800 transition whitespace-nowrap"
            >
              <ClipboardPaste className="h-4 w-4 text-blue-400 shrink-0" />
              <span>{t.paste}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{scale: 0.97}}
              onClick={() => void handleInspect()}
              disabled={inspecting || !urlInput.trim()}
              className="btn-shine flex-1 min-w-[185px] inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 px-3.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-blue-950/50 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap"
            >
              {inspecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span className="truncate">{t.checkingLink}</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.checkMedia}</span>
                </>
              )}
            </motion.button>
          </div>

          {inspectError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <p className="leading-relaxed">{inspectError.message}</p>
              </div>
              {inspectError.attempts && inspectError.attempts.some((a) => a.status === 'failed') && (
                <div className="border-t border-red-500/20 pt-2 space-y-1 text-[11px] text-red-200/80">
                  {inspectError.attempts
                    .filter((a) => a.status === 'failed')
                    .map((attempt) => (
                      <div key={attempt.engineId} className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="font-semibold text-red-200">{attempt.engineName}:</span>
                        <span className="break-words">{attempt.errorMessage}</span>
                      </div>
                    ))}
                </div>
              )}
              {inspectError.code === 'AUTH_OR_BOT_CHECK' && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:text-white transition"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t.openCookiesSettings}</span>
                </button>
              )}
            </div>
          )}
        </section>

      </div>

      {/* Right Column: Media Preview, Format & Quality, Active Download */}
      <div className="min-w-0 space-y-6 lg:col-span-6">
        <AnimatePresence>
          {inspectedMedia && (
            <motion.section
              key={inspectedMedia.url}
              initial={{opacity: 0, y: 12, scale: 0.98}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -8, scale: 0.98}}
              transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
              className={`rounded-2xl border p-4 ${cardSurfaceClass}`}
            >
              <div className="flex items-start gap-3.5">
                <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center">
                  {inspectedMedia.thumbnailUrl ? (
                    <img
                      src={inspectedMedia.thumbnailUrl}
                      alt={inspectedMedia.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                  <FileVideo className="h-7 w-7 text-slate-600" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 text-sm font-semibold text-white leading-snug">
                    {inspectedMedia.title}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
                    <span>{inspectedMedia.uploader}</span>
                    {inspectedMedia.durationSeconds !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(inspectedMedia.durationSeconds)}</span>
                      </>
                    )}
                    {inspectedMedia.sourceMaxHeight !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.upToLabel} {inspectedMedia.sourceMaxHeight}p
                        </span>
                      </>
                    )}
                    {inspectedMedia.sourceAudioBitrateKbps !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.audioLabel} ~{inspectedMedia.sourceAudioBitrateKbps} kbps
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Format & Quality Selection */}
        <section className={`rounded-2xl border p-4 sm:p-5 space-y-5 ${cardSurfaceClass}`}>
          <div>
            <span className="block text-xs font-medium text-slate-400 mb-2.5">
              {t.outputFormat}
            </span>
            <div className="grid grid-cols-2 gap-3">
              <motion.button
                type="button"
                whileTap={{scale: 0.96}}
                onClick={() => setFormat('mp4')}
                aria-pressed={format === 'mp4'}
                className={`btn-hover-shine flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border px-4 text-sm font-semibold transition ${
                  format === 'mp4'
                    ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_20px_-8px_rgba(59,130,246,0.65)]'
                    : 'border-slate-800 bg-[#070B14]/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileVideo className="h-4 w-4 shrink-0 text-blue-400" />
                <span>{t.mp4Video}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{scale: 0.96}}
                onClick={() => setFormat('mp3')}
                aria-pressed={format === 'mp3'}
                className={`btn-hover-shine flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border px-4 text-sm font-semibold transition ${
                  format === 'mp3'
                    ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_20px_-8px_rgba(59,130,246,0.65)]'
                    : 'border-slate-800 bg-[#070B14]/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileAudio className="h-4 w-4 shrink-0 text-blue-400" />
                <span>{t.mp3Audio}</span>
              </motion.button>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2 mb-2.5">
              <span className="text-xs font-medium text-slate-400">
                {format === 'mp4' ? t.videoQuality : t.audioBitrate}
              </span>
              <span className="text-[11px] text-slate-500">
                {inspectedMedia ? t.verifiedFromSource : t.inspectForSizes}
              </span>
            </div>

            {format === 'mp4' ? (
              videoOptions.length === 0 ? (
                <p className="rounded-xl border border-slate-800 bg-[#070B14]/60 p-3 text-xs text-slate-400">
                  {t.noVideoStreams}
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {videoOptions.map((opt) => {
                    const active = videoQuality === opt.value;
                    return (
                      <motion.button
                        key={opt.value}
                        type="button"
                        whileTap={{scale: 0.95}}
                        onClick={() => setVideoQuality(opt.value)}
                        className={`btn-hover-shine flex min-h-[56px] flex-col justify-center rounded-xl border px-3 py-2 text-left transition ${
                          active
                            ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_18px_-8px_rgba(59,130,246,0.65)]'
                            : 'border-slate-800 bg-[#070B14]/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="text-xs font-semibold">{opt.label}</span>
                        <span className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400">
                          {opt.estimatedSizeBytes
                            ? `~${formatBytes(opt.estimatedSizeBytes)}`
                            : opt.note || t.ready}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )
            ) : audioOptions.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-[#070B14]/60 p-3 text-xs text-slate-400">
                {t.noAudioStreams}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {audioOptions.map((opt) => {
                  const active = audioQuality === opt.value;
                  return (
                    <motion.button
                      key={opt.value}
                      type="button"
                      whileTap={{scale: 0.95}}
                      onClick={() => setAudioQuality(opt.value)}
                      className={`btn-hover-shine flex min-h-[56px] flex-col justify-center rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_18px_-8px_rgba(59,130,246,0.65)]'
                          : 'border-slate-800 bg-[#070B14]/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-semibold font-mono tabular-nums">
                        {opt.label}
                      </span>
                      <span className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400">
                        {opt.estimatedSizeBytes
                          ? `~${formatBytes(opt.estimatedSizeBytes)}`
                          : opt.note || 'MP3'}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={{scale: 0.97}}
            disabled={!detection.isValid || isJobRunning || inspecting}
            onClick={() => void handleStartDownload()}
            className="btn-shine w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 px-4 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-blue-950/50 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {isJobRunning
                ? t.downloadInProgress
                : `${t.downloadButton} ${format.toUpperCase()} (${currentQualityLabel})`}
            </span>
          </motion.button>
        </section>

        {/* Active Download Job Progress Card */}
        <AnimatePresence>
          {activeJob && (
            <motion.section
              key={activeJob.jobId}
              initial={{opacity: 0, y: 12, scale: 0.98}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -8, scale: 0.98}}
              transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${cardSurfaceClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeJob.status === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : activeJob.status === 'failed' || activeJob.status === 'canceled' ? (
                      <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                    ) : (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-400" />
                    )}
                    <h3 className="truncate text-sm font-semibold text-white">{activeJob.title}</h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400 tabular-nums">
                    <span className="uppercase font-medium text-slate-200">{activeJob.format}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeJob.qualityLabel}</span>
                    {activeJob.engineName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeJob.engineName}</span>
                      </>
                    )}
                    {typeof activeJob.retryCount === 'number' && activeJob.retryCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300">
                          {t.retryAttemptLabel} {activeJob.retryCount}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">
                      {activeJob.status === 'processing'
                        ? t.convertingMerging
                        : activeJob.status}
                    </span>
                  </div>
                </div>

                <span className="font-mono text-sm font-semibold text-blue-300 tabular-nums shrink-0">
                  {activeJob.percent}%
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-200 ${
                    activeJob.status === 'completed'
                      ? 'bg-emerald-500'
                      : activeJob.status === 'failed' || activeJob.status === 'canceled'
                        ? 'bg-red-500'
                        : 'progress-sheen-bar bg-gradient-to-r from-blue-500 via-sky-400 to-indigo-500'
                  }`}
                  style={{width: `${Math.max(4, activeJob.percent)}%`}}
                />
              </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400 tabular-nums">
              <span>
                {formatBytes(activeJob.downloadedBytes)}
                {activeJob.totalBytes ? ` / ${formatBytes(activeJob.totalBytes)}` : ''}
              </span>
              <span>
                {activeJob.speedBytesPerSec
                  ? `${formatBytes(activeJob.speedBytesPerSec)}/s`
                  : activeJob.status === 'completed'
                    ? t.savedToDownloads
                    : '—'}
              </span>
            </div>

            {activeJob.errorMessage && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200 space-y-2">
                <p>{activeJob.errorMessage}</p>
                {activeJob.errorCode === 'AUTH_OR_BOT_CHECK' && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:text-white"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{t.addCookiesInSettings}</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isJobRunning && (
                <button
                  type="button"
                  onClick={() => void handleCancelJob()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 px-4 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:text-red-300 transition"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t.cancel}</span>
                </button>
              )}

              {(activeJob.status === 'failed' || activeJob.status === 'canceled') && (
                <button
                  type="button"
                  onClick={() => void handleStartDownload()}
                  className="btn-shine inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.retryDownload}</span>
                </button>
              )}

              {!nativeAndroid && activeJob.status === 'completed' && activeJob.fileName && (
                <button
                  type="button"
                  onClick={() => triggerBrowserSave(activeJob.jobId, activeJob.fileName!)}
                  className="btn-shine inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.saveFileAgain}</span>
                </button>
              )}
            </div>
          </motion.section>
        )}
        </AnimatePresence>
      </div>

      {/* Collapsible Multi-Engine Status at Bottom of Download Tab */}
      <section className="lg:col-span-12 space-y-3 pt-1">
        <motion.button
          type="button"
          whileTap={{scale: 0.985}}
          onClick={() => setShowEngineStatus((prev) => !prev)}
          aria-expanded={showEngineStatus}
          className={`btn-hover-shine flex w-full min-h-[48px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
            showEngineStatus
              ? 'border-blue-500/60 bg-blue-600/10 text-white'
              : `border-slate-800/90 text-slate-200 hover:border-slate-700 ${cardSurfaceClass}`
          }`}
        >
          <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
            <Cpu className="h-4 w-4 text-blue-400 shrink-0" />
            <span>{t.multiEngineStatusButton}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
              showEngineStatus ? 'rotate-180 text-blue-400' : ''
            }`}
          />
        </motion.button>

        <AnimatePresence initial={false}>
          {showEngineStatus && (
            <motion.div
              key="multi-engine-details"
              initial={{opacity: 0, y: -6, height: 0}}
              animate={{opacity: 1, y: 0, height: 'auto'}}
              exit={{opacity: 0, y: -6, height: 0}}
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
              className="overflow-hidden"
            >
              <div className={`rounded-2xl border p-4 space-y-2.5 ${cardSurfaceClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-200">{t.enginePanelTitle}</h2>
                  <span className="text-xs font-medium text-emerald-400 tabular-nums">
                    {engines.filter((e) => e.configured).length || 3}/{engines.length || 4} {t.engineOnline}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-slate-800/80 pt-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-400">{t.engineStatusLabel}</span>
                    <span className="mt-0.5 block font-medium text-slate-100">
                      {inspecting || isJobRunning ? t.checkingLink : t.engineOnline}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-400">{t.currentEngineLabel}</span>
                    <span className="mt-0.5 block font-medium text-blue-300 break-words">
                      {activeJob?.engineName || inspectedMedia?.engineName || t.autoStandby}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-400">{t.fallbackStatusLabel}</span>
                    <span
                      className={`mt-0.5 block font-medium ${
                        activeJob?.fallbackTriggered || inspectedMedia?.fallbackTriggered
                          ? 'text-amber-300'
                          : settings.autoFallback && settings.engineMode === 'auto'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {activeJob?.fallbackTriggered || inspectedMedia?.fallbackTriggered
                        ? t.fallbackTriggered
                        : settings.autoFallback && settings.engineMode === 'auto'
                          ? t.fallbackReady
                          : t.fallbackOff}
                    </span>
                  </div>
                </div>

                {(activeJob?.fallbackReason || inspectedMedia?.fallbackReason) && (
                  <p className="border-t border-slate-800/80 pt-2 text-[11px] text-amber-300/90 leading-relaxed">
                    {activeJob?.fallbackReason || inspectedMedia?.fallbackReason}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};
