import { readFileSync } from 'node:fs';
import { position, positionPersonne } from '../src/score.mjs';

const lire = (n) => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
export const questions = lire('questions');
export const formations = lire('formations');
export const candidats = lire('candidats');
export const votes = lire('votes');
/** Positions relevées dans les programmes : { question: { candidat: { avis, citation, url, note? } } }. */
export const programmes = lire('programmes');

export const nomComplet = (c) => `${c.prenom} ${c.nom}`;
/** Blocs du ministère de l'Intérieur (circulaire du 23 août 2026), dans l'ordre d'affichage. */
export const BLOCS = { 'extreme-gauche': 'Extrême gauche', gauche: 'Gauche', centre: 'Centre', droite: 'Droite', 'extreme-droite': 'Extrême droite', divers: 'Divers' };
const ref = (c) => ({ id: c.id, nom: nomComplet(c), bloc: c.bloc.id, blocNom: BLOCS[c.bloc.id] });

/** Formations, plus les candidats sans groupe dont on connaît les votes personnels. */
export const entites = [
  ...formations.map((f) => ({
    id: f.id,
    nom: f.nom,
    soutien: f.soutien ? ref(candidats.find((c) => c.id === f.soutien)) : null,
    candidats: candidats.filter((c) => c.formation === f.id).map(ref),
    positions: Object.fromEntries(questions.map((q) => [q.id, position(votes[q.scrutin].formations[f.id], q.sens, votes[q.scrutin].chambre)])),
  })),
  ...candidats.filter((c) => c.ids && !c.formation).map((c) => ({
    id: c.id,
    nom: `${nomComplet(c)} (votes personnels)`,
    candidats: [ref(c)],
    positions: Object.fromEntries(questions.map((q) => [q.id, positionPersonne(votes[q.scrutin].personnes[c.id], q.sens)])),
  })),
];

export const sansVotes = candidats.filter((c) => !c.formation && !c.ids).map(nomComplet);
