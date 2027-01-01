// Une semaine inventée et chargée pour les tests de l'onglet Agenda (étape 14) : aucun vrai cours, aucun vrai horaire. Mardi 12/01/2027, 14 h 05.
import { expect, type Page } from '@playwright/test';
import { carteDe } from './cartes';
import { FauxAgenda } from './fauxAgenda';
import { ecrireBase, erreurs, FICHES, preparer, type Lignes } from './planning';

export const MARDI = '2027-01-12T13:05:00Z';
export const J = (iso: string): number => Date.parse(`${iso}T12:00:00Z`) / 86_400_000 - 0.5;
export const LIGNE = (id: string, j0: string, plus: Record<string, unknown> = {}) => ({ id, m: 'bca', c: null, titre: `Cours ${id}`, j0: J(j0), pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: Date.parse(`${j0}T12:00:00Z`), ...plus });
export const FAIT = (ligne: string, r: number, d: string, plus: Record<string, unknown> = {}) => ({ id: `${ligne}:${r}`, ligne, r, etat: 'fait', d: J(d), s: 67, f: null, ...plus });
export const PLAGES = (semaine: [number, number][]) => ({ id: 'plages', valeur: { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, () => ({ plages: semaine.map(([a, b]) => ({ debut: a * 60, fin: b * 60 })) })) }], cours: Array.from({ length: 7 }, () => false) } });
export const COURS = (jour: string, debut: number, fin: number, titre: string, m: string | null = 'biophysique', plus: Record<string, unknown> = {}) => ({ id: `${jour}T${debut}`, jour: J(jour), debut, fin, genre: 'cours', ue: 'UE Inventée', sous: 'Cours', titre, prof: 'Pr INVENTE', m, ag: true, ...plus });
export const SEMAINE = (lundi: string, cours: unknown[]) => ({ id: `edt:${lundi}`, valeur: { cours } });
export const TUTORAT = (id: string, genre: 'colle' | 'seance', m: string, jour: string, debut: number) => ({ id: `tutorat:${id}`, valeur: { genre, m, jour: J(jour), debut, duree: 90, chapitres: null } });
export const EVT = (id: string, jour: string, de: string, a: string, titre: string, plus: Record<string, unknown> = {}) => ({ id, summary: titre, start: { dateTime: `${jour}T${de}:00+01:00` }, end: { dateTime: `${jour}T${a}:00+01:00` }, ...plus });

const CARTES = [2, 3, 4].map((p) => { const c = carteDe(`k${p}`, { matiere: 'bca', chapitre: 3, recto: `Question ${p} ?` }); return { ...c, source: { ...c.source, fichier: 'p1', md5: 'mp1', page: p, edition: '2025-2026' } }; });

export const chargee = (): Lignes => ({
  'fichiers-drive': FICHES as never, flashcards: CARTES as never, 'niveaux-cartes': CARTES.map((c) => ({ id: c.id, h: [[J('2027-01-01'), 3, 3]] })),
  reglages: [PLAGES([[14, 18], [19, 20]]), { id: 'vacances', valeur: [] },
    SEMAINE('2027-01-11', [COURS('2027-01-11', 480, 600, 'Optique inventée', 'biophysique', { valide: true }), COURS('2027-01-13', 480, 600, 'Ondes inventées', 'biophysique', { valide: true }), COURS('2027-01-14', 600, 720, 'Cinétique inventée', 'biostat')]),
    TUTORAT('t1', 'colle', 'biostat', '2027-01-14', 17 * 60)],
  lignes: [LIGNE('a', '2027-01-11', { m: 'biophysique', titre: 'Radioactivité inventée' }), LIGNE('c', '2027-01-05', { m: 'biostat', titre: 'Probabilités inventées' }), LIGNE('e', '2027-01-07', { m: 'anat-abdomen', titre: 'Paroi inventée' }),
    { ...LIGNE('l', '2027-01-11', { titre: 'Lois fictives', c: 3, ed: '2025-2026', attente: false }), pages: [{ fichier: 'p1', md5: 'mp1', ed: '2025-2026', de: 2, a: 4 }] }],
  jours: [FAIT('c', 0, '2027-01-05'), FAIT('c', 1, '2027-01-06'), FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08'), FAIT('e', 3, '2027-01-11')],
});

export const consignes: string[] = []; // les demandes d'écriture reçues par le faux Google
// Compte lié et jeton encore bon ; le faux Google répond à la lecture comme à l'écriture.
export async function avecAgenda(page: Page, quand: string, faux: FauxAgenda, lignes: Lignes): Promise<void> {
  consignes.length = 0;
  await page.addInitScript(([t]) => {
    localStorage.setItem('preview.pass.google', JSON.stringify({ clientId: 'c.apps.googleusercontent.com', methode: 'fenetre', dossiers: [], compte: { email: 'moi@exemple.fr', permissionId: 'P1' } }));
    localStorage.setItem('preview.pass.google.jeton', JSON.stringify({ jeton: 'tok', expiration: (t as number) + 3_000_000, permissionId: 'P1', clientId: 'c.apps.googleusercontent.com' }));
  }, [Date.parse(quand)]);
  await preparer(page, quand, {});
  await page.route('https://www.googleapis.com/calendar/v3/**', (r) => {
    const q = r.request();
    if (q.method() !== 'GET') consignes.push(`${q.method()} ${new URL(q.url()).pathname}`);
    const x = faux.repondre(q.url(), q.method(), q.postData());
    return x ? r.fulfill({ status: x.status, contentType: 'application/json', body: x.body }) : r.abort();
  });
  await ecrireBase(page, { ...lignes, reglages: [...(lignes.reglages ?? []), { id: 'agenda', valeur: { coches: ['primary'], ignores: [], vu: true } }] });
  await page.reload();
  await expect(page.locator('[data-ajouter-cours]')).toBeEnabled();
}
export const allerAgenda = async (page: Page): Promise<void> => { await page.evaluate(() => { location.hash = '#/agenda'; }); await expect(page.locator('[data-vue-agenda]')).toBeVisible(); };
export { erreurs, preparer, ecrireBase };
