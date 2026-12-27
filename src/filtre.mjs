// Filtre par sujet des pages Votes et Programmes. Sans JavaScript, tout reste affiché.
const zone = document.getElementById('filtre');
const boutons = zone.querySelector('[role=group]');
const etat = zone.querySelector('[role=status]');
const cartes = [...document.querySelectorAll('[data-sujets]')];
const sujetsDe = (c) => c.dataset.sujets.split('|');
const TOUS = 'Tous';
const { singulier, pluriel } = zone.dataset;

function filtrer(sujet) {
  for (const c of cartes) c.hidden = sujet !== TOUS && !sujetsDe(c).includes(sujet);
  for (const g of document.querySelectorAll('.groupe')) g.hidden = !g.querySelector('[data-sujets]:not([hidden])');
  for (const b of boutons.children) b.setAttribute('aria-pressed', String(b.textContent === sujet));
  const nb = cartes.filter((c) => !c.hidden).length;
  etat.textContent = `${nb} ${nb > 1 ? pluriel : singulier}.`;
}

for (const b of boutons.children) {
  b.disabled = false;
  b.addEventListener('click', () => filtrer(b.textContent));
}
filtrer(TOUS);
