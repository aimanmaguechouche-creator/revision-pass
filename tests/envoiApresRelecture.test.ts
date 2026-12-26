// Une modification faite pendant un envoi qui ne fait que relire le Drive (retour dans l'app ou du réseau) partait seulement à la modification
// suivante, ou au prochain retour dans l'app (défaut corrigé le 26/12/2026). Le minuteur habituel repart maintenant, et seulement quand la
// relecture s'est bien passée : après une panne, hors ligne, sans session, avec un blocage, un conflit ou un autre appareil en train d'envoyer,
// les règles d'avant ne changent pas.
import { describe, expect, it, vi } from 'vitest';
import { agir, ids, jeu, Monde, nonGet, type Contexte } from './aides/monde';

const MINUTE = 400;
const attendre = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
const reponse = (id: string) => ({ store: 'reponses' as const, put: { id, question: 'q0' } });
const DELAIS = { regroupementMs: 10, horloge: () => Date.now() };

async function pret(deps = {}): Promise<{ m: Monde; a: Contexte }> {
  const m = new Monde();
  const a = m.contexte('A', { deps: { ...DELAIS, ...deps } });
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  await a.sauv.envoyerMaintenant();
  return { m, a };
}
const aJour = async (a: Contexte): Promise<boolean> => { const x = await a.base.lireMeta(); return x.revisionLocale === x.revisionEnvoyee; };
// Comme `enregistrer` : la base d'abord, puis le moteur est prévenu.
async function modifier(a: Contexte, id = 'pendant'): Promise<void> {
  await a.base.ecrire([reponse(id)]);
  a.sauv.apresModification();
}
// Une modification qui arrive juste APRÈS que l'envoi en cours a regardé ce qu'il y avait à envoyer : il ne la voit donc pas.
function pendant(a: Contexte, lecture: 'instantane' | 'lireMeta', avant: () => void = () => undefined): void {
  const vraie = (a.base[lecture] as () => Promise<unknown>).bind(a.base);
  vi.spyOn(a.base, lecture as 'lireMeta').mockImplementationOnce(async () => {
    const lu = await vraie();
    await modifier(a);
    avant();
    return lu as never;
  });
}

describe('modification pendant un envoi qui ne fait que relire le Drive', () => {
  it('retour dans l\'app : elle part ensuite toute seule, une seule fois', async () => {
    const { m, a } = await pret();
    const depart = m.drive.journal.length;
    pendant(a, 'instantane');
    const envoyer = vi.spyOn(a.sauv, 'envoyer');
    await a.sauv.reprendre();
    expect(await aJour(a)).toBe(false); // la relecture n'avait rien à envoyer
    await attendre(100);
    expect([await aJour(a), a.sauv.indicateur().etat]).toEqual([true, 'ok']);
    expect(envoyer).toHaveBeenCalledTimes(2); // la relecture, puis le minuteur : rien d'autre ensuite
    expect(nonGet(m.drive, depart).filter((x) => x.chemin.startsWith('/upload/'))).toHaveLength(1);
  });

  it('retour du réseau après une coupure : de même', async () => {
    const { a } = await pret();
    a.etat.enLigne = false;
    await a.sauv.reprendre();
    a.etat.enLigne = true;
    pendant(a, 'instantane');
    await a.sauv.reprendre();
    await attendre(100);
    expect([await aJour(a), a.sauv.indicateur().etat]).toEqual([true, 'ok']);
  });

  it('pendant une mise à jour depuis le Drive (l\'autre appareil avait avancé) : de même', async () => {
    const { m, a } = await pret();
    const b = m.contexte('B', { deps: DELAIS });
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, [reponse('deB')]);
    await b.sauv.envoyerMaintenant();
    const vraie = a.base.ecrireMeta.bind(a.base);
    let fait = false;
    vi.spyOn(a.base, 'ecrireMeta').mockImplementation(async (patch) => {
      await vraie(patch);
      if (!fait && 'imagesEnvoyees' in patch) { fait = true; await modifier(a); } // les données de B viennent d'arriver
    });
    await a.sauv.reprendre();
    expect(fait).toBe(true);
    await attendre(100);
    expect(await aJour(a)).toBe(true);
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toEqual(expect.arrayContaining(['deB', 'pendant']));
  });

  it('une deuxième demande sans rien à envoyer ne fait rien partir, et rien ne tourne en boucle', async () => {
    const { m, a } = await pret();
    const depart = m.drive.journal.length;
    const envoyer = vi.spyOn(a.sauv, 'envoyer');
    await Promise.all([a.sauv.reprendre(), a.sauv.reprendre()]);
    await attendre(100);
    expect(envoyer.mock.calls.length).toBeLessThanOrEqual(3);
    expect(nonGet(m.drive, depart)).toEqual([]);
  });
});

