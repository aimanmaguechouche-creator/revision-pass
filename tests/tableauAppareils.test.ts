// Étape 12, point 10 : deux appareils avec la vraie sauvegarde (Drive simulé), puis tout le semestre à la vraie taille.
import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import { DERNIER_TOUR, type JourJ, type Ligne, type Ressenti } from '../src/domain/methodeJ';
import { jourRevision } from '../src/domain/revision';
import { Monde, type Contexte } from './aides/monde';
import { site } from './aides/site';
import { fiche, suite } from './aides/suivis';

const alea = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
type Site = Awaited<ReturnType<typeof site>>;
const FICHES: FichierSuivi[] = [1, 2, 3].map((n) => fiche(`f${n}`, 'precedente', n, `Cours fictif numéro ${'un deux trois'.split(' ')[n - 1]}`, { matiere: 'bca', partie: 'Partie 1', pages: suite(`p${n}x`, 0, 11) }));
const ordre = <T extends { id: string }>(l: T[]): T[] => [...l].sort((x, y) => x.id.localeCompare(y.id));
const suivi = async (c: Contexte) => ({ lignes: ordre(await c.base.lireTout('lignes') as never), jours: ordre(await c.base.lireTout('jours') as never), corbeille: ordre(await c.base.lireTout('corbeille') as never) });

async function agir(s: Site, h: () => number, nom: string): Promise<void> {
  const lignes = s.tableau.toutes(), x = h(), auj = jourRevision(s.e.t);
  const l = lignes[Math.floor(h() * lignes.length)];
  if (x < 0.35 || !l) {
    const c = s.cours().chapitres[Math.floor(h() * 3)]!, libre = s.tableau.proposer(c).situation.libres[0];
    await s.tableau.ajouter({ id: nom, m: 'bca', chapitre: c, titre: '', j0: auj - Math.floor(h() * 9), plage: libre ? [libre.de, Math.min(libre.a, libre.de + 3)] : null, dif: 'moyen', long: 'moyenne' });
  } else if (x < 0.7) { const j = s.tableau.vue(l).etat; if (j.seance) await s.tableau.fait(l.id, j.seance.r, [0, 33, 67, 100][Math.floor(h() * 4)] as Ressenti); else if (j.renfort) await s.tableau.renfortFait(l.id, j.renfort.r); }
  else if (x < 0.78) { const d = s.tableau.dernierTravail(l.id); if (d) await s.tableau.annuler(l.id, d.id); }
  else if (x < 0.9) await s.tableau.supprimer(l.id);
  else { const p = (await s.tableau.supprimees())[0]; if (p) await s.tableau.restaurer(p.id).catch((e) => { if (!String(e).includes('est déjà dans le tableau')) throw e; }); }
}

describe('deux appareils', () => {
  it('l\'un après l\'autre, ou tous les deux hors ligne puis un choix : mêmes J partout, aucun en double, jamais de sauvegarde bloquée', async () => {
    const NB = Number(process.env.SCENARIOS ?? 6);
    let choix = 0;
    for (let n = 0; n < NB; n++) {
      const h = alea(n * 31 + 7);
      const m = new Monde();
      m.ms = Date.parse('2027-01-12T17:00:00Z');
      const app: { c: Contexte; s: Site }[] = [];
      for (const nom of ['A', 'B']) {
        const c = m.contexte(nom);
        if (nom === 'A') await c.base.ecrire(FICHES.map((f) => ({ store: 'fichiers-drive', put: f as never })));
        await c.sauv.demarrer();
        if (c.sauv.phase === 'proposition') await c.sauv.restaurerProposition();
        app.push({ c, s: await site({ fichiers: FICHES, tableau: true, base: c.base }) });
        if (nom === 'A') { await c.sauv.rafraichirMeta(); await c.sauv.envoyerMaintenant(); }
      }
      const recevoir = async (x: typeof app[number]): Promise<void> => {
        await x.c.sauv.reprendre();
        if (x.c.sauv.phase === 'conflit') { choix++; await x.c.sauv.resoudreConflit(h() < 0.5 ? 'drive' : 'local'); }
        await x.s.relire();
      };
      for (let pas = 0; pas < 14; pas++) {
        m.ms += Math.floor(h() * 3) * 86_400_000 + 3_600_000;
        for (const x of app) { x.s.e.t = m.ms; x.s.e.travaille = false; }
        const [x, y] = h() < 0.5 ? [app[0]!, app[1]!] : [app[1]!, app[0]!];
        const separes = h() < 0.3;
        if (separes) { // tous les deux hors ligne : chacun change le tableau de son côté, parfois le même J de la même ligne
          await agir(y.s, h, `l${n}-${pas}y`);
          await y.c.sauv.rafraichirMeta();
        } else await recevoir(x);
        for (let k = 0; k < 1 + Math.floor(h() * 3); k++) await agir(x.s, h, `l${n}-${pas}-${k}`);
        await x.c.sauv.rafraichirMeta();
        await x.c.sauv.envoyerMaintenant();
        if (x.c.sauv.phase === 'conflit') { choix++; await x.c.sauv.resoudreConflit('local'); await x.c.sauv.envoyerMaintenant(); }
        await recevoir(y);
        await y.c.sauv.envoyerMaintenant();
        await recevoir(x);
        const [a, b] = [await suivi(x.c), await suivi(y.c)];
        expect(a, `partie ${n}, pas ${pas}`).toEqual(b);
        for (const z of [x, y]) {
          expect([z.c.sauv.phase, z.c.sauv.blocage, z.c.sauv.enAttente]).toEqual(['pret', null, 0]);
          const jours = a.jours as unknown as JourJ[], lignes = a.lignes as unknown as Ligne[];
          expect(jours.every((j) => lignes.some((l) => l.id === j.ligne) && [`${j.ligne}:${j.r}`, `${j.ligne}:R${j.r}`].includes(j.id))).toBe(true);
          expect(z.s.tableau.liste()).toEqual(app[0]!.s.tableau.liste());
        }
      }
    }
    expect(choix).toBeGreaterThan(0);
  }, 300_000);
});

