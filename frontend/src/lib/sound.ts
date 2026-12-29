// Tiny WebAudio synthesizer for UI and case-opening sound effects (no audio files needed).
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

type ToneOpts = { freq: number; dur?: number; type?: OscillatorType; gain?: number; when?: number; slideTo?: number };

function tone({ freq, dur = 0.12, type = 'sine', gain = 0.08, when = 0, slideTo }: ToneOpts) {
  const a = ac();
  if (!a) return;
  try {
    const t0 = a.currentTime + when;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch { /* ignore audio errors */ }
}

export const sfx = {
  click() { tone({ freq: 520, dur: 0.06, type: 'triangle', gain: 0.04 }); },
  tick() { tone({ freq: 1100 + Math.random() * 300, dur: 0.035, type: 'square', gain: 0.025 }); },
  open() {
    tone({ freq: 180, dur: 0.35, type: 'sawtooth', gain: 0.06, slideTo: 720 });
    tone({ freq: 900, dur: 0.2, type: 'sine', gain: 0.04, when: 0.25 });
  },
  reveal(rank: number) {
    const base = [392, 440, 523, 587, 659, 784, 880][Math.min(6, Math.max(0, rank - 1))];
    const notes = rank >= 5 ? [base, base * 1.25, base * 1.5, base * 2] : rank >= 3 ? [base, base * 1.25, base * 1.5] : [base, base * 1.2];
    notes.forEach((f, i) => tone({ freq: f, dur: rank >= 6 ? 0.4 : 0.22, type: 'triangle', gain: rank >= 5 ? 0.08 : 0.055, when: i * 0.09 }));
    if (rank >= 6) tone({ freq: 65, dur: 0.6, type: 'sine', gain: 0.12 });
  },
  coin() {
    tone({ freq: 988, dur: 0.1, type: 'triangle', gain: 0.06 });
    tone({ freq: 1319, dur: 0.18, type: 'triangle', gain: 0.06, when: 0.07 });
  },
  error() {
    tone({ freq: 220, dur: 0.16, type: 'sawtooth', gain: 0.05, slideTo: 140 });
  },
  daily() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.25, type: 'triangle', gain: 0.07, when: i * 0.08 }));
  },
  message() { tone({ freq: 660, dur: 0.08, type: 'sine', gain: 0.035 }); tone({ freq: 880, dur: 0.1, type: 'sine', gain: 0.035, when: 0.07 }); },
};
