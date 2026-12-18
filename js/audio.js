'use strict';
// Effets sonores synthétisés avec la Web Audio API (aucun fichier audio).

const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null, on = true, lastTick = 0;
  const SCALE = [0, 2, 4, 7, 9]; // pentatonique majeure : tout sonne juste

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      master = ac.createGain();
      master.gain.value = on ? 0.55 : 0;
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }

  const note = (i) => 196 * 2 ** ((Math.floor(i / 5) * 12 + SCALE[((i % 5) + 5) % 5]) / 12);

  function tone(freq, o = {}) {
    if (!ac || !on) return;
    const { type = 'sine', dur = 0.15, vol = 0.2, sweep = 1, delay = 0, attack = 0.004 } = o;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (sweep !== 1) osc.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.03);
  }

  function noise(o = {}) {
    if (!ac || !on || !noiseBuf) return;
    const { dur = 0.4, vol = 0.15, f0 = 300, f1 = 3000, q = 1.2, delay = 0 } = o;
    const t = ac.currentTime + delay;
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; src.loop = true;
    bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  return {
    init,
    get enabled() { return on; },
    setEnabled(v) {
      on = !!v;
      if (master && ac) master.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.02);
    },
    // « Ploc » de bulle dont la hauteur monte avec le combo.
    click(combo, crit) {
      const i = Math.min(16, Math.floor(combo / 4)) + 5;
      const f = note(i);
      tone(f, { dur: 0.16, vol: 0.22, sweep: 2.1 });
      tone(f * 2, { type: 'triangle', dur: 0.07, vol: 0.04, sweep: 1.4 });
      if (crit) {
        tone(note(i + 2), { type: 'triangle', dur: 0.25, vol: 0.12, delay: 0.05 });
        tone(note(i + 4), { type: 'triangle', dur: 0.35, vol: 0.12, delay: 0.1 });
        noise({ dur: 0.25, vol: 0.06, f0: 2500, f1: 8000, q: 3 });
      }
    },
    splash() {
      tone(rand(380, 520), { dur: 0.09, vol: 0.08, sweep: 2.6 });
    },
    tick() {
      const now = performance.now();
      if (now - lastTick < 55) return;
      lastTick = now;
      tone(rand(1900, 2600), { dur: 0.05, vol: 0.025 });
    },
    buy(k = 1) {
      tone(note(12), { type: 'triangle', dur: 0.18, vol: 0.13 });
      tone(note(14), { type: 'triangle', dur: 0.28, vol: 0.13, delay: 0.07 });
      if (k > 1) tone(note(17), { type: 'triangle', dur: 0.35, vol: 0.1, delay: 0.14 });
    },
    deny() {
      tone(150, { type: 'sine', dur: 0.12, vol: 0.12, sweep: 0.7 });
    },
    upgrade() {
      [10, 12, 14, 17].forEach((n, i) => tone(note(n), { type: 'triangle', dur: 0.3, vol: 0.11, delay: i * 0.06 }));
    },
    goldAppear() {
      [15, 17, 19].forEach((n, i) => tone(note(n), { dur: 0.5, vol: 0.05, delay: i * 0.12 }));
    },
    gold() {
      [10, 12, 14, 15, 17, 19, 20].forEach((n, i) => tone(note(n), { type: 'triangle', dur: 0.35, vol: 0.12, delay: i * 0.045 }));
      noise({ dur: 0.5, vol: 0.08, f0: 3000, f1: 9000, q: 2 });
    },
    achievement() {
      [12, 15, 17, 20].forEach((n, i) => tone(note(n), { dur: 0.6, vol: 0.1, delay: i * 0.09 }));
    },
    spawn() {
      tone(rand(500, 700), { dur: 0.12, vol: 0.06, sweep: 2.2, delay: 0.05 });
    },
    prestige() {
      noise({ dur: 2.4, vol: 0.3, f0: 120, f1: 1800, q: 0.7 });
      [0, 4, 7, 10, 14].forEach((n, i) => tone(note(n), { dur: 2.6, vol: 0.09, delay: 0.9 + i * 0.12, attack: 0.08 }));
    },
  };
})();
