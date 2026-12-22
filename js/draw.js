'use strict';
// Mine de rien — dessin procédural : décor de la mine, roches, pioche, pièces.

const INK = '#2a1a12';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Palettes des profondeurs ----------
const WALLS = [
  { base: '#6e4c34', bands: ['#7d5a3f', '#5f402c', '#86634a'], peb: '#9b7a5c', floor: '#4a3122', beam: '#a7764a' },
  { base: '#715049', bands: ['#835f57', '#5e403b', '#8f6c64'], peb: '#c99aa8', floor: '#4b302c', beam: '#a7764a' },
  { base: '#6b5530', bands: ['#7d663c', '#584624', '#8d7446'], peb: '#d7b45a', floor: '#45361d', beam: '#9c6c40' },
  { base: '#3b3e46', bands: ['#474b55', '#2e3138', '#535866'], peb: '#6f7685', floor: '#24262b', beam: '#8c6440' },
  { base: '#4a3e5a', bands: ['#574a69', '#3b3149', '#665878'], peb: '#b69ae0', floor: '#2e2639', beam: '#8c6440' },
  { base: '#3d2420', bands: ['#4b2d27', '#311b18', '#5a372f'], peb: '#e2763b', floor: '#241310', beam: '#7c5636', lava: true },
];

function wavyBand(c, W, y, amp, rng) {
  const f1 = rng() * 0.01 + 0.004, f2 = rng() * 0.02 + 0.01, p1 = rng() * TAU, p2 = rng() * TAU;
  c.moveTo(0, y);
  for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, y + Math.sin(x * f1 + p1) * amp + Math.sin(x * f2 + p2) * amp * 0.4);
}

// Dessine le décor fixe (mis en cache par le jeu à chaque redimensionnement).
function drawWall(c, W, H, depth, layout) {
  const P = WALLS[depth], rng = mulberry32(1234 + depth * 77);
  c.fillStyle = P.base; c.fillRect(0, 0, W, H);
  // strates
  const n = 9;
  for (let i = 0; i < n; i++) {
    const y = (H * (i + 0.3)) / n + (rng() - 0.5) * 20;
    c.beginPath(); wavyBand(c, W, y, 10 + rng() * 10, rng);
    c.lineTo(W + 20, y + H / n + 30); c.lineTo(0, y + H / n + 30); c.closePath();
    c.fillStyle = P.bands[i % 3]; c.globalAlpha = 0.55; c.fill();
    c.globalAlpha = 0.25; c.strokeStyle = INK; c.lineWidth = 2;
    c.beginPath(); wavyBand(c, W, y, 10, mulberry32(i * 31 + depth)); c.stroke();
    c.globalAlpha = 1;
  }
  // cailloux incrustés
  for (let i = 0; i < Math.round(W * H / 9000); i++) {
    const x = rng() * W, y = rng() * H, r = 2 + rng() * 6;
    c.beginPath(); c.ellipse(x, y, r * 1.3, r, rng() * TAU, 0, TAU);
    c.fillStyle = rng() < 0.75 ? P.bands[(i % 2) * 2] : P.peb;
    c.globalAlpha = 0.85; c.fill();
    c.globalAlpha = 0.45; c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
    c.globalAlpha = 1;
  }
  // fissures de lave dans la fournaise
  if (P.lava) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      let x = rng() * W, y = rng() * H;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rng() - 0.5) * 50; y += rng() * 30; c.lineTo(x, y); }
      c.strokeStyle = 'rgba(255,110,40,0.35)'; c.lineWidth = 5; c.stroke();
      c.strokeStyle = 'rgba(255,200,90,0.5)'; c.lineWidth = 1.5; c.stroke();
    }
    c.restore();
  }
  // sol
  const fy = layout.floor;
  c.beginPath(); wavyBand(c, W, fy, 4, rng); c.lineTo(W, H); c.lineTo(0, H); c.closePath();
  c.fillStyle = P.floor; c.fill();
  c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); wavyBand(c, W, fy, 4, mulberry32(9)); c.stroke();
  // rails
  const ry = fy + (H - fy) * 0.55;
  c.fillStyle = '#5b3d27';
  for (let x = -10; x < W; x += 46) { c.fillRect(x, ry - 5, 26, 14); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x, ry - 5, 26, 14); }
  c.fillStyle = '#9aa1a6'; c.strokeStyle = INK;
  for (const dy of [-4, 6]) { c.fillRect(0, ry + dy, W, 4); c.beginPath(); c.moveTo(0, ry + dy); c.lineTo(W, ry + dy); c.stroke(); }
  // étais en bois
  const bw = layout.beam;
  const plank = (x, y, w, h) => {
    c.fillStyle = P.beam; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x + w * 0.62, y, w * 0.38, h);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x + 3, y, w * 0.12, h);
    c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x, y, w, h);
  };
  plank(-4, 0, bw, fy + 6);
  plank(W - bw + 4, 0, bw, fy + 6);
  plank(-10, 0, W + 20, bw * 0.75);
  c.fillStyle = INK;
  for (const x of [bw * 0.5, W - bw * 0.5]) for (const y of [bw * 0.38, fy * 0.5]) { c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); }
  // vignette
  const g = c.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(20,10,5,0)'); g.addColorStop(1, 'rgba(20,10,5,0.55)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}

