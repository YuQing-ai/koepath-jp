// Complete 42-week roadmap & domain dataset derived faithfully from
// 《日语口语10个月蜕变规划_COBOL云迁移赴日专版.pdf》

const PLAN_START = '2026-12-08';
const PLAN_END = '2027-09-30';
const ONBOARDING_TARGET = '2027-10-01';

const PHASES = [
  {
    id: 1,
    code: 'Phase 1',
    name: '语音觉醒与开口破冰期',
    dateRange: '2026.12.08 — 2027.01.31',
    weeks: [1, 8],
    color: '#1E4976',
    goal: '打破“不敢出声”的心理墙；把 N5–N3 动词变形变成舌头本能；用 i-2 简单语料激活“耳→嘴”神经回路。',
    summary: 'Shadowing 初～中級（80轨，每周10轨）+ 你好1抽测→你好2（每周2课）+ A2/B1 精选5单元通勤盲听',
    kpis: [
      { id: 'p1-k1', text: '抽测 Shadowing 初～中級 任意 1 轨脱稿跟读自评 ≥ 10/12 分' },
      { id: 'p1-k2', text: '可不中断完成 1 分钟敬体自我介绍录音' },
      { id: 'p1-k3', text: '完成 2026.12 N2 出分决策（分支A / 分支B）' },
    ],
  },
  {
    id: 2,
    code: 'Phase 2',
    name: '自然语速脱敏与段落输出期',
    dateRange: '2027.02.01 — 2027.04.11',
    weeks: [9, 18],
    color: '#0F766E',
    goal: '从“短句”跃迁到“2–3 分钟成段表达（固まりで話す）”；适应母语自然语速；掌握尊敬语/谦让语基础框架；定稿 3 份 COBOL/云迁移求职核心口述稿。',
    summary: 'Shadowing 中～上級 第1轮（54轨，5–6轨/周）+ 单日 できる中級 L1–10 / 双日 まるごと中級1 T1–9（含春节缓冲）',
    kpis: [
      { id: 'p2-k1', text: '完成 まるごと 中級 1 卷末聴解 + 口頭样题（p.204–218）' },
      { id: 'p2-k2', text: '能无稿连续日语独白 2–3 分钟' },
      { id: 'p2-k3', text: 'まるごと 中級 1 常速盲听抓 75%+ 要点' },
      { id: 'p2-k4', text: '3 份核心 COBOL/云迁移面试口述稿定稿并可自然口述' },
    ],
  },
  {
    id: 3,
    code: 'Phase 3',
    name: '高阶流畅度 + COBOL/云迁移面试实战期',
    dateRange: '2027.04.12 — 2027.07.04',
    weeks: [19, 30],
    color: '#B45309',
    goal: '从“能说完”升级为“地道、抗压、有逻辑的工程师日语”；搞定高压追问下的敬语稳定输出与母音无声化/新闻级常速盲听。',
    summary: 'Shadowing 中～上級 2轮 1.1x 加速复述 + 单日 できる中級 L11–20（优先 L17/15/19/14）/ 双日 まるごと中級2 T1–9 + AI 模拟面试 2次/周',
    kpis: [
      { id: 'p3-k1', text: '独立完成 30–45 分钟全日语技术 + 人事模拟面试（含追问与敬语救场）' },
      { id: 'p3-k2', text: '完成 まるごと 中級 2 卷末样题（p.204–222）' },
      { id: 'p3-k3', text: '裸考 1 套未做过的 N2 真题听力目标 ≥ 45/60 分' },
    ],
  },
  {
    id: 4,
    code: 'Phase 4',
    name: 'COE 签证期与赴日生活/职场落地冲刺',
    dateRange: '2027.07.05 — 2027.09.30',
    weeks: [31, 42],
    color: '#4338CA',
    goal: '训练切换为 30% 教材回炉 + 70% 真实母语与日本 IT 现场模拟，实现 2027 年 10 月落地零缓冲融入。',
    summary: '首月 9 大应急场景回炉 + 真实播客/NHK/IT 云迁移视频 1.15x + 日系 SIer 首月 Role-play（仕様確認/報連相/障害対応）',
    kpis: [
      { id: 'p4-k1', text: '脱离中文思考，直接用日语说明一个 COBOL 云迁移项目的架构与风险' },
      { id: 'p4-k2', text: '赴日首月 9 大生活高频场景全部能脱稿应答' },
      { id: 'p4-k3', text: '面对真实 1.0–1.15x 常速播客与技术讲解无心理恐惧' },
    ],
  },
];

const SHADOWING_STEPS = [
  { step: 1, key: 's1', name: '盲听 × 2 遍', en: 'Listening', blindfold: true, highlight: false, targetReps: 2, desc: '绝对不看书！强迫耳朵抓主题、人际关系与情绪起伏。' },
  { step: 2, key: 's2', name: '查义与断句', en: 'Check', blindfold: false, highlight: false, targetReps: 1, desc: '看文本与中文翻译，标出生词、约音与意群停顿（用 / 划开）。' },
  { step: 3, key: 's3', name: '同步齐读 × 3 遍', en: 'Overlapping', blindfold: false, highlight: false, targetReps: 3, desc: '看着稿与音频完全同步大声朗读，贴合语速、重音与升降调。' },
  { step: 4, key: 's4', name: '无声口型 × 1 遍', en: 'Lip Shadowing', blindfold: true, highlight: false, targetReps: 1, desc: '合上书，滞后 0.3 秒只动嘴唇舌头不出声，专注听觉解析。' },
  { step: 5, key: 's5', name: '低声含糊 × 2 遍', en: 'Mumbling', blindfold: true, highlight: false, targetReps: 2, desc: '合上书，小声快速跟出声音，重点跟紧节奏、绝不中途停顿。' },
  { step: 6, key: 's6', name: '韵律+内容 × 4 遍', en: 'Prosody & Content', blindfold: true, highlight: false, targetReps: 4, desc: '先 100% 还原语调停顿；再边跟读边在脑中浮现画面意思。' },
  { step: 7, key: 's7', name: '录音 12 分自评', en: 'Record & Score', blindfold: true, highlight: true, targetReps: 1, desc: '录 1 遍脱稿跟读，从词句准确 / 发音语调 / 流畅不跳字各打 1–4 分，≥ 10 分过关。' },
  { step: 8, key: 's8', name: '30 秒复述+改写', en: 'Retell & Shift', blindfold: true, highlight: true, targetReps: 1, desc: '关掉音频，看 3–5 个关键词脱稿复述；把 3 句敬体口头改成简体（反之亦然）。' },
];

const LISTENING_BLIND_SPOTS = [
  {
    id: 'contraction',
    label: '① 口语约音/缩略',
    color: '#B91C1C',
    examples: 'ている→てる、ておく→とく、てしまう→ちゃう/じゃう、なければならない→なきゃ、という→っていう',
    fix: '在 Shadowing 休闲体与 まるごと 中級2 中标出并跟读肌肉化。',
  },
  {
    id: 'devoicing',
    label: '② 母音无声化/音调',
    color: '#B45309',
    examples: 'すき s(u)ki、です des(u)、した sh(i)ta 元音弱化消失；同形异调（箸/橋、雨/飴）听错词。',
    fix: '吃透 まるごと 中級1/2 每单元右侧 発音专栏（音调核、拍节与无声化）。',
  },
  {
    id: 'kanji_crutch',
    label: '③ 汉字依赖症',
    color: '#1E4976',
    examples: '看到「仕様」「手続き」「雰囲気」「影響」秒懂，听到纯假名读音反应慢 2 秒。',
    fix: '使用 COBOL 词卡「纯听盲测模式」，只听发音想中文与画面，切断视觉汉字拐杖。',
  },
  {
    id: 'tail_reversal',
    label: '④ 句尾结论反转',
    color: '#0F766E',
    examples: '核心否定/推量/传闻全在句尾，漏掉末尾 〜わけではない / 〜かねます / 〜ないこともない。',
    fix: '盲听时强迫记录「谁 + 动作 + 句尾态度（肯定/否定/委婉拒绝）」。',
  },
];

const PITFALLS = [
  { num: 1, title: '贪全求稳、从 A1 第 1 页啃起', body: '1 小时/天非常宝贵，在早就会的基础语法上耗 3 个月会导致面试前根本没进入中高级常速状态。' },
  { num: 2, title: '眼盯汉字朗读，从不合书', body: '看文本读得顺只是“朗读”，无法提升听力；必须在 Shadowing 第 1 步与第 4–6 步开启「盲听遮罩」纯靠耳朵跟。' },
  { num: 3, title: '只练不录音', body: '人耳通过骨传导听自己说话会自动“美颜”，只有回听录音才能抓出促音丢失、长短音不分和语调平直。' },
  { num: 4, title: '怕犯错憋着不开口', body: '日本 IT 现场核心底线是「听懂规格 + 及时报联商 + 态度诚恳礼貌」，流畅确认（〇〇という認識でよろしいでしょうか）远胜沉默 10 秒。' },
  { num: 5, title: '等到面试前一周才练技术表达', body: '把 30 个 COBOL/云迁移术语从 Phase 2 就融入睡前 3 分钟独白中，面试时才能脱口而出。' },
];

