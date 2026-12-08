import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  ListMusic,
  Flag,
  CheckCircle2,
  Mic,
  Square,
  Upload,
  Link2,
  PlusCircle,
  Trash2,
  Volume2,
  Sparkles,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { apiFetch, blobToBase64, resolveUrl } from '../lib/api';
import { formatTime, getLocalTodayStr } from '../lib/format';
import type { RecordingItem, ShadowingStep, TrackItem, TrackProgress } from '../types';

const SPEED_PRESETS = [0.6, 0.75, 0.85, 1.0, 1.1, 1.15, 1.25, 1.5];

interface AudioStudioPanelProps {
  bookTitle: string;
  currentPdfPage: number;
  shadowingSteps: ShadowingStep[];
  onSetBlindfold: (v: boolean) => void;
  onJumpToPage: (p: number) => void;
  onTrackProgressSaved: (trackId: string, progress: TrackProgress) => void;
}

export const AudioStudioPanel: React.FC<AudioStudioPanelProps> = ({
  bookTitle,
  currentPdfPage,
  shadowingSteps,
  onSetBlindfold,
  onJumpToPage,
  onTrackProgressSaved,
}) => {
  const {
    currentTrack,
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
    playPrev,
    playNext,
    updateCurrentTrackProgress,
    toast,
    bumpDashboard,
  } = useApp();

  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [subMode, setSubMode] = useState<'controls' | 'shadow' | 'record'>('controls');

  // Local copy of progress for instant responsiveness
  const prog: TrackProgress = currentTrack?.progress || {
    status: 'todo',
    flagged: false,
    playCount: 0,
    steps: {},
    scoreAccuracy: 0,
    scorePronunciation: 0,
    scoreFluency: 0,
    scoreTotal: 0,
    linkedPage: null,
    loopA: null,
    loopB: null,
    note: '',
  };

  // Track recordings
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [uploadingRec, setUploadingRec] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compareAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingRecId, setPlayingRecId] = useState<string | null>(null);

  // Quick stuck-phrase modal
  const [showPhraseForm, setShowPhraseForm] = useState(false);
  const [phraseJp, setPhraseJp] = useState('');
  const [phraseZh, setPhraseZh] = useState('');
  const [phraseCat, setPhraseCat] = useState('contraction');

  // Fetch recordings tied to current track
  useEffect(() => {
    if (!currentTrack) {
      setRecordings([]);
      return;
    }
    apiFetch<{ recordings: RecordingItem[] }>(`/api/recordings?trackId=${encodeURIComponent(currentTrack.id)}`)
      .then((d) => setRecordings(d.recordings || []))
      .catch(() => setRecordings([]));
  }, [currentTrack?.id]);

  // Live spectrum / waveform bar animation
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const bars = 36;
    const data = new Uint8Array(64);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const analyser = analyserRef.current;
      let hasSignal = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(data);
        for (let i = 0; i < bars; i++) if (data[i] > 2) { hasSignal = true; break; }
      }
      const gap = 3;
      const bw = (w - gap * (bars - 1)) / bars;
      const t = performance.now() / 220;

      for (let i = 0; i < bars; i++) {
        let level = 0.12;
        if (isPlaying) {
          level = hasSignal
            ? Math.max(0.12, data[Math.floor((i * 42) / bars)] / 255)
            : 0.2 + 0.55 * Math.abs(Math.sin(t + i * 0.45));
        } else {
          level = 0.14 + 0.08 * Math.sin(i * 0.6);
        }
        const bh = Math.max(3, level * (h - 4));
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        const pct = duration > 0 ? currentTime / duration : 0;
        const passed = i / bars <= pct;
        ctx.fillStyle = passed ? '#0F766E' : 'rgba(126,138,155,0.35)';
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, 2);
        ctx.fill();
      }
      if (isPlaying) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, currentTime, duration, analyserRef]);

  const patchProgress = async (track: TrackItem, patch: Record<string, unknown>, silent = false) => {
    try {
      const res = await apiFetch<{ progress: TrackProgress }>('/api/track-progress', {
        method: 'PATCH',
        body: JSON.stringify({ trackId: track.id, ...patch }),
      });
      updateCurrentTrackProgress(res.progress);
      onTrackProgressSaved(track.id, res.progress);
      bumpDashboard();
      if (!silent && patch.status === 'mastered') toast('已标记该音轨为「过关」🎉', 'success');
    } catch (e) {
      toast(`保存失败：${(e as Error).message}`, 'warn');
    }
  };

  const handleSetA = () => {
    if (!currentTrack) return;
    setLoopA(currentTime);
    if (loopB !== null && loopB <= currentTime) setLoopB(null);
    toast(`已设起点 A：${formatTime(currentTime)}`, 'info');
  };

  const handleSetB = () => {
    if (!currentTrack) return;
    const a = loopA ?? 0;
    if (currentTime <= a + 0.2) {
      toast('终点 B 必须晚于起点 A', 'warn');
      return;
    }
    setLoopA(a);
    setLoopB(currentTime);
    setAbActive(true);
    patchProgress(currentTrack, { loopA: a, loopB: currentTime }, true);
    toast(`开启 A-B 复读：${formatTime(a)} → ${formatTime(currentTime)}`, 'success');
  };

  const startRecording = async () => {
    if (!currentTrack) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      // Graceful mobile HTTP fallback!
      toast('当前 HTTP 环境不支持网页直录，正在打开手机系统录音上传', 'info');
      fileInputRef.current?.click();
      return;
    }
    try {
      pauseAudio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      const startedAt = Date.now();
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
        const dur = (Date.now() - startedAt) / 1000;
        const blob = new Blob(recChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        await uploadRecordingBlob(blob, mr.mimeType || 'audio/webm', dur);
      };
      mediaRecRef.current = mr;
      mr.start(250);
      setIsRecording(true);
      setRecSec(0);
      recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      toast('无法访问麦克风，请授权麦克风权限或使用「上传录音」按钮', 'warn');
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    try { mediaRecRef.current?.stop(); } catch {}
  };

  const uploadRecordingBlob = async (blob: Blob, mimeType: string, durSec: number) => {
    if (!currentTrack) return;
    setUploadingRec(true);
    try {
      const b64 = await blobToBase64(blob);
      const saved = await apiFetch<RecordingItem>('/api/recordings', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'track',
          title: `${bookTitle} · ${currentTrack.title}`,
          bookId: currentTrack.bookId,
          trackId: currentTrack.id,
          date: getLocalTodayStr(),
          mimeType,
          durationSec: Math.round(durSec),
          scoreTotal: prog.scoreTotal || null,
          dataBase64: b64,
        }),
      });
      setRecordings((prev) => [saved, ...prev]);
      toast('跟读录音已保存！点击即可与原音对比回听', 'success');
      bumpDashboard();
    } catch (e) {
      toast(`保存录音失败：${(e as Error).message}`, 'warn');
    } finally {
      setUploadingRec(false);
    }
  };

  const togglePlayRecording = (rec: RecordingItem) => {
    if (!compareAudioRef.current) compareAudioRef.current = new Audio();
    const el = compareAudioRef.current;
    if (playingRecId === rec.id && !el.paused) {
      el.pause();
      setPlayingRecId(null);
      return;
    }
    pauseAudio();
    el.src = resolveUrl(rec.url);
    el.onended = () => setPlayingRecId(null);
    el.play().then(() => setPlayingRecId(rec.id)).catch(() => toast('无法播放录音', 'warn'));
  };

  const deleteRecording = async (id: string) => {
    await apiFetch(`/api/recordings/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    if (playingRecId === id) {
      compareAudioRef.current?.pause();
      setPlayingRecId(null);
    }
    toast('已删除该条录音', 'info');
  };

  const submitQuickPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phraseJp.trim()) return;
    await apiFetch('/api/phrases', {
      method: 'POST',
      body: JSON.stringify({
        jp: phraseJp.trim(),
        zh: phraseZh.trim(),
        category: phraseCat,
        source: `${bookTitle} · ${currentTrack?.title || `p.${currentPdfPage}`}`,
        bookId: currentTrack?.bookId || null,
        trackId: currentTrack?.id || null,
        page: currentPdfPage,
      }),
    });
    setPhraseJp('');
    setPhraseZh('');
    setShowPhraseForm(false);
    toast('已收入「卡壳句本」📌', 'success');
    bumpDashboard();
  };

  if (!currentTrack) {
    return (
      <div className="kp-card p-4 text-center space-y-1.5">
        <div className="text-[13px] font-semibold">从上方列表点选任意 MP3 开始精听 / 跟读</div>
        <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
          支持 A-B 复读延时、0.6x–1.5x 保调变速、Shadowing 6+2 步法与原音对比录音
        </div>
      </div>
    );
  }

  const dur = duration || currentTrack.estSec || 1;
  const pct = Math.min(100, (currentTime / dur) * 100);
  const pctA = loopA !== null ? Math.min(100, (loopA / dur) * 100) : null;
  const pctB = loopB !== null ? Math.min(100, (loopB / dur) * 100) : null;
  const doneSteps = shadowingSteps.filter((s) => prog.steps?.[s.key]).length;

  return (
    <div className="kp-card overflow-hidden flex flex-col shrink-0">
      {/* Track header + status actions */}
      <div className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold truncate font-jp">{currentTrack.title}</div>
          <div className="text-[11px] flex items-center gap-2 truncate" style={{ color: 'var(--text-soft)' }}>
            <span>{currentTrack.group}</span>
            {prog.playCount > 0 && <span className="tabular-nums">已播 {prog.playCount} 次</span>}
            {prog.linkedPage && (
              <button
                onClick={() => onJumpToPage(prog.linkedPage!)}
                className="underline cursor-pointer"
                style={{ color: 'var(--teal)' }}
              >
                关联 p.{prog.linkedPage}
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => patchProgress(currentTrack, { linkedPage: currentPdfPage }, true).then(() => toast(`已关联当前页 p.${currentPdfPage}`, 'info'))}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title={`将此音轨关联到当前 PDF 页 (p.${currentPdfPage})`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => patchProgress(currentTrack, { flagged: !prog.flagged }, true)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{
              background: prog.flagged ? 'var(--crimson-soft)' : 'transparent',
              color: prog.flagged ? 'var(--crimson)' : 'var(--text-soft)',
              borderColor: prog.flagged ? 'var(--crimson)' : 'var(--border)',
            }}
            title="标红打结音轨（周日优先串刷）"
          >
            <Flag className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => patchProgress(currentTrack, { status: prog.status === 'mastered' ? 'practicing' : 'mastered' })}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{
              background: prog.status === 'mastered' ? 'var(--teal-soft)' : 'transparent',
              color: prog.status === 'mastered' ? 'var(--teal)' : 'var(--text-soft)',
              borderColor: prog.status === 'mastered' ? 'var(--teal)' : 'var(--border)',
            }}
            title={prog.status === 'mastered' ? '已过关（点击取消）' : '标记为已过关'}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setShowPhraseForm((v) => !v)}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title="快速记录卡壳句"
          >
            <PlusCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick stuck phrase inline box */}
      {showPhraseForm && (
        <form onSubmit={submitQuickPhrase} className="p-2.5 border-b space-y-1.5 text-[12px]" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}>
          <div className="font-semibold text-[11.5px]">快速收入「卡壳句本」（自动关联 p.{currentPdfPage}）</div>
          <input value={phraseJp} onChange={(e) => setPhraseJp(e.target.value)} placeholder="听不清或说不出的日语句子…" className="kp-input w-full px-2.5 py-1.5 text-[12px] font-jp" required />
          <div className="flex gap-1.5">
            <input value={phraseZh} onChange={(e) => setPhraseZh(e.target.value)} placeholder="中文意思 / 备注" className="kp-input flex-1 px-2.5 py-1 text-[11.5px] min-w-0" />
            <select value={phraseCat} onChange={(e) => setPhraseCat(e.target.value)} className="kp-input px-2 py-1 text-[11.5px]">
              <option value="contraction">① 口语约音</option>
              <option value="devoicing">② 无声化/音调</option>
              <option value="kanji_crutch">③ 汉字依赖</option>
              <option value="tail_reversal">④ 句尾反转</option>
              <option value="keigo">⑤ 敬语/职场</option>
              <option value="cobol">⑥ COBOL术语</option>
            </select>
            <button type="submit" className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold kp-btn-primary cursor-pointer shrink-0">保存</button>
          </div>
        </form>
      )}

      {/* Waveform + Scrubber with A-B markers */}
      <div className="px-3.5 pt-2.5 pb-1.5">
        <canvas ref={waveCanvasRef} width={360} height={30} className="w-full h-[30px] block mb-1.5" />
        <div
          className="relative h-5 flex items-center cursor-pointer group"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekTo(ratio * dur);
          }}
        >
          <div className="w-full h-1.5 rounded-full relative overflow-hidden" style={{ background: 'var(--border)' }}>
            {pctA !== null && pctB !== null && (
              <div
                className="absolute top-0 bottom-0"
                style={{
                  left: `${pctA}%`,
                  width: `${Math.max(1, pctB - pctA)}%`,
                  background: abActive ? 'rgba(245, 158, 11, 0.5)' : 'rgba(245, 158, 11, 0.25)',
                }}
              />
            )}
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--teal)' }} />
          </div>
          {pctA !== null && (
            <div className="absolute -top-0.5 w-1.5 h-3.5 rounded-sm bg-amber-500 -translate-x-1/2" style={{ left: `${pctA}%` }} title={`A: ${formatTime(loopA!)}`} />
          )}
          {pctB !== null && (
            <div className="absolute -top-0.5 w-1.5 h-3.5 rounded-sm bg-amber-600 -translate-x-1/2" style={{ left: `${pctB}%` }} title={`B: ${formatTime(loopB!)}`} />
          )}
          <div
            className="absolute w-3.5 h-3.5 rounded-full shadow border-2 border-white -translate-x-1/2 transition-transform group-hover:scale-125"
            style={{ left: `${pct}%`, background: 'var(--teal)' }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>
          <span>{formatTime(currentTime)}</span>
          {waitingLoopDelay && <span className="font-semibold" style={{ color: 'var(--amber)' }}>跟读停顿间隔 {loopDelaySec}s…</span>}
          {audioError && <span className="text-red-500 truncate px-2">{audioError}</span>}
          <span>{formatTime(dur)}</span>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center justify-between gap-1 mt-1.5">
          <button
            onClick={() => setLoopMode(loopMode === 'next' ? 'single' : loopMode === 'single' ? 'none' : 'next')}
            className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            style={loopMode === 'single' ? { background: 'var(--teal-soft)', color: 'var(--teal)', borderColor: 'transparent' } : undefined}
            title={loopMode === 'single' ? '单轨循环' : loopMode === 'next' ? '自动连播下一轨' : '播完停止'}
          >
            {loopMode === 'single' ? <Repeat1 className="w-4 h-4" /> : loopMode === 'next' ? <ListMusic className="w-4 h-4" /> : <Repeat className="w-4 h-4 opacity-50" />}
          </button>

          <div className="flex items-center gap-1">
            <button onClick={() => skipBy(-3)} className="px-1.5 py-1 rounded-lg kp-btn-ghost text-[11px] font-semibold tabular-nums flex items-center gap-0.5 cursor-pointer" title="后退 3 秒 (←)">
              <RotateCcw className="w-3 h-3" />3s
            </button>
            <button onClick={playPrev} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer" title="上一轨">
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={togglePlay}
              className="w-10 h-10 rounded-full flex items-center justify-center kp-btn-primary cursor-pointer shadow-md"
              title="播放/暂停 (Space)"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button onClick={playNext} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer" title="下一轨">
              <SkipForward className="w-4 h-4" />
            </button>
            <button onClick={() => skipBy(3)} className="px-1.5 py-1 rounded-lg kp-btn-ghost text-[11px] font-semibold tabular-nums flex items-center gap-0.5 cursor-pointer" title="前进 3 秒 (→)">
              3s<RotateCw className="w-3 h-3" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1 w-16">
            <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-soft)' }} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="kp-range w-full"
            />
          </div>
        </div>
      </div>

      {/* Sub-mode switcher: A-B & Speed | 6+2 Shadowing | Voice Recorder */}
      <div className="grid grid-cols-3 border-t border-b text-[11.5px] font-semibold" style={{ borderColor: 'var(--border)', background: 'var(--bg-subtle)' }}>
        <button
          onClick={() => setSubMode('controls')}
          className="py-1.5 cursor-pointer transition-colors"
          style={subMode === 'controls' ? { background: 'var(--surface)', color: 'var(--indigo)' } : { color: 'var(--text-muted)' }}
        >
          变速 · A-B复读
        </button>
        <button
          onClick={() => setSubMode('shadow')}
          className="py-1.5 cursor-pointer transition-colors flex items-center justify-center gap-1"
          style={subMode === 'shadow' ? { background: 'var(--surface)', color: 'var(--teal)' } : { color: 'var(--text-muted)' }}
        >
          <Sparkles className="w-3 h-3" />
          <span>6+2步 ({doneSteps}/8)</span>
        </button>
        <button
          onClick={() => setSubMode('record')}
          className="py-1.5 cursor-pointer transition-colors flex items-center justify-center gap-1"
          style={subMode === 'record' ? { background: 'var(--surface)', color: 'var(--crimson)' } : { color: 'var(--text-muted)' }}
        >
          <Mic className="w-3 h-3" />
          <span>录音对比 ({recordings.length})</span>
        </button>
      </div>

      {/* Panel body */}
      <div className="p-3 text-[12px] max-h-[245px] overflow-y-auto">
        {subMode === 'controls' && (
          <div className="space-y-2.5">
            {/* Speed pills */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--text-soft)' }}>
                <span>保调倍速（Phase 3 目标 1.1x · Phase 4 目标 1.15x）</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--indigo)' }}>{speed}x</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {SPEED_PRESETS.map((sp) => (
                  <button
                    key={sp}
                    onClick={() => setSpeed(sp)}
                    className="py-1 rounded-lg text-[11.5px] tabular-nums font-semibold cursor-pointer border transition-colors"
                    style={{
                      background: speed === sp ? 'var(--indigo-soft)' : 'transparent',
                      color: speed === sp ? 'var(--indigo)' : 'var(--text-muted)',
                      borderColor: speed === sp ? 'var(--indigo)' : 'var(--border)',
                    }}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            {/* A-B Loop controls */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--text-soft)' }}>
                <span>A-B 精听复读区间（快捷键 [ / ]）</span>
                {loopA !== null && (
                  <span className="tabular-nums font-semibold" style={{ color: 'var(--amber)' }}>
                    {formatTime(loopA)} → {loopB !== null ? formatTime(loopB) : '…'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button onClick={handleSetA} className="px-2.5 py-1 rounded-lg kp-btn-ghost font-semibold text-[11.5px] cursor-pointer">
                  设 A 点
                </button>
                <button onClick={handleSetB} className="px-2.5 py-1 rounded-lg kp-btn-ghost font-semibold text-[11.5px] cursor-pointer">
                  设 B 点并循环
                </button>
                {loopA !== null && loopB !== null && (
                  <button
                    onClick={() => setAbActive(!abActive)}
                    className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer"
                    style={{
                      background: abActive ? 'var(--amber-soft)' : 'transparent',
                      color: abActive ? 'var(--amber)' : 'var(--text-muted)',
                      borderColor: abActive ? 'var(--amber)' : 'var(--border)',
                    }}
                  >
                    {abActive ? 'A-B 进行中' : '恢复 A-B'}
                  </button>
                )}
                {(loopA !== null || loopB !== null) && (
                  <button onClick={clearAbLoop} className="px-2 py-1 rounded-lg text-[11px] kp-btn-ghost cursor-pointer">
                    清除
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-2 text-[11px]" style={{ color: 'var(--text-soft)' }}>
                <span>复读停顿(留给开口模仿):</span>
                {[0, 1, 2, 3].map((d) => (
                  <button
                    key={d}
                    onClick={() => setLoopDelaySec(d)}
                    className="px-2 py-0.5 rounded border tabular-nums cursor-pointer"
                    style={{
                      background: loopDelaySec === d ? 'var(--teal-soft)' : 'transparent',
                      color: loopDelaySec === d ? 'var(--teal)' : 'var(--text-muted)',
                      borderColor: loopDelaySec === d ? 'var(--teal)' : 'var(--border)',
                    }}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {subMode === 'shadow' && (
          <div className="space-y-2">
            <div className="text-[11px] leading-snug" style={{ color: 'var(--text-soft)' }}>
              勾选盲听/盲跟步骤（Step 1 / 4 / 5 / 6）可联动开启 PDF「合书遮罩」。
            </div>
            <div className="space-y-1">
              {shadowingSteps.map((st) => {
                const checked = Boolean(prog.steps?.[st.key]);
                return (
                  <div
                    key={st.key}
                    onClick={() => {
                      const nextSteps = { ...(prog.steps || {}), [st.key]: !checked };
                      patchProgress(currentTrack, { steps: nextSteps }, true);
                      if (!checked) onSetBlindfold(st.blindfold);
                    }}
                    className="flex items-start gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors"
                    style={{
                      background: checked ? 'var(--teal-soft)' : st.highlight ? 'var(--amber-soft)' : 'transparent',
                      borderColor: checked ? 'var(--teal)' : 'var(--border)',
                    }}
                  >
                    <input type="checkbox" checked={checked} readOnly className="mt-0.5 accent-teal-600 cursor-pointer" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 font-semibold text-[11.5px]">
                        <span>Step {st.step} · {st.name}</span>
                        {st.blindfold && (
                          <span className="text-[9.5px] px-1.5 py-0.2 rounded-full" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                            合书
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>{st.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 12-Point Official Self-Scoring Rubric */}
            <div className="p-2.5 rounded-xl border space-y-1.5" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between font-bold text-[11.5px]">
                <span>官方 12 分脱稿自评（≥10 自动过关）</span>
                <span
                  className="px-2 py-0.5 rounded-full tabular-nums text-[11px]"
                  style={{
                    background: prog.scoreTotal >= 10 ? 'var(--teal-soft)' : 'var(--surface)',
                    color: prog.scoreTotal >= 10 ? 'var(--teal)' : 'var(--text)',
                  }}
                >
                  {prog.scoreTotal} / 12
                </span>
              </div>
              {(
                [
                  ['scoreAccuracy', '① 词句准确'],
                  ['scorePronunciation', '② 发音语调'],
                  ['scoreFluency', '③ 流畅不跳字'],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0">{label}</span>
                  <div className="flex gap-1 flex-1">
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        onClick={() => patchProgress(currentTrack, { [field]: n })}
                        className="flex-1 py-0.5 rounded border tabular-nums font-semibold cursor-pointer"
                        style={{
                          background: prog[field] === n ? 'var(--teal)' : 'var(--surface)',
                          color: prog[field] === n ? '#FFFFFF' : 'var(--text-muted)',
                          borderColor: prog[field] === n ? 'var(--teal)' : 'var(--border)',
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subMode === 'record' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  disabled={uploadingRec}
                  className="flex-1 py-2 px-3 rounded-xl font-semibold text-[12px] flex items-center justify-center gap-1.5 text-white cursor-pointer disabled:opacity-50"
                  style={{ background: '#DC2626' }}
                >
                  <Mic className="w-4 h-4" />
                  <span>{uploadingRec ? '保存录音中…' : '开始录一遍脱稿跟读'}</span>
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="relative rec-pulse flex-1 py-2 px-3 rounded-xl font-semibold text-[12px] flex items-center justify-center gap-1.5 text-white cursor-pointer"
                  style={{ background: '#991B1B' }}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="tabular-nums">停止并保存 ({formatTime(recSec)})</span>
                </button>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="py-2 px-2.5 rounded-xl kp-btn-ghost text-[11.5px] flex items-center gap-1 cursor-pointer"
                title="手机局域网 HTTP 环境下可调用系统录音机上传"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>上传</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                capture="user"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await uploadRecordingBlob(f, f.type || 'audio/mp4', 0);
                  e.target.value = '';
                }}
              />
            </div>

            {recordings.length === 0 ? (
              <div className="text-[11.5px] text-center py-3 rounded-xl kp-subtle" style={{ color: 'var(--text-soft)' }}>
                暂无本轨录音。消除骨传导“美颜”的唯一方法就是录完立刻回听对比原音！
              </div>
            ) : (
              <div className="space-y-1.5">
                {recordings.map((rec) => {
                  const active = playingRecId === rec.id;
                  return (
                    <div key={rec.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border" style={{ borderColor: 'var(--border)' }}>
                      <button
                        onClick={() => togglePlayRecording(rec)}
                        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                        style={{ background: active ? 'var(--crimson)' : 'var(--indigo-soft)', color: active ? '#FFF' : 'var(--indigo)' }}
                      >
                        {active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-semibold truncate">{rec.date} 跟读录音</div>
                        <div className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-soft)' }}>
                          {rec.duration_sec > 0 ? formatTime(rec.duration_sec) : '音频'}
                          {rec.score_total ? ` · ${rec.score_total}/12分` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          compareAudioRef.current?.pause();
                          setPlayingRecId(null);
                          seekTo(loopA ?? 0);
                          if (!isPlaying) togglePlay();
                        }}
                        className="px-2 py-0.5 rounded text-[10.5px] kp-btn-ghost cursor-pointer shrink-0"
                        title="立刻切回原音对比"
                      >
                        听原音
                      </button>
                      <button onClick={() => deleteRecording(rec.id)} className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
