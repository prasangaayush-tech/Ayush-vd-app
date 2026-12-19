import {Capacitor, registerPlugin} from '@capacitor/core';
import type {PluginListenerHandle} from '@capacitor/core';
import type {DownloadJobSnapshot, EngineAttempt, EngineStatusSummary, MediaInspectResult} from '../types';

export interface InspectMediaParams {
  url: string;
  cookiesText?: string;
  proxyUrl?: string;
  autoFallback?: boolean;
  engineMode?: 'auto' | 'primary-only';
}

export interface StartDownloadParams {
  url: string;
  format: 'mp4' | 'mp3';
  qualityValue: string;
  qualityLabel: string;
  title: string;
  thumbnailUrl?: string | null;
  isDirectMedia?: boolean;
  resolvedMediaUrl?: string;
  cookiesText?: string;
  proxyUrl?: string;
  autoFallback?: boolean;
  engineMode?: 'auto' | 'primary-only';
}

export interface MediaClientError extends Error {
  code?: string;
  attempts?: EngineAttempt[];
}

interface AyushNativeEngineNativePlugin {
  getEngines(): Promise<{engines: EngineStatusSummary[]}>;
  inspect(options: {
    url: string;
    cookiesText?: string;
    proxyUrl?: string;
  }): Promise<MediaInspectResult>;
  startDownload(options: StartDownloadParams): Promise<DownloadJobSnapshot>;
  cancelDownload(options: {jobId: string}): Promise<DownloadJobSnapshot>;
  addListener(
    eventName: 'jobUpdate',
    listenerFunc: (snapshot: DownloadJobSnapshot) => void,
  ): Promise<PluginListenerHandle>;
}

const AyushNativeEngine = registerPlugin<AyushNativeEngineNativePlugin>('AyushNativeEngine');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function fetchEngineStatuses(): Promise<EngineStatusSummary[] | null> {
  try {
    if (isNativeAndroid()) {
      const data = await AyushNativeEngine.getEngines();
      return Array.isArray(data?.engines) ? data.engines : null;
    }
    const r = await fetch('/api/engines');
    if (!r.ok) return null;
    const data = (await r.json()) as {engines?: EngineStatusSummary[]} | null;
    return data?.engines && Array.isArray(data.engines) ? data.engines : null;
  } catch {
    return null;
  }
}

function createMediaError(message: string, code?: string, attempts?: EngineAttempt[]): MediaClientError {
  const err = new Error(message) as MediaClientError;
  err.code = code;
  err.attempts = attempts;
  return err;
}

export async function inspectMediaUrl(params: InspectMediaParams): Promise<MediaInspectResult> {
  if (isNativeAndroid()) {
    try {
      return await AyushNativeEngine.inspect({
        url: params.url,
        cookiesText: params.cookiesText,
        proxyUrl: params.proxyUrl,
      });
    } catch (err) {
      const raw = err as {message?: string; code?: string};
      throw createMediaError(raw?.message || 'Unable to inspect this link.', raw?.code);
    }
  }

  const res = await fetch('/api/inspect', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as MediaInspectResult & {
    error?: string;
    code?: string;
    attempts?: EngineAttempt[];
  };
  if (!res.ok) {
    throw createMediaError(
      data.error || 'Unable to inspect this link.',
      data.code,
      Array.isArray(data.attempts) ? data.attempts : undefined,
    );
  }
  return data;
}

export function startAndWatchDownload(
  params: StartDownloadParams,
  onUpdate: (snapshot: DownloadJobSnapshot) => void,
  onStreamError?: () => void,
): {
  initialPromise: Promise<DownloadJobSnapshot>;
  cleanup: () => void;
} {
  let closed = false;
  let eventSource: EventSource | null = null;
  let listenerHandle: PluginListenerHandle | null = null;
  let activeJobId: string | null = null;

  const cleanup = () => {
    closed = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (listenerHandle) {
      void listenerHandle.remove();
      listenerHandle = null;
    }
  };

  const initialPromise = (async () => {
    if (isNativeAndroid()) {
      const pendingEvents: DownloadJobSnapshot[] = [];
      const handleSnap = (snap: DownloadJobSnapshot) => {
        onUpdate(snap);
        if (snap.status === 'completed' || snap.status === 'failed' || snap.status === 'canceled') {
          cleanup();
        }
      };

      listenerHandle = await AyushNativeEngine.addListener('jobUpdate', (snap) => {
        if (closed) return;
        if (!activeJobId) {
          pendingEvents.push(snap);
          return;
        }
        if (snap.jobId !== activeJobId) return;
        handleSnap(snap);
      });
      try {
        const snapshot = await AyushNativeEngine.startDownload(params);
        activeJobId = snapshot.jobId;
        onUpdate(snapshot);
        for (const buffered of pendingEvents) {
          if (!closed && buffered.jobId === activeJobId) {
            handleSnap(buffered);
          }
        }
        pendingEvents.length = 0;
        return snapshot;
      } catch (err) {
        cleanup();
        const raw = err as {message?: string; code?: string};
        throw createMediaError(raw?.message || 'Could not start download.', raw?.code);
      }
    }

    const res = await fetch('/api/prepare', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as DownloadJobSnapshot & {error?: string; code?: string};
    if (!res.ok) {
      throw createMediaError(data.error || 'Could not start download.', data.code);
    }

    activeJobId = data.jobId;
    onUpdate(data);

    if (!closed) {
      eventSource = new EventSource(`/api/jobs/${encodeURIComponent(data.jobId)}/events`);
      eventSource.onmessage = (evt) => {
        if (closed) return;
        try {
          const snap = JSON.parse(evt.data) as DownloadJobSnapshot;
          onUpdate(snap);
          if (snap.status === 'completed' || snap.status === 'failed' || snap.status === 'canceled') {
            cleanup();
          }
        } catch {
          // Ignore malformed SSE event
        }
      };
      eventSource.onerror = () => {
        cleanup();
        void fetch(`/api/jobs/${encodeURIComponent(data.jobId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((snap: DownloadJobSnapshot | null) => {
            if (snap) onUpdate(snap);
          })
          .catch(() => {
            onStreamError?.();
          });
      };
    }

    return data;
  })();

  return {initialPromise, cleanup};
}

export async function cancelDownloadJob(jobId: string): Promise<DownloadJobSnapshot | null> {
  try {
    if (isNativeAndroid()) {
      return await AyushNativeEngine.cancelDownload({jobId});
    }
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    });
    if (!res.ok) return null;
    return (await res.json()) as DownloadJobSnapshot;
  } catch {
    return null;
  }
}
