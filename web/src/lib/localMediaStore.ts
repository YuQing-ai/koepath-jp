// Persistent On-Device Textbook Media Store
// - On Capacitor Android APK: stores PDFs, MP3s, and per-book metadata in Android permanent
//   app-private storage (`Directory.Data` -> `context.getFilesDir()/koepath_media/`), which is
//   immune to WebView IndexedDB/cache eviction. Files are served back to WebView with true
//   HTTP 206 Range support by `RangeMediaWebViewClient` in MainActivity.java.
// - On Web/Desktop Browser: keeps IndexedDB blob storage for offline use.

import * as pdfjsLib from 'pdfjs-dist';
import staticData from '../data/staticData.json';
import type { TrackItem } from '../types';

const DB_NAME = 'koepath_textbook_media_v2';
const STORE_META = 'books_meta';
const STORE_FILES = 'files';

const NATIVE_ROOT = 'koepath_media';
const NATIVE_INDEX = 'koepath_media/library_index.json';
const NATIVE_DIR = 'DATA';
export const NATIVE_MEDIA_URL_PREFIX = '/_koepath_media_/';

// Exact multiple of 3 bytes so each base64 chunk encodes cleanly without padding mid-file.
const BLOB_CHUNK_BYTES = 3 * 1024 * 1024;

export interface LocalBookMeta {
  bookId: string;
  hasPdf: boolean;
  pdfName?: string;
  pdfSize?: number;
  pdfPages?: number;
  hasExtraPdf?: boolean;
  coverDataUrl?: string | null;
  tracks: TrackItem[];
  totalAudioBytes: number;
  updatedAt: string;
}

interface CapListenerHandle {
  remove: () => Promise<void>;
}

interface CapFileInfo {
  name: string;
  type: 'directory' | 'file';
  size: number;
  mtime: number;
  uri: string;
}

interface CapFilesystemPlugin {
  mkdir: (opts: { path: string; directory?: string; recursive?: boolean }) => Promise<void>;
  rmdir: (opts: { path: string; directory?: string; recursive?: boolean }) => Promise<void>;
  readdir: (opts: { path: string; directory?: string }) => Promise<{ files: CapFileInfo[] }>;
  stat: (opts: { path: string; directory?: string }) => Promise<CapFileInfo>;
  readFile: (opts: { path: string; directory?: string; encoding?: string }) => Promise<{ data: string | Blob }>;
  readFileInChunks?: (
    opts: { path: string; directory?: string; encoding?: string; chunkSize: number },
    cb: (chunk: { data: string | Blob } | null, err?: unknown) => void
  ) => Promise<string>;
  writeFile: (opts: { path: string; directory?: string; data: string; encoding?: string; recursive?: boolean }) => Promise<{ uri: string }>;
  appendFile: (opts: { path: string; directory?: string; data: string; encoding?: string }) => Promise<void>;
  deleteFile: (opts: { path: string; directory?: string }) => Promise<void>;
  rename: (opts: { from: string; to: string; directory?: string; toDirectory?: string }) => Promise<void>;
  downloadFile: (opts: {
    url: string;
    path: string;
    directory?: string;
    progress?: boolean;
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<{ path?: string; blob?: Blob }>;
  addListener?: (
    eventName: 'progress',
    cb: (ev: { url: string; bytes: number; contentLength: number }) => void
  ) => Promise<CapListenerHandle>;
}

function getNativeFs(): CapFilesystemPlugin | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { Filesystem?: CapFilesystemPlugin };
    };
  };
  if (!w.Capacitor?.isNativePlatform?.()) return null;
  return w.Capacitor.Plugins?.Filesystem || null;
}

export function isNativePermanentStorage(): boolean {
  return Boolean(getNativeFs());
}

