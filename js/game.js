'use strict';
// Lueurs des abysses — moteur du jeu : état, économie, scène, interface.
{
  const $ = (s) => document.querySelector(s);
  const canvas = $('#scene');
  const ctx = canvas.getContext('2d');
  const wrap = $('#sceneWrap');
  const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const FONT = 'Fredoka, Nunito, system-ui, sans-serif';

  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
  const setText = (el, s) => { if (el._t !== s) { el._t = s; el.textContent = s; } };

  // Générateur pseudo-aléatoire stable pour le décor (ne change pas à chaque redimensionnement).
  function seeded(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ======================= État =======================
  const SAVE_KEY = 'lueurs-abysses-v1';
  const fresh = () => ({
    v: 1, lueur: 0, runTotal: 0, allTotal: 0, clicks: 0, crits: 0, goldens: 0, splashes: 0,
    owned: {}, upgrades: [], ach: [], perles: 0, prestiges: 0, play: 0, runPlay: 0, maxCombo: 0,
    buffs: [], lastSave: Date.now(), sound: true, fx: true, qty: 1,
  });
  let S = fresh();
  let upgSet = new Set(), achSet = new Set();
  const UPG = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

  // Valeurs dérivées (recalculées à chaque changement).
  const D = {
    lps: 0, lpsBase: 0, each: {}, click: 1, clickPct: 0, clickBuff: 1, critChance: 0.04, critMult: 10,
    comboCap: 50, comboHold: 0, goldFreq: 1, goldDur: 1, buffDur: 1, offline: 0.5, frenzy: 1,
  };

  function sanitize(o) {
    const s = fresh();
    if (!o || typeof o !== 'object') return s;
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
    for (const k of ['lueur', 'runTotal', 'allTotal', 'clicks', 'crits', 'goldens', 'splashes', 'perles', 'prestiges', 'play', 'runPlay', 'maxCombo']) s[k] = num(o[k]);
    s.perles = Math.floor(s.perles);
    s.lastSave = num(o.lastSave, Date.now());
    s.sound = o.sound !== false;
    s.fx = o.fx !== false;
    s.qty = [1, 10, 100, 0].includes(o.qty) ? o.qty : 1;
    if (o.owned && typeof o.owned === 'object') for (const c of CREATURES) s.owned[c.id] = Math.floor(num(o.owned[c.id]));
    if (Array.isArray(o.upgrades)) s.upgrades = [...new Set(o.upgrades.filter((id) => UPG[id]))];
    const achIds = new Set(ACHIEVEMENTS.map((a) => a.id));
    if (Array.isArray(o.ach)) s.ach = [...new Set(o.ach.filter((id) => achIds.has(id)))];
    if (Array.isArray(o.buffs)) {
      s.buffs = o.buffs.filter((b) => b && BUFFS[b.k] && num(b.left) > 0)
        .map((b) => ({ k: b.k, m: num(b.m, 1), left: num(b.left), dur: Math.max(num(b.dur, 1), num(b.left)) }));
    }
    return s;
  }
  function serialize() { S.lastSave = Date.now(); return JSON.parse(JSON.stringify(S)); }
  function saveLocal() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); return true; } catch (e) { return false; }
  }
  function loadLocal() {
    try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  // ======================= Économie =======================
  const owned = (c) => S.owned[c.id] || 0;
  const GROWTH = 1.15;
  const costOf = (c, n, k) => c.cost * GROWTH ** n * (GROWTH ** k - 1) / (GROWTH - 1);
  function maxAfford(c, n, bank) {
    const b = c.cost * GROWTH ** n;
    if (bank < b) return 0;
    return Math.floor(Math.log((bank * (GROWTH - 1)) / b + 1) / Math.log(GROWTH));
  }
  const qtyFor = (c) => (S.qty === 0 ? Math.max(1, maxAfford(c, owned(c), S.lueur)) : S.qty);
  const perlesGain = () => Math.floor(Math.sqrt(S.runTotal / 1e7));
  const comboMult = () => 1 + combo * 0.02;
  const clickBase = () => (D.click + D.lps * D.clickPct) * D.clickBuff;

  function recalc() {
    let clickMult = 1, clickPct = 0, global = 1;
    const cm = {};
    CREATURES.forEach((c) => (cm[c.id] = 1));
    D.critChance = 0.04; D.critMult = 10; D.comboCap = 50; D.comboHold = 0;
    D.goldFreq = 1; D.goldDur = 1; D.buffDur = 1; D.offline = 0.5;
    for (const id of S.upgrades) {
      const [k, v, target] = UPG[id].eff;
      if (k === 'crea') cm[target] *= v;
      else if (k === 'click') clickMult *= v;
      else if (k === 'clickPct') clickPct += v;
      else if (k === 'critChance') D.critChance += v;
      else if (k === 'critMult') D.critMult += v;
      else if (k === 'comboCap') D.comboCap += v;
      else if (k === 'comboHold') D.comboHold += v;
      else if (k === 'goldFreq') D.goldFreq *= v;
      else if (k === 'goldDur') D.goldDur *= v;
      else if (k === 'buffDur') D.buffDur *= v;
      else if (k === 'global') global *= v;
      else if (k === 'offline') D.offline += v;
    }
    const perm = (1 + 0.1 * S.perles) * (1 + 0.01 * S.ach.length);
    let frenzy = 1, surge = 1;
    for (const b of S.buffs) { if (b.k === 'frenzy') frenzy *= b.m; else if (b.k === 'surge') surge *= b.m; }
    let lps = 0;
    for (const c of CREATURES) {
      D.each[c.id] = c.lps * cm[c.id] * global * perm;
      lps += D.each[c.id] * owned(c);
    }
    D.lpsBase = lps;
    D.frenzy = frenzy;
    D.lps = lps * frenzy;
    D.click = clickMult * perm;
    D.clickPct = clickPct;
    D.clickBuff = surge;
  }

  function earn(v) {
    if (!(v > 0)) return;
    S.lueur += v; S.runTotal += v; S.allTotal += v;
  }

  // ======================= Scène =======================
  let W = 0, H = 0, DPR = 1, U = 1, bedY = 0, time = 0;
  const pearl = { x: 0, y: 0, R: 40, sp: 1, sv: 0, glint: 0 };
  let combo = 0, lastClickT = -9, shake = 0, hudBump = 0, intensity = 0;
  const hudTarget = { x: 0, y: 0 };
  const POP = {};
  CREATURES.forEach((c) => (POP[c.id] = []));
  const sparks = [], bubbles = [], rings = [], texts = [], motes = [];
  let snow = [], kelp = [], anem = [], rays = [];
  let bgGrad = null, rayGrad = null, bedBack = null, bedFront = null, vign = null;
  let hillSeed = [0, 0];
  let gold = null, goldTimer = rand(35, 60);
  let tideAnim = null;
  const fxMul = () => (S.fx ? 1 : 0.35) * (reduceMotion ? 0.5 : 1);

  const yAt = (f) => lerp(H * 0.03, bedY, f);
  const hill = (x, base, amp, sd) => base + Math.sin(x * 0.006 + sd) * amp + Math.sin(x * 0.017 + sd * 2) * amp * 0.45 + Math.sin(x * 0.041 + sd * 3) * amp * 0.18;
  const groundBack = (x) => hill(x, bedY - 14 * U, 16 * U, hillSeed[0]);
  const groundFront = (x) => hill(x, bedY + 30 * U, 14 * U, hillSeed[1]);

  // ---------- Comportements des créatures ----------
  function wrapX(i, m) { if (i.x > W + m) i.x = -m; else if (i.x < -m) i.x = W + m; }
  const MOVE = {
    drift(i, dt) {
      i.x += (Math.sin(time * 0.3 + i.ph) * i.spd + 4) * dt * U;
      i.y += Math.cos(time * 0.23 + i.ph * 1.7) * i.spd * 0.6 * dt * U;
      wrapX(i, 10);
      if (i.y < -10) i.y = bedY; else if (i.y > bedY + 20) i.y = -8;
    },
    jelly(i, dt, sp) {
      const p = Math.max(0, Math.sin(time * sp.freq + i.ph));
      i.y -= (p * p * i.spd * 2.2 - 6) * dt * U;
      i.x += Math.sin(time * 0.4 + i.ph) * 8 * dt * U;
      if (i.y < -50 * U) { i.y = bedY + 30 * U; i.x = rand(0, W); }
      wrapX(i, 40 * U);
    },
    bob(i) {
      i.dir = Math.cos(time * 0.12 + i.ph) >= 0 ? 1 : -1;
      i.x = i.bx + Math.sin(time * 0.12 + i.ph) * W * 0.06;
      i.y = i.by + Math.sin(time * 1.3 + i.ph) * 7 * U;
    },
    swim(i, dt, sp) {
      i.x += i.dir * i.spd * dt * U;
      i.y = i.by + Math.sin(time * 0.7 + i.ph) * sp.amp * U;
      const m = sp.size * U * (sp.margin || 3);
      if ((i.dir > 0 && i.x > W + m) || (i.dir < 0 && i.x < -m)) {
        i.x = i.dir > 0 ? -m : W + m;
        i.by = yAt(rand(sp.y[0], sp.y[1]));
      }
    },
  };
  const SPEC = {
    plancton: { size: 2.3, z: [0.5, 1], spd: [5, 12], y: [0.05, 0.97], emit: [4, 9], col: COL.aqua, move: MOVE.drift },
    meduse: { size: 19, z: [0.6, 1], spd: [16, 26], y: [0.1, 0.95], emit: [2.5, 5], col: COL.pink, move: MOVE.jelly, freq: 2.6 },
    hippocampe: { size: 24, z: [0.7, 1], spd: [0, 0], y: [0.25, 0.8], emit: [2, 4.5], col: COL.gold, move: MOVE.bob },
    lanterne: { size: 22, z: [0.7, 1], spd: [18, 30], y: [0.3, 0.85], emit: [2, 4], col: COL.lure, move: MOVE.swim, amp: 10 },
    nautile: { size: 20, z: [0.7, 1], spd: [12, 20], y: [0.2, 0.8], emit: [2, 4], col: COL.cream, move: MOVE.swim, amp: 14 },
    pieuvre: { size: 24, z: [0.75, 1], spd: [10, 16], y: [0.35, 0.95], emit: [2, 4], col: COL.coral, move: MOVE.jelly, freq: 2 },
    manta: { size: 34, z: [0.6, 0.9], spd: [24, 36], y: [0.12, 0.6], emit: [1.8, 3.5], col: COL.aqua, move: MOVE.swim, amp: 34 },
    baleine: { size: 60, z: [0.5, 0.65], spd: [10, 15], y: [0.14, 0.42], emit: [1.2, 2.5], col: COL.aqua, move: MOVE.swim, amp: 16, far: true },
    leviathan: { size: 34, z: [0.6, 0.8], spd: [28, 40], y: [0.2, 0.62], emit: [0.8, 1.6], col: COL.mint, move: MOVE.swim, amp: 40, margin: 10, far: true },
  };
  const DRAW_FAR = ['baleine', 'leviathan'];
  const DRAW_NEAR = ['plancton', 'manta', 'pieuvre', 'nautile', 'lanterne', 'hippocampe', 'meduse'];

  function makeInst(c, delay) {
    const sp = SPEC[c.id];
    const i = {
      id: c.id, ph: rand(0, TAU), z: rand(sp.z[0], sp.z[1]), spd: rand(sp.spd[0], sp.spd[1]),
      dir: Math.random() < 0.5 ? -1 : 1, flash: 0, emit: rand(0.5, sp.emit[1]),
      born: delay == null ? -99 : time + delay, arrived: delay == null,
      x: rand(W * 0.06, W * 0.94), y: yAt(rand(sp.y[0], sp.y[1])),
    };
    i.bx = i.x; i.by = i.y;
    return i;
  }

  // Ajuste le nombre d'individus visibles. Renvoie les nouveaux venus.
  function syncPop(delay) {
    const born = [];
    for (const c of CREATURES) {
      const L = POP[c.id], want = Math.min(owned(c), c.cap);
      let added = false;
      while (L.length < want) { const i = makeInst(c, delay); L.push(i); born.push(i); added = true; }
      if (L.length > want) L.length = want;
      if (added) L.sort((a, b) => a.z - b.z);
    }
    return born;
  }

  // ---------- Particules ----------
  function burst(x, y, n, col, v0, v1, life = [0.4, 0.9], size = [1.5, 3.5]) {
    n = Math.round(n * fxMul());
    for (let k = 0; k < n && sparks.length < 700; k++) {
      const a = rand(0, TAU), v = rand(v0, v1) * U;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(life[0], life[1]), r: rand(size[0], size[1]) * U, col });
    }
  }
  function addBubble(x, y, r) {
    if (bubbles.length > 160) return;
    bubbles.push({ x, y, r: r * U, vy: rand(35, 75) * U, ph: rand(0, TAU), life: 0, max: rand(1.1, 2.4) });
  }
  function addRing(x, y, r0, r1, col, dur = 0.6, w = 2.5) {
    rings.push({ x, y, r0, r1, col, life: 0, max: dur, w: w * U });
  }
  function addText(x, y, str, o = {}) {
    texts.push({ x, y, str, life: 0, max: o.max || 1.1, size: (o.size || 22) * U, col: o.col || '#effffc', vy: (o.vy || 50) * U });
    if (texts.length > 40) texts.shift();
  }
  // kind : 'hud' (vers le compteur), 'pearl' (vers la perle), 'spend' (du compteur vers une créature)
  function addMote(x0, y0, x1, y1, col, kind, target) {
    if (motes.length > 320) return;
    const dx = x1 - x0, dy = y1 - y0, off = rand(-0.4, 0.4);
    motes.push({
      x0, y0, x1, y1, cx: (x0 + x1) / 2 - dy * off, cy: (y0 + y1) / 2 + dx * off,
      t: 0, dur: rand(0.55, 0.95) * (kind === 'pearl' ? 1.6 : 1), col, kind, target,
      size: rand(2, 3.4) * U, x: x0, y: y0, px: x0, py: y0,
    });
  }

  function spawnBurst(i) {
    const sp = SPEC[i.id];
    const s = sp.size * U * i.z;
    addRing(i.x, i.y, s * 0.3, s * 2.4, sp.col, 0.7, 2);
    burst(i.x, i.y, 14, sp.col, 40, 160, [0.4, 0.8]);
    for (let k = 0; k < 6 * fxMul(); k++) addBubble(i.x + rand(-s, s) * 0.6, i.y + rand(-s, s) * 0.4, rand(2, 5));
  }

  // ---------- Décor ----------
  function makeLayer(fn) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
    const c = cv.getContext('2d');
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    fn(c);
    return cv;
  }

  function coral(c, r, x, y, ang, len, w, depth, col) {
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    if (depth > 0) {
      coral(c, r, x2, y2, ang - 0.35 - r() * 0.3, len * 0.78, w * 0.72, depth - 1, col);
      coral(c, r, x2, y2, ang + 0.35 + r() * 0.3, len * 0.78, w * 0.72, depth - 1, col);
    }
  }

  function buildScenery() {
    const r = seeded(7);
    hillSeed = [r() * 10, r() * 10];
    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#0b5966');
    bgGrad.addColorStop(0.35, '#063c47');
    bgGrad.addColorStop(0.75, '#022730');
    bgGrad.addColorStop(1, '#01171d');
    rayGrad = ctx.createLinearGradient(0, 0, 0, H * 0.9);
    rayGrad.addColorStop(0, 'rgba(170,255,240,0.55)');
    rayGrad.addColorStop(1, 'rgba(170,255,240,0)');
    rays = Array.from({ length: 6 }, (_, k) => ({ x: (k + 0.3 + r() * 0.4) / 6, w: 0.03 + r() * 0.06, a: 0.05 + r() * 0.05, sp: 0.15 + r() * 0.2, ph: r() * TAU }));
    const ns = Math.min(150, Math.round((W * H) / 8000));
    snow = Array.from({ length: ns }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(0.8, 2) * U, v: rand(4, 14) * U, ph: rand(0, TAU), a: rand(0.15, 0.45) }));

    kelp = [];
    const nk = Math.max(6, Math.round(W / 50));
    for (let k = 0; k < nk; k++) {
      const layer = r() < 0.55 ? 0 : 1;
      kelp.push({ x: ((k + r() * 0.8) / nk) * W, layer, h: (0.1 + r() * 0.2) * H * (layer ? 0.75 : 1), w: (5 + r() * 5) * U, ph: r() * TAU, col: layer ? '#0b5a4c' : '#073f39' });
    }
    anem = [];
    const na = Math.max(2, Math.round(W / 240));
    for (let k = 0; k < na; k++) {
      anem.push({ x: ((k + 0.2 + r() * 0.6) / na) * W, n: 9, s: (16 + r() * 12) * U, ph: r() * TAU, col: r() < 0.5 ? COL.aqua : COL.coral });
    }

    bedBack = makeLayer((c) => {
      c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + 10; x += 8) c.lineTo(x, groundBack(x));
      c.lineTo(W, H); c.closePath();
      const g = c.createLinearGradient(0, bedY - 40 * U, 0, H);
      g.addColorStop(0, '#05414b'); g.addColorStop(1, '#02232a');
      c.fillStyle = g; c.fill();
      const nc = Math.max(3, Math.round(W / 200));
      for (let k = 0; k < nc; k++) {
        const x = r() * W;
        coral(c, r, x, groundBack(x) + 4, -Math.PI / 2 + (r() - 0.5) * 0.4, (14 + r() * 16) * U, 4 * U, 4, 'rgba(8,78,88,0.9)');
      }
    });

    bedFront = makeLayer((c) => {
      c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + 10; x += 8) c.lineTo(x, groundFront(x));
      c.lineTo(W, H); c.closePath();
      const g = c.createLinearGradient(0, bedY, 0, H);
      g.addColorStop(0, '#032a32'); g.addColorStop(1, '#01121a');
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(127,245,224,0.12)'; c.lineWidth = 1.5;
      c.beginPath();
      for (let x = 0; x <= W + 10; x += 8) { const y = groundFront(x); if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke();
      const nr = Math.max(3, Math.round(W / 160));
      for (let k = 0; k < nr; k++) {
        const x = r() * W, y = groundFront(x) + 6 * U, rx = (14 + r() * 26) * U, ry = rx * (0.45 + r() * 0.2);
        c.fillStyle = '#021c22';
        c.beginPath(); c.ellipse(x, y, rx, ry, 0, Math.PI, 0); c.fill();
        c.strokeStyle = 'rgba(127,245,224,0.14)'; c.lineWidth = 1.5;
        c.beginPath(); c.ellipse(x, y, rx, ry, 0, Math.PI * 1.15, Math.PI * 1.7); c.stroke();
      }
      const nc = Math.max(2, Math.round(W / 280));
      for (let k = 0; k < nc; k++) {
        const x = r() * W, y = groundFront(x) + 8 * U;
        coral(c, r, x, y, -Math.PI / 2 + (r() - 0.5) * 0.5, (16 + r() * 14) * U, 5 * U, 4, '#8a3d3a');
      }
      for (let k = 0; k < W / 30; k++) {
        const x = r() * W, y = groundFront(x) + (6 + r() * 30) * U;
        c.fillStyle = `rgba(160,230,220,${0.05 + r() * 0.1})`;
        c.beginPath(); c.ellipse(x, y, (1.5 + r() * 3) * U, (1 + r() * 1.5) * U, 0, 0, TAU); c.fill();
      }
    });

    vign = makeLayer((c) => {
      const g = c.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(0,10,14,0)');
      g.addColorStop(1, 'rgba(0,10,14,0.6)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    });
  }

  function measureHud() {
    const wr = wrap.getBoundingClientRect();
    const br = bankEl.getBoundingClientRect();
    hudTarget.x = br.left - wr.left + br.width / 2;
    hudTarget.y = br.top - wr.top + br.height / 2;
    const hudBottom = rateEl.parentElement.getBoundingClientRect().bottom - wr.top;
    pearl.y = clamp(H * 0.56, hudBottom + pearl.R * 1.5, Math.max(hudBottom + pearl.R * 1.5, bedY - pearl.R * 1.9));
    pearl.x = W / 2;
  }

  function resize() {
    const r = wrap.getBoundingClientRect();
    const nw = Math.max(1, r.width), nh = Math.max(1, r.height);
    if (nw === W && nh === H) return;
    const sx = W ? nw / W : 1, sy = H ? nh / H : 1;
    W = nw; H = nh;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    U = clamp(Math.min(W, H * 1.25) / 640, 0.55, 1.35);
    bedY = H * 0.86;
    pearl.R = clamp(Math.min(W, H) * 0.12, 34, 92);
    for (const k in POP) for (const i of POP[k]) { i.x *= sx; i.bx *= sx; i.y *= sy; i.by *= sy; }
    buildScenery();
    measureHud();
  }

  // ======================= Actions du joueur =======================
  function clickPearl(x, y) {
    if (tideAnim) return;
    combo = Math.min(D.comboCap, combo + 1);
    lastClickT = time;
    if (combo > S.maxCombo) S.maxCombo = Math.floor(combo);
    S.clicks++;
    const crit = Math.random() < D.critChance;
    if (crit) S.crits++;
    const v = clickBase() * comboMult() * (crit ? D.critMult : 1);
    earn(v);

    pearl.sv -= crit ? 8 : 4.5;
    pearl.glint = 1;
    const ang = Math.atan2(y - pearl.y, x - pearl.x);
    const ex = pearl.x + Math.cos(ang) * pearl.R, ey = pearl.y + Math.sin(ang) * pearl.R;
    addRing(pearl.x, pearl.y, pearl.R, pearl.R * (crit ? 3.2 : 2), crit ? COL.coral : COL.aqua, crit ? 0.8 : 0.55, crit ? 4 : 2.5);
    burst(ex, ey, crit ? 34 : 10, crit ? COL.coral : COL.aqua, 60, crit ? 340 : 200);
    for (let k = 0; k < (crit ? 6 : 2) * fxMul(); k++) addBubble(ex + rand(-8, 8), ey + rand(-8, 8), rand(2, 4.5));
    const tx = pearl.x + Math.cos(ang) * pearl.R * 0.7 + rand(-36, 36) * U;
    const ty = pearl.y + Math.sin(ang) * pearl.R * 0.5 - pearl.R * 0.5 + rand(-18, 10) * U;
    addText(tx, ty, '+' + fmt(v, 1), crit ? { size: 34, col: '#ffb3a8', max: 1.3 } : { size: 21 + Math.min(10, combo / 6), max: 0.9, vy: 70 });
    if (crit) {
      addText(pearl.x, pearl.y - pearl.R * 1.6, 'Critique !', { size: 26, col: '#ff9d90', vy: 30, max: 1.1 });
      if (!reduceMotion) shake = Math.max(shake, 8 * U);
    }
    const nm = Math.round((crit ? 9 : 2 + Math.floor(combo / 14)) * fxMul()) || 1;
    for (let k = 0; k < nm; k++) addMote(ex, ey, hudTarget.x + rand(-20, 20), hudTarget.y + rand(-6, 6), crit ? COL.coral : COL.aqua, 'hud');
    Sfx.click(combo, crit);
  }

  function splash(x, y) {
    S.splashes++;
    addRing(x, y, 2, 34 * U, COL.aqua, 0.7, 1.5);
    addRing(x, y, 2, 20 * U, COL.aqua, 0.5, 1);
    for (let k = 0; k < 3; k++) addBubble(x + rand(-6, 6), y + rand(-6, 6), rand(1.5, 3.5));
    Sfx.splash();
  }

  function buyCreature(c, el) {
    const n = owned(c), k = qtyFor(c), cost = costOf(c, n, k);
    if (S.lueur + 1e-9 < cost) { deny(el); return; }
    S.lueur -= cost;
    S.owned[c.id] = n + k;
    recalc();
    Sfx.buy(k);
    flashEl(el);
    const born = syncPop(0.45);
    if (born.length) {
      for (const i of born) for (let m = 0; m < 3; m++) addMote(hudTarget.x, hudTarget.y, i.x, i.y, COL.coral, 'spend', i);
    } else {
      const L = POP[c.id];
      const i = L[Math.floor(Math.random() * L.length)];
      if (i) {
        for (let m = 0; m < 4; m++) addMote(hudTarget.x, hudTarget.y, i.x, i.y, COL.coral, 'spend', i);
        addText(i.x, i.y - 20 * U, '+' + k, { size: 20, col: '#ffd0c8' });
      }
    }
    updateShop();
  }

  function buyUpgrade(u, el) {
    if (upgSet.has(u.id)) return;
    if (S.lueur + 1e-9 < u.cost) { deny(el); return; }
    S.lueur -= u.cost;
    S.upgrades.push(u.id); upgSet.add(u.id);
    recalc();
    Sfx.upgrade();
    flashEl(el);
    addRing(pearl.x, pearl.y, pearl.R, pearl.R * 3.6, COL.aqua, 0.9, 3);
    burst(pearl.x, pearl.y, 40, COL.aqua, 80, 300, [0.5, 1.1]);
    addText(pearl.x, pearl.y - pearl.R * 1.7, u.name, { size: 22, col: '#bffbef', vy: 26, max: 1.6 });
    for (let m = 0; m < 6; m++) addMote(hudTarget.x, hudTarget.y, pearl.x, pearl.y, COL.coral, 'spend');
    setTimeout(() => renderUpgrades(true), 280);
  }

  function deny(el) {
    Sfx.deny();
    if (!el) return;
    el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny');
  }
  function flashEl(el) {
    if (!el) return;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }

  // ---------- Bulles dorées ----------
  const nextGold = () => rand(70, 160) / D.goldFreq;
  function spawnGold() {
    gold = { bx: rand(W * 0.14, W * 0.86), x: 0, y: H, t: 0, dur: 14 * D.goldDur, r: 26 * U, ph: rand(0, TAU) };
    Sfx.goldAppear();
  }
  function addBuff(k, m, sec) {
    const dur = sec * D.buffDur;
    const ex = S.buffs.find((b) => b.k === k);
    if (ex) { ex.left = Math.max(ex.left, dur); ex.dur = Math.max(ex.dur, ex.left); } else S.buffs.push({ k, m, left: dur, dur });
    recalc();
  }
  function popGold() {
    const g = gold;
    gold = null; goldTimer = nextGold();
    S.goldens++;
    Sfx.gold();
    if (!reduceMotion) shake = Math.max(shake, 10 * U);
    addRing(g.x, g.y, g.r, g.r * 5, COL.gold, 0.9, 4);
    addRing(g.x, g.y, g.r, g.r * 3, COL.white, 0.6, 2);
    burst(g.x, g.y, 60, COL.gold, 80, 420, [0.6, 1.3], [2, 4.5]);
    for (let k = 0; k < 12 * fxMul(); k++) addBubble(g.x + rand(-g.r, g.r), g.y + rand(-g.r, g.r), rand(2, 6));
    const r = Math.random();
    if (r < 0.45) {
      const v = Math.max(13, Math.min(S.lueur * 0.15, D.lpsBase * 900) + 13);
      earn(v);
      addText(g.x, g.y - g.r, '+' + fmt(v), { size: 34, col: '#ffe0a0', max: 1.8, vy: 34 });
      for (let k = 0; k < 18 * fxMul(); k++) addMote(g.x, g.y, hudTarget.x + rand(-30, 30), hudTarget.y, COL.gold, 'hud');
      toast('Trésor des profondeurs', `+${fmt(v)} lueurs`, 'gold');
    } else if (r < 0.85) {
      addBuff('frenzy', 7, 30);
      addText(g.x, g.y - g.r, 'Frénésie !', { size: 32, col: '#ffe0a0', max: 1.6, vy: 30 });
      toast('Frénésie !', `Production ×7 pendant ${Math.round(30 * D.buffDur)} secondes`, 'gold');
    } else {
      addBuff('surge', 77, 10);
      addText(g.x, g.y - g.r, 'Déferlante !', { size: 32, col: '#ffb3a8', max: 1.6, vy: 30 });
      toast('Déferlante !', `Clics ×77 pendant ${Math.round(10 * D.buffDur)} secondes : touchez vite la perle !`, 'gold');
    }
  }

  // ---------- Grande marée (prestige) ----------
  function askTide() {
    const g = perlesGain();
    if (g < 1 || tideAnim) return;
    openModal('Déclencher la grande marée ?',
      `<p>Vous perdrez vos lueurs, vos créatures et vos améliorations. Vous garderez vos trophées.</p><span class="big">+${fmt(g)} perles</span><p>Bonus permanent après la marée : +${fmt((S.perles + g) * 10)}&nbsp;% de production et de clics.</p>`,
      [{ label: 'Pas encore' }, { label: 'Lancer la marée', cls: 'danger solid', fn: startTide }]);
  }
  function startTide() {
    const g = perlesGain();
    if (g < 1 || tideAnim) return;
    tideAnim = { t: 0, gain: g, done: false };
    Sfx.prestige();
  }
  function performReset(gain) {
    S.perles += gain; S.prestiges++;
    S.lueur = 0; S.runTotal = 0; S.runPlay = 0;
    S.owned = {}; S.upgrades = []; S.buffs = [];
    upgSet = new Set();
    combo = 0; gold = null; goldTimer = rand(30, 50);
    for (const k in POP) POP[k].length = 0;
    motes.length = 0;
    recalc();
    disp = 0;
    renderUpgrades(true);
    updateShop();
    saveLocal();
  }

  // ======================= Mise à jour =======================
  function update(dt, edt) {
    if (D.lps > 0) earn(D.lps * edt);
    S.play += edt; S.runPlay += edt;

    if (S.buffs.length) {
      for (const b of S.buffs) b.left -= edt;
      const n = S.buffs.length;
      S.buffs = S.buffs.filter((b) => b.left > 0);
      if (S.buffs.length !== n) recalc();
    }

    const hold = 0.7 * (1 + D.comboHold);
    if (combo > 0 && time - lastClickT > hold) combo = Math.max(0, combo - (dt * D.comboCap) / (2.2 * (1 + D.comboHold)));

    const k = 260, d = 13, sdt = Math.min(dt, 1 / 30);
    pearl.sv += (-(pearl.sp - 1) * k - pearl.sv * d) * sdt;
    pearl.sp = clamp(pearl.sp + pearl.sv * sdt, 0.74, 1.26);
    pearl.glint = Math.max(0, pearl.glint - dt * 2.5);
    shake *= Math.exp(-dt * 12);
    hudBump *= Math.exp(-dt * 9);
    intensity = lerp(intensity, clamp(Math.log10(1 + D.lps) / 8, 0, 1), 1 - Math.exp(-dt * 2));

    const fm = fxMul();
    let spawned = false;
    for (const c of CREATURES) {
      const sp = SPEC[c.id];
      for (const i of POP[c.id]) {
        sp.move(i, dt, sp);
        i.flash = Math.max(0, i.flash - dt * 2.2);
        if (!i.arrived && time >= i.born) {
          i.arrived = true; spawnBurst(i);
          if (!spawned) { spawned = true; Sfx.spawn(); }
        }
        if (!i.arrived) continue;
        i.emit -= dt;
        if (i.emit <= 0) {
          i.emit = rand(sp.emit[0], sp.emit[1]) / Math.max(0.35, fm);
          i.flash = 1;
          addMote(i.x, i.y, pearl.x + rand(-0.4, 0.4) * pearl.R, pearl.y + rand(-0.4, 0.4) * pearl.R, sp.col, 'pearl');
        }
      }
    }

    for (let n = sparks.length - 1; n >= 0; n--) {
      const s = sparks[n];
      s.life += dt;
      if (s.life >= s.max) { sparks[n] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      const f = Math.exp(-dt * 4);
      s.vx *= f; s.vy = s.vy * f - 12 * U * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    for (let n = bubbles.length - 1; n >= 0; n--) {
      const b = bubbles[n];
      b.life += dt;
      b.y -= b.vy * dt;
      b.x += Math.sin(time * 5 + b.ph) * 14 * dt * U;
      if (b.life >= b.max) {
        addRing(b.x, b.y, b.r * 0.5, b.r * 2.2, COL.aqua, 0.25, 1);
        bubbles[n] = bubbles[bubbles.length - 1]; bubbles.pop();
      }
    }
    for (let n = rings.length - 1; n >= 0; n--) {
      rings[n].life += dt;
      if (rings[n].life >= rings[n].max) { rings[n] = rings[rings.length - 1]; rings.pop(); }
    }
    for (let n = texts.length - 1; n >= 0; n--) {
      const t = texts[n];
      t.life += dt; t.y -= t.vy * dt * (1 - t.life / t.max);
      if (t.life >= t.max) texts.splice(n, 1);
    }
    for (let n = motes.length - 1; n >= 0; n--) {
      const m = motes[n];
      m.t += dt / m.dur;
      if (m.kind === 'spend' && m.target) { m.x1 = m.target.x; m.y1 = m.target.y; }
      if (m.t >= 1) {
        if (m.kind === 'hud') { hudBump = Math.min(1, hudBump + 0.22); Sfx.tick(); }
        else if (m.kind === 'pearl') pearl.glint = Math.min(1, pearl.glint + 0.03);
        else if (m.target) m.target.flash = 1;
        motes[n] = motes[motes.length - 1]; motes.pop();
        continue;
      }
      const e = m.t * m.t * (3 - 2 * m.t), u = 1 - e;
      m.px = m.x; m.py = m.y;
      m.x = u * u * m.x0 + 2 * u * e * m.cx + e * e * m.x1;
      m.y = u * u * m.y0 + 2 * u * e * m.cy + e * e * m.y1;
    }
    for (const s of snow) {
      s.y += s.v * dt; s.x += Math.sin(time * 0.5 + s.ph) * 4 * dt;
      if (s.y > H) { s.y = -2; s.x = rand(0, W); }
    }

    if (!gold) {
      goldTimer -= dt;
      if (goldTimer <= 0 && !tideAnim) spawnGold();
    } else {
      gold.t += dt;
      const kk = gold.t / gold.dur;
      gold.x = gold.bx + Math.sin(gold.t * 1.2 + gold.ph) * 36 * U;
      gold.y = lerp(H + gold.r * 1.5, -gold.r * 1.5, kk);
      if (Math.random() < dt * 5) addBubble(gold.x + rand(-0.5, 0.5) * gold.r, gold.y + gold.r, rand(1.5, 3.5));
      if (kk >= 1) { gold = null; goldTimer = nextGold(); }
    }

    if (tideAnim) {
      tideAnim.t += dt / 2.8;
      if (!tideAnim.done && tideAnim.t >= 0.5) { tideAnim.done = true; performReset(tideAnim.gain); }
      if (tideAnim.t >= 1) {
        const g = tideAnim.gain;
        tideAnim = null;
        addRing(pearl.x, pearl.y, pearl.R, pearl.R * 6, COL.white, 1.2, 5);
        burst(pearl.x, pearl.y, 80, COL.cream, 80, 420, [0.8, 1.6], [2, 5]);
        addText(pearl.x, pearl.y - pearl.R * 1.8, `+${fmt(g)} perles de nacre`, { size: 30, col: '#fff1dc', vy: 24, max: 2.4 });
        toast('La marée se retire', `Vous gagnez ${fmt(g)} perles de nacre. Bonus permanent : +${fmt(S.perles * 10)} %`, 'gold');
        Sfx.achievement();
      }
    }
  }

  // ======================= Dessin =======================
  function drawInst(i, sp) {
    const age = time - i.born;
    if (age < 0) return;
    const a = age < 0.7 ? easeOutBack(age / 0.7) : 1;
    const s = sp.size * U * i.z * a;
    if (s <= 0.05) return;
    ctx.save();
    ctx.globalAlpha = sp.far ? clamp(i.z * 0.9, 0.3, 0.75) : clamp(0.45 + 0.55 * i.z, 0.4, 1);
    ctx.translate(i.x, i.y);
    ctx.scale(s * i.dir, s);
    SPR[i.id](ctx, time, i);
    ctx.restore();
  }
  function drawPop(list) {
    for (const id of list) { const sp = SPEC[id]; for (const i of POP[id]) drawInst(i, sp); }
  }

  function drawRays() {
    additive(ctx, () => {
      ctx.fillStyle = rayGrad;
      for (const r of rays) {
        const x = r.x * W + Math.sin(time * r.sp + r.ph) * W * 0.04, w = r.w * W;
        ctx.globalAlpha = (r.a + intensity * 0.05) * (0.7 + 0.3 * Math.sin(time * r.sp * 1.7 + r.ph));
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, -10); ctx.lineTo(x + w * 0.5, -10);
        ctx.lineTo(x + w * 1.6 + W * 0.12, H * 0.9); ctx.lineTo(x + w * 0.1 + W * 0.12, H * 0.9);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  }

  function drawSnow() {
    ctx.fillStyle = 'rgb(205,245,238)';
    for (const s of snow) { ctx.globalAlpha = s.a; ctx.fillRect(s.x, s.y, s.r, s.r); }
    ctx.globalAlpha = 1;
  }

  function drawKelp(layer) {
    const ground = layer ? groundFront : groundBack;
    for (const k of kelp) {
      if (k.layer !== layer) continue;
      const base = ground(k.x) + 8 * U, L = [], R = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const px = k.x + Math.sin(time * 0.9 + k.ph + u * 2.2) * u * u * 22 * U + Math.sin(time * 0.37 + k.ph) * u * 10 * U;
        const py = base - u * k.h;
        const w = k.w * (1 - u * 0.75) * (0.75 + 0.25 * Math.sin(u * 14 + k.ph));
        L.push(px - w / 2, py); R.push(px + w / 2, py);
      }
      ctx.fillStyle = k.col;
      ctx.beginPath(); ctx.moveTo(L[0], L[1]);
      for (let n = 2; n < L.length; n += 2) ctx.lineTo(L[n], L[n + 1]);
      for (let n = R.length - 2; n >= 0; n -= 2) ctx.lineTo(R[n], R[n + 1]);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawAnemones() {
    for (const a of anem) {
      const by = groundFront(a.x) + 4 * U;
      const tips = [];
      ctx.lineCap = 'round';
      for (let j = 0; j < a.n; j++) {
        const ang = -Math.PI / 2 + (j / (a.n - 1) - 0.5) * 2.0 + Math.sin(time * 1.2 + a.ph + j * 0.5) * 0.15;
        const len = a.s * (0.8 + 0.3 * Math.sin(j * 1.7 + a.ph));
        const tx = a.x + Math.cos(ang) * len, ty = by + Math.sin(ang) * len;
        ctx.strokeStyle = '#0c3c40'; ctx.lineWidth = 3.2 * U;
        ctx.beginPath(); ctx.moveTo(a.x, by);
        ctx.quadraticCurveTo(a.x + Math.cos(ang) * len * 0.4 + Math.sin(time * 1.6 + j) * 4 * U, by + Math.sin(ang) * len * 0.6, tx, ty);
        ctx.stroke();
        tips.push(tx, ty);
      }
      additive(ctx, () => {
        for (let n = 0; n < tips.length; n += 2) glow(ctx, tips[n], tips[n + 1], 7 * U, a.col, 0.35 + intensity * 0.5 + 0.15 * Math.sin(time * 2 + n));
      });
    }
  }

  function drawPearlScene() {
    const p = pearl;
    const R = p.R * (1 + Math.min(0.25, Math.log10(1 + S.perles) * 0.08));
    const breath = 1 + Math.sin(time * 1.6) * 0.012;
    const cr = combo / Math.max(1, D.comboCap);
    additive(ctx, () => {
      ctx.save();
      ctx.translate(p.x, bedY + 10 * U); ctx.scale(1, 0.22);
      glow(ctx, 0, 0, R * 4, COL.aqua, 0.18 + intensity * 0.25 + p.glint * 0.1);
      ctx.restore();
      glow(ctx, p.x, p.y, R * (4.2 + intensity * 1.6 + p.glint * 0.6), COL.aqua, 0.26 + intensity * 0.25 + p.glint * 0.22);
      if (cr > 0.02) glow(ctx, p.x, p.y, R * (2.8 + cr * 1.8), COL.coral, cr * 0.5);
      if (D.clickBuff > 1) glow(ctx, p.x, p.y, R * 4.5, COL.coral, 0.35 + 0.15 * Math.sin(time * 8));
      const n = 3 + Math.floor(intensity * 9);
      for (let k = 0; k < n; k++) {
        const a = time * (0.5 + (k % 3) * 0.18) + (k * TAU) / n;
        const rr = R * (1.5 + 0.15 * Math.sin(time * 1.3 + k));
        glow(ctx, p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr * 0.85, R * 0.2, k % 4 === 0 ? COL.gold : COL.aqua, 0.7);
      }
    });
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.sp * breath, (2 - p.sp) * breath);
    drawPearl(ctx, 0, 0, R, p.glint);
    if (ctx.createConicGradient) {
      const cg = ctx.createConicGradient(time * 0.5, 0, 0);
      cg.addColorStop(0, 'rgba(255,170,210,0.2)');
      cg.addColorStop(0.33, 'rgba(127,245,224,0.2)');
      cg.addColorStop(0.66, 'rgba(255,225,150,0.2)');
      cg.addColorStop(1, 'rgba(255,170,210,0.2)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = `rgba(255,255,255,${0.75 + p.glint * 0.25})`;
    ctx.beginPath(); ctx.ellipse(-R * 0.38, -R * 0.42, R * 0.22, R * 0.13, -0.7, 0, TAU); ctx.fill();
    if (p.glint > 0.01) additive(ctx, () => glow(ctx, 0, 0, R * 1.1, COL.white, p.glint * 0.2));
    ctx.restore();

    const ty = p.y + R * 1.32 + 24 * U;
    if (combo > 0.5) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 4 * U;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.32, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(255,${Math.round(150 - cr * 40)},${Math.round(130 - cr * 30)},${0.45 + cr * 0.5})`;
      const a1 = -Math.PI / 2 + TAU * cr;
      ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.32, -Math.PI / 2, a1); ctx.stroke();
      additive(ctx, () => glow(ctx, p.x + Math.cos(a1) * R * 1.32, p.y + Math.sin(a1) * R * 1.32, 10 * U, COL.coral, 0.9));
      ctx.font = `600 ${Math.round(16 * U + cr * 6)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(255,190,178,${0.5 + cr * 0.5})`;
      ctx.fillText(`Combo ×${comboMult().toFixed(2).replace('.', ',')}`, p.x, ty);
    } else if (S.clicks < 3 && !tideAnim) {
      ctx.font = `600 ${Math.round(18 * U)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(200,255,245,${0.55 + 0.35 * Math.sin(time * 3)})`;
      ctx.fillText('Touchez la perle', p.x, ty);
    }
  }

  function drawFx() {
    for (const r of rings) {
      const k = r.life / r.max, e = 1 - (1 - k) ** 3;
      ctx.strokeStyle = `rgba(${r.col},${(1 - k) * 0.8})`;
      ctx.lineWidth = r.w * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(r.x, r.y, lerp(r.r0, r.r1, e), 0, TAU); ctx.stroke();
    }
    for (const b of bubbles) {
      const k = b.life / b.max, a = k < 0.1 ? k * 10 : 1;
      ctx.strokeStyle = `rgba(205,255,248,${0.55 * a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${0.6 * a})`;
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, TAU); ctx.fill();
    }
    additive(ctx, () => {
      for (const m of motes) {
        const a = m.kind === 'pearl' ? 1 - m.t ** 4 : 1;
        ctx.strokeStyle = `rgba(${m.col},${0.45 * a})`;
        ctx.lineWidth = m.size;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(m.px, m.py); ctx.lineTo(m.x, m.y); ctx.stroke();
        glow(ctx, m.x, m.y, m.size * 4, m.col, 0.9 * a);
        glow(ctx, m.x, m.y, m.size * 1.4, COL.white, 0.8 * a);
      }
      for (const s of sparks) {
        const a = 1 - s.life / s.max;
        glow(ctx, s.x, s.y, s.r * 4, s.col, a);
        glow(ctx, s.x, s.y, s.r * 1.3, COL.white, a * 0.8);
      }
    });
  }

  function drawGold() {
    if (!gold) return;
    const g = gold, wob = 1 + Math.sin(time * 6) * 0.04;
    additive(ctx, () => {
      glow(ctx, g.x, g.y, g.r * 4, COL.gold, 0.55 + 0.2 * Math.sin(time * 4));
      const pk = (time * 0.8) % 1;
      ctx.strokeStyle = `rgba(${COL.gold},${(1 - pk) * 0.6})`;
      ctx.lineWidth = 2 * U;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (1 + pk * 1.4), 0, TAU); ctx.stroke();
    });
    ctx.save();
    ctx.translate(g.x, g.y); ctx.scale(wob, 2 - wob);
    const gr = ctx.createRadialGradient(-g.r * 0.3, -g.r * 0.35, 1, 0, 0, g.r);
    gr.addColorStop(0, 'rgba(255,252,230,0.95)');
    gr.addColorStop(0.55, 'rgba(255,210,110,0.35)');
    gr.addColorStop(1, 'rgba(255,190,80,0.85)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, g.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,160,0.95)'; ctx.lineWidth = 2.2 * U; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(-g.r * 0.38, -g.r * 0.4, g.r * 0.25, g.r * 0.13, -0.7, 0, TAU); ctx.fill();
    ctx.rotate(time * 1.5);
    additive(ctx, () => {
      for (let k = 0; k < 4; k++) {
        const a = (k * TAU) / 4;
        glow(ctx, Math.cos(a) * g.r * 0.45, Math.sin(a) * g.r * 0.45, g.r * 0.25, COL.white, 0.5);
      }
    });
    ctx.restore();
  }

  function drawTexts() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of texts) {
      const k = t.life / t.max;
      const pop = k < 0.12 ? easeOutBack(k / 0.12) : 1;
      const a = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      const size = Math.max(1, t.size * pop);
      ctx.font = `600 ${size.toFixed(1)}px ${FONT}`;
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(1,24,30,0.65)'; ctx.lineWidth = Math.max(2, size * 0.16);
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.col;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawTide() {
    const e = easeInOut(clamp(tideAnim.t, 0, 1));
    const front = lerp(-0.1 * W, 2.3 * W, e), back = front - 1.3 * W;
    const g = ctx.createLinearGradient(back, 0, front, 0);
    g.addColorStop(0, 'rgba(10,90,100,0)');
    g.addColorStop(0.1, 'rgba(10,90,100,0.96)');
    g.addColorStop(0.75, 'rgba(70,190,185,0.97)');
    g.addColorStop(0.96, 'rgba(200,255,246,1)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(back, 0);
    for (let y = 0; y <= H + 20; y += 16) ctx.lineTo(front + Math.sin(y * 0.02 + time * 7) * 18 * U + Math.sin(y * 0.055 - time * 4) * 9 * U, y);
    ctx.lineTo(back, H); ctx.closePath(); ctx.fill();
    additive(ctx, () => {
      for (let y = 0; y <= H; y += 22) glow(ctx, front + Math.sin(y * 0.02 + time * 7) * 18 * U, y, 26 * U, COL.white, 0.5);
    });
    if (Math.random() < 0.8) addBubble(front - rand(0, 80) * U, rand(0, H), rand(2, 6));
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    if (shake > 0.3) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawRays();
    drawSnow();
    drawPop(DRAW_FAR);
    ctx.drawImage(bedBack, 0, 0, W, H);
    drawKelp(0);
    drawPop(DRAW_NEAR);
    ctx.drawImage(bedFront, 0, 0, W, H);
    drawKelp(1);
    drawAnemones();
    drawPearlScene();
    drawFx();
    drawGold();
    drawTexts();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(vign, 0, 0, W, H);
    if (D.frenzy > 1) {
      additive(ctx, () => {
        ctx.fillStyle = `rgba(255,190,90,${0.05 + 0.025 * Math.sin(time * 3)})`;
        ctx.fillRect(0, 0, W, H);
      });
    }
    if (tideAnim) drawTide();
  }

  // ======================= Interface =======================
  const bankEl = $('#bank'), bankBox = $('#bankBox'), rateEl = $('#rate'), buffsEl = $('#buffs');
  const shopEl = $('#shop'), upgsEl = $('#upgs'), upgEmpty = $('#upgEmpty'), upgOwned = $('#upgOwned'), upgOwnedN = $('#upgOwnedN');
  const upgCount = $('#upgCount'), tideDot = $('#tideDot'), achCount = $('#achCount');
  const toastsEl = $('#toasts'), modal = $('#modal');
  const SHELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3C6.6 3 3 7.4 3 12.3c0 1.7.5 3.1 1.4 4.3L9 21h6l4.6-4.4c.9-1.2 1.4-2.6 1.4-4.3C21 7.4 17.4 3 12 3z"/><path fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round" d="M12 5.5V19M8.6 6.3l1.6 12.5M15.4 6.3l-1.6 12.5M5.8 9.2 9 19M18.2 9.2 15 19"/></svg>';
  let curTab = 'shop', disp = 0, lastScale = 1;
  const rows = {};

  function toast(title, text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = (kind === 'ach' ? `<span class="badge">${SHELL}</span>` : '') + '<div><b></b><span class="tx"></span></div>';
    el.querySelector('b').textContent = title;
    el.querySelector('.tx').textContent = text;
    toastsEl.append(el);
    while (toastsEl.children.length > 3) toastsEl.firstElementChild.remove();
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  }

  let modalOnClose = null;
  function openModal(title, html, acts, onClose) {
    $('#mTitle').textContent = title;
    $('#mBody').innerHTML = html;
    const box = $('#mActs');
    box.innerHTML = '';
    modalOnClose = onClose || null;
    for (const a of acts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || '');
      b.textContent = a.label;
      b.addEventListener('click', () => { closeModal(); if (a.fn) a.fn(); });
      box.append(b);
    }
    modal.hidden = false;
    box.lastElementChild?.focus();
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    const f = modalOnClose; modalOnClose = null;
    if (f) f();
  }
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  // ---------- Onglets ----------
  const tabBtns = document.querySelectorAll('.tabs [role=tab]');
  const panes = document.querySelectorAll('[data-pane]');
  function setTab(id) {
    curTab = id;
    tabBtns.forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.tab === id));
      if (b.dataset.tab === id) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    panes.forEach((p) => (p.hidden = p.dataset.pane !== id));
    $('#tabBody').scrollTop = 0;
    ui(true);
  }
  tabBtns.forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // ---------- Boutique ----------
  function buildShop() {
    for (const c of CREATURES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'row crea';
      b.innerHTML = `<img class="ico" alt="" src="${iconURL(c.id)}"><span class="info"><span class="nm"></span><span class="sub"></span></span><span class="side"><span class="cnt"></span><span class="cost"></span></span><span class="bar"><i></i></span>`;
      b.addEventListener('click', () => { if (rows[c.id].mode === 'k') buyCreature(c, b); });
      b.addEventListener('animationend', (e) => { if (e.animationName === 'shine') b.classList.remove('shine'); });
      shopEl.append(b);
      rows[c.id] = { el: b, nm: b.querySelector('.nm'), sub: b.querySelector('.sub'), cnt: b.querySelector('.cnt'), cost: b.querySelector('.cost'), bar: b.querySelector('.bar i'), mode: '', ok: null, w: -1 };
    }
  }
  function updateShop() {
    let mystery = false;
    CREATURES.forEach((c, idx) => {
      const r = rows[c.id], n = owned(c);
      const known = idx === 0 || n > 0 || S.allTotal >= c.cost * 0.4;
      const mode = known ? 'k' : mystery ? 'h' : 'm';
      if (mode === 'm') mystery = true;
      if (mode !== r.mode) {
        r.mode = mode;
        r.el.hidden = mode === 'h';
        r.el.classList.toggle('mystery', mode === 'm');
        r.el.querySelector('.ico').src = iconURL(c.id, mode === 'm');
        r.el.setAttribute('aria-disabled', String(mode !== 'k'));
        setText(r.nm, mode === 'k' ? c.name : '???');
        r.el.title = mode === 'k' ? c.desc : '';
      }
      if (mode === 'h') return;
      const k = mode === 'k' ? qtyFor(c) : 1;
      const cost = costOf(c, n, k);
      const ok = mode === 'k' && S.lueur + 1e-9 >= cost;
      setText(r.cost, (k > 1 ? `×${k} · ` : '') + fmt(cost));
      setText(r.cnt, n > 0 ? fmt(n) : '');
      let sub;
      if (mode === 'm') sub = 'Une silhouette s’approche dans le noir…';
      else if (n === 0) sub = `${c.desc} +${fmtRate(D.each[c.id])}/s`;
      else {
        const share = D.lpsBase > 0 ? (D.each[c.id] * n) / D.lpsBase * 100 : 0;
        sub = `+${fmtRate(D.each[c.id])}/s chacun · ${share < 1 ? '<1' : Math.round(share)}${NBSP}% du total`;
      }
      setText(r.sub, sub);
      const w = Math.round(clamp(S.lueur / cost, 0, 1) * 200) / 2;
      if (w !== r.w) { r.w = w; r.bar.style.width = w + '%'; }
      r.el.classList.toggle('no', !ok && mode === 'k');
      if (ok !== r.ok) {
        if (ok && r.ok === false) r.el.classList.add('shine');
        r.ok = ok;
        r.el.classList.toggle('ok', ok);
      }
    });
  }
  document.querySelectorAll('.qty button').forEach((b) => b.addEventListener('click', () => {
    S.qty = Number(b.dataset.q);
    applySettings();
    updateShop();
  }));

  // ---------- Améliorations ----------
  let upgKey = null, availList = [];
  function renderUpgrades(force) {
    availList = UPGRADES.filter((u) => !upgSet.has(u.id) && u.req(S)).sort((a, b) => a.cost - b.cost);
    const key = availList.map((u) => u.id).join();
    let n = 0;
    for (const u of availList) if (S.lueur >= u.cost) n++;
    upgCount.hidden = n === 0;
    setText(upgCount, String(n));
    if (curTab !== 'upg' && !force) { if (key !== upgKey) upgKey = null; return; }
    if (key !== upgKey || force) {
      upgKey = key;
      upgsEl.innerHTML = availList.map((u) => `<button type="button" class="row upg" data-id="${u.id}"><img class="ico" alt="" src="${iconURL(u.icon)}"><span class="info"><span class="nm">${u.name}</span><span class="sub">${u.desc}</span></span><span class="side"><span class="cost">${fmt(u.cost)}</span></span><span class="bar"><i></i></span></button>`).join('');
      upgEmpty.hidden = availList.length > 0;
      upgOwned.innerHTML = S.upgrades.map((id) => `<img src="${iconURL(UPG[id].icon)}" alt="${UPG[id].name}" title="${UPG[id].name} — ${UPG[id].desc}">`).join('');
      setText(upgOwnedN, `(${S.upgrades.length})`);
    }
    for (const b of upgsEl.children) {
      const u = UPG[b.dataset.id];
      const ok = S.lueur >= u.cost;
      if (b._ok !== ok) { b._ok = ok; b.classList.toggle('ok', ok); b.classList.toggle('no', !ok); }
      const w = Math.round(clamp(S.lueur / u.cost, 0, 1) * 200) / 2;
      if (b._w !== w) { b._w = w; b.querySelector('.bar i').style.width = w + '%'; }
    }
  }
  upgsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (b && UPG[b.dataset.id]) buyUpgrade(UPG[b.dataset.id], b);
  });

  // ---------- Trophées ----------
  function buildAch() {
    $('#achGrid').innerHTML = ACHIEVEMENTS.map((a) => `<div class="ach locked" data-id="${a.id}"><span class="badge">${SHELL}</span><span><b>${a.name}</b><small>${a.desc}</small></span></div>`).join('');
  }
  function updateAch() {
    const n = S.ach.length;
    setText(achCount, `${n}/${ACHIEVEMENTS.length}`);
    if (curTab !== 'ach') return;
    setText($('#achSub'), `${n} sur ${ACHIEVEMENTS.length} débloqués. Chaque trophée ajoute 1${NBSP}% à toute la production : +${n}${NBSP}% en ce moment.`);
    for (const el of $('#achGrid').children) el.classList.toggle('locked', !achSet.has(el.dataset.id));
  }
  function checkAch() {
    for (const a of ACHIEVEMENTS) {
      if (achSet.has(a.id) || !a.test(S, D)) continue;
      achSet.add(a.id); S.ach.push(a.id);
      recalc();
      toast(a.name, a.desc, 'ach');
      Sfx.achievement();
    }
  }

  // ---------- Marée ----------
  function updateTide() {
    const g = perlesGain();
    tideDot.hidden = g < 1;
    if (curTab !== 'tide') return;
    setText($('#tPerles'), fmt(S.perles));
    setText($('#tBonus'), `+${fmt(S.perles * 10)}${NBSP}%`);
    setText($('#tGain'), fmt(g));
    const prev = g * g * 1e7, next = (g + 1) * (g + 1) * 1e7;
    const k = clamp((S.runTotal - prev) / (next - prev), 0, 1);
    $('#tBar').style.width = (k * 100).toFixed(1) + '%';
    setText($('#tNext'), g < 1
      ? `Récoltez ${fmt(1e7)} lueurs pendant cette plongée pour obtenir votre première perle (${Math.floor(k * 100)}${NBSP}%).`
      : `Prochaine perle à ${fmt(next)} lueurs récoltées pendant cette plongée (${Math.floor(k * 100)}${NBSP}%).`);
    $('#tideBtn').disabled = g < 1 || !!tideAnim;
  }
  $('#tideBtn').addEventListener('click', askTide);

  // ---------- Journal ----------
  const STATS = [
    ['Lueurs récoltées en tout', () => fmt(S.allTotal)],
    ['Lueurs de cette plongée', () => fmt(S.runTotal)],
    ['Production par seconde', () => fmtRate(D.lps)],
    ['Valeur d’un clic', () => fmt(clickBase(), 1)],
    ['Clics sur la perle', () => fmt(S.clicks)],
    ['Coups critiques', () => `${fmt(S.crits)} (${Math.round(D.critChance * 100)}${NBSP}% de chance)`],
    ['Meilleur combo', () => fmt(S.maxCombo)],
    ['Bulles dorées éclatées', () => fmt(S.goldens)],
    ['Créatures', () => fmt(totalOwned(S))],
    ['Perles de nacre', () => fmt(S.perles)],
    ['Grandes marées', () => fmt(S.prestiges)],
    ['Temps de jeu', () => fmtTime(S.play)],
  ];
  function buildStats() {
    $('#stats').innerHTML = STATS.map(([l]) => `<dt>${l}</dt><dd></dd>`).join('');
  }
  function updateStats() {
    if (curTab !== 'opt') return;
    const dds = $('#stats').querySelectorAll('dd');
    STATS.forEach(([, f], i) => setText(dds[i], f()));
  }

  function applySettings() {
    Sfx.setEnabled(S.sound);
    $('#mute').setAttribute('aria-pressed', String(!S.sound));
    $('#mute').setAttribute('aria-label', S.sound ? 'Couper le son' : 'Activer le son');
    $('#optSound').setAttribute('aria-pressed', String(S.sound));
    $('#optFx').setAttribute('aria-pressed', String(S.fx));
    document.querySelectorAll('.qty button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.q) === S.qty)));
  }
  const toggleSound = () => { S.sound = !S.sound; Sfx.init(); applySettings(); };
  $('#mute').addEventListener('click', toggleSound);
  $('#optSound').addEventListener('click', toggleSound);
  $('#optFx').addEventListener('click', () => { S.fx = !S.fx; applySettings(); });
  $('#btnSave').addEventListener('click', () => {
    const ok = saveLocal();
    toast(ok ? 'Partie enregistrée' : 'Enregistrement impossible', ok ? 'Votre progression est sauvegardée dans ce navigateur.' : 'Ce navigateur refuse le stockage local : utilisez le code de sauvegarde.');
  });
  $('#btnExport').addEventListener('click', () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(serialize()))));
    const ta = $('#saveText');
    ta.value = code; ta.select();
    const done = () => toast('Code copié', 'Collez-le où vous voulez pour garder votre partie.');
    const fail = () => toast('Code prêt', 'Le code est sélectionné : copiez-le avec Ctrl+C ou un appui long.');
    try { navigator.clipboard.writeText(code).then(done, fail); } catch (e) { fail(); }
  });
  $('#btnImport').addEventListener('click', () => {
    let o = null;
    try { o = JSON.parse(decodeURIComponent(escape(atob($('#saveText').value.trim())))); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || o.v !== 1) { toast('Code illisible', 'Vérifiez que le code est complet, sans espace en trop.'); return; }
    openModal('Charger cette sauvegarde ?', '<p>La partie en cours sera remplacée par celle du code.</p>',
      [{ label: 'Annuler' }, { label: 'Charger', cls: 'primary', fn: () => { loadState(sanitize(o)); saveLocal(); toast('Sauvegarde chargée', 'Bonne plongée !'); } }]);
  });
  $('#btnReset').addEventListener('click', () => {
    openModal('Tout recommencer ?', '<p>Lueurs, créatures, améliorations, perles et trophées seront effacés. Cette action est définitive.</p>',
      [{ label: 'Annuler' }, { label: 'Tout effacer', cls: 'danger solid', fn: () => { loadState(fresh()); saveLocal(); toast('Nouvelle plongée', 'L’abysse vous attend.'); } }]);
  });

  function loadState(s) {
    S = s;
    upgSet = new Set(S.upgrades); achSet = new Set(S.ach);
    for (const k in POP) POP[k].length = 0;
    motes.length = 0; combo = 0; gold = null; goldTimer = rand(35, 60);
    recalc();
    syncPop(null);
    disp = S.lueur;
    applySettings();
    upgKey = null;
    ui(true);
  }

  // ---------- Bonus actifs ----------
  let buffKey = '';
  function updateBuffs() {
    const key = S.buffs.map((b) => b.k).join();
    if (key !== buffKey) {
      buffKey = key;
      buffsEl.innerHTML = S.buffs.map((b) => `<span class="buff ${b.k}">${BUFFS[b.k].name} · ${BUFFS[b.k].what} ×${b.m}<i></i></span>`).join('');
    }
    S.buffs.forEach((b, i) => { const el = buffsEl.children[i]; if (el) el.lastElementChild.style.width = (clamp(b.left / b.dur, 0, 1) * 100).toFixed(1) + '%'; });
  }

  function ui(force) {
    updateShop();
    renderUpgrades(force);
    updateAch();
    updateTide();
    updateStats();
    updateBuffs();
  }

  function hud(dt) {
    if (modal.hidden) {
      const target = S.lueur;
      if (Math.abs(target - disp) < 0.5 || !isFinite(disp)) disp = target;
      else disp += (target - disp) * (1 - Math.exp(-dt * 10));
    }
    setText(bankEl, fmt(disp));
    setText(rateEl, fmtRate(D.lps));
    const sc = 1 + hudBump * 0.09;
    if (Math.abs(sc - lastScale) > 0.002) { lastScale = sc; bankBox.style.transform = `scale(${sc.toFixed(3)})`; }
  }

  // ======================= Entrées =======================
  function scenePoint(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  const onPearl = (x, y) => Math.hypot(x - pearl.x, y - pearl.y) < pearl.R * 1.25;
  const onGold = (x, y) => gold && Math.hypot(x - gold.x, y - gold.y) < gold.r * 1.4;
  canvas.addEventListener('pointerdown', (e) => {
    Sfx.init();
    const [x, y] = scenePoint(e);
    if (onGold(x, y)) popGold();
    else if (onPearl(x, y)) clickPearl(x, y);
    else splash(x, y);
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = scenePoint(e);
    canvas.style.cursor = onGold(x, y) || onPearl(x, y) ? 'pointer' : 'default';
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.repeat || !modal.hidden) return;
    const a = document.activeElement;
    if ((e.code === 'Space' || e.key === ' ') && (a === document.body || a === canvas || !a)) {
      e.preventDefault();
      Sfx.init();
      clickPearl(pearl.x + rand(-0.5, 0.5) * pearl.R, pearl.y + rand(-0.5, 0.5) * pearl.R);
    }
  });
  addEventListener('pointerdown', () => Sfx.init(), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveLocal(); });
  addEventListener('pagehide', saveLocal);

  // ======================= Boucle =======================
  let last = 0, uiT = 0, achT = 0, saveT = 0, hudT = 0;
  function frame(now) {
    const rdt = Math.max(0, (now - last) / 1000);
    last = now;
    const dt = Math.min(rdt, 1 / 20);
    let edt = rdt;
    if (rdt > 10) {
      // Onglet resté en arrière-plan : on applique le rendement « hors ligne ».
      const g = D.lpsBase * Math.min(rdt, 12 * 3600) * D.offline;
      earn(g);
      if (g > 0) toast('Bon retour !', `+${fmt(g)} lueurs récoltées en ${fmtTime(rdt)}`, 'gold');
      edt = 0;
    }
    time += dt;
    update(dt, edt);
    draw();
    hud(dt);
    uiT += rdt; if (uiT > 0.12) { uiT = 0; ui(false); }
    achT += rdt; if (achT > 0.5) { achT = 0; checkAch(); }
    hudT += rdt; if (hudT > 2) { hudT = 0; measureHud(); }
    saveT += rdt; if (saveT > 15) { saveT = 0; saveLocal(); }
    requestAnimationFrame(frame);
  }

  function offlineGains() {
    const away = (Date.now() - S.lastSave) / 1000;
    if (!(away > 60)) return;
    if (S.buffs.length) { for (const b of S.buffs) b.left -= away; S.buffs = S.buffs.filter((b) => b.left > 0); recalc(); }
    if (D.lpsBase <= 0) return;
    const secs = Math.min(away, 12 * 3600);
    const g = D.lpsBase * secs * D.offline;
    const before = S.lueur;
    earn(g);
    disp = before;
    openModal('Bon retour parmi les abysses',
      `<p>Pendant vos ${fmtTime(away)} d’absence, vos créatures ont récolté</p><span class="big">+${fmt(g)}</span><p>lueurs, soit ${Math.round(D.offline * 100)}${NBSP}% de leur production${away > 12 * 3600 ? ' (12 h au maximum)' : ''}.</p>`,
      [{ label: 'Récolter', cls: 'primary' }],
      () => {
        for (let k = 0; k < 30 * fxMul(); k++) addMote(pearl.x + rand(-1, 1) * pearl.R, pearl.y + rand(-1, 1) * pearl.R, hudTarget.x + rand(-30, 30), hudTarget.y, COL.aqua, 'hud');
        burst(pearl.x, pearl.y, 40, COL.aqua, 80, 300);
        Sfx.gold();
      });
  }

  function start(data) {
    const fromHot = !!(data && data.save);
    const loaded = fromHot ? data.save : loadLocal();
    S = sanitize(loaded);
    upgSet = new Set(S.upgrades); achSet = new Set(S.ach);
    recalc();
    buildShop(); buildAch(); buildStats();
    resize();
    syncPop(null);
    disp = S.lueur;
    applySettings();
    ui(true);
    if (loaded && !fromHot) offlineGains();
    const sceneObserver = new ResizeObserver(() => resize());
    sceneObserver.observe(wrap);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureHud);
    requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ save: serialize() }));
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
}
