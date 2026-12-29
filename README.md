# Sur pièces 2027

Un site statique pour comparer ses avis aux **votes réels** des partis avant l'élection présidentielle française des 11 et 25 avril 2027.

**Site : https://jbdoumenjou.github.io/sur-pieces-2027/**

- Un questionnaire de 56 questions, avec une version Découverte de 12 questions du quotidien, une version courte de 20 questions et un choix par thèmes, chacune liée à un vote public de l'Assemblée nationale ou du Parlement européen.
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
| `data/axes.json` | Les neuf grands axes et leurs questions |
| `data/revirements.json` | Changements de position, avec dates, citations et liens |
| `data/entourage.json` | Équipes de campagne et proches, avec leurs sources |
| `data/photos.json` | Auteur, licence et page d'origine des photos de `src/photos/` |
| `data/votes.json` | **Généré** depuis les données officielles, ne pas modifier à la main |
| `src/` | Calcul du score, questionnaire et styles |
| `scripts/` | Import des votes et génération du site |

## Faire vérifier par d'autres IA

Les données ont été préparées avec une IA, qui a pu se tromper. À chaque publication, le site génère un dossier qui liste toutes les affirmations avec leurs sources, les consignes de vérification et le format de réponse :

- [dossier complet](https://jbdoumenjou.github.io/sur-pieces-2027/verification/complet.md) ;
- en trois lots : [questions et votes](https://jbdoumenjou.github.io/sur-pieces-2027/verification/questions.md), [programmes](https://jbdoumenjou.github.io/sur-pieces-2027/verification/programmes.md), [candidats](https://jbdoumenjou.github.io/sur-pieces-2027/verification/candidats.md) ;
- [données brutes](https://jbdoumenjou.github.io/sur-pieces-2027/verification/affirmations.json).

1. Donner un fichier à un assistant capable d'ouvrir des pages web, dans une conversation neuve.
2. Enregistrer sa réponse JSON, une par modèle.
3. Comparer les réponses. Les affirmations les plus contestées sortent en premier :

```sh
npm run build
node scripts/comparer_verifications.mjs reponse-a.json reponse-b.json > rapport.md
```

Une alerte n'est pas une preuve. Relire la source avant de corriger, même si plusieurs modèles sont d'accord.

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
