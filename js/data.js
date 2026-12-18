'use strict';
// Données du jeu et utilitaires partagés (scripts classiques : ces constantes sont globales).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Créatures (générateurs) ----------
// cap : nombre maximum d'individus dessinés dans la scène.
const CREATURES = [
  { id: 'plancton', name: 'Plancton', of: 'du plancton', cost: 15, lps: 0.1, cap: 70,
    desc: 'Une poussière vivante qui scintille au gré du courant.' },
  { id: 'meduse', name: 'Méduse', of: 'des méduses', cost: 100, lps: 1, cap: 12,
    desc: 'Chaque pulsation de son ombrelle libère un peu de lumière.' },
  { id: 'hippocampe', name: 'Hippocampe', of: 'des hippocampes', cost: 1100, lps: 8, cap: 9,
    desc: 'Il danse sur place et sème des étincelles dorées.' },
  { id: 'lanterne', name: 'Poisson-lanterne', of: 'des poissons-lanternes', cost: 12000, lps: 47, cap: 7,
    desc: 'Son leurre attire toute la lueur des profondeurs.' },
  { id: 'nautile', name: 'Nautile', of: 'des nautiles', cost: 130000, lps: 260, cap: 6,
    desc: 'Sa coquille en spirale concentre la lumière comme une lentille.' },
  { id: 'pieuvre', name: 'Pieuvre', of: 'des pieuvres', cost: 1.4e6, lps: 1400, cap: 5,
    desc: 'Huit bras pour cueillir huit fois plus de lueur.' },
  { id: 'manta', name: 'Raie manta', of: 'des raies mantas', cost: 2e7, lps: 7800, cap: 4,
    desc: 'Elle plane en silence et balaie les ténèbres.' },
  { id: 'baleine', name: 'Baleine', of: 'des baleines', cost: 3.3e8, lps: 44000, cap: 3,
    desc: 'Son chant fait vibrer l’abysse tout entier.' },
  { id: 'leviathan', name: 'Léviathan', of: 'des léviathans', cost: 5.1e9, lps: 260000, cap: 2,
    desc: 'Une légende qui ondule dans le noir depuis toujours.' },
];

// ---------- Améliorations ----------
// eff : [type, valeur, cible?]
const MILESTONES = [
  { n: 1, mult: 10, name: 'Éveil' },
  { n: 5, mult: 50, name: 'Chant' },
  { n: 25, mult: 500, name: 'Colonie' },
  { n: 50, mult: 5e4, name: 'Symbiose' },
  { n: 100, mult: 5e6, name: 'Essaim' },
  { n: 150, mult: 5e8, name: 'Apogée' },
  { n: 200, mult: 5e10, name: 'Légende' },
];

