// Dessine l'image d'aperçu affichée quand on partage le lien (src/partage.png).
// À relancer à la main si le texte change : npm run partage
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const icone = readFileSync(new URL('../src/icone.svg', import.meta.url), 'utf8');
const navigateur = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await navigateur.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<!DOCTYPE html><html lang="fr"><style>
body{margin:0;height:630px;box-sizing:border-box;padding:64px 80px 56px;background:#fbfaf7;color:#1d1f24;font-family:system-ui,sans-serif;display:flex;flex-direction:column;justify-content:space-between;border-bottom:16px solid #1f5a52}
.marque{display:flex;align-items:center;gap:24px;font-size:40px;font-weight:700}svg{width:72px}
h1{margin:0;font-size:74px;line-height:1.12;text-wrap:balance}p{margin:0;font-size:32px;color:#555a64}
</style><div class="marque">${icone}Sur pièces 2027</div><h1>Présidentielle 2027&nbsp;:<br>vos avis face aux votes réels des partis</h1><p>Questionnaire gratuit, sources citées, aucune donnée enregistrée</p></html>`);
await page.screenshot({ path: new URL('../src/partage.png', import.meta.url).pathname });
await navigateur.close();