describe('le minuteur ne repart pas quand une autre règle s\'applique', () => {
  // Un seul appel à `envoyer` : celui du test. La modification reste sur l'iPad.
  async function sansRelance(a: Contexte, f: () => Promise<void> = () => a.sauv.reprendre()): Promise<void> {
    const envoyer = vi.spyOn(a.sauv, 'envoyer');
    await f();
    await attendre(100);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(await aJour(a)).toBe(false);
  }
  const panne = (a: Contexte): void => { a.fetchHook = () => Promise.reject(new TypeError('Load failed')); };

  it('panne pendant la relecture', async () => {
    const { a } = await pret();
    a.fetchHook = async () => { panne(a); await modifier(a); throw new TypeError('Load failed'); };
    await sansRelance(a);
  });
  it('panne juste après la modification (lecture du Drive réussie, envoi raté)', async () => {
    const { a } = await pret();
    await agir(a, [reponse('avant')]);
    pendant(a, 'instantane', () => panne(a));
    await sansRelance(a);
  });
  it('hors ligne', async () => {
    const { a } = await pret();
    a.etat.enLigne = false;
    pendant(a, 'lireMeta');
    await sansRelance(a);
  });
  it('sans session Google : le site demande la reconnexion, une seule fois', async () => {
    const { a } = await pret();
    a.etat.jeton = false;
    pendant(a, 'lireMeta');
    await sansRelance(a);
    expect(a.etat.enFile).toEqual(['sauvegarde']);
  });
  it('blocage (dossier de sauvegardes dans la corbeille)', async () => {
    const { m, a } = await pret();
    m.drive.parNom('Révision PASS — Sauvegardes')[0]!.trashed = true;
    a.fetchHook = async (_u, _i, suite) => { a.fetchHook = null; await modifier(a); return suite(); };
    await sansRelance(a);
    expect(a.sauv.blocage?.code).toBe('dossier-corbeille');
  });
  it('Drive plein', async () => {
    const { m, a } = await pret();
    await agir(a, [reponse('avant')]);
    m.drive.avant.push((r) => (r.methode === 'GET' ? undefined : new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } }), { status: 403 })));
    pendant(a, 'instantane');
    await sansRelance(a);
    expect(a.sauv.blocage?.code).toBe('plein');
  });
  it('conflit', async () => {
    const { m, a } = await pret();
    const b = m.contexte('B', { deps: DELAIS });
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, [reponse('deB')]);
    await b.sauv.envoyerMaintenant();
    await agir(a, [reponse('deA')]);
    pendant(a, 'instantane');
    await sansRelance(a);
    expect(a.sauv.phase).toBe('conflit');
  });
  it('envoi d\'un autre appareil en cours', async () => {
    const { m, a } = await pret();
    const b = m.contexte('B', { deps: DELAIS });
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, [reponse('deB')]);
    let ouvrir = (): void => undefined;
    const porte = new Promise<void>((ok) => { ouvrir = ok; });
    let envoiB: Promise<unknown> = Promise.resolve();
    const progression = b.sauv.meta!.idsDrive.progression!;
    await new Promise<void>((arrive) => {
      b.fetchHook = async (u, i, suite) => { if (i?.method === 'PATCH' && u.includes(progression)) { arrive(); await porte; } return suite(); };
      envoiB = b.sauv.envoyerMaintenant();
    });
    pendant(a, 'instantane');
    await sansRelance(a);
    expect(a.sauv.message).toContain('Une autre copie du site');
    ouvrir();
    await envoiB;
  });
});

describe('pendant une séance de flashcards', () => {
  it('modification pendant une relecture : un envoi par « minute » au plus, comme avant', async () => {
    const { m, a } = await pret({ intervalleSeanceMs: MINUTE });
    a.sauv.seance(true);
    const depart = m.drive.journal.length;
    const envois = (): number => nonGet(m.drive, depart).filter((x) => x.chemin.startsWith('/upload/')).length;
    pendant(a, 'instantane');
    await a.sauv.reprendre();
    await attendre(MINUTE / 2);
    expect([envois(), await aJour(a)]).toEqual([0, false]);
    await attendre(MINUTE);
    expect([envois(), await aJour(a)]).toEqual([1, true]);
    await attendre(MINUTE + 50);
    expect(envois()).toBe(1);
    a.sauv.seance(false);
  });
});
