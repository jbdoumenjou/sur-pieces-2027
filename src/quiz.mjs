import { placer, ZONES } from './axes.mjs';
import { classer, MIN_REPONSES, rangerProgrammes } from './score.mjs';

const donnees = JSON.parse(document.getElementById('donnees').textContent);
const zone = document.getElementById('quiz');
const reponses = {};
let index = 0;
let questions = [];

// Ordre tiré au sort à chaque visite, pour qu'aucun thème ne soit toujours en tête.
const melangees = [...donnees.questions];
for (let i = melangees.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [melangees[i], melangees[j]] = [melangees[j], melangees[i]];
}

/** Réponses aux questions des thèmes choisis. Les autres sont gardées, mais ne comptent pas. */
const retenues = () => Object.fromEntries(questions.filter((q) => reponses[q.id]).map((q) => [q.id, reponses[q.id]]));

function el(nom, attrs = {}, ...enfants) {
  const n = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== null) n.setAttribute(k, v);
  }
  n.append(...enfants.filter((e) => e !== null));
  return n;
}

function afficher(...noeuds) {
  zone.replaceChildren(...noeuds.filter((n) => n !== null && n !== 0));
  const titre = zone.querySelector('h2');
  titre.tabIndex = -1;
  titre.focus();
}

// Sur grand écran, le contexte est affiché à côté de la question, sauf si la personne l'a refermé.
const grandEcran = matchMedia('(min-width:70rem)');
let contexteVoulu = true;

function montrerQuestion() {
  const q = questions[index];
  const r = reponses[q.id];
  const repondre = (valeur) => {
    if (valeur === null) delete reponses[q.id];
    else reponses[q.id] = { valeur, important: zone.querySelector('#important').checked };
    index += 1;
    if (index < questions.length) montrerQuestion();
    else montrerResultats();
  };
  const bouton = (texte, valeur) =>
    el('button', { type: 'button', class: 'reponse', 'aria-pressed': String(r?.valeur === valeur && valeur !== null), onclick: () => repondre(valeur) }, texte);
  const nb = Object.keys(retenues()).length;
  afficher(el('div', { class: 'question' }, el('div', {},
    el('p', { class: 'etape' }, `Question ${index + 1} sur ${questions.length}`),
    el('ul', { class: 'tags', 'aria-label': 'Sujets' }, ...q.sujets.map((s) => el('li', {}, s))),
    el('progress', { max: questions.length, value: index, 'aria-label': 'Avancement du questionnaire' }),
    el('h2', { class: 'enonce' }, q.enonce),
    el('ul', { class: 'sens' }, el('li', {}, el('strong', {}, 'D’accord : '), q.accord), el('li', {}, el('strong', {}, 'Pas d’accord : '), q.desaccord)),
    el('div', { class: 'choix' }, bouton('D’accord', 1), bouton('Pas d’accord', -1), bouton('Passer', null)),
    el('p', {}, el('label', {}, el('input', { type: 'checkbox', id: 'important', checked: Boolean(r?.important) }), ' Ce sujet compte double pour moi'))),
    el('details', { class: 'contexte', open: grandEcran.matches && contexteVoulu, ontoggle: (ev) => { if (grandEcran.matches) contexteVoulu = ev.target.open; } }, el('summary', {}, 'Mieux comprendre : situation et arguments'),
      el('h3', {}, 'Aujourd’hui'), el('p', {}, q.aujourdhui),
      el('h3', {}, 'Les arguments pour'), el('p', {}, q.pour),
      el('h3', {}, 'Les arguments contre'), el('p', {}, q.contre),
      el('h3', {}, 'Le vote utilisé'), el('p', {}, q.contexte, ' ', el('a', { href: q.url }, `${q.chambre}, vote du ${q.date}`)),
      el('p', { class: 'doux' }, 'Sources : ', ...q.sources.flatMap((s, i) => [i ? ', ' : '', el('a', { href: s.url }, s.media)]))),
    el('p', { class: 'nav' },
      index > 0 ? el('button', { type: 'button', class: 'discret', onclick: () => { index -= 1; montrerQuestion(); } }, 'Question précédente') : null,
      nb >= MIN_REPONSES ? el('button', { type: 'button', class: 'discret', onclick: montrerResultats }, 'Voir mes résultats maintenant') : null)));
}

