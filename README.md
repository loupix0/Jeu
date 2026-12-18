# Lueurs des abysses

Un jeu incrémental (clicker / idle) en 2D, dans les profondeurs de l’océan.
Touchez la perle lumineuse pour récolter des **lueurs**, puis peuplez l’abysse de
créatures bioluminescentes qui produisent pour vous.

Aucune dépendance, aucun outil de build : du HTML, du CSS et du JavaScript,
dessinés sur un `<canvas>` et sonorisés avec la Web Audio API.

## Jouer

Ouvrez `index.html` dans un navigateur, ou servez le dossier :

```bash
python3 -m http.server 8000
```

puis rendez-vous sur <http://localhost:8000>.

## Ce qui rend le jeu satisfaisant

- La perle s’écrase et rebondit comme un ressort à chaque toucher, avec ondes, étincelles et bulles.
- Des éclats de lumière volent de la perle jusqu’au compteur, qui pulse à leur arrivée ; le compteur défile au lieu de sauter.
- **Combo** : cliquer en rythme remplit un anneau autour de la perle (jusqu’à ×3) et fait monter la note du « ploc » sur une gamme pentatonique.
- **Coups critiques** (×10, puis ×15 et ×25) avec secousse de l’écran.
- Chaque créature achetée apparaît dans la scène, nage, pulse et envoie sa lumière à la perle : le récif se remplit à mesure que vous progressez.
- **Bulles dorées** à attraper : trésor, *Frénésie* (production ×7) ou *Déferlante* (clics ×77).
- Toucher l’eau ailleurs fait des ronds et des bulles, juste pour le plaisir.

## Contenu

| | |
|---|---|
| Créatures | 9 espèces : plancton, méduse, hippocampe, poisson-lanterne, nautile, pieuvre, raie manta, baleine, léviathan |
| Améliorations | 86 : clics, critiques, combo, bulles dorées, production globale, hors ligne, et 7 paliers par créature |
| Trophées | 32, chacun ajoute +1 % à toute la production |
| Prestige | **La grande marée** : tout recommencer contre des perles de nacre (+10 % de production et de clics chacune) |

La partie s’enregistre automatiquement dans le navigateur (toutes les 15 s et à la fermeture).
Les créatures continuent de récolter pendant votre absence (50 %, puis 100 % avec une amélioration, jusqu’à 12 h).
Un code de sauvegarde permet de transférer sa partie ; l’onglet *Journal* regroupe statistiques et réglages.

Raccourci : la touche **Espace** touche la perle.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la page : scène, compteur, panneau à onglets |
| `css/style.css` | Mise en page, panneau, animations de l’interface |
| `js/data.js` | Créatures, améliorations, trophées, mise en forme des nombres |
| `js/audio.js` | Effets sonores synthétisés |
| `js/sprites.js` | Dessin procédural des créatures et des icônes |
| `js/game.js` | État, économie, scène animée, interface, sauvegarde |
