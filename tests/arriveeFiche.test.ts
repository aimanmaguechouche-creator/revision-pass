// Une fiche 2026-2027 arrive pendant une séance, une génération, ou une génération en pause : rien ne se perd, rien ne repart tout seul (24/12/2026).
import { describe, expect, it } from 'vitest';
import { arriveeRecente, arrivees, attendMonAccord, construireChapitres, texteArrivees, type FichierSuivi } from '../src/domain/chapitres';
import { generationVide, lieuDeLaSource, type Generation, type Travail } from '../src/domain/flashcards';
import type { IdMatiere } from '../src/domain/matieres';
import type { Cible } from '../src/domain/seance';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const JOUR = 86_400_000;
// Trois situations : 2024-2025 cochée (biostatistique) ; même numéro ; numéro décalé (fiche 5 devenue la fiche 4).
const G: Record<string, string[]> = { v1: ['va', 'vb'], v2: ['vc', 'vd'], n1: ['na', 'vb'], n2: ['nc', 'nd'] };
const situation = (m: IdMatiere, annee: 'ancienne' | 'precedente', avant: number, apres: number) => {
  const f = (id: string, a: 'ancienne' | 'precedente' | 'courante', n: number, partie: string): FichierSuivi => fiche(id, a, n, 'Lois fictives', { matiere: m, partie, pages: G[id]!, ajoute: a === 'courante' ? Date.parse('2027-01-12T18:00:30Z') : 0 });
  return { m, vieilles: [f('v1', annee, avant, 'Partie 1'), f('v2', annee, avant, 'Partie 2')], n1: f('n1', 'courante', apres, 'Partie 1'), n2: f('n2', 'courante', apres, 'Partie 2') };
};
// Dernier nombre : le numéro où sont rangées les cartes de 2026-2027, toujours montrées avec celles de l'ancienne fiche.
type Cas = [string, ReturnType<typeof situation>, number, number];
const CAS: Cas[] = [['biostatistique, 2024-2025 cochée', situation('biostat', 'ancienne', 3, 3), 202403, 3], ['même numéro', situation('bca', 'precedente', 3, 3), 3, 3], ['numéro décalé', situation('bca', 'precedente', 5, 4), 5, 4]];
async function monde([, x, numero]: Cas) {
  const s = await site({ fichiers: [...x.vieilles], graines: G });
  if (x.m === 'biostat') await s.cocher(s.chapitre(x.m, numero)!, '2024-2025');
  return s;
}
const cible = (m: IdMatiere, c: number): Cible => ({ g: 'chapitre', m, c, p: null });

