import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { BLOCS, candidats, entites, formations, nomComplet, questions, sansVotes, votes } from './donnees.mjs';
import { COUVERTURE_COMPLETE, COUVERTURE_PARTIELLE, MIN_REPONSES, MIN_VOTANTS_AN } from '../src/score.mjs';

const SORTIE = new URL('../dist/', import.meta.url);
const DEPOT = 'https://github.com/jbdoumenjou/sur-pieces-2027';
const MAJ = '27 décembre 2026';

const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dateFr = (d) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const lien = (url, texte) => `<a href="${e(url)}">${e(texte)}</a>`;

const PAGES = [['index.html', 'Questionnaire'], ['candidats.html', 'Candidats'], ['votes.html', 'Votes'], ['methode.html', 'Méthode et sources']];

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
<link rel="icon" href="icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="style.css">
</head>
<body>
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="site"><div class="cadre"><a class="marque" href="index.html">Sur pièces 2027</a><nav aria-label="Principale"><ul>${nav}</ul></nav></div></header>
<main id="contenu" class="cadre">
${contenu}
</main>
<footer><div class="cadre"><p>Site personnel et bénévole, sans lien avec un parti ou une institution. Données vérifiées le ${MAJ}.</p><p>${lien(DEPOT, 'Code et données sur GitHub')} · ${lien(`${DEPOT}/issues/new/choose`, 'Signaler une erreur')}</p><p>Code et textes sous ${lien(`${DEPOT}/blob/main/LICENSE`, 'licence MIT')}. Votes : Assemblée nationale (Licence Ouverte) et HowTheyVote.eu (ODbL), voir ${lien(`${DEPOT}/blob/main/LICENSE-DATA.md`, 'la licence des données')}.</p></div></footer>
${script}
</body>
</html>
`;
}

// Accueil et questionnaire
const donneesQuiz = {
  questions: questions.map((q) => ({ id: q.id, theme: q.theme, enonce: q.enonce, sujets: q.sujets, aujourdhui: q.aujourdhui, accord: q.accord, desaccord: q.desaccord, pour: q.pour, contre: q.contre, sources: q.sources, contexte: q.contexte, chambre: votes[q.scrutin].chambre, date: dateFr(votes[q.scrutin].date), url: votes[q.scrutin].url })),
  entites,
  sansVotes,
};
const accueil = page('index.html', 'Sur pièces 2027 : comparez vos avis aux votes des partis', 'Un questionnaire sur la présidentielle 2027 fondé sur les votes réels des partis à l’Assemblée et au Parlement européen.', `
<h1>Présidentielle 2027 : comparez vos avis aux votes réels des partis</h1>
<div id="quiz">
<h2>${questions.length} questions, 5 à 10 minutes</h2>
<p>Chaque question correspond à un vote public de l’Assemblée nationale ou du Parlement européen. Pour chacune, vous voyez ce que change votre réponse, et vous pouvez ouvrir le contexte et les arguments des deux camps.</p>
<p>Vos réponses restent dans votre navigateur : rien n’est envoyé ni enregistré.</p>
<p><button type="button" id="commencer">Commencer</button></p>
<noscript><p class="note">Le questionnaire a besoin de JavaScript. Les fiches des candidats et les votes restent consultables sans.</p></noscript>
<p class="note">Le résultat mesure une proximité avec des votes passés. Il ne dit pas pour qui voter, et une partie des candidats n’a aucun vote comparable.</p>
</div>
<h2>Les dates à retenir</h2>
<ul>
<li>Fin janvier 2027 : décret de convocation des électeurs. Les parrainages peuvent être envoyés dès le lendemain.</li>
<li>5 mars 2027 à 18 h : date limite pour réunir 500 parrainages.</li>
<li>11 avril 2027 : premier tour.</li>
<li>25 avril 2027 : second tour.</li>
</ul>
<p class="doux">Sources : ${lien('https://www.elysee.fr/emmanuel-macron/2026/12/23/communique-de-presse-1', 'Élysée, 23 décembre 2026')} et ${lien('https://www.touteleurope.eu/vie-politique-des-etats-membres/presidentielle-2027-qui-sont-les-candidats-deja-declares/', 'Toute l’Europe')}. Certains territoires d’outre-mer votent la veille.</p>`,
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

const badge = (id) => `<span class="bloc bloc-${id}">${BLOCS[id]}</span>`;
const affaire = (a) => `<div class="affaire"><h4>${e(a.titre)}</h4>
<p><span class="etat">${ETATS[a.etat]}.</span> ${e(a.resume)}${a.position ? ` ${e(a.position)}` : ''}</p>
<p class="doux">Source${a.sources.length > 1 ? 's' : ''} : ${a.sources.map((s) => lien(s.url, s.media)).join(', ')}</p></div>`;

function votesUtilises(c) {
  if (c.lien_votes) return e(c.lien_votes);
  const f = formations.find((x) => x.id === c.formation);
  if (!f) return 'Aucun vote national ou européen attribuable. Ce candidat n’apparaît pas dans le classement du questionnaire.';
  return `${e(f.nom)}. ${f.note ? e(f.note) : ''}`;
}

const alpha = [...candidats].sort((a, b) => a.nom.replace(/^de /, '').localeCompare(b.nom.replace(/^de /, ''), 'fr'));
const fiches = alpha.map((c) => `<article class="carte" id="${c.id}">
<h2>${e(nomComplet(c))}</h2>
<p>${badge(c.bloc.id)}</p>
<p>${e(c.parti)} · ${STATUTS[c.statut]}</p>
${c.bloc.note ? `<p class="doux">${e(c.bloc.note)}</p>` : ''}
${c.precision ? `<p>${e(c.precision)}</p>` : ''}
<p><strong>Votes utilisés :</strong> ${votesUtilises(c)}</p>
<p><strong>Programme :</strong> ${c.programme ? `${lien(c.programme.url, c.programme.titre)} (${PROGRAMMES[c.programme.etat]})` : `aucun trouvé au ${MAJ}.`}</p>
<h3>Justice</h3>
${c.affaires ? `${c.affaires_note ? `<p class="note">${e(c.affaires_note)}</p>` : ''}${c.affaires.map(affaire).join('\n')}` : `<p>Aucune procédure trouvée dans la presse consultée au ${MAJ}. Cela ne prouve pas qu’il n’en existe pas.</p>`}
</article>`).join('\n');

const pageCandidats = page('candidats.html', 'Candidats à la présidentielle 2027', 'Parti, programme, parrainages et affaires judiciaires sourcées des candidats à la présidentielle 2027.', `
<h1>Les candidats</h1>
<p>${candidats.length} personnalités, par ordre alphabétique. La liste suit celle de ${lien('https://www.touteleurope.eu/vie-politique-des-etats-membres/presidentielle-2027-qui-sont-les-candidats-deja-declares/', 'Toute l’Europe, mise à jour le 24 décembre 2026')}. Franceinfo recense aussi des candidats moins connus, 37 au total au 18 décembre. La liste officielle sera arrêtée par le Conseil constitutionnel.</p>
<p class="note"><strong>Parrainages :</strong> la collecte n’a pas commencé. Aucun candidat n’a donc encore de signature validée.</p>
<p class="note"><strong>Présomption d’innocence :</strong> une personne visée par une enquête, renvoyée en procès ou dont la condamnation n’est pas définitive est présumée innocente.</p>
<nav class="familles" aria-label="Candidats par famille politique">
${Object.keys(BLOCS).map((b) => `<div><p>${badge(b)}</p><ul>${alpha.filter((c) => c.bloc.id === b).map((c) => `<li><a href="#${c.id}">${e(nomComplet(c))}</a></li>`).join('')}</ul></div>`).join('\n')}
</nav>
<p class="doux">Familles politiques : classement officiel du ministère de l’Intérieur du 23 août 2026, appliqué aux candidats par ${lien(candidats.find((c) => c.id === 'attal').bloc.source.url, 'franceinfo')}. Xavier Bertrand, absent de cette liste, est placé à droite par ${lien(candidats.find((c) => c.id === 'bertrand').bloc.source.url, 'ici')}. « Divers » regroupe les candidatures citoyennes, transpartisanes ou difficiles à classer.</p>
${fiches}`);

// Votes
const themes = [...new Set(questions.map((q) => q.theme))];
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
${perso.length ? `<p class="doux">Votes personnels de candidats : ${perso.join(', ')}.</p>` : ''}
</article>`;
};
const pageVotes = page('votes.html', 'Les votes utilisés, parti par parti', 'Le détail des votes de chaque parti à l’Assemblée nationale et au Parlement européen utilisés dans le questionnaire.', `
<h1>Les votes, parti par parti</h1>
<p>Voici les ${questions.length} votes utilisés dans le questionnaire. Au Parlement européen, seuls les eurodéputés français sont comptés. Les absents n’apparaissent pas.</p>
<div id="filtre"><p id="filtre-titre">Afficher un seul sujet :</p><div class="choix" role="group" aria-labelledby="filtre-titre">${['Tous', ...[...new Set(questions.flatMap((q) => q.sujets))].sort((a, b) => a.localeCompare(b, 'fr'))].map((s) => `<button type="button" class="discret petit" disabled>${e(s)}</button>`).join('')}</div><p role="status" class="doux">${questions.length} votes affichés.</p><noscript><p>Le filtre a besoin de JavaScript.</p></noscript></div>
${themes.map((t) => `<section class="groupe"><h2>${e(t)}</h2>\n${questions.filter((q) => q.theme === t).map(blocVote).join('\n')}</section>`).join('\n')}`, '<script type="module" src="filtre.mjs"></script>');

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
<h2>Les limites à connaître</h2>
<ul>
<li><strong>Le choix des votes est un choix humain.</strong> Prendre d’autres votes changerait les résultats. La liste est publique et chacun peut en proposer d’autres.</li>
<li><strong>Les formations isolées ressortent plus.</strong> Quand plusieurs partis votent de façon proche, ils se partagent la première place. Avec des réponses au hasard, le Rassemblement national arrive premier dans 21 % des cas et Renaissance dans 6 %. Regardez donc l’ensemble des scores, pas seulement le premier.</li>
<li><strong>Un vote ne dit pas pourquoi.</strong> Un parti peut rejeter un texte qu’il juge trop faible, ou à cause d’un autre article. Nos énoncés résument parfois un texte plus large.</li>
<li><strong>Un parti n’est pas un candidat.</strong> Le candidat peut s’écarter des votes de son groupe.</li>
<li><strong>Un vote passé n’est pas un programme.</strong> Lisez aussi les programmes, liés depuis chaque fiche.</li>
<li><strong>Le Sénat manque pour l’instant</strong>, comme certains sujets : logement, école, culture, fiscalité courante.</li>
<li><strong>Des candidats n’ont aucun vote attribuable.</strong> Nous préférons le dire plutôt que d’inventer une position.</li>
</ul>
<h2>Les sources</h2>
<ul>
<li>${lien('https://data.assemblee-nationale.fr/travaux-parlementaires/votes', 'Assemblée nationale, données ouvertes')} : votes des 16e et 17e législatures.</li>
<li>${lien('https://howtheyvote.eu/', 'HowTheyVote.eu')} : votes nominatifs du Parlement européen depuis 2019, repris des documents officiels.</li>
<li>Affaires judiciaires : presse établie et agences, liées sous chaque affaire. Chaque article cité a été lu. Les agrégateurs, blogs et sites partisans sont exclus.</li>
<li>Contexte et arguments des questions : articles et documents officiels liés sous chaque question.</li>
<li>Familles politiques : circulaire du ministère de l’Intérieur du 23 août 2026 sur les nuances politiques, telle que ${lien(candidats.find((c) => c.id === 'attal').bloc.source.url, 'franceinfo l’applique aux candidats')}. Elle sert à présenter les résultats électoraux. Certains partis la contestent.</li>
</ul>
<h2>Les questions</h2>
<p>Un énoncé doit pouvoir être compris sans connaître la loi. Pour chaque question, nous indiquons la situation actuelle, ce que change chaque réponse et l’argument principal de chaque camp, avec une longueur comparable. Ce sont des résumés : les sources donnent le détail.</p>
<h2>Les affaires judiciaires</h2>
<p>La même règle s’applique à tous. Nous citons les enquêtes ouvertes, les procès et les décisions qui concernent la personne, y compris quand elle a été relaxée ou que le dossier a été classé. Une simple plainte, sans enquête connue, n’est pas citée. L’état de la procédure est toujours indiqué.</p>
<h2>Fabrication</h2>
<p>Le code, les textes et la sélection des votes ont été préparés avec l’aide d’une intelligence artificielle (Claude), puis publiés par un particulier. Les chiffres de vote sont extraits automatiquement des fichiers officiels, et un contrôle hebdomadaire vérifie qu’ils n’ont pas changé.</p>
<h2>Vie privée</h2>
<p>Pas de compte, pas de cookie, pas de mesure d’audience. Le questionnaire fonctionne entièrement dans votre navigateur, et vos réponses disparaissent quand vous fermez la page. L’hébergeur, GitHub Pages, reçoit votre adresse IP comme tout site web.</p>
<h2>Corriger une erreur</h2>
<p>${lien(`${DEPOT}/issues/new/choose`, 'Ouvrez un signalement')} avec un lien vers une source fiable. Une personne citée peut demander une correction par la même voie.</p>`);

rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(SORTIE);
for (const [nom, html] of [['index.html', accueil], ['candidats.html', pageCandidats], ['votes.html', pageVotes], ['methode.html', pageMethode]]) writeFileSync(new URL(nom, SORTIE), html);
for (const f of ['score.mjs', 'quiz.mjs', 'filtre.mjs', 'style.css', 'icone.svg']) cpSync(new URL(`../src/${f}`, import.meta.url), new URL(f, SORTIE));
console.log('Site généré dans dist/');
