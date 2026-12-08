// Gentle synthesized Japanese wind-chime / bell tone (100% offline, zero asset dependency)

export function playChime(kind: 'gentle' | 'complete' | 'reminder' = 'gentle'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'complete'
        ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
        : kind === 'reminder'
          ? [587.33, 880.0, 783.99] // D5 A5 G5
          : [659.25, 987.77]; // E5 B5

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 1.15);
    });
    setTimeout(() => { ctx.close().catch(() => {}); }, 2200);
  } catch {}
}
