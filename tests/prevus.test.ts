// Les J prévus des cours importés (étape 13 bis) : le vrai tableau, la vraie base et le vrai service de l'emploi du temps. Cours et horaires inventés.
import { describe, expect, it } from 'vitest';
import { lireSemaine, type Cours } from '../src/domain/emploi';
import { lundiDe } from '../src/domain/emploiDuTemps';
import { matiere, type IdMatiere } from '../src/domain/matieres';
import { copieJour, type JourPlages, type ReglagesPlages } from '../src/domain/plages';
import { isoDe, jourDe } from '../src/domain/revision';
import { lignesPrevues } from '../src/domain/prevus';
import { Emploi } from '../src/services/emploi';
import { evenementsVoulus } from '../src/services/planAgenda';
import type { ListeJour } from '../src/services/tableau';
import { h } from './aides/plan';
import { site } from './aides/site';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-01-11');
const semaine: JourPlages = { plages: [h(13, 20)], anatomie: { plages: [h(13, 18)], soir: h(19, 21.5) } };
const plages: ReglagesPlages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour(k < 5 ? semaine : { plages: [h(9, 13)] })) }], cours: [true, true, true, true, false, false, false] };
const cm = (jour: number, debut: number, fin: number, m: IdMatiere | null = 'bca', titre = `Sujet du ${jour - LUNDI}`, x: Partial<Cours> = {}): Cours => ({ id: `${isoDe(jour)}T${debut * 60}`, jour, debut: debut * 60, fin: fin * 60, genre: 'cours', ue: 'UE inventée', sous: '', titre, prof: '', m, ag: true, ...x });
type Site = Awaited<ReturnType<typeof site>>;
const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
async function ouvrir(cours: Cours[], reprise?: Site): Promise<{ s: Site; emploi: Emploi }> {
  const s = await site({ fichiers: [], tableau: true, ...(reprise ? { idb: reprise.idb } : {}) });
  s.e.plages = plages; s.e.vacances = []; s.e.anatomie = 0; a(s, LUNDI, 8);
  if (reprise) { s.e.t = reprise.e.t; s.e.garde = structuredClone(reprise.e.garde); }
  const reglages = new Map<string, unknown>();
  for (const c of cours) { const id = `edt:${isoDe(lundiDe(c.jour))}`; reglages.set(id, { cours: [...((reglages.get(id) as { cours: Cours[] } | undefined)?.cours ?? []), c] }); }
  const emploi = new Emploi({
    lire: async (id) => structuredClone(reglages.get(id)), ecrire: async (ops) => { for (const o of ops) if ('put' in o) reglages.set(o.put.id as string, (o.put as { valeur: unknown }).valeur); }, enFile: (f) => f(), aujourdhui: () => s.tableau.aujourdhui(), vacances: () => [],
    lignes: () => s.tableau.toutes().map((l) => l.id), peutEcrire: () => true, notifier: () => undefined,
  });
  emploi.charger([...reglages].map(([id, valeur]) => ({ id, valeur })));
  s.e.emploi = emploi;
  await s.tableau.recharger();
  return { s, emploi };
}
const heures = (l: ListeJour['aujourdhui']): string[] => l.map((e) => `J${e.r} ${e.ligne.titre} ${e.place.debut / 60}-${e.place.fin / 60}`);
const avenir = (s: Site, jour: number): string[] => { const x = s.tableau.aVenir(jour); return [...x.places.map((p) => `J${p.prevue.r} ${p.prevue.ligne.titre} ${p.debut / 60}`), ...x.reste.map((p) => `J${p.r} ${p.ligne.titre} -`)]; };
const ajouter = (s: Site, id: string, c: Cours, x: object = {}) => s.tableau.ajouter({ id, m: c.m!, chapitre: null, titre: c.titre, j0: c.jour, plage: null, dif: 'moyen', long: 'moyenne', fin: c.fin, ...x } as never);
const objets = (s: Site): string[] => evenementsVoulus({ tableau: s.tableau, heuresDuJ: () => null, eclairsFaits: () => [], eclair: () => null, nomMatiere: (m) => matiere(m)!.nom }).map((v) => `${v.objet} ${v.jour} ${JSON.stringify(v.heures)}`);

