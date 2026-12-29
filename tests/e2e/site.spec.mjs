import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['index.html', 'comparer.html', 'candidats.html', 'programmes.html', 'votes.html', 'methode.html'];

test.beforeEach(async ({ page }) => {
  // Le site ne doit contacter aucun autre serveur, ni produire d'erreur.
  page.on('request', (r) => expect(new URL(r.url()).hostname, r.url()).toBe('127.0.0.1'));
  page.on('pageerror', (e) => { throw e; });
  page.on('console', (m) => { if (m.type() === 'error') throw new Error(m.text()); });
});

const axe = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes[0].html}`)).toEqual([]);
};

const sansDebordement = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

for (const p of PAGES) {
  for (const theme of ['light', 'dark']) {
    test(`${p} : accessible, sans débordement (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(p);
      await expect(page.locator('h1')).toHaveCount(1);
      await sansDebordement(page);
      await axe(page);
    });
  }
}

test('questionnaire complet jusqu’aux résultats', async ({ page }) => {
  await page.goto('index.html');
  await page.getByLabel(/^\s*Complète/).check();
  await expect(page.getByRole('group', { name: 'Choisissez vos thèmes' })).toBeHidden();
  await page.getByRole('button', { name: 'Commencer' }).click();
  const total = Number((await page.locator('.etape').textContent()).match(/sur (\d+)/)[1]);
  await axe(page);
  for (let i = 1; i <= total; i++) {
    await expect(page.locator('.etape')).toContainText(`Question ${i} sur ${total}`);
    if (i === 1) await page.getByLabel('Ce sujet compte double pour moi').check();
    await page.getByRole('button', { name: i % 2 ? 'D’accord' : 'Pas d’accord', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'Vos proximités de vote' })).toBeFocused();
  const scores = (await page.locator('ol.resultats .score strong').allTextContents()).map((t) => parseInt(t, 10));
  expect(scores.length).toBeGreaterThan(5);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  // Les programmes sont montrés à part, sans score, du plus au moins de points communs.
  await expect(page.getByRole('heading', { name: 'Et les programmes ?' })).toBeVisible();
  await expect(page.getByText(/Comme vous sur \d+ sujet/).first()).toBeVisible();
  const communs = (await page.locator('ol.programmes > li').allTextContents()).map((t) => t.match(/Comme vous sur (\d+) sujets?, pas comme vous sur (\d+)/).slice(1).map(Number));
  expect(communs.length).toBeGreaterThan(5);
  expect(communs).toEqual([...communs].sort((a, b) => b[0] - a[0] || a[1] - b[1]));
  await page.getByText('Lire les citations').first().click();
  await expect(page.locator('.positions li').first()).toBeVisible();
  await page.getByText('Comparer question par question').first().click();
  await expect(page.locator('.resultats table').first()).toBeVisible();
  await sansDebordement(page);
  await axe(page);
});

test('trop peu de réponses : aucun classement', async ({ page }) => {
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  while (await page.locator('.etape').count()) await page.getByRole('button', { name: 'Passer' }).click();
  await expect(page.getByRole('heading', { name: 'Pas assez de réponses' })).toBeVisible();
  await expect(page.locator('.resultats')).toHaveCount(0);
});

