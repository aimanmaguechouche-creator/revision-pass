// Étape 13, livraison 3 : ce que l'agenda « Révisions » montre, avec le vrai tableau, la vraie base et un faux Google. Horaires et cours inventés.
import { describe, expect, it } from 'vitest';
import { COULEURS, FAIT_GRIS, type Voulu } from '../src/domain/envoiAgenda';
import { matiere, type IdMatiere } from '../src/domain/matieres';
import type { Rang } from '../src/domain/methodeJ';
import { copieJour, journeeVide, type ReglagesPlages } from '../src/domain/plages';
import { jourDe, jourRevision } from '../src/domain/revision';
import { EnvoiAgenda } from '../src/services/envoiAgenda';
import { evenementsVoulus, type SourcesPlan } from '../src/services/planAgenda';
import type { Tableau } from '../src/services/tableau';
import { carteDe } from './aides/cartes';
import { FauxAgenda, objetDe, texte } from './aides/fauxAgenda';
import { h } from './aides/plan';
import { semestre } from './aides/semestre';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-01-11');
const plages: ReglagesPlages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour({ plages: k < 5 ? [h(14, 20)] : [h(10, 13)] })) }], cours: [true, true, true, true, false, false, false] };
type Site = Awaited<ReturnType<typeof site>>;
const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
const ajouter = (s: Site, id: string, j0: number, long: 'courte' | 'moyenne' = 'courte', m: IdMatiere = 'bca') => s.tableau.ajouter({ id, m, chapitre: null, titre: `Sujet ${id}`, j0, plage: null, dif: 'moyen', long } as never);
const sources = (tableau: Tableau, x: Partial<SourcesPlan> = {}): SourcesPlan => ({ tableau, heuresDuJ: () => null, eclairsFaits: () => [], eclair: () => null, nomMatiere: (m) => matiere(m)!.nom, ...x });
// Le service d'envoi branché sur un tableau, avec son faux Google.
async function google(voulus: () => Voulu[], horloge: () => number) {
  const faux = new FauxAgenda();
  let magasin: Record<string, unknown>[] = [];
  const envoi = new EnvoiAgenda({
    google: { jeton: () => 'j', fetch: (async (u: string, o?: RequestInit) => { const r = faux.repondre(u, o?.method ?? 'GET', o?.body as string)!; return new Response(r.status === 204 ? null : r.body, { status: r.status }); }) as typeof fetch, dormir: async () => undefined },
    version: 'test', compte: () => 'P1', lire: async () => magasin, garder: (l) => { magasin = [l]; }, pret: () => true, arret: () => false, voulus, attendreSession: () => undefined, sessionExpiree: () => undefined, horloge, minuteur: () => () => undefined, journal: (_q, e) => { throw e; },
  });
  await envoi.charger();
  return { faux, envoi, vus: () => faux.visibles().map(texte).sort() };
}
async function ouvrir(x: Partial<SourcesPlan> = {}) {
  const s = await site({ fichiers: [], tableau: true });
  s.e.plages = plages; s.e.vacances = []; s.e.anatomie = 0; a(s, LUNDI, 13);
  const g = await google(() => evenementsVoulus(sources(s.tableau, x)), () => s.e.t);
  // Règles jamais cassées : un J une seule fois, et aucun J pas fait dans un jour passé.
  const envoyer = async (): Promise<string[]> => {
    await g.envoi.envoyer();
    expect(g.envoi.etat).toBe('a-jour');
    const l = g.faux.visibles();
    expect(new Set(l.map(objetDe)).size).toBe(l.length);
    for (const e of l) if (!e.summary!.startsWith('✓')) expect(jourDe((e.start!.date ?? e.start!.dateTime!).slice(0, 10))!, e.summary).toBeGreaterThanOrEqual(jourRevision(s.e.t));
    return g.vus();
  };
  return { s, g, envoyer };
}