it('semestre entier : 110 cours, tous leurs J faits à temps, en retard ou ratés ; sauvegarde légère, tout revient sur un iPad neuf', async () => {
  const h = alea(2027);
  const fiches = Array.from({ length: 28 }, (_, i) => fiche(`s${i}`, 'precedente', i + 1, `Sujet fictif ${String.fromCharCode(97 + i % 26).repeat(5)}${i}`, { matiere: 'bca', partie: 'Partie 1', pages: suite(`s${i}x`, 0, 19) }));
  const m = new Monde();
  const c = m.contexte('A');
  await c.base.ecrire(fiches.map((f) => ({ store: 'fichiers-drive', put: f as never })));
  await c.sauv.demarrer();
  const s = await site({ fichiers: fiches, tableau: true, base: c.base });
  s.e.travaille = false;
  s.e.vacances = [[jourRevision(Date.parse('2027-02-20T12:00:00Z')), jourRevision(Date.parse('2027-02-28T12:00:00Z'))]];
  let cours = 0, plusLent = 0;
  const debut = jourRevision(Date.parse('2027-01-04T12:00:00Z'));
  for (let jour = debut; jour < DERNIER_TOUR + 3; jour++) {
    s.e.t = m.ms = jour * 86_400_000 + 8 * 3_600_000; // le matin : ce que je fais ce jour-là est ce que le plan place (étape 13)
    const vac = s.e.vacances.some(([a, b]) => jour >= a && jour <= b);
    if (!vac && jour % 7 !== 3 && jour % 7 !== 2 && jour < debut + 95) for (let k = 0; k < 2 && cours < 110; k++) { // 5 jours par semaine
      const ch = s.cours().chapitres[cours % 28]!, libre = s.tableau.proposer(ch).situation.libres[0]!;
      await s.tableau.ajouter({ id: crypto.randomUUID(), m: 'bca', chapitre: ch, titre: '', j0: jour, plage: [libre.de, Math.min(libre.a, libre.de + 4)], dif: 'moyen', long: 'moyenne' });
      cours++;
    }
    const t0 = performance.now();
    const liste = s.tableau.liste();
    plusLent = Math.max(plusLent, performance.now() - t0);
    if (jour >= DERNIER_TOUR) { expect([liste.aujourdhui, liste.sansPlace, liste.facultatif]).toEqual([[], [], []]); continue; }
    if (vac) { expect([liste.aujourdhui, liste.sansPlace]).toEqual([[], []]); continue; }
    for (const e of liste.aujourdhui) if (h() < 0.8) await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, [33, 67, 100][Math.floor(h() * 3)] as Ressenti));
  }
  const jours = (await c.base.lireTout('jours')) as unknown as JourJ[];
  const js = jours.filter((j) => !j.id.includes(':R'));
  expect([cours, new Set(jours.map((j) => j.id)).size === jours.length, js.length > 450]).toEqual([110, true, true]);
  // Rien de perdu : pour chaque cours, les J notés se suivent depuis le J0, sans trou.
  const R = [0, 1, 3, 7, 14, 30];
  for (const l of s.tableau.toutes()) { const siens = js.filter((j) => j.ligne === l.id).map((j) => j.r).sort((a, b) => a - b); expect(siens).toEqual(R.slice(0, siens.length)); expect(siens.length).toBeGreaterThan(0); }
  await c.sauv.rafraichirMeta();
  await c.sauv.envoyerMaintenant();
  expect([c.sauv.blocage, c.sauv.enAttente]).toEqual([null, 0]);
  const poids = [...m.drive.fichiers.values()].reduce((t, f) => t + (f.contenu?.byteLength ?? 0), 0);
  expect(poids).toBeLessThan(2 * 1024 * 1024);
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  expect(await suivi(b)).toEqual(await suivi(c));
  const s2 = await site({ fichiers: fiches, tableau: true, base: b.base });
  Object.assign(s2.e, { t: s.e.t, vacances: s.e.vacances });
  expect(s2.tableau.toutes()).toHaveLength(110);
  if (process.env.SCENARIOS) console.log(JSON.stringify({ cours, js: js.length, renforts: jours.length - js.length, poids, plusLentMs: Math.round(plusLent) }));
}, 300_000);
