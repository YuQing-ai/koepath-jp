import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  apiFetch,
  getRuntimeMode,
  getServerBase,
  isCapacitorNative,
  onDataMutated,
  probeServerMode,
  resolveBestAudioUrl,
  subscribeRuntimeMode,
  type RuntimeMode,
} from '../lib/api';
import {
  getLastSyncAt,
  getSupabaseClient,
  getSupabaseConfig,
  ingestSupabaseConfigFromUrl,
  runCloudSync,
} from '../lib/cloudSync';
import { syncNativeReminders } from '../lib/nativeNotifications';
import { playChime } from '../lib/chime';
import { getLocalTodayStr } from '../lib/format';
import type { NavTab, SettingsData, StudioTarget, TrackItem, TrackProgress } from '../types';

export type LoopMode = 'none' | 'single' | 'next';
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

interface FocusTimerState {
  running: boolean;
  totalSec: number;
  remainingSec: number;
  label: string;
}

interface ToastItem {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'warn';
}

interface AppContextValue {
  activeTab: NavTab;
  setActiveTab: (t: NavTab) => void;
  studioTarget: StudioTarget;
  openInStudio: (target: StudioTarget) => void;
  cobolSubTab: string;
  setCobolSubTab: (t: string) => void;
  vaultSubTab: string;
  setVaultSubTab: (t: string) => void;
  vaultSlotKey: string | null;
  setVaultSlotKey: (k: string | null) => void;
  planHighlightWeek: number | null;
  setPlanHighlightWeek: (w: number | null) => void;

  // Settings & theme
  settings: SettingsData | null;
  refreshSettings: () => Promise<void>;
  saveSettings: (patch: Partial<SettingsData>) => Promise<void>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Dual-mode runtime (PC server vs 100% standalone phone)
  runtimeMode: RuntimeMode;
  serverConnected: boolean;
  reprobeServer: () => Promise<RuntimeMode>;
  serverModalOpen: boolean;
  setServerModalOpen: (v: boolean) => void;

  // Cloud account & two-way sync (Supabase — any email!)
  cloudConfigured: boolean;
  cloudUser: User | null;
  syncStatus: SyncStatus;
  lastSyncAt: string | null;
  syncError: string | null;
  syncNow: (silent?: boolean) => Promise<void>;
  refreshCloudAuth: () => Promise<void>;
  signOutCloud: () => Promise<void>;

  // Global toast
  toast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
  toasts: ToastItem[];

  // Audio player engine
  currentTrack: TrackItem | null;
  queue: TrackItem[];
  queueBookTitle: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  volume: number;
  loopMode: LoopMode;
  loopA: number | null;
  loopB: number | null;
  loopDelaySec: number;
  abActive: boolean;
  waitingLoopDelay: boolean;
  audioError: string | null;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  playTrack: (track: TrackItem, queue?: TrackItem[], bookTitle?: string, autoPlay?: boolean, initialSpeed?: number) => void;
  togglePlay: () => void;
  pauseAudio: () => void;
  seekTo: (sec: number) => void;
  skipBy: (delta: number) => void;
  setSpeed: (s: number) => void;
  setVolume: (v: number) => void;
  setLoopMode: (m: LoopMode) => void;
  setLoopA: (t: number | null) => void;
  setLoopB: (t: number | null) => void;
  setAbActive: (v: boolean) => void;
  clearAbLoop: () => void;
  setLoopDelaySec: (s: number) => void;
  playNext: () => void;
  playPrev: () => void;
  updateCurrentTrackProgress: (p: TrackProgress) => void;

  // Focus timer (logs minutes to today's daily_logs!)
  timer: FocusTimerState;
  startTimer: (minutes: number, label?: string) => void;
  toggleTimer: () => void;
  resetTimer: (minutes?: number) => void;
  logMinutesNow: (minutes: number) => Promise<void>;
  dashboardVersion: number;
  bumpDashboard: () => void;