const UPGRADES = [
  // Clics
  { id: 'c1', name: 'Toucher délicat', desc: 'Les clics rapportent ×2.', cost: 100, icon: 'pearl',
    req: (s) => s.clicks >= 10, eff: ['click', 2] },
  { id: 'c2', name: 'Nacre polie', desc: 'Les clics rapportent ×2.', cost: 600, icon: 'pearl',
    req: (s) => s.clicks >= 60, eff: ['click', 2] },
  { id: 'c3', name: 'Paume d’écume', desc: 'Les clics rapportent ×2.', cost: 10000, icon: 'pearl',
    req: (s) => s.clicks >= 250, eff: ['click', 2] },
  { id: 'c4', name: 'Écho des profondeurs', desc: 'Chaque clic rapporte en plus 1 % de la production par seconde.', cost: 50000, icon: 'pearl',
    req: (s) => s.runTotal >= 1e4, eff: ['clickPct', 0.01] },
  { id: 'c5', name: 'Résonance', desc: 'Chaque clic rapporte en plus 1 % de la production par seconde.', cost: 5e6, icon: 'pearl',
    req: (s) => s.runTotal >= 1e6, eff: ['clickPct', 0.01] },
  { id: 'c6', name: 'Chant de sirène', desc: 'Chaque clic rapporte en plus 2 % de la production par seconde.', cost: 5e8, icon: 'pearl',
    req: (s) => s.runTotal >= 1e8, eff: ['clickPct', 0.02] },
  { id: 'c7', name: 'Cœur battant', desc: 'Chaque clic rapporte en plus 2 % de la production par seconde.', cost: 5e10, icon: 'pearl',
    req: (s) => s.runTotal >= 1e10, eff: ['clickPct', 0.02] },
  { id: 'c8', name: 'Marée intérieure', desc: 'Chaque clic rapporte en plus 3 % de la production par seconde.', cost: 5e12, icon: 'pearl',
    req: (s) => s.runTotal >= 1e12, eff: ['clickPct', 0.03] },
  // Critiques
  { id: 'k1', name: 'Éclat aiguisé', desc: '+5 % de chances de coup critique.', cost: 5000, icon: 'crit',
    req: (s) => s.clicks >= 120, eff: ['critChance', 0.05] },
  { id: 'k2', name: 'Fracture lumineuse', desc: 'Les coups critiques rapportent ×15 au lieu de ×10.', cost: 5e5, icon: 'crit',
    req: (s) => s.crits >= 25, eff: ['critMult', 5] },
  { id: 'k3', name: 'Prisme abyssal', desc: '+5 % de chances de coup critique.', cost: 5e7, icon: 'crit',
    req: (s) => s.crits >= 100, eff: ['critChance', 0.05] },
  { id: 'k4', name: 'Supernova marine', desc: 'Les coups critiques rapportent ×25 au lieu de ×15.', cost: 5e9, icon: 'crit',
    req: (s) => s.crits >= 300 && s.upgrades.includes('k2'), eff: ['critMult', 10] },
  // Combo
  { id: 'r1', name: 'Rythme', desc: 'Le combo peut monter jusqu’à 75 (clics ×2,5).', cost: 3000, icon: 'combo',
    req: (s) => s.maxCombo >= 30, eff: ['comboCap', 25] },
  { id: 'r2', name: 'Cadence', desc: 'Le combo retombe deux fois moins vite.', cost: 2e5, icon: 'combo',
    req: (s) => s.maxCombo >= 50, eff: ['comboHold', 1] },
  { id: 'r3', name: 'Transe', desc: 'Le combo peut monter jusqu’à 100 (clics ×3).', cost: 2e7, icon: 'combo',
    req: (s) => s.maxCombo >= 75 && s.upgrades.includes('r1'), eff: ['comboCap', 25] },
  // Bulles dorées
  { id: 'g1', name: 'Bulles chanceuses', desc: 'Les bulles dorées apparaissent deux fois plus souvent.', cost: 77777, icon: 'gold',
    req: (s) => s.goldens >= 3, eff: ['goldFreq', 2] },
  { id: 'g2', name: 'Bulles tenaces', desc: 'Les bulles dorées montent deux fois plus lentement.', cost: 7.7e6, icon: 'gold',
    req: (s) => s.goldens >= 7, eff: ['goldDur', 2] },
  { id: 'g3', name: 'Effervescence', desc: 'Les effets des bulles dorées durent deux fois plus longtemps.', cost: 7.7e8, icon: 'gold',
    req: (s) => s.goldens >= 15, eff: ['buffDur', 2] },
  // Production globale
  { id: 'w1', name: 'Courant chaud', desc: 'Toute la production ×1,5.', cost: 1e6, icon: 'global',
    req: (s) => s.runTotal >= 2e5, eff: ['global', 1.5] },
  { id: 'w2', name: 'Bioluminescence', desc: 'Toute la production ×2.', cost: 1e9, icon: 'global',
    req: (s) => s.runTotal >= 2e8, eff: ['global', 2] },
  { id: 'w3', name: 'Abysses éveillées', desc: 'Toute la production ×2.', cost: 1e12, icon: 'global',
    req: (s) => s.runTotal >= 2e11, eff: ['global', 2] },
  { id: 'w4', name: 'Lumière primordiale', desc: 'Toute la production ×3.', cost: 1e15, icon: 'global',
    req: (s) => s.runTotal >= 2e14, eff: ['global', 3] },
  // Hors ligne
  { id: 'o1', name: 'Marées nocturnes', desc: 'Vos créatures récoltent à 100 % au lieu de 50 % pendant votre absence.', cost: 1e7, icon: 'moon',
    req: (s) => s.runTotal >= 1e6, eff: ['offline', 0.5] },
];

