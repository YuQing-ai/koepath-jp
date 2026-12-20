import React, { useEffect, useRef, useState } from 'react';
import {
  Smartphone,
  Bell,
  CalendarPlus,
  DownloadCloud,
  Trash2,
  ShieldAlert,
  Copy,
  Check,
  Database,
  Upload,
  FolderSync,
  Moon,
  Sun,
  KeyRound,
  Server,
  Play,
  ExternalLink,
  HardDrive,
  Wifi,
} from 'lucide-react';
import staticData from '../data/staticData.json';
import {
  apiFetch,
  getConnectionPref,
  getServerBase,
  resolveUrl,
  setConnectionPref,
  type ConnectionPref,
} from '../lib/api';
import { loadLocalState } from '../lib/localDb';
import { isNativePermanentStorage, listLocalBooksMeta, type LocalBookMeta } from '../lib/localMediaStore';
import { hasNativeNotifications } from '../lib/nativeNotifications';
import { buildClientIcs } from '../lib/planEngine';
import {
  cacheAudioTracks,
  clearAllCachedAudio,
  isCacheAvailable,
  listCachedAudioMeta,
  removeCachedTrack,
  type CachedAudioMeta,
} from '../lib/offlineCache';
import { formatBytes, getLocalTodayStr } from '../lib/format';
import { useApp } from '../store/AppContext';
import { AccountSyncCard } from '../components/AccountSyncCard';
import { BookImportModal } from '../components/BookImportModal';
import type { BookItem } from '../types';

interface NetworkInfo {
  port: number;
  localUrl: string;
  primaryUrl: string;
  primaryIp: string;
  primaryInterface: string;
  hasVpn: boolean;
  selectedUrl: string;
  qrSvg: string;
  interfaces: { name: string; ip: string; url: string; isVpnOrVirtual: boolean }[];
}

interface OfflinePackInfo {
  week: number;
  label: string;
  count: number;
  totalBytes: number;
  items: { trackId: string; bookId: string; title: string; size: number; url: string }[];
}

function downloadBlobFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const SyncSettingsPage: React.FC = () => {
  const {
    settings,
    saveSettings,
    theme,
    toggleTheme,
    triggerTestReminder,
    setServerModalOpen,
    runtimeMode,
    reprobeServer,
    toast,
    bumpDashboard,
  } = useApp();

  const [net, setNet] = useState<NetworkInfo | null>(null);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [connPref, setConnPrefState] = useState<ConnectionPref>(() => getConnectionPref());

  // On-device imported books overview
  const [localBooks, setLocalBooks] = useState<Record<string, LocalBookMeta>>({});
  const [allBooks, setAllBooks] = useState<BookItem[]>([]);
  const [importTarget, setImportTarget] = useState<BookItem | null>(null);

  // Reminder draft
  const [remEnabled, setRemEnabled] = useState(true);
  const [remTime, setRemTime] = useState('21:00');
  const [sunTime, setSunTime] = useState('21:00');
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const isNativeNotif = hasNativeNotifications();

  // Offline commute pack (Wi-Fi SW cache)
  const [packWeek, setPackWeek] = useState(1);
  const [packInfo, setPackInfo] = useState<OfflinePackInfo | null>(null);
  const [cached, setCached] = useState<CachedAudioMeta[]>(() => listCachedAudioMeta());
  const [dlProgress, setDlProgress] = useState<string | null>(null);

  // Path & Gemini key
  const [rootPath, setRootPath] = useState('D:\\07.日语口语');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (settings) {
      setRemEnabled(settings.reminderEnabled);
      setRemTime(settings.reminderTime);
      setSunTime(settings.sundayReminderTime);
      setChimeEnabled(settings.chimeEnabled);
      setRootPath(settings.textbookRoot);
      setGeminiModel(settings.geminiModel || 'gemini-2.5-flash');
    }
  }, [settings]);

  const loadLocalOverview = async () => {
    const [lm, bRes] = await Promise.all([
      listLocalBooksMeta().catch(() => ({} as Record<string, LocalBookMeta>)),
      apiFetch<{ books: BookItem[] }>('/api/books').catch(() => ({ books: [] as BookItem[] })),
    ]);
    setLocalBooks(lm);
    setAllBooks(bRes.books);
  };

  const loadNetwork = async (urlOverride?: string) => {
    if (runtimeMode !== 'server') {
      setNet(null);
      return;
    }
    const q = urlOverride ? `?url=${encodeURIComponent(urlOverride)}` : '';
    const data = await apiFetch<NetworkInfo | null>(`/api/network${q}`);
    setNet(data);
    if (data) setSelectedUrl(data.selectedUrl);
  };

  useEffect(() => {
    loadLocalOverview();
    loadNetwork().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtimeMode]);

  useEffect(() => {
    if (runtimeMode !== 'server') {
      setPackInfo(null);
      return;
    }
    apiFetch<OfflinePackInfo>(`/api/offline-pack/${packWeek}`)
      .then(setPackInfo)
      .catch(() => setPackInfo(null));
  }, [packWeek, runtimeMode]);

  const copyLanUrl = async () => {
    if (!selectedUrl) return;
    await navigator.clipboard.writeText(selectedUrl);
    setCopiedUrl(true);
    toast('已复制手机访问地址', 'success');
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleModePref = async (pref: ConnectionPref) => {
    setConnectionPref(pref);
    setConnPrefState(pref);
    const actual = await reprobeServer();
    toast(
      pref === 'standalone'
        ? '已切换为「纯独立运行模式」（不连接电脑，完全离线/流量可用）'
        : actual === 'server'
          ? '已连接到电脑服务端！'
          : '未探测到电脑服务端，当前自动运行在独立模式',
      'info'
    );
  };

  const requestNotifPerm = async () => {
    if (typeof Notification === 'undefined') {
      toast('请使用系统日历 .ics 或原生 Android App 系统通知', 'warn');
      return;
    }
    const p = await Notification.requestPermission();
    setNotifPerm(p);
    toast(p === 'granted' ? '通知权限已开启 ✓' : '通知权限未授予', p === 'granted' ? 'success' : 'warn');
  };

  const saveReminderSettings = async () => {
    await saveSettings({
      reminderEnabled: remEnabled,
      reminderTime: remTime,
      sundayReminderTime: sunTime,
      chimeEnabled,
    });
    toast(
      isNativeNotif
        ? `已写入手机系统离线定时闹钟（每日 ${remTime} / 周日 ${sunTime}）✓`
        : `提醒设置已保存（每日 ${remTime} / 周日 ${sunTime}）`,
      'success'
    );
  };

  const exportIcs = () => {
    if (runtimeMode === 'server') {
      window.open(resolveUrl('/api/reminders/ics'), '_blank');
      return;
    }
    const ics = buildClientIcs(remTime, sunTime);
    downloadBlobFile(ics, 'KoePath_JP_42Weeks_Reminders.ics', 'text/calendar;charset=utf-8');
    toast('已导出 42 周离线日历 .ics 文件！导入手机日历即可', 'success');
  };

  const exportBackupJson = async () => {
    if (runtimeMode === 'server') {
      window.open(resolveUrl('/api/backup/export'), '_blank');
      return;
    }
    const data = loadLocalState();
    downloadBlobFile(JSON.stringify(data, null, 2), `KoePath_Backup_${getLocalTodayStr()}.json`, 'application/json;charset=utf-8');
    toast('已导出本机进度 JSON 备份 ✓', 'success');
  };

  const downloadWeekPack = async () => {
    if (!packInfo || packInfo.items.length === 0) return;
    if (!isCacheAvailable()) {
      toast('当前浏览器不支持离线 Cache（建议改用上方「导入/整册离线保存」）', 'warn');
      return;
    }
    try {
      setDlProgress(`0 / ${packInfo.items.length}`);
      const res = await cacheAudioTracks(packInfo.items, (done, total, title) => {
        setDlProgress(`${done}/${total} · ${title.slice(0, 18)}`);
      });
      setCached(listCachedAudioMeta());
      toast(`W${packWeek} 离线包下载完成：成功 ${res.ok} 轨`, 'success');
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setDlProgress(null);
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await apiFetch('/api/backup/import', { method: 'POST', body: JSON.stringify(json) });
      bumpDashboard();
      toast('备份恢复成功！全部打卡/录音索引/笔记已同步', 'success');
    } catch (e) {
      toast(`恢复失败：${(e as Error).message}`, 'warn');
    }
  };

  const totalCachedBytes = cached.reduce((a, b) => a + (b.size || 0), 0);
  const localBookList = Object.values(localBooks);
  const totalLocalBookBytes = localBookList.reduce((a, b) => a + (b.pdfSize || 0) + (b.totalAudioBytes || 0), 0);
  const totalLocalBookTracks = localBookList.reduce((a, b) => a + b.tracks.length, 0);
  const coreBookIds = ['shadow-1', 'nihao-2', 'plan-pdf', 'shadow-2', 'dekiru-3', 'marugoto-b1-1', 'marugoto-b1-2'];

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      <div>
        <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">账号云同步 · 独立离线库 · 提醒设置</h1>
        <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          KoePath v2.0 支持手机 4G/5G/断网彻底独立运行，电脑与手机登录同一邮箱即可双向同步进度与录音
        </p>
      </div>

      {/* 1. Universal Email Cloud Account & Two-Way Sync */}
      <AccountSyncCard />

      {/* 2. Standalone Mode & On-Device Offline Textbook Library */}
      <section className="kp-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
              <HardDrive className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-[16px] flex flex-wrap items-center gap-2">
                <span>手机独立离线教材库（电脑关机也能看 PDF + 播 MP3）</span>
                {isNativePermanentStorage() && (
                  <span
                    className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                    style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
                  >
                    Android 原生永久存储
                  </span>
                )}
              </h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
                本机已保存 <strong>{localBookList.length}</strong> 册教材 · <strong>{totalLocalBookTracks}</strong> 轨音频 · 占用 {formatBytes(totalLocalBookBytes)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px]">
            {(
              [
                ['auto', '自动切换'],
                ['standalone', '始终独立运行'],
                ['server', '优先连电脑'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => handleModePref(k)}
                className="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer"
                style={{
                  background: connPref === k ? 'var(--indigo-soft)' : 'transparent',
                  color: connPref === k ? 'var(--indigo)' : 'var(--text-muted)',
                  borderColor: connPref === k ? 'var(--indigo)' : 'var(--border)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {coreBookIds.map((bid) => {
            const b = allBooks.find((x) => x.id === bid);
            if (!b) return null;
            const lm = localBooks[bid];
            const saved = Boolean(lm?.hasPdf || (lm?.tracks.length || 0) > 0);
            return (
              <div
                key={bid}
                className="rounded-xl border p-3 flex flex-col justify-between gap-2"
                style={{
                  borderColor: saved ? 'var(--teal)' : 'var(--border)',
                  background: saved ? 'color-mix(in srgb, var(--teal-soft) 35%, var(--surface))' : 'var(--surface-hover)',
                }}
              >
                <div>
                  <div className="font-bold text-[13px] font-jp truncate">{b.title}</div>
                  <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-soft)' }}>
                    {saved
                      ? `PDF ${lm.hasPdf ? '✓' : '—'} · ${lm.tracks.length} 轨 (${formatBytes((lm.pdfSize || 0) + lm.totalAudioBytes)})`
                      : b.phaseHint}
                  </div>
                </div>
                <button
                  onClick={() => setImportTarget(b)}
                  className="w-full py-1.5 rounded-lg text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
                >
                  {saved ? '管理离线文件' : runtimeMode === 'server' ? '拉取到本机 / 导入' : '导入 PDF / MP3'}
                </button>
              </div>
            );
          })}
          <a
            href={staticData.GDRIVE_FOLDER_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-dashed p-3 flex flex-col justify-center items-center text-center gap-1 hover:border-teal-500 transition-colors"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <ExternalLink className="w-4 h-4" style={{ color: 'var(--teal)' }} />
            <div className="font-bold text-[12.5px]">打开 Google Drive 教材库</div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-soft)' }}>手机 4G/5G 随时下载单册导入</div>
          </a>
        </div>
      </section>

      {/* 3. Daily Reminders + Native Android Alarms + .ics Export */}
      <section className="kp-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-[16px]">每日学习计划提醒（{isNativeNotif ? 'Android 系统离线闹钟' : '电脑托盘 + 手机离线日历'}）</h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
                {isNativeNotif
                  ? '已接入 Android 原生本地通知：保存时间后，即使关闭 App、手机断网、电脑关机也会每晚准时提醒！'
                  : '已默认对齐每晚 21:00 节奏（同步包含 Google Calendar 7 组行程 & Antigravity 21:00 守护）'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={triggerTestReminder} className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer">
              <Play className="w-3.5 h-3.5" /> 测试提醒弹窗
            </button>
            <button
              onClick={exportIcs}
              className="px-3.5 py-1.5 rounded-xl text-[12px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" /> 导出 .ics 手机离线日历
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12.5px]">
          <label className="p-3 rounded-xl kp-subtle flex items-center justify-between cursor-pointer">
            <span className="font-semibold">启用每日提醒</span>
            <input type="checkbox" checked={remEnabled} onChange={(e) => setRemEnabled(e.target.checked)} className="w-4 h-4 accent-teal-600" />
          </label>
          <div className="p-3 rounded-xl kp-subtle flex items-center justify-between gap-2">
            <span className="font-semibold">周一至周六</span>
            <input type="time" value={remTime} onChange={(e) => setRemTime(e.target.value)} className="kp-input px-2 py-1 text-[12.5px] tabular-nums" />
          </div>
          <div className="p-3 rounded-xl kp-subtle flex items-center justify-between gap-2">
            <span className="font-semibold">周日复盘</span>
            <input type="time" value={sunTime} onChange={(e) => setSunTime(e.target.value)} className="kp-input px-2 py-1 text-[12.5px] tabular-nums" />
          </div>
          <label className="p-3 rounded-xl kp-subtle flex items-center justify-between cursor-pointer">
            <span className="font-semibold">和风风铃提示音</span>
            <input type="checkbox" checked={chimeEnabled} onChange={(e) => setChimeEnabled(e.target.checked)} className="w-4 h-4 accent-teal-600" />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-3 flex-wrap" style={{ color: 'var(--text-muted)' }}>
            {!isNativeNotif && (
              <>
                <span>
                  通知权限：
                  <strong style={{ color: notifPerm === 'granted' ? 'var(--teal)' : 'var(--amber)' }}>
                    {notifPerm === 'granted' ? '已授权 ✓' : notifPerm === 'denied' ? '已拒绝' : '未请求'}
                  </strong>
                </span>
                {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                  <button onClick={requestNotifPerm} className="underline font-semibold cursor-pointer" style={{ color: 'var(--teal)' }}>
                    点此授权弹窗通知
                  </button>
                )}
              </>
            )}
            <a
              href={staticData.GDRIVE_PLAN_PDF_URL}
              target="_blank"
              rel="noreferrer"
              className="underline inline-flex items-center gap-1"
              style={{ color: 'var(--indigo)' }}
            >
              Google Drive 规划 PDF <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <button onClick={saveReminderSettings} className="px-4 py-1.5 rounded-xl text-[12.5px] font-bold kp-btn-primary cursor-pointer">
            保存提醒时间
          </button>
        </div>
      </section>

      {/* 4. Optional Home Wi-Fi / Tailscale LAN Pairing */}
      <section className="kp-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}>
              {runtimeMode === 'server' ? <Smartphone className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
            </span>
            <div>
              <h2 className="font-extrabold text-[16px]">可选：局域网 Wi-Fi 直连电脑（快速拉取整册大教材）</h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
                {runtimeMode === 'server'
                  ? '电脑服务端运行中 · 手机同 Wi-Fi 扫码可直接流式播全部 4,944 轨，或一键拉取整册存进手机离线库'
                  : '当前为手机独立运行模式（无需电脑）。回家连上同一 Wi-Fi 后可在此填入电脑局域网 IP 快速拉取教材'}
              </div>
            </div>
          </div>

          {net ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedUrl}
                  onChange={(e) => loadNetwork(e.target.value)}
                  className="kp-input px-3 py-2 text-[13px] font-mono font-semibold flex-1 min-w-[210px]"
                >
                  {net.interfaces.map((ifc) => (
                    <option key={ifc.url} value={ifc.url}>
                      {ifc.url} ({ifc.name}{ifc.isVpnOrVirtual ? ' · VPN/虚拟网卡' : ' · 推荐局域网'})
                    </option>
                  ))}
                  {net.interfaces.length === 0 && <option value={net.localUrl}>{net.localUrl}</option>}
                </select>
                <button onClick={copyLanUrl} className="px-3.5 py-2 rounded-xl text-[12.5px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer">
                  {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedUrl ? '已复制' : '复制地址'}</span>
                </button>
              </div>
              {net.hasVpn && (
                <div className="p-2.5 rounded-xl text-[11.5px] flex items-start gap-2" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    检测到 VPN 运行中（已优先选中真实 Wi-Fi 地址 <code>{net.primaryUrl}</code>）。若局域网扫码连不上，请在 VPN 开启 Allow LAN 并以管理员运行 <code>scripts\allow-lan-firewall.bat</code>。
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setServerModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold kp-btn-ghost inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Server className="w-3.5 h-3.5" />
                <span>{getServerBase() ? `电脑地址：${getServerBase()}（点击修改）` : '配置电脑 Wi-Fi / Tailscale 地址（可选）'}</span>
              </button>
            </div>
          )}
        </div>

        {net?.qrSvg && (
          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <div className="p-3 rounded-2xl bg-white shadow-md border border-slate-200">
              <div className="w-[164px] h-[164px] [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: net.qrSvg }} />
            </div>
            <div className="text-[11px] font-mono mt-1.5" style={{ color: 'var(--text-soft)' }}>{selectedUrl}</div>
          </div>
        )}
      </section>

      {/* 5. Weekly SW Commute Cache (only shown when connected to PC server) */}
      {runtimeMode === 'server' && (
        <section className="kp-card p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}>
                <DownloadCloud className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-extrabold text-[16px]">地铁通勤轻量音频包（按周缓存 Shadowing）</h2>
                <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>仅需 10–15 MB，出门前缓存本周核心跟读 MP3</div>
              </div>
            </div>
            <span className="text-[11.5px] tabular-nums font-semibold px-2.5 py-1 rounded-full" style={{ background: 'var(--bg-subtle)' }}>
              已缓存 {cached.length} 轨 · {formatBytes(totalCachedBytes)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select value={packWeek} onChange={(e) => setPackWeek(Number(e.target.value))} className="kp-input px-3 py-2 text-[13px] font-semibold">
              {Array.from({ length: 42 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>第 W{w} 周核心音轨</option>
              ))}
            </select>
            {packInfo && (
              <span className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                {packInfo.label} · 共 <strong>{packInfo.count}</strong> 轨 ({formatBytes(packInfo.totalBytes)})
              </span>
            )}
            <button
              onClick={downloadWeekPack}
              disabled={Boolean(dlProgress) || !packInfo?.count}
              className="ml-auto px-4 py-2 rounded-xl text-[12.5px] font-bold kp-btn-primary cursor-pointer disabled:opacity-50"
            >
              {dlProgress ? `缓存中 ${dlProgress}…` : `缓存 W${packWeek} 音频`}
            </button>
            {cached.length > 0 && (
              <button
                onClick={() => clearAllCachedAudio().then(() => { setCached([]); toast('已清空音频缓存', 'info'); })}
                className="px-3 py-2 rounded-xl text-[12px] text-red-500 border border-red-300 dark:border-red-900 cursor-pointer"
              >
                清空
              </button>
            )}
          </div>
          {cached.length > 0 && (
            <div className="max-h-36 overflow-y-auto divide-y rounded-xl border px-3" style={{ borderColor: 'var(--border)' }}>
              {cached.map((c) => (
                <div key={c.trackId} className="py-1.5 flex items-center justify-between text-[12px] gap-2">
                  <span className="truncate font-jp">{c.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>{formatBytes(c.size)}</span>
                    <button onClick={() => removeCachedTrack(c.trackId, c.url).then(() => setCached(listCachedAudioMeta()))} className="p-1 text-red-500 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. Appearance, PC Textbook Path & Optional Gemini Key */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="kp-card p-5 space-y-3 text-[12.5px]">
          <div className="font-extrabold text-[15px] flex items-center gap-2">
            <FolderSync className="w-4 h-4" style={{ color: 'var(--teal)' }} />
            <span>外观与本地路径</span>
          </div>
          {runtimeMode === 'server' && (
            <div className="space-y-1.5">
              <label className="text-[11.5px] font-semibold" style={{ color: 'var(--text-soft)' }}>电脑本地教材根目录</label>
              <div className="flex gap-2">
                <input value={rootPath} onChange={(e) => setRootPath(e.target.value)} className="kp-input flex-1 px-3 py-2 font-mono text-[12px]" />
                <button
                  onClick={() => saveSettings({ textbookRoot: rootPath }).then(() => toast('教材目录已更新并重新扫描 ✓', 'success'))}
                  className="px-3.5 py-2 rounded-xl font-bold kp-btn-primary cursor-pointer shrink-0"
                >
                  保存并扫描
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="font-semibold">界面主题（晚间 21:00 推荐护眼暗色）</div>
              <div className="text-[11px]" style={{ color: 'var(--text-soft)' }}>和纸暖白日间 / 墨蓝深夜暗色</div>
            </div>
            <button onClick={toggleTheme} className="px-3.5 py-2 rounded-xl kp-btn-ghost font-semibold flex items-center gap-1.5 cursor-pointer">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? '切至日间' : '切至暗色'}</span>
            </button>
          </div>
        </section>

        <section className="kp-card p-5 space-y-3 text-[12.5px]">
          <div className="font-extrabold text-[15px] flex items-center gap-2">
            <KeyRound className="w-4 h-4" style={{ color: 'var(--violet)' }} />
            <span>可选：内置 AI 对练 Gemini API Key</span>
          </div>
          <p className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
            仅保存在当前设备（不上传云端）。填入后在手机 4G/5G 独立模式下也能直接开启「COBOL 实战 → 内置 AI 对练」。
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder={settings?.hasGeminiKey ? '已配置（输入新 Key 覆盖）' : '粘贴 Gemini API Key (AIza...)'}
              className="kp-input flex-1 px-3 py-2 font-mono text-[12px]"
            />
            <input
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="kp-input w-40 px-2.5 py-2 font-mono text-[11.5px] hidden sm:block"
              title="模型名称"
            />
          </div>
          <div className="flex items-center justify-between">
            {settings?.hasGeminiKey ? (
              <button
                onClick={() => saveSettings({ geminiApiKey: '' }).then(() => { setGeminiKey(''); toast('已清除 Gemini Key', 'info'); })}
                className="text-[11.5px] text-red-500 underline cursor-pointer"
              >
                清除已存 Key
              </button>
            ) : <span />}
            <button
              onClick={() => saveSettings({ ...(geminiKey ? { geminiApiKey: geminiKey } : {}), geminiModel }).then(() => { setGeminiKey(''); toast('AI 设置已保存', 'success'); })}
              className="px-3.5 py-1.5 rounded-xl font-bold kp-btn-primary cursor-pointer"
            >
              保存 AI 配置
            </button>
          </div>
        </section>
      </div>

      {/* 7. JSON Local Backup / Restore */}
      <section className="kp-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-extrabold text-[15px] flex items-center gap-2">
            <Database className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
            <span>学习进度手动备份 / 恢复（JSON）</span>
          </div>
          <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            除上方全自动邮箱云同步外，也可随时离线导出完整 JSON 进度快照，支持跨设备导入合并。
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={exportBackupJson} className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-ghost flex items-center gap-1.5 cursor-pointer">
            <DownloadCloud className="w-3.5 h-3.5" /> 导出 JSON 备份
          </button>
          <button onClick={() => backupInputRef.current?.click()} className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-ghost flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> 导入恢复
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportBackup(f);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      <BookImportModal
        book={importTarget}
        onClose={() => setImportTarget(null)}
        onUpdated={() => { loadLocalOverview().catch(() => {}); }}
      />
    </div>
  );
};
