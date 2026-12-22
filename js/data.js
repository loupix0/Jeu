'use strict';
// Mine de rien — données et règles du jeu (scripts classiques : ces constantes sont globales).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Pioches ----------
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
  gourde: { name: 'Gourde', hp: 2, val: 0, depth: 0, w: 1, size: 0.62, col: ['#4f8fb8', '#2f6185', '#8cc6e6'], stamina: true },
  quartz: { name: 'Quartz', hp: 12, val: 17, depth: 1, w: 6, size: 0.95, col: ['#e7a6c4', '#b9739a', '#ffd9ea'], crystal: true },
  petard: { name: 'Pierre-pétard', hp: 4, val: 6, depth: 1, w: 2.2, size: 0.78, col: ['#d1513f', '#8f2e22', '#ff9a7a'], explode: true },
  filon: { name: 'Filon d’or', hp: 22, val: 34, depth: 2, w: 3, size: 1.0, col: ['#7d7466', '#5c5448', '#9b9284'], gold: true, rich: true },
  geode: { name: 'Géode', hp: 36, val: 80, depth: 2, w: 2.2, size: 1.05, col: ['#7c6f8f', '#574b68', '#a596b8'], geode: true, rich: true },
  basalte: { name: 'Basalte', hp: 60, val: 160, depth: 3, w: 3, size: 1.12, col: ['#45484f', '#2c2e33', '#6a6e77'], armor: 0.3 },
  amethyste: { name: 'Améthyste', hp: 120, val: 340, depth: 4, w: 3, size: 1.1, col: ['#9d6fd6', '#6b45a3', '#d6bcff'], crystal: true },
  magma: { name: 'Cœur de magma', hp: 260, val: 850, depth: 5, w: 2.4, size: 1.18, col: ['#3b2622', '#22130f', '#5e3a31'], magma: true },
};
const DEPTHS = ['Galerie de surface', 'Veine de quartz', 'Grotte dorée', 'Roche noire', 'Caverne d’améthyste', 'Fournaise'];
const depthHp = (d) => 1.9 ** d;
const depthVal = (d) => 2.35 ** d;

function rockWeights(depth, V) {
  const out = [];
  for (const [id, r] of Object.entries(ROCKS)) {
    if (r.depth > depth) continue;
    let w = r.w;
    if (r.stamina) w = V ? V.gourdeW : w;
    else if (depth - r.depth >= 2) w *= 0.25;
    if (r.rich && V) w *= V.richW;
    out.push([id, w]);
  }
  return out;
}

// ---------- Atelier (améliorations perdues à la faillite) ----------
const UPGRADES = [
  { id: 'affutage', name: 'Affûtage', desc: (l) => `Dégâts +20 % par niveau (actuellement +${l * 20} %).`, base: 40, g: 1.9, max: 25 },
  { id: 'endurance', name: 'Endurance', desc: (l) => `+2 coups de pioche par journée (actuellement +${l * 2}).`, base: 25, g: 2.3, max: 5 },
  { id: 'lampe', name: 'Lampe frontale', desc: (l) => `Points faibles plus gros : +12 % par niveau (actuellement +${l * 12} %).`, base: 60, g: 2.1, max: 8 },
  { id: 'tri', name: 'Tri des pépites', desc: (l) => `Les roches rapportent +15 % par niveau (actuellement +${l * 15} %).`, base: 80, g: 1.9, max: 25 },
  { id: 'galerie', name: 'Galerie élargie', desc: (l) => `+1 roche à l’écran (actuellement ${6 + l}).`, base: 90, g: 2.2, max: 6 },
  { id: 'poignet', name: 'Poignet souple', desc: (l) => `Quand vous maintenez le clic, la pioche frappe 15 % plus vite par niveau (actuellement +${l * 15} %).`, base: 70, g: 1.9, max: 6 },
  { id: 'precis', name: 'Coup précis', desc: (l) => `Un coup sur le point faible fait ×${4 + l} au lieu de ×${3 + l}.`, base: 250, g: 2.6, max: 6 },
  { id: 'rythme', name: 'Rythme', desc: (l) => `Le combo monte jusqu’à ${25 + (l + 1) * 15} coups (gain ×${(1 + (25 + (l + 1) * 15) * 0.02).toFixed(1).replace('.', ',')}).`, base: 300, g: 2.6, max: 5 },
  { id: 'thermos', name: 'Thermos', desc: (l) => `Plus de gourdes, qui rendent ${4 + l} coups au lieu de ${3 + l}.`, base: 200, g: 2.4, max: 3 },
];
const DEPTH_COST = [0, 250, 3000, 40000, 6e5, 9e6];
const upCost = (u, l) => Math.round(u.base * u.g ** l);