  // Reminder alert
  reminderVisible: boolean;
  reminderMessage: string;
  dismissReminder: () => void;
  triggerTestReminder: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialTab = (() => {
    const p = new URLSearchParams(window.location.search).get('tab');
    if (p && ['dashboard', 'library', 'studio', 'plan', 'cobol', 'vault', 'settings'].includes(p)) {
      return p as NavTab;
    }
    return 'dashboard';
  })();

  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [studioTarget, setStudioTarget] = useState<StudioTarget>({ bookId: 'shadow-1', page: 14 });
  const [cobolSubTab, setCobolSubTab] = useState<string>('vocab');
  const [vaultSubTab, setVaultSubTab] = useState<string>('timeline');
  const [vaultSlotKey, setVaultSlotKey] = useState<string | null>(null);
  const [planHighlightWeek, setPlanHighlightWeek] = useState<number | null>(null);

  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('koepath_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>(() => getRuntimeMode());
  const [serverModalOpen, setServerModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dashboardVersion, setDashboardVersion] = useState(0);

  // Cloud account & sync state
  const [cloudConfigured, setCloudConfigured] = useState<boolean>(() => Boolean(getSupabaseConfig().url && getSupabaseConfig().anonKey));
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncAt());
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const debounceSyncRef = useRef<number | null>(null);
  const cloudUserRef = useRef<User | null>(null);
  cloudUserRef.current = cloudUser;

  // Audio states
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceConnectedRef = useRef(false);
  const loopTimeoutRef = useRef<number | null>(null);

