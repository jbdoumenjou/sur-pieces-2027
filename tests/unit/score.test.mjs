import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accord, classer, MIN_REPONSES, plusProches, position, positionPersonne, rangerProgrammes } from '../../src/score.mjs';
import { entites, questions } from '../../scripts/donnees.mjs';

const AN = 'Assemblée nationale';
const PE = 'Parlement européen';
const v = (pour, contre, abstention) => ({ pour, contre, abstention });

test('position : unanimité, partage, abstention et sens inversé', () => {
  assert.equal(position(v(10, 0, 0), 1, AN), 1);
  assert.equal(position(v(0, 10, 0), 1, AN), -1);
  assert.equal(position(v(0, 10, 0), -1, AN), 1);
  assert.equal(position(v(5, 5, 0), 1, AN), 0);
  assert.equal(position(v(0, 0, 10), 1, AN), 0);
});

test('position : effectif trop faible ignoré à l’Assemblée mais pas au Parlement européen', () => {
  assert.equal(position(v(2, 0, 0), 1, AN), null);
  assert.equal(position(v(1, 0, 0), 1, PE), 1);
  assert.equal(position(undefined, 1, AN), null);
  assert.equal(position(v(0, 0, 0), 1, PE), null);
});

test('position d’une personne', () => {
  assert.equal(positionPersonne('pour', -1), -1);
  assert.equal(positionPersonne('contre', -1), 1);
  assert.equal(positionPersonne('abstention', 1), 0);
  assert.equal(positionPersonne(undefined, 1), null);
});

test('accord : bornes', () => {
  assert.equal(accord(1, 1), 1);
  assert.equal(accord(1, -1), 0);
  assert.equal(accord(-1, 0), 0.5);
});

test('un sujet important compte double', () => {
  const qs = Array.from({ length: MIN_REPONSES }, (_, i) => `q${i}`);
  const e = { id: 'x', nom: 'X', positions: Object.fromEntries(qs.map((q, i) => [q, i === 0 ? 1 : -1])) };
  const rep = (important) => Object.fromEntries(qs.map((q, i) => [q, { valeur: 1, important: important && i === 0 }]));
  assert.equal(classer([e], rep(false)).classees[0].score, 1 / MIN_REPONSES);
  assert.equal(classer([e], rep(true)).classees[0].score, 2 / (MIN_REPONSES + 1));
});

test('pas de classement sans assez de réponses ou de votes communs', () => {
  const peu = { [questions[0].id]: { valeur: 1, important: false } };
  assert.equal(classer(entites, peu).classees.length, 0);
  assert.equal(classer(entites, {}).classees.length, 0);
});

// Garde-fou contre le défaut reproché à Elyze en 2022 : l'ordre des données ne doit rien changer.
test('l’ordre des formations dans les données n’influence pas le classement', () => {
  const rep = Object.fromEntries(questions.map((q, i) => [q.id, { valeur: i % 2 ? 1 : -1, important: false }]));
  const ordre = (l) => classer(l, rep).classees.map((x) => x.id);
  assert.deepEqual(ordre(entites), ordre([...entites].reverse()));
});

for (const [version, liste, attendues] of [['complète', questions, 8], ['courte', questions.filter((q) => q.courte), 8], ['découverte', questions.filter((q) => q.simple), 9]]) test(`répondre exactement comme une formation la place en tête (version ${version})`, () => {
  // Seules comptent les formations que cette version peut classer.
  const classables = new Set(classer(entites, Object.fromEntries(liste.map((q) => [q.id, { valeur: 1, important: false }]))).classees.map((x) => x.id));
  assert.equal(classables.size, attendues);
  for (const f of entites.filter((x) => classables.has(x.id))) {
    const rep = Object.fromEntries(liste.filter((q) => f.positions[q.id]).map((q) => [q.id, { valeur: Math.sign(f.positions[q.id]), important: false }]));
    const { classees } = classer(entites, rep);
    if (!classees.some((x) => x.id === f.id)) continue;
    assert.equal(classees[0].id, f.id, `${f.nom} devrait être en tête`);
  }
});

