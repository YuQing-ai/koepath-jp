// Textbook Catalog & Smart Natural-Sorted MP3 Indexer
// Reads directly from D:\07.日语口语 (configurable via settings) without modifying textbook files.

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_TEXTBOOK_ROOT = 'D:\\07.日语口语';

const BOOK_DEFINITIONS = [
  {
    id: 'shadow-1',
    series: '02. Shadowing',
    seriesCode: 'shadowing',
    title: 'Shadowing 初～中級編',
    subtitle: 'もっと話せる日本語 · 2023新版',
    level: 'N5–N3',
    tier: 'S',
    tierLabel: 'S 必精学',
    role: '破冰听说引擎',
    phaseHint: 'Phase 1（W1–W8）',
    pages: 162,
    durationHint: '~1h 08m',
    pdfRel: '02.《シャドーイング もっと話せる日本語》口语\\シャドーイング もっと話せる日本語 初～中級編 (古本裕美, 迫田久美子).pdf',
    pdfFallbacks: [
      '02.《シャドーイング もっと話せる日本語》口语\\初级\\シャドーイング もっと話せる日本語 初～中級編 (古本裕美, 迫田久美子).pdf',
      '02.《シャドーイング もっと話せる日本語》口语\\shadowing\\shadowing もっと話せる日本語 初～中級編 (古本裕美, 迫田久美子).pdf',
    ],
    audioRel: '02.《シャドーイング もっと話せる日本語》口语\\初级',
    tip: '遵守 i-2 降维原则，用简单句型激活耳→嘴回路。第 1 天先读 p.14 中文 6 步指南；每周 10 轨（每天 2 轨）。',
    color: '#991B1B',
    quickPages: [
      { label: 'p.14 中文指南', page: 14 },
      { label: 'p.18 Unit 0', page: 18 },
      { label: 'p.141 U23发表', page: 141 },
    ],
    groupMode: 'shadow1',
  },
  {
    id: 'shadow-2',
    series: '02. Shadowing',
    seriesCode: 'shadowing',
    title: 'Shadowing 中～上級編',
    subtitle: 'もっと話せる日本語 · 2024新版',
    level: 'B1–C1',
    tier: 'S',
    tierLabel: 'S 必精学',
    role: '核心提速引擎',
    phaseHint: 'Phase 2（1轮）& Phase 3（2轮 1.1x）',
    pages: 170,
    durationHint: '~1h 28m',
    pdfRel: '02.《シャドーイング もっと話せる日本語》口语\\シャドーイング もっと話せる日本語 中～上級編 (古本裕美 , 迫田久美子) .pdf',
    pdfFallbacks: [
      '02.《シャドーイング もっと話せる日本語》口语\\中高级\\シャドーイング もっと話せる日本語 中～上級編 (古本裕美 , 迫田久美子) .pdf',
      '02.《シャドーイング もっと話せる日本語》口语\\shadowing\\shadowing もっと話せる日本語 中～上級編 (古本裕美 , 迫田久美子) .pdf',
    ],
    audioRel: '02.《シャドーイング もっと話せる日本語》口语\\中高级',
    tip: '全库含金量最高！Sec I 17 篇功能短对话（插话/反问/表示听不懂）+ 12 单元正式/休闲双体对照 + U12 演讲质疑。',
    color: '#B91C1C',
    quickPages: [
      { label: 'p.14 中文指南', page: 14 },
      { label: 'p.22 Sec I 短对话', page: 22 },
      { label: 'p.56 Unit 1', page: 56 },
      { label: 'p.138 U12 演讲质疑', page: 138 },
    ],
    groupMode: 'shadow2',
  },
  {
    id: 'dekiru-3',
    series: '01. 你好！日语',
    seriesCode: 'nihao',
    title: 'できる日本語 中級',
    subtitle: '第 3 册 · ALC 日文原版（含 p.278 脚本）',
    level: 'N3–N2',
    tier: 'S',
    tierLabel: 'S 必精学',
    role: '场景输出主书',
    phaseHint: 'Phase 2（L1–10）& Phase 3（L11–20）',
    pages: 322,
    durationHint: '~1h 57m',
    pdfRel: '01.《你好！日语》口语教材\\できる日本語　中級 (嶋田和子) (Z-Library).pdf',
    audioRel: '01.《你好！日语》口语教材\\《你好！日语3》mp3',
    tip: '先看 チャレンジ 盲说录音 → 读 使ってみよう → 重录 やってみよう。Phase 3 优先提前学 L17(就职)/L15(信息)/L19(科学)/L14(文化)。',
    color: '#1E4976',
    isPhotoScan: true,
    quickPages: [
      { label: 'p.15 L1 新出会い', page: 15 },
      { label: 'p.51 L4 租房窗口', page: 51 },
      { label: 'p.63 L5 緊急事態', page: 63 },
      { label: 'p.157 L12 健康', page: 157 },
      { label: 'p.197 L15 情報社会', page: 197 },
      { label: 'p.223 L17 就职★', page: 223 },
      { label: 'p.278 解答与脚本', page: 278 },
    ],
    groupMode: 'dekiru3',
  },
  {
    id: 'marugoto-b1-1',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 中級 1',
    subtitle: 'JF Standard B1-1 · 国际交流基金',
    level: 'B1-1',
    tier: 'S',
    tierLabel: 'S 必精学',
    role: '母语语速听力 + 策略',
    phaseHint: 'Phase 2（W10–W18 双日）',
    pages: 273,
    durationHint: '~3h 27m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト文化 中級1.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\B1',
    extraPdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\B1\\B1音声ファイルリスト.pdf',
    extraPdfLabel: 'B1 音声ファイルリスト',
    skipPart4: true,
    tip: '跳过 PART4 读解基础题！专注 PART1–3 听说 + 発音（音调核/拍节）+ T1 尊敬语 / T4 谦让语 + 卷末样题。',
    color: '#0F766E',
    quickPages: [
      { label: 'p.41 T1 尊敬语', page: 41 },
      { label: 'p.95 T4 谦让语', page: 95 },
      { label: 'p.204 卷末样题', page: 204 },
    ],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-b1-2',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 中級 2',
    subtitle: 'JF Standard B1-2（已正名）· 国际交流基金',
    level: 'B1-2',
    tier: 'S',
    tierLabel: 'S 必精学',
    role: '母语语速 + 无声化',
    phaseHint: 'Phase 3（W19–W29 双日）',
    pages: 288,
    durationHint: '~4h 11m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 中級２.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\B1-2（中級2）',
    extraPdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\B1-2（中級2）\\MarugotoIntermediate2_MP3filelist.pdf',
    extraPdfLabel: '中級2 MP3 Filelist',
    skipPart4: true,
    tip: '跳过 PART4 读解！重点攻克母音无声化、句调焦点、T3 看病、T5 新闻访谈盲听、留白互动策略。',
    color: '#0D9488',
    quickPages: [
      { label: 'p.23 T1 话题', page: 23 },
      { label: 'p.77 T3 看病', page: 77 },
      { label: 'p.123 T5 新闻', page: 123 },
      { label: 'p.204 卷末样题', page: 204 },
    ],
    groupMode: 'subdirs',
  },
  {
    id: 'nihao-2',
    series: '01. 你好！日语',
    seriesCode: 'nihao',
    title: '你好！日语 2',
    subtitle: 'できる初中級 · 外研社引进版',
    level: 'N4–N3',
    tier: 'A',
    tierLabel: 'A 速刷',
    role: '对话起跳垫脚石',
    phaseHint: 'Phase 1（W2–W8，2课/周）',
    pages: 255,
    durationHint: '~2h 23m',
    pdfRel: '01.《你好！日语》口语教材\\你好！日语 _ 2.pdf',
    audioRel: '01.《你好！日语》口语教材\\《你好！日语2》mp3',
    tip: 'W2–W8 每周 2 课速刷，不做书面题，只练看图开口编对话（重点：L1 自介、L3 目标、L5 突发、L9 打工、L12 看病、L15 观点）。',
    color: '#B45309',
    quickPages: [
      { label: 'p.15 L1 自介', page: 15 },
      { label: 'p.43 L3 目标', page: 43 },
      { label: 'p.55 L4 租房', page: 55 },
      { label: 'p.67 L5 突发', page: 67 },
      { label: 'p.119 L9 打工', page: 119 },
      { label: 'p.163 L12 看病', page: 163 },
    ],
    groupMode: 'disc',
  },
  {
    id: 'marugoto-a2b1',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 初中級 A2/B1',
    subtitle: '精选 5 单元 · 国际交流基金',
    level: 'A2/B1',
    tier: 'B',
    tierLabel: 'B 精选',
    role: '通勤盲听专项',
    phaseHint: 'Phase 1 通勤 & Phase 4 应急回炉',
    pages: 167,
    durationHint: '~3h 19m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 初中級 A2B1 .pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A2-B1',
    tip: '只挑 5 个高价值 Topic：T1 委婉拒约、T2 租房找房、T7 职场烦恼、T8 突发故障、T9 找工作与前台转接。',
    color: '#2563EB',
    recommendedGroups: ['Topic 1', 'Topic 2', 'Topic 7', 'Topic 8', 'Topic 9'],
    quickPages: [
      { label: 'p.24 T1 拒约★', page: 24 },
      { label: 'p.34 T2 租房★', page: 34 },
      { label: 'p.86 T7 烦恼★', page: 86 },
      { label: 'p.96 T8 故障★', page: 96 },
      { label: 'p.106 T9 求职★', page: 106 },
    ],
    groupMode: 'subdirs',
  },
  {
    id: 'nihao-1',
    series: '01. 你好！日语',
    seriesCode: 'nihao',
    title: '你好！日语 1',
    subtitle: 'できる初級 · 外研社引进版',
    level: 'N5',
    tier: 'C',
    tierLabel: 'C 抽测',
    role: '第 1 周热身自检',
    phaseHint: '仅 W1 抽测 5 课',
    pages: 311,
    durationHint: '~2h 25m',
    pdfRel: '01.《你好！日语》口语教材\\你好！日语_ 1.pdf',
    audioRel: '01.《你好！日语》口语教材\\《你好！日语1》mp3',
    tip: '仅第 1 周口头速测 L1(自介)/L2(购物)/L6(邀约)/L7(请求)/L12(看病)，确认基础变形嘴熟后立刻转入第 2 册。',
    color: '#475569',
    quickPages: [
      { label: 'p.15 L1 自介', page: 15 },
      { label: 'p.205 L12 看病', page: 205 },
    ],
    groupMode: 'disc',
  },
  {
    id: 'plan-pdf',
    series: '00. 规划文档',
    seriesCode: 'plan',
    title: '10 个月蜕变规划专版',
    subtitle: 'COBOL 开发与云迁移赴日就职 · 9 页 PDF',
    level: '总纲',
    tier: 'REF',
    tierLabel: '总规划书',
    role: '全程行动蓝图',
    phaseHint: '2026.12 — 2027.09（42周）',
    pages: 9,
    durationHint: '参考文档',
    pdfRel: '日语口语10个月蜕变规划_COBOL云迁移赴日专版.pdf',
    audioRel: null,
    tip: '包含资料核查报告、三套教材断舍离、42 周路线图、6+2 步法、COBOL 30 词包、AI Prompt 与第 9 页单页可打印打卡表。',
    color: '#0F2942',
    quickPages: [
      { label: 'p.1 核查报告', page: 1 },
      { label: 'p.2 选书战略', page: 2 },
      { label: 'p.5 每日日程', page: 5 },
      { label: 'p.6 COBOL词包', page: 6 },
      { label: 'p.7 AI提示词', page: 7 },
      { label: 'p.8 应急索引', page: 8 },
      { label: 'p.9 打印打卡表', page: 9 },
    ],
    groupMode: 'none',
  },
  // Tier D (Skippable A1 / A2 Marugoto — still fully playable & readable whenever user wants!)
  {
    id: 'marugoto-a2-2-act',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 初級2 A2 かつどう',
    subtitle: '活动篇 · 国际交流基金',
    level: 'A2-2',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过 / 放空磨耳',
    phaseHint: '极疲惫时可 1.25x 放空听',
    pages: 186,
    durationHint: '~3h 05m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 初級2A2 かつどう.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A2-3',
    tip: '对 N2 读写基础偏简单，为节省 200+ 小时建议跳过；加班极疲惫时可 1.25x 放空磨耳朵。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-a2-2-comp',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 初級2 A2 りかい',
    subtitle: '理解篇 · 国际交流基金',
    level: 'A2-2',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过',
    phaseHint: '省下 200+ 小时给中高级',
    pages: 201,
    durationHint: '~3h 28m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 初级2A2 りかい.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A2-4',
    tip: '语法词汇远低于 N2 水平，建议直接跳过，专注 S/A 级核心教材。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-a2-1-act',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 初級1 A2 かつどう',
    subtitle: '活动篇 · 国际交流基金',
    level: 'A2-1',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过',
    phaseHint: '省下时间给中高级',
    pages: 184,
    durationHint: '~2h 52m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト初級1A2 かつどう.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A2-1',
    tip: '建议跳过，如需查基础生活词汇可随时打开检索。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-a2-1-comp',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 初級1 A2 りかい',
    subtitle: '理解篇 · 国际交流基金',
    level: 'A2-1',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过',
    phaseHint: '省下时间给中高级',
    pages: 203,
    durationHint: '~3h 20m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 初級１A2 りかい.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A2-2',
    tip: '建议跳过。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-a1-act',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 入門 A1 かつどう',
    subtitle: '活动篇 · 国际交流基金',
    level: 'A1',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过',
    phaseHint: '入门级别，建议跳过',
    pages: 147,
    durationHint: '~2h 20m',
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 入門A1 かつどう.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A1-1',
    tip: '入门级别，建议跳过。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
  {
    id: 'marugoto-a1-comp',
    series: '03. まるごと',
    seriesCode: 'marugoto',
    title: 'まるごと 入門 A1 りかい',
    subtitle: '理解篇 · 99页横向双页对开扫描（198面完整）',
    level: 'A1',
    tier: 'D',
    tierLabel: 'D 跳过',
    role: '战略跳过',
    phaseHint: '入门级别，建议跳过',
    pages: 99,
    durationHint: '~3h 00m',
    isDoubleSpreadScan: true,
    pdfRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\Maruゴト 入門A1 りかい.pdf',
    audioRel: '03.《まるごと》口语系列教材全9本PDF（含音频）\\A1-2',
    tip: '99 页横向双页对开扫描（共 198 面含封底，完整无缺）。入门级别建议跳过。',
    color: '#64748B',
    quickPages: [],
    groupMode: 'subdirs',
  },
];

const naturalCollator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

function parseId3Title(filePath) {
  // Fast minimal ID3v2.3 / v2.4 TIT2 extractor (reads at most 16 KB)
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(10);
    if (fs.readSync(fd, header, 0, 10, 0) < 10) return null;
    if (header.toString('ascii', 0, 3) !== 'ID3') return null;
    const major = header[3];
    if (major < 3 || major > 4) return null;
    const tagSize =
      ((header[6] & 0x7f) << 21) |
      ((header[7] & 0x7f) << 14) |
      ((header[8] & 0x7f) << 7) |
      (header[9] & 0x7f);
    const readLen = Math.min(tagSize, 16384);
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, 10);
    let pos = 0;
    while (pos + 10 < readLen) {
      const frameId = buf.toString('ascii', pos, pos + 4);
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const frameSize =
        major === 4
          ? ((buf[pos + 4] & 0x7f) << 21) | ((buf[pos + 5] & 0x7f) << 14) | ((buf[pos + 6] & 0x7f) << 7) | (buf[pos + 7] & 0x7f)
          : buf.readUInt32BE(pos + 4);
      if (frameSize <= 0 || pos + 10 + frameSize > readLen) break;
      if (frameId === 'TIT2') {
        const enc = buf[pos + 10];
        const raw = buf.subarray(pos + 11, pos + 10 + frameSize);
        let text = '';
        if (enc === 1 || enc === 2) {
          // UTF-16
          let start = 0;
          let be = enc === 2;
          if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) { start = 2; be = false; }
          else if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) { start = 2; be = true; }
          const slice = Buffer.from(raw.subarray(start));
          if (be) {
            for (let i = 0; i + 1 < slice.length; i += 2) {
              const tmp = slice[i];
              slice[i] = slice[i + 1];
              slice[i + 1] = tmp;
            }
          }
          text = slice.toString('utf16le');
        } else if (enc === 3) {
          text = raw.toString('utf8');
        } else {
          text = raw.toString('latin1');
        }
        text = text.replace(/\0/g, '').trim();
        return text || null;
      }
      pos += 10 + frameSize;
    }
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
  return null;
}

