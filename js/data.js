'use strict';
// Mine de rien — données et règles du jeu (scripts classiques : ces constantes sont globales).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Pioches (collection) ----------
const PICKS = [
  { name: 'Pioche en bois', dmg: 1, cost: 0, head: '#b08b5a', edge: '#d8b98a' },
  { name: 'Pioche en fer', dmg: 2.5, cost: 150, head: '#8f9aa3', edge: '#dfe7ec' },
  { name: 'Pioche en acier', dmg: 6, cost: 2500, head: '#5f7d93', edge: '#cfe6f5' },
  { name: 'Pioche de cristal', dmg: 15, cost: 40000, head: '#5fd6d0', edge: '#e6fffd' },
  { name: 'Pioche en météorite', dmg: 38, cost: 600000, head: '#6a4c7c', edge: '#ffb36b' },
  { name: 'Pioche d’étoile', dmg: 95, cost: 9e6, head: '#f2c94c', edge: '#fffbe6' },
];

// ---------- Roches ----------
// hp et val sont multipliés selon la profondeur. depth : profondeur minimale. w : fréquence.
const ROCKS = {
  caillou: { name: 'Caillou', hp: 3, val: 3, depth: 0, w: 10, size: 0.8, col: ['#8a8378', '#6d665c', '#a59e92'] },
  gres: { name: 'Grès', hp: 6, val: 7, depth: 0, w: 7, size: 0.92, col: ['#c08a5a', '#99683f', '#dcae80'] },
  gourde: { name: 'Gourde', hp: 2, val: 0, depth: 0, w: 1.1, size: 0.62, col: ['#4f8fb8', '#2f6185', '#8cc6e6'], stamina: true },
  quartz: { name: 'Quartz', hp: 12, val: 17, depth: 1, w: 6, size: 0.95, col: ['#e7a6c4', '#b9739a', '#ffd9ea'], crystal: true },
  petard: { name: 'Pierre-pétard', hp: 4, val: 6, depth: 1, w: 2.2, size: 0.78, col: ['#d1513f', '#8f2e22', '#ff9a7a'], explode: true },
  filon: { name: 'Filon d’or', hp: 22, val: 34, depth: 2, w: 3, size: 1.0, col: ['#7d7466', '#5c5448', '#9b9284'], gold: true },
  geode: { name: 'Géode', hp: 36, val: 80, depth: 2, w: 2.2, size: 1.05, col: ['#7c6f8f', '#574b68', '#a596b8'], geode: true },
  basalte: { name: 'Basalte', hp: 60, val: 160, depth: 3, w: 3, size: 1.12, col: ['#45484f', '#2c2e33', '#6a6e77'], armor: 0.3 },
  amethyste: { name: 'Améthyste', hp: 120, val: 340, depth: 4, w: 3, size: 1.1, col: ['#9d6fd6', '#6b45a3', '#d6bcff'], crystal: true },
  magma: { name: 'Cœur de magma', hp: 260, val: 850, depth: 5, w: 2.4, size: 1.18, col: ['#3b2622', '#22130f', '#5e3a31'], magma: true },
};
const DEPTHS = ['Galerie de surface', 'Veine de quartz', 'Grotte dorée', 'Roche noire', 'Caverne d’améthyste', 'Fournaise'];
const depthHp = (d) => 1.9 ** d;
const depthVal = (d) => 2.35 ** d;

function rockWeights(depth) {
  const out = [];
  for (const [id, r] of Object.entries(ROCKS)) {
    if (r.depth > depth) continue;
    let w = r.w;
    if (!r.stamina && depth - r.depth >= 2) w *= 0.25;
    out.push([id, w]);
  }
  return out;
}

// ---------- Atelier (améliorations, perdues à la faillite) ----------
const UPGRADES = [
  { id: 'affutage', name: 'Affûtage', desc: (l) => `Dégâts +20 % par niveau (actuellement +${l * 20} %).`, base: 40, g: 1.9, max: 25 },
  { id: 'endurance', name: 'Endurance', desc: (l) => `+5 coups de pioche par journée (actuellement +${l * 5}).`, base: 30, g: 1.75, max: 30 },
  { id: 'lampe', name: 'Lampe frontale', desc: (l) => `Points faibles plus gros : +12 % par niveau (actuellement +${l * 12} %).`, base: 60, g: 2.1, max: 8 },
  { id: 'tri', name: 'Tri des pépites', desc: (l) => `Les roches rapportent +15 % par niveau (actuellement +${l * 15} %).`, base: 80, g: 1.9, max: 25 },
  { id: 'galerie', name: 'Galerie élargie', desc: (l) => `+1 roche à l’écran (actuellement ${6 + l}).`, base: 90, g: 2.2, max: 8 },
  { id: 'poignet', name: 'Poignet souple', desc: (l) => `Quand vous maintenez le clic, la pioche frappe 15 % plus vite par niveau (actuellement +${l * 15} %).`, base: 70, g: 1.9, max: 10 },
  { id: 'precis', name: 'Coup précis', desc: (l) => `Un coup sur le point faible fait ×${4 + l} au lieu de ×${3 + l}.`, base: 250, g: 2.6, max: 6 },
  { id: 'rythme', name: 'Rythme', desc: (l) => `Le combo monte jusqu’à ${25 + (l + 1) * 15} coups (gain ×${(1 + (25 + (l + 1) * 15) * 0.02).toFixed(1).replace('.', ',')}).`, base: 300, g: 2.6, max: 5 },
  { id: 'thermos', name: 'Thermos', desc: (l) => `Plus de gourdes, qui rendent ${6 + (l + 1) * 2} coups au lieu de ${6 + l * 2}.`, base: 200, g: 2.3, max: 5 },
];
const DEPTH_COST = [0, 400, 6000, 90000, 1.4e6, 2e7];
const upCost = (u, l) => Math.round(u.base * u.g ** l);