// Build exact 42-week plan table (aligned to Page 9 of PDF)
const WEEKS_42 = [
  // Phase 1 (W1-W8)
  { week: 1, phase: 1, dateRange: '12/08–12/14', startDate: '2026-12-08', endDate: '2026-12-14', shadowLabel: '初～中級 01–10 轨', shadowBookId: 'shadow-1', shadowRange: [1, 10], mainLabel: '你好1 抽测5课 + A2/B1 T1盲听', mainBookId: 'nihao-1', mainPage: 15, altBookId: 'marugoto-a2b1', altTopic: 1, altPage: 24, milestone: '★ 存 W1 初始录音', isKey: true, focus: '先读 Shadowing p.14 中文指南；口头抽测你好1 L1/L2/L6/L7/L12。' },
  { week: 2, phase: 1, dateRange: '12/15–12/21', startDate: '2026-12-15', endDate: '2026-12-21', shadowLabel: '初～中級 11–20 轨', shadowBookId: 'shadow-1', shadowRange: [11, 20], mainLabel: '你好2 L1–L2', mainBookId: 'nihao-2', mainPage: 15, altBookId: 'marugoto-a2b1', altTopic: 1, altPage: 24, milestone: '固定每日60分钟节奏', isKey: false, focus: '看图开口编对话并录音，不做书面题。' },
  { week: 3, phase: 1, dateRange: '12/22–12/28', startDate: '2026-12-22', endDate: '2026-12-28', shadowLabel: '初～中級 21–30 轨', shadowBookId: 'shadow-1', shadowRange: [21, 30], mainLabel: '你好2 L3–L4 + A2/B1 T2(租房)', mainBookId: 'nihao-2', mainPage: 43, altBookId: 'marugoto-a2b1', altTopic: 2, altPage: 34, milestone: '模仿句尾委婉表达', isKey: false, focus: 'L3 目标表达、L4 租房周边 + 通勤盲听 A2/B1 T2。' },
  { week: 4, phase: 1, dateRange: '12/29–01/04', startDate: '2026-12-29', endDate: '2027-01-04', shadowLabel: '初～中級 31–40 轨', shadowBookId: 'shadow-1', shadowRange: [31, 40], mainLabel: '你好2 L5–L6', mainBookId: 'nihao-2', mainPage: 67, altBookId: 'marugoto-a2b1', altTopic: 2, altPage: 34, milestone: '★ 1/1 月度对比录音', isKey: true, focus: 'L5 突发事件求助；1月1日重录 2 分钟自我介绍对比 W1。' },
  { week: 5, phase: 1, dateRange: '01/05–01/11', startDate: '2027-01-05', endDate: '2027-01-11', shadowLabel: '初～中級 41–50 轨', shadowBookId: 'shadow-1', shadowRange: [41, 50], mainLabel: '你好2 L7–L8 + A2/B1 T7(烦恼)', mainBookId: 'nihao-2', mainPage: 93, altBookId: 'marugoto-a2b1', altTopic: 7, altPage: 86, milestone: '正式/休闲双体对比', isKey: false, focus: '开始刻意口头练习敬体↔简体互换。' },
  { week: 6, phase: 1, dateRange: '01/12–01/18', startDate: '2027-01-12', endDate: '2027-01-18', shadowLabel: '初～中級 51–60 轨', shadowBookId: 'shadow-1', shadowRange: [51, 60], mainLabel: '你好2 L9–L10', mainBookId: 'nihao-2', mainPage: 119, altBookId: 'marugoto-a2b1', altTopic: 7, altPage: 86, milestone: 'L9 打工职场重点复述', isKey: false, focus: '重点复述 L9 职场请假/交接/沟通场景。' },
  { week: 7, phase: 1, dateRange: '01/19–01/25', startDate: '2027-01-19', endDate: '2027-01-25', shadowLabel: '初～中級 61–70 轨', shadowBookId: 'shadow-1', shadowRange: [61, 70], mainLabel: '你好2 L11–L13 + A2/B1 T8(故障)', mainBookId: 'nihao-2', mainPage: 151, altBookId: 'marugoto-a2b1', altTopic: 8, altPage: 96, milestone: '★ 关注 N2 成绩公布', isKey: true, focus: 'L12 看病买药 + A2/B1 T8 突发故障；准备 JLPT 决策。' },
  { week: 8, phase: 1, dateRange: '01/26–02/01', startDate: '2027-01-26', endDate: '2027-02-01', shadowLabel: '初～中級 71–80 轨', shadowBookId: 'shadow-1', shadowRange: [71, 80], mainLabel: '你好2 L14–L15 + A2/B1 T9(求职)', mainBookId: 'nihao-2', mainPage: 195, altBookId: 'marugoto-a2b1', altTopic: 9, altPage: 106, milestone: 'Phase 1验收 + JLPT决策', isKey: true, gate: 1, focus: '初～中級80轨完结！完成 Phase 1 三项验收并在驾驶舱锁定 JLPT 分支。' },

  // Phase 2 (W9-W18)
  { week: 9, phase: 2, dateRange: '02/02–02/08', startDate: '2027-02-02', endDate: '2027-02-08', shadowLabel: '中～上級 01–04（春节）', shadowBookId: 'shadow-2', shadowRange: [1, 4], mainLabel: 'できる中級 L1（过年保底15m/天）', mainBookId: 'dekiru-3', mainPage: 15, altBookId: 'marugoto-b1-1', altTopic: 1, altPage: 15, milestone: '★ 2/1 月度录音 / 春节缓冲', isKey: true, focus: '2/6 春节当周不焦虑，每天保底 15 分钟跟读不断电即可。' },
  { week: 10, phase: 2, dateRange: '02/09–02/15', startDate: '2027-02-09', endDate: '2027-02-15', shadowLabel: '中～上級 05–10（Sec I）', shadowBookId: 'shadow-2', shadowRange: [5, 10], mainLabel: 'できる中級 L2 ＋ まるごと中級1 T1', mainBookId: 'dekiru-3', mainPage: 27, altBookId: 'marugoto-b1-1', altTopic: 1, altPage: 41, milestone: 'T1 尊敬语 + 疑问语调', isKey: false, focus: '单双日交替开启；まるごと跳过 PART4 读解基础题。' },
  { week: 11, phase: 2, dateRange: '02/16–02/22', startDate: '2027-02-16', endDate: '2027-02-22', shadowLabel: '中～上級 11–17（Sec I完）', shadowBookId: 'shadow-2', shadowRange: [11, 17], mainLabel: 'できる中級 L3 ＋ まるごと中級1 T2', mainBookId: 'dekiru-3', mainPage: 39, altBookId: 'marugoto-b1-1', altTopic: 2, altPage: 55, milestone: '17个功能短对话全掌握', isKey: false, focus: '插话、反问、表示听不懂、赞成反对 — 面试救场必备！' },
  { week: 12, phase: 2, dateRange: '02/23–03/01', startDate: '2027-02-23', endDate: '2027-03-01', shadowLabel: '中～上級 18–22（U1–2）', shadowBookId: 'shadow-2', shadowRange: [18, 22], mainLabel: 'できる中級 L4 ＋ まるごと中級1 T3', mainBookId: 'dekiru-3', mainPage: 51, altBookId: 'marugoto-b1-1', altTopic: 3, altPage: 75, milestone: '★ 3/1 录音 / L4 社区', isKey: true, focus: 'L4 租房与公共设施窗口交涉；注意 Shadowing 正式/休闲双体。' },
  { week: 13, phase: 2, dateRange: '03/02–03/08', startDate: '2027-03-02', endDate: '2027-03-08', shadowLabel: '中～上級 23–28（U3–4）', shadowBookId: 'shadow-2', shadowRange: [23, 28], mainLabel: 'できる中級 L5 ＋ まるごと中級1 T4', mainBookId: 'dekiru-3', mainPage: 63, altBookId: 'marugoto-b1-1', altTopic: 4, altPage: 95, milestone: 'T4 谦让语 + 动词音调', isKey: false, focus: 'L5 緊急事態 + T4 谦让语与预约/条件变更。' },
  { week: 14, phase: 2, dateRange: '03/09–03/15', startDate: '2027-03-09', endDate: '2027-03-15', shadowLabel: '中～上級 29–34（U5–6）', shadowBookId: 'shadow-2', shadowRange: [29, 34], mainLabel: 'できる中級 L6 ＋ まるごと中級1 T5', mainBookId: 'dekiru-3', mainPage: 75, altBookId: 'marugoto-b1-1', altTopic: 5, altPage: 115, milestone: 'T5 拍节 + 换词策略', isKey: false, focus: '遇到不会说的词练习用简单日语换词解释（ストラテジー）。' },
  { week: 15, phase: 2, dateRange: '03/16–03/22', startDate: '2027-03-16', endDate: '2027-03-22', shadowLabel: '中～上級 35–40（U7–8）', shadowBookId: 'shadow-2', shadowRange: [35, 40], mainLabel: 'できる中級 L7 ＋ まるごと中級1 T6', mainBookId: 'dekiru-3', mainPage: 88, altBookId: 'marugoto-b1-1', altTopic: 6, altPage: 135, milestone: '★ 稿① COBOL自己紹介', isKey: true, focus: '周末 30 分钟在「职场实战中心」定稿并录熟稿① COBOL自己紹介。' },
  { week: 16, phase: 2, dateRange: '03/23–03/29', startDate: '2027-03-23', endDate: '2027-03-29', shadowLabel: '中～上級 41–46（U9–10）', shadowBookId: 'shadow-2', shadowRange: [41, 46], mainLabel: 'できる中級 L8 ＋ まるごと中級1 T7', mainBookId: 'dekiru-3', mainPage: 101, altBookId: 'marugoto-b1-1', altTopic: 7, altPage: 155, milestone: '★ 稿② 云迁移 自己PR', isKey: true, focus: '周末用 STAR 法定稿稿② 云迁移/老旧系统解析 自己PR。' },
  { week: 17, phase: 2, dateRange: '03/30–04/05', startDate: '2027-03-30', endDate: '2027-04-05', shadowLabel: '中～上級 47–54（U11–12）', shadowBookId: 'shadow-2', shadowRange: [47, 54], mainLabel: 'できる中級 L9 ＋ まるごと中級1 T8–9', mainBookId: 'dekiru-3', mainPage: 115, altBookId: 'marugoto-b1-1', altTopic: 8, altPage: 175, milestone: '★ 4/1 录音 / 稿③ 动机', isKey: true, focus: '攻克 Unit 12 演讲质疑；定稿稿③ 赴日就职动机。' },
  { week: 18, phase: 2, dateRange: '04/06–04/12', startDate: '2027-04-06', endDate: '2027-04-12', shadowLabel: '中～上級 第1轮总串刷', shadowBookId: 'shadow-2', shadowRange: [1, 54], mainLabel: 'できる中級 L10 ＋ 中級1 卷末样题', mainBookId: 'dekiru-3', mainPage: 129, altBookId: 'marugoto-b1-1', altTopic: 10, altPage: 204, milestone: 'Phase 2验收 + 首轮AI面', isKey: true, gate: 2, focus: '完成 中級1 卷末聴解/口頭样题（p.204–218）+ 首次 AI 模拟面试！' },

  // Phase 3 (W19-W30)
  { week: 19, phase: 3, dateRange: '04/13–04/19', startDate: '2027-04-13', endDate: '2027-04-19', shadowLabel: '中～上級 2轮加速 01–05', shadowBookId: 'shadow-2', shadowRange: [1, 5], speedTarget: 1.1, mainLabel: 'できる中級 L17(就职) ＋ 中級2 T1', mainBookId: 'dekiru-3', mainPage: 223, altBookId: 'marugoto-b1-2', altTopic: 1, altPage: 23, milestone: '导入 COBOL 30 术语表', isKey: true, focus: '优先提前学 L17《働くということ》；每日 10 个 COBOL 术语纯听盲测。' },
  { week: 20, phase: 3, dateRange: '04/20–04/26', startDate: '2027-04-20', endDate: '2027-04-26', shadowLabel: '中～上級 2轮加速 06–10', shadowBookId: 'shadow-2', shadowRange: [6, 10], speedTarget: 1.1, mainLabel: 'できる中級 L15(信息) ＋ 中級2 T2', mainBookId: 'dekiru-3', mainPage: 197, altBookId: 'marugoto-b1-2', altTopic: 2, altPage: 51, milestone: 'AI 模拟面试（2次/周）', isKey: false, focus: 'L15《情報社会》是 IT 面试高价值语料；开启 1.1x 倍速盲跟。' },
  { week: 21, phase: 3, dateRange: '04/27–05/03', startDate: '2027-04-27', endDate: '2027-05-03', shadowLabel: '中～上級 2轮加速 11–15', shadowBookId: 'shadow-2', shadowRange: [11, 15], speedTarget: 1.1, mainLabel: 'できる中級 L19(科学) ＋ 中級2 T3', mainBookId: 'dekiru-3', mainPage: 249, altBookId: 'marugoto-b1-2', altTopic: 3, altPage: 77, milestone: '★ 5/1 录音 / 母音无声化', isKey: true, focus: 'L19《科学の力》+ 中級2 T3（健康/看病）。' },
  { week: 22, phase: 3, dateRange: '05/04–05/10', startDate: '2027-05-04', endDate: '2027-05-10', shadowLabel: '中～上級 2轮加速 16–20', shadowBookId: 'shadow-2', shadowRange: [16, 20], speedTarget: 1.1, mainLabel: 'できる中級 L14(文化) ＋ 中級2 T4', mainBookId: 'dekiru-3', mainPage: 183, altBookId: 'marugoto-b1-2', altTopic: 4, altPage: 101, milestone: 'AI 模拟：报联商/障害', isKey: false, focus: '用模板 2 演练「夜间批处理出力差分与延迟汇报」。' },
  { week: 23, phase: 3, dateRange: '05/11–05/17', startDate: '2027-05-11', endDate: '2027-05-17', shadowLabel: '中～上級 2轮加速 21–25', shadowBookId: 'shadow-2', shadowRange: [21, 25], speedTarget: 1.1, mainLabel: 'できる中級 L11 ＋ 中級2 T5(新闻)', mainBookId: 'dekiru-3', mainPage: 143, altBookId: 'marugoto-b1-2', altTopic: 5, altPage: 123, milestone: '新闻常速盲听脱敏', isKey: false, focus: '结合 T5 专练句尾结论捕捉与新闻语速。' },
  { week: 24, phase: 3, dateRange: '05/18–05/24', startDate: '2027-05-18', endDate: '2027-05-24', shadowLabel: '中～上級 2轮加速 26–30', shadowBookId: 'shadow-2', shadowRange: [26, 30], speedTarget: 1.1, mainLabel: 'できる中級 L12(健康) ＋ 中級2 T6', mainBookId: 'dekiru-3', mainPage: 157, altBookId: 'marugoto-b1-2', altTopic: 6, altPage: 143, milestone: '面试深挖追问抗压', isKey: false, focus: '针对「具体的には？なぜそう判断しましたか？」连环追问录音复盘。' },
  { week: 25, phase: 3, dateRange: '05/25–05/31', startDate: '2027-05-25', endDate: '2027-05-31', shadowLabel: '中～上級 2轮加速 31–35', shadowBookId: 'shadow-2', shadowRange: [31, 35], speedTarget: 1.1, mainLabel: 'できる中級 L13 ＋ 中級2 T7', mainBookId: 'dekiru-3', mainPage: 170, altBookId: 'marugoto-b1-2', altTopic: 7, altPage: 163, milestone: '★ 6/1 月度录音对比', isKey: true, focus: '对比半年前 Day 1 录音，直观感受流畅度跃升！' },
  { week: 26, phase: 3, dateRange: '06/01–06/07', startDate: '2027-06-01', endDate: '2027-06-07', shadowLabel: '中～上級 2轮加速 36–40', shadowBookId: 'shadow-2', shadowRange: [36, 40], speedTarget: 1.1, mainLabel: 'できる中級 L16 ＋ 中級2 T8', mainBookId: 'dekiru-3', mainPage: 210, altBookId: 'marugoto-b1-2', altTopic: 8, altPage: 181, milestone: '1.1x 跟读 + 60秒复述', isKey: false, focus: '每轨跟完立刻看 3–5 个关键词脱稿复述 60 秒。' },
  { week: 27, phase: 3, dateRange: '06/08–06/14', startDate: '2027-06-08', endDate: '2027-06-14', shadowLabel: '中～上級 2轮加速 41–45', shadowBookId: 'shadow-2', shadowRange: [41, 45], speedTarget: 1.1, mainLabel: 'できる中級 L18 ＋ 中級2 T9', mainBookId: 'dekiru-3', mainPage: 236, altBookId: 'marugoto-b1-2', altTopic: 9, altPage: 193, milestone: '商务教材弹性插槽位', isKey: false, focus: '若已入手《中级商务实战日语》，可在此替换部分双日槽位。' },
  { week: 28, phase: 3, dateRange: '06/15–06/21', startDate: '2027-06-15', endDate: '2027-06-21', shadowLabel: '中～上級 2轮加速 46–50', shadowBookId: 'shadow-2', shadowRange: [46, 50], speedTarget: 1.1, mainLabel: 'できる中級 L20（全书完结！）', mainBookId: 'dekiru-3', mainPage: 262, altBookId: 'marugoto-b1-2', altTopic: 9, altPage: 193, milestone: '40分钟完整全日语面', isKey: true, focus: 'できる日本語 中級 20 课全书通关！做 1 次完整 40 分钟模拟面试。' },
  { week: 29, phase: 3, dateRange: '06/22–06/28', startDate: '2027-06-22', endDate: '2027-06-28', shadowLabel: '中～上級 51–54（U12精磨）', shadowBookId: 'shadow-2', shadowRange: [51, 54], speedTarget: 1.1, mainLabel: 'まるごと 中級2 卷末样题 + 复盘', mainBookId: 'marugoto-b1-2', mainPage: 204, altBookId: 'shadow-2', altTopic: 12, altPage: 138, milestone: 'N2 真题听力裸考测分', isKey: true, focus: '精磨 Unit 12 プレゼン & 質疑応答；裸考 1 套 N2 听力测分。' },
  { week: 30, phase: 3, dateRange: '06/29–07/05', startDate: '2027-06-29', endDate: '2027-07-05', shadowLabel: '全书难点抽检', shadowBookId: 'shadow-2', shadowRange: [47, 54], speedTarget: 1.1, mainLabel: '高危面试题集中重写与脱稿演练', mainBookId: 'shadow-2', mainPage: 138, altBookId: 'dekiru-3', altTopic: 17, altPage: 223, milestone: 'Phase 3验收(7月JLPT)', isKey: true, gate: 3, focus: '串刷所有标红打结音轨；完成 Phase 3 终极验收。' },

  // Phase 4 (W31-W42 — expanded individually so every single week is trackable!)
  { week: 31, phase: 4, dateRange: '07/06–07/12', startDate: '2027-07-06', endDate: '2027-07-12', shadowLabel: '真实播客/访谈精跟（1.1x）', shadowBookId: 'shadow-2', shadowRange: [1, 17], speedTarget: 1.15, mainLabel: '首月应急包①：机场入境与突发故障', mainBookId: 'marugoto-a2b1', mainPage: 96, altBookId: 'dekiru-3', altTopic: 5, altPage: 63, milestone: '真实IT技术视频启动', isKey: false, focus: '30% 教材回炉（A2/B1 T8 + できる L5）+ 70% YUYU/AWS 日语频道。' },
  { week: 32, phase: 4, dateRange: '07/13–07/19', startDate: '2027-07-13', endDate: '2027-07-19', shadowLabel: '真实播客/访谈精跟（1.1x）', shadowBookId: 'shadow-2', shadowRange: [18, 30], speedTarget: 1.15, mainLabel: '首月应急包①：租房看房与搬家社区', mainBookId: 'marugoto-a2b1', mainPage: 34, altBookId: 'dekiru-3', altTopic: 4, altPage: 51, milestone: '看房条件脱稿彩排', isKey: false, focus: '回炉 A2/B1 T2 + 你好2 L4/L11 + できる L4。' },
  { week: 33, phase: 4, dateRange: '07/20–07/26', startDate: '2027-07-20', endDate: '2027-07-26', shadowLabel: '真实播客 1.15x 脱敏', shadowBookId: 'marugoto-b1-1', shadowRange: [1, 10], speedTarget: 1.15, mainLabel: '首月应急包②：区役所/银行窗口交涉', mainBookId: 'marugoto-b1-1', mainPage: 95, altBookId: 'dekiru-3', altTopic: 4, altPage: 51, milestone: '窗口谦让语实战', isKey: false, focus: '回炉 中級1 T4 谦让语与条件变更 + 住民票/マイナンバー/口座開設模拟。' },
  { week: 34, phase: 4, dateRange: '07/27–08/02', startDate: '2027-07-27', endDate: '2027-08-02', shadowLabel: '真实播客 1.15x 脱敏', shadowBookId: 'marugoto-b1-2', shadowRange: [1, 10], speedTarget: 1.15, mainLabel: '首月应急包②：看病买药与身体说明', mainBookId: 'marugoto-b1-2', mainPage: 77, altBookId: 'dekiru-3', altTopic: 12, altPage: 157, milestone: '★ 8/1 录音 / 症状描述', isKey: true, focus: '回炉 中級2 T3 + できる L12，演练医院初诊与药局沟通。' },
  { week: 35, phase: 4, dateRange: '08/03–08/09', startDate: '2027-08-03', endDate: '2027-08-09', shadowLabel: 'IT/云迁移视频精跟（1m/周）', shadowBookId: 'shadow-2', shadowRange: [47, 54], speedTarget: 1.15, mainLabel: '职场首月①：入职寒暄与自我破冰', mainBookId: 'marugoto-b1-1', mainPage: 41, altBookId: 'dekiru-3', altTopic: 1, altPage: 15, milestone: '全员朝会自介演练', isKey: false, focus: '练习 30 秒 / 1 分钟 / 3 分钟三档入职朝会自我介绍。' },
  { week: 36, phase: 4, dateRange: '08/10–08/16', startDate: '2027-08-10', endDate: '2027-08-16', shadowLabel: 'IT/云迁移视频精跟（1m/周）', shadowBookId: 'shadow-2', shadowRange: [1, 17], speedTarget: 1.15, mainLabel: '职场首月①：仕様確認（复述需求）', mainBookId: 'shadow-2', mainPage: 22, altBookId: 'dekiru-3', altTopic: 17, altPage: 223, milestone: 'AI 模拟规格复述确认', isKey: false, focus: '条件反射说出「〇〇という認識で相違ないでしょうか」。' },
  { week: 37, phase: 4, dateRange: '08/17–08/23', startDate: '2027-08-17', endDate: '2027-08-23', shadowLabel: 'NHK 新闻 + 职场播客', shadowBookId: 'shadow-2', shadowRange: [31, 46], speedTarget: 1.15, mainLabel: '职场首月②：報連相 + 遅延リカバリー', mainBookId: 'shadow-2', mainPage: 138, altBookId: 'marugoto-b1-2', altTopic: 5, altPage: 123, milestone: '结论先行模板肌肉化', isKey: false, focus: '结论→原因→影响范围→对策案，每日 AI 角色扮演 15 分钟。' },
  { week: 38, phase: 4, dateRange: '08/24–08/30', startDate: '2027-08-24', endDate: '2027-08-30', shadowLabel: 'NHK 新闻 + 职场播客', shadowBookId: 'shadow-2', shadowRange: [47, 54], speedTarget: 1.15, mainLabel: '职场首月②：障害差分対応 + 代码评审', mainBookId: 'shadow-2', mainPage: 138, altBookId: 'dekiru-3', altTopic: 15, altPage: 197, milestone: '卡壳句本第一轮清零', isKey: true, focus: '逐条清空「卡壳句本」所有未掌握条目，区分事实与推测。' },
  { week: 39, phase: 4, dateRange: '08/31–09/06', startDate: '2027-08-31', endDate: '2027-09-06', shadowLabel: '自由泛听 1.15–1.2x', shadowBookId: 'shadow-2', shadowRange: [18, 36], speedTarget: 1.2, mainLabel: '职场首月③：午休文化杂谈（拉面/便当）', mainBookId: 'shadow-2', mainPage: 56, altBookId: 'marugoto-b1-1', altTopic: 2, altPage: 55, milestone: '★ 9/1 对比 W1 录音！', isKey: true, focus: '打开录音墙，把 2027-09 录音与 2026-12-08 Day 1 对比！' },
  { week: 40, phase: 4, dateRange: '09/07–09/13', startDate: '2027-09-07', endDate: '2027-09-13', shadowLabel: '自由泛听 1.15–1.2x', shadowBookId: 'shadow-2', shadowRange: [37, 46], speedTarget: 1.2, mainLabel: '职场首月③：歓迎会/饮酒会破冰', mainBookId: 'shadow-2', mainPage: 100, altBookId: 'marugoto-b1-2', altTopic: 1, altPage: 23, milestone: '委婉拒酒与礼仪杂谈', isKey: false, focus: '结合 A2/B1 T1 + Shadowing 休闲体演练同事聚餐。' },
  { week: 41, phase: 4, dateRange: '09/14–09/20', startDate: '2027-09-14', endDate: '2027-09-20', shadowLabel: '行前轻松保状态', shadowBookId: 'shadow-2', shadowRange: [47, 54], speedTarget: 1.15, mainLabel: '赴日全流程总彩排（机场→区役所→公司）', mainBookId: 'marugoto-a2b1', mainPage: 96, altBookId: 'marugoto-b1-1', altTopic: 9, altPage: 185, milestone: '高频应急句打包离线', isKey: false, focus: '用手机 App 缓存离线应急音频包，准备登机听。' },
  { week: 42, phase: 4, dateRange: '09/21–09/30', startDate: '2027-09-21', endDate: '2027-09-30', shadowLabel: '行前轻松保状态（终极验收）', shadowBookId: 'shadow-2', shadowRange: [51, 54], speedTarget: 1.15, mainLabel: '高频句终极复习 + 最终对比录音', mainBookId: 'plan-pdf', mainPage: 8, altBookId: 'shadow-2', altTopic: 12, altPage: 138, milestone: '🎉 2027.10 赴日入职！', isKey: true, gate: 4, focus: '保持轻松口腔热身，完成 42 周终极验收，迎接日本新生活！' },
];

