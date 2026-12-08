export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// Rough Japanese interview speaking pace estimator (~310 visible chars/min including kanji expansion)
export function estimateJapaneseSpeakSec(text: string): { chars: number; estSec: number } {
  const clean = text.replace(/\s+/g, '').replace(/[【】「」『』（）()・、。,.!?！？]/g, '');
  const kanjiCount = (clean.match(/[\u4E00-\u9FFF]/g) || []).length;
  const otherCount = clean.length - kanjiCount;
  // Average kanji ≈ 1.9 mora; kana ≈ 1.0 mora; natural interview pace ≈ 310 mora/min (~5.16 mora/s)
  const mora = kanjiCount * 1.9 + otherCount;
  const pauses = (text.match(/[。！？\n]/g) || []).length * 0.45 + (text.match(/[、,]/g) || []).length * 0.18;
  return {
    chars: clean.length,
    estSec: Math.round(mora / 5.15 + pauses),
  };
}

export function getLocalTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function tierBadgeStyle(tier: string): { bg: string; fg: string } {
  switch (tier) {
    case 'S': return { bg: 'var(--crimson-soft)', fg: 'var(--crimson)' };
    case 'A': return { bg: 'var(--amber-soft)', fg: 'var(--amber)' };
    case 'B': return { bg: 'var(--indigo-soft)', fg: 'var(--indigo)' };
    case 'C': return { bg: 'var(--bg-subtle)', fg: 'var(--text-muted)' };
    case 'REF': return { bg: 'var(--teal-soft)', fg: 'var(--teal)' };
    default: return { bg: 'var(--bg-subtle)', fg: 'var(--text-soft)' };
  }
}

export const PHRASE_CATEGORIES: Record<string, { label: string; color: string }> = {
  contraction: { label: '① 口语约音', color: '#B91C1C' },
  devoicing: { label: '② 无声化/音调', color: '#B45309' },
  kanji_crutch: { label: '③ 汉字依赖', color: '#1E4976' },
  tail_reversal: { label: '④ 句尾反转', color: '#0F766E' },
  keigo: { label: '⑤ 敬语/职场', color: '#4338CA' },
  cobol: { label: '⑥ COBOL术语', color: '#0369A1' },
};
