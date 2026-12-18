'use strict';
// Dessin procédural des créatures. Chaque sprite est dessiné à l'origine, en unités
// (environ 1 = demi-taille du corps) ; l'appelant translate et met à l'échelle.

const COL = {
  aqua: '127,245,224', coral: '255,122,107', gold: '255,206,110', pink: '255,160,205',
  white: '255,255,255', lure: '255,244,170', mint: '150,255,205', cream: '255,226,190',
};

const glowCache = {};
function glowImg(rgb) {
  let g = glowCache[rgb];
  if (g) return g;
  g = document.createElement('canvas');
  g.width = g.height = 128;
  const c = g.getContext('2d');
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.18, `rgba(${rgb},0.6)`);
  gr.addColorStop(0.45, `rgba(${rgb},0.18)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = gr;
  c.fillRect(0, 0, 128, 128);
  return (glowCache[rgb] = g);
}

// Halo additif (à appeler en mode « lighter »).
function glow(c, x, y, r, rgb, a) {
  if (a <= 0.004 || r <= 0) return;
  const pa = c.globalAlpha;
  c.globalAlpha = pa * Math.min(1, a);
  c.drawImage(glowImg(rgb), x - r, y - r, r * 2, r * 2);
  c.globalAlpha = pa;
}

function additive(c, fn) {
  const op = c.globalCompositeOperation;
  c.globalCompositeOperation = 'lighter';
  fn();
  c.globalCompositeOperation = op;
}

const SPR = {};

SPR.plancton = (c, t, o) => {
  const tw = 0.55 + 0.45 * Math.sin(t * 3 + o.ph * 5);
  additive(c, () => glow(c, 0, 0, 3.4, COL.aqua, 0.5 * tw + o.flash * 0.6));
  c.fillStyle = 'rgba(225,255,250,0.95)';
  c.beginPath(); c.arc(0, 0, 0.4, 0, TAU); c.fill();
};

SPR.meduse = (c, t, o) => {
  const p = Math.sin(t * 2.6 + o.ph);
  const w = 0.92 + 0.14 * p, h = 0.78 - 0.14 * p;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const x0 = (-0.7 + i * 0.28) * w;
    c.beginPath(); c.moveTo(x0, 0);
    for (let k = 1; k <= 7; k++) {
      c.lineTo(x0 * (1 - k * 0.05) + Math.sin(t * 2.2 + o.ph + k * 0.75 + i * 1.3) * 0.07 * k, k * 0.3 * (1 + 0.1 * p));
    }
    c.strokeStyle = 'rgba(255,195,225,0.45)'; c.lineWidth = 0.055; c.stroke();
  }
  for (let i = -1; i <= 1; i += 2) {
    c.beginPath(); c.moveTo(i * 0.15, 0);
    for (let k = 1; k <= 5; k++) c.lineTo(i * 0.15 + Math.sin(t * 1.8 + o.ph + k + i) * 0.12, k * 0.26);
    c.strokeStyle = 'rgba(255,150,200,0.6)'; c.lineWidth = 0.15; c.stroke();
  }
  const g = c.createRadialGradient(-0.25 * w, -h * 0.8, 0.05, 0, -h * 0.4, w * 1.15);
  g.addColorStop(0, 'rgba(255,242,250,0.98)');
  g.addColorStop(0.45, 'rgba(255,168,210,0.88)');
  g.addColorStop(1, 'rgba(238,92,158,0.6)');
  c.beginPath(); c.moveTo(-w, 0);
  c.bezierCurveTo(-w, -h * 1.4, w, -h * 1.4, w, 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    c.quadraticCurveTo(w - (i + 0.5) * (2 * w / n), 0.17, w - (i + 1) * (2 * w / n), 0);
  }
  c.closePath(); c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.05;
  c.beginPath(); c.ellipse(0, -h * 0.42, w * 0.36, h * 0.26, 0, 0, TAU); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath(); c.ellipse(-w * 0.42, -h * 0.72, w * 0.12, h * 0.22, -0.6, 0, TAU); c.fill();
  additive(c, () => glow(c, 0, -h * 0.45, 2.3, COL.pink, 0.26 + 0.12 * p + o.flash * 0.7));
};

// Colonne vertébrale de l'hippocampe : corps puis queue enroulée vers l'avant.
const HS = (() => {
  const bz = (a, b, c2, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c2 + t * t * t * d; };
  const P = [[0.05, -0.62], [-0.45, -0.35], [0.6, 0.02], [0.02, 0.55]];
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    pts.push([bz(P[0][0], P[1][0], P[2][0], P[3][0], t), bz(P[0][1], P[1][1], P[2][1], P[3][1], t), 0.15 + 0.14 * Math.sin(Math.PI * t)]);
  }
  const C = [0.2, 0.68], L = pts[pts.length - 1];
  const r0 = Math.hypot(L[0] - C[0], L[1] - C[1]), a0 = Math.atan2(L[1] - C[1], L[0] - C[0]);
  for (let i = 1; i <= 26; i++) {
    const k = i / 26, a = a0 - k * Math.PI * 1.7, r = r0 * (1 - 0.7 * k);
    pts.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, 0.13 * (1 - k) + 0.03]);
  }
  return pts;
})();

SPR.hippocampe = (c, t, o) => {
  c.rotate(Math.sin(t * 1.4 + o.ph) * 0.08);
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,225,160,0.6)'; c.lineWidth = 0.045;
  for (let i = 0; i < 6; i++) {
    const y = -0.34 + i * 0.09;
    c.beginPath(); c.moveTo(-0.1, y); c.lineTo(-0.44 - 0.07 * Math.sin(t * 14 + i), y - 0.06 + 0.025 * i); c.stroke();
  }
  const body = (col, add) => {
    c.fillStyle = col;
    for (const p of HS) { c.beginPath(); c.arc(p[0], p[1], p[2] + add, 0, TAU); c.fill(); }
    c.beginPath(); c.arc(0.06, -0.84, 0.2 + add, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-0.08, -0.97); c.lineTo(-0.03, -1.16 - add); c.lineTo(0.05, -1.0); c.lineTo(0.11, -1.13 - add); c.lineTo(0.2, -0.95); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.13 + add * 2;
    c.beginPath(); c.moveTo(0.15, -0.82); c.lineTo(0.56, -0.71); c.stroke();
  };
  body('#9b4f1c', 0.035);
  body('#ffb35c', 0);
  c.fillStyle = 'rgba(255,232,175,0.9)';
  for (let i = 0; i < HS.length; i += 2) {
    const p = HS[i];
    c.beginPath(); c.arc(p[0] - p[2] * 0.3, p[1] - p[2] * 0.15, p[2] * 0.33, 0, TAU); c.fill();
  }
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(0.12, -0.88, 0.075, 0, TAU); c.fill();
  c.fillStyle = '#2a1206';
  c.beginPath(); c.arc(0.14, -0.88, 0.042, 0, TAU); c.fill();
  additive(c, () => glow(c, 0.15, -0.1, 1.5, COL.gold, 0.22 + o.flash * 0.7));
};

SPR.lanterne = (c, t, o) => {
  const f = Math.sin(t * 7 + o.ph) * 0.2;
  c.fillStyle = '#123f47';
  c.beginPath(); c.moveTo(-0.75, 0); c.lineTo(-1.45, -0.5 + f); c.quadraticCurveTo(-1.22, f * 0.5, -1.45, 0.5 + f); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-0.55, -0.6); c.quadraticCurveTo(-0.3, -1.0, 0.02, -0.74); c.closePath(); c.fill();
  const g = c.createRadialGradient(0, -0.4, 0.1, 0, 0, 1);
  g.addColorStop(0, '#3d8d93'); g.addColorStop(1, '#0d3940');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0, 0.95, 0.78, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(120,200,200,0.5)';
  c.beginPath(); c.ellipse(-0.2, 0.28, 0.25, 0.12, 0.5 + f, 0, TAU); c.fill();
  c.fillStyle = '#04151a';
  c.beginPath(); c.moveTo(0.97, -0.1); c.lineTo(0.28, 0.2); c.lineTo(0.88, 0.5); c.quadraticCurveTo(1.02, 0.2, 0.97, -0.1); c.fill();
  c.fillStyle = '#eafcff';
  for (let i = 1; i <= 4; i++) {
    const k = i / 5;
    let x = 0.97 - 0.69 * k, y = -0.1 + 0.3 * k;
    c.beginPath(); c.moveTo(x - 0.06, y - 0.01); c.lineTo(x + 0.06, y - 0.03); c.lineTo(x, y + 0.15); c.fill();
    x = 0.28 + 0.6 * k; y = 0.2 + 0.3 * k;
    c.beginPath(); c.moveTo(x - 0.06, y + 0.02); c.lineTo(x + 0.06, y + 0.02); c.lineTo(x, y - 0.13); c.fill();
  }
  c.fillStyle = '#f4fffd';
  c.beginPath(); c.arc(0.38, -0.36, 0.17, 0, TAU); c.fill();
  c.fillStyle = '#071a1e';
  c.beginPath(); c.arc(0.43, -0.35, 0.085, 0, TAU); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(0.46, -0.39, 0.03, 0, TAU); c.fill();
  const bx = 1.05 + Math.sin(t * 2 + o.ph) * 0.08, by = -1.35 + Math.cos(t * 2.4 + o.ph) * 0.06;
  c.strokeStyle = '#2b7178'; c.lineWidth = 0.06; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0.1, -0.74); c.quadraticCurveTo(0.35, -1.7, bx, by); c.stroke();
  const pulse = 0.65 + 0.35 * Math.sin(t * 3 + o.ph);
  additive(c, () => {
    glow(c, bx, by, 1.4, COL.lure, 0.55 * pulse + o.flash);
    glow(c, 0.5, -0.4, 1.2, COL.lure, 0.08 * pulse);
  });
  c.fillStyle = '#fffbe0';
  c.beginPath(); c.arc(bx, by, 0.11, 0, TAU); c.fill();
};

SPR.nautile = (c, t, o) => {
  const jet = Math.max(0, Math.sin(t * 1.6 + o.ph));
  c.strokeStyle = 'rgba(255,205,170,0.85)'; c.lineWidth = 0.06; c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y0 = -0.08 + i * 0.06;
    c.beginPath(); c.moveTo(0.55, y0);
    c.quadraticCurveTo(0.9, y0 + Math.sin(t * 3 + i) * 0.1, 1.05 + 0.25 * (1 - jet) + i * 0.01, y0 + (i - 4) * 0.07 + Math.sin(t * 2.5 + i * 0.7) * 0.08);
    c.stroke();
  }
  c.fillStyle = '#7a3c2c';
  c.beginPath(); c.ellipse(0.55, -0.14, 0.26, 0.3, -0.3, 0, TAU); c.fill();
  c.fillStyle = '#1a0b06';
  c.beginPath(); c.arc(0.63, -0.04, 0.07, 0, TAU); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(0.65, -0.06, 0.025, 0, TAU); c.fill();
  const R = 0.82, cx = -0.12, cy = 0;
  const g = c.createRadialGradient(cx - 0.25, cy - 0.3, 0.05, cx, cy, R);
  g.addColorStop(0, '#fff7ea'); g.addColorStop(0.7, '#f3d9b4'); g.addColorStop(1, '#d6ad80');
  c.save();
  c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fillStyle = g; c.fill(); c.clip();
  c.strokeStyle = 'rgba(196,90,60,0.85)'; c.lineWidth = 0.12;
  for (let i = 0; i < 9; i++) {
    const a = -2.2 + i * 0.42;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 1.05);
    c.quadraticCurveTo(cx + Math.cos(a + 0.5) * R * 0.75, cy + Math.sin(a + 0.5) * R * 0.75, cx + Math.cos(a + 0.9) * R * 0.4, cy + Math.sin(a + 0.9) * R * 0.4);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(120,60,40,0.55)'; c.lineWidth = 0.05;
  c.beginPath();
  for (let th = 0; th <= 9.5; th += 0.15) {
    const r = 0.05 * Math.exp(0.29 * th), a = th - 9.5;
    const x = cx + 0.04 + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (th === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath(); c.ellipse(cx - 0.3, cy - 0.42, 0.18, 0.08, -0.5, 0, TAU); c.fill();
  additive(c, () => glow(c, cx, cy, 1.9, COL.cream, 0.12 + o.flash * 0.6));
};

SPR.pieuvre = (c, t, o) => {
  const p = Math.sin(t * 2 + o.ph);
  const arms = (col, add) => {
    c.fillStyle = col;
    for (let i = 0; i < 8; i++) {
      const x0 = -0.42 + i * 0.12, spread = (i - 3.5) * 0.22;
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        const x = x0 + spread * u * (1.2 + 0.3 * p) + Math.sin(t * 2.4 + o.ph + i * 0.9 + u * 5) * 0.16 * u;
        const y = -0.1 + u * (1.25 - 0.15 * p) + Math.sin(t * 2 + i + u * 3) * 0.05 * u;
        c.beginPath(); c.arc(x, y, 0.12 * (1 - u) + 0.028 + add, 0, TAU); c.fill();
      }
    }
  };
  arms('#a8322b', 0.03);
  arms('#ff7a6b', 0);
  const ry = 0.72 * (1 + 0.05 * p);
  c.fillStyle = '#a8322b';
  c.beginPath(); c.ellipse(0, -0.62, 0.63, ry + 0.03, 0, 0, TAU); c.fill();
  const g = c.createRadialGradient(-0.18, -0.98, 0.05, 0, -0.6, 0.8);
  g.addColorStop(0, '#ffc6ba'); g.addColorStop(0.5, '#ff806f'); g.addColorStop(1, '#c4453b');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, -0.62, 0.6, ry, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,225,215,0.5)';
  for (const [x, y, r] of [[-0.25, -0.98, 0.07], [0.2, -1.08, 0.05], [0.3, -0.78, 0.06], [-0.35, -0.68, 0.05]]) {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  for (const s of [-1, 1]) {
    c.fillStyle = '#fff6e8';
    c.beginPath(); c.ellipse(s * 0.24, -0.34, 0.14, 0.12, 0, 0, TAU); c.fill();
    c.fillStyle = '#2a0d0a';
    c.beginPath(); c.ellipse(s * 0.24 + 0.02, -0.33, 0.09, 0.035, 0, 0, TAU); c.fill();
  }
  additive(c, () => glow(c, 0, -0.5, 2.2, COL.coral, 0.16 + o.flash * 0.7));
};

SPR.manta = (c, t, o) => {
  const fl = Math.sin(t * 2 + o.ph);
  const tipY = 1.25 - 0.28 * Math.abs(fl), tipX = -0.25 + 0.18 * fl;
  c.strokeStyle = '#0f3a46'; c.lineWidth = 0.06; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-0.6, 0);
  c.quadraticCurveTo(-1.3, Math.sin(t * 2 + o.ph - 1) * 0.15, -2.0, Math.sin(t * 2 + o.ph - 2) * 0.2);
  c.stroke();
  const g = c.createLinearGradient(0, -tipY, 0, tipY);
  g.addColorStop(0, '#0f3a46'); g.addColorStop(0.5, '#2c7a8c'); g.addColorStop(1, '#0f3a46');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0.78, -0.18);
  c.quadraticCurveTo(0.45, -0.6, tipX, -tipY);
  c.quadraticCurveTo(-0.25, -0.5, -0.62, -0.12);
  c.lineTo(-0.7, 0); c.lineTo(-0.62, 0.12);
  c.quadraticCurveTo(-0.25, 0.5, tipX, tipY);
  c.quadraticCurveTo(0.45, 0.6, 0.78, 0.18);
  c.closePath(); c.fill();
  c.fillStyle = '#1d5866';
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(0.88, s * 0.17, 0.14, 0.055, s * 0.25, 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(220,250,245,0.35)';
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(0.4, s * 0.12);
    c.quadraticCurveTo(0.1, s * 0.45, -0.2, s * 0.55);
    c.quadraticCurveTo(0.05, s * 0.3, 0.25, s * 0.08);
    c.fill();
  }
  additive(c, () => {
    for (const s of [-1, 1]) for (let i = 1; i <= 4; i++) {
      const k = i / 5;
      glow(c, lerp(0.5, tipX, k), s * lerp(0.2, tipY * 0.85, k), 0.24, COL.aqua, 0.55 + o.flash);
    }
    glow(c, 0, 0, 1.6, COL.aqua, 0.1 + o.flash * 0.5);
  });
};

SPR.baleine = (c, t, o) => {
  const tf = Math.sin(t * 1.1 + o.ph) * 0.22;
  const g = c.createLinearGradient(0, -0.7, 0, 0.6);
  g.addColorStop(0, '#174d59'); g.addColorStop(0.6, '#2a7383'); g.addColorStop(1, '#5aa9b3');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(2.0, 0.0);
  c.bezierCurveTo(2.05, -0.5, 1.0, -0.72, -0.3, -0.52);
  c.bezierCurveTo(-1.1, -0.38, -1.6, -0.15 + tf * 0.3, -1.95, -0.06 + tf * 0.5);
  c.quadraticCurveTo(-2.2, -0.3 + tf, -2.55, -0.45 + tf * 1.2);
  c.quadraticCurveTo(-2.3, -0.05 + tf, -2.0, 0.02 + tf * 0.55);
  c.quadraticCurveTo(-2.3, 0.12 + tf, -2.5, 0.4 + tf * 1.2);
  c.quadraticCurveTo(-2.15, 0.22 + tf * 0.6, -1.9, 0.1 + tf * 0.5);
  c.bezierCurveTo(-1.4, 0.3, -0.6, 0.52, 0.3, 0.55);
  c.bezierCurveTo(1.2, 0.58, 1.9, 0.4, 2.0, 0.0);
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(200,245,245,0.25)'; c.lineWidth = 0.03;
  for (let i = 0; i < 4; i++) {
    c.beginPath(); c.moveTo(1.85 - i * 0.05, 0.18 + i * 0.08);
    c.quadraticCurveTo(1.0, 0.42 + i * 0.05, 0.25, 0.45 + i * 0.02); c.stroke();
  }
  c.strokeStyle = 'rgba(5,30,36,0.6)'; c.lineWidth = 0.035;
  c.beginPath(); c.moveTo(1.98, 0.05); c.quadraticCurveTo(1.6, 0.18, 1.15, 0.12); c.stroke();
  c.fillStyle = '#1f5f6d';
  c.beginPath(); c.moveTo(0.95, 0.35); c.quadraticCurveTo(0.7, 0.9 + tf * 0.2, 0.35, 0.95 + tf * 0.2); c.quadraticCurveTo(0.6, 0.6, 0.7, 0.38); c.fill();
  c.fillStyle = '#e8fffb';
  c.beginPath(); c.arc(1.3, 0.04, 0.05, 0, TAU); c.fill();
  additive(c, () => {
    for (let i = 0; i < 9; i++) {
      const x = 1.5 - i * 0.36, tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      glow(c, x, -0.36 + (i / 9) * 0.3, 0.24, COL.aqua, 0.3 + 0.3 * tw + o.flash);
    }
    glow(c, 0.3, 0, 3, COL.aqua, 0.07 + o.flash * 0.3);
  });
};

SPR.leviathan = (c, t, o) => {
  const N = 28;
  const seg = (j) => [-j * 0.3, Math.sin(t * 2 - j * 0.4 + o.ph) * 0.42 * Math.min(1, j / 5)];
  const rad = (j) => 0.34 * (1 - (j / N) * 0.85);
  c.fillStyle = 'rgba(150,255,205,0.7)';
  for (let j = 3; j < N - 3; j += 3) {
    const [x, y] = seg(j), r = rad(j);
    c.beginPath(); c.moveTo(x - 0.12, y - r * 0.8); c.lineTo(x + 0.14, y - r * 0.8); c.lineTo(x - 0.2, y - r - 0.32 * (1 - j / N)); c.fill();
  }
  for (let pass = 0; pass < 2; pass++) {
    c.fillStyle = pass ? '#1f7a6e' : '#0a3a36';
    for (let j = N; j >= 1; j--) {
      const [x, y] = seg(j);
      c.beginPath(); c.arc(x, y, rad(j) + (pass ? 0 : 0.04), 0, TAU); c.fill();
    }
  }
  c.fillStyle = 'rgba(170,245,215,0.35)';
  for (let j = N; j >= 1; j--) {
    const [x, y] = seg(j), r = rad(j);
    c.beginPath(); c.arc(x, y + r * 0.42, r * 0.45, 0, TAU); c.fill();
  }
  c.strokeStyle = '#0a3a36'; c.lineWidth = 0.09; c.lineCap = 'round';
  for (const s of [0, 1]) {
    c.beginPath(); c.moveTo(0.05, -0.22 + s * 0.06); c.quadraticCurveTo(-0.25, -0.45, -0.55 - s * 0.12, -0.55 + s * 0.12); c.stroke();
  }
  c.fillStyle = '#0a3a36';
  c.beginPath(); c.ellipse(0.25, 0, 0.62, 0.38, 0, 0, TAU); c.fill();
  c.fillStyle = '#1f7a6e';
  c.beginPath(); c.ellipse(0.25, 0, 0.58, 0.34, 0, 0, TAU); c.fill();
  const jaw = 0.06 + Math.max(0, Math.sin(t * 1.3 + o.ph)) * 0.12;
  c.fillStyle = '#062624';
  c.beginPath(); c.moveTo(0.85, 0.02); c.lineTo(0.3, 0.12); c.lineTo(0.8, 0.12 + jaw); c.closePath(); c.fill();
  c.fillStyle = '#eafff6';
  for (let i = 1; i <= 3; i++) {
    const x = 0.3 + i * 0.13;
    c.beginPath(); c.moveTo(x - 0.03, 0.1); c.lineTo(x + 0.03, 0.1); c.lineTo(x, 0.17); c.fill();
  }
  additive(c, () => {
    for (let j = 2; j < N - 2; j += 2) {
      const [x, y] = seg(j);
      glow(c, x, y - rad(j) * 0.2, 0.3, COL.mint, 0.35 + 0.3 * Math.sin(t * 3 - j * 0.5) + o.flash * 0.5);
    }
    glow(c, 0.45, -0.1, 0.7, COL.gold, 0.85 + o.flash);
  });
  c.fillStyle = '#fff3c4';
  c.beginPath(); c.arc(0.45, -0.1, 0.06, 0, TAU); c.fill();
};

// ---------- Icônes (pour le panneau) ----------
const ICON_FIT = {
  meduse: [0, 6, 24], hippocampe: [-6, 4, 34], lanterne: [-6, 12, 25], nautile: [-4, 0, 34],
  pieuvre: [0, 8, 27], manta: [10, 0, 26], baleine: [8, 0, 17], leviathan: [14, 4, 22],
};
const iconCache = {};

function iconURL(kind, silhouette = false) {
  const key = silhouette ? kind + ':sil' : kind;
  if (iconCache[key]) return iconCache[key];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const c = cv.getContext('2d');
  c.save();
  c.beginPath(); c.arc(48, 48, 46, 0, TAU); c.clip();
  const bg = c.createRadialGradient(48, 40, 4, 48, 48, 48);
  bg.addColorStop(0, '#0d4b56'); bg.addColorStop(1, '#03252c');
  c.fillStyle = bg; c.fillRect(0, 0, 96, 96);
  const o = { ph: 0, flash: 0 };
  if (silhouette) {
    // Silhouette sombre : on dessine la créature à part puis on la teinte.
    const sv = document.createElement('canvas');
    sv.width = sv.height = 96;
    const s2 = sv.getContext('2d');
    if (ICON_FIT[kind]) {
      const [dx, dy, s] = ICON_FIT[kind];
      s2.translate(48 + dx, 48 + dy); s2.scale(s, s);
      SPR[kind](s2, 1.2, o);
    }
    s2.setTransform(1, 0, 0, 1, 0, 0);
    s2.globalCompositeOperation = 'source-in';
    s2.fillStyle = '#01151a';
    s2.fillRect(0, 0, 96, 96);
    c.drawImage(sv, 0, 0);
  } else if (ICON_FIT[kind]) {
    const [dx, dy, s] = ICON_FIT[kind];
    c.translate(48 + dx, 48 + dy); c.scale(s, s);
    SPR[kind](c, 1.2, o);
  } else if (kind === 'plancton') {
    [[48, 48, 2.6], [30, 36, 1.8], [64, 32, 2], [62, 62, 1.6], [34, 64, 2.2], [50, 24, 1.4], [74, 48, 1.3], [22, 50, 1.2]].forEach(([x, y, s], i) => {
      c.save(); c.translate(x, y); c.scale(s * 2, s * 2); SPR.plancton(c, i, { ph: i * 0.7, flash: 0.3 }); c.restore();
    });
  } else {
    drawSymbol(c, kind);
  }
  c.restore();
  return (iconCache[key] = cv.toDataURL());
}

function drawPearl(c, x, y, r, glint = 0) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, '#f4f0fb');
  g.addColorStop(0.75, '#cfeeed');
  g.addColorStop(1, '#8fcfcb');
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  additive(c, () => glow(c, x + r * 0.35, y + r * 0.45, r * 0.7, COL.aqua, 0.25 + glint * 0.3));
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.13, -0.7, 0, TAU); c.fill();
}

function drawSymbol(c, kind) {
  if (kind === 'pearl') {
    additive(c, () => glow(c, 48, 48, 44, COL.aqua, 0.5));
    drawPearl(c, 48, 48, 24);
  } else if (kind === 'crit') {
    additive(c, () => glow(c, 48, 48, 44, COL.coral, 0.55));
    const g = c.createLinearGradient(30, 20, 66, 76);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffb9ad'); g.addColorStop(1, '#ff6f5e');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(48, 16); c.lineTo(68, 44); c.lineTo(48, 80); c.lineTo(28, 44); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(28, 44); c.lineTo(68, 44); c.moveTo(48, 16); c.lineTo(42, 44); c.lineTo(48, 80); c.stroke();
  } else if (kind === 'combo') {
    additive(c, () => glow(c, 48, 48, 40, COL.coral, 0.35));
    c.lineCap = 'round';
    [30, 21, 12].forEach((r, i) => {
      c.strokeStyle = `rgba(255,${130 + i * 40},${110 + i * 30},0.95)`; c.lineWidth = 5;
      c.beginPath(); c.arc(48, 48, r, -Math.PI / 2, -Math.PI / 2 + TAU * (0.85 - i * 0.2)); c.stroke();
    });
  } else if (kind === 'gold') {
    additive(c, () => glow(c, 48, 48, 46, COL.gold, 0.6));
    const g = c.createRadialGradient(40, 38, 2, 48, 48, 28);
    g.addColorStop(0, 'rgba(255,250,220,0.9)'); g.addColorStop(0.7, 'rgba(255,205,100,0.35)'); g.addColorStop(1, 'rgba(255,190,80,0.8)');
    c.fillStyle = g; c.beginPath(); c.arc(48, 48, 26, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,225,150,0.95)'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(39, 37, 7, 4, -0.7, 0, TAU); c.fill();
  } else if (kind === 'global') {
    additive(c, () => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        c.save(); c.translate(48, 48); c.rotate(a);
        c.fillStyle = 'rgba(127,245,224,0.5)';
        c.beginPath(); c.moveTo(-3, 0); c.lineTo(0, -40); c.lineTo(3, 0); c.fill();
        c.restore();
      }
      glow(c, 48, 48, 30, COL.aqua, 0.9);
    });
    c.fillStyle = '#eafffb'; c.beginPath(); c.arc(48, 48, 9, 0, TAU); c.fill();
  } else if (kind === 'moon') {
    additive(c, () => glow(c, 48, 48, 40, COL.cream, 0.4));
    c.save();
    c.beginPath(); c.rect(0, 0, 96, 96); c.arc(60, 40, 21, 0, TAU); c.clip('evenodd');
    c.fillStyle = '#ffe9c6';
    c.beginPath(); c.arc(48, 48, 24, 0, TAU); c.fill();
    c.restore();
  }
}
