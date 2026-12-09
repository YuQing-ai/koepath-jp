// Universal Email Auth & Per-Record LWW Two-Way Cloud Sync Engine (Supabase)
// Works with ANY email provider (QQ / 163 / Gmail / Outlook / iCloud / Work email).
// Syncs both structured progress AND optional private voice recordings (Supabase Storage RLS).

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  getRecordingBlob,
  loadLocalState,
  putRecordingBlob,
  saveLocalState,
  type SyncPayload,
} from './localDb';

const SB_URL_KEY = 'koepath_supabase_url';
const SB_ANON_KEY = 'koepath_supabase_anon_key';
const SYNC_REC_OPT_KEY = 'koepath_sync_recordings';
const SYNC_LAST_KEY = 'koepath_last_sync_at';

const LOCAL_ONLY_SETTINGS = new Set(['textbookRoot', 'port', 'geminiApiKey', '_seeded_phrases']);

let cachedClient: SupabaseClient | null = null;
let cachedSig = '';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'local' | 'env' | 'none';
}

export function getSupabaseConfig(): SupabaseConfig {
  const localUrl = (localStorage.getItem(SB_URL_KEY) || '').trim().replace(/\/+$/, '');
  const localKey = (localStorage.getItem(SB_ANON_KEY) || '').trim();
  if (localUrl && localKey) {
    return { url: localUrl, anonKey: localKey, source: 'local' };
  }
  const envUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const envKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }
  return { url: '', anonKey: '', source: 'none' };
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  const u = url.trim().replace(/\/+$/, '');
  const k = anonKey.trim();
  if (!u || !k) {
    localStorage.removeItem(SB_URL_KEY);
    localStorage.removeItem(SB_ANON_KEY);
  } else {
    localStorage.setItem(SB_URL_KEY, u);
    localStorage.setItem(SB_ANON_KEY, k);
  }
  cachedClient = null;
  cachedSig = '';
}

// Allow instant one-scan QR onboarding: ?sb_url=...&sb_key=...
export function ingestSupabaseConfigFromUrl(): boolean {
  try {
    const url = new URL(window.location.href);
    const sbUrl = url.searchParams.get('sb_url');
    const sbKey = url.searchParams.get('sb_key');
    if (sbUrl && sbKey && /^https:\/\/.+\.supabase\.(co|in|net)/i.test(sbUrl)) {
      saveSupabaseConfig(sbUrl, sbKey);
      url.searchParams.delete('sb_url');
      url.searchParams.delete('sb_key');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      return true;
    }
  } catch {}
  return false;
}

export function getSyncRecordingsEnabled(): boolean {
  return localStorage.getItem(SYNC_REC_OPT_KEY) !== 'false';
}

export function setSyncRecordingsEnabled(v: boolean): void {
  localStorage.setItem(SYNC_REC_OPT_KEY, v ? 'true' : 'false');
}

export function getLastSyncAt(): string | null {
  return localStorage.getItem(SYNC_LAST_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) return null;
  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedSig === sig) return cachedClient;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'koepath-supabase-auth',
    },
  });
  cachedSig = sig;
  return cachedClient;
}

