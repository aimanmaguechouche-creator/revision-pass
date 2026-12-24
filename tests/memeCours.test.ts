// Autres matières que la biostatistique (24/12/2026) : une fiche 2026-2027 du même numéro mais d'un autre cours n'est plus mélangée à celle de
// 2025-2026 ; dans le doute, « C'est le même cours » les réunit, et s'annule. Rien n'est déplacé ni réécrit. Textes fictifs.
import { describe, expect, it } from 'vitest';
import { construireChapitres, construireCours, nomDuChapitre, toutesLesFiches, trouverChapitre, type FichierSuivi } from '../src/domain/chapitres';
import { chapitresDe, fondsDeMatiere, fondsDuChapitre, libelleEdition, ouvertureDirecte, videosDeMatiere } from '../src/domain/cours';
import { indicesDuNom, identifier, lireCouverture } from '../src/domain/fiches';
import { generationVide, lotsAFaire, type Carte, type Generation } from '../src/domain/flashcards';
import { MATIERES, type Annee, type IdMatiere } from '../src/domain/matieres';
import { avecLien, cartesVues, generationsVues, lireLiens, pourLaBase, sansNumeros, type Lien } from '../src/domain/memeCours';
import { analyserPages } from '../src/domain/pages';
import { titresProches, type Occupation } from '../src/domain/versions';
import type { Op } from '../src/services/base';
import { carteDe } from './aides/cartes';
import { couverture, tapee } from './aides/fiches';

const AUTRES = MATIERES.map((m) => m.id).filter((m) => m !== 'biostat');
function suivi(id: string, annee: Annee, numero: number, titre: string, o: { matiere?: IdMatiere; partie?: string; nb?: number } = {}): FichierSuivi {
  const edition = annee === 'courante' ? '2026-2027' : '2025-2026';
  const pages = [couverture({ numero, titre, edition, partie: o.partie }), ...Array.from({ length: o.nb ?? 3 }, (_, i) => tapee(i + 1, `${annee}${id}${i}`))];
  const { identification } = identifier(indicesDuNom(`FC actu ${numero}.pdf`), lireCouverture(pages[0]!.lignes), annee);
  return { id, drive: id, canCopy: true, nom: `FC actu ${numero}.pdf`, chemin: 'Cours', racine: 'R', md5: `md5-${id}`, modifie: '2026-12-01T00:00:00Z', taille: 1, genre: 'fiche', matiere: o.matiere ?? 'bca', annee,
    statut: 'range', raison: null, identification, confirme: false, lecture: 'texte', modele: null, pages: analyserPages(pages), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 0 };
}
const p3 = suivi('p3', 'precedente', 3, 'Membranes fictives'), autre = suivi('c3', 'courante', 3, 'Noyau inventé'), proche = suivi('c3', 'courante', 3, 'Les membranes inventées');
const occ = (numero: number, ...fichiers: string[]): Occupation => ({ m: 'bca', numero, fichiers });
const lien: Lien = { m: 'bca', n: 3, neufs: 202603, avant: 3 };
const resume = (l: ReturnType<typeof construireChapitres>) => l.map((c) => [c.numero, c.titre, c.document.edition]);

