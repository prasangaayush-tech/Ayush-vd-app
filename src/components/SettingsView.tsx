import React, {useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderDown,
  Globe,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {Translations} from '../i18n/translations';
import type {
  AppLanguage,
  AppSettings,
  AudioQualityValue,
  EngineStatusSummary,
  MediaFormat,
  VideoQualityValue,
} from '../types';
import {BrandLogoMark} from './PlatformIcons';

interface SettingsViewProps {
  settings: AppSettings;
  engines: EngineStatusSummary[];
  t: Translations['settings'];
  historyCount: number;
  cardSurfaceClass: string;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onRefreshEngines: () => Promise<void>;
  onClearHistory: () => void;
}

const VIDEO_OPTS: Array<{value: VideoQualityValue; label: string}> = [
  {value: '360', label: '360p'},
  {value: '480', label: '480p'},
  {value: '720', label: '720p HD'},
  {value: '1080', label: '1080p Full HD'},
  {value: '1440', label: '1440p 2K'},
  {value: '2160', label: '2160p 4K'},
  {value: 'original', label: 'Original (Best Available)'},
];

const AUDIO_OPTS: Array<{value: AudioQualityValue; label: string}> = [
  {value: '64', label: '64 kbps'},
  {value: '128', label: '128 kbps'},
  {value: '192', label: '192 kbps'},
  {value: '256', label: '256 kbps'},
  {value: '320', label: '320 kbps'},
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  engines,
  t,
  historyCount,
  cardSurfaceClass,
  onUpdateSettings,
  onResetSettings,
  onRefreshEngines,
  onClearHistory,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [refreshingEngines, setRefreshingEngines] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [resetDoneInline, setResetDoneInline] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showEngineConfig, setShowEngineConfig] = useState(false);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2400);
  };

  const handleCookiesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      flashSaved(t.cookiesSizeError);
      return;
    }
    const text = await file.text();
    onUpdateSettings({cookiesText: text});
    flashSaved(t.cookiesLoadedNotice);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{t.title}</h1>
        <p className="mt-1 text-sm text-slate-400">{t.subtitle}</p>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Language Switcher (English / Sinhala) */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurfaceClass}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <Globe className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-white">{t.languageSectionTitle}</h2>
              <p className="mt-0.5 text-xs text-slate-400">{t.languageSectionDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {id: 'en' as AppLanguage, label: t.englishLabel},
                {id: 'si' as AppLanguage, label: t.sinhalaLabel},
              ] as const
            ).map((lang) => {
              const active = settings.language === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onUpdateSettings({language: lang.id})}
                  aria-pressed={active}
                  className={`min-h-[48px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_20px_-8px_rgba(59,130,246,0.65)]'
                      : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Interactive About App Icon Button Card */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 ${cardSurfaceClass}`}>
          <button
            type="button"
            onClick={() => setShowAboutModal(true)}
            className="btn-hover-shine flex w-full min-w-0 min-h-[60px] items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#070B14]/70 px-3.5 py-3 text-left hover:border-blue-500/50 hover:bg-blue-500/[0.06] active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <BrandLogoMark className="h-11 w-11 shrink-0" spin="slow" />
              <div className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">{t.aboutButtonTitle}</span>
                <span className="mt-0.5 block text-xs text-slate-400 leading-snug">
                  {t.aboutButtonSubtitle}
                </span>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
          </button>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-xs">
            <div className="min-w-0">
              <span className="text-slate-500">{t.aboutAppNameLabel}</span>
              <p className="mt-0.5 font-semibold text-slate-200">AYUSH VD</p>
            </div>
            <div className="min-w-0">
              <span className="text-slate-500">{t.aboutVersionLabel}</span>
              <p className="mt-0.5 font-mono font-semibold text-slate-200 tabular-nums">1.0.0 PWA</p>
            </div>
          </div>
        </section>

        {/* Theme & Defaults */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-5 ${cardSurfaceClass}`}>
          <div>
            <h2 className="text-base font-semibold text-white">{t.appearanceTitle}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{t.appearanceDesc}</p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">{t.darkThemeSurface}</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {id: 'navy', label: t.darkNavy},
                  {id: 'obsidian', label: t.obsidianBlack},
                ] as const
              ).map((themeOpt) => {
                const active = settings.surfaceTheme === themeOpt.id;
                return (
                  <button
                    key={themeOpt.id}
                    type="button"
                    onClick={() => onUpdateSettings({surfaceTheme: themeOpt.id})}
                    className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {themeOpt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">{t.defaultFormat}</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['mp4', 'mp3'] as MediaFormat[]).map((fmt) => {
                const active = settings.defaultFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onUpdateSettings({defaultFormat: fmt})}
                    className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold uppercase transition ${
                      active
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {fmt === 'mp4' ? 'MP4 Video' : 'MP3 Audio'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="min-w-0 space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">{t.defaultVideoQuality}</span>
              <select
                value={settings.defaultVideoQuality}
                onChange={(e) =>
                  onUpdateSettings({defaultVideoQuality: e.target.value as VideoQualityValue})
                }
                className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-800 bg-[#070B14] px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {VIDEO_OPTS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="min-w-0 space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">{t.defaultAudioBitrate}</span>
              <select
                value={settings.defaultAudioQuality}
                onChange={(e) =>
                  onUpdateSettings({defaultAudioQuality: e.target.value as AudioQualityValue})
                }
                className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-800 bg-[#070B14] px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {AUDIO_OPTS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2 border-t border-slate-800/70 pt-3">
            <span className="block text-xs font-medium text-slate-300">{t.soundEffectsLabel}</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-sound-enable="true"
                onClick={() => onUpdateSettings({soundEffects: true})}
                aria-pressed={settings.soundEffects}
                className={`btn-hover-shine inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  settings.soundEffects
                    ? 'border-blue-500 bg-blue-600/20 text-white shadow-[0_0_16px_-8px_rgba(59,130,246,0.7)]'
                    : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0" />
                <span>{t.soundOnLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({soundEffects: false})}
                aria-pressed={!settings.soundEffects}
                className={`btn-hover-shine inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  !settings.soundEffects
                    ? 'border-blue-500 bg-blue-600/20 text-white'
                    : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                }`}
              >
                <VolumeX className="h-4 w-4 shrink-0" />
                <span>{t.soundOffLabel}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Cloud IP Access: Optional Cookies & Proxy */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurfaceClass}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-white">{t.verificationTitle}</h2>
              <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{t.verificationDesc}</p>
            </div>
          </div>

          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="cookies-input" className="text-xs font-medium text-slate-300">
                {t.cookiesLabel}
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 shrink-0">
                <Upload className="h-3.5 w-3.5" />
                <span>{t.importTxt}</span>
                <input
                  type="file"
                  accept=".txt,text/plain"
                  onChange={handleCookiesFile}
                  className="sr-only"
                />
              </label>
            </div>
            <textarea
              id="cookies-input"
              rows={4}
              value={settings.cookiesText}
              onChange={(e) => onUpdateSettings({cookiesText: e.target.value})}
              placeholder="# Netscape HTTP Cookie File..."
              className="w-full min-w-0 rounded-xl border border-slate-800 bg-[#070B14] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
            />
            {settings.cookiesText && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({cookiesText: ''});
                  flashSaved(t.cookiesClearedNotice);
                }}
                className="text-xs font-medium text-slate-400 hover:text-red-300 transition"
              >
                {t.clearCookies}
              </button>
            )}
          </div>

          <label className="block min-w-0 space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">{t.proxyLabel}</span>
            <input
              type="url"
              value={settings.proxyUrl}
              onChange={(e) => onUpdateSettings({proxyUrl: e.target.value})}
              placeholder="http://user:pass@host:port"
              className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-800 bg-[#070B14] px-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </section>

        {/* Storage & History Management */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 lg:col-span-2 ${cardSurfaceClass}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <FolderDown className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-white">{t.storageTitle}</h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.storageDesc}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">{t.downloadHistoryLabel}</p>
              <p className="text-xs text-slate-400 tabular-nums">
                {historyCount} {t.savedEntries}
              </p>
            </div>
            {historyCount > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                      flashSaved(t.historyClearedNotice);
                    }}
                    className="min-h-[40px] rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition"
                  >
                    {t.confirm}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[40px] rounded-xl border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                  >
                    {t.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:text-red-300 transition"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t.clearHistory}</span>
                </button>
              ))}
          </div>
        </section>

        {/* Collapsible Multi-Engine & API Configuration (Below Storage) */}
        <section className="min-w-0 lg:col-span-2 space-y-3">
          <motion.button
            type="button"
            whileTap={{scale: 0.985}}
            onClick={() => setShowEngineConfig((prev) => !prev)}
            aria-expanded={showEngineConfig}
            className={`btn-hover-shine flex w-full min-h-[52px] items-center justify-between gap-3 rounded-2xl border px-4 sm:px-5 py-3.5 text-left transition ${
              showEngineConfig
                ? 'border-blue-500/60 bg-blue-600/10 text-white'
                : `border-slate-800/90 text-slate-200 hover:border-slate-700 ${cardSurfaceClass}`
            }`}
          >
            <span className="inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold">
              <Cpu className="h-5 w-5 text-blue-400 shrink-0" />
              <span>{t.engineSectionTitle}</span>
            </span>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                showEngineConfig ? 'rotate-180 text-blue-400' : ''
              }`}
            />
          </motion.button>

          <AnimatePresence initial={false}>
            {showEngineConfig && (
              <motion.div
                key="settings-multi-engine-details"
                initial={{opacity: 0, y: -6, height: 0}}
                animate={{opacity: 1, y: 0, height: 'auto'}}
                exit={{opacity: 0, y: -6, height: 0}}
                transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
                className="overflow-hidden"
              >
                <div className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurfaceClass}`}>
                  <p className="text-xs text-slate-400 leading-relaxed">{t.engineSectionDesc}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-800/80 pt-4">
                    <div className="min-w-0 space-y-2">
                      <span className="block text-xs font-medium text-slate-300">{t.autoFallbackLabel}</span>
                      <p className="text-[11px] text-slate-400">{t.autoFallbackHint}</p>
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({autoFallback: true})}
                          aria-pressed={settings.autoFallback}
                          className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            settings.autoFallback
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t.enabledLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({autoFallback: false})}
                          aria-pressed={!settings.autoFallback}
                          className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            !settings.autoFallback
                              ? 'border-blue-500 bg-blue-600/20 text-white'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t.disabledLabel}
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <span className="block text-xs font-medium text-slate-300">{t.engineModeLabel}</span>
                      <p className="text-[11px] text-slate-400">{t.apiServerNote}</p>
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({engineMode: 'auto'})}
                          aria-pressed={settings.engineMode === 'auto'}
                          className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            settings.engineMode === 'auto'
                              ? 'border-blue-500 bg-blue-600/20 text-white'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t.engineModeAuto}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({engineMode: 'primary-only'})}
                          aria-pressed={settings.engineMode === 'primary-only'}
                          className={`min-h-[44px] min-w-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            settings.engineMode === 'primary-only'
                              ? 'border-blue-500 bg-blue-600/20 text-white'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t.engineModePrimary}
                        </button>
                      </div>
                    </div>
                  </div>

                  {engines.length > 0 && (
                    <div className="border-t border-slate-800/80 pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="block text-xs font-medium text-slate-300">{t.serverEnginesLabel}</span>
                        <button
                          type="button"
                          disabled={refreshingEngines}
                          onClick={async () => {
                            setRefreshingEngines(true);
                            try {
                              await onRefreshEngines();
                              flashSaved(t.enginesRefreshedNotice);
                            } finally {
                              setRefreshingEngines(false);
                            }
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-blue-500/50 hover:text-white disabled:opacity-50 transition"
                        >
                          <RefreshCw className={`h-3 w-3 ${refreshingEngines ? 'animate-spin' : ''}`} />
                          <span>{refreshingEngines ? t.refreshingEngines : t.refreshEngines}</span>
                        </button>
                      </div>
                      <div className="divide-y divide-slate-800/70">
                        {engines.map((eng) => (
                          <div
                            key={eng.id}
                            className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-semibold text-slate-200">{eng.name}</span>
                              <p className="text-[11px] text-slate-400 leading-snug">{eng.description}</p>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-[11px] font-semibold uppercase ${
                                eng.status === 'online'
                                  ? 'text-emerald-400'
                                  : eng.status === 'standby'
                                    ? 'text-blue-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {eng.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Reset App Settings */}
        <section className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 lg:col-span-2 ${cardSurfaceClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-white">{t.resetSettingsTitle}</h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.resetSettingsDesc}</p>
              </div>
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onResetSettings();
                    setConfirmReset(false);
                    setResetDoneInline(true);
                    flashSaved(t.settingsResetNotice);
                    setTimeout(() => setResetDoneInline(false), 3000);
                  }}
                  className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition"
                >
                  {t.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white transition"
                >
                  {t.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 hover:border-amber-400/60 active:scale-[0.99] transition"
              >
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>{t.resetSettingsButton}</span>
              </button>
            )}
          </div>

          {resetDoneInline && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              <span>{t.settingsResetNotice}</span>
            </div>
          )}
        </section>
      </div>

      {/* About App Dialog */}
      <AnimatePresence>
        {showAboutModal && (
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-app-modal-title"
          >
            <motion.div
              initial={{opacity: 0, y: 20, scale: 0.96}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: 12, scale: 0.96}}
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
              className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 text-slate-100 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BrandLogoMark className="h-10 w-10 shrink-0" spin="slow" />
                  <div>
                    <h3 id="about-app-modal-title" className="text-lg font-bold text-white">
                      {t.aboutDialogTitle}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 tabular-nums">v1.0.0 PWA</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAboutModal(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
                  aria-label={t.close}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#070B14] p-4 space-y-2.5 text-sm leading-relaxed text-slate-200">
                <p>{t.aboutCompanyMessageLine1}</p>
                <p className="text-slate-300">{t.aboutCompanyMessageLine2}</p>
                <p className="font-semibold text-blue-400">{t.aboutCompanyMessageLine3}</p>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-3">
                <span>{t.aboutDeveloperLabel}</span>
                <span className="font-semibold text-slate-200">AP AYUSH Pvt (Ltd) Company</span>
              </div>

              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className="btn-shine w-full min-h-[44px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition"
              >
                {t.close}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
