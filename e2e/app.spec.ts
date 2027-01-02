import { expect, test, type Page } from '@playwright/test';
import { fermerReglage, mettreCle, ouvrirReglage } from '../tests/aides/reglages';

const ONGLETS = ['Accueil', 'Planning', 'Agenda', 'Cours', 'Flashcards', 'QCM', 'Carnet', 'Moyennes'];
// Les rubriques montrées dans la liste, dans l'ordre ; Matières, QCM, Apparence, Audio et Tutorat (encore vides) sont cachées.
const RUBRIQUES = ['Planning et horaires', 'Flashcards', 'Mes cours et le Drive', 'Compte et Gemini', 'Sauvegardes', 'Fonctions', 'Aide'];
const FAUSSE_CLE = 'AIza' + 'z'.repeat(35);

// Remplace le presse-papiers pour lire ce que le site copie (Safari exige un geste : le site l'appelle directement dans le clic).
async function espionnerPressePapiers(page: Page, refuser = false) {
  await page.addInitScript((refus) => {
    (window as unknown as { __copie: string | null }).__copie = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (t: string) => {
          if (refus) return Promise.reject(new Error('refusé'));
          (window as unknown as { __copie: string }).__copie = t;
          return Promise.resolve();
        },
      },
    });
  }, refuser);
}

async function provoquerErreur(page: Page, message: string) {
  await page.evaluate((m) => {
    setTimeout(() => {
      throw new Error(m);
    }, 0);
  }, message);
  await page.waitForFunction(() => (localStorage.getItem('pass.journal') ?? '').includes('essai'));
}

// Depuis l'étape 15, le titre de l'accueil est la date du jour, plus le mot « Accueil ».
const DATE = /^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d{1,2}(er)? \p{L}+$/u;