// Lanterne accrochée à un étai (animée).
function drawLantern(c, x, y, t, s) {
  const fl = 0.85 + Math.sin(t * 9.1) * 0.05 + Math.sin(t * 23.7) * 0.04;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y + 10 * s, 0, x, y + 10 * s, 120 * s * fl);
  g.addColorStop(0, 'rgba(255,190,100,0.42)'); g.addColorStop(0.4, 'rgba(255,150,60,0.12)'); g.addColorStop(1, 'rgba(255,140,50,0)');
  c.fillStyle = g; c.fillRect(x - 130 * s, y - 120 * s, 260 * s, 260 * s);
  c.restore();
  c.save(); c.translate(x, y); c.scale(s, s);
  c.strokeStyle = INK; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(0, -18); c.lineTo(0, -6); c.stroke();
  c.beginPath(); c.arc(0, -20, 4, 0, TAU); c.stroke();
  c.fillStyle = `rgba(255,${200 + fl * 40 | 0},120,1)`;
  c.beginPath(); c.roundRect(-9, -6, 18, 26, 5); c.fill();
  c.fillStyle = '#ffe9a8'; c.beginPath(); c.ellipse(0, 8, 3.5 * fl, 6 * fl, 0, 0, TAU); c.fill();
  c.lineWidth = 3; c.beginPath(); c.roundRect(-9, -6, 18, 26, 5); c.stroke();
  c.fillStyle = '#4b3424';
  c.beginPath(); c.roundRect(-12, -10, 24, 6, 2); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(-12, 18, 24, 6, 2); c.fill(); c.stroke();
  c.restore();
}

// ---------- Roches ----------
function blobPoints(rng, n, irr) {
  const pts = [], off = rng() * TAU;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * TAU + (rng() - 0.5) * (TAU / n) * 0.5;
    const r = 1 - irr + rng() * irr * 1.15;
    pts.push([Math.cos(a) * r, Math.min(0.8, Math.sin(a) * r * 0.9)]);
  }
  return pts;
}
function smoothPath(c, pts, R) {
  const n = pts.length;
  const mx = (i) => ((pts[i % n][0] + pts[(i + 1) % n][0]) / 2) * R;
  const my = (i) => ((pts[i % n][1] + pts[(i + 1) % n][1]) / 2) * R;
  c.beginPath(); c.moveTo(mx(0), my(0));
  for (let i = 1; i <= n; i++) c.quadraticCurveTo(pts[i % n][0] * R, pts[i % n][1] * R, mx(i), my(i));
  c.closePath();
}

function drawCrystals(c, R, col, rng) {
  const n = 3;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - 1) * 0.55 + (rng() - 0.5) * 0.2;
    const bx = Math.cos(a) * R * 0.55, by = Math.sin(a) * R * 0.55;
    const h = R * (i === 1 ? 0.95 : 0.65 + rng() * 0.15), w = R * (i === 1 ? 0.26 : 0.2);
    c.save(); c.translate(bx, by); c.rotate(a + Math.PI / 2);
    c.beginPath();
    c.moveTo(-w, 0); c.lineTo(-w, -h * 0.72); c.lineTo(0, -h); c.lineTo(w, -h * 0.72); c.lineTo(w, 0); c.closePath();
    c.fillStyle = col[0]; c.fill();
    c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h * 0.72); c.lineTo(0, -h); c.lineTo(0, 0); c.closePath();
    c.fillStyle = col[2]; c.fill();
    c.beginPath(); c.moveTo(w * 0.15, -h * 0.1); c.lineTo(w * 0.15, -h * 0.7);
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(1.5, R * 0.03); c.stroke();
    c.beginPath();
    c.moveTo(-w, 0); c.lineTo(-w, -h * 0.72); c.lineTo(0, -h); c.lineTo(w, -h * 0.72); c.lineTo(w, 0);
    c.strokeStyle = INK; c.lineWidth = Math.max(2, R * 0.055); c.lineJoin = 'round'; c.stroke();
    c.restore();
  }
}

