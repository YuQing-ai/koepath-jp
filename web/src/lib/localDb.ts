// Offline-First Local State Store (localStorage + IndexedDB recording blobs)
// Enables KoePath Mobile App (APK / PWA) to run 100% independently with NO PC or Wi-Fi!

import staticData from '../data/staticData.json';
import { getLocalTodayStr } from './format';

const STATE_KEY = 'koepath_local_state_v2';
const REC_DB_NAME = 'koepath_recordings_v2';
const REC_STORE = 'blobs';

export interface SyncPayload {
  version: number;
  exportedAt: string;
  settings: { key: string; value: string; updated_at?: string }[];
  book_state: { book_id: string; last_page: number; last_track_id: string | null; updated_at: string }[];
  pdf_bookmarks: { id: number; book_id: string; page: number; label: string; track_id: string | null; created_at: string; deleted?: boolean }[];
  track_progress: {
    track_id: string;
    book_id: string;
    status: 'todo' | 'practicing' | 'mastered';
    flagged: number;
    play_count: number;
    steps_json: string;
    score_accuracy: number;
    score_pronunciation: number;
    score_fluency: number;
    score_total: number;
    linked_page: number | null;
    loop_a: number | null;
    loop_b: number | null;
    note: string;
    updated_at: string;
  }[];
  week_progress: { week: number; completed: number; note: string; updated_at: string }[];
  kpi_progress: { kpi_id: string; completed: number; updated_at: string }[];
  daily_logs: { date: string; minutes: number; mode: string; completed_tasks_json: string; checked_in: number; note: string; updated_at: string }[];
  recordings: {
    id: string;
    kind: 'track' | 'monologue' | 'monthly';
    title: string;
    book_id: string | null;
    track_id: string | null;
    month_key: string | null;
    date: string;
    filename: string;
    mime_type: string;
    duration_sec: number;
    size_bytes: number;
    score_total: number | null;
    note: string;
    created_at: string;
    cloud_path?: string | null;
    deleted?: boolean;
  }[];
  stuck_phrases: {
    id: number;
    jp: string;
    kana: string;
    zh: string;
    better_jp: string;
    category: string;
    source: string;
    book_id: string | null;
    track_id: string | null;
    page: number | null;
    mastered: number;
    note: string;
    created_at: string;
    updated_at?: string;
    deleted?: boolean;
  }[];
  vocab_state: { vocab_id: string; status: 'new' | 'fuzzy' | 'mastered'; review_count: number; updated_at: string }[];
  custom_vocab: { id: string; jp: string; kana: string; zh: string; cat: string; pitch: string; example: string; example_zh: string; created_at: string; deleted?: boolean }[];
  interview_scripts: { key: string; title: string; target_sec: number; content: string; updated_at: string }[];
  interview_answers: { question_id: string; draft: string; practice_count: number; confidence: number; updated_at: string }[];
  tombstones?: {
    recordings?: string[];
    phrases?: number[];
    bookmarks?: number[];
    custom_vocab?: string[];
  };
}

const DEFAULT_SETTINGS_MAP: Record<string, string> = {
  textbookRoot: 'D:\\07.日语口语',
  reminderEnabled: 'true',
  reminderTime: '21:00',
  sundayReminderTime: '21:00',
  monthlyReminderEnabled: 'true',
  chimeEnabled: 'true',
  jlptBranch: 'undecided',
  theme: 'light',
  defaultSpeed: '1.0',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  dailyGoalMinutes: '60',
  port: '3210',
};

function createFreshState(): SyncPayload {
  const epoch = '2026-12-08T00:00:00.000Z';
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: Object.entries(DEFAULT_SETTINGS_MAP).map(([key, value]) => ({ key, value, updated_at: epoch })),
    book_state: [],
    pdf_bookmarks: [],
    track_progress: [],
    week_progress: [],
    kpi_progress: [],
    daily_logs: [],
    recordings: [],
    stuck_phrases: staticData.SEED_STUCK_PHRASES.map((p, i) => ({
      id: i + 1,
      jp: p.jp,
      kana: p.kana,
      zh: p.zh,
      better_jp: p.better_jp,
      category: p.category,
      source: p.source,
      book_id: null,
      track_id: null,
      page: null,
      mastered: 0,
      note: p.note,
      created_at: epoch,
      updated_at: epoch,
    })),
    vocab_state: [],
    custom_vocab: [],
    interview_scripts: staticData.DEFAULT_SCRIPTS.map((s) => ({
      key: s.key,
      title: s.title,
      target_sec: s.targetSec,
      content: s.content,
      updated_at: epoch,
    })),
    interview_answers: [],
    tombstones: { recordings: [], phrases: [], bookmarks: [], custom_vocab: [] },
  };
}

