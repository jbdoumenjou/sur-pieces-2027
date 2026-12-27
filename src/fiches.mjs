// Page Candidats : ouvre la fiche visée par le lien (#nom ou #pos-nom). Sans JavaScript, on l'ouvre à la main.
function ouvrir() {
  const cible = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const tuile = cible && cible.closest('.tuile');
  if (!tuile) return;
  tuile.querySelector('.fiche').open = true;
  cible.scrollIntoView();
}
addEventListener('hashchange', ouvrir);
ouvrir();
