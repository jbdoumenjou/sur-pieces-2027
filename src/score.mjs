// Calcul de proximité. Aucune donnée ne quitte le navigateur.
// Réponses : 1 = d'accord, -1 = pas d'accord. Une question passée est absente.

export const MIN_REPONSES = 8;
// Un score calculé sur moins de votes varie davantage et arrive plus souvent en tête par hasard.
// On ne classe donc ensemble que les entités présentes sur presque tous les sujets.
export const COUVERTURE_COMPLETE = 0.8;
export const COUVERTURE_PARTIELLE = 0.5;
export const MIN_VOTANTS_AN = 3;

/** Position d'un groupe sur un énoncé, de -1 (contre) à 1 (pour), ou null sans vote exploitable. */
export function position(compte, sens, chambre) {
  if (!compte) return null;
  const total = compte.pour + compte.contre + compte.abstention;
  if (total === 0) return null;
  if (chambre === 'Assemblée nationale' && total < MIN_VOTANTS_AN) return null;
  return (sens * (compte.pour - compte.contre)) / total || 0;
}

export function positionPersonne(vote, sens) {
  if (!vote) return null;
  return vote === 'abstention' ? 0 : vote === 'pour' ? sens : -sens;
}

/** Accord entre 0 et 1. Une abstention compte pour moitié. */
export const accord = (reponse, pos) => 1 - Math.abs(reponse - pos) / 2;

/**
 * @param {{id:string, positions:Object<string, number|null>}[]} entites
 * @param {Object<string, {valeur:number, important:boolean}>} reponses
 */
export function classer(entites, reponses) {
  const ids = Object.keys(reponses);
  const lignes = entites.map((e) => {
    let somme = 0;
    let poids = 0;
    let communes = 0;
    for (const id of ids) {
      const pos = e.positions[id];
      if (pos === null || pos === undefined) continue;
      const p = reponses[id].important ? 2 : 1;
      somme += p * accord(reponses[id].valeur, pos);
      poids += p;
      communes += 1;
    }
    const couverture = ids.length ? communes / ids.length : 0;
    return {
      ...e,
      communes,
      couverture,
      score: poids ? somme / poids : null,
    };
  });
  const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr');
  const parScore = (a, b) => b.score - a.score || parNom(a, b);
  const niveau = (l) => {
    if (ids.length < MIN_REPONSES || l.couverture < COUVERTURE_PARTIELLE) return 'insuffisantes';
    return l.couverture < COUVERTURE_COMPLETE ? 'partielles' : 'classees';
  };
  const groupe = (n) => lignes.filter((l) => niveau(l) === n);
  return {
    classees: groupe('classees').sort(parScore),
    partielles: groupe('partielles').sort(parNom),
    insuffisantes: groupe('insuffisantes').sort(parNom),
  };
}

/** Les `nb` premières formations d'un classement, et celles à égalité avec la dernière, par ordre alphabétique. */
export function plusProches(classees, nb = 3) {
  const pct = (e) => Math.round(e.score * 100);
  return classees.filter((e) => pct(e) >= pct(classees[Math.min(nb, classees.length) - 1])).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Range les programmes : le plus de points communs d'abord, puis le moins de désaccords. À égalité, l'ordre reçu est gardé. */
export const rangerProgrammes = (liste) => [...liste].sort((a, b) => b.oui - a.oui || a.non - b.non);
