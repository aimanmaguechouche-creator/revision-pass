import { describe, expect, it } from 'vitest';
import { construireChapitres, type Chapitre, type FichierSuivi } from '../src/domain/chapitres';
import { aDesFonds, dateCourte, fichiersDuChapitre, fondsDeMatiere, fondsDuChapitre, lienDrive, nomLisible, nomTelechargement, ouvertureDirecte, ouvrirChapitre, pageDePartie, sectionsDeMatiere, videosDeMatiere, zoomPince, zoomSuivant } from '../src/domain/cours';
import { analyserAncre, ancreCours, ancreDe } from '../src/domain/routes';
import { IDS_RUBRIQUES } from '../src/domain/reglages';
import type { IdMatiere } from '../src/domain/matieres';

const suivi = (o: Partial<FichierSuivi> & { id: string }): FichierSuivi => ({
  drive: o.id, canCopy: true, nom: `${o.id}.pdf`, chemin: '', racine: 'R', md5: null, modifie: '2027-01-10T10:00:00Z', taille: null, genre: 'fiche', matiere: 'bca', annee: 'courante',
  statut: 'range', raison: null, identification: null, confirme: false, lecture: 'texte', modele: null, pages: null, couverture: false, disparu: null, archive: null, anciennes: [], ajoute: 0, ...o,
});
// Chapitre fictif : pas besoin de pages, seulement ce que lit l'écran.
const chapitre = (numero: number, titre: string, o: Partial<Chapitre> = {}, matiere: IdMatiere = 'bca'): Chapitre => ({
  cle: `${matiere}:${numero}`, matiere, numero, titre, document: { fichier: `f${numero}`, edition: '2026-2027', pages: 5 },
  parties: [{ n: 1, etape: null, edition: '2026-2027', fichier: `f${numero}`, document: `f${numero}`, debut: 2, fin: 5, nouvelles: 4 }], incomplete: false, editions: ['2026-2027'], remplaces: [], aVerifier: [], ...o,
});

describe('matière : sections et chapitres', () => {
  it('une seule liste, triée par numéro', () => {
    const s = sectionsDeMatiere('bca', [chapitre(3, 'C'), chapitre(1, 'A'), chapitre(2, 'B', {}, 'biostat')]);
    expect(s).toHaveLength(1);
    expect(s[0]!.titre).toBeNull();
    expect(s[0]!.chapitres.map((c) => c.numero)).toEqual([1, 3]);
  });
  it('la reproduction et l\'embryologie sont une seule liste « Reproduction » (décision du 21/12/2026, il n\'y a que 8 matières)', () => {
    const l = [chapitre(1, 'Gamétogenèse', {}, 'reproduction'), chapitre(2, 'Embryologie : la gastrulation', {}, 'reproduction'), chapitre(3, 'Cycle féminin', {}, 'reproduction')];
    const s = sectionsDeMatiere('reproduction', l);
    expect(s).toHaveLength(1);
    expect(s[0]!.titre).toBeNull();
    expect(s[0]!.chapitres.map((c) => c.numero)).toEqual([1, 2, 3]);
  });
  it('un chapitre en un seul document s\'ouvre dans le lecteur, un chapitre en plusieurs parties sur sa page', () => {
    const seul = chapitre(3, 'Seul');
    expect(ouvertureDirecte(seul)).toBe(true);
    expect(ouvrirChapitre(seul)).toMatchObject({ vue: 'lecteur', chapitre: 3, fichier: 'f3', page: 1 });
    const deux = chapitre(4, 'Deux', { parties: [
      { n: 1, etape: null, edition: '2026-2027', fichier: 'a', document: 'b', debut: 2, fin: 6, nouvelles: 5 },
      { n: 2, etape: null, edition: '2026-2027', fichier: 'b', document: 'b', debut: 7, fin: 10, nouvelles: 4 },
    ], document: { fichier: 'b', edition: '2026-2027', pages: 10 } });
    expect(ouvertureDirecte(deux)).toBe(false);
    expect(ouvrirChapitre(deux)).toMatchObject({ vue: 'chapitre', chapitre: 4 });
    expect(pageDePartie(deux, 2)).toMatchObject({ vue: 'lecteur', fichier: 'b', page: 7 }); // « choisir une partie ouvre le lecteur à sa première page »
    expect(pageDePartie(deux, 1)).toMatchObject({ fichier: 'b', page: 2 });
    // fichiers séparés (un par partie) : chaque partie s'ouvre dans son propre fichier
    const separes = chapitre(5, 'Séparés', { parties: [
      { n: 1, etape: null, edition: '2026-2027', fichier: 'a', document: 'a', debut: 2, fin: 5, nouvelles: 4 },
      { n: 2, etape: null, edition: '2026-2027', fichier: 'b', document: 'b', debut: 2, fin: 7, nouvelles: 6 },
    ] });
    expect(pageDePartie(separes, 2)).toMatchObject({ fichier: 'b', page: 2 });
  });
});