test.describe('navigation', () => {
  test('ouvre sur l\'accueil, avec 8 boutons visibles qui ouvrent chacun leur onglet', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-ecran="accueil"] h1')).toHaveText(DATE);
    const liens = page.locator('.nav-onglets a');
    await expect(liens).toHaveText(ONGLETS);
    for (const nom of ONGLETS) {
      await page.getByRole('link', { name: nom, exact: true }).first().click();
      if (nom === 'Accueil') await expect(page.locator('[data-ecran="accueil"] h1')).toHaveText(DATE);
      else await expect(page.locator('h1')).toHaveText(nom);
      await expect(page.locator('.nav-onglets a[aria-current="page"]')).toHaveText(nom);
      // L'onglet Cours a son contenu depuis l'étape 5 (liste des matières) ; les autres sont encore vides.
      if (nom === 'Cours') await expect(page.locator('[data-matiere]')).toHaveCount(8);
      else if (nom === 'Flashcards') await expect(page.locator('.vide')).toContainText('Aucune flashcard pour l\'instant');
      else if (nom === 'Planning') await expect(page.locator('.vide')).toContainText('Aucun cours suivi pour l\'instant');
      else if (nom === 'Agenda') await expect(page.locator('[data-ecran="agenda"] [data-vue-agenda]')).toBeVisible();
      else if (nom === 'QCM') await expect(page.locator('.vide')).toContainText('Aucune annale dans cette matière'); // étape 6
      else if (nom === 'Accueil') await expect(page.locator('[data-pense-bete]')).toBeVisible(); // étape 15
      else await expect(page.locator('.vide')).toContainText('vide pour l\'instant');
    }
  });

  test('une ancre inconnue ouvre l\'accueil, et le rechargement garde l\'onglet', async ({ page }) => {
    await page.goto('/#/nimportequoi');
    await expect(page.locator('[data-ecran="accueil"] h1')).toHaveText(DATE);
    await page.goto('/#/qcm');
    await page.reload();
    await expect(page.locator('h1')).toHaveText('QCM');
  });

  for (const [largeur, hauteur] of [[1210, 834], [1920, 1080], [2560, 1440], [800, 834]] as const) {
    test(`${largeur} × ${hauteur} : aucun débordement, barre visible, zones sans chevauchement`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: hauteur });
      for (const ancre of ['#/accueil', '#/cours', '#/reglages/diagnostic']) {
        await page.goto('/' + ancre);
        await page.waitForSelector('.nav');
        await expect(page.locator('[data-nuage]')).toBeVisible(); // caché exprès tant que la sauvegarde n'a pas fini de démarrer : mesuré avant, le test échouait parfois
        const mesures = await page.evaluate(() => {
          const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          const nav = r('.nav');
          const centre = r('.centre');
          const boutons = [...document.querySelectorAll('.nav-lien')].map((e) => e.getBoundingClientRect());
          return {
            debordeX: document.documentElement.scrollWidth > innerWidth,
            debordeY: document.documentElement.scrollHeight > innerHeight,
            navBas: Math.round(nav.bottom), navHaut: Math.round(nav.top), centreBas: Math.round(centre.bottom), hauteurFenetre: innerHeight,
            boutonsVisibles: boutons.every((b) => b.left >= 0 && b.right <= innerWidth && b.top >= nav.top - 1 && b.bottom <= nav.bottom + 1 && b.width > 0),
            chevauchement: boutons.some((a, i) => boutons.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom && b.top < a.bottom)),
          };
        });
        expect(mesures.debordeX, ancre).toBe(false);
        expect(mesures.debordeY, ancre).toBe(false);
        expect(mesures.navBas).toBe(mesures.hauteurFenetre);
        expect(mesures.centreBas).toBeLessThanOrEqual(mesures.navHaut);
        expect(mesures.boutonsVisibles, ancre).toBe(true);
        expect(mesures.chevauchement, ancre).toBe(false);
      }
    });
  }

  // Section 4.3 : barre fixée en bas, visible en permanence, quelle que soit la position dans la page, sur toutes les pages.
  // On force le pire cas (la page elle-même devient plus haute que l'écran et défile) : la barre doit rester collée au bas de l'écran.
  for (const ancre of ['accueil', 'planning', 'agenda', 'cours', 'flashcards', 'qcm', 'carnet', 'moyennes', 'reglages/compte', 'reglages/diagnostic']) {
    test(`barre de navigation collée au bas de l'écran, même quand la page défile : #/${ancre}`, async ({ page }) => {
      await page.goto('/#/' + ancre);
      await page.waitForSelector('.nav');
      await page.addStyleTag({ content: '.coque { height: 3500px !important; } html, body { overflow: auto !important; height: auto !important; }' });
      const mesure = () => page.evaluate(() => {
        const n = document.querySelector('.nav')!.getBoundingClientRect();
        return { bas: Math.round(n.bottom), haut: Math.round(n.top), fenetre: innerHeight, position: getComputedStyle(document.querySelector('.nav')!).position, defile: scrollY };
      });
      for (const y of [0, 700, 1800, 99999]) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        const m = await mesure();
        expect(m.position, `position à ${y}`).toBe('fixed');
        expect(m.bas, `bas de la barre quand la page est défilée de ${m.defile}`).toBe(m.fenetre);
        expect(m.haut).toBeLessThan(m.fenetre);
      }
    });
  }

  test('les noms des boutons disparaissent sous environ 1000 points de large (icônes seules)', async ({ page }) => {
    await page.setViewportSize({ width: 1210, height: 834 });
    await page.goto('/');
    await expect(page.locator('.nav-nom').first()).toBeVisible();
    await page.setViewportSize({ width: 900, height: 834 });
    await expect(page.locator('.nav-nom').first()).toBeHidden();
    await expect(page.getByRole('link', { name: 'Planning', exact: true })).toBeVisible(); // reste accessible par son nom
  });
});

