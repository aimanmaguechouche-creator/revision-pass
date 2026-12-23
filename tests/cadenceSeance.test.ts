// Étape 10 : pendant une séance, chaque réponse est tout de suite sur l'iPad ; le Drive la reçoit une fois par minute au plus, et tout de suite à
// la fin ou en quittant l'app. Les durées sont raccourcies (400 ms pour une minute), l'horloge est la vraie.
import { describe, expect, it } from 'vitest';
import { agir, jeu, Monde, nonGet, type Contexte } from './aides/monde';

const MINUTE = 400;
const attendre = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
async function pret(): Promise<{ m: Monde; a: Contexte; envois: () => number; repondre: (n: number) => Promise<void> }> {
  const m = new Monde();
  const a = m.contexte('A', { deps: { regroupementMs: 10, intervalleSeanceMs: MINUTE, horloge: () => Date.now() } });
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  await a.sauv.envoyerMaintenant();
  const depart = m.drive.journal.length;
  return {
    m, a,
    envois: () => nonGet(m.drive, depart).filter((x) => x.chemin.startsWith('/upload/')).length, // un seul fichier change (« progression ») : un envoi = un fichier
    // Comme `enregistrer` : la base d'abord, puis le moteur est prévenu.
    repondre: async (n) => { await a.base.ecrire([{ store: 'niveaux-cartes', put: { id: `f${n % 6}`, h: [[20800 + n, 3, 4]] } }]); a.sauv.apresModification(); },
  };
}
const aJour = async (a: Contexte): Promise<boolean> => { const x = await a.base.lireMeta(); return x.revisionLocale === x.revisionEnvoyee; };

describe('envois pendant une séance de flashcards', () => {
  it('beaucoup de réponses rapprochées : un envoi par « minute » au plus, et la suivante ne repousse jamais l\'envoi', async () => {
    const { a, envois, repondre } = await pret();
    a.sauv.seance(true);
    const debut = Date.now();
    let n = 0;
    while (Date.now() - debut < MINUTE * 3.5) { await repondre(n++); await attendre(15); }
    expect(n).toBeGreaterThan(30);
    expect(a.sauv.indicateur().libelle).toMatch(/dans la minute|en cours/);
    expect(envois()).toBeGreaterThanOrEqual(2); // l'envoi n'attend pas une pause dans mes réponses
    expect(envois()).toBeLessThanOrEqual(4);
    a.sauv.seance(false);
    await attendre(60);
    expect(await aJour(a)).toBe(true); // fin de séance : tout part sans attendre
  });
  it('réponse donnée pendant un envoi : elle part à la « minute » suivante, jamais oubliée', async () => {
    const { a, envois, repondre } = await pret();
    a.sauv.seance(true);
    let ouvrir: () => void = () => undefined;
    const porte = new Promise<void>((ok) => { ouvrir = ok; });
    let arrivee: () => void = () => undefined;
    const enRoute = new Promise<void>((ok) => { arrivee = ok; });
    a.fetchHook = async (_u, i, suite) => { if (i?.method === 'PATCH') { arrivee(); await porte; } return suite(); };
    await repondre(1);
    await enRoute;
    await repondre(2);
    ouvrir();
    await attendre(80);
    expect([envois(), await aJour(a)]).toEqual([1, false]);
    await attendre(MINUTE + 80);
    expect([envois(), await aJour(a)]).toEqual([2, true]);
    await attendre(MINUTE + 80);
    expect(envois()).toBe(2); // plus rien à envoyer : aucun envoi
    a.sauv.seance(false);
  });
  it('app quittée : ce qui attend part tout de suite ; hors ligne, rien ne se perd et tout part au retour du réseau', async () => {
    const { a, envois, repondre } = await pret();
    a.sauv.seance(true);
    await repondre(1);
    await a.sauv.envoyerSiEnAttente();
    expect([envois(), await aJour(a)]).toEqual([1, true]);
    a.etat.enLigne = false;
    for (let n = 2; n < 6; n++) await repondre(n);
    await attendre(MINUTE + 80);
    a.sauv.seance(false);
    await attendre(30);
    expect([envois(), await aJour(a)]).toEqual([1, false]);
    expect(a.sauv.indicateur().libelle).toBe('Hors ligne : 4 modifications en attente');
    a.etat.enLigne = true;
    await a.sauv.reprendre();
    expect(await aJour(a)).toBe(true);
  });
  it('hors séance : l\'envoi quelques secondes après la dernière action, comme avant', async () => {
    const { a, envois, repondre } = await pret();
    for (let n = 0; n < 5; n++) await repondre(n);
    await attendre(80);
    expect([envois(), await aJour(a)]).toEqual([1, true]);
  });
});
