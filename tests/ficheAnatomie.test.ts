// Le J0 d'anatomie attend la fiche (décision du 01/01/2027) : vraie base, vrais services, Gemini simulé. Cours, titres et horaires inventés.
import { describe, expect, it } from 'vitest';
import { trouverChapitre, type FichierSuivi } from '../src/domain/chapitres';
import { idSemaine, type Cours } from '../src/domain/emploi';
import type { IdMatiere } from '../src/domain/matieres';
import { minuteDuJour } from '../src/domain/methodeJ';
import { isoDe, jourDe } from '../src/domain/revision';
import { Emploi } from '../src/services/emploi';
import { evenementsVoulus } from '../src/services/planAgenda';
import { Validation } from '../src/services/validation';
import { copieJour, type JourPlages } from '../src/domain/plages';
import { h } from './aides/plan';
import { carteDe } from './aides/cartes';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const LUNDI = jourDe('2027-01-11')!, A: IdMatiere = 'anat-tronc', TITRE = 'Paroi fictive', AUTRE = 'Loge inventée';
const G: Record<string, string[]> = { x1: ['ga', 'gb', 'gc'], x2: ['ha', 'hb'], x3: ['ia', 'ib'] };
const f = (id: string, n: number, titre: string, partie = 'Partie 1'): FichierSuivi => fiche(id, 'precedente', n, titre, { matiere: A, partie, pages: G[id]! });
const X1 = f('x1', 1, TITRE), X2 = f('x2', 2, AUTRE);
const cm = (jour: number, debut: number, titre = TITRE, m: IdMatiere = A): Cours => ({ id: `${isoDe(jour)}T${debut * 60}`, jour, debut: debut * 60, fin: debut * 60 + 120, genre: 'cours', ue: 'UE inventée', sous: '', titre, prof: '', m, ag: true });
const semaine: JourPlages = { plages: [h(13, 20)], anatomie: { plages: [h(13, 18)], soir: h(19, 21.5) } };