describe('du plan à l\'agenda', () => {
  it('un J indicatif, puis précis, puis fait : toujours le même événement', async () => {
    const { s, g, envoyer } = await ouvrir();
    await ajouter(s, 'x', LUNDI);
    const l = await envoyer();
    expect(l.slice(0, 2)).toEqual(['2027-01-11 14:00-14:54 J0 · Sujet x', expect.stringMatching(/^2027-01-12 14:00-.* J1 · Sujet x$/)]);
    expect(l.map((t) => /J\d+/.exec(t)![0])).toEqual(['J0', 'J1', 'J3', 'J7', 'J14', 'J30', ...(l.length > 6 ? [expect.any(String)] : [])]);
    const id = g.faux.visibles().find((e) => objetDe(e) === 'x:3')!.id;
    await s.tableau.fait('x', 0, 67);
    expect((await envoyer())[0]).toBe('2027-01-11 14:00-14:54 ✓ J0 · Sujet x'); // noté à la main : il garde son horaire
    a(s, LUNDI + 1, 15); await s.tableau.fait('x', 1, 67);
    await envoyer();
    a(s, LUNDI + 3, 15);
    expect((await envoyer())[2]).toMatch(/^2027-01-14 15:00-.* J3 · Sujet x$/);
    await s.tableau.fait('x', 3, 67);
    expect((await envoyer()).slice(0, 3)).toEqual(['2027-01-11 14:00-14:54 ✓ J0 · Sujet x', expect.stringMatching(/^2027-01-12 14:00-.* ✓ J1 · Sujet x$/), expect.stringMatching(/^2027-01-14 15:00-.* ✓ J3 · Sujet x$/)]);
    expect(g.faux.visibles().find((e) => objetDe(e) === 'x:3')!.id).toBe(id);
  });
  it('fait puis annulé : gris avec « ✓ », puis la couleur de sa matière ; fait un autre jour que prévu : « toute la journée »', async () => {
    const { s, g, envoyer } = await ouvrir();
    await ajouter(s, 'x', LUNDI);
    const voir = (o: string): string => { const e = g.faux.visibles().find((y) => objetDe(y) === o)!; return `${e.colorId} ${texte(e)}`; };
    await envoyer();
    expect(voir('x:0')).toBe(`${COULEURS.bca} 2027-01-11 14:00-14:54 J0 · Sujet x`);
    await s.tableau.fait('x', 0, 67);
    await envoyer();
    expect(voir('x:0')).toBe(`${FAIT_GRIS} 2027-01-11 14:00-14:54 ✓ J0 · Sujet x`);
    await s.tableau.annuler('x', 'x:0');
    await envoyer();
    expect(voir('x:0')).toBe(`${COULEURS.bca} 2027-01-11 14:00-14:54 J0 · Sujet x`);
    a(s, LUNDI + 1, 13);
    await s.tableau.fait('x', 0, 67); // son événement était encore à la veille
    await envoyer();
    expect(voir('x:0')).toBe(`${FAIT_GRIS} 2027-01-12 journée ✓ J0 · Sujet x`);
  });
  it('5 jours sans rien faire : rien ne s\'empile, aucun J pas fait dans le passé ; regroupé : un seul événement, « J3 (+ J1) »', async () => {
    const { s, envoyer } = await ouvrir();
    await ajouter(s, 'x', LUNDI);
    await s.tableau.fait('x', 0, 67);
    await ajouter(s, 'y', LUNDI);
    await envoyer();
    for (let k = 1; k <= 5; k++) { a(s, LUNDI + k, 13); await envoyer(); }
    const l = await envoyer();
    expect(l.filter((t) => t.includes('Sujet x')).map((t) => /J\d+( \(.*\))?/.exec(t)![0]).slice(0, 2)).toEqual(['J0', 'J3 (+ J1)']);
    expect(l.filter((t) => t.includes('J0 · Sujet y'))).toEqual([expect.stringMatching(/^2027-01-17 10:/)]); // samedi 13 h, plages finies : dimanche
  });
  it('jour de repos et vacances : aucun J ces jours-là ; ce qui est fait quand même y est, avec « ✓ »', async () => {
    const { s, envoyer } = await ouvrir();
    await ajouter(s, 'x', LUNDI - 1);
    await s.tableau.fait('x', 0, 67);
    s.e.journees.set(LUNDI + 2, { ...journeeVide(), repos: true });
    for (const k of [0, 1, 2]) {
      a(s, LUNDI + k, 13);
      expect((await envoyer()).filter((t) => t.startsWith('2027-01-13'))).toEqual([]);
      if (k < 2) await s.tableau.fait('x', k ? 1 : 0, 67).catch(() => null);
    }
    await ajouter(s, 'z', LUNDI + 2);
    await envoyer();
    await s.tableau.fait('z', 0, 67);
    expect((await envoyer()).filter((t) => t.startsWith('2027-01-13'))).toEqual(['2027-01-13 journée ✓ J0 · Sujet z']);
    s.e.vacances = [[LUNDI + 2, LUNDI + 9]];
    a(s, LUNDI + 3, 13);
    expect((await envoyer()).filter((t) => t > '2027-01-14' && t < '2027-01-21')).toEqual([]);
  });
  it('sans place : jamais « toute la journée », il change de jour avec une heure ; une place revient : la même ligne revient', async () => {
    const { s, envoyer } = await ouvrir();
    await ajouter(s, 'x', LUNDI);
    for (const k of [0, 1]) s.e.journees.set(LUNDI + k, { ...journeeVide(), occupes: [{ id: `o${k}`, debut: 14 * 60, fin: 20 * 60, type: 'cours' }] });
    expect((await envoyer())[0]).toBe('2027-01-13 14:00-14:54 J0 · Sujet x'); // lundi et mardi pleins
    s.e.journees.delete(LUNDI + 1);
    expect((await envoyer())[0]).toBe('2027-01-12 14:00-14:54 J0 · Sujet x'); // il a une place demain
    s.e.journees.delete(LUNDI);
    expect((await envoyer())[0]).toBe('2027-01-11 14:00-14:54 J0 · Sujet x');
    for (const k of [1, 2]) s.e.journees.set(LUNDI + k, { ...journeeVide(), occupes: [{ id: `o${k}`, debut: 14 * 60, fin: 20 * 60, type: 'cours' }] });
    a(s, LUNDI + 1, 13);
    expect((await envoyer()).filter((t) => t.includes('J0 '))).toEqual(['2027-01-14 14:00-14:54 J0 · Sujet x']); // mardi et mercredi pleins
    expect((await envoyer()).filter((t) => t.includes('journée'))).toEqual([]);
  });
  it('J éclair : fait à son heure, celui de demain sans matière tant que celui d\'aujourd\'hui n\'est pas fait', async () => {
    let fait = false;
    const { s } = await ouvrir();
    const p = { genre: 'eclair' as const, debut: 19 * 60, fin: 19 * 60 + 20 }, vide = { aujourdhui: [], sansPlace: [], repousses: [] };
    const tableau = { aujourdhui: () => LUNDI, toutes: () => [], joursDe: () => [], chapitreDe: () => null, ensemble: () => ({ liste: { ...vide, ailleurs: new Map(), places: fait ? [] : [p] }, demain: { ...vide, ailleurs: new Map(), places: [p] }, aVenir: () => ({ places: [], autres: [], partis: [], reste: [], ailleurs: new Map() }) }) } as unknown as Tableau;
    const l = (): string[] => evenementsVoulus(sources(tableau, { eclair: () => 'biostat', eclairsFaits: () => (fait ? [{ jour: LUNDI, m: 'biostat', heures: { debut: 1100, fin: 1120 } }] : []) })).map((v) => `${v.jour - LUNDI} ${v.heures!.debut} ${v.titre}`);
    expect(l()).toEqual(['0 1140 J éclair · Biostatistiques', '1 1140 J éclair']);
    fait = true;
    expect(l()).toEqual(['0 1100 ✓ J éclair · Biostatistiques', '1 1140 J éclair · Biostatistiques']);
    const vus = (x: Partial<SourcesPlan>) => evenementsVoulus(sources(tableau, { eclair: () => 'biostat', ...x })).map((v) => [v.couleur, v.commence ?? false]);
    expect(vus({ eclairsFaits: () => [{ jour: LUNDI, m: 'biostat', heures: null }] })).toEqual([[FAIT_GRIS, false], [COULEURS.biostat, false]]);
    fait = false;
    expect(vus({ enSeance: (o) => o === 'eclair:2027-01-11' })).toEqual([[COULEURS.biostat, true], [expect.any(String), false]]);
    fait = true; // plus de place dans le plan, mais en pleine séance : l'événement reste, s'il y en avait un
    expect(evenementsVoulus(sources(tableau, { eclair: () => 'biostat', enSeance: () => true }))[0]).toMatchObject({ commence: true, siDeja: true, heures: null });
    expect(evenementsVoulus(sources(tableau, { eclair: () => 'biostat' })).map((v) => v.jour)).toEqual([LUNDI + 1]);
    expect(s.tableau.toutes()).toEqual([]);
  });
});

