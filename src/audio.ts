import { getSaveData, subscribeSave, updateSettings } from './saveService';
import type { FeedbackEvent } from './types';

export interface AudioSystem {
  playEvent: (ev: FeedbackEvent, listenerX: number, listenerY: number, listenerZ: number) => void;
  unlock: () => void;
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setAdMuted: (muted: boolean) => void;
  setBackgroundMuted: (muted: boolean) => void;
}

const MAX_HEAR_DIST = 36;
const FULL_VOL_DIST = 3.5;
const MASTER_VOLUME = 0.68;

const ICON_SOUND_ON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
  '<path d="M15.5 8.5a5 5 0 0 1 0 7"/>' +
  '<path d="M19 5a9 9 0 0 1 0 14"/>' +
  '</svg>';

const ICON_SOUND_OFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
  '<line x1="23" y1="9" x2="17" y2="15"/>' +
  '<line x1="17" y1="9" x2="23" y2="15"/>' +
  '</svg>';

const THROTTLE_MS: Partial<Record<FeedbackEvent['kind'], number>> = {
  swing: 95,
  shoot_arrow: 90,
  arrow_stick: 110,
  spear_stick: 100,
  cast_bolt: 110,
  magic_blast: 110,
  hit: 70,
  land: 160,
  jump: 180,
};

function jitter(base: number, pct = 0.08): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

function createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  let peak = 0.001;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.085 * white) / 1.085;
    data[i] = last;
    const abs = Math.abs(last);
    if (abs > peak) peak = abs;
  }
  const scale = 0.85 / peak;
  for (let i = 0; i < len; i++) {
    data[i] *= scale;
  }
  return buf;
}

function createCourtyardImpulse(ctx: AudioContext, seconds = 1.65): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);

  const earlyTaps: Array<[number, number, number]> = [
    [0.017, 0.42, 0.25],
    [0.031, 0.24, 0.4],
    [0.049, 0.3, 0.22],
    [0.073, 0.18, 0.28],
    [0.108, 0.13, 0.16],
  ];

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const decay = Math.pow(1 - t, 2.85) * 0.52;
      const raw = (Math.random() * 2 - 1) * decay;
      lp = lp * 0.72 + raw * 0.28;
      out[i] = lp;
    }
    for (const [sec, lGain, rGain] of earlyTaps) {
      const idx = Math.floor(sec * ctx.sampleRate);
      if (idx < len) {
        const g = ch === 0 ? lGain : rGain;
        out[idx] += g;
        if (idx + 1 < len) out[idx + 1] += g * 0.5;
        if (idx + 2 < len) out[idx + 2] += g * 0.25;
      }
    }
  }
  return buf;
}

