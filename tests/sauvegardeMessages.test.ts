// Aucune réussite annoncée si l'action a échoué (audit du 22/12/2026, n° 3) : ce que l'écran montre est `message`, et le résultat de l'action.
import { describe, expect, it } from 'vitest';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const REUSSITE = /restaurée|terminé|créée|remplacées/;
type Panne = 'réseau' | 'session expirée' | 'hors ligne' | 'Drive plein';
const casser = (m: Monde, c: Contexte, panne: Panne): void => {
  if (panne === 'réseau') c.fetchHook = async () => { throw new TypeError('coupé'); };
  if (panne === 'session expirée') m.drive.jetonValide = false;
  if (panne === 'hors ligne') c.etat.enLigne = false;
  if (panne === 'Drive plein') c.fetchHook = async (_u, i, suite) => (i?.method && i.method !== 'GET' ? new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } }), { status: 403 }) : suite());
};
// Un appareil à jour, avec une copie nommée et un export qui ne contiennent pas « nouvelle ».
async function preparer(): Promise<{ m: Monde; a: Contexte; copie: string; texte: string }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  expect(await a.sauv.creerCopieNommee('essai')).toBe(true);
  expect(a.sauv.message).toBe('Copie « essai » créée sur ton Drive.');
  const copie = (await a.sauv.listerCopies()).find((c) => c.genre === 'nommee')!.id;
  const texte = await a.sauv.exporterDonnees();
  await agir(a, [{ store: 'flashcards', put: { id: 'nouvelle' } }]);
  await a.sauv.envoyerMaintenant();
  return { m, a, copie, texte };
}

describe('échec : rien n\'est changé et l\'écran le dit', () => {
  for (const panne of ['réseau', 'session expirée', 'hors ligne', 'Drive plein'] as const) {
    for (const action of ['restauration', 'import'] as const) it(`${action}, ${panne}`, async () => {
      const { m, a, copie, texte } = await preparer();
      casser(m, a, panne);
      const ok = action === 'import' ? await a.sauv.importerDonnees(texte) : await a.sauv.restaurerCopie(copie);
      expect(ok).toBe(false);
      expect(await ids(a, 'flashcards')).toContain('nouvelle');
      expect(a.sauv.message).not.toMatch(REUSSITE);
      expect(a.sauv.message).toMatch(/Rien n'a été changé\.$/);
    });
    it(`copie nommée, ${panne} : ni « créée », ni l'ancienne phrase de réussite`, async () => {
      const { m, a } = await preparer();
      await agir(a, [{ store: 'reponses', put: { id: 'recente', question: 'q0' } }]);
      expect(await a.sauv.creerCopieNommee('deuxième')).toBe(true);
      casser(m, a, panne);
      expect(await a.sauv.creerCopieNommee('troisième')).toBe(false);
      expect(a.sauv.message).not.toMatch(REUSSITE);
      expect(a.sauv.message.length).toBeGreaterThan(20);
    });
    it(`« Sauvegarder maintenant », ${panne}, même sans rien en attente : pas « C'est fait »`, async () => {
      const { m, a } = await preparer();
      expect(await a.sauv.envoyerMaintenant()).toBe(true);
      casser(m, a, panne);
      expect(await a.sauv.envoyerMaintenant()).toBe(false);
    });
  }
  it('contenu d\'une copie illisible : la raison, jamais une ancienne phrase', async () => {
    const { m, a, copie } = await preparer();
    await a.sauv.creerCopieNommee('autre');
    casser(m, a, 'réseau');
    expect(await a.sauv.apercuCopie(copie)).toBeNull();
    expect(a.sauv.message).toMatch(/Google n'a pas répondu/);
  });
});

it('copie nommée quand l\'envoi est bloqué (garde-fou) : pas faite, et pas annoncée, au lieu d\'une copie d\'un ancien état', async () => {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, [...Array.from({ length: 50 }, (_, i) => ({ store: 'flashcards', put: { id: `x${i}` } })), { store: 'questions', put: { id: 'q0' } }]);
  await a.sauv.demarrer();
  await agir(a, [...Array.from({ length: 20 }, (_, i) => ({ store: 'flashcards', supprimer: `x${i}` })), { store: 'reponses', put: { id: 'recente', question: 'q0' } }]);
  expect(await a.sauv.creerCopieNommee('avant import')).toBe(false);
  expect(a.sauv.blocage?.code).toBe('garde-fou');
  expect(a.sauv.message).toMatch(/n'a pas été faite/);
  expect((await a.sauv.listerCopies()).filter((c) => c.genre === 'nommee')).toEqual([]);
});

it('restauration faite ici mais envoi coupé juste après : les deux sont dits, et l\'envoi finit au retour du réseau', async () => {
  const { a, copie } = await preparer();
  a.fetchHook = async (u, i, suite) => { if (/upload/.test(u) && i?.method === 'PATCH') throw new TypeError('coupé'); return suite(); };
  expect(await a.sauv.restaurerCopie(copie)).toBe(true);
  expect(await ids(a, 'flashcards')).not.toContain('nouvelle');
  expect(a.sauv.message).toMatch(/restaurée.*pas encore sur ton Drive/);
  a.fetchHook = null;
  await a.sauv.reprendre();
  expect(a.sauv.meta!.restaurationEnCours).toBeNull();
  expect(a.sauv.meta!.revisionEnvoyee).toBe(a.sauv.meta!.revisionLocale);
});

it('réussite : restauration et import l\'annoncent encore', async () => {
  const { a, copie, texte } = await preparer();
  expect(await a.sauv.restaurerCopie(copie)).toBe(true);
  expect(a.sauv.message).toBe('Copie restaurée : tes données ont été remplacées.');
  expect(await a.sauv.importerDonnees(texte)).toBe(true);
  expect(a.sauv.message).toBe('Import terminé : tes données ont été remplacées.');
});
