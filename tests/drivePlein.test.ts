// Google Drive plein (audit du 22/12/2026, n° 15) : nouveaux essais automatiques, espacés, jamais en boucle ; le message reste affiché tant que
// le Drive est plein, puis tout part tout seul dès qu'il y a de la place.
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agir, jeu, Monde, type Contexte } from './aides/monde';

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => { vi.useRealTimers(); });
const PLEIN = () => new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } }), { status: 403 });
const carte = (id: string) => [{ store: 'flashcards', put: { id, r: 'r', v: 'v' } }];
const surLeDrive = (m: Monde, id: string): boolean => m.drive.courants().some((f) => gunzipSync(f.contenu!).toString().includes(`"${id}"`));

async function plein(): Promise<{ m: Monde; a: Contexte; essais: () => number; liberer: () => void; attendre: (minutes: number, chaque?: (n: number) => Promise<void>) => Promise<void> }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  let refus = 0;
  m.drive.avant.push((r) => {
    if (r.methode === 'GET') return undefined;
    refus++;
    return PLEIN();
  });
  await agir(a, carte('enAttente'));
  await a.sauv.envoyerMaintenant();
  expect(a.sauv.blocage?.code).toBe('plein');
  // Le temps passe, minute par minute, sans que je touche à rien (sauf `chaque`).
  const attendre = async (minutes: number, chaque?: (n: number) => Promise<void>): Promise<void> => {
    for (let k = 1; k <= minutes; k++) {
      m.ms += 60_000;
      await vi.advanceTimersByTimeAsync(60_000);
      const occupe = (): boolean => m.contextes.some((c) => { const s = c.sauv as unknown as { enCours: unknown; enOuverture: boolean }; return !!s.enCours || s.enOuverture; });
      for (let i = 0; i < 5 || occupe(); i++) await new Promise((ok) => setImmediate(ok)); // la base et le Drive simulés finissent leur travail
      await chaque?.(k);
    }
  };
  return { m, a, essais: () => refus, liberer: () => { m.drive.avant = []; }, attendre };
}

describe('Drive plein', () => {
  it('six heures sans rien toucher : quelques essais espacés, message toujours affiché', async () => {
    const { a, essais, attendre } = await plein();
    const heures: number[] = [];
    let avant = essais();
    await attendre(360, async (k) => {
      expect(a.sauv.blocage?.code).toBe('plein');
      expect(a.sauv.indicateur().etat).toBe('bloquee');
      if (essais() > avant) { heures.push(k); avant = essais(); }
    });
    expect(heures).toEqual([5, 20, 50, 110, 170, 230, 290, 350]); // 5, 15, 30 minutes, puis toutes les heures
  });
  it('jamais « un nouveau fichier a été créé à côté » : rien n\'a pu être créé', async () => {
    const { a, liberer } = await plein();
    expect(a.sauv.alertes().map((x) => x.id)).toEqual(['blocage-plein']);
    liberer();
    await a.sauv.reessayer();
    expect(a.sauv.alertes()).toEqual([]);
  });
  it('modifications et retours dans l\'app pendant ce temps : pas un essai de plus', async () => {
    const { a, essais, attendre } = await plein();
    const n = essais();
    await attendre(4, async (k) => { await agir(a, carte(`pendant${k}`)); await a.sauv.envoyerSiEnAttente(); await a.sauv.reprendre(); });
    expect(essais()).toBe(n);
    expect(a.sauv.blocage?.message).toMatch(/Google Drive est plein/);
  });
  it('place libérée : tout part tout seul, le message disparaît, et le prochain « plein » repart de zéro', async () => {
    const { m, a, liberer, attendre } = await plein();
    await attendre(120);
    liberer();
    await attendre(61);
    expect([a.sauv.blocage, a.sauv.enAttente, surLeDrive(m, 'enAttente')]).toEqual([null, 0, true]);
    let refus = 0;
    m.drive.avant.push((r) => (r.methode === 'GET' ? undefined : (refus++, PLEIN())));
    await agir(a, carte('encore'));
    await a.sauv.envoyerMaintenant();
    const n = refus;
    await attendre(6);
    expect(refus).toBeGreaterThan(n);
  });
  for (const [bouton, action] of [['Réessayer', (a: Contexte) => a.sauv.reessayer()], ['Sauvegarder maintenant', (a: Contexte) => a.sauv.envoyerMaintenant()]] as const) it(`« ${bouton} » essaie tout de suite : encore plein, le message reste ; libéré, tout part`, async () => {
    const { m, a, essais, liberer } = await plein();
    const n = essais();
    let vu = true;
    const arret = a.sauv.surChangement(() => { vu &&= a.sauv.blocage?.code === 'plein'; });
    await action(a);
    expect([essais() > n, vu, a.sauv.blocage?.code]).toEqual([true, true, 'plein']); // jamais effacé, même un instant
    arret?.();
    liberer();
    await action(a);
    expect([a.sauv.blocage, a.sauv.enAttente, surLeDrive(m, 'enAttente')]).toEqual([null, 0, true]);
  });
  it('plein au moment où l\'app s\'ouvre sur un conflit : essais espacés aussi, puis le choix est proposé', async () => {
    const { m, a, liberer, attendre } = await plein();
    m.drive.avant = [];
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, carte('deB'));
    await b.sauv.envoyerMaintenant();
    let refus = 0;
    m.drive.avant.push((r) => (r.methode === 'GET' ? undefined : (refus++, PLEIN())));
    a.etat.enLigne = false; // l'ancienne page est fermée
    const c = m.recharger(a);
    await c.sauv.demarrer();
    expect([c.sauv.blocage?.code, c.sauv.phase === 'conflit']).toEqual(['plein', false]);
    refus = 0;
    await attendre(120, async () => { await c.sauv.reprendre(); });
    expect(refus).toBeLessThanOrEqual(5);
    liberer();
    await attendre(61);
    expect([c.sauv.blocage, c.sauv.phase]).toEqual([null, 'conflit']);
  });
});
