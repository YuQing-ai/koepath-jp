import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Mail,
  Lock,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Settings2,
  Copy,
  Check,
  QrCode,
  ShieldCheck,
  KeyRound,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  getSupabaseClient,
  getSupabaseConfig,
  getSyncRecordingsEnabled,
  saveSupabaseConfig,
  setSyncRecordingsEnabled,
} from '../lib/cloudSync';
import { resolveUrl } from '../lib/api';
import { useApp } from '../store/AppContext';

const SCHEMA_SQL_SNIPPET = `-- 复制到 Supabase 控制台 → SQL Editor → Run（完整版见仓库 supabase/schema.sql）
create table if not exists public.koepath_user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schema_version integer not null default 2,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.koepath_user_state to authenticated;
alter table public.koepath_user_state enable row level security;
drop policy if exists "Users can read own state" on public.koepath_user_state;
create policy "Users can read own state" on public.koepath_user_state for select using (auth.uid() = user_id);
drop policy if exists "Users can insert own state" on public.koepath_user_state;
create policy "Users can insert own state" on public.koepath_user_state for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update own state" on public.koepath_user_state;
create policy "Users can update own state" on public.koepath_user_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit)
values ('koepath-recordings', 'koepath-recordings', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

drop policy if exists "Users can read own recordings" on storage.objects;
create policy "Users can read own recordings" on storage.objects for select using (bucket_id = 'koepath-recordings' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "Users can upload own recordings" on storage.objects;
create policy "Users can upload own recordings" on storage.objects for insert with check (bucket_id = 'koepath-recordings' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "Users can update own recordings" on storage.objects;
create policy "Users can update own recordings" on storage.objects for update using (bucket_id = 'koepath-recordings' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "Users can delete own recordings" on storage.objects;
create policy "Users can delete own recordings" on storage.objects for delete using (bucket_id = 'koepath-recordings' and auth.uid()::text = (storage.foldername(name))[1]);`;

