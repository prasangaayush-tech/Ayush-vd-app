import React from 'react';
import {Download, ExternalLink, FileAudio, FileVideo, Share2, Trash2} from 'lucide-react';
import {motion} from 'motion/react';
import type {Translations} from '../i18n/translations';
import type {HistoryItem} from '../types';
import {isNativeAndroid} from '../utils/mediaClient';
import {formatBytes} from '../utils/urlDetect';
import {PlatformBrandIcon} from './PlatformIcons';

interface HistoryViewProps {
  items: HistoryItem[];
  t: Translations['history'];
  cardSurfaceClass: string;
  onReinspectUrl: (url: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  t,
  cardSurfaceClass,
  onReinspectUrl,
  onRemoveItem,
  onClearAll,
}) => {
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [shareNote, setShareNote] = React.useState<string | null>(null);
  const nativeAndroid = isNativeAndroid();

  const handleShare = async (item: HistoryItem) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.title,
          text: `${item.fileName} (${item.qualityLabel})`,
          url: item.sourceUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(item.sourceUrl);
      setShareNote(`${t.copiedLink} ${item.fileName}`);
      setTimeout(() => setShareNote(null), 2500);
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.subtitle}</p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 transition whitespace-nowrap"
                >
                  {t.confirmClear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 transition whitespace-nowrap"
                >
                  {t.cancel}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] rounded-xl border border-slate-700/80 px-4 py-2 text-xs font-medium text-slate-300 hover:border-red-500/40 hover:text-red-300 transition whitespace-nowrap"
              >
                {t.clearAll}
              </button>
            )}
          </div>
        )}
      </div>

      {shareNote && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-200">
          {shareNote}
        </div>
      )}

      {items.length === 0 ? (
        <div className={`rounded-2xl border p-10 text-center ${cardSurfaceClass}`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-400">
            <Download className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-white">{t.emptyTitle}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-400">{t.emptyBody}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const dateText = new Date(item.downloadedAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
            const statusColor =
              item.status === 'completed'
                ? 'text-emerald-400'
                : item.status === 'failed'
                  ? 'text-red-400'
                  : 'text-slate-400';
            const statusLabel =
              item.status === 'completed'
                ? t.statusCompleted
                : item.status === 'failed'
                  ? t.statusFailed
                  : t.statusCanceled;

            return (
              <motion.article
                key={item.id}
                initial={{opacity: 0, y: 10}}
                animate={{opacity: 1, y: 0}}
                transition={{duration: 0.18, delay: Math.min(idx * 0.04, 0.24), ease: [0.16, 1, 0.3, 1]}}
                className={`rounded-2xl border p-4 transition hover:border-slate-700 ${cardSurfaceClass}`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 flex items-center justify-center">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : null}
                    <div className="flex flex-col items-center justify-center text-slate-500">
                      {item.format === 'mp3' ? (
                        <FileAudio className="h-6 w-6 text-blue-400" />
                      ) : (
                        <FileVideo className="h-6 w-6 text-blue-400" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-white" title={item.fileName}>
                        {item.fileName}
                      </h3>
                      <PlatformBrandIcon platform={item.platform} className="h-5 w-5 shrink-0" />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
                      <span className="font-medium text-slate-200 uppercase">{item.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.qualityLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(item.fileSizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dateText}</span>
                      {item.engineName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.engineName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {!nativeAndroid && item.status === 'completed' && (
                        <a
                          href={`/api/jobs/${encodeURIComponent(item.jobId)}/file`}
                          download={item.fileName}
                          className="btn-shine inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t.saveFile}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onReinspectUrl(item.sourceUrl)}
                        className="btn-hover-shine inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{t.openLink}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare(item)}
                        className="btn-hover-shine inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition whitespace-nowrap"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>{t.share}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-red-500/40 hover:text-red-300 transition whitespace-nowrap"
                        aria-label={`${t.remove} ${item.fileName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.remove}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};
