// Persistent SQLite Database using Node 22 built-in node:sqlite (zero native build!)

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DEFAULT_TEXTBOOK_ROOT } = require('./catalog');
const { DEFAULT_SCRIPTS, SEED_STUCK_PHRASES } = require('./planData');

function createDatabase(projectRoot) {
  const dataDir = path.join(projectRoot, 'data');
  const recordingsDir = path.join(dataDir, 'recordings');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(recordingsDir, { recursive: true });

  const dbPath = path.join(dataDir, 'koepath.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_state (
      book_id TEXT PRIMARY KEY,
      last_page INTEGER DEFAULT 1,
      last_track_id TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdf_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL,
      page INTEGER NOT NULL,
      label TEXT NOT NULL,
      track_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS track_progress (
      track_id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'todo', -- todo | practicing | mastered
      flagged INTEGER NOT NULL DEFAULT 0,
      play_count INTEGER NOT NULL DEFAULT 0,
      steps_json TEXT NOT NULL DEFAULT '{}',
      score_accuracy INTEGER NOT NULL DEFAULT 0,
      score_pronunciation INTEGER NOT NULL DEFAULT 0,
      score_fluency INTEGER NOT NULL DEFAULT 0,
      score_total INTEGER NOT NULL DEFAULT 0,
      linked_page INTEGER,
      loop_a REAL,
      loop_b REAL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS week_progress (
      week INTEGER PRIMARY KEY,
      completed INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kpi_progress (
      kpi_id TEXT PRIMARY KEY,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      date TEXT PRIMARY KEY,
      minutes INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT 'normal',
      completed_tasks_json TEXT NOT NULL DEFAULT '[]',
      checked_in INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recordings (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL, -- track | monologue | monthly
      title TEXT NOT NULL,
      book_id TEXT,
      track_id TEXT,
      month_key TEXT,
      date TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      duration_sec REAL DEFAULT 0,
      size_bytes INTEGER DEFAULT 0,
      score_total INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stuck_phrases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      jp TEXT NOT NULL,
      kana TEXT NOT NULL DEFAULT '',
      zh TEXT NOT NULL DEFAULT '',
      better_jp TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'contraction',
      source TEXT NOT NULL DEFAULT '',
      book_id TEXT,
      track_id TEXT,
      page INTEGER,
      mastered INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vocab_state (
      vocab_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'new', -- new | fuzzy | mastered
      review_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_vocab (
      id TEXT PRIMARY KEY,
      jp TEXT NOT NULL,
      kana TEXT NOT NULL DEFAULT '',
      zh TEXT NOT NULL DEFAULT '',
      cat TEXT NOT NULL DEFAULT '自定义',
      pitch TEXT NOT NULL DEFAULT '',
      example TEXT NOT NULL DEFAULT '',
      example_zh TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interview_scripts (
      key TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      target_sec INTEGER NOT NULL DEFAULT 90,
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interview_answers (
      question_id TEXT PRIMARY KEY,
      draft TEXT NOT NULL DEFAULT '',
      practice_count INTEGER NOT NULL DEFAULT 0,
      confidence INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  const now = () => new Date().toISOString();

  // Lightweight v2.0 schema migrations for cloud sync compatibility (safe on existing DBs)
  try { db.exec('ALTER TABLE recordings ADD COLUMN cloud_path TEXT'); } catch {}
  try { db.exec('ALTER TABLE stuck_phrases ADD COLUMN updated_at TEXT'); } catch {}
  try { db.exec('ALTER TABLE settings ADD COLUMN updated_at TEXT'); } catch {}

  // Default settings (only insert if missing)
  const defaultSettings = {
    textbookRoot: DEFAULT_TEXTBOOK_ROOT,
    reminderEnabled: 'true',
    reminderTime: '21:00',
    sundayReminderTime: '21:00',
    monthlyReminderEnabled: 'true',
    chimeEnabled: 'true',
    jlptBranch: 'undecided', // undecided | branch_a | branch_b
    theme: 'light', // light | dark
    defaultSpeed: '1.0',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    dailyGoalMinutes: '60',
    port: '3210',
  };
  const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insSetting.run(k, String(v));
  }

  // Seed default interview scripts once
  const insScript = db.prepare(
    'INSERT OR IGNORE INTO interview_scripts (key, title, target_sec, content, updated_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const s of DEFAULT_SCRIPTS) {
    insScript.run(s.key, s.title, s.targetSec, s.content, now());
  }

  // Seed starter stuck phrases only if never seeded before
  const seeded = db.prepare('SELECT value FROM settings WHERE key = ?').get('_seeded_phrases');
  if (!seeded) {
    const insPhrase = db.prepare(
      'INSERT INTO stuck_phrases (jp, kana, zh, better_jp, category, source, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const p of SEED_STUCK_PHRASES) {
      insPhrase.run(p.jp, p.kana, p.zh, p.better_jp, p.category, p.source, p.note, now());
    }
    insSetting.run('_seeded_phrases', '1');
  }

  function getSettings() {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const out = {};
    for (const r of rows) {
      if (r.key.startsWith('_')) continue;
      out[r.key] = r.value;
    }
    return {
      textbookRoot: out.textbookRoot || DEFAULT_TEXTBOOK_ROOT,
      reminderEnabled: out.reminderEnabled !== 'false',
      reminderTime: out.reminderTime || '21:00',
      sundayReminderTime: out.sundayReminderTime || '21:00',
      monthlyReminderEnabled: out.monthlyReminderEnabled !== 'false',
      chimeEnabled: out.chimeEnabled !== 'false',
      jlptBranch: out.jlptBranch || 'undecided',
      theme: out.theme || 'light',
      defaultSpeed: parseFloat(out.defaultSpeed || '1.0'),
      geminiApiKey: out.geminiApiKey || '',
      geminiModel: out.geminiModel || 'gemini-2.5-flash',
      dailyGoalMinutes: parseInt(out.dailyGoalMinutes || '60', 10),
      port: parseInt(out.port || '3210', 10),
    };
  }

  function updateSettings(patch) {
    const upsert = db.prepare(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    );
    const allowed = new Set(Object.keys(defaultSettings));
    const ts = now();
    for (const [k, v] of Object.entries(patch || {})) {
      if (!allowed.has(k)) continue;
      upsert.run(k, String(v), ts);
    }
    return getSettings();
  }

  function exportAll() {
    const tombRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('_tombstones');
    let tombstones = { recordings: [], phrases: [], bookmarks: [], custom_vocab: [] };
    if (tombRow) {
      try { tombstones = { ...tombstones, ...JSON.parse(tombRow.value) }; } catch {}
    }
    return {
      version: 2,
      exportedAt: now(),
      settings: db.prepare('SELECT * FROM settings').all().filter((r) => !r.key.startsWith('_')),
      book_state: db.prepare('SELECT * FROM book_state').all(),
      pdf_bookmarks: db.prepare('SELECT * FROM pdf_bookmarks').all(),
      track_progress: db.prepare('SELECT * FROM track_progress').all(),
      week_progress: db.prepare('SELECT * FROM week_progress').all(),
      kpi_progress: db.prepare('SELECT * FROM kpi_progress').all(),
      daily_logs: db.prepare('SELECT * FROM daily_logs').all(),
      recordings: db.prepare('SELECT * FROM recordings').all(),
      stuck_phrases: db.prepare('SELECT * FROM stuck_phrases').all(),
      vocab_state: db.prepare('SELECT * FROM vocab_state').all(),
      custom_vocab: db.prepare('SELECT * FROM custom_vocab').all(),
      interview_scripts: db.prepare('SELECT * FROM interview_scripts').all(),
      interview_answers: db.prepare('SELECT * FROM interview_answers').all(),
      tombstones,
    };
  }

  function recordTombstone(bucket, id) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('_tombstones');
    let t = { recordings: [], phrases: [], bookmarks: [], custom_vocab: [] };
    if (row) { try { t = { ...t, ...JSON.parse(row.value) }; } catch {} }
    t[bucket] = Array.from(new Set([...(t[bucket] || []), id]));
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('_tombstones', JSON.stringify(t), now());
  }

  function importBackup(payload) {
    if (!payload || typeof payload !== 'object') throw new Error('Invalid backup payload');
    db.exec('BEGIN TRANSACTION');
    try {
      const replaceTable = (table, cols, rows) => {
        if (!Array.isArray(rows)) return;
        db.exec(`DELETE FROM ${table}`);
        const placeholders = cols.map(() => '?').join(', ');
        const stmt = db.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`);
        for (const r of rows) {
          stmt.run(...cols.map((c) => (r[c] === undefined ? null : r[c])));
        }
      };
      if (Array.isArray(payload.settings)) {
        const upsertSet = db.prepare(
          'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
        );
        for (const r of payload.settings) {
          if (!r?.key || String(r.key).startsWith('_')) continue;
          upsertSet.run(String(r.key), String(r.value ?? ''), r.updated_at || now());
        }
      }
      if (payload.tombstones && typeof payload.tombstones === 'object') {
        db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
          .run('_tombstones', JSON.stringify(payload.tombstones), now());
      }
      replaceTable('book_state', ['book_id', 'last_page', 'last_track_id', 'updated_at'], payload.book_state);
      replaceTable('pdf_bookmarks', ['id', 'book_id', 'page', 'label', 'track_id', 'created_at'], payload.pdf_bookmarks);
      replaceTable(
        'track_progress',
        ['track_id', 'book_id', 'status', 'flagged', 'play_count', 'steps_json', 'score_accuracy', 'score_pronunciation', 'score_fluency', 'score_total', 'linked_page', 'loop_a', 'loop_b', 'note', 'updated_at'],
        payload.track_progress
      );
      replaceTable('week_progress', ['week', 'completed', 'note', 'updated_at'], payload.week_progress);
      replaceTable('kpi_progress', ['kpi_id', 'completed', 'updated_at'], payload.kpi_progress);
      replaceTable('daily_logs', ['date', 'minutes', 'mode', 'completed_tasks_json', 'checked_in', 'note', 'updated_at'], payload.daily_logs);
      if (Array.isArray(payload.recordings)) {
        const upsertRec = db.prepare(`
          INSERT INTO recordings (id, kind, title, book_id, track_id, month_key, date, filename, mime_type, duration_sec, size_bytes, score_total, note, created_at, cloud_path)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            note = excluded.note,
            score_total = excluded.score_total,
            cloud_path = COALESCE(excluded.cloud_path, recordings.cloud_path)
        `);
        const keepIds = new Set();
        for (const r of payload.recordings) {
          if (!r?.id || r.deleted) continue;
          keepIds.add(r.id);
          upsertRec.run(
            r.id, r.kind || 'monologue', r.title || '', r.book_id ?? null, r.track_id ?? null, r.month_key ?? null,
            r.date || '', r.filename || `${r.id}.webm`, r.mime_type || 'audio/webm',
            r.duration_sec ?? 0, r.size_bytes ?? 0, r.score_total ?? null, r.note || '',
            r.created_at || now(), r.cloud_path ?? null
          );
        }
        const delIds = payload.tombstones?.recordings || [];
        for (const did of delIds) {
          db.prepare('DELETE FROM recordings WHERE id = ?').run(String(did));
        }
      }
      replaceTable('stuck_phrases', ['id', 'jp', 'kana', 'zh', 'better_jp', 'category', 'source', 'book_id', 'track_id', 'page', 'mastered', 'note', 'created_at', 'updated_at'], payload.stuck_phrases);
      replaceTable('vocab_state', ['vocab_id', 'status', 'review_count', 'updated_at'], payload.vocab_state);
      replaceTable('custom_vocab', ['id', 'jp', 'kana', 'zh', 'cat', 'pitch', 'example', 'example_zh', 'created_at'], payload.custom_vocab);
      replaceTable('interview_scripts', ['key', 'title', 'target_sec', 'content', 'updated_at'], payload.interview_scripts);
      replaceTable('interview_answers', ['question_id', 'draft', 'practice_count', 'confidence', 'updated_at'], payload.interview_answers);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return {
    db,
    dbPath,
    dataDir,
    recordingsDir,
    now,
    getSettings,
    updateSettings,
    recordTombstone,
    exportAll,
    importBackup,
  };
}

module.exports = { createDatabase };