// ---------- Arbre de compétences (permanent, payé en points de souvenir) ----------
// Après chaque faillite, trois compétences disponibles sont tirées au hasard : on en choisit une à améliorer.
// col / row : position dans la branche (2 colonnes, 4 rangées). req : compétences à débloquer avant.
const BRANCHES = [
  { id: 'force', name: 'Force', col: '#c8643c' },
  { id: 'souffle', name: 'Souffle', col: '#4f8fb8' },
  { id: 'fortune', name: 'Fortune', col: '#d9a52c' },
  { id: 'terrier', name: 'Terrier', col: '#557a3f' },
  { id: 'explo', name: 'Exploration', col: '#7c5ca8' },
  { id: 'pouvoir', name: 'Pouvoirs', col: '#2e8f86' },
];
const pc = (x) => `${String(Math.round(x * 10) / 10).replace('.', ',')}${NBSP}%`;
// about : ce que fait la compétence. fx(l) : son effet au niveau l (l ≥ 1).
const SKILLS = [
  // Force
  { id: 'f1', br: 'force', col: 0.5, row: 0, req: [], name: 'Bras de taupe', max: 10, base: 3, g: 1.55, about: 'Tous vos coups font plus de dégâts.', fx: (l) => `dégâts +${pc(l * 10)}` },
  { id: 'f2', br: 'force', col: 0, row: 1, req: ['f1'], name: 'Œil de lynx', max: 4, base: 6, g: 1.9, about: 'Les points faibles font encore plus mal.', fx: (l) => `multiplicateur des points faibles +${String(l * 0.5).replace('.', ',')}` },
  { id: 'f3', br: 'force', col: 1, row: 1, req: ['f1'], name: 'Coup d’ouverture', max: 4, base: 6, g: 1.9, about: 'Le premier coup sur chaque roche est renforcé.', fx: (l) => `premier coup +${pc(l * 50)}` },
  { id: 'f4', br: 'force', col: 0, row: 2, req: ['f2'], name: 'Onde de choc', max: 4, base: 12, g: 2, about: 'Une roche qui éclate abîme ses voisines.', fx: (l) => `${pc(l * 50)} de vos dégâts aux voisines` },
  { id: 'f5', br: 'force', col: 1, row: 2, req: ['f3'], name: 'Fureur', max: 4, base: 12, g: 2, about: 'À partir de 15 de combo, vous frappez plus fort.', fx: (l) => `dégâts +${pc(l * 15)} dès 15 de combo` },
  { id: 'f6', br: 'force', col: 0.5, row: 3, req: ['f4', 'f5'], name: 'Coup de maître', max: 5, base: 30, g: 2.1, about: 'Un coup peut fendre une roche d’un seul coup.', fx: (l) => `${pc(l * 2)} de chances par coup` },
  // Souffle
  { id: 's1', br: 'souffle', col: 0.5, row: 0, req: [], name: 'Fer à cheval', max: 5, base: 3, g: 1.8, about: 'Plus de coups de pioche chaque journée.', fx: (l) => `+${l * 2} coups par journée` },
  { id: 's2', br: 'souffle', col: 0, row: 1, req: ['s1'], name: 'Second souffle', max: 5, base: 6, g: 1.9, about: 'Un coup qui touche peut ne rien coûter.', fx: (l) => `${pc(l * 4)} de coups gratuits` },
  { id: 's3', br: 'souffle', col: 1, row: 1, req: ['s1'], name: 'Gourde de famille', max: 3, base: 6, g: 2, about: 'Les gourdes sont plus fréquentes et rendent plus de coups.', fx: (l) => `+${l} coup${l > 1 ? 's' : ''} par gourde` },
  { id: 's5', br: 'souffle', col: 0, row: 2, req: ['s2'], name: 'Dernier effort', max: 4, base: 10, g: 1.9, about: 'Les 5 derniers coups de la journée sont renforcés.', fx: (l) => `5 derniers coups +${pc(l * 50)}` },
  { id: 's4', br: 'souffle', col: 1, row: 2, req: ['s3'], name: 'Poignet d’acier', max: 4, base: 10, g: 1.9, about: 'En maintenant le clic, la pioche frappe plus vite : les journées passent plus vite.', fx: (l) => `vitesse +${pc(l * 12)}` },
  { id: 's6', br: 'souffle', col: 0.5, row: 3, req: ['s4', 's5'], name: 'Rythme de croisière', max: 1, base: 40, g: 1, about: 'Un coup dans le vide ne remet plus le combo à zéro.', fx: () => 'un raté divise le combo par deux' },
  // Fortune
  { id: 'o1', br: 'fortune', col: 0.5, row: 0, req: [], name: 'Pièce porte-bonheur', max: 10, base: 3, g: 1.55, about: 'Les roches rapportent plus.', fx: (l) => `gains +${pc(l * 10)}` },
  { id: 'o2', br: 'fortune', col: 0, row: 1, req: ['o1'], name: 'Chasseur de pépites', max: 4, base: 6, g: 1.9, about: 'Les pépites filantes passent plus souvent et valent plus.', fx: (l) => `pépites +${pc(l * 50)} de valeur, +${pc(l * 25)} de passages` },
  { id: 'o3', br: 'fortune', col: 1, row: 1, req: ['o1'], name: 'Œil du prospecteur', max: 4, base: 6, g: 1.9, about: 'Filons d’or et géodes apparaissent plus souvent.', fx: (l) => `filons et géodes +${pc(l * 30)}` },
  { id: 'o4', br: 'fortune', col: 0, row: 2, req: ['o2'], name: 'Bas de laine', max: 5, base: 10, g: 1.9, about: 'Chaque matin, l’argent en poche rapporte des intérêts.', fx: (l) => `${pc(l * 2)} d’intérêts par jour` },
  { id: 'o5', br: 'fortune', col: 1, row: 2, req: ['o3'], name: 'Héritage', max: 6, base: 8, g: 1.9, about: 'Chaque nouvelle vie commence avec des pièces.', fx: (l) => `${fmt(40 * 2.5 ** (l - 1))} pièces au départ` },
  { id: 'o6', br: 'fortune', col: 0.5, row: 3, req: ['o4', 'o5'], name: 'Filon légendaire', max: 5, base: 30, g: 2.1, about: 'Certaines roches sont en or massif et valent 10 fois plus.', fx: (l) => `${pc(l)} de roches en or massif` },
  // Terrier
  { id: 't1', br: 'terrier', col: 0.5, row: 0, req: [], name: 'Carnet de rendez-vous', max: 2, base: 5, g: 2.6, about: 'Les factures laissent plus de temps avant l’échéance.', fx: (l) => `+${l} jour${l > 1 ? 's' : ''} de délai` },
  { id: 't2', br: 'terrier', col: 0, row: 1, req: ['t1'], name: 'Tante Hermine', max: 2, base: 8, g: 2.5, about: 'Tante Hermine peut vous dépanner plus souvent.', fx: (l) => `${1 + l} prêts par vie` },
  { id: 't3', br: 'terrier', col: 1, row: 1, req: ['t1'], name: 'Bon payeur', max: 3, base: 6, g: 2, about: 'La réputation (factures payées en avance) rapporte plus.', fx: (l) => `${3 + l}${NBSP}% par point, jusqu’à +${60 + l * 20}${NBSP}%` },
  { id: 't5', br: 'terrier', col: 0, row: 2, req: ['t2'], name: 'Taux d’ami', max: 3, base: 10, g: 1.9, about: 'Tante Hermine demande moins à rembourser.', fx: (l) => `remboursement de ${150 - l * 15}${NBSP}%` },
  { id: 't4', br: 'terrier', col: 1, row: 2, req: ['t3'], name: 'Négociateur', max: 5, base: 10, g: 1.9, about: 'Toutes les factures coûtent moins cher.', fx: (l) => `factures −${pc(l * 4)}` },
  { id: 't6', br: 'terrier', col: 0.5, row: 3, req: ['t4', 't5'], name: 'Propriétaire avisé', max: 3, base: 30, g: 2.2, about: 'Le rachat du terrier coûte moins cher.', fx: (l) => `rachat −${pc(l * 10)}` },
  // Exploration
  { id: 'e1', br: 'explo', col: 0.5, row: 0, req: [], name: 'Lampe de mineur', max: 6, base: 3, g: 1.7, about: 'Les points faibles sont plus gros.', fx: (l) => `points faibles +${pc(l * 8)}` },
  { id: 'e2', br: 'explo', col: 0, row: 1, req: ['e1'], name: 'Plans du forgeron', max: 4, base: 6, g: 1.9, about: 'Les pioches coûtent moins cher.', fx: (l) => `pioches −${pc(l * 15)}` },
  { id: 'e3', br: 'explo', col: 1, row: 1, req: ['e1'], name: 'Carte de la mine', max: 4, base: 6, g: 1.9, about: 'Creuser plus bas coûte moins cher.', fx: (l) => `profondeur −${pc(l * 15)}` },
  { id: 'e5', br: 'explo', col: 0, row: 2, req: ['e2'], name: 'Pioche de famille', max: 2, base: 14, g: 2.5, about: 'Chaque vie commence avec une meilleure pioche.', fx: (l) => `départ avec la ${PICKS[l].name.toLowerCase()}` },
  { id: 'e4', br: 'explo', col: 1, row: 2, req: ['e3'], name: 'Vieille boussole', max: 2, base: 14, g: 2.5, about: 'Chaque vie commence plus profond.', fx: (l) => `départ : ${DEPTHS[l].toLowerCase()}` },
  { id: 'e6', br: 'explo', col: 0.5, row: 3, req: ['e4', 'e5'], name: 'Galerie secrète', max: 2, base: 30, g: 2.4, about: 'Plus de roches à l’écran.', fx: (l) => `+${l} roche${l > 1 ? 's' : ''} à l’écran` },
  // Pouvoirs (la dynamite est disponible dès le départ ; l'éclair, le séisme et la frénésie se débloquent ici)
  { id: 'p1', br: 'pouvoir', col: 0.5, row: 0, req: [], name: 'Artificier', max: 3, base: 4, g: 2.2, about: 'Plus de dynamite chaque journée, et des explosions plus grosses.', fx: (l) => `${1 + l} dynamites par jour, dégâts ×${8 + 4 * l}` },
  { id: 'p2', br: 'pouvoir', col: 0, row: 1, req: ['p1'], name: 'Pioche explosive', max: 5, base: 6, g: 1.9, about: 'Un coup peut déclencher une petite explosion qui abîme les roches autour.', fx: (l) => `${pc(l * 4)} de coups explosifs` },
  { id: 'p3', br: 'pouvoir', col: 1, row: 1, req: ['p1'], name: 'Bâton de foudre', max: 3, base: 6, g: 2.2, about: 'Pouvoir à activer : un éclair frappe une roche puis rebondit sur les autres.', fx: (l) => `${l} éclair${l > 1 ? 's' : ''} par jour, ${2 + l} rebonds` },
  { id: 'p4', br: 'pouvoir', col: 0, row: 2, req: ['p2'], name: 'Séisme', max: 3, base: 10, g: 2.2, about: 'Pouvoir à activer : la mine tremble et toutes les roches sont touchées.', fx: (l) => `${l} séisme${l > 1 ? 's' : ''} par jour, dégâts ×${3 + l}` },
  { id: 'p5', br: 'pouvoir', col: 1, row: 2, req: ['p3'], name: 'Pioche foudroyante', max: 5, base: 10, g: 1.9, about: 'Un coup peut lancer un arc électrique vers les deux roches les plus proches.', fx: (l) => `${pc(l * 5)} de coups foudroyants` },
  { id: 'p6', br: 'pouvoir', col: 0.5, row: 3, req: ['p4', 'p5'], name: 'Frénésie', max: 3, base: 25, g: 2.2, about: 'Pouvoir à activer : pendant quelques secondes, la pioche frappe plus vite et les coups ne coûtent rien.', fx: (l) => `1 frénésie par jour, ${3 + l} secondes` },
];
const SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
const skillCost = (s, l) => Math.round(s.base * s.g ** l);

