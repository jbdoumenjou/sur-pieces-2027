/** Il faut au moins ce nombre de positions pour placer quelqu'un sur un axe. */
export const MIN_POSITIONS = 2;
export const ZONES = ['Nettement', 'Plutôt', 'Partagé', 'Plutôt', 'Nettement'];

/** Range une moyenne de −1 à +1 dans l'une des cinq zones, de 0 à 4. */
export const zone = (m) => (m <= -0.75 ? 0 : m <= -0.25 ? 1 : m < 0.25 ? 2 : m < 0.75 ? 3 : 4);

/** Zone d'un ensemble de positions { question: −1..1 } sur un axe, ou null s'il y en a trop peu. */
export function placer(axe, positions) {
  const v = Object.entries(axe.questions).filter(([q]) => typeof positions[q] === 'number').map(([q, sens]) => positions[q] * sens);
  return v.length < MIN_POSITIONS ? null : zone(v.reduce((a, b) => a + b, 0) / v.length);
}
