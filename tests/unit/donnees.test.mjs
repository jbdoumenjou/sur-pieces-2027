import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { axes, BLOCS, candidats, entourage, formations, photos, programmes, questions, revirements, votes } from '../../scripts/donnees.mjs';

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

test('chaque question explique la situation, les deux réponses et les deux camps', () => {
  for (const q of questions) {
    for (const k of ['aujourdhui', 'accord', 'desaccord', 'pour', 'contre']) assert.ok(q[k]?.endsWith('.'), `${q.id} : ${k}`);
    assert.ok(q.sources?.length > 0 && q.sources.every((s) => s.media && https(s.url)), `${q.id} : source manquante`);
    assert.ok(q.sujets?.length > 0 && q.sujets.length <= 3 && unique(q.sujets), `${q.id} : sujets`);
    const ecart = q.pour.length / q.contre.length;
    assert.ok(ecart > 0.7 && ecart < 1.43, `${q.id} : un camp est plus développé que l’autre (${ecart.toFixed(2)})`);
  }
});

test('les énoncés ne nomment ni parti ni candidat', () => {
  const noms = [...candidats.map((c) => c.nom), 'Rassemblement national', 'insoumise', 'Renaissance', 'Républicains', 'socialiste', 'Reconquête', 'Horizons', 'Écologistes'];
  for (const q of questions) for (const n of noms) assert.ok(!q.enonce.includes(n), `${q.id} cite ${n}`);
});

test('version découverte : phrases courtes, deux camps équilibrés, aucun parti cité', () => {
  const simples = questions.filter((q) => q.simple);
  assert.equal(simples.length, 12);
  const noms = [...candidats.map((c) => c.nom), 'Rassemblement national', 'insoumise', 'Renaissance', 'Républicains', 'socialiste', 'Reconquête', 'Horizons', 'Écologistes'];
  const proche = (a, b) => a.length / b.length > 0.6 && a.length / b.length < 1.67;
  for (const { id, simple: x } of simples) {
    assert.ok(x.titre && x.question.endsWith(' ?'), id);
    const textes = [x.question, x.aujourdhui, x.pour, x.contre, x.exemple.cas, x.exemple.oui, x.exemple.non];
    for (const t of textes.slice(1)) assert.ok(t.endsWith('.'), `${id} : ${t}`);
    for (const p of textes.flatMap((t) => t.split(/(?<=[.?:])\s+/))) assert.ok(p.split(/\s+/).length <= 20, `${id} : phrase trop longue : ${p}`);
    for (const n of noms) assert.ok(!textes.join(' ').includes(n), `${id} cite ${n}`);
    assert.ok(proche(x.pour, x.contre), `${id} : un camp est plus développé que l’autre (${(x.pour.length / x.contre.length).toFixed(2)})`);
    assert.ok(proche(x.exemple.oui, x.exemple.non), `${id} : exemple déséquilibré (${(x.exemple.oui.length / x.exemple.non.length).toFixed(2)})`);
  }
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
    assert.ok(BLOCS[c.bloc?.id], `${c.id} : famille politique`);
    assert.ok(c.bloc.nuance ? !c.bloc.source : c.bloc.source?.media && https(c.bloc.source.url), `${c.id} : origine du classement, officielle ou média`);
    assert.ok(c.soi?.citation && c.soi.media && https(c.soi.url), `${c.id} : façon dont le candidat se définit`);
    if (c.programme) {
      assert.ok(https(c.programme.url), c.id);
      assert.ok(['complet', 'partiel', 'ancien', 'site', 'parti'].includes(c.programme.etat), c.id);
    }
  }
});

