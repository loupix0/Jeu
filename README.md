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

- **À la mine** : cliquez sur une roche pour la frapper, ou maintenez le clic pour frapper en continu. Chaque coup coûte un coup de pioche, même dans le vide. Une journée commence avec 20 coups et ne dépasse jamais une soixantaine : elle dure moins d'une minute.
- **Points faibles** : l'étoile qui scintille sur chaque roche fait triple dégâts. Elle change de place à chaque coup.
- **Combo** : les coups qui touchent font monter le combo, qui augmente les gains. Un coup dans le vide le remet à zéro.
- **Roches spéciales** : les gourdes rendent quelques coups de pioche (au plus la moitié de la journée), les pierres-pétards explosent et abîment les roches voisines, les géodes et les filons d'or rapportent gros. Une pépite filante traverse parfois l'écran : l'attraper ne coûte rien.
- **Pouvoirs** : une barre en bas de la mine regroupe les pouvoirs, avec un nombre de charges par journée. Ils ne coûtent pas de coup de pioche.
  - *Dynamite* (touche 1, disponible dès le départ) : on la lance sur la paroi, elle explose et abîme toutes les roches autour.
  - *Éclair* (touche 2) : la foudre frappe une roche puis rebondit sur les roches voisines.
  - *Séisme* (touche 3) : la mine tremble et toutes les roches sont touchées.
  - *Frénésie* (touche 4) : pendant quelques secondes, la pioche frappe plus vite et les coups ne coûtent rien.
  - Quand il ne reste plus de coups de pioche, on peut encore utiliser les pouvoirs restants avant de rentrer.
- **Au terrier** : payez les factures avant leur échéance. Payer en avance donne de la réputation, qui augmente les gains. Dépensez le reste à l'atelier (dégâts, endurance, lampe frontale, tri des pépites…), forgez une meilleure pioche et creusez plus profond.
- **Tante Hermine** : si une facture n'est pas payée à temps, elle peut avancer l'argent une fois par vie, contre un remboursement de 150 % trois jours plus tard.
- **Faillite** : sans argent ni prêt, c'est la faillite. Vous perdez l'atelier, la pioche et la profondeur, mais les factures payées rapportent des points de souvenir.
- **Arbre de compétences** : après chaque faillite (ou victoire), trois compétences disponibles sont tirées au hasard parmi les trente-six de l'arbre. Vous en choisissez une et dépensez vos points pour l'améliorer, autant de niveaux que vos points le permettent. Tant que vous n'avez rien dépensé, vous pouvez changer d'avis ; si la compétence choisie arrive au maximum, vous pouvez prendre une autre carte du tirage. Les points restants sont gardés pour le tirage suivant, et l'arbre est gardé d'une vie à l'autre.
- **Les six branches** : chaque branche part d'une compétence de base ; améliorer une compétence au moins une fois débloque les suivantes.
  - *Force* : dégâts, points faibles, coup d'ouverture, onde de choc, fureur, coup de maître.
  - *Souffle* : coups de pioche en plus, coups gratuits, gourdes, dernier effort, vitesse, combo qui résiste aux ratés.
  - *Fortune* : gains, pépites, filons plus fréquents, intérêts du matin, héritage, roches en or massif.
  - *Terrier* : délais des factures, prêts de Tante Hermine, réputation, factures moins chères.
  - *Exploration* : lampe, pioches et profondeurs moins chères, pioche et profondeur de départ, roches en plus.
  - *Pouvoirs* : plus de dynamite, coups qui explosent, coups qui lancent des arcs électriques, et le déblocage de l'éclair, du séisme et de la frénésie. Les compétences de cette branche sortent un peu plus souvent au tirage.
- **Victoire** : la seizième facture est le rachat du terrier. Payez-la pour gagner la saison. La suivante recommence avec des factures six fois plus chères.

Au clavier : les flèches choisissent une roche, Espace frappe, et les touches 1 à 4 lancent les pouvoirs (Échap pour annuler une visée).

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page : mine, terrier, brocante (tirage et arbre), fenêtres |
| `css/style.css` | Mise en page et style du terrier et de l'interface |
| `js/data.js` | Données et règles : roches, pioches, atelier, arbre de compétences, factures |
| `js/audio.js` | Sons synthétisés avec la Web Audio API |
| `js/draw.js` | Dessin procédural du décor, des roches, de la pioche et des pièces |
| `js/game.js` | Boucle de jeu, effets, interface et sauvegarde |

La partie est sauvegardée automatiquement dans le navigateur (`localStorage`). Le bouton « Options » permet de couper le son, de réduire les effets et d'effacer la partie.
