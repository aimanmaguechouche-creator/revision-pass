// Chapitres en plusieurs parties (section 6.5 bis), vérification du Drive (section 6.4), tâches du soir.
import { describe, expect, it } from 'vitest';
import { construireChapitres, nombreDeFichiers, sommaire, type FichierSuivi } from '../src/domain/chapitres';
import { identifier, indicesDuNom, lireCouverture } from '../src/domain/fiches';
import { analyserPages } from '../src/domain/pages';
import { comparerListes, tropDeDisparus, type FichierListe } from '../src/domain/verification';
import { apresTache, delaiAvantSoir, soirDe, suiviParDefaut, tachesAFaire } from '../src/domain/soir';
import { couverture, fichier, image, tapee } from './aides/fiches';

function suivi(id: string, nom: string, nbPages: number, o: { partie?: string; annee?: 'courante' | 'precedente'; edition?: string; modifie?: string; plages?: [number, number, number][] } = {}): FichierSuivi {
  const pages = fichier(3, nbPages, o.partie);
  pages[0] = couverture({ numero: 3, titre: 'Chapitre fictif', partie: o.partie, edition: o.edition, plages: o.plages });
  const id1 = identifier(indicesDuNom(nom), lireCouverture(pages[0]!.lignes), o.annee ?? 'courante');
  return { id, drive: id, canCopy: true, nom, chemin: 'Cours', racine: 'R', md5: `md5-${id}`, modifie: o.modifie ?? '2027-01-01T00:00:00Z', taille: 1, genre: 'fiche', matiere: 'bca', annee: o.annee ?? 'courante',
    statut: 'range', raison: null, identification: id1.identification, confirme: false, lecture: 'texte', modele: null, pages: analyserPages(pages), couverture: true,
    disparu: null, archive: null, anciennes: [], ajoute: 0 };
}