describe('J prévus dès l\'importation', () => {
  it('un jour avec CM : son J0 l\'après-midi, réservé, à la même heure qu\'un vrai J0', async () => {
    const matin = cm(LUNDI, 10, 12), soir = cm(LUNDI, 14, 16, 'biophysique', 'Sujet du soir');
    const { s } = await ouvrir([matin, soir]);
    const x = s.tableau.liste();
    expect(x.aujourdhui).toEqual([]);
    expect(x.prevus).toHaveLength(2);
    const [un, deux] = [x.prevus.find((e) => e.ligne.titre === 'Sujet du 0')!, x.prevus.find((e) => e.ligne.titre === 'Sujet du soir')!];
    expect(un.place.debut).toBeGreaterThanOrEqual(13 * 60); // après mon repas
    expect(deux.place.debut).toBeGreaterThanOrEqual(16 * 60); // jamais avant la fin de son CM
    for (const e of [un, deux]) { expect(e.duree).toBe(90); expect(e.place.fin <= 14 * 60 || e.place.debut >= 16 * 60).toBe(true); } // jamais pendant le CM de l'après-midi
    // Les mêmes cours, vraiment ajoutés : exactement les mêmes heures.
    const { s: vrai } = await ouvrir([matin, soir]);
    await ajouter(vrai, `edt-${matin.id}-xa`, matin);
    await ajouter(vrai, `edt-${soir.id}-xb`, soir);
    const y = vrai.tableau.liste();
    expect([heures(y.aujourdhui), y.prevus]).toEqual([heures(x.prevus), []]);
  });
  it('les jours suivants : J0 de chaque CM, puis J1, J3, J7, J14, J30 ; le même jour et les mêmes heures que de vrais cours', async () => {
    const l = [cm(LUNDI, 10, 12), cm(LUNDI + 1, 8, 9), cm(LUNDI + 3, 10, 12, 'biophysique')];
    const { s } = await ouvrir(l);
    const d = s.tableau.demain();
    expect(d.prevus.map((e) => `J${e.r} ${e.ligne.titre}`).sort()).toEqual(['J0 Sujet du 1', 'J1 Sujet du 0']);
    expect(d.prevus.find((e) => e.r === 0)!.duree).toBe(54); // CM de 1 h
    expect(avenir(s, LUNDI + 3).map((t) => t.replace(/ [\d.-]+$/, ''))).toEqual(['J0 Sujet du 3', 'J3 Sujet du 0']);
    for (const [n, quoi] of [[4, 'J1 Sujet du 3'], [7, 'J7 Sujet du 0'], [14, 'J14 Sujet du 0'], [30, 'J30 Sujet du 0'], [33, 'J30 Sujet du 3']] as const) expect(avenir(s, LUNDI + n).some((t) => t.startsWith(quoi)), `${n} ${quoi}`).toBe(true);
    // Le premier cours vraiment ajouté : rien ne bouge les autres jours.
    const avant = [2, 3, 4, 7, 14, 30].map((n) => avenir(s, LUNDI + n));
    await ajouter(s, `edt-${l[0]!.id}-xa`, l[0]!);
    expect([2, 3, 4, 7, 14, 30].map((n) => avenir(s, LUNDI + n))).toEqual(avant);
  });
  it('deux CM au même titre : « · A » et « · B » dans l\'ordre des dates, prévus ou ajoutés, partout ; le titre enregistré ne change pas', async () => {
    const T = 'Chapitre test 2', l = [cm(LUNDI + 2, 8, 10, 'bca', T), cm(LUNDI, 10, 12, 'bca', T), cm(LUNDI + 1, 10, 12, 'biophysique', T), cm(LUNDI + 1, 8, 10, 'bca', 'Titre unique'), cm(LUNDI + 2, 10, 12, 'biostat', matiere('biostat')!.court), cm(LUNDI + 3, 10, 12, 'biostat', matiere('biostat')!.court)];
    const { s } = await ouvrir(l);
    const noms = (n: number): string[] => { const x = n ? s.tableau.aVenir(LUNDI + n).places.map((p) => p.prevue) : [...s.tableau.liste().prevus, ...s.tableau.liste().aujourdhui]; return x.filter((e) => e.r === 0).map((e) => s.tableau.nomDe(e.ligne)).sort(); };
    const attendu = [[`${T} · A`], [T, 'Titre unique'], [`${T} · B`, matiere('biostat')!.court].sort()]; // sans titre (le nom de la matière) : pas de lettre
    expect([0, 1, 2].map(noms)).toEqual(attendu);
    await ajouter(s, `edt-${l[1]!.id}-xa`, l[1]!); // le premier est ajouté, l'autre encore prévu : mêmes lettres
    expect([0, 1, 2].map(noms)).toEqual(attendu);
    expect(s.tableau.toutes().map((x) => [x.titre, s.tableau.nomDe(x)])).toEqual([[T, `${T} · A`]]);
    const titres = evenementsVoulus({ tableau: s.tableau, heuresDuJ: () => null, eclairsFaits: () => [], eclair: () => null, nomMatiere: (m) => matiere(m)!.nom }).map((v) => v.titre);
    expect(titres).toContain(`J1 · ${T} · A`);
    expect(titres.every((t) => t.endsWith(' · A') && !t.includes('partie'))).toBe(true);
  });
  it('cours ajouté : le vrai remplace le prévu, jamais de doublon, même ajouté à la main', async () => {
    const c = cm(LUNDI, 10, 12), autre = cm(LUNDI, 8, 10, 'bca', 'Tout autre chose');
    for (const id of [`edt-${c.id}-xa`, 'a-la-main']) {
      const { s } = await ouvrir([c, autre]);
      s.tableau.liste();
      await ajouter(s, id, c, { long: 'courte', dif: 'difficile' });
      const x = s.tableau.liste();
      expect(x.aujourdhui.map((e) => [e.id, e.duree]), id).toEqual([[`${id}:0`, 54]]); // recalculé avec ma vraie durée
      expect(x.prevus.map((e) => e.ligne.titre)).toEqual(['Tout autre chose']);
      expect(avenir(s, LUNDI + 3).filter((t) => t.includes('Sujet du 0'))).toHaveLength(1);
      expect(s.tableau.demain().aujourdhui.concat(s.tableau.demain().prevus).filter((e) => e.ligne.titre === 'Sujet du 0')).toHaveLength(1);
    }
    // Ajouté à la main sous un autre titre : le CM reste prévu (demande du 31/12/2026 : un doublon visible plutôt qu'un CM perdu).
    const { s } = await ouvrir([c]);
    await ajouter(s, 'main', { ...c, titre: 'Zzz' });
    expect(s.tableau.liste().prevus.map((e) => e.ligne.titre)).toEqual(['Sujet du 0']);
  });
  it('réouverture de l\'app : mêmes heures, plan gardé tel quel, aucune ligne écrite', async () => {
    const l = [cm(LUNDI, 10, 12), cm(LUNDI + 1, 10, 12)];
    const { s } = await ouvrir(l);
    a(s, LUNDI, 12.5);
    const avant = [heures(s.tableau.liste().prevus), heures(s.tableau.demain().prevus), avenir(s, LUNDI + 3)], garde = structuredClone(s.e.garde);
    const { s: apres } = await ouvrir(l, s);
    a(apres, LUNDI, 12.6);
    expect([heures(apres.tableau.liste().prevus), heures(apres.tableau.demain().prevus), avenir(apres, LUNDI + 3)]).toEqual(avant);
    expect(apres.e.garde).toEqual(garde);
    expect([await apres.base.lireTout('lignes'), await apres.base.lireTout('jours'), await apres.base.lireTout('generations')]).toEqual([[], [], []]);
  });
  it('« Changer ce cours » est suivi, « Pas de cours » retire tout, et l\'annuler remet tout', async () => {
    const c = cm(LUNDI + 1, 10, 12);
    const { s, emploi } = await ouvrir([c]);
    await emploi.changer(c.id, { m: 'biophysique', c: null, p: null, titre: 'Autre sujet' });
    expect(s.tableau.demain().prevus.map((e) => [e.ligne.m, e.ligne.titre])).toEqual([['biophysique', 'Autre sujet']]);
    expect(avenir(s, LUNDI + 4)[0]).toMatch(/^J3 Autre sujet/);
    await emploi.changer(c.id, { annule: true });
    expect([s.tableau.demain().prevus, avenir(s, LUNDI + 4), avenir(s, LUNDI + 31)]).toEqual([[], [], []]);
    await emploi.changer(c.id, null);
    expect(s.tableau.demain().prevus.map((e) => e.ligne.titre)).toEqual(['Sujet du 1']);
  });
  it('jamais dans Google Agenda, ni à commencer, ni à noter, ni en retard, et aucune carte', async () => {
    const c = cm(LUNDI, 10, 12);
    const { s } = await ouvrir([c, cm(LUNDI + 1, 10, 12), cm(LUNDI + 2, 10, 12)]);
    expect(objets(s)).toEqual([]);
    const id = s.tableau.liste().prevus[0]!.ligne.id;
    expect([s.tableau.toutes(), s.tableau.ligne(id), s.tableau.aVerifier(), s.tableau.sansRessenti(), s.tableau.enAttente().nombre, s.tableau.pagesDesLignes([id])]).toEqual([[], undefined, [], [], 0, []]);
    await expect(s.tableau.fait(id, 0, 67)).rejects.toThrow();
    expect([await s.base.lireTout('jours'), await s.base.lireTout('generations'), s.appels]).toEqual([[], [], []]);
    await ajouter(s, 'x', c);
    expect(objets(s).every((o) => o.startsWith('x:'))).toBe(true);
  });
  it('seulement ce qui compte : ni passé, ni décoché, ni stage, ni mineure, ni matière inconnue', () => {
    const l = [cm(LUNDI - 1, 8, 9), cm(LUNDI, 8, 9, 'bca', 'x', { exclu: true }), cm(LUNDI, 9, 10, 'bca', 'x', { genre: 'stage' }), cm(LUNDI, 10, 11, null), cm(LUNDI, 11, 12, null, 'x', { genre: 'mineure' }), cm(LUNDI, 14, 17)];
    expect(lireSemaine({ cours: l })).toHaveLength(6);
    expect(lignesPrevues(l, [], LUNDI).map((x) => [x.fin, x.long])).toEqual([[17 * 60, 'longue']]);
  });
  it('CM d\'anatomie : son J0 prend le soir réservé, aujourd\'hui, demain et plus tard', async () => {
    const { s } = await ouvrir([0, 1, 3].map((n) => cm(LUNDI + n, 10, 12, 'anat-tronc')));
    expect(heures(s.tableau.liste().prevus)).toEqual(['J0 Sujet du 0 19-21']);
    expect(heures(s.tableau.demain().prevus.filter((e) => e.r === 0))).toEqual(['J0 Sujet du 1 19-21']);
    expect(avenir(s, LUNDI + 3).filter((t) => t.startsWith('J0'))).toEqual(['J0 Sujet du 3 19']);
  });
  it('CM un jour de repos : son J0 passe au premier jour travaillé, puis son J1, une seule fois', async () => { // le J3 garde sa date : trois jours après le CM
    const { s } = await ouvrir([cm(LUNDI + 3, 10, 12)]);
    s.e.journees.set(LUNDI + 3, { ...(s.e.journees.get(LUNDI + 3) ?? { occupes: [], finis: {}, soir: [] }), repos: true } as never);
    expect([3, 4, 5, 6].map((n) => avenir(s, LUNDI + n).map((t) => t.slice(0, 2)))).toEqual([[], ['J0'], ['J1'], ['J3']]);
  });
  it('jour dont les CM sont importés : plus de temps gardé pour des J0 inconnus', async () => {
    const { s } = await ouvrir([cm(LUNDI + 1, 10, 12)]);
    await ajouter(s, 'x', cm(LUNDI, 10, 12));
    expect(s.tableau.liste().places.some((p) => p.genre === 'reserve')).toBe(true); // lundi : rien d'importé
    expect(s.tableau.demain().places.some((p) => p.genre === 'reserve')).toBe(false);
  });
  it('vitesse : une semaine entière du Planning avec deux semaines importées (20 CM) et 60 cours suivis', async () => {
    const l = [0, 1, 2, 3, 7, 8, 9, 10].flatMap((n) => [cm(LUNDI + n, 8, 10, 'bca', `A${n}`), cm(LUNDI + n, 10, 12, 'biophysique', `B${n}`), ...(n % 2 ? [cm(LUNDI + n, 14, 15, 'bca', `C${n}`)] : [])]);
    const mesure = async (cours: Cours[]): Promise<number> => {
      const { s } = await ouvrir(cours);
      for (let k = 0; k < 60; k++) await ajouter(s, `v${k}`, cm(LUNDI - 1 - (k % 30), 8, 10, 'bca', `Vieux ${k}`), { fin: null });
      const dessin = (): void => { const { aVenir } = s.tableau.ensemble(); for (let n = 2; n < 7; n++) aVenir(LUNDI + n); }; // un seul calcul par dessin, comme l'écran
      dessin();
      const t: number[] = [];
      for (let i = 0; i < 9; i++) { const d = performance.now(); dessin(); t.push(performance.now() - d); }
      return t.sort((x, y) => x - y)[4]!;
    };
    const [sans, avec] = [await mesure([]), await mesure(l)];
    if (process.env.MESURE) console.log(`Planning, une semaine : ${sans.toFixed(1)} ms sans import, ${avec.toFixed(1)} ms avec`);
    expect(avec).toBeLessThan(Math.max(60, sans * 3));
  });
});
