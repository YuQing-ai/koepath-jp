import React, { useCallback, useEffect, useState } from 'react';
import {
  Flame,
  Clock,
  Headphones,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  RotateCcw,
  ArrowRight,
  Zap,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  GitBranch,
  BookOpen,
  Mic,
  Award,
  Bell,
  Plus,
} from 'lucide-react';
import { apiFetch, resolveUrl } from '../lib/api';
import { formatTime, getLocalTodayStr } from '../lib/format';
import { useApp } from '../store/AppContext';
import type { DailyAction, DailyTask, PhaseInfo, TrackItem, WeekInfo } from '../types';

interface DashboardPayload {
  today: string;
  daily: {
    date: string;
    dayOfWeekName: string;
    week: number;
    dayInWeek: number;
    totalWeeks: number;
    phase: PhaseInfo;
    weekInfo: WeekInfo;
    mode: 'normal' | 'busy' | 'sunday';
    isSunday: boolean;
    isDay1: boolean;
    daysUntilOnboarding: number;
    totalMinutes: number;
    todayShadowTracks: number[];
    monologueTopic: string;
    tasks: DailyTask[];
    alerts: { kind: string; title: string; text: string; action?: DailyAction }[];
    commuteTip: string;
  };
  todayShadowTrackItems: TrackItem[];
  todayLog: {
    date: string;
    minutes: number;
    mode: string;
    completedTasks: string[];
    checked_in: number;
    note: string;
  };
  stats: {
    totalMinutes: number;
    totalHours: number;
    goalHours: number;
    streakCurrent: number;
    streakLongest: number;
    daysStudied: number;
    tracksMastered: number;
    tracksPracticing: number;
    tracksFlagged: number;
    totalLibraryTracks: number;
    weeksDone: number;
    phrasesTotal: number;
    phrasesMastered: number;
    recordingsTotal: number;
    monthlyRecordings: number;
    vocabMastered: number;
    vocabTotal: number;
  };
  heatmap: { date: string; minutes: number; checked_in: number }[];
  recentBooks: { book_id: string; last_page: number; title: string; tier: string; coverUrl: string | null; pages: number }[];
  jlptBranch: 'undecided' | 'branch_a' | 'branch_b';
  reminder: { enabled: boolean; time: string; sundayTime: string };
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export const DashboardPage: React.FC = () => {
  const {
    openInStudio,
    setActiveTab,
    setCobolSubTab,
    setVaultSubTab,
    setVaultSlotKey,
    setPlanHighlightWeek,
    timer,
    startTimer,
    toggleTimer,
    resetTimer,
    saveSettings,
    dashboardVersion,
    toast,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(getLocalTodayStr());
  const [modePref, setModePref] = useState<'auto' | 'normal' | 'busy' | 'sunday'>('auto');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardPayload>(`/api/dashboard?date=${selectedDate}&mode=${modePref}`);
      setData(res);
      setNote(res.todayLog.note || '');
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, modePref]);

  useEffect(() => {
    load();
  }, [load, dashboardVersion]);

  const runAction = (action?: DailyAction) => {
    if (!action) return;
    if (action.type === 'studio' && action.bookId) {
      openInStudio({
        bookId: action.bookId,
        page: action.page,
        trackNum: action.trackNum,
        groupHint: action.groupHint,
        speed: action.speed,
      });
    } else if (action.type === 'cobol') {
      if (action.tab) setCobolSubTab(action.tab);
      setActiveTab('cobol');
    } else if (action.type === 'vault') {
      if (action.tab) setVaultSubTab(action.tab);
      if (action.slotKey) setVaultSlotKey(action.slotKey);
      setActiveTab('vault');
    } else if (action.type === 'plan') {
      if (action.week) setPlanHighlightWeek(action.week);
      setActiveTab('plan');
    }
  };

  const toggleTask = async (taskId: string) => {
    if (!data) return;
    await apiFetch('/api/daily-log', {
      method: 'POST',
      body: JSON.stringify({ date: selectedDate, toggleTaskId: taskId, mode: data.daily.mode }),
    });
    await load();
  };