describe('chapitre en plusieurs parties', () => {
  it('deux parties successives donnent UN seul document ; la partie 2 ne compte que ses pages nouvelles', () => {
    const ch = construireChapitres([suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 5, { partie: '1sur2' }), suivi('b', 'FC actu 3 - Chap 2sur2.pdf', 9, { partie: '2sur2' })]);
    expect(ch).toHaveLength(1);
    expect(ch[0]!.document).toEqual({ fichier: 'b', edition: '2026-2027', pages: 10 });
    expect(ch[0]!.parties.map((p) => [p.n, p.debut, p.fin, p.nouvelles])).toEqual([[1, 2, 6, 5], [2, 7, 10, 4]]);
    expect(ch[0]!.incomplete).toBe(false);
    expect(sommaire(ch[0]!)).toBe('Partie 1 : p. 2-6 · Partie 2 : p. 7-10');
  });
  it('« incomplète » tant que la dernière partie n\'est pas arrivée ; « FIN » termine', () => {
    expect(construireChapitres([suivi('a', 'FC actu 3 - Chap 2sur4.pdf', 5, { partie: '2sur4' })])[0]!.incomplete).toBe(true);
    expect(construireChapitres([suivi('a', 'FC actu 3 - Chap FIN.pdf', 5, { partie: 'FIN' })])[0]!.incomplete).toBe(false);
    expect(construireChapitres([suivi('a', 'FC actu 3 - Chap.pdf', 5)])[0]!.incomplete).toBeNull();
  });
  it('fichiers arrivés dans le désordre : rangés par partie', () => {
    const ch = construireChapitres([suivi('b', 'FC actu 3 - Chap 2sur2.pdf', 9, { partie: '2sur2' }), suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 5, { partie: '1sur2' })]);
    expect(ch[0]!.parties.map((p) => p.fichier)).toEqual(['a', 'b']);
  });
  it('un seul fichier dont la couverture annonce les plages : chaque partie a sa plage', () => {
    const ch = construireChapitres([suivi('c', 'FC3-Chap-Partie3.pdf', 35, { plages: [[1, 1, 14], [2, 15, 30], [3, 31, 36]] })]);
    expect(ch[0]!.parties.map((p) => [p.n, p.debut, p.fin])).toEqual([[1, 1, 14], [2, 15, 30], [3, 31, 36]]);
  });
  it('deux éditions : la partie de l\'année remplace celle de l\'année précédente, les autres restent affichées', () => {
    const ancien1 = suivi('o1', 'FC actu 3 - Chap 1sur2.pdf', 5, { partie: '1sur2', annee: 'precedente', edition: '2025-2026' });
    const ancien2 = suivi('o2', 'FC actu 3 - Chap 2sur2.pdf', 9, { partie: '2sur2', annee: 'precedente', edition: '2025-2026' });
    const nouveau1 = suivi('n1', 'FC actu 3 - Chap 1sur2.pdf', 5, { partie: '1sur2' });
    const ch = construireChapitres([ancien1, ancien2, nouveau1])[0]!;
    expect(ch.parties.map((p) => [p.n, p.edition, p.fichier])).toEqual([[1, '2026-2027', 'n1'], [2, '2025-2026', 'o2']]);
    expect(ch.editions).toEqual(['2026-2027', '2025-2026']);
  });
  it('nouvelle version de la même partie : la plus récente compte, l\'ancienne est gardée (remplacée), rien n\'est effacé', () => {
    const v1 = suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 5, { partie: '1sur2', modifie: '2027-01-01T00:00:00Z' });
    const v2 = suivi('a2', 'FC actu 3 - Chap 1sur2 (corrigée).pdf', 5, { partie: '1sur2', modifie: '2027-01-05T00:00:00Z' });
    const ch = construireChapitres([v1, v2])[0]!;
    expect(ch.parties[0]!.fichier).toBe('a2');
    expect(ch.remplaces).toEqual(['a']);
  });
  it('section 6.5 bis : « partie 2 Pages 1 a 6 », « … Pages 1 a 15 », « … partie 2 FIN » rejoignent la fiche 5 après sa partie 1', () => {
    const p1 = suivi('p1', 'FC actu 5 Communication partie 1.pdf', 5, { partie: 'Partie 1', modifie: '2027-02-01T00:00:00Z' });
    const a = suivi('a', 'FC actu 5 Communication partie 2 Pages 1 a 6.pdf', 9, { partie: 'Partie 2', modifie: '2027-02-16T00:00:00Z' });
    const b = suivi('b', 'FC actu 5 Communication partie 2 Pages 1 a 15.pdf', 14, { partie: 'Partie 2', modifie: '2027-03-04T00:00:00Z' });
    const c = suivi('c', 'FC actu 5 Communication partie 2 FIN.pdf', 18, { partie: 'Partie 2', modifie: '2027-03-25T00:00:00Z' });
    const ch = construireChapitres([c, a, p1, b]);
    expect(ch).toHaveLength(1);
    expect(ch[0]!.document.fichier).toBe('c');
    expect(ch[0]!.parties.map((p) => [p.n, p.etape, p.fichier, p.debut, p.fin])).toEqual([[1, null, 'p1', 2, 6], [2, 1, 'a', 7, 10], [2, 2, 'b', 11, 15], [2, 3, 'c', 16, 19]]);
    expect(sommaire(ch[0]!)).toBe('Partie 1 : p. 2-6 · Partie 2a : p. 7-10 · Partie 2b : p. 11-15 · Partie 2c : p. 16-19');
    expect(ch[0]!.aVerifier).toEqual([]);
    // « partie 2 FIN » termine la partie 2, pas le chapitre (vrais fichiers : « Cycle cellulaire partie 2 FIN », puis partie 3).
    expect(ch[0]!.incomplete).toBeNull();
  });
  it('« partie 2 FIN » puis une partie 3 : la partie 3 est attendue, rien n\'est « terminé »', () => {
    const p1 = suivi('p1', 'FC actu 3 Chap partie 1.pdf', 5, { partie: 'Partie 1' });
    const fin2 = suivi('f2', 'FC actu 3 Chap partie 2 FIN.pdf', 9, { partie: 'Partie 2' });
    const ch = construireChapitres([p1, { ...fin2, identification: { ...fin2.identification!, partie: { n: 2, total: null, fin: true } } }])[0]!;
    expect(ch.incomplete).toBeNull();
  });
  it('même partie redéposée avec le même contenu : la plus récente remplace l\'autre, sans alerte', () => {
    const v1 = suivi('a', 'FC actu 3 - Chap 2sur4.pdf', 9, { partie: '2sur4', modifie: '2027-01-01T00:00:00Z' });
    const v2 = suivi('b', 'FC actu 3 - Chap 2sur4 (1).pdf', 9, { partie: '2sur4', modifie: '2027-01-02T00:00:00Z' });
    const ch = construireChapitres([suivi('p', 'FC actu 3 - Chap 1sur4.pdf', 5, { partie: '1sur4' }), v1, v2])[0]!;
    expect(ch.aVerifier).toEqual([]);
    expect(ch.parties.map((p) => [p.n, p.fichier])).toEqual([[1, 'p'], [2, 'b']]);
    expect(ch.remplaces).toEqual(['a']);
  });
  it('fichiers séparés (un par partie, numérotés à partir de 1) : chaque partie a ses pages, rien n\'est « déjà vu »', () => {
    const separe = (id: string, partie: string, graine: string, nb: number): FichierSuivi => {
      const f = suivi(id, `FC actu 9 - Chap ${partie}.pdf`, nb, { partie });
      const pages = [couverture({ numero: 3, titre: 'Chapitre fictif', partie }), ...Array.from({ length: nb }, (_, i) => tapee(i + 1, `${graine}${i}`))];
      return { ...f, pages: analyserPages(pages) };
    };
    const ch = construireChapitres([separe('b', '2sur4', 'y', 5), separe('a', '1sur4', 'x', 5)])[0]!;
    expect(sommaire(ch)).toBe('Partie 1 : p. 2-6 · Partie 2 : p. 2-6');
    expect(nombreDeFichiers(ch)).toBe(2);
    expect(ch.aVerifier).toEqual([]);
  });
  it('partie 1 en deux étapes (la seconde courte), puis une partie 2 cumulative : les pages de l\'étape courte restent à la partie 1', () => {
    const a = suivi('a', 'FC actu 3 Chap partie 1 Pages 1 a 12.pdf', 12, { partie: 'Partie 1', modifie: '2027-01-01T00:00:00Z' });
    const b = suivi('b', 'FC actu 3 Chap partie 1 FIN.pdf', 14, { partie: 'Partie 1', modifie: '2027-01-02T00:00:00Z' });
    const c = suivi('c', 'FC actu 3 Chap partie 2.pdf', 18, { partie: 'Partie 2', modifie: '2027-01-03T00:00:00Z' });
    const ch = construireChapitres([c, b, a])[0]!;
    expect(sommaire(ch)).toBe('Partie 1a : p. 2-13 · Partie 1b : p. 14-15 · Partie 2 : p. 16-19');
  });
  it('partie 2 cumulative dont les pages nouvelles sont scannées (sans texte) : elles sont nouvelles, pas « déjà vues »', () => {
    const avec = (id: string, partie: string, pages: ReturnType<typeof tapee>[]): FichierSuivi => {
      const f = suivi(id, `FC actu 03 Chap Partie${partie}.pdf`, pages.length, { partie });
      return { ...f, pages: analyserPages([couverture({ numero: 3, titre: 'Chapitre fictif', partie }), ...pages]) };
    };
    const texte = Array.from({ length: 6 }, (_, i) => tapee(i + 1, `t${i}`));
    const p1 = avec('a', '1sur2', texte);
    const p2 = avec('b', '2sur2', [...texte, image(7), image(8), image(9), image(10)]);
    const ch = construireChapitres([p2, p1])[0]!;
    expect(sommaire(ch)).toBe('Partie 1 : p. 2-7 · Partie 2 : p. 8-11');
    expect(ch.aVerifier).toEqual([]);
    // Une page sans texte AU MILIEU des pages déjà vues reste déjà vue (schéma repris de la partie 1).
    const p1b = avec('a', '1sur2', [...texte.slice(0, 3), image(4), ...texte.slice(3)]);
    const p2b = avec('b', '2sur2', [...texte.slice(0, 3), image(4), ...texte.slice(3), tapee(8, 'n8'), tapee(9, 'n9')]);
    expect(sommaire(construireChapitres([p1b, p2b])[0]!)).toBe('Partie 1 : p. 2-8 · Partie 2 : p. 9-10');
  });
  it('« Partie2sur2 » avec exactement les mêmes pages que « Partie1sur2 » (actualisation, passages bleus) : le numéro le plus haut est gardé, l\'autre remplacé, ni « À vérifier » ni « incomplète »', () => {
    const avec = (id: string, partie: string, modifie: string): FichierSuivi => {
      const f = suivi(id, `FC actu 03 Chap Partie${partie}.pdf`, 6, { partie, modifie });
      return { ...f, pages: analyserPages([couverture({ numero: 3, titre: 'Chapitre fictif', partie }), ...Array.from({ length: 6 }, (_, i) => tapee(i + 1, `t${i}`))]) };
    };
    // Le « 2sur2 » gagne même s'il est plus ancien sur le Drive : c'est le numéro qui décide.
    const ch = construireChapitres([avec('b', '2sur2', '2027-01-01T00:00:00Z'), avec('a', '1sur2', '2027-01-05T00:00:00Z')])[0]!;
    expect(sommaire(ch)).toBe('Partie 1 : p. 2-7');
    expect(ch.parties.map((p) => [p.fichier, p.document])).toEqual([['b', 'b']]);
    expect(ch.remplaces).toEqual(['a']);
    expect(ch.aVerifier).toEqual([]);
    expect(ch.incomplete).toBe(false);
    expect(ch.document.fichier).toBe('b');
  });
  it('un seul fichier : une partie en deux morceaux (« pages 14 à 20 + 24 à 31 ») ; une page seule s\'écrit « p. 10 »', () => {
    const f = suivi('c', 'FC actu 2 - Chap.pdf', 35);
    const ch = construireChapitres([{ ...f, identification: { ...f.identification!, plages: [{ n: 1, debut: 2, fin: 10 }, { n: 2, debut: 11, fin: 12 }, { n: 2, debut: 15, fin: 20 }, { n: 3, debut: 13, fin: 14 }, { n: 4, debut: 21, fin: 21 }] } }])[0]!;
    expect(sommaire(ch)).toBe('Partie 1 : p. 3-11 · Partie 2 : p. 12-13 + 16-21 · Partie 3 : p. 14-15 · Partie 4 : p. 22');
  });
  it('fiche courte en un seul fichier, pages surtout sans texte (biostatistique) : rien à comparer, aucune alerte ; à plusieurs fichiers, l\'alerte reste', () => {
    const court = (id: string, nom: string, partie?: string): FichierSuivi => {
      const f = suivi(id, nom, 4, { partie });
      const pages = [couverture({ numero: 3, titre: 'Chapitre fictif', partie }), tapee(1, `${id}1`), image(2), image(3), image(4)];
      return { ...f, pages: analyserPages(pages) };
    };
    expect(construireChapitres([court('a', 'FC actu 3 - Chap.pdf')])[0]!.aVerifier).toEqual([]);
    const deux = construireChapitres([court('a', 'FC actu 3 - Chap 1sur2.pdf', '1sur2'), court('b', 'FC actu 3 - Chap 2sur2.pdf', '2sur2')])[0]!;
    expect(deux.aVerifier.join()).toMatch(/peu de pages avec du texte/);
  });
  it('seuls les fichiers rangés comptent (à confirmer, signalés : pas encore)', () => {
    expect(construireChapitres([{ ...suivi('a', 'FC actu 3 - Chap.pdf', 5), statut: 'a-confirmer' }])).toEqual([]);
  });
});