describe('vidéos (sections 6.7 et 7.2)', () => {
  const v = (id: string, o: Partial<FichierSuivi> = {}) => suivi({ id, nom: `${id}.mp4`, genre: 'video', statut: 'autre', matiere: 'bca', ...o });
  it('nom lisible : le mien, sinon le nom du fichier sans extension', () => {
    expect(nomLisible(v('a_b-c', { nom: 'VID_0042_x.mp4' }))).toBe('VID 0042 x');
    expect(nomLisible(v('a', { nom: 'VID_0042.mp4', nomAffiche: '  Cours   de   Mme X  ' }))).toBe('Cours de Mme X');
    expect(nomLisible(v('a', { nomAffiche: '   ' }))).toBe('a');
  });
  it('une vidéo rattachée quitte la liste de la matière ; un rattachement vers un chapitre disparu la ramène', () => {
    const chapitres = [chapitre(1, 'A'), chapitre(2, 'B')];
    const fichiers = [v('v1', { rattache: 2, modifie: '2027-01-02T00:00:00Z' }), v('v2'), v('v3', { rattache: 9 }), v('v4', { matiere: 'biostat' }), v('v5', { disparu: 5 }), v('v6', { rattache: 2, modifie: '2027-01-05T00:00:00Z' })];
    const r = videosDeMatiere(fichiers, 'bca', chapitres);
    expect(r.aClasser.map((x) => x.id)).toEqual(['v2', 'v3']); // v4 est d'une autre matière, v5 a disparu du Drive
    expect([...r.parChapitre].map(([n, l]) => [n, l.map((x) => x.id)])).toEqual([[2, ['v6', 'v1']]]); // la plus récente d'abord
  });
  it('lien vers le Drive et date', () => {
    expect(lienDrive('1AbC_d-9')).toBe('https://drive.google.com/file/d/1AbC_d-9/view');
    expect(lienDrive('a/b?c')).toBe('https://drive.google.com/file/d/a%2Fb%3Fc/view');
    expect(dateCourte('2027-01-12T23:30:00Z')).toBe('13/01/2027');
    expect(dateCourte('n\'importe quoi')).toBe('');
  });
});

describe('fonds de schéma (section 7.4)', () => {
  const fond = (id: string, nom: string, o: Partial<FichierSuivi> = {}) => suivi({ id, nom, genre: 'fond', matiere: 'anat-tete', ...o });
  it('rangés par chapitre quand le numéro du nom existe, sinon dans « Autres » ; renommables', () => {
    const chapitres = [chapitre(1, 'Crâne', {}, 'anat-tete'), chapitre(2, 'Nerfs', {}, 'anat-tete')];
    const fichiers = [fond('a', 'F2 - fond de schema nerfs.pdf'), fond('b', 'F1 - fond de schema crane.pdf'), fond('c', 'Fonds de schema divers.pdf'), fond('d', 'F9 - fond de schema.pdf'),
      fond('e', 'F1 - fond de schema crane 2.pdf', { nomAffiche: 'Crâne, vue de face' }), fond('x', 'F1 - disparu.pdf', { disparu: 3 }), fond('y', 'F1 - doublon.pdf', { statut: 'autre' }), fond('z', 'F1 - autre matière.pdf', { matiere: 'anat-tronc' })];
    const g = fondsDeMatiere(fichiers, 'anat-tete', chapitres);
    expect(g.map((x) => [x.chapitre?.numero ?? null, x.fonds.map((f) => f.id)])).toEqual([[1, ['e', 'b']], [2, ['a']], [null, ['d', 'c']]]);
    expect(nomLisible(fichiers[4]!)).toBe('Crâne, vue de face');
    expect(fondsDuChapitre(fichiers, chapitres[0]!)).toBe(2);
    expect(fondsDuChapitre(fichiers, chapitres[1]!)).toBe(1);
  });
  it('seules les trois anatomies ont des fonds de schéma', () => {
    expect(['biomarqueurs', 'biostat', 'biophysique', 'reproduction', 'bca'].some((m) => aDesFonds(m as IdMatiere))).toBe(false);
    expect((['anat-abdomen', 'anat-tronc', 'anat-tete'] as const).every(aDesFonds)).toBe(true);
  });
});

describe('téléchargement et chapitres construits', () => {
  it('nom du fichier à partager', () => {
    expect(nomTelechargement(suivi({ id: 'a', nom: 'FC actu 3.pdf' }))).toBe('FC actu 3.pdf');
    expect(nomTelechargement(suivi({ id: 'a', nom: 'FC actu 3' }))).toBe('FC actu 3.pdf');
  });
  it('construireChapitres ignore les vidéos et les fonds (jamais des chapitres)', () => {
    expect(construireChapitres([suivi({ id: 'v', genre: 'video', statut: 'autre' }), suivi({ id: 'f', genre: 'fond' })])).toEqual([]);
  });
});