test.describe('réglages', () => {
  test('le bouton de réglages de l\'Accueil ouvre les réglages : 7 rubriques dans l\'ordre, « Planning et horaires » ouverte', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Réglages', exact: true }).first().click();
    await expect(page.locator('.reglages-liste h1')).toHaveText('Réglages');
    await expect(page.locator('.rubrique-lien')).toHaveText(RUBRIQUES);
    await expect(page.locator('.rubrique-haut h2')).toHaveText('Planning et horaires');
    await expect(page.locator('.rubrique-lien[aria-current="page"]')).toHaveText('Planning et horaires');
    for (const nom of RUBRIQUES) {
      await page.locator('.rubriques').getByRole('link', { name: nom, exact: true }).click();
      await expect(page.locator('.rubrique-haut h2')).toHaveText(nom);
    }
  });

  test('l\'icône de réglages de chaque onglet ouvre la rubrique utile ; un onglet vide n\'en a pas', async ({ page }) => {
    for (const [onglet, rubrique] of [['cours', 'Mes cours et le Drive'], ['flashcards', 'Flashcards']] as const) {
      await page.goto(`/#/${onglet}`);
      await page.locator('a.bouton-reglages').click();
      await expect(page.locator('.rubrique-haut h2')).toHaveText(rubrique);
    }
    await page.goto('/#/qcm');
    await expect(page.locator('a.bouton-reglages')).toHaveCount(0);
  });

  test('la recherche trouve un réglage quelle que soit sa rubrique, et dit quand il n\'y a rien', async ({ page }) => {
    await page.goto('/#/reglages/matieres');
    await page.getByLabel('Chercher un réglage').fill('probleme');
    await expect(page.locator('.resultats a')).toContainText(['Signaler un problème']);
    await page.locator('.resultats a').first().click();
    await expect(page.locator('.rubrique-haut h2')).toHaveText('Aide');
    await page.goto('/#/reglages');
    await page.getByLabel('Chercher un réglage').fill('zzzqqq');
    await expect(page.locator('.vide')).toContainText('Aucun réglage ne correspond à « zzzqqq »');
  });

  test('« Valeurs par défaut » demande confirmation et ne touche pas aux données', async ({ page }) => {
    await page.goto('/#/reglages/flashcards');
    await page.evaluate(() => localStorage.setItem('donnee-test', 'intacte'));
    await expect(page.locator('[data-curseur="general"]')).toBeVisible(); // rubrique chargée
    await page.getByRole('button', { name: 'Valeurs par défaut' }).click();
    await expect(page.getByText('Remettre ces réglages à leur valeur par défaut ? Tes données ne sont pas touchées.')).toBeVisible();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('button', { name: 'Valeurs par défaut' })).toBeVisible();
    await page.getByRole('button', { name: 'Valeurs par défaut' }).click();
    await page.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.locator('[data-etat-defaut]')).toContainText('rien à remettre');
    expect(await page.evaluate(() => localStorage.getItem('donnee-test'))).toBe('intacte');
  });

  test('affiche le numéro et la date de la version', async ({ page }) => {
    await page.goto('/#/reglages/diagnostic');
    await ouvrirReglage(page, 'version');
    await expect(page.locator('[data-version-complete]')).toContainText(/Version 0\.1\.0 du \d\d\/\d\d\/\d{4} à \d\d:\d\d \([0-9a-z-]{7}\)/);
    await expect(page.locator('.reglages-version')).toHaveText(/^Version du \d\d\/\d\d\/\d{4}$/);
  });
});

test.describe('journal d\'erreurs et « Signaler un problème »', () => {
  test('journal vide : message clair, et la copie donne un texte avec la version', async ({ page }) => {
    await espionnerPressePapiers(page);
    await page.goto('/#/reglages/diagnostic');
    await expect(page.locator('[data-fenetre="journal"] .vide')).toHaveText('Aucune erreur enregistrée pour l\'instant.');
    await expect(page.locator('[data-ouvre="journal"]')).toContainText('vide');
    await page.getByRole('button', { name: 'Signaler un problème', exact: true }).click();
    await expect(page.locator('.message').first()).toContainText('Journal copié');
    const copie = await page.evaluate(() => (window as unknown as { __copie: string }).__copie);
    expect(copie).toContain('Version 0.1.0');
    expect(copie).toContain('Aucune erreur enregistrée.');
  });

  test('une erreur est enregistrée, affichée, copiée, et sans aucun secret', async ({ page }) => {
    await espionnerPressePapiers(page);
    await page.goto('/#/cours');
    await provoquerErreur(page, `essai : échec avec ${FAUSSE_CLE} pour a.b@exemple.fr`);
    await page.goto('/#/reglages/diagnostic');
    await expect(page.locator('[data-ouvre="journal"]')).toContainText('1 erreur');
    await ouvrirReglage(page, 'journal');
    await expect(page.locator('.journal .case')).toBeVisible();
    await page.locator('.journal .case').click(); // la liste : d'où elle vient et quand ; le message est dans le détail
    await expect(page.locator('[data-erreur]')).toContainText('essai : échec');
    await expect(page.locator('[data-erreur]')).not.toContainText(FAUSSE_CLE);
    await fermerReglage(page);
    await page.getByRole('button', { name: 'Signaler un problème', exact: true }).click();
    const copie = (await page.evaluate(() => (window as unknown as { __copie: string }).__copie))!;
    expect(copie).toContain('essai : échec');
    expect(copie).not.toContain(FAUSSE_CLE);
    expect(copie).not.toContain('exemple.fr');
    expect(await page.evaluate(() => localStorage.getItem('pass.journal'))).not.toContain(FAUSSE_CLE);
  });

  test('une erreur dans une promesse est aussi enregistrée', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      void Promise.reject(new Error('essai promesse'));
    });
    await page.waitForFunction(() => (localStorage.getItem('pass.journal') ?? '').includes('essai promesse'));
  });

  test('si la copie est refusée, le journal s\'affiche pour être copié à la main', async ({ page }) => {
    await espionnerPressePapiers(page, true);
    await page.goto('/#/reglages/diagnostic');
    await page.getByRole('button', { name: 'Signaler un problème', exact: true }).click();
    await expect(page.locator('.message').first()).toContainText('copie automatique n\'a pas marché');
    await expect(page.getByLabel('Journal à copier à la main')).toBeVisible();
    await expect(page.getByLabel('Journal à copier à la main')).toHaveValue(/Version 0\.1\.0/);
  });

  test('un texte venu de l\'extérieur s\'affiche comme du texte, jamais comme du HTML', async ({ page }) => {
    await page.goto('/');
    await provoquerErreur(page, 'essai <img src=x onerror="window.__pirate=1"><b>gras</b>');
    await page.goto('/#/reglages/diagnostic');
    await ouvrirReglage(page, 'journal');
    await page.locator('.journal .case').click();
    await expect(page.locator('[data-erreur]')).toContainText('<img src=x');
    expect(await page.locator('.fen:visible img, .fen:visible b').count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __pirate?: number }).__pirate)).toBeUndefined();
  });
});

