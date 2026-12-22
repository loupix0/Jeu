# Mine de rien

Un petit jeu 2D en français, sans dépendance, qui tourne directement dans le navigateur.

Odile la taupe vient d'acheter un terrier… à crédit. Chaque jour, elle descend à la mine avec un nombre limité de coups de pioche pour casser des roches et remplir sa bourse. Le soir, au terrier, il faut payer les factures avant l'échéance et améliorer son matériel. Une facture impayée, et c'est la faillite.

## Lancer le jeu

Ouvrez `index.html` dans un navigateur récent. Pour éviter les restrictions de certains navigateurs sur les fichiers locaux, vous pouvez aussi lancer un petit serveur :

```bash
python3 -m http.server 8000
```

puis ouvrir <http://localhost:8000>.

## Comment jouer

- **À la mine** : cliquez sur une roche pour la frapper, ou maintenez le clic pour frapper en continu. Chaque coup coûte un coup de pioche, même dans le vide. La journée s'arrête quand il n'en reste plus.
- **Points faibles** : l'étoile qui scintille sur chaque roche fait triple dégâts. Elle change de place à chaque coup.
- **Combo** : les coups qui touchent font monter le combo, qui augmente les gains. Un coup dans le vide le remet à zéro.
- **Roches spéciales** : les gourdes rendent des coups de pioche, les pierres-pétards explosent et abîment les roches voisines, les géodes et les filons d'or rapportent gros. Une pépite filante traverse parfois l'écran : l'attraper ne coûte rien.
- **Au terrier** : payez les factures avant leur échéance. Payer en avance donne de la réputation, qui augmente les gains. Dépensez le reste à l'atelier (dégâts, endurance, lampe frontale, tri des pépites…), forgez une meilleure pioche et creusez plus profond.
- **Tante Hermine** : si une facture n'est pas payée à temps, elle peut avancer l'argent une fois par vie, contre un remboursement de 150 % trois jours plus tard.
- **Faillite** : sans argent ni prêt, c'est la faillite. Vous perdez l'atelier, mais les factures payées rapportent des souvenirs. À la brocante, ils achètent des porte-bonheur permanents : plus de coups, plus de dégâts, de nouvelles pioches, la carte des niveaux profonds…
- **Victoire** : la seizième facture est le rachat du terrier. Payez-la pour gagner la saison. La suivante recommence avec des factures six fois plus chères.

Au clavier : les flèches choisissent une roche et Espace frappe.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page : mine, terrier, brocante, fenêtres |
| `css/style.css` | Mise en page et style du terrier et de l'interface |
| `js/data.js` | Données et règles : roches, pioches, atelier, porte-bonheur, factures |
| `js/audio.js` | Sons synthétisés avec la Web Audio API |
| `js/draw.js` | Dessin procédural du décor, des roches, de la pioche et des pièces |
| `js/game.js` | Boucle de jeu, effets, interface et sauvegarde |

La partie est sauvegardée automatiquement dans le navigateur (`localStorage`). Le bouton « Options » permet de couper le son, de réduire les effets et d'effacer la partie.