it('un semestre entier : chaque J une seule fois, nombre d\'écritures raisonnable, calcul rapide', async () => {
  let t = 0, tableau: Tableau | null = null, eclair = true, calcul = 0, calculs = 0, futurs = 0;
  const parJour = new Map<number, number>();
  const g = await google(() => { const d = performance.now(); const v = evenementsVoulus(sources(tableau!, { eclairsFaits: () => (eclair ? [] : [{ jour: jourRevision(t), m: 'bca' as const, heures: null }]) })); calcul += performance.now() - d; calculs++; return v; }, () => t);
  let plusGros = 0;
  await semestre(2, { mars: 5, semaine: 'reguliere', observer: async (x, quand, e) => {
    [tableau, t, eclair] = [x, quand, e];
    const n = g.faux.ecritures.length;
    await g.envoi.envoyer();
    expect(g.envoi.etat).toBe('a-jour');
    const plus = g.faux.ecritures.length - n, jour = jourRevision(t), l = g.faux.visibles();
    parJour.set(jour, (parJour.get(jour) ?? 0) + plus);
    plusGros = Math.max(plusGros, plus);
    futurs = Math.max(futurs, l.filter((y) => !y.summary!.startsWith('✓')).length);
    expect(new Set(l.map(objetDe)).size).toBe(l.length);
    for (const y of l) if (!y.summary!.startsWith('✓') && jourDe((y.start!.date ?? y.start!.dateTime!).slice(0, 10))! < jour) throw new Error(`dans le passé : ${texte(y)}`);
  } });
  const l = [...parJour.values()], moyenne = l.reduce((x, y) => x + y, 0) / l.length;
  if (process.env.MESURE) process.stderr.write(`${JSON.stringify({ moyenne, pire: Math.max(...l), plusGros, futurs, msParCalcul: calcul / calculs, calculs })}\n`);
  // 31/12/2026 : plus d'heures indicatives ni de « toute la journée » ; un J qui change de jour se réécrit (mesuré : 75 par jour, 250 le pire jour, 93 d'un coup ; Google en accepte 600 par minute).
  expect(moyenne).toBeLessThan(90);
  expect(Math.max(...l)).toBeLessThan(300);
  expect(plusGros).toBeLessThan(120);
}, 120_000);