// 30 COBOL & Cloud Migration IT Vocabulary Flashcards (Section 7.1 expanded to 30 distinct terms)
const COBOL_VOCAB = [
  { id: 'v01', jp: 'メインフレーム', kana: 'めいんふれーむ', zh: '大型主机', cat: 'COBOL/主机', pitch: 'メ[インフレ]ーム', example: 'メインフレーム上の業務システムを長年保守してきました。', exampleZh: '我长年负责维护大型主机上的业务系统。' },
  { id: 'v02', jp: '汎用機', kana: 'はんようき', zh: '通用大型机', cat: 'COBOL/主机', pitch: 'は[んよう]き', example: '汎用機上のCOBOL資産をクラウドへ移行しました。', exampleZh: '将通用大型机上的 COBOL 资产迁移到了云端。' },
  { id: 'v03', jp: 'レガシーシステム', kana: 'れがしーしすてむ', zh: '遗留老旧系统', cat: 'COBOL/主机', pitch: 'レ[ガシーシ]ステム', example: 'レガシーシステムのブラックボックス化が課題でした。', exampleZh: '遗留系统的黑盒化曾是主要课题。' },
  { id: 'v04', jp: 'モダナイゼーション', kana: 'もだないぜーしょん', zh: '系统现代化改造', cat: '云迁移', pitch: 'モ[ダナイゼ]ーション', example: '段階的なモダナイゼーションを提案しました。', exampleZh: '我提出了分阶段的系统现代化改造方案。' },
  { id: 'v05', jp: 'マイグレーション / 移行', kana: 'まいぐれーしょん / いこう', zh: '迁移', cat: '云迁移', pitch: 'マ[イグレ]ーション', example: 'クラウド移行の基本設計から結合テストまで担当しました。', exampleZh: '我负责了云迁移从概要设计到集成测试的全过程。' },
  { id: 'v06', jp: 'リホスト', kana: 'りほすと', zh: '原样上云 (Lift & Shift)', cat: '云迁移', pitch: 'リ[ホ]スト', example: 'まずリホストで移行し、その後リファクタリングを行いました。', exampleZh: '先通过原样上云完成迁移，之后再进行重构。' },
  { id: 'v07', jp: 'リプラットフォーム', kana: 'りぷらっとふぉーむ', zh: '平台替换上云', cat: '云迁移', pitch: 'リ[プラットフォ]ーム', example: 'DB部分のみマネージドサービスへリプラットフォームしました。', exampleZh: '仅将数据库部分平台替换为云托管服务。' },
  { id: 'v08', jp: 'リファクタリング', kana: 'りふぁくたりんぐ', zh: '代码重构', cat: '云迁移', pitch: 'リ[ファ]クタリング', example: '保守性を高めるため、共通モジュールのリファクタリングを実施しました。', exampleZh: '为提高可维护性，对公共模块实施了重构。' },
  { id: 'v09', jp: '現行踏襲', kana: 'げんこうとうしゅう', zh: '沿袭现行规格', cat: '开发工程', pitch: 'げ[んこうと]うしゅう', example: '業務ロジックは原則として現行踏襲の方針です。', exampleZh: '业务逻辑原则上采取沿袭现行规格的方针。' },
  { id: 'v10', jp: 'バッチ処理', kana: 'ばっちしょり', zh: '批处理', cat: 'COBOL/主机', pitch: 'バ[ッチしょ]り', example: '夜間バッチ処理の実行時間が短縮できるか検証しています。', exampleZh: '正在验证夜间批处理的执行时间能否缩短。' },
  { id: 'v11', jp: 'JCL（ジョブ制御言語）', kana: 'じぇいしーえる', zh: '作业控制语言', cat: 'COBOL/主机', pitch: 'ジェ[イシーエ]ル', example: '既存のJCLをシェルスクリプトへ書き換えました。', exampleZh: '将现有的 JCL 改写为了 Shell 脚本。' },
  { id: 'v12', jp: '仕様書', kana: 'しようしょ', zh: '规格说明书', cat: '开发工程', pitch: 'し[ようしょ]', example: '仕様書が古いため、ソースコードから現行仕様を解析しました。', exampleZh: '由于规格书陈旧，我直接从源码解析了现行规格。' },
  { id: 'v13', jp: '要件定義', kana: 'ようけんていぎ', zh: '需求定义', cat: '开发工程', pitch: 'よ[うけんて]いぎ', example: '顧客との要件定義の場で、移行範囲を明確にしました。', exampleZh: '在与客户的需求定义会议上明确了迁移范围。' },
  { id: 'v14', jp: '基本設計', kana: 'きほんせっけい', zh: '概要设计 (BD)', cat: '开发工程', pitch: 'き[ほんせ]っけい', example: '基本設計書のレビューと修正対応を担当していました。', exampleZh: '负责概要设计书的评审与修改对应。' },
  { id: 'v15', jp: '詳細設計', kana: 'しょうさいせっけい', zh: '详细设计 (DD)', cat: '开发工程', pitch: 'しょ[うさいせ]っけい', example: '詳細設計の段階でエッジケースの抜け漏れを発見しました。', exampleZh: '在详细设计阶段发现了边界条件的遗漏。' },
  { id: 'v16', jp: '単体テスト', kana: 'たんたいてすと', zh: '单元测试 (UT)', cat: '测试/上线', pitch: 'た[んたいテ]スト', example: '単体テストの仕様書作成とエビデンス取得が完了しました。', exampleZh: '单元测试规格书编写和截图证据收集已完成。' },
  { id: 'v17', jp: '結合テスト', kana: 'けつごうてすと', zh: '集成测试 (IT)', cat: '测试/上线', pitch: 'け[つごうテ]スト', example: '結合テストで現行機との出力結果の差分を洗い出しました。', exampleZh: '在集成测试中排查出了与现行机输出结果的差异。' },
  { id: 'v18', jp: '総合テスト', kana: 'そうごうてすと', zh: '系统测试 (ST)', cat: '测试/上线', pitch: 'そ[うごうテ]スト', example: '総合テストでは本番相当のデータ量で負荷検証を行いました。', exampleZh: '在系统测试中使用生产级数据量进行了负载验证。' },
  { id: 'v19', jp: '出力差分', kana: 'しゅつりょくさぶん', zh: '输出差异', cat: '测试/上线', pitch: 'しゅ[つりょくさ]ぶん', example: '文字コードの違いにより、帳票に出力差分が発生しました。', exampleZh: '因字符编码差异，报表出现了输出差分。' },
  { id: 'v20', jp: '移行リハーサル', kana: 'いこうりはーさる', zh: '迁移演练', cat: '测试/上线', pitch: 'い[こうリハ]ーサル', example: '本番切替前に2回の移行リハーサルを予定しています。', exampleZh: '计划在正式切换前进行两次迁移演练。' },
  { id: 'v21', jp: '切り戻し', kana: 'きりもどし', zh: '回滚 (Rollback)', cat: '测试/上线', pitch: 'き[りもど]し', example: '万が一障害が起きた場合の切り戻し手順を確認しておきます。', exampleZh: '我会提前确认万一发生故障时的回滚步骤。' },
  { id: 'v22', jp: '影響範囲', kana: 'えいきょうはんい', zh: '影响范围', cat: '報連相/障害', pitch: 'え[いきょうは]んい', example: '修正による他システムへの影響範囲を調査しております。', exampleZh: '正在调查此次修改对其他系统的影响范围。' },
  { id: 'v23', jp: '障害対応', kana: 'しょうがいたいおう', zh: '故障处理', cat: '報連相/障害', pitch: 'しょ[うがいた]いおう', example: '原因を特定し、影響範囲を調査した上で改めてご報告いたします。', exampleZh: '查明原因并调查影响范围后，我会再次向您汇报。' },
  { id: 'v24', jp: '非機能要件', kana: 'ひきのうようけん', zh: '非功能需求', cat: '云迁移', pitch: 'ひ[きのうよ]うけん', example: '性能やセキュリティなど非機能要件を満たす構成を検討しました。', exampleZh: '探讨了满足性能与安全等非功能需求的架构方案。' },
  { id: 'v25', jp: '可用性 / 冗長化', kana: 'かようせい / じょうちょうか', zh: '可用性 / 冗余高可用', cat: '云迁移', pitch: 'か[ようせい]', example: 'マルチAZ構成でシステムの可用性を高めました。', exampleZh: '通过多可用区架构提高了系统的可用性。' },
  { id: 'v26', jp: '報連相', kana: 'ほうれんそう', zh: '报告・联络・商谈', cat: '報連相/障害', pitch: 'ほ[うれんそ]う', example: '課題が発生した際は、早めに報連相するよう心がけています。', exampleZh: '出现问题时，我一直注意尽早进行报联商。' },
  { id: 'v27', jp: '認識合わせ', kana: 'にんしきあわせ', zh: '对齐认知/确认一致', cat: '報連相/障害', pitch: 'に[んしきあ]わせ', example: '念のため、仕様について認識合わせをさせていただけますでしょうか。', exampleZh: '为了保险起见，可以就规格和您对齐一下理解吗？' },
  { id: 'v28', jp: '相違ないでしょうか', kana: 'そういないでしょうか', zh: '是否无出入/一致', cat: '報連相/障害', pitch: 'そ[ういな]いでしょうか', example: 'こちらの方針という認識で相違ないでしょうか。', exampleZh: '按这个方针理解没有出入对吗？' },
  { id: 'v29', jp: '遅延 / リカバリー計画', kana: 'ちえん / りかばりーけいかく', zh: '延期 / 补救计划', cat: '報連相/障害', pitch: 'ち[えん]', example: '作業に半日ほど遅延が発生する見込みのため、ご相談があります。', exampleZh: '预计作业会产生约半天延迟，想和您商量对策。' },
  { id: 'v30', jp: '文字コード（EBCDIC→UTF-8）', kana: 'もじこーど', zh: '字符编码转换', cat: 'COBOL/主机', pitch: 'も[じコ]ード', example: 'EBCDICからUTF-8への変換で全角外字の扱いに注意しました。', exampleZh: '在 EBCDIC 转 UTF-8 时特别注意了全角生僻字的处理。' },
];