function formatSyncTime(iso: string | null): string {
  if (!iso) return '尚未同步';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '尚未同步';
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 15) return '刚刚';
  if (diffSec < 60) return `${diffSec} 秒前`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  return `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

export const AccountSyncCard: React.FC = () => {
  const {
    cloudUser,
    cloudConfigured,
    syncStatus,
    lastSyncAt,
    syncError,
    syncNow,
    refreshCloudAuth,
    signOutCloud,
    runtimeMode,
    toast,
  } = useApp();

  const cfg = getSupabaseConfig();
  const [showConfig, setShowConfig] = useState(!cloudConfigured);
  const [showGuide, setShowGuide] = useState(false);
  const [sbUrl, setSbUrl] = useState(cfg.url);
  const [sbKey, setSbKey] = useState(cfg.anonKey);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [configQrSvg, setConfigQrSvg] = useState<string | null>(null);
  const [syncRecs, setSyncRecs] = useState(getSyncRecordingsEnabled());

  // Email auth form (works with ANY email: QQ / 163 / Gmail / Outlook / iCloud / Work)
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'otp' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const c = getSupabaseConfig();
    if (c.url) setSbUrl(c.url);
    if (c.anonKey) setSbKey(c.anonKey);
  }, [cloudConfigured]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = sbUrl.trim();
    const k = sbKey.trim();
    if (!u && !k) {
      saveSupabaseConfig('', '');
      await refreshCloudAuth();
      toast('已清除云同步配置', 'info');
      return;
    }
    if (!/^https:\/\/.+/i.test(u) || k.length < 20) {
      toast('请填写有效的 Supabase Project URL（https://...）和 Anon Public Key', 'warn');
      return;
    }
    saveSupabaseConfig(u, k);
    await refreshCloudAuth();
    setShowConfig(false);
    toast('云同步后端已配置！现在可以用任意邮箱注册或登录', 'success');
  };

  const handlePasteQuickCode = async () => {
    try {
      const txt = (await navigator.clipboard.readText()).trim();
      const parsed = JSON.parse(txt) as { url?: string; anonKey?: string };
      if (parsed?.url && parsed?.anonKey) {
        setSbUrl(parsed.url);
        setSbKey(parsed.anonKey);
        saveSupabaseConfig(parsed.url, parsed.anonKey);
        await refreshCloudAuth();
        setShowConfig(false);
        toast('已一键导入云同步配置 ✓', 'success');
      } else {
        toast('剪贴板不是有效的 KoePath 配置码', 'warn');
      }
    } catch {
      toast('请先在电脑端点击「复制配置码」再粘贴到手机', 'warn');
    }
  };

  const generateConfigQr = async () => {
    if (configQrSvg) { setConfigQrSvg(null); return; }
    const c = getSupabaseConfig();
    if (!c.url || !c.anonKey) return;
    if (runtimeMode !== 'server') {
      toast('请在电脑端生成扫码，或点「复制配置码」发到手机', 'info');
      return;
    }
    try {
      const netR = await fetch(resolveUrl('/api/network'));
      const net = await netR.json();
      const shareUrl = `${net.primaryUrl}/?tab=settings&sb_url=${encodeURIComponent(c.url)}&sb_key=${encodeURIComponent(c.anonKey)}`;
      const qrR = await fetch(resolveUrl(`/api/qr?text=${encodeURIComponent(shareUrl)}`));
      const qr = await qrR.json();
      setConfigQrSvg(qr.svg);
    } catch {
      toast('生成二维码失败', 'warn');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) {
      setShowConfig(true);
      setMsg({ ok: false, text: '请先在下方填入 Supabase URL 与 Anon Key（免费注册，2 分钟完成）。' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setMsg({ ok: false, text: '请输入有效的邮箱地址（QQ / 163 / Gmail / Outlook 等均可）。' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      if (authMode === 'login') {
        if (password.length < 6) throw new Error('密码至少 6 位');
        const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        await refreshCloudAuth();
        toast('登录成功！正在自动双向同步学习进度…', 'success');
        await syncNow(true);
      } else if (authMode === 'register') {
        if (password.length < 6) throw new Error('请设置至少 6 位密码');
        const { data, error } = await sb.auth.signUp({ email: cleanEmail, password });
        if (error) throw error;
        if (data.session) {
          await refreshCloudAuth();
          toast('注册并登录成功！正在同步初始进度…', 'success');
          await syncNow(true);
        } else {
          setMsg({
            ok: true,
            text: `确认邮件已发送至 ${cleanEmail}（请顺便检查垃圾箱）。点击邮件中的确认链接后即可登录！（也可在 Supabase 关闭 Confirm email 实现免验证秒登）`,
          });
        }
      } else if (authMode === 'otp') {
        if (!otpSent) {
          const { error } = await sb.auth.signInWithOtp({ email: cleanEmail });
          if (error) throw error;
          setOtpSent(true);
          setMsg({ ok: true, text: `验证码/登录邮件已发送到 ${cleanEmail}，请输入邮件中的 6–8 位数字验证码。` });
        } else {
          const token = otpCode.trim();
          if (!token) throw new Error('请输入邮箱收到的验证码');
          const { error } = await sb.auth.verifyOtp({ email: cleanEmail, token, type: 'email' });
          if (error) throw error;
          setOtpSent(false);
          setOtpCode('');
          await refreshCloudAuth();
          toast('验证登录成功！正在自动同步…', 'success');
          await syncNow(true);
        }
      } else if (authMode === 'reset') {
        const { error } = await sb.auth.resetPasswordForEmail(cleanEmail);
        if (error) throw error;
        setMsg({ ok: true, text: `密码重置邮件已发送至 ${cleanEmail}，请按邮件指引重置密码。` });
      }
    } catch (err) {
      const m = (err as Error).message || '操作失败';
      const friendly =
        /invalid login credentials/i.test(m)
          ? '邮箱或密码错误（如果刚注册，请先前往邮箱点击确认链接）'
          : /email not confirmed/i.test(m)
            ? '该邮箱尚未完成验证，请查看收件箱/垃圾箱中的确认邮件'
            : /user already registered/i.test(m)
              ? '该邮箱已注册，请直接切换到「密码登录」或「邮箱验证码」'
              : m;
      setMsg({ ok: false, text: friendly });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="kp-card p-5 space-y-4 border-2" style={{ borderColor: cloudUser ? 'var(--teal)' : 'var(--border)' }}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              background: cloudUser ? 'var(--teal-soft)' : 'var(--indigo-soft)',
              color: cloudUser ? 'var(--teal)' : 'var(--indigo)',
            }}
          >
            {cloudUser ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </span>
          <div>
            <h2 className="font-extrabold text-[16px] flex items-center gap-2 flex-wrap">
              <span>全邮箱账号云同步（电脑 ↔ 手机 4G/5G 实时互通）</span>
              {cloudUser && (
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                  {syncStatus === 'syncing' ? '同步中…' : syncStatus === 'error' ? '同步待重试' : `已同步 · ${formatSyncTime(lastSyncAt)}`}
                </span>
              )}
            </h2>
            <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
              支持 QQ / 163 / Gmail / Outlook / iCloud 等任意邮箱 · 离线可先打卡，联网自动按时间戳合并
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowConfig((v) => !v)}
          className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1.5 cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>{cloudConfigured ? '云服务配置' : '配置 Supabase'}</span>
        </button>
      </div>

      {/* Logged-in Dashboard */}
      {cloudUser ? (
        <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--bg-subtle)' }}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full flex items-center justify-center font-black text-white shrink-0" style={{ background: '#0F766E' }}>
                {(cloudUser.email || 'U')[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[14px] truncate">{cloudUser.email}</div>
                <div className="text-[11.5px] flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-soft)' }}>
                  <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-teal-600" /> RLS 私有加密隔离</span>
                  <span>· 上次同步：{formatSyncTime(lastSyncAt)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                onClick={() => syncNow(false)}
                disabled={syncStatus === 'syncing'}
                className="px-4 py-2 rounded-xl text-[12.5px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>{syncStatus === 'syncing' ? '双向同步中…' : '立即双向同步'}</span>
              </button>
              <button
                onClick={signOutCloud}
                className="px-3 py-2 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> 退出
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[12px]" style={{ borderColor: 'var(--border)' }}>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={syncRecs}
                onChange={(e) => {
                  setSyncRecs(e.target.checked);
                  setSyncRecordingsEnabled(e.target.checked);
                  toast(e.target.checked ? '已开启录音文件云端跨端同步' : '仅同步文字进度，不同步录音音频', 'info');
                }}
                className="accent-teal-600 w-4 h-4"
              />
              <span>同步语音录音文件（月度对比 / 睡前独白 / 教材跟读，私有存储桶 ≤25MB/条）</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  const c = getSupabaseConfig();
                  await navigator.clipboard.writeText(JSON.stringify({ url: c.url, anonKey: c.anonKey }));
                  setCopiedBundle(true);
                  toast('已复制配置码！在手机端粘贴即可免手打 URL/Key', 'success');
                  window.setTimeout(() => setCopiedBundle(false), 2000);
                }}
                className="text-[11.5px] underline flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--indigo)' }}
              >
                {copiedBundle ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>复制配置码给手机</span>
              </button>
              {runtimeMode === 'server' && (
                <button
                  onClick={generateConfigQr}
                  className="text-[11.5px] underline flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--teal)' }}
                >
                  <QrCode className="w-3 h-3" />
                  <span>{configQrSvg ? '隐藏配置码' : '手机扫码导入配置'}</span>
                </button>
              )}
            </div>
          </div>

          {syncError && (
            <div className="p-2.5 rounded-lg text-[11.5px] flex items-start gap-2" style={{ background: 'var(--crimson-soft)', color: 'var(--crimson)' }}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
          )}

          {configQrSvg && (
            <div className="flex flex-col items-center p-3 rounded-xl bg-white border text-slate-700 space-y-1.5">
              <div className="w-40 h-40 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: configQrSvg }} />
              <div className="text-[11px]">手机同 Wi-Fi 扫码后自动写入云同步配置（随后用同一邮箱登录即可）</div>
            </div>
          )}
        </div>
      ) : cloudConfigured ? (
        /* Universal Email Login / Register Form */
        <form onSubmit={handleAuthSubmit} className="rounded-xl p-4 space-y-3" style={{ background: 'var(--bg-subtle)' }}>
          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            {(
              [
                ['login', '密码登录'],
                ['register', '邮箱注册'],
                ['otp', '邮箱验证码免密'],
                ['reset', '忘记密码'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => { setAuthMode(k); setMsg(null); setOtpSent(false); }}
                className="px-3 py-1 rounded-lg font-bold border cursor-pointer"
                style={{
                  background: authMode === k ? 'var(--surface)' : 'transparent',
                  color: authMode === k ? 'var(--indigo)' : 'var(--text-muted)',
                  borderColor: authMode === k ? 'var(--indigo)' : 'transparent',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-soft)' }} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="输入任意邮箱（QQ / 163 / Gmail / Outlook…）"
                className="kp-input w-full pl-9 pr-3 py-2 text-[13px]"
                required
              />
            </div>

            {(authMode === 'login' || authMode === 'register') && (
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-soft)' }} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === 'register' ? '设置登录密码（至少 6 位）' : '输入密码'}
                  className="kp-input w-full pl-9 pr-3 py-2 text-[13px]"
                  minLength={6}
                  required
                />
              </div>
            )}

            {authMode === 'otp' && otpSent && (
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-soft)' }} />
                <input
                  type="text"
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="输入邮箱收到的数字验证码"
                  className="kp-input w-full pl-9 pr-3 py-2 text-[13px] tabular-nums"
                  required
                />
              </div>
            )}
          </div>

          {msg && (
            <div
              className="p-2.5 rounded-xl text-[12px] flex items-start gap-2"
              style={{
                background: msg.ok ? 'var(--teal-soft)' : 'var(--crimson-soft)',
                color: msg.ok ? 'var(--teal)' : 'var(--crimson)',
              }}
            >
              {msg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{msg.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--text-soft)' }}>
              电脑端与手机端登录同一个邮箱，即可在 Wi-Fi / 4G / 5G 下自动同步全部学习进度与录音。
            </span>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl text-[13px] font-bold kp-btn-primary cursor-pointer disabled:opacity-60"
            >
              {busy
                ? '处理中…'
                : authMode === 'login'
                  ? '登录并同步'
                  : authMode === 'register'
                    ? '立即注册账号'
                    : authMode === 'otp'
                      ? otpSent ? '验证并登录' : '发送邮箱验证码'
                      : '发送重置邮件'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Supabase Backend Configuration Panel */}
      {showConfig && (
        <form onSubmit={handleSaveConfig} className="rounded-xl border p-4 space-y-3 text-[12px]" style={{ borderColor: 'var(--border)', background: 'var(--surface-hover)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[13px]">
              免费私有云同步后端（Supabase 永久免费档 · 500MB 数据库 + 1GB 录音存储）
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handlePasteQuickCode} className="px-2.5 py-1 rounded-lg kp-btn-ghost text-[11.5px] font-semibold cursor-pointer">
                从剪贴板导入配置码
              </button>
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="text-[11.5px] font-semibold flex items-center gap-0.5 cursor-pointer"
                style={{ color: 'var(--teal)' }}
              >
                <span>2分钟开通教程</span>
                {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {showGuide && (
            <div className="p-3 rounded-xl space-y-2 text-[11.5px] leading-relaxed" style={{ background: 'var(--bg-subtle)' }}>
              <ol className="list-decimal pl-5 space-y-1">
                <li>打开 <a href="https://supabase.com" target="_blank" rel="noreferrer" className="underline font-semibold" style={{ color: 'var(--indigo)' }}>supabase.com</a>（用 GitHub 一键免费登录）→ 点 <strong>New project</strong>（地区选 Tokyo / Singapore，约 1 分钟建好）。</li>
                <li>进入左侧 <strong>SQL Editor → New query</strong>，点击下方按钮复制建表与安全策略 SQL，粘贴后点 <strong>Run</strong>。</li>
                <li>（推荐免邮件确认）进入 <strong>Authentication → Providers → Email</strong>，确认开启 Email（如果想注册完秒登不收验证邮件，可关闭 <code>Confirm email</code>）。</li>
                <li>进入 <strong>Project Settings → Data API / API Keys</strong>，复制 <strong>Project URL</strong> 和 <strong>anon / publishable public key</strong> 填到下方即可！（也可写入 GitHub 仓库 Secrets：<code>VITE_SUPABASE_URL</code> 与 <code>VITE_SUPABASE_ANON_KEY</code>，以后打包的 APK 会自动内置免填写）</li>
              </ol>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(SCHEMA_SQL_SNIPPET);
                  setCopiedSql(true);
                  toast('已复制建表 SQL！直接粘贴到 Supabase SQL Editor 运行', 'success');
                  window.setTimeout(() => setCopiedSql(false), 2000);
                }}
                className="px-3 py-1.5 rounded-lg kp-btn-primary text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSql ? '已复制 SQL!' : '一键复制建表与 RLS SQL'}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-soft)' }}>Supabase Project URL</label>
              <input
                type="url"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://xxxxxxxxxxxx.supabase.co"
                className="kp-input w-full px-3 py-2 font-mono text-[12px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-soft)' }}>Anon / Publishable Public Key</label>
              <input
                type="text"
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="eyJhbGciOi... 或 sb_publishable_..."
                className="kp-input w-full px-3 py-2 font-mono text-[12px]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--text-soft)' }}>
              {cfg.source === 'env' ? '当前已内置环境变量配置（下方填写可覆盖）' : '不配置也可 100% 纯离线独立使用本机学习功能'}
            </span>
            <div className="flex items-center gap-2">
              {cloudConfigured && (
                <button
                  type="button"
                  onClick={async () => {
                    saveSupabaseConfig('', '');
                    setSbUrl('');
                    setSbKey('');
                    await refreshCloudAuth();
                    toast('已清除本地 Supabase 配置', 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg text-[11.5px] text-red-500 underline cursor-pointer"
                >
                  清除
                </button>
              )}
              <button type="submit" className="px-4 py-1.5 rounded-xl font-bold kp-btn-primary cursor-pointer">
                保存云配置
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
};