// ---------- Per-Record Last-Write-Wins (LWW) Smart Merge ----------
function tsOf(row: { updated_at?: string; created_at?: string } | null | undefined): number {
  if (!row) return 0;
  const s = row.updated_at || row.created_at || '';
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

function mergeByKey<T extends { updated_at?: string; created_at?: string }>(
  localRows: T[] = [],
  remoteRows: T[] = [],
  keyFn: (r: T) => string,
  customCombine?: (l: T, r: T) => T
): T[] {
  const map = new Map<string, T>();
  for (const r of remoteRows) map.set(keyFn(r), r);
  for (const l of localRows) {
    const k = keyFn(l);
    const r = map.get(k);
    if (!r) map.set(k, l);
    else if (customCombine) map.set(k, customCombine(l, r));
    else map.set(k, tsOf(l) >= tsOf(r) ? l : r);
  }
  return Array.from(map.values());
}

export function mergeSyncPayloads(local: SyncPayload, remote: Partial<SyncPayload> | null | undefined): SyncPayload {
  if (!remote || typeof remote !== 'object') return local;

  const tomb = {
    recordings: Array.from(new Set([...(local.tombstones?.recordings || []), ...(remote.tombstones?.recordings || [])])),
    phrases: Array.from(new Set([...(local.tombstones?.phrases || []), ...(remote.tombstones?.phrases || [])])),
    bookmarks: Array.from(new Set([...(local.tombstones?.bookmarks || []), ...(remote.tombstones?.bookmarks || [])])),
    custom_vocab: Array.from(new Set([...(local.tombstones?.custom_vocab || []), ...(remote.tombstones?.custom_vocab || [])])),
  };
  const delRec = new Set(tomb.recordings);
  const delPhr = new Set(tomb.phrases);
  const delBm = new Set(tomb.bookmarks);
  const delCv = new Set(tomb.custom_vocab);

  // Settings: keep local device-only keys untouched; merge syncable prefs by timestamp
  const remoteSyncableSettings = (remote.settings || []).filter((s) => !LOCAL_ONLY_SETTINGS.has(s.key));
  const mergedSettings = mergeByKey(local.settings || [], remoteSyncableSettings, (s) => s.key, (l, r) => {
    if (LOCAL_ONLY_SETTINGS.has(l.key)) return l;
    return tsOf(l) >= tsOf(r) ? l : r;
  });

  // Daily logs: union completed tasks & pick newer metadata + never drop study minutes
  const mergedDaily = mergeByKey(local.daily_logs || [], remote.daily_logs || [], (d) => d.date, (l, r) => {
    const newer = tsOf(l) >= tsOf(r) ? l : r;
    const lt: string[] = (() => { try { return JSON.parse(l.completed_tasks_json || '[]'); } catch { return []; } })();
    const rt: string[] = (() => { try { return JSON.parse(r.completed_tasks_json || '[]'); } catch { return []; } })();
    const unionTasks = Array.from(new Set([...lt, ...rt]));
    return {
      ...newer,
      minutes: Math.max(l.minutes || 0, r.minutes || 0),
      checked_in: newer.checked_in || (l.checked_in && r.checked_in ? 1 : 0),
      completed_tasks_json: tsOf(l) === tsOf(r) ? JSON.stringify(unionTasks) : newer.completed_tasks_json,
      note: newer.note || (tsOf(l) >= tsOf(r) ? r.note : l.note) || '',
    };
  });

  // Track progress: latest timestamp wins, keep max play_count
  const mergedTracks = mergeByKey(local.track_progress || [], remote.track_progress || [], (t) => t.track_id, (l, r) => {
    const newer = tsOf(l) >= tsOf(r) ? l : r;
    return { ...newer, play_count: Math.max(l.play_count || 0, r.play_count || 0) };
  });

  const mergedRecs = mergeByKey(local.recordings || [], remote.recordings || [], (r) => r.id, (l, r) => ({
    ...(tsOf(l) >= tsOf(r) ? l : r),
    cloud_path: l.cloud_path || r.cloud_path || null,
  })).filter((r) => !delRec.has(r.id) && !r.deleted);

  const mergedPhrases = mergeByKey(local.stuck_phrases || [], remote.stuck_phrases || [], (p) => String(p.id)).filter(
    (p) => !delPhr.has(p.id) && !p.deleted
  );

  const mergedBookmarks = mergeByKey(local.pdf_bookmarks || [], remote.pdf_bookmarks || [], (b) => String(b.id)).filter(
    (b) => !delBm.has(b.id) && !b.deleted
  );

  const mergedCustomVocab = mergeByKey(local.custom_vocab || [], remote.custom_vocab || [], (c) => c.id).filter(
    (c) => !delCv.has(c.id) && !c.deleted
  );

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: mergedSettings,
    book_state: mergeByKey(local.book_state || [], remote.book_state || [], (b) => b.book_id),
    pdf_bookmarks: mergedBookmarks,
    track_progress: mergedTracks,
    week_progress: mergeByKey(local.week_progress || [], remote.week_progress || [], (w) => String(w.week)),
    kpi_progress: mergeByKey(local.kpi_progress || [], remote.kpi_progress || [], (k) => k.kpi_id),
    daily_logs: mergedDaily,
    recordings: mergedRecs,
    stuck_phrases: mergedPhrases,
    vocab_state: mergeByKey(local.vocab_state || [], remote.vocab_state || [], (v) => v.vocab_id, (l, r) => ({
      ...(tsOf(l) >= tsOf(r) ? l : r),
      review_count: Math.max(l.review_count || 0, r.review_count || 0),
    })),
    custom_vocab: mergedCustomVocab,
    interview_scripts: mergeByKey(local.interview_scripts || [], remote.interview_scripts || [], (s) => s.key),
    interview_answers: mergeByKey(local.interview_answers || [], remote.interview_answers || [], (a) => a.question_id, (l, r) => ({
      ...(tsOf(l) >= tsOf(r) ? l : r),
      practice_count: Math.max(l.practice_count || 0, r.practice_count || 0),
    })),
    tombstones: tomb,
  };
}