describe('même numéro, titres d\'un autre cours : deux chapitres séparés, chacun avec son année', () => {
  it('dans les 7 autres matières', () => {
    for (const m of AUTRES) {
      const l = construireChapitres([{ ...p3, matiere: m }, { ...autre, matiere: m }]);
      expect(resume(l), m).toEqual([[3, 'Membranes fictives', '2025-2026'], [202603, 'Noyau inventé', '2026-2027']]);
      expect(l.map((c) => c.parties.map((p) => p.fichier)), m).toEqual([['p3'], ['c3']]);
      expect(l.map(libelleEdition), m).toEqual(['édition 2025-2026', 'édition 2026-2027']);
      expect(l.map((c) => [c.choix, c.version, c.commun]), m).toEqual([[undefined, undefined, undefined], [undefined, undefined, undefined]]); // pas de choix de version ici
    }
  });
  it('les cartes restent au cours d\'où elles viennent, quel que soit l\'ordre d\'arrivée ; une fiche retirée ou un titre corrigé n\'y change rien', () => {
    expect(resume(construireChapitres([p3, autre], [], [occ(3, 'p3')])).map((x) => x[0])).toEqual([3, 202603]);
    const l = construireChapitres([p3, autre], [], [occ(3, 'c3')]); // cartes faites sur 2026-2027, la fiche 2025-2026 arrive après
    expect(resume(l)).toEqual([[3, 'Noyau inventé', '2026-2027'], [202503, 'Membranes fictives', '2025-2026']]);
    expect(l.map(libelleEdition)).toEqual(['édition 2026-2027', 'édition 2025-2026']);
    expect(l.map((c) => nomDuChapitre(l, 'bca', c.numero))).toEqual(['3. Noyau inventé (2026-2027)', '3. Membranes fictives (2025-2026)']);
    expect(resume(construireChapitres([autre], [], [occ(3, 'p3'), occ(202603, 'c3')]))).toEqual([[202603, 'Noyau inventé', '2026-2027']]);
    // Titre corrigé, maintenant identique : un seul cours (règle du 24/12/2026) ; les cartes gardent leur numéro, elles sont seulement montrées ensemble.
    const reuni = construireCours([p3, suivi('c3', 'courante', 3, 'Membranes fictives')], [], [occ(3, 'p3'), occ(202603, 'c3')]);
    expect([reuni.chapitres.map((c) => c.numero), reuni.liens]).toEqual([[3], [{ ...lien, montre: 3 }]]);
  });
  it('cartes déjà faites sur les deux fiches quand elles étaient mélangées : elles restent ensemble (rien n\'est déplacé), et le site le dit', () => {
    const l = construireChapitres([p3, autre], [], [occ(3, 'p3', 'c3')]);
    expect(l.map((c) => [c.numero, c.jumeau, c.aVerifier])).toEqual([[3, undefined, [expect.stringContaining('des cartes viennent des deux')]]]);
    expect(construireChapitres([p3, suivi('c3', 'courante', 3, 'Membranes fictives')], [], [occ(3, 'p3', 'c3')])[0]!.aVerifier).toEqual([]);
  });
  it('fonds de schéma : chacun avec le cours de son année', () => {
    const fond = (id: string, annee: Annee): FichierSuivi => ({ ...p3, id, nom: `F3 - fond ${id}.pdf`, genre: 'fond', matiere: 'anat-tronc', annee, identification: null });
    const l = construireChapitres([{ ...p3, matiere: 'anat-tronc' }, { ...autre, matiere: 'anat-tronc' }]);
    const fonds = [fond('a', 'precedente'), fond('b', 'courante')];
    expect(fondsDeMatiere(fonds, 'anat-tronc', l).map((g) => [g.chapitre?.numero, g.fonds.map((f) => f.id)])).toEqual([[3, ['a']], [202603, ['b']]]);
    expect(l.map((c) => fondsDuChapitre(fonds, c))).toEqual([1, 1]);
    const seul = construireChapitres([{ ...p3, matiere: 'anat-tronc' }]);
    expect([fondsDeMatiere(fonds, 'anat-tronc', seul).map((g) => g.fonds.length), fondsDuChapitre(fonds, seul[0]!)]).toEqual([[2], 2]); // comme avant
  });
  it('chacun s\'ouvre sur sa page, où l\'autre est nommé', () => {
    const l = construireChapitres([p3, autre]);
    expect(l.map((c) => c.jumeau)).toEqual([{ numero: 202603, titre: 'Noyau inventé', edition: '2026-2027', doute: false }, { numero: 3, titre: 'Membranes fictives', edition: '2025-2026', doute: false }]);
    expect(l.map(ouvertureDirecte)).toEqual([false, false]);
  });
});

describe('titres qui se correspondent : rien ne change', () => {
  it('2026-2027 actualise 2025-2026 partie par partie, même numéro', () => {
    const l = construireChapitres([suivi('p1', 'precedente', 3, 'Membranes fictives', { partie: 'Partie 1' }), suivi('p2', 'precedente', 3, 'Membranes fictives', { partie: 'Partie 2' }), suivi('c1', 'courante', 3, 'LA MEMBRANE FICTIVE', { partie: 'Partie 1' })]);
    expect(l).toHaveLength(1);
    expect(l[0]!.parties.map((p) => [p.n, p.fichier])).toEqual([[1, 'c1'], [2, 'p2']]);
    expect(Object.keys(l[0]!).sort()).toEqual(['aVerifier', 'choix', 'cle', 'document', 'editions', 'incomplete', 'matiere', 'numero', 'parties', 'remplaces', 'titre', 'version']);
    expect(l[0]!.choix).toMatchObject({ principale: '2026-2027', remplace: '2025-2026', choisie: null }); // de quoi revenir à l'ancienne dans les réglages (24/12/2026)
    expect(ouvertureDirecte(construireChapitres([p3])[0]!)).toBe(true);
  });
  it('une seule partie au titre mal lu ne sépare pas un cours déjà reconnu', () => {
    expect(construireChapitres([p3, suivi('c1', 'courante', 3, 'Membranes fictives', { partie: 'Partie 1' }), suivi('c2', 'courante', 3, 'Mbr', { partie: 'Partie 2' })])).toHaveLength(1);
  });
  it('une seule année, ou deux numéros : comme avant', () => {
    expect(resume(construireChapitres([autre]))).toEqual([[3, 'Noyau inventé', '2026-2027']]);
    expect(libelleEdition(construireChapitres([autre])[0]!)).toBeNull();
    expect(resume(construireChapitres([p3, suivi('c4', 'courante', 4, 'Noyau inventé')])).map((x) => x[0])).toEqual([3, 4]);
  });
});