// 25 High-Frequency COBOL & Cloud Migration Interview Questions
const INTERVIEW_QUESTIONS = [
  { id: 'q01', cat: '人事/动机', jp: 'まずは簡単に自己紹介をお願いします。', zh: '请先简单做个自我介绍（1–2分钟）。', tip: '名前 → 経験年数・専門（COBOL/クラウド移行）→ 強み → 応募意欲。' },
  { id: 'q02', cat: '人事/动机', jp: 'なぜ日本で働きたいと思ったのですか？', zh: '为什么想来日本工作？', tip: '结合日本 IT「2025年の崖」现代化改造需求与自身长期职业规划。' },
  { id: 'q03', cat: '人事/动机', jp: 'なぜ弊社を志望されたのですか？', zh: '为什么应聘我们公司？', tip: '结合对方的金融/制造/SIer 业务领域与云迁移技术方向。' },
  { id: 'q04', cat: '人事/动机', jp: 'あなたの強みと弱みを教えてください。', zh: '请说说你的优点和缺点。', tip: '优点举 COBOL 解析/耐心/報連相实例；缺点附带改善措施。' },
  { id: 'q05', cat: '人事/动机', jp: '入社後3年〜5年のキャリアプランを教えてください。', zh: '入职后 3–5 年的职业规划是什么？', tip: '先成为主力开发 → 熟悉日本业务与上流设计 → 担任桥梁/架构师。' },
  { id: 'q06', cat: 'COBOL/主机', jp: 'これまで担当したCOBOLシステムの規模や業務内容を教えてください。', zh: '请介绍你负责过的 COBOL 系统规模与业务内容。', tip: '说明行业（银行/保险/零售）、团队人数、担当工程（BD/DD/PG/UT/IT）。' },
  { id: 'q07', cat: 'COBOL/主机', jp: '仕様書が古い、または存在しないレガシーコードをどう解析しますか？', zh: '规格书陈旧甚至缺失的老旧代码怎么解析？', tip: 'JCL→COPY句→呼び出し関係→入出力データ→有識者ヒアリング的顺序。' },
  { id: 'q08', cat: 'COBOL/主机', jp: '夜間バッチ処理の性能改善に取り組んだ経験はありますか？', zh: '有做过夜间批处理性能优化的经验吗？', tip: 'I/O 削减、並列実行、SQL/索引优化、ボトルネック測定。' },
  { id: 'q09', cat: 'COBOL/主机', jp: 'COBOLからオープン系・Java等への変換で注意すべき点は何ですか？', zh: 'COBOL 转开放系/Java 时要注意什么？', tip: '数値精度（COMP-3/パック10進）、文字コード（EBCDIC）、日付・丸め処理。' },
  { id: 'q10', cat: 'COBOL/主机', jp: 'EBCDICからUTF-8への文字コード移行で苦労したことはありますか？', zh: '字符编码转换中遇到过哪些难点？', tip: '外字・半角カナ・シフトコード（SO/SI）・バイト長ズレ。' },
  { id: 'q11', cat: '云迁移/架构', jp: 'リホスト・リプラットフォーム・リライトの違いと選定基準は？', zh: 'Rehost / Replatform / Rewrite 的区别与选型标准？', tip: 'コスト・期間・リスク・将来的な保守性のバランスで判断。' },
  { id: 'q12', cat: '云迁移/架构', jp: 'クラウド移行プロジェクトで一番大変だった課題と解決策は？', zh: '云迁移项目中遇到最棘手的问题和解决方法？（STAR法）', tip: '状況(S)→課題(T)→行動(A)→結果(R)，用数字收尾。' },
  { id: 'q13', cat: '云迁移/架构', jp: '現行踏襲と業務改善（モダナイゼーション）をどうバランス取りますか？', zh: '如何平衡沿袭现行规格与现代化改造？', tip: '先用フェーズ1稳定移行降低风险，フェーズ2再逐步优化。' },
  { id: 'q14', cat: '云迁移/架构', jp: '移行テストで新旧システムの出力差分が出た場合、どう切り分けますか？', zh: '迁移测试中出现新旧系统输出差分时如何定位？', tip: '入力データ一致確認→中間ファイル比較→仕様バグか移行不具合かを切り分け。' },
  { id: 'q15', cat: '云迁移/架构', jp: '本番切替と切り戻し（ロールバック）計画で重視することは？', zh: '正式切换与回滚计划中最重视什么？', tip: 'Go/No-Go 判断基準・タイムライン・データ整合性・リハーサル実施。' },
  { id: 'q16', cat: '云迁移/架构', jp: '非機能要件（可用性・性能・セキュリティ）で意識した点は？', zh: '非功能需求方面你重点考虑了哪些点？', tip: 'マルチAZ冗長化、暗号化、権限最小化、監視・ログ設計。' },
  { id: 'q17', cat: '報連相/障害', jp: '作業が遅れそうな時、どのタイミングでどう報告しますか？', zh: '任务可能延期时，在什么时机、怎么汇报？', tip: '发现征兆立刻报告：結論→原因→影響範囲→リカバリー案（2択）。' },
  { id: 'q18', cat: '報連相/障害', jp: '日本語の仕様指示が聞き取れなかった場合、どう対応しますか？', zh: '没听清日语规格指示时怎么办？', tip: '礼貌复述确认「〇〇という認識で相違ないでしょうか」+ チャットで議事メモ共有。' },
  { id: 'q19', cat: '報連相/障害', jp: 'チーム内で技術的な意見が対立した経験はありますか？', zh: '团队内出现技术意见分歧时怎么处理的？', tip: '尊重对方观点 → 検証データ・リスク比較表で客観的に合意形成。' },
  { id: 'q20', cat: '報連相/障害', jp: '本番障害を経験したことはありますか？どう対応しましたか？', zh: '经历过生产故障吗？如何应对？', tip: '暫定対応（影響最小化）→ 恒久対策 → 再発防止策の標準化。' },
  { id: 'q21', cat: '報連相/障害', jp: 'オフショアや多国籍チームとの協業で心がけていることは？', zh: '在离岸/跨国团队协作中你注重什么？', tip: '曖昧な表現を避け、図やテストケース例で認識のズレを防ぐ。' },
  { id: 'q22', cat: '人事/动机', jp: '日本語はどのように勉強してきましたか？', zh: '你是怎么自学日语的？', tip: '用 1 年冲 N2 + 每天 1 小时 Shadowing 42 周打卡展示超强自驱力！' },
  { id: 'q23', cat: '逆質問', jp: '【逆質問①】配属予定の移行プロジェクトのフェーズと技術スタックは？', zh: '反向提问：预计分配项目的当前阶段与技术栈？', tip: '「現在どの工程（要件定義・設計・移行テスト等）が中心でしょうか？」' },
  { id: 'q24', cat: '逆質問', jp: '【逆質問②】入社までに特に強化しておくべき技術や業務知識は？', zh: '反向提问：入职前建议重点加强哪些技术或业务知识？', tip: '展示积极学习态度，同时顺带套出团队痛点。' },
  { id: 'q25', cat: '逆質問', jp: '【逆質問③】チーム内のコミュニケーションや報連相の文化は？', zh: '反向提问：团队内日常沟通与报联商节奏是怎样的？', tip: '「朝会やレビューの頻度など、チームの進め方を教えていただけますか？」' },
];

