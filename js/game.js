'use strict';
// Mine de rien — boucle de jeu, interface et sauvegarde.
{
  const $ = (s) => document.querySelector(s);
  let acted = false;
  const focusEl = (el) => { if (el && acted) el.focus({ preventScroll: true }); };
  addEventListener('pointerdown', () => { acted = true; }, true);
  addEventListener('keydown', () => { acted = true; }, true);
  const SAVE_KEY = 'mine-de-rien-v1';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ================= État =================
  function freshState() {
    return {
      v: 1, life: 1, wins: 0, day: 1, phase: 'home',
      money: 0, pick: 0, up: {}, depth: 0, rep: 0,
      bills: [], nextBill: 0, paidLife: 0, loansUsed: 0, lastEarned: 0,
      skills: {}, souvenirs: 0, draw: null,
      mineDay: null, broke: null, intro: false,
      stats: { days: 0, rocks: 0, coins: 0, best: 0, crits: 0, hits: 0, misses: 0, faillites: 0, nuggets: 0, paid: 0, powers: 0 },
      opts: { sound: true, fx: !reduceMotion },
    };
  }
  function sanitize(o) {
    const s = freshState();
    if (!o || typeof o !== 'object') return s;
    const num = (v, d, min = 0) => (typeof v === 'number' && isFinite(v) && v >= min ? v : d);
    for (const k of ['life', 'wins', 'day', 'money', 'pick', 'depth', 'rep', 'nextBill', 'paidLife', 'loansUsed', 'souvenirs', 'lastEarned']) s[k] = num(o[k], s[k]);
    s.pick = clamp(Math.floor(s.pick), 0, PICKS.length - 1);
    s.depth = clamp(Math.floor(s.depth), 0, DEPTHS.length - 1);
    s.day = Math.max(1, Math.floor(s.day));
    s.nextBill = clamp(Math.floor(s.nextBill), 0, FINAL_BILL + 1);
    if (['home', 'mine', 'brocante'].includes(o.phase)) s.phase = o.phase;
    if (o.up) for (const u of UPGRADES) if (typeof o.up[u.id] === 'number') s.up[u.id] = clamp(Math.floor(o.up[u.id]), 0, u.max);
    if (o.skills) for (const k of SKILLS) if (typeof o.skills[k.id] === 'number') s.skills[k.id] = clamp(Math.floor(o.skills[k.id]), 0, k.max);
    if (!o.skills && o.charms) {
      // anciennes sauvegardes : les porte-bonheur deviennent des compétences de l'arbre
      const MAP = { fer: 's1', gants: 'f1', piece: 'o1', trefle: 'e1', heritage: 'o5', carnet: 't1', hermine: 't2' };
      for (const [old, id] of Object.entries(MAP)) if (typeof o.charms[old] === 'number') s.skills[id] = clamp(Math.floor(o.charms[old]), 0, SKILL[id].max);
      for (const k of SKILLS) if (s.skills[k.id] && k.req.some((q) => !s.skills[q])) for (const q of k.req) s.skills[q] = Math.max(1, s.skills[q] || 0);
    }
    if (o.draw && Array.isArray(o.draw.ids)) {
      const ids = o.draw.ids.filter((id) => SKILL[id]).slice(0, 3);
      s.draw = { ids, chosen: ids.includes(o.draw.chosen) ? o.draw.chosen : null, spent: num(o.draw.spent, 0) };
    }
    if (Array.isArray(o.bills)) {
      s.bills = o.bills.filter((b) => b && typeof b.amt === 'number' && isFinite(b.amt) && typeof b.due === 'number').slice(-80).map((b) => ({
        k: typeof b.k === 'number' ? b.k : -1, name: String(b.name || 'Facture').slice(0, 60), amt: Math.max(0, b.amt), due: Math.floor(b.due),
        paid: !!b.paid, loan: !!b.loan, aunt: !!b.aunt, paidDay: num(b.paidDay, 0),
      }));
    }
    if (o.stats) for (const k in s.stats) s.stats[k] = num(o.stats[k], 0);
    if (o.opts) {
      s.opts.sound = o.opts.sound !== false;
      if (typeof o.opts.fx === 'boolean') s.opts.fx = o.opts.fx;
    }
    s.intro = !!o.intro;
    const m = o.mineDay;
    if (m && typeof m.swings === 'number') {
      s.mineDay = { swings: Math.floor(num(m.swings, 0)), max: num(m.max, 24, 1), bonus: Math.floor(num(m.bonus, 0)), earned: num(m.earned, 0), broken: num(m.broken, 0), crits: num(m.crits, 0), hits: num(m.hits, 0), best: num(m.best, 0), misses: num(m.misses, 0) };
      if (m.act && typeof m.act === 'object') {
        s.mineDay.act = {};
        for (const k of ['dyn', 'zap', 'quake', 'rage']) s.mineDay.act[k] = clamp(Math.floor(num(m.act[k], 0)), 0, 9);
      }
    }
    if (s.phase === 'mine' && !s.mineDay) s.phase = 'home';
    if (o.broke && typeof o.broke === 'object') s.broke = { kind: o.broke.kind === 'victoire' ? 'victoire' : 'faillite', paid: num(o.broke.paid, 0), gain: num(o.broke.gain, 0), day: num(o.broke.day, 1) };
    if (s.phase === 'brocante' && !s.broke) s.broke = { kind: 'faillite', paid: 0, gain: 0, day: s.day };
    return s;
  }

  let S = freshState(), V = derive(S), D = null;
  const recalc = () => { V = derive(S); };
  const comboMult = () => 1 + 0.02 * Math.min(combo, V.comboCap);
  const repBonus = () => Math.round(V.rep * 100);
  const loansLeft = () => Math.max(0, V.loans - S.loansUsed);
  const decFmt = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const dmgFmt = (n) => (n < 100 ? decFmt(n) : fmt(n));
  const multFmt = (n) => '×' + n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function saveLocal() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }
  function loadLocal() { try { const t = localStorage.getItem(SAVE_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

  // ================= Canevas et décor =================
  const cv = $('#cv'), ctx = cv.getContext('2d');
  let W = 800, H = 600, DPR = 1, UI = 1, wallCv = null, layout = { top: 100, floor: 520, beam: 26 };
  let coinTarget = { x: 40, y: 30 }, barTarget = { x: 200, y: 70 };
  let slots = [];

  function resize() {
    const r = cv.getBoundingClientRect();
    W = Math.max(300, r.width || innerWidth); H = Math.max(300, r.height || innerHeight);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    UI = clamp(Math.min(W, H) / 720, 0.62, 1.15);
    const hud = $('.hud').getBoundingClientRect();
    const floor = H - Math.max(86, H * 0.13);
    layout = { top: Math.min(hud.bottom - r.top + 8, H * 0.4), floor, beam: clamp(W * 0.035, 16, 38) };
    const ci = $('#hMoneyBox .coin-ico').getBoundingClientRect();
    coinTarget = { x: ci.left - r.left + ci.width / 2, y: ci.top - r.top + ci.height / 2 };
    const bi = $('#hSwingBox .bar').getBoundingClientRect();
    barTarget = { x: bi.left - r.left + bi.width * 0.5, y: bi.top - r.top + bi.height / 2 };
    buildWall();
    if (D) layoutSlots(true);
  }
  function buildWall() {
    wallCv = document.createElement('canvas');
    wallCv.width = Math.round(W * DPR); wallCv.height = Math.round(H * DPR);
    const c = wallCv.getContext('2d');
    c.scale(DPR, DPR);
    drawWall(c, W, H, S.depth, layout);
  }

  function layoutSlots(keep) {
    const n = V.slots;
    const x0 = layout.beam + 12, x1 = W - layout.beam - 12;
    const y0 = layout.top + 6, y1 = layout.floor - 4;
    const aw = x1 - x0, ah = Math.max(140, y1 - y0);
    const cols = clamp(Math.round(Math.sqrt((n * aw) / ah)), 2, n);
    const rows = Math.ceil(n / cols);
    const cw = aw / cols, ch = ah / rows;
    const R = clamp(Math.min(cw * 0.4, ch * 0.35), 22, 92);
    const rng = mulberry32(77 + n * 13);
    const old = slots;
    slots = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, col = i % cols;
      const off = ((cols - inRow) * cw) / 2;
      const x = x0 + off + (col + 0.5) * cw + (rng() - 0.5) * cw * 0.2;
      const y = y0 + (row + 0.56) * ch + (rng() - 0.5) * ch * 0.14;
      slots.push({ i, x, y, R, rock: null, respawn: 0.15 + i * 0.07 });
    }
    if (keep) {
      for (let i = 0; i < Math.min(old.length, slots.length); i++) {
        const r = old[i].rock;
        if (!r) continue;
        const s = slots[i];
        r.slot = s; r.x = s.x; r.y = s.y; r.R = s.R * r.t.size;
        r.img = makeRockImage(r, DPR);
        s.rock = r; s.respawn = 0;
      }
    }
  }

  // ================= Roches =================
  function pickType() {
    const ws = rockWeights(S.depth, V).map(([id, w]) => [id, id === 'gourde' && (!D || D.bonus <= 0) ? 0 : w]);
    const total = ws.reduce((a, x) => a + x[1], 0);
    let r = Math.random() * total;
    for (const [id, w] of ws) if ((r -= w) <= 0) return id;
    return ws[0][0];
  }
  function newWeak() {
    const a = Math.random() * TAU, d = 0.1 + Math.random() * 0.42;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.78 - 0.05 };
  }
  const weakR = (r) => Math.max(8, r.R * V.weak);
  function makeRock(slot) {
    const type = pickType(), t = ROCKS[type];
    const seed = (Math.random() * 1e9) | 0, rng = mulberry32(seed);
    const hp = t.stamina ? Math.max(1, V.dmg * 1.5) : t.hp * depthHp(S.depth);
    const r = {
      slot, type, t, seed, x: slot.x, y: slot.y, R: slot.R * t.size, hp, max: hp,
      pts: blobPoints(rng, 9 + ((rng() * 4) | 0), 0.24), cracks: [], age: 0, sq: 0, sqv: 0, hitT: 0, flash: 0, wob: rng() * TAU, weak: newWeak(),
      hits: 0, golden: !t.stamina && Math.random() < V.legend,
    };
    if (t.magma) {
      r.lava = [];
      for (let i = 0; i < 4; i++) {
        const pts = []; let a = rng() * TAU, x = Math.cos(a) * 0.15, y = Math.sin(a) * 0.15;
        pts.push([x, y]);
        for (let k = 0; k < 4; k++) { a += (rng() - 0.5) * 1.2; x += Math.cos(a) * 0.17; y += Math.sin(a) * 0.17; if (x * x + y * y > 0.62) break; pts.push([x, y]); }
        r.lava.push(pts);
      }
    }
    r.img = makeRockImage(r, DPR);
    return r;
  }

  // ================= Particules =================
  const parts = [];
  const motes = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.6, 1.8), v: rand(4, 12), p: rand(0, TAU) }));
  const fxOn = () => S.opts.fx;
  function addP(p) { if (parts.length < 650) parts.push(p); }
  function text(x, y, str, col, size, big) { addP({ type: 'text', x: x + rand(-10, 10) * UI, y, vy: -70 * UI, life: 0, max: big ? 1.1 : 0.8, str, col, size: size * UI, big }); }
  function ring(x, y, r0, r1, col, w = 4, max = 0.4) { addP({ type: 'ring', x, y, r0, r1, col, w, life: 0, max }); }
  function sparks(x, y, n, col, speed = 320) {
    if (!fxOn()) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(0.3, 1) * speed * UI;
      addP({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 300 * UI, life: 0, max: rand(0.25, 0.55), col, len: rand(6, 14) * UI });
    }
  }
  function chips(x, y, col, n) {
    if (!fxOn()) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05), sp = rand(120, 330) * UI;
      addP({ type: 'chip', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 1100 * UI, life: 0, max: rand(0.5, 0.9), col: col[(Math.random() * 3) | 0], s: rand(3, 6.5) * UI, rot: rand(0, TAU), vr: rand(-12, 12), floor: layout.floor + rand(0, 26) });
    }
  }
  function dust(x, y, n, col = '210,190,160', size = 1) {
    if (!fxOn()) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(20, 90) * UI;
      addP({ type: 'dust', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 0, max: rand(0.5, 0.9), r: rand(6, 13) * UI * size, col });
    }
  }
  function shards(r) {
    const n = r.pts.length, col = r.t.col;
    for (let i = 0; i < n; i++) {
      const a = r.pts[i], b = r.pts[(i + 1) % n];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(my, mx);
      const sp = rand(150, 340) * UI;
      const k = 0.62, poly = [[-mx * r.R * 0.55 * k, -my * r.R * 0.55 * k], [(a[0] - mx * 0.55) * r.R * k, (a[1] - my * 0.55) * r.R * k], [(b[0] - mx * 0.55) * r.R * k, (b[1] - my * 0.55) * r.R * k]];
      addP({ type: 'shard', x: r.x + mx * r.R * 0.55, y: r.y + my * r.R * 0.55, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 160 * UI, g: 1300 * UI, life: 0, max: rand(0.7, 1.0), rot: 0, vr: rand(-8, 8), poly, col: r.t.stamina ? '#4f8fb8' : col[i % 3], floor: layout.floor + rand(4, 30) });
    }
  }
  function spawnCoins(x, y, value, gem) {
    const n = clamp(Math.round(2 + Math.log10(value + 1) * 2.2), 3, 14);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1), sp = rand(170, 400) * UI;
      addP({ type: 'coin', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 1000 * UI, life: 0, delay: rand(0.3, 0.55) + i * 0.035, val: value / n, spin: rand(0, TAU), vs: rand(8, 16), r: 7 * UI + 1.5, gem, home: null, floor: Math.min(layout.floor + 20, y + rand(30, 70) * UI) });
    }
    pending += value;
  }
  function drops(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rand(-1, 1), sp = rand(120, 280) * UI;
      addP({ type: 'drop', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900 * UI, life: 0, delay: rand(0.2, 0.4) + i * 0.03, home: null, r: 5 * UI + 1 });
    }
  }

  // ================= Journée à la mine =================
  let time = 0, last = 0, shake = 0, freeze = 0, flash = 0;
  let cool = 0, queued = false, ending = 0, pending = 0, combo = 0;
  let nug = null, nugT = 9, focusIdx = -1, lastSpawnSnd = 0, bumpT = 0, flashCol = '255,190,110';
  let armed = null, rageT = 0, quakeT = 0, lastCall = false;
  const timers = [];
  const after = (t, fn) => timers.push({ t, fn });
  const pick = { swing: 1 };
  const ptr = { x: -200, y: -200, down: false, inside: false, type: 'mouse', lastT: 0 };

  function startDay(resume) {
    if (!resume) S.mineDay = { swings: V.stamina, max: V.stamina, bonus: Math.floor(V.stamina * 0.5), earned: 0, broken: 0, crits: 0, hits: 0, best: 0, misses: 0 };
    D = S.mineDay;
    if (!D.act) D.act = { dyn: V.dynN, zap: V.zapN, quake: V.quakeN, rage: V.rageN };
    armed = null; rageT = 0; quakeT = 0; lastCall = false; timers.length = 0;
    S.phase = 'mine';
    combo = 0; ending = 0; pending = 0; cool = 0; queued = false; nug = null; nugT = rand(7, 11) / V.nugFreq; focusIdx = -1;
    parts.length = 0;
    showScreen('mine');
    buildWall();
    layoutSlots(false);
    $('#hDay').textContent = `Jour ${S.day}`;
    $('#hDepth').textContent = DEPTHS[S.depth];
    updateHUD(); comboUI(); renderPowers();
    saveLocal();
    focusEl(cv);
  }

  function swingAt(x, y) {
    pick.swing = 0;
    if (nug && Math.hypot(x - nug.x, y - nug.y) < 30 * UI + 10) { catchNugget(); return; }
    let best = null, bd = Infinity;
    for (const s of slots) {
      const r = s.rock;
      if (!r || r.age < 0.12) continue;
      const d = Math.hypot(x - r.x, y - r.y);
      if (d <= r.R * 0.98 && d < bd) { best = r; bd = d; }
    }
    const raging = rageT > 0;
    if (!raging) D.swings--;
    if (best) {
      hitRock(best, x, y);
      if (!raging && V.free && Math.random() < V.free) { D.swings++; text(x, y + 22 * UI, 'Coup gratuit', '#bfe6ff', 16); }
    } else missAt(x, y);
    if (!raging && D.swings > 0 && D.swings <= 3) Sfx.lowTick();
    if (D.swings <= 0) { D.swings = 0; queued = false; }
    updateHUD();
  }

  function hitRock(r, x, y) {
    const wx = r.x + r.weak.x * r.R, wy = r.y + r.weak.y * r.R;
    const weak = Math.hypot(x - wx, y - wy) <= weakR(r) + 3;
    combo++; D.hits++; S.stats.hits++;
    D.best = Math.max(D.best, combo); S.stats.best = Math.max(S.stats.best, combo);
    let dmg = V.dmg * (weak ? V.crit : 1);
    if (r.hits === 0 && V.opener) dmg *= 1 + V.opener;
    if (combo >= 15 && V.fury) dmg *= 1 + V.fury;
    if (D.swings < 5 && V.last) dmg *= 1 + V.last;
    r.hits++;
    const blunt = r.t.armor && !weak;
    if (blunt) dmg *= r.t.armor;
    const master = !r.t.stamina && V.master && Math.random() < V.master;
    if (master) {
      dmg = Math.max(dmg, r.hp);
      text(x, y - 48 * UI, 'Coup de maître !', '#ffe08a', 22, true);
      if (fxOn()) shake = Math.max(shake, 8);
    }
    r.hp -= dmg;
    if (!r.t.stamina && r.cracks.length < 7) r.cracks.push(makeCrack(clamp((x - r.x) / r.R, -0.6, 0.6), clamp((y - r.y) / r.R, -0.6, 0.6)));
    r.sqv += weak ? 7.5 : 4.5; r.hitT = 1; r.flash = 1;
    chips(x, y, r.t.stamina ? ['#4f8fb8', '#9fd3ef', '#2f6185'] : r.t.col, weak ? 9 : 5);
    if (weak) {
      D.crits++; S.stats.crits++;
      Sfx.crit(Math.floor(combo / 4));
      sparks(x, y, 14, '255,226,150');
      ring(x, y, weakR(r), weakR(r) * 4, '255,240,200', 4);
      if (fxOn()) { freeze = Math.max(freeze, 0.045); shake = Math.max(shake, 5); }
      text(x, y - 22 * UI, `${dmgFmt(dmg)} !`, '#ffe08a', 26, true);
    } else {
      if (blunt) { Sfx.clunk(); sparks(x, y, 4, '220,220,230', 200); } else Sfx.hit(r.t.crystal ? 1.25 : r.t.gold ? 1.1 : r.t.stamina ? 0.8 : 1);
      text(x, y - 16 * UI, blunt ? `${dmgFmt(dmg)} · dur` : dmgFmt(dmg), blunt ? '#d6d9e0' : '#fff6e6', 18);
    }
    r.weak = newWeak();
    if (rageT > 0) sparks(x, y, 6, '255,140,60', 260);
    if (r.hp <= 1e-9) breakRock(r);
    // effets des compétences de la branche Pouvoirs
    if (V.boomProc && Math.random() < V.boomProc) after(0.05, () => boomAt(x, y, r.R * 1.9, V.dmg * 3, false));
    if (V.zapProc && Math.random() < V.zapProc) after(0.04, () => arcFrom(r, x, y));
    comboUI(true);
  }

  function breakRock(r) {
    if (r.slot.rock !== r) return;
    r.slot.rock = null; r.slot.respawn = rand(0.45, 0.8);
    D.broken++; S.stats.rocks++;
    shards(r);
    dust(r.x, r.y + r.R * 0.3, 8, r.t.stamina ? '170,210,235' : '205,185,155', r.R / 45);
    ring(r.x, r.y, r.R * 0.6, r.R * 1.8, '255,235,200', 3, 0.35);
    Sfx.crumble(r.R / 50);
    if (fxOn()) { shake = Math.max(shake, 4 + r.R * 0.06); freeze = Math.max(freeze, 0.03); }
    if (r.t.stamina) {
      const give = Math.max(0, Math.min(V.gourdeGive, D.bonus));
      D.swings += give; D.bonus -= give;
      Sfx.gulp();
      drops(r.x, r.y, 8);
      text(r.x, r.y - r.R, give ? `+${give} coups` : 'Gourde vide', '#bfe6ff', 24, true);
      const box = $('#hSwingBox'); box.classList.remove('gain'); void box.offsetWidth; box.classList.add('gain');
      return;
    }
    const value = r.t.val * depthVal(S.depth) * V.money * comboMult() * (r.golden ? 10 : 1);
    earn(value);
    const gem = r.t.crystal ? r.t.col : r.t.geode ? ['#b78af0', '#6b45a3', '#f2e6ff'] : null;
    spawnCoins(r.x, r.y - r.R * 0.2, value, gem);
    text(r.x, r.y - r.R * 0.9, (r.golden ? 'Or massif ! +' : '+') + fmt(value), '#ffd36b', r.golden ? 30 : 26, true);
    if (r.golden) { Sfx.nugget(); sparks(r.x, r.y, 26, '255,220,110', 420); }
    if (V.shock) shockwave(r);
    if (r.t.geode) { Sfx.sparkle(); sparks(r.x, r.y, 22, '210,170,255', 380); }
    if (r.t.gold) sparks(r.x, r.y, 12, '255,214,110', 300);
    if (r.t.explode) explode(r);
  }

  function explode(r) {
    Sfx.boom();
    flash = 0.7; flashCol = '255,190,110';
    if (fxOn()) { shake = Math.max(shake, 14); freeze = Math.max(freeze, 0.07); }
    ring(r.x, r.y, r.R * 0.4, r.R * 3.4, '255,170,80', 9, 0.45);
    sparks(r.x, r.y, 34, '255,160,70', 520);
    dust(r.x, r.y, 14, '120,100,90', 1.8);
    const rad = r.R * 3.2;
    const hits = slots.map((s) => s.rock).filter((o) => o && Math.hypot(o.x - r.x, o.y - r.y) < rad + o.R);
    for (const o of hits) {
      const dmg = V.dmg * 5;
      o.hp -= dmg; o.sqv += 8; o.flash = 1; o.hitT = 1;
      if (!o.t.stamina && o.cracks.length < 7) o.cracks.push(makeCrack(rand(-0.4, 0.4), rand(-0.4, 0.4)));
      text(o.x, o.y - o.R * 0.5, dmgFmt(dmg), '#ffb26b', 20);
      if (o.hp <= 1e-9) breakRock(o);
    }
  }

  function shockwave(r) {
    ring(r.x, r.y, r.R * 0.8, r.R * 2.6, '255,236,200', 4, 0.35);
    const near = slots.map((s) => s.rock).filter((o) => o && o.age > 0.2 && Math.hypot(o.x - r.x, o.y - r.y) < r.R * 2.6 + o.R);
    for (const o of near) {
      const dmg = V.dmg * V.shock;
      o.hp -= dmg; o.sqv += 4; o.flash = 0.7; o.hitT = 0.6;
      text(o.x, o.y - o.R * 0.4, dmgFmt(dmg), '#ffe9c8', 16);
      if (o.hp <= 1e-9) breakRock(o);
    }
  }

  // ================= Pouvoirs =================
  const POWERS = [
    { id: 'dyn', name: 'Dynamite', key: '1', target: true, n: () => V.dynN },
    { id: 'zap', name: 'Éclair', key: '2', target: true, n: () => V.zapN },
    { id: 'quake', name: 'Séisme', key: '3', target: false, n: () => V.quakeN },
    { id: 'rage', name: 'Frénésie', key: '4', target: false, n: () => V.rageN },
  ];
  const powerLeft = (id) => (D && D.act ? D.act[id] || 0 : 0);
  const anyPowerLeft = () => POWERS.some((p) => p.n() > 0 && powerLeft(p.id) > 0);
  const effectsBusy = () => timers.length > 0 || rageT > 0 || parts.some((p) => p.type === 'stick');
  const liveRocks = () => slots.map((s) => s.rock).filter((o) => o && o.age > 0.1);

  function renderPowers() {
    const box = $('#powers'), hint = $('#pwHint');
    if (!D) { box.innerHTML = ''; hint.hidden = true; return; }
    box.innerHTML = POWERS.map((p) => {
      const max = p.n(), left = powerLeft(p.id), locked = max <= 0, on = p.id === 'rage' && rageT > 0;
      const cls = `pw${locked ? ' locked' : left <= 0 && !on ? ' empty' : ''}${armed === p.id ? ' armed' : ''}${p.id === 'rage' && rageT > 0 ? ' active' : ''}${lastCall && left > 0 && !locked ? ' call' : ''}`;
      const label = locked ? `${p.name} : se débloque dans l’arbre de compétences, branche Pouvoirs` : `${p.name} : ${left} sur ${max} aujourd’hui (touche ${p.key})`;
      return `<button class="${cls}" data-pw="${p.id}" aria-label="${label}" title="${label}"${p.target ? ` aria-pressed="${armed === p.id}"` : ''}>
        <span class="key" aria-hidden="true">${p.key}</span>${PICON[p.id]}<span class="nm">${p.name}</span>${locked ? `<span class="n lock" aria-hidden="true">${LOCK}</span>` : `<span class="n">${left}</span>`}</button>`;
    }).join('') + (lastCall ? '<button class="pw end" data-pw="end">Rentrer au terrier</button>' : '');
    const msg = armed === 'dyn' ? 'Touchez la paroi pour lancer la dynamite'
      : armed === 'zap' ? 'Touchez une roche pour appeler l’éclair'
      : lastCall ? 'Plus de coups de pioche : utilisez vos pouvoirs ou rentrez' : '';
    hint.textContent = msg; hint.hidden = !msg;
  }
  function usePower(id, x, y) {
    if (!D || ending || modalOpen) return;
    if (id === 'end') { lastCall = false; D.act = { dyn: 0, zap: 0, quake: 0, rage: 0 }; renderPowers(); return; }
    const p = POWERS.find((q) => q.id === id);
    if (!p) return;
    if (p.n() <= 0) {
      Sfx.deny();
      text(W / 2, layout.top + (layout.floor - layout.top) * 0.5, `${p.name} : à débloquer dans l’arbre, branche Pouvoirs`, '#f0d8b8', 19);
      return;
    }
    if (powerLeft(id) <= 0) { Sfx.deny(); return; }
    if (id === 'rage' && rageT > 0) return;
    if (p.target && x === undefined) {
      armed = armed === id ? null : id;
      if (armed) Sfx.arm();
      ptr.down = false; queued = false;
      renderPowers();
      return;
    }
    D.act[id]--; armed = null; S.stats.powers++;
    if (id === 'dyn') throwDynamite(x, y);
    else if (id === 'zap') lightning(x, y);
    else if (id === 'quake') quake();
    else frenzy();
    renderPowers(); saveLocal();
  }
  function powerOrigin(id) {
    const el = document.querySelector(`[data-pw="${id}"]`), r = cv.getBoundingClientRect();
    if (!el) return { x: W / 2, y: H };
    const b = el.getBoundingClientRect();
    return { x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2 };
  }
  // Inflige des dégâts à une roche (pouvoirs, explosions) et la casse si besoin.
  function blast(o, dmg, col, size = 18) {
    if (!o || !o.slot || o.slot.rock !== o) return;
    o.hp -= dmg; o.sqv += 7; o.flash = 1; o.hitT = 1;
    if (!o.t.stamina && o.cracks.length < 7) o.cracks.push(makeCrack(rand(-0.4, 0.4), rand(-0.4, 0.4)));
    text(o.x, o.y - o.R * 0.5, dmgFmt(dmg), col, size);
    if (o.hp <= 1e-9) breakRock(o);
  }
  function throwDynamite(x, y) {
    const o = powerOrigin('dyn');
    Sfx.fuse();
    parts.push({ type: 'stick', sx: o.x, sy: o.y, tx: x, ty: y, x: o.x, y: o.y, rot: 0, life: 0, max: 0.48, done: () => boomAt(x, y, 150 * UI * V.dynR, V.dmg * V.dynDmg, true) });
  }
  function boomAt(x, y, rad, dmg, big) {
    if (!D) return;
    if (big) Sfx.boom(); else Sfx.pop();
    flash = Math.max(flash, big ? 0.9 : 0.35); flashCol = '255,190,110';
    if (fxOn()) { shake = Math.max(shake, big ? 18 : 7); freeze = Math.max(freeze, big ? 0.08 : 0.03); }
    ring(x, y, rad * 0.15, rad * 1.05, '255,170,80', big ? 10 : 5, 0.45);
    ring(x, y, rad * 0.1, rad * 0.65, '255,240,200', 4, 0.3);
    sparks(x, y, big ? 46 : 16, '255,160,70', big ? 640 : 380);
    dust(x, y, big ? 18 : 6, '120,100,90', big ? 2 : 1.2);
    if (big) text(x, y - 40 * UI, 'BOUM !', '#ffb26b', 34, true);
    for (const o of liveRocks()) if (Math.hypot(o.x - x, o.y - y) < rad + o.R * 0.6) blast(o, dmg, '#ffb26b', big ? 22 : 18);
  }
  function boltPts(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(4, Math.round(len / (22 * UI)));
    const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    const pts = [[x0, y0]];
    for (let i = 1; i < n; i++) { const t = i / n, off = rand(-1, 1) * len * 0.07; pts.push([lerp(x0, x1, t) + nx * off, lerp(y0, y1, t) + ny * off]); }
    pts.push([x1, y1]);
    return pts;
  }
  function bolt(x0, y0, x1, y1, w = 1) {
    const pts = boltPts(x0, y0, x1, y1), forks = [];
    const ang0 = Math.atan2(y1 - y0, x1 - x0);
    for (let k = 0; k < 2 && pts.length > 3; k++) {
      const a = pts[1 + ((Math.random() * (pts.length - 2)) | 0)], ang = ang0 + rand(-1, 1), l = rand(28, 70) * UI;
      forks.push(boltPts(a[0], a[1], a[0] + Math.cos(ang) * l, a[1] + Math.sin(ang) * l));
    }
    addP({ type: 'bolt', pts, forks, w, life: 0, max: 0.34 });
  }
  function lightning(x, y) {
    const rocks = liveRocks();
    if (!rocks.length) return;
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    rocks.sort((a, b) => d(a, { x, y }) - d(b, { x, y }));
    const chain = [rocks[0]];
    while (chain.length < 1 + V.zapChain) {
      const last = chain[chain.length - 1];
      const next = rocks.filter((o) => !chain.includes(o)).sort((a, b) => d(a, last) - d(b, last))[0];
      if (!next) break;
      chain.push(next);
    }
    Sfx.zap(1);
    flash = Math.max(flash, 0.75); flashCol = '190,225,255';
    if (fxOn()) shake = Math.max(shake, 9);
    let from = { x: chain[0].x + rand(-40, 40) * UI, y: -10 };
    chain.forEach((o, i) => {
      const f = from, to = { x: o.x, y: o.y };
      after(i * 0.09, () => {
        bolt(f.x, f.y, to.x, to.y, i === 0 ? 1.4 : 1);
        sparks(to.x, to.y, 14, '170,220,255', 420);
        ring(to.x, to.y, 6, o.R * 1.4, '190,230,255', 5, 0.3);
        if (i) Sfx.zap(0.5);
        blast(o, V.dmg * 6, '#bfe6ff', 22);
      });
      from = to;
    });
  }
  // Pioche foudroyante : un arc part de la roche frappée vers les deux plus proches.
  function arcFrom(r, x, y) {
    const near = liveRocks().filter((o) => o !== r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 2);
    if (!near.length) return;
    Sfx.zap(0.45);
    flash = Math.max(flash, 0.25); flashCol = '190,225,255';
    for (const o of near) {
      bolt(x, y, o.x, o.y, 0.7);
      sparks(o.x, o.y, 8, '170,220,255', 300);
      blast(o, V.dmg * 2.5, '#bfe6ff', 18);
    }
  }
  function quake() {
    Sfx.quake();
    quakeT = 0.9;
    const cx = W / 2, P = WALLS[S.depth];
    for (const o of liveRocks()) {
      after(0.08 + (Math.abs(o.x - cx) / W) * 0.4, () => {
        blast(o, V.dmg * V.quakeDmg, '#f3d9a8', 20);
        dust(o.x, o.y + o.R * 0.7, 6, '200,180,150', 1.2);
      });
    }
    for (let i = 0; i < 26; i++) addP({ type: 'dust', x: rand(0, W), y: layout.top + rand(-10, 30), vx: rand(-10, 10), vy: rand(80, 220) * UI, life: 0, max: rand(0.8, 1.4), r: rand(5, 11) * UI, col: '190,170,140' });
    for (let i = 0; i < 22; i++) addP({ type: 'chip', x: rand(0, W), y: layout.top - 10, vx: rand(-30, 30), vy: rand(0, 120), g: 1100 * UI, life: 0, max: rand(0.9, 1.3), col: [P.bands[0], P.bands[1], P.peb][i % 3], s: rand(3, 6) * UI, rot: rand(0, TAU), vr: rand(-10, 10), floor: layout.floor + rand(0, 26) });
    text(W / 2, layout.top + (layout.floor - layout.top) * 0.35, 'Séisme !', '#f3d9a8', 38, true);
  }
  function frenzy() {
    rageT = V.rageDur;
    Sfx.rage();
    flash = Math.max(flash, 0.6); flashCol = '255,120,80';
    text(W / 2, layout.top + (layout.floor - layout.top) * 0.35, 'Frénésie !', '#ff9a6a', 40, true);
  }
  // Fin de journée : on attend les effets en cours et on laisse utiliser les pouvoirs restants.
  function checkEnd() {
    if (!D || ending || D.swings > 0 || rageT > 0) return;
    if (anyPowerLeft()) { if (!lastCall) { lastCall = true; renderPowers(); } return; }
    if (effectsBusy()) return;
    if (lastCall) { lastCall = false; renderPowers(); }
    armed = null; ending = 0.0001; queued = false;
  }

  function missAt(x, y) {
    const before = combo;
    combo = V.cruise ? Math.floor(combo / 2) : 0;
    if (before >= 5) text(x, y - 34 * UI, V.cruise ? `Combo ${before} → ${combo}` : 'Combo perdu', '#f0b8a8', 18);
    D.misses++; S.stats.misses++;
    Sfx.miss();
    dust(x, y, 5);
    const P = WALLS[S.depth];
    chips(x, y, [P.bands[0], P.bands[1], P.peb], 3);
    text(x, y - 14 * UI, 'Raté', '#d9c8b4', 17);
    comboUI(true);
  }

  function earn(value) {
    S.money += value; D.earned += value; S.stats.coins += value;
  }

  function spawnNugget() {
    const left = Math.random() < 0.5;
    const y = rand(layout.top + 30, layout.top + (layout.floor - layout.top) * 0.55);
    nug = { x: left ? -30 : W + 30, y, vx: (left ? 1 : -1) * rand(150, 210) * UI, vy: rand(-40, 0), t: 0, rot: 0 };
    Sfx.spawn();
  }
  function catchNugget() {
    const value = ROCKS.gres.val * 8 * depthVal(S.depth) * V.money * comboMult() * V.nugVal;
    earn(value); S.stats.nuggets++;
    spawnCoins(nug.x, nug.y, value);
    Sfx.nugget();
    sparks(nug.x, nug.y, 20, '255,226,130', 380);
    ring(nug.x, nug.y, 10, 70 * UI, '255,236,170', 5);
    text(nug.x, nug.y - 26 * UI, `Pépite ! +${fmt(value)}`, '#ffe08a', 24, true);
    nug = null; nugT = rand(10, 16) / V.nugFreq;
  }

  function finishDay() {
    const sum = { ...D };
    ending = 0; armed = null; rageT = 0; lastCall = false; timers.length = 0;
    $('#powers').innerHTML = ''; $('#pwHint').hidden = true;
    S.stats.days++;
    S.lastEarned = sum.earned;
    S.mineDay = null; D = null;
    S.day++;
    S.phase = 'home';
    const interest = V.interest ? S.money * V.interest : 0;
    S.money += interest;
    const nb = deliverBills();
    saveLocal();
    Sfx.dayEnd();
    const next = activeBills()[0];
    const nextTxt = next ? `<p>Prochaine facture à payer : <b>${next.name}</b>, ${fmt(next.amt)} pièces, ${dueText(next).toLowerCase()}.</p>` : '';
    const acc = sum.hits ? Math.round((sum.crits / sum.hits) * 100) : 0;
    openModal('Fin de la journée', `
      <p>Plus un seul coup de pioche dans les bras. Odile remonte au terrier.</p>
      <ul class="sum">
        <li class="hl"><span>Pièces gagnées</span><b>+${fmt(sum.earned)}</b></li>
        <li><span>Roches cassées</span><b>${fmt(sum.broken)}</b></li>
        <li><span>Points faibles touchés</span><b>${fmt(sum.crits)} (${acc} %)</b></li>
        <li><span>Coups dans le vide</span><b>${fmt(sum.misses)}</b></li>
        <li><span>Meilleur combo</span><b>${fmt(sum.best)}</b></li>
        ${interest >= 1 ? `<li><span>Intérêts du bas de laine</span><b>+${fmt(interest)}</b></li>` : ''}
      </ul>${nextTxt}`, [{ label: 'Rentrer au terrier', cls: 'primary', fn: () => showHome(nb) }]);
  }

  // ================= Mise à jour =================
  const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
  function update(rdt) {
    time += rdt;
    pick.swing = Math.min(1, pick.swing + rdt / 0.2);
    if (freeze > 0) { freeze -= rdt; return; }
    const dt = rdt;
    cool -= dt;
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt;
      if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); }
    }
    if (rageT > 0) {
      rageT -= dt;
      const b = document.querySelector('[data-pw="rage"]');
      if (b) b.style.setProperty('--p', clamp(rageT / V.rageDur, 0, 1));
      if (rageT <= 0) { rageT = 0; text(W / 2, layout.top + (layout.floor - layout.top) * 0.35, 'Fin de la frénésie', '#f0d8b8', 24); renderPowers(); }
    }
    if (quakeT > 0) { quakeT -= dt; if (fxOn()) shake = Math.max(shake, 4 + 16 * Math.max(0, quakeT) / 0.9); }
    if (D && !ending && !armed && (D.swings > 0 || rageT > 0) && (queued || ptr.down) && cool <= 0 && ptr.inside && !modalOpen) {
      swingAt(ptr.x, ptr.y); queued = false; cool = 1 / (V.rate * (rageT > 0 ? 1.5 : 1));
    }
    if (D && !ending) {
      if (D.swings <= 0) checkEnd();
      else if (lastCall) { lastCall = false; renderPowers(); }
    }
    if (D && !ending) {
      for (const s of slots) {
        if (s.rock) continue;
        s.respawn -= dt;
        if (s.respawn <= 0) {
          s.rock = makeRock(s);
          dust(s.x, s.y + s.R * 0.6, 4, '190,170,140', 0.7);
          if (time - lastSpawnSnd > 0.12) { Sfx.spawn(); lastSpawnSnd = time; }
        }
      }
      nugT -= dt;
      if (nugT <= 0 && !nug) spawnNugget();
    }
    for (const s of slots) {
      const r = s.rock;
      if (!r) continue;
      r.age += dt;
      r.sqv += (-r.sq * 320 - r.sqv * 16) * dt;
      r.sq += r.sqv * dt;
      r.hitT = Math.max(0, r.hitT - dt * 5);
      r.flash = Math.max(0, r.flash - dt * 7);
      if (r.golden && Math.random() < dt * 6) {
        addP({ type: 'spark', x: r.x + rand(-r.R, r.R) * 0.7, y: r.y + rand(-r.R, r.R) * 0.6, vx: 0, vy: -30, g: 0, life: 0, max: 0.5, col: '255,226,140', len: 4 });
      }
      if (r.t.explode && Math.random() < dt * 8 && fxOn()) {
        addP({ type: 'spark', x: r.x + r.R * 0.62, y: r.y - r.R * 0.98, vx: rand(-60, 60), vy: rand(-120, -30), g: 200, life: 0, max: 0.3, col: '255,200,90', len: 5 });
      }
    }
    if (nug) {
      nug.t += dt; nug.x += nug.vx * dt; nug.y += nug.vy * dt; nug.vy += 30 * dt; nug.rot += dt * 4;
      if (Math.random() < dt * 30) addP({ type: 'spark', x: nug.x, y: nug.y, vx: -nug.vx * 0.2 + rand(-30, 30), vy: rand(-30, 30), g: 60, life: 0, max: 0.45, col: '255,220,120', len: 6 });
      if (nug.x < -70 || nug.x > W + 70 || nug.t > 8) { nug = null; nugT = rand(9, 15) / V.nugFreq; }
    }
    updateParticles(dt);
    shake *= Math.exp(-dt * 11);
    flash = Math.max(0, flash - dt * 2.5);
    if (flash <= 0) flashCol = '255,190,110';
    if (ending) {
      ending += dt;
      const coinsLeft = parts.some((p) => p.type === 'coin');
      if ((ending > 1.1 && !coinsLeft) || ending > 4) { pending = 0; finishDay(); }
    }
    const shown = Math.max(0, S.money - pending);
    const t = fmt(shown);
    if (t !== moneyTxt) { moneyTxt = t; $('#hMoney').textContent = t; }
  }
  let moneyTxt = '';

  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      switch (p.type) {
        case 'coin': case 'drop': {
          if (!p.home) {
            p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.floor && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.42; p.vx *= 0.7; if (p.type === 'coin' && Math.abs(p.vy) > 60) Sfx.coin(); }
            if (p.spin !== undefined) p.spin += p.vs * dt;
            if (p.life > p.delay) {
              const tg = p.type === 'coin' ? coinTarget : barTarget;
              p.home = { sx: p.x, sy: p.y, cx: p.x + rand(-80, 80), cy: Math.min(p.y, tg.y) - rand(40, 120), t: 0, tg };
            }
          } else {
            const h = p.home;
            h.t += dt / 0.42;
            const t = Math.min(1, h.t), e = t * t;
            const u = 1 - e;
            p.x = u * u * h.sx + 2 * u * e * h.cx + e * e * h.tg.x;
            p.y = u * u * h.sy + 2 * u * e * h.cy + e * e * h.tg.y;
            if (p.spin !== undefined) p.spin += p.vs * 1.5 * dt;
            if (t >= 1) {
              if (p.type === 'coin') { pending = Math.max(0, pending - p.val); Sfx.coin(); bumpMoney(); }
              parts.splice(i, 1);
            }
          }
          continue;
        }
        case 'chip': case 'shard':
          p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vr *= 0.5; }
          break;
        case 'spark':
          p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
          break;
        case 'dust':
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94;
          break;
        case 'text':
          p.y += p.vy * dt; p.vy *= 0.92;
          break;
        case 'stick': {
          const t = Math.min(1, p.life / p.max), hgt = Math.min(160 * UI, Math.hypot(p.tx - p.sx, p.ty - p.sy) * 0.45);
          p.x = lerp(p.sx, p.tx, t); p.y = lerp(p.sy, p.ty, t) - Math.sin(t * Math.PI) * hgt; p.rot += dt * 14;
          if (Math.random() < dt * 40) addP({ type: 'spark', x: p.x, y: p.y, vx: rand(-80, 80), vy: rand(-80, 20), g: 200, life: 0, max: 0.3, col: '255,210,110', len: 5 });
          break;
        }
      }
      if (p.life >= p.max) { parts.splice(i, 1); if (p.done) p.done(); }
    }
  }
  function bumpMoney() {
    if (time - bumpT < 0.09) return;
    bumpT = time;
    const el = $('#hMoneyBox'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }

  // ================= Dessin =================
  function draw() {
    const c = ctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.fillStyle = '#21160f'; c.fillRect(0, 0, W, H);
    c.save();
    if (shake > 0.3) c.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
    if (wallCv) c.drawImage(wallCv, 0, 0, W, H);
    const ly = layout.top + (layout.floor - layout.top) * 0.18;
    drawLantern(c, layout.beam * 0.5 + 2, ly, time, UI);
    drawLantern(c, W - layout.beam * 0.5 - 2, ly, time + 1.7, UI);
    // poussière en suspension
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,220,170,0.35)';
    for (const m of motes) {
      const x = ((m.x * W + Math.sin(time * 0.3 + m.p) * 20) % W + W) % W;
      const y = (((m.y * H - time * m.v) % H) + H) % H;
      c.beginPath(); c.arc(x, y, m.s, 0, TAU); c.fill();
    }
    c.restore();
    const rocks = slots.map((s) => s.rock).filter(Boolean).sort((a, b) => a.y - b.y);
    for (const r of rocks) drawRock(c, r);
    if (D && focusIdx >= 0 && slots[focusIdx] && ptr.type === 'kbd') {
      const s = slots[focusIdx];
      c.beginPath(); c.arc(s.x, s.y, s.R * 1.15, 0, TAU);
      c.strokeStyle = '#ffe08a'; c.lineWidth = 3; c.setLineDash([8, 6]); c.stroke(); c.setLineDash([]);
    }
    drawParticles(c);
    if (nug) {
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(nug.x, nug.y, 0, nug.x, nug.y, 40 * UI);
      g.addColorStop(0, 'rgba(255,230,140,0.6)'); g.addColorStop(1, 'rgba(255,200,90,0)');
      c.fillStyle = g; c.beginPath(); c.arc(nug.x, nug.y, 40 * UI, 0, TAU); c.fill(); c.restore();
      drawNugget(c, nug.x, nug.y, 13 * UI + 2, nug.rot);
    }
    c.restore();
    if (D && ptr.inside && ptr.type === 'mouse') {
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, 130 * UI);
      g.addColorStop(0, 'rgba(255,214,150,0.12)'); g.addColorStop(1, 'rgba(255,200,130,0)');
      c.fillStyle = g; c.fillRect(ptr.x - 130 * UI, ptr.y - 130 * UI, 260 * UI, 260 * UI); c.restore();
    }
    if (rageT > 0) {
      const a = 0.42 + Math.sin(time * 10) * 0.1;
      const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.22, W / 2, H / 2, Math.max(W, H) * 0.62);
      g.addColorStop(0, 'rgba(255,80,40,0)'); g.addColorStop(1, `rgba(255,80,40,${a})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (flash > 0) { c.fillStyle = `rgba(${flashCol},${flash * 0.35})`; c.fillRect(0, 0, W, H); }
    const showPtr = D && (ptr.type === 'mouse' ? ptr.inside : performance.now() - ptr.lastT < 900);
    if (showPtr && armed) drawReticle(c);
    else if (showPtr) drawPickAt(c);
  }
  function drawReticle(c) {
    const x = ptr.x, y = ptr.y, dyn = armed === 'dyn';
    const rad = dyn ? 150 * UI * V.dynR : 34 * UI, col = dyn ? '#ffb26b' : '#bfe6ff';
    c.save();
    c.fillStyle = dyn ? 'rgba(255,140,60,0.12)' : 'rgba(150,200,255,0.12)';
    c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    c.setLineDash([10, 8]); c.lineDashOffset = -time * 30;
    c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
    c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
    c.setLineDash([]);
    const l = 12 * UI;
    for (const [w, s] of [[6, INK], [2.5, col]]) {
      c.strokeStyle = s; c.lineWidth = w; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - l, y); c.lineTo(x + l, y); c.moveTo(x, y - l); c.lineTo(x, y + l); c.stroke();
    }
    c.restore();
  }

  function drawRock(c, r) {
    const s = easeOutBack(clamp(r.age / 0.32, 0, 1));
    const sq = clamp(r.sq, -0.28, 0.28);
    const jx = r.hitT > 0 ? Math.sin(time * 70) * r.hitT * 3 : 0;
    const R = r.R, base = R * 0.75;
    if (r.golden) {
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(r.x, r.y, R * 0.3, r.x, r.y, R * 1.7);
      g.addColorStop(0, `rgba(255,210,90,${0.45 + Math.sin(time * 4 + r.wob) * 0.12})`); g.addColorStop(1, 'rgba(255,190,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(r.x, r.y, R * 1.7, 0, TAU); c.fill(); c.restore();
    }
    c.save(); c.globalAlpha = 0.3 * clamp(s, 0, 1); c.fillStyle = '#000';
    c.beginPath(); c.ellipse(r.x, r.y + base, R * 0.95 * s, R * 0.2 * s, 0, 0, TAU); c.fill(); c.restore();
    c.save();
    c.translate(r.x + jx, r.y + base);
    c.scale(s * (1 + sq * 0.6), s * (1 - sq));
    c.translate(0, -base);
    const im = r.img;
    c.drawImage(im.cv, -im.ox, -im.oy, im.w, im.h);
    if (r.cracks.length) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const k of r.cracks) {
        c.beginPath(); k.forEach(([x, y], i) => (i ? c.lineTo(x * R, y * R) : c.moveTo(x * R, y * R)));
        c.strokeStyle = INK; c.lineWidth = Math.max(1.8, R * 0.05); c.stroke();
        c.save(); c.translate(1, 1.2); c.strokeStyle = 'rgba(255,240,220,0.35)'; c.lineWidth = Math.max(1, R * 0.018); c.stroke(); c.restore();
      }
    }
    if (r.lava) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      const a = 0.55 + Math.sin(time * 3 + r.wob) * 0.25;
      for (const k of r.lava) {
        c.beginPath(); k.forEach(([x, y], i) => (i ? c.lineTo(x * R, y * R) : c.moveTo(x * R, y * R)));
        c.strokeStyle = `rgba(255,110,30,${a})`; c.lineWidth = R * 0.12; c.stroke();
        c.strokeStyle = `rgba(255,220,120,${a})`; c.lineWidth = R * 0.04; c.stroke();
      }
      c.restore();
    }
    if (r.t.explode) {
      const f = 0.7 + Math.random() * 0.5;
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = `rgba(255,200,90,${0.8 * f})`;
      c.beginPath(); c.arc(R * 0.62, -R * 0.98, R * 0.1 * f + 2, 0, TAU); c.fill(); c.restore();
    }
    if (r.golden) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.45;
      c.drawImage(im.cv, -im.ox, -im.oy, im.w, im.h); c.restore();
    }
    if (r.flash > 0) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = r.flash * 0.35;
      c.drawImage(im.cv, -im.ox, -im.oy, im.w, im.h); c.restore();
    }
    if (D && s > 0.9) drawWeakSpot(c, r.weak.x * R, r.weak.y * R, weakR(r), time + r.wob);
    c.restore();
    if (r.hp < r.max && r.hp > 0) {
      const w = R * 1.3, x0 = r.x - w / 2, y0 = r.y + R * 0.98;
      c.fillStyle = INK; c.beginPath(); c.roundRect(x0 - 2, y0 - 2, w + 4, 10, 5); c.fill();
      const f = r.hp / r.max;
      c.fillStyle = f > 0.5 ? '#9ccf6a' : f > 0.25 ? '#f0c35a' : '#ef7f5e';
      c.beginPath(); c.roundRect(x0, y0, Math.max(3, w * f), 6, 3); c.fill();
    }
  }

  function drawParticles(c) {
    // passe normale
    for (const p of parts) {
      const k = 1 - p.life / p.max;
      if (p.type === 'dust') {
        c.globalAlpha = Math.max(0, k) * 0.45; c.fillStyle = `rgb(${p.col})`;
        c.beginPath(); c.arc(p.x, p.y, p.r * (1.6 - k * 0.6), 0, TAU); c.fill();
      } else if (p.type === 'chip') {
        c.globalAlpha = Math.min(1, k * 3);
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.beginPath(); c.moveTo(-p.s, p.s * 0.6); c.lineTo(0, -p.s); c.lineTo(p.s, p.s * 0.5); c.closePath();
        c.fillStyle = p.col; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); c.restore();
      } else if (p.type === 'shard') {
        c.globalAlpha = Math.min(1, k * 3);
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.beginPath(); p.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
        c.fillStyle = p.col; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); c.restore();
      } else if (p.type === 'coin') {
        c.globalAlpha = 1;
        if (p.gem) drawGem(c, p.x, p.y, p.r * 1.15, p.spin * 0.3, p.gem); else drawCoin(c, p.x, p.y, p.r, p.spin);
      } else if (p.type === 'drop') {
        c.globalAlpha = 1;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fillStyle = '#7cc3ea'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
      } else if (p.type === 'stick') {
        c.globalAlpha = 1;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(UI, UI);
        c.fillStyle = '#c8402e'; c.strokeStyle = INK; c.lineWidth = 2.5;
        c.beginPath(); c.roundRect(-7, -18, 14, 36, 4); c.fill(); c.stroke();
        c.fillStyle = '#f3e6cc'; c.fillRect(-7, -4, 14, 7); c.strokeRect(-7, -4, 14, 7);
        c.beginPath(); c.moveTo(0, -18); c.quadraticCurveTo(6, -26, 2, -31); c.stroke();
        c.restore();
      }
    }
    c.globalAlpha = 1;
    // passe lumineuse
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const p of parts) {
      const k = 1 - p.life / p.max;
      if (p.type === 'spark') {
        const sp = Math.hypot(p.vx, p.vy) || 1;
        c.strokeStyle = `rgba(${p.col},${k})`; c.lineWidth = 2.4 * UI;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - (p.vx / sp) * p.len, p.y - (p.vy / sp) * p.len); c.stroke();
      } else if (p.type === 'ring') {
        const t = p.life / p.max, e = 1 - (1 - t) ** 3;
        c.strokeStyle = `rgba(${p.col},${(1 - t) * 0.8})`; c.lineWidth = p.w * (1 - t) + 0.5;
        c.beginPath(); c.arc(p.x, p.y, lerp(p.r0, p.r1, e), 0, TAU); c.stroke();
      } else if (p.type === 'bolt') {
        const a = k * (0.55 + Math.random() * 0.45);
        c.lineJoin = 'round';
        for (const pts of [p.pts, ...p.forks]) {
          const m = pts === p.pts ? 1 : 0.5;
          c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
          c.strokeStyle = `rgba(110,170,255,${a * 0.45})`; c.lineWidth = 14 * m * p.w * UI; c.stroke();
          c.strokeStyle = `rgba(200,230,255,${a * 0.85})`; c.lineWidth = 5 * m * p.w * UI; c.stroke();
          c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 2 * m * p.w * UI; c.stroke();
        }
      }
    }
    c.restore();
    // textes
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const p of parts) {
      if (p.type !== 'text') continue;
      const t = p.life / p.max;
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.55 : t < 0.25 ? 1.15 - ((t - 0.15) / 0.1) * 0.15 : 1;
      c.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      c.font = `800 ${Math.round(p.size * pop)}px Fraunces, Georgia, serif`;
      c.strokeStyle = INK; c.lineWidth = p.big ? 6 : 4.5; c.strokeText(p.str, p.x, p.y);
      c.fillStyle = p.col; c.fillText(p.str, p.x, p.y);
    }
    c.globalAlpha = 1;
  }

  function drawPickAt(c) {
    const s = clamp(UI * 0.95, 0.62, 1.05);
    const hitA = -0.35, restA = hitA + 0.95;
    const t = pick.swing;
    // frappe instantanée, puis remontée amortie
    const a = t < 0.12 ? hitA - 0.06 * Math.sin((t / 0.12) * Math.PI) : hitA + (restA - hitA) * (1 - (1 - (t - 0.12) / 0.88) ** 3);
    const cos = Math.cos(hitA), sin = Math.sin(hitA);
    const tx = PICK_TIP[0] * s, ty = PICK_TIP[1] * s;
    const px = ptr.x - (tx * cos - ty * sin), py = ptr.y - (tx * sin + ty * cos);
    c.save(); c.translate(px, py); c.rotate(a); c.scale(s, s);
    c.globalAlpha = 0.25; c.translate(4, 5); drawPickShadow(c); c.translate(-4, -5); c.globalAlpha = 1;
    drawPick(c, S.pick);
    c.restore();
    if (t < 0.25 && fxOn()) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(255,240,210,${(0.25 - t) * 2.4})`; c.lineWidth = 3;
      c.beginPath(); c.arc(px, py, Math.hypot(tx, ty), hitA - Math.PI / 2 - 0.62, hitA - Math.PI / 2 - 0.12); c.stroke();
      c.restore();
    }
  }
  function drawPickShadow(c) {
    c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 10); c.lineTo(0, -80); c.stroke();
    c.beginPath(); c.moveTo(-42, -60); c.quadraticCurveTo(-24, -94, 0, -93); c.quadraticCurveTo(24, -93, 36, -68); c.quadraticCurveTo(18, -80, 0, -79); c.quadraticCurveTo(-22, -79, -42, -60); c.fill();
  }

  // ================= HUD =================
  function updateHUD() {
    if (!D) return;
    $('#hSwings').textContent = fmt(D.swings);
    $('#hBar').style.width = clamp((D.swings / D.max) * 100, 0, 100) + '%';
    $('#hSwingBox').classList.toggle('low', D.swings <= 5);
  }
  function comboUI(pop) {
    const el = $('#hCombo');
    el.classList.toggle('on', combo >= 3);
    $('#hComboN').textContent = combo;
    $('#hComboM').textContent = multFmt(comboMult());
    if (pop && combo >= 3) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 90); }
  }

  // ================= Factures =================
  const activeBills = () => S.bills.filter((b) => !b.paid).sort((a, b) => a.due - b.due);
  function deliverBills() {
    const got = [];
    while (S.nextBill <= FINAL_BILL && 1 + BILL_EVERY * S.nextBill <= S.day) {
      const k = S.nextBill++;
      const b = { k, name: billName(k), amt: billFor(k), due: S.day + V.delay, paid: false, loan: false, aunt: false, paidDay: 0 };
      S.bills.push(b); got.push(b);
    }
    return got;
  }
  function billFor(k) {
    return roundNice(billAmount(k) * SEASON_MULT ** S.wins * V.billMult * (k === FINAL_BILL ? V.finalMult : 1));
  }
  function dueText(b) {
    const left = b.due - S.day;
    if (left <= 0) return "À payer aujourd'hui, avant de descendre";
    if (left === 1) return `Échéance demain (jour ${b.due})`;
    return `Échéance au jour ${b.due}, dans ${left} jours`;
  }
  function payBill(idx) {
    const b = S.bills[idx];
    if (!b || b.paid) return false;
    if (S.money < b.amt) { Sfx.deny(); return false; }
    S.money -= b.amt;
    b.paid = true; b.paidDay = S.day;
    S.paidLife += b.amt; S.stats.paid += b.amt;
    const early = b.due - S.day;
    if (early > 0 && !b.loan) S.rep += early;
    recalc();
    Sfx.stamp(); Sfx.cash();
    const card = document.querySelector(`[data-bill="${idx}"]`);
    if (card) card.classList.add('stamped');
    if (early > 0 && !b.loan) toast(`${b.name} : payé en avance`, `+${early} de réputation. Vos roches rapportent ${repBonus()} % de plus.`, 'good');
    saveLocal();
    updateHomeNumbers();
    if (b.k === FINAL_BILL) { setTimeout(() => goBankrupt('victoire'), 900); return false; }
    setTimeout(() => { if (S.phase === 'home') renderHome(); }, 650);
    return true;
  }
  function takeLoan(idx) {
    const b = S.bills[idx];
    const amt = loanAmount(b);
    b.paid = true; b.aunt = true; b.paidDay = S.day;
    S.loansUsed++;
    S.bills.push({ k: -1, name: 'Remboursement à Tante Hermine', amt, due: S.day + 3, paid: false, loan: true, aunt: false, paidDay: 0 });
    Sfx.paper();
    toast('Tante Hermine a payé', `À lui rendre : ${fmt(amt)} pièces avant le jour ${S.day + 3}.`);
    saveLocal();
    renderHome();
    setTimeout(tryDescend, 350);
  }
  const loanAmount = (b) => { const a = b.amt * V.loanRate, p = 10 ** Math.max(0, Math.floor(Math.log10(a)) - 1); return Math.ceil(a / p) * p; };

  function tryDescend() {
    if (modalOpen || S.phase !== 'home') return;
    Sfx.init();
    const late = activeBills().find((b) => b.due <= S.day);
    if (!late) { startDay(false); return; }
    const idx = S.bills.indexOf(late);
    if (S.money >= late.amt) {
      openModal(`${late.name} : c'est aujourd'hui`, `<p>Cette facture de <b>${fmt(late.amt)} pièces</b> doit être payée avant de descendre à la mine.</p>`, [
        { label: 'Rester au terrier' },
        { label: 'Payer et descendre', cls: 'primary', fn: () => { if (payBill(idx)) setTimeout(tryDescend, 700); } },
      ], { cancel: true });
      return;
    }
    const left = late.k === FINAL_BILL ? 0 : loansLeft();
    const amt = loanAmount(late);
    const acts = [{ label: 'Faire faillite', cls: 'danger', fn: () => goBankrupt('faillite') }];
    if (left > 0) acts.push({ label: 'Appeler Tante Hermine', cls: 'primary', fn: () => takeLoan(idx) });
    Sfx.deny();
    openModal(`Il manque ${fmt(late.amt - S.money)} pièces`, `
      <p>La facture <b>${late.name}</b> (${fmt(late.amt)} pièces) devait être payée aujourd'hui.</p>
      ${left > 0
        ? `<p>Tante Hermine peut la régler pour vous. Il faudra lui rendre <b>${fmt(amt)} pièces</b> avant le jour ${S.day + 3}. Prêts restants pour cette vie : ${left}.</p>`
        : late.k === FINAL_BILL ? `<p>Même Tante Hermine ne peut pas avancer le prix d'un terrier. C'est la faillite : vous perdez l'atelier, mais gardez l'arbre de compétences.</p>`
        : `<p>Tante Hermine ne répond plus au téléphone. C'est la faillite : vous perdez l'atelier, mais gardez l'arbre de compétences.</p>`}`, acts, { cancel: true });
  }

  function goBankrupt(kind) {
    const win = kind === 'victoire';
    const gain = Math.floor(souvenirsFor(S.paidLife) * (win ? 1.5 : 1)) + (win ? 20 : 0);
    S.broke = { kind, paid: S.paidLife, gain, day: S.day };
    S.souvenirs += gain;
    if (win) S.wins++; else S.stats.faillites++;
    makeDraw();
    S.phase = 'brocante';
    saveLocal();
    if (win) Sfx.win(); else Sfx.fail();
    showBrocante();
  }
  function newLife() {
    Sfx.init();
    S.life++; S.up = {}; S.rep = 0; S.day = 1;
    S.bills = []; S.nextBill = 0; S.paidLife = 0; S.loansUsed = 0; S.mineDay = null; S.broke = null; S.lastEarned = 0; S.draw = null;
    recalc();
    S.money = V.startMoney; S.pick = Math.min(PICKS.length - 1, V.startPick); S.depth = Math.min(DEPTHS.length - 1, V.startDepth);
    recalc();
    const nb = deliverBills();
    S.phase = 'home';
    saveLocal();
    Sfx.paper();
    showHome(nb);
  }

  // ================= Écrans =================
  function showScreen(name) {
    if (name !== 'home') $('#toasts').replaceChildren();
    $('#home').hidden = name !== 'home';
    $('#brocante').hidden = name !== 'brocante';
    $('#mine').setAttribute('aria-hidden', name === 'mine' ? 'false' : 'true');
  }
  function showHome(newBills) {
    S.phase = 'home';
    D = null; slots = []; parts.length = 0; nug = null; pending = 0;
    showScreen('home');
    renderHome();
    $('#home').scrollTop = 0;
    if (newBills && newBills.length) {
      Sfx.paper();
      for (const b of newBills) toast(b.k === FINAL_BILL ? 'Dernière facture : le rachat du terrier' : `Nouvelle facture : ${b.name}`, `${fmt(b.amt)} pièces, à payer avant le jour ${b.due}.`, b.k === FINAL_BILL ? 'good' : '');
    }
    setTimeout(() => focusEl($('#btnDescend')), 50);
  }

  const svg = (inner) => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="#2a1a12" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const ICON = {
    affutage: svg('<path d="M5 23L19 9l4 4L9 27H5z" fill="#cfd6db"/><path d="M19 9l3-3 4 4-3 3" fill="#9a6a3e"/><path d="M24 21l3 1M23 17l3-2M20 25l1 3" stroke="#c8643c"/>'),
    endurance: svg('<path d="M16 27S6 21 6 13.5a5 5 0 0 1 10-1.5 5 5 0 0 1 10 1.5C26 21 16 27 16 27z" fill="#e07a6a"/><path d="M9 16h4l2-3 2 6 2-3h4" stroke-width="1.8"/>'),
    lampe: svg('<path d="M5 21a11 11 0 0 1 22 0z" fill="#e2a63b"/><path d="M3 21h26"/><rect x="12" y="9" width="8" height="6" rx="2" fill="#fff3b0"/><path d="M16 5V2M22 6l2-2M10 6L8 4" stroke="#c98a2a"/>'),
    tri: svg('<path d="M4 15h24l-3 8a4 4 0 0 1-4 3H11a4 4 0 0 1-4-3z" fill="#9aa1a6"/><circle cx="12" cy="11.5" r="3" fill="#f2c14e"/><circle cx="19" cy="10.5" r="2.5" fill="#f2c14e"/><circle cx="23.5" cy="12.5" r="1.8" fill="#f2c14e"/>'),
    galerie: svg('<path d="M4 28V15a12 12 0 0 1 24 0v13z" fill="#a7764a"/><path d="M9.5 28V16a6.5 6.5 0 0 1 13 0v12z" fill="#3b2a20"/><path d="M2 28h28"/>'),
    poignet: svg('<path d="M7 27c0-6 2-9 6-12l7-6 3 3-5 6c3 1 5 4 5 9" fill="#f0a3a3"/><path d="M23 4l5 1M25 9l4 2"/>'),
    precis: svg('<circle cx="16" cy="16" r="11" fill="#f3e6cc"/><circle cx="16" cy="16" r="6.5" fill="#c8643c"/><circle cx="16" cy="16" r="2" fill="#fff"/><path d="M16 2v5M16 25v5M2 16h5M25 16h5"/>'),
    rythme: svg('<path d="M10 28l4-24h4l4 24z" fill="#a7764a"/><path d="M16 23l7-13"/><circle cx="21.6" cy="12.4" r="2.4" fill="#e8b13a"/><path d="M7 28h18"/>'),
    thermos: svg('<rect x="10" y="9" width="12" height="19" rx="4" fill="#4f8fb8"/><rect x="12" y="4" width="8" height="5" rx="1.5" fill="#a0683d"/><path d="M14 16c0 2.5 4 2.5 4 0" stroke="#fff"/>'),
    depth: svg('<path d="M9 3v26M23 3v26M9 9h14M9 16h14M9 23h14"/><path d="M16 27l-4-4M16 27l4-4" stroke="#c8643c" stroke-width="2.6"/>'),
    fer: svg('<path d="M8 5v9a8 8 0 0 0 16 0V5h-4.5v9a3.5 3.5 0 0 1-7 0V5z" fill="#9aa1a6"/>'),
    gants: svg('<path d="M9 28V13a2 2 0 0 1 4 0V8a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v9c0 5-3 8-8 8z" fill="#c8643c"/><path d="M9 24h15"/>'),
    piece: svg('<circle cx="16" cy="16" r="11" fill="#f2c14e"/><circle cx="16" cy="16" r="7" stroke="#c48a22"/><path d="M14 12h3v8M13.5 20h5"/>'),
    trefle: svg('<g fill="#557a3f"><circle cx="11" cy="11" r="5"/><circle cx="21" cy="11" r="5"/><circle cx="11" cy="20" r="5"/><circle cx="21" cy="20" r="5"/></g><path d="M16 16c2 5 3 9 7 13"/>'),
    heritage: svg('<rect x="4" y="13" width="24" height="14" rx="2" fill="#a7764a"/><path d="M4 13c0-5 4-8 12-8s12 3 12 8z" fill="#8a5a34"/><rect x="13" y="15" width="6" height="6" rx="1" fill="#f2c14e"/>'),
    carnet: svg('<rect x="7" y="4" width="19" height="24" rx="2" fill="#e8d4ae"/><path d="M12 10h10M12 15h10M12 20h6"/><path d="M7 8H4M7 14H4M7 20H4"/>'),
    hermine: svg('<path d="M6 18c0-7 4-12 10-12s10 5 10 12-4 9-10 9-10-2-10-9z" fill="#f7f3ea"/><path d="M8 10L7 4l5 3M24 10l1-6-5 3" fill="#f7f3ea"/><circle cx="12.5" cy="16" r="1.3" fill="#2a1a12"/><circle cx="19.5" cy="16" r="1.3" fill="#2a1a12"/><path d="M15 20h2l-1 1.4z" fill="#2a1a12"/>'),
    forge: svg('<path d="M4 11h21c0 4-3 6-7 6v4h4v5H9v-5h4v-4c-5 0-9-2-9-6z" fill="#6f7685"/><path d="M25 11l4-2"/>'),
    carte: svg('<path d="M4 7l7-3 10 3 7-3v21l-7 3-10-3-7 3z" fill="#e8d4ae"/><path d="M11 4v21M21 7v21"/><path d="M14 13l3 3M17 13l-3 3" stroke="#c8643c"/>'),
  };
  const pickIcon = (i) => svg(`<path d="M23 7L8 28" stroke-width="5"/><path d="M23 7L8 28" stroke="#9a6a3e" stroke-width="2.6"/><path d="M6 11c6-7 16-8 22-1-7-3-14-2-22 1z" fill="${PICKS[i].head}"/>`);

  const pickCost = (i) => Math.round(PICKS[i].cost * V.pickMult);
  const depthCost = (d) => Math.round(DEPTH_COST[d] * V.depthMult);
  function rowHTML(o) {
    const cur = o.souv ? '<span class="souv-ico"></span>' : '<span class="coin-ico"></span>';
    const cost = o.state === 'max' ? (o.costTxt || 'Au maximum') : o.state === 'locked' ? o.costTxt : `${cur}${fmt(o.cost)}`;
    return `<button class="row ${o.state}" data-buy="${o.key}" ${o.state === 'locked' || o.state === 'max' ? 'aria-disabled="true"' : ''}>
      <span class="ic">${o.icon}</span>
      <span class="nm">${o.name}${o.small ? `<small>${o.small}</small>` : ''}</span>
      <span class="ds">${o.desc}</span>
      <span class="cost">${cost}</span>
    </button>`;
  }

  const FLAVOR = [
    "Odile enfile son casque. Les factures, elles, n'attendent pas.",
    'Le facteur est passé. Il passe toujours.',
    "Une bonne journée de pioche, et ça repart.",
    'Tante Hermine a envoyé une carte postale : « Courage, ma grande. »',
    'Le ver de terre d’à côté chante faux, mais il paie son loyer.',
    'Il paraît que les étoiles qui brillent sur les roches valent triple.',
    'Le café est froid, la pioche est prête.',
  ];

  function renderHome() {
    recalc();
    $('#tMorning').textContent = `matin du jour ${S.day}`;
    const today = activeBills().find((b) => b.due <= S.day);
    $('#tFlavor').textContent = today ? `« ${today.name} » est à payer aujourd'hui, avant de descendre.` : FLAVOR[(S.day + S.life) % FLAVOR.length];
    updateHomeNumbers();
    // factures
    const act = activeBills();
    const list = $('#billList');
    list.innerHTML = act.length ? act.map((b) => billHTML(b)).join('') : '<p class="empty">Aucune facture en attente. Profitez-en pour améliorer votre matériel.</p>';
    const paidN = S.bills.filter((b) => b.paid && b.k >= 0).length;
    $('#tProgressL').textContent = `${paidN} / ${FINAL_BILL + 1} réglées`;
    $('#tProgress').style.width = (paidN / (FINAL_BILL + 1)) * 100 + '%';
    if (S.nextBill <= FINAL_BILL) {
      const k = S.nextBill, day = 1 + BILL_EVERY * k;
      $('#nextBill').textContent = `Prochaine facture le jour ${day} : ${billName(k)}, environ ${fmt(billFor(k))} pièces.`;
    } else $('#nextBill').textContent = 'Plus aucune facture ne viendra : il ne reste qu’à racheter le terrier.';
    const paid = S.bills.filter((b) => b.paid).slice().reverse();
    $('#paidCount').textContent = paid.length;
    $('#paidBox').hidden = !paid.length;
    $('#paidList').innerHTML = paid.map((b) => `<li><span>${b.name}</span><span>${fmt(b.amt)} · <em>${b.aunt ? 'payé par Tante Hermine' : `jour ${b.paidDay}`}</em></span></li>`).join('');
    renderShop();
    $('#goSub').textContent = `${fmt(V.stamina)} coups de pioche · ${DEPTHS[S.depth]}`;
    const nx = act[0];
    $('#footHint').innerHTML = nx
      ? `Prochaine échéance : <b>${nx.name}</b>, ${fmt(nx.amt)} pièces, ${nx.due <= S.day ? "aujourd'hui" : `jour ${nx.due}`}.${S.lastEarned ? ` Hier, vous avez gagné ${fmt(S.lastEarned)} pièces.` : ''}`
      : (S.lastEarned ? `Hier, vous avez gagné ${fmt(S.lastEarned)} pièces.` : '');
  }
  function updateHomeNumbers() {
    $('#tMoney').textContent = fmt(S.money);
    $('#tRep').textContent = fmt(S.rep);
    $('#tRepL').textContent = `réputation · +${repBonus()} % de gains`;
    $('#tLoans').textContent = loansLeft();
    $('#tLoans').nextElementSibling.textContent = loansLeft() > 1 ? 'prêts de Tante Hermine' : 'prêt de Tante Hermine';
    for (const btn of document.querySelectorAll('[data-pay]')) {
      const b = S.bills[+btn.dataset.pay];
      if (!b || b.paid) continue;
      const can = S.money >= b.amt;
      btn.disabled = !can;
      btn.textContent = can ? 'Payer' : `Il manque ${fmt(b.amt - S.money)}`;
    }
  }
  function billHTML(b) {
    const idx = S.bills.indexOf(b), left = b.due - S.day;
    const cls = ['bill', left <= 0 ? 'today' : left === 1 ? 'soon' : '', b.k === FINAL_BILL ? 'final' : '', b.loan ? 'loan' : ''].join(' ');
    const tag = left > 0 && !b.loan ? `<div class="tag">Payée aujourd'hui : +${left} de réputation</div>` : '';
    const can = S.money >= b.amt;
    return `<div class="${cls}" data-bill="${idx}">
      <div><div class="nm">${b.name}</div><div class="due">${dueText(b)}</div>${tag}</div>
      <div class="amt">${fmt(b.amt)}</div>
      <button class="btn pay" data-pay="${idx}" ${can ? '' : 'disabled'}>${can ? 'Payer' : `Il manque ${fmt(b.amt - S.money)}`}</button>
    </div>`;
  }
  function renderShop() {
    const sp = [];
    const np = S.pick + 1, cur = PICKS[S.pick];
    if (np >= PICKS.length) sp.push(rowHTML({ key: 'pick', icon: pickIcon(S.pick), name: cur.name, desc: `La meilleure pioche du monde souterrain : ${decFmt(cur.dmg)} de dégâts de base.`, state: 'max' }));
    else {
      const nx = PICKS[np];
      const desc = `Dégâts de base : ${decFmt(cur.dmg)} → ${decFmt(nx.dmg)}.`;
      const cost = pickCost(np);
      sp.push(rowHTML({ key: 'pick', icon: pickIcon(np), name: nx.name, small: 'à forger', desc, cost, state: S.money >= cost ? 'ok' : 'no' }));
    }
    const nd = S.depth + 1;
    if (nd >= DEPTHS.length) sp.push(rowHTML({ key: 'depth', icon: ICON.depth, name: DEPTHS[S.depth], desc: 'Vous êtes au plus profond de la mine.', state: 'max' }));
    else {
      const news = Object.values(ROCKS).filter((r) => r.depth === nd).map((r) => r.name.toLowerCase()).join(', ');
      const desc = `Roches plus dures, mais ${decFmt(depthVal(nd) / depthVal(S.depth))} fois plus riches. Nouveau : ${news}.`;
      const cost = depthCost(nd);
      sp.push(rowHTML({ key: 'depth', icon: ICON.depth, name: `Creuser vers : ${DEPTHS[nd]}`, desc, cost, state: S.money >= cost ? 'ok' : 'no' }));
    }
    $('#shopSpecial').innerHTML = sp.join('');
    $('#shopList').innerHTML = UPGRADES.map((u) => {
      const l = S.up[u.id] || 0;
      if (l >= u.max) return rowHTML({ key: 'up:' + u.id, icon: ICON[u.id], name: u.name, small: `niveau ${l}`, desc: 'Au maximum.', state: 'max' });
      const cost = upCost(u, l);
      return rowHTML({ key: 'up:' + u.id, icon: ICON[u.id], name: u.name, small: l ? `niveau ${l}` : '', desc: u.desc(l), cost, state: S.money >= cost ? 'ok' : 'no' });
    }).join('');
  }
  function flashRow(key) {
    const el = document.querySelector(`[data-buy="${key}"]`);
    if (el) { el.classList.add('flash'); focusEl(el); }
  }
  function denyRow(el) {
    Sfx.deny();
    if (!el) return;
    el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny');
  }
  function buy(key, el) {
    let cost, apply;
    if (key === 'pick') {
      const np = S.pick + 1;
      if (np >= PICKS.length) return denyRow(el);
      cost = pickCost(np); apply = () => { S.pick = np; };
    } else if (key === 'depth') {
      const nd = S.depth + 1;
      if (nd >= DEPTHS.length) return denyRow(el);
      cost = depthCost(nd); apply = () => { S.depth = nd; };
    } else if (key.startsWith('up:')) {
      const u = UPGRADES.find((x) => x.id === key.slice(3));
      const l = S.up[u.id] || 0;
      if (l >= u.max) return;
      cost = upCost(u, l); apply = () => { S.up[u.id] = l + 1; };
    } else return;
    if (S.money < cost) return denyRow(el);
    S.money -= cost; apply();
    Sfx.buy();
    renderHome(); flashRow(key);
    saveLocal();
  }

  const PICON = {
    dyn: svg('<rect x="11" y="9" width="10" height="20" rx="3" fill="#c8402e"/><rect x="11" y="16" width="10" height="5" fill="#f3e6cc"/><path d="M16 9c0-3 3-4 5-6"/><path d="M22 2l2-1M24 5l2 0M21 0l0 0" stroke="#e8a23a"/>'),
    zap: svg('<path d="M19 2L7 18h8l-3 12 13-17h-8z" fill="#f2d14e"/>'),
    quake: svg('<path d="M2 22h28" /><path d="M5 22l4-5 4 4 3-7 4 6 3-3 4 5" stroke="#8a6c55"/><path d="M8 27l3-3 2 3 3-3 3 3 2-2" stroke-width="1.8"/><path d="M6 9l2 3M16 5v4M26 9l-2 3" stroke="#c8643c"/>'),
    rage: svg('<path d="M16 30c-7 0-10-5-10-10 0-7 6-9 6-16 3 2 6 6 6 9 1-2 2-4 2-6 5 4 7 8 7 13 0 6-4 10-11 10z" fill="#e8553a"/><path d="M16 30c-3 0-5-2-5-5 0-3 3-5 3-8 3 2 6 5 6 8s-1 5-4 5z" fill="#f2c14e"/>'),
  };
  const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="2" fill="#2a1a12"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="#2a1a12" stroke-width="2"/></svg>';
  const SICON = {
    f1: ICON.gants, f2: ICON.precis, f3: ICON.affutage,
    f4: svg('<circle cx="16" cy="16" r="4" fill="#c8643c"/><path d="M10 9a9 9 0 0 0 0 14M22 9a9 9 0 0 1 0 14M5 5a15 15 0 0 0 0 22M27 5a15 15 0 0 1 0 22"/>'),
    f5: svg('<path d="M16 29c-6 0-9-4-9-9 0-6 5-8 5-14 3 2 5 5 5 8 1-2 2-3 2-5 4 3 6 7 6 11 0 5-3 9-9 9z" fill="#e8763a"/><path d="M16 29c-3 0-4-2-4-4 0-3 3-4 3-7 2 2 5 4 5 7 0 2-1 4-4 4z" fill="#f2c14e"/>'),
    f6: svg('<path d="M16 3l3 9 9 1-7 6 3 10-8-6-8 6 3-10-7-6 9-1z" fill="#f2c14e"/>'),
    s1: ICON.fer,
    s2: svg('<path d="M4 12h15a4 4 0 1 0-4-4M4 18h20a4 4 0 1 1-4 4M4 24h9"/>'),
    s3: ICON.thermos, s4: ICON.poignet,
    s5: svg('<path d="M10 4c0 7 12 7 12 12s-12 5-12 12h12c0-7-12-7-12-12s12-5 12-12z" fill="#e8d4ae"/><path d="M8 4h16M8 28h16"/><path d="M12 27h8l-4-4z" fill="#d9a52c"/>'),
    s6: ICON.rythme,
    o1: ICON.piece,
    o2: svg('<path d="M8 13l6-6 10 3 3 8-5 7-10 1-5-7z" fill="#f2c14e"/><path d="M12 13l4-3 5 2" stroke="#fff3c2"/>'),
    o3: svg('<circle cx="13" cy="13" r="8" fill="#cfe6f5"/><path d="M19 19l8 8" stroke-width="4"/><circle cx="13" cy="13" r="3" fill="#f2c14e"/>'),
    o4: svg('<path d="M10 4h10v12l6 5a4 4 0 0 1-3 7h-6l-7-6z" fill="#c8643c"/><path d="M10 9h10" stroke="#f3e6cc" stroke-width="3"/>'),
    o5: ICON.heritage,
    o6: svg('<path d="M3 26l3-8h10l3 8z" fill="#f2c14e"/><path d="M13 17l3-8h10l3 8z" fill="#f2c14e"/><path d="M8 22h6M18 13h6" stroke="#fff3c2"/>'),
    t1: ICON.carnet, t2: ICON.hermine,
    t3: svg('<path d="M10 3l6 8 6-8" fill="#557a3f"/><circle cx="16" cy="19" r="8" fill="#f2c14e"/><path d="M12.5 19l2.5 2.5 4.5-4.5"/>'),
    t5: svg('<path d="M7 26L25 6"/><circle cx="9" cy="9" r="4" fill="#cfe6f5"/><circle cx="23" cy="23" r="4" fill="#cfe6f5"/>'),
    t4: svg('<circle cx="9" cy="24" r="4" fill="#e8d4ae"/><circle cx="23" cy="24" r="4" fill="#e8d4ae"/><path d="M11 21L24 4M21 21L8 4"/>'),
    t6: svg('<circle cx="10" cy="16" r="6.5" fill="#f2c14e"/><circle cx="10" cy="16" r="2" fill="#2a1a12"/><path d="M16.5 16H29M24 16v5M28 16v4"/>'),
    e1: ICON.lampe, e2: ICON.forge, e3: ICON.carte, e5: pickIcon(2),
    e4: svg('<circle cx="16" cy="16" r="12" fill="#e8d4ae"/><path d="M16 6l3.5 10L16 26l-3.5-10z" fill="#c8643c"/><circle cx="16" cy="16" r="1.6" fill="#2a1a12"/>'),
    e6: ICON.galerie,
    p1: PICON.dyn,
    p2: svg('<path d="M16 3l3 7 7-3-3 7 7 2-7 3 3 8-8-4-2 8-3-8-7 3 3-7-7-3 7-2-3-7 7 3z" fill="#f08a3a"/><circle cx="16" cy="16" r="4" fill="#ffe08a"/>'),
    p3: PICON.zap,
    p4: PICON.quake,
    p5: svg('<path d="M23 7L8 28" stroke-width="5"/><path d="M23 7L8 28" stroke="#9a6a3e" stroke-width="2.6"/><path d="M6 11c6-7 16-8 22-1-7-3-14-2-22 1z" fill="#cfd6db"/><path d="M27 14l-5 6h4l-3 6" stroke="#4f8fb8" stroke-width="2.4"/>'),
    p6: PICON.rage,
  };
  const skillLv = (id) => S.skills[id] || 0;
  const skillOpen = (k) => k.req.every((q) => skillLv(q) >= 1);
  const branchOf = (k) => BRANCHES.find((b) => b.id === k.br);
  let selNode = null;

  function makeDraw() {
    const av = SKILLS.filter((k) => skillLv(k.id) < k.max && skillOpen(k)), ids = [];
    const w = (k) => (k.br === 'pouvoir' ? 2 : 1);
    while (ids.length < 3 && av.length) {
      let r = Math.random() * av.reduce((a, k) => a + w(k), 0), i = 0;
      for (; i < av.length - 1; i++) { r -= w(av[i]); if (r <= 0) break; }
      ids.push(av.splice(i, 1)[0].id);
    }
    S.draw = { ids, chosen: null, spent: 0 };
    selNode = S.draw.ids[0] || null;
  }

  function showBrocante() {
    S.phase = 'brocante';
    D = null; slots = [];
    if (!S.draw) makeDraw();
    showScreen('brocante');
    const b = S.broke, win = b.kind === 'victoire';
    $('#brocante').classList.toggle('win', win);
    $('#bStamp').textContent = win ? 'Payé !' : 'Faillite';
    $('#bTitle').textContent = win ? `Le terrier est à vous, au jour ${b.day}` : `Faillite au jour ${b.day}`;
    const pts = `<b>${plural(b.gain, 'point', 'points')} de souvenir</b>`;
    $('#bText').innerHTML = win
      ? `Toutes les factures sont réglées : ${fmt(b.paid)} pièces au total, qui rapportent ${pts}. Dans la vie suivante, un terrier plus grand vous attend, avec des factures six fois plus chères.`
      : `Les huissiers ont tout emporté, sauf les souvenirs. Vos ${fmt(b.paid)} pièces de factures payées rapportent ${pts}. Trois capacités ont été tirées au sort : choisissez-en une et améliorez-la.`;
    $('#nlSub').textContent = win ? `Saison ${S.wins + 1} : factures ×${fmt(SEASON_MULT ** S.wins)}` : 'Un nouveau terrier, de nouvelles factures';
    selNode = (S.draw && (S.draw.chosen || S.draw.ids[0])) || null;
    renderBrocante();
    $('#brocante').scrollTop = 0;
    setTimeout(() => focusEl($('#drawList .btn') || $('#btnNewLife')), 60);
  }
  function renderBrocante() {
    recalc();
    $('#bSouv').textContent = fmt(S.souvenirs);
    renderDraw();
    renderTree();
  }
  function renderDraw() {
    const d = S.draw, box = $('#drawList');
    if (!d || !d.ids.length) {
      box.innerHTML = '<p class="empty">Tout l’arbre est au maximum : il n’y a plus rien à tirer.</p>';
      $('#drawHint').textContent = '';
      return;
    }
    const free = drawFree();
    $('#drawHint').textContent = !d.chosen ? 'Choisissez une capacité à améliorer'
      : chosenMaxed() ? 'Elle est au maximum : vous pouvez en choisir une autre'
      : d.spent ? 'Améliorez-la autant que vos points le permettent' : 'Vous pouvez changer d’avis tant que rien n’est dépensé';
    box.innerHTML = d.ids.map((id) => {
      const k = SKILL[id], l = skillLv(id), br = branchOf(k);
      const chosen = d.chosen === id, off = !!d.chosen && !chosen;
      let act;
      if (chosen) {
        if (l >= k.max) act = '<span class="dstate">Niveau maximum</span>';
        else {
          const c = skillCost(k, l), ok = S.souvenirs >= c;
          act = `<button class="btn pay" data-up="${id}" ${ok ? '' : 'disabled'}>${ok ? `Améliorer · ${fmt(c)} pts` : `Il manque ${fmt(c - S.souvenirs)} pts`}</button>`;
        }
      } else if (l >= k.max) act = '<span class="dstate">Niveau maximum</span>';
      else if (off && !free) act = '<span class="dstate">Non retenue</span>';
      else act = `<button class="btn primary" data-choose="${id}">${off ? 'Choisir plutôt' : 'Choisir'}</button>`;
      const fx = `<span class="dfx">${l ? `<span>Actuellement : <b>${k.fx(l)}</b></span>` : ''}${l < k.max ? `<span>Niveau ${l + 1} : <b>${k.fx(l + 1)}</b> · ${plural(skillCost(k, l), 'point', 'points')}</span>` : ''}</span>`;
      return `<div class="dcard${chosen ? ' chosen' : ''}${off ? ' off' : ''}" style="--bc:${br.col}">
        <span class="dbr">${br.name}</span>
        <span class="dic">${SICON[id]}</span>
        <b class="dnm">${k.name}</b>
        <span class="dlv">Niveau ${l} / ${k.max}</span>
        <p class="dds">${k.about}</p>
        ${fx}
        ${act}
      </div>`;
    }).join('');
  }
  const ROW_H = 104;
  function renderTree() {
    const d = S.draw || { ids: [], chosen: null };
    $('#tree').innerHTML = BRANCHES.map((br) => {
      const ks = SKILLS.filter((k) => k.br === br.id);
      const rows = Math.max(...ks.map((k) => k.row)) + 1;
      const pos = (k) => ({ x: 25 + k.col * 50, y: k.row * ROW_H + 30 });
      const lines = ks.flatMap((k) => k.req.map((q) => {
        const a = pos(SKILL[q]), b = pos(k);
        return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"${skillLv(q) >= 1 ? ' class="on"' : ''}/>`;
      })).join('');
      const nodes = ks.map((k) => {
        const l = skillLv(k.id), p = pos(k);
        const st = l >= k.max ? 'max' : l > 0 ? 'owned' : skillOpen(k) ? 'open' : 'locked';
        const cls = `node ${st}${d.ids.includes(k.id) ? ' drawn' : ''}${d.chosen === k.id ? ' chosen' : ''}${selNode === k.id ? ' sel' : ''}`;
        return `<button class="${cls}" data-node="${k.id}" style="left:${p.x}%;top:${p.y}px" aria-label="${k.name}, niveau ${l} sur ${k.max}">
          <span class="nic">${SICON[k.id]}</span><span class="nlv">${l}/${k.max}</span><span class="nnm">${k.name}</span></button>`;
      }).join('');
      return `<div class="branch" style="--bc:${br.col}"><h3>${br.name}</h3>
        <div class="btree" style="height:${rows * ROW_H}px"><svg class="blines" viewBox="0 0 100 ${rows * ROW_H}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes}</div></div>`;
    }).join('');
    showNodeInfo();
  }
  function showNodeInfo() {
    const el = $('#treeInfo');
    const k = SKILL[selNode];
    if (!k) { el.textContent = 'Touchez une compétence de l’arbre pour la voir en détail.'; return; }
    const l = skillLv(k.id), d = S.draw || { ids: [] };
    const req = k.req.length ? ` Débloquée par : ${k.req.map((q) => SKILL[q].name).join(' et ')}.` : '';
    const st = d.ids.includes(k.id) ? (d.chosen === k.id ? 'Choisie dans ce tirage.' : 'Tirée au sort cette fois-ci.') : 'Pas dans ce tirage.';
    const now = l ? ` Actuellement : ${k.fx(l)}.` : '';
    const cost = l < k.max ? ` Niveau ${l + 1} : ${k.fx(l + 1)}, pour ${plural(skillCost(k, l), 'point', 'points')}.` : ' Niveau maximum.';
    el.innerHTML = `<b>${k.name}</b> <span class="muted">${branchOf(k).name} · niveau ${l} / ${k.max}</span><br>${k.about}${now}${cost}${req} <em>${st}</em>`;
  }
  const chosenMaxed = () => !!(S.draw && S.draw.chosen && skillLv(S.draw.chosen) >= SKILL[S.draw.chosen].max);
  // On peut changer de carte tant que rien n'est dépensé, ou quand la capacité choisie est au maximum.
  const drawFree = () => !!S.draw && (!S.draw.spent || chosenMaxed());
  function chooseSkill(id) {
    const d = S.draw;
    if (!d || !d.ids.includes(id) || skillLv(id) >= SKILL[id].max) return;
    if (d.chosen && d.chosen !== id && !drawFree()) { Sfx.deny(); return; }
    d.chosen = id; selNode = id;
    Sfx.paper();
    renderBrocante(); saveLocal();
    setTimeout(() => focusEl($(`[data-up="${id}"]`)), 30);
  }
  function upgradeSkill(id) {
    const d = S.draw;
    if (!d || d.chosen !== id) return;
    const k = SKILL[id], l = skillLv(id);
    if (l >= k.max) return;
    const c = skillCost(k, l);
    if (S.souvenirs < c) { Sfx.deny(); return; }
    S.souvenirs -= c; S.skills[id] = l + 1; d.spent += c;
    Sfx.buy(); Sfx.sparkle();
    renderBrocante();
    const n = document.querySelector(`[data-node="${id}"]`);
    if (n) n.classList.add('pop');
    setTimeout(() => focusEl($(`[data-up="${id}"]`)), 30);
    if (l === 0) {
      const opened = SKILLS.filter((x) => x.req.includes(id) && skillOpen(x));
      if (opened.length) toast('Nouvelle branche débloquée', opened.map((x) => x.name).join(', '), 'good');
    }
    saveLocal();
  }

  // ================= Fenêtres et notifications =================
  let modalOpen = false, modalCancel = false;
  function openModal(title, body, actions, opts = {}) {
    $('#mTitle').textContent = title;
    $('#mBody').innerHTML = body;
    const acts = $('#mActs');
    acts.innerHTML = '';
    for (const a of actions) {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.cls || '');
      b.textContent = a.label;
      b.addEventListener('click', () => { closeModal(); if (a.fn) a.fn(); });
      acts.appendChild(b);
    }
    $('#modal').hidden = false;
    modalOpen = true; modalCancel = !!opts.cancel;
    ptr.down = false; queued = false;
    setTimeout(() => focusEl(acts.querySelector('.primary') || acts.querySelector('.btn')), 30);
  }
  function closeModal() { $('#modal').hidden = true; modalOpen = false; }
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && modalCancel) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalOpen && modalCancel) closeModal(); });

  function toast(title, txt, kind = '') {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `<b>${title}</b>${txt ? `<span>${txt}</span>` : ''}`;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 4200);
  }

  const HOWTO = `
    <p>Odile la taupe vient d'acheter un terrier… à crédit. Chaque jour, elle descend à la mine avec un nombre limité de coups de pioche.</p>
    <ul class="howto">
      <li>Cliquez sur une roche pour la frapper. Maintenez le clic pour frapper en continu. Une journée dure une vingtaine de coups : chacun compte.</li>
      <li>Visez l'étoile qui scintille : c'est le point faible, il fait triple dégâts.</li>
      <li>Un coup dans le vide coûte un coup de pioche et casse le combo.</li>
      <li>Les gourdes rendent quelques coups (pas plus de la moitié de la journée), les pierres-pétards explosent, les pépites filantes se cueillent gratuitement.</li>
      <li>Les pouvoirs sont en bas de l'écran : la dynamite (touche 1) se lance une fois par jour. L'arbre de compétences débloque l'éclair, le séisme, la frénésie et des coups qui explosent ou foudroient.</li>
      <li>Au terrier, payez les factures avant l'échéance (en avance, c'est mieux) et améliorez votre matériel.</li>
      <li>Une facture impayée, c'est la faillite. Les factures payées rapportent des points de souvenir : trois compétences de l'arbre sont tirées au sort, vous en choisissez une et l'améliorez pour toujours.</li>
    </ul>`;
  function showIntro() {
    openModal('Mine de rien', HOWTO, [{ label: 'Prendre la pioche', cls: 'primary', fn: () => { S.intro = true; Sfx.init(); saveLocal(); } }]);
  }
  function showOptions() {
    const st = S.stats;
    openModal('Options', `
      <label class="toggle">Son <input type="checkbox" id="oSound" ${S.opts.sound ? 'checked' : ''}></label>
      <label class="toggle">Secousses et effets <input type="checkbox" id="oFx" ${S.opts.fx ? 'checked' : ''}></label>
      <ul class="sum">
        <li><span>Vie actuelle</span><b>${fmt(S.life)}${S.wins ? ` · saison ${S.wins + 1}` : ''}</b></li>
        <li><span>Journées à la mine</span><b>${fmt(st.days)}</b></li>
        <li><span>Roches cassées</span><b>${fmt(st.rocks)}</b></li>
        <li><span>Points faibles touchés</span><b>${fmt(st.crits)}</b></li>
        <li><span>Pépites cueillies</span><b>${fmt(st.nuggets)}</b></li>
        <li><span>Meilleur combo</span><b>${fmt(st.best)}</b></li>
        <li><span>Factures payées</span><b>${fmt(st.paid)} pièces</b></li>
        <li><span>Faillites · terriers rachetés</span><b>${fmt(st.faillites)} · ${fmt(S.wins)}</b></li>
      </ul>`, [
      { label: 'Comment jouer', fn: () => openModal('Comment jouer', HOWTO, [{ label: 'Compris', cls: 'primary' }], { cancel: true }) },
      { label: 'Effacer la partie', cls: 'danger', fn: confirmReset },
      { label: 'Fermer', cls: 'primary' },
    ], { cancel: true });
    $('#oSound').addEventListener('change', (e) => { S.opts.sound = e.target.checked; Sfx.init(); Sfx.setEnabled(S.opts.sound); updateSoundBtn(); saveLocal(); });
    $('#oFx').addEventListener('change', (e) => { S.opts.fx = e.target.checked; saveLocal(); });
  }
  function confirmReset() {
    openModal('Effacer la partie ?', '<p>Tout sera perdu : argent, factures, arbre de compétences et statistiques. Impossible de revenir en arrière.</p>', [
      { label: 'Annuler' },
      { label: 'Tout effacer', cls: 'danger', fn: () => { const o = S.opts; S = freshState(); S.opts = o; S.intro = true; recalc(); const nb = deliverBills(); saveLocal(); showHome(nb); } },
    ], { cancel: true });
  }
  function confirmBankrupt() {
    const gain = Math.floor(souvenirsFor(S.paidLife));
    openModal('Faire faillite ?', `<p>Vous perdez votre argent, votre pioche et tout l'atelier. Les ${fmt(S.paidLife)} pièces de factures déjà payées rapportent <b>${plural(gain, 'point', 'points')} de souvenir</b> pour l'arbre de compétences.</p>`, [
      { label: 'Annuler' },
      { label: 'Faire faillite', cls: 'danger', fn: () => goBankrupt('faillite') },
    ], { cancel: true });
  }
  function updateSoundBtn() {
    const b = $('#btnMineSound');
    b.classList.toggle('muted-snd', !S.opts.sound);
    b.setAttribute('aria-label', S.opts.sound ? 'Couper le son' : 'Remettre le son');
  }

  // ================= Entrées =================
  function setPtr(e) {
    const r = cv.getBoundingClientRect();
    ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
    ptr.inside = true; ptr.type = e.pointerType === 'mouse' ? 'mouse' : 'touch'; ptr.lastT = performance.now();
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!D || modalOpen) return;
    Sfx.init();
    setPtr(e);
    if (armed) { e.preventDefault(); ptr.down = false; queued = false; cool = 0.25; usePower(armed, ptr.x, ptr.y); return; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
    ptr.down = true; queued = true;
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => { setPtr(e); });
  const release = () => { ptr.down = false; };
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ptr.inside = false; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('keydown', (e) => {
    if (!D || modalOpen) return;
    const k = e.key;
    if (k >= '1' && k <= '4') { e.preventDefault(); Sfx.init(); usePower(POWERS[+k - 1].id); return; }
    if (k === 'Escape' && armed) { armed = null; renderPowers(); return; }
    if (armed && (k === ' ' || k === 'Enter')) {
      e.preventDefault();
      if (focusIdx < 0 || !slots[focusIdx] || !slots[focusIdx].rock) focusIdx = slots.findIndex((s) => s.rock);
      const s = slots[focusIdx];
      if (s) { ptr.type = 'kbd'; ptr.x = s.x; ptr.y = s.y; ptr.inside = true; ptr.lastT = performance.now(); usePower(armed, s.x, s.y); }
      return;
    }
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(k)) {
      e.preventDefault();
      const dir = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1;
      for (let i = 0; i < slots.length; i++) {
        focusIdx = (focusIdx + dir + slots.length) % slots.length;
        if (slots[focusIdx].rock) break;
      }
      ptr.type = 'kbd';
      const s = slots[focusIdx]; if (s) { ptr.x = s.x - s.R * 0.25; ptr.y = s.y; ptr.inside = true; ptr.lastT = performance.now(); }
    } else if (k === ' ' || k === 'Enter') {
      e.preventDefault(); Sfx.init();
      if (focusIdx < 0) { focusIdx = slots.findIndex((s) => s.rock); }
      const s = slots[focusIdx];
      if (s) { ptr.type = 'kbd'; ptr.x = s.x; ptr.y = s.y; ptr.inside = true; ptr.lastT = performance.now(); queued = true; }
    }
  });

  $('#powers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pw]');
    if (!b) return;
    Sfx.init(); usePower(b.dataset.pw); focusEl(cv);
  });
  $('#btnDescend').addEventListener('click', tryDescend);
  $('#btnOptions').addEventListener('click', showOptions);
  $('#btnOptions2').addEventListener('click', showOptions);
  $('#btnBankrupt').addEventListener('click', confirmBankrupt);
  $('#btnNewLife').addEventListener('click', newLife);
  $('#btnMineSound').addEventListener('click', () => { S.opts.sound = !S.opts.sound; Sfx.init(); Sfx.setEnabled(S.opts.sound); updateSoundBtn(); saveLocal(); });
  $('#billList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pay]');
    if (b) { Sfx.init(); payBill(+b.dataset.pay); }
  });
  for (const id of ['#shopSpecial', '#shopList']) $(id).addEventListener('click', (e) => { const r = e.target.closest('[data-buy]'); if (r) { Sfx.init(); buy(r.dataset.buy, r); } });
  $('#drawList').addEventListener('click', (e) => {
    Sfx.init();
    const c = e.target.closest('[data-choose]'); if (c) { chooseSkill(c.dataset.choose); return; }
    const u = e.target.closest('[data-up]'); if (u) upgradeSkill(u.dataset.up);
  });
  $('#tree').addEventListener('click', (e) => {
    const n = e.target.closest('[data-node]');
    if (!n) return;
    Sfx.init();
    selNode = n.dataset.node;
    const d = S.draw;
    if (d && d.ids.includes(selNode) && d.chosen !== selNode && drawFree() && skillLv(selNode) < SKILL[selNode].max) chooseSkill(selNode);
    else { renderTree(); }
  });

  addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 80); });
  addEventListener('pagehide', saveLocal);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveLocal(); });

  // ================= Démarrage =================
  function frame(now) {
    const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (S.phase === 'mine' || D) { update(rdt); draw(); }
    requestAnimationFrame(frame);
  }
  let booted = false;
  function boot(data) {
    if (booted) return;
    booted = true;
    const src = data && typeof data === 'object' && Object.keys(data).length ? data : loadLocal();
    S = sanitize(src);
    recalc();
    Sfx.setEnabled(S.opts.sound);
    updateSoundBtn();
    resize();
    if (S.phase === 'mine') startDay(true);
    else if (S.phase === 'brocante') showBrocante();
    else { const nb = deliverBills(); showHome(S.intro ? nb : null); }
    if (!S.intro) showIntro();
    // un premier rendu du décor, même sur l'écran du terrier
    draw();
    last = performance.now();
    requestAnimationFrame(frame);
    setInterval(saveLocal, 5000);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
