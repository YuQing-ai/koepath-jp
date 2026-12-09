// Dual-Mode API Layer:
// - When local PC Node server is reachable (Windows KoePath.exe / same Wi-Fi LAN), talks to SQLite server
// - When PC is OFF / phone is on 4G/5G / user selects Standalone Mode, routes transparently to on-device engine!
// - Media resolvers ALWAYS check on-device imported offline library first for zero-latency offline playback!

import { handleLocalApi } from './localApiRouter';
import { getLocalAudioUrl, getLocalPdfUrl } from './localMediaStore';

const SERVER_KEY = 'koepath_server_url';
const CONN_MODE_KEY = 'koepath_conn_mode'; // 'auto' | 'standalone' | 'server'

export type RuntimeMode = 'server' | 'standalone';
export type ConnectionPref = 'auto' | 'standalone' | 'server';

let activeMode: RuntimeMode = 'standalone';
let modeProbed = false;
let inFlightProbe: Promise<RuntimeMode> | null = null;
let mutationListener: (() => void) | null = null;
const modeListeners = new Set<(m: RuntimeMode) => void>();

export function onDataMutated(cb: (() => void) | null): void {
  mutationListener = cb;
}

export function subscribeRuntimeMode(cb: (m: RuntimeMode) => void): () => void {
  modeListeners.add(cb);
  return () => modeListeners.delete(cb);
}

function setActiveMode(next: RuntimeMode) {
  if (activeMode !== next) {
    activeMode = next;
    modeListeners.forEach((cb) => cb(next));
  }
}

export function getRuntimeMode(): RuntimeMode {
  return activeMode;
}

export function getConnectionPref(): ConnectionPref {
  const v = localStorage.getItem(CONN_MODE_KEY);
  return v === 'standalone' || v === 'server' ? v : 'auto';
}

export function setConnectionPref(pref: ConnectionPref): void {
  localStorage.setItem(CONN_MODE_KEY, pref);
  modeProbed = false;
  if (pref === 'standalone') setActiveMode('standalone');
}

export function isCapacitorNative(): boolean {
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.Capacitor?.isNativePlatform) return w.Capacitor.isNativePlatform();
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '' && /android/i.test(navigator.userAgent))
  );
}

export function getServerBase(): string {
  const saved = (localStorage.getItem(SERVER_KEY) || '').trim().replace(/\/+$/, '');
  if (saved) return saved;
  return '';
}

export function setServerBase(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) localStorage.removeItem(SERVER_KEY);
  else localStorage.setItem(SERVER_KEY, clean);
  modeProbed = false;
}

export function hasConfiguredServerTarget(): boolean {
  if (getServerBase()) return true;
  // On Capacitor APK with no saved server URL, localhost is static bundled assets (no Node API)
  if (isCapacitorNative()) return false;
  // On http://127.0.0.1:3210 or http://192.168.x.x:3210 or Vite dev :5173 -> same-origin Node API
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

export function resolveUrl(path: string): string {
  if (/^(https?|blob|data):/i.test(path)) return path;
  const base = getServerBase();
  return base ? `${base}${path}` : path;
}

export async function probeServerMode(force = false): Promise<RuntimeMode> {
  const pref = getConnectionPref();
  if (pref === 'standalone') {
    modeProbed = true;
    setActiveMode('standalone');
    return 'standalone';
  }
  if (!hasConfiguredServerTarget()) {
    modeProbed = true;
    setActiveMode('standalone');
    return 'standalone';
  }
  if (modeProbed && !force) return activeMode;
  if (inFlightProbe && !force) return inFlightProbe;

  inFlightProbe = (async (): Promise<RuntimeMode> => {
    try {
      const ctrl = new AbortController();
      const tid = window.setTimeout(() => ctrl.abort(), 1400);
      const resp = await fetch(resolveUrl('/api/health'), { signal: ctrl.signal, cache: 'no-store' });
      window.clearTimeout(tid);
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const d = await resp.json();
          if (d?.ok && d?.app === 'KoePath') {
            modeProbed = true;
            setActiveMode('server');
            return 'server';
          }
        }
      }
    } catch {}

    modeProbed = true;
    setActiveMode('standalone');
    return 'standalone';
  })().finally(() => {
    inFlightProbe = null;
  });

  return inFlightProbe;
}

export async function apiFetch<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD';

  const mode = await probeServerMode(false);
  if (mode === 'server') {
    const url = resolveUrl(path);
    const headers: Record<string, string> = {
      ...(init?.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...((init?.headers as Record<string, string>) || {}),
    };
    try {
      const resp = await fetch(url, { ...init, headers });
      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`;
        try {
          const err = await resp.json();
          if (err?.error) msg = err.error;
        } catch {}
        throw new Error(msg);
      }
      const result = (await resp.json()) as T;
      if (isMutation && !path.startsWith('/api/ai/') && !path.startsWith('/api/system/') && !path.startsWith('/api/rescan')) {
        mutationListener?.();
      }
      return result;
    } catch (err) {
      // If network drops mid-session (e.g. walked away from home Wi-Fi -> 5G!), auto-fallback to standalone!
      const isNetErr = err instanceof TypeError || /failed to fetch|network|abort/i.test((err as Error).message || '');
      if (isNetErr && getConnectionPref() !== 'server') {
        setActiveMode('standalone');
      } else {
        throw err;
      }
    }
  }

  const localRes = (await handleLocalApi(path, init)) as T;
  if (isMutation && !path.startsWith('/api/ai/') && !path.startsWith('/api/rescan')) {
    mutationListener?.();
  }
  return localRes;
}

export function audioUrlForTrack(trackId: string): string {
  return resolveUrl(`/api/media/audio?trackId=${encodeURIComponent(trackId)}`);
}

export async function resolveBestAudioUrl(trackId: string): Promise<string | null> {
  // Always prefer permanent on-device IndexedDB MP3 if user imported/downloaded it!
  const localUrl = await getLocalAudioUrl(trackId);
  if (localUrl) return localUrl;
  if (activeMode === 'server') return audioUrlForTrack(trackId);
  return null;
}

export function pdfUrlForBook(bookId: string, extra = false): string {
  return resolveUrl(`/api/media/pdf/${encodeURIComponent(bookId)}${extra ? '?extra=1' : ''}`);
}

export async function resolveBestPdfUrl(bookId: string, extra = false): Promise<{ url: string | null; isLocal: boolean }> {
  const localUrl = await getLocalPdfUrl(bookId, extra);
  if (localUrl) return { url: localUrl, isLocal: true };
  if (activeMode === 'server') return { url: pdfUrlForBook(bookId, extra), isLocal: false };
  return { url: null, isLocal: false };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
