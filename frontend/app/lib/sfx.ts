// app/lib/sfx.ts — retro sound effects synthesised with Web Audio (no files to download).
// Every sound is a few square/triangle oscillators or a burst of noise, like an 8-bit console.
// The volume is a separate setting from the music ("sfxVolume", 0..1).

const KEY = "sfxVolume";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function getSfxVolume(): number {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? 0.6 : Math.min(1, Math.max(0, Number(v)));
  } catch {
    return 0.6;
  }
}

export function setSfxVolume(v: number) {
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* keep it for this session only */
  }
  if (master) master.gain.value = v * 0.5;
}

// Emotes and quick phrases have their own volumes (0..1, relative to the effects volume), and the
// opponent's ones can be silenced completely.
export type SocialSound = "emote" | "phrase";
const SOCIAL_KEY: Record<SocialSound, string> = { emote: "sfxEmoteVolume", phrase: "sfxPhraseVolume" };
const RIVAL_KEY = "sfxRivalSocial";

export function getSocialVolume(kind: SocialSound): number {
  try {
    const v = localStorage.getItem(SOCIAL_KEY[kind]);
    return v === null ? 1 : Math.min(1, Math.max(0, Number(v)));
  } catch {
    return 1;
  }
}

export function setSocialVolume(kind: SocialSound, v: number) {
  try {
    localStorage.setItem(SOCIAL_KEY[kind], String(v));
  } catch {
    /* this session only */
  }
}