export function loadLocalState(): SyncPayload {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      const fresh = createFreshState();
      saveLocalState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as SyncPayload;
    const base = createFreshState();
    return {
      ...base,
      ...parsed,
      settings: Array.isArray(parsed.settings) && parsed.settings.length > 0 ? parsed.settings : base.settings,
      interview_scripts:
        Array.isArray(parsed.interview_scripts) && parsed.interview_scripts.length > 0
          ? parsed.interview_scripts
          : base.interview_scripts,
      tombstones: {
        recordings: parsed.tombstones?.recordings || [],
        phrases: parsed.tombstones?.phrases || [],
        bookmarks: parsed.tombstones?.bookmarks || [],
        custom_vocab: parsed.tombstones?.custom_vocab || [],
      },
    };
  } catch {
    const fresh = createFreshState();
    saveLocalState(fresh);
    return fresh;
  }
}

export function saveLocalState(state: SyncPayload): void {
  state.version = 2;
  state.exportedAt = new Date().toISOString();
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function mutateLocalState<T>(fn: (s: SyncPayload) => T): T {
  const s = loadLocalState();
  const out = fn(s);
  saveLocalState(s);
  return out;
}

export function getLocalSettingsObject(state?: SyncPayload) {
  const s = state || loadLocalState();
  const m = new Map<string, string>();
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS_MAP)) m.set(k, v);
  for (const r of s.settings || []) m.set(r.key, r.value);
  return {
    textbookRoot: m.get('textbookRoot') || 'D:\\07.日语口语',
    reminderEnabled: m.get('reminderEnabled') !== 'false',
    reminderTime: m.get('reminderTime') || '21:00',
    sundayReminderTime: m.get('sundayReminderTime') || '21:00',
    monthlyReminderEnabled: m.get('monthlyReminderEnabled') !== 'false',
    chimeEnabled: m.get('chimeEnabled') !== 'false',
    jlptBranch: (m.get('jlptBranch') || 'undecided') as 'undecided' | 'branch_a' | 'branch_b',
    theme: (m.get('theme') || 'light') as 'light' | 'dark',
    defaultSpeed: parseFloat(m.get('defaultSpeed') || '1.0'),
    geminiApiKey: m.get('geminiApiKey') || '',
    geminiModel: m.get('geminiModel') || 'gemini-2.5-flash',
    dailyGoalMinutes: parseInt(m.get('dailyGoalMinutes') || '60', 10),
    port: parseInt(m.get('port') || '3210', 10),
  };
}

export function nextNumericId(rows: { id: number }[]): number {
  const nowHint = Date.now() % 1_000_000_000;
  const max = rows.reduce((a, b) => Math.max(a, b.id || 0), 0);
  return Math.max(max + 1, nowHint);
}

// ---------- IndexedDB Recording Audio Blobs ----------
function openRecDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(REC_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(REC_STORE)) {
        db.createObjectStore(REC_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putRecordingBlob(id: string, blob: Blob): Promise<void> {
  const db = await openRecDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(REC_STORE, 'readwrite');
    tx.objectStore(REC_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getRecordingBlob(id: string): Promise<Blob | null> {
  const db = await openRecDb();
  const res = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(REC_STORE, 'readonly');
    const req = tx.objectStore(REC_STORE).get(id);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

export async function deleteRecordingBlob(id: string): Promise<void> {
  const db = await openRecDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(REC_STORE, 'readwrite');
    tx.objectStore(REC_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function base64ToBlob(dataBase64: string, mimeType = 'audio/webm'): Blob {
  const clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export function todayIsoDate(): string {
  return getLocalTodayStr();
}