async function ouvrir(cours: Cours[] = [], o: { idb?: IDBFactory; t?: number; fichiers?: FichierSuivi[] } = {}) {
  const s = await site({ fichiers: o.fichiers ?? [], graines: G, tableau: true, ...(o.idb ? { idb: o.idb } : {}) });
  s.e.anatomie = 0; s.e.vacances = [];
  s.e.plages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, () => copieJour(semaine)) }], cours: [true, true, true, true, false, false, false] };
  const aller = (jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
  if (o.t) s.e.t = o.t; else aller(LUNDI, 8);
  if (!o.idb) for (const id of new Set(cours.map((c) => idSemaine(c.jour)))) await s.base.ecrire([{ store: 'reglages', put: { id, valeur: { cours: cours.filter((c) => idSemaine(c.jour) === id) } } }]);
  const emploi = new Emploi({
    lire: async (id) => ((await s.base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur, ecrire: async (ops) => { await s.base.ecrire(ops); }, enFile: (g) => g(), aujourdhui: () => s.tableau.aujourdhui(), minute: () => minuteDuJour(s.e.t), vacances: () => [],
    lignes: () => s.tableau.toutes().map((l) => l.id), peutEcrire: () => true, notifier: () => undefined,
  });
  emploi.charger(await s.base.lireTout('reglages'));
  s.e.emploi = emploi;
  await s.relire();
  const chapitres = () => s.cours().chapitres, erreurs: unknown[] = [];
  const validation = new Validation({ emploi, tableau: s.tableau, chapitres, trouver: (m, n) => trouverChapitre(chapitres(), m, n), pret: () => true, minute: () => minuteDuJour(s.e.t), horloge: () => s.e.t, journal: (_c, x) => erreurs.push(x) });
  const suivre = async (jour?: number, heure = 9): Promise<void> => { if (jour !== undefined) aller(jour, heure); await validation.suivre(); await s.attendre(); expect(erreurs).toEqual([]); };
  const ajouter = (id: string, j0: number, x: object = {}) => s.tableau.ajouter({ id, m: A, chapitre: null, titre: TITRE, j0, plage: null, dif: 'moyen', long: 'moyenne', ...x });
  const l = (id?: string) => (id ? s.tableau.ligne(id)! : s.tableau.toutes()[0]!);
  const dates = (id?: string): string[] => s.tableau.vue(l(id)).etat.cases.map((c) => (c.etat === 'attend-fiche' ? '-' : `J${c.r}+${c.date - LUNDI}`));
  // Tous les J montrés quelque part : aujourd'hui, demain, et les 40 jours suivants.
  const partout = (): string[] => { const { liste: x, demain, aVenir } = s.tableau.ensemble(), auj = s.tableau.aujourdhui(); return [...x.aujourdhui, ...x.prevus, ...x.prevusSansPlace, ...x.sansPlace, ...demain.aujourdhui, ...demain.prevus, ...demain.sansPlace].map((e) => e.id).concat(Array.from({ length: 40 }, (_, k) => aVenir(auj + 2 + k)).flatMap((y) => [...y.places.map((p) => p.prevue.id), ...y.reste.map((p) => p.id)])); };
  const agenda = (): string[] => evenementsVoulus({ tableau: s.tableau, heuresDuJ: () => null, eclairsFaits: () => [], eclair: () => null, nomMatiere: (m) => m }).map((v) => `${v.objet} ${v.jour - LUNDI}`);
  return Object.assign(s, { emploi, validation, aller, suivre, ajouterCours: ajouter, l, dates, partout, agenda });
}
type Monde = Awaited<ReturnType<typeof ouvrir>>;
const DEPUIS = (d: number): string[] => [0, 1, 3, 7, 14, 30].map((r) => `J${r}+${d + r}`);
const TIRETS = Array(6).fill('-');
const J0 = (m: Monde) => m.tableau.liste().aujourdhui.filter((e) => e.r === 0).map((e) => [e.ligne.titre, e.place.debut / 60]);

describe('1. sans sa fiche : aucun J', () => {
  it('CM importé : aucun J prévu ni réservé, ni ce jour-là ni ensuite ; ajouté tout seul après le CM, sans question, toujours aucun J', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI + 2, 10, AUTRE)]);
    expect([m.partout(), m.agenda()]).toEqual([[], []]);
    await m.suivre(LUNDI, 12.5);
    expect(m.l()).toMatchObject({ titre: TITRE, j0: LUNDI, pages: [] });
    expect(m.l()).not.toHaveProperty('conf');
    expect([m.dates(), m.partout(), m.agenda(), m.tableau.aConfirmer(), m.tableau.aVerifier()]).toEqual([TIRETS, [], [], [], []]);
    await m.suivre(LUNDI + 9);
    expect([m.tableau.toutes().length, m.partout(), m.tableau.retard()]).toEqual([2, [], await ouvrir().then((v) => v.tableau.retard())]);
  });
  it('aucun soir réservé : le J0 d\'une autre matière a ses horaires habituels, comme si le CM d\'anatomie n\'était pas là', async () => {
    const plan = async (anatomie: boolean) => { const m = await ouvrir(); m.aller(LUNDI, 13); await m.ajouterCours('c', LUNDI, { m: 'bca', titre: 'Autre matière' }); if (anatomie) await m.ajouterCours('x', LUNDI); return m.tableau.liste().aujourdhui.map((e) => [e.id, e.place]); };
    expect(await plan(true)).toEqual(await plan(false));
  });
  it('ligne d\'avant cette règle : avec ses pages, ou avec un J fait, elle garde ses J ; rien n\'est réécrit', async () => {
    const m = await ouvrir([], { fichiers: [X1] });
    const page = { fichier: 'x1', md5: 'md5-x1', ed: '2025-2026', de: 2, a: 4 };
    const vieille = { id: 'v', m: A, c: 1, titre: TITRE, j0: LUNDI - 5, pages: [page], ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: false, cree: 1 };
    const faite = { ...vieille, id: 'w', c: null, titre: 'Faite sans fiche', pages: [], ed: null, attente: true };
    await m.base.ecrire([{ store: 'lignes', put: vieille }, { store: 'lignes', put: faite }, { store: 'jours', put: { id: 'w:0', ligne: 'w', r: 0, d: LUNDI - 5, etat: 'fait', c: null, s: 67 } }]);
    await m.tableau.recharger();
    await m.suivre(LUNDI);
    expect([m.dates('v'), m.dates('w')]).toEqual([DEPUIS(-5), DEPUIS(-5)]);
    expect([await m.base.lire('lignes', 'v'), await m.base.lire('lignes', 'w')]).toEqual([vieille, faite]);
  });
});