const L = (id: string, md5: string | null, o: Partial<FichierListe> = {}): FichierListe => ({ id, nom: `${id}.pdf`, chemin: 'Cours', racine: 'R', mime: 'application/pdf', modifie: '2027-01-01T00:00:00Z', taille: 1, md5, canCopy: true, ...o });
const S = (id: string, md5: string | null, o: Partial<FichierSuivi> = {}): FichierSuivi => ({ ...suivi(id, `${id}.pdf`, 2), md5, nom: `${id}.pdf`, ...o });

describe('vérification du Drive (section 6.4)', () => {
  it('nouveau, modifié (empreinte), déplacé, identique, disparu', () => {
    const e = comparerListes([S('a', 'm1'), S('b', 'm2'), S('c', 'm3'), S('d', 'm4')], [L('a', 'm1'), L('b', 'm2b'), L('c', 'm3', { chemin: 'Ailleurs' }), L('n', 'm9')]);
    expect(e.nouveaux.map((x) => x.id)).toEqual(['n']);
    expect(e.modifies.map((x) => x.id)).toEqual(['b']);
    expect(e.deplaces.map((x) => x.id)).toEqual(['c']);
    expect(e.disparus).toEqual(['d']);
  });
  it('redéposé avec un nouvel identifiant et la même empreinte : rattaché, ni réimporté ni dupliqué', () => {
    const e = comparerListes([S('a', 'm1')], [L('z', 'm1')]);
    expect(e.rattaches).toEqual([{ ancien: 'a', nouveau: L('z', 'm1') }]);
    expect(e.nouveaux).toEqual([]);
    expect(e.disparus).toEqual([]);
  });
  it('sans empreinte (Google Docs) : comparaison par la date de modification', () => {
    expect(comparerListes([S('a', null)], [L('a', null, { modifie: '2027-02-01T00:00:00Z' })]).modifies).toHaveLength(1);
  });
  it('identifiant stable : un fichier rattaché garde son identifiant dans le site, la comparaison suit son identifiant Drive actuel', () => {
    const e = comparerListes([S('a', 'm1', { drive: 'z' })], [L('z', 'm1')]);
    expect(e).toMatchObject({ nouveaux: [], modifies: [], disparus: [], rattaches: [] });
  });
  it('un fichier disparu qui réapparaît est reconnu ; un fichier déjà marqué disparu ne l\'est pas deux fois', () => {
    expect(comparerListes([S('a', 'm1', { disparu: 1 })], [L('a', 'm1')]).reapparus).toEqual(['a']);
    expect(comparerListes([S('a', 'm1', { disparu: 1 })], []).disparus).toEqual([]);
  });
  it('plus de 10 fichiers disparus d\'un coup : alerte, rien n\'est modifié', () => {
    const stockes = Array.from({ length: 11 }, (_, i) => S(`f${i}`, `m${i}`));
    expect(tropDeDisparus(comparerListes(stockes, []))).toBe(true);
    expect(tropDeDisparus(comparerListes(stockes.slice(0, 10), []))).toBe(false);
  });
});

