import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Upload,
  Play,
  Pause,
  Trash2,
  Volume2,
  Plus,
  CheckCircle2,
  Circle,
  BookOpen,
  ArrowLeftRight,
  FolderOpen,
  BookmarkCheck,
} from 'lucide-react';
import { apiFetch, blobToBase64, resolveUrl } from '../lib/api';
import { formatBytes, formatTime, getLocalTodayStr, PHRASE_CATEGORIES } from '../lib/format';
import { speakJapanese } from '../lib/tts';
import { useApp } from '../store/AppContext';
import type { RecordingItem, StuckPhrase } from '../types';

interface MonthlySlot {
  key: string;
  label: string;
  hint: string;
}

export const VaultPage: React.FC = () => {
  const { vaultSubTab, setVaultSubTab, vaultSlotKey, setVaultSlotKey, openInStudio, pauseAudio, toast, bumpDashboard } = useApp();

  // Recordings
  const [monthlySlots, setMonthlySlots] = useState<MonthlySlot[]>([]);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [recKind, setRecKind] = useState<'monthly' | 'monologue'>(vaultSlotKey ? 'monthly' : 'monologue');
  const [selectedMonth, setSelectedMonth] = useState(vaultSlotKey || getLocalTodayStr().slice(0, 7));
  const [recTitle, setRecTitle] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [filterKind, setFilterKind] = useState<'all' | 'monthly' | 'monologue' | 'track'>('all');

  // Side-by-side comparison player (A vs B)
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');

  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Stuck phrases
  const [phrases, setPhrases] = useState<StuckPhrase[]>([]);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [showMastered, setShowMastered] = useState(true);
  const [form, setForm] = useState({ jp: '', kana: '', zh: '', betterJp: '', category: 'contraction', source: '', note: '' });

  const loadAll = async () => {
    const [rData, pData] = await Promise.all([
      apiFetch<{ monthlySlots: MonthlySlot[]; recordings: RecordingItem[] }>('/api/recordings'),
      apiFetch<{ phrases: StuckPhrase[] }>('/api/phrases'),
    ]);
    setMonthlySlots(rData.monthlySlots);
    setRecordings(rData.recordings);
    setPhrases(pData.phrases);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  useEffect(() => {
    if (vaultSlotKey) {
      setRecKind('monthly');
      setSelectedMonth(vaultSlotKey);
      setVaultSlotKey(null);
    }
  }, [vaultSlotKey, setVaultSlotKey]);

  const togglePlayRec = (rec: RecordingItem) => {
    if (!audioElRef.current) audioElRef.current = new Audio();
    const el = audioElRef.current;
    if (playingId === rec.id && !el.paused) {
      el.pause();
      setPlayingId(null);
      return;
    }
    pauseAudio();
    el.src = resolveUrl(rec.url);
    el.onended = () => setPlayingId(null);
    el.play().then(() => setPlayingId(rec.id)).catch(() => toast('音频播放失败', 'warn'));
  };

  const uploadBlob = async (blob: Blob, mimeType: string, dur: number) => {
    setUploading(true);
    try {
      const b64 = await blobToBase64(blob);
      const today = getLocalTodayStr();
      const title =
        recTitle.trim() ||
        (recKind === 'monthly' ? `${selectedMonth} 自我介绍对比档案` : `${today} 睡前脱稿独白`);
      const saved = await apiFetch<RecordingItem>('/api/recordings', {
        method: 'POST',
        body: JSON.stringify({
          kind: recKind,
          monthKey: recKind === 'monthly' ? selectedMonth : undefined,
          date: today,
          title,
          mimeType,
          durationSec: Math.round(dur),
          dataBase64: b64,
        }),
      });
      setRecordings((prev) => [saved, ...prev]);
      setRecTitle('');
      toast('录音已永久存档！', 'success');
      bumpDashboard();
    } catch (e) {
      toast(`保存失败：${(e as Error).message}`, 'warn');
    } finally {
      setUploading(false);
    }
  };

  const startRec = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('当前 HTTP 环境不支持网页直录，将调用系统录音/文件上传', 'info');
      fileRef.current?.click();
      return;
    }
    try {
      pauseAudio();
      audioElRef.current?.pause();
      setPlayingId(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
      const t0 = Date.now();
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
        const dur = (Date.now() - t0) / 1000;
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size > 400) await uploadBlob(blob, mr.mimeType || 'audio/webm', dur);
      };
      mediaRecRef.current = mr;
      mr.start(250);
      setIsRecording(true);
      setRecSec(0);
      timerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      toast('无法开启麦克风，请允许权限或点击「导入手机录音」', 'warn');
    }
  };

  const stopRec = () => {
    setIsRecording(false);
    try { mediaRecRef.current?.stop(); } catch {}
  };

  const deleteRec = async (id: string) => {
    await apiFetch(`/api/recordings/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    if (playingId === id) { audioElRef.current?.pause(); setPlayingId(null); }
    toast('录音已删除', 'info');
    bumpDashboard();
  };

  const addPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.jp.trim()) return;
    const created = await apiFetch<StuckPhrase>('/api/phrases', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setPhrases((prev) => [created, ...prev]);
    setForm({ jp: '', kana: '', zh: '', betterJp: '', category: 'contraction', source: '', note: '' });
    toast('已收入卡壳句本 ✓', 'success');
    bumpDashboard();
  };

  const togglePhrase = async (p: StuckPhrase) => {
    const updated = await apiFetch<StuckPhrase>(`/api/phrases/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ mastered: !p.mastered }),
    });
    setPhrases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    bumpDashboard();
  };

  const deletePhrase = async (id: number) => {
    await apiFetch(`/api/phrases/${id}`, { method: 'DELETE' });
    setPhrases((prev) => prev.filter((x) => x.id !== id));
    bumpDashboard();
  };

  const monthlyMap = useMemo(() => {
    const m = new Map<string, RecordingItem[]>();
    for (const r of recordings) {
      if (r.kind === 'monthly' && r.month_key) {
        const list = m.get(r.month_key) || [];
        list.push(r);
        m.set(r.month_key, list);
      }
    }
    return m;
  }, [recordings]);

  const visibleRecs = useMemo(
    () => (filterKind === 'all' ? recordings : recordings.filter((r) => r.kind === filterKind)),
    [recordings, filterKind]
  );

  const visiblePhrases = useMemo(
    () =>
      phrases.filter((p) => {
        if (!showMastered && p.mastered) return false;
        if (catFilter !== 'all' && p.category !== catFilter) return false;
        return true;
      }),
    [phrases, showMastered, catFilter]
  );

  const recA = recordings.find((r) => r.id === compareA);
  const recB = recordings.find((r) => r.id === compareB);
  const pendingPhrases = phrases.filter((p) => !p.mastered).length;

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">成长录音墙 & 卡壳句本</h1>
          <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            用真实录音记录 10 个月蜕变（2026-12 → 2027-09），把每一次卡顿变成下次脱口而出的弹药
          </p>
        </div>
        <button
          onClick={() => apiFetch('/api/system/open-folder', { method: 'POST', body: JSON.stringify({ target: 'recordings' }) }).catch(() => toast('仅电脑端支持直接打开录音目录', 'info'))}
          className="hidden lg:inline-flex px-3 py-1.5 rounded-xl text-[12px] kp-btn-ghost items-center gap-1.5 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" /> 打开录音文件夹
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setVaultSubTab('timeline')}
          className="px-4 py-2 rounded-xl text-[13px] font-bold border flex items-center gap-1.5 cursor-pointer"
          style={{
            background: vaultSubTab === 'timeline' ? 'var(--indigo-soft)' : 'var(--surface)',
            color: vaultSubTab === 'timeline' ? 'var(--indigo)' : 'var(--text-muted)',
            borderColor: vaultSubTab === 'timeline' ? 'var(--indigo)' : 'var(--border)',
          }}
        >
          <Mic className="w-4 h-4" />
          <span>蜕变录音墙 ({recordings.length})</span>
        </button>
        <button
          onClick={() => setVaultSubTab('phrases')}
          className="px-4 py-2 rounded-xl text-[13px] font-bold border flex items-center gap-1.5 cursor-pointer"
          style={{
            background: vaultSubTab === 'phrases' ? 'var(--teal-soft)' : 'var(--surface)',
            color: vaultSubTab === 'phrases' ? 'var(--teal)' : 'var(--text-muted)',
            borderColor: vaultSubTab === 'phrases' ? 'var(--teal)' : 'var(--border)',
          }}
        >
          <BookmarkCheck className="w-4 h-4" />
          <span>卡壳句本 ({pendingPhrases} 待清)</span>
        </button>
      </div>

      {vaultSubTab === 'timeline' ? (
        <div className="space-y-5">
          {/* Quick Recorder Box */}
          <section className="kp-card p-4 lg:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-[15px]">🎙️ 新建口语录音 / 手机录音导入</div>
              <div className="flex items-center gap-1.5 text-[12px]">
                <button
                  onClick={() => setRecKind('monologue')}
                  className="px-3 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{
                    background: recKind === 'monologue' ? 'var(--teal-soft)' : 'transparent',
                    color: recKind === 'monologue' ? 'var(--teal)' : 'var(--text-muted)',
                    borderColor: recKind === 'monologue' ? 'var(--teal)' : 'var(--border)',
                  }}
                >
                  睡前独白 / 面试练习
                </button>
                <button
                  onClick={() => setRecKind('monthly')}
                  className="px-3 py-1 rounded-lg font-semibold border cursor-pointer"
                  style={{
                    background: recKind === 'monthly' ? 'var(--amber-soft)' : 'transparent',
                    color: recKind === 'monthly' ? 'var(--amber)' : 'var(--text-muted)',
                    borderColor: recKind === 'monthly' ? 'var(--amber)' : 'var(--border)',
                  }}
                >
                  ★ 月度对比档案
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {recKind === 'monthly' && (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="kp-input px-3 py-2 text-[13px] font-semibold"
                >
                  {monthlySlots.map((sl) => (
                    <option key={sl.key} value={sl.key}>{sl.label}</option>
                  ))}
                </select>
              )}
              <input
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder={recKind === 'monthly' ? `标题（默认：${selectedMonth} 自我介绍对比档案）` : '标题（例如：Day 1 睡前3句复盘 / COBOL 自己PR）'}
                className="kp-input flex-1 px-3 py-2 text-[13px]"
              />
              {!isRecording ? (
                <button
                  onClick={startRec}
                  disabled={uploading}
                  className="px-5 py-2 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  style={{ background: '#DC2626' }}
                >
                  <Mic className="w-4 h-4" />
                  <span>{uploading ? '上传中…' : '开始录音'}</span>
                </button>
              ) : (
                <button
                  onClick={stopRec}
                  className="relative rec-pulse px-5 py-2 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  style={{ background: '#991B1B' }}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="tabular-nums">停止并保存 ({formatTime(recSec)})</span>
                </button>
              )}
              <button
                onClick={() => fileRef.current?.click()}
                className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold kp-btn-ghost flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                title="支持导入 m4a / mp3 / wav / webm，手机局域网也可调用系统录音机"
              >
                <Upload className="w-4 h-4" />
                <span>导入音频</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*"
                capture="user"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await uploadBlob(f, f.type || 'audio/mp4', 0);
                  e.target.value = '';
                }}
              />
            </div>
          </section>

          {/* 10-Month Milestone Slots Grid */}
          <section className="space-y-2.5">
            <h2 className="font-extrabold text-[15px]">10 个月自我介绍蜕变档案（每月 1 号）</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {monthlySlots.map((sl) => {
                const list = monthlyMap.get(sl.key) || [];
                const latest = list[0];
                const active = latest && playingId === latest.id;
                return (
                  <div
                    key={sl.key}
                    className="kp-card p-3 flex flex-col justify-between gap-2"
                    style={latest ? { borderColor: 'var(--teal)', background: 'color-mix(in srgb, var(--teal-soft) 45%, var(--surface))' } : undefined}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[13px] tabular-nums" style={{ color: latest ? 'var(--teal)' : 'var(--indigo)' }}>
                          {sl.key}
                        </span>
                        {latest ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-600 text-white">已存 {list.length}</span>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'var(--text-soft)' }}>待录</span>
                        )}
                      </div>
                      <p className="text-[11px] mt-1 leading-snug line-clamp-2" style={{ color: 'var(--text-muted)' }}>{sl.hint}</p>
                    </div>
                    {latest ? (
                      <button
                        onClick={() => togglePlayRec(latest)}
                        className="w-full py-1.5 rounded-lg text-[11.5px] font-bold kp-btn-primary flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{active ? '暂停' : `回听 (${latest.duration_sec > 0 ? formatTime(latest.duration_sec) : '音频'})`}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => { setRecKind('monthly'); setSelectedMonth(sl.key); toast(`已选中 ${sl.key} 槽位，点上方「开始录音」即可！`, 'info'); }}
                        className="w-full py-1.5 rounded-lg text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
                      >
                        录这个月
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Before / After Side-by-Side Comparison */}
          {recordings.length >= 2 && (
            <section className="kp-card p-4 space-y-2.5">
              <div className="font-bold text-[14px] flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4" style={{ color: 'var(--amber)' }} />
                <span>Before / After 双轨对比播放器</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl kp-subtle space-y-2">
                  <select value={compareA} onChange={(e) => setCompareA(e.target.value)} className="kp-input w-full px-2.5 py-1.5 text-[12px]">
                    <option value="">选择早期录音（如 2026-12 Day 1）…</option>
                    {recordings.map((r) => <option key={r.id} value={r.id}>{r.date} · {r.title}</option>)}
                  </select>
                  {recA && <audio controls src={resolveUrl(recA.url)} className="w-full h-9" />}
                </div>
                <div className="p-3 rounded-xl kp-subtle space-y-2">
                  <select value={compareB} onChange={(e) => setCompareB(e.target.value)} className="kp-input w-full px-2.5 py-1.5 text-[12px]">
                    <option value="">选择近期录音对比…</option>
                    {recordings.map((r) => <option key={r.id} value={r.id}>{r.date} · {r.title}</option>)}
                  </select>
                  {recB && <audio controls src={resolveUrl(recB.url)} className="w-full h-9" />}
                </div>
              </div>
            </section>
          )}

          {/* All Recordings List */}
          <section className="kp-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[14.5px]">全部本地录音档案</div>
              <div className="flex items-center gap-1 text-[11.5px]">
                {(
                  [
                    ['all', '全部'],
                    ['monthly', '月度对比'],
                    ['monologue', '睡前独白'],
                    ['track', '教材跟读'],
                  ] as const
                ).map(([k, lb]) => (
                  <button
                    key={k}
                    onClick={() => setFilterKind(k)}
                    className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                    style={{
                      background: filterKind === k ? 'var(--indigo-soft)' : 'transparent',
                      color: filterKind === k ? 'var(--indigo)' : 'var(--text-muted)',
                      borderColor: filterKind === k ? 'var(--indigo)' : 'var(--border)',
                    }}
                  >
                    {lb}
                  </button>
                ))}
              </div>
            </div>

            {visibleRecs.length === 0 ? (
              <div className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-soft)' }}>
                还没有录音记录。今天就录下 1 分钟 Day 1 初始自我介绍吧！
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {visibleRecs.map((rec) => {
                  const active = playingId === rec.id;
                  return (
                    <div key={rec.id} className="py-2.5 flex items-center gap-3">
                      <button
                        onClick={() => togglePlayRec(rec)}
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                        style={{ background: active ? 'var(--crimson)' : 'var(--indigo-soft)', color: active ? '#FFF' : 'var(--indigo)' }}
                      >
                        {active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[13px] truncate font-jp">{rec.title}</div>
                        <div className="text-[11px] flex items-center gap-2 tabular-nums" style={{ color: 'var(--text-soft)' }}>
                          <span>{rec.date}</span>
                          <span>{rec.kind === 'monthly' ? '月度档案' : rec.kind === 'track' ? '教材跟读' : '脱稿独白'}</span>
                          {rec.duration_sec > 0 && <span>{formatTime(rec.duration_sec)}</span>}
                          <span>{formatBytes(rec.size_bytes)}</span>
                          {rec.score_total ? <span style={{ color: 'var(--teal)' }}>{rec.score_total}/12分</span> : null}
                        </div>
                      </div>
                      <button onClick={() => deleteRec(rec.id)} className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer" title="删除">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Add Stuck Phrase Form */}
          <form onSubmit={addPhrase} className="kp-card p-4 space-y-2.5 text-[12.5px]">
            <div className="font-bold text-[14px] flex items-center gap-1.5">
              <Plus className="w-4 h-4" style={{ color: 'var(--teal)' }} />
              <span>新增卡壳句 / 听漏句</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input value={form.jp} onChange={(e) => setForm({ ...form, jp: e.target.value })} placeholder="原句（听不清或说卡壳的日语）*" className="kp-input px-3 py-2 font-jp" required />
              <input value={form.kana} onChange={(e) => setForm({ ...form, kana: e.target.value })} placeholder="假名 / 音调标记（可选）" className="kp-input px-3 py-2 font-jp" />
              <input value={form.zh} onChange={(e) => setForm({ ...form, zh: e.target.value })} placeholder="中文含义" className="kp-input px-3 py-2" />
              <input value={form.betterJp} onChange={(e) => setForm({ ...form, betterJp: e.target.value })} placeholder="AI 给的更地道改写 / 敬体↔简体（可选）" className="kp-input px-3 py-2 font-jp" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="kp-input px-3 py-2 text-[12px]">
                {Object.entries(PHRASE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="来源（如 Shadowing 05轨 / 模拟面试）" className="kp-input flex-1 min-w-[160px] px-3 py-2 text-[12px]" />
              <button type="submit" className="px-4 py-2 rounded-xl font-bold kp-btn-primary cursor-pointer">
                收入句本
              </button>
            </div>
          </form>

          {/* Filter row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-[11.5px]">
              <button
                onClick={() => setCatFilter('all')}
                className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                style={{
                  background: catFilter === 'all' ? 'var(--indigo-soft)' : 'transparent',
                  color: catFilter === 'all' ? 'var(--indigo)' : 'var(--text-muted)',
                  borderColor: catFilter === 'all' ? 'var(--indigo)' : 'var(--border)',
                }}
              >
                全部分类 ({phrases.length})
              </button>
              {Object.entries(PHRASE_CATEGORIES).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => setCatFilter(k)}
                  className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                  style={{
                    background: catFilter === k ? 'var(--teal-soft)' : 'transparent',
                    color: catFilter === k ? 'var(--teal)' : 'var(--text-muted)',
                    borderColor: catFilter === k ? 'var(--teal)' : 'var(--border)',
                  }}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <label className="text-[12px] flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={showMastered} onChange={(e) => setShowMastered(e.target.checked)} className="accent-teal-600" />
              <span>显示已清零</span>
            </label>
          </div>

          {/* Phrases cards */}
          <div className="space-y-2.5">
            {visiblePhrases.map((p) => {
              const cat = PHRASE_CATEGORIES[p.category] || { label: p.category, color: '#475569' };
              return (
                <div key={p.id} className={`kp-card p-4 flex items-start gap-3 ${p.mastered ? 'opacity-65' : ''}`}>
                  <button
                    onClick={() => togglePhrase(p)}
                    className="mt-0.5 shrink-0 cursor-pointer"
                    style={{ color: p.mastered ? 'var(--teal)' : 'var(--text-soft)' }}
                    title={p.mastered ? '已清零' : '标记已掌握清零'}
                  >
                    {p.mastered ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: cat.color }}>
                        {cat.label}
                      </span>
                      {p.source && <span className="text-[11px]" style={{ color: 'var(--text-soft)' }}>{p.source}</span>}
                    </div>
                    <div className={`text-[15px] font-bold font-jp ${p.mastered ? 'line-through' : ''}`}>{p.jp}</div>
                    {p.kana && <div className="text-[12px] font-jp" style={{ color: 'var(--teal)' }}>{p.kana}</div>}
                    {p.zh && <div className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{p.zh}</div>}
                    {p.better_jp && (
                      <div className="text-[12px] font-jp px-2.5 py-1.5 rounded-lg" style={{ background: 'var(--bg-subtle)' }}>
                        <strong>地道改写：</strong>{p.better_jp}
                      </div>
                    )}
                    {p.note && <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>备注：{p.note}</div>}
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                    <button onClick={() => speakJapanese(p.jp, 0.95)} className="p-2 rounded-xl kp-btn-ghost cursor-pointer" title="日语朗读">
                      <Volume2 className="w-4 h-4" />
                    </button>
                    {p.book_id && (
                      <button
                        onClick={() => openInStudio({ bookId: p.book_id!, page: p.page || 1, trackId: p.track_id || undefined })}
                        className="p-2 rounded-xl kp-btn-ghost cursor-pointer"
                        title="跳回教材原页"
                      >
                        <BookOpen className="w-4 h-4" style={{ color: 'var(--teal)' }} />
                      </button>
                    )}
                    <button onClick={() => deletePhrase(p.id)} className="p-2 rounded-xl text-red-500 hover:bg-red-500/10 cursor-pointer" title="删除">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