function sanitizeForCloud(payload: SyncPayload): SyncPayload {
  return {
    ...payload,
    settings: (payload.settings || []).filter((s) => !LOCAL_ONLY_SETTINGS.has(s.key)),
  };
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onloadend = () => resolve(String(fr.result || ''));
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

// Perform full two-way sync (works for BOTH Desktop PC SQLite mode AND Standalone Phone mode!)
export async function runCloudSync(opts: {
  useServer: boolean;
  serverBase: string;
}): Promise<{ syncedAt: string; uploadedRecs: number; downloadedRecs: number; user: User }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('尚未配置 Supabase 云同步服务');
  const { data: authData, error: authErr } = await sb.auth.getUser();
  if (authErr || !authData.user) throw new Error('请先登录邮箱账号');
  const user = authData.user;
  const base = opts.serverBase.replace(/\/+$/, '');

  // 1. Snapshot local state (from PC SQLite if connected, else from localDb)
  let localState: SyncPayload;
  if (opts.useServer) {
    const r = await fetch(`${base}/api/backup/export`);
    if (!r.ok) throw new Error(`读取本地 SQLite 失败 (HTTP ${r.status})`);
    localState = (await r.json()) as SyncPayload;
    // Also merge any local tombstones remembered on this browser
    const prevLocal = loadLocalState();
    localState.tombstones = {
      recordings: Array.from(new Set([...(localState.tombstones?.recordings || []), ...(prevLocal.tombstones?.recordings || [])])),
      phrases: Array.from(new Set([...(localState.tombstones?.phrases || []), ...(prevLocal.tombstones?.phrases || [])])),
      bookmarks: Array.from(new Set([...(localState.tombstones?.bookmarks || []), ...(prevLocal.tombstones?.bookmarks || [])])),
      custom_vocab: Array.from(new Set([...(localState.tombstones?.custom_vocab || []), ...(prevLocal.tombstones?.custom_vocab || [])])),
    };
  } else {
    localState = loadLocalState();
  }

  // 2. Fetch remote cloud state
  const { data: remoteRow, error: selErr } = await sb
    .from('koepath_user_state')
    .select('payload, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (selErr) {
    if (selErr.message.includes('relation') || selErr.code === '42P01') {
      throw new Error('云端数据表尚未初始化，请在 Supabase SQL Editor 中执行 supabase/schema.sql');
    }
    throw new Error(`拉取云端数据失败：${selErr.message}`);
  }

  // 3. Per-record LWW merge
  const merged = mergeSyncPayloads(localState, (remoteRow?.payload as Partial<SyncPayload>) || null);

  // 4. Optional voice recordings binary sync via private Supabase Storage bucket
  let uploadedRecs = 0;
  let downloadedRecs = 0;
  if (getSyncRecordingsEnabled()) {
    const bucket = sb.storage.from('koepath-recordings');
    for (const rec of merged.recordings) {
      const storagePath = rec.cloud_path || `${user.id}/${rec.filename || `${rec.id}.webm`}`;
      if (!rec.cloud_path) {
        // Upload from local to cloud
        let blob: Blob | null = null;
        if (opts.useServer) {
          try {
            const rr = await fetch(`${base}/api/media/recording/${encodeURIComponent(rec.id)}`);
            if (rr.ok) blob = await rr.blob();
          } catch {}
        } else {
          blob = await getRecordingBlob(rec.id);
        }
        if (blob && blob.size > 0 && blob.size <= 25 * 1024 * 1024) {
          const { error: upErr } = await bucket.upload(storagePath, blob, {
            contentType: rec.mime_type || 'audio/webm',
            upsert: true,
          });
          if (!upErr) {
            rec.cloud_path = storagePath;
            uploadedRecs++;
          }
        }
      } else {
        // Ensure local device has a copy of this cloud recording
        let hasLocal = false;
        if (opts.useServer) {
          try {
            const hr = await fetch(`${base}/api/media/recording/${encodeURIComponent(rec.id)}`, { method: 'HEAD' });
            hasLocal = hr.ok;
          } catch {}
        } else {
          hasLocal = Boolean(await getRecordingBlob(rec.id));
        }
        if (!hasLocal) {
          const { data: dlBlob, error: dlErr } = await bucket.download(rec.cloud_path);
          if (!dlErr && dlBlob) {
            if (opts.useServer) {
              const dataBase64 = await blobToDataUrl(dlBlob);
              await fetch(`${base}/api/recordings/sync-import`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...rec, dataBase64 }),
              }).catch(() => {});
            } else {
              await putRecordingBlob(rec.id, dlBlob);
            }
            downloadedRecs++;
          }
        }
      }
    }
  }

  // 5. Persist merged state locally
  saveLocalState(merged);
  if (opts.useServer) {
    await fetch(`${base}/api/backup/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged),
    });
  }

  // 6. Push sanitized merged state to Supabase
  const syncedAt = new Date().toISOString();
  const { error: upErr } = await sb.from('koepath_user_state').upsert(
    {
      user_id: user.id,
      schema_version: 2,
      payload: sanitizeForCloud(merged),
      updated_at: syncedAt,
    },
    { onConflict: 'user_id' }
  );
  if (upErr) throw new Error(`上传云端同步失败：${upErr.message}`);

  localStorage.setItem(SYNC_LAST_KEY, syncedAt);
  return { syncedAt, uploadedRecs, downloadedRecs, user };
}
