// Étape 13 bis, partie 3 : cartes préparées d'avance (cahier 9.1) et budget du jour (2.4), avec la vraie base, le vrai tableau et un Gemini simulé. Tout est inventé.
import { describe, expect, it } from 'vitest';
import { lireReglagesAvance, type ReglagesAvance } from '../src/domain/avance';
import type { FichierSuivi } from '../src/domain/chapitres';
import type { Cours } from '../src/domain/emploi';
import { choisirModele, pourAvance, prochaineRemiseAZero, seuilReserve, type DemandeModele } from '../src/domain/gemini';
import { estLeSoir } from '../src/domain/avance';
import { trouverChapitre } from '../src/domain/chapitres';
import { jourRevision } from '../src/domain/revision';
import { Avance } from '../src/services/avance';
import { agir, jeu, Monde } from './aides/monde';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc'], v2: ['va', 'vb', 'q1'], w: ['wa', 'wb'], a: ['aa', 'ab'] };
const f = (id: string, n = 3, titre = 'Lois fictives', matiere = 'bca'): FichierSuivi => fiche(id, 'precedente', n, titre, { matiere: matiere as 'bca', partie: 'Partie 1', pages: G[id]! });
const AUJ = jourRevision(Date.parse('2027-01-12T18:00:00Z'));
const cours = (id: string, jour: number, titre: string, x: Partial<Cours> = {}): Cours => ({ id, jour, debut: 480, fin: 600, genre: 'cours', ue: 'UE inventée', sous: '', titre, prof: '', m: 'bca', ag: true, ...x }) as Cours;
async function ouvrir(l: Cours[], r: Partial<ReglagesAvance> = { matieres: ['bca'] }) {
  const s = await site({ fichiers: [f('v1'), f('w', 4, 'Autre sujet'), f('a', 1, 'Paroi inventée', 'anat-tronc')], graines: G, tableau: true });
  s.e.soir = true;
  const e = { cours: l, actif: true };
  const chapitres = () => s.cours().chapitres;
  const avance = new Avance({
    reglages: () => lireReglagesAvance(r), actif: () => e.actif, aujourdhui: () => AUJ, du: (j) => e.cours.filter((c) => c.jour === j), cours: (id) => e.cours.find((c) => c.id === id), importe: () => e.cours.length > 0,
    ajoute: (id) => s.tableau.toutes().some((x) => x.id.startsWith(`edt-${id}-x`)), chapitres, trouver: (m, n) => trouverChapitre(chapitres(), m, n), lignes: () => s.tableau.toutes(),
    pagesLigne: (id) => { const x = s.tableau.ligne(id)!, c = s.tableau.chapitreDe(x); return c ? { chapitre: c, pages: s.tableau.pages(x).pages } : null; }, ligneDe: s.tableau.ligneDe,
    aFaire: (c, p, pages) => s.generateur.resteAFaire(c, p, pages), occupe: (c) => !!s.vues().generations.get(c.cle)?.travail, preparer: (m, n, p, id) => s.generateur.preparerAvance(m, n, p, id),
  });
  const accorder = () => s.generateur.accorderAvance(avance.suite, avance.attendu);
  const soir = async (): Promise<void> => { await avance.demander(); await s.generateur.reprendre(); await s.attendre(); await accorder(); };
  const ajouter = async (id: string, plage: [number, number], j0 = AUJ): Promise<void> => { await s.tableau.ajouter({ id: `edt-${id}-x1`, m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0, plage, dif: 'moyen', long: 'moyenne' }); await s.attendre(); await accorder(); };
  return Object.assign(s, { avance, monde: e, accorder, soir, ajouter, etats: () => [...new Set([...s.vues().cartes.values()].map((c) => c.etat))].sort() });
}