describe('2. la fiche arrive', () => {
  it('même titre, aucun doute : rattachée toute seule, J0 le soir même, J1, J3, J7… depuis ce jour ; la date du CM ne change pas', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI, 13);
    await m.suivre(LUNDI + 6, 13);
    await m.arrivee(X1);
    await m.suivre();
    expect(m.l()).toMatchObject({ j0: LUNDI, dep: LUNDI + 6, c: 1, titre: TITRE });
    expect([m.dates(), J0(m)]).toEqual([DEPUIS(6), [[TITRE, 19]]]);
    expect(m.agenda().some((x) => x.endsWith(' 6'))).toBe(true); // Google Agenda : le même jour
    expect(m.tableau.aVerifier()).toEqual([]);
  });
  it('sauvegarde et réouverture : le départ et les J sont les mêmes, et rien ne rebouge les jours suivants', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI, 13);
    await m.arrivee(X1);
    await m.suivre(LUNDI + 6, 13);
    const n = await ouvrir([], { idb: m.idb, t: m.e.t, fichiers: [X1] });
    await n.suivre();
    expect([n.l(), n.dates(), J0(n)]).toEqual([m.l(), DEPUIS(6), J0(m)]);
    await n.suivre(LUNDI + 7);
    expect([n.dates(), n.tableau.vue(n.l()).etat.seance]).toMatchObject([DEPUIS(6), { r: 0 }]);
  });
  it('J0 fait : J1 le lendemain de ce jour', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI);
    await m.arrivee(X1);
    await m.suivre(LUNDI + 4, 13);
    await m.tableau.fait('x', 0, 67);
    await m.suivre(LUNDI + 5);
    expect(m.tableau.vue(m.l()).etat.seance).toMatchObject({ r: 1, retard: 0 });
  });
  it.each([
    ['titre seulement proche', ['Paroi fictive antérieure'], [X1]],
    ['deux cours pour la même fiche', [TITRE, TITRE], [X1]],
    ['deux chapitres du même titre', [TITRE], [X1, f('x3', 3, TITRE)]],
  ])('un doute (%s) : jamais toute seule ; une question, et un appui suffit', async (_n, titres, fichiers) => {
    const m = await ouvrir();
    for (const [i, titre] of titres.entries()) await m.ajouterCours(`x${i}`, LUNDI, { titre });
    await m.arrivee(...fichiers);
    await m.suivre(LUNDI + 5, 13);
    expect([m.l('x0').pages, m.dates('x0')]).toEqual([[], TIRETS]);
    if (fichiers.length > 1) return; // deux chapitres : c'est à moi de choisir lequel
    const q = m.tableau.aVerifier().find((x) => x.ligne.id === 'x0')!;
    await m.tableau.corriger('x0', { chapitre: q.chapitre, titre: m.l('x0').titre, plage: q.proposition });
    expect([m.l('x0').dep, m.l('x0').j0, m.dates('x0')]).toEqual([LUNDI + 5, LUNDI, DEPUIS(5)]);
  });
  it('« Non », ou « Ce n\'est pas sa fiche » : le cours attend de nouveau, et le site ne la remet pas tout seul, même rouvert', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI, { titre: 'Paroi fictive antérieure' });
    await m.ajouterCours('y', LUNDI, { titre: AUTRE });
    await m.arrivee(X1, X2);
    await m.suivre(LUNDI + 5);
    expect(m.l('y').pages).toHaveLength(1);
    await m.tableau.refuserFiche('x', m.chapitre(A, 1)!);
    await m.tableau.refuserFiche('y');
    expect(m.tableau.aVerifier().map((q) => q.ligne.id)).toEqual([]); // ne sont plus proposées
    await m.suivre(LUNDI + 6);
    const n = await ouvrir([], { idb: m.idb, t: m.e.t, fichiers: [X1, X2] });
    await n.suivre();
    for (const [id, c] of [['x', 1], ['y', 2]] as const) expect([n.l(id).pages, n.l(id).dep, n.dates(id)]).toEqual([[], [c], TIRETS]);
    // Une autre fiche au titre proche est toujours proposée.
    await n.arrivee(f('x3', 3, 'Paroi fictive antérieure et latérale'));
    expect(n.tableau.aVerifier().map((q) => [q.ligne.id, q.chapitre.numero])).toEqual([['x', 3]]);
  });
  it('fiche déjà là quand j\'ajoute le cours après coup : J0 aujourd\'hui ; J0 dit « fait » : ses J restent comptés du CM', async () => {
    const m = await ouvrir([], { fichiers: [X1, X2] });
    await m.ajouterCours('x', LUNDI - 4, { chapitre: m.chapitre(A, 1)!, plage: [0, 2] });
    await m.ajouterCours('y', LUNDI - 2, { chapitre: m.chapitre(A, 2)!, plage: [0, 1], reponses: { 0: 67 } });
    expect([m.dates('x'), m.dates('y'), 'dep' in m.l('y')]).toEqual([DEPUIS(0), DEPUIS(-2), false]);
  });
  it('pages corrigées ensuite : le départ ne bouge pas', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI);
    await m.arrivee(X1);
    await m.suivre(LUNDI + 4);
    m.aller(LUNDI + 6, 9);
    await m.tableau.corriger('x', { plage: [0, 1] });
    expect([m.l().dep, m.dates()]).toEqual([LUNDI + 4, DEPUIS(4)]);
  });
});

