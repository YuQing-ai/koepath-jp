// Standalone Offline API Router (executes all KoePath /api/* endpoints purely on-device!)
// Backed by localDb (localStorage + IndexedDB recordings) & localMediaStore (IndexedDB PDFs/MP3s)

import staticData from '../data/staticData.json';
import {
  base64ToBlob,
  deleteRecordingBlob,
  getLocalSettingsObject,
  getRecordingBlob,
  loadLocalState,
  mutateLocalState,
  nextNumericId,
  putRecordingBlob,
  saveLocalState,
  todayIsoDate,
  type SyncPayload,
} from './localDb';
import { getLocalBookMeta, listLocalBooksMeta, searchLocalTracks } from './localMediaStore';
import { computeDailyPlan, computeStreak } from './planEngine';

const recordingBlobUrlCache = new Map<string, string>();

export async function getLocalRecordingUrl(id: string): Promise<string | null> {
  const hit = recordingBlobUrlCache.get(id);
  if (hit) return hit;
  const blob = await getRecordingBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  recordingBlobUrlCache.set(id, url);
  return url;
}

export async function handleLocalApi(pathWithQuery: string, init?: RequestInit): Promise<unknown> {
  const method = (init?.method || 'GET').toUpperCase();
  const u = new URL(pathWithQuery, 'http://local.koepath');
  const pathname = u.pathname;
  const sp = u.searchParams;
  const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : {};
  const now = () => new Date().toISOString();
  const today = todayIsoDate();

  // /api/health
  if (pathname === '/api/health' && method === 'GET') {
    const s = getLocalSettingsObject();
    const media = await listLocalBooksMeta();
    const totalTracks = Object.values(media).reduce((a, m) => a + m.tracks.length, 0);
    return {
      ok: true,
      mode: 'standalone',
      app: 'KoePath',
      version: '2.0.0',
      serverTime: now(),
      today,
      textbookRoot: '手机本地离线库',
      textbookRootExists: true,
      totalTracks,
      bookCount: staticData.BOOKS.length,
      reminderEnabled: s.reminderEnabled,
      reminderTime: s.reminderTime,
      sundayReminderTime: s.sundayReminderTime,
    };
  }

  // /api/settings
  if (pathname === '/api/settings' && method === 'GET') {
    const s = getLocalSettingsObject();
    return { ...s, hasGeminiKey: Boolean(s.geminiApiKey), geminiApiKey: s.geminiApiKey ? '••••••••' : '' };
  }

  if (pathname === '/api/settings' && method === 'PATCH') {
    const patch = { ...body };
    if (patch.geminiApiKey === '••••••••') delete patch.geminiApiKey;
    const updated = mutateLocalState((st) => {
      const ts = now();
      for (const [k, v] of Object.entries(patch)) {
        const idx = st.settings.findIndex((r) => r.key === k);
        if (idx >= 0) st.settings[idx] = { key: k, value: String(v), updated_at: ts };
        else st.settings.push({ key: k, value: String(v), updated_at: ts });
      }
      return getLocalSettingsObject(st);
    });
    return {
      settings: { ...updated, hasGeminiKey: Boolean(updated.geminiApiKey), geminiApiKey: updated.geminiApiKey ? '••••••••' : '' },
      rescanned: null,
    };
  }

  if (pathname === '/api/rescan' && method === 'POST') {
    const media = await listLocalBooksMeta();
    const totalTracks = Object.values(media).reduce((a, m) => a + m.tracks.length, 0);
    return { textbookRoot: '手机本地离线库', exists: true, bookCount: staticData.BOOKS.length, totalTracks, scanMs: 5 };
  }

  // /api/dashboard
  if (pathname === '/api/dashboard' && method === 'GET') {
    const st = loadLocalState();
    const s = getLocalSettingsObject(st);
    const media = await listLocalBooksMeta();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(sp.get('date') || '') ? sp.get('date')! : today;
    const mode = sp.get('mode') || 'auto';
    const daily = computeDailyPlan(dateStr, { mode, jlptBranch: s.jlptBranch });

    const todayLog = st.daily_logs.find((l) => l.date === dateStr) || {
      date: dateStr,
      minutes: 0,
      mode: daily.mode,
      completed_tasks_json: '[]',
      checked_in: 0,
      note: '',
    };

    const totalMinutes = st.daily_logs.reduce((a, l) => a + (l.minutes || 0), 0);
    const streak = computeStreak(st.daily_logs, today);
    const mastered = st.track_progress.filter((t) => t.status === 'mastered').length;
    const practicing = st.track_progress.filter((t) => t.status === 'practicing').length;
    const flagged = st.track_progress.filter((t) => t.flagged === 1).length;
    const totalLibraryTracks = Object.values(media).reduce((a, m) => a + m.tracks.length, 0);
    const activePhrases = st.stuck_phrases.filter((p) => !p.deleted);
    const activeRecs = st.recordings.filter((r) => !r.deleted);
    const activeCustomVocab = st.custom_vocab.filter((c) => !c.deleted);

    const shadowMeta = media[daily.weekInfo.shadowBookId];
    const todayShadowTrackItems = shadowMeta
      ? daily.todayShadowTracks
          .map((num) => shadowMeta.tracks.find((t) => t.trackNum === num))
          .filter(Boolean)
      : [];

    const recentBooks = [...st.book_state]
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .slice(0, 3)
      .map((bs) => {
        const def = staticData.BOOKS.find((b) => b.id === bs.book_id);
        const lm = media[bs.book_id];
        return def
          ? {
              ...bs,
              title: def.title,
              tier: def.tier,
              coverUrl: lm?.coverDataUrl || null,
              pages: lm?.pdfPages || def.pages,
            }
          : null;
      })
      .filter(Boolean);

    return {
      today,
      standalone: true,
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
        daysStudied: st.daily_logs.filter((l) => l.minutes > 0 || l.checked_in).length,
        tracksMastered: mastered,
        tracksPracticing: practicing,
        tracksFlagged: flagged,
        totalLibraryTracks,
        weeksDone: st.week_progress.filter((w) => w.completed === 1).length,
        phrasesTotal: activePhrases.length,
        phrasesMastered: activePhrases.filter((p) => p.mastered === 1).length,
        recordingsTotal: activeRecs.length,
        monthlyRecordings: activeRecs.filter((r) => r.kind === 'monthly').length,
        vocabMastered: st.vocab_state.filter((v) => v.status === 'mastered').length,
        vocabTotal: staticData.COBOL_VOCAB.length + activeCustomVocab.length,
      },
      heatmap: st.daily_logs.map((l) => ({ date: l.date, minutes: l.minutes, checked_in: l.checked_in, mode: l.mode })),
      recentBooks,
      jlptBranch: s.jlptBranch,
      reminder: {
        enabled: s.reminderEnabled,
        time: s.reminderTime,
        sundayTime: s.sundayReminderTime,
      },
    };
  }

  // /api/daily-log
  if (pathname === '/api/daily-log' && method === 'POST') {
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : today;
    return mutateLocalState((st) => {
      const idx = st.daily_logs.findIndex((l) => l.date === dateStr);
      const ex = idx >= 0 ? st.daily_logs[idx] : null;
      let minutes = ex ? ex.minutes : 0;
      if (typeof body.addMinutes === 'number') minutes = Math.max(0, minutes + Math.round(body.addMinutes));
      if (typeof body.minutes === 'number') minutes = Math.max(0, Math.round(body.minutes));
      const mode = body.mode || ex?.mode || 'normal';
      let completedTasks: string[] = ex ? JSON.parse(ex.completed_tasks_json || '[]') : [];
      if (Array.isArray(body.completedTasks)) {
        completedTasks = body.completedTasks;
      } else if (body.toggleTaskId) {
        const id = String(body.toggleTaskId);
        completedTasks = completedTasks.includes(id)
          ? completedTasks.filter((x) => x !== id)
          : [...completedTasks, id];
      }
      const checkedIn =
        typeof body.checkedIn === 'boolean'
          ? body.checkedIn ? 1 : 0
          : ex
            ? ex.checked_in
            : minutes >= 15 || completedTasks.length >= 2 ? 1 : 0;
      const note = typeof body.note === 'string' ? body.note : ex?.note || '';
      const row = {
        date: dateStr,
        minutes,
        mode,
        completed_tasks_json: JSON.stringify(completedTasks),
        checked_in: checkedIn,
        note,
        updated_at: now(),
      };
      if (idx >= 0) st.daily_logs[idx] = row;
      else st.daily_logs.push(row);
      return { ok: true, date: dateStr, minutes, mode, completedTasks, checkedIn: Boolean(checkedIn), note };
    });
  }

  // /api/books
  if (pathname === '/api/books' && method === 'GET') {
    const st = loadLocalState();
    const media = await listLocalBooksMeta();
    const stateMap = new Map(st.book_state.map((b) => [b.book_id, b]));
    let totalTracks = 0;

    const books = staticData.BOOKS.map((def) => {
      const bs = stateMap.get(def.id);
      const lm = media[def.id];
      const prs = st.track_progress.filter((p) => p.book_id === def.id);
      const trackCount = lm?.tracks.length || 0;
      totalTracks += trackCount;
      const groups = Array.from(new Set((lm?.tracks || []).map((t) => t.group)));
      return {
        ...def,
        pages: lm?.pdfPages || def.pages,
        pdfExists: Boolean(lm?.hasPdf),
        pdfSize: lm?.pdfSize || 0,
        localPdfSaved: Boolean(lm?.hasPdf),
        localTrackCount: trackCount,
        localAudioBytes: lm?.totalAudioBytes || 0,
        extraPdfExists: Boolean(lm?.hasExtraPdf),
        hasCover: Boolean(lm?.coverDataUrl),
        coverUrl: lm?.coverDataUrl || null,
        trackCount,
        groups,
        lastPage: bs?.last_page || 1,
        lastTrackId: bs?.last_track_id || null,
        lastUpdated: bs?.updated_at || null,
        masteredCount: prs.filter((p) => p.status === 'mastered').length,
        practicingCount: prs.filter((p) => p.status === 'practicing').length,
        flaggedCount: prs.filter((p) => p.flagged === 1).length,
        totalPlays: prs.reduce((a, p) => a + (p.play_count || 0), 0),
      };
    });

    return {
      textbookRoot: '手机本地离线库（无需电脑开机）',
      standalone: true,
      hasBizRecommendImg: false,
      totalTracks,
      books,
    };
  }

  // /api/books/:id/state
  const mBookState = /^\/api\/books\/([^/]+)\/state$/.exec(pathname);
  if (mBookState && method === 'PATCH') {
    const bookId = decodeURIComponent(mBookState[1]);
    return mutateLocalState((st) => {
      const idx = st.book_state.findIndex((b) => b.book_id === bookId);
      const ex = idx >= 0 ? st.book_state[idx] : null;
      const lastPage = typeof body.lastPage === 'number' ? Math.max(1, Math.round(body.lastPage)) : ex?.last_page || 1;
      const lastTrackId = body.lastTrackId !== undefined ? body.lastTrackId : ex?.last_track_id || null;
      const row = { book_id: bookId, last_page: lastPage, last_track_id: lastTrackId, updated_at: now() };
      if (idx >= 0) st.book_state[idx] = row;
      else st.book_state.push(row);
      return { ok: true, bookId, lastPage, lastTrackId };
    });
  }

  // /api/books/:id/bookmarks
  const mBm = /^\/api\/books\/([^/]+)\/bookmarks$/.exec(pathname);
  if (mBm && method === 'POST') {
    const bookId = decodeURIComponent(mBm[1]);
    return mutateLocalState((st) => {
      const id = nextNumericId(st.pdf_bookmarks);
      const row = {
        id,
        book_id: bookId,
        page: Math.max(1, parseInt(body.page, 10) || 1),
        label: String(body.label || `第 ${body.page || 1} 页`).trim(),
        track_id: body.trackId || null,
        created_at: now(),
      };
      st.pdf_bookmarks.push(row);
      return row;
    });
  }

  const mDelBm = /^\/api\/bookmarks\/(\d+)$/.exec(pathname);
  if (mDelBm && method === 'DELETE') {
    const id = Number(mDelBm[1]);
    mutateLocalState((st) => {
      st.pdf_bookmarks = st.pdf_bookmarks.filter((b) => b.id !== id);
      st.tombstones = st.tombstones || {};
      st.tombstones.bookmarks = Array.from(new Set([...(st.tombstones.bookmarks || []), id]));
    });
    return { ok: true };
  }

  // /api/books/:id
  const mBook = /^\/api\/books\/([^/]+)$/.exec(pathname);
  if (mBook && method === 'GET') {
    const bookId = decodeURIComponent(mBook[1]);
    const def = staticData.BOOKS.find((b) => b.id === bookId);
    if (!def) throw new Error('Book not found');
    const st = loadLocalState();
    const lm = await getLocalBookMeta(bookId);
    const bs = st.book_state.find((b) => b.book_id === bookId);
    const progMap = new Map(st.track_progress.filter((p) => p.book_id === bookId).map((p) => [p.track_id, p]));
    const bookmarks = st.pdf_bookmarks
      .filter((b) => b.book_id === bookId && !b.deleted)
      .sort((a, b) => a.page - b.page || a.id - b.id);

    const tracks = (lm?.tracks || []).map((t) => {
      const p = progMap.get(t.id);
      return {
        ...t,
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

    return {
      standalone: true,
      book: {
        ...def,
        pages: lm?.pdfPages || def.pages,
        pdfExists: Boolean(lm?.hasPdf),
        pdfSize: lm?.pdfSize || 0,
        localPdfSaved: Boolean(lm?.hasPdf),
        localTrackCount: tracks.length,
        localAudioBytes: lm?.totalAudioBytes || 0,
        extraPdfExists: Boolean(lm?.hasExtraPdf),
        hasCover: Boolean(lm?.coverDataUrl),
        coverUrl: lm?.coverDataUrl || null,
        trackCount: tracks.length,
        groups: Array.from(new Set(tracks.map((t) => t.group))),
        lastPage: bs?.last_page || 1,
        lastTrackId: bs?.last_track_id || null,
      },
      bookmarks,
      tracks,
      shadowingSteps: staticData.SHADOWING_STEPS,
    };
  }

  // /api/search
  if (pathname === '/api/search' && method === 'GET') {
    const q = sp.get('q') || '';
    const results = await searchLocalTracks(q, 80);
    return { query: q, results };
  }

  // /api/tracks/flagged
  if (pathname === '/api/tracks/flagged' && method === 'GET') {
    const st = loadLocalState();
    const media = await listLocalBooksMeta();
    const items = st.track_progress
      .filter((r) => r.flagged === 1)
      .map((r) => {
        const def = staticData.BOOKS.find((b) => b.id === r.book_id);
        const tr = media[r.book_id]?.tracks.find((t) => t.id === r.track_id);
        const rel = r.track_id.includes('::') ? r.track_id.split('::')[1] : r.track_id;
        return {
          ...(tr || {
            id: r.track_id,
            bookId: r.book_id,
            seq: 1,
            trackNum: 1,
            name: rel.split('/').pop() || rel,
            title: (rel.split('/').pop() || rel).replace(/\.mp3$/i, ''),
            rel,
            group: '已同步标红',
            size: 0,
            estSec: 0,
            isPart4: false,
            isPron: false,
            isStrategy: false,
            isRecommended: true,
          }),
          bookTitle: def?.title || r.book_id,
          scoreTotal: r.score_total,
          status: r.status,
          note: r.note,
        };
      });
    return { items };
  }

  // /api/track-progress
  if (pathname === '/api/track-progress' && method === 'PATCH') {
    const trackId = String(body.trackId || '');
    const bookId = body.bookId || trackId.split('::')[0] || '';
    return mutateLocalState((st) => {
      const idx = st.track_progress.findIndex((p) => p.track_id === trackId);
      const ex = idx >= 0 ? st.track_progress[idx] : null;
      const steps = body.steps !== undefined ? body.steps : ex ? JSON.parse(ex.steps_json || '{}') : {};
      const scoreAccuracy = typeof body.scoreAccuracy === 'number' ? Math.max(0, Math.min(4, body.scoreAccuracy)) : ex?.score_accuracy || 0;
      const scorePronunciation = typeof body.scorePronunciation === 'number' ? Math.max(0, Math.min(4, body.scorePronunciation)) : ex?.score_pronunciation || 0;
      const scoreFluency = typeof body.scoreFluency === 'number' ? Math.max(0, Math.min(4, body.scoreFluency)) : ex?.score_fluency || 0;
      const scoreTotal = scoreAccuracy + scorePronunciation + scoreFluency;
      let status: 'todo' | 'practicing' | 'mastered' = body.status || ex?.status || 'todo';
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

      const row = {
        track_id: trackId,
        book_id: bookId,
        status,
        flagged,
        play_count: playCount,
        steps_json: JSON.stringify(steps),
        score_accuracy: scoreAccuracy,
        score_pronunciation: scorePronunciation,
        score_fluency: scoreFluency,
        score_total: scoreTotal,
        linked_page: linkedPage,
        loop_a: loopA,
        loop_b: loopB,
        note,
        updated_at: now(),
      };
      if (idx >= 0) st.track_progress[idx] = row;
      else st.track_progress.push(row);

      return {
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
      };
    });
  }

  // /api/plan
  if (pathname === '/api/plan' && method === 'GET') {
    const st = loadLocalState();
    const wm = new Map(st.week_progress.map((w) => [w.week, w]));
    const km = new Map(st.kpi_progress.map((k) => [k.kpi_id, Boolean(k.completed)]));
    return {
      startDate: staticData.PLAN_START,
      endDate: staticData.PLAN_END,
      onboardingTarget: staticData.ONBOARDING_TARGET,
      currentWeek: computeDailyPlan(today).week,
      phases: staticData.PHASES.map((p) => ({
        ...p,
        kpis: p.kpis.map((k) => ({ ...k, completed: Boolean(km.get(k.id)) })),
      })),
      weeks: staticData.WEEKS_42.map((w) => {
        const wp = wm.get(w.week);
        return { ...w, completed: Boolean(wp?.completed), note: wp?.note || '' };
      }),
      shadowingSteps: staticData.SHADOWING_STEPS,
      blindSpots: staticData.LISTENING_BLIND_SPOTS,
      pitfalls: staticData.PITFALLS,
    };
  }

  const mWeek = /^\/api\/plan\/week\/(\d+)$/.exec(pathname);
  if (mWeek && method === 'PATCH') {
    const week = Number(mWeek[1]);
    return mutateLocalState((st) => {
      const idx = st.week_progress.findIndex((w) => w.week === week);
      const ex = idx >= 0 ? st.week_progress[idx] : null;
      const completed = typeof body.completed === 'boolean' ? (body.completed ? 1 : 0) : ex?.completed || 0;
      const note = typeof body.note === 'string' ? body.note : ex?.note || '';
      const row = { week, completed, note, updated_at: now() };
      if (idx >= 0) st.week_progress[idx] = row;
      else st.week_progress.push(row);
      return { ok: true, week, completed: Boolean(completed), note };
    });
  }

  const mKpi = /^\/api\/plan\/kpi\/([^/]+)$/.exec(pathname);
  if (mKpi && method === 'PATCH') {
    const kpiId = decodeURIComponent(mKpi[1]);
    const completed = body.completed ? 1 : 0;
    mutateLocalState((st) => {
      const idx = st.kpi_progress.findIndex((k) => k.kpi_id === kpiId);
      const row = { kpi_id: kpiId, completed, updated_at: now() };
      if (idx >= 0) st.kpi_progress[idx] = row;
      else st.kpi_progress.push(row);
    });
    return { ok: true, kpiId, completed: Boolean(completed) };
  }

  // /api/cobol-hub
  if (pathname === '/api/cobol-hub' && method === 'GET') {
    const st = loadLocalState();
    const s = getLocalSettingsObject(st);
    const vm = new Map(st.vocab_state.map((v) => [v.vocab_id, v]));
    const custom = st.custom_vocab
      .filter((c) => !c.deleted)
      .map((c) => ({ id: c.id, jp: c.jp, kana: c.kana, zh: c.zh, cat: c.cat, pitch: c.pitch, example: c.example, exampleZh: c.example_zh, isCustom: true }));
    const vocab = [...custom, ...staticData.COBOL_VOCAB].map((v) => {
      const vs = vm.get(v.id);
      return { ...v, status: vs?.status || 'new', reviewCount: vs?.review_count || 0 };
    });
    const am = new Map(st.interview_answers.map((a) => [a.question_id, a]));
    const questions = staticData.INTERVIEW_QUESTIONS.map((q) => {
      const a = am.get(q.id);
      return { ...q, draft: a?.draft || '', practiceCount: a?.practice_count || 0, confidence: a?.confidence || 0 };
    });
    return {
      vocab,
      scripts: [...st.interview_scripts].sort((a, b) => a.key.localeCompare(b.key)),
      questions,
      aiPrompts: staticData.AI_PROMPTS,
      arrivalScenes: staticData.ARRIVAL_SCENES,
      hasGeminiKey: Boolean(s.geminiApiKey),
    };
  }

  if (pathname === '/api/vocab/custom' && method === 'POST') {
    const id = 'cv_' + Math.random().toString(16).slice(2, 12);
    mutateLocalState((st) => {
      st.custom_vocab.unshift({
        id,
        jp: String(body.jp || '').trim(),
        kana: String(body.kana || '').trim(),
        zh: String(body.zh || '').trim(),
        cat: String(body.cat || '自定义').trim(),
        pitch: String(body.pitch || '').trim(),
        example: String(body.example || '').trim(),
        example_zh: String(body.exampleZh || '').trim(),
        created_at: now(),
      });
    });
    return { ok: true, id };
  }

  const mDelCv = /^\/api\/vocab\/custom\/([^/]+)$/.exec(pathname);
  if (mDelCv && method === 'DELETE') {
    const id = decodeURIComponent(mDelCv[1]);
    mutateLocalState((st) => {
      st.custom_vocab = st.custom_vocab.filter((c) => c.id !== id);
      st.vocab_state = st.vocab_state.filter((v) => v.vocab_id !== id);
      st.tombstones = st.tombstones || {};
      st.tombstones.custom_vocab = Array.from(new Set([...(st.tombstones.custom_vocab || []), id]));
    });
    return { ok: true };
  }

  const mVocab = /^\/api\/vocab\/([^/]+)$/.exec(pathname);
  if (mVocab && method === 'PATCH') {
    const id = decodeURIComponent(mVocab[1]);
    const status = ['new', 'fuzzy', 'mastered'].includes(body.status) ? body.status : 'fuzzy';
    return mutateLocalState((st) => {
      const idx = st.vocab_state.findIndex((v) => v.vocab_id === id);
      const count = (idx >= 0 ? st.vocab_state[idx].review_count : 0) + 1;
      const row = { vocab_id: id, status, review_count: count, updated_at: now() };
      if (idx >= 0) st.vocab_state[idx] = row;
      else st.vocab_state.push(row);
      return { ok: true, id, status, reviewCount: count };
    });
  }

  const mScript = /^\/api\/scripts\/([^/]+)$/.exec(pathname);
  if (mScript && method === 'PUT') {
    const key = decodeURIComponent(mScript[1]);
    return mutateLocalState((st) => {
      const idx = st.interview_scripts.findIndex((s) => s.key === key);
      const ex = idx >= 0 ? st.interview_scripts[idx] : null;
      const row = {
        key,
        title: String(body.title || ex?.title || key),
        target_sec: parseInt(body.targetSec || ex?.target_sec || 90, 10),
        content: String(body.content ?? ''),
        updated_at: now(),
      };
      if (idx >= 0) st.interview_scripts[idx] = row;
      else st.interview_scripts.push(row);
      return { ok: true, ...row };
    });
  }

  const mQ = /^\/api\/questions\/([^/]+)$/.exec(pathname);
  if (mQ && method === 'PATCH') {
    const qid = decodeURIComponent(mQ[1]);
    return mutateLocalState((st) => {
      const idx = st.interview_answers.findIndex((a) => a.question_id === qid);
      const ex = idx >= 0 ? st.interview_answers[idx] : null;
      const row = {
        question_id: qid,
        draft: typeof body.draft === 'string' ? body.draft : ex?.draft || '',
        practice_count: (ex?.practice_count || 0) + (body.incrementPractice ? 1 : 0),
        confidence: typeof body.confidence === 'number' ? Math.max(0, Math.min(5, body.confidence)) : ex?.confidence || 0,
        updated_at: now(),
      };
      if (idx >= 0) st.interview_answers[idx] = row;
      else st.interview_answers.push(row);
      return { ok: true, questionId: qid, draft: row.draft, practiceCount: row.practice_count, confidence: row.confidence };
    });
  }

  // Direct client-side Gemini Role-Play when standalone on 4G/5G!
  if (pathname === '/api/ai/chat' && method === 'POST') {
    const s = getLocalSettingsObject();
    if (!s.geminiApiKey) throw new Error('请先在「账号与同步 → 设置」填写 Gemini API Key，或点一键复制使用。');
    const model = s.geminiModel || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(s.geminiApiKey)}`;
    const contents = (body.messages || []).map((m: { role: string; text: string }) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '') }],
    }));
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: body.systemPrompt ? { parts: [{ text: String(body.systemPrompt) }] } : undefined,
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 900 },
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || 'Gemini API 请求失败');
    const reply = data?.candidates?.[0]?.content?.parts?.map((p: { text: string }) => p.text).join('') || '';
    return { reply };
  }

  // /api/phrases
  if (pathname === '/api/phrases' && method === 'GET') {
    const st = loadLocalState();
    const rows = st.stuck_phrases
      .filter((p) => !p.deleted)
      .sort((a, b) => a.mastered - b.mastered || b.id - a.id)
      .map((p) => ({ ...p, mastered: Boolean(p.mastered) }));
    return { phrases: rows, blindSpots: staticData.LISTENING_BLIND_SPOTS };
  }

  if (pathname === '/api/phrases' && method === 'POST') {
    return mutateLocalState((st) => {
      const id = nextNumericId(st.stuck_phrases);
      const ts = now();
      const row = {
        id,
        jp: String(body.jp || '').trim(),
        kana: String(body.kana || '').trim(),
        zh: String(body.zh || '').trim(),
        better_jp: String(body.betterJp || body.better_jp || '').trim(),
        category: String(body.category || 'contraction'),
        source: String(body.source || '').trim(),
        book_id: body.bookId || null,
        track_id: body.trackId || null,
        page: body.page ? parseInt(body.page, 10) : null,
        mastered: 0,
        note: String(body.note || '').trim(),
        created_at: ts,
        updated_at: ts,
      };
      st.stuck_phrases.unshift(row);
      return { ...row, mastered: false };
    });
  }

  const mPhrase = /^\/api\/phrases\/(\d+)$/.exec(pathname);
  if (mPhrase && method === 'PATCH') {
    const id = Number(mPhrase[1]);
    return mutateLocalState((st) => {
      const ex = st.stuck_phrases.find((p) => p.id === id);
      if (!ex) throw new Error('Not found');
      if (body.jp !== undefined) ex.jp = String(body.jp);
      if (body.kana !== undefined) ex.kana = String(body.kana);
      if (body.zh !== undefined) ex.zh = String(body.zh);
      if (body.better_jp !== undefined) ex.better_jp = String(body.better_jp);
      if (body.betterJp !== undefined) ex.better_jp = String(body.betterJp);
      if (body.category !== undefined) ex.category = String(body.category);
      if (body.source !== undefined) ex.source = String(body.source);
      if (typeof body.mastered === 'boolean') ex.mastered = body.mastered ? 1 : 0;
      if (body.note !== undefined) ex.note = String(body.note);
      ex.updated_at = now();
      return { ...ex, mastered: Boolean(ex.mastered) };
    });
  }

  if (mPhrase && method === 'DELETE') {
    const id = Number(mPhrase[1]);
    mutateLocalState((st) => {
      st.stuck_phrases = st.stuck_phrases.filter((p) => p.id !== id);
      st.tombstones = st.tombstones || {};
      st.tombstones.phrases = Array.from(new Set([...(st.tombstones.phrases || []), id]));
    });
    return { ok: true };
  }

  // /api/recordings
  if (pathname === '/api/recordings' && method === 'GET') {
    const st = loadLocalState();
    const trackId = sp.get('trackId');
    const kind = sp.get('kind');
    let rows = st.recordings.filter((r) => !r.deleted);
    if (trackId) rows = rows.filter((r) => r.track_id === trackId);
    else if (kind) rows = rows.filter((r) => r.kind === kind);
    rows = [...rows].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

    const hydrated = await Promise.all(
      rows.map(async (r) => ({
        ...r,
        url: (await getLocalRecordingUrl(r.id)) || `local-rec://${r.id}`,
      }))
    );
    return { monthlySlots: staticData.MONTHLY_SLOTS, recordings: hydrated };
  }

  if (pathname === '/api/recordings' && method === 'POST') {
    const mimeType = String(body.mimeType || 'audio/webm');
    const blob = base64ToBlob(String(body.dataBase64 || ''), mimeType);
    let ext = '.webm';
    if (mimeType.includes('mp4') || mimeType.includes('m4a') || mimeType.includes('aac')) ext = '.m4a';
    else if (mimeType.includes('ogg')) ext = '.ogg';
    else if (mimeType.includes('wav')) ext = '.wav';
    else if (mimeType.includes('mpeg') || mimeType.includes('mp3')) ext = '.mp3';

    const id = `rec_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const kind = (['track', 'monologue', 'monthly'].includes(body.kind) ? body.kind : 'monologue') as 'track' | 'monologue' | 'monthly';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : today;
    const monthKey = body.monthKey ? String(body.monthKey) : date.slice(0, 7);
    const filename = kind === 'monthly' ? `${monthKey}_${id}${ext}` : `${date}_${id}${ext}`;
    const title = String(body.title || (kind === 'monthly' ? `${monthKey} 自我介绍对比` : `${date} 口语录音`)).trim();

    await putRecordingBlob(id, blob);
    const url = URL.createObjectURL(blob);
    recordingBlobUrlCache.set(id, url);

    const row = {
      id,
      kind,
      title,
      book_id: body.bookId || null,
      track_id: body.trackId || null,
      month_key: kind === 'monthly' ? monthKey : null,
      date,
      filename,
      mime_type: mimeType,
      duration_sec: Number(body.durationSec || 0),
      size_bytes: blob.size,
      score_total: typeof body.scoreTotal === 'number' ? body.scoreTotal : null,
      note: String(body.note || '').trim(),
      created_at: now(),
      cloud_path: null,
    };
    mutateLocalState((st) => {
      st.recordings.unshift(row);
    });
    return { ...row, url };
  }

  const mDelRec = /^\/api\/recordings\/([^/]+)$/.exec(pathname);
  if (mDelRec && method === 'DELETE') {
    const id = decodeURIComponent(mDelRec[1]);
    await deleteRecordingBlob(id);
    if (recordingBlobUrlCache.has(id)) {
      URL.revokeObjectURL(recordingBlobUrlCache.get(id)!);
      recordingBlobUrlCache.delete(id);
    }
    mutateLocalState((st) => {
      st.recordings = st.recordings.filter((r) => r.id !== id);
      st.tombstones = st.tombstones || {};
      st.tombstones.recordings = Array.from(new Set([...(st.tombstones.recordings || []), id]));
    });
    return { ok: true };
  }

  // /api/backup/export & import
  if (pathname === '/api/backup/export' && method === 'GET') {
    return loadLocalState();
  }
  if (pathname === '/api/backup/import' && method === 'POST') {
    saveLocalState(body as SyncPayload);
    return { ok: true };
  }

  // /api/network (standalone mode returns null gracefully)
  if (pathname === '/api/network' && method === 'GET') {
    return null;
  }

  if (pathname.startsWith('/api/offline-pack/')) {
    return { week: 1, label: '连接电脑 Wi-Fi 后可按周拉取', count: 0, totalBytes: 0, items: [] };
  }

  throw new Error(`当前为手机独立离线模式，不支持操作：${pathname}`);
}
