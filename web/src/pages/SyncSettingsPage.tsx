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
} from 'lucide-react';
import { apiFetch, getServerBase, resolveUrl } from '../lib/api';
import {
  cacheAudioTracks,
  clearAllCachedAudio,
  isCacheAvailable,
  listCachedAudioMeta,
  removeCachedTrack,
  type CachedAudioMeta,
} from '../lib/offlineCache';
import { formatBytes } from '../lib/format';
import { useApp } from '../store/AppContext';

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

export const SyncSettingsPage: React.FC = () => {
  const { settings, saveSettings, theme, toggleTheme, triggerTestReminder, setServerModalOpen, toast, bumpDashboard } = useApp();
  const [net, setNet] = useState<NetworkInfo | null>(null);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Reminder draft
  const [remEnabled, setRemEnabled] = useState(true);
  const [remTime, setRemTime] = useState('21:00');
  const [sunTime, setSunTime] = useState('21:00');
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');

  // Offline commute pack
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

  const loadNetwork = async (urlOverride?: string) => {
    const q = urlOverride ? `?url=${encodeURIComponent(urlOverride)}` : '';
    const data = await apiFetch<NetworkInfo>(`/api/network${q}`);
    setNet(data);
    setSelectedUrl(data.selectedUrl);
  };

  useEffect(() => {
    loadNetwork().catch(() => {});
  }, []);

  useEffect(() => {
    apiFetch<OfflinePackInfo>(`/api/offline-pack/${packWeek}`)
      .then(setPackInfo)
      .catch(() => setPackInfo(null));
  }, [packWeek]);

  const copyLanUrl = async () => {
    if (!selectedUrl) return;
    await navigator.clipboard.writeText(selectedUrl);
    setCopiedUrl(true);
    toast('已复制手机访问地址', 'success');
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const requestNotifPerm = async () => {
    if (typeof Notification === 'undefined') {
      toast('当前环境不支持网页通知，建议使用下方 .ics 导入系统日历或桌面托盘提醒', 'warn');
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
    toast(`提醒设置已保存（每日 ${remTime} / 周日 ${sunTime}）`, 'success');
  };

  const downloadWeekPack = async () => {
    if (!packInfo || packInfo.items.length === 0) return;
    if (!isCacheAvailable()) {
      toast('当前浏览器不支持离线 Cache（建议在 HTTPS / 本机 / PWA 独立模式下使用）', 'warn');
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

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      <div>
        <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">手机 App 互联 · 每日提醒 · 系统设置</h1>
        <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          桌面端与手机端实时共享同一份 SQLite 学习进度、录音档案与 4.49 GB 教材曲库
        </p>
      </div>

      {/* 1. Mobile App QR Pairing */}
      <section className="kp-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-[16px]">手机移动 App 一键扫码安装（iOS & Android）</h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>手机与电脑连接同一个 Wi-Fi，扫码即可直接看 PDF + 播全部 4,944 个 MP3 + 同步打卡</div>
            </div>
          </div>

          {net && (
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px]">
                <div className="p-3 rounded-xl kp-subtle space-y-1">
                  <div className="font-bold">🍎 iPhone（iOS Safari）添加到桌面 App</div>
                  <div style={{ color: 'var(--text-muted)' }}>扫码打开 → 点底部「分享」图标 → 「添加到主屏幕」→ 桌面生成独立 KoePath 图标，全屏无地址栏！</div>
                </div>
                <div className="p-3 rounded-xl kp-subtle space-y-1">
                  <div className="font-bold">🤖 Android（Chrome / Edge）安装 App</div>
                  <div style={{ color: 'var(--text-muted)' }}>扫码打开 → 点右上角菜单 → 「安装应用 / 添加到主屏幕」；也可用内置 <code>mobile-android/</code> Capacitor 工程打包原生 APK！</div>
                </div>
              </div>

              {net.hasVpn && (
                <div className="p-2.5 rounded-xl text-[11.5px] flex items-start gap-2" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    检测到电脑当前运行了 VPN（已自动优先选中真实 Wi-Fi 地址 <code>{net.primaryUrl}</code>）。若手机打不开，请在 VPN 中开启「允许局域网连接 (LAN)」，并右键管理员运行项目目录 <code>scripts\allow-lan-firewall.bat</code> 放行 3210 端口。
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SVG QR Code */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center">
          <div className="p-3 rounded-2xl bg-white shadow-md border border-slate-200">
            {net?.qrSvg ? (
              <div className="w-[180px] h-[180px] [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: net.qrSvg }} />
            ) : (
              <div className="w-[180px] h-[180px] flex items-center justify-center text-xs text-slate-400">生成二维码中…</div>
            )}
          </div>
          <div className="text-[11px] font-mono mt-2" style={{ color: 'var(--text-soft)' }}>{selectedUrl || 'http://192.168.20.33:3210'}</div>
          <button
            onClick={() => setServerModalOpen(true)}
            className="mt-1.5 text-[11.5px] underline flex items-center gap-1 cursor-pointer"
            style={{ color: 'var(--teal)' }}
          >
            <Server className="w-3 h-3" /> {getServerBase() ? `当前连向：${getServerBase()}` : '切换自定义服务器 IP（原生 APK 用）'}
          </button>
        </div>
      </section>

      {/* 2. Daily Reminders + .ics Export */}
      <section className="kp-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-[16px]">每日学习计划提醒（电脑托盘 + 手机离线日历）</h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>已默认对齐你设定的每晚 21:00 节奏（含 7 组 Google Calendar 行程 & Antigravity 21:00 守护任务）</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={triggerTestReminder} className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer">
              <Play className="w-3.5 h-3.5" /> 测试提醒弹窗
            </button>
            <a
              href={resolveUrl('/api/reminders/ics')}
              download="KoePath_JP_42Weeks_Reminders.ics"
              className="px-3.5 py-1.5 rounded-xl text-[12px] font-bold kp-btn-primary flex items-center gap-1.5"
            >
              <CalendarPlus className="w-3.5 h-3.5" /> 导出 .ics 手机离线日历
            </a>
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
            <span>
              系统通知权限：
              <strong style={{ color: notifPerm === 'granted' ? 'var(--teal)' : 'var(--amber)' }}>
                {notifPerm === 'granted' ? '已授权 ✓' : notifPerm === 'denied' ? '已拒绝' : '未请求'}
              </strong>
            </span>
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
              <button onClick={requestNotifPerm} className="underline font-semibold cursor-pointer" style={{ color: 'var(--teal)' }}>
                点此授权弹窗通知
              </button>
            )}
            <a
              href="https://drive.google.com/file/d/1IrrqWE3Kk_FOERMRJ2I9ME7XDtLbJOgj/view?usp=drivesdk"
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

      {/* 3. Commute Offline Audio Pack Manager */}
      <section className="kp-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}>
              <DownloadCloud className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-extrabold text-[16px]">地铁通勤离线音频包（按周一键缓存）</h2>
              <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
                出门前缓存本周 Shadowing MP3，脱离 Wi-Fi 也能倍速播放 + A-B 复读 + 锁屏切歌
              </div>
            </div>
          </div>
          <span className="text-[11.5px] tabular-nums font-semibold px-2.5 py-1 rounded-full" style={{ background: 'var(--bg-subtle)' }}>
            本机已存 {cached.length} 轨 · {formatBytes(totalCachedBytes)}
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
            {dlProgress ? `缓存中 ${dlProgress}…` : `缓存 W${packWeek} 离线包`}
          </button>
          {cached.length > 0 && (
            <button
              onClick={() => clearAllCachedAudio().then(() => { setCached([]); toast('已清空所有离线音频缓存', 'info'); })}
              className="px-3 py-2 rounded-xl text-[12px] text-red-500 border border-red-300 dark:border-red-900 cursor-pointer"
            >
              清空缓存
            </button>
          )}
        </div>

        {cached.length > 0 && (
          <div className="max-h-40 overflow-y-auto divide-y rounded-xl border px-3" style={{ borderColor: 'var(--border)' }}>
            {cached.map((c) => (
              <div key={c.trackId} className="py-1.5 flex items-center justify-between text-[12px] gap-2">
                <span className="truncate font-jp">{c.title}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>{formatBytes(c.size)}</span>
                  <button
                    onClick={() => removeCachedTrack(c.trackId, c.url).then(() => setCached(listCachedAudioMeta()))}
                    className="p-1 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. System Settings, Gemini Key & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="kp-card p-5 space-y-3 text-[12.5px]">
          <div className="font-extrabold text-[15px] flex items-center gap-2">
            <FolderSync className="w-4 h-4" style={{ color: 'var(--teal)' }} />
            <span>教材路径与外观</span>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11.5px] font-semibold" style={{ color: 'var(--text-soft)' }}>本地教材根目录</label>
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

          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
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
            仅保存在你本机 <code>data/koepath.db</code>。填入后可在「COBOL 实战 → AI 情景模拟库」直接开启内置语音对练；不填不影响任何核心功能。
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

      {/* 5. Backup & Native Android Project Info */}
      <section className="kp-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-extrabold text-[15px] flex items-center gap-2">
            <Database className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
            <span>学习进度备份 / 恢复 & 原生 Android 工程</span>
          </div>
          <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            建议每月导出 1 份 JSON 备份到 Google Drive。原生 Android Studio / Capacitor 7 工程位于 <code>mobile-android/android</code>，并已附带 GitHub Actions 云端自动打包 <code>.apk</code> 工作流。
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={resolveUrl('/api/backup/export')}
            className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-ghost flex items-center gap-1.5"
          >
            <DownloadCloud className="w-3.5 h-3.5" /> 导出 JSON 备份
          </a>
          <button
            onClick={() => backupInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl text-[12px] font-bold kp-btn-ghost flex items-center gap-1.5 cursor-pointer"
          >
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
    </div>
  );
};