const DEFAULT_SCRIPTS = [
  {
    key: 'self_intro',
    title: '① COBOL 自己紹介（1–1.5 分钟）',
    targetSec: 90,
    content: `はじめまして、〇〇と申します。本日は貴重なお時間をいただき、誠にありがとうございます。

私はこれまで約〇年間、エンタープライズ向けのシステム開発に従事しており、主にCOBOLを用いた基幹システムの保守・改修、およびクラウド移行（マイグレーション）案件を担当してまいりました。

前職では、仕様書が古くなったレガシーシステムのソースコード解析から、基本設計、結合テストでの出力差分検証まで一貫して携わりました。

日本語は独学で学び、2026年12月にN2を受験いたしました。現在は毎日1時間のシャドーイングと会話練習を継続しており、現場での正確な仕様確認と早めの報連相を徹底できるよう準備を進めております。

2027年10月の入社を目指し、これまでのCOBOLとクラウド移行の経験を活かして、貴社のモダナイゼーション事業に貢献したいと考えております。本日はどうぞよろしくお願いいたします。`,
  },
  {
    key: 'self_pr',
    title: '② クラウド移行 自己PR（STAR 法 · 2 分钟）',
    targetSec: 120,
    content: `私の強みは、「仕様が不明確なレガシー資産を粘り強く解析し、関係者との認識合わせを通じて確実に移行を完遂する力」です。

【状況・課題】以前の夜間バッチ処理のクラウド移行プロジェクトでは、長年の改修により仕様書と現行ソースコードに食い違いがあり、結合テストで複数の出力差分が発生しました。

【行動】まずJCLとCOPY句の依存関係を一覧化し、差分を「文字コード変換由来」「数値丸め処理」「データ不備」の3つに分類しました。その上で、推測と確認済み事実を明確に分けてリーダーへ早めに報連相し、検証エビデンスを添えて修正方針の認識合わせを行いました。

【結果】その結果、約〇件の差分を納期内にすべて解消し、本番切替後の重大障害ゼロを達成することができました。

貴社のプロジェクトでも、この解析力と丁寧な報連相を活かして、品質の高い移行に貢献してまいります。`,
  },
  {
    key: 'motivation',
    title: '③ 日本就職・志望動機（1.5 分钟）',
    targetSec: 90,
    content: `日本で働きたい理由は大きく2点あります。

1点目は、日本企業における「2025年の崖」に代表される大規模なレガシーモダナイゼーションの現場で、自身のCOBOLとクラウド移行の専門性を最大限に活かしたいと考えたからです。日本のSIerは品質管理や移行リハーサル、切り戻し設計など非常に緻密であり、エンジニアとして一段上のスキルを磨ける環境に魅力を感じております。

2点目は、日本のチーム開発文化や長期的なキャリア形成の姿勢に共感しているからです。

その中でも貴社は〇〇分野での豊富な移行実績をお持ちであり、上流工程からクラウド最適化まで幅広く挑戦できる点に強く惹かれました。まずは即戦力として確実な開発と報連相で信頼を積み重ね、将来的には設計・リーダー業務にも貢献していきたいと考えております。`,
  },
];

