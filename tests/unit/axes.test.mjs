import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidats, positionsCandidat } from '../../scripts/donnees.mjs';
import { placer, zone } from '../../src/axes.mjs';

const axe = { questions: { a: 1, b: -1, c: 1 } };

test('le sens de chaque question est respecté', () => {
  assert.equal(placer(axe, { a: 1, b: -1 }), 4);
  assert.equal(placer(axe, { a: -1, b: 1, c: -1 }), 0);
  assert.equal(placer(axe, { a: 1, b: 1 }), 2);
});

test('pas de placement avec une seule position', () => {
  assert.equal(placer(axe, { a: 1 }), null);
  assert.equal(placer(axe, {}), null);
});

test('les zones sont symétriques', () => {
  for (const m of [0, 0.1, 0.3, 0.6, 0.75, 1]) assert.equal(zone(m) + zone(-m), 4, String(m));
});

test('le vote personnel d’un candidat passe avant celui de son groupe', () => {
  // Sur le loup, le groupe s'est divisé et Raphaël Glucksmann a voté contre.
  assert.equal(positionsCandidat(candidats.find((c) => c.id === 'glucksmann')).valeurs.loup, -1);
});