test('aucune affaire judiciaire sans source ni état de procédure', () => {
  const etats = ['condamnation-definitive', 'condamnation-non-definitive', 'proces-a-venir', 'enquete', 'enquete-suite-inconnue', 'relaxe', 'sans-poursuite',
    'condamnation-sans-recours-connu', 'non-lieu-appel', 'sanction-disciplinaire', 'decision-administrative'];
  for (const c of candidats) for (const a of c.affaires ?? []) {
    assert.ok(etats.includes(a.etat), `${c.id} : ${a.titre}`);
    assert.ok(a.titre && a.resume, c.id);
    assert.ok(a.sources?.length > 0 && a.sources.every((s) => s.media && https(s.url)), `${c.id} : source manquante`);
    if (!a.etat.startsWith('condamnation')) assert.doesNotMatch(a.titre, /^condamné/i, c.id);
  }
});

test('positions des programmes : candidat, avis, citation et lien valides', () => {
  const ids = new Set(questions.map((q) => q.id));
  for (const [q, positions] of Object.entries(programmes)) {
    assert.ok(ids.has(q), `question inconnue : ${q}`);
    for (const [id, p] of Object.entries(positions)) {
      const c = candidats.find((x) => x.id === id);
      assert.ok(c?.programme, `${q}, ${id} : candidat inconnu ou sans programme`);
      assert.ok(['accord', 'desaccord', 'nuance'].includes(p.avis), `${q}, ${id} : avis`);
      assert.ok(p.citation.length >= 20 && p.citation.length <= 260 && p.citation === p.citation.trim(), `${q}, ${id} : longueur de citation (${p.citation.length})`);
      assert.ok(https(p.url), `${q}, ${id} : lien`);
    }
  }
});

test('un programme ancien indique son année', () => {
  for (const c of candidats) if (c.programme?.etat === 'ancien') assert.match(c.programme.titre, /20\d\d/, c.id);
});

test('changements de position : deux moments datés et sourcés', () => {
  for (const r of revirements) {
    assert.ok(candidats.some((c) => c.id === r.candidat), r.candidat);
    for (const m of [r.avant, r.apres]) assert.ok(/20\d\d$/.test(m.date) && m.texte && m.media && https(m.url), `${r.candidat} : ${r.sujet}`);
    assert.ok(r.avant.citation, `${r.candidat} : la première position doit être citée`);
  }
});

test('axes : deux à huit questions connues, chacune dans un seul axe', () => {
  const l = axes.flatMap((a) => Object.keys(a.questions));
  assert.ok(unique(l));
  for (const a of axes) {
    const nb = Object.keys(a.questions).length;
    assert.ok(nb >= 2 && nb <= 8, a.id);
  }
  for (const id of l) assert.ok(questions.some((q) => q.id === id), id);
  for (const q of questions) assert.ok(q.court && q.court.length <= 48, `${q.id} : libellé court`);
});

test('version courte : assez de questions pour placer sur chaque axe', () => {
  const courte = new Set(questions.filter((q) => q.courte).map((q) => q.id));
  assert.ok(courte.size >= 15 && courte.size <= 20, String(courte.size));
  for (const a of axes) assert.ok(Object.keys(a.questions).filter((q) => courte.has(q)).length >= 2, a.id);
});

test('photos : auteur, licence libre, page d’origine et fichier présents', () => {
  for (const [id, p] of Object.entries(photos)) {
    assert.ok(candidats.some((c) => c.id === id), id);
    assert.ok(p.auteur && p.annee >= 2009 && https(p.url_licence) && new URL(p.url).hostname === 'commons.wikimedia.org', id);
    assert.match(p.licence, /^CC|^Licence Art Libre|^Parlement européen/, id);
    assert.ok(existsSync(new URL(`../../src/photos/${id}.webp`, import.meta.url)), `${id} : image`);
  }
});

test('entourage : noms, rôles et sources', () => {
  for (const [id, x] of Object.entries(entourage)) {
    assert.ok(candidats.some((c) => c.id === id), id);
    assert.ok(x.membres.length > 0 && x.membres.length <= 5 && x.membres.every((m) => m.nom && m.role), id);
    assert.ok(x.sources.length > 0 && [...x.sources, ...(x.sources_matignon ?? [])].every((s) => s.media && https(s.url)), id);
    assert.equal(Boolean(x.matignon), Boolean(x.sources_matignon?.length), `${id} : Matignon sans source`);
  }
});
