// La base et les fiches fictives des tests de l'onglet Planning (étape 13 bis). Aucun appel à Google ni à Gemini.
import { expect, type Page } from '@playwright/test';

export type Lignes = Record<string, Record<string, unknown>[]>;
const BASE = 'revision-pass-preview';
export async function ecrireBase(page: Page, lignes: Lignes): Promise<void> {
  if (!Object.keys(lignes).length) return;
  await page.evaluate(async ([nom, l]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open(nom as string); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const t = db.transaction(Object.keys(l), 'readwrite');
    for (const [store, x] of Object.entries(l as Lignes)) for (const y of x) t.objectStore(store).put(y);
    await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = () => ko(t.error); });
    db.close();
  }, [BASE, lignes] as const);
}
export const lireBase = (page: Page, store: string): Promise<Record<string, unknown>[]> => page.evaluate(async ([nom, s]) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(nom!); r.onsuccess = () => ok(r.result); });
  const l = await new Promise<Record<string, unknown>[]>((ok) => { const r = db.transaction(s!).objectStore(s!).getAll(); r.onsuccess = () => ok(r.result as Record<string, unknown>[]); });
  db.close();
  return l;
}, [BASE, store] as const);
const suite = (x: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${x}${i + 1}`);
export const fiche = (id: string, numero: number, titre: string, partie: number, pages: number, matiere = 'bca'): Record<string, unknown> => ({
  id, drive: id, canCopy: true, nom: `Fiche fictive ${id}.pdf`, chemin: 'Cours', racine: 'r0', md5: `m${id}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere, annee: 'precedente',
  statut: 'range', raison: null, identification: { numero, titre, edition: '2025-2026', partie: { n: partie, total: null, fin: false }, plages: [] }, confirme: false, lecture: 'texte', modele: null,
  pages: ['couv' + id, ...suite(id, pages)].map((g, p) => ({ type: 'tapee', numero: p || null, empreinte: g, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `${g}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], doublonDe: null, attendGemini: false, ajoute: 0,
});
export const FICHES = [fiche('p1', 3, 'Lois fictives', 1, 6), fiche('p2', 3, 'Lois fictives', 2, 5), fiche('q1', 4, 'Autre cours fictif', 1, 4), ...['Membrane inventée', 'Noyau inventé', 'Cycle inventé', 'Signal inventé', 'Trafic inventé', 'Mort cellulaire inventée'].map((t, i) => fiche(`r${i}`, 5 + i, t, 1, 4)),
  fiche('s1', 1, 'Rayons inventés', 1, 5, 'biophysique'), fiche('s2', 2, 'Ondes inventées', 1, 5, 'biophysique'), fiche('t1', 1, 'Paroi inventée', 1, 5, 'anat-tronc')];
export const erreurs: string[] = [];
export async function preparer(page: Page, quand: string, lignes: Lignes): Promise<void> {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(quand));
  await page.goto('/#/planning');
  await expect(page.locator('[data-tableau-vide]')).toBeVisible();
  await ecrireBase(page, lignes);
  await page.reload();
  await expect(page.locator('[data-ajouter-cours]')).toBeEnabled();
}