const naturalCollator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
const objectUrlCache = new Map<string, string>();
let nativeIndexCache: Record<string, LocalBookMeta> | null = null;
const nativeStatCache = new Map<string, { size: number; mtime: number } | null>();

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function safeBookDir(bookId: string): string {
  return `${NATIVE_ROOT}/${bookId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

function safeTrackFileName(trackId: string): string {
  const rawStem = (trackId.split('::')[1] || trackId)
    .split('/')
    .pop()
    ?.replace(/\.mp3$/i, '') || 'track';
  const asciiStem = rawStem.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'audio';
  return `t_${fnv1aHex(trackId)}_${asciiStem}.mp3`;
}

function nativeBookPdfPath(bookId: string, extra = false): string {
  return `${safeBookDir(bookId)}/${extra ? 'extra.pdf' : 'book.pdf'}`;
}

function nativeTrackPath(bookId: string, trackId: string): string {
  return `${safeBookDir(bookId)}/tracks/${safeTrackFileName(trackId)}`;
}

function nativeBookMetaPath(bookId: string): string {
  return `${safeBookDir(bookId)}/meta.json`;
}

function parentDirOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx > 0 ? path.slice(0, idx) : '';
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function nativeEnsureDir(fs: CapFilesystemPlugin, path: string): Promise<void> {
  if (!path) return;
  try {
    await fs.mkdir({ path, directory: NATIVE_DIR, recursive: true });
  } catch {
    // Directory likely already exists
  }
}

async function nativeStat(fs: CapFilesystemPlugin, path: string, useCache = true): Promise<{ size: number; mtime: number } | null> {
  if (useCache && nativeStatCache.has(path)) {
    return nativeStatCache.get(path) || null;
  }
  try {
    const st = await fs.stat({ path, directory: NATIVE_DIR });
    const info = { size: Number(st.size) || 0, mtime: Number(st.mtime) || 0 };
    nativeStatCache.set(path, info);
    return info;
  } catch {
    nativeStatCache.set(path, null);
    return null;
  }
}

async function nativeWriteJsonAtomic(fs: CapFilesystemPlugin, path: string, data: unknown): Promise<void> {
  await nativeEnsureDir(fs, parentDirOf(path));
  const tmp = `${path}.tmp`;
  const text = JSON.stringify(data);
  await fs.writeFile({ path: tmp, directory: NATIVE_DIR, data: text, encoding: 'utf8', recursive: true });
  try { await fs.deleteFile({ path, directory: NATIVE_DIR }); } catch {}
  await fs.rename({ from: tmp, to: path, directory: NATIVE_DIR, toDirectory: NATIVE_DIR });
  nativeStatCache.delete(path);
}

async function nativeReadJson<T>(fs: CapFilesystemPlugin, path: string): Promise<T | null> {
  try {
    const res = await fs.readFile({ path, directory: NATIVE_DIR, encoding: 'utf8' });
    if (typeof res.data !== 'string' || !res.data.trim()) return null;
    return JSON.parse(res.data) as T;
  } catch {
    return null;
  }
}

function blobSliceToBase64(slice: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = String(reader.result || '');
      const comma = s.indexOf(',');
      resolve(comma >= 0 ? s.slice(comma + 1) : s);
    };
    reader.onerror = () => reject(reader.error || new Error('读取文件分片失败'));
    reader.readAsDataURL(slice);
  });
}

async function nativeWriteBlobChunked(fs: CapFilesystemPlugin, path: string, blob: Blob): Promise<number> {
  await nativeEnsureDir(fs, parentDirOf(path));
  const tmp = `${path}.tmp`;
  try { await fs.deleteFile({ path: tmp, directory: NATIVE_DIR }); } catch {}

  const total = blob.size;
  if (total === 0) {
    await fs.writeFile({ path: tmp, directory: NATIVE_DIR, data: '', recursive: true });
  } else {
    let offset = 0;
    let first = true;
    while (offset < total) {
      const end = Math.min(total, offset + BLOB_CHUNK_BYTES);
      const b64 = await blobSliceToBase64(blob.slice(offset, end));
      if (first) {
        await fs.writeFile({ path: tmp, directory: NATIVE_DIR, data: b64, recursive: true });
        first = false;
      } else {
        await fs.appendFile({ path: tmp, directory: NATIVE_DIR, data: b64 });
      }
      offset = end;
    }
  }

  nativeStatCache.delete(tmp);
  const st = await nativeStat(fs, tmp, false);
  if (!st || (total > 0 && st.size <= 0)) {
    try { await fs.deleteFile({ path: tmp, directory: NATIVE_DIR }); } catch {}
    throw new Error('写入手机本地存储后校验失败');
  }
  try { await fs.deleteFile({ path, directory: NATIVE_DIR }); } catch {}
  await fs.rename({ from: tmp, to: path, directory: NATIVE_DIR, toDirectory: NATIVE_DIR });
  nativeStatCache.set(path, st);
  return st.size;
}

async function nativeDownloadToDisk(
  fs: CapFilesystemPlugin,
  url: string,
  path: string,
  onProgress?: (bytes: number, total: number) => void
): Promise<number> {
  // LegacyFilesystemImplementation.kt does NOT create parent directories!
  await nativeEnsureDir(fs, parentDirOf(path));
  const tmp = `${path}.part`;
  try { await fs.deleteFile({ path: tmp, directory: NATIVE_DIR }); } catch {}

  let listener: CapListenerHandle | null = null;
  try {
    if (onProgress && fs.addListener) {
      listener = await fs.addListener('progress', (ev) => {
        if (ev && ev.url === url) {
          onProgress(Number(ev.bytes) || 0, Number(ev.contentLength) || 0);
        }
      });
    }
    await fs.downloadFile({
      url,
      path: tmp,
      directory: NATIVE_DIR,
      progress: Boolean(onProgress && fs.addListener),
      connectTimeout: 15000,
      readTimeout: 120000,
    });
    nativeStatCache.delete(tmp);
    const st = await nativeStat(fs, tmp, false);
    if (!st || st.size <= 0) {
      throw new Error('下载的文件为空');
    }
    try { await fs.deleteFile({ path, directory: NATIVE_DIR }); } catch {}
    await fs.rename({ from: tmp, to: path, directory: NATIVE_DIR, toDirectory: NATIVE_DIR });
    nativeStatCache.set(path, st);
    return st.size;
  } catch (err) {
    try { await fs.deleteFile({ path: tmp, directory: NATIVE_DIR }); } catch {}
    // Fallback once via fetch + chunked write
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (blob.size <= 0) throw new Error('下载的文件为空');
      return await nativeWriteBlobChunked(fs, path, blob);
    } catch {
      throw err;
    }
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}

async function nativeLoadAllMeta(fs: CapFilesystemPlugin): Promise<Record<string, LocalBookMeta>> {
  if (nativeIndexCache) return { ...nativeIndexCache };

  const idx = await nativeReadJson<Record<string, LocalBookMeta>>(fs, NATIVE_INDEX);
  if (idx && typeof idx === 'object' && Object.keys(idx).length > 0) {
    nativeIndexCache = idx;
    return { ...idx };
  }

  // Self-heal: scan koepath_media/*/meta.json to rebuild library_index.json if missing or empty
  const rebuilt: Record<string, LocalBookMeta> = {};
  try {
    const dir = await fs.readdir({ path: NATIVE_ROOT, directory: NATIVE_DIR });
    for (const entry of dir.files || []) {
      if (entry.type !== 'directory') continue;
      const meta = await nativeReadJson<LocalBookMeta>(fs, `${NATIVE_ROOT}/${entry.name}/meta.json`);
      if (meta && meta.bookId) {
        rebuilt[meta.bookId] = meta;
      }
    }
    if (Object.keys(rebuilt).length > 0) {
      await nativeWriteJsonAtomic(fs, NATIVE_INDEX, rebuilt);
    }
  } catch {
    // Root dir doesn't exist yet on fresh install
  }
  nativeIndexCache = rebuilt;
  return { ...rebuilt };
}

// ---------- Web/Desktop IndexedDB Backend ----------
function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'bookId' });
      if (!db.objectStoreNames.contains(STORE_FILES)) db.createObjectStore(STORE_FILES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (getNativeFs()) return true;
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {}
  return false;
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number; isNative?: boolean }> {
  const fs = getNativeFs();
  if (fs) {
    try {
      const all = await nativeLoadAllMeta(fs);
      const usedBytes = Object.values(all).reduce((a, m) => a + (m.pdfSize || 0) + (m.totalAudioBytes || 0), 0);
      return { usedBytes, quotaBytes: 0, isNative: true };
    } catch {
      return { usedBytes: 0, quotaBytes: 0, isNative: true };
    }
  }
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return { usedBytes: est.usage || 0, quotaBytes: est.quota || 0, isNative: false };
    }
  } catch {}
  return { usedBytes: 0, quotaBytes: 0, isNative: false };
}

export async function listLocalBooksMeta(): Promise<Record<string, LocalBookMeta>> {
  const fs = getNativeFs();
  if (fs) {
    return nativeLoadAllMeta(fs);
  }
  const db = await openMediaDb();
  const rows = await new Promise<LocalBookMeta[]>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).getAll();
    req.onsuccess = () => resolve((req.result as LocalBookMeta[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  const map: Record<string, LocalBookMeta> = {};
  for (const r of rows) map[r.bookId] = r;
  return map;
}

export async function getLocalBookMeta(bookId: string): Promise<LocalBookMeta | null> {
  const fs = getNativeFs();
  if (fs) {
    const all = await nativeLoadAllMeta(fs);
    if (all[bookId]) return all[bookId];
    const direct = await nativeReadJson<LocalBookMeta>(fs, nativeBookMetaPath(bookId));
    if (direct?.bookId) {
      all[bookId] = direct;
      nativeIndexCache = all;
      await nativeWriteJsonAtomic(fs, NATIVE_INDEX, all).catch(() => {});
      return direct;
    }
    return null;
  }
  const db = await openMediaDb();
  const res = await new Promise<LocalBookMeta | null>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(bookId);
    req.onsuccess = () => resolve((req.result as LocalBookMeta) || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

async function putMeta(meta: LocalBookMeta): Promise<void> {
  const fs = getNativeFs();
  if (fs) {
    await nativeWriteJsonAtomic(fs, nativeBookMetaPath(meta.bookId), meta);
    const all = await nativeLoadAllMeta(fs);
    all[meta.bookId] = meta;
    nativeIndexCache = { ...all };
    await nativeWriteJsonAtomic(fs, NATIVE_INDEX, all);
    return;
  }
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function putFileBlob(key: string, blob: Blob): Promise<void> {
  const old = objectUrlCache.get(key);
  if (old) {
    URL.revokeObjectURL(old);
    objectUrlCache.delete(key);
  }
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getLocalFileBlob(key: string): Promise<Blob | null> {
  const db = await openMediaDb();
  const res = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).get(key);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

async function hasIdbFile(key: string): Promise<boolean> {
  try {
    const db = await openMediaDb();
    const ok = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).getKey(key);
      req.onsuccess = () => resolve(req.result !== undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return ok;
  } catch {
    return false;
  }
}

async function hasLocalPdfFile(bookId: string, extra = false): Promise<boolean> {
  const fs = getNativeFs();
  if (fs) {
    const st = await nativeStat(fs, nativeBookPdfPath(bookId, extra), false);
    return Boolean(st && st.size > 0);
  }
  return hasIdbFile(extra ? `pdf_extra::${bookId}` : `pdf::${bookId}`);
}

async function hasLocalAudioFile(trackId: string): Promise<boolean> {
  const fs = getNativeFs();
  if (fs) {
    const bookId = trackId.split('::')[0] || '';
    const st = await nativeStat(fs, nativeTrackPath(bookId, trackId), false);
    return Boolean(st && st.size > 0);
  }
  return hasIdbFile(`audio::${trackId}`);
}

export async function getLocalPdfUrl(bookId: string, extra = false): Promise<string | null> {
  const fs = getNativeFs();
  if (fs) {
    const path = nativeBookPdfPath(bookId, extra);
    const st = await nativeStat(fs, path, true);
    if (!st || st.size <= 0) return null;
    const rel = `${safeBookDir(bookId).slice(NATIVE_ROOT.length + 1)}/${extra ? 'extra.pdf' : 'book.pdf'}`;
    return `${NATIVE_MEDIA_URL_PREFIX}${rel}?v=${st.mtime || 1}`;
  }
  const key = extra ? `pdf_extra::${bookId}` : `pdf::${bookId}`;
  const hit = objectUrlCache.get(key);
  if (hit) return hit;
  const blob = await getLocalFileBlob(key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  return url;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Direct native PDF byte reader (bypasses WebView shouldInterceptRequest/fetch completely as a fallback)
export async function readLocalPdfBytes(bookId: string, extra = false): Promise<Uint8Array | null> {
  const fs = getNativeFs();
  if (!fs) {
    const key = extra ? `pdf_extra::${bookId}` : `pdf::${bookId}`;
    const blob = await getLocalFileBlob(key);
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  }

  const path = nativeBookPdfPath(bookId, extra);
  const st = await nativeStat(fs, path, false);
  if (!st || st.size <= 0) return null;

  if (fs.readFileInChunks) {
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      fs.readFileInChunks!(
        { path, directory: NATIVE_DIR, chunkSize: BLOB_CHUNK_BYTES },
        (chunk, err) => {
          if (settled) return;
          if (err) {
            settled = true;
            reject(err);
            return;
          }
          if (!chunk || chunk.data === '' || (typeof chunk.data === 'string' && chunk.data.length === 0)) {
            settled = true;
            resolve();
            return;
          }
          if (typeof chunk.data === 'string') {
            const bytes = base64ToUint8Array(chunk.data);
            if (bytes.byteLength > 0) {
              chunks.push(bytes);
              totalLen += bytes.byteLength;
            }
          }
        }
      ).catch((e) => {
        if (!settled) {
          settled = true;
          reject(e);
        }
      });
    });

    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }

  const res = await fs.readFile({ path, directory: NATIVE_DIR });
  if (typeof res.data === 'string') return base64ToUint8Array(res.data);
  if (res.data instanceof Blob) return new Uint8Array(await res.data.arrayBuffer());
  return null;
}

export async function getLocalAudioUrl(trackId: string): Promise<string | null> {
  const fs = getNativeFs();
  if (fs) {
    const bookId = trackId.split('::')[0] || '';
    const path = nativeTrackPath(bookId, trackId);
    const st = await nativeStat(fs, path, true);
    if (!st || st.size <= 0) return null;
    const bookFolder = safeBookDir(bookId).slice(NATIVE_ROOT.length + 1);
    return `${NATIVE_MEDIA_URL_PREFIX}${bookFolder}/tracks/${safeTrackFileName(trackId)}`;
  }
  const key = `audio::${trackId}`;
  const hit = objectUrlCache.get(key);
  if (hit) return hit;
  const blob = await getLocalFileBlob(key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  return url;
}

function prettifyMarugotoSubdir(name: string): string {
  if (/^\d+$/.test(name)) return `Lesson ${name.padStart(2, '0')}`;
  const mLesson = name.match(/Lesson\s*(\d+)/i);
  if (mLesson) return `Lesson ${mLesson[1].padStart(2, '0')}`;
  const mTopic = name.match(/Topic\s*(\d+)/i);
  if (mTopic) return `Topic ${mTopic[1]}`;
  if (/Review/i.test(name)) return 'Review 复习';
  if (/Sample\s*test/i.test(name)) return '卷末样题 Sample Test';
  return name;
}

function computeTrackGroup(bookId: string, rel: string): string {
  const def = staticData.BOOKS.find((b) => b.id === bookId);
  const gm = def?.groupMode || 'none';
  const parts = rel.split('/');
  const base = parts[parts.length - 1];
  const stem = base.replace(/\.mp3$/i, '');

  if (gm === 'subdirs' && parts.length > 1) return prettifyMarugotoSubdir(parts[parts.length - 2]);
  if (gm === 'shadow1') {
    const n = parseInt(stem, 10) || 1;
    const wk = Math.min(8, Math.ceil(n / 10));
    return `W${wk} · 音轨 ${String((wk - 1) * 10 + 1).padStart(2, '0')}–${String(wk * 10).padStart(2, '0')}`;
  }
  if (gm === 'shadow2') {
    const n = parseInt(stem, 10) || 1;
    if (n <= 17) return 'Section I · 功能短对话 (01–17)';
    if (n <= 22) return 'Unit 1–2 · W12 (18–22)';
    if (n <= 28) return 'Unit 3–4 · W13 (23–28)';
    if (n <= 34) return 'Unit 5–6 · W14 (29–34)';
    if (n <= 40) return 'Unit 7–8 · W15 (35–40)';
    if (n <= 46) return 'Unit 9–10 · W16 (41–46)';
    return 'Unit 11–12 · 演讲与质疑 (47–54)';
  }
  if (gm === 'dekiru3') {
    if (/^A/i.test(stem)) return 'CD-A · 第 1–10 课 (Phase 2)';
    if (/^B/i.test(stem)) return 'CD-B · 第 11–20 课 (Phase 3)';
  }
  if (gm === 'disc') {
    const m = base.match(/^\d+\s+([A-Z])\s+/);
    if (m) return `CD-${m[1]}`;
  }
  return '全部音轨';
}

async function generatePdfCoverThumbFromSource(
  source: string | Blob,
  useRange = false
): Promise<{ coverDataUrl: string | null; numPages?: number }> {
  const isBlob = source instanceof Blob;
  const url = isBlob ? URL.createObjectURL(source) : source;
  try {
    const doc = await pdfjsLib.getDocument(
      useRange
        ? {
            url,
            rangeChunkSize: 65536 * 4,
            disableAutoFetch: true,
            disableStream: true,
            disableRange: false,
            cMapPacked: true,
          }
        : { url, cMapPacked: true }
    ).promise;
    const page = await doc.getPage(1);
    const vp0 = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, 280 / Math.max(1, vp0.width));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    let coverDataUrl: string | null = null;
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }
    const numPages = doc.numPages;
    await doc.destroy();
    return { coverDataUrl, numPages };
  } catch {
    return { coverDataUrl: null };
  } finally {
    if (isBlob) URL.revokeObjectURL(url);
  }
}

export async function importBookPdf(bookId: string, file: File): Promise<LocalBookMeta> {
  const fs = getNativeFs();
  let coverDataUrl: string | null = null;
  let numPages: number | undefined;
  let pdfSize = file.size;

  if (fs) {
    pdfSize = await nativeWriteBlobChunked(fs, nativeBookPdfPath(bookId, false), file);
    const bookFolder = safeBookDir(bookId).slice(NATIVE_ROOT.length + 1);
    const servedUrl = `${NATIVE_MEDIA_URL_PREFIX}${bookFolder}/book.pdf?v=${Date.now()}`;
    const thumb = await generatePdfCoverThumbFromSource(servedUrl, true);
    coverDataUrl = thumb.coverDataUrl;
    numPages = thumb.numPages;
  } else {
    await requestPersistentStorage();
    await putFileBlob(`pdf::${bookId}`, file);
    const thumb = await generatePdfCoverThumbFromSource(file, false);
    coverDataUrl = thumb.coverDataUrl;
    numPages = thumb.numPages;
  }

  const existing = (await getLocalBookMeta(bookId)) || {
    bookId,
    hasPdf: false,
    tracks: [],
    totalAudioBytes: 0,
    updatedAt: '',
  };
  const next: LocalBookMeta = {
    ...existing,
    hasPdf: true,
    pdfName: file.name,
    pdfSize,
    pdfPages: numPages || existing.pdfPages,
    coverDataUrl: coverDataUrl || existing.coverDataUrl || null,
    updatedAt: new Date().toISOString(),
  };
  await putMeta(next);
  return next;
}

export async function importBookAudioFiles(
  bookId: string,
  fileList: FileList | File[],
  onProgress?: (done: number, total: number, name: string) => void
): Promise<{ imported: number; meta: LocalBookMeta }> {
  const fs = getNativeFs();
  if (!fs) await requestPersistentStorage();

  const def = staticData.BOOKS.find((b) => b.id === bookId);
  const mp3s = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.mp3'));
  mp3s.sort((a, b) => {
    const ra = (a as File & { webkitRelativePath?: string }).webkitRelativePath || a.name;
    const rb = (b as File & { webkitRelativePath?: string }).webkitRelativePath || b.name;
    return naturalCollator.compare(ra, rb);
  });

  const existing = (await getLocalBookMeta(bookId)) || {
    bookId,
    hasPdf: false,
    tracks: [],
    totalAudioBytes: 0,
    updatedAt: '',
  };
  const trackMap = new Map<string, TrackItem>(existing.tracks.map((t) => [t.id, t]));

  const buildAndFlushMeta = async (): Promise<LocalBookMeta> => {
    const tracks = Array.from(trackMap.values()).sort((a, b) => naturalCollator.compare(a.rel, b.rel));
    tracks.forEach((t, idx) => { t.seq = idx + 1; });
    const totalAudioBytes = tracks.reduce((a, t) => a + (t.size || 0), 0);
    const meta: LocalBookMeta = {
      ...existing,
      tracks,
      totalAudioBytes,
      updatedAt: new Date().toISOString(),
    };
    await putMeta(meta);
    return meta;
  };

  for (let i = 0; i < mp3s.length; i++) {
    const f = mp3s[i];
    onProgress?.(i, mp3s.length, f.name);
    const wrp = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || '').replace(/\\/g, '/');
    let rel = f.name;
    if (wrp && wrp.includes('/')) {
      const segs = wrp.split('/').filter(Boolean);
      rel = segs.length >= 3 ? segs.slice(-2).join('/') : segs[segs.length - 1];
      if (def?.groupMode === 'subdirs' && segs.length === 2 && /topic|lesson|review|sample|\d+/i.test(segs[0])) {
        rel = segs.join('/');
      }
    }
    const trackId = `${bookId}::${rel}`;
    let savedSize = f.size;
    if (fs) {
      savedSize = await nativeWriteBlobChunked(fs, nativeTrackPath(bookId, trackId), f);
    } else {
      await putFileBlob(`audio::${trackId}`, f);
    }

    const group = computeTrackGroup(bookId, rel);
    const title = f.name.replace(/\.mp3$/i, '');
    const isPart4 = Boolean(def?.skipPart4 && /(?:^|[_-])Pt4(?:[_.-]|$)/i.test(f.name));
    const isPron = /hatuon|hatsuon|発音|accent|intonation/i.test(f.name);
    const isStrategy = /strategy|ストラテジー/i.test(f.name);
    const isRecommended = def?.recommendedGroups ? def.recommendedGroups.includes(group) : !isPart4;
    const numMatch = f.name.match(/^(\d+)/);
    const estBitrate = def?.seriesCode === 'shadowing' ? 192000 : 128000;

    trackMap.set(trackId, {
      id: trackId,
      bookId,
      seq: 0,
      trackNum: numMatch ? parseInt(numMatch[1], 10) : i + 1,
      name: f.name,
      title,
      rel,
      group,
      size: savedSize,
      estSec: Math.max(1, Math.round((savedSize * 8) / estBitrate)),
      isPart4,
      isPron,
      isStrategy,
      isRecommended,
    });

    if ((i + 1) % 5 === 0) {
      await buildAndFlushMeta();
    }
  }

  const meta = await buildAndFlushMeta();
  onProgress?.(mp3s.length, mp3s.length, '完成');
  return { imported: mp3s.length, meta };
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

async function acquireWakeLock(): Promise<WakeLockSentinelLike | null> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (nav.wakeLock?.request) {
      return await nav.wakeLock.request('screen');
    }
  } catch {}
  return null;
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// One-click pull an entire textbook (PDF + cover + all MP3s) from PC LAN server into permanent on-device storage
// Supports incremental checkpointing, Screen WakeLock, retries, and resume on interruption.
export async function pullBookFromPcServer(
  bookId: string,
  serverBase: string,
  opts: { includePdf: boolean; includeAudio: boolean; groupFilter?: string },
  onProgress?: (stage: string, done: number, total: number) => void
): Promise<LocalBookMeta> {
  const fs = getNativeFs();
  if (!fs) await requestPersistentStorage();

  const wakeLock = await acquireWakeLock();
  try {
    const base = serverBase.replace(/\/+$/, '');
    const detailResp = await fetch(`${base}/api/books/${encodeURIComponent(bookId)}`);
    if (!detailResp.ok) throw new Error(`无法连接电脑获取教材详情 (HTTP ${detailResp.status})`);
    const detail = (await detailResp.json()) as {
      book: { title: string; pages: number; coverUrl: string | null; pdfExists: boolean };
      tracks: TrackItem[];
    };

    const existing = (await getLocalBookMeta(bookId)) || {
      bookId,
      hasPdf: false,
      tracks: [],
      totalAudioBytes: 0,
      updatedAt: '',
    };

    let coverDataUrl = existing.coverDataUrl || null;
    if (!coverDataUrl && detail.book.coverUrl) {
      try {
        const cr = await fetch(`${base}${detail.book.coverUrl}`);
        if (cr.ok) {
          const cb = await cr.blob();
          coverDataUrl = await new Promise<string>((res) => {
            const fr = new FileReader();
            fr.onloadend = () => res(String(fr.result || ''));
            fr.readAsDataURL(cb);
          });
        }
      } catch {}
    }

    let hasPdf = existing.hasPdf;
    let pdfSize = existing.pdfSize;
    const trackMap = new Map<string, TrackItem>(existing.tracks.map((t) => [t.id, t]));

    const flushMeta = async (): Promise<LocalBookMeta> => {
      const tracks = Array.from(trackMap.values()).sort((a, b) => naturalCollator.compare(a.rel, b.rel));
      tracks.forEach((t, idx) => { t.seq = idx + 1; });
      const totalAudioBytes = tracks.reduce((a, t) => a + (t.size || 0), 0);
      const meta: LocalBookMeta = {
        bookId,
        hasPdf,
        pdfName: `${detail.book.title}.pdf`,
        pdfSize,
        pdfPages: detail.book.pages || existing.pdfPages,
        coverDataUrl,
        tracks,
        totalAudioBytes,
        updatedAt: new Date().toISOString(),
      };
      await putMeta(meta);
      return meta;
    };

    // 1. PDF download (skip when doing whole-book resume if PDF already verified on disk)
    if (opts.includePdf && !detail.book.pdfExists) {
      throw new Error(`电脑端暂未找到《${detail.book.title}》的 PDF 文件，请重启电脑端 KoePath 或点「刷新索引」后再试`);
    }
    if (opts.includePdf && detail.book.pdfExists) {
      const pdfAlreadySaved = opts.includeAudio && existing.hasPdf && (await hasLocalPdfFile(bookId, false));
      if (pdfAlreadySaved) {
        onProgress?.('PDF 已在本地，跳过重复下载', 1, 1);
      } else {
        const pdfUrl = `${base}/api/media/pdf/${encodeURIComponent(bookId)}`;
        onProgress?.('正在下载教材 PDF…', 0, 1);
        if (fs) {
          pdfSize = await nativeDownloadToDisk(fs, pdfUrl, nativeBookPdfPath(bookId, false), (bytes, total) => {
            const pct = total > 0 ? `${Math.min(99, Math.round((bytes / total) * 100))}%` : '';
            const sizeTxt = total > 0 ? `${formatMb(bytes)} / ${formatMb(total)}` : formatMb(bytes);
            onProgress?.(`正在下载 PDF ${pct} (${sizeTxt})`, 0, 1);
          });
        } else {
          const pr = await fetch(pdfUrl);
          if (!pr.ok) throw new Error(`下载 PDF 失败 (HTTP ${pr.status})`);
          const pb = await pr.blob();
          await putFileBlob(`pdf::${bookId}`, pb);
          pdfSize = pb.size;
        }
        hasPdf = true;
        await flushMeta();
        onProgress?.('PDF 已永久保存到本机', 1, 1);
      }
    }

    // 2. Audio tracks download with resume-skip, retry, and incremental checkpoint every 5 new tracks
    let failedCount = 0;
    let newlySaved = 0;
    const targetTracks =
      opts.includeAudio && detail.tracks.length > 0
        ? opts.groupFilter && opts.groupFilter !== 'ALL'
          ? detail.tracks.filter((t) => t.group === opts.groupFilter)
          : detail.tracks
        : [];

    if (opts.includeAudio && targetTracks.length > 0) {
      for (let i = 0; i < targetTracks.length; i++) {
        const tr = targetTracks[i];
        const alreadyHave = trackMap.has(tr.id) && (await hasLocalAudioFile(tr.id));
        if (alreadyHave) {
          onProgress?.(`已存在跳过 ${tr.name}`, i + 1, targetTracks.length);
          continue;
        }

        const audioUrl = `${base}/api/media/audio?trackId=${encodeURIComponent(tr.id)}`;
        onProgress?.(`下载音频 ${tr.name}`, i, targetTracks.length);

        let savedOk = false;
        let savedSize = tr.size;
        for (let attempt = 1; attempt <= 2 && !savedOk; attempt++) {
          try {
            if (fs) {
              savedSize = await nativeDownloadToDisk(fs, audioUrl, nativeTrackPath(bookId, tr.id));
            } else {
              const ar = await fetch(audioUrl);
              if (!ar.ok) throw new Error(`HTTP ${ar.status}`);
              const ab = await ar.blob();
              if (ab.size <= 0) throw new Error('音频文件为空');
              await putFileBlob(`audio::${tr.id}`, ab);
              savedSize = ab.size;
            }
            savedOk = true;
          } catch {
            if (attempt < 2) await delayMs(500);
          }
        }

        if (!savedOk) {
          failedCount++;
          continue;
        }

        const { progress: _drop, ...clean } = tr;
        trackMap.set(tr.id, { ...clean, size: savedSize || clean.size });
        newlySaved++;
        if (newlySaved % 5 === 0) {
          await flushMeta();
        }
      }
      onProgress?.('音频保存完成', targetTracks.length, targetTracks.length);
    }

    const finalMeta = await flushMeta();
    if (failedCount > 0) {
      throw new Error(
        `已永久保存 ${targetTracks.length - failedCount}/${targetTracks.length} 轨，有 ${failedCount} 轨因网络波动未完成。再次点击拉取会自动断点续传补齐！`
      );
    }
    return finalMeta;
  } finally {
    await wakeLock?.release().catch(() => {});
  }
}

export async function deleteLocalBook(bookId: string): Promise<void> {
  const fs = getNativeFs();
  if (fs) {
    try {
      await fs.rmdir({ path: safeBookDir(bookId), directory: NATIVE_DIR, recursive: true });
    } catch {}
    const all = await nativeLoadAllMeta(fs);
    delete all[bookId];
    nativeIndexCache = { ...all };
    await nativeWriteJsonAtomic(fs, NATIVE_INDEX, all).catch(() => {});
    nativeStatCache.clear();
  }

  // Also clean any legacy IndexedDB entry
  try {
    const db = await openMediaDb();
    const meta = await new Promise<LocalBookMeta | null>((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(bookId);
      req.onsuccess = () => resolve((req.result as LocalBookMeta) || null);
      req.onerror = () => resolve(null);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_FILES], 'readwrite');
      const fsStore = tx.objectStore(STORE_FILES);
      const pdfKey = `pdf::${bookId}`;
      fsStore.delete(pdfKey);
      fsStore.delete(`pdf_extra::${bookId}`);
      if (objectUrlCache.has(pdfKey)) {
        URL.revokeObjectURL(objectUrlCache.get(pdfKey)!);
        objectUrlCache.delete(pdfKey);
      }
      for (const tr of meta?.tracks || []) {
        const ak = `audio::${tr.id}`;
        fsStore.delete(ak);
        if (objectUrlCache.has(ak)) {
          URL.revokeObjectURL(objectUrlCache.get(ak)!);
          objectUrlCache.delete(ak);
        }
      }
      tx.objectStore(STORE_META).delete(bookId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {}
}

export async function searchLocalTracks(query: string, limit = 60): Promise<TrackItem[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const all = await listLocalBooksMeta();
  const out: TrackItem[] = [];
  for (const meta of Object.values(all)) {
    const def = staticData.BOOKS.find((b) => b.id === meta.bookId);
    for (const tr of meta.tracks) {
      if (tr.title.toLowerCase().includes(q) || tr.name.toLowerCase().includes(q) || tr.group.toLowerCase().includes(q)) {
        out.push({ ...tr, bookTitle: def?.title || tr.bookId, bookTier: def?.tier || '' });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}
