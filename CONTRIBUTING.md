# Contribuer

## Règles pour les données

1. **Une source par affirmation.** Document officiel, décision de justice, agence ou média établi. Pas d'agrégateur, de blog ni de site partisan.
2. **Lire l'article, pas son titre ni son résumé.**
3. **Donner l'état exact de la procédure.** Une enquête n'est pas une condamnation, et une condamnation avec recours en cours n'est pas définitive.
4. **Dire quand on ne sait pas**, plutôt que de déduire une position.
5. **Appliquer la même règle à tous les candidats.** Une simple plainte, sans enquête connue, n'est pas citée. Une relaxe ou un classement sans suite l'est.
6. **Ne pas choisir soi-même la famille politique d'un candidat.** Si la circulaire du ministère de l'Intérieur cite son parti, remplir `bloc.nuance`. Sinon, indiquer dans `bloc.source` le média qui applique cette grille. Dans tous les cas, `soi` cite la façon dont le candidat ou son parti se définit.

## Ajouter une question

- Choisir un vote public où les formations sont divisées, de préférence sur un texte entier.
- Écrire un énoncé court, avec une seule idée, sans nom de parti ni de candidat. On doit pouvoir y répondre sans connaître la loi.
- Remplir `aujourdhui` (la situation), `accord` et `desaccord` (ce que change chaque réponse), `pour` et `contre` (l'argument principal de chaque camp, de longueur comparable), et `sources`.
- Choisir un à trois `sujets`, en reprenant si possible ceux qui existent.
- Mettre `"sens": -1` si voter « pour » revient à être en désaccord avec l'énoncé.
- Lancer `python3 scripts/fetch_votes.py`, puis `npm test`.

## Modifier une question de la version Découverte

- Le champ `simple` contient la version simplifiée : `titre`, `question`, `aujourdhui`, `pour`, `contre` et `exemple` (un cas, puis ce que changent « oui » et « non »).
- Répondre « oui » doit toujours revenir à être d'accord avec `enonce`.
- N'ajouter aucun fait absent de la question détaillée ou de ses sources.
- Des phrases de 20 mots au plus, sans mot technique non expliqué, et deux camps de longueur comparable.
- Faire relire par une personne qui suit peu la politique : elle reformule la question, puis répond aussi à `enonce`. Si sa réponse change, réécrire.

## Ajouter une position de programme

- Modifier `data/programmes.json` : question, candidat, `avis`, `citation`, `url`, et `note` si la phrase a besoin d'une précision.
- `avis` se rapporte à notre énoncé : `accord`, `desaccord`, ou `nuance` si le texte aborde le sujet sans répondre à la question précise. Dans le doute, choisir `nuance`.
- La citation est exacte, courte, et se trouve à l'adresse donnée. Seul un programme compte, pas une déclaration dans la presse.
- Lancer `python3 scripts/verifier_citations.py` (il faut `pdftotext`, du paquet poppler-utils).

## À propos de Lighthouse

L'audit `robots-txt` est désactivé dans `lighthouserc.json`. La politique de sécurité du site (`default-src 'none'`) interdit toute connexion sortante, ce qui empêche Lighthouse de lire ce fichier. Cette protection garantit que les réponses ne quittent pas le navigateur : ne pas l'assouplir pour faire passer l'audit.

## Signaler un changement de position

- Modifier `data/revirements.json` : deux positions du même candidat sur le même sujet, datées et rapportées par un média reconnu.
- Citer les mots exacts, et ajouter l'explication du candidat si elle existe.
- Ne pas déduire une contradiction soi-même : le lien entre les deux positions doit être évident ou fait par le média.
