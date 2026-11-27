/**
 * 零外部音频文件 WebAudio 合成器：SFX + 段落式美漫 BGM（首拍 62% 即响）
 */
const AC_CLASS = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

export function createSoundEngine() {
  let ctx = null;
  let noiseBuf = null;
  let muted = false;
  let sfxVol = 0.65;
  let bgmVol = 0.42;
  let mode = 'menu';
  let paused = false;
  let step = 0;
  let nextT = 0;
  let bgmGain = null;
  let timerId = null;

  function ensureCtx() {
    if (!AC_CLASS) return null;
    if (!ctx) {
      ctx = new AC_CLASS();
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      bgmGain = ctx.createGain();
      bgmGain.gain.value = muted ? 0 : bgmVol;
      bgmGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, f2, dur, type = 'triangle', vol = 0.14) {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol * sfxVol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, fStart, fEnd, vol = 0.16) {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const t = c.currentTime;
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
    g.connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  const SFX = {
    shoot: () => tone(520, 210, 0.08, 'triangle', 0.11),
    laser: () => tone(780, 1180, 0.11, 'sawtooth', 0.10),
    blade: () => noise(0.11, 1600, 480, 0.14),
    bomb: () => noise(0.22, 240, 55, 0.24),
    hit: () => tone(240, 140, 0.055, 'square', 0.07),
    crit: () => { tone(880, 1320, 0.11, 'triangle', 0.16); tone(1320, 1760, 0.12, 'sine', 0.11); },
    kill: () => { noise(0.09, 900, 260, 0.13); tone(320, 120, 0.09, 'sawtooth', 0.09); },
    dash: () => { noise(0.14, 2200, 520, 0.17); tone(460, 920, 0.12, 'sine', 0.10); },
    hurt: () => { tone(160, 62, 0.18, 'sawtooth', 0.20); noise(0.14, 420, 120, 0.18); },
    level: () => { [523, 659, 784, 1046].forEach((f, idx) => setTimeout(() => tone(f, f * 1.02, 0.15, 'triangle', 0.15), idx * 55)); },
    chest: () => { [587, 740, 880, 1175].forEach((f, idx) => setTimeout(() => tone(f, f, 0.16, 'sine', 0.15), idx * 50)); },
    boss: () => { tone(110, 55, 0.42, 'sawtooth', 0.22); noise(0.32, 320, 70, 0.22); },
    ult: () => { tone(260, 980, 0.28, 'sawtooth', 0.18); noise(0.24, 1800, 320, 0.18); }
  };

  // 简易段落式背景节拍器（menu 96 BPM / battle 134 BPM / boss 152 BPM）
  const BARS = {
    menu: { tempo: 96, notes: [220, 0, 262, 0, 330, 0, 294, 0, 220, 0, 247, 0, 330, 392, 330, 0] },
    battle: { tempo: 134, notes: [147, 294, 220, 294, 175, 349, 262, 349, 196, 392, 294, 392, 165, 330, 247, 330] },
    boss: { tempo: 152, notes: [110, 220, 110, 262, 110, 220, 131, 294, 110, 220, 147, 330, 165, 294, 147, 262] }
  };

  function scheduleBgm() {
    if (!ctx || muted || paused) return;
    const cfg = BARS[mode] || BARS.battle;
    const stepDur = 60 / cfg.tempo / 2;
    while (nextT < ctx.currentTime + 0.18) {
      const f = cfg.notes[step % cfg.notes.length];
      if (f > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = step % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, nextT);
        // 首拍 62% 即响，消除淡入延迟
        g.gain.setValueAtTime(0.085, nextT);
        g.gain.exponentialRampToValueAtTime(0.001, nextT + stepDur * 0.86);
        osc.connect(g);
        g.connect(bgmGain);
        osc.start(nextT);
        osc.stop(nextT + stepDur);
      }
      if (mode !== 'menu' && step % 4 === 0) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, nextT);
        kick.frequency.exponentialRampToValueAtTime(42, nextT + 0.11);
        kg.gain.setValueAtTime(0.14, nextT);
        kg.gain.exponentialRampToValueAtTime(0.001, nextT + 0.12);
        kick.connect(kg);
        kg.connect(bgmGain);
        kick.start(nextT);
        kick.stop(nextT + 0.13);
      }
      nextT += stepDur;
      step++;
    }
  }

  return {
    unlock() {
      const c = ensureCtx();
      if (!c) return;
      if (nextT < c.currentTime) nextT = c.currentTime;
      if (!timerId) timerId = setInterval(scheduleBgm, 50);
    },
    setMode(m) {
      mode = m;
      step = 0;
      if (ctx) nextT = ctx.currentTime + 0.04;
    },
    setPaused(p) { paused = p; },
    setMuted(m) {
      muted = m;
      if (bgmGain && ctx) bgmGain.gain.setValueAtTime(muted ? 0 : bgmVol, ctx.currentTime);
    },
    isMuted: () => muted,
    setSfxVol(v) { sfxVol = v; },
    setBgmVol(v) {
      bgmVol = v;
      if (bgmGain && ctx && !muted) bgmGain.gain.setValueAtTime(bgmVol, ctx.currentTime);
    },
    sfx: SFX
  };
}
