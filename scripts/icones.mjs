// Fabrique les icônes de l'app. Stable : réduites depuis l'image scripts/icone-stable.png (carrée, entière, jamais recadrée).
// Test (PASS TEST) : fond bleu clair, « T » sombre, dessiné ici.
// À relancer seulement pour changer une icône : node scripts/icones.mjs (voir docs/notice/icone.md)
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const source = `data:image/png;base64,${readFileSync(new URL('icone-stable.png', import.meta.url)).toString('base64')}`;
const preview = { fond: '#8fdcff', trait: '#0b0f1c', lettre: 'T', couleur: '#0b0f1c' };
const navigateur = await chromium.launch();
const page = await navigateur.newPage();
for (const taille of [180, 192, 512]) {
  await page.setViewportSize({ width: taille, height: taille });
  // Stable : réduction de bonne qualité (`createImageBitmap`), pour garder les traits fins nets.
  await page.setContent('<body style="margin:0"><canvas style="display:block"></canvas></body>');
  await page.evaluate(async ({ source, taille }) => {
    const image = await createImageBitmap(await (await fetch(source)).blob(), { resizeWidth: taille, resizeHeight: taille, resizeQuality: 'high' });
    const toile = document.querySelector('canvas');
    toile.width = toile.height = taille;
    toile.getContext('2d').drawImage(image, 0, 0);
  }, { source, taille });
  await page.screenshot({ path: `public/icones/stable-${taille}.png` });

  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${preview.fond}"/>
    <rect x="12" y="12" width="76" height="76" rx="16" fill="none" stroke="${preview.trait}" stroke-width="3"/>
    <text x="50" y="68" font-family="sans-serif" font-weight="600" font-size="52" text-anchor="middle" fill="${preview.couleur}">${preview.lettre}</text></svg></body>`);
  await page.screenshot({ path: `public/icones/preview-${taille}.png` });
}
await navigateur.close();