test('le choix des thèmes filtre les questions et se modifie après coup', async ({ page }) => {
  await page.goto('index.html');
  const commencer = page.getByRole('button', { name: 'Commencer' });
  await page.getByLabel(/^\s*Par thèmes/).check();
  await page.getByRole('button', { name: 'Tout décocher' }).click();
  await expect(commencer).toBeDisabled();
  await page.getByLabel(/Éducation \(/).check();
  await expect(page.locator('#compte')).toContainText('au moins 8');
  await page.getByLabel(/Santé \(/).check();
  await expect(page.locator('#compte')).toContainText('10 questions');
  await sansDebordement(page);
  await axe(page);
  await commencer.click();
  for (let i = 1; i <= 10; i++) {
    await expect(page.locator('.etape')).toContainText(`Question ${i} sur 10`);
    await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  }
  await expect(page.getByText('Calcul fait sur vos 10 réponses')).toBeVisible();
  await expect(page.getByText('Il manque 7 axes')).toBeVisible();
  // On ajoute un thème : les réponses déjà données sont gardées.
  await page.getByRole('button', { name: 'Changer de version ou de thèmes' }).first().click();
  await page.getByLabel(/Logement \(/).check();
  await commencer.click();
  await expect(page.locator('.etape')).toContainText('sur 13');
  for (let i = 0; i < 13 && await page.locator('.etape').count(); i++) await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  await expect(page.getByText('Calcul fait sur vos 13 réponses')).toBeVisible();
});

test('version courte par défaut, puis suite sans perdre ses réponses', async ({ page }) => {
  await page.goto('index.html');
  const repondre = () => page.getByRole('button', { name: 'D’accord', exact: true }).click();
  const nb = Number((await page.locator('#compte').textContent()).match(/^(\d+) questions/)[1]);
  expect(nb).toBeLessThanOrEqual(20);
  await page.getByRole('button', { name: 'Commencer' }).click();
  for (let i = 1; i <= nb; i++) {
    await expect(page.locator('.etape')).toHaveText(`Question ${i} sur ${nb}`);
    await repondre();
  }
  await expect(page.getByText(`Calcul fait sur vos ${nb} réponses`)).toBeVisible();
  // Deux questions par axe suffisent pour être placé partout.
  await expect(page.getByText(/Il manque \d+ axe/)).toHaveCount(0);
  expect(await page.locator('#quiz').innerText()).not.toMatch(/\b(null|undefined|NaN)\b/);
  await sansDebordement(page);
  await axe(page);
  await page.getByRole('button', { name: /^Continuer avec \d+ autres questions/ }).first().click();
  await expect(page.locator('.etape')).toContainText(`Question ${nb + 1} sur`);
  await repondre();
  await page.getByRole('button', { name: 'Voir mes résultats maintenant' }).click();
  await expect(page.getByText(`Calcul fait sur vos ${nb + 1} réponses`)).toBeVisible();
});

test('version découverte : exemple, résultat sans score, puis suite avec la version courte', async ({ page }) => {
  await page.goto('index.html');
  await page.getByLabel(/^\s*Découverte/).check();
  await expect(page.locator('#compte')).toContainText('12 questions');
  await page.getByRole('button', { name: 'Commencer' }).click();
  // « Je ne sais pas » montre un exemple avant de passer.
  await expect(page.locator('.exemple')).toBeHidden();
  await page.getByRole('button', { name: 'Je ne sais pas' }).click();
  await expect(page.locator('.exemple')).toBeFocused();
  await page.getByText('Voir la question détaillée et le vote').click();
  await expect(page.getByRole('link', { name: /vote du/ })).toBeVisible();
  await sansDebordement(page);
  await axe(page);
  await page.getByRole('button', { name: 'Passer cette question' }).click();
  for (let i = 2; i <= 12; i++) {
    await expect(page.locator('.etape')).toHaveText(`Question ${i} sur 12`);
    await page.getByRole('button', { name: i % 2 ? 'Plutôt oui' : 'Plutôt non' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Qui vote le plus souvent comme vous ?' })).toBeFocused();
  await expect(page.getByText('vos 11 réponses')).toBeVisible();
  const partis = await page.locator('#quiz > ul.resultats > li > h4').allTextContents();
  expect(partis.length).toBeGreaterThanOrEqual(3);
  expect(partis).toEqual([...partis].sort((a, b) => a.localeCompare(b, 'fr')));
  await expect(page.locator('#quiz meter, #quiz .score, #quiz .axe')).toHaveCount(0);
  // Chaque réponse apparaît sur chaque carte, y compris quand le vote manque.
  for (const t of await page.locator('#quiz .resultats ul.sens').allTextContents()) {
    expect([...t.matchAll(/ \((\d+)\) : /g)].reduce((x, m) => x + Number(m[1]), 0), t).toBe(11);
  }
  expect(await page.locator('#quiz .barre').evaluateAll((l) => l.every((b) => b.children.length === 11))).toBe(true);
  expect(await page.locator('#quiz').innerText()).not.toMatch(/\b(null|undefined|NaN)\b|\d %/);
  await page.getByText(/^Voir les autres résultats/).click();
  await sansDebordement(page);
  await axe(page);
  // La suite garde les réponses et revient aux questions habituelles.
  await page.getByRole('button', { name: /^Continuer avec 12 autres questions/ }).click();
  await expect(page.locator('.etape')).toHaveText('Question 13 sur 24');
  while (await page.locator('.etape').count()) await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  await expect(page.getByText('Calcul fait sur vos 23 réponses')).toBeVisible();
});

test('version découverte : trop de questions passées, puis retour sur celles-ci', async ({ page }) => {
  await page.goto('index.html');
  await page.getByLabel(/^\s*Découverte/).check();
  await page.getByRole('button', { name: 'Commencer' }).click();
  for (let i = 1; i <= 12; i++) {
    await expect(page.locator('.etape')).toHaveText(`Question ${i} sur 12`);
    if (i <= 7) await page.getByRole('button', { name: 'Plutôt oui' }).click();
    else {
      await page.getByRole('button', { name: 'Je ne sais pas' }).click();
      await page.getByRole('button', { name: 'Passer cette question' }).click();
    }
  }
  await expect(page.getByRole('heading', { name: 'Pas encore assez de réponses' })).toBeVisible();
  await expect(page.locator('.resultats')).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: 'Revoir les questions passées' }).click();
  await expect(page.locator('.etape')).toHaveText('Question 8 sur 12');
  await page.getByRole('button', { name: 'Plutôt non' }).click();
  await page.getByRole('button', { name: 'Voir mes résultats maintenant' }).click();
  await expect(page.getByText('vos 8 réponses')).toBeVisible();
});

test('le dossier de vérification est en ligne et lié', async ({ page, request }) => {
  await page.goto('methode.html');
  const liens = await page.locator('a[href^="verification/"]').evaluateAll((l) => l.map((a) => a.href));
  expect(liens).toHaveLength(5);
  for (const u of liens) expect((await request.get(u)).ok()).toBeTruthy();
});

test('revenir en arrière garde la réponse, utilisable au clavier', async ({ page }) => {
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).focus();
  await page.keyboard.press('Enter');
  const enonce = await page.locator('h2.enonce').textContent();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Question précédente' }).click();
  await expect(page.locator('h2.enonce')).toHaveText(enonce);
  await expect(page.getByRole('button', { name: 'D’accord', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('le contexte d’une question s’ouvre et reste accessible', async ({ page }) => {
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await expect(page.getByRole('heading', { name: 'Les dates à retenir' })).toBeHidden();
  // Déjà ouvert à côté de la question sur grand écran, replié sur téléphone.
  const ouvert = await page.evaluate(() => matchMedia('(min-width:70rem)').matches);
  await expect(page.getByRole('heading', { name: 'Les arguments pour' })).toBeVisible({ visible: ouvert });
  if (!ouvert) await page.getByText('Mieux comprendre').click();
  await expect(page.getByRole('heading', { name: 'Les arguments pour' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Les arguments contre' })).toBeVisible();
  await sansDebordement(page);
  await axe(page);
});

for (const [p, nom] of [['votes.html', 'votes affichés'], ['programmes.html', 'questions affichées']]) test(`${p} se filtre par sujet`, async ({ page }) => {
  await page.goto(p);
  const visibles = page.locator('[data-sujets]:visible');
  const total = await visibles.count();
  await page.getByRole('button', { name: 'Défense' }).click();
  const filtres = await visibles.count();
  expect(filtres).toBeGreaterThan(0);
  expect(filtres).toBeLessThan(total);
  await expect(page.getByRole('status')).toHaveText(`${filtres} ${nom}.`);
  await axe(page);
  await page.getByRole('button', { name: 'Tous' }).click();
  await expect(visibles).toHaveCount(total);
});

test('la version du site est affichée en bas de chaque page', async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.locator('footer')).toContainText(/Version [0-9a-f]{7} du \d+(er)? \S+ 20\d\d/);
  }
});

test('le résultat s’imprime avec les réponses données', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { window.impressions = (window.impressions ?? 0) + 1; }; });
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).click();
  const premier = await page.locator('h2.enonce').textContent();
  await page.getByLabel('Ce sujet compte double pour moi').check();
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  await page.getByRole('button', { name: 'Voir mes résultats maintenant' }).click();
  for (const x of await page.locator('.impression').all()) await expect(x).toBeHidden();
  await page.getByRole('button', { name: 'Imprimer ou enregistrer en PDF' }).click();
  expect(await page.evaluate(() => window.impressions)).toBe(1);
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await expect(page.locator('.impression li')).toHaveCount(8);
  await expect(page.locator('.impression li').filter({ hasText: premier })).toContainText('D’accord, compte double');
  await expect(page.locator('p.impression')).toContainText(/résultat du \d+(er)? \S+ 20\d\d/);
  for (const x of await page.locator('.impression').all()) await expect(x).toBeVisible();
  await expect(page.locator('header.site')).toBeHidden();
  await expect(page.locator('#quiz button').first()).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
});

test('le contexte refermé sur grand écran le reste à la question suivante', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByText('Mieux comprendre').click();
  await expect(page.locator('.contexte')).not.toHaveAttribute('open');
  await page.getByRole('button', { name: 'Passer' }).click();
  await expect(page.locator('.etape')).toContainText('Question 2');
  await expect(page.locator('.contexte')).not.toHaveAttribute('open');
});

test('chaque page a un aperçu de partage complet', async ({ page, request }) => {
  const meta = (nom) => page.locator(`meta[property="og:${nom}"]`).getAttribute('content');
  for (const p of PAGES) {
    await page.goto(p);
    expect(await meta('title')).toBe(await page.title());
    expect((await meta('description')).length).toBeGreaterThan(40);
    expect(await meta('image')).toMatch(/^https:\/\/.+\/partage\.png$/);
  }
  const image = await (await request.get('partage.png')).body();
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(image.length).toBeLessThan(300_000);
});

test('rien n’est stocké dans le navigateur', async ({ page, context }) => {
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('button', { name: 'D’accord', exact: true }).click();
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('liens internes valides, ancres comprises', async ({ page, request }) => {
  test.setTimeout(60_000);
  const ids = {};
  const liens = new Set();
  for (const p of PAGES) {
    await page.goto(p);
    ids[p] = new Set(await page.locator('[id]').evaluateAll((l) => l.map((x) => x.id)));
    for (const h of await page.locator('a[href], link[href], script[src]').evaluateAll((l) => l.map((x) => x.href || x.src))) {
      if (h.startsWith('http://127.0.0.1')) liens.add(h);
    }
  }
  for (const h of liens) {
    const u = new URL(h);
    const f = u.pathname.slice(1);
    if (u.hash) expect(ids[f].has(u.hash.slice(1)), h).toBe(true);
    else expect((await request.get(h)).ok(), h).toBe(true);
  }
});

test('un lien vers un candidat ouvre sa fiche', async ({ page }) => {
  await page.goto('candidats.html#pos-attal');
  await expect(page.locator('#attal .fiche')).toHaveAttribute('open', '');
  await expect(page.locator('#attal').getByRole('heading', { name: 'Entourage' })).toBeVisible();
  await expect(page.locator('#arthaud .fiche')).not.toHaveAttribute('open', '');
});