function prettifyMarugotoSubdir(name) {
  if (/^\d+$/.test(name)) return `Lesson ${name.padStart(2, '0')}`;
  const mLesson = name.match(/Lesson\s*(\d+)/i);
  if (mLesson) return `Lesson ${mLesson[1].padStart(2, '0')}`;
  const mTopic = name.match(/Topic\s*(\d+)/i);
  if (mTopic) return `Topic ${mTopic[1]}`;
  if (/Review/i.test(name)) return 'Review 复习';
  if (/Sample\s*test/i.test(name)) return '卷末样题 Sample Test';
  return name;
}

function getGroupForTrack(def, relFile) {
  const parts = relFile.split(path.sep);
  const base = parts[parts.length - 1];
  const stem = base.replace(/\.mp3$/i, '');

  if (def.groupMode === 'subdirs' && parts.length > 1) {
    return prettifyMarugotoSubdir(parts[0]);
  }
  if (def.groupMode === 'shadow1') {
    const n = parseInt(stem, 10) || 1;
    const wk = Math.min(8, Math.ceil(n / 10));
    const lo = (wk - 1) * 10 + 1;
    const hi = wk * 10;
    return `W${wk} · 音轨 ${String(lo).padStart(2, '0')}–${String(hi).padStart(2, '0')}`;
  }
  if (def.groupMode === 'shadow2') {
    const n = parseInt(stem, 10) || 1;
    if (n <= 17) return 'Section I · 功能短对话 (01–17)';
    if (n <= 22) return 'Unit 1–2 · W12 (18–22)';
    if (n <= 28) return 'Unit 3–4 · W13 (23–28)';
    if (n <= 34) return 'Unit 5–6 · W14 (29–34)';
    if (n <= 40) return 'Unit 7–8 · W15 (35–40)';
    if (n <= 46) return 'Unit 9–10 · W16 (41–46)';
    return 'Unit 11–12 · 演讲与质疑 (47–54)';
  }
  if (def.groupMode === 'dekiru3') {
    if (/^A/i.test(stem)) return 'CD-A · 第 1–10 课 (Phase 2)';
    if (/^B/i.test(stem)) return 'CD-B · 第 11–20 课 (Phase 3)';
    return '全部音轨';
  }
  if (def.groupMode === 'disc') {
    const m = base.match(/^\d+\s+([A-Z])\s+/);
    if (m) return `CD-${m[1]}`;
    return '全部音轨';
  }
  return '全部音轨';
}

