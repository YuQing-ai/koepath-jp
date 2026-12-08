// Browser Cache Storage manager for Commute Offline MP3 Packs
import { resolveUrl } from './api';

const AUDIO_CACHE = 'koepath-commute-audio-v1';
const META_KEY = 'koepath_offline_meta';

export interface CachedAudioMeta {
  trackId: string;
  bookId: string;
  title: string;
  size: number;
  url: string;
  cachedAt: string;
}

export function isCacheAvailable(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export function listCachedAudioMeta(): CachedAudioMeta[] {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveMeta(items: CachedAudioMeta[]) {
  localStorage.setItem(META_KEY, JSON.stringify(items));
}

export async function cacheAudioTracks(
  items: { trackId: string; bookId: string; title: string; size: number; url: string }[],
  onProgress?: (done: number, total: number, currentTitle: string) => void
): Promise<{ ok: number; failed: number }> {
  if (!isCacheAvailable()) {
    throw new Error('当前浏览器环境不支持 Cache Storage（手机局域网 HTTP 环境下建议安装 HTTPS 或使用系统原生下载）。');
  }
  const cache = await caches.open(AUDIO_CACHE);
  const existing = new Map(listCachedAudioMeta().map((m) => [m.trackId, m]));
  let ok = 0;
  let failed = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onProgress?.(i, items.length, it.title);
    try {
      const fetchUrl = resolveUrl(it.url);
      const resp = await fetch(fetchUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await cache.put(it.url, resp.clone());
      existing.set(it.trackId, { ...it, cachedAt: new Date().toISOString() });
      ok++;
    } catch {
      failed++;
    }
  }
  saveMeta(Array.from(existing.values()));
  onProgress?.(items.length, items.length, '完成');
  return { ok, failed };
}

export async function removeCachedTrack(trackId: string, url: string): Promise<void> {
  if (isCacheAvailable()) {
    const cache = await caches.open(AUDIO_CACHE);
    await cache.delete(url);
  }
  saveMeta(listCachedAudioMeta().filter((m) => m.trackId !== trackId));
}

export async function clearAllCachedAudio(): Promise<void> {
  if (isCacheAvailable()) {
    await caches.delete(AUDIO_CACHE);
  }
  localStorage.removeItem(META_KEY);
}