describe('cartes préparées d\'avance', () => {
  it('le soir : écrites et relues comme au J0, invisibles partout ; ajouter le cours les montre sans aucun appel', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    expect(s.appels.map((a) => [a.genre, a.avance])).toEqual([['cartes', true], ['relecture', true]]);
    expect(s.etats()).toEqual(['preparee']);
    const n = s.vues().cartes.size;
    expect([n, s.actives().length, s.revision.matiere('bca', AUJ).nouvelles.length, s.revision.duesChapitre('bca', 3)]).toEqual([6, 0, 0, 0]);
    expect(s.avance.liste().map((x) => x.etat)).toEqual(['prete']);
    await s.soir(); // app rouverte : rien n'est refait
    await s.relire();
    await s.ajouter('d', [0, 2]);
    expect([s.actives().length, s.appels.length, s.vues().generations.get('bca:3')!.travail]).toEqual([n, 2, null]);
    expect(s.actives().every((c) => c.avance === undefined)).toBe(true);
    expect(s.tableau.cartesDe(s.tableau.ligne('edt-d-x1')!)).toHaveLength(n);
  });
  it('rien n\'est coché au départ ; anatomie refusée ; chapitre pas sûr, trop loin, annulé : rien', async () => {
    expect(lireReglagesAvance(undefined)).toEqual({ matieres: [], jours: 3 });
    expect(lireReglagesAvance({ matieres: ['bca', 'anat-tronc', 'x', 'bca'], jours: 9 })).toEqual({ matieres: ['bca'], jours: 3 });
    for (const [l, r] of [[[cours('d', AUJ + 1, 'Lois fictives')], {}], [[cours('d', AUJ + 4, 'Lois fictives')], { matieres: ['bca'] }], [[cours('d', AUJ + 2, 'Lois fictives')], { matieres: ['bca'], jours: 1 }],
      [[cours('d', AUJ + 1, 'Sujet mystère'), cours('e', AUJ + 1, 'Lois fictives', { corr: { annule: true } })], { matieres: ['bca'] }]] as [Cours[], Partial<ReglagesAvance>][]) {
      const s = await ouvrir(l, r);
      await s.soir();
      expect([s.appels.length, s.vues().generations.size]).toEqual([0, 0]);
    }
  });
  it('la journée, ou fonction désactivée : rien ne part ; commencée puis le matin arrive : le reste attend le soir', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    s.monde.actif = false;
    await s.soir();
    expect(s.appels).toHaveLength(0);
    s.monde.actif = true;
    s.pendant = () => { s.e.soir = false; };
    await s.soir();
    expect([s.appels.length, s.etats()]).toEqual([1, ['en-relecture']]);
    s.pendant = null;
    s.e.soir = true;
    await s.relire();
    await s.soir();
    expect([s.appels.length, s.etats()]).toEqual([2, ['preparee']]);
  });
  it('fiche actualisée entre-temps : au J0, seule la page changée est réécrite', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    await s.arrivee({ ...f('v2'), id: 'v1', drive: 'v1', md5: 'neuf', anciennes: [{ md5: 'md5-v1', pages: f('v1').pages, modifie: '2026-12-01T00:00:00Z' }] } as unknown as FichierSuivi);
    await s.relire();
    await s.ajouter('d', [0, 2]);
    const envoi = s.appels.slice(2).find((a) => a.genre === 'cartes')!;
    expect([...envoi.texte.split('=== CARTES DÉJÀ')[0]!.matchAll(/=== PAGE (\d+)/g)].map((x) => x[1])).toEqual(['4']);
    expect(s.appels.slice(2).some((a) => a.avance)).toBe(false);
    expect([...s.vues().cartes.values()].filter((c) => c.etat === 'preparee')).toHaveLength(0);
    expect(s.actives()).toHaveLength(6);
  });
  it('cours retiré, annulé ou changé de chapitre : archivées, jamais effacées ; le cours revient et s\'ajoute : actives, sans appel', async () => {
    for (const suite of [[], [cours('d', AUJ + 1, 'Lois fictives', { corr: { annule: true } })], [cours('d', AUJ + 1, 'Lois fictives', { corr: { m: 'bca', c: 4, p: 1, titre: 'Autre sujet' } })]]) {
      const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
      await s.soir();
      s.monde.cours = suite;
      await s.accorder();
      expect([s.etats(), s.vues().cartes.size]).toEqual([['archivee'], 6]);
      await s.relire();
      await s.ajouter('d', [0, 2]);
      expect([s.actives().length, s.appels.length]).toEqual([6, 2]);
    }
  });
  it('cours ajouté pendant la préparation : elle devient la demande, rien n\'est payé deux fois', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    let fait: Promise<unknown> | null = null;
    s.pendant = () => { fait ??= s.tableau.ajouter({ id: 'edt-d-x1', m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0: AUJ, plage: [0, 2], dif: 'moyen', long: 'moyenne' }); };
    await s.soir();
    await fait;
    await s.attendre();
    await s.accorder();
    expect([s.etats(), s.appels.length, s.vues().generations.get('bca:3')!.travail]).toEqual([['active'], 2, null]);
  });
  it('une vraie demande passe avant, même pendant la préparation', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    let fait = false;
    s.pendant = async () => { if (!fait) { fait = true; await s.generateur.demander('bca', 4); } };
    await s.soir();
    expect(s.appels.map((a) => a.avance ?? false)).toEqual([true, false, false, true]);
    expect(s.actives().every((c) => c.chapitre === 4)).toBe(true);
  });
  it('seulement une partie des pages dans le cours : les autres ne sont pas montrées', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    await s.ajouter('d', [0, 0]);
    expect([s.actives().length, s.etats()]).toEqual([2, ['active', 'archivee']]);
    await s.ajouter('e', [1, 2]);
    expect([s.actives().length, s.appels.length]).toEqual([6, 2]);
  });
  it('« Générer » dans la page du chapitre : les cartes préparées sont montrées, sans appel', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    await s.generateur.demander('bca', 3);
    await s.attendre();
    expect([s.actives().length, s.appels.length]).toEqual([6, 2]);
  });
});