  const [currentTrack, setCurrentTrack] = useState<TrackItem | null>(null);
  const [queue, setQueue] = useState<TrackItem[]>([]);
  const [queueBookTitle, setQueueBookTitle] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeedState] = useState(1.0);
  const [volume, setVolumeState] = useState(1.0);
  const [loopMode, setLoopMode] = useState<LoopMode>('next');
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [abActive, setAbActive] = useState(false);
  const [loopDelaySec, setLoopDelaySec] = useState(0);
  const [waitingLoopDelay, setWaitingLoopDelay] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const abRef = useRef({ loopA, loopB, abActive, loopDelaySec, loopMode, waiting: false });
  abRef.current = { loopA, loopB, abActive, loopDelaySec, loopMode, waiting: waitingLoopDelay };
  const queueRef = useRef({ queue, currentTrack, queueBookTitle });
  queueRef.current = { queue, currentTrack, queueBookTitle };

  // Focus timer
  const [timer, setTimer] = useState<FocusTimerState>({
    running: false,
    totalSec: 25 * 60,
    remainingSec: 25 * 60,
    label: 'Shadowing 专注',
  });
  const elapsedUnloggedRef = useRef(0);

  // Reminders
  const [reminderVisible, setReminderVisible] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');
  const lastRemindedKeyRef = useRef<string>(localStorage.getItem('koepath_last_reminded') || '');

  const toast = useCallback((text: string, kind: 'info' | 'success' | 'warn' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const bumpDashboard = useCallback(() => setDashboardVersion((v) => v + 1), []);

  // Subscribe to runtimeMode switches (server <-> standalone)
  useEffect(() => {
    const unsub = subscribeRuntimeMode((m) => setRuntimeMode(m));
    return unsub;
  }, []);

  // Ingest Supabase config if opened via PC pairing QR code (?sb_url=...&sb_key=...)
  useEffect(() => {
    if (ingestSupabaseConfigFromUrl()) {
      setCloudConfigured(true);
      toast('已自动导入云同步配置！现在用邮箱登录即可跨端同步', 'success');
    }
  }, [toast]);

  // Apply theme class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('koepath_theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0A111D' : '#0F2942');
  }, [theme]);

  // Register Service Worker for PWA & offline commute caching
  useEffect(() => {
    if ('serviceWorker' in navigator && !isCapacitorNative()) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    const m = await probeServerMode(false);
    setRuntimeMode(m);
    try {
      const s = await apiFetch<SettingsData>('/api/settings');
      setSettings(s);
      if (s.defaultSpeed && Number.isFinite(s.defaultSpeed)) {
        setSpeedState(s.defaultSpeed);
      }
      // Keep native Android offline alarms synced automatically
      if (isCapacitorNative()) {
        syncNativeReminders({
          enabled: s.reminderEnabled,
          weekdayTime: s.reminderTime,
          sundayTime: s.sundayReminderTime,
          monthlyEnabled: s.monthlyReminderEnabled,
        }).catch(() => {});
      }
    } catch {}
  }, []);

  const reprobeServer = useCallback(async () => {
    const m = await probeServerMode(true);
    setRuntimeMode(m);
    await refreshSettings();
    bumpDashboard();
    return m;
  }, [refreshSettings, bumpDashboard]);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const saveSettings = useCallback(
    async (patch: Partial<SettingsData>) => {
      const res = await apiFetch<{ settings: SettingsData }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setSettings(res.settings);
      if (patch.theme) setTheme(patch.theme);
      if (
        isCapacitorNative() &&
        (patch.reminderEnabled !== undefined ||
          patch.reminderTime !== undefined ||
          patch.sundayReminderTime !== undefined ||
          patch.monthlyReminderEnabled !== undefined)
      ) {
        const nr = await syncNativeReminders({
          enabled: res.settings.reminderEnabled,
          weekdayTime: res.settings.reminderTime,
          sundayTime: res.settings.sundayReminderTime,
          monthlyEnabled: res.settings.monthlyReminderEnabled,
        });
        if (nr.supported && res.settings.reminderEnabled && !nr.granted) {
          toast('请在手机系统设置中允许 KoePath 发送通知', 'warn');
        }
      }
      bumpDashboard();
    },
    [bumpDashboard, toast]
  );

  // ---------- Cloud Auth & Auto-Sync (Supabase) ----------
  const syncNow = useCallback(
    async (silent = false) => {
      if (syncingRef.current) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        if (!silent) toast('当前离线，进度已安全保存在本机，联网后将自动同步', 'info');
        return;
      }
      const sb = getSupabaseClient();
      if (!sb) return;
      syncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const mode = getRuntimeMode();
        const res = await runCloudSync({
          useServer: mode === 'server',
          serverBase: getServerBase(),
        });
        setLastSyncAt(res.syncedAt);
        setSyncStatus('synced');
        await refreshSettings();
        bumpDashboard();
        if (!silent) {
          const recMsg =
            res.uploadedRecs || res.downloadedRecs
              ? `（录音上传 ${res.uploadedRecs} / 下载 ${res.downloadedRecs}）`
              : '';
          toast(`云端双向同步完成 ✓${recMsg}`, 'success');
        }
      } catch (e) {
        const msg = (e as Error).message || '同步失败';
        setSyncStatus('error');
        setSyncError(msg);
        if (!silent) toast(`同步失败：${msg}`, 'warn');
      } finally {
        syncingRef.current = false;
      }
    },
    [bumpDashboard, refreshSettings, toast]
  );

  const refreshCloudAuth = useCallback(async () => {
    const cfg = getSupabaseConfig();
    const configured = Boolean(cfg.url && cfg.anonKey);
    setCloudConfigured(configured);
    if (!configured) {
      setCloudUser(null);
      setSyncStatus('idle');
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      setCloudUser(data.session?.user || null);
    } catch {
      setCloudUser(null);
    }
  }, []);

  const signOutCloud = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut().catch(() => {});
    setCloudUser(null);
    setSyncStatus('idle');
    setSyncError(null);
    toast('已退出云端账号（本机学习记录仍保留）', 'info');
  }, [toast]);

  // Listen to Supabase auth state + initial silent sync on boot
  useEffect(() => {
    refreshCloudAuth().then(() => {
      const sb = getSupabaseClient();
      if (!sb) return;
      sb.auth.getSession().then(({ data }) => {
        if (data.session?.user && navigator.onLine) {
          syncNow(true);
        }
      });
    });
    const sb = getSupabaseClient();
    if (!sb) return;
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      setCloudUser(session?.user || null);
    });
    return () => sub.subscription.unsubscribe();
  }, [cloudConfigured, refreshCloudAuth, syncNow]);

  // Debounced auto-push 3s after ANY local mutation when logged in
  useEffect(() => {
    onDataMutated(() => {
      if (!cloudUserRef.current) return;
      if (debounceSyncRef.current) window.clearTimeout(debounceSyncRef.current);
      debounceSyncRef.current = window.setTimeout(() => {
        if (navigator.onLine && cloudUserRef.current) {
          syncNow(true);
        } else {
          setSyncStatus('offline');
        }
      }, 3000);
    });
    return () => {
      onDataMutated(null);
      if (debounceSyncRef.current) window.clearTimeout(debounceSyncRef.current);
    };
  }, [syncNow]);

  // Periodic pull every 60s + on network reconnect / tab resume
  useEffect(() => {
    if (!cloudUser) return;
    const onOnline = () => syncNow(true);
    const onVis = () => { if (document.visibilityState === 'visible' && navigator.onLine) syncNow(true); };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) syncNow(true);
    }, 60_000);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(id);
    };
  }, [cloudUser, syncNow]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify({ theme: next }) }).catch(() => {});
      return next;
    });
  }, []);

  const openInStudio = useCallback((target: StudioTarget) => {
    setStudioTarget({ ...target });
    setActiveTab('studio');
  }, []);

  // Ensure Web Audio analyser is hooked safely
  const ensureAnalyser = useCallback(() => {
    const el = audioRef.current;
    if (!el || sourceConnectedRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      const src = ctx.createMediaElementSource(el);
      src.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceConnectedRef.current = true;
    } catch {}
  }, []);

  const clearPendingLoopTimeout = useCallback(() => {
    if (loopTimeoutRef.current !== null) {
      window.clearTimeout(loopTimeoutRef.current);
      loopTimeoutRef.current = null;
    }
    setWaitingLoopDelay(false);
  }, []);

  const playTrack = useCallback(
    (track: TrackItem, newQueue?: TrackItem[], bookTitle?: string, autoPlay = true, initialSpeed?: number) => {
      clearPendingLoopTimeout();
      setAudioError(null);
      setCurrentTrack(track);
      if (newQueue) setQueue(newQueue);
      if (bookTitle !== undefined) setQueueBookTitle(bookTitle);

      if (track.progress?.loopA != null && track.progress?.loopB != null && track.progress.loopB > track.progress.loopA) {
        setLoopA(track.progress.loopA);
        setLoopB(track.progress.loopB);
        setAbActive(false);
      } else {
        setLoopA(null);
        setLoopB(null);
        setAbActive(false);
      }

      (async () => {
        const el = audioRef.current;
        if (!el) return;
        const url = await resolveBestAudioUrl(track.id);
        if (!url) {
          setIsPlaying(false);
          setAudioError('该音轨尚未导入本机离线库，请点「导入/拉取教材」添加 MP3。');
          return;
        }
        el.crossOrigin = url.startsWith('blob:') ? null : 'anonymous';
        const resolvedHref = url.startsWith('blob:') ? url : new URL(url, window.location.href).href;
        if (el.src !== resolvedHref) {
          el.src = url;
          el.load();
        }
        const nextSpeed = initialSpeed ?? speed;
        if (initialSpeed !== undefined) setSpeedState(initialSpeed);
        el.playbackRate = nextSpeed;
        (el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
        (el as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
        el.volume = volume;

        if (autoPlay) {
          ensureAnalyser();
          if (audioCtxRef.current?.state === 'suspended') {
            audioCtxRef.current.resume().catch(() => {});
          }
          el.play().catch((err) => {
            setIsPlaying(false);
            if (err?.name !== 'AbortError') {
              setAudioError('音频未能自动播放，请点击播放按钮。');
            }
          });
          apiFetch('/api/track-progress', {
            method: 'PATCH',
            body: JSON.stringify({ trackId: track.id, bookId: track.bookId, incrementPlay: true }),
          }).catch(() => {});
          apiFetch(`/api/books/${encodeURIComponent(track.bookId)}/state`, {
            method: 'PATCH',
            body: JSON.stringify({ lastTrackId: track.id }),
          }).catch(() => {});
        }
      })();

      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: bookTitle || queueRef.current.queueBookTitle || 'KoePath 日语口语',
            album: track.group || '42周蜕变规划',
            artwork: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          });
        } catch {}
      }
    },
    [clearPendingLoopTimeout, ensureAnalyser, speed, volume]
  );

  const playNext = useCallback(() => {
    const { queue: q, currentTrack: cur, queueBookTitle: bt } = queueRef.current;
    if (!cur || q.length === 0) return;
    const idx = q.findIndex((t) => t.id === cur.id);
    if (idx >= 0 && idx + 1 < q.length) {
      playTrack(q[idx + 1], undefined, bt, true);
    }
  }, [playTrack]);

  const playPrev = useCallback(() => {
    const { queue: q, currentTrack: cur, queueBookTitle: bt } = queueRef.current;
    const el = audioRef.current;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      return;
    }
    if (!cur || q.length === 0) return;
    const idx = q.findIndex((t) => t.id === cur.id);
    if (idx > 0) {
      playTrack(q[idx - 1], undefined, bt, true);
    }
  }, [playTrack]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    clearPendingLoopTimeout();
    if (el.paused) {
      ensureAnalyser();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      el.play().catch((err) => setAudioError(err?.message || '播放失败'));
    } else {
      el.pause();
    }
  }, [clearPendingLoopTimeout, currentTrack, ensureAnalyser]);

  const pauseAudio = useCallback(() => {
    clearPendingLoopTimeout();
    audioRef.current?.pause();
  }, [clearPendingLoopTimeout]);

  const seekTo = useCallback(
    (sec: number) => {
      const el = audioRef.current;
      if (!el) return;
      clearPendingLoopTimeout();
      const clamped = Math.max(0, Math.min(el.duration || duration || 0, sec));
      el.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [clearPendingLoopTimeout, duration]
  );

  const skipBy = useCallback(
    (delta: number) => {
      const el = audioRef.current;
      if (!el) return;
      seekTo((el.currentTime || 0) + delta);
    },
    [seekTo]
  );

  const setSpeed = useCallback((s: number) => {
    const clamped = Math.max(0.5, Math.min(2.0, Number(s.toFixed(2))));
    setSpeedState(clamped);
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
      (audioRef.current as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    }
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
  }, []);

  const clearAbLoop = useCallback(() => {
    clearPendingLoopTimeout();
    setLoopA(null);
    setLoopB(null);
    setAbActive(false);
  }, [clearPendingLoopTimeout]);

  const updateCurrentTrackProgress = useCallback((p: TrackProgress) => {
    setCurrentTrack((prev) => (prev ? { ...prev, progress: p } : prev));
    setQueue((prev) => prev.map((t) => (t.id === queueRef.current.currentTrack?.id ? { ...t, progress: p } : t)));
  }, []);

  // Create persistent HTMLAudioElement once
  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    audioRef.current = el;

    const onPlay = () => { setIsPlaying(true); setAudioError(null); };
    const onPause = () => setIsPlaying(false);
    const onLoaded = () => setDuration(el.duration || 0);
    const onError = () => {
      setIsPlaying(false);
      setAudioError('无法加载音频：请将本书 MP3 导入本机离线库，或连接电脑 Wi-Fi。');
    };
    const onTime = () => {
      setCurrentTime(el.currentTime || 0);
      const st = abRef.current;
      if (st.abActive && st.loopA !== null && st.loopB !== null && st.loopB > st.loopA + 0.15 && !st.waiting) {
        if (el.currentTime >= st.loopB) {
          if (st.loopDelaySec > 0) {
            el.pause();
            setWaitingLoopDelay(true);
            loopTimeoutRef.current = window.setTimeout(() => {
              loopTimeoutRef.current = null;
              setWaitingLoopDelay(false);
              el.currentTime = st.loopA ?? 0;
              el.play().catch(() => {});
            }, st.loopDelaySec * 1000);
          } else {
            el.currentTime = st.loopA;
          }
        }
      }
    };
    const onEnded = () => {
      const st = abRef.current;
      if (st.abActive && st.loopA !== null) {
        el.currentTime = st.loopA;
        el.play().catch(() => {});
        return;
      }
      if (st.loopMode === 'single') {
        if (st.loopDelaySec > 0) {
          setWaitingLoopDelay(true);
          loopTimeoutRef.current = window.setTimeout(() => {
            loopTimeoutRef.current = null;
            setWaitingLoopDelay(false);
            el.currentTime = 0;
            el.play().catch(() => {});
          }, st.loopDelaySec * 1000);
        } else {
          el.currentTime = 0;
          el.play().catch(() => {});
        }
      } else if (st.loopMode === 'next') {
        playNext();
      } else {
        setIsPlaying(false);
      }
    };

    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('durationchange', onLoaded);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => el.play().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => el.pause());
        navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
        navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
        navigator.mediaSession.setActionHandler('seekbackward', () => { el.currentTime = Math.max(0, el.currentTime - 5); });
        navigator.mediaSession.setActionHandler('seekforward', () => { el.currentTime = Math.min(el.duration || 0, el.currentTime + 5); });
      } catch {}
    }

    return () => {
      el.pause();
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('durationchange', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
    };
  }, [playNext, playPrev]);

  // Focus timer ticker
  const logMinutesNow = useCallback(
    async (minutes: number) => {
      if (minutes <= 0) return;
      try {
        await apiFetch('/api/daily-log', {
          method: 'POST',
          body: JSON.stringify({ date: getLocalTodayStr(), addMinutes: minutes }),
        });
        bumpDashboard();
      } catch {}
    },
    [bumpDashboard]
  );

  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      elapsedUnloggedRef.current += 1;
      if (elapsedUnloggedRef.current >= 60) {
        elapsedUnloggedRef.current = 0;
        logMinutesNow(1);
      }
      setTimer((prev) => {
        if (prev.remainingSec <= 1) {
          if (settings?.chimeEnabled !== false) playChime('complete');
          toast(`🎉 专注完成：${prev.label}！已自动记入今日学习时长`, 'success');
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('KoePath 专注计时完成', { body: `${prev.label} 已完成，干得漂亮！`, icon: '/icons/icon-192.png' });
          }
          return { ...prev, running: false, remainingSec: 0 };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timer.running, logMinutesNow, settings?.chimeEnabled, toast]);

  const startTimer = useCallback(
    (minutes: number, label = '口语专注训练') => {
      const sec = Math.max(60, Math.round(minutes * 60));
      elapsedUnloggedRef.current = 0;
      setTimer({ running: true, totalSec: sec, remainingSec: sec, label });
      toast(`已启动 ${minutes} 分钟计时：${label}`, 'info');
    },
    [toast]
  );

  const toggleTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.remainingSec <= 0) return { ...prev, remainingSec: prev.totalSec, running: true };
      return { ...prev, running: !prev.running };
    });
  }, []);

  const resetTimer = useCallback((minutes?: number) => {
    elapsedUnloggedRef.current = 0;
    setTimer((prev) => {
      const sec = minutes ? Math.round(minutes * 60) : prev.totalSec;
      return { ...prev, running: false, totalSec: sec, remainingSec: sec };
    });
  }, []);

  // In-app reminder ticker
  const triggerTestReminder = useCallback(() => {
    const isSun = new Date().getDay() === 0;
    const msg = isSun
      ? '今天是周日 45 分钟复盘日：20m 串刷本周 Shadowing + 25m AI 模拟对话！'
      : '今日 60 分钟日语口语蜕变时间到！加班太累也可一键切换「30 分钟不断电保底版」。';
    setReminderMessage(msg);
    setReminderVisible(true);
    if (settings?.chimeEnabled !== false) playChime('reminder');
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('KoePath 声道 · 日语口语打卡提醒', { body: msg, icon: '/icons/icon-192.png' });
    }
  }, [settings?.chimeEnabled]);

  useEffect(() => {
    if (!settings?.reminderEnabled) return;
    const check = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const isSun = now.getDay() === 0;
      const target = isSun ? (settings.sundayReminderTime || settings.reminderTime) : settings.reminderTime;
      const todayKey = `${getLocalTodayStr()}_${target}`;
      if (hhmm === target && lastRemindedKeyRef.current !== todayKey) {
        lastRemindedKeyRef.current = todayKey;
        localStorage.setItem('koepath_last_reminded', todayKey);
        triggerTestReminder();
      }
    };
    const id = window.setInterval(check, 20000);
    return () => window.clearInterval(id);
  }, [settings?.reminderEnabled, settings?.reminderTime, settings?.sundayReminderTime, triggerTestReminder]);

  const dismissReminder = useCallback(() => setReminderVisible(false), []);

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        studioTarget,
        openInStudio,
        cobolSubTab,
        setCobolSubTab,
        vaultSubTab,
        setVaultSubTab,
        vaultSlotKey,
        setVaultSlotKey,
        planHighlightWeek,
        setPlanHighlightWeek,
        settings,
        refreshSettings,
        saveSettings,
        theme,
        toggleTheme,
        runtimeMode,
        serverConnected: runtimeMode === 'server',
        reprobeServer,
        serverModalOpen,
        setServerModalOpen,
        cloudConfigured,
        cloudUser,
        syncStatus,
        lastSyncAt,
        syncError,
        syncNow,
        refreshCloudAuth,
        signOutCloud,
        toast,
        toasts,
        currentTrack,
        queue,
        queueBookTitle,
        isPlaying,
        currentTime,
        duration,
        speed,
        volume,
        loopMode,
        loopA,
        loopB,
        loopDelaySec,
        abActive,
        waitingLoopDelay,
        audioError,
        analyserRef,
        playTrack,
        togglePlay,
        pauseAudio,
        seekTo,
        skipBy,
        setSpeed,
        setVolume,
        setLoopMode,
        setLoopA,
        setLoopB,
        setAbActive,
        clearAbLoop,
        setLoopDelaySec,
        playNext,
        playPrev,
        updateCurrentTrackProgress,
        timer,
        startTimer,
        toggleTimer,
        resetTimer,
        logMinutesNow,
        dashboardVersion,
        bumpDashboard,
        reminderVisible,
        reminderMessage,
        dismissReminder,
        triggerTestReminder,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
