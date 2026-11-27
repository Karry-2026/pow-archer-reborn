/**
 * 零外部音频文件 WebAudio 合成器：SFX + v1 原版三段落式 BGM（暂停彻底静音）
 */
const AC_CLASS = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const SONG = {
  menu: {
    bpm: 82,
    bars: 16,
    kit: 'soft',
    chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]],
    sec: ['intro', 'a', 'a', 'a', 'b', 'b', 'b', 'b', 'a', 'a', 'a', 'a', 'b', 'b', 'b', 'outro']
  },
  battle: {
    bpm: 134,
    bars: 52,
    kit: 'full',
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    sec: [
      'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b',
      'c', 'c', 'c', 'c', 'c2', 'c2', 'c2', 'c2', 'c', 'c', 'c', 'c',
      'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b',
      'c', 'c', 'c', 'c', 'c2', 'c2', 'c2', 'c2', 'c', 'c', 'c', 'c',
      'd', 'd', 'd', 'd', 'outro', 'outro', 'outro', 'outro'
    ]
  },
  boss: {
    bpm: 152,
    bars: 32,
    kit: 'heavy',
    chords: [[50, 53, 57], [46, 50, 53], [41, 45, 48], [48, 52, 55]],
    sec: [
      'a', 'a', 'a', 'a', 'b', 'b', 'b', 'b',
      'c', 'c', 'c', 'c', 'c2', 'c2', 'c2', 'c2', 'c', 'c', 'c', 'c',
      'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c',
      'd', 'd', 'd', 'd'
    ]
  }
};

const SEC = {
  intro: { bass: 1, arp: 8, lead: 0, pad: 1, kick: 1, snare: 0, hat: 2, crash: 1 },
  a:     { bass: 1, arp: 8, lead: 0, pad: 1, kick: 1, snare: 0, hat: 2, crash: 0 },
  b:     { bass: 1, arp: 8, lead: 1, pad: 1, kick: 1, snare: 1, hat: 2, crash: 0 },
  c:     { bass: 2, arp: 16, lead: 2, pad: 1, kick: 2, snare: 2, hat: 1, crash: 1 },
  c2:    { bass: 2, arp: 16, lead: 3, pad: 1, kick: 2, snare: 2, hat: 1, crash: 1 },
  d:     { bass: 1, arp: 6, lead: 0, pad: 1, kick: 1, snare: 0, hat: 2, crash: 0 },
  outro: { bass: 1, arp: 8, lead: 0, pad: 1, kick: 0, snare: 0, hat: 2, crash: 0 }
};

function mkSlots(steps) {
  const m = {};
  for (let i = 0; i < steps.length; i++) {
    m[steps[i]] = { idx: i, oct: i % 2 ? 12 : 24 };
  }
  return m;
}
const ARP_SLOTS = {
  8: mkSlots([0, 2, 4, 6, 8, 10, 12, 14]),
  16: mkSlots([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]),
  6: mkSlots([0, 3, 5, 8, 11, 13])
};

const LEAD_MID = [
  [72, null, 76, 79, null, 76, 72, null],
  [69, null, 72, 76, null, 72, 69, null],
  [72, null, 76, 79, null, 81, 79, null],
  [74, null, 71, 67, null, 71, 74, null]
];
const LEAD_TOP = [
  [84, 83, 81, 79, 76, 79, 81, 84],
  [81, 79, 76, 72, 76, 79, 81, 84],
  [84, 86, 88, 91, 88, 86, 84, 81],
  [79, 81, 83, 86, 83, 81, 79, 76]
];
const RIFF_BOSS = [
  [62, 65, 69, 62, 74, 72, 69, 65],
  [58, 62, 65, 58, 70, 69, 65, 62],
  [53, 57, 60, 53, 65, 64, 60, 57],
  [60, 64, 67, 72, 71, 67, 64, 60]
];

