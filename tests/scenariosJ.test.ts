// Étape 12, livraison 2 : séances de J jouées au hasard sur une vraie base (réponses, tours, relecture, « Terminer », annulation, panne d'écriture, app fermée,
// cours supprimé ou restauré, saisie du soir, jours qui passent), comparées à un modèle écrit à part. Autres parties : `SCENARIOS=200 DEPART=1000`.
import { expect, it } from 'vitest';
import { ErreurBase } from '../src/services/base';
import { jourRevision, type Maitrise } from '../src/domain/revision';
import type { Rang, Ressenti } from '../src/domain/methodeJ';
import { carteDe } from './aides/cartes';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const N = Number(env['SCENARIOS'] ?? 30), DEPART = Number(env['DEPART'] ?? 0);
const hasard = (g: number) => () => { g = (g + 0x6d2b79f5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const G = { v1: ['va', 'vb', 'vc', 'vd'] };
const MIN = 60_000;

async function partie(graine: number): Promise<{ finis: number; reponses: number; annules: number }> {
  const alea = hasard(graine), un = <T,>(l: readonly T[]): T => l[Math.floor(alea() * l.length)]!;
  const s = await site({ fichiers: [fiche('v1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G.v1 })], graines: G, tableau: true });
  s.e.travaille = false;
  const auj = () => jourRevision(s.e.t);
  await s.ecrire([2, 3, 4].flatMap((page) => [1, 2].map((i) => { const c = carteDe(`p${page}-${i}`, { chapitre: 3 }); return { store: 'flashcards' as const, put: { ...c, source: { ...c.source, fichier: 'v1', md5: 'md5-v1', page } } as never }; })));
  const c = s.chapitre('bca', 3)!;
  await s.tableau.ajouter({ id: 'l1', m: 'bca', chapitre: c, titre: '', j0: auj() - 1, plage: [0, 1], dif: 'moyen', long: 'moyenne' });
  await s.tableau.ajouter({ id: 'l2', m: 'bca', chapitre: c, titre: '', j0: auj(), plage: [2, 2], dif: 'moyen', long: 'moyenne' });
  await s.tableau.ajouter({ id: 'l3', m: 'bca', chapitre: null, titre: 'Sans fiche', j0: auj(), plage: null, dif: 'moyen', long: 'moyenne' });
  // Le modèle : la moins bonne note de chaque carte, jour par jour ; les J que les séances ont finis, avec la photo d'avant pour « Annuler ».
  let notes: Record<string, Record<number, number>> = {}, avant: { notes: typeof notes; j: string } | null = null;
  const finis = new Map<string, { ct: string; prev: number; d: number }>();
  const c0 = { finis: 0, reponses: 0, annules: 0 };
  const base = async () => ({ niveaux: await s.base.lireTout('niveaux-cartes'), seances: await s.base.lireTout('seances'), jours: await s.base.lireTout('jours') });
  // Un refus attendu a un message clair et n'écrit rien.
  const tente = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { if (e instanceof ErreurBase || (e instanceof Error && e.constructor === Error)) { return null; } throw e; } };
  const journal: string[] = [];
  const noterFin = (x: { fin?: unknown; ab?: unknown; j?: string; ct?: string; prev?: number }, d: number): void => { if (x.fin && !x.ab) { finis.set(x.j!, { ct: x.ct!, prev: x.prev!, d }); c0.finis++; } };
  try {
    for (let k = 0; k < 90; k++) {
      s.e.t += Math.floor(alea() * 4) * MIN;
      const l = un(s.revision.seancesJ()) as ReturnType<typeof s.revision.seancesJ>[number] | undefined, id = l?.seance.id, j = l?.seance.j;
      const jourS = l?.jour ?? auj();
      const x = alea();
      if (x < 0.14) {
        const e = un([...s.tableau.liste().aujourdhui]);
        if (e && !s.revision.seanceJ(`${e.ligne.id}:${e.renfort ? 'R' : ''}${e.r}`)) { const jid = `${e.ligne.id}:${e.renfort ? 'R' : ''}${e.r}`; journal.push(`commencer ${jid}`); const r = await Promise.all([1, 2].map(() => tente(() => s.revision.commencer({ g: 'j', m: 'bca', c: null, p: null, j: jid })))); expect(r.filter(Boolean).length).toBeLessThanOrEqual(1); }
      } else if (x < 0.6 && l && l.reste.length) {
        const carte = l.reste[0]!, n = un([1, 2, 3, 3, 4, 4] as Maitrise[]), photo = structuredClone(notes), panne = alea() < 0.1;
        journal.push(`${panne ? 'panne ' : ''}répondre ${j} ${carte} ${n}`);
        if (panne) {
          const b = await base();
          s.e.panneJ = () => { throw new ErreurBase('interrompue', 'panne simulée'); };
          expect(await tente(() => s.revision.repondre(id!, carte, n, MIN))).toBeNull();
          s.e.panneJ = null;
          expect(await base()).toEqual(b);
        } else {
          const r = await Promise.all([1, 2].map(() => tente(() => s.revision.repondre(id!, carte, n, MIN)))); // double appui
          const ok = r.filter((y) => y !== null);
          expect(ok.length).toBeLessThanOrEqual(1);
          if (ok[0]) { c0.reponses++; const f = (notes[carte] ??= {}); f[jourS] = Math.min(f[jourS] ?? 9, n); avant = { notes: photo, j: j! }; noterFin(ok[0], jourS); }
        }
      } else if (x < 0.68 && l) {
        journal.push(`relire ${j}`);
        if (l.seance.rl && l.seance.rl.d === null) await tente(() => s.revision.relire(id!));
        const r = await tente(() => s.revision.relu(id!)); if (r) noterFin(r, jourS);
      } else if (x < 0.74 && l?.revoir.length && !l.reste.length) { journal.push(`refaire ${j}`); await tente(() => s.revision.refaire(id!, l.seance.tour, MIN)); }
      else if (x > 0.74 && x < 0.77 && l) { journal.push(`terminer ${j}`); const r = await tente(() => s.revision.terminerJ(id!, MIN)); if (r) noterFin(r, jourS); }
      else if (x < 0.82) {
        if (x < 0.77) continue; // rien à faire pour cette action
        journal.push('annuler');
        const r = await tente(() => s.revision.annuler(MIN));
        if (r?.j) { expect(avant).not.toBeNull(); notes = avant!.notes; finis.delete(avant!.j); avant = null; c0.annules++; }
      } else if (x < 0.88) { journal.push('app fermée'); await s.relire(); }
      else if (x < 0.90) {
        const lig = un(s.tableau.toutes());
        if (lig) { journal.push(`supprimer ${lig.id}`); await tente(() => s.tableau.supprimer(lig.id)); s.e.t += MIN; const cle = (await s.tableau.supprimees())[0]; if (cle && alea() < 0.8) { journal.push('restaurer'); await tente(() => s.tableau.restaurer(cle.id)); } }
      } else if (x < 0.93) {
        const e = un(s.tableau.liste().aujourdhui);
        if (e) { const jid = `${e.ligne.id}:${e.renfort ? 'R' : ''}${e.r}`; journal.push(`hors du site ${jid}`); await tente(() => s.tableau.saisir([{ id: e.ligne.id, r: e.r as Rang, renfort: e.renfort, s: un([0, 33, 67, 100] as Ressenti[]) }])); }
      } else { s.e.t += Math.floor(1 + alea() * 40) * 60 * MIN; journal.push(`temps → ${auj()}`); }

      const b = await base();
      const h = Object.fromEntries(b.niveaux.filter((y) => (y['h'] as unknown[]).length).map((y) => [y.id, Object.fromEntries((y['h'] as number[][]).map((z) => [z[0]!, z[1]!]))]));
      expect(h).toEqual(Object.fromEntries(Object.entries(notes).filter(([, f]) => Object.keys(f).length)));
      const vivantes = b.seances.filter((y) => y['g'] === 'j' && !y['fin']);
      expect(new Set(vivantes.map((y) => y['j'])).size).toBe(vivantes.length);
      const presentes = new Set(s.tableau.toutes().map((y) => y.id));
      for (const [jid, f] of finis) if (presentes.has(jid.split(':')[0]!)) expect(b.jours.find((y) => y.id === jid)).toMatchObject({ etat: 'fait', ct: f.ct, prev: f.prev, d: f.d });
      for (const y of b.jours) if (y['ms'] !== undefined) expect(finis.has(String(y.id))).toBe(true); // un J mesuré vient toujours d'une séance finie
    }
    const vues = () => s.tableau.toutes().map((l) => [l.id, s.tableau.vue(l).etat, s.revision.seancesJ().map((y) => y.seance)]);
    const v = structuredClone(vues()); await s.relire(); expect(vues()).toEqual(v); // la mémoire et la base disent la même chose
  } catch (e) { throw new Error(`partie ${graine} : ${journal.slice(-14).join(' | ')}\n${String(e)}`, { cause: e }); }
  return c0;
}
it('parties au hasard : aucune réponse ni aucun J perdu ou compté deux fois', async () => {
  const t = { finis: 0, reponses: 0, annules: 0 };
  for (let i = 0; i < N; i++) { const r = await partie(DEPART + i); t.finis += r.finis; t.reponses += r.reponses; t.annules += r.annules; }
  if (env['SCENARIOS']) console.log(JSON.stringify(t));
  expect(t.finis).toBeGreaterThan(N); expect(t.reponses).toBeGreaterThan(5 * N); expect(t.annules).toBeGreaterThan(0);
}, 120_000);