/** false = the opponent's emotes and phrases make no sound (they are still shown) */
export function getRivalSocialSound(): boolean {
  try {
    return localStorage.getItem(RIVAL_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setRivalSocialSound(on: boolean) {
  try {
    localStorage.setItem(RIVAL_KEY, on ? "1" : "0");
  } catch {
    /* this session only */
  }
}

function socialScale(kind: SocialSound, rival: boolean): number {
  if (rival && !getRivalSocialSound()) return 0;
  return getSocialVolume(kind);
}

/** The shared AudioContext (created on first use), for other synthesized audio such as lib/tension.ts. */
export function audioContext(): AudioContext | null {
  return audio()?.ac ?? null;
}

function audio(): { ac: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = getSfxVolume() * 0.5;
    master.connect(ctx.destination);
  }
  // browsers start audio suspended until the first tap / key press
  if (ctx.state === "suspended") void ctx.resume();
  return { ac: ctx, out: master! };
}

function tone(
  freq: number,
  dur: number,
  { type = "square", at = 0, to, vol = 0.6 }: { type?: OscillatorType; at?: number; to?: number; vol?: number } = {},
) {
  const a = audio();
  if (!a || getSfxVolume() === 0) return;
  const t = a.ac.currentTime + at;
  const osc = a.ac.createOscillator();
  const g = a.ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(a.out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, { at = 0, vol = 0.5, lowpass = 1800 } = {}) {
  const a = audio();
  if (!a || getSfxVolume() === 0) return;
  if (!noiseBuf) {
    noiseBuf = a.ac.createBuffer(1, a.ac.sampleRate * 0.5, a.ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.ac.currentTime + at;
  const src = a.ac.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.ac.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = lowpass;
  const g = a.ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(a.out);
  src.start(t);
  src.stop(t + dur + 0.02);
}

export const sfx = {
  /** emote "wave": a friendly two-note chirp (soft = the opponent's, a bit quieter) */
  wave(soft = false) {
    const v = (soft ? 0.25 : 0.45) * socialScale("emote", soft);
    if (v <= 0.001) return;
    tone(880, 0.09, { type: "triangle", vol: v });
    tone(1175, 0.14, { type: "triangle", at: 0.1, vol: v });
  },
  /** emote "dance": a quick rising arpeggio */
  dance(soft = false) {
    const v = (soft ? 0.18 : 0.32) * socialScale("emote", soft);
    if (v <= 0.001) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.08, { type: "square", at: i * 0.075, vol: v }));
  },
  /** quick phrase bubble: a short "pop" (soft = the opponent's) */
  phrase(soft = false) {
    const v = (soft ? 0.22 : 0.3) * socialScale("phrase", soft);
    if (v <= 0.001) return;
    tone(660, 0.05, { type: "square", vol: v });
    tone(990, 0.08, { type: "triangle", at: 0.05, vol: v });
  },
  /** Call from any user gesture so later sounds are allowed to play. */
  unlock() {
    audio();
  },
  jump() {
    tone(260, 0.12, { to: 620, vol: 0.25 });
  },
  /** one footstep: a soft tick, brighter on ice, metallic on belts */
  step(surface?: string) {
    if (surface === "ice") tone(1900, 0.03, { type: "triangle", vol: 0.06 });
    else if (surface === "conveyor") tone(520, 0.035, { type: "square", vol: 0.05 });
    else noise(0.045, { vol: 0.16, lowpass: 1300 });
  },
  /** landing thud, `strength` 0..1 from the fall speed */
  land(strength = 0.5) {
    noise(0.08 + strength * 0.08, { vol: 0.25 + strength * 0.35, lowpass: 500 + strength * 400 });
    tone(120, 0.08 + strength * 0.06, { type: "sine", to: 60, vol: 0.2 + strength * 0.25 });
  },
  /** head hits a ceiling */
  bump(strength = 0.6) {
    const s = Math.max(0.2, Math.min(1, strength));
    const d = 0.97 + Math.random() * 0.06; // never exactly the same twice
    // body: a dull thud with a fast pitch drop
    tone(150 * d, 0.09 + s * 0.05, { type: "sine", to: 55, vol: 0.22 + s * 0.2 });
    noise(0.05 + s * 0.03, { vol: 0.16 + s * 0.16, lowpass: 900 + s * 700 });
    // steel: inharmonic partials ringing briefly, like a hollow metal plate
    tone(820 * d, 0.16 + s * 0.12, { type: "triangle", vol: 0.05 + s * 0.06 });
    tone(1347 * d, 0.11 + s * 0.08, { type: "triangle", vol: 0.035 + s * 0.045 });
    tone(2213 * d, 0.07, { type: "sine", vol: 0.025 + s * 0.03 });
  },
  /** teleported back to the last safe spot: a shimmering upward sweep */
  teleport() {
    tone(300, 0.32, { type: "triangle", to: 1400, vol: 0.14, at: 0.1 });
    tone(450, 0.3, { type: "sine", to: 2100, vol: 0.08, at: 0.14 });
    [1568, 2093, 2637].forEach((f, i) => tone(f, 0.08, { at: 0.3 + i * 0.05, type: "sine", vol: 0.06 }));
  },
  /** a door sliding open: hiss of steam + clank */
  doorHiss() {
    noise(0.55, { vol: 0.35, lowpass: 5000 });
    tone(95, 0.18, { type: "square", vol: 0.22 });
  },
  hazard() {
    noise(0.35, { vol: 0.7, lowpass: 900 });
    tone(180, 0.35, { type: "sawtooth", to: 50, vol: 0.35 });
  },
  doorOpen() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, { at: i * 0.07, vol: 0.3 }));
    tone(1568, 0.3, { at: 0.28, type: "triangle", vol: 0.25 });
  },
  rivalDoor() {
    tone(330, 0.12, { vol: 0.25 });
    tone(247, 0.22, { at: 0.12, vol: 0.25 });
  },
  wrong() {
    tone(140, 0.18, { type: "sawtooth", vol: 0.3 });
    tone(110, 0.25, { at: 0.16, type: "sawtooth", vol: 0.3 });
  },
  tick() {
    tone(1200, 0.04, { vol: 0.15 });
  },
  fight() {
    tone(392, 0.1, { vol: 0.3 });
    tone(523, 0.1, { at: 0.1, vol: 0.3 });
    tone(784, 0.35, { at: 0.2, vol: 0.35 });
    noise(0.25, { at: 0.2, vol: 0.25, lowpass: 4000 });
  },
  victory() {
    const n = [523, 659, 784, 1047, 784, 1047];
    n.forEach((f, i) => tone(f, i === n.length - 1 ? 0.6 : 0.13, { at: i * 0.12, vol: 0.32 }));
    n.forEach((f, i) => tone(f / 2, 0.13, { at: i * 0.12, type: "triangle", vol: 0.25 }));
  },
  defeat() {
    [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.22, { at: i * 0.22, type: "triangle", vol: 0.35 }));
  },
};
