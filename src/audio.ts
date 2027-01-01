import { getSaveData, subscribeSave, updateSettings } from './saveService';
import type { FeedbackEvent } from './types';

export interface AudioSystem {
  playEvent: (ev: FeedbackEvent, listenerX: number, listenerY: number, listenerZ: number) => void;
  unlock: () => void;
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  isSfxMuted: () => boolean;
  setSfxMuted: (muted: boolean) => void;
  getVolume: () => number;
  setVolume: (volume: number) => void;
  getSfxVolume: () => number;
  setSfxVolume: (volume: number) => void;
  isMusicMuted: () => boolean;
  setMusicMuted: (muted: boolean) => void;
  getMusicVolume: () => number;
  setMusicVolume: (volume: number) => void;
  setAdMuted: (muted: boolean) => void;
  setBackgroundMuted: (muted: boolean) => void;
}

interface KSBuffer { buffer: AudioBuffer; playbackRate: number; }
interface AudioSettingsSnapshot { muted: boolean; volume: number; musicVolume?: number; musicMuted?: boolean; }
type NoiseKind = 'white' | 'pink' | 'brown';
type SnareMode = 'ghost' | 'hit' | 'flam' | 'roll';

const MAX_HEAR_DIST = 36;
const BARREL_MAX_HEAR_DIST = 58;
const FULL_VOL_DIST = 3.5;
const MASTER_VOLUME = 0.72;
const MUSIC_BUS_SCALE = 0.6;
const SNARE_VOL = 1.5; // Szybka regulacja głośności werbla polowego (np. 0.8 lub 1.25)
const DEFAULT_VOL = 0.7;
const STEP_SEC = 0.32; // ~93.75 BPM ósemkami
const BARS_IN_LOOP = 22; // 0-3: flet | 4-5: +lutnia | 6: +bęben/werbel | 7: roll | 8-11: finał A | 12-15: finał B | 16: drop | 20-21: powrót

const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

const THROTTLE_MS: Partial<Record<FeedbackEvent['kind'], number>> = {
  swing: 95, shoot_arrow: 90, arrow_stick: 110, spear_stick: 100,
  cast_bolt: 110, magic_blast: 110, hit: 70, land: 160, jump: 180,
  catapult_launch: 120, ballista_fire: 120, barrel_explode: 110,
};

// D-dorycka, twardy sufit D5 (zero piskliwych E5/F5)
const DORIAN_NOTES = [146.83, 164.81, 174.61, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33];
const BASS_FREQS = [73.42, 65.41, 87.31, 98.0, 110.0]; // D2, C2, F2, G2, A2
const BASS_BUILD: Array<[number, number]> = [[0, 0], [1, 1], [2, 3], [4, 4]];
const BASS_FINALE_A: Array<[number, number]> = [[0, 0], [1, 1], [2, 3], [0, 0]];
const BASS_FINALE_B: Array<[number, number]> = [[0, 0], [1, 1], [3, 3], [4, 4]];

// Indeksowane przez bassIdx: 0=D5, 1=C5, 2=F5, 3=G5, 4=A5
const CHORDS = [[0, 4, 7], [3, 6, 10], [2, 6, 9], [3, 7, 10], [4, 8, 11]];
const PSALTERY = [[7, 11, 14, 11], [6, 10, 13, 10], [6, 9, 13, 9], [7, 10, 14, 10], [8, 11, 13, 11]];

// Główny motyw (flet bierze dokładnie to samo +7 stopni i liczy długość z pauz)
const LUTE_1: Array<number | null> = [0, null, 4, null, 7, 6, 4, null, 2, null, 4, 2, 1, null, 0, null];
const LUTE_2: Array<number | null> = [0, null, 4, null, 7, 6, 4, null, 2, null, 3, 2, 1, null, 0, null];
const LUTE_3: Array<number | null> = [0, null, 4, null, 7, 6, 4, null, 2, null, 4, null, 3, null, 1, null];
const LUTE_PATTERNS = [LUTE_1, LUTE_2, LUTE_3, LUTE_1];
const LUTE_ACCENT = [1.0, 0.72, 0.84, 0.72, 0.94, 0.8, 0.86, 0.72, 0.96, 0.72, 0.88, 0.78, 0.9, 0.72, 0.92, 0.74];

// Niski drugi głos fletu (A3..A4)
const HARM_1: Array<number | null> = [4, null, 7, null, 9, 8, 7, null, 7, null, 9, 7, 4, null, 4, null];
const HARM_2: Array<number | null> = [3, null, 6, null, 10, 10, 8, null, 6, null, 6, 6, 6, null, 3, null];
const HARM_3: Array<number | null> = [4, null, 9, null, 9, 9, 6, null, 3, null, 7, null, 4, null, 4, null];
const HARM_4B: Array<number | null> = [4, null, 8, null, 8, 7, 4, null, 4, null, 8, 4, 4, null, 4, null];
const FLUTE_HARM_A = [HARM_1, HARM_2, HARM_3, HARM_1];
const FLUTE_HARM_B = [HARM_1, HARM_2, HARM_3, HARM_4B];

// Rytmy (werbel: 0=pauza, 1=ghost, 2=hit, 3=flam)
const DRUM_SOFT = [2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 1, 0, 1, 0];
const DRUM_ROLL = [2, 0, 1, 0, 2, 0, 1, 0, 2, 1, 1, 2, 1, 2, 2, 0];
const DRUM_FIN_A = [2, 0, 0, 1, 0, 0, 2, 0, 2, 0, 0, 1, 2, 0, 1, 0];
const DRUM_FIN_B = [2, 0, 1, 1, 2, 0, 2, 1, 2, 0, 1, 1, 2, 1, 2, 1];
const SNARE_BUILD = [0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 1];
const SNARE_FIN_A = [0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 1, 0, 2, 0, 1, 1];
const SNARE_FIN_B = [0, 1, 1, 0, 3, 0, 1, 1, 0, 1, 1, 0, 3, 0, 1, 1];
const CLAP_FIN = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const RIM_FIN_A = [0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0];
const RIM_FIN_B = [0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0];
const STRUM_FIN_A = [2, 0, 0, 1, 0, 0, 1, 0, 2, 0, 0, 1, 1, 0, 1, 0];
const STRUM_FIN_B = [2, 0, 1, 1, 2, 0, 1, 0, 2, 0, 1, 1, 2, 0, 1, 1];
const BOW_A = [2, 0, 1, 1, 0, 0, 2, 0, 2, 0, 1, 1, 2, 0, 1, 0];
const BOW_B = [2, 1, 0, 1, 2, 0, 2, 1, 2, 1, 0, 1, 2, 0, 2, 1];
const PSALT_SPARSE: Array<number | null> = [0, null, null, null, 1, null, 2, null, 3, null, null, null, 2, null, 1, null];
const PSALT_DRIVE: Array<number | null> = [0, null, 1, null, 2, 1, 3, 2, 1, null, 2, null, 3, 2, 2, 1];

const clamp01 = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb);
const jitter = (base: number, pct = 0.07) => base * (1 + (Math.random() * 2 - 1) * pct);
const stepLen = (pat: Array<number | null>, i: number) => (i + 1 < pat.length && pat[i + 1] === null ? 2 : 1);

function makeFilter(ac: AudioContext, type: BiquadFilterType, freq: number, q = 1, gain = 0): BiquadFilterNode {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = Math.max(20, freq);
  f.Q.value = q;
  f.gain.value = gain;
  return f;
}

function makeNoiseBuffer(ac: AudioContext, seconds: number, kind: NoiseKind): AudioBuffer {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, peak = 0.001;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    let val = w;
    if (kind === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      val = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    } else if (kind === 'brown') {
      last = (last + 0.085 * w) / 1.085; val = last;
    }
    data[i] = val;
    const abs = Math.abs(val);
    if (abs > peak) peak = abs;
  }
  if (kind !== 'white') {
    const scale = 0.85 / peak;
    for (let i = 0; i < len; i++) data[i] *= scale;
  }
  return buf;
}

function makeKSBuffer(ac: AudioContext, freq: number, dur: number, decaySec: number, bright: number): KSBuffer {
  const sr = ac.sampleRate, period = Math.max(8, Math.round(sr / freq)), len = Math.floor(sr * dur);
  const buf = ac.createBuffer(1, len, sr), out = buf.getChannelData(0), ring = new Float32Array(period);
  let prevN = 0, mean = 0;
  for (let i = 0; i < period; i++) { prevN = prevN * (1 - bright) + (Math.random() * 2 - 1) * bright; ring[i] = prevN; mean += prevN; }
  mean /= period;
  for (let i = 0; i < period; i++) ring[i] -= mean;

  const damp = Math.min(0.9985, Math.max(0.75, Math.pow(0.18, 1 / (freq * decaySec))));
  let idx = 0, prev = ring[period - 1], peak = 0.001;
  for (let i = 0; i < len; i++) {
    const curr = ring[idx];
    out[i] = curr;
    if (Math.abs(curr) > peak) peak = Math.abs(curr);
    ring[idx] = damp * 0.5 * (curr + prev);
    prev = curr;
    idx = idx + 1 >= period ? 0 : idx + 1;
  }
  const fade = Math.min(len, Math.floor(sr * 0.04)), scale = 0.85 / peak;
  for (let i = 0; i < len; i++) out[i] *= scale * (i >= len - fade ? (len - i) / fade : 1);
  return { buffer: buf, playbackRate: (freq * (period + 0.5)) / sr };
}

function makeCourtyardImpulse(ac: AudioContext, seconds = 1.25): AudioBuffer {
  const sr = ac.sampleRate, len = Math.floor(sr * seconds), buf = ac.createBuffer(2, len, sr);
  const refs: Array<[number, number, number]> = [[0.019, 0.09, 0.05], [0.034, 0.05, 0.085], [0.053, 0.07, 0.045], [0.078, 0.045, 0.06], [0.112, 0.035, 0.04]];
  const halfWin = Math.floor(0.0022 * sr);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) { lp = lp * 0.78 + (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * 0.42 * 0.22; out[i] = lp; }
    for (const [sec, lg, rg] of refs) {
      const center = Math.floor(sec * sr), g = ch === 0 ? lg : rg;
      for (let k = -halfWin; k <= halfWin; k++) {
        const idx = center + k;
        if (idx >= 0 && idx < len) out[idx] += (Math.random() * 0.6 + 0.4) * g * 0.5 * (1 + Math.cos((Math.PI * k) / halfWin)) * (Math.random() < 0.5 ? 1 : -1);
      }
    }
  }
  return buf;
}

