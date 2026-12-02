// app/lib/tension.ts — adaptive music: a synthesized layer that swells over the lo-fi track as a race
// gets close. intensity 0 = silent; ~0.5 = pulse (kick + bass); 1 = full drive (hats + arpeggio).
// The lo-fi track is ducked under it through the "pc-tension" window event (BackgroundMusic listens).
// Follows the music volume (localStorage "musicVolume"), not the sound-effects volume.
import { useEffect } from "react";
import { audioContext } from "./sfx";

const BPM = 124;
const STEP = 60 / BPM / 4; // one 16th note, seconds
// A minor: Am - F - C - G, one bar each (bass roots and arpeggio chords, Hz)
const ROOTS = [55, 43.65, 65.41, 49];
const CHORDS = [
  [220, 261.63, 329.63, 440],
  [174.61, 220, 261.63, 349.23],
  [261.63, 329.63, 392, 523.25],
  [196, 246.94, 293.66, 392],
];

let target = 0;
let level = 0;
let out: GainNode | null = null;
let timer: number | null = null;
let nextAt = 0;
let step = 0;

const musicVolume = () => {
  try {
    const v = localStorage.getItem("musicVolume");
    return v === null ? 0.8 : Math.max(0, Math.min(1, Number(v)));
  } catch {
    return 0.8;
  }
};

function voice(ac: AudioContext, at: number, f: number, dur: number, type: OscillatorType, vol: number, to?: number, lp?: number) {
  if (!out) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  let node: AudioNode = o;
  if (lp) {
    const flt = ac.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.value = lp;
    o.connect(flt);
    node = flt;
  }
  node.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

let hatBuf: AudioBuffer | null = null;
function hat(ac: AudioContext, at: number, vol: number) {
  if (!out) return;
  if (!hatBuf) {
    hatBuf = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate);
    const d = hatBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = hatBuf;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 7000;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + 0.04);
  src.connect(hp).connect(g).connect(out);
  src.start(at);
}

function schedule(ac: AudioContext, at: number, s: number) {
  const bar = Math.floor(s / 16) % 4;
  const i = s % 16;
  if (level > 0.25) {
    if (i % 4 === 0) voice(ac, at, 150, 0.22, "sine", 0.9, 42); // kick
    if (i % 2 === 0) voice(ac, at, ROOTS[bar] * (i % 4 === 2 ? 2 : 1), STEP * 1.8, "sawtooth", 0.32, undefined, 420 + level * 700);
  }
  if (level > 0.7) {
    hat(ac, at, i % 4 === 2 ? 0.28 : 0.12);
    const chord = CHORDS[bar];
    voice(ac, at, chord[(i * 3) % 4] * (i >= 8 ? 2 : 1), STEP * 0.9, "square", 0.07, undefined, 2600);
    if (i === 4 || i === 12) voice(ac, at, 900, 0.09, "triangle", 0.12, 300); // snare-ish tick
  }
}

function tick() {
  const ac = audioContext();
  if (!ac || !out) return;
  // glide towards the target so changes swell in instead of snapping
  level += (target - level) * 0.04;
  if (Math.abs(target - level) < 0.01) level = target;
  out.gain.setTargetAtTime(level * musicVolume() * 0.35, ac.currentTime, 0.3);
  window.dispatchEvent(new CustomEvent("pc-tension", { detail: level }));
  if (nextAt < ac.currentTime) nextAt = ac.currentTime + 0.05;
  while (nextAt < ac.currentTime + 0.15) {
    schedule(ac, nextAt, step);
    nextAt += STEP;
    step++;
  }
  if (level === 0 && target === 0) stop();
}

function start() {
  if (timer !== null || typeof window === "undefined") return;
  const ac = audioContext();
  if (!ac) return;
  if (!out) {
    out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);
  }
  step = 0;
  nextAt = ac.currentTime + 0.05;
  timer = window.setInterval(tick, 25);
}

function stop() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  window.dispatchEvent(new CustomEvent("pc-tension", { detail: 0 }));
}

/** Set how tense the race is right now (0..1). Starts / fades out the layer as needed. */
export function setTension(v: number) {
  target = Math.max(0, Math.min(1, v));
  if (target > 0) start();
}

/** Drives the tension from a screen's state; fades out when the screen goes away. */
export function useTension(value: number) {
  useEffect(() => setTension(value), [value]);
  useEffect(() => () => setTension(0), []);
}

/** Race state -> intensity: rival ahead or one door left = pulse, everything open = full drive. */
export function raceTension(mine: number, rival: number | null, doors: number, over: boolean): number {
  if (over) return 0;
  if (mine >= doors || (rival ?? 0) >= doors) return 1;
  if (mine === doors - 1 || rival === doors - 1) return 0.75;
  if (rival !== null && rival > mine) return 0.5;
  return 0;
}