// Une formation ne doit pas arriver en tête grâce à ses seules absences.
// La borne basse est plus large : les groupes aux votes proches (Renaissance, MoDem, Horizons) se partagent la première place.
test('réponses au hasard : aucune formation n’est avantagée de façon anormale', () => {
  let graine = 1;
  const hasard = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
  const tours = 50_000; // avec 5 000 tirages, l'erreur (0,6 point) dépassait l'écart à la limite
  const premieres = {};
  for (let i = 0; i < tours; i++) {
    const rep = Object.fromEntries(questions.map((q) => [q.id, { valeur: hasard() < 0.5 ? 1 : -1, important: false }]));
    const { classees } = classer(entites, rep);
    for (const c of classees) premieres[c.id] ??= 0;
    premieres[classees[0].id] += 1;
  }
  const attendu = tours / Object.keys(premieres).length;
  for (const [id, n] of Object.entries(premieres)) {
    assert.ok(n < attendu * 2 && n > attendu / 3, `${id} arrive en tête ${n} fois sur ${tours}, attendu environ ${Math.round(attendu)}`);
  }
});

// La version Découverte montre plusieurs partis sans les classer : c'est leur présence dans cette liste qui compte.
test('version découverte, réponses au hasard : chaque parti classé a une chance comparable d’être affiché', () => {
  let graine = 1;
  const hasard = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
  const tours = 5000;
  const affiches = {};
  for (let i = 0; i < tours; i++) {
    const rep = Object.fromEntries(questions.filter((q) => q.simple).map((q) => [q.id, { valeur: hasard() < 0.5 ? 1 : -1, important: false }]));
    for (const x of plusProches(classer(entites, rep).classees)) affiches[x.id] = (affiches[x.id] ?? 0) + 1;
  }
  assert.equal(Object.keys(affiches).length, 9);
  for (const [id, n] of Object.entries(affiches)) assert.ok(n / tours > 0.25 && n / tours < 0.45, `${id} : affiché dans ${Math.round((100 * n) / tours)} % des cas`);
});

test('plus proches : trois formations, les égalités en plus, par ordre alphabétique', () => {
  const l = (...scores) => scores.map((score, i) => ({ nom: 'edcba'[i], score }));
  assert.deepEqual(plusProches(l(0.9, 0.8, 0.7, 0.6)).map((x) => x.nom), ['c', 'd', 'e']);
  assert.deepEqual(plusProches(l(0.9, 0.8, 0.704, 0.698, 0.6)).map((x) => x.nom), ['b', 'c', 'd', 'e']);
  assert.deepEqual(plusProches(l(0.9, 0.8)).map((x) => x.nom), ['d', 'e']);
  assert.deepEqual(plusProches([]), []);
});

test('des réponses opposées donnent un score complémentaire', () => {
  const rep = (s) => Object.fromEntries(questions.map((q, i) => [q.id, { valeur: s * (i % 3 ? 1 : -1), important: i % 4 === 0 }]));
  const a = classer(entites, rep(1)).classees;
  const b = new Map(classer(entites, rep(-1)).classees.map((x) => [x.id, x.score]));
  for (const x of a) assert.ok(Math.abs(x.score + b.get(x.id) - 1) < 1e-9);
});

test('programmes : points communs, puis désaccords, puis ordre alphabétique reçu', () => {
  const liste = [{ id: 'a', oui: 2, non: 1 }, { id: 'b', oui: 5, non: 4 }, { id: 'c', oui: 2, non: 0 }, { id: 'd', oui: 2, non: 1 }];
  assert.deepEqual(rangerProgrammes(liste).map((x) => x.id), ['b', 'c', 'a', 'd']);
  assert.equal(liste[0].id, 'a');
});
