// Fabrique les icônes de l'app (stable : fond sombre, « P » bleu clair ; test : fond bleu clair, « T » sombre).
// À relancer seulement pour changer le dessin : node scripts/icones.mjs
import { chromium } from 'playwright';
const modeles = {
  stable: { fond: '#0b0f1c', trait: '#8fdcff', lettre: 'P', couleur: '#8fdcff' },
  preview: { fond: '#8fdcff', trait: '#0b0f1c', lettre: 'T', couleur: '#0b0f1c' },
};
const navigateur = await chromium.launch();
const page = await navigateur.newPage();
for (const [mode, m] of Object.entries(modeles)) {
  for (const taille of [180, 192, 512]) {
    await page.setViewportSize({ width: taille, height: taille });
    await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="${m.fond}"/>
      <rect x="12" y="12" width="76" height="76" rx="16" fill="none" stroke="${m.trait}" stroke-width="3"/>
      <text x="50" y="68" font-family="sans-serif" font-weight="600" font-size="52" text-anchor="middle" fill="${m.couleur}">${m.lettre}</text></svg></body>`);
    await page.screenshot({ path: `public/icones/${mode}-${taille}.png` });
  }
}
await navigateur.close();
