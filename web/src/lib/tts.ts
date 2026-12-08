// Japanese TTS (speechSynthesis) + optional Japanese voice recognition helper

export function speakJapanese(text: string, rate = 1.0): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'ja-JP';
    utt.rate = Math.max(0.5, Math.min(1.6, rate));
    const voices = window.speechSynthesis.getVoices();
    const jaVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ja') && /nanami|keita|haruka|kyoko|otoya|google/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
    if (jaVoice) utt.voice = jaVoice;
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function hasJapaneseVoice(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith('ja'));
}

export function isSpeechRecSupported(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startJapaneseDictation(
  onResult: (text: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (msg: string) => void
): (() => void) | null {
  const w = window as unknown as Record<string, new () => {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
    onerror: ((ev: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }>;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) {
    onError('当前浏览器不支持原生日语语音识别（推荐 Edge / Chrome 桌面端）。');
    return null;
  }
  const rec = new SR();
  rec.lang = 'ja-JP';
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (ev) => {
    let full = '';
    let isFinal = false;
    for (let i = 0; i < ev.results.length; i++) {
      full += ev.results[i][0].transcript;
      if (ev.results[i].isFinal) isFinal = true;
    }
    onResult(full, isFinal);
  };
  rec.onerror = (ev) => {
    onError(`语音识别提示：${ev.error}`);
  };
  rec.onend = onEnd;
  rec.start();
  return () => {
    try { rec.stop(); } catch {}
  };
}