describe('ancres de l\'onglet Cours', () => {
  const lire = (a: string) => analyserAncre(a, IDS_RUBRIQUES);
  it('liste des matières, matière, fonds, chapitre, lecteur', () => {
    expect(lire('#/cours')).toEqual({ page: 'cours' });
    expect(lire('#/cours/biostat')).toEqual({ page: 'cours', cours: { vue: 'matiere', matiere: 'biostat', chapitre: null, fichier: null, page: 1 } });
    expect(lire('#/cours/anat-tete/fonds')).toMatchObject({ cours: { vue: 'fonds', matiere: 'anat-tete' } });
    expect(lire('#/cours/biostat/3')).toMatchObject({ cours: { vue: 'chapitre', chapitre: 3 } });
    expect(lire('#/cours/biostat/3/lire/abc123/7')).toMatchObject({ cours: { vue: 'lecteur', chapitre: 3, fichier: 'abc123', page: 7 } });
    expect(lire('#/cours/anat-tete/lire/F%20x/2')).toMatchObject({ cours: { vue: 'lecteur', chapitre: null, fichier: 'F x', page: 2 } });
    expect(lire('#/cours/biostat/3/lire/abc')).toMatchObject({ cours: { vue: 'lecteur', page: 1 } });
  });
  it('matière inconnue, numéro absurde ou lecteur sans fichier : on retombe sur ce qui existe', () => {
    expect(lire('#/cours/zzz')).toEqual({ page: 'cours' });
    expect(lire('#/cours/biostat/abc')).toMatchObject({ cours: { vue: 'matiere' } });
    expect(lire('#/cours/biostat/0')).toMatchObject({ cours: { vue: 'matiere' } });
    expect(lire('#/cours/biostat/lire')).toMatchObject({ cours: { vue: 'matiere' } });
    expect(lire('#/cours/biostat/3/lire/abc/-4')).toMatchObject({ cours: { page: 1 } });
  });
  it('raccourcis des autres onglets : filtrés sur un chapitre', () => {
    expect(lire('#/flashcards/biostat/3')).toEqual({ page: 'flashcards', filtre: { matiere: 'biostat', chapitre: 3 } });
    expect(lire('#/qcm/zzz/3')).toEqual({ page: 'qcm' });
    expect(lire('#/carnet/bca/x')).toEqual({ page: 'carnet' });
  });
  it('l\'ancre se reconstruit à l\'identique', () => {
    for (const a of ['#/cours', '#/cours/biostat', '#/cours/anat-tete/fonds', '#/cours/biostat/3', '#/cours/biostat/3/lire/abc123/7', '#/cours/anat-tete/lire/F%20x/2', '#/cours/bca/3/lire/abc', '#/flashcards/biostat/3', '#/annales', '#/qcm/bca/12']) {
      if (a === '#/annales') continue;
      expect(ancreDe(lire(a)), a).toBe(a);
    }
    expect(ancreCours({ vue: 'lecteur', matiere: 'bca', chapitre: null, fichier: 'a/b', page: 1 })).toBe('#/cours/bca/lire/a%2Fb');
  });
});

describe('fichiers d\'origine : ordre des parties', () => {
  const part = (id: string, n: number | null, nbPages: number, fin = false, modifie = '2027-01-10T10:00:00Z') =>
    suivi({ id, modifie, identification: { partie: { n, total: 4, fin } } as unknown as FichierSuivi['identification'], pages: Array.from({ length: nbPages }, () => ({})) as unknown as FichierSuivi['pages'] });
  it('parties 1, 2, 3 (étapes a puis b), 4, quel que soit l\'ordre du Drive', () => {
    const fichiers = [part('p4', 4, 6, true), part('p3b', 3, 12, true), part('p1', 1, 5), part('p3a', 3, 8), part('p2', 2, 7)];
    const c = chapitre(7, 'X', { document: { fichier: 'p1', edition: '2026-2027', pages: 5 }, parties: fichiers.map((f, i) => ({ n: i + 1, etape: null, edition: '2026-2027', fichier: f.id, document: f.id, debut: 2, fin: 5, nouvelles: 4 })) });
    expect(fichiersDuChapitre(c, fichiers).map((f) => f.id)).toEqual(['p1', 'p2', 'p3a', 'p3b', 'p4']);
  });
});

describe('zoom du lecteur', () => {
  it('le pincement donne un zoom continu borné entre 0,5 et 3', () => {
    expect(zoomPince(1, 1.37)).toBe(1.37);
    expect(zoomPince(2, 5)).toBe(3);
    expect(zoomPince(1, 0.1)).toBe(0.5);
    expect(zoomPince(1.3, Number.NaN)).toBe(1.3);
  });
  it('les boutons passent au cran suivant ou précédent, même après un pincement', () => {
    expect(zoomSuivant(1.37, 1)).toBe(1.5);
    expect(zoomSuivant(1.37, -1)).toBe(1.25);
    expect(zoomSuivant(1, 1)).toBe(1.25);
    expect(zoomSuivant(3, 1)).toBe(3);
    expect(zoomSuivant(0.5, -1)).toBe(0.5);
  });
});