describe('cartes préparées d\'avance, cas de la relecture', () => {
  it('carte écartée à la relecture (inutile, doublon) : jamais ramenée par l\'ajout du cours', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    const [x] = [...s.vues().cartes.values()];
    await s.ecrire([{ store: 'flashcards', put: { ...x!, etat: 'archivee', raison: 'doublon' } as unknown as Record<string, unknown> }]);
    await s.ajouter('d', [0, 2]);
    expect([s.actives().length, s.vues().cartes.get(x!.id)!.etat]).toEqual([5, 'archivee']);
  });
  it('« Générer » alors que seule la relecture manque : elle est faite, et les cartes sont montrées', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    s.pendant = () => { s.e.soir = false; };
    await s.soir();
    expect([s.appels.length, s.etats()]).toEqual([1, ['en-relecture']]);
    await s.generateur.demander('bca', 3);
    await s.attendre();
    expect([s.actives().length, s.appels.length, s.appels[1]!.avance]).toEqual([6, 2, undefined]);
  });
  it('cours ajouté, préparation arrêtée en route (18 h passées, ou quota) : elle devient la demande et se termine tout de suite', async () => {
    for (const plage of [[0, 2], [0, 0]] as [number, number][]) {
      const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
      s.pendant = () => { s.e.soir = false; };
      await s.soir();
      s.pendant = null;
      await s.ajouter('d', plage);
      expect([s.actives().length, s.vues().generations.get('bca:3')!.travail, s.appels.length]).toEqual([2 * (plage[1] + 1), null, 2]); // seulement les pages du cours
      if (!plage[1]) await s.ajouter('e', [1, 2]);
      expect([s.actives().length, s.appels.length]).toEqual([6, 2]);
    }
  });
  it('cours ajouté pendant l\'écriture, puis le soir s\'arrête : pareil', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    let fait: Promise<unknown> | null = null;
    s.pendant = () => { s.e.soir = false; fait ??= s.tableau.ajouter({ id: 'edt-d-x1', m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0: AUJ, plage: [0, 2], dif: 'moyen', long: 'moyenne' }); };
    await s.soir();
    await fait;
    await s.attendre();
    await s.accorder();
    expect([s.actives().length, s.vues().generations.get('bca:3')!.travail]).toEqual([6, null]);
  });
  it('« Refaire » : les cartes préparées sont remplacées avec les autres, aucune ne revient ensuite', async () => {
    const s = await ouvrir([cours('d', AUJ + 1, 'Lois fictives')]);
    await s.soir();
    await s.generateur.refaire('bca', 3);
    await s.attendre();
    await s.accorder();
    expect([s.actives().length, s.vues().cartes.size]).toEqual([6, 6]);
    await s.ajouter('d', [0, 2]);
    expect(s.actives()).toHaveLength(6);
  });
});