const AI_PROMPTS = [
  {
    id: 'prompt-life',
    badge: 'Phase 1–4 通用',
    color: '#4338CA',
    title: '🎙️ 模板 1：《できる日本語》生活场景角色扮演',
    sceneLabel: '当前演练场景',
    scenes: [
      { label: '公寓漏水联系管理公司', role: '管理会社の担当者', text: 'アパートの水道が故障して、管理会社に電話する' },
      { label: '区役所办理住民票/预约变更', role: '区役所の窓口担当者', text: '区役所で転入届と住民票の手続きをし、予約時間を変更する' },
      { label: '诊所看病说明症状', role: 'クリニックの医師', text: '昨日から熱とのどの痛みがあり、病院で症状を説明する' },
      { label: '不动产中介看房提条件', role: '不動産会社の担当者', text: '駅徒歩10分以内・ネット無料などの条件を伝えて部屋を探す' },
      { label: '委婉拒绝同事聚餐邀约', role: '職場の先輩', text: '金曜日の飲み会に誘われたが、用事があるため丁寧に断る' },
      { label: '机场行李延迟求助', role: '航空会社のスタッフ', text: '到着空港で預け荷物が出てこず、状況を伝えて配送手続きをする' },
    ],
    template: `あなたは日本語ネイティブの会話パートナーです。今から『できる日本語』の場面でロールプレイをしましょう。
【場面】：{{SCENE}}
【あなたの役割】：{{ROLE}}（自然なスピード・丁寧語）
【私の役割】：入居者／利用者（現在N2レベル、会話練習中）
【ルール】：
1. 1回の返答は2〜4文にして、会話を自然に続けてください。
2. 私が言い間違えても会話中は止めず、返答の最後に「【フィードバック】」として①より自然な言い換え（最大2つ）②敬語・助詞の修正点を簡潔に教えてください。
では、あなたから始めてください。`,
  },
  {
    id: 'prompt-sier',
    badge: 'COBOL / 云迁移专属',
    color: '#0F766E',
    title: '💼 模板 2：日系 SIer 职场「報連相 & 仕様確認」模拟',
    sceneLabel: 'IT 现场事件',
    scenes: [
      { label: '夜间批处理差分 & 性能延迟', role: 'プロジェクトリーダー', text: '夜間バッチ処理の移行結合テストで、現行機との出力結果の差分と処理遅延を発見し、リーダーに報連相して方針を確認する' },
      { label: '规格书与老旧源码不一致', role: 'プロジェクトリーダー', text: 'COBOLの既存ソースコードを解析したところ、古い仕様書とロジックが食い違っている箇所を見つけ、現行踏襲すべきか相談する' },
      { label: '迁移演练异常 & 回滚判断', role: '移行責任者（PM）', text: '移行リハーサル中に文字コード変換エラーが想定以上に発生したため、切り戻し（ロールバック）判断を含めて報告・相談する' },
      { label: '任务预计延期半天（补救案）', role: 'プロジェクトリーダー', text: '単体テストのエビデンス整理で想定外の不具合が見つかり、作業が半日遅延する見込みのためリカバリー計画を提案する' },
      { label: '需求对齐（仕様確認复述）', role: '上流SE・設計担当', text: '基本設計書の修正指示を口頭で受けた後、認識のズレがないか復唱して確認する' },
    ],
    template: `あなたは日本のSIerで「大型機COBOLシステムのクラウド移行プロジェクト」を率いる日本人{{ROLE}}です。私は2027年10月入社予定の開発メンバーです。
今日の場面は「{{SCENE}}」です。
日本の実際のIT現場で使われる自然な丁寧語・社内敬語で返答してください。各ターンの最後に、①結論先行のわかりやすさ ②クッション言葉・敬語の改善点 ③現場でよく使う言い換えを1〜2点フィードバックしてください。
では、私が話しかけるのを待つのではなく、軽く声をかけて始めてください。`,
  },
  {
    id: 'prompt-interview',
    badge: 'Phase 2 后期 — Phase 3',
    color: '#B45309',
    title: '🎯 模板 3：日企 COBOL & 云迁移「技术 + 人事模拟面试官」',
    sceneLabel: '面试轮次',
    scenes: [
      { label: '全 8 问综合模拟（技术+人事）', role: '面接官', text: '自己紹介、これまでのCOBOL/クラウド移行経験、仕様書が不十分なレガシーコード解析の工夫、チーム開発で意見が対立した経験、日本で働きたい理由、入社後のキャリアプラン、逆質問' },
      { label: '一次技术面（COBOL/AWS深挖）', role: '技術マネージャー（面接官）', text: 'COBOLバッチ性能改善、EBCDIC→UTF-8文字コード変換、リホスト/リプラットフォーム選定、結合テスト差分解析、切り戻し計画' },
      { label: '最终人事/社长面（动机与文化）', role: '人事部長・役員（面接官）', text: '日本就職の長期ビジョン、志望動機、日本語学習への取り組み、報連相で大切にしていること、カルチャーショックへの対応、逆質問' },
    ],
    template: `あなたは日本IT企業（レガシーマイグレーション・クラウド移行事業）の{{ROLE}}です。私は2027年10月入社を目指して応募している中国人エンジニア（COBOL開発・クラウド移行志望）です。
今から全8問（1回1問ずつ）の日本語模擬面接を行ってください。
【質問範囲】：{{SCENE}}。私の回答に対して必ず1回以上「具体的には？」「なぜそう判断したのですか？」と深掘りしてください。
【フィードバック】：各回答後に①面接官としての自然なリアクションと次の質問 ②「【採点と添削】」敬語・論理性・自然さ（各5点満点）と、より好印象な言い換え例を提示してください。では入室後の挨拶からお願いします。`,
  },
];