describe('3. « Faire quand même »', () => {
  it('14 jours après le CM, pas avant ; J0 aujourd\'hui, date du CM gardée ; annulé : comme avant', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI);
    const avant = structuredClone(m.l());
    m.aller(LUNDI + 13, 9);
    expect([m.tableau.quandMeme(m.l()), await m.tableau.faireQuandMeme('x')]).toEqual([false, null]);
    m.aller(LUNDI + 14, 13);
    expect(m.tableau.quandMeme(m.l())).toBe(true);
    await m.tableau.faireQuandMeme('x');
    expect([m.dates(), m.l().j0, J0(m), m.tableau.quandMeme(m.l())]).toEqual([DEPUIS(14), LUNDI, [[TITRE, 19]], false]);
    await m.tableau.corriger('x', { dep: { valeur: undefined } });
    expect(m.l()).toEqual(avant);
  });
  it('puis la fiche arrive : J0 pas fait, il passe au jour de la fiche ; J0 fait, rien ne bouge', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI);
    await m.ajouterCours('y', LUNDI, { titre: AUTRE });
    m.aller(LUNDI + 14, 13);
    for (const id of ['x', 'y']) await m.tableau.faireQuandMeme(id);
    await m.tableau.fait('y', 0, 67);
    await m.arrivee(X1, X2);
    await m.suivre(LUNDI + 16);
    expect([m.l('x').pages, m.l('y').pages]).toEqual([[], []]); // jamais toute seule : une question
    for (const q of m.tableau.aVerifier()) await m.tableau.corriger(q.ligne.id, { chapitre: q.chapitre, titre: q.ligne.titre, plage: q.proposition });
    expect([m.l('x').pages.length, m.dates('x'), m.l('y').pages.length, m.dates('y')]).toEqual([1, DEPUIS(16), 1, DEPUIS(14)]);
  });
});