describe.each(CAS)('%s', (...cas) => {
  const [, x, numero, rangement] = cas;
  it('arrivée pendant une séance : même carte, même place, mes réponses comptent ; aucune ligne de la base ne bouge', async () => {
    const s = await monde(cas);
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    expect(s.actives()).toHaveLength(8);
    await s.revision.commencer(cible(x.m, numero));
    const enCours = () => s.revision.enCours(cible(x.m, numero))!;
    await s.revision.repondre(enCours().seance.id, enCours().reste[0]!, 4, 1000);
    await s.revision.repondre(enCours().seance.id, enCours().reste[0]!, 1, 1000);
    const [avant, ligne] = [enCours(), await s.lignes()];
    await s.arrivee(x.n1);
    expect(s.chapitre(x.m, numero)).toMatchObject({ choix: { principale: '2026-2027' }, parties: [{ n: 1, fichier: 'n1' }, { n: 2, fichier: 'v2' }] });
    expect(enCours()).toEqual(avant);
    expect(s.revision.annulable()).not.toBeNull();
    expect(await s.lignes()).toEqual(ligne);
    while (enCours().reste.length) await s.revision.repondre(enCours().seance.id, enCours().reste[0]!, 4, 1000);
    expect(enCours().seance.faits).toBe(8);
    expect((await s.lignes()).cartes).toEqual(ligne.cartes);
    expect(s.dort(x.m, numero)).toBe(false);
  });
  it('aucune génération demandée : l\'arrivée ne lance aucun appel ; ensuite, seules les pages vraiment nouvelles sont à générer', async () => {
    const s = await monde(cas);
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    s.appels.length = 0;
    await s.arrivee(x.n1);
    await s.generateur.reprendre();
    await s.attendre();
    expect(s.appels).toEqual([]);
    const c = s.chapitre(x.m, numero)!;
    expect(s.generateur.lots(c).map((l) => [l.fichier, l.pages])).toEqual([['n1', [2]]]); // la page 3 est la même que l'an dernier
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    expect(s.actives()).toHaveLength(10);
    const neuves = (await s.lignes()).cartes.filter((k) => k.source.fichier === 'n1');
    expect(new Set(neuves.map((k) => k.chapitre))).toEqual(new Set([rangement]));
    expect(new Set(s.actives().map((k) => k.chapitre))).toEqual(new Set([numero])); // montrées ensemble
  });
  it('arrivée pendant une génération : la réponse déjà payée est gardée, la suite est écrite d\'après la nouvelle fiche, sans boucler', async () => {
    const s = await monde(cas);
    s.pendant = async () => { if (s.appels.length === 1) await s.arrivee(x.n1, x.n2); };
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    const g = (await s.lignes()).generations;
    expect(g.map((y) => y.travail)).toEqual(g.map(() => null));
    expect(s.actives().filter((k) => k.source.fichier === 'v1')).toHaveLength(4); // déjà écrites
    expect(s.actives().filter((k) => k.source.fichier === 'v2')).toHaveLength(0);
    expect(s.appels.filter((a) => a.genre === 'cartes').length).toBeLessThanOrEqual(3);
    expect(s.generateur.lots(s.chapitre(x.m, numero)!)).toEqual([]);
    expect(new Set(s.actives().map((k) => k.recto)).size).toBe(s.actives().length);
  });
  it('arrivée pendant la relecture, ou l\'app fermée juste après : rien n\'est réécrit, tout finit', async () => {
    const s = await monde(cas);
    s.pendant = async (genre) => { if (genre === 'relecture') await s.arrivee(x.n1); };
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    expect([s.appels.filter((a) => a.genre === 'cartes').length, s.actives().length]).toEqual([2, 8]);
    expect((await s.lignes()).generations.every((y) => y.travail === null)).toBe(true);
    const t = await site({ fichiers: [], graines: G, idb: s.idb }); // rouverte
    expect(t.actives().map((k) => [k.id, k.chapitre]).sort()).toEqual(s.actives().map((k) => [k.id, k.chapitre]).sort());
    expect(t.cours()).toEqual(s.cours());
  });
  it('« Refaire » en cours : mes anciennes cartes restent jusqu\'au bout, puis sont remplacées', async () => {
    const s = await monde(cas);
    await s.generateur.demander(x.m, numero);
    await s.attendre();
    const anciennes = s.actives().map((k) => k.id);
    const n = s.appels.length;
    s.pendant = async () => { if (s.appels.length === n + 1) { await s.arrivee(x.n1, x.n2); } expect(anciennes.every((id) => s.actives().some((k) => k.id === id))).toBe(true); };
    await s.generateur.refaire(x.m, numero);
    await s.attendre();
    expect((await s.lignes()).generations.every((y) => y.travail === null)).toBe(true);
    const parties = new Set(s.actives().map((k) => k.partie));
    expect(parties).toEqual(new Set([1, 2]));
    expect(s.generateur.lots(s.chapitre(x.m, numero)!)).toEqual([]);
  });
});

describe('une génération attendait ma réponse (« quelle fiche ? »)', () => {
  const v = situation('biostat', 'precedente', 3, 3);
  const a1 = fiche('a1', 'ancienne', 3, 'Lois fictives', { partie: 'Partie 1' });
  it('2026-2027 arrive : rien ne repart tout seul ; « Continuer » reprend d\'après elle, ce qui est écrit est gardé', async () => {
    const s = await site({ fichiers: [...v.vieilles], graines: G });
    s.pendant = async () => { if (s.appels.length === 1) await s.arrivee(a1); }; // l'autre année arrive : la question est posée, la génération s'arrête
    await s.generateur.demander('biostat', 3);
    await s.attendre();
    expect(s.appels).toHaveLength(1);
    const g = (): Generation => s.vues().generations.get('biostat:3')!;
    expect([g().travail !== null, s.attend(g())]).toEqual([true, false]);
    await s.arrivee(v.n1);
    await s.generateur.reprendre();
    await s.attendre();
    expect([s.appels.length, s.attend(g()), s.generateur.continuee(g().id)]).toEqual([1, true, false]);
    const t = await site({ fichiers: [], graines: G, idb: s.idb }); // app rouverte : elle attend toujours
    await t.generateur.reprendre();
    await t.attendre();
    expect([t.appels.length, t.attend(t.vues().generations.get('biostat:3')!)]).toEqual([0, true]);
    await t.generateur.continuer('biostat:3');
    await t.attendre();
    expect(t.vues().generations.get('biostat:3')!.travail).toBeNull();
    expect(new Set(t.actives().map((k) => k.source.fichier))).toEqual(new Set(['v1', 'n1', 'v2']));
  });
  it('les autres générations n\'attendent rien : fiche cochée, une seule ancienne année, ou commencées après l\'arrivée', () => {
    const c = (x: Parameters<typeof construireChapitres>[1], l: FichierSuivi[]) => construireChapitres(l, x)[0];
    const travail = { debut: 0, lots: [], ecrits: [] } as unknown as Travail;
    const g = { ...generationVide('biostat', 3), travail };
    const l = [...v.vieilles, a1, v.n1];
    expect(attendMonAccord(c([], l), g, l)).toBe(true);
    expect(attendMonAccord(c([{ m: 'biostat', version: '2025-2026', numero: 3, membres: [3, 202403], refus: [] }], l), g, l)).toBe(false);
    expect(attendMonAccord(c([], [...v.vieilles, v.n1]), g, [...v.vieilles, v.n1])).toBe(false);
    expect(attendMonAccord(c([], l), { ...g, travail: { ...travail, debut: v.n1.ajoute + 1 } }, l)).toBe(false);
    expect(attendMonAccord(c([], l), { ...g, travail: null }, l)).toBe(false);
  });
});