// Audit du 26/12/2026 : un J en cours qui déborde et n'a plus de place avant la fin de la plage partait à demain dans l'agenda, pendant la séance.
describe('séance en cours qui déborde : l\'événement garde son jour et ses heures', () => {
  const MIN = 60_000;
  const G = { v1: ['va', 'vb', 'vc', 'vd'] };
  const cartes = Array.from({ length: 16 }, (_, i) => { const c = carteDe(`k${i + 1}`, { chapitre: 3 }); return { ...c, source: { ...c.source, fichier: 'v1', md5: 'md5-v1', page: 2 + (i % 4) } }; });
  // Un cours d'hier (J1 ce soir), ou de il y a trois jours (J3 en retard).
  async function soiree(avant: number, faits: Partial<Record<number, number>>, rate?: Rang) {
    const s = await site({ fichiers: [fiche('v1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G.v1 })], graines: G, tableau: true });
    s.e.travaille = false; s.e.plages = plages; s.e.vacances = []; s.e.anatomie = 0; a(s, LUNDI, 19);
    await s.ecrire(cartes.map((c) => ({ store: 'flashcards', put: c as never })));
    await s.tableau.ajouter({ id: 'x', m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0: LUNDI - avant, plage: [0, 3], dif: 'moyen', long: 'courte', reponses: faits } as never);
    if (rate !== undefined) { a(s, LUNDI - 2, 11); await s.tableau.fait('x', rate, 67); a(s, LUNDI, 19); } // samedi, le J3 était raté : un renfort ce lundi
    const g = await google(() => evenementsVoulus(sources(s.tableau, { heuresDuJ: s.revision.heuresDuJ, eclairsFaits: s.revision.eclairsFaits, enSeance: s.revision.enSeance })), () => s.e.t);
    const voir = (objet: string): string[] => g.faux.visibles().filter((e) => objetDe(e) === objet).map(texte);
    const envoyer = async (objet: string): Promise<string[]> => { await g.envoi.envoyer(); expect(g.envoi.etat).toBe('a-jour'); return voir(objet); };
    const commencer = async (j: string) => (await s.revision.commencer({ g: 'j', m: 'bca', c: null, p: null, j }))!;
    const repondre = async (j: string, ms: number) => { const x = s.revision.seanceJ(j)!; s.e.t += ms; expect(await s.revision.repondre(x.seance.id, x.reste[0]!, 3, ms)).toBeTruthy(); };
    return { s, g, envoyer, commencer, repondre };
  }
  for (const [quoi, avant, faits, id, rang] of [['J du jour', 1, { 0: 67 }, 'x:1', 1], ['J en retard', 3, { 0: 67, 1: 67 }, 'x:3', 3]] as const) it(`${quoi} : il reste à sa place pendant la séance, puis fait il garde son créneau`, async () => {
    const x = await soiree(avant, faits);
    const prevu = await x.envoyer(id);
    expect(prevu).toEqual([expect.stringMatching(new RegExp(`^2027-01-11 19:00-19:\\d\\d J${rang} `))]);
    await x.commencer(id);
    await x.repondre(id, MIN);
    a(x.s, LUNDI, 20 + 6 / 60); // bien plus long que prévu : mes plages sont finies, et la marge de 15 min ne suffit plus
    await x.repondre(id, 0);
    expect(x.s.tableau.liste().aujourdhui.map((e) => e.id)).not.toContain(id);
    expect(await x.envoyer(id)).toEqual(prevu);
    await x.g.envoi.toutVerifier();
    expect(await x.envoyer(id)).toEqual(prevu);
    for (let k = 0; k < 40 && x.s.revision.seanceJ(id)?.reste.length; k++) await x.repondre(id, id === 'x:1' ? 1_000 : 2_000);
    expect(x.s.tableau.joursDe('x').find((j) => j.id === id)?.etat).toBe('fait');
    expect(await x.envoyer(id)).toEqual([prevu[0]!.replace(` J${rang} `, ` ✓ J${rang} `)]);
  });
  it('demain est un jour de repos : le J en cours ne part pas à après-demain', async () => {
    const x = await soiree(1, { 0: 67 });
    const prevu = await x.envoyer('x:1');
    x.s.e.journees.set(LUNDI + 1, { ...journeeVide(), repos: true });
    await x.commencer('x:1');
    a(x.s, LUNDI, 19 + 55 / 60);
    await x.repondre('x:1', MIN);
    expect(await x.envoyer('x:1')).toEqual(prevu);
  });
  it('quittée depuis 2 h : l\'événement suit de nouveau le plan', async () => {
    const x = await soiree(1, { 0: 67 });
    const prevu = await x.envoyer('x:1');
    await x.commencer('x:1');
    await x.repondre('x:1', MIN);
    a(x.s, LUNDI, 22);
    expect((await x.envoyer('x:1'))[0]).toMatch(/^2027-01-12 14:/);
    expect(prevu[0]).toMatch(/^2027-01-11/);
  });
  it('J éclair en cours : de même', async () => {
    const s = await site({ fichiers: [fiche('v1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G.v1 })], graines: G, tableau: true });
    s.e.travaille = false; s.e.plages = plages; s.e.vacances = []; s.e.anatomie = 0; s.e.eclair = true; a(s, LUNDI, 19);
    await s.ecrire(cartes.flatMap((c) => [{ store: 'flashcards', put: c as never }, { store: 'niveaux-cartes', put: { id: c.id, h: [[LUNDI - 3, 2, 1]] } }]));
    await s.relire();
    const g = await google(() => evenementsVoulus(sources(s.tableau, { eclair: (j) => { const x = s.revision.eclair(j); return 'm' in x ? x.m : null; }, eclairsFaits: s.revision.eclairsFaits, enSeance: s.revision.enSeance })), () => s.e.t);
    const envoyer = async (): Promise<string[]> => { await g.envoi.envoyer(); expect(g.envoi.etat).toBe('a-jour'); return g.faux.visibles().filter((e) => objetDe(e) === 'eclair:2027-01-11').map(texte); };
    const prevu = await envoyer();
    expect(prevu).toEqual([expect.stringMatching(/^2027-01-11 19:0\d-19:2\d J éclair/)]);
    const r = (await s.revision.commencer({ g: 'eclair', m: 'bca', c: null, p: null }))!;
    a(s, LUNDI, 19 + 55 / 60);
    expect(await s.revision.repondre(r.id, r.file[0]!, 3, MIN)).toBeTruthy();
    expect(s.tableau.liste().places.map((p) => p.genre)).not.toContain('eclair');
    expect(await envoyer()).toEqual(prevu);
  });
  it('renfort en cours : de même', async () => {
    const x = await soiree(9, { 0: 67, 1: 67 }, 7);
    const prevu = await x.envoyer('x:R7');
    expect(prevu).toEqual([expect.stringMatching(/^2027-01-11 19:00-.* Renfort J7 /)]);
    const r = await x.commencer('x:R7');
    await x.s.revision.relu(r.id); // renfort long : la relecture d'abord
    await x.repondre('x:R7', MIN);
    a(x.s, LUNDI, 19 + 55 / 60);
    await x.repondre('x:R7', 0);
    expect(x.s.tableau.liste().aujourdhui.map((e) => e.id)).not.toContain('x:R7');
    expect(await x.envoyer('x:R7')).toEqual(prevu);
  });
});

describe('titres : « partie 1 », « partie 2 » entre les lignes d\'un même chapitre', () => {
  async function chapitre() {
    const G = { v1: ['va', 'vb', 'vc', 'vd', 've', 'vf'] };
    const s = await site({ fichiers: [fiche('v1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G.v1 })], graines: G, tableau: true });
    s.e.travaille = false; s.e.plages = plages; s.e.vacances = []; s.e.anatomie = 0; a(s, LUNDI, 13);
    const g = await google(() => evenementsVoulus(sources(s.tableau)), () => s.e.t);
    const ligne = (id: string, j0: number, plage: [number, number] | null) => s.tableau.ajouter({ id, m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0, plage, dif: 'moyen', long: 'courte' } as never);
    // Le titre du J1 (ou du premier J) de chaque ligne, sans « J1 · ».
    const noms = (): Record<string, string> => Object.fromEntries(evenementsVoulus(sources(s.tableau)).filter((v) => v.objet.endsWith(':1')).map((v) => [v.objet.split(':')[0]!, v.titre.replace(/^J1 · /, '')]));
    return { s, g, ligne, noms };
  }
  it('une seule ligne : rien ; plusieurs : dans l\'ordre des pages, pas des dates ; l\'onglet garde les pages', async () => {
    const { s, ligne, noms } = await chapitre();
    await ligne('b', LUNDI - 1, [2, 3]);
    expect(noms()).toEqual({ b: 'Lois fictives' });
    await ligne('a', LUNDI, [0, 1]);
    expect(noms()).toEqual({ a: 'Lois fictives, partie 1', b: 'Lois fictives, partie 2' });
    await ligne('c', LUNDI, [4, 5]);
    expect(noms()).toEqual({ a: 'Lois fictives, partie 1', b: 'Lois fictives, partie 2', c: 'Lois fictives, partie 3' });
    expect(s.tableau.pages(s.tableau.toutes().find((l) => l.id === 'a')!).pages).toHaveLength(1);
  });
  it('pages inconnues : ordre des dates de J0 ; même règle pour les cours sans fiche', async () => {
    const { s, ligne, noms } = await chapitre();
    await ligne('tard', LUNDI, [0, 1]);
    await ligne('tot', LUNDI - 1, null);
    expect(noms()).toEqual({ tot: 'Lois fictives, partie 1', tard: 'Lois fictives, partie 2' });
    for (const [id, j0] of [['y', LUNDI], ['x', LUNDI - 1]] as const) await s.tableau.ajouter({ id, m: 'bca', chapitre: null, titre: 'Cours sans fiche', j0, plage: null, dif: 'moyen', long: 'courte' } as never);
    expect(noms()).toMatchObject({ x: 'Cours sans fiche, partie 1', y: 'Cours sans fiche, partie 2' });
  });
  it('ligne ajoutée puis supprimée : les événements sont renommés, jamais recréés ni doublés', async () => {
    const { s, g, ligne } = await chapitre();
    await ligne('a', LUNDI, [0, 1]);
    const lire = () => g.faux.visibles().filter((e) => objetDe(e).startsWith('a:')).map((e) => [e.id, e.summary]);
    await g.envoi.envoyer();
    const avant = lire();
    expect(avant.length).toBeGreaterThan(3);
    await ligne('b', LUNDI, [2, 3]);
    await g.envoi.envoyer();
    expect(lire()).toEqual(avant.map(([id, t]) => [id, `${t}, partie 1`]));
    await s.tableau.supprimer('b');
    await g.envoi.envoyer();
    expect(g.envoi.etat).toBe('a-jour');
    expect(lire()).toEqual(avant);
    expect(g.faux.visibles().filter((e) => objetDe(e).startsWith('b:'))).toEqual([]);
  });
});
