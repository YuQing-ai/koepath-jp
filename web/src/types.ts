export type NavTab = 'dashboard' | 'library' | 'studio' | 'plan' | 'cobol' | 'vault' | 'settings';

export interface QuickPage {
  label: string;
  page: number;
}

export interface BookItem {
  id: string;
  series: string;
  seriesCode: 'plan' | 'nihao' | 'shadowing' | 'marugoto';
  title: string;
  subtitle: string;
  level: string;
  tier: 'S' | 'A' | 'B' | 'C' | 'D' | 'REF';
  tierLabel: string;
  role: string;
  phaseHint: string;
  pages: number;
  durationHint: string;
  tip: string;
  color: string;
  quickPages: QuickPage[];
  recommendedGroups?: string[];
  extraPdfLabel?: string;
  extraPdfExists?: boolean;
  skipPart4?: boolean;
  isPhotoScan?: boolean;
  isDoubleSpreadScan?: boolean;
  pdfExists: boolean;
  pdfSize: number;
  hasCover: boolean;
  coverUrl: string | null;
  trackCount: number;
  groups: string[];
  lastPage: number;
  lastTrackId: string | null;
  lastUpdated?: string | null;
  masteredCount?: number;
  practicingCount?: number;
  flaggedCount?: number;
  totalPlays?: number;
  localPdfSaved?: boolean;
  localTrackCount?: number;
  localAudioBytes?: number;
}

export interface TrackProgress {
  status: 'todo' | 'practicing' | 'mastered';
  flagged: boolean;
  playCount: number;
  steps: Record<string, boolean>;
  scoreAccuracy: number;
  scorePronunciation: number;
  scoreFluency: number;
  scoreTotal: number;
  linkedPage: number | null;
  loopA: number | null;
  loopB: number | null;
  note: string;
}

export interface TrackItem {
  id: string;
  bookId: string;
  seq: number;
  trackNum: number;
  name: string;
  title: string;
  rel: string;
  group: string;
  size: number;
  estSec: number;
  isPart4: boolean;
  isPron: boolean;
  isStrategy: boolean;
  isRecommended: boolean;
  progress?: TrackProgress | null;
  bookTitle?: string;
  bookTier?: string;
}

export interface PdfBookmark {
  id: number;
  book_id: string;
  page: number;
  label: string;
  track_id: string | null;
}

export interface ShadowingStep {
  step: number;
  key: string;
  name: string;
  en: string;
  blindfold: boolean;
  highlight: boolean;
  targetReps: number;
  desc: string;
}

export interface StudioTarget {
  bookId: string;
  page?: number;
  trackId?: string;
  trackNum?: number;
  groupHint?: string;
  speed?: number;
  extraPdf?: boolean;
  autoPlay?: boolean;
}

export interface DailyAction {
  type: 'studio' | 'cobol' | 'plan' | 'vault';
  bookId?: string;
  page?: number;
  trackNum?: number;
  groupHint?: string;
  speed?: number;
  tab?: string;
  week?: number;
  slotKey?: string;
}

export interface DailyTask {
  id: string;
  slot: string;
  minutes: number;
  title: string;
  detail: string;
  action: DailyAction;
}

export interface PhaseInfo {
  id: number;
  code: string;
  name: string;
  dateRange: string;
  weeks: [number, number];
  color: string;
  goal: string;
  summary: string;
  kpis: { id: string; text: string; completed?: boolean }[];
}

export interface WeekInfo {
  week: number;
  phase: number;
  dateRange: string;
  startDate: string;
  endDate: string;
  shadowLabel: string;
  shadowBookId: string;
  shadowRange: [number, number];
  speedTarget?: number;
  mainLabel: string;
  mainBookId: string;
  mainPage: number;
  altBookId?: string;
  altTopic?: number;
  altPage?: number;
  milestone: string;
  isKey: boolean;
  gate?: number;
  focus: string;
  completed?: boolean;
  note?: string;
}

export interface SettingsData {
  textbookRoot: string;
  reminderEnabled: boolean;
  reminderTime: string;
  sundayReminderTime: string;
  monthlyReminderEnabled: boolean;
  chimeEnabled: boolean;
  jlptBranch: 'undecided' | 'branch_a' | 'branch_b';
  theme: 'light' | 'dark';
  defaultSpeed: number;
  geminiApiKey: string;
  hasGeminiKey?: boolean;
  geminiModel: string;
  dailyGoalMinutes: number;
  port: number;
}

export interface RecordingItem {
  id: string;
  kind: 'track' | 'monologue' | 'monthly';
  title: string;
  book_id: string | null;
  track_id: string | null;
  month_key: string | null;
  date: string;
  filename: string;
  mime_type: string;
  duration_sec: number;
  size_bytes: number;
  score_total: number | null;
  note: string;
  created_at: string;
  url: string;
}

export interface StuckPhrase {
  id: number;
  jp: string;
  kana: string;
  zh: string;
  better_jp: string;
  category: string;
  source: string;
  book_id: string | null;
  track_id: string | null;
  page: number | null;
  mastered: boolean;
  note: string;
  created_at: string;
}

export interface VocabItem {
  id: string;
  jp: string;
  kana: string;
  zh: string;
  cat: string;
  pitch: string;
  example: string;
  exampleZh: string;
  isCustom?: boolean;
  status: 'new' | 'fuzzy' | 'mastered';
  reviewCount: number;
}

export interface InterviewScript {
  key: string;
  title: string;
  target_sec: number;
  content: string;
  updated_at: string;
}

export interface InterviewQuestion {
  id: string;
  cat: string;
  jp: string;
  zh: string;
  tip: string;
  draft: string;
  practiceCount: number;
  confidence: number;
}

export interface AiPromptTemplate {
  id: string;
  badge: string;
  color: string;
  title: string;
  sceneLabel: string;
  scenes: { label: string; role: string; text: string }[];
  template: string;
}

export interface ArrivalScene {
  id: string;
  title: string;
  icon: string;
  phrase: string;
  refs: { label: string; bookId: string; page: number; groupHint?: string }[];
}
