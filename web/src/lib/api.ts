// API client supporting same-origin (Desktop/Browser/PWA) AND custom PC LAN URL (Capacitor native Android APK)

const SERVER_KEY = 'koepath_server_url';

export function isCapacitorNative(): boolean {
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.Capacitor?.isNativePlatform) return w.Capacitor.isNativePlatform();
  return window.location.protocol === 'capacitor:' || window.location.hostname === 'localhost' && window.location.port === '' && /android/i.test(navigator.userAgent);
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
}

export function resolveUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getServerBase();
  return base ? `${base}${path}` : path;
}

export async function apiFetch<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const url = resolveUrl(path);
  const headers: Record<string, string> = {
    ...(init?.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string>) || {}),
  };
  const resp = await fetch(url, { ...init, headers });
  if (!resp.ok) {
    let msg = `HTTP ${resp.status}`;
    try {
      const err = await resp.json();
      if (err?.error) msg = err.error;
    } catch {}
    throw new Error(msg);
  }
  return resp.json() as Promise<T>;
}

export function audioUrlForTrack(trackId: string): string {
  return resolveUrl(`/api/media/audio?trackId=${encodeURIComponent(trackId)}`);
}

export function pdfUrlForBook(bookId: string, extra = false): string {
  return resolveUrl(`/api/media/pdf/${encodeURIComponent(bookId)}${extra ? '?extra=1' : ''}`);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