// ---------- Porte-bonheur (permanents, achetés avec des souvenirs) ----------
const CHARMS = [
  { id: 'fer', name: 'Fer à cheval', desc: (l) => `+5 coups de pioche par journée (actuellement +${l * 5}).`, base: 3, g: 1.6, max: 20 },
  { id: 'gants', name: 'Gants fétiches', desc: (l) => `Dégâts +15 % (actuellement +${l * 15} %).`, base: 4, g: 1.6, max: 20 },
  { id: 'piece', name: 'Pièce porte-bonheur', desc: (l) => `Les roches rapportent +12 % (actuellement +${l * 12} %).`, base: 4, g: 1.6, max: 20 },
  { id: 'trefle', name: 'Trèfle à quatre feuilles', desc: (l) => `Points faibles +8 % plus gros (actuellement +${l * 8} %).`, base: 5, g: 1.8, max: 8 },
  { id: 'heritage', name: 'Héritage', desc: (l) => `Chaque nouvelle vie commence avec ${fmt(40 * 2.5 ** l)} pièces en poche.`, base: 6, g: 1.9, max: 10 },
  { id: 'carnet', name: 'Carnet de rendez-vous', desc: (l) => `Les factures laissent ${l + 1} jour${l ? 's' : ''} de plus avant l’échéance.`, base: 10, g: 2.6, max: 3 },
  { id: 'hermine', name: 'Tante Hermine', desc: (l) => `Un prêt de secours de plus par vie (${2 + l} au lieu de ${1 + l}).`, base: 12, g: 3, max: 2 },
  { id: 'forge', name: 'Plans du forgeron', desc: (l) => `L’atelier pourra forger la ${PICKS[Math.min(PICKS.length - 1, l + 2)].name.toLowerCase()}.`, base: 3, g: 2.4, max: PICKS.length - 2 },
  { id: 'carte', name: 'Carte de la mine', desc: (l) => `Vous pourrez creuser jusqu’à : ${DEPTHS[Math.min(DEPTHS.length - 1, l + 1)].toLowerCase()}.`, base: 4, g: 2.3, max: DEPTHS.length - 1 },
];

// ---------- Factures ----------
const BILL_NAMES = ['Loyer', 'Électricité', 'Eau', 'Internet', 'Assurance', 'Facture de lampe', 'Taxe d’habitation', 'Mutuelle',
  'Réparation du toit', 'Dentiste', 'Abonnement au journal', 'Impôts', 'Chauffage', 'Plombier', 'Vétérinaire du ver de terre'];
const BILL_EVERY = 2;      // une facture arrive tous les 2 jours
const BILL_DELAY = 4;      // jours avant l’échéance
const FINAL_BILL = 15;     // la 16e facture est le rachat du terrier
const BILL_GROWTH = 2.2;
const billAmount = (k) => {
  const a = 20 * BILL_GROWTH ** k;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(a)) - 1);
  return Math.round(a / p) * p * (k === FINAL_BILL ? 2 : 1);
};
const billName = (k) => (k === FINAL_BILL ? 'Rachat du terrier' : BILL_NAMES[k % BILL_NAMES.length]);

const souvenirsFor = (paid) => Math.floor((paid / 15) ** 0.62);

// ---------- Mise en forme ----------
const SUFFIXES = ['', 'k', 'M', 'Md', 'Bn', 'Bd'];
const NBSP = '\u00A0';
const intFmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '−' + fmt(-n);
  if (n < 1e6) return intFmt.format(Math.floor(n + 1e-7));
  const e = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(n) / 3));
  let v = n / 1000 ** e;
  const d = v < 10 ? 2 : v < 100 ? 1 : 0;
  v = Math.floor(v * 10 ** d + 1e-7) / 10 ** d;
  return v.toFixed(d).replace('.', ',') + NBSP + SUFFIXES[e];
}
const plural = (n, one, many) => `${fmt(n)}${NBSP}${n >= 2 ? many : one}`;

// Valeurs dérivées d'une partie (aussi utilisées par la simulation d'équilibrage).
function derive(S) {
  const L = (id) => S.up[id] || 0, C = (id) => S.charms[id] || 0;
  const pick = PICKS[S.pick];
  return {
    dmg: pick.dmg * (1 + 0.2 * L('affutage')) * (1 + 0.15 * C('gants')),
    stamina: 24 + 5 * L('endurance') + 5 * C('fer'),
    weak: Math.min(0.6, 0.24 * (1 + 0.12 * L('lampe')) * (1 + 0.08 * C('trefle'))),
    crit: 3 + L('precis'),
    money: (1 + 0.15 * L('tri')) * (1 + 0.12 * C('piece')) * (1 + Math.min(0.6, 0.03 * S.rep)),
    slots: 6 + L('galerie'),
    rate: 3.2 * (1 + 0.15 * L('poignet')),
    comboCap: 25 + 15 * L('rythme'),
    gourdeW: 1.1 + 0.6 * L('thermos'),
    gourdeGive: 6 + 2 * L('thermos'),
    delay: BILL_DELAY + C('carnet'),
    loans: 1 + C('hermine'),
    maxPick: 1 + C('forge'),
    maxDepth: C('carte'),
  };
}
