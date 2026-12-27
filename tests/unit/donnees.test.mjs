import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidats, formations, questions, votes } from '../../scripts/donnees.mjs';

const unique = (l) => new Set(l).size === l.length;
const https = (u) => new URL(u).protocol === 'https:';

test('identifiants uniques', () => {
  for (const l of [questions, formations, candidats]) assert.ok(unique(l.map((x) => x.id)));
  assert.ok(unique(questions.map((q) => q.scrutin)), 'un scrutin ne doit servir qu’une fois');
});

test('chaque question est complète et liée à un scrutin', () => {
  for (const q of questions) {
    assert.ok(q.theme && q.enonce.endsWith('.') && q.contexte.endsWith('.'), q.id);
    assert.ok(q.sens === 1 || q.sens === -1, q.id);
    assert.ok(votes[q.scrutin], `${q.id} : scrutin absent`);
  }
  assert.deepEqual(Object.keys(votes).sort(), questions.map((q) => q.scrutin).sort());
});

test('les énoncés ne nomment ni parti ni candidat', () => {
  const noms = [...candidats.map((c) => c.nom), 'Rassemblement national', 'insoumise', 'Renaissance', 'Républicains', 'socialiste', 'Reconquête', 'Horizons', 'Écologistes'];
  for (const q of questions) for (const n of noms) assert.ok(!q.enonce.includes(n), `${q.id} cite ${n}`);
});

test('chaque vote départage au moins deux formations', () => {
  for (const [id, v] of Object.entries(votes)) {
    const sens = new Set(Object.values(v.formations).map((c) => Math.sign(c.pour - c.contre)));
    assert.ok(sens.size > 1, `${id} est consensuel`);
    assert.ok(https(v.url));
    assert.match(v.date, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('candidats : statut, formation et programme valides', () => {
  const f = new Set(formations.map((x) => x.id));
  for (const c of candidats) {
    assert.ok(['declare', 'annonce', 'possible'].includes(c.statut), c.id);
    if (c.formation) assert.ok(f.has(c.formation), c.id);
    if (c.programme) {
      assert.ok(https(c.programme.url), c.id);
      assert.ok(['complet', 'partiel', 'ancien', 'site'].includes(c.programme.etat), c.id);
    }
  }
});

test('aucune affaire judiciaire sans source ni état de procédure', () => {
  const etats = ['condamnation-definitive', 'condamnation-non-definitive', 'proces-a-venir', 'enquete', 'enquete-suite-inconnue', 'relaxe', 'sans-poursuite'];
  for (const c of candidats) for (const a of c.affaires ?? []) {
    assert.ok(etats.includes(a.etat), `${c.id} : ${a.titre}`);
    assert.ok(a.titre && a.resume, c.id);
    assert.ok(a.sources?.length > 0 && a.sources.every((s) => s.media && https(s.url)), `${c.id} : source manquante`);
    if (!a.etat.startsWith('condamnation')) assert.doesNotMatch(a.titre, /^condamné/i, c.id);
  }
});