function drawGourde(c, R) {
  const r = R * 0.78;
  c.lineJoin = 'round'; c.lineCap = 'round';
  // sangle
  c.beginPath(); c.arc(0, -r * 0.2, r * 1.05, Math.PI * 1.12, Math.PI * 1.88);
  c.strokeStyle = INK; c.lineWidth = R * 0.16; c.stroke();
  c.strokeStyle = '#8a5a34'; c.lineWidth = R * 0.09; c.stroke();
  // goulot + bouchon
  c.fillStyle = '#bfc7cc'; c.strokeStyle = INK; c.lineWidth = Math.max(2, R * 0.06);
  c.beginPath(); c.roundRect(-r * 0.2, -r * 1.22, r * 0.4, r * 0.38, 3); c.fill(); c.stroke();
  c.fillStyle = '#a0683d';
  c.beginPath(); c.roundRect(-r * 0.28, -r * 1.42, r * 0.56, r * 0.26, 4); c.fill(); c.stroke();
  // corps
  c.beginPath(); c.ellipse(0, 0, r, r * 0.92, 0, 0, TAU);
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, '#9fd3ef'); g.addColorStop(0.5, '#4f8fb8'); g.addColorStop(1, '#2f6185');
  c.fillStyle = g; c.fill();
  c.beginPath(); c.ellipse(0, 0, r * 0.72, r * 0.66, 0, 0, TAU);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = R * 0.05; c.setLineDash([R * 0.08, R * 0.07]); c.stroke(); c.setLineDash([]);
  // goutte
  c.beginPath();
  c.moveTo(0, -r * 0.42); c.bezierCurveTo(r * 0.12, -r * 0.2, r * 0.28, 0, r * 0.28, r * 0.12);
  c.arc(0, r * 0.12, r * 0.28, 0, Math.PI); c.bezierCurveTo(-r * 0.28, 0, -r * 0.12, -r * 0.2, 0, -r * 0.42);
  c.fillStyle = '#f4fbff'; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, R * 0.04); c.stroke();
  c.beginPath(); c.ellipse(0, 0, r, r * 0.92, 0, 0, TAU);
  c.strokeStyle = INK; c.lineWidth = Math.max(2.5, R * 0.07); c.stroke();
}

