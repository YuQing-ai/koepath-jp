import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  BookOpen,
  FileText,
  Eye,
  EyeOff,
  Bookmark,
  BookmarkPlus,
  Trash2,
  ExternalLink,
  Maximize2,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { readLocalPdfBytes } from '../lib/localMediaStore';
import type { BookItem, PdfBookmark } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

interface PdfViewerProps {
  book: BookItem;
  pdfUrl: string;
  page: number;
  onPageChange: (page: number) => void;
  blindfold: boolean;
  onToggleBlindfold: () => void;
  bookmarks: PdfBookmark[];
  onAddBookmark: (page: number, label: string) => Promise<void>;
  onDeleteBookmark: (id: number) => Promise<void>;
  extraPdfMode: boolean;
  onToggleExtraPdf?: () => void;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  book,
  pdfUrl,
  page,
  onPageChange,
  blindfold,
  onToggleBlindfold,
  bookmarks,
  onAddBookmark,
  onDeleteBookmark,
  extraPdfMode,
  onToggleExtraPdf,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasLeftRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRightRef = useRef<HTMLCanvasElement | null>(null);
  const docRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask[]>([]);
  const touchStartXRef = useRef<number | null>(null);

  const [numPages, setNumPages] = useState(book.pages || 1);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomMode, setZoomMode] = useState<'fit-width' | 'manual'>('fit-width');
  const [manualScale, setManualScale] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [spread, setSpread] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [pageInput, setPageInput] = useState(String(page));
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [bmLabel, setBmLabel] = useState('');
  const [containerWidth, setContainerWidth] = useState(720);

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  // Reset spread/rotation when book changes
  useEffect(() => {
    setSpread(false);
    setRotation(0);
  }, [book.id, extraPdfMode]);

  // Measure container width smoothly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const ent of entries) {
        const w = Math.floor(ent.contentRect.width);
        if (w > 120) setContainerWidth(w);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF document via HTTP Range requests (fast for 150MB PDFs!) with safe Android fallbacks
  useEffect(() => {
    let cancelled = false;
    const activeTaskRef: { current: pdfjsLib.PDFDocumentLoadingTask | null } = { current: null };
    setLoadingDoc(true);
    setLoadPct(null);
    setError(null);

    if (docRef.current) {
      docRef.current.destroy().catch(() => {});
      docRef.current = null;
    }

    const isBlob = pdfUrl.startsWith('blob:') || pdfUrl.startsWith('data:');
    const isNativeMedia = pdfUrl.startsWith('/_koepath_media_/');
    const resolvedUrl =
      isBlob || /^https?:\/\//i.test(pdfUrl) ? pdfUrl : new URL(pdfUrl, window.location.href).href;

    const attachProgress = (task: pdfjsLib.PDFDocumentLoadingTask) => {
      task.onProgress = (p: { loaded: number; total?: number }) => {
        if (cancelled) return;
        if (p.total && p.total > 0) {
          setLoadPct(Math.min(99, Math.round((p.loaded / p.total) * 100)));
        }
      };
    };

    const loadWithDocTask = async (params: Parameters<typeof pdfjsLib.getDocument>[0]) => {
      const task = pdfjsLib.getDocument(params);
      activeTaskRef.current = task;
      attachProgress(task);
      return await task.promise;
    };

    (async () => {
      let lastErr: unknown = null;
      let doc: pdfjsLib.PDFDocumentProxy | null = null;

      try {
        if (isBlob) {
          doc = await loadWithDocTask({ url: resolvedUrl, cMapPacked: true });
        } else {
          // Stage 1: HTTP 206 Range chunk loading (fast for large textbooks)
          try {
            doc = await loadWithDocTask({
              url: resolvedUrl,
              rangeChunkSize: 65536 * 4,
              disableAutoFetch: true,
              disableStream: true,
              disableRange: false,
              cMapPacked: true,
            });
          } catch (err1) {
            if (cancelled) return;
            lastErr = err1;
            activeTaskRef.current?.destroy().catch(() => {});
            // Stage 2: Single GET fallback (handles WebViews that choke on aborted 200 -> 206 transitions)
            if (isNativeMedia) {
              try {
                doc = await loadWithDocTask({
                  url: resolvedUrl,
                  disableAutoFetch: true,
                  disableStream: true,
                  disableRange: true,
                  cMapPacked: true,
                });
              } catch (err2) {
                if (cancelled) return;
                lastErr = err2;
                activeTaskRef.current?.destroy().catch(() => {});
                // Stage 3: Read raw bytes straight from Android Directory.Data via Filesystem plugin
                const bytes = await readLocalPdfBytes(book.id, extraPdfMode);
                if (!bytes || bytes.byteLength === 0) {
                  throw lastErr;
                }
                if (cancelled) return;
                doc = await loadWithDocTask({ data: bytes, cMapPacked: true });
              }
            } else {
              throw err1;
            }
          }
        }

        if (cancelled) {
          doc?.destroy().catch(() => {});
          return;
        }
        if (!doc) throw lastErr || new Error('未能加载 PDF 文档');
        docRef.current = doc;
        setNumPages(doc.numPages);
        setLoadingDoc(false);
        if (page > doc.numPages) onPageChange(doc.numPages);
      } catch (err) {
        if (cancelled) return;
        setLoadingDoc(false);
        const msg = (err as Error)?.message || 'PDF 加载失败，请检查教材路径或点击右上角浏览器打开。';
        setError(msg);
      }
    })();

    return () => {
      cancelled = true;
      activeTaskRef.current?.destroy().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfUrl, book.id, extraPdfMode]);

  // Render active page (or 2-page spread)
  const renderSinglePage = useCallback(
    async (doc: pdfjsLib.PDFDocumentProxy, pNum: number, canvas: HTMLCanvasElement, availW: number) => {
      const pdfPage = await doc.getPage(pNum);
      const baseVp = pdfPage.getViewport({ scale: 1, rotation });
      const targetScale =
        zoomMode === 'fit-width'
          ? Math.max(0.35, Math.min(2.6, availW / baseVp.width))
          : manualScale;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = pdfPage.getViewport({ scale: targetScale * dpr, rotation });
      const cssW = Math.round(vp.width / dpr);
      const cssH = Math.round(vp.height / dpr);

      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const task = pdfPage.render({ canvasContext: ctx, viewport: vp });
      renderTaskRef.current.push(task);
      await task.promise;
    },
    [manualScale, rotation, zoomMode]
  );

  useEffect(() => {
    const doc = docRef.current;
    if (!doc || loadingDoc) return;
    let cancelled = false;

    for (const t of renderTaskRef.current) {
      try { t.cancel(); } catch {}
    }
    renderTaskRef.current = [];

    const safePage = Math.max(1, Math.min(doc.numPages, page));
    const showSecond = spread && safePage + 1 <= doc.numPages && containerWidth >= 640;
    const pad = containerWidth < 500 ? 14 : 28;
    const availW = showSecond ? Math.floor((containerWidth - pad * 2 - 10) / 2) : Math.max(220, containerWidth - pad * 2);

    setRendering(true);
    (async () => {
      try {
        if (canvasLeftRef.current) {
          await renderSinglePage(doc, safePage, canvasLeftRef.current, availW);
        }
        if (showSecond && canvasRightRef.current && !cancelled) {
          await renderSinglePage(doc, safePage + 1, canvasRightRef.current, availW);
        }
      } catch (err) {
        const msg = (err as { name?: string })?.name;
        if (msg !== 'RenderingCancelledException' && !cancelled) {
          // ignore transient cancellations
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [page, numPages, loadingDoc, spread, containerWidth, renderSinglePage]);

  const step = spread && containerWidth >= 640 ? 2 : 1;
  const goPrev = () => onPageChange(Math.max(1, page - step));
  const goNext = () => onPageChange(Math.min(numPages, page + step));

  const submitPageInput = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(pageInput, 10);
    if (Number.isFinite(n)) {
      onPageChange(Math.max(1, Math.min(numPages, n)));
    } else {
      setPageInput(String(page));
    }
  };

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = bmLabel.trim() || `第 ${page} 页`;
    await onAddBookmark(page, label);
    setBmLabel('');
  };

  const activeBlur = blindfold && !peeking;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--bg-subtle)' }}>
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b text-[12px] shrink-0"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Pagination */}
        <div className="flex items-center gap-1">
          <button onClick={goPrev} disabled={page <= 1} className="p-1.5 rounded-lg kp-btn-ghost disabled:opacity-35 cursor-pointer" title="上一页">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <form onSubmit={submitPageInput} className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const n = parseInt(pageInput, 10);
                if (Number.isFinite(n) && n !== page) onPageChange(Math.max(1, Math.min(numPages, n)));
                else setPageInput(String(page));
              }}
              className="kp-input w-12 text-center py-1 text-[12px] tabular-nums font-semibold"
            />
            <span className="tabular-nums text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
              / {numPages}
            </span>
          </form>
          <button onClick={goNext} disabled={page >= numPages} className="p-1.5 rounded-lg kp-btn-ghost disabled:opacity-35 cursor-pointer" title="下一页">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom + Blindfold + View tools */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            onClick={onToggleBlindfold}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer border transition-colors"
            style={{
              background: blindfold ? 'var(--amber-soft)' : 'transparent',
              color: blindfold ? 'var(--amber)' : 'var(--text-muted)',
              borderColor: blindfold ? 'var(--amber)' : 'var(--border)',
            }}
            title="快捷键 B：Shadowing 盲听遮罩（合上书纯靠耳朵跟！）"
          >
            {blindfold ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{blindfold ? '盲听遮罩中' : '合书盲听'}</span>
          </button>

          <button
            onClick={() => { setZoomMode('manual'); setManualScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2)))); }}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title="缩小"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoomMode('fit-width')}
            className="px-2 py-1 rounded-lg text-[11px] font-medium kp-btn-ghost cursor-pointer hidden sm:inline-flex items-center gap-1"
            style={zoomMode === 'fit-width' ? { background: 'var(--indigo-soft)', color: 'var(--indigo)', borderColor: 'transparent' } : undefined}
            title="适应宽度"
          >
            <Maximize2 className="w-3 h-3" />
            <span>适宽</span>
          </button>
          <button
            onClick={() => { setZoomMode('manual'); setManualScale((s) => Math.min(2.6, Number((s + 0.15).toFixed(2)))); }}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title="放大"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setSpread((s) => !s)}
            className="hidden md:inline-flex p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            style={spread ? { background: 'var(--indigo-soft)', color: 'var(--indigo)', borderColor: 'transparent' } : undefined}
            title={spread ? '切换单页' : '切换双页对开'}
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title="顺时针旋转 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <div className="relative">
            <button
              onClick={() => setShowBookmarks((v) => !v)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg kp-btn-ghost cursor-pointer text-[11.5px]"
              style={showBookmarks ? { background: 'var(--indigo-soft)', color: 'var(--indigo)' } : undefined}
              title="PDF 书签"
            >
              <Bookmark className="w-3.5 h-3.5" />
              {bookmarks.length > 0 && <span className="tabular-nums">{bookmarks.length}</span>}
            </button>
            {showBookmarks && (
              <div
                className="absolute right-0 top-9 z-30 w-64 kp-card-elevated p-3 space-y-2"
                style={{ background: 'var(--surface)' }}
              >
                <div className="font-bold text-[12px] flex items-center justify-between">
                  <span>本书书签</span>
                  <span className="text-[11px] font-normal" style={{ color: 'var(--text-soft)' }}>当前 p.{page}</span>
                </div>
                <form onSubmit={handleSaveBookmark} className="flex gap-1.5">
                  <input
                    value={bmLabel}
                    onChange={(e) => setBmLabel(e.target.value)}
                    placeholder={`标签（默认 第 ${page} 页）`}
                    className="kp-input flex-1 px-2 py-1 text-[11.5px] min-w-0"
                  />
                  <button type="submit" className="p-1.5 rounded-lg kp-btn-primary cursor-pointer" title="收藏当前页">
                    <BookmarkPlus className="w-3.5 h-3.5" />
                  </button>
                </form>
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {bookmarks.length === 0 ? (
                    <div className="text-[11px] py-2 text-center" style={{ color: 'var(--text-soft)' }}>暂无自定义书签</div>
                  ) : (
                    bookmarks.map((bm) => (
                      <div key={bm.id} className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5">
                        <button
                          onClick={() => { onPageChange(bm.page); setShowBookmarks(false); }}
                          className="text-left text-[11.5px] truncate flex-1 cursor-pointer"
                        >
                          <span className="font-semibold tabular-nums mr-1.5" style={{ color: 'var(--teal)' }}>p.{bm.page}</span>
                          <span>{bm.label}</span>
                        </button>
                        <button onClick={() => onDeleteBookmark(bm.id)} className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {book.extraPdfExists && onToggleExtraPdf && (
            <button
              onClick={onToggleExtraPdf}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border"
              style={{
                background: extraPdfMode ? 'var(--teal-soft)' : 'transparent',
                color: extraPdfMode ? 'var(--teal)' : 'var(--text-muted)',
                borderColor: extraPdfMode ? 'var(--teal)' : 'var(--border)',
              }}
              title="切换查看官方 MP3 音频清单 PDF"
            >
              <FileText className="w-3 h-3" />
              <span className="hidden sm:inline">{extraPdfMode ? '返回主教材' : '音频清单'}</span>
            </button>
          )}

          {!pdfUrl.startsWith('/_koepath_media_/') && (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg kp-btn-ghost"
              title="用浏览器原PDF视图打开 / 下载"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Quick Chapter Jump Chips */}
      {!extraPdfMode && book.quickPages && book.quickPages.length > 0 && (
        <div
          className="flex items-center gap-1.5 px-2.5 py-1.5 border-b overflow-x-auto shrink-0"
          style={{ background: 'var(--surface-hover)', borderColor: 'var(--border)' }}
        >
          <span className="text-[10.5px] font-semibold shrink-0" style={{ color: 'var(--text-soft)' }}>直达:</span>
          {book.quickPages.map((qp) => (
            <button
              key={`${qp.page}-${qp.label}`}
              onClick={() => onPageChange(qp.page)}
              className="px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 cursor-pointer transition-colors border"
              style={{
                background: page === qp.page ? 'var(--indigo-soft)' : 'var(--surface)',
                color: page === qp.page ? 'var(--indigo)' : 'var(--text-muted)',
                borderColor: page === qp.page ? 'var(--indigo)' : 'var(--border)',
              }}
            >
              {qp.label}
            </button>
          ))}
        </div>
      )}

      {/* Scrollable Canvas Stage */}
      <div
        ref={containerRef}
        className="relative flex-1 overflow-auto p-3 sm:p-4 flex flex-col items-center min-h-[260px]"
        onTouchStart={(e) => {
          if (e.touches.length === 1) touchStartXRef.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (Math.abs(dx) > 75) {
            if (dx > 0) goPrev();
            else goNext();
          }
        }}
      >
        {loadingDoc && (
          <div className="my-auto flex flex-col items-center gap-2.5 py-12" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--teal)' }} />
            <div className="text-[13px] font-medium">正在按需分片加载 PDF 教材{loadPct !== null ? ` (${loadPct}%)` : '…'}</div>
            <div className="text-[11px]" style={{ color: 'var(--text-soft)' }}>支持 HTTP 206 范围流式读取，大文件也能快速跳页</div>
          </div>
        )}

        {error && !loadingDoc && (
          <div className="my-auto max-w-sm text-center p-5 kp-card space-y-2.5">
            <AlertTriangle className="w-8 h-8 mx-auto text-amber-500" />
            <div className="font-bold text-[14px]">PDF 渲染遇到问题</div>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{error}</p>
            {!pdfUrl.startsWith('/_koepath_media_/') && (
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold kp-btn-primary">
                <ExternalLink className="w-3.5 h-3.5" /> 直接打开原文件
              </a>
            )}
          </div>
        )}

        {!loadingDoc && !error && (
          <div className="relative inline-flex items-start justify-center gap-2.5 my-auto">
            <div className={`relative shadow-lg rounded-sm overflow-hidden bg-white ${activeBlur ? 'pdf-blindfold-blur' : ''}`}>
              <canvas ref={canvasLeftRef} className="block" />
            </div>
            {spread && page + 1 <= numPages && containerWidth >= 640 && (
              <div className={`relative shadow-lg rounded-sm overflow-hidden bg-white ${activeBlur ? 'pdf-blindfold-blur' : ''}`}>
                <canvas ref={canvasRightRef} className="block" />
              </div>
            )}

            {/* Blindfold Curtain Overlay */}
            {blindfold && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-4">
                {!peeking && (
                  <div
                    className="pointer-events-auto max-w-xs text-center px-5 py-4 rounded-2xl shadow-xl border"
                    style={{
                      background: 'color-mix(in srgb, var(--surface) 92%, transparent)',
                      backdropFilter: 'blur(8px)',
                      borderColor: 'var(--amber)',
                    }}
                  >
                    <EyeOff className="w-6 h-6 mx-auto mb-1.5" style={{ color: 'var(--amber)' }} />
                    <div className="font-bold text-[13.5px]">合书盲听 / 盲跟模式</div>
                    <p className="text-[11.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      切断汉字视觉拐杖！专注听觉解析、语调起伏与句尾态度。
                    </p>
                    <div className="flex items-center justify-center gap-2 mt-3">
                      <button
                        onMouseDown={() => setPeeking(true)}
                        onMouseUp={() => setPeeking(false)}
                        onMouseLeave={() => setPeeking(false)}
                        onTouchStart={() => setPeeking(true)}
                        onTouchEnd={() => setPeeking(false)}
                        className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold kp-btn-ghost cursor-pointer select-none"
                      >
                        按住偷看一眼
                      </button>
                      <button
                        onClick={onToggleBlindfold}
                        className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold kp-btn-primary cursor-pointer"
                      >
                        解除遮罩
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {rendering && (
              <div className="absolute top-2 right-2 px-2 py-1 rounded-full bg-black/55 text-white text-[10.5px] flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> 渲染中
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtle footer hint for special books */}
      {(book.isDoubleSpreadScan || book.isPhotoScan || book.skipPart4) && !extraPdfMode && (
        <div
          className="px-3 py-1 text-[11px] border-t flex items-center justify-between shrink-0"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-soft)' }}
        >
          <span className="truncate">
            {book.isDoubleSpreadScan && '说明：本书 99 页为横向双页对开扫描（共 198 面完整无缺）。'}
            {book.isPhotoScan && '提示：卷末 p.278 起自带完整解答与脚本（解答とスクリプト）。'}
            {book.skipPart4 && '策略：按 1h/天 规划跳过 PART4 读解基础题，专注 PART1–3 听说 / 発音 / ストラテジー。'}
          </span>
          <span className="hidden sm:inline shrink-0 ml-2">手机端可左右滑动翻页</span>
        </div>
      )}
    </div>
  );
};
