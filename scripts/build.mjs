import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { axes, BLOCS, candidats, entites, entourage, formations, nomComplet, photos, positionsCandidat, programmes, programmesEtVotes, questions, revirements, sansVotes, votes } from './donnees.mjs';
import { MIN_POSITIONS, placer, ZONES } from '../src/axes.mjs';
import { dossier } from './verification.mjs';
import { COUVERTURE_COMPLETE, COUVERTURE_PARTIELLE, MIN_REPONSES, MIN_VOTANTS_AN } from '../src/score.mjs';

const SORTIE = new URL('../dist/', import.meta.url);
const DEPOT = 'https://github.com/jbdoumenjou/sur-pieces-2027';
const SITE = 'https://jbdoumenjou.github.io/sur-pieces-2027/';
const MAJ = '27 décembre 2026';

const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dateFr = (d) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const lien = (url, texte) => `<a href="${e(url)}">${e(texte)}</a>`;

/** Version affichée en bas de page : le dernier commit et sa date. Vide si git est absent. */
function versionDuSite() {
  try {
    const [commit, date] = execFileSync('git', ['log', '-1', '--format=%h %cs', '--abbrev=7'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).trim().split(' ');
    return `Version ${commit} du ${dateFr(date)} · `;
  } catch {
    return '';
  }
}
const VERSION_SITE = versionDuSite();

const PAGES = [['index.html', 'Questionnaire'], ['comparer.html', 'Comparer'], ['candidats.html', 'Candidats'], ['programmes.html', 'Programmes'], ['votes.html', 'Votes'], ['methode.html', 'Méthode et sources']];

/** Empreinte des fichiers statiques, ajoutée à leurs adresses : une page n'est jamais affichée avec un ancien style. */
const STATIQUES = ['axes.mjs', 'fiches.mjs', 'filtre.mjs', 'quiz.mjs', 'score.mjs', 'style.css'];
const VERSION = createHash('sha256').update(STATIQUES.map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('')).digest('hex').slice(0, 10);
const versionner = (s) => s.replace(/((?:href|src)="|from '\.\/)([a-z]+\.(?:mjs|css))(?=["'])/g, `$1$2?v=${VERSION}`);
const LARGES = new Set(['index.html', 'comparer.html', 'candidats.html', 'programmes.html', 'votes.html']);
function page(fichier, titre, description, contenu, script = '') {
  const nav = PAGES.map(([f, t]) => `<li><a href="${f}"${f === fichier ? ' aria-current="page"' : ''}>${t}</a></li>`).join('');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${e(titre)}</title>
<meta name="description" content="${e(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sur pièces 2027">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${e(titre)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${SITE}${fichier === 'index.html' ? '' : fichier}">
<meta property="og:image" content="${SITE}partage.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Sur pièces 2027 : vos avis face aux votes réels des partis">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="style.css">
</head>
<body>
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="site"><div class="cadre"><a class="marque" href="index.html">Sur pièces 2027</a><nav aria-label="Principale"><ul>${nav}</ul></nav></div></header>
<main id="contenu" class="cadre${LARGES.has(fichier) ? ' large' : ' lecture'}">
${contenu}
</main>
<footer><div class="cadre"><p>Site personnel et bénévole, sans lien avec un parti ou une institution. Données vérifiées le ${MAJ}.</p><p>${lien(DEPOT, 'Code et données sur GitHub')} · ${lien(`${DEPOT}/issues/new/choose`, 'Signaler une erreur')}</p><p>${VERSION_SITE}${lien(`${DEPOT}/commits/main`, 'Liste des changements')}</p><p>Photos : Wikimedia Commons, auteur et licence indiqués sur chaque fiche.</p><p>Code et textes sous ${lien(`${DEPOT}/blob/main/LICENSE`, 'licence MIT')}. Votes : Assemblée nationale (Licence Ouverte) et HowTheyVote.eu (ODbL), voir ${lien(`${DEPOT}/blob/main/LICENSE-DATA.md`, 'la licence des données')}.</p></div></footer>
${script}
</body>
</html>
`;
}

const alpha = [...candidats].sort((a, b) => a.nom.replace(/^de /, '').localeCompare(b.nom.replace(/^de /, ''), 'fr'));
const positions = Object.fromEntries(candidats.map((c) => [c.id, positionsCandidat(c)]));
/** Candidats placés dans les cinq zones de chaque axe. `prog` : placement fondé en tout ou partie sur le programme. */
const axesPlaces = axes.map((a) => {
  const zones = ZONES.map(() => []);
  const absents = [];
  for (const c of alpha) {
    const z = placer(a, positions[c.id].valeurs);
    if (z === null) absents.push(nomComplet(c));
    else zones[z].push({ id: c.id, nom: c.nom, bloc: c.bloc.id, photo: Boolean(photos[c.id]), prog: Object.keys(a.questions).some((q) => positions[c.id].origine[q] === 'programme') });
  }
  return { ...a, zones, absents };
});
const ecarts = programmesEtVotes();
/** Précision affichée quand le texte cité n'est pas un programme pour 2027. */
const anciennete = (c) => (c.programme?.etat === 'ancien' ? `Programme de ${c.programme.titre.match(/20\d\d/)[0]}` : null);

const themes = [...new Set(questions.map((q) => q.theme))];
const courte = questions.filter((q) => q.courte);
const decouverte = questions.filter((q) => q.simple);
const minutes = (nb) => Math.max(2, Math.round(nb / 4));
const NOMBRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];
const nbAxes = NOMBRES[axes.length];
const tailles = axes.map((a) => Object.keys(a.questions).length);
const votesParAxe = `${NOMBRES[Math.min(...tailles)]} à ${NOMBRES[Math.max(...tailles)]}`;

// Accueil et questionnaire
const donneesQuiz = {
  questions: questions.map((q) => ({ id: q.id, theme: q.theme, courte: Boolean(q.courte), simple: q.simple, enonce: q.enonce, sujets: q.sujets, aujourdhui: q.aujourdhui, accord: q.accord, desaccord: q.desaccord, pour: q.pour, contre: q.contre, sources: q.sources, contexte: q.contexte, chambre: votes[q.scrutin].chambre, date: dateFr(votes[q.scrutin].date), url: votes[q.scrutin].url })),
  entites,
  sansVotes,
  axes: axesPlaces.map(({ absents, ...a }) => a),
  programmes,
  lus: alpha.filter((c) => c.programme).map((c) => ({ id: c.id, nom: nomComplet(c), bloc: c.bloc.id, blocNom: BLOCS[c.bloc.id], ancien: anciennete(c) })),
};
const accueil = page('index.html', 'Sur pièces 2027 : comparez vos avis aux votes des partis', 'Un questionnaire sur la présidentielle 2027 fondé sur les votes réels des partis à l’Assemblée et au Parlement européen.', `
<h1>Présidentielle 2027 : comparez vos avis aux votes réels des partis</h1>
<div class="accueil">
<div id="quiz">
<h2>${questions.length} questions sur ${themes.length} thèmes</h2>
<p>Chaque question correspond à un vote public de l’Assemblée nationale ou du Parlement européen. Pour chacune, vous voyez ce que change votre réponse, et vous pouvez ouvrir le contexte et les arguments des deux camps.</p>
<p>Vos réponses restent dans votre navigateur : rien n’est envoyé ni enregistré.</p>
<fieldset id="formules">
<legend>Choisissez votre version</legend>
<ul class="formules">
<li><label><input type="radio" name="formule" value="decouverte"> <span><strong>Découverte</strong> : ${decouverte.length} questions de la vie quotidienne, avec des mots simples. Idéale si vous suivez peu la politique.</span></label></li>
<li><label><input type="radio" name="formule" value="courte" checked> <span><strong>Courte</strong> : ${courte.length} questions, environ ${minutes(courte.length)} minutes. L’essentiel, sur tous les grands axes.</span></label></li>
<li><label><input type="radio" name="formule" value="complete"> <span><strong>Complète</strong> : ${questions.length} questions, environ ${minutes(questions.length)} minutes. Le résultat est plus solide.</span></label></li>
<li><label><input type="radio" name="formule" value="themes"> <span><strong>Par thèmes</strong> : vous choisissez les sujets qui comptent pour vous.</span></label></li>
</ul>
</fieldset>
<fieldset id="themes" hidden>
<legend>Choisissez vos thèmes</legend>
<ul class="themes">${themes.map((t, i) => {
  const nb = questions.filter((q) => q.theme === t).length;
  return `<li><label><input type="checkbox" name="theme" value="${e(t)}" data-nb="${nb}" id="theme-${i}" checked> ${e(t)} <span class="doux">(${nb})</span></label></li>`;
}).join('')}</ul>
<p><button type="button" class="discret petit" id="basculer">Tout décocher</button></p>
</fieldset>
<p id="compte" role="status">${courte.length} questions, environ ${minutes(courte.length)} minutes</p>
<p><button type="button" id="commencer">Commencer</button></p>
<noscript><p class="note">Le questionnaire a besoin de JavaScript. Les fiches des candidats et les votes restent consultables sans.</p></noscript>
<p class="note">Le résultat mesure une proximité avec des votes passés, puis montre à part ce que disent les programmes. Il ne dit pas pour qui voter.</p>
</div>
<section class="dates carte">
<h2>Les dates à retenir</h2>
<ul>
<li>Fin janvier 2027 : décret de convocation des électeurs. Les parrainages peuvent être envoyés dès le lendemain.</li>
<li>5 mars 2027 à 18 h : date limite pour réunir 500 parrainages.</li>
<li>11 avril 2027 : premier tour.</li>
<li>25 avril 2027 : second tour.</li>
</ul>
<p class="doux">Sources : ${lien('https://www.elysee.fr/emmanuel-macron/2026/12/23/communique-de-presse-1', 'Élysée, 23 décembre 2026')} et ${lien('https://www.touteleurope.eu/vie-politique-des-etats-membres/presidentielle-2027-qui-sont-les-candidats-deja-declares/', 'Toute l’Europe')}. Certains territoires d’outre-mer votent la veille.</p>
</section>
</div>`,
`<script type="application/json" id="donnees">${JSON.stringify(donneesQuiz).replace(/</g, '\\u003c')}</script>
<script type="module" src="quiz.mjs"></script>`);

// Candidats
const STATUTS = { declare: 'Candidature déclarée', annonce: 'Candidature annoncée, pas encore officialisée', possible: 'Candidature possible' };
const ETATS = {
  'condamnation-definitive': 'Condamnation définitive',
  'condamnation-non-definitive': 'Condamnation non définitive, recours en cours',
  'proces-a-venir': 'Procès à venir',
  enquete: 'Enquête en cours',
  'enquete-suite-inconnue': 'Enquête ouverte, suite inconnue',
  'condamnation-sans-recours-connu': 'Condamnation, aucun recours connu',
  'non-lieu-appel': 'Non-lieu, appel en cours',
  'sanction-disciplinaire': 'Sanction disciplinaire, pas une condamnation pénale',
  'decision-administrative': 'Décision administrative, pas une condamnation pénale',
  relaxe: 'Relaxe',
  'sans-poursuite': 'Dossier clos sans poursuite',
};
const PROGRAMMES = { parti: 'programme du parti, pas propre à 2027', complet: 'programme publié', partiel: 'programme partiel', ancien: 'ancien programme, celui de 2027 n’a pas été trouvé', site: 'site du parti, pas de programme 2027 trouvé' };

const FRANCEINFO = candidats.find((c) => c.id === 'becht').bloc.source.url;
/** Documents officiels sur le classement des partis. Les deux premiers portent sur la même circulaire. */
const CIRCULAIRE = 'https://www.interieur.gouv.fr/documentation/circulaires/documents-opposables.html';
const CIRCULAIRE_PDF = 'https://www.gossement-avocats.com/wp-content/uploads/2026/08/circulaire-Attribution-des-nuances-aux-candidats-des-elections-senatoriales-de-2026.pdf';
const CE = 'https://www.conseil-etat.fr/fr/arianeweb/CE/decision/';
const badge = (id) => `<span class="bloc bloc-${id}">${BLOCS[id]}</span>`;
const badgeLie = (c) => `<a class="bloc bloc-${c.bloc.id}" href="candidats.html#pos-${c.id}" aria-label="${BLOCS[c.bloc.id]} : origine du classement de ${e(nomComplet(c))}">${BLOCS[c.bloc.id]}</a>`;
const soi = (c) => `${c.soi.precision ? `${e(c.soi.precision)} ` : ''}« ${e(c.soi.citation)} »`;
const origine = (c) => (c.bloc.nuance ? `ministère de l’Intérieur, nuance « ${e(c.bloc.nuance)} »` : `parti ou candidat non cité par le ministère, placé par ${e(c.bloc.source.media)}`);
const positionnement = (c) => `<h3 id="pos-${c.id}">Positionnement politique</h3>
<p>${badge(c.bloc.id)} ${c.bloc.nuance
    ? `Classement officiel, nuance « ${e(c.bloc.nuance)} ». Source : ${lien(CIRCULAIRE_PDF, 'circulaire du ministère de l’Intérieur, août 2026')}`
    : `Non cité par la grille officielle. Placement de ${lien(c.bloc.source.url, c.bloc.source.media)}`}.</p>
${c.bloc.note ? `<p>${e(c.bloc.note)}</p>` : ''}
<p><strong>Se définit ainsi :</strong> ${soi(c)} <span class="doux">Source : ${lien(c.soi.url, c.soi.media)}.</span></p>`;
const affaire = (a) => `<div class="affaire"><h4>${e(a.titre)}</h4>
<p><span class="etat">${ETATS[a.etat]}.</span> ${e(a.resume)}${a.position ? ` ${e(a.position)}` : ''}</p>
<p class="doux">Source${a.sources.length > 1 ? 's' : ''} : ${a.sources.map((s) => lien(s.url, s.media)).join(', ')}</p></div>`;

function votesUtilises(c) {
  if (c.lien_votes) return e(c.lien_votes);
  const f = formations.find((x) => x.id === c.formation);
  if (!f) return 'Aucun vote national ou européen attribuable. Ce candidat n’apparaît pas dans le classement du questionnaire.';
  return `${e(f.nom)}. ${f.note ? e(f.note) : ''}`;
}

const AVIS = { accord: 'D’accord', desaccord: 'Pas d’accord', nuance: 'En parle sans trancher' };
const citation = (p) => `« ${e(p.citation)} » ${lien(p.url, 'Lire dans le texte')}${p.note ? ` <span class="doux">${e(p.note)}</span>` : ''}`;
function positionsDe(c) {
  const l = questions.filter((q) => programmes[q.id]?.[c.id]);
  if (!l.length) return c.programme ? `<p>Aucune position trouvée dans ce texte sur nos ${questions.length} questions.</p>` : '';
  return `<details><summary>${l.length} position${l.length > 1 ? 's' : ''} trouvée${l.length > 1 ? 's' : ''} sur nos ${questions.length} questions</summary><ul class="positions">${l.map((q) => `<li><a href="programmes.html#${q.id}">${e(q.enonce)}</a><br><strong>${AVIS[programmes[q.id][c.id].avis]} :</strong> ${citation(programmes[q.id][c.id])}</li>`).join('')}</ul></details>`;
}
/** Les axes d'un candidat en cinq points, lisibles d'un coup d'œil. */
function profil(c) {
  const connus = axes.map((a) => [a, placer(a, positions[c.id].valeurs)]);
  const inconnus = connus.filter(([, z]) => z === null).map(([a]) => a.nom);
  const reste = !inconnus.length ? '' : `<p class="pole inconnus">${inconnus.length === axes.length ? `Position inconnue sur les ${axes.length} grands axes.` : `Position inconnue ou trop partielle : ${e(inconnus.join(', '))}.`}</p>`;
  if (inconnus.length === axes.length) return reste;
  return `<ul class="profil">${connus.filter(([, z]) => z !== null).map(([a, z]) => {
    const texte = z === 2 ? 'Partagé' : `${ZONES[z]} : ${(z < 2 ? a.moins : a.plus).replace(/^./, (l) => l.toLowerCase())}`;
    return `<li><strong>${e(a.nom)}</strong><span class="piste" aria-hidden="true">${ZONES.map((_, i) => `<span${i === z ? ' class="ici"' : ''}></span>`).join('')}</span><span class="pole">${e(texte)}</span></li>`;
  }).join('')}</ul>${reste}`;
}
/** Deux positions datées, chacune avec sa source, et l'explication donnée. */
const etape = (x) => `<div><p class="date">${e(x.date)}</p><p>${e(x.texte)}${x.citation ? `${/['’]$/.test(x.texte) ? '' : ' '}« ${e(x.citation)} »` : ''}</p><p class="doux">Source : ${lien(x.url, x.media)}</p></div>`;
const revirement = (r) => `<div class="avant-apres">${etape(r.avant)}${etape(r.apres)}</div>${r.explication ? `<p><strong>Explication :</strong> ${e(r.explication)}</p>` : ''}`;
const revirementsDe = (c) => {
  const l = revirements.filter((r) => r.candidat === c.id);
  return l.length ? `<h3>Changements de position</h3>\n${l.map((r) => `<h4>${e(r.sujet)}</h4>\n${revirement(r)}`).join('\n')}` : '';
};
const portrait = (c) => photos[c.id]
  ? `<img class="portrait" src="photos/${c.id}.webp" alt="Portrait : ${e(nomComplet(c))}" width="320" height="400" loading="lazy">`
  : `<span class="portrait sans-photo" aria-hidden="true">${e(c.prenom[0] + c.nom.replace(/^de /, '')[0])}</span>`;
const creditPhoto = (c) => {
  const p = photos[c.id];
  return p ? `<p class="doux credit">Photo de ${p.annee}, recadrée : ${lien(p.url, p.auteur)}, ${lien(p.url_licence, p.licence)}.</p>` : '<p class="doux credit">Pas de photo libre de droits trouvée.</p>';
};
const sourcesDe = (l) => `<p class="doux">Source${l.length > 1 ? 's' : ''} : ${l.map((s) => lien(s.url, s.media)).join(', ')}</p>`;
const entourageDe = (c) => {
  const x = entourage[c.id];
  return `<h3>Entourage</h3>
${x ? `<ul class="equipe">${x.membres.map((m) => `<li><strong>${e(m.nom)}</strong><br>${e(m.role)}</li>`).join('')}</ul>${sourcesDe(x.sources)}` : `<p>Aucun proche ou responsable trouvé dans une source fiable au ${MAJ}.</p>`}
<p><strong>Premier ministre en cas de victoire :</strong> ${x?.matignon ? `${e(x.matignon)}</p>${sourcesDe(x.sources_matignon)}` : 'aucun nom annoncé, à notre connaissance.</p>'}`;
};
const pluriel = (n, mot, s = `${mot}s`) => `${n} ${n > 1 ? s : mot}`;
/** Ce que contient la fiche, visible sans l'ouvrir. */
const resume = (c) => [
  c.affaires?.length ? `Justice : ${pluriel(c.affaires.length, 'dossier')}` : 'Justice : rien trouvé',
  `Programme : ${pluriel(questions.filter((q) => programmes[q.id]?.[c.id]).length, 'position')}`,
  ...(revirements.some((r) => r.candidat === c.id) ? [pluriel(revirements.filter((r) => r.candidat === c.id).length, 'changement de position', 'changements de position')] : []),
];
const partie = (html) => `<section>${html}</section>`;
const fiches = `<div class="tuiles">${alpha.map((c) => `<article class="carte tuile" id="${c.id}">
<header class="identite">${portrait(c)}<div><h2>${e(nomComplet(c))}</h2><p>${e(c.parti)}</p><p>${badgeLie(c)}</p><p class="doux">${STATUTS[c.statut]}</p></div></header>
${profil(c)}
<ul class="resume">${resume(c).map((x) => `<li>${e(x)}</li>`).join('')}</ul>
<details class="fiche"><summary>Voir la fiche<span class="cache"> de ${e(nomComplet(c))}</span></summary><div class="colonnes">
${partie(positionnement(c) + (c.precision ? `<p>${e(c.precision)}</p>` : ''))}
${partie(entourageDe(c))}
${partie(`<h3>Votes et programme</h3>
<p><strong>Votes utilisés :</strong> ${votesUtilises(c)}</p>
<p><strong>Programme :</strong> ${c.programme ? `${lien(c.programme.url, c.programme.titre)} (${PROGRAMMES[c.programme.etat]})` : `aucun trouvé au ${MAJ}.`}</p>
${positionsDe(c)}`)}
${revirementsDe(c) ? partie(revirementsDe(c)) : ''}
${partie(`<h3>Justice</h3>
${c.affaires ? `${c.affaires_note ? `<p class="note">${e(c.affaires_note)}</p>` : ''}${c.affaires.map(affaire).join('\n')}` : `<p>Aucune procédure trouvée dans la presse consultée au ${MAJ}. Cela ne prouve pas qu’il n’en existe pas.</p>`}`)}
</div>${creditPhoto(c)}</details>
</article>`).join('\n')}</div>`;

const pageCandidats = page('candidats.html', 'Candidats à la présidentielle 2027', 'Parti, programme, parrainages et affaires judiciaires sourcées des candidats à la présidentielle 2027.', `
<h1>Les candidats</h1>
<p>${candidats.length} personnalités, par ordre alphabétique. La liste suit celle de ${lien('https://www.touteleurope.eu/vie-politique-des-etats-membres/presidentielle-2027-qui-sont-les-candidats-deja-declares/', 'Toute l’Europe, mise à jour le 24 décembre 2026')}. Franceinfo recense aussi des candidats moins connus, 37 au total au 18 décembre. La liste officielle sera arrêtée par le Conseil constitutionnel.</p>
<p class="note"><strong>Parrainages :</strong> la collecte n’a pas commencé. Aucun candidat n’a donc encore de signature validée.</p>
<p class="note"><strong>Présomption d’innocence :</strong> une personne visée par une enquête, renvoyée en procès ou dont la condamnation n’est pas définitive est présumée innocente.</p>
<nav class="familles" aria-label="Candidats par famille politique">
${Object.keys(BLOCS).map((b) => `<div><p>${badge(b)}</p><ul>${alpha.filter((c) => c.bloc.id === b).map((c) => `<li><a href="#${c.id}">${e(nomComplet(c))}</a></li>`).join('')}</ul></div>`).join('\n')}
</nav>
<p class="doux">Familles politiques : grille du ${lien(CIRCULAIRE, 'ministère de l’Intérieur')} d’août 2026 (${lien(CIRCULAIRE_PDF, 'copie du texte')}). Elle cite les partis de ${candidats.filter((c) => c.bloc.nuance).length} candidats. Les autres sont placés par ${lien(FRANCEINFO, 'franceinfo')}, ou par ${lien(candidats.find((c) => c.id === 'bertrand').bloc.source.url, 'ici')} pour Xavier Bertrand. ${'<a href="methode.html#familles">En savoir plus</a>'}.</p>
<details class="ecarts"><summary>Comparer le classement et la façon dont chacun se définit</summary>
<section class="defile" tabindex="0" aria-label="Classement et auto-définition des candidats"><table>
<thead><tr><th scope="col">Candidat</th><th scope="col">Classement</th><th scope="col">Se définit ainsi</th></tr></thead>
<tbody>${alpha.map((c) => `<tr><th scope="row"><a href="#${c.id}">${e(nomComplet(c))}</a></th><td>${badge(c.bloc.id)}<br><span class="doux">${origine(c)}</span></td><td>${soi(c)} <span class="doux">${lien(c.soi.url, c.soi.media)}</span></td></tr>`).join('\n')}</tbody></table></section></details>
${fiches}`, '<script type="module" src="fiches.mjs"></script>');

const filtre = (singulier, pluriel) => `<div id="filtre" data-singulier="${singulier}" data-pluriel="${pluriel}"><p id="filtre-titre">Afficher un seul sujet :</p><div class="choix" role="group" aria-labelledby="filtre-titre">${['Tous', ...[...new Set(questions.flatMap((q) => q.sujets))].sort((a, b) => a.localeCompare(b, 'fr'))].map((s) => `<button type="button" class="discret petit" disabled>${e(s)}</button>`).join('')}</div><p role="status" class="doux">${questions.length} ${pluriel}.</p><noscript><p>Le filtre a besoin de JavaScript.</p></noscript></div>`;

// Votes
const ligneVote = (f, v) => {
  const c = v.formations[f.id];
  return c && c.pour + c.contre + c.abstention ? `<tr><th scope="row">${e(f.nom)}</th><td class="n">${c.pour}</td><td class="n">${c.contre}</td><td class="n">${c.abstention}</td></tr>` : '';
};
const fTriees = [...formations].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
const POS = { pour: 'pour', contre: 'contre', abstention: 'abstention' };
const blocQuestion = (q) => `<ul class="tags" aria-label="Sujets">${q.sujets.map((s) => `<li>${e(s)}</li>`).join('')}</ul>
<p>${e(q.aujourdhui)}</p>
<ul><li><strong>D’accord :</strong> ${e(q.accord)}</li><li><strong>Pas d’accord :</strong> ${e(q.desaccord)}</li></ul>
<details><summary>Arguments des deux camps et sources</summary>
<p><strong>Pour :</strong> ${e(q.pour)}</p>
<p><strong>Contre :</strong> ${e(q.contre)}</p>
<p class="doux">Sources : ${q.sources.map((s) => lien(s.url, s.media)).join(', ')}</p></details>`;
const blocVote = (q) => {
  const v = votes[q.scrutin];
  const perso = candidats.filter((c) => v.personnes[c.id]).map((c) => `${e(nomComplet(c))} (${POS[v.personnes[c.id]]})`);
  return `<article class="carte" id="${q.id}" data-sujets="${e(q.sujets.join('|'))}">
<h3>${e(q.enonce)}</h3>
${blocQuestion(q)}
<h4>Le vote utilisé</h4>
<p>${e(q.contexte)}</p>
<p>${lien(v.url, `${v.chambre}, vote du ${dateFr(v.date)}`)} : ${v.adopte ? 'adopté' : 'rejeté'}. ${q.sens === 1 ? 'Voter « pour » correspond à être d’accord avec l’énoncé.' : '<strong>Attention :</strong> voter « pour » correspond ici à être en désaccord avec l’énoncé.'}</p>
<section class="defile" tabindex="0" aria-label="Détail du vote : ${e(q.enonce)}"><table>
<thead><tr><th scope="col">Formation</th><th scope="col">Pour</th><th scope="col">Contre</th><th scope="col">Abstention</th></tr></thead>
<tbody>${fTriees.map((f) => ligneVote(f, v)).join('')}</tbody></table></section>
<p class="doux"><a href="programmes.html#${q.id}">Voir ce que disent les programmes</a></p>
${perso.length ? `<p class="doux">Votes personnels de candidats : ${perso.join(', ')}.</p>` : ''}
</article>`;
};
const pageVotes = page('votes.html', 'Les votes utilisés, parti par parti', 'Le détail des votes de chaque parti à l’Assemblée nationale et au Parlement européen utilisés dans le questionnaire.', `
<h1>Les votes, parti par parti</h1>
<p>Voici les ${questions.length} votes utilisés dans le questionnaire. Au Parlement européen, seuls les eurodéputés français sont comptés. Les absents n’apparaissent pas.</p>
${filtre('vote affiché', 'votes affichés')}
${themes.map((t) => `<section class="groupe"><h2>${e(t)}</h2>\n<div class="grille">${questions.filter((q) => q.theme === t).map(blocVote).join('\n')}</div></section>`).join('\n')}`, '<script type="module" src="filtre.mjs"></script>');

// Programmes
const lus = alpha.filter((c) => c.programme);
const blocProgrammes = (q) => {
  const p = programmes[q.id] ?? {};
  const muets = lus.filter((c) => !p[c.id]);
  return `<article class="carte" id="${q.id}" data-sujets="${e(q.sujets.join('|'))}">
<h3>${e(q.enonce)}</h3>
<ul class="tags" aria-label="Sujets">${q.sujets.map((s) => `<li>${e(s)}</li>`).join('')}</ul>
${Object.entries(AVIS).map(([id, nom]) => {
    const l = lus.filter((c) => p[c.id]?.avis === id);
    return l.length ? `<h4>${nom} (${l.length})</h4><ul class="positions">${l.map((c) => `<li><a href="candidats.html#${c.id}">${e(nomComplet(c))}</a> ${badgeLie(c)}${anciennete(c) ? ` <span class="doux">${anciennete(c)}</span>` : ''}<br>${citation(p[c.id])}</li>`).join('')}</ul>` : '';
  }).join('\n')}
<details><summary>Rien trouvé dans ${muets.length} programmes sur ${lus.length}</summary><p>${muets.map((c) => e(nomComplet(c))).join(', ')}.</p></details>
<p class="doux"><a href="votes.html#${q.id}">Voir le contexte et le vote des partis</a></p>
</article>`;
};
const pageProgrammes = page('programmes.html', 'Ce que disent les programmes, sujet par sujet', 'Les positions des candidats à la présidentielle 2027 dans leurs programmes, avec une citation exacte et un lien pour chacune.', `
<h1>Ce que disent les programmes</h1>
<p>Pour chaque question, voici les candidats dont le programme prend position, avec la phrase exacte et son lien. Nous avons lu ${lus.length} textes, à jour au ${MAJ}.</p>
<p class="note"><strong>À savoir :</strong> beaucoup de programmes sont encore partiels. « Rien trouvé » ne veut pas dire que le candidat n’a pas d’avis. Les textes de Marine Le Pen (2024), François Asselineau (2022) et Jean Lassalle (2022) sont anciens, faute de programme 2027 trouvé.</p>
${filtre('question affichée', 'questions affichées')}
${themes.map((t) => `<section class="groupe"><h2>${e(t)}</h2>\n<div class="grille">${questions.filter((q) => q.theme === t).map(blocProgrammes).join('\n')}</div></section>`).join('\n')}`, '<script type="module" src="filtre.mjs"></script>');

// Comparer
const puce = (x) => `<li><a class="qui bloc-${x.bloc}" href="candidats.html#${x.id}">${x.photo ? `<img src="photos/${x.id}.webp" alt="" width="32" height="40" loading="lazy">` : '<span class="rond"></span>'}<span>${e(x.nom)}${x.prog ? '<span aria-hidden="true">*</span><span class="cache"> (d’après son programme)</span>' : ''}</span></a></li>`;
const blocAxe = (a) => `<section class="carte" id="axe-${a.id}"><h3>${e(a.nom)}</h3>
<p class="poles"><span>← ${e(a.moins)}</span><span class="cache"> / </span><span>${e(a.plus)} →</span></p>
<ol class="axe">${ZONES.map((z, i) => `<li><span class="zone">${z}<span class="cote"> : ${i === 2 ? 'votes dans les deux sens ou abstention' : e(i < 2 ? a.moins : a.plus)}</span></span><ul>${a.zones[i].map(puce).join('')}</ul></li>`).join('')}</ol>
<details><summary>Sur quoi repose cet axe</summary><ul>${Object.keys(a.questions).map((id) => `<li><a href="votes.html#${id}">${e(questions.find((q) => q.id === id).enonce)}</a></li>`).join('')}</ul>
<p>Pas assez de positions connues : ${a.absents.map(e).join(', ')}.</p></details></section>`;
const colonnes = Object.keys(BLOCS).flatMap((b) => alpha.filter((c) => c.bloc.id === b && Object.keys(positions[c.id].valeurs).length >= MIN_REPONSES));
const CASES = { oui: ['+', 'd’accord'], non: ['−', 'pas d’accord'], mi: ['=', 'partagé ou abstention'] };
function caseDamier(c, q) {
  const v = positions[c.id].valeurs[q.id];
  if (v === undefined) return '<td class="k"><span class="cache">inconnu</span></td>';
  const k = v > 0.5 ? 'oui' : v < -0.5 ? 'non' : 'mi';
  const prog = positions[c.id].origine[q.id] === 'programme';
  return `<td class="k k-${k}" title="${e(nomComplet(c))} : ${CASES[k][1]}${prog ? ' (programme)' : ''}"><span aria-hidden="true">${CASES[k][0]}${prog ? '*' : ''}</span><span class="cache">${CASES[k][1]}${prog ? ', programme' : ''}</span></td>`;
}
const pageComparer = page('comparer.html', 'Comparer les candidats en un coup d’œil', `Les candidats à la présidentielle 2027 placés sur ${nbAxes} grands axes, puis sur chaque sujet, d’après leurs votes et leurs programmes.`, `
<h1>Les candidats en un coup d’œil</h1>
<p>Chaque candidat est placé d’après ses propres votes quand ils sont connus, sinon d’après ceux de son parti. À défaut, nous utilisons son programme : son nom porte alors un astérisque (*). La couleur indique ${'<a href="methode.html#familles">sa famille politique</a>'}.</p>
<h2>Les ${nbAxes} grands axes</h2>
<div class="duo">${axesPlaces.map(blocAxe).join('\n')}</div>
<p class="note"><strong>À savoir :</strong> chaque axe résume seulement ${votesParAxe} votes. Il aide à se repérer, il ne remplace pas le détail. Il faut au moins ${MIN_POSITIONS} positions connues pour y figurer.</p>
<h2 id="damier">Sujet par sujet</h2>
<p>Une colonne par candidat, une ligne par sujet. Deux colonnes qui se ressemblent signalent des positions proches. Seuls figurent les candidats dont au moins ${MIN_REPONSES} positions sont connues.</p>
<ul class="legende"><li><span class="k k-oui">+</span> D’accord</li><li><span class="k k-non">−</span> Pas d’accord</li><li><span class="k k-mi">=</span> Partagé ou abstention</li><li><span class="k"></span> Inconnu</li></ul>
<section class="defile" tabindex="0" aria-label="Positions des candidats sujet par sujet"><table class="damier">
<thead><tr><th scope="col">Sujet</th>${colonnes.map((c) => `<th scope="col"><a class="bloc bloc-${c.bloc.id}" href="candidats.html#${c.id}">${e(c.nom)}</a></th>`).join('')}</tr></thead>
${themes.map((t) => `<tbody><tr class="theme"><th scope="rowgroup" colspan="${colonnes.length + 1}">${e(t)}</th></tr>${questions.filter((q) => q.theme === t).map((q) => `<tr><th scope="row"><a href="votes.html#${q.id}">${e(q.court)}</a></th>${colonnes.map((c) => caseDamier(c, q)).join('')}</tr>`).join('')}</tbody>`).join('\n')}
</table></section>
<h2 id="revirements">Changements de position</h2>
<p>Ils ont dit une chose, puis l’inverse, ou ont agi autrement. Changer d’avis n’est pas une faute en soi : les dates, les mots exacts et l’explication connue sont là pour vous laisser juger.</p>
<div class="grille">${alpha.filter((c) => revirements.some((r) => r.candidat === c.id)).map((c) => `<section class="carte"><h3>${e(nomComplet(c))} ${badgeLie(c)}</h3>${revirements.filter((r) => r.candidat === c.id).map((r) => `<details><summary>${e(r.sujet)}</summary>${revirement(r)}</details>`).join('\n')}</section>`).join('\n')}</div>
<p class="note"><strong>Cette liste n’est pas complète.</strong> Un candidat absent n’est pas forcément plus constant. Les plus connus et les plus anciens en politique sont davantage suivis par la presse. ${'<a href="methode.html#revirements">Comment nous les choisissons</a>'}.</p>
<h3>Programmes et votes se contredisent-ils ?</h3>
<p>Nous avons comparé les deux quand c’était possible, soit ${ecarts.total} cas. Résultat : ${ecarts.opposes.length ? `${ecarts.opposes.length} opposition${ecarts.opposes.length > 1 ? 's' : ''} directe${ecarts.opposes.length > 1 ? 's' : ''} (${ecarts.opposes.map(([c, q]) => `${e(nomComplet(c))}, ${e(q.court)}`).join(' ; ')})` : 'aucune opposition directe'}. ${ecarts.partages.length ? `Vote partagé ou abstention malgré un programme clair : ${ecarts.partages.map(([c, q]) => `${e(nomComplet(c))}, <a href="votes.html#${q.id}">${e(q.court)}</a>`).join(' ; ')}.` : ''}</p>`);

const verif = dossier(ETATS, MAJ);

// Méthode
const pageMethode = page('methode.html', 'Méthode, sources et limites', 'Comment la proximité est calculée, d’où viennent les données et quelles sont les limites.', `
<h1>Méthode, sources et limites</h1>
<h2>Le calcul</h2>
<ol>
<li>Pour chaque vote, la position d’une formation va de −1 (tous contre) à +1 (tous pour). Un groupe divisé ou qui s’abstient se situe entre les deux.</li>
<li>Votre réponse vaut +1 ou −1. Plus elle est proche de la position de la formation, plus l’accord est élevé, de 0 à 100 %.</li>
<li>Le score est la moyenne de ces accords. Un sujet marqué important compte double, une question passée ne compte pas.</li>
<li>Il faut au moins ${MIN_REPONSES} réponses. Une formation est classée si elle a voté sur au moins ${COUVERTURE_COMPLETE * 100} % de vos sujets. Entre ${COUVERTURE_PARTIELLE * 100} et ${COUVERTURE_COMPLETE * 100} %, son score apparaît à part, sans classement. En dessous, aucun score n’est donné.</li>
<li>À l’Assemblée, un vote auquel moins de ${MIN_VOTANTS_AN} députés d’un groupe ont participé n’est pas retenu pour ce groupe.</li>
</ol>
<p>Pourquoi séparer ? Un score calculé sur peu de votes varie davantage. Dans nos simulations avec des réponses tirées au hasard, les formations souvent absentes arrivaient en tête bien plus souvent que les autres, sans raison politique.</p>
<h2 id="axes">Les ${nbAxes} axes</h2>
<p>Il n’existe pas de liste officielle d’axes politiques. Pour choisir les sujets, nous sommes partis des missions du budget de l’État, le découpage voté chaque année par le Parlement : ${lien('https://www.senat.fr/rap/l25-139-313/l25-139-3132.html', 'Enseignement scolaire')}, ${lien('https://www.senat.fr/rap/l25-139-327/l25-139-3274.html', 'Santé')}, ${lien('https://www.senat.fr/rap/l25-139-37/l25-139-37.html', 'Culture')}, etc. Les arts, les spectacles et les médias publics sont regroupés avec la culture. Les deux extrémités de chaque axe sont notre choix.</p>
<table><thead><tr><th scope="col">Axe</th><th scope="col">Votes utilisés</th></tr></thead><tbody>${axes.map((a) => `<tr><th scope="row"><strong>${e(a.nom)}</strong></th><td>${Object.keys(a.questions).map((id) => `<a href="votes.html#${id}">${e(questions.find((q) => q.id === id).court)}</a>`).join(', ')}</td></tr>`).join('')}</tbody></table>
<p>Chaque axe fait la moyenne de ${votesParAxe} votes choisis parce qu’ils vont dans le même sens. Au-delà de 75 % dans une direction, la position est dite « nettement » marquée, entre 25 et 75 % « plutôt », en dessous « partagée ».</p>
<p>Nous n’avons pas choisi une carte à deux dimensions, comme les boussoles politiques. Elle oblige à mélanger des sujets sans rapport, et ${lien('https://research-portal.uu.nl/en/publications/visualizing-opinion-space-in-voting-advice-applications-a-user-st/', 'une étude')} montre qu’une carte de ce type peut être plus difficile à interpréter.</p>
<p>Des sujets sont absents des axes parce que leur sens est ambigu. Exemple : La France insoumise a voté la suppression des zones à faibles émissions, avec la droite. Compter ce vote comme un refus de l’écologie serait trompeur. De même, elle s’est abstenue sur les places réservées aux boursiers, car elle juge la mesure trop faible. Sur les droits, voter contre un texte européen peut aussi vouloir dire que la décision doit rester nationale. Le vote sur l’antisémitisme à l’université est hors des axes : tous les groupes disent le combattre, leur désaccord porte sur les sanctions. Tous ces votes figurent dans le ${'<a href="comparer.html#damier">tableau sujet par sujet</a>'}.</p>
<h2 id="decouverte">La version Découverte</h2>
<p>Elle s’adresse aux personnes qui suivent peu la politique. Elle pose ${decouverte.length} questions avec des mots simples. Les votes et le calcul sont les mêmes que dans les autres versions.</p>
<p>Questions retenues : ${decouverte.map((q) => `<a href="votes.html#${q.id}">${e(q.simple.titre)}</a>`).join(', ')}.</p>
<ul>
<li><strong>Une question simplifiée perd des nuances.</strong> La question détaillée, le vote et les sources restent accessibles sous chaque question.</li>
<li><strong>« Je ne sais pas » est une vraie réponse.</strong> Elle affiche un exemple, puis permet de passer. Une question passée ne compte pas.</li>
<li><strong>Le résultat n’a ni classement ni pourcentage.</strong> Il montre les trois partis les plus proches, ou plus en cas d’égalité, par ordre alphabétique. Un candidat sans groupe peut y figurer si ses votes personnels sont assez nombreux. Avec des réponses au hasard, les deux premiers ont moins de cinq points d’écart dans 62 % des cas : un podium serait trompeur.</li>
<li><strong>Les partis n’ont pas tous la même chance de ressortir.</strong> Avec des réponses au hasard, chacun apparaît parmi les partis affichés dans 29 % (Parti socialiste) à 40 % des cas (La France insoumise). Un test vérifie qu’en répondant comme une formation classée, on la retrouve en tête.</li>
<li><strong>Les axes ne sont pas affichés</strong>, car il faut au moins deux votes par axe.</li>
</ul>
<h2 id="courte">La version courte</h2>
<p>Elle contient ${courte.length} questions, dont deux par axe : c’est le minimum pour vous placer sur les ${nbAxes} axes. Nous avons cherché par calcul les combinaisons qui distinguent le mieux les formations, puis gardé celle dont les questions sont les plus faciles à comprendre. Un test vérifie qu’en répondant comme une formation classée, on la retrouve en tête.</p>
<p>Questions retenues : ${courte.map((q) => `<a href="votes.html#${q.id}">${e(q.court)}</a>`).join(', ')}.</p>
<p>Des sujets importants n’y sont pas, comme la fin de vie ou le nucléaire, et un score sur ${courte.length} questions est moins précis qu’un score sur ${questions.length}. À la fin, vous pouvez continuer avec les autres questions sans perdre vos réponses.</p>
<h2 id="revirements">Les changements de position</h2>
<p>Nous gardons un cas si deux positions du même candidat, sur le même sujet, sont datées et rapportées par un média. La citation exacte est vérifiée dans l’article. Nous ajoutons l’explication du candidat quand nous l’avons trouvée.</p>
<p>Nous ne déduisons pas une contradiction nous-mêmes. Exemple : voter pour un pesticide et se dire défenseur des animaux peut sembler incohérent, mais ce lien est une opinion. Pour trouver des pistes, nous avons utilisé ${lien('https://verif2027.github.io/', 'Vérif 2027')} et ${lien('https://www.data.gouv.fr/datasets/presidentielle-2027-positions-sourcees-silences-et-revirements-des-candidats-boussole-electorale-swipe-your-president', 'les données de Swipe Your President')}, puis lu les articles d’origine.</p>
<h2 id="entourage">L’entourage des candidats</h2>
<p>Nous citons cinq personnes au plus par candidat : direction de campagne, direction du parti ou proches nommés par un média ou par le site du parti. Ces équipes changent souvent, la date de la source est indiquée quand elle est connue.</p>
<p>Nous ne faisons aucun pronostic sur le futur Premier ministre. Un nom n’est donné que si le candidat l’a annoncé.</p>
<h2>Les photos</h2>
<p>Elles viennent de Wikimedia Commons, sous licence libre ou réutilisable, et sont recadrées au même format. L’auteur et la licence figurent en bas de chaque fiche. ${candidats.length - Object.keys(photos).length} candidats n’ont pas de photo libre trouvée.</p>
<h2>Les limites à connaître</h2>
<ul>
<li><strong>Le choix des votes est un choix humain.</strong> Prendre d’autres votes changerait les résultats. La liste est publique et chacun peut en proposer d’autres.</li>
<li><strong>Les formations isolées ressortent plus.</strong> Quand plusieurs partis votent de façon proche, ils se partagent la première place. Avec des réponses au hasard, le Rassemblement national arrive premier dans 24 % des cas et Renaissance dans 6 %, car ses votes ressemblent beaucoup à ceux du MoDem et d’Horizons. Regardez donc l’ensemble des scores, pas seulement le premier.</li>
<li><strong>Un vote ne dit pas pourquoi.</strong> Un parti peut rejeter un texte qu’il juge trop faible, ou à cause d’un autre article. Nos énoncés résument parfois un texte plus large.</li>
<li><strong>Un parti n’est pas un candidat.</strong> Le candidat peut s’écarter des votes de son groupe.</li>
<li><strong>Un vote passé n’est pas un programme.</strong> Un parti peut changer d’avis. Comparez avec la page ${'<a href="programmes.html">Programmes</a>'}.</li>
<li><strong>Le Sénat manque pour l’instant</strong>, comme certains sujets, par exemple les transports ou la fiscalité courante. Nous n’avons pas trouvé de vote récent et clair sur les droits des personnes transgenres, la gestation pour autrui, le port du voile dans le sport, le scrutin proportionnel ou le cannabis.</li>
<li><strong>Certains votes ont réuni peu de députés.</strong> C’est fréquent pour les amendements : le détail des voix est sur la page ${'<a href="votes.html">Votes</a>'}.</li>
<li><strong>Refuser un texte n’est pas toujours refuser l’idée.</strong> Exemple : Les Républicains ont rejeté l’amendement sur la privatisation de l’audiovisuel public. Cela ne dit pas qu’ils refusent toute réforme.</li>
<li><strong>Des candidats n’ont aucun vote attribuable.</strong> Nous préférons le dire plutôt que d’inventer une position.</li>
</ul>
<h2>Les sources</h2>
<ul>
<li>${lien('https://data.assemblee-nationale.fr/travaux-parlementaires/votes', 'Assemblée nationale, données ouvertes')} : votes des 16e et 17e législatures.</li>
<li>${lien('https://howtheyvote.eu/', 'HowTheyVote.eu')} : votes nominatifs du Parlement européen depuis 2019, repris des documents officiels.</li>
<li>Affaires judiciaires : presse établie et agences, liées sous chaque affaire. Chaque article cité a été lu. Les agrégateurs, blogs et sites partisans sont exclus.</li>
<li>Contexte et arguments des questions : articles et documents officiels liés sous chaque question.</li>
</ul>
<h2>Les questions</h2>
<p>Un énoncé doit pouvoir être compris sans connaître la loi. Pour chaque question, nous indiquons la situation actuelle, ce que change chaque réponse et l’argument principal de chaque camp, avec une longueur comparable. Ce sont des résumés : les sources donnent le détail.</p>
<h2>Les programmes</h2>
<ul>
<li>Chaque position s’appuie sur une phrase exacte du programme, avec un lien. Un contrôle hebdomadaire vérifie que la phrase figure toujours à cette adresse.</li>
<li>« D’accord » et « pas d’accord » se rapportent à notre énoncé. C’est notre lecture de la phrase, que vous pouvez vérifier.</li>
<li>« En parle sans trancher » signifie que le texte aborde le sujet, mais propose autre chose ou ne répond pas à la question précise.</li>
<li>Les programmes n’entrent pas dans le score. Ils sont trop inégaux : certains comptent des centaines de pages, d’autres un tract. Après le questionnaire, ils sont rangés selon le nombre de points communs avec vous, puis selon le nombre de désaccords. Chaque sujet compte une fois, même si vous l’avez marqué comme important. Cet ordre avantage donc les programmes qui abordent beaucoup de nos questions : avec des réponses au hasard, celui de Jean-Luc Mélenchon arrive premier dans 62 % des cas en version courte et 93 % en version complète.</li>
<li>Nous ne citons que les programmes, pas les déclarations dans la presse.</li>
</ul>
<h2 id="familles">Les familles politiques</h2>
<p>Nous ne classons personne nous-mêmes. À notre connaissance, aucun document officiel ne classe les candidats à la présidentielle. Nous partons donc de la grille que le ministère de l’Intérieur utilise pour présenter les résultats des autres élections.</p>
<ul>
<li>Si la grille cite le parti, nous reprenons son bloc. C’est le cas pour ${candidats.filter((c) => c.bloc.nuance).length} candidats.</li>
<li>Sinon, nous reprenons le placement de ${lien(FRANCEINFO, 'franceinfo')}, qui applique la même grille, ou d’${lien(candidats.find((c) => c.id === 'bertrand').bloc.source.url, 'ici')} pour Xavier Bertrand. La fiche le précise.</li>
<li>À côté, nous citons la façon dont le candidat ou son parti se définit. Les deux peuvent être très différents.</li>
</ul>
<p>Les documents officiels :</p>
<ul>
<li>${lien(CIRCULAIRE, 'Ministère de l’Intérieur, circulaire du 23 août 2026')} pour les élections sénatoriales, celle que nous utilisons. Le site du ministère bloque certaines lectures automatiques : ${lien(CIRCULAIRE_PDF, 'copie du texte complet')} chez un cabinet d’avocats.</li>
<li>${lien('https://www.resultats-elections.interieur.gouv.fr/Senatoriales2026/referentiel.html', 'Liste des nuances')} publiée avec les résultats, sans les blocs.</li>
<li>${lien('https://www.legifrance.gouv.fr/download/file/pdf/cir_45645/CIRC', 'Circulaire du 2 février 2026')} pour les municipales, la première à placer La France insoumise à l’extrême gauche.</li>
<li>${lien(`${CE}2026-02-27/512694`, 'Conseil d’État, 27 février 2026')} : il rejette les recours de La France insoumise et de l’Union des droites pour la République.</li>
<li>${lien(`${CE}2024-03-11/488378`, 'Conseil d’État, 11 mars 2024')} : il rejette le recours du Rassemblement national contre son classement à l’extrême droite. La France insoumise était alors classée à gauche.</li>
</ul>
<p>Le Conseil d’État vérifie seulement que le ministère n’a pas commis d’erreur manifeste. Il ne choisit pas lui-même les étiquettes. Un terme comme « gauche radicale » est courant dans les médias, mais n’existe pas dans la grille.</p>
<h2>Les affaires judiciaires</h2>
<p>La même règle s’applique à tous. Nous citons les enquêtes ouvertes, les procès et les décisions qui concernent la personne, y compris quand elle a été relaxée ou que le dossier a été classé. Une simple plainte, sans enquête connue, n’est pas citée. L’état de la procédure est toujours indiqué.</p>
<h2>Fabrication</h2>
<p>Le code, les textes et la sélection des votes ont été préparés avec l’aide d’une intelligence artificielle (Claude), puis publiés par un particulier. Les chiffres de vote sont extraits automatiquement des fichiers officiels, et un contrôle hebdomadaire vérifie qu’ils n’ont pas changé. Les positions des programmes ont été relevées par cette intelligence artificielle : signalez toute lecture qui vous paraît fausse.</p>
<h2 id="verifier">Faire vérifier le site par une autre IA</h2>
<p>Un modèle relit mal ses propres erreurs. Vous pouvez donc confier nos ${verif.total} affirmations à d’autres. Le fichier contient les consignes, chaque affirmation avec ses sources, et le format de réponse. Choisissez un assistant qui sait ouvrir des pages web.</p>
<ul>
<li><a href="verification/complet.md" download>Dossier complet</a> (${Math.round(Buffer.byteLength(verif.fichiers['complet.md']) / 1024)} Ko)</li>
${verif.lots.map((l) => `<li><a href="verification/${l.fichier}" download>${e(l.titre)}</a> : ${l.nb} affirmations</li>`).join('\n')}
<li><a href="verification/affirmations.json" download>Données brutes en JSON</a></li>
</ul>
<p>Si le dossier complet est trop long pour l’assistant, donnez-lui les fichiers un par un. ${lien(`${DEPOT}#faire-vérifier-par-dautres-ia`, 'Le dépôt')} explique comment comparer plusieurs réponses. Une alerte reste une piste : il faut relire la source avant de corriger.</p>
<h2>Vie privée</h2>
<p>Pas de compte, pas de cookie, pas de mesure d’audience. Le questionnaire fonctionne entièrement dans votre navigateur, et vos réponses disparaissent quand vous fermez la page. L’hébergeur, GitHub Pages, reçoit votre adresse IP comme tout site web.</p>
<h2>Corriger une erreur</h2>
<p>${lien(`${DEPOT}/issues/new/choose`, 'Ouvrez un signalement')} avec un lien vers une source fiable. Une personne citée peut demander une correction par la même voie.</p>`);

rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(new URL('verification/', SORTIE), { recursive: true });
for (const [nom, texte] of Object.entries(verif.fichiers)) writeFileSync(new URL(`verification/${nom}`, SORTIE), texte);
for (const [nom, html] of [['index.html', accueil], ['comparer.html', pageComparer], ['candidats.html', pageCandidats], ['programmes.html', pageProgrammes], ['votes.html', pageVotes], ['methode.html', pageMethode]]) writeFileSync(new URL(nom, SORTIE), versionner(html).replaceAll('« ', '«\u00a0').replaceAll(' »', '\u00a0»')); // guillemets jamais seuls en bout de ligne
for (const f of STATIQUES) writeFileSync(new URL(f, SORTIE), versionner(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')));
for (const f of ['photos', 'icone.svg', 'partage.png']) cpSync(new URL(`../src/${f}`, import.meta.url), new URL(f, SORTIE), { recursive: true });
console.log('Site généré dans dist/');