test.describe('app installable et mises à jour', () => {
  test('la version stable lie son manifeste et n\'affiche pas de bandeau de test', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.bandeau-test')).toHaveCount(0);
    const m = await (await page.request.get('/manifest.webmanifest')).json();
    expect(m).toMatchObject({ name: 'Révision PASS', start_url: './', scope: './' });
    await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', './manifest.webmanifest');
  });

  test('le service worker met en cache le minimum pour ouvrir le site', async ({ page }) => {
    await page.goto('/#/planning');
    await page.evaluate(() => navigator.serviceWorker.ready);
    const fichiers = await page.evaluate(async () => {
      for (let i = 0; i < 40 && !(await caches.keys()).length; i++) await new Promise((r) => setTimeout(r, 250));
      const noms = await caches.keys();
      const cache = await caches.open(noms[0]!);
      return { noms, urls: (await cache.keys()).map((r) => new URL(r.url).pathname) };
    });
    expect(fichiers.noms).toEqual(['pass-stable-e2e-stable']);
    expect(fichiers.urls.some((u) => u.endsWith('.js'))).toBe(true);
    expect(fichiers.urls.some((u) => u.endsWith('.css'))).toBe(true);
    expect(fichiers.urls.some((u) => u.endsWith('.woff2'))).toBe(true);
    expect(fichiers.urls.some((u) => u.endsWith('/manifest.webmanifest'))).toBe(true);
  });

  // Playwright ne sait pas simuler le hors ligne sous WebKit (le rechargement échoue avant que le service worker réponde) :
  // ce contrôle tourne sur Chromium, et sur l'iPad (liste de vérifications) pour Safari.
  test('le site s\'ouvre hors ligne', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'limite de Playwright sous WebKit : à vérifier sur l\'iPad');
    await page.goto('/#/planning');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('h1')).toHaveText('Planning');
    await page.getByRole('link', { name: 'Agenda', exact: true }).click();
    await expect(page.locator('h1')).toHaveText('Agenda');
    await context.setOffline(false);
  });

  test('le bandeau de mise à jour apparaît quand une autre version est publiée, sans recharger tout seul', async ({ page }) => {
    await page.goto('/#/cours');
    await expect(page.locator('.bandeau-maj')).toBeHidden();
    let rechargements = 0;
    page.on('framenavigated', () => rechargements++);
    await page.route('**/version.json*', (route) => route.fulfill({ json: { build: 'autre-version', version: '9.9.9', date: '2027-01-01T00:00:00Z', mode: 'stable' } }));
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('.bandeau-maj')).toBeVisible();
    await expect(page.locator('.bandeau-maj')).toHaveText('Nouvelle version disponible — toucher pour mettre à jour');
    await page.waitForTimeout(1500);
    expect(rechargements).toBe(0);
    await expect(page.locator('h1')).toHaveText('Cours');
  });

  test('toucher le bandeau sans nouvelle version prête n\'efface rien et explique quoi faire', async ({ page }) => {
    test.setTimeout(30_000);
    await page.goto('/#/cours');
    await page.evaluate(() => navigator.serviceWorker.ready);
    // La réponse est simulée dans la page : l'interception réseau de Playwright ne voit pas les pages contrôlées par un service worker sous WebKit.
    await page.evaluate(() => {
      const vrai = window.fetch.bind(window);
      window.fetch = (entree, options) =>
        String(entree).includes('version.json')
          ? Promise.resolve(new Response(JSON.stringify({ build: 'autre-version' }), { status: 200 }))
          : vrai(entree, options);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('.bandeau-maj').click();
    await expect(page.locator('.bandeau-retour')).toContainText('pas encore prête', { timeout: 20_000 });
    await expect(page.locator('h1')).toHaveText('Cours');
  });

  test('la version de test affiche son bandeau, son nom et sa propre icône', async ({ page }) => {
    await page.goto('http://localhost:4174/');
    await expect(page.locator('.bandeau-test')).toHaveText('VERSION DE TEST');
    await expect(page).toHaveTitle('Révision PASS (TEST)');
    const m = await (await page.request.get('http://localhost:4174/manifest.webmanifest')).json();
    expect(m).toMatchObject({ name: 'Révision PASS (TEST)', id: expect.stringMatching(/\/preview\/$/) });
    await page.goto('http://localhost:4174/#/reglages/diagnostic');
    await expect(page.locator('[data-version-complete]')).toContainText('(test)');
  });
});