describe('tâches du soir (horloge simulée, heure de Paris)', () => {
  const P = 'Europe/Paris';
  const t = (iso: string) => Date.parse(iso);
  it('après 18 h : le soir même ; avant 18 h : le soir de la veille', () => {
    expect(soirDe(t('2027-01-12T17:30:00Z'), P)).toBe('2027-01-12'); // 18 h 30 à Paris
    expect(soirDe(t('2027-01-12T16:30:00Z'), P)).toBe('2027-01-11'); // 17 h 30 à Paris
    expect(soirDe(t('2027-01-12T07:00:00Z'), P)).toBe('2027-01-11');
  });
  it('un soir n\'est fait que si toutes ses tâches ont réussi ; une erreur passagère le laisse ouvert', () => {
    let s = suiviParDefaut();
    const a = tachesAFaire(s, t('2027-01-12T17:30:00Z'), P);
    expect(a).toEqual({ soir: '2027-01-12', taches: ['drive'] });
    s = apresTache(s, a.soir, 'drive', false);
    expect(tachesAFaire(s, t('2027-01-12T18:00:00Z'), P).taches).toEqual(['drive']);
    s = apresTache(s, a.soir, 'drive', true);
    expect(s.dernierFait).toBe('2027-01-12');
    expect(tachesAFaire(s, t('2027-01-12T22:00:00Z'), P).taches).toEqual([]);
    expect(tachesAFaire(s, t('2027-01-13T08:00:00Z'), P).taches).toEqual([]); // le matin : c'est encore le soir de la veille, déjà fait
    expect(tachesAFaire(s, t('2027-01-13T17:00:00Z'), P).taches).toEqual(['drive']); // 18 h à Paris
  });
  it('rattrapage le matin : n\'empêche jamais les tâches du soir même', () => {
    let s = suiviParDefaut();
    s = apresTache(s, tachesAFaire(s, t('2027-01-13T08:00:00Z'), P).soir, 'drive', true);
    expect(s.dernierFait).toBe('2027-01-12');
    expect(tachesAFaire(s, t('2027-01-13T17:05:00Z'), P)).toEqual({ soir: '2027-01-13', taches: ['drive'] });
  });
  it('délai jusqu\'au prochain 18 h', () => {
    expect(delaiAvantSoir(t('2027-01-12T16:00:00Z'), P)).toBe(3_600_000 + 1_000); // 17 h → 18 h
    expect(delaiAvantSoir(t('2027-01-12T17:30:00Z'), P)).toBe(23.5 * 3_600_000 + 1_000);
  });
});

