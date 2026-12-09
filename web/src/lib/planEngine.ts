// Client-side offline daily plan & RFC 5545 .ics calendar generator (mirrors server/planData.js & server/ics.js)
import staticData from '../data/staticData.json';
import type { DailyTask, PhaseInfo, WeekInfo } from '../types';

export const STATIC = staticData;

function parseDateUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function diffDays(aStr: string, bStr: string): number {
  return Math.round((parseDateUTC(bStr).getTime() - parseDateUTC(aStr).getTime()) / 86400000);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function computeDailyPlan(
  dateStr: string,
  opts: { mode?: string; jlptBranch?: string } = {}
) {
  const modePref = opts.mode || 'auto';
  const jlptBranch = opts.jlptBranch || 'undecided';
  const dt = parseDateUTC(dateStr);
  const dow = dt.getUTCDay();
  const dowNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const offset = diffDays(staticData.PLAN_START, dateStr);
  const daysUntilOnboarding = diffDays(dateStr, staticData.ONBOARDING_TARGET);

  const rawWeek = Math.floor(offset / 7) + 1;
  const weekNum = Math.max(1, Math.min(42, rawWeek));
  const dayInWeek = ((offset % 7) + 7) % 7;
  const wk = staticData.WEEKS_42[weekNum - 1] as unknown as WeekInfo;
  const phase = staticData.PHASES[wk.phase - 1] as unknown as PhaseInfo;

  const isSunday = dow === 0;
  const isSaturday = dow === 6;
  const isDay1 = dateStr === staticData.PLAN_START;
  const dayOfMonth = dt.getUTCDate();
  const isMonthlyFirst = dayOfMonth === 1 && dateStr >= '2027-01-01' && dateStr <= '2027-09-30';
  const isN2DecisionWindow = dateStr >= '2027-01-18' && dateStr <= '2027-02-05';
  const isSpringFestival = weekNum === 9;

  const effectiveMode: 'normal' | 'busy' | 'sunday' =
    modePref === 'busy'
      ? 'busy'
      : modePref === 'sunday' || (modePref === 'auto' && isSunday)
        ? 'sunday'
        : 'normal';

  const [sStart, sEnd] = wk.shadowRange || [1, 2];
  const totalWeekTracks = Math.max(1, sEnd - sStart + 1);
  let todayShadowTracks: number[] = [];
  if (wk.phase === 1) {
    const slot = dow === 0 ? 5 : dow === 6 ? 5 : dow - 1;
    if (isDay1) {
      todayShadowTracks = [1, 2];
    } else if (slot < 5) {
      const a = Math.min(sEnd, sStart + slot * 2);
      const b = Math.min(sEnd, a + 1);
      todayShadowTracks = a === b ? [a] : [a, b];
    } else {
      for (let t = sStart; t <= sEnd; t++) todayShadowTracks.push(t);
    }
  } else if (wk.phase === 2 || wk.phase === 3) {
    if (wk.week === 18) {
      todayShadowTracks = [1, 18, 29, 41, 51];
    } else if (dow === 0) {
      for (let t = sStart; t <= sEnd; t++) todayShadowTracks.push(t);
    } else {
      const idx = Math.min(totalWeekTracks - 1, dow === 6 ? 5 : dow - 1);
      todayShadowTracks = [Math.min(sEnd, sStart + idx)];
    }
  } else {
    todayShadowTracks = [sStart + (Math.abs(offset) % totalWeekTracks)];
  }

  const monologueIdx =
    ((offset % staticData.MONOLOGUE_PROMPTS.length) + staticData.MONOLOGUE_PROMPTS.length) %
    staticData.MONOLOGUE_PROMPTS.length;
  const monologueTopic = staticData.MONOLOGUE_PROMPTS[monologueIdx];
  const isOddDay = dow === 1 || dow === 3 || dow === 5;

  let tasks: DailyTask[] = [];

  if (effectiveMode === 'sunday') {
    tasks = [
      {
        id: 'sun-shadow',
        slot: '① 串刷复盘',
        minutes: 20,
        title: `串刷本周全部 Shadowing 音轨（${wk.shadowLabel}）`,
        detail: '合上书盲跟本周全部音轨，遇到打结段落点「★ 标红」，下周通勤优先磨耳。',
        action: { type: 'studio', bookId: wk.shadowBookId, trackNum: sStart, page: wk.phase === 1 ? 14 : 22, speed: wk.speedTarget || 1.0 },
      },
      {
        id: 'sun-ai',
        slot: '② AI 实战模拟',
        minutes: 25,
        title: wk.phase >= 3 ? 'COBOL / 云迁移全日语模拟面试（1 轮）' : '按本周课文话题做 1 次 AI 语音角色扮演',
        detail: '强制语音输入、同场景二刷！结束后把 AI 给的 3 句地道表达收入「卡壳句本」。',
        action: { type: 'cobol', tab: 'prompts' },
      },
      {
        id: 'sun-check',
        slot: '③ 周度打卡',
        minutes: 5,
        title: `勾选第 W${weekNum} 周进度并预览下周任务`,
        detail: wk.milestone ? `本周里程碑：${wk.milestone}` : '记录 1 句本周学习心得，保持 42 周连续不断链。',
        action: { type: 'plan', week: weekNum },
      },
    ];
  } else if (effectiveMode === 'busy') {
    tasks = [
      {
        id: 'busy-shadow',
        slot: '① 不断电跟读',
        minutes: 15,
        title: `Shadowing 复习旧轨 + 推进 ${todayShadowTracks.slice(0, 1).map((n) => `${pad2(n)}.mp3`).join(' ')}`,
        detail: '加班保底：至少完成 Step 1 盲听 → Step 3 齐读 → Step 5 合书含糊跟读，不求快只求开口。',
        action: { type: 'studio', bookId: wk.shadowBookId, trackNum: todayShadowTracks[0], page: wk.shadowBookId === 'shadow-1' ? 14 : 22, speed: wk.speedTarget || 1.0 },
      },
      {
        id: 'busy-main',
        slot: '② 轻量精听复述',
        minutes: 10,
        title: '主线教材只听 2 段音频并口头复述大意',
        detail: `${wk.mainLabel} — 听完合书说出「谁 + 动作 + 句尾态度」。`,
        action: { type: 'studio', bookId: wk.mainBookId, page: wk.mainPage },
      },
      {
        id: 'busy-mono',
        slot: '③ 语音日记',
        minutes: 5,
        title: '录 1 分钟睡前日语语音日记',
        detail: `今日主题：${monologueTopic}`,
        action: { type: 'vault', tab: 'timeline' },
      },
    ];
  } else if (isDay1) {
    tasks = [
      {
        id: 'd1-rec',
        slot: '① 初始建档',
        minutes: 5,
        title: '录下 Day 1 基准自我介绍（2026-12-08）',
        detail: '不用打草稿！直接录 1 分钟敬体自我介绍，10 个月后回听你会惊艳于自己的蜕变。',
        action: { type: 'vault', tab: 'timeline', slotKey: '2026-12' },
      },
      {
        id: 'd1-shadow',
        slot: '② 语音引擎',
        minutes: 25,
        title: 'Shadowing 初～中級：速览 p.14 指南 + 精练 01.mp3 & 02.mp3',
        detail: '按工作台内置「6+2 步法」完成 2 轨，第 4–6 步记得点击「合书盲听遮罩」，最后录音 12 分自评。',
        action: { type: 'studio', bookId: 'shadow-1', trackNum: 1, page: 14, speed: 1.0 },
      },
      {
        id: 'd1-main',
        slot: '③ 热身抽测',
        minutes: 25,
        title: '你好！日语 1：口头抽测第 1 课（自我介绍与寒暄）',
        detail: '不做书面题，看图直接张口说，检验基础敬体变形的口腔反应速度。',
        action: { type: 'studio', bookId: 'nihao-1', page: 15 },
      },
      {
        id: 'd1-recap',
        slot: '④ 睡前独白',
        minutes: 5,
        title: '合上书，用日语录音复盘今天学到的 3 个句子',
        detail: '记下 1–2 个卡壳词放入「卡壳句本」，完成 Day 1 打卡！',
        action: { type: 'vault', tab: 'phrases' },
      },
    ];
  } else {
    const trackNames =
      todayShadowTracks.length <= 3
        ? todayShadowTracks.map((n) => `${pad2(n)}.mp3`).join('、')
        : `${pad2(todayShadowTracks[0])}–${pad2(todayShadowTracks[todayShadowTracks.length - 1])}.mp3（本周串刷）`;

    const mainTask: DailyTask = (() => {
      if (wk.phase === 1) {
        return {
          id: 'std-main',
          slot: '② 主线任务',
          minutes: 25,
          title: wk.mainLabel,
          detail: '看图开口编对话并录音，不做书面练习；通勤时可盲听 まるごと A2/B1 精选 5 单元。',
          action: { type: 'studio', bookId: isSaturday && wk.altBookId ? wk.altBookId : wk.mainBookId, page: isSaturday && wk.altPage ? wk.altPage : wk.mainPage },
        };
      }
      if (wk.phase === 2 || wk.phase === 3) {
        if (isOddDay) {
          return {
            id: 'std-main',
            slot: '② 单日主线',
            minutes: wk.phase === 3 ? 30 : 25,
            title: `できる日本語 中級（${wk.mainLabel.split('＋')[0].trim()}）`,
            detail: '先看 チャレンジ 盲说录音 → 读 使ってみよう → 用新表达重录 やってみよう（p.278 自带脚本）。',
            action: { type: 'studio', bookId: wk.mainBookId, page: wk.mainPage },
          };
        }
        return {
          id: 'std-main',
          slot: '② 双日主线',
          minutes: wk.phase === 3 ? 30 : 25,
          title: `まるごと 中級${wk.phase === 2 ? '1' : '2'}（${(wk.mainLabel.split('＋')[1] || wk.mainLabel).trim()}）`,
          detail: '跳过 PART4 读解基础题！专注 PART1–3 听说 + 発音（音调/无声化/拍节）+ ストラテジー与敬语。',
          action: { type: 'studio', bookId: wk.altBookId || wk.mainBookId, page: wk.altPage || wk.mainPage, groupHint: wk.altTopic ? `Topic${wk.altTopic}` : undefined },
        };
      }
      return {
        id: 'std-main',
        slot: '② 落地实战',
        minutes: 25,
        title: wk.mainLabel,
        detail: '30% 教材应急包回炉 + 70% 真实日语播客/NHK/AWS 技术视频（1.15x 泛听 + 每周精跟 1 分钟）。',
        action: { type: 'studio', bookId: wk.mainBookId, page: wk.mainPage },
      };
    })();

    tasks = [
      {
        id: 'std-shadow',
        slot: '① 语音引擎',
        minutes: wk.phase === 3 ? 20 : wk.phase === 4 ? 15 : 25,
        title:
          wk.phase === 4
            ? `真实语速热身 / ${wk.shadowLabel}`
            : `Shadowing ${wk.phase === 1 ? '初～中級' : '中～上級'}：${trackNames}${wk.speedTarget ? `（${wk.speedTarget}x）` : ''}`,
        detail:
          wk.phase === 3
            ? '第 2 轮深化：原速盲跟 → 1.1x 倍速盲跟 → 看 3–5 个关键词 60 秒脱稿复述。'
            : '严格走完「6+2 步法」；第 4–6 步开启「盲听遮罩」，最后录音 12 分自评（≥10分过关）。',
        action: { type: 'studio', bookId: wk.shadowBookId, trackNum: todayShadowTracks[0], page: wk.shadowBookId === 'shadow-1' ? 14 : 22, speed: wk.speedTarget || 1.0 },
      },
      mainTask,
      {
        id: 'std-mono',
        slot: wk.phase >= 3 ? '③ 独白/职场' : '③ 脱稿独白',
        minutes: wk.phase === 4 ? 20 : 10,
        title: wk.phase === 4 ? '日系 SIer 职场首月 AI Role-play' : '睡前脱稿录音 ひとりごと（2–3 分钟）',
        detail: wk.phase === 4 ? '用模板 2 演练 仕様確認 / 報連相 / 障害対応，或清空 2 条卡壳句。' : `今日主题：${monologueTopic}（回听抓出 2 个卡顿句收入卡壳句本）。`,
        action: wk.phase === 4 ? { type: 'cobol', tab: 'prompts' } : { type: 'vault', tab: 'timeline' },
      },
    ];
  }

  if (jlptBranch === 'branch_b' && isSaturday && dateStr >= '2027-02-01' && dateStr <= '2027-07-04') {
    tasks.push({
      id: 'sat-jlpt',
      slot: '★ JLPT加练',
      minutes: 30,
      title: '周六 2027.07 JLPT 真题听力精听（分支 B）',
      detail: '不打乱平时 60 分钟口语主线，每周六额外精听 1 套真题，重点核对句尾态度与约音漏听。',
      action: { type: 'plan', week: weekNum },
    });
  }

  const alerts: { kind: string; title: string; text: string; action?: DailyTask['action'] }[] = [];
  if (isDay1) {
    alerts.push({ kind: 'success', title: 'Day 1 启航日！', text: '今天记得先录下 1 分钟初始自我介绍（2026-12），10 个月后对比绝对震撼。', action: { type: 'vault', tab: 'timeline', slotKey: '2026-12' } });
  }
  if (isMonthlyFirst) {
    const mk = dateStr.slice(0, 7);
    alerts.push({ kind: 'amber', title: `每月 1 号对比录音日（${mk}）`, text: '重录 2 分钟自我介绍并存档，和上个月及 Day 1 对比语速、停顿与敬语流畅度！', action: { type: 'vault', tab: 'timeline', slotKey: mk } });
  }
  if (isN2DecisionWindow && jlptBranch === 'undecided') {
    alerts.push({ kind: 'info', title: '2026.12 JLPT N2 出分决策窗口', text: '查分后在下方选择「分支 A（已合格冲口语）」或「分支 B（周六+30m精听备考7月）」。' });
  }
  if (isSpringFestival) {
    alerts.push({ kind: 'amber', title: '春节缓冲周（W9）', text: '过年期间每天保底 15 分钟跟读不断电即可，不必焦虑赶进度。' });
  }
  if (wk.gate) {
    alerts.push({ kind: 'indigo', title: `Phase ${wk.gate} 阶段验收周（W${weekNum}）`, text: '本周请前往「42周路线图」逐项完成阶段 KPI 验收！', action: { type: 'plan', week: weekNum } });
  }

  return {
    date: dateStr,
    dayOfWeek: dow,
    dayOfWeekName: dowNames[dow],
    week: weekNum,
    rawWeek,
    dayInWeek: dayInWeek + 1,
    totalWeeks: 42,
    phase,
    weekInfo: wk,
    mode: effectiveMode,
    isSunday,
    isSaturday,
    isDay1,
    isBeforePlan: dateStr < staticData.PLAN_START,
    isAfterPlan: dateStr > staticData.PLAN_END,
    daysUntilOnboarding,
    totalMinutes: tasks.reduce((a, b) => a + b.minutes, 0),
    todayShadowTracks,
    monologueTopic,
    tasks,
    alerts,
    commuteTip:
      wk.phase === 1
        ? '通勤 15m 外挂：盲听昨天精练过的 Shadowing 音轨，或 まるごと A2/B1 精选 5 单元（T1/T2/T7/T8/T9）。'
        : '通勤 15m 外挂：使用手机本地离线教材库，1.0–1.15x 闭眼磨耳，无需电脑开机。',
  };
}

export function buildClientIcs(reminderTime = '21:00', sundayReminderTime = '21:00'): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const parse = (hhmm: string) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    return m ? [Math.min(23, +m[1]), Math.min(59, +m[2])] : [21, 0];
  };
  const addM = (h: number, m: number, d: number) => {
    const t = (h * 60 + m + d) % 1440;
    return [Math.floor(t / 60), t % 60];
  };
  const fmt = (h: number, m: number) => `${pad2(h)}${pad2(m)}00`;
  const [dh, dm] = parse(reminderTime);
  const [deh, dem] = addM(dh, dm, 60);
  const [sh, sm] = parse(sundayReminderTime || reminderTime);
  const [seh, sem] = addM(sh, sm, 45);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const events = [
    ['koepath-phase1@koepath.local', `20261208T${fmt(dh, dm)}`, `20261208T${fmt(deh, dem)}`, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270131T235959', '【KoePath】Phase 1 日语口语 60分钟 · 破冰唤醒', '25m Shadowing 初～中級 + 25m 你好1→你好2 + 10m 独白录音'],
    ['koepath-phase2@koepath.local', `20270201T${fmt(dh, dm)}`, `20270201T${fmt(deh, dem)}`, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270411T235959', '【KoePath】Phase 2 日语口语 60分钟 · 提速成段', '25m Shadowing 中～上級 1轮 + 单日できる中級 / 双日まるごと中級1'],
    ['koepath-phase3@koepath.local', `20270412T${fmt(dh, dm)}`, `20270412T${fmt(deh, dem)}`, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270704T235959', '【KoePath】Phase 3 日语口语 60分钟 · 黄金面试实战', '20m Shadowing 1.1x + 30m できる/中級2 + 10m COBOL词卡/AI模拟面'],
    ['koepath-phase4@koepath.local', `20270705T${fmt(dh, dm)}`, `20270705T${fmt(deh, dem)}`, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270930T235959', '【KoePath】Phase 4 日语口语 60分钟 · 签证与落地冲刺', '15m 应急场景回炉 + 25m 真实播客/IT视频 + 20m SIer职场Role-play'],
    ['koepath-sunday@koepath.local', `20261213T${fmt(sh, sm)}`, `20261213T${fmt(seh, sem)}`, 'FREQ=WEEKLY;BYDAY=SU;UNTIL=20270926T235959', '【KoePath】周日复盘 45分钟 · 串刷 + AI 模拟', '20m 串刷本周 Shadowing + 25m AI 模拟对话'],
    ['koepath-monthly@koepath.local', '20270101T203000', '20270101T204500', 'FREQ=MONTHLY;BYMONTHDAY=1;UNTIL=20270901T235959', '【KoePath】★ 每月1号 2分钟对比录音存档', '重录 2 分钟自我介绍并对比 Day 1！'],
    ['koepath-n2-score@koepath.local', '20270125T204500', '20270125T210000', '', '【KoePath】★ 2026.12 JLPT N2 出分决策日', '查分后在 KoePath 驾驶舱选择分支 A 或分支 B。'],
  ];
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KoePath//JP 42-Week Studio//CN', 'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:KoePath 日语口语 42 周打卡', 'X-WR-TIMEZONE:Asia/Shanghai',
  ];
  for (const [uid, ds, de, rr, sum, desc] of events) {
    lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Asia/Shanghai:${ds}`, `DTEND;TZID=Asia/Shanghai:${de}`);
    if (rr) lines.push(`RRULE:${rr}`);
    lines.push(`SUMMARY:${esc(sum)}`, `DESCRIPTION:${esc(desc)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT5M', `DESCRIPTION:${esc(sum)}`, 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function computeStreak(logs: { date: string; minutes: number; checked_in: number }[], todayStr: string) {
  const activeDates = new Set(logs.filter((l) => l.minutes > 0 || l.checked_in).map((l) => l.date));
  if (activeDates.size === 0) return { current: 0, longest: 0 };
  const sorted = Array.from(activeDates).sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const diff = diffDays(sorted[i - 1], sorted[i]);
    if (diff === 1) {
      run++;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }
  let current = 0;
  const cursor = parseDateUTC(todayStr);
  if (!activeDates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    current++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { current, longest };
}