describe('sauvegarde', () => {
  it('cartes préparées, réglage et cours importés : retrouvés à l\'identique sur un autre appareil', async () => {
    const m = new Monde(), a = m.contexte('A');
    const carte = { id: 'av1', etat: 'preparee', avance: '2027-01-13T480', matiere: 'bca', chapitre: 3 }, avance = { id: 'avance', valeur: { matieres: ['bca'], jours: 2 } };
    const semaine = { id: 'edt:2027-01-11', valeur: { cours: [cours('2027-01-13T480', AUJ + 1, 'Lois fictives')] } };
    await agir(a, [...jeu(2), { store: 'flashcards', put: carte }, { store: 'reglages', put: avance }, { store: 'reglages', put: semaine }] as never);
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect([await b.base.lire('flashcards', 'av1'), await b.base.lire('reglages', 'avance'), await b.base.lire('reglages', 'edt:2027-01-11')]).toEqual([carte, avance, semaine]);
  });
});

describe('budget du jour', () => {
  const d = (reste: number, seuil: number, x: Partial<DemandeModele> = {}): DemandeModele => ({ classement: [{ id: 'fort', niveau: 1 }, { id: 'moyen', niveau: 2 }], limites: { fort: { parMinute: null, jetonsMinute: null, parJour: 20 }, moyen: { parMinute: null, jetonsMinute: null, parJour: 100 } },
    quota: { utilises: { fort: 20 - reste }, epuises: [] }, depart: 1, tache: 'flashcards', cout: 1, seuil, priorite: 5, ...x });
  it('la préparation ne fait jamais passer sous le seuil, ne descend jamais le classement et n\'ouvre jamais la clé payante', () => {
    for (let reste = 0; reste <= 20; reste++) for (let seuil = 0; seuil <= 20; seuil++) {
      expect(choisirModele(pourAvance(d(reste, seuil, { secours: { disponible: true, resteBudget: true } })))).toEqual(reste - 1 >= seuil ? { modele: 'fort', cle: 'normale', niveau: 1 } : { attendre: true });
    }
  });
  it('mes vrais cours d\'aujourd\'hui : lignes et cours importés sans cartes ; rien d\'importé ou tableau vide : 6 par défaut', async () => {
    const seuil = (x: Awaited<ReturnType<typeof ouvrir>>) => seuilReserve({ aujourdhui: x.avance.budget(), demainNonPrets: null, podcast: false, marge: 2 });
    const s = await ouvrir([cours('d', AUJ, 'Autre sujet'), cours('z', AUJ, 'Paroi absente', { m: 'anat-tete' }), cours('q', AUJ, 'Sujet mystère')]);
    expect(seuil(s)).toEqual({ seuil: 6, parDefaut: true });
    s.e.travaille = false;
    await s.ajouter('l', [0, 2]);
    expect(seuil(s)).toEqual({ seuil: 3 + 3 + 3 + 2, parDefaut: false }); // la ligne, « Autre sujet », et un cours dont le chapitre n'est pas connu
    s.e.travaille = true;
    await s.generateur.reprendre();
    await s.attendre();
    expect(seuil(s).seuil).toBe(3 + 3 + 2);
    s.monde.cours = [];
    expect(seuil(s)).toEqual({ seuil: 6, parDefaut: true });
  });
  it('le soir : de 18 h à la remise à zéro du matin', () => {
    const soir = (iso: string): boolean => { const t = Date.parse(iso); return estLeSoir(t, prochaineRemiseAZero(t)); };
    expect(['2027-01-12T16:59:00Z', '2027-01-12T17:00:00Z', '2027-01-13T07:30:00Z', '2027-01-13T08:01:00Z'].map(soir)).toEqual([false, true, true, false]);
  });
});