describe('4. « Relire le CM d\'anatomie »', () => {
  const places = (x: { places: { genre: string; debut: number; fin: number }[] }) => x.places.filter((p) => p.genre === 'relire' || p.genre === 'anatomie').map((p) => [p.genre, p.debut / 60, p.fin - p.debut]);
  const avenir = (m: Monde, jour: number) => places({ places: m.tableau.aVenir(jour).autres });
  // Une carte d'anatomie et une d'une autre matière, à revoir tous ces jours-là.
  const avecCartes = async (m: Monde): Promise<Monde> => {
    m.e.anatomie = 15;
    for (const [id, matiere] of [['a1', 'anat-tete'], ['b1', 'bca']] as const) await m.ecrire([{ store: 'flashcards', put: carteDe(id, { matiere }) as never }, { store: 'niveaux-cartes', put: { id, h: [[LUNDI - 60, 3, 3]] } }]);
    await m.relire();
    return m;
  };
  it('le soir du CM, à la place des cartes d\'anatomie ; ces cartes ne vont pas dans « Cartes à revoir » ; le lendemain, les 15 min habituelles', async () => {
    const m = await avecCartes(await ouvrir([cm(LUNDI, 10)]));
    m.aller(LUNDI, 13);
    const x = m.tableau.liste();
    expect([places(x), x.anatomie, x.aRevoir]).toEqual([[['relire', 18, 15]], null, ['bca']]);
    expect(places(m.tableau.demain())).toEqual([['anatomie', expect.any(Number), 15]]);
    await m.suivre(); // le CM importé devient une vraie ligne : rien ne change
    expect(places(m.tableau.liste())).toEqual([['relire', 18, 15]]);
    expect(m.agenda().filter((t) => /relire|anatomie/i.test(t))).toEqual([]); // jamais dans Google Agenda
  });
  it('deux CM le même jour : un seul bloc ; demain et les jours suivants aussi ; rien un jour de repos ni pendant les vacances', async () => {
    const m = await avecCartes(await ouvrir([0, 1, 2, 3].flatMap((n) => [cm(LUNDI + n, 8), cm(LUNDI + n, 10, AUTRE)]).concat([4, 5].map((n) => cm(LUNDI + n, 10)))));
    for (const n of [2, 3]) expect(avenir(m, LUNDI + n)).toEqual([['relire', 18, 15]]);
    expect([places(m.tableau.liste()), places(m.tableau.demain())]).toEqual([[['relire', 18, 15]], [['relire', 18, 15]]]);
    m.e.journees.set(LUNDI + 4, { occupes: [], finis: {}, soir: [], repos: true } as never);
    m.e.vacances = [[LUNDI + 5, LUNDI + 6]];
    for (const n of [4, 5]) expect(avenir(m, LUNDI + n)).toEqual([]);
  });
  it('sauté : il disparaît une fois son heure passée, ne revient pas ce soir-là même rouvert ou refait, et rien ne s\'accumule', async () => {
    const m = await avecCartes(await ouvrir([], {}));
    m.aller(LUNDI, 13);
    await m.ajouterCours('x', LUNDI);
    expect(places(m.tableau.liste())).toEqual([['relire', 18, 15]]);
    m.aller(LUNDI, 18.1); // pendant : il ne glisse pas
    expect(places(m.tableau.liste())).toEqual([['relire', 18, 15]]);
    m.aller(LUNDI, 18.3);
    expect(places(m.tableau.liste())).toEqual([]);
    await m.ajouterCours('b', LUNDI, { m: 'bca', titre: 'Autre matière' }); // le plan est refait
    expect(places(m.tableau.liste())).toEqual([]);
    await m.tableau.recharger();
    expect([places(m.tableau.liste()), m.tableau.liste().manque.relire]).toEqual([[], undefined]);
    expect(places(m.tableau.demain())).toEqual([['anatomie', expect.any(Number), 15]]);
    expect(m.tableau.joursDe('x')).toEqual([]);
  });
  it('jamais avant la fin du CM ; il ne prend la place de rien : mêmes J, mêmes cartes, mêmes heures que sans lui', async () => {
    const plan = async (minutes: number) => {
      const m = await ouvrir(); m.e.eclair = true; m.aller(LUNDI, 13); m.e.anatomie = minutes;
      for (let i = 0; i < 4; i++) await m.ajouterCours(`b${i}`, LUNDI, { m: 'bca', titre: `Autre ${i}`, long: 'courte' });
      await m.ajouterCours('x', LUNDI, { fin: 19 * 60 + 15 });
      return m.tableau.liste().places;
    };
    const avec = await plan(15), relire = avec.find((p) => p.genre === 'relire')!;
    expect(avec.filter((p) => p !== relire)).toEqual(await plan(0)); // 0 : réglage « Anatomie par jour » coupé, pas de bloc non plus
    expect(relire.debut).toBeGreaterThanOrEqual(19 * 60 + 15);
  });
  it('soirée pleine : plus tôt, après le CM ; aucune place : dit, sans rien déplacer', async () => {
    const m = await avecCartes(await ouvrir([cm(LUNDI, 10)]));
    m.aller(LUNDI, 13);
    const occuper = (debut: number, fin: number) => { m.e.journees.set(LUNDI, { occupes: [{ id: 'o', debut: debut * 60, fin: fin * 60 }], finis: {}, soir: [] } as never); };
    occuper(17, 23);
    expect(places(m.tableau.liste())).toEqual([['relire', 16.75, 15]]);
    occuper(13, 23);
    expect([places(m.tableau.liste()), m.tableau.liste().manque.relire]).toEqual([[], true]);
  });
  it('CM dont le J0 est ce jour-là (fiche déjà là) : pas de relecture en plus ; autre matière : rien', async () => {
    const m = await avecCartes(await ouvrir([], { fichiers: [X1] }));
    m.aller(LUNDI, 13);
    await m.ajouterCours('b', LUNDI, { m: 'bca', titre: 'Autre matière' });
    expect(places(m.tableau.liste()).map(([g]) => g)).toEqual(['anatomie']);
    await m.ajouterCours('x', LUNDI, { chapitre: m.chapitre(A, 1)!, plage: [0, 2] });
    expect([places(m.tableau.liste()), J0(m).some(([t, h0]) => t === TITRE && h0 === 19)]).toEqual([[], true]);
  });
  it('une fiche arrive le jour d\'un autre CM d\'anatomie : son J0 le soir, et la relecture ailleurs, sans se toucher', async () => {
    const m = await avecCartes(await ouvrir());
    await m.ajouterCours('x', LUNDI);
    await m.arrivee(X1);
    m.aller(LUNDI + 7, 13);
    await m.ajouterCours('y', LUNDI + 7, { titre: AUTRE });
    await m.suivre();
    const l = m.tableau.liste().places.slice().sort((a, b) => a.debut - b.debut);
    expect([l.filter((p) => p.genre === 'relire').length, J0(m)]).toEqual([1, [[TITRE, 19]]]);
    for (let i = 1; i < l.length; i++) expect(l[i]!.debut).toBeGreaterThanOrEqual(l[i - 1]!.fin);
  });
});