describe('dans le doute : séparés, avec un bouton', () => {
  it('ce qui est un doute', () => {
    for (const [a, b] of [['Membranes fictives', 'Les membranes inventées'], ['Notions 1', 'Notions 2'], ['Comunication fictive', 'Communication'], ['', 'Membranes']] as const) expect(titresProches(a, b), `${a} / ${b}`).toBe(true);
    for (const [a, b] of [['Membranes fictives', 'Noyau inventé'], ['Cycle', 'Enzymes']] as const) expect(titresProches(a, b), `${a} / ${b}`).toBe(false);
    expect(construireChapitres([p3, proche]).map((c) => [c.numero, c.jumeau?.doute])).toEqual([[3, true], [202603, true]]);
  });
  it('« C\'est le même cours » : un seul chapitre, actualisé partie par partie ; annulé : exactement comme avant', () => {
    const avant = construireChapitres([p3, proche]);
    const l = construireChapitres([p3, proche], [], [], [lien]);
    expect(resume(l)).toEqual([[3, 'Les membranes inventées', '2026-2027']]);
    expect(l[0]!.jumeau).toBeUndefined();
    expect(l[0]!.memeCours).toEqual({ numeros: [202603, 3], neufs: 'Les membranes inventées', avant: 'Membranes fictives' });
    expect(ouvertureDirecte(l[0]!)).toBe(false); // sa page : c'est là que je peux annuler
    expect([trouverChapitre(l, 'bca', 202603), trouverChapitre(l, 'bca', 3)]).toEqual([l[0], l[0]]); // une ancienne adresse y mène
    expect(nomDuChapitre(l, 'bca', 202603)).toBe('3. Les membranes inventées');
    expect(construireChapitres([p3, proche], [], [], sansNumeros([lien], 'bca', [3]))).toEqual(avant);
  });
  it('mon choix tient : nouvelle partie, cartes des deux côtés, fiche retirée ; il ne touche que ce chapitre et cette matière', () => {
    expect(construireChapitres([p3, proche, suivi('c3b', 'courante', 3, 'Encore un autre titre', { partie: 'Partie 2' })], [], [occ(3, 'p3'), occ(202603, 'c3')], [lien])).toHaveLength(1);
    expect(resume(construireChapitres([proche], [], [occ(202603, 'c3')], [lien])).map((x) => x[0])).toEqual([3]);
    expect(construireChapitres([p3, autre, suivi('p4', 'precedente', 4, 'Un'), suivi('c4', 'courante', 4, 'Deux')], [], [], [lien])).toHaveLength(3);
    expect(construireChapitres([{ ...p3, matiere: 'biophysique' }, { ...autre, matiere: 'biophysique' }], [], [], [lien])).toHaveLength(2);
  });
  it('génération en cours sur les deux fiches réunies (son numéro occupe alors les deux fichiers) : le chapitre reste marqué comme réuni', () => {
    const l = construireChapitres([p3, proche], [], [occ(3, 'p3', 'c3')], [lien]);
    expect(l.map((c) => [c.numero, c.memeCours?.numeros, c.aVerifier])).toEqual([[3, [202603, 3], []]]);
    expect(trouverChapitre(l, 'bca', 202603)).toBe(l[0]);
  });
  // Règle étendue le 24/12/2026 (demande de l'utilisateur) : « C'est le même cours » vaut aussi en biostatistique.
  it('biostatistique aussi : séparés par défaut, réunis seulement par moi', () => {
    const b = [{ ...p3, matiere: 'biostat' as const }, { ...autre, matiere: 'biostat' as const }];
    const mien = { ...lien, m: 'biostat' as const };
    expect(lireLiens([mien])).toEqual([mien]);
    expect(construireChapitres(b).map((c) => [c.numero, c.jumeau?.numero, c.memeCours])).toEqual([[3, 202603, undefined], [202603, 3, undefined]]);
    expect(construireChapitres(b, [], [], [mien]).map((c) => [c.numero, c.jumeau, c.memeCours?.numeros])).toEqual([[3, undefined, [202603, 3]]]);
    expect(construireChapitres(b, [], [], [lien])).toEqual(construireChapitres(b)); // le lien d'une autre matière n'y fait rien
  });
  it('« Fiches rangées » et les vidéos suivent', () => {
    expect(toutesLesFiches([p3, proche]).map((c) => c.numero)).toEqual([3, 202603]);
    const v = { ...p3, id: 'v', genre: 'video', identification: null, rattache: 202603 } as FichierSuivi;
    expect([...videosDeMatiere([v], 'bca', construireChapitres([p3, proche], [], [], [lien])).parChapitre.keys()]).toEqual([3]);
    expect(chapitresDe(construireChapitres([suivi('p4', 'precedente', 4, 'Quatre'), autre, p3]), 'bca').map((c) => c.numero)).toEqual([3, 202603, 4]);
  });
  it('choix relu sans jamais planter', () => {
    expect(lireLiens(undefined)).toEqual([]);
    expect(lireLiens([lien, null, { ...lien, n: 'x' }, { ...lien, m: 'inconnue' }, { ...lien, neufs: 4, avant: 5 }, { ...lien, neufs: 3 }])).toEqual([lien]);
    expect(lireLiens([{ m: 'bca', n: 5, neufs: 4, avant: 5, montre: 9 }])).toEqual([{ m: 'bca', n: 5, neufs: 4, avant: 5 }]); // deux numéros différents, et rien de calculé n'est gardé
    expect(avecLien([lien, { ...lien, n: 4, neufs: 202604, avant: 4 }], lien)).toHaveLength(2);
  });
});

