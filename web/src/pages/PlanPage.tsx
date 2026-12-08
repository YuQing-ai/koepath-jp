import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Printer,
  FileText,
  ChevronDown,
  ChevronUp,
  Play,
  BookOpen,
  AlertTriangle,
  Ear,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../store/AppContext';
import type { PhaseInfo, WeekInfo } from '../types';

interface PlanPayload {
  currentWeek: number;
  phases: PhaseInfo[];
  weeks: WeekInfo[];
  blindSpots: { id: string; label: string; color: string; examples: string; fix: string }[];
  pitfalls: { num: number; title: string; body: string }[];
}

export const PlanPage: React.FC = () => {
  const { openInStudio, planHighlightWeek, setPlanHighlightWeek, toast, bumpDashboard } = useApp();
  const [data, setData] = useState<PlanPayload | null>(null);
  const [phaseFilter, setPhaseFilter] = useState<number>(0);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(planHighlightWeek);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [subTab, setSubTab] = useState<'weeks' | 'guide'>('weeks');

  const load = async () => {
    const res = await apiFetch<PlanPayload>('/api/plan');
    setData(res);
    const map: Record<number, string> = {};
    res.weeks.forEach((w) => { map[w.week] = w.note || ''; });
    setNoteDrafts(map);
    if (planHighlightWeek) {
      setExpandedWeek(planHighlightWeek);
      setPlanHighlightWeek(null);
    }
  };

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleWeek = async (w: WeekInfo) => {
    const next = !w.completed;
    await apiFetch(`/api/plan/week/${w.week}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: next }),
    });
    setData((prev) =>
      prev ? { ...prev, weeks: prev.weeks.map((x) => (x.week === w.week ? { ...x, completed: next } : x)) } : prev
    );
    bumpDashboard();
    if (next) toast(`🎉 第 W${w.week} 周打卡完成！`, 'success');
  };

  const saveWeekNote = async (weekNum: number) => {
    const note = noteDrafts[weekNum] || '';
    await apiFetch(`/api/plan/week/${weekNum}`, {
      method: 'PATCH',
      body: JSON.stringify({ note }),
    });
    toast(`W${weekNum} 周度复盘笔记已保存`, 'success');
  };

  const toggleKpi = async (kpiId: string, cur: boolean) => {
    const next = !cur;
    await apiFetch(`/api/plan/kpi/${encodeURIComponent(kpiId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: next }),
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            phases: prev.phases.map((p) => ({
              ...p,
              kpis: p.kpis.map((k) => (k.id === kpiId ? { ...k, completed: next } : k)),
            })),
          }
        : prev
    );
    if (next) toast('阶段验收 KPI 已达成 ✓', 'success');
  };

  if (!data) {
    return <div className="p-6 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>加载 42 周全景路线图…</div>;
  }

  const doneWeeks = data.weeks.filter((w) => w.completed).length;
  const visiblePhases = phaseFilter === 0 ? data.phases : data.phases.filter((p) => p.id === phaseFilter);

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5 pb-28 lg:pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] lg:text-[25px] font-extrabold tracking-tight">42 周蜕变路线图 & 打卡总表</h1>
          <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            2026.12.08 — 2027.09.30 · 已完成 <strong className="tabular-nums">{doneWeeks} / 42</strong> 周 · 当前第 <strong className="tabular-nums">W{data.currentWeek}</strong> 周 · 黄金面试窗：2027.03–07
          </p>
        </div>
        <div className="no-print flex items-center gap-2 flex-wrap">
          <button
            onClick={() => openInStudio({ bookId: 'plan-pdf', page: 1 })}
            className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-ghost flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>原版 9 页 PDF</span>
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-xl text-[12px] font-semibold kp-btn-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>打印打卡表</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs & Phase filter */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSubTab('weeks')}
            className="px-3.5 py-1.5 rounded-xl text-[12.5px] font-bold border cursor-pointer"
            style={{
              background: subTab === 'weeks' ? 'var(--indigo-soft)' : 'var(--surface)',
              color: subTab === 'weeks' ? 'var(--indigo)' : 'var(--text-muted)',
              borderColor: subTab === 'weeks' ? 'var(--indigo)' : 'var(--border)',
            }}
          >
            42 周进度与验收
          </button>
          <button
            onClick={() => setSubTab('guide')}
            className="px-3.5 py-1.5 rounded-xl text-[12.5px] font-bold border cursor-pointer flex items-center gap-1"
            style={{
              background: subTab === 'guide' ? 'var(--teal-soft)' : 'var(--surface)',
              color: subTab === 'guide' ? 'var(--teal)' : 'var(--text-muted)',
              borderColor: subTab === 'guide' ? 'var(--teal)' : 'var(--border)',
            }}
          >
            <Ear className="w-3.5 h-3.5" />
            <span>4 类听力断层 & 避坑</span>
          </button>
        </div>

        {subTab === 'weeks' && (
          <div className="flex items-center gap-1 flex-wrap">
            {[0, 1, 2, 3, 4].map((p) => (
              <button
                key={p}
                onClick={() => setPhaseFilter(p)}
                className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer"
                style={{
                  background: phaseFilter === p ? 'var(--teal-soft)' : 'transparent',
                  color: phaseFilter === p ? 'var(--teal)' : 'var(--text-muted)',
                  borderColor: phaseFilter === p ? 'var(--teal)' : 'var(--border)',
                }}
              >
                {p === 0 ? '全部 4 阶段' : `Phase ${p}`}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'weeks' ? (
        <div className="space-y-6">
          {/* 4-Phase overview bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
            {data.phases.map((p) => {
              const pWeeks = data.weeks.filter((w) => w.phase === p.id);
              const pDone = pWeeks.filter((w) => w.completed).length;
              const pct = Math.round((pDone / pWeeks.length) * 100);
              return (
                <button
                  key={p.id}
                  onClick={() => setPhaseFilter(phaseFilter === p.id ? 0 : p.id)}
                  className="kp-card p-3.5 text-left cursor-pointer border-t-4 transition-transform hover:-translate-y-0.5"
                  style={{ borderTopColor: p.color }}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: p.color }}>
                    <span>{p.code}</span>
                    <span className="tabular-nums">{pDone}/{pWeeks.length}周</span>
                  </div>
                  <div className="font-bold text-[13px] mt-0.5 truncate">{p.name}</div>
                  <div className="text-[10.5px] tabular-nums mt-0.5" style={{ color: 'var(--text-soft)' }}>{p.dateRange}</div>
                  <div className="h-1.5 rounded-full mt-2 overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                  </div>
                </button>
              );
            })}
          </div>

          {visiblePhases.map((p) => {
            const pWeeks = data.weeks.filter((w) => w.phase === p.id);
            return (
              <section key={p.id} className="kp-card overflow-hidden">
                <div className="px-4 py-3 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-1" style={{ background: p.color }}>
                  <div>
                    <div className="font-extrabold text-[15px]">{p.code}：{p.name}</div>
                    <div className="text-[11.5px] text-white/85 mt-0.5">{p.goal}</div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/20 shrink-0 self-start sm:self-center tabular-nums">
                    {p.dateRange} · W{p.weeks[0]}–W{p.weeks[1]}
                  </span>
                </div>

                {/* Weeks rows */}
                <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {pWeeks.map((w) => {
                    const isCurrent = w.week === data.currentWeek;
                    const expanded = expandedWeek === w.week;
                    return (
                      <div key={w.week} style={{ background: isCurrent ? 'var(--amber-soft)' : w.completed ? 'color-mix(in srgb, var(--teal-soft) 50%, transparent)' : 'transparent' }}>
                        <div className="px-3.5 py-2.5 flex items-center gap-3">
                          <button
                            onClick={() => toggleWeek(w)}
                            className="shrink-0 cursor-pointer"
                            style={{ color: w.completed ? 'var(--teal)' : 'var(--text-soft)' }}
                            title={w.completed ? '取消本周打卡' : '标记本周完成'}
                          >
                            {w.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                          </button>

                          <button
                            onClick={() => setExpandedWeek(expanded ? null : w.week)}
                            className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-1 md:gap-3 items-center text-left cursor-pointer"
                          >
                            <div className="md:col-span-2 flex items-center gap-1.5">
                              <span className="font-extrabold text-[13px] tabular-nums">W{w.week}</span>
                              <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-soft)' }}>{w.dateRange}</span>
                              {isCurrent && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white">本周</span>
                              )}
                            </div>
                            <div className="md:col-span-3 text-[12px] font-semibold font-jp truncate" style={{ color: 'var(--indigo)' }}>
                              {w.shadowLabel}
                            </div>
                            <div className="md:col-span-4 text-[12px] font-jp truncate">
                              {w.mainLabel}
                            </div>
                            <div className="md:col-span-3 text-[11.5px] truncate" style={{ color: w.isKey ? 'var(--amber)' : 'var(--text-soft)', fontWeight: w.isKey ? 700 : 400 }}>
                              {w.milestone}
                            </div>
                          </button>

                          <button
                            onClick={() => setExpandedWeek(expanded ? null : w.week)}
                            className="no-print p-1 rounded-lg cursor-pointer shrink-0"
                            style={{ color: 'var(--text-soft)' }}
                          >
                            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>

                        {expanded && (
                          <div className="no-print px-4 pb-3.5 pt-2 border-t space-y-2.5 text-[12px]" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                            <p style={{ color: 'var(--text-muted)' }}><strong>本周要点：</strong>{w.focus}</p>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => openInStudio({ bookId: w.shadowBookId, trackNum: w.shadowRange[0], page: w.shadowBookId === 'shadow-1' ? 14 : 22, speed: w.speedTarget || 1.0 })}
                                className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-primary flex items-center gap-1 cursor-pointer"
                              >
                                <Play className="w-3 h-3" /> 打开本周 Shadowing
                              </button>
                              <button
                                onClick={() => openInStudio({ bookId: w.mainBookId, page: w.mainPage })}
                                className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost flex items-center gap-1 cursor-pointer"
                              >
                                <BookOpen className="w-3 h-3" /> 打开主线教材 (p.{w.mainPage})
                              </button>
                              {w.altBookId && w.altPage && (
                                <button
                                  onClick={() => openInStudio({ bookId: w.altBookId!, page: w.altPage, groupHint: w.altTopic ? `Topic${w.altTopic}` : undefined })}
                                  className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer"
                                >
                                  打开双日/辅修 (p.{w.altPage})
                                </button>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <input
                                value={noteDrafts[w.week] ?? ''}
                                onChange={(e) => setNoteDrafts((d) => ({ ...d, [w.week]: e.target.value }))}
                                placeholder={`记录 W${w.week} 复盘、打结音轨或面试反馈…`}
                                className="kp-input flex-1 px-3 py-1.5 text-[12px]"
                              />
                              <button onClick={() => saveWeekNote(w.week)} className="px-3 py-1.5 rounded-xl text-[11.5px] font-semibold kp-btn-ghost cursor-pointer">
                                保存备注
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Phase KPI Gate Checklist */}
                <div className="px-4 py-3 border-t space-y-1.5" style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}>
                  <div className="text-[12px] font-extrabold">✅ {p.code} 阶段验收 KPI（W{p.weeks[1]} 检查）</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {p.kpis.map((k) => (
                      <label key={k.id} className="flex items-start gap-2 text-[12px] cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={Boolean(k.completed)}
                          onChange={() => toggleKpi(k.id, Boolean(k.completed))}
                          className="mt-0.5 accent-teal-600 cursor-pointer"
                        />
                        <span className={k.completed ? 'line-through opacity-70' : ''}>{k.text}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-5">
          {/* 4 Listening Blind Spots */}
          <section className="kp-card p-5 space-y-3">
            <h2 className="font-extrabold text-[16px] flex items-center gap-2">
              <Ear className="w-4 h-4" style={{ color: 'var(--teal)' }} />
              <span>专治「看懂听不懂」的 4 类断层自查矩阵</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.blindSpots.map((bs) => (
                <div key={bs.id} className="rounded-xl border p-4 border-l-4 space-y-1.5" style={{ borderColor: 'var(--border)', borderLeftColor: bs.color, background: 'var(--surface-hover)' }}>
                  <div className="font-bold text-[14px]" style={{ color: bs.color }}>{bs.label}</div>
                  <div className="text-[12.5px] font-jp leading-relaxed">{bs.examples}</div>
                  <div className="text-[12px] pt-1 border-t" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    <strong>破局动作：</strong>{bs.fix}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5 Pitfalls */}
          <section className="kp-card p-5 space-y-3">
            <h2 className="font-extrabold text-[16px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>最容易踩的 5 个坑（提前避雷）</span>
            </h2>
            <div className="space-y-2.5">
              {data.pitfalls.map((pf) => (
                <div key={pf.num} className="flex items-start gap-3 p-3 rounded-xl kp-subtle">
                  <span className="w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-extrabold shrink-0 bg-amber-500 text-white">
                    {pf.num}
                  </span>
                  <div>
                    <div className="font-bold text-[13.5px]">{pf.title}</div>
                    <div className="text-[12.5px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>{pf.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