export function createSoundEngine() {
  let ctx = null;
  let noiseBuf = null;
  let bgmGain = null;
  let sfxGain = null;
  let muted = false;
  let sfxVol = 0.65;
  let bgmVol = 0.21;
  let mode = 'menu';
  let playing = false;
  let paused = false;
  let step = 0;
  let nextTime = 0;
  let timerId = null;
  let startedAt = -1;
  const lastSfxAt = {};
  const sfxCounts = {};

  function ensureCtx() {
    if (!AC_CLASS) return null;
    if (!ctx) {
      ctx = new AC_CLASS();
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

      let outNode = ctx.destination;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 12;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.12;
        limiter.connect(ctx.destination);
        outNode = limiter;
      }

      bgmGain = ctx.createGain();
      bgmGain.gain.value = muted || paused ? 0.0001 : bgmVol;
      bgmGain.connect(outNode);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = muted ? 0 : 1;
      sfxGain.connect(outNode);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function applyGain(sec = 0.16) {
    if (sfxGain && ctx) sfxGain.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
    if (!bgmGain || !ctx) return;
    const t = ctx.currentTime;
    const target = muted || paused || !playing ? 0.0001 : Math.max(0.0001, bgmVol);
    if (typeof bgmGain.gain.cancelAndHoldAtTime === 'function') {
      bgmGain.gain.cancelAndHoldAtTime(t);
    } else {
      bgmGain.gain.cancelScheduledValues(t);
      bgmGain.gain.setValueAtTime(Math.max(bgmGain.gain.value, 0.0001), t);
    }
    bgmGain.gain.exponentialRampToValueAtTime(target, t + sec);
  }

  // ── SFX ──
  function tone(freq, f2, dur, type = 'triangle', vol = 0.14, startOffset = 0) {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !sfxGain) return;
    const t = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol * sfxVol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, fStart, fEnd, vol = 0.16, startOffset = 0) {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf || !sfxGain) return;
    const t = c.currentTime + startOffset;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(fStart, t);
    if (fEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol * sfxVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  const SFX_COOLDOWNS = {
    shoot: 55,
    laser: 65,
    blade: 60,
    bomb: 75,
    hit: 45,
    crit: 65,
    kill: 55,
    dash: 120,
    hurt: 120,
    level: 350,
    chest: 200,
    boss: 400,
    ult: 250
  };

  function withThrottle(key, fn) {
    return () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const cd = SFX_COOLDOWNS[key] || 50;
      if (lastSfxAt[key] && now - lastSfxAt[key] < cd) return;
      lastSfxAt[key] = now;
      sfxCounts[key] = (sfxCounts[key] || 0) + 1;
      fn();
    };
  }

  const SFX = {
    shoot: withThrottle('shoot', () => tone(520, 210, 0.08, 'triangle', 0.11)),
    laser: withThrottle('laser', () => tone(780, 1180, 0.11, 'sawtooth', 0.10)),
    blade: withThrottle('blade', () => noise(0.11, 1600, 480, 0.14)),
    bomb: withThrottle('bomb', () => noise(0.22, 240, 55, 0.24)),
    hit: withThrottle('hit', () => tone(240, 140, 0.055, 'square', 0.07)),
    crit: withThrottle('crit', () => { tone(880, 1320, 0.11, 'triangle', 0.16); tone(1320, 1760, 0.12, 'sine', 0.11); }),
    kill: withThrottle('kill', () => { noise(0.09, 900, 260, 0.13); tone(320, 120, 0.09, 'sawtooth', 0.09); }),
    dash: withThrottle('dash', () => { noise(0.14, 2200, 520, 0.17); tone(460, 920, 0.12, 'sine', 0.10); }),
    hurt: withThrottle('hurt', () => { tone(160, 62, 0.18, 'sawtooth', 0.20); noise(0.14, 420, 120, 0.18); }),
    level: withThrottle('level', () => { [440, 554, 659, 880].forEach((f, idx) => tone(f, f * 1.01, 0.14, 'sine', 0.085, idx * 0.06)); }),
    chest: withThrottle('chest', () => { [523, 659, 784].forEach((f, idx) => tone(f, f, 0.14, 'sine', 0.085, idx * 0.055)); }),
    boss: withThrottle('boss', () => { tone(110, 55, 0.42, 'sawtooth', 0.22); noise(0.32, 320, 70, 0.22); }),
    ult: withThrottle('ult', () => { tone(260, 980, 0.28, 'sawtooth', 0.18); noise(0.24, 1800, 320, 0.18); })
  };

  // ── v1 原版 BGM 乐器与调度器 ──
  function bassNote(t, midi, dur, v) {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const gn = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(mtof(midi), t);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(520, t);
    f.frequency.exponentialRampToValueAtTime(190, t + dur * 0.9);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(v, t + 0.014);
    gn.gain.linearRampToValueAtTime(v * 0.82, t + dur * 0.58);
    gn.gain.exponentialRampToValueAtTime(v * 0.26, t + dur);
    o.connect(f);
    f.connect(gn);
    gn.connect(bgmGain);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function arpNote(t, midi, dur, v) {
    const o = ctx.createOscillator();
    const gn = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(mtof(midi), t);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(v, t + 0.005);
    gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(gn);
    gn.connect(bgmGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function leadNote(t, midi, dur, v, dirty = false) {
    const f0 = mtof(midi);
    [0, 7].forEach((det) => {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      o.type = dirty ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(f0 * Math.pow(2, det / 1200), t);
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(v * (det ? 0.42 : 1), t + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(gn);
      gn.connect(bgmGain);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  }

  function pad(t, chord, dur, v) {
    chord.forEach((m, idx) => {
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const gn = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(mtof(m - 12), t);
      f.type = 'lowpass';
      f.frequency.value = 760;
      const pk = v * (0.92 - idx * 0.11);
      gn.gain.setValueAtTime(pk * 0.45, t);
      gn.gain.linearRampToValueAtTime(pk, t + 0.16);
      gn.gain.setValueAtTime(pk, t + dur * 0.72);
      gn.gain.exponentialRampToValueAtTime(pk * 0.12, t + dur);
      o.connect(f);
      f.connect(gn);
      gn.connect(bgmGain);
      o.start(t);
      o.stop(t + dur + 0.06);
    });
  }

  function kick(t, v = 0.9) {
    const o = ctx.createOscillator();
    const gn = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(165, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.105);
    gn.gain.setValueAtTime(v, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    o.connect(gn);
    gn.connect(bgmGain);
    o.start(t);
    o.stop(t + 0.2);
  }

  function snare(t, v) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.9;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(v, t);
    gn.gain.exponentialRampToValueAtTime(0.0008, t + 0.125);
    src.connect(f);
    f.connect(gn);
    gn.connect(bgmGain);
    src.start(t);
    src.stop(t + 0.15);

    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    og.gain.setValueAtTime(v * 0.55, t);
    og.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
    o.connect(og);
    og.connect(bgmGain);
    o.start(t);
    o.stop(t + 0.11);
  }

  function hat(t, v, open = false) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7600;
    const gn = ctx.createGain();
    const dur = open ? 0.14 : 0.035;
    gn.gain.setValueAtTime(v, t);
    gn.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    src.connect(f);
    f.connect(gn);
    gn.connect(bgmGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function crash(t, v) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 4200;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(v, t);
    gn.gain.exponentialRampToValueAtTime(0.0006, t + 0.85);
    src.connect(f);
    f.connect(gn);
    gn.connect(bgmGain);
    src.start(t);
    src.stop(t + 0.9);
  }

  function emitStep(song, stepIdx, t, stepDur) {
    const bar = Math.floor(stepIdx / 16);
    const s = stepIdx % 16;
    const barIn = bar % 4;
    const sec = SEC[song.sec[bar % song.bars]];
    const ch = song.chords[barIn];

    if (sec.pad && s === 0) {
      pad(t, ch, stepDur * 16.4, sec.lead === 2 || sec.lead === 3 ? 0.072 : 0.095);
    }

    if (sec.bass === 1 && s % 4 === 0) bassNote(t, ch[0] - 12, stepDur * 4.0, 0.30);
    else if (sec.bass === 2 && s % 2 === 0) bassNote(t, ch[0] - 12, stepDur * 1.92, 0.27);

    if (sec.arp) {
      const slot = ARP_SLOTS[sec.arp];
      if (slot && slot[s]) {
        const ai = slot[s].idx % ch.length;
        arpNote(t, ch[ai] + slot[s].oct, stepDur * 1.1, 0.075);
      }
    }

    if (sec.lead === 1 && s % 2 === 0) {
      const n1 = LEAD_MID[barIn][s / 2];
      if (n1) leadNote(t, n1, stepDur * 1.9, 0.085);
    } else if (sec.lead === 2 || sec.lead === 3) {
      const octU = sec.lead === 3 ? 12 : 0;
      const lvU = sec.lead === 3 ? 0.092 : 0.105;
      if (song.kit === 'heavy') {
        const rb = RIFF_BOSS[barIn][s];
        if (rb) leadNote(t, rb + octU, stepDur * 0.9, lvU * 0.9, true);
      } else if (s % 2 === 0) {
        const n2 = LEAD_TOP[barIn][s / 2];
        if (n2) leadNote(t, n2 + octU, stepDur * 1.7, lvU);
      }
    }

    if (song.kit === 'heavy') {
      if (sec.kick === 2 && (s % 4 === 0 || s === 6 || s === 14)) kick(t, s % 4 === 0 ? 0.95 : 0.55);
      if (sec.kick === 1 && (s === 0 || s === 8)) kick(t, 0.85);
      if (sec.snare === 2 && (s === 4 || s === 12)) snare(t, 0.34);
      if (sec.snare === 1 && (s === 4 || s === 12)) snare(t, 0.30);
      if (sec.hat === 1 && s % 2 === 0) hat(t, s % 4 === 0 ? 0.085 : 0.05);
      if (sec.hat === 2 && s % 4 === 0) hat(t, 0.055);
    } else {
      if (sec.kick === 1 && (s === 0 || s === 8)) kick(t, 0.85);
      if (sec.kick === 2 && (s === 0 || s === 4 || s === 8 || s === 12)) kick(t, 0.85);
      if (sec.snare === 1 && (s === 4 || s === 12)) snare(t, 0.26);
      if (sec.snare === 2 && (s === 2 || s === 6 || s === 10 || s === 14)) snare(t, 0.22);
      if (sec.hat === 1 && s % 2 === 0) hat(t, 0.07);
      if (sec.hat === 2 && s % 4 === 0) hat(t, 0.05);
    }
    if (sec.crash && s === 0 && bar % 4 === 0) crash(t, 0.16);
  }

  function schedule() {
    if (!playing || paused || !ctx || !bgmGain) return;
    const song = SONG[mode] || SONG.menu;
    const stepDur = (60 / song.bpm) / 4;
    let guard = 0;
    while (nextTime < ctx.currentTime + 0.12 && guard < 48) {
      guard++;
      emitStep(song, step, nextTime, stepDur);
      nextTime += stepDur;
      step = (step + 1) % (song.bars * 16);
    }
  }

  return {
    unlock() {
      const c = ensureCtx();
      if (!c) return;
      if (!playing) {
        playing = true;
        startedAt = c.currentTime;
        step = 0;
        nextTime = c.currentTime + 0.06;
        if (!paused) {
          if (timerId) clearInterval(timerId);
          timerId = setInterval(schedule, 25);
          const t0 = c.currentTime;
          const target = muted ? 0.0001 : Math.max(0.0001, bgmVol);
          bgmGain.gain.cancelScheduledValues(t0);
          bgmGain.gain.setValueAtTime(Math.max(target * 0.62, 0.0001), t0 + 0.012);
          bgmGain.gain.linearRampToValueAtTime(target, t0 + 0.22);
        }
      }
    },
    setMode(m) {
      if (mode === m) return;
      mode = m in SONG ? m : 'battle';
      step = 0;
      if (!ctx || !playing || !bgmGain) return;
      nextTime = ctx.currentTime + 0.08;
      if (paused || muted) return;
      const target = Math.max(0.0001, bgmVol);
      const fresh = (ctx.currentTime - startedAt) < 0.35;
      bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      if (fresh) {
        bgmGain.gain.setValueAtTime(Math.max(target * 0.62, 0.0001), ctx.currentTime + 0.01);
        bgmGain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.25);
      } else {
        bgmGain.gain.setValueAtTime(Math.max(bgmGain.gain.value, 0.0001), ctx.currentTime);
        bgmGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.09);
        bgmGain.gain.exponentialRampToValueAtTime(target, ctx.currentTime + 0.55);
      }
    },
    setPaused(p) {
      const nextPaused = Boolean(p);
      if (paused === nextPaused) return;
      paused = nextPaused;
      if (paused) {
        if (timerId) {
          clearInterval(timerId);
          timerId = null;
        }
        applyGain(0.06);
      } else if (playing && ctx) {
        nextTime = ctx.currentTime + 0.06;
        if (timerId) clearInterval(timerId);
        timerId = setInterval(schedule, 25);
        applyGain(0.25);
      }
    },
    setMuted(m) {
      muted = Boolean(m);
      applyGain(0.14);
    },
    isMuted: () => muted,
    setSfxVol(v) { sfxVol = clamp(v, 0, 1); },
    setBgmVol(v) {
      bgmVol = clamp(v, 0, 1);
      applyGain(0.15);
    },
    getState: () => ({ playing, paused, mode, muted, bgmVol }),
    getSfxCounts: () => ({ ...sfxCounts }),
    sfx: SFX
  };
}