// Réunis, les deux chapitres gardent chacun leur ligne dans la base : seule la lecture les montre ensemble. Annuler ne demande donc rien d'autre.
describe('cartes et générations : réunies à l\'écran, jamais déplacées dans la base', () => {
  const carte = (id: string, chapitre: number, fichier: string, edition: string): Carte => { const c = carteDe(id, { matiere: 'bca', chapitre }); return { ...c, source: { ...c.source, fichier, md5: `md5-${fichier}`, edition } }; };
  const cp = carte('p', 3, 'p3', '2025-2026'), cc = carte('c', 202603, 'c3', '2026-2027'), ailleurs = carte('x', 4, 'p4', '2025-2026');
  const cartes = new Map([cp, cc, ailleurs].map((c) => [c.id, c]));
  const page = (fichier: string, n: number) => ({ partie: 1, fichier, md5: `md5-${fichier}`, page: n, sig: `${fichier}${n}` });
  const lecturesDe = (f: string) => ({ [`${f}:md5-${f}:2`]: { lignes: null, formules: [] } });
  const bilan = (date: number) => ({ date, pages: 1, cartes: 1, appels: { 1: 1, 2: 0, 3: 0 }, parties: [1] });
  const manquante = (cle: string, fichier: string, edition: string) => ({ cle, texte: cle, etoiles: 1, page: 2, lot: { partie: 1, etape: null, edition, fichier, md5: `md5-${fichier}`, pages: [2] } });
  const gp: Generation = { ...generationVide('bca', 3), faites: [page('p3', 2)], lectures: lecturesDe('p3'), bilans: [bilan(20)], manquantes: [manquante('kp', 'p3', '2025-2026')] };
  const gc: Generation = { ...generationVide('bca', 202603), faites: [page('c3', 2)], lectures: lecturesDe('c3'), bilans: [bilan(10)], manquantes: [manquante('kc', 'c3', '2026-2027')] };
  const generations = new Map([gp, gc].map((g) => [g.id, g]));
  const etat = (liens: Lien[]) => ({ liens, cartes, generations, fichiers: [p3, proche] });

  it('aucun lien : exactement les mêmes objets, rien n\'est recalculé', () => {
    expect(cartesVues([], cartes)).toBe(cartes);
    expect(generationsVues([], generations)).toBe(generations);
    const ops: Op[] = [{ store: 'flashcards', put: cp as unknown as Record<string, unknown> }];
    expect(pourLaBase(ops, etat([]))).toBe(ops);
  });
  it('réunis : toutes les cartes et toutes les pages faites sous le même chapitre', () => {
    const v = cartesVues([lien], cartes);
    expect([...v.values()].map((c) => c.chapitre)).toEqual([3, 3, 4]);
    expect([v.get('p'), v.get('x')]).toEqual([cp, ailleurs]);
    expect(v.get('p')).toBe(cp); // seule la carte de l'autre numéro est montrée autrement
    expect(cartes.get('c')!.chapitre).toBe(202603);
    const g = generationsVues([lien], generations);
    expect([...g.keys()]).toEqual(['bca:3']);
    expect(g.get('bca:3')).toMatchObject({ chapitre: 3, faites: [page('p3', 2), page('c3', 2)], bilans: [bilan(10), bilan(20)], manquantes: [{ cle: 'kp' }, { cle: 'kc' }] });
    expect(Object.keys(g.get('bca:3')!.lectures)).toHaveLength(2);
    expect(generationsVues([lien], new Map([[gc.id, gc]])).get('bca:3')).toMatchObject({ id: 'bca:3', chapitre: 3, faites: [page('c3', 2)] });
  });
  it('une page déjà faite dans l\'un n\'est pas redemandée à Gemini', () => {
    const [c] = construireChapitres([p3, proche], [], [], [lien]);
    const faites = proche.pages!.map((_, i) => page('c3', i + 1));
    const g = generationsVues([lien], new Map([[gc.id, { ...gc, faites }]])).get('bca:3')!;
    expect(lotsAFaire(c!, [p3, proche], g)).toEqual([]);
  });
  it('carte modifiée : elle garde son numéro d\'origine ; carte nouvelle : le numéro de sa fiche', () => {
    const vue = cartesVues([lien], cartes).get('c')!;
    const neuve = (id: string, edition: string, chapitre = 3) => carte(id, chapitre, 'f', edition);
    const ops = pourLaBase([vue, { ...cp, recto: 'x' }, neuve('n1', '2026-2027'), neuve('n2', '2025-2026'), neuve('n3', '2026-2027', 4)].map((c): Op => ({ store: 'flashcards', put: c as unknown as Record<string, unknown> })), etat([lien]));
    expect(ops.map((o) => ('put' in o ? [o.put.id, o.put.chapitre] : null))).toEqual([['c', 202603], ['p', 3], ['n1', 202603], ['n2', 3], ['n3', 4]]);
  });
  it('génération écrite : chaque page, lecture et notion dans la ligne de sa fiche ; rien n\'est perdu ni compté deux fois', () => {
    const vue = generationsVues([lien], generations).get('bca:3')!;
    const ecrite = { ...vue, faites: [...vue.faites, page('c3', 3), page('p3', 3)], lectures: { ...vue.lectures, 'c3:md5-c3:3': { lignes: null, formules: [] } }, manquantes: [vue.manquantes[0]!], bilans: [...vue.bilans, bilan(30)] };
    const ops = pourLaBase([{ store: 'generations', put: ecrite as unknown as Record<string, unknown> }], etat([lien]));
    const lignes = new Map(ops.map((o) => ('put' in o ? [o.put.id as string, o.put as unknown as Generation] : ['', gp])));
    expect(lignes.get('bca:3')).toMatchObject({ chapitre: 3, faites: [page('p3', 2), page('p3', 3)], bilans: [bilan(20), bilan(30)], manquantes: [{ cle: 'kp' }] });
    expect(lignes.get('bca:202603')).toMatchObject({ chapitre: 202603, faites: [page('c3', 2), page('c3', 3)], bilans: [bilan(10)], manquantes: [], travail: null });
    expect([Object.keys(lignes.get('bca:3')!.lectures), Object.keys(lignes.get('bca:202603')!.lectures)]).toEqual([['p3:md5-p3:2'], ['c3:md5-c3:2', 'c3:md5-c3:3']]);
    // Relu ensemble : exactement ce qui a été écrit.
    const relu = generationsVues([lien], lignes).get('bca:3')!;
    expect(new Set(relu.faites.map((x) => x.fichier + x.page))).toEqual(new Set(ecrite.faites.map((x) => x.fichier + x.page)));
    expect(relu.bilans).toEqual([bilan(10), bilan(20), bilan(30)]);
  });
  it('génération écrite sans rien changer à l\'autre ligne : elle n\'est pas réécrite', () => {
    const vue = generationsVues([lien], generations).get('bca:3')!;
    const ops = pourLaBase([{ store: 'generations', put: { ...vue, faites: [...vue.faites, page('p3', 3)] } as unknown as Record<string, unknown> }], etat([lien]));
    expect(ops.map((o) => ('put' in o ? o.put.id : null))).toEqual(['bca:3']);
  });
});