function makeCurve(drive: number, asym = 0): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(256), norm = Math.tanh(drive);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 255 - 1;
    curve[i] = Math.tanh((x + asym * x * x) * drive) / norm;
  }
  return curve;
}

export function createAudioSystem(): AudioSystem {
  const init = getSaveData().settings as AudioSettingsSnapshot;
  const persist = (patch: Partial<AudioSettingsSnapshot>) => updateSettings(patch as Parameters<typeof updateSettings>[0]);

  let ctx: AudioContext | null = null;
  let dryBus: GainNode | null = null, sfxGain: GainNode | null = null;
  let sfxReverbIn: GainNode | null = null, sfxReverbGain: GainNode | null = null;
  let reverbIn: GainNode | null = null, masterGain: GainNode | null = null;
  let musicBus: GainNode | null = null, musicRevBus: GainNode | null = null;
  let layerFluteGain: GainNode | null = null, layerLuteGain: GainNode | null = null, layerPercGain: GainNode | null = null;
  let layerBowGain: GainNode | null = null, layerFinaleGain: GainNode | null = null;
  let fluteLeadPan: AudioNode | null = null, fluteHarmPan: AudioNode | null = null;
  let luteBodyFilter: BiquadFilterNode | null = null, luteChordFilter: BiquadFilterNode | null = null;
  let bassFilter: BiquadFilterNode | null = null, bowFilter: BiquadFilterNode | null = null, psalteryFilter: BiquadFilterNode | null = null;
  let snareFilter: BiquadFilterNode | null = null, snarePan: AudioNode | null = null, rimPan: AudioNode | null = null;

  let noises: Record<NoiseKind, AudioBuffer> | null = null;
  let hornCurve: Float32Array<ArrayBuffer> | null = null;
  let bowThrumKS: KSBuffer | null = null;
  const luteStrings: KSBuffer[] = [], psalteryStrings: KSBuffer[] = [], bassStrings: KSBuffer[] = [];

  let muted = Boolean(init.muted), volume = clamp01(init.volume, DEFAULT_VOL);
  let musicMuted = Boolean(init.musicMuted), musicVolume = clamp01(init.musicVolume, DEFAULT_VOL);
  let adMuted = false, bgMuted = false, tabHidden = document.visibilityState === 'hidden', silentUnlocked = false;
  let musicTimer: number | null = null, musicStep = 0, nextStepTime = 0;
  const lastPlayed = new Map<string, number>();

  const isForcedSilent = () => adMuted || tabHidden || bgMuted;
  const isSfxOff = () => muted || isForcedSilent() || volume <= 0.001;
  const isMusicOff = () => musicMuted || isForcedSilent() || musicVolume <= 0.001;

  const disconnect = (...nodes: Array<AudioNode | null | undefined>) => {
    for (const n of nodes) if (n) try { n.disconnect(); } catch { /* ignore */ }
  };

  const makePan = (ac: AudioContext, pan: number): AudioNode => {
    if (typeof ac.createStereoPanner !== 'function') return ac.createGain();
    const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); return p;
  };

  function applyBusGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    masterGain?.gain.setTargetAtTime(isForcedSilent() ? 0 : MASTER_VOLUME, now, 0.025);
    const sfxT = isSfxOff() ? 0 : volume;
    sfxGain?.gain.setTargetAtTime(sfxT, now, 0.025);
    sfxReverbGain?.gain.setTargetAtTime(sfxT, now, 0.025);
    const musicT = isMusicOff() ? 0 : MUSIC_BUS_SCALE * musicVolume;
    musicBus?.gain.setTargetAtTime(musicT, now, 0.04);
    musicRevBus?.gain.setTargetAtTime(musicT, now, 0.04);
  }

  function routeNode(node: AudioNode, t0: number, rev: number): GainNode | null {
    if (!ctx || !dryBus || !sfxReverbIn) return null;
    node.connect(dryBus);
    if (rev <= 0.01) return null;
    const send = ctx.createGain();
    send.gain.setValueAtTime(rev, t0);
    node.connect(send).connect(sfxReverbIn);
    return send;
  }

  // --- Wspólne prymitywy audio (dla SFX i muzyki, ściśle na odpowiedniej szynie) ---

  function playToneAt(
    t0: number, dur: number, type: OscillatorType, fStart: number, fEnd: number,
    vol: number, attack = 0.004, rev = 0.14, lpFreq?: number, dest: AudioNode | null = null
  ) {
    if (!ctx || (!dest && !dryBus) || vol <= 0.001) return;
    const d = Math.max(0.02, dur), t1 = t0 + d;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, fStart), t0);
    if (Math.abs(fEnd - fStart) > 0.5) osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t1);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(attack, d * 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    const filter = lpFreq ? makeFilter(ctx, 'lowpass', lpFreq) : null;
    if (filter) osc.connect(filter).connect(g); else osc.connect(g);

    const send = dest ? (g.connect(dest), null) : routeNode(g, t0, rev);
    osc.onended = () => disconnect(osc, filter, g, send);
    osc.start(t0); osc.stop(t1 + 0.03);
  }

  const playTone = (delay: number, dur: number, type: OscillatorType, fs: number, fe: number, vol: number, atk = 0.004, rev = 0.14, lp?: number) =>
    ctx && playToneAt(ctx.currentTime + delay, dur, type, fs, fe, vol, atk, rev, lp);

  function playNoiseAt(
    t0: number, dur: number, kind: NoiseKind, fType: BiquadFilterType,
    fStart: number, fPeak: number | null, fEnd: number, q: number,
    vol: number, atkOrPeakFrac = 0.005, rev = 0.16, dest: AudioNode | null = null
  ) {
    if (!ctx || !noises || (!dest && !dryBus) || vol <= 0.001) return;
    const buf = noises[kind], d = Math.max(0.012, dur), t1 = t0 + d;
    const tPeak = t0 + (fPeak !== null ? d * atkOrPeakFrac : Math.min(atkOrPeakFrac, d * 0.45));

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = makeFilter(ctx, fType, Math.max(30, fStart), q);
    if (fPeak !== null) {
      f.frequency.exponentialRampToValueAtTime(Math.max(30, fPeak), tPeak);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), t1);
    } else if (Math.abs(fEnd - fStart) > 1) {
      f.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), t1);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, tPeak);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(f).connect(g);
    const send = dest ? (g.connect(dest), null) : routeNode(g, t0, rev);
    src.onended = () => disconnect(src, f, g, send);
    src.start(t0, Math.random() * Math.max(0, buf.duration - d - 0.08), d + 0.03);
  }

  const playNoise = (delay: number, dur: number, kind: NoiseKind, ft: BiquadFilterType, fs: number, fe: number, q: number, vol: number, atk = 0.005, rev = 0.16) =>
    ctx && playNoiseAt(ctx.currentTime + delay, dur, kind, ft, fs, null, fe, q, vol, atk, rev);

  const playWhoosh = (delay: number, dur: number, peakFrac: number, kind: NoiseKind, ft: BiquadFilterType, q: number, fs: number, fp: number, fe: number, vol: number, rev: number) =>
    ctx && playNoiseAt(ctx.currentTime + delay, Math.max(0.04, dur), kind, ft, fs, fp, fe, q, vol, peakFrac, rev);

  function triggerKS(ks: KSBuffer | undefined, t0: number, vol: number, dest: AudioNode | null, rateMult = 1) {
    if (!ctx || !ks || !dest || vol <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = ks.buffer;
    src.playbackRate.setValueAtTime(ks.playbackRate * rateMult, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    src.connect(g).connect(dest);
    src.onended = () => disconnect(src, g);
    src.start(t0);
  }

  // --- Instrumenty muzyczne ---

  const playLuteChord = (t0: number, idxs: number[], vol: number, spread = 0.016) =>
    idxs.forEach((idx, i) => triggerKS(luteStrings[idx], t0 + i * spread, vol * (1 - i * 0.07), luteChordFilter));

  const playPsaltery = (t0: number, idx: number, vol: number) => {
    triggerKS(psalteryStrings[idx], t0, vol, psalteryFilter);
    triggerKS(psalteryStrings[idx], t0 + 0.003, vol * 0.56, psalteryFilter, 1.0032);
  };

  function playTagelharpaBow(t0: number, freq: number, durSec: number, vol: number, isAccent = false) {
    if (!ctx || !bowFilter || vol <= 0.001) return;
    const d = Math.max(0.11, durSec), t1 = t0 + d, atk = isAccent ? 0.016 : Math.min(0.05, d * 0.25);
    const osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator(), g2 = ctx.createGain();
    osc1.type = 'sawtooth'; osc1.frequency.setValueAtTime(freq, t0);
    osc2.type = 'triangle'; osc2.frequency.setValueAtTime(freq * 1.004, t0); g2.gain.value = 0.52;
    const sub = freq >= 120 ? ctx.createOscillator() : null, subG = sub ? ctx.createGain() : null;
    if (sub && subG) { sub.type = 'sawtooth'; sub.frequency.setValueAtTime(freq * 0.5, t0); subG.gain.value = 0.26; }

    const peakCut = Math.max(260, isAccent ? Math.min(1380, freq * 7.5) : Math.min(980, freq * 5.8));
    const lp = makeFilter(ctx, 'lowpass', Math.max(240, peakCut * 0.55), 0.9);
    lp.frequency.exponentialRampToValueAtTime(peakCut, t0 + atk);
    lp.frequency.exponentialRampToValueAtTime(Math.max(220, peakCut * 0.62), t1);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(vol, t0 + atk);
    env.gain.setValueAtTime(vol * 0.84, Math.max(t0 + atk, t1 - Math.min(0.06, d * 0.28)));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    osc1.connect(lp); osc2.connect(g2).connect(lp);
    if (sub && subG) sub.connect(subG).connect(lp);
    lp.connect(env).connect(bowFilter);
    osc1.onended = () => disconnect(osc1, osc2, g2, sub, subG, lp, env);
    osc1.start(t0); osc2.start(t0); sub?.start(t0);
    osc1.stop(t1 + 0.03); osc2.stop(t1 + 0.03); sub?.stop(t1 + 0.03);

    const rf = Math.min(1850, Math.max(720, freq * 5.5));
    playNoiseAt(t0, Math.min(d * 0.85, 0.14), 'pink', 'bandpass', rf, null, rf, 2.0, vol * (isAccent ? 0.55 : 0.32), 0.008, 0, bowFilter);
  }

  function playFrameDrum(t0: number, accent: number, volScale = 1) {
    if (!layerPercGain || volScale <= 0.001) return;
    const s = accent >= 2;
    playToneAt(t0, s ? 0.25 : 0.12, s ? 'sine' : 'triangle', s ? jitter(96, 0.03) : jitter(152, 0.04), s ? 54 : 96, (s ? 0.095 : 0.048) * volScale, 0.006, 0, undefined, layerPercGain);
    playNoiseAt(t0, s ? 0.072 : 0.034, 'pink', 'bandpass', s ? 280 : 460, null, s ? 115 : 240, 1.6, (s ? 0.078 : 0.04) * volScale, 0.005, 0, layerPercGain);
  }

  function playWarDrumAt(t0: number, freq: number, dur: number, vol: number, dest: AudioNode | null = null, rev = 0.34) {
    if (!ctx || vol <= 0.001) return;
    if (dest) {
      const t1 = t0 + dur, o = ctx.createOscillator(), b = ctx.createOscillator(), og = ctx.createGain(), bg = ctx.createGain(), blp = makeFilter(ctx, 'lowpass', 240);
      o.type = 'sine'; o.frequency.setValueAtTime(freq * 1.5, t0); o.frequency.exponentialRampToValueAtTime(freq * 0.88, t0 + 0.09); o.frequency.exponentialRampToValueAtTime(freq * 0.7, t1);
      b.type = 'triangle'; b.frequency.setValueAtTime(freq * 1.25, t0); b.frequency.exponentialRampToValueAtTime(freq * 0.84, t0 + 0.14); bg.gain.value = 0.34;
      og.gain.setValueAtTime(0.0001, t0); og.gain.linearRampToValueAtTime(vol, t0 + 0.009); og.gain.exponentialRampToValueAtTime(0.0001, t1);
      o.connect(og); b.connect(blp).connect(bg).connect(og); og.connect(dest);
      o.onended = () => disconnect(o, b, blp, bg, og);
      o.start(t0); b.start(t0); o.stop(t1 + 0.03); b.stop(t1 + 0.03);
      playNoiseAt(t0, 0.11, 'pink', 'lowpass', 420, null, 420, 0.7, vol * 0.72, 0.005, 0, dest);
    } else {
      playToneAt(t0, dur, 'sine', freq * 1.6, freq * 0.62, vol * 0.9, 0.005, rev * 0.5);
      playToneAt(t0, dur * 0.55, 'triangle', freq * 1.15, freq * 0.72, vol * 0.32, 0.004, rev * 0.35, 260);
      playNoiseAt(t0, 0.12, 'pink', 'lowpass', 420, null, 120, 0.9, vol * 0.52, 0.004, rev);
    }
  }

  // Werbel polowy: głęboki drewniany korpus + skóra + ciepłe struny jelitowe + odbicie dziedzińca
  function playFieldSnare(t0: number, mode: SnareMode, rawVol: number) {
    const vol = rawVol * SNARE_VOL;
    if (!ctx || !snareFilter || vol <= 0.001) return;
    if (mode === 'flam') {
      const graceT = Math.max(ctx.currentTime + 0.002, t0 - 0.024);
      playFieldSnare(graceT, 'ghost', rawVol * 0.56);
      playFieldSnare(t0, 'hit', rawVol * 1.1);
      return;
    }
    if (mode === 'roll') {
      [0.28, 0.34, 0.4, 0.47, 0.55, 0.63, 0.72, 0.82, 0.92, 1.0].forEach((a, i) =>
        playFieldSnare(t0 + i * 0.052, i === 9 ? 'hit' : 'ghost', rawVol * a)
      );
      return;
    }
    const isGhost = mode === 'ghost';
    playToneAt(t0, isGhost ? 0.105 : 0.18, 'sine', jitter(isGhost ? 196 : 176, 0.035), isGhost ? 150 : 128, vol * (isGhost ? 0.52 : 0.66), 0.002, 0, undefined, snareFilter);
    playToneAt(t0, isGhost ? 0.065 : 0.11, 'triangle', jitter(isGhost ? 305 : 272, 0.04), isGhost ? 248 : 214, vol * (isGhost ? 0.22 : 0.3), 0.002, 0, 880, snareFilter);
    playNoiseAt(t0, 0.026, 'pink', 'bandpass', jitter(isGhost ? 1520 : 1260, 0.07), null, 1120, 1.35, vol * (isGhost ? 0.42 : 0.54), 0.0015, 0, snareFilter);
    playNoiseAt(t0 + 0.002, isGhost ? 0.105 : 0.21, 'pink', 'bandpass', jitter(isGhost ? 1850 : 1650, 0.05), null, isGhost ? 1480 : 1300, 0.78, vol * (isGhost ? 0.52 : 0.68), 0.004, 0, snareFilter);
    playNoiseAt(t0 + 0.003, isGhost ? 0.06 : 0.135, 'white', 'bandpass', jitter(isGhost ? 2900 : 2700, 0.05), null, 2150, 1.05, vol * (isGhost ? 0.1 : 0.21), 0.003, 0, snareFilter);
    if (!isGhost) {
      const rt = t0 + 0.095;
      playNoiseAt(rt, 0.14, 'pink', 'bandpass', 1350, null, 980, 0.9, vol * 0.17, 0.008, 0, snareFilter);
      playToneAt(rt, 0.12, 'sine', 162, 126, vol * 0.11, 0.006, 0, 420, snareFilter);
    }
  }

  const playFolkClap = (t0: number, vol: number) =>
    [0, 0.009, 0.018].forEach((off, i) =>
      playNoiseAt(t0 + off, 0.036, 'pink', 'bandpass', jitter(1160, 0.08), null, 1160, 1.6, vol * [0.75, 0.9, 0.65][i], 0.002, 0, rimPan)
    );

  const playWoodRim = (t0: number, vol: number) => {
    playNoiseAt(t0, 0.028, 'pink', 'bandpass', jitter(1640, 0.08), null, 1640, 3.2, vol, 0.0015, 0, rimPan);
    playToneAt(t0, 0.018, 'triangle', jitter(890, 0.05), jitter(890, 0.05), vol * 0.28, 0.001, 0, undefined, rimPan);
  };

  function playFluteNote(t0: number, freq: number, durSec: number, vol: number, dest: AudioNode | null) {
    if (!ctx || !dest || vol <= 0.001) return;
    const d = Math.max(0.16, durSec), t1 = t0 + d, atk = Math.min(0.058, d * 0.24), rel = Math.min(0.125, d * 0.3);
    const effVol = vol * (freq > 500 ? Math.max(0.8, 500 / freq) : 1);
    const lp = makeFilter(ctx, 'lowpass', Math.max(720, Math.min(2300, freq * 2.1)), 0.65);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0); amp.gain.linearRampToValueAtTime(effVol, t0 + atk);
    amp.gain.setValueAtTime(effVol * 0.85, Math.max(t0 + atk, t1 - rel)); amp.gain.exponentialRampToValueAtTime(0.0001, t1);

    const lfo = ctx.createOscillator(), lfoG = ctx.createGain(), body = ctx.createOscillator(), oct = ctx.createOscillator(), octG = ctx.createGain();
    lfo.type = 'sine'; lfo.frequency.setValueAtTime(4.9, t0);
    lfoG.gain.setValueAtTime(0, t0); lfoG.gain.linearRampToValueAtTime(freq * 0.0052, t0 + Math.min(0.24, d * 0.55));
    body.type = 'triangle'; body.frequency.setValueAtTime(freq, t0);
    oct.type = 'sine'; oct.frequency.setValueAtTime(freq * 2, t0); octG.gain.value = 0.1;
    lfo.connect(lfoG); lfoG.connect(body.frequency); lfoG.connect(oct.frequency);
    body.connect(lp); oct.connect(octG).connect(lp); lp.connect(amp).connect(dest);
    body.onended = () => disconnect(lfo, lfoG, body, oct, octG, lp, amp);
    lfo.start(t0); body.start(t0); oct.start(t0);
    lfo.stop(t1 + 0.04); body.stop(t1 + 0.04); oct.stop(t1 + 0.04);

    if (noises) {
      const src = ctx.createBufferSource(), bf = makeFilter(ctx, 'bandpass', freq, 4.6), bg = ctx.createGain();
      src.buffer = noises.pink;
      bg.gain.setValueAtTime(0.0001, t0); bg.gain.linearRampToValueAtTime(effVol * 0.42, t0 + 0.02);
      bg.gain.exponentialRampToValueAtTime(effVol * 0.14, t0 + Math.min(0.11, d * 0.45)); bg.gain.exponentialRampToValueAtTime(0.0001, t1);
      src.connect(bf).connect(bg).connect(dest);
      src.onended = () => disconnect(src, bf, bg);
      src.start(t0, Math.random() * Math.max(0, noises.pink.duration - d - 0.06), d + 0.04);
    }
  }

  // --- Sekwencer ---

  function scheduleMusicStep(t0: number, globalStep: number) {
    if (!layerFluteGain || !layerLuteGain || !layerPercGain || !layerBowGain || !layerFinaleGain) return;
    const step = globalStep % 16, bar = Math.floor(globalStep / 16) % BARS_IN_LOOP, lb = bar % 4;
    const isIntro = bar <= 3, isBuild = bar >= 4 && bar <= 7, isFinA = bar >= 8 && bar <= 11, isFinB = bar >= 12 && bar <= 15;
    const isFin = isFinA || isFinB, isUnwindMid = bar >= 16 && bar <= 19;

    if (step === 0) {
      if (isIntro) {
        layerFluteGain.gain.setTargetAtTime(0.88, t0, 0.5); layerLuteGain.gain.setTargetAtTime(0, t0, 0.85);
        layerPercGain.gain.setTargetAtTime(0, t0, 0.8); layerBowGain.gain.setTargetAtTime(0, t0, 0.85); layerFinaleGain.gain.setTargetAtTime(0, t0, 0.85);
      } else if (bar === 4) { layerFluteGain.gain.setTargetAtTime(0.92, t0, 0.5); layerLuteGain.gain.setTargetAtTime(0.86, t0, 0.6); }
      else if (bar === 6) layerPercGain.gain.setTargetAtTime(0.66, t0, 0.55);
      else if (bar === 7) { layerFluteGain.gain.setTargetAtTime(0.98, t0, 0.4); layerLuteGain.gain.setTargetAtTime(1, t0, 0.4); layerPercGain.gain.setTargetAtTime(0.94, t0, 0.45); layerBowGain.gain.setTargetAtTime(0.62, t0, 0.6); }
      else if (bar === 8) { layerFluteGain.gain.setTargetAtTime(1.06, t0, 0.14); layerLuteGain.gain.setTargetAtTime(1.06, t0, 0.14); layerPercGain.gain.setTargetAtTime(1.06, t0, 0.12); layerBowGain.gain.setTargetAtTime(0.92, t0, 0.14); layerFinaleGain.gain.setTargetAtTime(0.96, t0, 0.16); }
      else if (bar === 12) { layerFluteGain.gain.setTargetAtTime(1.14, t0, 0.16); layerLuteGain.gain.setTargetAtTime(1.12, t0, 0.16); layerPercGain.gain.setTargetAtTime(1.22, t0, 0.14); layerBowGain.gain.setTargetAtTime(1.16, t0, 0.16); layerFinaleGain.gain.setTargetAtTime(1.16, t0, 0.16); }
      else if (bar === 16) layerFluteGain.gain.setTargetAtTime(0.98, t0, 0.5);
      else if (bar === 18) layerPercGain.gain.setTargetAtTime(0, t0, 0.85);
      else if (bar === 20) { layerLuteGain.gain.setTargetAtTime(0, t0, 0.95); layerFluteGain.gain.setTargetAtTime(0.88, t0, 0.55); }
    } else if (bar === 16 && step === 2) {
      layerFinaleGain.gain.setTargetAtTime(0, t0, 0.75); layerBowGain.gain.setTargetAtTime(0, t0, 0.65); layerPercGain.gain.setTargetAtTime(0.46, t0, 0.6);
    }

    // Finałowe wyładowanie (Bar 16 krok 0)
    if (bar === 16 && step === 0) {
      playWarDrumAt(t0, 68, 0.82, 0.28, layerPercGain);
      playLuteChord(t0, CHORDS[0], 0.115, 0.022);
      triggerKS(bassStrings[0], t0, 0.26, bassFilter);
      playTagelharpaBow(t0, BASS_FREQS[0], 1.15, 0.095, true);
      playFieldSnare(t0, 'flam', 0.26);
      playPsaltery(t0, 14, 0.088);
    }

    // Flet wiodący (+7 stopni nad LUTE_PATTERNS) + niski drugi głos w finale
    const lutePat = LUTE_PATTERNS[lb];
    const fVol = isIntro ? 0.122 : isBuild ? 0.106 : isFinA ? 0.112 : isFinB ? 0.12 : isUnwindMid ? 0.105 : 0.118;
    if (bar === 21) {
      const endMap: Record<number, [number, number]> = { 0: [7, 5], 8: [9, 2], 10: [8, 2], 12: [7, 3] };
      const endNote = endMap[step];
      if (endNote) playFluteNote(t0, DORIAN_NOTES[endNote[0]], endNote[1] * STEP_SEC * 0.9, fVol, fluteLeadPan);
    } else if (lutePat[step] !== null) {
      const len = stepLen(lutePat, step);
      playFluteNote(t0, DORIAN_NOTES[lutePat[step]! + 7], len * STEP_SEC * (len === 1 ? 0.94 : 0.9), fVol, fluteLeadPan);
    }
    if (isFin) {
      const hPat = (isFinB ? FLUTE_HARM_B : FLUTE_HARM_A)[lb];
      if (hPat[step] !== null) {
        const hLen = stepLen(hPat, step);
        playFluteNote(t0, DORIAN_NOTES[hPat[step]!], hLen * STEP_SEC * (hLen === 1 ? 0.94 : 0.9), isFinB ? 0.068 : 0.052, fluteHarmPan);
      }
    }

    const bassPair = (isFinB ? BASS_FINALE_B : isFinA ? BASS_FINALE_A : BASS_BUILD)[lb];
    const chordIdx = step >= 8 ? bassPair[1] : bassPair[0];

    // Lutnia i bas
    if (isBuild || isFin || isUnwindMid) {
      if (lutePat[step] !== null) triggerKS(luteStrings[lutePat[step]!], t0, (isFinB ? 0.094 : isFinA ? 0.088 : 0.094) * LUTE_ACCENT[step], luteBodyFilter);
      if (bar === 7 && step >= 8 && step <= 14) triggerKS(luteStrings[4], t0 + STEP_SEC * 0.5, 0.048 + (step - 8) * 0.005, luteBodyFilter);
      if (step === 0) triggerKS(bassStrings[bassPair[0]], t0, isFin ? 0.22 : 0.16, bassFilter);
      else if (step === 8) triggerKS(bassStrings[bassPair[1]], t0, isFin ? 0.17 : 0.115, bassFilter);
      if (isFinB && (step === 4 || step === 12)) triggerKS(bassStrings[step === 4 ? bassPair[0] : bassPair[1]], t0, 0.14, bassFilter);
    }

    // Tagelharpa
    if (bar === 7 && (step === 0 || step === 8)) {
      playTagelharpaBow(t0, BASS_FREQS[4], STEP_SEC * (step === 0 ? 7.6 : 7.2), step === 0 ? 0.055 : 0.088, step === 8);
    } else if (isFin) {
      const hit = (isFinB ? BOW_B : BOW_A)[step];
      if (hit > 0) playTagelharpaBow(t0, BASS_FREQS[chordIdx], STEP_SEC * (hit >= 2 ? 1.45 : 0.8), isFinB ? (hit >= 2 ? 0.088 : 0.056) : (hit >= 2 ? 0.072 : 0.048), hit >= 2);
      if (isFinB && lutePat[step] !== null) playTagelharpaBow(t0, DORIAN_NOTES[lutePat[step]!], STEP_SEC * 1.15, 0.054, step % 4 === 0);
    }

    // Perkusja: bęben ramowy, bęben wojenny, werbel polowy, rim i klapnięcia
    if (bar >= 6 && bar <= 17) {
      const dPat = bar === 7 ? DRUM_ROLL : isFinA ? DRUM_FIN_A : isFinB ? (bar === 15 ? DRUM_ROLL : DRUM_FIN_B) : DRUM_SOFT;
      const dScale = bar === 7 ? 1.06 : isFinA ? 1.04 : isFinB ? 1.18 : isUnwindMid ? 0.72 : 0.86;
      if (dPat[step] > 0) playFrameDrum(t0, dPat[step], dScale);

      if ((bar === 7 || bar === 15) && step >= 11 && step <= 14) {
        playFrameDrum(t0 + STEP_SEC * 0.5, 1, 0.85 + (step - 11) * 0.14);
        playWarDrumAt(t0, 68 + (step - 11) * 3, 0.28, 0.08 + (step - 11) * 0.025, layerPercGain);
      }

      const isSnareRollBar = bar === 7 || bar === 11 || bar === 15;
      if (isSnareRollBar && step === 14) playFieldSnare(t0 + STEP_SEC * 0.2, 'roll', bar === 15 ? 0.22 : 0.19);

      if (isFin) {
        if (step === 0) playWarDrumAt(t0, isFinB ? 70 : 73.42, 0.5, isFinB ? 0.22 : 0.175, layerPercGain);
        else if (isFinB && (step === 4 || step === 8 || step === 12)) playWarDrumAt(t0, step === 8 ? 65.41 : 73.42, 0.38, 0.145, layerPercGain);
        else if (isFinA && step === 8) playWarDrumAt(t0, 65.41, 0.4, 0.13, layerPercGain);
      }

      const sHit = (isFinB ? SNARE_FIN_B : isFinA ? SNARE_FIN_A : SNARE_BUILD)[step];
      if (sHit > 0 && !(isSnareRollBar && step >= 14)) {
        const mode: SnareMode = sHit >= 3 ? 'flam' : sHit >= 2 ? 'hit' : 'ghost';
        const sVol = isFinB ? (sHit >= 2 ? 0.29 : 0.19) : isFinA ? (sHit >= 2 ? 0.28 : 0.18) : (sHit >= 2 ? 0.27 : 0.175);
        playFieldSnare(t0, mode, sVol);
      }

      if (isFin) {
        if ((isFinB ? RIM_FIN_B : RIM_FIN_A)[step] > 0) playWoodRim(t0, isFinB ? 0.082 : 0.062);
        if (CLAP_FIN[step] > 0) playFolkClap(t0, isFinB ? 0.125 : 0.09);
      }
    }

    // Finał: akordy lutni + psałterz/cymbały
    if (isFin) {
      const chord = CHORDS[chordIdx], psalt = PSALTERY[chordIdx];
      const strHit = (isFinB ? STRUM_FIN_B : STRUM_FIN_A)[step];
      if (strHit > 0) {
        playLuteChord(t0, chord, isFinB ? (strHit >= 2 ? 0.092 : 0.06) : (strHit >= 2 ? 0.076 : 0.048));
        if (isFinB && (step === 0 || step === 8)) playLuteChord(t0 + STEP_SEC * 0.5, chord, 0.04, 0.01);
      }
      const pIdx = (isFinB ? PSALT_DRIVE : PSALT_SPARSE)[step];
      if (pIdx !== null) playPsaltery(t0, psalt[pIdx % psalt.length], isFinB ? (step % 4 === 0 ? 0.088 : 0.064) : (step % 4 === 0 ? 0.066 : 0.048));
    }
  }

  function tickMusic() {
    if (isMusicOff() || !ctx || ctx.state !== 'running') return;
    if (nextStepTime < ctx.currentTime - 0.12) nextStepTime = ctx.currentTime + 0.05;
    while (nextStepTime < ctx.currentTime + 0.22) { scheduleMusicStep(nextStepTime, musicStep++); nextStepTime += STEP_SEC; }
  }

  const stopMusic = () => { if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null; } };
  const startMusic = () => { if (ctx && musicTimer === null && !isMusicOff()) { nextStepTime = ctx.currentTime + 0.08; musicTimer = window.setInterval(tickMusic, 75); } };

  function resumeIfNeeded() {
    if (!ctx || isForcedSilent()) return;
    if ((ctx.state as string) === 'suspended' || (ctx.state as string) === 'interrupted') ctx.resume().catch(() => {});
    if (!silentUnlocked && ctx.state === 'running') {
      silentUnlocked = true;
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch { /* ignore */ }
    }
    if (!isMusicOff()) startMusic();
  }

  function syncPower() {
    if (!ctx) return;
    if (isForcedSilent()) { stopMusic(); applyBusGains(); if ((ctx.state as string) === 'running') ctx.suspend().catch(() => {}); return; }
    applyBusGains();
    if (!isSfxOff() || !isMusicOff()) resumeIfNeeded(); else stopMusic();
  }

  function initContext() {
    if (isForcedSilent()) return;
    if (ctx) { resumeIfNeeded(); return; }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ac = new AudioCtx(); ctx = ac;
    dryBus = ac.createGain(); sfxGain = ac.createGain(); sfxReverbIn = ac.createGain(); sfxReverbGain = ac.createGain();
    reverbIn = ac.createGain(); masterGain = ac.createGain(); musicBus = ac.createGain(); musicRevBus = ac.createGain();

    const convolver = ac.createConvolver(); convolver.buffer = makeCourtyardImpulse(ac, 1.25);
    const revHp = makeFilter(ac, 'highpass', 180), revLp = makeFilter(ac, 'lowpass', 3800);
    const revWet = ac.createGain(); revWet.gain.value = 0.22;
    const warm = makeFilter(ac, 'lowpass', 9600, 0.5);
    const sat = ac.createWaveShaper(); sat.curve = makeCurve(1.35); sat.oversample = '2x';
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.14;

    dryBus.connect(sfxGain).connect(warm);
    sfxReverbIn.connect(sfxReverbGain).connect(reverbIn).connect(convolver).connect(revHp).connect(revLp).connect(revWet).connect(warm);
    warm.connect(sat).connect(masterGain).connect(comp).connect(ac.destination);

    const musicRevSend = ac.createGain(); musicRevSend.gain.value = 0.34;
    musicBus.connect(masterGain); musicBus.connect(musicRevSend).connect(reverbIn);
    musicRevBus.connect(reverbIn);

    const mkLayer = (initG: number) => { const g = ac.createGain(); g.gain.value = initG; g.connect(musicBus!); return g; };
    layerFluteGain = mkLayer(0.88); layerLuteGain = mkLayer(0); layerPercGain = mkLayer(0); layerBowGain = mkLayer(0); layerFinaleGain = mkLayer(0);

    fluteLeadPan = makePan(ac, 0.06); fluteLeadPan.connect(layerFluteGain);
    fluteHarmPan = makePan(ac, -0.24); fluteHarmPan.connect(layerFluteGain);

    snareFilter = makeFilter(ac, 'lowpass', 4400, 0.68);
    snarePan = makePan(ac, 0.18);
    const snareRevSend = ac.createGain(); snareRevSend.gain.value = 1.0; // Regulacja ilości pogłosu dziedzińca na werblu
    snareFilter.connect(makeFilter(ac, 'highpass', 120)).connect(snarePan);
    snarePan.connect(layerPercGain);
    snarePan.connect(snareRevSend).connect(musicRevBus);

    rimPan = makePan(ac, -0.2); rimPan.connect(layerPercGain);

    luteBodyFilter = makeFilter(ac, 'peaking', 240, 1.1, 3.2);
    luteBodyFilter.connect(makeFilter(ac, 'lowpass', 2900)).connect(makePan(ac, -0.26)).connect(layerLuteGain);
    bassFilter = makeFilter(ac, 'lowpass', 360, 0.85); bassFilter.connect(layerLuteGain);

    bowFilter = makeFilter(ac, 'lowpass', 1950, 0.7);
    bowFilter.connect(makeFilter(ac, 'peaking', 230, 2.0, 4.6)).connect(makeFilter(ac, 'peaking', 510, 1.8, 3.2)).connect(makePan(ac, -0.14)).connect(layerBowGain);

    luteChordFilter = makeFilter(ac, 'peaking', 310, 0.9, 2.4);
    luteChordFilter.connect(makeFilter(ac, 'lowpass', 3200)).connect(makePan(ac, -0.32)).connect(layerFinaleGain);
    psalteryFilter = makeFilter(ac, 'peaking', 1500, 1.0, 2.4);
    psalteryFilter.connect(makeFilter(ac, 'lowpass', 4600)).connect(makePan(ac, 0.28)).connect(layerFinaleGain);

    noises = { white: makeNoiseBuffer(ac, 1.6, 'white'), pink: makeNoiseBuffer(ac, 1.6, 'pink'), brown: makeNoiseBuffer(ac, 1.6, 'brown') };
    hornCurve = makeCurve(2.5, 0.14);
    luteStrings.length = 0; psalteryStrings.length = 0; bassStrings.length = 0;
    for (const f of DORIAN_NOTES) { luteStrings.push(makeKSBuffer(ac, f, 1.35, 1.45, 0.39)); psalteryStrings.push(makeKSBuffer(ac, f, 1.25, 1.05, 0.7)); }
    for (const f of BASS_FREQS) bassStrings.push(makeKSBuffer(ac, f, 1.7, 1.25, 0.26));
    bowThrumKS = makeKSBuffer(ac, 74, 0.22, 0.08, 0.14);

    applyBusGains();
    resumeIfNeeded();
  }

  // --- UI i zapis (niezależne sterowanie SFX i muzyką) ---

  const muteBtn = document.createElement('button');
  muteBtn.id = 'mute-btn'; muteBtn.className = 'mute-btn'; muteBtn.type = 'button';
  muteBtn.title = 'Wycisz dźwięki (M) · Muzyka (N)'; muteBtn.setAttribute('aria-label', 'Toggle Sound');

  function updateUiAndBuses() {
    const off = muted || volume <= 0.001;
    muteBtn.innerHTML = (off ? ICON_OFF : ICON_ON) + `<span class="mute-label">${off ? 'SFX OFF · M' : 'SFX ON · M'}</span>`;
    muteBtn.classList.toggle('is-muted', off); muteBtn.setAttribute('aria-pressed', String(off));
    if (isMusicOff()) stopMusic(); else if (ctx) startMusic();
    applyBusGains();
  }

  const ensureRunning = (off: boolean) => { if (off) stopMusic(); else if (!isForcedSilent()) { if (!ctx) initContext(); else { resumeIfNeeded(); startMusic(); } } applyBusGains(); };
  const setMuted = (next: boolean) => { muted = Boolean(next); persist({ muted }); updateUiAndBuses(); if (!isSfxOff() && !isForcedSilent()) initContext(); };
  const setVolume = (next: number) => { volume = clamp01(next, volume); persist({ volume }); updateUiAndBuses(); if (!isSfxOff() && !isForcedSilent()) initContext(); };
  const setMusicMuted = (next: boolean) => { musicMuted = Boolean(next); persist({ musicMuted }); ensureRunning(isMusicOff()); };
  const setMusicVolume = (next: number) => { musicVolume = clamp01(next, musicVolume); persist({ musicVolume }); ensureRunning(isMusicOff()); };

  subscribeSave((snap) => {
    const s = snap.settings as AudioSettingsSnapshot;
    const nM = Boolean(s.muted), nV = clamp01(s.volume, volume);
    let dirty = nM !== muted || Math.abs(nV - volume) > 0.0001;
    muted = nM; volume = nV;
    if (typeof s.musicVolume === 'number' && Math.abs(clamp01(s.musicVolume, musicVolume) - musicVolume) > 0.0001) { musicVolume = clamp01(s.musicVolume, musicVolume); dirty = true; }
    if (typeof s.musicMuted === 'boolean' && s.musicMuted !== musicMuted) { musicMuted = s.musicMuted; dirty = true; }
    if (dirty) updateUiAndBuses();
  });

  updateUiAndBuses();
  document.body.appendChild(muteBtn);
  ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'mouseup'].forEach((e) => muteBtn.addEventListener(e, (ev) => ev.stopPropagation(), { passive: true }));
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation(); initContext();
    if (muted && volume <= 0.001) { muted = false; volume = DEFAULT_VOL; persist({ muted, volume }); updateUiAndBuses(); } else setMuted(!muted);
    muteBtn.blur();
  });

  ['pointerdown', 'touchend', 'click'].forEach((e) => window.addEventListener(e, initContext, { passive: true }));
  window.addEventListener('keydown', (e) => {
    if (!isForcedSilent()) initContext();
    if (e.repeat || ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName ?? '')) return;
    if (e.code === 'KeyM') setMuted(!muted);
    else if (e.code === 'KeyN') setMusicMuted(!musicMuted);
  });
  document.addEventListener('visibilitychange', () => { tabHidden = document.visibilityState === 'hidden'; syncPower(); });
  window.addEventListener('pagehide', () => { tabHidden = true; syncPower(); });
  window.addEventListener('pageshow', () => { tabHidden = document.visibilityState === 'hidden'; syncPower(); });

  // --- Efekty walki i obiektów mapy ---

  const playChainmail = (delay: number, vol: number, ticks = 3) => {
    for (let i = 0; i < ticks; i++) {
      const f = 3800 + Math.random() * 2400;
      playNoise(delay + i * (0.016 + Math.random() * 0.02), 0.022, 'white', 'bandpass', f, f * 0.85, 3.8, vol * (0.65 + Math.random() * 0.35), 0.002, 0.14);
    }
  };
  const playWoodThud = (delay: number, bf: number, vol: number, rev = 0.16) => {
    playNoise(delay, 0.08, 'pink', 'bandpass', bf * 2.1, bf * 0.9, 2.1, vol * 0.85, 0.002, rev);
    playTone(delay, 0.07, 'sine', bf * 1.1, bf * 0.65, vol * 0.36, 0.002, rev * 0.4, 380);
  };
  const playWarDrum = (delay: number, freq: number, dur: number, vol: number, rev = 0.34) =>
    ctx && playWarDrumAt(ctx.currentTime + delay, freq, dur, vol, null, rev);

  function playWeaponSwing(isHeavy: boolean, v: number) {
    const dur = isHeavy ? 0.31 : 0.2, pk = isHeavy ? 0.44 : 0.4;
    const bs = jitter(isHeavy ? 150 : 240, 0.08), es = jitter(isHeavy ? 780 : 1150, 0.08);
    playWhoosh(0, dur, pk, 'pink', 'bandpass', isHeavy ? 1.25 : 1.4, bs, jitter(isHeavy ? 780 : 1320, 0.1), bs * 1.1, (isHeavy ? 0.68 : 0.48) * v, 0.18);
    playWhoosh(0, dur, pk, 'white', 'bandpass', 2.4, es, jitter(isHeavy ? 2250 : 3550, 0.1), es * 0.85, (isHeavy ? 0.22 : 0.16) * v, 0.14);
    playNoise(0.015, dur * 0.65, 'white', 'bandpass', jitter(isHeavy ? 2600 : 3600, 0.08), jitter(isHeavy ? 1400 : 2100, 0.08), 7.5, (isHeavy ? 0.085 : 0.06) * v, dur * 0.24, 0.16);
    playNoise(0, 0.032, 'pink', 'bandpass', jitter(1450, 0.1), 900, 2.2, 0.1 * v, 0.003, 0.08);
  }

  function playKnightDash(v: number) {
    playNoise(0, 0.06, 'pink', 'lowpass', 180, 180, 0.7, 0.28 * v, 0.005, 0.1);
    playWhoosh(0, 0.36, 0.2, 'brown', 'lowpass', 0.6, jitter(260, 0.06), jitter(820, 0.08), jitter(220, 0.06), 0.72 * v, 0.16);
    playWhoosh(0.006, 0.34, 0.22, 'pink', 'bandpass', 0.8, jitter(440, 0.06), jitter(1480, 0.08), jitter(460, 0.06), 0.78 * v, 0.18);
    playWhoosh(0.014, 0.25, 0.26, 'white', 'bandpass', 0.65, jitter(1550, 0.06), jitter(2900, 0.08), jitter(1200, 0.06), 0.24 * v, 0.14);
  }

  function playBowRelease(vol: number) {
    playNoise(0, 0.012, 'white', 'bandpass', jitter(2100, 0.1), 2100, 0.9, vol * 0.22, 0.001, 0.05);
    playNoise(0, 0.044, 'pink', 'bandpass', jitter(280, 0.08), 280, 1.8, vol * 0.44, 0.0015, 0.08);
    playNoise(0, 0.026, 'pink', 'bandpass', jitter(760, 0.08), 760, 1.4, vol * 0.24, 0.001, 0.06);
    if (ctx && bowThrumKS) {
      const t0 = ctx.currentTime, src = ctx.createBufferSource(), lp = makeFilter(ctx, 'lowpass', 255, 0.7), g = ctx.createGain();
      src.buffer = bowThrumKS.buffer; src.playbackRate.setValueAtTime(bowThrumKS.playbackRate * jitter(1, 0.06), t0);
      g.gain.setValueAtTime(vol * 0.48, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.105);
      src.connect(lp).connect(g);
      const send = routeNode(g, t0, 0.07);
      src.onended = () => disconnect(src, lp, g, send);
      src.start(t0); src.stop(t0 + 0.125);
    }
    playNoise(0.012, 0.095, 'white', 'bandpass', jitter(2450, 0.08), 2450, 0.85, vol * 0.15, 0.016, 0.1);
    playNoise(0.018, 0.105, 'pink', 'bandpass', jitter(1400, 0.08), 1400, 0.9, vol * 0.12, 0.02, 0.1);
  }

  function playCatapultLaunch(isPlayerLaunch: boolean, v: number) {
    playNoise(0, 0.045, 'white', 'bandpass', jitter(2200, 0.08), 950, 2.0, 0.28 * v, 0.001, 0.14);
    playWoodThud(0.02, 92, 0.78 * v, 0.34);
    playWarDrum(0.02, 68, 0.38, 0.56 * v, 0.38);
    playTone(0.01, 0.22, 'sawtooth', jitter(112, 0.06), 66, 0.14 * v, 0.012, 0.24, 340);
    playWhoosh(0.04, 0.56, 0.24, 'pink', 'bandpass', 0.9, 280, 1280, 320, 0.72 * v, 0.28);
    playWhoosh(0.06, 0.42, 0.28, 'brown', 'lowpass', 0.7, 180, 520, 140, 0.52 * v, 0.22);
    if (isPlayerLaunch) playChainmail(0.05, 0.14 * v, 3);
  }

  function playBallistaEnter(v: number) {
    playWoodThud(0, 148, 0.42 * v, 0.16);
    playSteelImpact(0.035, jitter(520, 0.05), 0.14, 0.2 * v, 0.16);
    playNoise(0.02, 0.12, 'pink', 'bandpass', 420, 290, 2.4, 0.18 * v, 0.015, 0.12);
    playChainmail(0.04, 0.09 * v, 2);
  }

  function playBallistaExit(v: number) {
    playWoodThud(0, 185, 0.32 * v, 0.12);
    playNoise(0.01, 0.08, 'pink', 'bandpass', 780, 360, 1.8, 0.18 * v, 0.008, 0.1);
    playChainmail(0.02, 0.08 * v, 2);
  }

  function playBallistaFire(v: number) {
    playSteelImpact(0, jitter(640, 0.06), 0.16, 0.34 * v, 0.22);
    playWarDrum(0, 62, 0.32, 0.62 * v, 0.36);
    playWoodThud(0.005, 118, 0.72 * v, 0.24);
    if (ctx && bowThrumKS) {
      const t0 = ctx.currentTime, src = ctx.createBufferSource(), lp = makeFilter(ctx, 'lowpass', 360, 0.85), g = ctx.createGain();
      src.buffer = bowThrumKS.buffer; src.playbackRate.setValueAtTime(bowThrumKS.playbackRate * 0.56 * jitter(1, 0.05), t0);
      g.gain.setValueAtTime(0.76 * v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      src.connect(lp).connect(g);
      const send = routeNode(g, t0, 0.18);
      src.onended = () => disconnect(src, lp, g, send);
      src.start(t0); src.stop(t0 + 0.26);
    }
    playNoise(0, 0.024, 'white', 'highpass', 2400, 2400, 0.8, 0.38 * v, 0.001, 0.14);
    playWhoosh(0.01, 0.32, 0.18, 'pink', 'bandpass', 1.25, 1650, 920, 280, 0.64 * v, 0.26);
    playWhoosh(0.015, 0.28, 0.22, 'white', 'bandpass', 2.0, 3200, 1800, 740, 0.24 * v, 0.2);
  }

  function playBarrelExplode(v: number) {
    playNoise(0, 0.032, 'white', 'highpass', 1800, 1800, 0.7, 0.58 * v, 0.001, 0.26);
    playTone(0, 0.52, 'sine', 96, 28, 0.78 * v, 0.003, 0.45);
    playWarDrum(0, 56, 0.58, 0.82 * v, 0.52);
    playNoise(0, 0.68, 'brown', 'lowpass', 620, 110, 0.8, 0.92 * v, 0.008, 0.58);
    playNoise(0.015, 0.55, 'pink', 'lowpass', 1550, 180, 0.75, 0.76 * v, 0.006, 0.5);
    playNoise(0.01, 0.18, 'pink', 'bandpass', jitter(920, 0.1), 320, 1.4, 0.54 * v, 0.002, 0.34);
    for (let i = 0; i < 4; i++) {
      playWoodThud(0.06 + i * 0.045 + Math.random() * 0.03, 160 + Math.random() * 140, (0.28 - i * 0.04) * v, 0.22);
    }
    playNoise(0.18, 0.42, 'pink', 'bandpass', 720, 260, 1.1, 0.24 * v, 0.04, 0.44);
  }

  function playSpearStick(vol: number) {
    playNoise(0, 0.15, 'brown', 'lowpass', 270, 270, 0.9, vol * 0.78, 0.002, 0.16);
    playTone(0, 0.065, 'sine', 74, 42, vol * 0.34, 0.002, 0.1);
    playNoise(0, 0.038, 'pink', 'bandpass', jitter(1150, 0.08), 1150, 1.2, vol * 0.62, 0.0015, 0.14);
    playNoise(0, 0.022, 'white', 'highpass', 2100, 2100, 0.8, vol * 0.28, 0.001, 0.08);
    playNoise(0.02, 0.022, 'pink', 'bandpass', jitter(1850, 0.1), 1850, 1.8, vol * 0.16, 0.002, 0.08);
    playNoise(0.048, 0.02, 'pink', 'bandpass', jitter(2400, 0.1), 2400, 2.0, vol * 0.1, 0.002, 0.08);
    if (!ctx || !noises) return;
    const t0 = ctx.currentTime + 0.008, t1 = t0 + 0.24;
    const src = ctx.createBufferSource(), f1 = makeFilter(ctx, 'bandpass', jitter(185, 0.06), 4.6), f2 = makeFilter(ctx, 'bandpass', jitter(340, 0.06), 4.0);
    const f2G = ctx.createGain(), sum = ctx.createGain(), vca = ctx.createGain(), trem = ctx.createOscillator(), tremG = ctx.createGain(), env = ctx.createGain();
    src.buffer = noises.pink; f2G.gain.value = 0.55; vca.gain.value = 1;
    trem.type = 'sine'; trem.frequency.setValueAtTime(21, t0); tremG.gain.setValueAtTime(0.45, t0); tremG.gain.exponentialRampToValueAtTime(0.001, t1);
    env.gain.setValueAtTime(0.0001, t0); env.gain.linearRampToValueAtTime(vol * 0.42, t0 + 0.01); env.gain.exponentialRampToValueAtTime(0.0001, t1);
    src.connect(f1).connect(sum); src.connect(f2).connect(f2G).connect(sum); trem.connect(tremG).connect(vca.gain); sum.connect(vca).connect(env);
    const send = routeNode(env, t0, 0.14);
    src.onended = () => disconnect(src, f1, f2, f2G, sum, trem, tremG, vca, env, send);
    trem.start(t0); src.start(t0, Math.random() * Math.max(0, noises.pink.duration - 0.32), 0.26); trem.stop(t1 + 0.02);
  }

  function playKillSound(isPlayerKill: boolean, v: number) {
    if (isPlayerKill) {
      // Ciężkie dobicie + suchy tabor + upadek zbroi na bruk (zero dzwonów i laserowych zjazdów)
      playTone(0, 0.08, 'triangle', jitter(88, 0.05), 62, 0.38, 0.002, 0.14, 210);
      playNoise(0, 0.11, 'pink', 'bandpass', jitter(920, 0.08), 340, 0.95, 0.6, 0.002, 0.16);
      playNoise(0, 0.026, 'white', 'highpass', 2700, 2700, 0.8, 0.22, 0.001, 0.1);
      playTone(0.015, 0.22, 'triangle', 74, 61, 0.42, 0.004, 0.28, 190);
      playNoise(0.015, 0.085, 'pink', 'bandpass', 290, 145, 1.4, 0.36, 0.003, 0.22);
      playChainmail(0.04, 0.22, 5);
      playNoise(0.115, 0.18, 'brown', 'lowpass', jitter(215, 0.08), 90, 0.9, 0.56, 0.005, 0.2);
      playNoise(0.12, 0.13, 'pink', 'bandpass', jitter(860, 0.1), 310, 1.1, 0.26, 0.004, 0.18);
      playChainmail(0.145, 0.15, 3);
    } else {
      playTone(0, 0.07, 'triangle', jitter(84, 0.06), 60, 0.26 * v, 0.003, 0.12, 200);
      playNoise(0, 0.16, 'brown', 'lowpass', jitter(225, 0.08), 95, 0.9, 0.46 * v, 0.004, 0.18);
      playNoise(0, 0.085, 'pink', 'bandpass', jitter(620, 0.1), 240, 1.3, 0.3 * v, 0.003, 0.16);
      playChainmail(0.04, 0.16 * v, 3);
    }
  }

  function playSteelImpact(delay: number, baseFreq: number, dur: number, vol: number, rev = 0.28) {
    if (!ctx || vol <= 0.001) return;
    const t0 = ctx.currentTime + delay;
    for (const [cr, mr, gm, dm] of [[1, 1.47, 1, 0.85], [1.62, 2.71, 0.62, 0.5]]) {
      const f = baseFreq * cr * jitter(1, 0.03), d = Math.max(0.05, dur * dm), t1 = t0 + d;
      const car = ctx.createOscillator(), mod = ctx.createOscillator(), modG = ctx.createGain(), amp = ctx.createGain();
      car.type = 'sine'; car.frequency.setValueAtTime(f, t0); mod.type = 'triangle'; mod.frequency.setValueAtTime(f * mr, t0);
      modG.gain.setValueAtTime(f * 2.1, t0); modG.gain.exponentialRampToValueAtTime(1, t0 + d * 0.28);
      amp.gain.setValueAtTime(0.0001, t0); amp.gain.linearRampToValueAtTime(vol * gm * 0.26, t0 + 0.0015); amp.gain.exponentialRampToValueAtTime(0.0001, t1);
      mod.connect(modG).connect(car.frequency); car.connect(amp);
      const send = routeNode(amp, t0, rev);
      car.onended = () => disconnect(mod, modG, car, amp, send);
      mod.start(t0); car.start(t0); mod.stop(t1 + 0.02); car.stop(t1 + 0.02);
    }
    playNoise(delay, 0.024, 'white', 'highpass', 3800, 3800, 0.8, vol * 0.55, 0.001, rev * 0.45);
    playNoise(delay, 0.085, 'white', 'bandpass', jitter(2600, 0.1), 1250, 2.2, vol * 0.26, 0.002, rev * 0.4);
  }

  function playWarhorn(delay: number, freq: number, dur: number, vol: number, rev = 0.64) {
    if (!ctx || !hornCurve || vol <= 0.001) return;
    const t0 = ctx.currentTime + delay, d = Math.max(0.24, dur), t1 = t0 + d;
    const scoop = Math.min(0.14, d * 0.25), atk = Math.min(0.12, d * 0.26), rel = Math.min(0.38, d * 0.42);
    const oscs: Array<[OscillatorNode, GainNode, number]> = [
      [ctx.createOscillator(), ctx.createGain(), 1], [ctx.createOscillator(), ctx.createGain(), 2], [ctx.createOscillator(), ctx.createGain(), 1],
    ];
    oscs[0][0].type = 'sawtooth'; oscs[0][1].gain.value = 0.56;
    oscs[1][0].type = 'triangle'; oscs[1][1].gain.value = 0.3;
    oscs[2][0].type = 'sawtooth'; oscs[2][0].detune.setValueAtTime(4, t0); oscs[2][1].gain.value = 0.22;
    const pre = ctx.createGain(), drv = ctx.createWaveShaper(), amp = ctx.createGain();
    pre.gain.setValueAtTime(0.18, t0); pre.gain.linearRampToValueAtTime(1.15, t0 + atk); pre.gain.setValueAtTime(0.92, Math.max(t0 + atk, t1 - rel)); pre.gain.exponentialRampToValueAtTime(0.12, t1);
    drv.curve = hornCurve; drv.oversample = '2x';
    const hp = makeFilter(ctx, 'highpass', Math.max(55, freq * 0.55));
    const bell = makeFilter(ctx, 'peaking', Math.min(680, Math.max(320, freq * 3.1)), 2.0, 6.5);
    const lp = makeFilter(ctx, 'lowpass', Math.max(220, freq * 2.1), 1.1);
    lp.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 5.6), t0 + atk * 1.25);
    lp.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.9), t1);
    amp.gain.setValueAtTime(0.0001, t0); amp.gain.linearRampToValueAtTime(vol * 0.56, t0 + atk); amp.gain.setValueAtTime(vol * 0.46, Math.max(t0 + atk, t1 - rel)); amp.gain.exponentialRampToValueAtTime(0.0001, t1);
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.type = 'sine'; lfo.frequency.setValueAtTime(3.4, t0); lfoG.gain.setValueAtTime(0, t0); lfoG.gain.linearRampToValueAtTime(freq * 0.0045, t0 + Math.min(0.34, d * 0.55));
    lfo.connect(lfoG); lfoG.connect(oscs[0][0].frequency); lfoG.connect(oscs[2][0].frequency);
    for (const [o, g, m] of oscs) {
      const tf = freq * m;
      o.frequency.setValueAtTime(tf * 0.91, t0); o.frequency.exponentialRampToValueAtTime(tf, t0 + scoop);
      o.frequency.setValueAtTime(tf, Math.max(t0 + scoop, t1 - rel)); o.frequency.exponentialRampToValueAtTime(tf * 0.985, t1);
      o.connect(g).connect(pre); o.start(t0); o.stop(t1 + 0.04);
    }
    pre.connect(drv).connect(hp).connect(bell).connect(lp).connect(amp);
    const send = routeNode(amp, t0, rev);
    oscs[0][0].onended = () => disconnect(...oscs.flatMap(([o, g]) => [o, g]), lfo, lfoG, pre, drv, hp, bell, lp, amp, send);
    lfo.start(t0); lfo.stop(t1 + 0.04);
    playNoise(delay, Math.min(0.14, d * 0.4), 'pink', 'bandpass', freq * 2.6, freq * 2.6, 1.6, vol * 0.28, 0.022, rev * 0.6);
    playNoise(delay, d * 0.94, 'pink', 'bandpass', Math.min(1800, freq * 4.2), Math.min(1800, freq * 4.2), 1.1, vol * 0.15, atk * 0.9, rev * 0.7);
  }

  const playIronBell = (delay: number, freq: number, dur: number, vol: number, rev = 0.56) => {
    for (const [r, g, d] of [[0.5, 0.58, 1], [1, 0.72, 0.88], [1.189, 0.54, 0.74], [1.498, 0.36, 0.6], [2, 0.42, 0.48], [2.756, 0.2, 0.3]]) {
      playTone(delay, dur * d, 'sine', freq * r, freq * r * 0.996, vol * g * 0.45, 0.004, rev);
    }
    playNoise(delay, 0.055, 'pink', 'bandpass', 620, 260, 1.4, vol * 0.38, 0.002, rev * 0.6);
  };

  function playEvent(ev: FeedbackEvent, lx: number, ly: number, lz: number) {
    if (isSfxOff() || !ctx || ctx.state !== 'running') return;
    const isGlobal = ['flag_score', 'flag_pickup', 'flag_drop', 'flag_return', 'match_end'].includes(ev.kind);
    const playerIn = Boolean(ev.attackerIsPlayer || ev.targetIsPlayer);
    const maxDist = ev.kind === 'barrel_explode' ? BARREL_MAX_HEAR_DIST : MAX_HEAR_DIST;
    let v = 1;
    if (!isGlobal && !playerIn) {
      const dist = Math.hypot(ev.x - lx, ev.y - ly, ev.z - lz);
      if (dist > maxDist) return;
      const lin = Math.max(0, Math.min(1, 1 - (dist - FULL_VOL_DIST) / (maxDist - FULL_VOL_DIST)));
      v = lin * lin * (ev.kind === 'barrel_explode' ? 1.0 : 0.82);
      if (v < 0.04) return;
      const nowMs = performance.now();
      if (nowMs - (lastPlayed.get(ev.kind) ?? 0) < (THROTTLE_MS[ev.kind] ?? 65)) return;
      lastPlayed.set(ev.kind, nowMs);
    }

    switch (ev.kind) {
      case 'swing': playWeaponSwing(Boolean(ev.isHeavy), v); break;
      case 'dash_start': playKnightDash(v); break;
      case 'catapult_launch': playCatapultLaunch(Boolean(ev.attackerIsPlayer), v); break;
      case 'ballista_enter': playBallistaEnter(v); break;
      case 'ballista_exit': playBallistaExit(v); break;
      case 'ballista_fire': playBallistaFire(v); break;
      case 'barrel_explode': playBarrelExplode(v); break;
      case 'spear_throw':
        playNoise(0, 0.028, 'pink', 'bandpass', jitter(1650, 0.08), 900, 1.8, 0.22 * v, 0.002, 0.1);
        playNoise(0, 0.4, 'pink', 'bandpass', jitter(1250, 0.08), jitter(260, 0.08), 1.6, 0.68 * v, 0.024, 0.22);
        playNoise(0.012, 0.36, 'white', 'bandpass', jitter(2850, 0.08), jitter(980, 0.08), 3.1, 0.24 * v, 0.022, 0.22);
        playNoise(0.11, 0.32, 'pink', 'bandpass', jitter(920, 0.08), jitter(360, 0.08), 2.1, 0.26 * v, 0.035, 0.24);
        break;
      case 'spear_stick': playSpearStick(v); break;
      case 'spear_pickup':
        playNoise(0, 0.085, 'pink', 'bandpass', 920, 440, 1.5, 0.24 * v, 0.006, 0.1);
        playNoise(0.03, 0.12, 'white', 'bandpass', 2400, 3900, 3.2, 0.11 * v, 0.01, 0.14);
        playWoodThud(0.01, 210, 0.16 * v, 0.08);
        break;
      case 'shoot_arrow': playBowRelease(0.36 * v); break;
      case 'arrow_stick':
        playNoise(0, 0.014, 'white', 'bandpass', jitter(1950, 0.08), 1950, 1.1, 0.34 * v, 0.001, 0.06);
        playNoise(0, 0.048, 'pink', 'bandpass', jitter(320, 0.08), 320, 2.5, 0.58 * v, 0.0015, 0.11);
        playNoise(0, 0.068, 'brown', 'lowpass', 240, 240, 0.8, 0.45 * v, 0.002, 0.12);
        playNoise(0.004, 0.036, 'pink', 'bandpass', jitter(620, 0.08), 620, 3.8, 0.24 * v, 0.002, 0.08);
        playNoise(0.032, 0.016, 'pink', 'bandpass', jitter(1100, 0.1), 1100, 2.2, 0.12 * v, 0.002, 0.06);
        playNoise(0.064, 0.014, 'pink', 'bandpass', jitter(860, 0.1), 860, 2.4, 0.07 * v, 0.002, 0.06);
        break;
      case 'cast_bolt':
        playNoise(0, 0.22, 'pink', 'bandpass', jitter(640), jitter(200), 1.15, 0.42 * v, 0.022, 0.3);
        playNoise(0.01, 0.12, 'white', 'bandpass', 1900, 820, 1.8, 0.14 * v, 0.01, 0.26);
        playTone(0, 0.18, 'triangle', jitter(122), 64, 0.11 * v, 0.016, 0.26, 320);
        break;
      case 'magic_blast':
        playWarDrum(0, 74, 0.3, 0.44 * v, 0.4);
        playNoise(0, 0.26, 'pink', 'lowpass', 1100, 150, 0.9, 0.52 * v, 0.006, 0.42);
        playNoise(0.02, 0.16, 'white', 'bandpass', 1800, 480, 1.4, 0.18 * v, 0.006, 0.34);
        break;
      case 'cast_frost':
        playNoise(0, 0.3, 'white', 'bandpass', 920, 2800, 2.6, 0.16 * v, 0.03, 0.4);
        playNoise(0, 0.28, 'pink', 'bandpass', 420, 720, 1.6, 0.3 * v, 0.035, 0.36);
        playTone(0.03, 0.2, 'sine', 1640, 1520, 0.035 * v, 0.018, 0.4);
        playTone(0.06, 0.18, 'sine', 2480, 2290, 0.025 * v, 0.015, 0.4);
        break;
      case 'frost_blast':
        playWarDrum(0, 82, 0.32, 0.44 * v, 0.42);
        playNoise(0, 0.4, 'white', 'bandpass', 2800, 960, 1.4, 0.26 * v, 0.006, 0.44);
        for (let i = 0; i < 6; i++) { const f = 3200 + Math.random() * 3800; playNoise(i * 0.024 + Math.random() * 0.016, 0.042, 'white', 'bandpass', f, f * 0.72, 3.6, (0.22 - i * 0.025) * v, 0.002, 0.34); }
        break;
      case 'hit':
        if (ev.isBlocked) {
          if (ev.role === 'knight') {
            playNoise(0, 0.095, 'pink', 'bandpass', jitter(320, 0.08), 130, 2.2, 0.72 * v, 0.002, 0.18);
            playNoise(0, 0.04, 'pink', 'bandpass', jitter(980, 0.1), 420, 1.8, 0.42 * v, 0.0015, 0.12);
            playTone(0, 0.075, 'sine', jitter(112, 0.06), 54, 0.34 * v, 0.002, 0.1);
            playSteelImpact(0.003, jitter(620, 0.06), 0.16, 0.22 * v, 0.2);
          } else if (ev.role === 'mage') {
            playNoise(0, 0.14, 'white', 'bandpass', 2100, 980, 2.4, 0.2 * v, 0.003, 0.34);
            playTone(0, 0.2, 'sine', 640, 480, 0.09 * v, 0.003, 0.38);
            playTone(0, 0.16, 'sine', 1320, 1080, 0.05 * v, 0.003, 0.38);
          } else playSteelImpact(0, jitter(840, 0.08), 0.22, 0.42 * v, 0.28);
        } else {
          const h = Boolean(ev.isHeavy);
          playTone(0, h ? 0.12 : 0.08, 'sine', h ? 98 : 118, h ? 36 : 46, (h ? 0.58 : 0.4) * v, 0.002, 0.12);
          playNoise(0, h ? 0.11 : 0.068, 'pink', 'bandpass', jitter(h ? 1450 : 1750, 0.1), 460, 1.25, (h ? 0.58 : 0.4) * v, 0.002, 0.16);
          playNoise(0, h ? 0.045 : 0.028, 'white', 'highpass', 2900, 2900, 0.8, (h ? 0.24 : 0.16) * v, 0.001, 0.1);
          playChainmail(0.01, (h ? 0.1 : 0.06) * v, h ? 3 : 1);
          if (ev.isFreeze) for (let i = 0; i < 4; i++) { const f = 3300 + Math.random() * 2900; playNoise(i * 0.03, 0.04, 'white', 'bandpass', f, f * 0.78, 3.8, 0.18 * v, 0.002, 0.34); }
        }
        break;
      case 'guard_break':
        playTone(0, 0.22, 'sine', 105, 38, 0.62 * v, 0.002, 0.25);
        playSteelImpact(0, 410, 0.42, 0.52 * v, 0.42);
        playNoise(0, 0.2, 'pink', 'bandpass', 920, 210, 1.4, 0.6 * v, 0.002, 0.32);
        playChainmail(0.02, 0.18 * v, 4);
        break;
      case 'kill': playKillSound(Boolean(ev.attackerIsPlayer), v); break;
      case 'jump': playNoise(0, 0.1, 'pink', 'bandpass', 360, 170, 1.2, 0.24 * v, 0.008, 0.1); playChainmail(0.01, 0.05 * v, 1); break;
      case 'land': playTone(0, 0.09, 'sine', 92, 48, 0.24 * v, 0.002, 0.1); playNoise(0, 0.11, 'pink', 'lowpass', 380, 120, 0.9, 0.32 * v, 0.003, 0.12); playChainmail(0.015, 0.07 * v, 2); break;
      case 'flag_pickup': {
        const fv = playerIn ? 0.4 : 0.29;
        playWarDrum(0, 73.42, 0.4, fv * 0.68, 0.42); playWarhorn(0, 110, 0.56, fv * 0.66, 0.56);
        playWarDrum(0.54, 73.42, 0.48, fv * 0.72, 0.48); playWarhorn(0.54, 146.83, 1.15, fv * 0.7, 0.62);
        break;
      }
      case 'flag_drop': playWoodThud(0, 118, 0.36, 0.24); playIronBell(0.02, 110, 0.95, 0.28, 0.58); break;
      case 'flag_return': playWarhorn(0, 110, 0.38, 0.38, 0.6); playWarhorn(0.34, 146.83, 0.62, 0.42, 0.66); break;
      case 'flag_score':
        playWarDrum(0, 73.42, 0.46, 0.58, 0.52); playWarhorn(0, 146.83, 0.48, 0.44, 0.68);
        playWarhorn(0.44, 174.61, 0.48, 0.46, 0.7); playWarDrum(0.88, 73.42, 0.72, 0.62, 0.58); playWarhorn(0.88, 220, 1.2, 0.5, 0.76);
        break;
      case 'match_end':
        if (ev.isVictory) {
          playWarDrum(0, 73.42, 0.55, 0.62, 0.54); playWarhorn(0, 146.83, 0.58, 0.44, 0.7); playWarhorn(0.54, 164.81, 0.58, 0.44, 0.72);
          playWarDrum(1.08, 73.42, 0.9, 0.68, 0.6); playWarhorn(1.08, 146.83, 1.5, 0.42, 0.8); playWarhorn(1.12, 220, 1.5, 0.42, 0.8); playIronBell(1.12, 293.66, 1.6, 0.24, 0.72);
        } else {
          playIronBell(0, 110, 1.6, 0.38, 0.7); playWarhorn(0.06, 110, 0.78, 0.42, 0.74); playWarhorn(0.82, 87.31, 0.82, 0.4, 0.74);
          playWarDrum(0.82, 65.41, 0.75, 0.48, 0.6); playWarhorn(1.6, 73.42, 1.38, 0.44, 0.8); playIronBell(1.64, 73.42, 1.7, 0.32, 0.76);
        }
        break;
    }
  }

  return {
    playEvent, unlock: initContext,
    isMuted: () => muted, setMuted, isSfxMuted: () => muted, setSfxMuted: setMuted,
    getVolume: () => volume, setVolume, getSfxVolume: () => volume, setSfxVolume: setVolume,
    isMusicMuted: () => musicMuted, setMusicMuted, getMusicVolume: () => musicVolume, setMusicVolume,
    setAdMuted: (next) => { adMuted = next; syncPower(); },
    setBackgroundMuted: (next) => { bgMuted = next; syncPower(); },
  };
}