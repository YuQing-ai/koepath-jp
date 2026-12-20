import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileUp,
  FolderUp,
  Music,
  Wifi,
  Trash2,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  Loader2,
} from 'lucide-react';
import staticData from '../data/staticData.json';
import { getServerBase } from '../lib/api';
import { formatBytes } from '../lib/format';
import {
  deleteLocalBook,
  getLocalBookMeta,
  getStorageEstimate,
  importBookAudioFiles,
  importBookPdf,
  isNativePermanentStorage,
  pullBookFromPcServer,
  type LocalBookMeta,
} from '../lib/localMediaStore';
import { useApp } from '../store/AppContext';
import type { BookItem } from '../types';

interface BookImportModalProps {
  book: BookItem | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const BookImportModal: React.FC<BookImportModalProps> = ({ book, onClose, onUpdated }) => {
  const { runtimeMode, toast } = useApp();
  const [meta, setMeta] = useState<LocalBookMeta | null>(null);
  const [quota, setQuota] = useState<{ usedBytes: number; quotaBytes: number; isNative?: boolean }>({ usedBytes: 0, quotaBytes: 0 });
  const [busyText, setBusyText] = useState<string | null>(null);
  const nativeStorage = isNativePermanentStorage();

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const mp3InputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = async () => {
    if (!book) return;
    const [m, q] = await Promise.all([getLocalBookMeta(book.id), getStorageEstimate()]);
    setMeta(m);
    setQuota(q);
  };

  useEffect(() => {
    if (book) refresh().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  if (!book) return null;

  const isPlanPdf = book.id === 'plan-pdf';

  const onPickPdf = async (file: File) => {
    setBusyText(`正在导入 PDF 并生成封面：${file.name}…`);
    try {
      await importBookPdf(book.id, file);
      await refresh();
      onUpdated();
      toast(`已将《${book.title}》PDF 保存到本机离线库 ✓`, 'success');
    } catch (e) {
      toast(`导入 PDF 失败：${(e as Error).message}`, 'warn');
    } finally {
      setBusyText(null);
    }
  };

  const onPickMp3s = async (files: FileList) => {
    setBusyText(`准备导入 ${files.length} 个文件…`);
    try {
      const res = await importBookAudioFiles(book.id, files, (done, total, name) => {
        setBusyText(`导入音频 ${done}/${total}：${name}`);
      });
      await refresh();
      onUpdated();
      toast(`成功导入 ${res.imported} 个 MP3 到《${book.title}》离线库 ✓`, 'success');
    } catch (e) {
      toast(`导入音频失败：${(e as Error).message}`, 'warn');
    } finally {
      setBusyText(null);
    }
  };

  const handlePullFromPc = async (includePdf: boolean, includeAudio: boolean) => {
    setBusyText('正在从电脑拉取教材到本机离线库…');
    try {
      await pullBookFromPcServer(
        book.id,
        getServerBase() || window.location.origin,
        { includePdf, includeAudio },
        (stage, done, total) => setBusyText(`${stage} (${done}/${total})`)
      );
      await refresh();
      onUpdated();
      toast(`《${book.title}》已永久保存到本机！电脑关机也能随时学 ✓`, 'success');
    } catch (e) {
      await refresh().catch(() => {});
      onUpdated();
      toast((e as Error).message, 'warn');
    } finally {
      setBusyText(null);
    }
  };

  const handleDeleteLocal = async () => {
    setBusyText('正在清理本机离线副本…');
    try {
      await deleteLocalBook(book.id);
      await refresh();
      onUpdated();
      toast(`已移除《${book.title}》本机离线文件（学习进度保留）`, 'info');
    } finally {
      setBusyText(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div className="kp-card-elevated max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold" style={{ color: 'var(--teal)' }}>本机独立离线教材库</div>
            <h3 className="font-extrabold text-[16px] font-jp">{book.title}</h3>
            <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>{book.subtitle}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current On-Device Status */}
        <div className="rounded-xl p-3.5 kp-subtle space-y-1.5 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5">
              <HardDrive className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
              <span>当前本机离线状态</span>
            </span>
            {nativeStorage || quota.isNative ? (
              <span className="text-[11px] tabular-nums font-semibold" style={{ color: 'var(--teal)' }}>
                原生永久目录 · 已用 {formatBytes(quota.usedBytes)}
              </span>
            ) : (
              quota.quotaBytes > 0 && (
                <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>
                  已用 {formatBytes(quota.usedBytes)} / {formatBytes(quota.quotaBytes)}
                </span>
              )
            )}
          </div>
          {(nativeStorage || quota.isNative) && (
            <div className="text-[11px]" style={{ color: 'var(--text-soft)' }}>
              已启用 Android 私有永久存储（<code>files/koepath_media</code>），不会被系统缓存清理误删
            </div>
          )}
          <div className="flex flex-wrap gap-3 text-[12px]">
            <span className="inline-flex items-center gap-1" style={{ color: meta?.hasPdf ? 'var(--teal)' : 'var(--text-soft)' }}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              PDF：{meta?.hasPdf ? `已离线 (${formatBytes(meta.pdfSize || 0)})` : '未导入'}
            </span>
            {!isPlanPdf && (
              <span className="inline-flex items-center gap-1" style={{ color: (meta?.tracks.length || 0) > 0 ? 'var(--teal)' : 'var(--text-soft)' }}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                MP3：{(meta?.tracks.length || 0) > 0 ? `已离线 ${meta!.tracks.length} 轨 (${formatBytes(meta!.totalAudioBytes)})` : '未导入'}
              </span>
            )}
          </div>
        </div>

        {busyText && (
          <div className="p-3 rounded-xl text-[12.5px] space-y-1" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
            <div className="font-semibold flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span className="truncate">{busyText}</span>
            </div>
            <div className="text-[11px] font-normal opacity-90">
              拉取期间请保持前台；支持断点续传，中途中断再点一次会自动跳过已保存文件
            </div>
          </div>
        )}

        {/* Option 1: One-tap Pull from PC when on Wi-Fi */}
        {runtimeMode === 'server' && (
          <div className="rounded-xl border p-3.5 space-y-2" style={{ borderColor: 'var(--teal)', background: 'color-mix(in srgb, var(--teal-soft) 35%, transparent)' }}>
            <div className="font-bold text-[13px] flex items-center gap-1.5" style={{ color: 'var(--teal)' }}>
              <Wifi className="w-4 h-4" />
              <span>方式一（推荐）：趁连着电脑 Wi-Fi 一键整册保存到本机</span>
            </div>
            <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              下载后永久保存在设备本地，出门关掉电脑、坐地铁断网或用 5G 流量都能完整翻书 + 播放 + A-B 复读！
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={Boolean(busyText)}
                onClick={() => handlePullFromPc(true, !isPlanPdf)}
                className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-primary cursor-pointer disabled:opacity-50"
              >
                {isPlanPdf
                  ? '拉取 PDF 到本机'
                  : (meta?.tracks.length || 0) > 0 && book.trackCount > 0 && (meta?.tracks.length || 0) < book.trackCount
                    ? `继续断点续传 (已存 ${meta!.tracks.length}/${book.trackCount} 轨)`
                    : '拉取整册 (PDF + 全部MP3)'}
              </button>
              {!isPlanPdf && (
                <>
                  <button
                    disabled={Boolean(busyText)}
                    onClick={() => handlePullFromPc(true, false)}
                    className="px-3 py-2 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer disabled:opacity-50"
                  >
                    仅拉取 PDF
                  </button>
                  <button
                    disabled={Boolean(busyText)}
                    onClick={() => handlePullFromPc(false, true)}
                    className="px-3 py-2 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer disabled:opacity-50"
                  >
                    仅拉取 MP3
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Option 2: Import from phone local storage */}
        <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border)' }}>
          <div className="font-bold text-[13px]">
            {runtimeMode === 'server' ? '方式二：从本机文件手动导入' : '方式一：从手机本地文件导入（无需电脑开机）'}
          </div>
          <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            将 PDF 与 MP3（可用电脑端 <code>scripts\export-mobile-pack.ps1</code> 导出约 300MB 的 Phase 1 轻量包）通过 USB / 微信 / 网盘存到手机后，点下方按钮导入即可。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={Boolean(busyText)}
              onClick={() => pdfInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileUp className="w-3.5 h-3.5" /> 选择 PDF 文件
            </button>
            {!isPlanPdf && (
              <>
                <button
                  disabled={Boolean(busyText)}
                  onClick={() => mp3InputRef.current?.click()}
                  className="px-3 py-2 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Music className="w-3.5 h-3.5" /> 批量选 MP3
                </button>
                <button
                  disabled={Boolean(busyText)}
                  onClick={() => dirInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FolderUp className="w-3.5 h-3.5" /> 导入 MP3 文件夹
                </button>
              </>
            )}
          </div>
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPickPdf(f);
              e.target.value = '';
            }}
          />
          <input
            ref={mp3InputRef}
            type="file"
            accept=".mp3,audio/mpeg"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onPickMp3s(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={dirInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onPickMp3s(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Option 3: Quick open Google Drive `日语听说` folder on 4G/5G */}
        <div className="rounded-xl p-3 kp-subtle flex items-center justify-between gap-2 text-[12px]">
          <div className="min-w-0">
            <div className="font-semibold">用 4G/5G 从你的 Google Drive 下载本书</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-soft)' }}>下载到手机后，点上方「选择 PDF / 批量选 MP3」即可离线导入</div>
          </div>
          <a
            href={isPlanPdf ? staticData.GDRIVE_PLAN_PDF_URL : staticData.GDRIVE_FOLDER_URL}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost inline-flex items-center gap-1 shrink-0"
          >
            <span>打开云盘</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* Delete local copy */}
        {(meta?.hasPdf || (meta?.tracks.length || 0) > 0) && (
          <div className="flex justify-end pt-1">
            <button
              disabled={Boolean(busyText)}
              onClick={handleDeleteLocal}
              className="text-[12px] text-red-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 释放空间：删除本书离线副本（不删学习进度）
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