function detectPart4(fileName) {
  return /(?:^|[_-])Pt4(?:[_.-]|$)/i.test(fileName) || /_4_\d/.test(fileName) && /dokkai/i.test(fileName);
}

function walkMp3s(dir, baseDir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => naturalCollator.compare(a.name, b.name));
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkMp3s(full, baseDir, out);
    } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.mp3')) {
      const stat = fs.statSync(full);
      const rel = path.relative(baseDir, full);
      out.push({ full, rel, name: ent.name, size: stat.size });
    }
  }
  return out;
}

class CatalogIndex {
  constructor(projectRoot) {
    this.projectRoot = projectRoot;
    this.coversDir = path.join(projectRoot, 'data', 'covers');
    this.textbookRoot = DEFAULT_TEXTBOOK_ROOT;
    this.books = [];
    this.booksById = new Map();
    this.tracksByBook = new Map();
    this.tracksById = new Map();
    this.lastScanMs = 0;
  }

  scan(textbookRoot) {
    const t0 = Date.now();
    this.textbookRoot = textbookRoot || DEFAULT_TEXTBOOK_ROOT;
    this.books = [];
    this.booksById.clear();
    this.tracksByBook.clear();
    this.tracksById.clear();

    let totalTracks = 0;
    let totalBytes = 0;

    for (const def of BOOK_DEFINITIONS) {
      const pdfCandidates = [def.pdfRel, ...(def.pdfFallbacks || [])].filter(Boolean);
      let pdfAbs = null;
      for (const rel of pdfCandidates) {
        const candidate = path.join(this.textbookRoot, rel);
        if (fs.existsSync(candidate)) {
          pdfAbs = candidate;
          break;
        }
      }
      if (!pdfAbs && def.pdfRel) {
        pdfAbs = path.join(this.textbookRoot, def.pdfRel);
      }
      const pdfExists = Boolean(pdfAbs && fs.existsSync(pdfAbs));
      const pdfSize = pdfExists ? fs.statSync(pdfAbs).size : 0;

      const extraPdfAbs = def.extraPdfRel ? path.join(this.textbookRoot, def.extraPdfRel) : null;
      const extraPdfExists = Boolean(extraPdfAbs && fs.existsSync(extraPdfAbs));

      const audioAbs = def.audioRel ? path.join(this.textbookRoot, def.audioRel) : null;
      const coverAbs = path.join(this.coversDir, `${def.id}.png`);
      const hasCover = fs.existsSync(coverAbs);

      const tracks = [];
      const groupSet = new Set();

      if (audioAbs && fs.existsSync(audioAbs)) {
        const files = walkMp3s(audioAbs, audioAbs);
        let seq = 1;
        for (const f of files) {
          const trackId = `${def.id}::${f.rel.replace(/\\/g, '/')}`;
          const group = getGroupForTrack(def, f.rel);
          groupSet.add(group);
          let title = f.name.replace(/\.mp3$/i, '');
          // Read ID3 TIT2 selectively for books that actually have embedded titles (dekiru-3)
          if (def.id === 'dekiru-3') {
            const id3Title = parseId3Title(f.full);
            if (id3Title && id3Title !== title) {
              title = `${title} · ${id3Title}`;
            }
          }
          const isPart4 = def.skipPart4 ? detectPart4(f.name) : false;
          const isPron = /hatuon|hatsuon|発音|accent|intonation/i.test(f.name);
          const isStrategy = /strategy|ストラテジー/i.test(f.name);
          const isRecommended = def.recommendedGroups ? def.recommendedGroups.includes(group) : !isPart4;

          const numMatch = f.name.match(/^(\d+)/);
          const trackNum = numMatch ? parseInt(numMatch[1], 10) : seq;

          // Estimate duration nicely (~192kbps for shadowing, ~128kbps for others)
          const estBitrate = def.seriesCode === 'shadowing' ? 192000 : 128000;
          const estSec = Math.max(1, Math.round((f.size * 8) / estBitrate));

          const tr = {
            id: trackId,
            bookId: def.id,
            seq,
            trackNum,
            name: f.name,
            title,
            rel: f.rel.replace(/\\/g, '/'),
            abs: f.full,
            group,
            size: f.size,
            estSec,
            isPart4,
            isPron,
            isStrategy,
            isRecommended,
          };
          tracks.push(tr);
          this.tracksById.set(trackId, tr);
          totalBytes += f.size;
          seq++;
        }
      }

      totalTracks += tracks.length;
      const book = {
        ...def,
        pdfAbs,
        pdfExists,
        pdfSize,
        extraPdfAbs: extraPdfExists ? extraPdfAbs : null,
        extraPdfExists,
        audioAbs,
        hasCover,
        coverUrl: hasCover ? `/api/covers/${def.id}.png` : null,
        trackCount: tracks.length,
        groups: Array.from(groupSet),
      };
      this.books.push(book);
      this.booksById.set(def.id, book);
      this.tracksByBook.set(def.id, tracks);
    }

    this.lastScanMs = Date.now() - t0;
    this.totalTracks = totalTracks;
    this.totalBytes = totalBytes;
    const bizImgAbs = path.join(this.textbookRoot, '商务日语教材推荐.jpg');
    this.bizRecommendImg = fs.existsSync(bizImgAbs) ? bizImgAbs : null;
    return {
      textbookRoot: this.textbookRoot,
      exists: fs.existsSync(this.textbookRoot),
      bookCount: this.books.length,
      totalTracks,
      scanMs: this.lastScanMs,
    };
  }

  publicBook(book) {
    const { pdfAbs, extraPdfAbs, audioAbs, ...rest } = book;
    return rest;
  }

  publicTrack(tr) {
    const { abs, ...rest } = tr;
    return rest;
  }

  searchTracks(query, limit = 60) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];
    const results = [];
    for (const tr of this.tracksById.values()) {
      if (
        tr.title.toLowerCase().includes(q) ||
        tr.name.toLowerCase().includes(q) ||
        tr.group.toLowerCase().includes(q)
      ) {
        const book = this.booksById.get(tr.bookId);
        results.push({
          ...this.publicTrack(tr),
          bookTitle: book ? book.title : tr.bookId,
          bookTier: book ? book.tier : '',
        });
        if (results.length >= limit) break;
      }
    }
    return results;
  }
}

module.exports = {
  DEFAULT_TEXTBOOK_ROOT,
  BOOK_DEFINITIONS,
  CatalogIndex,
};