// Paliers par créature : production ×2.
CREATURES.forEach((c) => {
  MILESTONES.forEach((m, i) => {
    UPGRADES.push({
      id: `${c.id}_${i}`, name: `${m.name} ${c.of}`,
      desc: `Production ${c.of} ×2.`,
      cost: c.cost * m.mult, icon: c.id,
      req: (s) => (s.owned[c.id] || 0) >= m.n, eff: ['crea', 2, c.id],
    });
  });
});

// ---------- Trophées (+1 % de production chacun) ----------
const totalOwned = (s) => CREATURES.reduce((a, c) => a + (s.owned[c.id] || 0), 0);
const ACHIEVEMENTS = [
  { id: 'clic1', name: 'Premier contact', desc: 'Toucher la perle pour la première fois.', test: (s) => s.clicks >= 1 },
  { id: 'clic100', name: 'Doigts agiles', desc: 'Toucher la perle 100 fois.', test: (s) => s.clicks >= 100 },
  { id: 'clic1k', name: 'Pianiste des abysses', desc: 'Toucher la perle 1 000 fois.', test: (s) => s.clicks >= 1000 },
  { id: 'clic10k', name: 'Infatigable', desc: 'Toucher la perle 10 000 fois.', test: (s) => s.clicks >= 10000 },
  { id: 'crit1', name: 'Éclat !', desc: 'Réussir un coup critique.', test: (s) => s.crits >= 1 },
  { id: 'crit100', name: 'Tailleur de lumière', desc: 'Réussir 100 coups critiques.', test: (s) => s.crits >= 100 },
  { id: 'combo50', name: 'En rythme', desc: 'Atteindre un combo de 50.', test: (s) => s.maxCombo >= 50 },
  { id: 'combo100', name: 'Transe abyssale', desc: 'Atteindre un combo de 100.', test: (s) => s.maxCombo >= 100 },
  { id: 'tot1k', name: 'Première lueur', desc: 'Récolter 1 000 lueurs au total.', test: (s) => s.allTotal >= 1e3 },
  { id: 'tot1m', name: 'Phare sous-marin', desc: 'Récolter 1 million de lueurs au total.', test: (s) => s.allTotal >= 1e6 },
  { id: 'tot1g', name: 'Aurore des fonds', desc: 'Récolter 1 milliard de lueurs au total.', test: (s) => s.allTotal >= 1e9 },
  { id: 'tot1t', name: 'Soleil noyé', desc: 'Récolter 1 billion de lueurs au total.', test: (s) => s.allTotal >= 1e12 },
  { id: 'tot1p', name: 'Constellation liquide', desc: 'Récolter 1 billiard de lueurs au total.', test: (s) => s.allTotal >= 1e15 },
  { id: 'lps10', name: 'Courant faible', desc: 'Produire 10 lueurs par seconde.', test: (s, d) => d.lps >= 10 },
  { id: 'lps1k', name: 'Courant vif', desc: 'Produire 1 000 lueurs par seconde.', test: (s, d) => d.lps >= 1e3 },
  { id: 'lps100k', name: 'Torrent', desc: 'Produire 100 000 lueurs par seconde.', test: (s, d) => d.lps >= 1e5 },
  { id: 'lps10m', name: 'Maelström', desc: 'Produire 10 millions de lueurs par seconde.', test: (s, d) => d.lps >= 1e7 },
  { id: 'lps1g', name: 'Raz-de-lumière', desc: 'Produire 1 milliard de lueurs par seconde.', test: (s, d) => d.lps >= 1e9 },
  { id: 'gold1', name: 'Bulle d’or', desc: 'Éclater une bulle dorée.', test: (s) => s.goldens >= 1 },
  { id: 'gold10', name: 'Chasseur de bulles', desc: 'Éclater 10 bulles dorées.', test: (s) => s.goldens >= 10 },
  { id: 'gold50', name: 'Collectionneur d’écume', desc: 'Éclater 50 bulles dorées.', test: (s) => s.goldens >= 50 },
  { id: 'meduse50', name: 'Banc de méduses', desc: 'Posséder 50 méduses.', test: (s) => (s.owned.meduse || 0) >= 50 },
  { id: 'plancton100', name: 'Nuée scintillante', desc: 'Posséder 100 planctons.', test: (s) => (s.owned.plancton || 0) >= 100 },
  { id: 'eco', name: 'Écosystème', desc: 'Posséder au moins une créature de chaque espèce.', test: (s) => CREATURES.every((c) => (s.owned[c.id] || 0) > 0) },
  { id: 'pop100', name: 'Grouillement', desc: 'Posséder 100 créatures en tout.', test: (s) => totalOwned(s) >= 100 },
  { id: 'pop500', name: 'Foule abyssale', desc: 'Posséder 500 créatures en tout.', test: (s) => totalOwned(s) >= 500 },
  { id: 'leviathan', name: 'Légende vivante', desc: 'Accueillir un léviathan.', test: (s) => (s.owned.leviathan || 0) >= 1 },
  { id: 'splash', name: 'Clapotis', desc: 'Toucher l’eau 50 fois, juste pour le plaisir.', test: (s) => s.splashes >= 50 },
  { id: 'hour', name: 'Plongée prolongée', desc: 'Jouer pendant une heure.', test: (s) => s.play >= 3600 },
  { id: 'tide1', name: 'Grande marée', desc: 'Déclencher une grande marée.', test: (s) => s.prestiges >= 1 },
  { id: 'tide5', name: 'Marées éternelles', desc: 'Déclencher 5 grandes marées.', test: (s) => s.prestiges >= 5 },
  { id: 'perles100', name: 'Collier de perles', desc: 'Posséder 100 perles de nacre.', test: (s) => s.perles >= 100 },
];

