#!/usr/bin/env node
// Réunit les réponses de plusieurs IA au dossier de vérification et liste d'abord ce qu'elles contestent.
// Usage : npm run build && node scripts/comparer_verifications.mjs reponse-1.json reponse-2.json ...
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const VERDICTS = ['confirme', 'inexact', 'trompeur', 'introuvable', 'non_verifiable'];
const ALERTES = new Set(['inexact', 'trompeur', 'introuvable']);

/** Lit une réponse, même entourée de texte ou d'un bloc de code. */
export function lireReponse(texte) {
  const r = JSON.parse(texte.slice(texte.indexOf('{'), texte.lastIndexOf('}') + 1));
  if (!Array.isArray(r.resultats)) throw new Error('champ « resultats » absent');
  return r;
}

/** Rapport en Markdown. `connus` : identifiants du dossier. */
export function comparer(reponses, connus) {
  const parId = new Map();
  const rejets = [];
  for (const r of reponses) for (const x of r.resultats) {
    if (!connus.has(x.id) || !VERDICTS.includes(x.verdict)) rejets.push(`${r.modele} : ${x.id} (${x.verdict})`);
    else parId.set(x.id, [...(parId.get(x.id) ?? []), { modele: r.modele, ...x }]);
  }
  const alertes = [...parId].map(([id, l]) => [id, l, l.filter((x) => ALERTES.has(x.verdict)).length]).filter(([, , n]) => n).sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
  const compte = (r, v) => r.resultats.filter((x) => x.verdict === v).length;
  return [
    '# Comparaison des vérifications', '',
    `| Modèle | Vérifiées sur ${connus.size} | ${VERDICTS.join(' | ')} |`, `| --- | --- |${' --- |'.repeat(VERDICTS.length)}`,
    ...reponses.map((r) => `| ${r.modele}${r.acces_web === false ? ' (sans accès au web)' : ''} | ${new Set(r.resultats.map((x) => x.id)).size} | ${VERDICTS.map((v) => compte(r, v)).join(' | ')} |`),
    '', `## ${alertes.length} affirmation${alertes.length > 1 ? 's' : ''} contestée${alertes.length > 1 ? 's' : ''}`, '',
    ...alertes.flatMap(([id, l, n]) => [`### ${id} : ${n} alerte${n > 1 ? 's' : ''} sur ${l.length} avis`, '', ...l.map((x) => `- **${x.modele}, ${x.verdict}** : ${x.explication ?? ''}${x.source ? ` <${x.source}>` : ''}${x.correction ? ` Correction proposée : ${x.correction}` : ''}`), '']),
    '## Oublis signalés', '',
    ...reponses.flatMap((r) => (r.oublis ?? []).map((o) => `- **${r.modele}** : ${o.sujet} : ${o.explication} ${o.source ? `<${o.source}>` : ''}`)),
    ...(rejets.length ? ['', '## Réponses ignorées (identifiant ou verdict inconnu)', '', ...rejets.map((x) => `- ${x}`)] : []), '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fichiers = process.argv.slice(2);
  if (!fichiers.length) {
    console.error('Usage : node scripts/comparer_verifications.mjs reponse-1.json [reponse-2.json ...]');
    process.exit(2);
  }
  const connus = new Set(JSON.parse(readFileSync(new URL('../dist/verification/affirmations.json', import.meta.url), 'utf8')).map((a) => a.id));
  console.log(comparer(fichiers.map((f) => {
    try { return lireReponse(readFileSync(f, 'utf8')); } catch (err) { throw new Error(`${f} : réponse illisible (${err.message})`); }
  }), connus));
}
