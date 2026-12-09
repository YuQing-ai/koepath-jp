// Exports authoritative curriculum & book catalog from server/ into web/src/data/staticData.json
// Single source of truth for offline/standalone mobile mode!
const fs = require('node:fs');
const path = require('node:path');
const plan = require('../server/planData');
const { BOOK_DEFINITIONS } = require('../server/catalog');

const outDir = path.resolve(__dirname, '../web/src/data');
fs.mkdirSync(outDir, { recursive: true });

// Strip local Windows filesystem relative paths from static client bundle? Keep pdfRel/audioRel only as display hints!
const books = BOOK_DEFINITIONS.map((b) => ({
  id: b.id,
  series: b.series,
  seriesCode: b.seriesCode,
  title: b.title,
  subtitle: b.subtitle,
  level: b.level,
  tier: b.tier,
  tierLabel: b.tierLabel,
  role: b.role,
  phaseHint: b.phaseHint,
  pages: b.pages,
  durationHint: b.durationHint,
  tip: b.tip,
  color: b.color,
  quickPages: b.quickPages || [],
  recommendedGroups: b.recommendedGroups || undefined,
  extraPdfLabel: b.extraPdfLabel || undefined,
  skipPart4: Boolean(b.skipPart4),
  isPhotoScan: Boolean(b.isPhotoScan),
  isDoubleSpreadScan: Boolean(b.isDoubleSpreadScan),
  groupMode: b.groupMode,
}));

const payload = {
  PLAN_START: plan.PLAN_START,
  PLAN_END: plan.PLAN_END,
  ONBOARDING_TARGET: plan.ONBOARDING_TARGET,
  GDRIVE_FOLDER_URL: 'https://drive.google.com/drive/folders/1UCSP5nQL-jURGqPVrbPYl47PO3pLOlY1',
  GDRIVE_PLAN_PDF_URL: 'https://drive.google.com/file/d/1IrrqWE3Kk_FOERMRJ2I9ME7XDtLbJOgj/view?usp=drivesdk',
  PHASES: plan.PHASES,
  WEEKS_42: plan.WEEKS_42,
  SHADOWING_STEPS: plan.SHADOWING_STEPS,
  LISTENING_BLIND_SPOTS: plan.LISTENING_BLIND_SPOTS,
  PITFALLS: plan.PITFALLS,
  COBOL_VOCAB: plan.COBOL_VOCAB,
  INTERVIEW_QUESTIONS: plan.INTERVIEW_QUESTIONS,
  DEFAULT_SCRIPTS: plan.DEFAULT_SCRIPTS,
  AI_PROMPTS: plan.AI_PROMPTS,
  ARRIVAL_SCENES: plan.ARRIVAL_SCENES,
  MONOLOGUE_PROMPTS: plan.MONOLOGUE_PROMPTS,
  MONTHLY_SLOTS: plan.MONTHLY_SLOTS,
  SEED_STUCK_PHRASES: plan.SEED_STUCK_PHRASES,
  BOOKS: books,
};

const outPath = path.join(outDir, 'staticData.json');
fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
console.log(`[OK] Exported staticData.json (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB, ${books.length} books, ${plan.WEEKS_42.length} weeks)`);
