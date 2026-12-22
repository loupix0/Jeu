'use strict';
// Mine de rien — sons synthétisés avec la Web Audio API (aucun fichier audio).

const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null, on = true;
  let lastCoin = 0, coinStep = 0;
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const semi = (n) => 2 ** (n / 12);

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = on ? 0.6 : 0;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }
  function setEnabled(v) {
    on = v;
    if (master) master.gain.setTargetAtTime(v ? 0.6 : 0, ctx.currentTime, 0.05);
  }
  const ready = () => ctx && on && ctx.state === 'running';
  const now = () => ctx.currentTime;

  function tone(f, t0, dur, o = {}) {
    const { type = 'sine', vol = 0.3, f2 = null, attack = 0.004 } = o;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  function noise(t0, dur, o = {}) {
    const { vol = 0.3, type = 'lowpass', freq = 1200, q = 0.8, f2 = null, rate = 1 } = o;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.playbackRate.value = rate;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.frequency.setValueAtTime(freq, t0); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl); fl.connect(g); g.connect(master);
    s.start(t0, Math.random() * 0.6); s.stop(t0 + dur + 0.03);
  }

  return {
    init, setEnabled,
    // coup de pioche sur la roche : « tink » métallique + petit choc sourd
    hit(pitch = 1) {
      if (!ready()) return; const t = now(), p = pitch * rand(0.94, 1.06);
      tone(1650 * p, t, 0.07, { type: 'triangle', vol: 0.16 });
      tone(2480 * p, t, 0.11, { vol: 0.08 });
      noise(t, 0.06, { type: 'bandpass', freq: 2600 * p, q: 1.2, vol: 0.3 });
      tone(150 * p, t, 0.09, { f2: 70, vol: 0.28 });
    },
    // coup sur un point faible : plus brillant, avec une note qui sonne
    crit(level = 0) {
      if (!ready()) return; const t = now(), f = 880 * semi(PENTA[Math.min(level, PENTA.length - 1)]);
      tone(2100, t, 0.06, { type: 'triangle', vol: 0.16 });
      noise(t, 0.05, { type: 'bandpass', freq: 3800, q: 1.5, vol: 0.3 });
      tone(140, t, 0.1, { f2: 60, vol: 0.32 });
      tone(f, t + 0.01, 0.32, { vol: 0.13 });
      tone(f * 1.5, t + 0.04, 0.3, { vol: 0.07 });
    },
    // coup qui rebondit sur une roche dure
    clunk() {
      if (!ready()) return; const t = now();
      tone(220, t, 0.08, { type: 'square', vol: 0.06, f2: 160 });
      noise(t, 0.07, { freq: 900, vol: 0.25 });
      tone(110, t, 0.1, { f2: 60, vol: 0.25 });
    },
    miss() {
      if (!ready()) return; const t = now();
      noise(t, 0.16, { type: 'bandpass', freq: 500, f2: 1600, q: 0.9, vol: 0.14 });
      tone(95, t + 0.05, 0.08, { f2: 60, vol: 0.12 });
    },
    // roche qui éclate
    crumble(size = 1) {
      if (!ready()) return; const t = now();
      noise(t, 0.38 + size * 0.1, { freq: 1400, f2: 180, vol: 0.42 });
      noise(t + 0.03, 0.18, { type: 'bandpass', freq: 3000, q: 0.7, vol: 0.12 });
      tone(105 / Math.sqrt(size), t, 0.22, { f2: 45, vol: 0.34 });
    },
    coin() {
      if (!ready()) return; const t = now();
      if (t - lastCoin < 0.035) return;
      coinStep = t - lastCoin > 0.6 ? 0 : coinStep + 1;
      lastCoin = t;
      const f = 1568 * semi(PENTA[coinStep % 6]);
      tone(f, t, 0.09, { vol: 0.07 });
      tone(f * 1.5, t + 0.012, 0.12, { vol: 0.045 });
    },
    gulp() {
      if (!ready()) return; const t = now();
      for (let i = 0; i < 3; i++) tone(260 + i * 90, t + i * 0.08, 0.09, { f2: 620 + i * 120, vol: 0.18 });
    },
    boom() {
      if (!ready()) return; const t = now();
      noise(t, 0.8, { freq: 900, f2: 70, vol: 0.75, rate: 0.6 });
      tone(80, t, 0.55, { f2: 28, vol: 0.55 });
      tone(160, t, 0.12, { type: 'square', vol: 0.08, f2: 60 });
    },
    // pouvoir prêt à être lancé
    arm() {
      if (!ready()) return; const t = now();
      tone(520, t, 0.08, { type: 'triangle', vol: 0.08 });
      tone(780, t + 0.06, 0.12, { type: 'triangle', vol: 0.08 });
    },
    // dynamite lancée : mèche qui siffle
    fuse() {
      if (!ready()) return; const t = now();
      noise(t, 0.5, { type: 'highpass', freq: 3200, vol: 0.14 });
      tone(240, t, 0.4, { type: 'triangle', f2: 520, vol: 0.05 });
    },
    // petite explosion (pioche explosive)
    pop() {
      if (!ready()) return; const t = now();
      noise(t, 0.32, { freq: 1500, f2: 160, vol: 0.42 });
      tone(130, t, 0.2, { f2: 50, vol: 0.34 });
    },
    // éclair : crépitement puis tonnerre
    zap(s = 1) {
      if (!ready()) return; const t = now();
      noise(t, 0.08 + 0.2 * s, { type: 'bandpass', freq: 4800, q: 0.6, vol: 0.36 * s });
      tone(1900, t, 0.16, { type: 'sawtooth', f2: 170, vol: 0.07 * s });
      noise(t + 0.03, 0.2 + 0.5 * s, { freq: 700, f2: 70, vol: 0.32 * s, rate: 0.5 });
    },
    // séisme : grondement grave
    quake() {
      if (!ready()) return; const t = now();
      noise(t, 1.3, { freq: 320, f2: 60, vol: 0.75, rate: 0.4 });
      tone(46, t, 1.2, { f2: 30, vol: 0.5 });
      tone(72, t + 0.1, 0.8, { type: 'square', vol: 0.04, f2: 40 });
    },
    // frénésie : accord qui monte
    rage() {
      if (!ready()) return; const t = now();
      [0, 3, 7, 12].forEach((n, i) => tone(220 * semi(n), t + i * 0.06, 0.5, { type: 'sawtooth', vol: 0.05 }));
      noise(t, 0.6, { type: 'bandpass', freq: 800, f2: 3000, vol: 0.15 });
    },
    sparkle() {
      if (!ready()) return; const t = now();
      [0, 4, 7, 12, 16].forEach((n, i) => tone(1046 * semi(n), t + i * 0.045, 0.22, { vol: 0.07 }));
    },
    nugget() {
      if (!ready()) return; const t = now();
      [0, 7, 12, 19].forEach((n, i) => tone(1318 * semi(n), t + i * 0.04, 0.18, { type: 'triangle', vol: 0.09 }));
    },
    spawn() {
      if (!ready()) return; const t = now();
      tone(300, t, 0.07, { f2: 520, vol: 0.05 });
    },
    lowTick() {
      if (!ready()) return; const t = now();
      tone(740, t, 0.05, { type: 'triangle', vol: 0.06 });
    },
    stamp() {
      if (!ready()) return; const t = now();
      noise(t, 0.13, { freq: 500, vol: 0.6 });
      tone(120, t, 0.16, { f2: 55, vol: 0.5 });
    },
    cash() {
      if (!ready()) return; const t = now();
      tone(1568, t + 0.1, 0.09, { vol: 0.09 });
      tone(2093, t + 0.16, 0.35, { vol: 0.1 });
      tone(3136, t + 0.16, 0.25, { vol: 0.04 });
    },
    buy() {
      if (!ready()) return; const t = now();
      noise(t, 0.08, { type: 'bandpass', freq: 2000, vol: 0.12 });
      tone(660, t, 0.08, { type: 'triangle', vol: 0.1 });
      tone(990, t + 0.07, 0.16, { type: 'triangle', vol: 0.1 });
    },
    deny() {
      if (!ready()) return; const t = now();
      tone(190, t, 0.1, { type: 'square', vol: 0.05 });
      tone(150, t + 0.09, 0.15, { type: 'square', vol: 0.05 });
    },
    paper() {
      if (!ready()) return; const t = now();
      noise(t, 0.18, { type: 'bandpass', freq: 3200, q: 0.6, vol: 0.14 });
      noise(t + 0.08, 0.12, { type: 'bandpass', freq: 4200, q: 0.6, vol: 0.1 });
    },
    dayEnd() {
      if (!ready()) return; const t = now();
      tone(523, t, 0.7, { vol: 0.12 }); tone(659, t + 0.12, 0.7, { vol: 0.1 }); tone(784, t + 0.24, 0.9, { vol: 0.1 });
    },
    fail() {
      if (!ready()) return; const t = now();
      [392, 370, 349, 294].forEach((f, i) => tone(f, t + i * 0.32, i === 3 ? 0.9 : 0.32, { type: 'sawtooth', vol: 0.06, f2: i === 3 ? 270 : null }));
    },
    win() {
      if (!ready()) return; const t = now();
      [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone(523 * semi(n), t + i * 0.11, 0.3, { type: 'triangle', vol: 0.11 }));
      [0, 4, 7, 12].forEach((n) => tone(523 * semi(n), t + 0.8, 1.2, { vol: 0.06 }));
    },
  };
})();