describe('défauts trouvés par la relecture', () => {
  it('fiche refusée, puis « Faire quand même » : elle n\'est pas rattachée toute seule', async () => {
    const m = await ouvrir([], { fichiers: [X1] });
    await m.ajouterCours('x', LUNDI);
    await m.tableau.refuserFiche('x', m.chapitre(A, 1)!);
    m.aller(LUNDI + 14, 9);
    await m.tableau.faireQuandMeme('x');
    await m.suivre();
    expect([m.l('x').pages, m.dates('x')]).toEqual([[], DEPUIS(14)]);
  });
  it('ancien cours sans pages mais déjà commencé : la fiche est demandée, jamais posée toute seule', async () => {
    const m = await ouvrir([], { fichiers: [X1] });
    await m.ajouterCours('x', LUNDI - 3, { reponses: { 0: 67 } });
    const avant = structuredClone(m.l('x'));
    await m.suivre(LUNDI, 9);
    expect([m.l('x'), m.tableau.aVerifier().length]).toEqual([avant, 1]);
  });
  it('l\'heure de « Relire » passe : le reste du plan n\'est pas refait', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    m.e.anatomie = 15; m.aller(LUNDI, 13);
    await m.ajouterCours('b', LUNDI, { m: 'bca', titre: 'Autre matière' });
    m.tableau.liste();
    const garde = JSON.stringify(m.e.garde);
    m.aller(LUNDI, 13.1); m.tableau.liste();
    expect(JSON.stringify(m.e.garde)).toBe(garde);
    await m.tableau.fait('b', 0, 67);
    m.aller(LUNDI, 17.9); m.tableau.liste();
    const soir = JSON.stringify(m.e.garde);
    m.aller(LUNDI, 18.5); m.tableau.liste();
    expect(JSON.stringify(m.e.garde)).toBe(soir);
  });
});

describe('5. deux fiches le même jour, et les jours à venir', () => {
  it('un seul J0 le soir ; l\'autre a une autre place, ce jour-là ou un autre', async () => {
    const m = await ouvrir();
    await m.ajouterCours('x', LUNDI);
    await m.ajouterCours('y', LUNDI, { titre: AUTRE });
    await m.arrivee(X1, X2);
    await m.suivre(LUNDI + 6, 13);
    expect(J0(m).filter(([, heure]) => (heure as number) >= 19)).toHaveLength(1);
    expect(m.partout().filter((id) => id.endsWith(':0')).sort()).toEqual(['x:0', 'y:0']);
  });
  it('les autres matières : jamais de champ en plus, J comptés du CM', async () => {
    const m = await ouvrir();
    await m.ajouterCours('b', LUNDI, { m: 'bca' });
    expect([m.dates('b'), 'dep' in m.l('b')]).toEqual([DEPUIS(0), false]);
  });
});