const BUFFS = {
  frenzy: { name: 'Frénésie', what: 'production' },
  surge: { name: 'Déferlante', what: 'clics' },
};

// ---------- Mise en forme des nombres (français) ----------
const SUFFIXES = ['', 'k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td', 'Qa', 'Qad', 'Qi', 'Qid', 'Sx', 'Sxd', 'Sp', 'Spd', 'Oc', 'Ocd', 'No', 'Nod', 'Dc', 'Dcd'];
const NBSP = '\u00A0';
const intFmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

function fmt(n, dec = 0) {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '−' + fmt(-n, dec);
  if (n < 1000 && dec > 0) {
    const p = 10 ** dec;
    const v = Math.floor(n * p + 1e-7) / p;
    return v.toFixed(dec).replace(/\.?0+$/, '').replace('.', ',');
  }
  if (n < 1e6) return intFmt.format(Math.floor(n + 1e-7));
  const e = Math.floor(Math.log10(n) / 3);
  if (e < SUFFIXES.length) {
    let v = n / 1000 ** e;
    const d = v < 10 ? 2 : v < 100 ? 1 : 0;
    v = Math.floor(v * 10 ** d + 1e-7) / 10 ** d;
    return v.toFixed(d).replace('.', ',') + NBSP + SUFFIXES[e];
  }
  const ex = Math.floor(Math.log10(n));
  return (Math.floor((n / 10 ** ex) * 100) / 100).toFixed(2).replace('.', ',') + 'e' + ex;
}

const fmtRate = (n) => (n < 100 ? fmt(n, 1) : fmt(n));

function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}${NBSP}h${NBSP}${String(m).padStart(2, '0')}${NBSP}min`;
  if (m > 0) return `${m}${NBSP}min${NBSP}${String(s).padStart(2, '0')}${NBSP}s`;
  return `${s}${NBSP}s`;
}
