// KoePath Local Study Server (Desktop WebView2 + LAN Mobile PWA + Capacitor Android Backend)
// Supports HTTP 206 Range streaming for PDFs (up to 150MB) and all 4,944 MP3 tracks.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const express = require('express');
const cors = require('cors');

const { createDatabase } = require('./db');
const { CatalogIndex } = require('./catalog');
const plan = require('./planData');
const { buildIcs } = require('./ics');
const { listLanAddresses, generateQrSvg } = require('./network');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const WEB_DIST = path.join(PROJECT_ROOT, 'web', 'dist');

function streamFileWithRange(req, res, filePath, contentType, downloadName) {
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (downloadName) {
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
  }

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }
    let start = match[1] ? parseInt(match[1], 10) : 0;
    let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
    if (!match[1] && match[2]) {
      start = Math.max(0, fileSize - end);
      end = fileSize - 1;
    }
    if (start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => { if (!res.headersSent) res.status(500).end(); });
    return stream.pipe(res);
  }

  res.status(200);
  res.setHeader('Content-Length', fileSize);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => { if (!res.headersSent) res.status(500).end(); });
  return stream.pipe(res);
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeStreak(logs) {
  const activeDates = new Set(logs.filter((l) => l.minutes > 0 || l.checked_in).map((l) => l.date));
  if (activeDates.size === 0) return { current: 0, longest: 0 };

  const sorted = Array.from(activeDates).sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1] + 'T00:00:00Z');
    const curr = new Date(sorted[i] + 'T00:00:00Z');
    const diff = Math.round((curr - prev) / 86400000);
    if (diff === 1) {
      run++;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  let current = 0;
  const cursor = new Date(getTodayStr() + 'T00:00:00Z');
  if (!activeDates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    current++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { current, longest };
}

function startServer(options = {}) {
  const store = createDatabase(PROJECT_ROOT);
  const settings = store.getSettings();
  const port = parseInt(process.env.KOEPATH_PORT || options.port || settings.port || 3210, 10);
  const host = process.env.KOEPATH_HOST || options.host || '0.0.0.0';

  const catalog = new CatalogIndex(PROJECT_ROOT);
  const scanSummary = catalog.scan(settings.textbookRoot);
  console.log(`[KoePath] Indexed ${scanSummary.bookCount} volumes / ${scanSummary.totalTracks} MP3s from "${scanSummary.textbookRoot}" in ${scanSummary.scanMs}ms`);

  const app = express();
  app.use(cors({
    origin: true,
    credentials: false,
    exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length', 'ETag', 'Content-Disposition'],
  }));
  app.use(express.json({ limit: '50mb' }));

  // Health / ping (used by Desktop shell & mobile Capacitor server check)
  app.get('/api/health', (req, res) => {
    const s = store.getSettings();
    res.json({
      ok: true,
      app: 'KoePath',
      version: '1.0.0',
      serverTime: new Date().toISOString(),
      today: getTodayStr(),
      textbookRoot: catalog.textbookRoot,
      textbookRootExists: fs.existsSync(catalog.textbookRoot),
      totalTracks: catalog.totalTracks,
      bookCount: catalog.books.length,
      reminderEnabled: s.reminderEnabled,
      reminderTime: s.reminderTime,
      sundayReminderTime: s.sundayReminderTime,
    });
  });

  // Network & QR code for phone pairing
  app.get('/api/network', async (req, res) => {
    const info = listLanAddresses(port);
    const selectedUrl = req.query.url ? String(req.query.url) : info.primaryUrl;
    const qrSvg = await generateQrSvg(selectedUrl);
    res.json({ ...info, selectedUrl, qrSvg });
  });

  // Generic QR SVG helper (e.g. one-scan Supabase config pairing PC -> Phone)
  app.get('/api/qr', async (req, res) => {
    const text = String(req.query.text || '');
    if (!text || text.length > 2000) return res.status(400).json({ error: 'Invalid text' });
    const svg = await generateQrSvg(text);
    res.json({ svg });
  });

  // Settings
  app.get('/api/settings', (req, res) => {
    const s = store.getSettings();
    res.json({ ...s, hasGeminiKey: Boolean(s.geminiApiKey), geminiApiKey: s.geminiApiKey ? '••••••••' : '' });
  });

  app.patch('/api/settings', (req, res) => {
    const patch = { ...(req.body || {}) };
    if (patch.geminiApiKey === '••••••••') delete patch.geminiApiKey;
    const prevRoot = store.getSettings().textbookRoot;
    const updated = store.updateSettings(patch);
    let rescanned = null;
    if (patch.textbookRoot && patch.textbookRoot !== prevRoot) {
      rescanned = catalog.scan(updated.textbookRoot);
    }
    res.json({
      settings: { ...updated, hasGeminiKey: Boolean(updated.geminiApiKey), geminiApiKey: updated.geminiApiKey ? '••••••••' : '' },
      rescanned,
    });
  });

  app.post('/api/rescan', (req, res) => {
    const s = store.getSettings();
    const summary = catalog.scan(s.textbookRoot);
    res.json(summary);
  });

  // Open local folder in Windows Explorer (only accepts localhost requests for safety)
  app.post('/api/system/open-folder', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || '';
    if (!ip.includes('127.0.0.1') && !ip.includes('::1')) {
      return res.status(403).json({ error: 'Localhost only' });
    }
    const target = req.body?.target === 'recordings' ? store.recordingsDir : catalog.textbookRoot;
    if (!fs.existsSync(target)) return res.status(404).json({ error: 'Path does not exist' });
    execFile('explorer.exe', [target], () => {});
    res.json({ ok: true, target });
  });

  // Cover thumbnails & business book recommend image
  app.get('/api/covers/:name', (req, res) => {
    const safe = path.basename(req.params.name);
    const full = path.join(PROJECT_ROOT, 'data', 'covers', safe);
    streamFileWithRange(req, res, full, 'image/png');
  });

  app.get('/api/assets/biz-recommend', (req, res) => {
    if (!catalog.bizRecommendImg) return res.status(404).json({ error: 'Not found' });
    streamFileWithRange(req, res, catalog.bizRecommendImg, 'image/jpeg');
  });

  // Full dashboard summary + today's dynamic mission
  app.get('/api/dashboard', (req, res) => {
    const s = store.getSettings();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : getTodayStr();
    const mode = String(req.query.mode || 'auto');
    const daily = plan.getDailyPlan(dateStr, { mode, jlptBranch: s.jlptBranch });

    const todayLog = store.db.prepare('SELECT * FROM daily_logs WHERE date = ?').get(dateStr) || {
      date: dateStr,
      minutes: 0,
      mode: daily.mode,
      completed_tasks_json: '[]',
      checked_in: 0,
      note: '',
    };

    const allLogs = store.db.prepare('SELECT date, minutes, checked_in, mode FROM daily_logs ORDER BY date ASC').all();
    const totalMinutes = allLogs.reduce((acc, r) => acc + (r.minutes || 0), 0);
    const streak = computeStreak(allLogs);

    const trackStats = store.db.prepare(`
      SELECT
        COUNT(*) AS touched,
        SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered,
        SUM(CASE WHEN status = 'practicing' THEN 1 ELSE 0 END) AS practicing,
        SUM(CASE WHEN flagged = 1 THEN 1 ELSE 0 END) AS flagged
      FROM track_progress
    `).get();

    const weeksDone = store.db.prepare('SELECT COUNT(*) AS c FROM week_progress WHERE completed = 1').get().c;
    const phrasesCount = store.db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN mastered = 1 THEN 1 ELSE 0 END) AS mastered FROM stuck_phrases').get();
    const recordingsCount = store.db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN kind = \'monthly\' THEN 1 ELSE 0 END) AS monthly FROM recordings').get();
    const vocabMastered = store.db.prepare("SELECT COUNT(*) AS c FROM vocab_state WHERE status = 'mastered'").get().c;

    // Resolve shadow tracks objects for quick jump
    const shadowTracks = catalog.tracksByBook.get(daily.weekInfo.shadowBookId) || [];
    const todayShadowTrackItems = daily.todayShadowTracks
      .map((num) => shadowTracks.find((t) => t.trackNum === num))
      .filter(Boolean)
      .map((t) => catalog.publicTrack(t));

    // Recent book states
    const recentBooks = store.db
      .prepare('SELECT * FROM book_state ORDER BY updated_at DESC LIMIT 3')
      .all()
      .map((bs) => {
        const b = catalog.booksById.get(bs.book_id);
        return b ? { ...bs, title: b.title, tier: b.tier, coverUrl: b.coverUrl, pages: b.pages } : null;
      })
      .filter(Boolean);

    res.json({
      today: getTodayStr(),
      daily,
      todayShadowTrackItems,
      todayLog: {
        ...todayLog,
        completedTasks: JSON.parse(todayLog.completed_tasks_json || '[]'),
      },
      stats: {
        totalMinutes,
        totalHours: Number((totalMinutes / 60).toFixed(1)),
        goalHours: 300,
        streakCurrent: streak.current,
        streakLongest: streak.longest,
        daysStudied: allLogs.filter((l) => l.minutes > 0 || l.checked_in).length,
        tracksMastered: trackStats.mastered || 0,
        tracksPracticing: trackStats.practicing || 0,
        tracksFlagged: trackStats.flagged || 0,
        totalLibraryTracks: catalog.totalTracks,
        weeksDone,
        phrasesTotal: phrasesCount.total || 0,
        phrasesMastered: phrasesCount.mastered || 0,
        recordingsTotal: recordingsCount.total || 0,
        monthlyRecordings: recordingsCount.monthly || 0,
        vocabMastered,
        vocabTotal: plan.COBOL_VOCAB.length + store.db.prepare('SELECT COUNT(*) AS c FROM custom_vocab').get().c,
      },
      heatmap: allLogs,
      recentBooks,
      jlptBranch: s.jlptBranch,
      reminder: {
        enabled: s.reminderEnabled,
        time: s.reminderTime,
        sundayTime: s.sundayReminderTime,
      },
    });
  });

  // Update daily log (toggle task, add minutes, check-in, note)
  app.post('/api/daily-log', (req, res) => {
    const body = req.body || {};
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : getTodayStr();
    const existing = store.db.prepare('SELECT * FROM daily_logs WHERE date = ?').get(dateStr);
    let minutes = existing ? existing.minutes : 0;
    if (typeof body.addMinutes === 'number') minutes = Math.max(0, minutes + Math.round(body.addMinutes));
    if (typeof body.minutes === 'number') minutes = Math.max(0, Math.round(body.minutes));

    const mode = body.mode || (existing ? existing.mode : 'normal');
    let completedTasks = existing ? JSON.parse(existing.completed_tasks_json || '[]') : [];
    if (Array.isArray(body.completedTasks)) {
      completedTasks = body.completedTasks;
    } else if (body.toggleTaskId) {
      const id = String(body.toggleTaskId);
      if (completedTasks.includes(id)) completedTasks = completedTasks.filter((x) => x !== id);
      else completedTasks.push(id);
    }
    const checkedIn =
      typeof body.checkedIn === 'boolean'
        ? body.checkedIn ? 1 : 0
        : existing
          ? existing.checked_in
          : minutes >= 15 || completedTasks.length >= 2 ? 1 : 0;
    const note = typeof body.note === 'string' ? body.note : existing ? existing.note : '';

    store.db.prepare(`
      INSERT INTO daily_logs (date, minutes, mode, completed_tasks_json, checked_in, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        minutes = excluded.minutes,
        mode = excluded.mode,
        completed_tasks_json = excluded.completed_tasks_json,
        checked_in = excluded.checked_in,
        note = excluded.note,
        updated_at = excluded.updated_at
    `).run(dateStr, minutes, mode, JSON.stringify(completedTasks), checkedIn, note, store.now());

    res.json({ ok: true, date: dateStr, minutes, mode, completedTasks, checkedIn: Boolean(checkedIn), note });
  });

  // Books catalog with aggregated progress & last opened page
  app.get('/api/books', (req, res) => {
    const stateMap = new Map(
      store.db.prepare('SELECT * FROM book_state').all().map((r) => [r.book_id, r])
    );
    const progRows = store.db.prepare(`
      SELECT
        book_id,
        SUM(CASE WHEN status = 'mastered' THEN 1 ELSE 0 END) AS mastered,
        SUM(CASE WHEN status = 'practicing' THEN 1 ELSE 0 END) AS practicing,
        SUM(CASE WHEN flagged = 1 THEN 1 ELSE 0 END) AS flagged,
        SUM(play_count) AS plays
      FROM track_progress
      GROUP BY book_id
    `).all();
    const progMap = new Map(progRows.map((r) => [r.book_id, r]));

    const books = catalog.books.map((b) => {
      const st = stateMap.get(b.id);
      const pr = progMap.get(b.id);
      return {
        ...catalog.publicBook(b),
        lastPage: st?.last_page || 1,
        lastTrackId: st?.last_track_id || null,
        lastUpdated: st?.updated_at || null,
        masteredCount: pr?.mastered || 0,
        practicingCount: pr?.practicing || 0,
        flaggedCount: pr?.flagged || 0,
        totalPlays: pr?.plays || 0,
      };
    });

    res.json({
      textbookRoot: catalog.textbookRoot,
      hasBizRecommendImg: Boolean(catalog.bizRecommendImg),
      totalTracks: catalog.totalTracks,
      books,
    });
  });

  // Single book detail + all tracks merged with progress + bookmarks
  app.get('/api/books/:id', (req, res) => {
    const book = catalog.booksById.get(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });

    const st = store.db.prepare('SELECT * FROM book_state WHERE book_id = ?').get(book.id);
    const bookmarks = store.db
      .prepare('SELECT * FROM pdf_bookmarks WHERE book_id = ? ORDER BY page ASC, id ASC')
      .all(book.id);
    const progRows = store.db.prepare('SELECT * FROM track_progress WHERE book_id = ?').all(book.id);
    const progMap = new Map(progRows.map((r) => [r.track_id, r]));

    const tracks = (catalog.tracksByBook.get(book.id) || []).map((t) => {
      const p = progMap.get(t.id);
      return {
        ...catalog.publicTrack(t),
        progress: p
          ? {
              status: p.status,
              flagged: Boolean(p.flagged),
              playCount: p.play_count,
              steps: JSON.parse(p.steps_json || '{}'),
              scoreAccuracy: p.score_accuracy,
              scorePronunciation: p.score_pronunciation,
              scoreFluency: p.score_fluency,
              scoreTotal: p.score_total,
              linkedPage: p.linked_page,
              loopA: p.loop_a,
              loopB: p.loop_b,
              note: p.note,
            }
          : null,
      };
    });

    res.json({
      book: {
        ...catalog.publicBook(book),
        lastPage: st?.last_page || 1,
        lastTrackId: st?.last_track_id || null,
      },
      bookmarks,
      tracks,
      shadowingSteps: plan.SHADOWING_STEPS,
    });
  });

  // Save book last page / last track
  app.patch('/api/books/:id/state', (req, res) => {
    const book = catalog.booksById.get(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    const existing = store.db.prepare('SELECT * FROM book_state WHERE book_id = ?').get(book.id);
    const lastPage = typeof req.body?.lastPage === 'number' ? Math.max(1, Math.round(req.body.lastPage)) : existing?.last_page || 1;
    const lastTrackId = req.body?.lastTrackId !== undefined ? req.body.lastTrackId : existing?.last_track_id || null;
    store.db.prepare(`
      INSERT INTO book_state (book_id, last_page, last_track_id, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(book_id) DO UPDATE SET
        last_page = excluded.last_page,
        last_track_id = excluded.last_track_id,
        updated_at = excluded.updated_at
    `).run(book.id, lastPage, lastTrackId, store.now());
    res.json({ ok: true, bookId: book.id, lastPage, lastTrackId });
  });

  // PDF Bookmarks
  app.post('/api/books/:id/bookmarks', (req, res) => {
    const page = Math.max(1, parseInt(req.body?.page, 10) || 1);
    const label = String(req.body?.label || `第 ${page} 页`).trim();
    const trackId = req.body?.trackId || null;
    const r = store.db.prepare(
      'INSERT INTO pdf_bookmarks (book_id, page, label, track_id, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(req.params.id, page, label, trackId, store.now());
    res.json({ id: Number(r.lastInsertRowid), book_id: req.params.id, page, label, track_id: trackId });
  });

  app.delete('/api/bookmarks/:id', (req, res) => {
    const id = Number(req.params.id);
    store.db.prepare('DELETE FROM pdf_bookmarks WHERE id = ?').run(id);
    store.recordTombstone('bookmarks', id);
    res.json({ ok: true });
  });

  // Global MP3 search & flagged tracks queue
  app.get('/api/search', (req, res) => {
    const q = String(req.query.q || '');
    res.json({ query: q, results: catalog.searchTracks(q, 80) });
  });

  app.get('/api/tracks/flagged', (req, res) => {
    const rows = store.db.prepare('SELECT * FROM track_progress WHERE flagged = 1 ORDER BY updated_at DESC').all();
    const items = rows
      .map((r) => {
        const tr = catalog.tracksById.get(r.track_id);
        const bk = catalog.booksById.get(r.book_id);
        if (!tr) return null;
        return {
          ...catalog.publicTrack(tr),
          bookTitle: bk?.title || r.book_id,
          scoreTotal: r.score_total,
          status: r.status,
          note: r.note,
        };
      })
      .filter(Boolean);
    res.json({ items });
  });

  // Update track progress (status, flag, play count, 6+2 steps, 12-pt score, A-B loop, linked page, note)
  app.patch('/api/track-progress', (req, res) => {
    const body = req.body || {};
    const trackId = String(body.trackId || '');
    const tr = catalog.tracksById.get(trackId);
    if (!tr) return res.status(404).json({ error: 'Track not found' });

    const ex = store.db.prepare('SELECT * FROM track_progress WHERE track_id = ?').get(trackId);
    const steps = body.steps !== undefined ? body.steps : ex ? JSON.parse(ex.steps_json || '{}') : {};
    const scoreAccuracy = typeof body.scoreAccuracy === 'number' ? Math.max(0, Math.min(4, body.scoreAccuracy)) : ex?.score_accuracy || 0;
    const scorePronunciation = typeof body.scorePronunciation === 'number' ? Math.max(0, Math.min(4, body.scorePronunciation)) : ex?.score_pronunciation || 0;
    const scoreFluency = typeof body.scoreFluency === 'number' ? Math.max(0, Math.min(4, body.scoreFluency)) : ex?.score_fluency || 0;
    const scoreTotal = scoreAccuracy + scorePronunciation + scoreFluency;

    let status = body.status || ex?.status || 'todo';
    if (!body.status) {
      if (scoreTotal >= 10) status = 'mastered';
      else if (Object.values(steps).some(Boolean) || body.incrementPlay) {
        if (status === 'todo') status = 'practicing';
      }
    }
    const flagged = typeof body.flagged === 'boolean' ? (body.flagged ? 1 : 0) : ex?.flagged || 0;
    const playCount = (ex?.play_count || 0) + (body.incrementPlay ? 1 : 0);
    const linkedPage = body.linkedPage !== undefined ? body.linkedPage : ex?.linked_page ?? null;
    const loopA = body.loopA !== undefined ? body.loopA : ex?.loop_a ?? null;
    const loopB = body.loopB !== undefined ? body.loopB : ex?.loop_b ?? null;
    const note = typeof body.note === 'string' ? body.note : ex?.note || '';

    store.db.prepare(`
      INSERT INTO track_progress (
        track_id, book_id, status, flagged, play_count, steps_json,
        score_accuracy, score_pronunciation, score_fluency, score_total,
        linked_page, loop_a, loop_b, note, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(track_id) DO UPDATE SET
        status = excluded.status,
        flagged = excluded.flagged,
        play_count = excluded.play_count,
        steps_json = excluded.steps_json,
        score_accuracy = excluded.score_accuracy,
        score_pronunciation = excluded.score_pronunciation,
        score_fluency = excluded.score_fluency,
        score_total = excluded.score_total,
        linked_page = excluded.linked_page,
        loop_a = excluded.loop_a,
        loop_b = excluded.loop_b,
        note = excluded.note,
        updated_at = excluded.updated_at
    `).run(
      trackId, tr.bookId, status, flagged, playCount, JSON.stringify(steps),
      scoreAccuracy, scorePronunciation, scoreFluency, scoreTotal,
      linkedPage, loopA, loopB, note, store.now()
    );

    res.json({
      ok: true,
      trackId,
      progress: {
        status,
        flagged: Boolean(flagged),
        playCount,
        steps,
        scoreAccuracy,
        scorePronunciation,
        scoreFluency,
        scoreTotal,
        linkedPage,
        loopA,
        loopB,
        note,
      },
    });
  });

  // Stream PDF with Range support (fast partial page loading via pdf.js!)
  app.get('/api/media/pdf/:id', (req, res) => {
    const book = catalog.booksById.get(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    const useExtra = req.query.extra === '1';
    const filePath = useExtra ? book.extraPdfAbs : book.pdfAbs;
    if (!filePath) return res.status(404).json({ error: 'PDF not available' });
    streamFileWithRange(req, res, filePath, 'application/pdf', path.basename(filePath));
  });

  // Stream MP3 audio with Range support
  app.get('/api/media/audio', (req, res) => {
    const trackId = String(req.query.trackId || '');
    const tr = catalog.tracksById.get(trackId);
    if (!tr) return res.status(404).json({ error: 'Track not found' });
    streamFileWithRange(req, res, tr.abs, 'audio/mpeg', tr.name);
  });

  // Commute offline pack manifest for a specific week
  app.get('/api/offline-pack/:week', (req, res) => {
    const w = Math.max(1, Math.min(42, parseInt(req.params.week, 10) || 1));
    const wk = plan.WEEKS_42[w - 1];
    const items = [];
    const shadowTracks = catalog.tracksByBook.get(wk.shadowBookId) || [];
    const [sStart, sEnd] = wk.shadowRange || [1, 5];
    for (const t of shadowTracks) {
      if (t.trackNum >= sStart && t.trackNum <= sEnd && items.length < 20) {
        items.push({
          trackId: t.id,
          bookId: t.bookId,
          title: `${wk.shadowBookId === 'shadow-1' ? '初～中級' : '中～上級'} ${t.title}`,
          size: t.size,
          url: `/api/media/audio?trackId=${encodeURIComponent(t.id)}`,
        });
      }
    }
    const totalBytes = items.reduce((a, b) => a + b.size, 0);
    res.json({ week: w, label: `W${w} · ${wk.shadowLabel}`, count: items.length, totalBytes, items });
  });

  // 42-week plan & KPI checklist
  app.get('/api/plan', (req, res) => {
    const weekMap = new Map(store.db.prepare('SELECT * FROM week_progress').all().map((r) => [r.week, r]));
    const kpiMap = new Map(store.db.prepare('SELECT * FROM kpi_progress').all().map((r) => [r.kpi_id, Boolean(r.completed)]));

    const weeks = plan.WEEKS_42.map((w) => {
      const wp = weekMap.get(w.week);
      return { ...w, completed: Boolean(wp?.completed), note: wp?.note || '' };
    });
    const phases = plan.PHASES.map((p) => ({
      ...p,
      kpis: p.kpis.map((k) => ({ ...k, completed: Boolean(kpiMap.get(k.id)) })),
    }));
    const currentWeek = plan.getDailyPlan(getTodayStr()).week;

    res.json({
      startDate: plan.PLAN_START,
      endDate: plan.PLAN_END,
      onboardingTarget: plan.ONBOARDING_TARGET,
      currentWeek,
      phases,
      weeks,
      shadowingSteps: plan.SHADOWING_STEPS,
      blindSpots: plan.LISTENING_BLIND_SPOTS,
      pitfalls: plan.PITFALLS,
    });
  });

  app.patch('/api/plan/week/:week', (req, res) => {
    const week = parseInt(req.params.week, 10);
    if (!(week >= 1 && week <= 42)) return res.status(400).json({ error: 'Invalid week' });
    const ex = store.db.prepare('SELECT * FROM week_progress WHERE week = ?').get(week);
    const completed = typeof req.body?.completed === 'boolean' ? (req.body.completed ? 1 : 0) : ex?.completed || 0;
    const note = typeof req.body?.note === 'string' ? req.body.note : ex?.note || '';
    store.db.prepare(`
      INSERT INTO week_progress (week, completed, note, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(week) DO UPDATE SET completed = excluded.completed, note = excluded.note, updated_at = excluded.updated_at
    `).run(week, completed, note, store.now());
    res.json({ ok: true, week, completed: Boolean(completed), note });
  });

  app.patch('/api/plan/kpi/:id', (req, res) => {
    const kpiId = String(req.params.id);
    const completed = req.body?.completed ? 1 : 0;
    store.db.prepare(`
      INSERT INTO kpi_progress (kpi_id, completed, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(kpi_id) DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at
    `).run(kpiId, completed, store.now());
    res.json({ ok: true, kpiId, completed: Boolean(completed) });
  });

  // COBOL & Cloud Migration Career Hub
  app.get('/api/cobol-hub', (req, res) => {
    const vState = new Map(store.db.prepare('SELECT * FROM vocab_state').all().map((r) => [r.vocab_id, r]));
    const customVocab = store.db.prepare('SELECT * FROM custom_vocab ORDER BY created_at DESC').all().map((c) => ({
      id: c.id,
      jp: c.jp,
      kana: c.kana,
      zh: c.zh,
      cat: c.cat,
      pitch: c.pitch,
      example: c.example,
      exampleZh: c.example_zh,
      isCustom: true,
    }));
    const vocab = [...customVocab, ...plan.COBOL_VOCAB].map((v) => {
      const st = vState.get(v.id);
      return { ...v, status: st?.status || 'new', reviewCount: st?.review_count || 0 };
    });

    const scripts = store.db.prepare('SELECT * FROM interview_scripts ORDER BY key ASC').all();
    const ansMap = new Map(store.db.prepare('SELECT * FROM interview_answers').all().map((r) => [r.question_id, r]));
    const questions = plan.INTERVIEW_QUESTIONS.map((q) => {
      const a = ansMap.get(q.id);
      return {
        ...q,
        draft: a?.draft || '',
        practiceCount: a?.practice_count || 0,
        confidence: a?.confidence || 0,
      };
    });

    res.json({
      vocab,
      scripts,
      questions,
      aiPrompts: plan.AI_PROMPTS,
      arrivalScenes: plan.ARRIVAL_SCENES,
      hasGeminiKey: Boolean(store.getSettings().geminiApiKey),
    });
  });

  app.patch('/api/vocab/:id', (req, res) => {
    const id = String(req.params.id);
    const status = ['new', 'fuzzy', 'mastered'].includes(req.body?.status) ? req.body.status : 'fuzzy';
    const ex = store.db.prepare('SELECT * FROM vocab_state WHERE vocab_id = ?').get(id);
    const count = (ex?.review_count || 0) + 1;
    store.db.prepare(`
      INSERT INTO vocab_state (vocab_id, status, review_count, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(vocab_id) DO UPDATE SET status = excluded.status, review_count = excluded.review_count, updated_at = excluded.updated_at
    `).run(id, status, count, store.now());
    res.json({ ok: true, id, status, reviewCount: count });
  });

  app.post('/api/vocab/custom', (req, res) => {
    const b = req.body || {};
    if (!b.jp || !String(b.jp).trim()) return res.status(400).json({ error: 'Japanese term required' });
    const id = 'cv_' + crypto.randomBytes(5).toString('hex');
    store.db.prepare(`
      INSERT INTO custom_vocab (id, jp, kana, zh, cat, pitch, example, example_zh, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(b.jp).trim(),
      String(b.kana || '').trim(),
      String(b.zh || '').trim(),
      String(b.cat || '自定义').trim(),
      String(b.pitch || '').trim(),
      String(b.example || '').trim(),
      String(b.exampleZh || '').trim(),
      store.now()
    );
    res.json({ ok: true, id });
  });

  app.delete('/api/vocab/custom/:id', (req, res) => {
    const id = String(req.params.id);
    store.db.prepare('DELETE FROM custom_vocab WHERE id = ?').run(id);
    store.db.prepare('DELETE FROM vocab_state WHERE vocab_id = ?').run(id);
    store.recordTombstone('custom_vocab', id);
    res.json({ ok: true });
  });

  app.put('/api/scripts/:key', (req, res) => {
    const key = String(req.params.key);
    const ex = store.db.prepare('SELECT * FROM interview_scripts WHERE key = ?').get(key);
    const title = String(req.body?.title || ex?.title || key);
    const targetSec = parseInt(req.body?.targetSec || ex?.target_sec || 90, 10);
    const content = String(req.body?.content ?? '');
    store.db.prepare(`
      INSERT INTO interview_scripts (key, title, target_sec, content, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET title = excluded.title, target_sec = excluded.target_sec, content = excluded.content, updated_at = excluded.updated_at
    `).run(key, title, targetSec, content, store.now());
    res.json({ ok: true, key, title, target_sec: targetSec, content });
  });

  app.patch('/api/questions/:id', (req, res) => {
    const qid = String(req.params.id);
    const ex = store.db.prepare('SELECT * FROM interview_answers WHERE question_id = ?').get(qid);
    const draft = typeof req.body?.draft === 'string' ? req.body.draft : ex?.draft || '';
    const practiceCount = (ex?.practice_count || 0) + (req.body?.incrementPractice ? 1 : 0);
    const confidence = typeof req.body?.confidence === 'number' ? Math.max(0, Math.min(5, req.body.confidence)) : ex?.confidence || 0;
    store.db.prepare(`
      INSERT INTO interview_answers (question_id, draft, practice_count, confidence, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(question_id) DO UPDATE SET draft = excluded.draft, practice_count = excluded.practice_count, confidence = excluded.confidence, updated_at = excluded.updated_at
    `).run(qid, draft, practiceCount, confidence, store.now());
    res.json({ ok: true, questionId: qid, draft, practiceCount, confidence });
  });

  // Optional live Gemini Role-Play endpoint (only called if user explicitly adds their own API key in Settings)
  app.post('/api/ai/chat', async (req, res) => {
    const s = store.getSettings();
    if (!s.geminiApiKey) {
      return res.status(400).json({ error: '请先在「设置与同步」中填写 Gemini API Key，或直接点击一键复制 Prompt 到任意 AI 语音工具使用。' });
    }
    const { systemPrompt, messages } = req.body || {};
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'Invalid messages' });
    const model = s.geminiModel || 'gemini-2.5-flash';
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(s.geminiApiKey)}`;
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '') }],
      }));
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: systemPrompt ? { parts: [{ text: String(systemPrompt) }] } : undefined,
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 900 },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return res.status(resp.status).json({ error: data?.error?.message || 'Gemini API request failed' });
      }
      const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
      res.json({ reply });
    } catch (err) {
      res.status(502).json({ error: `请求 Gemini API 失败：${err.message}` });
    }
  });

  // Stuck phrases notebook
  app.get('/api/phrases', (req, res) => {
    const rows = store.db.prepare('SELECT * FROM stuck_phrases ORDER BY mastered ASC, id DESC').all();
    res.json({
      phrases: rows.map((r) => ({ ...r, mastered: Boolean(r.mastered) })),
      blindSpots: plan.LISTENING_BLIND_SPOTS,
    });
  });

  app.post('/api/phrases', (req, res) => {
    const b = req.body || {};
    if (!b.jp || !String(b.jp).trim()) return res.status(400).json({ error: '日语句子不能为空' });
    const r = store.db.prepare(`
      INSERT INTO stuck_phrases (jp, kana, zh, better_jp, category, source, book_id, track_id, page, mastered, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      String(b.jp).trim(),
      String(b.kana || '').trim(),
      String(b.zh || '').trim(),
      String(b.betterJp || b.better_jp || '').trim(),
      String(b.category || 'contraction'),
      String(b.source || '').trim(),
      b.bookId || null,
      b.trackId || null,
      b.page ? parseInt(b.page, 10) : null,
      String(b.note || '').trim(),
      store.now()
    );
    const created = store.db.prepare('SELECT * FROM stuck_phrases WHERE id = ?').get(Number(r.lastInsertRowid));
    res.json({ ...created, mastered: Boolean(created.mastered) });
  });

  app.patch('/api/phrases/:id', (req, res) => {
    const id = Number(req.params.id);
    const ex = store.db.prepare('SELECT * FROM stuck_phrases WHERE id = ?').get(id);
    if (!ex) return res.status(404).json({ error: 'Not found' });
    const b = req.body || {};
    store.db.prepare(`
      UPDATE stuck_phrases
      SET jp = ?, kana = ?, zh = ?, better_jp = ?, category = ?, source = ?, mastered = ?, note = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.jp !== undefined ? String(b.jp) : ex.jp,
      b.kana !== undefined ? String(b.kana) : ex.kana,
      b.zh !== undefined ? String(b.zh) : ex.zh,
      b.better_jp !== undefined ? String(b.better_jp) : b.betterJp !== undefined ? String(b.betterJp) : ex.better_jp,
      b.category !== undefined ? String(b.category) : ex.category,
      b.source !== undefined ? String(b.source) : ex.source,
      typeof b.mastered === 'boolean' ? (b.mastered ? 1 : 0) : ex.mastered,
      b.note !== undefined ? String(b.note) : ex.note,
      store.now(),
      id
    );
    const updated = store.db.prepare('SELECT * FROM stuck_phrases WHERE id = ?').get(id);
    res.json({ ...updated, mastered: Boolean(updated.mastered) });
  });

  app.delete('/api/phrases/:id', (req, res) => {
    const id = Number(req.params.id);
    store.db.prepare('DELETE FROM stuck_phrases WHERE id = ?').run(id);
    store.recordTombstone('phrases', id);
    res.json({ ok: true });
  });

  // Voice recordings (base64 upload works reliably on desktop + mobile HTTP/HTTPS + Capacitor)
  app.get('/api/recordings', (req, res) => {
    const trackId = req.query.trackId ? String(req.query.trackId) : null;
    const kind = req.query.kind ? String(req.query.kind) : null;
    let rows;
    if (trackId) {
      rows = store.db.prepare('SELECT * FROM recordings WHERE track_id = ? ORDER BY created_at DESC').all(trackId);
    } else if (kind) {
      rows = store.db.prepare('SELECT * FROM recordings WHERE kind = ? ORDER BY created_at DESC').all(kind);
    } else {
      rows = store.db.prepare('SELECT * FROM recordings ORDER BY created_at DESC').all();
    }
    res.json({
      monthlySlots: plan.MONTHLY_SLOTS,
      recordings: rows.map((r) => ({ ...r, url: `/api/media/recording/${encodeURIComponent(r.id)}` })),
    });
  });

  app.post('/api/recordings', (req, res) => {
    const b = req.body || {};
    const dataBase64 = String(b.dataBase64 || '');
    if (!dataBase64) return res.status(400).json({ error: 'Audio data required' });

    const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0) return res.status(400).json({ error: 'Empty recording' });

    const mimeType = String(b.mimeType || 'audio/webm');
    let ext = '.webm';
    if (mimeType.includes('mp4') || mimeType.includes('m4a') || mimeType.includes('aac')) ext = '.m4a';
    else if (mimeType.includes('ogg')) ext = '.ogg';
    else if (mimeType.includes('wav')) ext = '.wav';
    else if (mimeType.includes('mpeg') || mimeType.includes('mp3')) ext = '.mp3';

    const id = `rec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const kind = ['track', 'monologue', 'monthly'].includes(b.kind) ? b.kind : 'monologue';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : getTodayStr();
    const monthKey = b.monthKey ? String(b.monthKey) : date.slice(0, 7);
    const filename = kind === 'monthly' ? `${monthKey}_${id}${ext}` : `${date}_${id}${ext}`;
    const fullPath = path.join(store.recordingsDir, filename);
    fs.writeFileSync(fullPath, buf);

    const title = String(b.title || (kind === 'monthly' ? `${monthKey} 自我介绍对比` : `${date} 口语录音`)).trim();
    const durationSec = Number(b.durationSec || 0);
    const scoreTotal = typeof b.scoreTotal === 'number' ? b.scoreTotal : null;
    const note = String(b.note || '').trim();

    store.db.prepare(`
      INSERT INTO recordings (id, kind, title, book_id, track_id, month_key, date, filename, mime_type, duration_sec, size_bytes, score_total, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, kind, title, b.bookId || null, b.trackId || null, kind === 'monthly' ? monthKey : null,
      date, filename, mimeType, durationSec, buf.length, scoreTotal, note, store.now()
    );

    const row = store.db.prepare('SELECT * FROM recordings WHERE id = ?').get(id);
    res.json({ ...row, url: `/api/media/recording/${encodeURIComponent(row.id)}` });
  });

  app.get('/api/media/recording/:id', (req, res) => {
    const row = store.db.prepare('SELECT * FROM recordings WHERE id = ?').get(String(req.params.id));
    if (!row) return res.status(404).json({ error: 'Recording not found' });
    const fullPath = path.join(store.recordingsDir, path.basename(row.filename));
    streamFileWithRange(req, res, fullPath, row.mime_type || 'audio/webm', row.filename);
  });

  app.post('/api/recordings/sync-import', (req, res) => {
    const b = req.body || {};
    const id = String(b.id || '').trim();
    const dataBase64 = String(b.dataBase64 || '');
    if (!id || !dataBase64) return res.status(400).json({ error: 'id and dataBase64 required' });
    const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buf = Buffer.from(cleanB64, 'base64');
    const safeName = path.basename(String(b.filename || `${id}.webm`));
    fs.writeFileSync(path.join(store.recordingsDir, safeName), buf);
    store.db.prepare(`
      INSERT INTO recordings (id, kind, title, book_id, track_id, month_key, date, filename, mime_type, duration_sec, size_bytes, score_total, note, created_at, cloud_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET cloud_path = COALESCE(excluded.cloud_path, recordings.cloud_path)
    `).run(
      id, b.kind || 'monologue', b.title || safeName, b.book_id ?? null, b.track_id ?? null, b.month_key ?? null,
      b.date || getTodayStr(), safeName, b.mime_type || 'audio/webm', Number(b.duration_sec || 0),
      buf.length, b.score_total ?? null, b.note || '', b.created_at || store.now(), b.cloud_path ?? null
    );
    res.json({ ok: true, id });
  });

  app.delete('/api/recordings/:id', (req, res) => {
    const id = String(req.params.id);
    const row = store.db.prepare('SELECT * FROM recordings WHERE id = ?').get(id);
    if (row) {
      const fullPath = path.join(store.recordingsDir, path.basename(row.filename));
      if (fs.existsSync(fullPath)) {
        try { fs.unlinkSync(fullPath); } catch {}
      }
      store.db.prepare('DELETE FROM recordings WHERE id = ?').run(row.id);
    }
    store.recordTombstone('recordings', id);
    res.json({ ok: true });
  });

  // Export .ics calendar reminder
  app.get('/api/reminders/ics', (req, res) => {
    const s = store.getSettings();
    const ics = buildIcs(s);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="KoePath_JP_42Weeks_Reminders.ics"');
    res.send(ics);
  });

  // Backup / Restore JSON
  app.get('/api/backup/export', (req, res) => {
    const data = store.exportAll();
    const fname = `KoePath_Backup_${getTodayStr()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.send(JSON.stringify(data, null, 2));
  });

  app.post('/api/backup/import', (req, res) => {
    try {
      store.importBackup(req.body);
      const s = store.getSettings();
      catalog.scan(s.textbookRoot);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Static built SPA (Desktop & Mobile PWA)
  if (fs.existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(WEB_DIST, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => {
      res.send('<h1>KoePath API Server Running</h1><p>Run <code>npm run build:web</code> to build the UI.</p>');
    });
  }

  const server = app.listen(port, host, () => {
    const net = listLanAddresses(port);
    console.log(`[KoePath] Local:  ${net.localUrl}`);
    console.log(`[KoePath] Mobile: ${net.primaryUrl} (${net.primaryInterface})`);
    if (net.hasVpn) {
      console.log('[KoePath] Notice: VPN adapter detected; mobile devices should connect via Wi-Fi LAN IP above.');
    }
  });

  return { app, server, store, catalog, port };
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