describe('test iPad du 24/12/2026 : parties annoncées et partie unique', () => {
  const plages = [{ n: 1, debut: 1, fin: 4 }, { n: 2, debut: 5, fin: 8 }];
  const sansTexte = (f: FichierSuivi): FichierSuivi => ({ ...f, pages: f.pages!.map((p) => ({ type: 'scannee', numero: null, empreinte: null, mots: 0 })) });
  const deux = (o: Partial<FichierSuivi> = {}): FichierSuivi => { const f = suivi('b', 'FC actu 3 - Chap 2sur2.pdf', 8, { partie: '2sur2' }); return { ...f, regles: 6, identification: { ...f.identification!, plages }, ...o }; };
  const un = (): FichierSuivi => ({ ...suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 4, { partie: '1sur2' }), regles: 6 });
  const parties = (l: FichierSuivi[]) => construireChapitres(l).flatMap((c) => c.parties.map((p) => [p.n, p.fichier, p.document, p.debut, p.fin]));

  it('le fichier de la partie 2 contient aussi la partie 1 : chaque page une seule fois, avec ou sans le fichier de la partie 1', () => {
    expect(parties([deux()])).toEqual([[1, 'b', 'b', 2, 5], [2, 'b', 'b', 6, 9]]);
    expect(parties([un(), deux()])).toEqual([[1, 'a', 'b', 2, 5], [2, 'b', 'b', 6, 9]]);
    expect(construireChapitres([un(), deux()])[0]).toMatchObject({ incomplete: false, aVerifier: [] });
  });
  it('pages scannées, sans texte à comparer : les pages annoncées décident, rien n\'est compté deux fois', () => {
    const b = sansTexte(deux({ identification: { ...deux().identification!, plages: [{ n: 1, debut: 2, fin: 5 }, { n: 2, debut: 6, fin: 9 }] } }));
    expect(parties([sansTexte(un()), b])).toEqual([[1, 'a', 'b', 2, 5], [2, 'b', 'b', 6, 9]]);
    // Aucun numéro imprimé pour le prouver (ce fichier ne contient peut-être que sa partie) : le site le dit.
    expect(construireChapitres([sansTexte(un()), b])[0]!.aVerifier).toEqual([expect.stringMatching(/première page.*à vérifier/)]);
    const numerotees = { ...b, identification: { ...b.identification!, plages }, pages: b.pages!.map((p, i) => ({ ...p, numero: i || null })) };
    expect(parties([sansTexte(un()), numerotees])).toEqual([[1, 'a', 'b', 2, 5], [2, 'b', 'b', 6, 9]]);
    expect(construireChapitres([sansTexte(un()), numerotees])[0]!.aVerifier).toEqual([]);
    // Rangée avant ces règles : rien ne change.
    expect(construireChapitres([sansTexte(un()), { ...b, regles: 5 }])[0]!.aVerifier).toHaveLength(2);
  });
  it('« C\'est la seule partie (ou la dernière) » : jamais incomplète, toutes les pages du fichier', () => {
    const f = suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 13, { partie: '1sur2' });
    f.identification!.plages = [{ n: 1, debut: 1, fin: 10 }];
    expect(construireChapitres([f])[0]).toMatchObject({ incomplete: true, parties: [{ n: 1, debut: 2, fin: 11 }] });
    expect(construireChapitres([{ ...f, dernierePartie: 1 }])[0]).toMatchObject({ incomplete: false, parties: [{ n: 1, debut: 2, fin: 14 }] });
    // Page annoncée au-delà du fichier : pas d'alerte, toutes les pages.
    const court = { ...f, pages: f.pages!.slice(0, 8) };
    expect(construireChapitres([{ ...court, dernierePartie: 1 }])[0]).toMatchObject({ aVerifier: [], parties: [{ n: 1, debut: 2, fin: 8 }] });
  });
  it('case cochée sur une partie qui n\'est pas la dernière annoncée : aucune page comptée deux fois', () => {
    const f = { ...suivi('a', 'FC actu 3 - Chap 1sur2.pdf', 12, { partie: '1sur2' }), dernierePartie: 1 };
    f.identification!.plages = [{ n: 1, debut: 1, fin: 4 }, { n: 2, debut: 5, fin: 12 }];
    expect(parties([f])).toEqual([[1, 'a', 'a', 2, 5], [2, 'a', 'a', 6, 13]]);
  });
  it('une partie suivante arrive quand même : mon choix ne cache pas la suite', () => {
    const a = { ...suivi('a', 'FC actu 3 - Chap 1sur3.pdf', 5, { partie: '1sur3' }), dernierePartie: 1 };
    const b = suivi('b', 'FC actu 3 - Chap 2sur3.pdf', 9, { partie: '2sur3' });
    expect(construireChapitres([a])[0]!.incomplete).toBe(false);
    expect(construireChapitres([a, b])[0]!.incomplete).toBe(true);
    expect(construireChapitres([a, { ...b, dernierePartie: 2 }])[0]!.incomplete).toBe(false);
  });
});
