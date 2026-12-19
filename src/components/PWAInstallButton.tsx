import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import type {Translations} from '../i18n/translations';

interface PWAInstallButtonProps {
  compact?: boolean;
  t: Translations['pwa'];
  onQuickAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  t,
  onQuickAction,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!onQuickAction) return null;
    return (
      <button
        type="button"
        onClick={onQuickAction}
        className="btn-shine inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        {t.pasteLink}
      </button>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="btn-shine inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-500 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? t.install : t.installApp}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="btn-hover-shine inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/35 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/20 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{compact ? t.install : t.installPwa}</span>
      </button>

      <AnimatePresence>
        {showGuide && (
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <motion.div
              initial={{opacity: 0, y: 20, scale: 0.96}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: 12, scale: 0.96}}
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
              className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 text-slate-100 shadow-2xl"
            >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="text-lg font-semibold text-white">
                  {t.guideTitle}
                </h3>
                <p className="mt-1 text-xs text-slate-400">{t.guideSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
                aria-label={t.closeLabel}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300">
                <li className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-blue-400">01</span>
                  <span>
                    <Share className="inline w-4 h-4 text-blue-400 mr-1.5" />
                    {t.iosStep1}
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-blue-400">02</span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-blue-400 mt-0.5">01</span>
                  <span>{t.androidStep1}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-blue-400 mt-0.5">02</span>
                  <span>{t.androidStep2}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-blue-400 mt-0.5">03</span>
                  <span>{t.androidStep3}</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-shine mt-6 w-full min-h-[44px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition"
            >
              {t.gotIt}
            </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
