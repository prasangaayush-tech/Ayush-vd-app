import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Download, History, Settings} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {DownloaderView} from './components/DownloaderView';
import {HistoryView} from './components/HistoryView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {BrandLogoMark} from './components/PlatformIcons';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsView} from './components/SettingsView';
import {TRANSLATIONS} from './i18n/translations';
import type {AppSettings, DownloadJobSnapshot, EngineStatusSummary, HistoryItem} from './types';
import {fetchEngineStatuses} from './utils/mediaClient';
import {playPrimaryTapSound, playTabSound, playTapSound} from './utils/soundFx';

type ActiveTab = 'downloader' | 'history' | 'settings';

const TAB_ORDER: Record<ActiveTab, number> = {
  downloader: 0,
  history: 1,
  settings: 2,
};

const SETTINGS_STORAGE_KEY = 'ayush_vd_settings_v1';
const HISTORY_STORAGE_KEY = 'ayush_vd_history_v1';

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  surfaceTheme: 'navy',
  defaultFormat: 'mp4',
  defaultVideoQuality: '720',
  defaultAudioQuality: '192',
  autoFallback: true,
  engineMode: 'auto',
  cookiesText: '',
  proxyUrl: '',
  soundEffects: true,
};

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return {...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>)};
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInitialHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('downloader');
  const [tabDirection, setTabDirection] = useState(1);
  const [logoBurstSpin, setLogoBurstSpin] = useState(false);
  const [isEngineBusy, setIsEngineBusy] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [externalInspectTrigger, setExternalInspectTrigger] = useState(0);

  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [history, setHistory] = useState<HistoryItem[]>(loadInitialHistory);
  const [engines, setEngines] = useState<EngineStatusSummary[]>([]);
  const logoTimerRef = useRef<number | null>(null);

  const t = TRANSLATIONS[settings.language] || TRANSLATIONS.en;

  useEffect(() => {
    document.documentElement.lang = settings.language === 'si' ? 'si' : 'en';
  }, [settings.language]);

  const fetchEngines = useCallback(async () => {
    const list = await fetchEngineStatuses();
    if (list) {
      setEngines(list);
    }
  }, []);

  useEffect(() => {
    void fetchEngines();
  }, [fetchEngines]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota issues
    }
  }, [history]);

  useEffect(() => {
    return () => {
      if (logoTimerRef.current) window.clearTimeout(logoTimerRef.current);
    };
  }, []);

  const pointerGestureRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    moved: boolean;
    scrolled: boolean;
  }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
    scrolled: false,
  });

  useEffect(() => {
    const handleScroll = () => {
      if (pointerGestureRef.current.active) {
        pointerGestureRef.current.scrolled = true;
      }
    };
    window.addEventListener('scroll', handleScroll, {capture: true, passive: true});
    return () => window.removeEventListener('scroll', handleScroll, {capture: true});
  }, []);

  const switchTab = useCallback(
    (nextTab: ActiveTab) => {
      if (nextTab === activeTab) return;
      setTabDirection(TAB_ORDER[nextTab] >= TAB_ORDER[activeTab] ? 1 : -1);
      setActiveTab(nextTab);
      playTabSound(settings.soundEffects);
    },
    [activeTab, settings.soundEffects],
  );

  const handlePointerDownCapture = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointerGestureRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      scrolled: false,
    };
  }, []);

  const handlePointerMoveCapture = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const g = pointerGestureRef.current;
    if (!g.active || g.moved) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) {
      g.moved = true;
    }
  }, []);

  const handlePointerCancelCapture = useCallback(() => {
    pointerGestureRef.current.moved = true;
  }, []);

  const handleGlobalClickSound = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const g = pointerGestureRef.current;
      const isPointerClick = e.detail > 0 || e.clientX !== 0 || e.clientY !== 0;
      const wasDragOrScroll = isPointerClick && g.active && (g.moved || g.scrolled);
      g.active = false;

      if (!e.isTrusted || wasDragOrScroll) return;

      const target = e.target as Element | null;
      if (!target) return;
      const interactive = target.closest('button:not(:disabled), a[download]');
      if (!interactive) return;

      const turningSoundOn = interactive.getAttribute('data-sound-enable') === 'true';
      if (!settings.soundEffects && !turningSoundOn) return;

      if (interactive.getAttribute('data-nav-tab') === 'true') return;
      if (interactive.classList.contains('btn-shine')) {
        playPrimaryTapSound(true);
      } else {
        playTapSound(true);
      }
    },
    [settings.soundEffects],
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings({...DEFAULT_SETTINGS});
  }, []);

  const recordJobInHistory = useCallback((job: DownloadJobSnapshot) => {
    const entry: HistoryItem = {
      id: `${job.jobId}-${Date.now()}`,
      jobId: job.jobId,
      sourceUrl: job.url,
      title: job.title,
      fileName: job.fileName || `${job.title}.${job.format}`,
      thumbnailUrl: job.thumbnailUrl,
      platform: job.platform,
      format: job.format,
      qualityLabel: job.qualityLabel,
      fileSizeBytes: job.fileSizeBytes,
      downloadedAt: job.completedAt || Date.now(),
      status: job.status === 'completed' ? 'completed' : job.status === 'canceled' ? 'canceled' : 'failed',
      engineName: job.engineName,
    };
    setHistory((prev) => [entry, ...prev.filter((i) => i.jobId !== job.jobId)].slice(0, 100));
  }, []);

  const handleQuickPaste = async () => {
    switchTab('downloader');
    try {
      const txt = await navigator.clipboard.readText();
      if (txt.trim()) {
        setUrlInput(txt.trim());
      }
    } catch {
      // Ignore permission rejection
    }
  };

  const handleReinspectUrl = (url: string) => {
    setUrlInput(url);
    switchTab('downloader');
    setExternalInspectTrigger((n) => n + 1);
  };

  const triggerLogoBurst = () => {
    setLogoBurstSpin(true);
    if (logoTimerRef.current) window.clearTimeout(logoTimerRef.current);
    logoTimerRef.current = window.setTimeout(() => setLogoBurstSpin(false), 1600);
  };

  const bgCanvasClass = settings.surfaceTheme === 'obsidian' ? 'bg-[#030508]' : 'bg-[#070B14]';
  const cardSurfaceClass =
    settings.surfaceTheme === 'obsidian'
      ? 'bg-[#0A0E17] border-slate-800/90'
      : 'bg-[#0F172A]/90 border-slate-800';

  const navItems: Array<{id: ActiveTab; label: string; icon: typeof Download}> = [
    {id: 'downloader', label: t.nav.downloader, icon: Download},
    {id: 'history', label: t.nav.history, icon: History},
    {id: 'settings', label: t.nav.settings, icon: Settings},
  ];

  const tabVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 28 : -28,
      opacity: 0,
      scale: 0.985,
    }),
    center: {
      x: 0,
      opacity: 1,
      scale: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -24 : 24,
      opacity: 0,
      scale: 0.985,
    }),
  };

  return (
    <div
      onPointerDownCapture={handlePointerDownCapture}
      onPointerMoveCapture={handlePointerMoveCapture}
      onPointerCancelCapture={handlePointerCancelCapture}
      onClickCapture={handleGlobalClickSound}
      className={`relative min-h-screen flex flex-col overflow-x-hidden text-slate-100 ${bgCanvasClass}`}
    >
      {/* Subtle Ambient Top Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,rgba(59,130,246,0.16),transparent)]"
      />

      {/* Desktop & Mobile Top Bar */}
      <header className="sticky top-0 z-30 h-13 md:h-16 border-b border-slate-800/90 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              triggerLogoBurst();
              playPrimaryTapSound(settings.soundEffects);
              switchTab('downloader');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <BrandLogoMark
              className="h-7 w-7 shrink-0"
              spin={logoBurstSpin || isEngineBusy ? 'fast' : 'slow'}
            />
            <span className="font-display text-lg font-bold tracking-tight text-white group-hover:text-blue-200 transition-colors">
              AYUSH VD
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-nav-tab="true"
                  onClick={() => switchTab(item.id)}
                  className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {item.id === 'history' && history.length > 0 ? ` (${history.length})` : ''}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      transition={{type: 'spring', stiffness: 420, damping: 32}}
                      className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-gradient-to-r from-blue-400 via-blue-500 to-sky-400 shadow-[0_0_12px_rgba(59,130,246,0.8)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton compact t={t.pwa} onQuickAction={handleQuickPaste} />
          </div>
        </div>
      </header>

      {/* Main Content with Directional Tab Transitions */}
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 pb-24 md:py-8">
        <AnimatePresence mode="wait" custom={tabDirection}>
          {activeTab === 'downloader' && (
            <motion.div
              key="downloader"
              custom={tabDirection}
              variants={tabVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
              className="space-y-6"
            >
              <div className="max-w-2xl">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                  {t.hero.title}
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">{t.hero.subtitle}</p>
              </div>

              <DownloaderView
                urlInput={urlInput}
                onChangeUrl={setUrlInput}
                settings={settings}
                engines={engines}
                t={t.downloader}
                cardSurfaceClass={cardSurfaceClass}
                onJobCompleted={recordJobInHistory}
                onJobEndedWithFailure={recordJobInHistory}
                onOpenSettings={() => switchTab('settings')}
                onActivityChange={setIsEngineBusy}
                externalInspectTrigger={externalInspectTrigger}
              />
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              custom={tabDirection}
              variants={tabVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            >
              <HistoryView
                items={history}
                t={t.history}
                cardSurfaceClass={cardSurfaceClass}
                onReinspectUrl={handleReinspectUrl}
                onRemoveItem={(id) => setHistory((prev) => prev.filter((item) => item.id !== id))}
                onClearAll={() => setHistory([])}
              />
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              custom={tabDirection}
              variants={tabVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            >
              <SettingsView
                settings={settings}
                engines={engines}
                t={t.settings}
                historyCount={history.length}
                cardSurfaceClass={cardSurfaceClass}
                onUpdateSettings={handleUpdateSettings}
                onResetSettings={handleResetSettings}
                onRefreshEngines={fetchEngines}
                onClearHistory={() => setHistory([])}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-slate-800/70 py-5 text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6">
          <span>{t.footer.left}</span>
          <span>{t.footer.right}</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar with Sliding Indicator */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-15 border-t border-slate-800/90 bg-[#070B14]/95 backdrop-blur-md"
      >
        <div className="grid h-full grid-cols-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav-tab="true"
                onClick={() => switchTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] active:scale-95 transition-transform ${
                  active ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{type: 'spring', stiffness: 450, damping: 32}}
                    className="absolute top-0 inset-x-6 h-0.5 rounded-full bg-gradient-to-r from-blue-400 via-blue-500 to-sky-400 shadow-[0_0_10px_rgba(59,130,246,0.75)]"
                  />
                )}
                <motion.div
                  animate={active ? {scale: 1.08, y: -1} : {scale: 1, y: 0}}
                  transition={{type: 'spring', stiffness: 400, damping: 24}}
                >
                  <Icon className="h-5 w-5" />
                </motion.div>
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator message={t.pwa.offlineMessage} />
    </div>
  );
}