// iPad en paysage : aucune rubrique des réglages ne déborde à droite (boutons toujours visibles et touchables).
test('aucune rubrique des réglages ne sort de l\'écran à droite', async ({ page }) => {
  await page.route('https://generativelanguage.googleapis.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ models: [
    'gemini-3.5-pro-preview-avec-un-nom-tres-long', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-preview-tts', 'gemini-live-2.5-flash-native-audio',
  ].map((m) => ({ name: `models/${m}`, displayName: `Gemini ${m} (aperçu de démonstration)`, supportedGenerationMethods: ['generateContent'] })) }) }));
  await page.goto('/#/reglages/compte');
  await mettreCle(page, 'AQ.' + 'Ab3_d-E'.repeat(7) + 'x');
  await expect(page.locator('.message').filter({ hasText: 'Clé enregistrée' }).first()).toBeVisible();
  const largeur = page.viewportSize()!.width;
  for (const rubrique of ['compte', 'cours', 'diagnostic', 'sauvegardes', 'fonctions']) {
    await page.goto(`/#/reglages/${rubrique}`);
    await expect(page.locator('.reglages-contenu h2, .reglages-contenu h1').first()).toBeVisible();
    const deborde = await page.evaluate((l) => [...document.querySelectorAll('.reglages-contenu button, .reglages-contenu select, .reglages-contenu input')]
      .filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().right > l + 1).map((e) => (e as HTMLElement).innerText || e.getAttribute('aria-label')), largeur);
    expect(deborde, rubrique).toEqual([]);
    expect(await page.locator('.reglages-contenu').evaluate((e) => e.scrollWidth - e.clientWidth), rubrique).toBeLessThanOrEqual(1);
  }
  await page.goto('/#/reglages/compte');
  for (const id of ['cle-secours', 'limites-gemini', 'niveaux-taches', 'modeles-gemini']) { // les noms très longs sont maintenant dans les petites fenêtres
    await ouvrirReglage(page, id);
    const f = page.locator(`.fen[data-fenetre="${id}"]`);
    for (const detail of [false, true]) {
    if (detail) { const c = f.locator('[data-modele], [data-limites]').first(); if (!await c.count()) continue; await c.click(); }
    expect(await f.evaluate((e) => { const l = e.getBoundingClientRect().right; return [...e.querySelectorAll<HTMLElement>('button, select, input')].filter((x) => x.offsetParent && x.getBoundingClientRect().right > l).map((x) => x.innerText || x.getAttribute('aria-label')); }), id).toEqual([]);
    expect(await f.locator('.fenetre-corps').evaluate((e) => e.scrollWidth - e.clientWidth), id).toBeLessThanOrEqual(1);
    }
    if (await f.locator('[data-retour-fenetre]').count()) await f.locator('[data-retour-fenetre]').click();
  }
  const recharger = page.getByRole('button', { name: 'Recharger la liste des modèles' });
  await recharger.scrollIntoViewIfNeeded();
  await expect(recharger).toBeInViewport({ ratio: 1 });
});
