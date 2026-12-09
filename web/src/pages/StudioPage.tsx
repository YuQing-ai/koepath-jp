import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Play,
  Pause,
  CheckCircle2,
  Flag,
  PanelRightClose,
  PanelRightOpen,
  DownloadCloud,
  Star,
  Keyboard,
  FileText,
  Headphones,
  Sliders,
  HardDriveDownload,
  ExternalLink,
  Wifi,
} from 'lucide-react';
import staticData from '../data/staticData.json';
import { apiFetch, resolveBestPdfUrl } from '../lib/api';
import { cacheAudioTracks, isCacheAvailable, listCachedAudioMeta } from '../lib/offlineCache';
import { formatTime, tierBadgeStyle } from '../lib/format';
import { useApp } from '../store/AppContext';
import { PdfViewer } from '../components/PdfViewer';
import { AudioStudioPanel } from '../components/AudioStudioPanel';
import { BookImportModal } from '../components/BookImportModal';
import type { BookItem, PdfBookmark, ShadowingStep, TrackItem, TrackProgress } from '../types';

export const StudioPage: React.FC = () => {
  const {
    studioTarget,
    openInStudio,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    skipBy,
    currentTime,
    setLoopA,
    setLoopB,
    loopA,
    setAbActive,
    runtimeMode,
    setServerModalOpen,
    toast,
  } = useApp();

  const [allBooks, setAllBooks] = useState<BookItem[]>([]);
  const [book, setBook] = useState<BookItem | null>(null);
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [bookmarks, setBookmarks] = useState<PdfBookmark[]>([]);
  const [shadowingSteps, setShadowingSteps] = useState<ShadowingStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string | null>(null);
  const [pdfIsLocal, setPdfIsLocal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [page, setPage] = useState(1);
  const [extraPdfMode, setExtraPdfMode] = useState(false);
  const [blindfold, setBlindfold] = useState(false);
  const [hideRightPanel, setHideRightPanel] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Mobile segmented view
  const [mobilePane, setMobilePane] = useState<'pdf' | 'tracks' | 'player'>('pdf');

  // Track list filters
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [trackSearch, setTrackSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'mastered' | 'flagged'>('all');
  const [hidePart4, setHidePart4] = useState(true);
  const [cachedIds, setCachedIds] = useState<Set<string>>(() => new Set(listCachedAudioMeta().map((m) => m.trackId)));
  const [cachingGroup, setCachingGroup] = useState<string | null>(null);

  const savePageTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    apiFetch<{ books: BookItem[] }>('/api/books')
      .then((r) => setAllBooks(r.books))
      .catch(() => {});
  }, []);

  // Load targeted book detail
  useEffect(() => {
    let cancelled = false;
    const bookId = studioTarget.bookId || 'shadow-1';
    setLoading(true);
    setExtraPdfMode(Boolean(studioTarget.extraPdf));
    setTrackSearch('');
    setStatusFilter('all');

    apiFetch<{
      book: BookItem;
      bookmarks: PdfBookmark[];
      tracks: TrackItem[];
      shadowingSteps: ShadowingStep[];
    }>(`/api/books/${encodeURIComponent(bookId)}`)
      .then((res) => {
        if (cancelled) return;
        setBook(res.book);
        setTracks(res.tracks);
        setBookmarks(res.bookmarks);
        setShadowingSteps(res.shadowingSteps);
        setHidePart4(Boolean(res.book.skipPart4));

        const targetPage = studioTarget.page ?? res.book.lastPage ?? 1;
        setPage(Math.max(1, Math.min(res.book.pages || 999, targetPage)));

        // Group hint
        if (studioTarget.groupHint && res.book.groups.length > 0) {
          const hit = res.book.groups.find((g) => g.replace(/\s+/g, '').toLowerCase().includes(studioTarget.groupHint!.replace(/\s+/g, '').toLowerCase()));
          setSelectedGroup(hit || 'ALL');
        } else {
          setSelectedGroup('ALL');
        }

        // Track target auto-load
        let chosen: TrackItem | undefined;
        if (studioTarget.trackId) {
          chosen = res.tracks.find((t) => t.id === studioTarget.trackId);
        } else if (studioTarget.trackNum) {
          chosen = res.tracks.find((t) => t.trackNum === studioTarget.trackNum);
        } else if (res.book.lastTrackId && (!currentTrack || currentTrack.bookId === res.book.id)) {
          chosen = res.tracks.find((t) => t.id === res.book.lastTrackId);
        } else if (res.tracks.length > 0 && !currentTrack) {
          chosen = res.tracks[0];
        }

        if (chosen) {
          playTrack(chosen, res.tracks, res.book.title, Boolean(studioTarget.autoPlay), studioTarget.speed);
          if (chosen.group && res.book.groups.length > 1 && (studioTarget.trackId || studioTarget.trackNum)) {
            setSelectedGroup(chosen.group);
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          toast(`加载教材失败：${err.message}`, 'warn');
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioTarget, runtimeMode, reloadNonce]);

  // Resolve PDF source (local IndexedDB blob URL first, else PC server HTTP 206 URL)
  useEffect(() => {
    if (!book) {
      setResolvedPdfUrl(null);
      setPdfIsLocal(false);
      return;
    }
    let cancelled = false;
    resolveBestPdfUrl(book.id, extraPdfMode).then((res) => {
      if (cancelled) return;
      setResolvedPdfUrl(res.url);
      setPdfIsLocal(res.isLocal);
    });
    return () => { cancelled = true; };
  }, [book, extraPdfMode, runtimeMode, reloadNonce]);

  // Debounced page persistence
  const handlePageChange = useCallback(
    (nextPage: number) => {
      setPage(nextPage);
      if (!book || extraPdfMode) return;
      if (savePageTimeoutRef.current) window.clearTimeout(savePageTimeoutRef.current);
      savePageTimeoutRef.current = window.setTimeout(() => {
        apiFetch(`/api/books/${encodeURIComponent(book.id)}/state`, {
          method: 'PATCH',
          body: JSON.stringify({ lastPage: nextPage }),
        }).catch(() => {});
      }, 450);
    },
    [book, extraPdfMode]
  );

  // Keyboard shortcuts for fast desktop shadowing workflow
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        skipBy(-3);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        skipBy(3);
      } else if (e.key === '[') {
        setLoopA(currentTime);
        toast(`设 A 点：${formatTime(currentTime)}`, 'info');
      } else if (e.key === ']') {
        const a = loopA ?? 0;
        if (currentTime > a + 0.2) {
          setLoopA(a);
          setLoopB(currentTime);
          setAbActive(true);
          toast(`A-B 复读：${formatTime(a)} → ${formatTime(currentTime)}`, 'success');
        }
      } else if (e.key.toLowerCase() === 'b') {
        setBlindfold((v) => !v);
      } else if (e.key === 'PageUp' && book) {
        e.preventDefault();
        handlePageChange(Math.max(1, page - 1));
      } else if (e.key === 'PageDown' && book) {
        e.preventDefault();
        handlePageChange(Math.min(book.pages || 999, page + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, skipBy, currentTime, loopA, setLoopA, setLoopB, setAbActive, book, page, handlePageChange, toast]);

  const filteredTracks = useMemo(() => {
    const q = trackSearch.trim().toLowerCase();
    return tracks.filter((t) => {
      if (selectedGroup !== 'ALL' && t.group !== selectedGroup) return false;
      if (hidePart4 && t.isPart4) return false;
      if (statusFilter === 'todo' && t.progress?.status === 'mastered') return false;
      if (statusFilter === 'mastered' && t.progress?.status !== 'mastered') return false;
      if (statusFilter === 'flagged' && !t.progress?.flagged) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tracks, selectedGroup, hidePart4, statusFilter, trackSearch]);

  const part4Count = useMemo(() => tracks.filter((t) => t.isPart4).length, [tracks]);

  const handleTrackProgressSaved = useCallback((trackId: string, progress: TrackProgress) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, progress } : t)));
  }, []);

  const handleAddBookmark = async (p: number, label: string) => {
    if (!book) return;
    const bm = await apiFetch<PdfBookmark>(`/api/books/${encodeURIComponent(book.id)}/bookmarks`, {
      method: 'POST',
      body: JSON.stringify({ page: p, label, trackId: currentTrack?.id || null }),
    });
    setBookmarks((prev) => [...prev, bm].sort((a, b) => a.page - b.page));
    toast(`已添加书签：p.${p} ${label}`, 'success');
  };

  const handleDeleteBookmark = async (id: number) => {
    await apiFetch(`/api/bookmarks/${id}`, { method: 'DELETE' });
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleCacheVisibleTracks = async () => {
    if (!book || filteredTracks.length === 0) return;
    const slice = filteredTracks.slice(0, 25);
    if (!isCacheAvailable()) {
      toast('当前浏览器不支持离线缓存（请在本机或 HTTPS/PWA 模式下使用）', 'warn');
      return;
    }
    try {
      setCachingGroup(`0/${slice.length}`);
      const res = await cacheAudioTracks(
        slice.map((t) => ({
          trackId: t.id,
          bookId: t.bookId,
          title: `${book.title} · ${t.title}`,
          size: t.size,
          url: `/api/media/audio?trackId=${encodeURIComponent(t.id)}`,
        })),
        (done, total) => setCachingGroup(`${done}/${total}`)
      );
      setCachedIds(new Set(listCachedAudioMeta().map((m) => m.trackId)));
      toast(`通勤离线缓存完成：成功 ${res.ok} 轨${res.failed ? `，失败 ${res.failed}` : ''}`, 'success');
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setCachingGroup(null);
    }
  };

  if (loading || !book) {
    return (
      <div className="p-6 flex items-center justify-center h-full text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
        正在打开精听跟读工作台…
      </div>
    );
  }

  const badge = tierBadgeStyle(book.tier);
  const hasAudio = tracks.length > 0;
  const masteredCount = tracks.filter((t) => t.progress?.status === 'mastered').length;

  return (
    <div className="flex flex-col h-full min-h-0 p-2.5 lg:p-3.5 pb-[64px] lg:pb-3.5 gap-2.5">
      {/* Studio Top Bar */}
      <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="px-2 py-0.5 rounded text-[10.5px] font-extrabold shrink-0" style={{ background: badge.bg, color: badge.fg }}>
            {book.tierLabel}
          </span>
          <select
            value={book.id}
            onChange={(e) => openInStudio({ bookId: e.target.value })}
            className="kp-input px-2.5 py-1.5 text-[13px] font-bold font-jp min-w-0 flex-1 sm:flex-initial sm:max-w-[360px] truncate cursor-pointer"
          >
            {allBooks.map((b) => (
              <option key={b.id} value={b.id}>
                [{b.tier === 'REF' ? '规划' : `${b.tier}级`}] {b.title} ({b.trackCount > 0 ? `${b.trackCount}轨` : `${b.pages}页`})
              </option>
            ))}
          </select>
          {hasAudio && (
            <span className="hidden md:inline text-[11.5px] tabular-nums shrink-0" style={{ color: 'var(--text-soft)' }}>
              已过关 {masteredCount}/{tracks.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
            title="导入本机 PDF/MP3 或从电脑拉取整册离线保存"
          >
            <HardDriveDownload className="w-3.5 h-3.5" style={{ color: 'var(--teal)' }} />
            <span className="hidden sm:inline">{pdfIsLocal ? '本机离线中' : '导入/离线存'}</span>
          </button>
          <button
            onClick={() => setShowShortcuts((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] kp-btn-ghost cursor-pointer"
            title="键盘快捷键说明"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>快捷键</span>
          </button>
          {hasAudio && (
            <button
              onClick={() => setHideRightPanel((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] kp-btn-ghost cursor-pointer"
            >
              {hideRightPanel ? <PanelRightOpen className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
              <span>{hideRightPanel ? '展开音频栏' : '全宽看书'}</span>
            </button>
          )}
        </div>
      </div>

      {showShortcuts && (
        <div className="hidden lg:flex items-center justify-between gap-4 px-3.5 py-2 rounded-xl text-[11.5px] kp-subtle shrink-0">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span><code>Space</code> 播放/暂停</span>
            <span><code>← / →</code> 后退/前进 3 秒</span>
            <span><code>[ / ]</code> 设 A / B 复读点</span>
            <span><code>B</code> 切换合书盲听遮罩</span>
            <span><code>PgUp / PgDn</code> PDF 翻页</span>
          </div>
          <button onClick={() => setShowShortcuts(false)} className="text-[11px] underline cursor-pointer">关闭</button>
        </div>
      )}

      {/* Mobile Segmented Tab Switcher */}
      {hasAudio && (
        <div className="lg:hidden grid grid-cols-3 gap-1 p-1 rounded-xl shrink-0" style={{ background: 'var(--bg-subtle)' }}>
          {(
            [
              ['pdf', '教材 PDF', FileText],
              ['tracks', `音频 (${filteredTracks.length})`, Headphones],
              ['player', '跟读 / 录音', Sliders],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              onClick={() => setMobilePane(k)}
              className="py-1.5 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all"
              style={
                mobilePane === k
                  ? { background: 'var(--surface)', color: 'var(--indigo)', boxShadow: 'var(--shadow-sm)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex gap-3 overflow-hidden">
        {/* LEFT: PDF Reader (or friendly Standalone Import prompt) */}
        <div className={`min-w-0 min-h-0 flex-1 flex flex-col ${hasAudio && mobilePane !== 'pdf' ? 'hidden lg:flex' : 'flex'}`}>
          {resolvedPdfUrl ? (
            <PdfViewer
              book={book}
              pdfUrl={resolvedPdfUrl}
              page={page}
              onPageChange={handlePageChange}
              blindfold={blindfold}
              onToggleBlindfold={() => setBlindfold((v) => !v)}
              bookmarks={bookmarks}
              onAddBookmark={handleAddBookmark}
              onDeleteBookmark={handleDeleteBookmark}
              extraPdfMode={extraPdfMode}
              onToggleExtraPdf={book.extraPdfExists ? () => { setExtraPdfMode((v) => !v); setPage(1); } : undefined}
            />
          ) : (
            <div className="flex-1 rounded-xl border flex flex-col items-center justify-center p-6 text-center space-y-4" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                <HardDriveDownload className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md">
                <div className="font-extrabold text-[16px] font-jp">《{book.title}》尚未存入本机离线库</div>
                <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  当前为独立运行模式（无需电脑开机）。把本书的 PDF 和 MP3 导入一次到本机，今后坐地铁断网或用 4G/5G 流量都能秒翻书 + 播放跟读！
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="px-4 py-2.5 rounded-xl text-[13px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <HardDriveDownload className="w-4 h-4" /> 导入本书 PDF / MP3
                </button>
                <a
                  href={book.id === 'plan-pdf' ? staticData.GDRIVE_PLAN_PDF_URL : staticData.GDRIVE_FOLDER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold kp-btn-ghost inline-flex items-center gap-1.5"
                >
                  <span>打开 Google Drive 下载</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  onClick={() => setServerModalOpen(true)}
                  className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold kp-btn-ghost inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" /> 连电脑 Wi-Fi 串流
                </button>
              </div>
            </div>
          )}
          {/* Compact mobile quick play strip when reading PDF */}
          {hasAudio && currentTrack && (
            <div
              className="lg:hidden mt-2 px-3 py-2 rounded-xl border flex items-center justify-between gap-2 shrink-0"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <button onClick={() => setMobilePane('player')} className="min-w-0 flex-1 text-left cursor-pointer">
                <div className="text-[12px] font-bold truncate font-jp">{currentTrack.title}</div>
                <div className="text-[10.5px]" style={{ color: 'var(--text-soft)' }}>点此展开 A-B 复读 / 6+2 步法 / 录音</div>
              </button>
              <button onClick={togglePlay} className="w-9 h-9 rounded-full kp-btn-primary flex items-center justify-center shrink-0 cursor-pointer">
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
            </div>
          )}
        </div>

        {/* RIGHT: Track Explorer + Pro Audio Studio Panel */}
        {hasAudio && !hideRightPanel && (
          <div className={`w-full lg:w-[400px] xl:w-[430px] shrink-0 min-h-0 flex flex-col gap-2.5 ${mobilePane === 'pdf' ? 'hidden lg:flex' : 'flex'}`}>
            {/* Track Explorer List */}
            <div className={`kp-card flex-1 min-h-0 flex flex-col overflow-hidden ${mobilePane === 'player' ? 'hidden lg:flex' : 'flex'}`}>
              <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-soft)' }} />
                    <input
                      value={trackSearch}
                      onChange={(e) => setTrackSearch(e.target.value)}
                      placeholder={`搜本书 ${tracks.length} 轨…`}
                      className="kp-input w-full pl-8 pr-2.5 py-1.5 text-[12px]"
                    />
                  </div>
                  <button
                    onClick={handleCacheVisibleTracks}
                    disabled={Boolean(cachingGroup)}
                    className="px-2 py-1.5 rounded-lg kp-btn-ghost text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    title="将当前筛选的前 25 条音轨缓存到浏览器，地铁通勤可离线听！"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" style={{ color: 'var(--teal)' }} />
                    <span>{cachingGroup || '离线存'}</span>
                  </button>
                </div>

                {/* Group selector */}
                {book.groups.length > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    <button
                      onClick={() => setSelectedGroup('ALL')}
                      className="px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 cursor-pointer"
                      style={{
                        background: selectedGroup === 'ALL' ? 'var(--indigo-soft)' : 'transparent',
                        color: selectedGroup === 'ALL' ? 'var(--indigo)' : 'var(--text-muted)',
                        borderColor: selectedGroup === 'ALL' ? 'var(--indigo)' : 'var(--border)',
                      }}
                    >
                      全部 ({tracks.length})
                    </button>
                    {book.groups.map((g) => {
                      const rec = book.recommendedGroups?.includes(g);
                      return (
                        <button
                          key={g}
                          onClick={() => setSelectedGroup(g)}
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 cursor-pointer flex items-center gap-0.5"
                          style={{
                            background: selectedGroup === g ? 'var(--teal-soft)' : 'transparent',
                            color: selectedGroup === g ? 'var(--teal)' : 'var(--text-muted)',
                            borderColor: selectedGroup === g ? 'var(--teal)' : 'var(--border)',
                          }}
                        >
                          {rec && <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />}
                          <span>{g}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Status & PART4 filter row */}
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['all', '全部'],
                        ['todo', '待过关'],
                        ['mastered', '已过关'],
                        ['flagged', '标红'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        onClick={() => setStatusFilter(k)}
                        className="px-2 py-0.5 rounded-md font-medium cursor-pointer"
                        style={{
                          background: statusFilter === k ? 'var(--bg-subtle)' : 'transparent',
                          color: statusFilter === k ? 'var(--text)' : 'var(--text-soft)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {book.skipPart4 && part4Count > 0 && (
                    <label className="flex items-center gap-1 cursor-pointer select-none text-[10.5px]" style={{ color: 'var(--teal)' }}>
                      <input type="checkbox" checked={hidePart4} onChange={(e) => setHidePart4(e.target.checked)} className="accent-teal-600" />
                      <span>跳PART4({part4Count})</span>
                    </label>
                  )}
                </div>
              </div>

              {/* Scrollable Track Rows */}
              <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                {filteredTracks.length === 0 ? (
                  <div className="py-10 text-center text-[12px]" style={{ color: 'var(--text-soft)' }}>无匹配音轨</div>
                ) : (
                  filteredTracks.map((tr) => {
                    const active = currentTrack?.id === tr.id;
                    const mastered = tr.progress?.status === 'mastered';
                    const flagged = Boolean(tr.progress?.flagged);
                    const cached = cachedIds.has(tr.id);
                    return (
                      <div
                        key={tr.id}
                        onClick={() => {
                          if (active) togglePlay();
                          else {
                            playTrack(tr, filteredTracks, book.title, true);
                            if (tr.progress?.linkedPage) handlePageChange(tr.progress.linkedPage);
                          }
                        }}
                        className="px-3 py-2 flex items-center gap-2.5 cursor-pointer transition-colors"
                        style={{
                          background: active ? 'var(--teal-soft)' : 'transparent',
                        }}
                      >
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-bold tabular-nums"
                          style={{
                            background: active ? 'var(--teal)' : mastered ? 'var(--indigo-soft)' : 'var(--bg-subtle)',
                            color: active ? '#FFFFFF' : mastered ? 'var(--indigo)' : 'var(--text-muted)',
                          }}
                        >
                          {active && isPlaying ? <Pause className="w-3.5 h-3.5" /> : active ? <Play className="w-3.5 h-3.5 ml-0.5" /> : tr.seq}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className={`text-[12.5px] truncate font-jp ${active ? 'font-bold' : 'font-medium'}`}>
                            {tr.title}
                          </div>
                          <div className="text-[10.5px] flex items-center gap-1.5 tabular-nums" style={{ color: 'var(--text-soft)' }}>
                            <span>~{formatTime(tr.estSec)}</span>
                            {tr.isPron && <span className="px-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px]">発音</span>}
                            {tr.isStrategy && <span className="px-1 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9.5px]">策略</span>}
                            {tr.progress?.scoreTotal ? (
                              <span style={{ color: tr.progress.scoreTotal >= 10 ? 'var(--teal)' : 'var(--amber)' }}>
                                {tr.progress.scoreTotal}/12分
                              </span>
                            ) : null}
                            {cached && <span style={{ color: 'var(--teal)' }}>已离线</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {flagged && <Flag className="w-3.5 h-3.5" style={{ color: 'var(--crimson)' }} />}
                          {mastered && <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--teal)' }} />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Pro Audio / 6+2 Shadowing / Recorder Panel */}
            <div className={mobilePane === 'tracks' ? 'hidden lg:block' : 'block'}>
              <AudioStudioPanel
                bookTitle={book.title}
                currentPdfPage={page}
                shadowingSteps={shadowingSteps}
                onSetBlindfold={setBlindfold}
                onJumpToPage={handlePageChange}
                onTrackProgressSaved={handleTrackProgressSaved}
              />
            </div>
          </div>
        )}
      </div>
      <BookImportModal
        book={showImportModal ? book : null}
        onClose={() => setShowImportModal(false)}
        onUpdated={() => setReloadNonce((n) => n + 1)}
      />
    </div>
  );
};
