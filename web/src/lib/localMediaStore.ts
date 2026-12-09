// Persistent On-Device Textbook Media Store (IndexedDB Blobs for PDFs & MP3s)
// Allows importing local PDF + MP3 folders on phone OR pulling whole books over Wi-Fi from PC once,
// then studying 100% offline with PC turned off (supports Range-like seeking & A-B loop via blob: URLs).

import * as pdfjsLib from 'pdfjs-dist';
import staticData from '../data/staticData.json';
import type { TrackItem } from '../types';

const DB_NAME = 'koepath_textbook_media_v2';
const STORE_META = 'books_meta';
const STORE_FILES = 'files';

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

const naturalCollator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
const objectUrlCache = new Map<string, string>();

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
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {}
  return false;
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number }> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return { usedBytes: est.usage || 0, quotaBytes: est.quota || 0 };
    }
  } catch {}
  return { usedBytes: 0, quotaBytes: 0 };
}

export async function listLocalBooksMeta(): Promise<Record<string, LocalBookMeta>> {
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

export async function getLocalPdfUrl(bookId: string, extra = false): Promise<string | null> {
  const key = extra ? `pdf_extra::${bookId}` : `pdf::${bookId}`;
  const hit = objectUrlCache.get(key);
  if (hit) return hit;
  const blob = await getLocalFileBlob(key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  return url;
}

export async function getLocalAudioUrl(trackId: string): Promise<string | null> {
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

async function generatePdfCoverThumb(blob: Blob): Promise<{ coverDataUrl: string | null; numPages?: number }> {
  const tmpUrl = URL.createObjectURL(blob);
  try {
    const doc = await pdfjsLib.getDocument({ url: tmpUrl }).promise;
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
    URL.revokeObjectURL(tmpUrl);
  }
}

export async function importBookPdf(bookId: string, file: File): Promise<LocalBookMeta> {
  await requestPersistentStorage();
  await putFileBlob(`pdf::${bookId}`, file);
  const { coverDataUrl, numPages } = await generatePdfCoverThumb(file);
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
    pdfSize: file.size,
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
  await requestPersistentStorage();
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

  for (let i = 0; i < mp3s.length; i++) {
    const f = mp3s[i];
    onProgress?.(i, mp3s.length, f.name);
    const wrp = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || '').replace(/\\/g, '/');
    let rel = f.name;
    if (wrp && wrp.includes('/')) {
      const segs = wrp.split('/').filter(Boolean);
      // Drop outermost chosen folder name when selecting e.g. `初级/01.mp3` -> `01.mp3`,
      // keep Topic subfolder when selecting `B1/MarugotoIntermediate1Topic1/1_01.mp3` -> `MarugotoIntermediate1Topic1/1_01.mp3`
      rel = segs.length >= 3 ? segs.slice(-2).join('/') : segs[segs.length - 1];
      if (def?.groupMode === 'subdirs' && segs.length === 2 && /topic|lesson|review|sample|\d+/i.test(segs[0])) {
        rel = segs.join('/');
      }
    }
    const trackId = `${bookId}::${rel}`;
    await putFileBlob(`audio::${trackId}`, f);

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
      size: f.size,
      estSec: Math.max(1, Math.round((f.size * 8) / estBitrate)),
      isPart4,
      isPron,
      isStrategy,
      isRecommended,
    });
  }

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
  onProgress?.(mp3s.length, mp3s.length, '完成');
  return { imported: mp3s.length, meta };
}

// One-click pull an entire textbook (PDF + cover + all MP3s) from PC LAN server into permanent on-device IndexedDB!
export async function pullBookFromPcServer(
  bookId: string,
  serverBase: string,
  opts: { includePdf: boolean; includeAudio: boolean; groupFilter?: string },
  onProgress?: (stage: string, done: number, total: number) => void
): Promise<LocalBookMeta> {
  await requestPersistentStorage();
  const base = serverBase.replace(/\/+$/, '');
  const detailResp = await fetch(`${base}/api/books/${encodeURIComponent(bookId)}`);
  if (!detailResp.ok) throw new Error(`无法连接电脑获取教材详情 (HTTP ${detailResp.status})`);
  const detail = (await detailResp.json()) as { book: { title: string; pages: number; coverUrl: string | null; pdfExists: boolean }; tracks: TrackItem[] };

  const existing = (await getLocalBookMeta(bookId)) || {
    bookId,
    hasPdf: false,
    tracks: [],
    totalAudioBytes: 0,
    updatedAt: '',
  };

  let coverDataUrl = existing.coverDataUrl || null;
  if (detail.book.coverUrl) {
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
  if (opts.includePdf && detail.book.pdfExists) {
    onProgress?.('正在下载教材 PDF…', 0, 1);
    const pr = await fetch(`${base}/api/media/pdf/${encodeURIComponent(bookId)}`);
    if (!pr.ok) throw new Error(`下载 PDF 失败 (HTTP ${pr.status})`);
    const pb = await pr.blob();
    await putFileBlob(`pdf::${bookId}`, pb);
    hasPdf = true;
    pdfSize = pb.size;
    onProgress?.('PDF 已保存到本机', 1, 1);
  }

  const trackMap = new Map<string, TrackItem>(existing.tracks.map((t) => [t.id, t]));
  if (opts.includeAudio && detail.tracks.length > 0) {
    const targetTracks = opts.groupFilter && opts.groupFilter !== 'ALL'
      ? detail.tracks.filter((t) => t.group === opts.groupFilter)
      : detail.tracks;
    for (let i = 0; i < targetTracks.length; i++) {
      const tr = targetTracks[i];
      onProgress?.(`下载音频 ${tr.name}`, i, targetTracks.length);
      const ar = await fetch(`${base}/api/media/audio?trackId=${encodeURIComponent(tr.id)}`);
      if (!ar.ok) continue;
      const ab = await ar.blob();
      await putFileBlob(`audio::${tr.id}`, ab);
      const { progress: _drop, ...clean } = tr;
      trackMap.set(tr.id, clean);
    }
    onProgress?.('音频保存完成', targetTracks.length, targetTracks.length);
  }

  const tracks = Array.from(trackMap.values()).sort((a, b) => naturalCollator.compare(a.rel, b.rel));
  tracks.forEach((t, idx) => { t.seq = idx + 1; });
  const totalAudioBytes = tracks.reduce((a, t) => a + (t.size || 0), 0);

  const meta: LocalBookMeta = {
    bookId,
    hasPdf,
    pdfName: `${detail.book.title}.pdf`,
    pdfSize,
    pdfPages: detail.book.pages,
    coverDataUrl,
    tracks,
    totalAudioBytes,
    updatedAt: new Date().toISOString(),
  };
  await putMeta(meta);
  return meta;
}

export async function deleteLocalBook(bookId: string): Promise<void> {
  const meta = await getLocalBookMeta(bookId);
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_FILES], 'readwrite');
    const fs = tx.objectStore(STORE_FILES);
    const pdfKey = `pdf::${bookId}`;
    fs.delete(pdfKey);
    fs.delete(`pdf_extra::${bookId}`);
    if (objectUrlCache.has(pdfKey)) { URL.revokeObjectURL(objectUrlCache.get(pdfKey)!); objectUrlCache.delete(pdfKey); }
    for (const tr of meta?.tracks || []) {
      const ak = `audio::${tr.id}`;
      fs.delete(ak);
      if (objectUrlCache.has(ak)) { URL.revokeObjectURL(objectUrlCache.get(ak)!); objectUrlCache.delete(ak); }
    }
    tx.objectStore(STORE_META).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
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
