// RFC 5545 .ics calendar generator for offline iOS / Android / Outlook / Google Calendar reminders

function esc(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseHHMM(hhmm, fallbackH = 21, fallbackM = 0) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return [fallbackH, fallbackM];
  const h = Math.max(0, Math.min(23, parseInt(m[1], 10)));
  const min = Math.max(0, Math.min(59, parseInt(m[2], 10)));
  return [h, min];
}

function addMinutes(h, m, delta) {
  const tot = (h * 60 + m + delta) % (24 * 60);
  return [Math.floor(tot / 60), tot % 60];
}

function fmtT(h, m) {
  return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
}

function buildIcs(settings = {}) {
  const [dh, dm] = parseHHMM(settings.reminderTime, 21, 0);
  const [deh, dem] = addMinutes(dh, dm, 60);
  const [sh, sm] = parseHHMM(settings.sundayReminderTime || settings.reminderTime, 21, 0);
  const [seh, sem] = addMinutes(sh, sm, 45);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const driveLink = 'https://drive.google.com/file/d/1IrrqWE3Kk_FOERMRJ2I9ME7XDtLbJOgj/view?usp=drivesdk';

  const events = [
    {
      uid: 'koepath-phase1@koepath.local',
      dtstart: `20261208T${fmtT(dh, dm)}`,
      dtend: `20261208T${fmtT(deh, dem)}`,
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270131T235959',
      summary: '【KoePath】Phase 1 日语口语 60分钟 · 破冰唤醒',
      desc: `25m Shadowing 初～中級（每日2轨，6+2步法）\n25m 你好1抽测→你好2（2课/周）\n10m 睡前脱稿录音\n加班保底：30分钟不断电版\n规划PDF：${driveLink}`,
    },
    {
      uid: 'koepath-phase2@koepath.local',
      dtstart: `20270201T${fmtT(dh, dm)}`,
      dtend: `20270201T${fmtT(deh, dem)}`,
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270411T235959',
      summary: '【KoePath】Phase 2 日语口语 60分钟 · 提速成段',
      desc: `25m Shadowing 中～上級 第1轮（每日1轨）\n25-30m 单日 できる中級 L1-10 / 双日 まるごと中級1 T1-9（跳PART4）\nW15-18 定稿3份 COBOL/云迁移面试核心稿\n规划PDF：${driveLink}`,
    },
    {
      uid: 'koepath-phase3@koepath.local',
      dtstart: `20270412T${fmtT(dh, dm)}`,
      dtend: `20270412T${fmtT(deh, dem)}`,
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270704T235959',
      summary: '【KoePath】Phase 3 日语口语 60分钟 · 黄金面试实战',
      desc: `20m Shadowing 中～上級 2轮 1.1x 加速+60秒复述\n30m 单日 できる中級 L11-20（优先L17/15/19/14）/ 双日 まるごと中級2\n10m COBOL 30词盲测 / AI模拟面试（2次/周）\n规划PDF：${driveLink}`,
    },
    {
      uid: 'koepath-phase4@koepath.local',
      dtstart: `20270705T${fmtT(dh, dm)}`,
      dtend: `20270705T${fmtT(deh, dem)}`,
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=20270930T235959',
      summary: '【KoePath】Phase 4 日语口语 60分钟 · 签证与落地冲刺',
      desc: `15m 首月9大应急场景回炉+卡壳句清零\n25m 真实日语播客/NHK/AWS技术视频 1.15x\n20m 日系SIer首月职场 Role-play（仕様確認/報連相/障害対応）\n规划PDF：${driveLink}`,
    },
    {
      uid: 'koepath-sunday@koepath.local',
      dtstart: `20261213T${fmtT(sh, sm)}`,
      dtend: `20261213T${fmtT(seh, sem)}`,
      rrule: 'FREQ=WEEKLY;BYDAY=SU;UNTIL=20270926T235959',
      summary: '【KoePath】周日复盘 45分钟 · 串刷 + AI 模拟',
      desc: `20m 串刷本周全部 Shadowing 音轨（标红打结段）\n25m AI 语音情景/面试模拟\n勾选第 W 周进度并预览下周任务`,
    },
    {
      uid: 'koepath-monthly@koepath.local',
      dtstart: '20270101T203000',
      dtend: '20270101T204500',
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=1;UNTIL=20270901T235959',
      summary: '【KoePath】★ 每月1号 2分钟对比录音存档',
      desc: '在 KoePath 录音墙重录 2 分钟自我介绍（YYYY-MM），并与 2026-12 Day 1 对比！',
    },
    {
      uid: 'koepath-n2-score@koepath.local',
      dtstart: '20270125T204500',
      dtend: '20270125T210000',
      rrule: null,
      summary: '【KoePath】★ 2026.12 JLPT N2 出分决策日',
      desc: '查分后在 KoePath 驾驶舱选择：分支A（已合格全力冲口语）或 分支B（2月起周六+30m真题听力）。',
    },
  ];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KoePath//Japanese Speaking 42-Week Studio//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:KoePath 日语口语 42 周打卡',
    'X-WR-TIMEZONE:Asia/Shanghai',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Shanghai',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:CST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;TZID=Asia/Shanghai:${ev.dtstart}`);
    lines.push(`DTEND;TZID=Asia/Shanghai:${ev.dtend}`);
    if (ev.rrule) lines.push(`RRULE:${ev.rrule}`);
    lines.push(`SUMMARY:${esc(ev.summary)}`);
    lines.push(`DESCRIPTION:${esc(ev.desc)}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push('TRIGGER:-PT5M');
    lines.push(`DESCRIPTION:${esc(ev.summary)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

module.exports = { buildIcs };
