# Sur pièces 2027

Un site statique pour comparer ses avis aux **votes réels** des partis avant l'élection présidentielle française des 11 et 25 avril 2027.

**Site : https://jbdoumenjou.github.io/sur-pieces-2027/**

- Un questionnaire de 26 questions, chacune liée à un vote public de l'Assemblée nationale ou du Parlement européen.
- Une fiche par candidat : parti, programme officiel, affaires judiciaires sourcées avec l'état de la procédure.
- Les positions des programmes, question par question, avec une citation exacte et un lien.
- Le détail des votes, parti par parti.
- Aucun compte, cookie, traceur ou envoi de réponses.

Le résultat est une proximité avec des votes passés, pas une consigne de vote. Les limites sont détaillées sur la page [Méthode et sources](https://jbdoumenjou.github.io/sur-pieces-2027/methode.html).

## Organisation

| Dossier | Contenu |
| --- | --- |
| `data/questions.json` | Énoncés, contexte et vote associé |
| `data/candidats.json` | Fiches des candidats et sources |
| `data/formations.json` | Correspondance entre partis et groupes parlementaires |
| `data/programmes.json` | Positions relevées dans les programmes, avec citation et lien |
| `data/axes.json` | Les quatre grands axes et leurs questions |
| `data/revirements.json` | Changements de position, avec dates, citations et liens |
| `data/entourage.json` | Équipes de campagne et proches, avec leurs sources |
| `data/photos.json` | Auteur, licence et page d'origine des photos de `src/photos/` |
| `data/votes.json` | **Généré** depuis les données officielles, ne pas modifier à la main |
| `src/` | Calcul du score, questionnaire et styles |
| `scripts/` | Import des votes et génération du site |

## Développer

Il faut Node 22 ou plus et Python 3.9 ou plus.

```sh
npm ci
npm run build && npm run serve   # http://localhost:4173
npm test                         # données et calcul
npm run html                     # validité du HTML
npx playwright install chromium && npm run e2e
python3 scripts/fetch_votes.py   # régénérer les votes (environ 140 Mo téléchargés)
python3 scripts/verifier_citations.py   # citations des programmes (demande pdftotext)
```

Chaque modification de `main` est publiée seulement si tous les contrôles passent : données, calcul, HTML, parcours dans un navigateur, accessibilité, Lighthouse et sécurité des workflows. Chaque semaine, un contrôle compare les votes aux fichiers officiels, vérifie les liens et recherche chaque citation dans les programmes.

## Contribuer

Voir [CONTRIBUTING.md](CONTRIBUTING.md). Les corrections sourcées sont les plus utiles.

## Licences

Le code et les textes sont sous [licence MIT](LICENSE). Les données de vote gardent la licence de leur source, voir [LICENSE-DATA.md](LICENSE-DATA.md).