const libelle = (p) => (p === null || p === undefined ? 'Pas de vote exploitable' : p > 0.5 ? 'D’accord' : p < -0.5 ? 'Pas d’accord' : 'Partagé ou abstention');

function detail(e) {
  const lignes = questions.filter((q) => reponses[q.id]).map((q) =>
    el('tr', {}, el('th', { scope: 'row' }, el('a', { href: `votes.html#${q.id}` }, q.enonce)),
      el('td', {}, reponses[q.id].valeur === 1 ? 'D’accord' : 'Pas d’accord'), el('td', {}, libelle(e.positions[q.id]))));
  return el('details', {}, el('summary', {}, 'Comparer question par question'),
    el('div', { class: 'defile', tabindex: '0', role: 'region', 'aria-label': `Comparaison avec ${e.nom}` },
      el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Énoncé'), el('th', { scope: 'col' }, 'Vous'), el('th', { scope: 'col' }, 'Ses votes'))), el('tbody', {}, ...lignes))));
}

const etiquette = (c) => el('a', { class: `bloc bloc-${c.bloc}`, href: `candidats.html#pos-${c.id}`, 'aria-label': `${c.blocNom} : origine du classement de ${c.nom}` }, c.blocNom);

function carte(e) {
  const pct = Math.round(e.score * 100);
  const candidats = e.candidats.length
    ? el('p', {}, 'Candidature : ', ...e.candidats.flatMap((c, i) => [i ? ', ' : '', el('a', { href: `candidats.html#${c.id}` }, c.nom), ' ', etiquette(c)]))
    : e.soutien
      ? el('p', {}, 'Pas de candidature propre, soutien à ', el('a', { href: `candidats.html#${e.soutien.id}` }, e.soutien.nom), ' ', etiquette(e.soutien))
      : el('p', {}, 'Aucune candidature propre recensée.');
  return el('li', { class: 'carte' }, el('h4', {}, e.nom), candidats,
    el('p', { class: 'score' }, el('strong', {}, `${pct} %`), ` de proximité, sur ${e.communes} vote${e.communes > 1 ? 's' : ''} comparable${e.communes > 1 ? 's' : ''}`),
    el('meter', { min: 0, max: 100, value: pct, 'aria-label': `Proximité avec ${e.nom}` }), detail(e));
}

const s = (n) => (n > 1 ? 's' : '');

/** Compare les réponses au programme d'un candidat. Rend null si le programme ne tranche aucune des questions répondues. */
function comparerProgramme(c) {
  const lignes = questions.filter((q) => reponses[q.id] && donnees.programmes[q.id]?.[c.id]).map((q) => {
    const p = donnees.programmes[q.id][c.id];
    const constat = p.avis === 'nuance' ? 'En parle sans trancher' : (p.avis === 'accord') === (reponses[q.id].valeur === 1) ? 'Comme vous' : 'Pas comme vous';
    return { q, p, constat };
  });
  const nb = (x) => lignes.filter((l) => l.constat === x).length;
  const [oui, non, flou] = [nb('Comme vous'), nb('Pas comme vous'), nb('En parle sans trancher')];
  return oui || non ? { c, lignes, oui, non, flou } : null;
}

function programme({ c, lignes, oui, non, flou }) {
  return el('li', { class: 'carte' },
    el('h4', {}, el('a', { href: `candidats.html#${c.id}` }, c.nom), ' ', etiquette(c)),
    c.ancien ? el('p', { class: 'doux' }, c.ancien) : null,
    el('p', {}, `Comme vous sur ${oui} sujet${s(oui)}, pas comme vous sur ${non}.`, flou ? ` En parle sans trancher sur ${flou}.` : ''),
    el('details', {}, el('summary', {}, 'Lire les citations'),
      el('ul', { class: 'positions' }, ...lignes.map(({ q, p, constat }) => el('li', {}, q.enonce, el('br'), el('strong', {}, `${constat} : `), `«\u00a0${p.citation}\u00a0» `, el('a', { href: p.url }, 'Lire dans le texte'), p.note ? el('span', { class: 'doux' }, ` ${p.note}`) : null)))));
}

/** Place les réponses sur les grands axes, à côté des candidats. */
function axe(a) {
  const z = placer(a, Object.fromEntries(Object.entries(retenues()).map(([q, r]) => [q, r.valeur])));
  if (z === null) return null;
  return el('div', { class: 'carte' }, el('h4', {}, a.nom),
    el('p', { class: 'poles' }, el('span', {}, `← ${a.moins}`), el('span', { class: 'cache' }, ' / '), el('span', {}, `${a.plus} →`)),
    el('ol', { class: 'axe' }, ...ZONES.map((nom, i) => el('li', { class: i === z ? 'vous' : null },
      el('span', { class: 'zone' }, nom, el('span', { class: 'cote' }, ` : ${i === 2 ? 'votes dans les deux sens ou abstention' : i < 2 ? a.moins : a.plus}`)),
      el('ul', {}, i === z ? el('li', {}, el('strong', { class: 'moi' }, 'Vous')) : null,
        ...a.zones[i].map((c) => el('li', {}, el('a', { class: `qui bloc-${c.bloc}`, href: `candidats.html#${c.id}` },
          c.photo ? el('img', { src: `photos/${c.id}.webp`, alt: '', width: 32, height: 40 }) : el('span', { class: 'rond' }), el('span', {}, c.nom, c.prog ? '*' : '')))))))));
}

/** Date et adresse du site, puis réponses données : visibles seulement à l'impression. */
const enTeteImpression = () => el('p', { class: 'impression' }, `Sur pièces 2027, résultat du ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date())}. ${location.origin}${location.pathname}`);
function pourImpression() {
  return el('div', { class: 'impression' },
    el('h3', {}, 'Mes réponses'),
    el('ul', {}, ...questions.filter((q) => reponses[q.id]).map((q) => el('li', {}, `${q.enonce} `,
      el('strong', {}, `${reponses[q.id].valeur === 1 ? 'D’accord' : 'Pas d’accord'}${reponses[q.id].important ? ', compte double' : ''}`)))));
}

function montrerResultats() {
  const nb = Object.keys(retenues()).length;
  const reste = donnees.questions.length - questions.length;
  const recommencer = () => el('p', { class: 'nav' },
    reste ? el('button', { type: 'button', onclick: continuer }, `Continuer avec ${reste} autres questions`) : null,
    el('button', { type: 'button', class: 'discret', onclick: () => { index = 0; montrerQuestion(); } }, 'Revoir mes réponses'),
    el('button', { type: 'button', class: 'discret', onclick: montrerAccueil }, 'Changer de version ou de thèmes'));
  if (nb < MIN_REPONSES) {
    afficher(el('h2', {}, 'Pas assez de réponses'), el('p', {}, `Il faut au moins ${MIN_REPONSES} réponses pour une comparaison utile. Vous en avez donné ${nb}.`), recommencer());
    return;
  }
  const { classees, partielles, insuffisantes } = classer(donnees.entites, retenues());
  const axes = donnees.axes.map(axe).filter(Boolean);
  afficher(
    el('h2', {}, 'Vos proximités de vote'),
    enTeteImpression(),
    el('p', {}, `Calcul fait sur vos ${nb} réponses. Il compare vos avis à des votes passés. Les programmes sont présentés plus bas, à part. Un écart de quelques points n’est pas significatif.`),
    recommencer(),
    el('p', { class: 'nav' }, el('button', { type: 'button', class: 'discret', onclick: () => window.print() }, 'Imprimer ou enregistrer en PDF')),
    el('p', { class: 'doux ecran' }, 'Le résultat disparaît quand vous fermez la page. Le document contient vos réponses, donc vos opinions politiques : choisissez bien à qui vous l’envoyez.'),
    el('h3', {}, 'Vous et les candidats en un coup d’œil'),
    el('p', {}, axes.length ? 'Vos réponses sur les grands axes, d’après les votes. L’astérisque signale un candidat placé grâce à son programme.' : 'Vos réponses ne suffisent pas pour vous placer sur un axe. Répondez à plus de questions pour l’obtenir.'),
    axes.length ? el('div', { class: 'duo' }, ...axes) : null,
    axes.length && axes.length < donnees.axes.length ? el('p', { class: 'doux' }, `Il manque ${donnees.axes.length - axes.length} axe${s(donnees.axes.length - axes.length)}, faute de réponses sur ces sujets.`) : null,
    el('p', {}, el('a', { href: 'comparer.html' }, 'Voir la comparaison complète')),
    el('h3', {}, 'Formations présentes sur la plupart des votes'),
    el('ol', { class: 'resultats' }, ...classees.map(carte)),
    partielles.length ? el('div', {}, el('h3', {}, 'Comparaison partielle'),
      el('p', {}, 'Ces formations ou personnes étaient absentes d’une partie des votes. Leur score est moins solide : ne le comparez pas directement à ceux du dessus. Elles sont listées par ordre alphabétique.'),
      el('ul', { class: 'resultats' }, ...partielles.map(carte))) : null,
    insuffisantes.length ? el('div', {}, el('h3', {}, 'Trop peu de votes pour comparer'),
      el('ul', {}, ...insuffisantes.map((e) => el('li', {}, `${e.nom} : ${e.communes} vote${e.communes > 1 ? 's' : ''} comparable${e.communes > 1 ? 's' : ''} sur ${nb}`)))) : null,
    el('h3', {}, 'Et les programmes ?'),
    el('p', {}, 'Voici ce que disent les programmes sur les questions auxquelles vous avez répondu. Ils vont de celui qui a le plus de points communs avec vous à celui qui en a le moins. À égalité, celui qui a le moins de désaccords passe devant.'),
    el('p', { class: 'note' }, 'Attention : cet ordre avantage les programmes qui abordent beaucoup de nos questions. Celui de Jean-Luc Mélenchon en aborde le plus : il arrive souvent en haut, même avec des réponses données au hasard. Regardez aussi les désaccords.'),
    el('ol', { class: 'resultats programmes' }, ...rangerProgrammes(donnees.lus.map(comparerProgramme).filter(Boolean)).map(programme)),
    el('h3', {}, 'Les autres candidats'),
    el('p', {}, `${donnees.sansVotes.join(', ')} : pas de votes nationaux ou européens que l’on puisse leur attribuer. `, el('a', { href: 'candidats.html' }, 'Consultez leurs fiches et leurs programmes.')),
    pourImpression(),
    recommencer(),
  );
}

// Accueil : choix de la version. Les nœuds de la page sont gardés pour y revenir depuis les résultats.
const accueil = [...zone.childNodes];
const montrerAccueil = () => afficher(...accueil);
const cases = [...zone.querySelectorAll('input[name=theme]')];
const commencer = document.getElementById('commencer');
const basculer = document.getElementById('basculer');
const compte = document.getElementById('compte');
const themes = document.getElementById('themes');
const formules = [...zone.querySelectorAll('input[name=formule]')];

/** Questions de la version choisie : courte, complète ou par thèmes. */
function selection() {
  const formule = formules.find((f) => f.checked).value;
  if (formule === 'courte') return melangees.filter((q) => q.courte);
  if (formule === 'complete') return melangees;
  const choisis = cases.filter((c) => c.checked).map((c) => c.value);
  return melangees.filter((q) => choisis.includes(q.theme));
}

function maj() {
  themes.hidden = !formules.find((f) => f.value === 'themes').checked;
  const nb = selection().length;
  commencer.disabled = nb < MIN_REPONSES;
  compte.textContent = nb < MIN_REPONSES ? `${nb} question${s(nb)} : il en faut au moins ${MIN_REPONSES}, choisissez un thème de plus.` : `${nb} questions, environ ${Math.max(2, Math.round(nb / 4))} minutes`;
  basculer.textContent = cases.every((c) => c.checked) ? 'Tout décocher' : 'Tout cocher';
}

/** Va à la première question sans réponse, ou au début si tout est rempli. */
function reprendre() {
  index = Math.max(0, questions.findIndex((q) => !reponses[q.id]));
  montrerQuestion();
}

/** Passe à la version complète. Les questions déjà vues restent devant, avec leurs réponses. */
function continuer() {
  for (const f of formules) f.checked = f.value === 'complete';
  maj();
  const vues = questions.length;
  questions = [...questions, ...melangees.filter((q) => !questions.includes(q))];
  index = vues;
  montrerQuestion();
}

for (const c of [...cases, ...formules]) c.addEventListener('change', maj);
basculer.addEventListener('click', () => {
  const tout = !cases.every((c) => c.checked);
  for (const c of cases) c.checked = tout;
  maj();
});
commencer.addEventListener('click', () => { questions = selection(); reprendre(); });
maj();
