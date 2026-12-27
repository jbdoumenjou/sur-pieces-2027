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

export const axes = lire('axes');
/** Votes d'un candidat : le sien quand il est connu, sinon celui de son groupe. */
function votesCandidat(c) {
  const groupe = entites.find((x) => x.candidats.some((y) => y.id === c.id))?.positions ?? {};
  return Object.fromEntries(questions.map((q) => [q.id, positionPersonne(votes[q.scrutin].personnes[c.id], q.sens) ?? groupe[q.id]]));
}

/** Positions d'un candidat sur chaque question : un vote, sinon son programme. */
export function positionsCandidat(c) {
  const votees = votesCandidat(c);
  const valeurs = {};
  const origine = {};
  for (const q of questions) {
    const avis = { accord: 1, desaccord: -1 }[programmes[q.id]?.[c.id]?.avis];
    if (typeof votees[q.id] === 'number') [valeurs[q.id], origine[q.id]] = [votees[q.id], 'vote'];
    else if (avis) [valeurs[q.id], origine[q.id]] = [avis, 'programme'];
  }
  return { valeurs, origine };
}

export const revirements = lire('revirements');
/** Compare programmes et votes sur les mêmes questions. Seuil : 0,25, comme la zone « partagé » des axes. */
export function programmesEtVotes() {
  const bilan = { total: 0, opposes: [], partages: [] };
  for (const c of candidats) for (const [q, vote] of questions.map((x) => [x, votesCandidat(c)[x.id]])) {
    const avis = { accord: 1, desaccord: -1 }[programmes[q.id]?.[c.id]?.avis];
    if (typeof vote !== 'number' || !avis) continue;
    bilan.total++;
    if (vote * avis < -0.25) bilan.opposes.push([c, q]);
    else if (vote * avis < 0.25) bilan.partages.push([c, q]);
  }
  return bilan;
}

export const photos = lire('photos');
export const entourage = lire('entourage');
