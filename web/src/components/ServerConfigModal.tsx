import React, { useState } from 'react';
import { Server, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { getServerBase, setServerBase } from '../lib/api';
import { useApp } from '../store/AppContext';

export const ServerConfigModal: React.FC = () => {
  const { serverModalOpen, setServerModalOpen, refreshSettings, toast } = useApp();
  const [url, setUrl] = useState(getServerBase() || 'http://192.168.20.33:3210');
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!serverModalOpen) return null;

  const testAndSave = async () => {
    const clean = url.trim().replace(/\/+$/, '');
    setTesting(true);
    setStatus(null);
    try {
      const target = clean ? `${clean}/api/health` : '/api/health';
      const r = await fetch(target);
      const data = await r.json();
      if (!r.ok || !data?.ok) throw new Error('健康检查未通过');
      setServerBase(clean);
      setStatus({ ok: true, msg: `连接成功！已发现 ${data.bookCount} 册教材 / ${data.totalTracks} 个 MP3` });
      await refreshSettings();
      toast('已连接到 KoePath 本地学习服务端', 'success');
      window.setTimeout(() => setServerModalOpen(false), 700);
    } catch (e) {
      setStatus({ ok: false, msg: `无法连接：${(e as Error).message}。请确认电脑和手机在同一 Wi-Fi 且服务端已启动。` });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="kp-card-elevated max-w-md w-full p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 font-bold text-[15px]">
            <Server className="w-4 h-4" style={{ color: 'var(--teal)' }} />
            <span>连接电脑 KoePath 服务端</span>
          </div>
          <button onClick={() => setServerModalOpen(false)} className="p-1 rounded-lg kp-btn-ghost cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[12.5px] leading-relaxed mb-3" style={{ color: 'var(--text-muted)' }}>
          原生手机 App / 远程浏览器可通过同一 Wi-Fi 局域网地址直连电脑上的 <code>D:\07.日语口语</code>（全部 14 册 PDF 与 4,944 个 MP3），并双向同步打卡与录音。留空则使用当前页面同源地址。
        </p>
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="例如 http://192.168.20.33:3210"
          className="kp-input w-full px-3 py-2.5 text-[13.5px] mb-3"
        />
        {status && (
          <div
            className="flex items-start gap-2 p-2.5 rounded-xl text-[12px] mb-3"
            style={{
              background: status.ok ? 'var(--teal-soft)' : 'var(--crimson-soft)',
              color: status.ok ? 'var(--teal)' : 'var(--crimson)',
            }}
          >
            {status.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{status.msg}</span>
          </div>
        )}
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={() => {
              setServerBase('');
              setUrl('');
              refreshSettings();
              setServerModalOpen(false);
            }}
            className="px-3 py-2 rounded-xl text-[12.5px] kp-btn-ghost cursor-pointer"
          >
            恢复默认同源
          </button>
          <button
            onClick={testAndSave}
            disabled={testing}
            className="px-4 py-2 rounded-xl text-[12.5px] font-semibold kp-btn-primary cursor-pointer disabled:opacity-60"
          >
            {testing ? '连接测试中…' : '测试并保存'}
          </button>
        </div>
      </div>
    </div>
  );
};
