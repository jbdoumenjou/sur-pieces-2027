import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidats, programmes, questions } from '../../scripts/donnees.mjs';
import { comparer, lireReponse } from '../../scripts/comparer_verifications.mjs';
import { dossier } from '../../scripts/verification.mjs';

const { fichiers, total, lots } = dossier(new Proxy({}, { get: (_, k) => String(k) }), '1er janvier 2027');
const liste = JSON.parse(fichiers['affirmations.json']);

test('le dossier couvre toutes les données, sans doublon ni trou', () => {
  assert.equal(new Set(liste.map((a) => a.id)).size, total);
  assert.equal(lots.reduce((n, l) => n + l.nb, 0), total);
  for (const q of questions) for (const id of [`question:${q.id}`, `vote:${q.id}`, ...Object.keys(programmes[q.id] ?? {}).map((c) => `programme:${q.id}:${c}`)]) assert.ok(liste.some((a) => a.id === id), id);
  for (const c of candidats) assert.equal(liste.filter((a) => a.id.startsWith(`affaire:${c.id}:`)).length, c.affaires?.length ?? 0, c.id);
  for (const [nom, texte] of Object.entries(fichiers)) assert.ok(!/undefined|\[object|NaN/.test(texte), nom);
  for (const a of liste) assert.ok(a.sources.every((u) => u.startsWith('https://')), a.id);
  for (const a of liste) assert.ok(fichiers['complet.md'].includes(`### ${a.id}\n`), a.id);
});

test('la comparaison met en tête ce que plusieurs modèles contestent', () => {
  const [a, b] = liste;
  const r = (modele, ...v) => ({ modele, resultats: v.map(([id, verdict]) => ({ id, verdict, explication: 'x' })) });
  const texte = comparer([r('Un', [a.id, 'confirme'], [b.id, 'inexact']), r('Deux', [a.id, 'trompeur'], [b.id, 'inexact'], ['inconnu', 'confirme'])], new Set(liste.map((x) => x.id)));
  assert.ok(texte.indexOf(`### ${b.id} : 2 alertes`) < texte.indexOf(`### ${a.id} : 1 alerte `));
  assert.match(texte, /Réponses ignorées[\s\S]*inconnu/);
});

test('une réponse entourée de texte reste lisible', () => {
  assert.equal(lireReponse('Voici :\n```json\n{"modele":"M","resultats":[]}\n```').modele, 'M');
  assert.throws(() => lireReponse('{"modele":"M"}'));
});