function createWarmCurve(drive = 1.65): Float32Array<ArrayBuffer> {
  const samples = 256;
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

export function createAudioSystem(): AudioSystem {
  const initialSettings = getSaveData().settings;

  let ctx: AudioContext | null = null;
  let dryBus: GainNode | null = null;
  let reverbIn: GainNode | null = null;
  let masterGain: GainNode | null = null;
  let whiteNoise: AudioBuffer | null = null;
  let brownNoise: AudioBuffer | null = null;
  let muted = initialSettings.muted;
  let volume = initialSettings.volume;
  let adMuted = false;
  let bgMuted = false;
  let tabHidden = document.visibilityState === 'hidden';
  let silentUnlocked = false;
  const lastPlayed = new Map<string, number>();

  function isForcedSilent(): boolean {
    return adMuted || tabHidden || bgMuted;
  }

  function isEffectivelyMuted(): boolean {
    return muted || isForcedSilent() || volume <= 0.001;
  }

  function applyMasterGain() {
    if (!masterGain || !ctx) return;
    const target = isEffectivelyMuted() ? 0 : MASTER_VOLUME * volume;
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
  }

  function syncAudioPowerState() {
    if (!ctx) return;
    const state = ctx.state as string;
    if (isForcedSilent()) {
      applyMasterGain();
      if (state === 'running') {
        ctx.suspend().catch(() => {});
      }
      return;
    }
    applyMasterGain();
    if (!muted && volume > 0.001) {
      resumeIfNeeded();
    }
  }

  function resumeIfNeeded() {
    if (!ctx || isForcedSilent()) return;
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    if (!silentUnlocked && ctx.state === 'running') {
      silentUnlocked = true;
      try {
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
    }
  }

  function initContext() {
    if (isForcedSilent()) return;
    if (ctx) {
      resumeIfNeeded();
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();

    dryBus = ctx.createGain();
    dryBus.gain.value = 1.0;

    reverbIn = ctx.createGain();
    reverbIn.gain.value = 1.0;

    const convolver = ctx.createConvolver();
    convolver.buffer = createCourtyardImpulse(ctx, 1.65);

    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.42;

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 7800;
    warmthFilter.Q.value = 0.5;

    const saturator = ctx.createWaveShaper();
    saturator.curve = createWarmCurve(1.6);
    saturator.oversample = '2x';

    masterGain = ctx.createGain();
    masterGain.gain.value = isEffectivelyMuted() ? 0 : MASTER_VOLUME * volume;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -13;
    compressor.knee.value = 20;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    dryBus.connect(warmthFilter);
    reverbIn.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(warmthFilter);
    warmthFilter.connect(saturator);
    saturator.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    whiteNoise = createWhiteNoiseBuffer(ctx, 1.6);
    brownNoise = createBrownNoiseBuffer(ctx, 1.6);

    resumeIfNeeded();
  }

  // Corner mute toggle (position & compact touch layout live in style.css)
  const muteBtn = document.createElement('button');
  muteBtn.id = 'mute-btn';
  muteBtn.className = 'mute-btn';
  muteBtn.type = 'button';
  muteBtn.title = 'Toggle Sound (M)';
  muteBtn.setAttribute('aria-label', 'Toggle Sound');

  function updateMuteUi() {
    const off = muted || volume <= 0.001;
    muteBtn.innerHTML =
      (off ? ICON_SOUND_OFF : ICON_SOUND_ON) +
      `<span class="mute-label">${off ? 'SFX OFF · M' : 'SFX ON · M'}</span>`;
    muteBtn.classList.toggle('is-muted', off);
    muteBtn.setAttribute('aria-pressed', String(off));
    applyMasterGain();
  }

  function setMuted(next: boolean) {
    muted = next;
    updateSettings({ muted });
    updateMuteUi();
    if (!muted && !isForcedSilent()) initContext();
  }

  function setVolume(next: number) {
    volume = Math.max(0, Math.min(1, next));
    updateSettings({ volume });
    updateMuteUi();
  }

  function setAdMuted(next: boolean) {
    adMuted = next;
    syncAudioPowerState();
  }

  function setBackgroundMuted(next: boolean) {
    bgMuted = next;
    syncAudioPowerState();
  }

  subscribeSave((snapshot) => {
    const nextMuted = snapshot.settings.muted;
    const nextVol = snapshot.settings.volume;
    if (nextMuted !== muted || nextVol !== volume) {
      muted = nextMuted;
      volume = nextVol;
      updateMuteUi();
    }
  });

  updateMuteUi();
  document.body.appendChild(muteBtn);

  for (const evt of ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'mouseup']) {
    muteBtn.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  }
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    initContext();
    if (muted && volume <= 0.001) {
      updateSettings({ muted: false, volume: 0.7 });
    } else {
      setMuted(!muted);
    }
    muteBtn.blur();
  });

  window.addEventListener('pointerdown', initContext, { passive: true });
  window.addEventListener('touchend', initContext, { passive: true });
  window.addEventListener('click', initContext, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!isForcedSilent()) initContext();
    if (e.code === 'KeyM' && !e.repeat) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      setMuted(!muted);
    }
  });

  document.addEventListener('visibilitychange', () => {
    tabHidden = document.visibilityState === 'hidden';
    syncAudioPowerState();
  });
  window.addEventListener('pagehide', () => {
    tabHidden = true;
    syncAudioPowerState();
  });
  window.addEventListener('pageshow', () => {
    tabHidden = document.visibilityState === 'hidden';
    syncAudioPowerState();
  });

  function routeNode(
    node: AudioNode,
    t0: number,
    reverbAmount: number
  ): GainNode | null {
    if (!ctx || !dryBus || !reverbIn) return null;
    node.connect(dryBus);
    if (reverbAmount > 0.01) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(reverbAmount, t0);
      node.connect(send);
      send.connect(reverbIn);
      return send;
    }
    return null;
  }

  function disconnectSafely(...nodes: Array<AudioNode | null | undefined>) {
    for (const n of nodes) {
      if (!n) continue;
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
  }

  function playTone(
    delay: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    vol: number,
    attack = 0.004,
    reverb = 0.14,
    lpFreq?: number
  ) {
    if (!ctx || !dryBus || vol <= 0.001) return;
    const t0 = ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    const t1 = t0 + dur;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), t0);
    if (Math.abs(freqEnd - freqStart) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t1);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(attack, dur * 0.45));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    let filter: BiquadFilterNode | null = null;
    if (lpFreq) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lpFreq, t0);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    const send = routeNode(gain, t0, reverb);
    osc.onended = () => disconnectSafely(osc, filter, gain, send);
    osc.start(t0);
    osc.stop(t1 + 0.03);
  }

  function playNoise(
    delay: number,
    duration: number,
    source: 'white' | 'brown',
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    vol: number,
    attack = 0.006,
    reverb = 0.18
  ) {
    if (!ctx || !dryBus || vol <= 0.001) return;
    const buf = source === 'brown' ? brownNoise : whiteNoise;
    if (!buf) return;

    const t0 = ctx.currentTime + delay;
    const dur = Math.max(0.018, duration);
    const t1 = t0 + dur;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    if (Math.abs(freqEnd - freqStart) > 1) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t1);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(attack, dur * 0.45));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(filter);
    filter.connect(gain);
    const send = routeNode(gain, t0, reverb);
    src.onended = () => disconnectSafely(src, filter, gain, send);

    const maxOffset = Math.max(0, buf.duration - dur - 0.06);
    src.start(t0, Math.random() * maxOffset, dur + 0.03);
  }

  function playSteelClang(delay: number, baseFreq: number, duration: number, vol: number, reverb = 0.34) {
    const partials: Array<[number, number, number]> = [
      [1.0, 1.0, 0.72],
      [1.47, 0.72, 0.56],
      [2.09, 0.52, 0.42],
      [2.87, 0.35, 0.32],
      [3.84, 0.24, 0.2],
    ];
    for (const [ratio, gainMult, decayMult] of partials) {
      const f = baseFreq * ratio * (1 + (Math.random() - 0.5) * 0.03);
      playTone(
        delay,
        duration * decayMult,
        'sine',
        f,
        f * 0.992,
        vol * gainMult * 0.42,
        0.0015,
        reverb
      );
    }
    playNoise(delay, 0.038, 'white', 'bandpass', baseFreq * 3.8, baseFreq * 2.1, 2.1, vol * 0.52, 0.0015, reverb * 0.6);
  }

  function playWoodThud(delay: number, baseFreq: number, vol: number, reverb = 0.22) {
    playTone(delay, 0.11, 'triangle', baseFreq * 1.48, baseFreq * 0.58, vol * 0.78, 0.002, reverb * 0.6, 520);
    playNoise(delay, 0.085, 'brown', 'bandpass', baseFreq * 2.6, baseFreq * 0.95, 1.9, vol * 0.95, 0.002, reverb);
  }

  function playChainmailRattle(delay: number, vol: number, ticks = 3) {
    for (let i = 0; i < ticks; i++) {
      const d = delay + i * (0.015 + Math.random() * 0.022);
      const f = 3600 + Math.random() * 2600;
      playNoise(d, 0.024, 'white', 'bandpass', f, f * 0.85, 3.8, vol * (0.65 + Math.random() * 0.35), 0.002, 0.18);
    }
  }

  function playWarDrum(delay: number, freq: number, duration: number, vol: number, reverb = 0.42) {
    playTone(delay, duration, 'sine', freq * 1.65, freq * 0.62, vol * 0.95, 0.005, reverb * 0.55);
    playTone(delay, duration * 0.6, 'triangle', freq * 1.15, freq * 0.72, vol * 0.4, 0.004, reverb * 0.4, 280);
    playNoise(delay, 0.14, 'brown', 'lowpass', 460, 120, 0.9, vol * 0.62, 0.004, reverb);
  }

  function playWarhorn(delay: number, freq: number, duration: number, vol: number, reverb = 0.68) {
    if (!ctx || !dryBus || vol <= 0.001) return;
    const t0 = ctx.currentTime + delay;
    const dur = Math.max(0.18, duration);
    const t1 = t0 + dur;
    const attack = Math.min(0.11, dur * 0.28);
    const release = Math.min(0.32, dur * 0.42);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.max(140, freq * 1.7), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 4.5), t0 + attack * 1.35);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, freq * 2.1), t1);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(vol * 0.42, t0 + attack);
    amp.gain.setValueAtTime(vol * 0.36, Math.max(t0 + attack, t1 - release));
    amp.gain.exponentialRampToValueAtTime(0.0001, t1);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 4.6;
    lfoGain.gain.value = freq * 0.007;
    lfo.connect(lfoGain);

    const detunes = [-8, 0, 9];
    const oscs: OscillatorNode[] = [];
    for (const cents of detunes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(cents, t0);
      lfoGain.connect(osc.frequency);
      osc.connect(filter);
      oscs.push(osc);
      osc.start(t0);
      osc.stop(t1 + 0.04);
    }

    lfo.start(t0);
    lfo.stop(t1 + 0.04);

    filter.connect(amp);
    const send = routeNode(amp, t0, reverb);
    oscs[0].onended = () => disconnectSafely(lfo, lfoGain, ...oscs, filter, amp, send);

    playNoise(delay, dur * 0.92, 'brown', 'bandpass', freq * 2.8, freq * 2.2, 2.2, vol * 0.16, attack, reverb * 0.8);
  }

  function playIronBell(delay: number, freq: number, duration: number, vol: number, reverb = 0.62) {
    const partials: Array<[number, number, number]> = [
      [0.5, 0.58, 1.0],
      [1.0, 0.72, 0.88],
      [1.189, 0.54, 0.74],
      [1.498, 0.36, 0.6],
      [2.0, 0.42, 0.48],
      [2.756, 0.2, 0.3],
    ];
    for (const [ratio, g, d] of partials) {
      playTone(delay, duration * d, 'sine', freq * ratio, freq * ratio * 0.996, vol * g * 0.45, 0.004, reverb);
    }
    playNoise(delay, 0.06, 'brown', 'bandpass', 620, 260, 1.4, vol * 0.45, 0.002, reverb * 0.7);
  }

  function playBowTwang(delay: number, vol: number) {
    const stringF = jitter(112, 0.07);
    playTone(delay, 0.16, 'sawtooth', stringF * 1.18, stringF * 0.86, vol * 0.36, 0.002, 0.15, 620);
    playTone(delay, 0.09, 'triangle', jitter(210), 108, vol * 0.26, 0.002, 0.12, 480);
    playNoise(delay + 0.008, 0.13, 'white', 'bandpass', jitter(2800), jitter(4600), 2.2, vol * 0.28, 0.004, 0.14);
    playNoise(delay, 0.09, 'brown', 'bandpass', 760, 320, 1.5, vol * 0.25, 0.003, 0.14);
  }

  function playEvent(ev: FeedbackEvent, lx: number, ly: number, lz: number) {
    if (isEffectivelyMuted() || !ctx || ctx.state !== 'running') return;

    const isGlobal =
      ev.kind === 'flag_score' ||
      ev.kind === 'flag_pickup' ||
      ev.kind === 'flag_drop' ||
      ev.kind === 'flag_return' ||
      ev.kind === 'match_end';
    const involvingPlayer = Boolean(ev.attackerIsPlayer || ev.targetIsPlayer);

    let volScale = 1.0;
    if (!isGlobal && !involvingPlayer) {
      const dist = Math.hypot(ev.x - lx, ev.y - ly, ev.z - lz);
      if (dist > MAX_HEAR_DIST) return;
      const lin = Math.max(0, Math.min(1, 1 - (dist - FULL_VOL_DIST) / (MAX_HEAR_DIST - FULL_VOL_DIST)));
      volScale = lin * lin * 0.82;
      if (volScale < 0.04) return;

      const minGap = THROTTLE_MS[ev.kind] ?? 65;
      const nowMs = performance.now();
      const prev = lastPlayed.get(ev.kind) ?? 0;
      if (nowMs - prev < minGap) return;
      lastPlayed.set(ev.kind, nowMs);
    }

    switch (ev.kind) {
      case 'swing': {
        const heavy = Boolean(ev.isHeavy);
        playNoise(
          0,
          heavy ? 0.23 : 0.15,
          'brown',
          'bandpass',
          jitter(heavy ? 360 : 540),
          jitter(heavy ? 125 : 210),
          1.35,
          (heavy ? 0.56 : 0.36) * volScale,
          0.018,
          0.16
        );
        playNoise(
          0.015,
          heavy ? 0.14 : 0.09,
          'white',
          'bandpass',
          jitter(heavy ? 2100 : 2800),
          jitter(heavy ? 1100 : 1550),
          2.8,
          (heavy ? 0.09 : 0.065) * volScale,
          0.015,
          0.18
        );
        break;
      }

      case 'dash_start': {
        playWarDrum(0, 82, 0.28, 0.52 * volScale, 0.3);
        playNoise(0, 0.34, 'brown', 'bandpass', 580, 150, 1.0, 0.65 * volScale, 0.025, 0.28);
        playChainmailRattle(0.01, 0.18 * volScale, 4);
        playChainmailRattle(0.11, 0.14 * volScale, 3);
        break;
      }

      case 'spear_throw': {
        playNoise(0, 0.24, 'brown', 'bandpass', jitter(860), jitter(260), 1.8, 0.55 * volScale, 0.012, 0.2);
        playNoise(0.01, 0.22, 'white', 'bandpass', jitter(1950), jitter(960), 3.4, 0.14 * volScale, 0.015, 0.2);
        break;
      }

      case 'spear_stick': {
        playWoodThud(0, jitter(128), 0.34 * volScale, 0.22);
        playNoise(0.01, 0.08, 'brown', 'lowpass', 420, 140, 1.0, 0.28 * volScale, 0.004, 0.18);
        break;
      }

      case 'spear_pickup': {
        playNoise(0, 0.09, 'brown', 'bandpass', 920, 440, 1.5, 0.26 * volScale, 0.006, 0.12);
        playNoise(0.03, 0.13, 'white', 'bandpass', 2400, 3900, 3.2, 0.12 * volScale, 0.01, 0.18);
        playWoodThud(0.01, 210, 0.18 * volScale, 0.1);
        break;
      }

      case 'shoot_arrow': {
        playBowTwang(0, 0.48 * volScale);
        break;
      }

      case 'arrow_stick': {
        playTone(0, 0.06, 'triangle', jitter(275), 115, 0.16 * volScale, 0.002, 0.14, 720);
        playNoise(0, 0.055, 'brown', 'bandpass', jitter(1120), 420, 2.2, 0.28 * volScale, 0.002, 0.14);
        break;
      }

      case 'volley_start': {
        playNoise(0, 0.18, 'brown', 'bandpass', 480, 760, 2.8, 0.28 * volScale, 0.02, 0.14);
        playWarhorn(0.02, 146.83, 0.42, 0.34 * volScale, 0.42);
        break;
      }

      case 'cast_bolt': {
        playNoise(0, 0.22, 'brown', 'bandpass', jitter(580), jitter(190), 1.15, 0.46 * volScale, 0.022, 0.34);
        playNoise(0.01, 0.12, 'white', 'bandpass', 1800, 820, 1.8, 0.12 * volScale, 0.01, 0.28);
        playTone(0, 0.19, 'sawtooth', jitter(118), 64, 0.1 * volScale, 0.016, 0.3, 310);
        break;
      }

      case 'magic_blast': {
        playWarDrum(0, 74, 0.32, 0.46 * volScale, 0.44);
        playNoise(0, 0.28, 'brown', 'lowpass', 920, 140, 0.9, 0.56 * volScale, 0.006, 0.48);
        playNoise(0.02, 0.18, 'white', 'bandpass', 1650, 480, 1.4, 0.18 * volScale, 0.006, 0.38);
        break;
      }

      case 'cast_frost': {
        playNoise(0, 0.32, 'white', 'bandpass', 880, 2600, 2.6, 0.16 * volScale, 0.03, 0.45);
        playNoise(0, 0.3, 'brown', 'bandpass', 380, 680, 1.6, 0.34 * volScale, 0.035, 0.42);
        playTone(0.03, 0.22, 'sine', 1640, 1520, 0.038 * volScale, 0.018, 0.45);
        playTone(0.06, 0.2, 'sine', 2480, 2290, 0.028 * volScale, 0.015, 0.45);
        break;
      }

      case 'frost_blast': {
        playWarDrum(0, 82, 0.36, 0.48 * volScale, 0.48);
        playNoise(0, 0.44, 'white', 'bandpass', 2600, 920, 1.4, 0.26 * volScale, 0.006, 0.52);
        for (let i = 0; i < 6; i++) {
          const d = i * 0.026 + Math.random() * 0.018;
          const f = 2900 + Math.random() * 3800;
          playNoise(d, 0.048, 'white', 'bandpass', f, f * 0.72, 3.6, (0.24 - i * 0.025) * volScale, 0.002, 0.42);
          if (i % 2 === 0) {
            playTone(d, 0.16, 'sine', f * 0.62, f * 0.58, 0.042 * volScale, 0.002, 0.46);
          }
        }
        break;
      }

      case 'hit': {
        if (ev.isBlocked) {
          if (ev.role === 'knight') {
            playWoodThud(0, jitter(145), 0.44 * volScale, 0.24);
            playSteelClang(0.004, jitter(560, 0.07), 0.22, 0.28 * volScale, 0.3);
            playChainmailRattle(0.015, 0.09 * volScale, 2);
          } else if (ev.role === 'mage') {
            playNoise(0, 0.14, 'white', 'bandpass', 2100, 980, 2.4, 0.2 * volScale, 0.003, 0.38);
            playTone(0, 0.22, 'sine', 640, 480, 0.1 * volScale, 0.003, 0.44);
            playTone(0, 0.18, 'sine', 1320, 1080, 0.06 * volScale, 0.003, 0.44);
          } else {
            playSteelClang(0, jitter(840, 0.09), 0.24, 0.36 * volScale, 0.34);
          }
        } else {
          const heavy = Boolean(ev.isHeavy);
          playWarDrum(0, heavy ? 96 : 124, heavy ? 0.22 : 0.13, (heavy ? 0.62 : 0.4) * volScale, 0.22);
          playNoise(
            0,
            heavy ? 0.17 : 0.1,
            'brown',
            'bandpass',
            jitter(heavy ? 660 : 880),
            190,
            1.15,
            (heavy ? 0.56 : 0.36) * volScale,
            0.003,
            0.22
          );
          playNoise(
            0,
            heavy ? 0.08 : 0.045,
            'white',
            'bandpass',
            heavy ? 1850 : 2100,
            780,
            1.8,
            (heavy ? 0.22 : 0.14) * volScale,
            0.002,
            0.16
          );
          playChainmailRattle(0.012, (heavy ? 0.15 : 0.09) * volScale, heavy ? 4 : 2);

          if (ev.isFreeze) {
            for (let i = 0; i < 4; i++) {
              const d = i * 0.032;
              const f = 3100 + Math.random() * 2900;
              playNoise(d, 0.045, 'white', 'bandpass', f, f * 0.78, 3.8, 0.2 * volScale, 0.002, 0.4);
            }
            playTone(0, 0.38, 'sine', 1240, 1120, 0.065 * volScale, 0.005, 0.48);
          }
        }
        break;
      }

      case 'guard_break': {
        playWarDrum(0, 78, 0.36, 0.66 * volScale, 0.46);
        playSteelClang(0, 390, 0.48, 0.46 * volScale, 0.48);
        playNoise(0, 0.22, 'brown', 'bandpass', 1120, 260, 1.35, 0.58 * volScale, 0.002, 0.38);
        playNoise(0.035, 0.16, 'white', 'bandpass', 1950, 640, 1.9, 0.28 * volScale, 0.004, 0.32);
        playChainmailRattle(0.02, 0.22 * volScale, 5);
        break;
      }

      case 'kill': {
        if (ev.attackerIsPlayer) {
          playWarDrum(0, 68, 0.36, 0.52, 0.48);
          playIronBell(0.02, 146.83, 1.15, 0.34, 0.68);
        } else {
          playWarDrum(0, 88, 0.22, 0.34 * volScale, 0.26);
          playChainmailRattle(0.03, 0.14 * volScale, 3);
        }
        break;
      }

      case 'jump': {
        playNoise(0, 0.11, 'brown', 'bandpass', 320, 160, 1.1, 0.26 * volScale, 0.008, 0.14);
        playChainmailRattle(0.01, 0.06 * volScale, 2);
        break;
      }

      case 'land': {
        playWarDrum(0, 84, 0.12, 0.28 * volScale, 0.16);
        playNoise(0, 0.12, 'brown', 'lowpass', 340, 110, 0.85, 0.3 * volScale, 0.004, 0.16);
        playChainmailRattle(0.015, 0.09 * volScale, 3);
        break;
      }

      case 'flag_pickup': {
        const v = involvingPlayer ? 0.52 : 0.36;
        playWarDrum(0, 73.42, 0.45, v * 0.72, 0.5);
        playWarhorn(0, 73.42, 0.82, v * 0.68, 0.72);
        playWarhorn(0.18, 110.0, 0.92, v * 0.62, 0.72);
        break;
      }

      case 'flag_drop': {
        playWoodThud(0, 112, 0.36, 0.32);
        playIronBell(0.02, 110.0, 0.95, 0.28, 0.65);
        break;
      }

      case 'flag_return': {
        playWarhorn(0, 110.0, 0.34, 0.36, 0.62);
        playWarhorn(0.14, 146.83, 0.48, 0.38, 0.66);
        break;
      }

      case 'flag_score': {
        playWarDrum(0, 73.42, 0.46, 0.58, 0.55);
        playWarhorn(0, 146.83, 0.48, 0.44, 0.72);
        playWarhorn(0.24, 174.61, 0.48, 0.46, 0.72);
        playWarDrum(0.48, 73.42, 0.7, 0.62, 0.62);
        playWarhorn(0.48, 220.0, 1.05, 0.5, 0.78);
        playWarhorn(0.48, 110.0, 1.05, 0.36, 0.78);
        break;
      }

      case 'match_end': {
        if (ev.isVictory) {
          playWarDrum(0, 73.42, 0.55, 0.62, 0.6);
          playWarhorn(0, 146.83, 0.62, 0.42, 0.75);
          playWarhorn(0.32, 164.81, 0.62, 0.42, 0.75);
          playWarDrum(0.64, 73.42, 0.9, 0.68, 0.68);
          playWarhorn(0.64, 110.0, 1.45, 0.42, 0.84);
          playWarhorn(0.64, 146.83, 1.45, 0.44, 0.84);
          playWarhorn(0.64, 220.0, 1.45, 0.42, 0.84);
          playIronBell(0.66, 293.66, 1.6, 0.24, 0.78);
        } else {
          playIronBell(0, 110.0, 1.6, 0.38, 0.78);
          playWarhorn(0.05, 110.0, 0.78, 0.42, 0.78);
          playWarhorn(0.55, 87.31, 0.82, 0.4, 0.8);
          playWarDrum(0.55, 65.41, 0.75, 0.48, 0.65);
          playWarhorn(1.02, 73.42, 1.35, 0.42, 0.85);
          playIronBell(1.04, 73.42, 1.7, 0.32, 0.82);
        }
        break;
      }
    }
  }

  return {
    playEvent,
    unlock: initContext,
    isMuted: () => muted,
    setMuted,
    setVolume,
    setAdMuted,
    setBackgroundMuted,
  };
}