// Corps de la roche, rendu une fois dans un canevas hors écran.
function drawRockBody(c, rock) {
  const t = ROCKS[rock.type], R = rock.R, [base, dark, light] = t.col;
  const rng = mulberry32(rock.seed);
  if (t.stamina) { drawGourde(c, R); return; }
  if (t.crystal) drawCrystals(c, R, t.col, mulberry32(rock.seed + 5));
  smoothPath(c, rock.pts, R);
  c.fillStyle = base; c.fill();
  c.save(); c.clip();
  const g = c.createRadialGradient(-R * 0.45, -R * 0.55, R * 0.05, -R * 0.15, -R * 0.2, R * 1.35);
  g.addColorStop(0, light); g.addColorStop(0.42, base); g.addColorStop(1, dark);
  c.fillStyle = g; c.fillRect(-R * 1.6, -R * 1.6, R * 3.2, R * 3.2);
  // facettes
  const pts = rock.pts, n = pts.length, cx = -0.12 * R, cy = -0.1 * R;
  c.strokeStyle = dark; c.globalAlpha = 0.55; c.lineWidth = Math.max(1.5, R * 0.035); c.lineCap = 'round';
  for (let i = 0; i < n; i += 3) {
    c.beginPath(); c.moveTo(cx + (rng() - 0.5) * R * 0.2, cy + (rng() - 0.5) * R * 0.2);
    c.lineTo(pts[i][0] * R * 0.9, pts[i][1] * R * 0.9); c.stroke();
  }
  c.globalAlpha = 0.35; c.fillStyle = light;
  c.beginPath(); c.moveTo(cx, cy);
  c.lineTo(pts[(n * 0.55) | 0][0] * R, pts[(n * 0.55) | 0][1] * R);
  c.lineTo(pts[(n * 0.7) | 0][0] * R, pts[(n * 0.7) | 0][1] * R); c.closePath(); c.fill();
  c.globalAlpha = 1;
  // mouchetures
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * R * 0.85;
    c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d * 0.85, R * (0.02 + rng() * 0.03), 0, TAU);
    c.fillStyle = rng() < 0.5 ? dark : light; c.globalAlpha = 0.55; c.fill();
  }
  c.globalAlpha = 1;
  if (t.gold) {
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y0 = (rng() - 0.5) * R * 1.1;
      c.beginPath(); c.moveTo(-R, y0);
      c.bezierCurveTo(-R * 0.3, y0 + (rng() - 0.5) * R, R * 0.3, y0 + (rng() - 0.5) * R, R, y0 + (rng() - 0.5) * R * 0.6);
      c.strokeStyle = INK; c.lineWidth = R * 0.13; c.stroke();
      c.strokeStyle = '#e9b93a'; c.lineWidth = R * 0.085; c.stroke();
      c.strokeStyle = '#fff0b0'; c.lineWidth = R * 0.025; c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const a = rng() * TAU, d = rng() * R * 0.7;
      c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, R * 0.075, 0, TAU);
      c.fillStyle = '#f5c94a'; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, R * 0.03); c.stroke();
    }
  }
  if (t.armor) {
    c.strokeStyle = dark; c.globalAlpha = 0.7; c.lineWidth = Math.max(1.5, R * 0.03);
    const s = R * 0.32;
    for (let gy = -2; gy <= 2; gy++) for (let gx = -2; gx <= 2; gx++) {
      const x = gx * s * 1.5, y = gy * s * 1.732 + (gx & 1) * s * 0.866;
      c.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s * 0.9); }
      c.closePath(); c.stroke();
    }
    c.globalAlpha = 1;
  }
  if (t.geode) {
    const ox = R * 0.18, oy = -R * 0.12, rx = R * 0.42, ry = R * 0.32;
    c.beginPath(); c.ellipse(ox, oy, rx, ry, -0.3, 0, TAU);
    c.fillStyle = '#3b2452'; c.fill();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU, x = ox + Math.cos(a - 0.3) * rx * 0.88, y = oy + Math.sin(a - 0.3) * ry * 0.88;
      c.beginPath(); c.moveTo(x, y);
      c.lineTo(x + (ox - x) * 0.45 + R * 0.04, y + (oy - y) * 0.45); c.lineTo(x + (ox - x) * 0.45 - R * 0.04, y + (oy - y) * 0.45);
      c.closePath(); c.fillStyle = i % 2 ? '#c9a6ff' : '#f2e6ff'; c.fill();
    }
    c.beginPath(); c.ellipse(ox, oy, rx, ry, -0.3, 0, TAU);
    c.strokeStyle = '#e6dcd0'; c.lineWidth = R * 0.07; c.stroke();
    c.strokeStyle = INK; c.lineWidth = Math.max(1.5, R * 0.035); c.stroke();
  }
  if (t.magma) {
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 6; i++) { c.beginPath(); c.arc((rng() - 0.5) * R * 1.4, (rng() - 0.5) * R * 1.2, R * (0.15 + rng() * 0.15), 0, TAU); c.fill(); }
  }
  c.restore();
  smoothPath(c, rock.pts, R);
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = Math.max(2.5, R * 0.065); c.stroke();
  if (t.explode) {
    // mèche
    c.beginPath(); c.moveTo(R * 0.15, -R * 0.72);
    c.quadraticCurveTo(R * 0.45, -R * 1.15, R * 0.62, -R * 0.98);
    c.strokeStyle = INK; c.lineWidth = Math.max(4, R * 0.11); c.lineCap = 'round'; c.stroke();
    c.strokeStyle = '#e8d5a8'; c.lineWidth = Math.max(2, R * 0.05); c.stroke();
    // bande d'avertissement
    c.save(); smoothPath(c, rock.pts, R); c.clip();
    c.fillStyle = '#f3e6cc'; c.fillRect(-R * 1.2, R * 0.05, R * 2.4, R * 0.2);
    c.strokeStyle = INK; c.lineWidth = Math.max(1.5, R * 0.035); c.strokeRect(-R * 1.2, R * 0.05, R * 2.4, R * 0.2);
    c.restore();
  }
}

function makeRockImage(rock, dpr) {
  const R = rock.R, w = Math.ceil(R * 3), h = Math.ceil(R * 3.3);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const c = cv.getContext('2d');
  c.scale(dpr, dpr); c.translate(w / 2, h * 0.6);
  drawRockBody(c, rock);
  return { cv, w, h, ox: w / 2, oy: h * 0.6 };
}

