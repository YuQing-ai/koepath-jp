import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Eye,
  EyeOff,
  Copy,
  Check,
  Save,
  Plus,
  Trash2,
  Send,
  Mic,
  MicOff,
  Compass,
  Play,
  Pause,
  RotateCcw,
  Star,
  BookOpen,
  Sparkles,
  FileEdit,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { estimateJapaneseSpeakSec, formatTime } from '../lib/format';
import { isSpeechRecSupported, speakJapanese, startJapaneseDictation } from '../lib/tts';
import { useApp } from '../store/AppContext';
import type { AiPromptTemplate, ArrivalScene, InterviewQuestion, InterviewScript, VocabItem } from '../types';

interface CobolPayload {
  vocab: VocabItem[];
  scripts: InterviewScript[];
  questions: InterviewQuestion[];
  aiPrompts: AiPromptTemplate[];
  arrivalScenes: ArrivalScene[];
  hasGeminiKey: boolean;
}

export const CobolHubPage: React.FC = () => {
  const { cobolSubTab, setCobolSubTab, openInStudio, setActiveTab, toast, bumpDashboard } = useApp();
  const [data, setData] = useState<CobolPayload | null>(null);

  // Vocab state & Kanji-Free blind audio quiz!
  const [vocabCat, setVocabCat] = useState('全部');
  const [blindQuiz, setBlindQuiz] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizRevealed, setQuizRevealed] = useState(false);
  const [ttsRate, setTtsRate] = useState(1.0);
  const [showAddVocab, setShowAddVocab] = useState(false);
  const [newVocab, setNewVocab] = useState({ jp: '', kana: '', zh: '', cat: 'COBOL/主机', example: '' });

  // Script editor & teleprompter stopwatch
  const [activeScriptKey, setActiveScriptKey] = useState('self_intro');
  const [scriptText, setScriptText] = useState('');
  const [savingScript, setSavingScript] = useState(false);
  const [swRunning, setSwRunning] = useState(false);
  const [swSec, setSwSec] = useState(0);

  // Interview questions
  const [qCat, setQCat] = useState('全部');
  const [expandedQ, setExpandedQ] = useState<string | null>('q01');
  const [qDrafts, setQDrafts] = useState<Record<string, string>>({});

  // AI Prompt studio + optional live Gemini chat
  const [sceneIdxMap, setSceneIdxMap] = useState<Record<string, number>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [chatPromptId, setChatPromptId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [dictating, setDictating] = useState(false);
  const stopDictRef = useRef<(() => void) | null>(null);

  const load = async () => {
    const res = await apiFetch<CobolPayload>('/api/cobol-hub');
    setData(res);
    const sc = res.scripts.find((s) => s.key === activeScriptKey) || res.scripts[0];
    if (sc) {
      setActiveScriptKey(sc.key);
      setScriptText(sc.content);
    }
    const qm: Record<string, string> = {};
    res.questions.forEach((q) => { qm[q.id] = q.draft; });
    setQDrafts(qm);
  };

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => setSwSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const filteredVocab = useMemo(() => {
    if (!data) return [];
    if (vocabCat === '全部') return data.vocab;
    return data.vocab.filter((v) => v.cat === vocabCat);
  }, [data, vocabCat]);

  const filteredQuestions = useMemo(() => {
    if (!data) return [];
    if (qCat === '全部') return data.questions;
    return data.questions.filter((q) => q.cat === qCat);
  }, [data, qCat]);

  const setVocabStatus = async (id: string, status: 'new' | 'fuzzy' | 'mastered') => {
    await apiFetch(`/api/vocab/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setData((prev) =>
      prev ? { ...prev, vocab: prev.vocab.map((v) => (v.id === id ? { ...v, status, reviewCount: v.reviewCount + 1 } : v)) } : prev
    );
    bumpDashboard();
    if (blindQuiz && filteredVocab.length > 0) {
      setQuizRevealed(false);
      const next = (quizIdx + 1) % filteredVocab.length;
      setQuizIdx(next);
      window.setTimeout(() => speakJapanese(filteredVocab[next].jp, ttsRate), 150);
    }
  };

  const addCustomVocab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVocab.jp.trim()) return;
    await apiFetch('/api/vocab/custom', { method: 'POST', body: JSON.stringify(newVocab) });
    setNewVocab({ jp: '', kana: '', zh: '', cat: 'COBOL/主机', example: '' });
    setShowAddVocab(false);
    await load();
    toast('已添加自定义 IT 术语', 'success');
  };

  const deleteCustomVocab = async (id: string) => {
    await apiFetch(`/api/vocab/custom/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setData((prev) => (prev ? { ...prev, vocab: prev.vocab.filter((v) => v.id !== id) } : prev));
  };

  const saveScript = async () => {
    if (!data) return;
    const sc = data.scripts.find((s) => s.key === activeScriptKey);
    if (!sc) return;
    setSavingScript(true);
    try {
      await apiFetch(`/api/scripts/${encodeURIComponent(sc.key)}`, {
        method: 'PUT',
        body: JSON.stringify({ title: sc.title, targetSec: sc.target_sec, content: scriptText }),
      });
      setData((prev) =>
        prev ? { ...prev, scripts: prev.scripts.map((x) => (x.key === sc.key ? { ...x, content: scriptText } : x)) } : prev
      );
      toast('面试口述稿已保存 ✓', 'success');
    } finally {
      setSavingScript(false);
    }
  };

  const saveQuestion = async (qid: string, patch: { draft?: string; incrementPractice?: boolean; confidence?: number }) => {
    const res = await apiFetch<{ draft: string; practiceCount: number; confidence: number }>(`/api/questions/${encodeURIComponent(qid)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === qid ? { ...q, draft: res.draft, practiceCount: res.practiceCount, confidence: res.confidence } : q
            ),
          }
        : prev
    );
    if (patch.incrementPractice) toast('已记录 +1 次口头演练！', 'success');
    else if (patch.draft !== undefined) toast('回答要点已保存', 'info');
  };

  const renderPromptText = (tpl: AiPromptTemplate) => {
    const idx = sceneIdxMap[tpl.id] || 0;
    const sc = tpl.scenes[idx] || tpl.scenes[0];
    return tpl.template.replace('{{SCENE}}', sc.text).replace('{{ROLE}}', sc.role);
  };

  const copyPrompt = async (tpl: AiPromptTemplate) => {
    const text = renderPromptText(tpl);
    await navigator.clipboard.writeText(text);
    setCopiedId(tpl.id);
    toast('已复制 Prompt！可直接粘贴到 Gemini / ChatGPT 语音模式', 'success');
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const startLiveRoleplay = async (tpl: AiPromptTemplate) => {
    if (!data?.hasGeminiKey) {
      toast('请先在「手机与提醒 → 设置」填写 Gemini API Key，或点一键复制使用', 'warn');
      return;
    }
    setChatPromptId(tpl.id);
    setChatMessages([]);
    setChatLoading(true);
    try {
      const sys = renderPromptText(tpl);
      const res = await apiFetch<{ reply: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ systemPrompt: sys, messages: [{ role: 'user', text: 'お願いします。ロールプレイを始めてください。' }] }),
      });
      setChatMessages([{ role: 'assistant', text: res.reply }]);
      speakJapanese(res.reply.split('【')[0], 1.0);
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setChatLoading(false);
    }
  };

  const sendChat = async () => {
    if (!data || !chatPromptId || !chatInput.trim() || chatLoading) return;
    const tpl = data.aiPrompts.find((p) => p.id === chatPromptId);
    if (!tpl) return;
    const nextMsgs = [...chatMessages, { role: 'user' as const, text: chatInput.trim() }];
    setChatMessages(nextMsgs);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await apiFetch<{ reply: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ systemPrompt: renderPromptText(tpl), messages: nextMsgs }),
      });
      setChatMessages([...nextMsgs, { role: 'assistant', text: res.reply }]);
      speakJapanese(res.reply.split('【')[0], 1.0);
    } catch (e) {
      toast((e as Error).message, 'warn');
    } finally {
      setChatLoading(false);
    }
  };

  const toggleDictation = () => {
    if (dictating) {
      stopDictRef.current?.();
      stopDictRef.current = null;
      setDictating(false);
      return;
    }
    const stop = startJapaneseDictation(
      (txt) => setChatInput(txt),
      () => setDictating(false),
      (err) => { toast(err, 'warn'); setDictating(false); }
    );
    if (stop) {
      stopDictRef.current = stop;
      setDictating(true);
    }
  };

  if (!data) {
    return <div className="p-6 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>加载 COBOL & 云迁移实战中心…</div>;
  }

  const masteredVocab = data.vocab.filter((v) => v.status === 'mastered').length;
  const activeScript = data.scripts.find((s) => s.key === activeScriptKey) || data.scripts[0];
  const pace = estimateJapaneseSpeakSec(scriptText);
  const currentQuizCard = filteredVocab[quizIdx % Math.max(1, filteredVocab.length)];

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      <div>
        <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">COBOL & 云迁移 · 赴日职场实战中心</h1>
        <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          针对日本「2025年の崖」大型机改造与 SIer 面试现场：仕様確認 · 報連相 · 障害差分対応 · 移行テスト
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['vocab', `30 术语词卡 (${masteredVocab}/${data.vocab.length})`, Sparkles],
            ['scripts', '3 份核心面试稿', FileEdit],
            ['questions', '25 道高频面试题', HelpCircle],
            ['prompts', 'AI 情景模拟库', MessageSquare],
            ['arrival', '赴日首月 9 大场景', Compass],
          ] as const
        ).map(([k, label, Icon]) => {
          const active = cobolSubTab === k;
          return (
            <button
              key={k}
              onClick={() => setCobolSubTab(k)}
              className="px-3.5 py-2 rounded-xl text-[12.5px] font-bold border shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                background: active ? 'var(--indigo-soft)' : 'var(--surface)',
                color: active ? 'var(--indigo)' : 'var(--text-muted)',
                borderColor: active ? 'var(--indigo)' : 'var(--border)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: 30 COBOL/Cloud Vocab + Kanji-Free Blind Audio Quiz */}
      {cobolSubTab === 'vocab' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {['全部', 'COBOL/主机', '云迁移', '开发工程', '测试/上线', '報連相/障害', '自定义'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => { setVocabCat(cat); setQuizIdx(0); setQuizRevealed(false); }}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer"
                  style={{
                    background: vocabCat === cat ? 'var(--teal-soft)' : 'transparent',
                    color: vocabCat === cat ? 'var(--teal)' : 'var(--text-muted)',
                    borderColor: vocabCat === cat ? 'var(--teal)' : 'var(--border)',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={ttsRate}
                onChange={(e) => setTtsRate(parseFloat(e.target.value))}
                className="kp-input px-2 py-1 text-[11.5px] tabular-nums"
                title="日语朗读语速"
              >
                <option value={0.8}>0.8x 慢速</option>
                <option value={1.0}>1.0x 原速</option>
                <option value={1.15}>1.15x 提速</option>
              </select>
              <button
                onClick={() => {
                  const next = !blindQuiz;
                  setBlindQuiz(next);
                  setQuizRevealed(false);
                  if (next && filteredVocab[0]) {
                    setQuizIdx(0);
                    window.setTimeout(() => speakJapanese(filteredVocab[0].jp, ttsRate), 120);
                  }
                }}
                className="px-3 py-1.5 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer border"
                style={{
                  background: blindQuiz ? 'var(--amber-soft)' : 'var(--indigo-soft)',
                  color: blindQuiz ? 'var(--amber)' : 'var(--indigo)',
                  borderColor: blindQuiz ? 'var(--amber)' : 'transparent',
                }}
              >
                {blindQuiz ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{blindQuiz ? '返回列表视图' : '断奶汉字 · 纯听盲测'}</span>
              </button>
              <button
                onClick={() => setShowAddVocab((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl text-[12px] kp-btn-ghost flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 加词
              </button>
            </div>
          </div>

          {showAddVocab && (
            <form onSubmit={addCustomVocab} className="kp-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[12px]">
              <input value={newVocab.jp} onChange={(e) => setNewVocab({ ...newVocab, jp: e.target.value })} placeholder="日语术语 *" className="kp-input px-3 py-2 font-jp" required />
              <input value={newVocab.kana} onChange={(e) => setNewVocab({ ...newVocab, kana: e.target.value })} placeholder="假名读音" className="kp-input px-3 py-2 font-jp" />
              <input value={newVocab.zh} onChange={(e) => setNewVocab({ ...newVocab, zh: e.target.value })} placeholder="中文含义" className="kp-input px-3 py-2" />
              <input value={newVocab.example} onChange={(e) => setNewVocab({ ...newVocab, example: e.target.value })} placeholder="职场例句" className="kp-input px-3 py-2 font-jp" />
              <button type="submit" className="kp-btn-primary rounded-xl px-4 py-2 font-bold cursor-pointer">保存新词</button>
            </form>
          )}

          {blindQuiz && currentQuizCard ? (
            <div className="kp-card-elevated max-w-xl mx-auto p-6 sm:p-8 text-center space-y-5">
              <div className="flex items-center justify-between text-[12px]" style={{ color: 'var(--text-soft)' }}>
                <span className="px-2.5 py-0.5 rounded-full" style={{ background: 'var(--bg-subtle)' }}>{currentQuizCard.cat}</span>
                <span className="tabular-nums font-bold">{(quizIdx % filteredVocab.length) + 1} / {filteredVocab.length}</span>
              </div>

              <div className="py-4 space-y-3">
                <button
                  onClick={() => speakJapanese(currentQuizCard.jp, ttsRate)}
                  className="w-20 h-20 rounded-full mx-auto flex items-center justify-center kp-btn-primary shadow-lg cursor-pointer hover:scale-105 transition-transform"
                  title="播放术语发音"
                >
                  <Volume2 className="w-9 h-9" />
                </button>
                <div className="text-[12px]" style={{ color: 'var(--text-soft)' }}>
                  专治「汉字依赖症」：先不看汉字，纯听发音在脑中反应中文与画面！
                </div>
                {currentQuizCard.example && (
                  <button
                    onClick={() => speakJapanese(currentQuizCard.example, ttsRate)}
                    className="px-3 py-1 rounded-full text-[11.5px] kp-btn-ghost cursor-pointer"
                  >
                    🔊 听例句语境
                  </button>
                )}
              </div>

              {quizRevealed ? (
                <div className="p-4 rounded-2xl space-y-1.5" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="text-[22px] font-extrabold font-jp">{currentQuizCard.jp}</div>
                  <div className="text-[13px] font-jp" style={{ color: 'var(--teal)' }}>
                    {currentQuizCard.kana} {currentQuizCard.pitch && `· ${currentQuizCard.pitch}`}
                  </div>
                  <div className="text-[15px] font-bold pt-1">{currentQuizCard.zh}</div>
                  {currentQuizCard.example && (
                    <div className="pt-2 border-t text-[12.5px] font-jp" style={{ borderColor: 'var(--border)' }}>
                      <div>{currentQuizCard.example}</div>
                      <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>{currentQuizCard.exampleZh}</div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => setQuizRevealed(true)}
                  className="w-full py-3 rounded-xl text-[13.5px] font-bold kp-btn-ghost cursor-pointer"
                >
                  揭晓汉字与例句
                </button>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setVocabStatus(currentQuizCard.id, 'new')}
                  className="py-2.5 rounded-xl text-[12.5px] font-bold cursor-pointer border"
                  style={{ background: 'var(--crimson-soft)', color: 'var(--crimson)', borderColor: 'transparent' }}
                >
                  生疏 · 下一词
                </button>
                <button
                  onClick={() => setVocabStatus(currentQuizCard.id, 'fuzzy')}
                  className="py-2.5 rounded-xl text-[12.5px] font-bold cursor-pointer border"
                  style={{ background: 'var(--amber-soft)', color: 'var(--amber)', borderColor: 'transparent' }}
                >
                  模糊 · 下一词
                </button>
                <button
                  onClick={() => setVocabStatus(currentQuizCard.id, 'mastered')}
                  className="py-2.5 rounded-xl text-[12.5px] font-bold cursor-pointer border"
                  style={{ background: 'var(--teal-soft)', color: 'var(--teal)', borderColor: 'transparent' }}
                >
                  秒懂 ✓
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredVocab.map((v) => (
                <div key={v.id} className="kp-card p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-[15px] font-jp">{v.jp}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-subtle)', color: 'var(--text-soft)' }}>{v.cat}</span>
                      </div>
                      <div className="text-[12px] font-jp mt-0.5" style={{ color: 'var(--teal)' }}>
                        {v.kana}{v.pitch ? ` · ${v.pitch}` : ''} <span className="font-sans font-bold ml-1" style={{ color: 'var(--text)' }}>— {v.zh}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => speakJapanese(v.jp, ttsRate)}
                        className="p-2 rounded-xl kp-btn-ghost cursor-pointer"
                        title="朗读术语"
                      >
                        <Volume2 className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
                      </button>
                      {v.isCustom && (
                        <button onClick={() => deleteCustomVocab(v.id)} className="p-1.5 text-red-500 rounded-lg hover:bg-red-500/10 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {v.example && (
                    <div
                      onClick={() => speakJapanese(v.example, ttsRate)}
                      className="px-3 py-2 rounded-xl text-[12px] font-jp cursor-pointer hover:opacity-90"
                      style={{ background: 'var(--bg-subtle)' }}
                      title="点击朗读整句"
                    >
                      <div>🔊 {v.example}</div>
                      {v.exampleZh && <div className="text-[11px] font-sans mt-0.5" style={{ color: 'var(--text-muted)' }}>{v.exampleZh}</div>}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {(
                      [
                        ['new', '生疏', 'var(--bg-subtle)', 'var(--text-soft)'],
                        ['fuzzy', '模糊', 'var(--amber-soft)', 'var(--amber)'],
                        ['mastered', '脱口而出 ✓', 'var(--teal-soft)', 'var(--teal)'],
                      ] as const
                    ).map(([st, lb, bg, fg]) => (
                      <button
                        key={st}
                        onClick={() => setVocabStatus(v.id, st)}
                        className="px-2.5 py-0.5 rounded-full font-semibold cursor-pointer border"
                        style={{
                          background: v.status === st ? bg : 'transparent',
                          color: v.status === st ? fg : 'var(--text-soft)',
                          borderColor: v.status === st ? fg : 'var(--border)',
                        }}
                      >
                        {lb}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 3 Core Interview Scripts w/ Mora Estimator & Stopwatch */}
      {cobolSubTab === 'scripts' && activeScript && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {data.scripts.map((sc) => (
              <button
                key={sc.key}
                onClick={() => { setActiveScriptKey(sc.key); setScriptText(sc.content); setSwRunning(false); setSwSec(0); }}
                className="px-3.5 py-2 rounded-xl text-[12.5px] font-bold border cursor-pointer"
                style={{
                  background: activeScriptKey === sc.key ? 'var(--teal-soft)' : 'var(--surface)',
                  color: activeScriptKey === sc.key ? 'var(--teal)' : 'var(--text-muted)',
                  borderColor: activeScriptKey === sc.key ? 'var(--teal)' : 'var(--border)',
                }}
              >
                {sc.title}
              </button>
            ))}
          </div>

          <div className="kp-card p-4 lg:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-[15.5px]">{activeScript.title}</h2>
                <div className="text-[12px] tabular-nums mt-0.5" style={{ color: 'var(--text-soft)' }}>
                  正文 {pace.chars} 字 · 预估面试语速 <strong>{formatTime(pace.estSec)}</strong>（目标 ~{formatTime(activeScript.target_sec)}，按 310 拍/分估算）
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl border tabular-nums text-[12px] font-bold" style={{ borderColor: 'var(--border)' }}>
                  <span>{formatTime(swSec)}</span>
                  <button onClick={() => setSwRunning((r) => !r)} className="p-1 cursor-pointer" style={{ color: 'var(--teal)' }} title="口述秒表">
                    {swRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => { setSwRunning(false); setSwSec(0); }} className="p-1 cursor-pointer" style={{ color: 'var(--text-soft)' }}>
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={() => speakJapanese(scriptText, 1.0)}
                  className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> TTS 试听
                </button>
                <button
                  onClick={saveScript}
                  disabled={savingScript}
                  className="px-3.5 py-1.5 rounded-xl text-[12px] font-bold kp-btn-primary flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> {savingScript ? '保存中…' : '保存修改'}
                </button>
              </div>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              rows={13}
              className="kp-input w-full p-4 text-[14.5px] leading-[1.85] font-jp resize-y"
              placeholder="替换〇〇为你的真实经历，建议在 Phase 2（W15–W18）定稿并脱稿录熟…"
            />
            <div className="text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
              提示：请把模板中的 <code>〇〇</code> 替换成你真实的 COBOL 行业、经验年数与项目数字；定稿后去「录音与句本」录下脱稿版本！
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 25 High-Frequency Interview Questions */}
      {cobolSubTab === 'questions' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {['全部', '人事/动机', 'COBOL/主机', '云迁移/架构', '報連相/障害', '逆質問'].map((c) => (
              <button
                key={c}
                onClick={() => setQCat(c)}
                className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer"
                style={{
                  background: qCat === c ? 'var(--indigo-soft)' : 'transparent',
                  color: qCat === c ? 'var(--indigo)' : 'var(--text-muted)',
                  borderColor: qCat === c ? 'var(--indigo)' : 'var(--border)',
                }}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredQuestions.map((q, idx) => {
              const open = expandedQ === q.id;
              return (
                <div key={q.id} className="kp-card overflow-hidden">
                  <div
                    onClick={() => setExpandedQ(open ? null : q.id)}
                    className="px-4 py-3 flex items-center gap-3 cursor-pointer"
                  >
                    <span className="text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded shrink-0" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                      Q{String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[13.5px] font-jp">{q.jp}</div>
                      <div className="text-[11.5px] mt-0.5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-soft)' }}>
                        <span>{q.cat}</span>
                        <span>·</span>
                        <span>{q.zh}</span>
                        {q.practiceCount > 0 && <span style={{ color: 'var(--teal)' }}>已练 {q.practiceCount} 次</span>}
                      </div>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); speakJapanese(q.jp, 1.0); }}
                      className="p-2 rounded-xl kp-btn-ghost cursor-pointer shrink-0"
                      title="朗读面试官提问"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  {open && (
                    <div className="px-4 pb-4 pt-2 border-t space-y-2.5 text-[12.5px]" style={{ borderColor: 'var(--border)', background: 'var(--surface-hover)' }}>
                      <div className="px-3 py-2 rounded-lg text-[12px]" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
                        <strong>答法思路：</strong>{q.tip}
                      </div>
                      <textarea
                        value={qDrafts[q.id] ?? ''}
                        onChange={(e) => setQDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                        rows={4}
                        placeholder="写下你的日语回答关键词或草稿（建议只记 3–5 个关键词练脱稿！）…"
                        className="kp-input w-full p-3 text-[13px] font-jp leading-relaxed"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
                          <span>自信度:</span>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              onClick={() => saveQuestion(q.id, { confidence: n })}
                              className="p-0.5 cursor-pointer"
                            >
                              <Star className={`w-4 h-4 ${n <= q.confidence ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`} />
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => saveQuestion(q.id, { incrementPractice: true })}
                            className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
                          >
                            +1 口头演练打卡
                          </button>
                          <button
                            onClick={() => saveQuestion(q.id, { draft: qDrafts[q.id] || '' })}
                            className="px-3 py-1.5 rounded-xl text-[11.5px] font-bold kp-btn-primary cursor-pointer"
                          >
                            保存草稿
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: AI Role-Play Prompt Studio + Optional Live Gemini Simulator */}
      {cobolSubTab === 'prompts' && (
        <div className="space-y-4">
          <div className="rounded-xl px-4 py-3 text-[12.5px] border-l-4" style={{ background: 'var(--indigo-soft)', borderLeftColor: 'var(--indigo)' }}>
            <strong>3 条实操铁律：</strong> ① 强制语音输入，禁止打字作弊 ② 同场景“二刷制”，把 AI 地道改写立刻重演一遍 ③ 卡壳时立刻说 <code className="font-jp">少々お待ちください</code> / <code className="font-jp">もう一度お願いできますでしょうか</code> 救场。
          </div>

          {data.aiPrompts.map((tpl) => {
            const idx = sceneIdxMap[tpl.id] || 0;
            const text = renderPromptText(tpl);
            const copied = copiedId === tpl.id;
            return (
              <div key={tpl.id} className="kp-card p-4 lg:p-5 border-l-4 space-y-3" style={{ borderLeftColor: tpl.color }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: tpl.color }}>
                      {tpl.badge}
                    </span>
                    <h3 className="font-extrabold text-[15px] mt-1">{tpl.title}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyPrompt(tpl)}
                      className="px-3 py-1.5 rounded-xl text-[12px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? '已复制!' : '一键复制 Prompt'}</span>
                    </button>
                    <button
                      onClick={() => startLiveRoleplay(tpl)}
                      className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost cursor-pointer"
                      title={data.hasGeminiKey ? '直接在本软件内用 Gemini 对练' : '在设置中填入 Gemini Key 即可开启内置对练'}
                    >
                      内置 AI 对练
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                  <span className="font-semibold" style={{ color: 'var(--text-soft)' }}>{tpl.sceneLabel}:</span>
                  {tpl.scenes.map((sc, i) => (
                    <button
                      key={sc.label}
                      onClick={() => setSceneIdxMap((m) => ({ ...m, [tpl.id]: i }))}
                      className="px-2.5 py-1 rounded-full border cursor-pointer"
                      style={{
                        background: idx === i ? 'var(--teal-soft)' : 'transparent',
                        color: idx === i ? 'var(--teal)' : 'var(--text-muted)',
                        borderColor: idx === i ? 'var(--teal)' : 'var(--border)',
                      }}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <pre className="p-3.5 rounded-xl text-[12.5px] leading-relaxed font-jp whitespace-pre-wrap overflow-x-auto" style={{ background: 'var(--bg-subtle)' }}>
                  {text}
                </pre>
              </div>
            );
          })}

          {/* Built-in Optional Gemini Live Role-Play Panel */}
          {chatPromptId && (
            <div className="kp-card-elevated p-4 space-y-3 border-2" style={{ borderColor: 'var(--teal)' }}>
              <div className="flex items-center justify-between">
                <div className="font-bold text-[14px]">🤖 内置日语语音/文本模拟室（Gemini）</div>
                <button onClick={() => setChatPromptId(null)} className="text-[12px] underline cursor-pointer">结束对话</button>
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2.5 p-2 rounded-xl" style={{ background: 'var(--bg-subtle)' }}>
                {chatMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] font-jp whitespace-pre-wrap leading-relaxed"
                      style={{
                        background: m.role === 'user' ? '#0F2942' : 'var(--surface)',
                        color: m.role === 'user' ? '#FFFFFF' : 'var(--text)',
                      }}
                    >
                      {m.text}
                      {m.role === 'assistant' && (
                        <button onClick={() => speakJapanese(m.text.split('【')[0], 1.0)} className="ml-2 inline-flex align-middle opacity-70 hover:opacity-100 cursor-pointer" title="重听">
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && <div className="text-[12px] px-2" style={{ color: 'var(--text-soft)' }}>对方思考回复中…</div>}
              </div>
              <div className="flex items-center gap-2">
                {isSpeechRecSupported() && (
                  <button
                    onClick={toggleDictation}
                    className={`p-2.5 rounded-xl border cursor-pointer shrink-0 ${dictating ? 'bg-red-600 text-white border-red-600' : 'kp-btn-ghost'}`}
                    title="日语语音识别输入（ja-JP）"
                  >
                    {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                )}
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); } }}
                  placeholder="用日语开口说（点左侧麦克风）或输入回复…"
                  className="kp-input flex-1 px-3 py-2 text-[13px] font-jp"
                />
                <button onClick={sendChat} disabled={chatLoading} className="px-4 py-2 rounded-xl kp-btn-primary font-bold flex items-center gap-1 cursor-pointer">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!data.hasGeminiKey && (
            <div className="text-[12px] text-center" style={{ color: 'var(--text-soft)' }}>
              想要直接在软件内开启内置 AI 语音对话？可前往{' '}
              <button onClick={() => setActiveTab('settings')} className="underline font-semibold cursor-pointer" style={{ color: 'var(--teal)' }}>
                手机与提醒 → 可选 Gemini Key
              </button>{' '}
              配置（不配置也可随时一键复制 Prompt 使用，本软件核心功能 100% 离线免费）。
            </div>
          )}
        </div>
      )}

      {/* TAB 5: 9 First-Month Japan Arrival Emergency Scenes */}
      {cobolSubTab === 'arrival' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {data.arrivalScenes.map((sc) => (
            <div key={sc.id} className="kp-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <h3 className="font-extrabold text-[14.5px]">{sc.title}</h3>
                <button
                  onClick={() => speakJapanese(sc.phrase, 0.95)}
                  className="w-full text-left p-2.5 rounded-xl text-[12px] font-jp leading-relaxed cursor-pointer flex items-start gap-2"
                  style={{ background: 'var(--bg-subtle)' }}
                  title="点击朗读应急救命句"
                >
                  <Volume2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--teal)' }} />
                  <span>{sc.phrase}</span>
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold" style={{ color: 'var(--text-soft)' }}>一键直达本地教材页：</div>
                <div className="flex flex-wrap gap-1.5">
                  {sc.refs.map((r) => (
                    <button
                      key={r.label}
                      onClick={() => openInStudio({ bookId: r.bookId, page: r.page, groupHint: r.groupHint })}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer hover:border-teal-500"
                    >
                      <BookOpen className="w-3 h-3" style={{ color: 'var(--teal)' }} />
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