// 9 First-month Japan Arrival Emergency Scenarios with exact PDF jump links!
const ARRIVAL_SCENES = [
  {
    id: 'a1',
    title: '机场 / 入境 / 突发故障与求助',
    icon: 'plane',
    phrase: 'すみません、預けた荷物が出てこないのですが、どこで確認できますか？',
    refs: [
      { label: 'まるごと A2/B1 T8 (p.96)', bookId: 'marugoto-a2b1', page: 96, groupHint: 'Topic8' },
      { label: '你好！日语 2 L5 (p.67)', bookId: 'nihao-2', page: 67 },
      { label: 'できる中級 L5 緊急事態 (p.63)', bookId: 'dekiru-3', page: 63 },
    ],
  },
  {
    id: 'a2',
    title: '租房 / 看房条件 / 搬家与社区',
    icon: 'home',
    phrase: '駅から歩いて10分以内で、インターネット無料の部屋を探しています。',
    refs: [
      { label: 'まるごと A2/B1 T2 (p.34)', bookId: 'marugoto-a2b1', page: 34, groupHint: 'Topic2' },
      { label: '你好！日语 2 L4 (p.55)', bookId: 'nihao-2', page: 55 },
      { label: '你好！日语 2 L11 (p.151)', bookId: 'nihao-2', page: 151 },
      { label: 'できる中級 L4 (p.51)', bookId: 'dekiru-3', page: 51 },
    ],
  },
  {
    id: 'a3',
    title: '看病 / 买药 / 身体状况说明',
    icon: 'heart',
    phrase: '昨日の夜から熱があって、のどが痛いんです。薬のアレルギーはありません。',
    refs: [
      { label: '你好！日语 1 L12 (p.205)', bookId: 'nihao-1', page: 205 },
      { label: '你好！日语 2 L12 (p.163)', bookId: 'nihao-2', page: 163 },
      { label: 'できる中級 L12 (p.157)', bookId: 'dekiru-3', page: 157 },
      { label: 'まるごと 中級2 T3 (p.77)', bookId: 'marugoto-b1-2', page: 77, groupHint: 'Topic3' },
    ],
  },
  {
    id: 'a4',
    title: '区役所 / 窗口办理与预约变更',
    icon: 'building',
    phrase: '転入届の手続きをお願いしたいのですが、必要な書類はこれで足りますか？',
    refs: [
      { label: 'まるごと 中級1 T4 谦让语 (p.95)', bookId: 'marugoto-b1-1', page: 95, groupHint: 'Topic4' },
      { label: 'できる中級 L4 窗口交涉 (p.51)', bookId: 'dekiru-3', page: 51 },
    ],
  },
  {
    id: 'a5',
    title: '入职自我介绍 / 初次破冰',
    icon: 'users',
    phrase: '本日からお世話になります〇〇と申します。どうぞよろしくお願いいたします。',
    refs: [
      { label: '你好！日语 2 L1 (p.15)', bookId: 'nihao-2', page: 15 },
      { label: 'できる中級 L1 新たな出会い (p.15)', bookId: 'dekiru-3', page: 15 },
      { label: 'まるごと 中級1 T1 尊敬语 (p.41)', bookId: 'marugoto-b1-1', page: 41, groupHint: 'Topic1' },
    ],
  },
  {
    id: 'a6',
    title: '面试求职 / 前台转接 / 工作观',
    icon: 'briefcase',
    phrase: '14時にお約束しております〇〇と申します。ご担当の△△様をお願いできますか。',
    refs: [
      { label: 'まるごと A2/B1 T9 (p.106)', bookId: 'marugoto-a2b1', page: 106, groupHint: 'Topic9' },
      { label: '你好！日语 2 L3 (p.43)', bookId: 'nihao-2', page: 43 },
      { label: '你好！日语 2 L9 (p.119)', bookId: 'nihao-2', page: 119 },
      { label: 'できる中級 L17 働くということ (p.223)', bookId: 'dekiru-3', page: 223 },
    ],
  },
  {
    id: 'a7',
    title: '委婉拒绝 / 烦恼咨询 / 表达意见',
    icon: 'message',
    phrase: 'せっかくのお誘いなんですが、あいにくその日は先約がありまして…。',
    refs: [
      { label: 'まるごと A2/B1 T1 (p.24)', bookId: 'marugoto-a2b1', page: 24, groupHint: 'Topic1' },
      { label: 'まるごと A2/B1 T7 (p.86)', bookId: 'marugoto-a2b1', page: 86, groupHint: 'Topic7' },
      { label: 'できる中級 L8 (p.101)', bookId: 'dekiru-3', page: 101 },
      { label: 'Shadowing 中～上級 Sec I (p.22)', bookId: 'shadow-2', page: 22 },
    ],
  },
  {
    id: 'a8',
    title: '同事午休 / 饮酒会文化杂谈',
    icon: 'coffee',
    phrase: 'この近くにおすすめのランチのお店はありますか？ラーメンが大好きなんです。',
    refs: [
      { label: 'Shadowing 中～上級 U1–11 (p.56)', bookId: 'shadow-2', page: 56 },
      { label: 'まるごと 中級1 饮食/文化 (p.55)', bookId: 'marugoto-b1-1', page: 55, groupHint: 'Topic2' },
      { label: 'まるごと 中級2 话题交流 (p.23)', bookId: 'marugoto-b1-2', page: 23, groupHint: 'Topic1' },
    ],
  },
  {
    id: 'a9',
    title: '项目发表 / 会议质疑应答',
    icon: 'presentation',
    phrase: 'ご質問ありがとうございます。その点につきましては、現行踏襲の方針で検討しております。',
    refs: [
      { label: 'Shadowing 初～中級 U23 (p.141)', bookId: 'shadow-1', page: 141 },
      { label: 'Shadowing 中～上級 U12 (p.138)', bookId: 'shadow-2', page: 138 },
    ],
  },
];

const MONOLOGUE_PROMPTS = [
  '今日一番印象に残った出来事と、その時の気持ち（1〜2分）',
  '1分間の丁寧な自己紹介（名前・出身・ITの仕事・趣味）',
  '今住んでいる街の良いところと、日本で行ってみたい場所',
  '最近ハマっている食べ物や休日の過ごし方',
  '昨日食べたものを詳しく説明して、おすすめしてみる',
  '日本語を勉強していて難しいと感じる点と、今日の小さな発見',
  '今担当している（または過去の）COBOL開発の仕事内容を簡単に説明',
  '仕様書が古い時、自分がどうやってコードを調べるか（3ステップ）',
  '作業が遅れそうな時の「報連相」を結論先行で30秒シミュレーション',
  'クラウド移行でなぜテストと出力差分の確認が大切なのか',
  '日本で最初の一ヶ月にやりたいことトップ3（生活＆仕事）',
  'アパートのエアコンが壊れた設定で、管理会社へ伝える内容整理',
  '「現行踏襲」と「モダナイゼーション」について自分の意見',
  '本番障害やバグを見つけた時の冷静な初期報告（事実と推測を分ける）',
  'なぜ2027年10月に日本就職を目指しているのか（志望動機ミニ版）',
  '面接官からの「具体的には？」に答える 60 秒エピソード',
];

const MONTHLY_SLOTS = [
  { key: '2026-12', label: '2026年12月（Day 1 初始基准）', hint: '建议 2026-12-08 录下第一版 1–2 分钟无稿自我介绍，留作蜕变基准！' },
  { key: '2027-01', label: '2027年01月（1个月对比）', hint: 'Phase 1 中段：感受开口恐惧下降与基础敬体流畅度。' },
  { key: '2027-02', label: '2027年02月（2个月对比）', hint: 'Phase 1 完成进入 Phase 2：80轨初级跟读后的语调变化。' },
  { key: '2027-03', label: '2027年03月（3个月对比）', hint: '尝试加入简单 IT / COBOL 工作经历描述。' },
  { key: '2027-04', label: '2027年04月（4个月对比）', hint: 'Phase 2 验收：完整脱稿说 2 分钟 COBOL 自己紹介！' },
  { key: '2027-05', label: '2027年05月（5个月对比）', hint: 'Phase 3 黄金面试期：加入云迁移 自己PR 亮点。' },
  { key: '2027-06', label: '2027年06月（6个月对比）', hint: '半年大对比！强烈建议回听 2026-12 初始录音。' },
  { key: '2027-07', label: '2027年07月（7个月对比）', hint: 'Phase 3 收官：敬语自然度与追问抗压测试。' },
  { key: '2027-08', label: '2027年08月（8个月对比）', hint: 'Phase 4 职场模式：模拟日本新公司全员朝会自我介绍。' },
  { key: '2027-09', label: '2027年09月（赴日前终极版）', hint: '出发前 10 个月终极对比，见证哑巴日语彻底蜕变！' },
];