// Fissures de dégâts, en coordonnées unitaires.
function makeCrack(ux, uy) {
  const pts = [[ux, uy]];
  let a = Math.random() * TAU, x = ux, y = uy;
  for (let i = 0; i < 3 + (Math.random() * 2 | 0); i++) {
    a += (Math.random() - 0.5) * 1.3;
    x += Math.cos(a) * 0.17; y += Math.sin(a) * 0.17;
    if (x * x + y * y > 0.7) break;
    pts.push([x, y]);
  }
  return pts;
}

function drawWeakSpot(c, x, y, r, t) {
  const p = 0.9 + Math.sin(t * 7) * 0.12;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r * 1.9);
  g.addColorStop(0, 'rgba(255,240,190,0.75)'); g.addColorStop(0.45, 'rgba(255,200,110,0.25)'); g.addColorStop(1, 'rgba(255,190,90,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 1.9, 0, TAU); c.fill();
  c.restore();
  c.save(); c.translate(x, y); c.rotate(t * 0.8); c.scale(p, p);
  const s = r * 1.05;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, rr = i % 2 ? s * 0.28 : s;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = '#fff6d8'; c.fill();
  c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  c.restore();
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  c.strokeStyle = 'rgba(255,246,216,0.5)'; c.lineWidth = 1.5; c.setLineDash([3, 4]); c.stroke(); c.setLineDash([]);
}

// ---------- Pioche ----------
// Repère local : la main est à l'origine, le manche monte vers la tête. La pointe frappe en (-40, -62).
const PICK_TIP = [-40, -62];
function drawPick(c, p) {
  const P = PICKS[p];
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = INK; c.lineWidth = 12;
  c.beginPath(); c.moveTo(0, 10); c.lineTo(0, -80); c.stroke();
  c.strokeStyle = '#9a6a3e'; c.lineWidth = 7.5; c.stroke();
  c.strokeStyle = '#c99a66'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-1.8, 6); c.lineTo(-1.8, -74); c.stroke();
  c.strokeStyle = INK; c.lineWidth = 1.5;
  for (let y = -2; y <= 8; y += 4) { c.beginPath(); c.moveTo(-4, y); c.lineTo(4, y - 2); c.stroke(); }
  // tête
  c.beginPath();
  c.moveTo(-42, -60);
  c.quadraticCurveTo(-24, -94, 0, -93);
  c.quadraticCurveTo(24, -93, 36, -68);
  c.quadraticCurveTo(18, -80, 0, -79);
  c.quadraticCurveTo(-22, -79, -42, -60);
  c.closePath();
  c.fillStyle = P.head; c.fill();
  c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke();
  c.beginPath(); c.moveTo(-36, -66); c.quadraticCurveTo(-20, -89, 0, -89);
  c.strokeStyle = P.edge; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = '#5a4030';
  c.beginPath(); c.roundRect(-7, -97, 14, 22, 3); c.fill();
  c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
  if (p >= 3) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath(); c.arc(-38, -62, 6, 0, TAU); c.fill(); c.restore();
  }
}

// ---------- Pièces et gemmes ----------
function drawCoin(c, x, y, r, spin) {
  const sx = Math.max(0.18, Math.abs(Math.cos(spin)));
  c.save(); c.translate(x, y); c.scale(sx, 1);
  c.beginPath(); c.arc(0, 0, r, 0, TAU);
  c.fillStyle = '#f2c14e'; c.fill();
  c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.62, 0, TAU);
  c.strokeStyle = '#c48a22'; c.lineWidth = Math.max(1, r * 0.18); c.stroke();
  c.beginPath(); c.arc(-r * 0.3, -r * 0.3, r * 0.22, 0, TAU);
  c.fillStyle = '#fff3c2'; c.fill();
  c.restore();
}
function drawGem(c, x, y, r, rot, col) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.75, -r * 0.2); c.lineTo(0, r); c.lineTo(-r * 0.75, -r * 0.2); c.closePath();
  c.fillStyle = col[0]; c.fill();
  c.beginPath(); c.moveTo(0, -r); c.lineTo(-r * 0.75, -r * 0.2); c.lineTo(0, -r * 0.05); c.closePath();
  c.fillStyle = col[2]; c.fill();
  c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.75, -r * 0.2); c.lineTo(0, r); c.lineTo(-r * 0.75, -r * 0.2); c.closePath();
  c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
  c.restore();
}
function drawNugget(c, x, y, r, rot) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, rr = r * (0.8 + ((i * 37) % 5) * 0.06); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
  c.closePath();
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, '#fff2b5'); g.addColorStop(0.5, '#f2c14e'); g.addColorStop(1, '#b97f18');
  c.fillStyle = g; c.fill();
  c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  c.restore();
}