describe('le message « Fiche 2026-2027 arrivée »', () => {
  const x = situation('bca', 'precedente', 3, 3);
  const dire = (avant: FichierSuivi[], apres: FichierSuivi[]): string[] => { const l = arrivees(avant, construireChapitres(apres)); return l.length ? [texteArrivees(l)] : []; };
  it('dit une fois ce qui vient de changer, et la partie si ce n\'est pas toute la fiche', () => {
    expect(dire(x.vieilles, [...x.vieilles, x.n1])).toEqual(['Fiche 2026-2027 (partie 1) arrivée : elle remplace 2025-2026 (3. Lois fictives).']);
    expect(dire([...x.vieilles, x.n1], [...x.vieilles, x.n1, x.n2])).toEqual(['Fiche 2026-2027 (partie 2) arrivée : elle remplace 2025-2026 (3. Lois fictives).']);
    expect(dire(x.vieilles, [...x.vieilles, x.n1, x.n2])).toEqual(['Fiche 2026-2027 arrivée : elle remplace 2025-2026 (3. Lois fictives).']);
  });
  it('rien pour une fiche seule, déjà là, disparue puis revenue, ou un fichier que je n\'ai pas encore confirmé', () => {
    expect(dire([], [x.n1])).toEqual([]);
    expect(dire([...x.vieilles, x.n1], [...x.vieilles, x.n1])).toEqual([]);
    expect(dire([...x.vieilles, { ...x.n1, disparu: 5 }], [...x.vieilles, x.n1])).toEqual([]);
    expect(dire(x.vieilles, [...x.vieilles, { ...x.n1, statut: 'a-confirmer' }])).toEqual([]);
    expect(dire([...x.vieilles, { ...x.n1, statut: 'a-confirmer' }], [...x.vieilles, x.n1])).toHaveLength(1); // confirmé par moi
  });
  it('plusieurs d\'un coup : un seul message', () => {
    const l = [1, 2, 3, 4, 5].flatMap((n) => [fiche(`v${n}`, 'precedente', n, `Cours fictif ${'abcde'[n - 1]}`, { matiere: 'bca' }), fiche(`n${n}`, 'courante', n, `Cours fictif ${'abcde'[n - 1]}`, { matiere: 'bca' })]);
    expect(dire(l.filter((f) => f.annee === 'precedente'), l)).toEqual(['5 fiches 2026-2027 arrivées : elles remplacent les anciennes (1. Cours fictif a ; 2. Cours fictif b ; 3. Cours fictif c ; et 2 autres).']);
  });
  it('rappelé sur la page du chapitre pendant 7 jours, sans rien enregistrer', () => {
    const l = [...x.vieilles, x.n1];
    const c = construireChapitres(l)[0]!;
    expect(arriveeRecente(c, l, x.n1.ajoute + 6 * JOUR)).toMatchObject({ remplace: '2025-2026', parties: [1], date: x.n1.ajoute });
    expect(arriveeRecente(c, l, x.n1.ajoute + 8 * JOUR)).toBeNull();
    expect(arriveeRecente(construireChapitres(x.vieilles)[0]!, x.vieilles, x.n1.ajoute)).toBeNull();
  });
});

describe('« Voir dans le cours » quand la fiche a été remplacée', () => {
  const x = situation('bca', 'precedente', 3, 3);
  const l = [...x.vieilles, x.n1];
  const c = construireChapitres(l)[0]!;
  const source = (id: string, page: number) => ({ fichier: id, md5: `md5-${id}`, page, edition: '2025-2026', extrait: '' });
  it('la même page dans la nouvelle fiche si elle y est ; sinon la page d\'où vient la carte', () => {
    expect(lieuDeLaSource(source('v1', 3), c, l, undefined)).toEqual({ fichier: 'n1', page: 3 });
    expect(lieuDeLaSource(source('v1', 2), c, l, undefined)).toEqual({ fichier: 'v1', page: 2 });
    expect(lieuDeLaSource(source('v2', 2), c, l, undefined)).toEqual({ fichier: 'v2', page: 2 }); // partie pas encore remplacée
    expect(lieuDeLaSource(source('n1', 2), c, l, undefined)).toEqual({ fichier: 'n1', page: 2 });
    expect(lieuDeLaSource(source('v1', 3), construireChapitres(x.vieilles)[0], x.vieilles, undefined)).toEqual({ fichier: 'v1', page: 3 });
    expect(lieuDeLaSource(source('absent', 3), c, l, undefined)).toBeNull();
  });
});