  const addMinutes = async (mins: number) => {
    await apiFetch('/api/daily-log', {
      method: 'POST',
      body: JSON.stringify({ date: selectedDate, addMinutes: mins, checkedIn: true }),
    });
    toast(`已记录 +${mins} 分钟口语学习！`, 'success');
    await load();
  };

  const toggleCheckIn = async () => {
    if (!data) return;
    const next = !data.todayLog.checked_in;
    await apiFetch('/api/daily-log', {
      method: 'POST',
      body: JSON.stringify({
        date: selectedDate,
        checkedIn: next,
        addMinutes: next && data.todayLog.minutes === 0 ? data.daily.totalMinutes : 0,
      }),
    });
    toast(next ? '🎉 今日打卡完成！连续性胜过单日暴击' : '已取消当日打卡状态', next ? 'success' : 'info');
    await load();
  };

  const saveDailyNote = async () => {
    await apiFetch('/api/daily-log', {
      method: 'POST',
      body: JSON.stringify({ date: selectedDate, note }),
    });
    toast('今日复盘笔记已保存', 'success');
  };

  if (loading && !data) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-4">
        <div className="h-40 rounded-2xl animate-pulse" style={{ background: 'var(--bg-subtle)' }} />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-2xl animate-pulse" style={{ background: 'var(--bg-subtle)' }} />)}
        </div>
      </div>
    );
  }

  if (err || !data) {
    return (
      <div className="p-6 max-w-lg mx-auto my-12 kp-card p-6 text-center space-y-3">
        <div className="font-bold text-[16px]">暂未连接到 KoePath 本地服务端</div>
        <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{err || '请确认电脑服务端已启动'}</p>
        <button onClick={load} className="px-4 py-2 rounded-xl text-[13px] font-semibold kp-btn-primary cursor-pointer">
          重新连接
        </button>
      </div>
    );
  }

  const { daily, todayLog, stats } = data;
  const doneCount = daily.tasks.filter((t) => todayLog.completedTasks.includes(t.id)).length;
  const taskPct = daily.tasks.length > 0 ? Math.round((doneCount / daily.tasks.length) * 100) : 0;
  const hoursPct = Math.min(100, Math.round((stats.totalHours / stats.goalHours) * 100));

  // Build 42-week heatmap map (2026-12-08 -> 294 days)
  const logMap = new Map(data.heatmap.map((h) => [h.date, h]));
  const heatCells: { date: string; minutes: number; checked: boolean }[] = [];
  for (let i = 0; i < 42 * 7; i++) {
    const dStr = shiftDate('2026-12-08', i);
    const l = logMap.get(dStr);
    heatCells.push({ date: dStr, minutes: l?.minutes || 0, checked: Boolean(l?.checked_in) });
  }

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      {/* Hero Banner */}
      <section className="kp-hero rounded-2xl p-5 lg:p-6 shadow-lg relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-400/20 text-teal-200 border border-teal-300/30">
                {daily.phase.code} · {daily.phase.name}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-white tabular-nums">
                第 W{daily.week} / 42 周
              </span>
              {data.reminder.enabled && (
                <button
                  onClick={() => setActiveTab('settings')}
                  className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <Bell className="w-3 h-3" /> 每日 {data.reminder.time} 提醒
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[22px] lg:text-[26px] font-extrabold tracking-tight leading-tight">
                {selectedDate === data.today ? '今日口语任务' : `${selectedDate} 计划预览`}
              </h1>
              <div className="flex items-center gap-1 bg-white/12 rounded-xl px-1.5 py-0.5 text-[12px] tabular-nums">
                <button onClick={() => setSelectedDate(shiftDate(selectedDate, -1))} className="p-1 hover:bg-white/15 rounded cursor-pointer" title="前一天">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 font-medium">{daily.date} {daily.dayOfWeekName}</span>
                <button onClick={() => setSelectedDate(shiftDate(selectedDate, 1))} className="p-1 hover:bg-white/15 rounded cursor-pointer" title="后一天">
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                {selectedDate !== data.today && (
                  <button onClick={() => setSelectedDate(data.today)} className="px-1.5 py-0.5 rounded bg-teal-400/25 text-teal-200 text-[10.5px] font-semibold cursor-pointer">
                    回今天
                  </button>
                )}
              </div>
            </div>

            <p className="text-[13px] text-slate-200/95 max-w-2xl leading-relaxed">
              {daily.weekInfo.focus}
            </p>
          </div>

          {/* Right Countdown to Japan Onboarding */}
          <div className="flex lg:flex-col items-center lg:items-end justify-between gap-2 bg-white/10 border border-white/15 rounded-2xl px-4 py-3 shrink-0">
            <div className="text-[11px] text-teal-200 font-semibold">距离 2027.10 赴日入职</div>
            <div className="text-[28px] lg:text-[34px] font-black tabular-nums leading-none">
              {Math.max(0, daily.daysUntilOnboarding)}
              <span className="text-[13px] font-semibold ml-1 text-slate-200">天</span>
            </div>
            <div className="hidden lg:block text-[11px] text-slate-300">COBOL 開発・クラウド移行</div>
          </div>
        </div>

        {/* Mode Switcher Bar */}
        <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['auto', '智能模式', Calendar],
                ['normal', '60m 核心日', Headphones],
                ['busy', '30m 加班保底', Zap],
                ['sunday', '周日 45m 复盘', Sparkles],
              ] as const
            ).map(([k, label, Icon]) => {
              const active = modePref === k || (modePref === 'auto' && k === 'auto');
              return (
                <button
                  key={k}
                  onClick={() => setModePref(k)}
                  className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'bg-white/12 text-white hover:bg-white/20'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <button
            onClick={toggleCheckIn}
            className={`px-4 py-1.5 rounded-xl text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              todayLog.checked_in
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{todayLog.checked_in ? '今日已打卡 ✓' : '完成今日打卡'}</span>
          </button>
        </div>
      </section>

      {/* Special Milestone Alerts */}
      {daily.alerts.length > 0 && (
        <div className="space-y-2">
          {daily.alerts.map((al, idx) => (
            <div
              key={idx}
              className="kp-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-l-4"
              style={{
                borderLeftColor:
                  al.kind === 'success' ? '#059669' : al.kind === 'amber' ? '#D97706' : al.kind === 'indigo' ? '#4338CA' : '#2563EB',
                background:
                  al.kind === 'success' ? 'var(--teal-soft)' : al.kind === 'amber' ? 'var(--amber-soft)' : 'var(--indigo-soft)',
              }}
            >
              <div>
                <div className="font-bold text-[13px]">{al.title}</div>
                <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>{al.text}</div>
              </div>
              {al.action && (
                <button
                  onClick={() => runAction(al.action)}
                  className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-primary shrink-0 self-start sm:self-center cursor-pointer"
                >
                  立刻前往 →
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kp-card p-3.5">
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
            <span>连续打卡</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-[22px] font-extrabold tabular-nums mt-1">
            {stats.streakCurrent} <span className="text-[12px] font-medium" style={{ color: 'var(--text-soft)' }}>天</span>
          </div>
          <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-soft)' }}>
            最长 {stats.streakLongest} 天 · 累计 {stats.daysStudied} 天
          </div>
        </div>

        <div className="kp-card p-3.5">
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
            <span>累计听说时长</span>
            <Clock className="w-4 h-4" style={{ color: 'var(--teal)' }} />
          </div>
          <div className="text-[22px] font-extrabold tabular-nums mt-1">
            {stats.totalHours} <span className="text-[12px] font-medium" style={{ color: 'var(--text-soft)' }}>/ {stats.goalHours}h</span>
          </div>
          <div className="w-full h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.max(hoursPct, stats.totalMinutes > 0 ? 2 : 0)}%`, background: 'var(--teal)' }} />
          </div>
        </div>

        <div className="kp-card p-3.5">
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
            <span>音轨过关 / 标红</span>
            <Headphones className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
          </div>
          <div className="text-[22px] font-extrabold tabular-nums mt-1">
            {stats.tracksMastered}
            <span className="text-[12px] font-medium ml-1.5" style={{ color: 'var(--crimson)' }}>
              ({stats.tracksFlagged} 标红)
            </span>
          </div>
          <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-soft)' }}>
            本地曲库 {stats.totalLibraryTracks.toLocaleString()} 个 MP3
          </div>
        </div>

        <div className="kp-card p-3.5">
          <div className="flex items-center justify-between text-[11.5px]" style={{ color: 'var(--text-soft)' }}>
            <span>COBOL词 / 录音</span>
            <Award className="w-4 h-4" style={{ color: 'var(--violet)' }} />
          </div>
          <div className="text-[22px] font-extrabold tabular-nums mt-1">
            {stats.vocabMastered}/{stats.vocabTotal}
            <span className="text-[12px] font-medium ml-1.5" style={{ color: 'var(--text-soft)' }}>
              · {stats.recordingsTotal}录
            </span>
          </div>
          <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-soft)' }}>
            已完成 {stats.weeksDone}/42 周 · {stats.phrasesTotal - stats.phrasesMastered} 条待清卡壳句
          </div>
        </div>
      </section>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Today's Actionable Checklist */}
        <div className="lg:col-span-8 min-w-0 space-y-4">
          <div className="kp-card p-4 lg:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-[16px] flex items-center gap-2">
                  <span>
                    {daily.mode === 'busy'
                      ? '⚡ 加班 30 分钟不断电保底清单'
                      : daily.mode === 'sunday'
                        ? '🗓️ 周日 45 分钟复盘清单'
                        : daily.isDay1
                          ? '🚀 Day 1 第一个 60 分钟启航清单'
                          : `今日 ${daily.totalMinutes} 分钟黄金清单`}
                  </span>
                </h2>
                <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-soft)' }}>
                  已完成 {doneCount}/{daily.tasks.length} 项 ({taskPct}%) · 当日已记 {todayLog.minutes} 分钟
                </div>
              </div>
              <div className="w-24 h-2 rounded-full overflow-hidden hidden sm:block" style={{ background: 'var(--bg-subtle)' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${taskPct}%`, background: 'var(--teal)' }} />
              </div>
            </div>

            <div className="space-y-2.5">
              {daily.tasks.map((task) => {
                const done = todayLog.completedTasks.includes(task.id);
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border p-3.5 flex items-start gap-3 transition-all"
                    style={{
                      background: done ? 'var(--teal-soft)' : 'var(--surface-hover)',
                      borderColor: done ? 'var(--teal)' : 'var(--border)',
                    }}
                  >
                    <button
                      onClick={() => toggleTask(task.id)}
                      className="mt-0.5 shrink-0 cursor-pointer"
                      style={{ color: done ? 'var(--teal)' : 'var(--text-soft)' }}
                      title={done ? '标记未完成' : '标记已完成'}
                    >
                      {done ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}
                        >
                          {task.slot}
                        </span>
                        <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--amber)' }}>
                          {task.minutes} 分钟
                        </span>
                      </div>
                      <div className={`font-bold text-[14px] mt-1 ${done ? 'line-through opacity-75' : ''}`}>
                        {task.title}
                      </div>
                      <p className="text-[12px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {task.detail}
                      </p>
                    </div>
                    <button
                      onClick={() => runAction(task.action)}
                      className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-primary shrink-0 flex items-center gap-1 cursor-pointer self-center"
                    >
                      <span>开始</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Today's Shadowing Track Quick Launch Chips */}
            {data.todayShadowTrackItems.length > 0 && (
              <div className="pt-2 border-t flex flex-wrap items-center gap-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-soft)' }}>今日跟读音轨直达:</span>
                {data.todayShadowTrackItems.slice(0, 6).map((tr) => (
                  <button
                    key={tr.id}
                    onClick={() =>
                      openInStudio({
                        bookId: tr.bookId,
                        trackId: tr.id,
                        page: tr.bookId === 'shadow-1' ? 14 : 22,
                        speed: daily.weekInfo.speedTarget || 1.0,
                        autoPlay: true,
                      })
                    }
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" style={{ color: 'var(--teal)' }} />
                    <span>{tr.name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Commute bonus tip */}
            <div className="rounded-xl px-3.5 py-2.5 text-[12px] flex items-center gap-2" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
              <Headphones className="w-4 h-4 shrink-0" style={{ color: 'var(--teal)' }} />
              <span>{daily.commuteTip}</span>
            </div>
          </div>

          {/* Daily Monologue & Reflection Note */}
          <div className="kp-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-[14px] flex items-center gap-2">
                <Mic className="w-4 h-4" style={{ color: 'var(--crimson)' }} />
                <span>今日睡前 2 分钟脱稿独白主题</span>
              </div>
              <button
                onClick={() => { setVaultSubTab('timeline'); setActiveTab('vault'); }}
                className="text-[12px] font-semibold underline cursor-pointer"
                style={{ color: 'var(--teal)' }}
              >
                去录音存档 →
              </button>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl font-jp text-[13.5px] font-semibold" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              「{daily.monologueTopic}」
            </div>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="记一句今日复盘心得、新学会的地道表达或卡壳词…"
                className="kp-input flex-1 px-3 py-2 text-[12.5px]"
              />
              <button onClick={saveDailyNote} className="px-3.5 py-2 rounded-xl text-[12px] font-semibold kp-btn-ghost cursor-pointer shrink-0">
                保存笔记
              </button>
            </div>
          </div>

          {/* 42-Week Study Heatmap */}
          <div className="kp-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[13.5px]">42 周蜕变热力图（2026.12.08 — 2027.09.30）</div>
              <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-soft)' }}>
                <span>少</span>
                <span className="w-2.5 h-2.5 rounded-xs" style={{ background: 'var(--bg-subtle)' }} />
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-300 dark:bg-teal-900" />
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-500" />
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 dark:bg-teal-300" />
                <span>多</span>
              </div>
            </div>
            <div className="overflow-x-auto pb-1">
              <div className="grid grid-flow-col grid-rows-7 gap-1 min-w-[540px]">
                {heatCells.map((c) => {
                  const isToday = c.date === data.today;
                  let bg = 'var(--bg-subtle)';
                  if (c.minutes >= 55) bg = '#0F766E';
                  else if (c.minutes >= 30 || c.checked) bg = '#14B8A6';
                  else if (c.minutes > 0) bg = '#99F6E4';
                  return (
                    <button
                      key={c.date}
                      onClick={() => setSelectedDate(c.date)}
                      title={`${c.date} · ${c.minutes} 分钟${c.checked ? ' (已打卡)' : ''}`}
                      className="w-2.5 h-2.5 rounded-[2px] cursor-pointer transition-transform hover:scale-125"
                      style={{
                        background: bg,
                        outline: isToday ? '2px solid #F59E0B' : selectedDate === c.date ? '1.5px solid var(--indigo)' : 'none',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Rail: Focus Timer + Recent Books + JLPT Decision */}
        <div className="lg:col-span-4 min-w-0 space-y-4">
          {/* Focus Session Timer */}
          <div className="kp-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[14px]">专注计时器（自动记时长）</div>
              <span className="text-[11px] px-2 py-0.5 rounded-full tabular-nums" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                今日 {todayLog.minutes}m
              </span>
            </div>
            <div className="text-center py-2">
              <div className="text-[40px] font-black tabular-nums tracking-tight leading-none" style={{ color: timer.running ? 'var(--teal)' : 'var(--text)' }}>
                {formatTime(timer.remainingSec)}
              </div>
              <div className="text-[11.5px] mt-1" style={{ color: 'var(--text-soft)' }}>{timer.label}</div>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button onClick={toggleTimer} className="px-4 py-2 rounded-xl text-[12.5px] font-bold kp-btn-primary flex items-center gap-1.5 cursor-pointer">
                {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timer.running ? '暂停' : '开始计时'}</span>
              </button>
              <button onClick={() => resetTimer()} className="p-2 rounded-xl kp-btn-ghost cursor-pointer" title="重置">
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-semibold">
              {[
                [10, '独白'],
                [25, '跟读'],
                [30, '保底'],
                [60, '全程'],
              ].map(([m, lb]) => (
                <button
                  key={m as number}
                  onClick={() => startTimer(m as number, `${lb} ${m}分钟`)}
                  className="py-1.5 rounded-lg kp-btn-ghost cursor-pointer tabular-nums"
                >
                  {m}m
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border)' }}>
              <span style={{ color: 'var(--text-soft)' }}>补记:</span>
              {[15, 30, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => addMinutes(m)}
                  className="px-2 py-1 rounded-lg kp-btn-ghost cursor-pointer tabular-nums flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />{m}m
                </button>
              ))}
            </div>
          </div>

          {/* Continue Reading / Listening */}
          <div className="kp-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[14px] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--indigo)' }} />
                <span>快速续学</span>
              </div>
              <button onClick={() => setActiveTab('library')} className="text-[11.5px] font-semibold cursor-pointer" style={{ color: 'var(--teal)' }}>
                全部 15 册 →
              </button>
            </div>
            {data.recentBooks.length === 0 ? (
              <div className="space-y-1.5">
                {[
                  { id: 'shadow-1', title: 'Shadowing 初～中級編', sub: '推荐从 p.14 中文指南开始', page: 14 },
                  { id: 'nihao-1', title: '你好！日语 1', sub: 'W1 口头抽测第 1 课 (p.15)', page: 15 },
                  { id: 'plan-pdf', title: '10 个月蜕变规划专版 PDF', sub: '查看 9 页完整行动蓝图', page: 1 },
                ].map((b) => (
                  <button
                    key={b.id}
                    onClick={() => openInStudio({ bookId: b.id, page: b.page })}
                    className="w-full text-left p-2.5 rounded-xl border hover:border-teal-500/60 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[12.5px] truncate">{b.title}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-soft)' }}>{b.sub}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-soft)' }} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {data.recentBooks.map((rb) => (
                  <button
                    key={rb.book_id}
                    onClick={() => openInStudio({ bookId: rb.book_id, page: rb.last_page })}
                    className="w-full text-left p-2 rounded-xl border hover:border-teal-500/60 transition-colors cursor-pointer flex items-center gap-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {rb.coverUrl ? (
                      <img src={resolveUrl(rb.coverUrl)} alt="" className="w-9 h-12 object-cover rounded shadow-xs shrink-0" />
                    ) : (
                      <div className="w-9 h-12 rounded bg-slate-200 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[12.5px] truncate">{rb.title}</div>
                      <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>
                        上次看到 p.{rb.last_page} / {rb.pages}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-soft)' }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* JLPT N2 Decision Branch Card */}
          <div className="kp-card p-4 space-y-2.5">
            <div className="font-bold text-[13.5px] flex items-center gap-1.5">
              <GitBranch className="w-4 h-4" style={{ color: 'var(--violet)' }} />
              <span>2027.01 N2 出分决策分支</span>
            </div>
            <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              2026.12 JLPT N2 成绩公布后在此切换，将自动调整 2027.02–07 周六日程：
            </p>
            <div className="space-y-1.5 text-[11.5px]">
              {(
                [
                  ['undecided', '待定（等待 1 月下旬出分）'],
                  ['branch_a', '分支 A：N2 已合格（听力≥30）· 全力冲口语'],
                  ['branch_b', '分支 B：7月补考/冲高 · 周六自动+30m真题听力'],
                ] as const
              ).map(([val, label]) => {
                const active = data.jlptBranch === val;
                return (
                  <button
                    key={val}
                    onClick={() => saveSettings({ jlptBranch: val }).then(() => toast(`已切换决策：${label}`, 'success'))}
                    className="w-full text-left px-3 py-2 rounded-xl border font-medium cursor-pointer transition-colors"
                    style={{
                      background: active ? 'var(--violet-soft)' : 'transparent',
                      color: active ? 'var(--violet)' : 'var(--text-muted)',
                      borderColor: active ? 'var(--violet)' : 'var(--border)',
                    }}
                  >
                    {active ? '● ' : '○ '}{label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