// ---------- Factures ----------
const BILL_NAMES = ['Loyer', 'Électricité', 'Eau', 'Internet', 'Assurance', 'Facture de lampe', 'Taxe d’habitation', 'Mutuelle',
  'Réparation du toit', 'Dentiste', 'Abonnement au journal', 'Impôts', 'Chauffage', 'Plombier', 'Vétérinaire du ver de terre'];
const BILL_EVERY = 2;      // une facture arrive tous les 2 jours
const BILL_DELAY = 4;      // jours avant l’échéance
const FINAL_BILL = 15;     // la 16e facture est le rachat du terrier
const BILL_GROWTH = 2.2;
const SEASON_MULT = 6;     // après chaque victoire, factures ×6
const roundNice = (a) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(a)) - 1); return Math.round(a / p) * p; };
const billAmount = (k) => roundNice(20 * BILL_GROWTH ** k) * (k === FINAL_BILL ? 2 : 1);
const billName = (k) => (k === FINAL_BILL ? 'Rachat du terrier' : BILL_NAMES[k % BILL_NAMES.length]);

const souvenirsFor = (paid) => Math.floor(4 * (paid / 10) ** 0.4);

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
  const L = (id) => S.up[id] || 0, K = (id) => S.skills[id] || 0;
  const repPer = 0.03 + 0.01 * K('t3'), repCap = 0.6 + 0.2 * K('t3');
  const rep = Math.min(repCap, repPer * S.rep);
  return {
    dmg: PICKS[S.pick].dmg * (1 + 0.2 * L('affutage')) * (1 + 0.1 * K('f1')),
    stamina: 20 + 2 * L('endurance') + 2 * K('s1'),
    weak: Math.min(0.6, 0.24 * (1 + 0.12 * L('lampe')) * (1 + 0.08 * K('e1'))),
    crit: 3 + L('precis') + 0.5 * K('f2'),
    rep,
    money: (1 + 0.15 * L('tri')) * (1 + 0.1 * K('o1')) * (1 + rep),
    slots: 6 + L('galerie') + K('e6'),
    rate: 3.8 * (1 + 0.15 * L('poignet')) * (1 + 0.12 * K('s4')),
    comboCap: 25 + 15 * L('rythme'),
    gourdeW: 1 + 0.3 * (L('thermos') + K('s3')),
    gourdeGive: 3 + L('thermos') + K('s3'),
    opener: 0.5 * K('f3'),
    shock: 0.5 * K('f4'),
    fury: 0.15 * K('f5'),
    master: 0.02 * K('f6'),
    free: 0.04 * K('s2'),
    last: 0.5 * K('s5'),
    cruise: K('s6') > 0,
    nugVal: 1 + 0.5 * K('o2'),
    nugFreq: 1 + 0.25 * K('o2'),
    richW: 1 + 0.3 * K('o3'),
    interest: 0.02 * K('o4'),
    legend: 0.01 * K('o6'),
    delay: BILL_DELAY + K('t1'),
    loans: 1 + K('t2'),
    loanRate: 1.5 - 0.15 * K('t5'),
    billMult: 1 - 0.04 * K('t4'),
    finalMult: 1 - 0.1 * K('t6'),
    pickMult: 1 - 0.15 * K('e2'),
    depthMult: 1 - 0.15 * K('e3'),
    startPick: K('e5'),
    startDepth: K('e4'),
    startMoney: K('o5') ? 40 * 2.5 ** (K('o5') - 1) : 0,
    // pouvoirs : charges par journée et effets
    dynN: 1 + K('p1'),
    dynDmg: 8 + 4 * K('p1'),
    dynR: 1 + 0.15 * K('p1'),
    boomProc: 0.04 * K('p2'),
    zapN: K('p3'),
    zapChain: 2 + K('p3'),
    quakeN: K('p4'),
    quakeDmg: 3 + K('p4'),
    zapProc: 0.05 * K('p5'),
    rageN: K('p6') ? 1 : 0,
    rageDur: 3 + K('p6'),
  };
}