const SEED_STUCK_PHRASES = [
  {
    jp: '〇〇という認識で相違ないでしょうか。',
    kana: '〇〇という にんしきで そういないでしょうか',
    zh: '请问按“〇〇”这样理解没有出入吧？',
    better_jp: '念のため確認ですが、〇〇という認識でよろしいでしょうか。',
    category: 'keigo',
    source: 'COBOL 职场仕様確認铁律',
    note: '口头接收日方规格指示后必用的复述确认句。',
  },
  {
    jp: '進めておきます → 進めときます',
    kana: 'すすめときます',
    zh: '我先提前推进着（ておく→とく 约音）',
    better_jp: '正式场合说「進めておきます」，听懂同事口语「進めとくね」。',
    category: 'contraction',
    source: '听力断层 ① 口语约音',
    note: 'N2 读写强者常见盲区：ている→てる、てしまう→ちゃう。',
  },
  {
    jp: '今すぐお答えしかねます。',
    kana: 'いますぐ おこたえしかねます',
    zh: '现在暂时不便/难以立即答复。',
    better_jp: '確認の上、本日中に改めてご回答いたします。',
    category: 'tail_reversal',
    source: '听力断层 ④ 句尾结论反转',
    note: '「〜かねます」是委婉否定，千万别只听前半句！',
  },
  {
    jp: '少々お待ちいただけますでしょうか。',
    kana: 'しょうしょう おまちいただけますでしょうか',
    zh: '能请您稍等片刻吗？（面试/会议救场缓冲词）',
    better_jp: 'うまく言えないんですが、要するに〇〇ということです。',
    category: 'keigo',
    source: 'AI 对练铁律 #3 救场句',
    note: '大脑卡壳时绝不沉默 10 秒，立刻用缓冲词争取思考时间。',
  },
];

function parseDateLocal(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateUTC(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDays(aStr, bStr) {
  return Math.round((parseDateLocal(bStr) - parseDateLocal(aStr)) / 86400000);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getDailyPlan(dateStr, opts = {}) {
  const modePref = opts.mode || 'auto'; // auto | normal | busy | sunday
  const jlptBranch = opts.jlptBranch || 'undecided'; // undecided | branch_a | branch_b
  const dt = parseDateLocal(dateStr);
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const dowNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const offset = diffDays(PLAN_START, dateStr);
  const daysUntilOnboarding = diffDays(dateStr, ONBOARDING_TARGET);

  const rawWeek = Math.floor(offset / 7) + 1;
  const weekNum = Math.max(1, Math.min(42, rawWeek));
  const dayInWeek = ((offset % 7) + 7) % 7; // 0..6 starting Tuesday (12/08)
  const wk = WEEKS_42[weekNum - 1];
  const phase = PHASES[wk.phase - 1];

  const isSunday = dow === 0;
  const isSaturday = dow === 6;
  const isDay1 = dateStr === PLAN_START;
  const dayOfMonth = dt.getUTCDate();
  const isMonthlyFirst = dayOfMonth === 1 && dateStr >= '2027-01-01' && dateStr <= '2027-09-30';
  const isN2DecisionWindow = dateStr >= '2027-01-18' && dateStr <= '2027-02-05';
  const isSpringFestival = weekNum === 9;
  const isAfterPlan = dateStr > PLAN_END;
  const isBeforePlan = dateStr < PLAN_START;

  const effectiveMode =
    modePref === 'busy'
      ? 'busy'
      : modePref === 'sunday' || (modePref === 'auto' && isSunday)
        ? 'sunday'
        : 'normal';

  // Compute exact Shadowing tracks for today
  const [sStart, sEnd] = wk.shadowRange || [1, 2];
  const totalWeekTracks = Math.max(1, sEnd - sStart + 1);
  let todayShadowTracks = [];
  if (wk.phase === 1) {
    // 10 tracks/week -> 2/day Mon-Fri (or offset 0..4), catch-up/review on Sat
    const slot = dow === 0 ? 5 : dow === 6 ? 5 : dow - 1; // Mon=0..Fri=4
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
      todayShadowTracks = [1, 18, 29, 41, 51]; // representative review sample
    } else if (dow === 0) {
      for (let t = sStart; t <= sEnd; t++) todayShadowTracks.push(t);
    } else {
      const idx = Math.min(totalWeekTracks - 1, (dow === 6 ? 5 : dow - 1));
      const tNum = Math.min(sEnd, sStart + idx);
      todayShadowTracks = [tNum];
    }
  } else {
    // Phase 4: survival review track
    const tNum = sStart + (Math.abs(offset) % totalWeekTracks);
    todayShadowTracks = [tNum];
  }

  const monologueIdx = ((offset % MONOLOGUE_PROMPTS.length) + MONOLOGUE_PROMPTS.length) % MONOLOGUE_PROMPTS.length;
  const monologueTopic = MONOLOGUE_PROMPTS[monologueIdx];

  const isOddDay = dow === 1 || dow === 3 || dow === 5; // Mon/Wed/Fri = dekiru; Tue/Thu/Sat = marugoto

  let tasks = [];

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
        title: `主线教材只听 2 段音频并口头复述大意`,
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
    // Standard 60-min workday/Saturday
    const trackNames = todayShadowTracks.length <= 3
      ? todayShadowTracks.map((n) => `${pad2(n)}.mp3`).join('、')
      : `${pad2(todayShadowTracks[0])}–${pad2(todayShadowTracks[todayShadowTracks.length - 1])}.mp3（本周串刷）`;

    const mainTask = (() => {
      if (wk.phase === 1) {
        return {
          id: 'std-main',
          slot: '② 主线任务',
          minutes: 25,
          title: `${wk.mainLabel}`,
          detail: '看图开口编对话并录音，不做书面练习；通勤时可盲听 まるごと A2/B1 精选 5 单元。',
          action: { type: 'studio', bookId: isSaturday ? wk.altBookId : wk.mainBookId, page: isSaturday ? wk.altPage : wk.mainPage },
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
          action: { type: 'studio', bookId: wk.altBookId, page: wk.altPage, groupHint: wk.altTopic ? `Topic${wk.altTopic}` : undefined },
        };
      }
      return {
        id: 'std-main',
        slot: '② 落地实战',
        minutes: 25,
        title: `${wk.mainLabel}`,
        detail: '30% 教材应急包回炉 + 70% 真实日语播客/NHK/AWS 技术视频（1.15x 泛听 + 每周精跟 1 分钟）。',
        action: { type: 'studio', bookId: wk.mainBookId, page: wk.mainPage },
      };
    })();

    tasks = [
      {
        id: 'std-shadow',
        slot: '① 语音引擎',
        minutes: wk.phase === 3 ? 20 : wk.phase === 4 ? 15 : 25,
        title: wk.phase === 4
          ? `真实语速热身 / ${wk.shadowLabel}`
          : `Shadowing ${wk.phase === 1 ? '初～中級' : '中～上級'}：${trackNames}${wk.speedTarget ? `（${wk.speedTarget}x）` : ''}`,
        detail: wk.phase === 3
          ? '第 2 轮深化：原速盲跟 → 1.1x 倍速盲跟 → 看 3–5 个关键词 60 秒脱稿复述。'
          : '严格走完「6+2 步法」；第 4–6 步开启「盲听遮罩」，最后录音 12 分自评（≥10分过关）。',
        action: {
          type: 'studio',
          bookId: wk.shadowBookId,
          trackNum: todayShadowTracks[0],
          page: wk.shadowBookId === 'shadow-1' ? 14 : 22,
          speed: wk.speedTarget || 1.0,
        },
      },
      mainTask,
      {
        id: 'std-mono',
        slot: wk.phase >= 3 ? '③ 独白/职场' : '③ 脱稿独白',
        minutes: wk.phase === 4 ? 20 : 10,
        title: wk.phase === 4 ? '日系 SIer 职场首月 AI Role-play' : '睡前脱稿录音 ひとりごと（2–3 分钟）',
        detail: wk.phase === 4
          ? '用模板 2 演练 仕様確認 / 報連相 / 障害対応，或清空 2 条卡壳句。'
          : `今日主题：${monologueTopic}（回听抓出 2 个卡顿句收入卡壳句本）。`,
        action: wk.phase === 4 ? { type: 'cobol', tab: 'prompts' } : { type: 'vault', tab: 'timeline' },
      },
    ];
  }

  // Optional JLPT Branch B extra Saturday block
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

  const totalMinutes = tasks.reduce((sum, t) => sum + t.minutes, 0);

  const alerts = [];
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
    isBeforePlan,
    isAfterPlan,
    daysUntilOnboarding,
    totalMinutes,
    todayShadowTracks,
    monologueTopic,
    tasks,
    alerts,
    commuteTip: wk.phase === 1
      ? '通勤 15m 外挂：盲听昨天精练过的 Shadowing 音轨，或 まるごと A2/B1 精选 5 单元（T1/T2/T7/T8/T9）。'
      : '通勤 15m 外挂：手机离线缓存昨天精练的 Shadowing 与 まるごと 音频，1.0–1.15x 闭眼磨耳。',
  };
}

module.exports = {
  PLAN_START,
  PLAN_END,
  ONBOARDING_TARGET,
  PHASES,
  WEEKS_42,
  SHADOWING_STEPS,
  LISTENING_BLIND_SPOTS,
  PITFALLS,
  COBOL_VOCAB,
  INTERVIEW_QUESTIONS,
  DEFAULT_SCRIPTS,
  AI_PROMPTS,
  ARRIVAL_SCENES,
  MONOLOGUE_PROMPTS,
  MONTHLY_SLOTS,
  SEED_STUCK_PHRASES,
  getDailyPlan,
  formatDateUTC,
};
