import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Play,
  Flag,
  FolderOpen,
  BookOpen,
  Headphones,
  RefreshCw,
  EyeOff,
  Eye,
  X,
  Image as ImageIcon,
  HardDriveDownload,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch, resolveUrl } from '../lib/api';
import { listLocalBooksMeta, type LocalBookMeta } from '../lib/localMediaStore';
import { formatTime, tierBadgeStyle } from '../lib/format';
import { useApp } from '../store/AppContext';
import { BookImportModal } from '../components/BookImportModal';
import type { BookItem, TrackItem } from '../types';

export const LibraryPage: React.FC = () => {
  const { openInStudio, playTrack, runtimeMode, dashboardVersion, toast } = useApp();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [localMeta, setLocalMeta] = useState<Record<string, LocalBookMeta>>({});
  const [importBook, setImportBook] = useState<BookItem | null>(null);
  const [totalTracks, setTotalTracks] = useState(0);
  const [textbookRoot, setTextbookRoot] = useState('');
  const [hasBizImg, setHasBizImg] = useState(false);
  const [showBizModal, setShowBizModal] = useState(false);

  const [seriesFilter, setSeriesFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [hideSkipped, setHideSkipped] = useState<boolean>(false);
  const [rescanning, setRescanning] = useState(false);

  // Global search across all 4,944 MP3s
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TrackItem[]>([]);
  const [searching, setSearching] = useState(false);

  // Flagged queue modal
  const [showFlagged, setShowFlagged] = useState(false);
  const [flaggedItems, setFlaggedItems] = useState<(TrackItem & { scoreTotal?: number; status?: string })[]>([]);

  const loadBooks = async () => {
    const [res, lm] = await Promise.all([
      apiFetch<{
        books: BookItem[];
        totalTracks: number;
        textbookRoot: string;
        hasBizRecommendImg: boolean;
      }>('/api/books'),
      listLocalBooksMeta().catch(() => ({} as Record<string, LocalBookMeta>)),
    ]);
    setBooks(res.books);
    setLocalMeta(lm);
    setTotalTracks(res.totalTracks);
    setTextbookRoot(res.textbookRoot);
    setHasBizImg(res.hasBizRecommendImg);
  };

  useEffect(() => {
    loadBooks().catch(() => {});
  }, [runtimeMode, dashboardVersion]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const id = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiFetch<{ results: TrackItem[] }>(`/api/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res.results);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(id);
  }, [query]);

  const openFlagged = async () => {
    setShowFlagged(true);
    const res = await apiFetch<{ items: (TrackItem & { scoreTotal?: number; status?: string })[] }>('/api/tracks/flagged');
    setFlaggedItems(res.items);
  };

  const handleRescan = async () => {
    setRescanning(true);
    try {
      const r = await apiFetch<{ bookCount: number; totalTracks: number; scanMs: number }>('/api/rescan', { method: 'POST' });
      await loadBooks();
      toast(`已重新扫描 ${r.bookCount} 册教材 / ${r.totalTracks} 个 MP3 (${r.scanMs}ms)`, 'success');
    } finally {
      setRescanning(false);
    }
  };

  const filtered = useMemo(() => {
    return books.filter((b) => {
      if (hideSkipped && b.tier === 'D') return false;
      if (seriesFilter !== 'all' && b.seriesCode !== seriesFilter) return false;
      if (tierFilter !== 'all' && b.tier !== tierFilter) return false;
      return true;
    });
  }, [books, hideSkipped, seriesFilter, tierFilter]);

  const totalFlagged = useMemo(() => books.reduce((a, b) => a + (b.flaggedCount || 0), 0), [books]);

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">本地教材书架</h1>
          <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            直连 <code>{textbookRoot || 'D:\\07.日语口语'}</code> · 14 册教材 + 规划 PDF · 共 <strong className="tabular-nums">{totalTracks.toLocaleString()}</strong> 个无损校验 MP3
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={openFlagged} className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1.5 cursor-pointer">
            <Flag className="w-3.5 h-3.5" style={{ color: 'var(--crimson)' }} />
            <span>标红打结 ({totalFlagged})</span>
          </button>
          <button
            onClick={handleRescan}
            disabled={rescanning}
            className="px-3 py-1.5 rounded-xl text-[12px] font-medium kp-btn-ghost flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? 'animate-spin' : ''}`} />
            <span>刷新索引</span>
          </button>
          <button
            onClick={() => apiFetch('/api/system/open-folder', { method: 'POST', body: JSON.stringify({ target: 'textbooks' }) }).catch(() => toast('仅电脑本机支持打开资源管理器', 'info'))}
            className="hidden lg:inline-flex px-3 py-1.5 rounded-xl text-[12px] font-medium kp-btn-ghost items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>打开文件夹</span>
          </button>
        </div>
      </div>

      {/* Global MP3 Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-soft)' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="全局秒搜 4,944 个 MP3 音轨（例如：Topic8、A15、hatsuon、sports、01.mp3）…"
          className="kp-input w-full pl-10 pr-9 py-2.5 text-[13.5px]"
        />
        {query && (
          <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer" style={{ color: 'var(--text-soft)' }}>
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search Results Dropdown Card */}
      {query.trim() && (
        <div className="kp-card p-3 space-y-2">
          <div className="text-[12px] font-semibold flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>{searching ? '正在搜索曲库…' : `找到 ${searchResults.length} 条匹配音轨`}</span>
            <button onClick={() => setQuery('')} className="text-[11px] underline cursor-pointer">收起</button>
          </div>
          {searchResults.length > 0 && (
            <div className="max-h-64 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
              {searchResults.map((tr) => (
                <div key={tr.id} className="py-2 px-1 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold truncate font-jp">{tr.title}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-soft)' }}>
                      {tr.bookTitle} · {tr.group} · ~{formatTime(tr.estSec)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => playTrack(tr, searchResults, tr.bookTitle || '', true)}
                      className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold kp-btn-primary flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> 播放
                    </button>
                    <button
                      onClick={() => openInStudio({ bookId: tr.bookId, trackId: tr.id, autoPlay: true })}
                      className="px-2.5 py-1 rounded-lg text-[11.5px] kp-btn-ghost cursor-pointer"
                    >
                      配书
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            ['all', '全部系列'],
            ['shadowing', 'Shadowing'],
            ['nihao', '你好！日语 / できる'],
            ['marugoto', 'まるごと (9册)'],
            ['plan', '总规划 PDF'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSeriesFilter(k)}
              className="px-3 py-1.5 rounded-xl text-[12px] font-semibold border cursor-pointer transition-colors"
              style={{
                background: seriesFilter === k ? 'var(--indigo-soft)' : 'var(--surface)',
                color: seriesFilter === k ? 'var(--indigo)' : 'var(--text-muted)',
                borderColor: seriesFilter === k ? 'var(--indigo)' : 'var(--border)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'S', 'A', 'B', 'C', 'D'].map((t) => (
            <button
              key={t}
              onClick={() => setTierFilter(t)}
              className="px-2.5 py-1 rounded-lg text-[11.5px] font-bold border cursor-pointer"
              style={{
                background: tierFilter === t ? 'var(--teal-soft)' : 'transparent',
                color: tierFilter === t ? 'var(--teal)' : 'var(--text-soft)',
                borderColor: tierFilter === t ? 'var(--teal)' : 'var(--border)',
              }}
            >
              {t === 'all' ? '全优先级' : `${t}级`}
            </button>
          ))}
          <button
            onClick={() => setHideSkipped((v) => !v)}
            className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer ml-1"
            title="按 1h/天 策略隐藏建议跳过的 A1/A2 册（省下 200+ 小时）"
          >
            {hideSkipped ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideSkipped ? '显示D级' : '隐藏D级省200h'}</span>
          </button>
        </div>
      </div>

      {/* Standalone Offline Mode Tip Banner */}
      {runtimeMode === 'standalone' && Object.keys(localMeta).length === 0 && (
        <div className="kp-card px-4 py-3 border-l-4 text-[12.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderLeftColor: 'var(--teal)', background: 'var(--teal-soft)' }}>
          <div>
            <div className="font-bold">当前为独立离线模式（无需电脑开机）</div>
            <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              前 2 个月只需先导入 Phase 1 核心两册（<code>Shadowing 初～中級</code> + <code>你好！日语 2</code>，约 320 MB）。点任意教材卡片右下角「离线导入」即可从手机文件 / Google Drive 导入，或回家连 Wi-Fi 一键拉取整册！
            </div>
          </div>
          {books[0] && (
            <button
              onClick={() => setImportBook(books[0])}
              className="px-3 py-1.5 rounded-xl text-[12px] font-bold kp-btn-primary shrink-0 self-start sm:self-center cursor-pointer"
            >
              导入第 1 册
            </button>
          )}
        </div>
      )}

      {/* Bookshelf Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((b) => {
          const badge = tierBadgeStyle(b.tier);
          const lm = localMeta[b.id];
          const isSavedLocal = Boolean(lm?.hasPdf || (lm?.tracks.length || 0) > 0);
          const pct = b.trackCount > 0 ? Math.round(((b.masteredCount || 0) / b.trackCount) * 100) : 0;
          const isSkipped = b.tier === 'D';
          return (
            <div
              key={b.id}
              onClick={() => openInStudio({ bookId: b.id, page: b.lastPage || 1 })}
              className={`kp-card p-3.5 flex gap-3.5 cursor-pointer group hover:shadow-md transition-all ${isSkipped ? 'opacity-80 hover:opacity-100' : ''}`}
            >
              {/* Real PDF Page-1 Cover */}
              <div className="w-[88px] sm:w-[96px] shrink-0">
                <div className="aspect-[3/4.1] rounded-lg overflow-hidden shadow-md border relative bg-slate-100 dark:bg-slate-800" style={{ borderColor: 'var(--border)' }}>
                  {b.coverUrl || lm?.coverDataUrl ? (
                    <img
                      src={resolveUrl(b.coverUrl || lm?.coverDataUrl || '')}
                      alt={b.title}
                      loading="lazy"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-[11px] font-bold text-white" style={{ background: `linear-gradient(155deg, ${b.color}, #0F2942)` }}>
                      <span className="text-[9.5px] opacity-80 mb-1">{b.level}</span>
                      <span className="leading-snug font-jp">{b.title}</span>
                    </div>
                  )}
                  <span
                    className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9.5px] font-extrabold shadow-xs"
                    style={{ background: badge.bg, color: badge.fg }}
                  >
                    {b.tierLabel}
                  </span>
                  {isSavedLocal && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-600 text-white shadow-xs flex items-center gap-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" /> 离线
                    </span>
                  )}
                </div>
              </div>

              {/* Metadata */}
              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold" style={{ color: 'var(--text-soft)' }}>
                    <span>{b.level}</span>
                    <span>·</span>
                    <span className="truncate">{b.role}</span>
                  </div>
                  <h3 className="font-bold text-[14.5px] leading-snug mt-0.5 font-jp group-hover:underline truncate">
                    {b.title}
                  </h3>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-soft)' }}>{b.subtitle}</div>
                  <p className="text-[11.5px] mt-1.5 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {b.tip}
                  </p>
                </div>

                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>
                    <div className="flex items-center gap-2.5 min-w-0 truncate">
                      <span className="flex items-center gap-1 shrink-0"><BookOpen className="w-3 h-3" /> {b.pages}页</span>
                      {b.trackCount > 0 ? (
                        <span className="flex items-center gap-1 truncate"><Headphones className="w-3 h-3 shrink-0" /> {b.trackCount}轨</span>
                      ) : b.id === 'plan-pdf' ? (
                        <span>参考 PDF</span>
                      ) : (
                        <span style={{ color: 'var(--amber)' }}>待导入</span>
                      )}
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setImportBook(b);
                      }}
                      className="px-2 py-0.5 rounded-lg text-[10.5px] font-semibold kp-btn-ghost inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      title="导入手机本地 PDF/MP3 或从电脑拉取整册离线保存"
                    >
                      <HardDriveDownload className="w-3 h-3" style={{ color: 'var(--teal)' }} />
                      <span>{isSavedLocal ? '管理离线' : runtimeMode === 'server' ? '存本机' : '离线导入'}</span>
                    </button>
                  </div>
                  {b.trackCount > 0 && (
                    <div>
                      <div className="flex items-center justify-between text-[10.5px] tabular-nums mb-0.5">
                        <span style={{ color: 'var(--teal)' }}>已过关 {b.masteredCount || 0} / {b.trackCount}</span>
                        <span style={{ color: 'var(--text-soft)' }}>{pct}%{b.lastPage > 1 ? ` · 上次 p.${b.lastPage}` : ''}</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--teal)' }} />
                      </div>
                    </div>
                  )}
                  {b.trackCount === 0 && b.lastPage > 1 && (
                    <div className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-soft)' }}>上次阅读 p.{b.lastPage} / {b.pages}</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Elastic Business Japanese Textbook Slot Card */}
        {seriesFilter === 'all' && tierFilter === 'all' && (
          <div className="kp-card p-3.5 border-dashed flex gap-3.5 items-center" style={{ borderColor: 'var(--border-strong)' }}>
            <div
              className="w-[88px] sm:w-[96px] aspect-[3/4.1] rounded-lg flex flex-col items-center justify-center p-2 text-center shrink-0"
              style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}
            >
              <ImageIcon className="w-6 h-6 mb-1" />
              <span className="text-[10px] font-bold">弹性插槽</span>
            </div>
            <div className="space-y-1.5 min-w-0">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
                Phase 3 可选扩展
              </span>
              <h3 className="font-bold text-[14px]">商务实战日语（预留位）</h3>
              <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                暂不额外购书，先用现有敬语单元 + AI 语音模拟补位；后续购入后可直接接入 Phase 3 双日槽位。
              </p>
              {hasBizImg && (
                <button
                  onClick={() => setShowBizModal(true)}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
                >
                  查看推荐书单图
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Business book recommendation preview modal */}
      {showBizModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowBizModal(false)}>
          <div className="max-w-2xl w-full kp-card-elevated p-3 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-1">
              <span className="font-bold text-[14px]">商务日语教材推荐（D:\07.日语口语\商务日语教材推荐.jpg）</span>
              <button onClick={() => setShowBizModal(false)} className="p-1 rounded-lg kp-btn-ghost cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <img src={resolveUrl('/api/assets/biz-recommend')} alt="商务日语教材推荐" className="w-full max-h-[75vh] object-contain rounded-lg" />
          </div>
        </div>
      )}

      {/* Flagged tracks modal */}
      {showFlagged && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowFlagged(false)}>
          <div className="max-w-lg w-full kp-card-elevated p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="font-bold text-[15px] flex items-center gap-2">
                <Flag className="w-4 h-4" style={{ color: 'var(--crimson)' }} />
                <span>标红打结音轨（周日优先串刷）</span>
              </div>
              <button onClick={() => setShowFlagged(false)} className="p-1 rounded-lg kp-btn-ghost cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {flaggedItems.length === 0 ? (
              <div className="py-8 text-center text-[13px]" style={{ color: 'var(--text-soft)' }}>
                还没有标红的音轨。在工作台跟读遇到舌头打结或听不清的片段时，点一下旗帜按钮即可加入这里！
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                {flaggedItems.map((it) => (
                  <div key={it.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate font-jp">{it.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-soft)' }}>
                        {it.bookTitle} · {it.group}{it.scoreTotal ? ` · ${it.scoreTotal}/12分` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setShowFlagged(false);
                        openInStudio({ bookId: it.bookId, trackId: it.id, autoPlay: true });
                      }}
                      className="px-3 py-1 rounded-lg text-[11.5px] font-semibold kp-btn-primary cursor-pointer shrink-0"
                    >
                      去攻克
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Local Offline Textbook Import / Pull Modal */}
      <BookImportModal
        book={importBook}
        onClose={() => setImportBook(null)}
        onUpdated={() => { loadBooks().catch(() => {}); }}
      />
    </div>
  );
};
