// Identification des fiches, pages tapées / scannées / images, fichiers cumulatifs (sections 6.3, 6.3 bis, 6.5 bis).
import { describe, expect, it } from 'vitest';
import { couvertureDepuisGemini, identifier, indicesDuNom, lireCouverture } from '../src/domain/fiches';
import { analyserPages, comparerFichiers, gabaritsDeBord, normaliser, numerosImprimes, texteUtile, typerPage } from '../src/domain/pages';
import { couverture, fichier, image, phrase, tapee } from './aides/fiches';

describe('indices tirés du nom du fichier', () => {
  it('nom aux accents décomposés (Unicode NFD, fichier venu d\'un appareil Apple) : même titre qu\'écrit normalement', () => {
    const nfd = 'FC3 - Électricité cardiaque.pdf'.normalize('NFD');
    expect(indicesDuNom(nfd)).toEqual(indicesDuNom('FC3 - Électricité cardiaque.pdf'));
    expect(indicesDuNom(nfd).titre).toBe('Électricité cardiaque');
  });
  it('formats habituels et variantes', () => {
    expect(indicesDuNom('FC actu 2 - Radioactivité 2sur4.pdf')).toMatchObject({ genre: 'fiche', numero: 2, partie: { n: 2, total: 4, fin: false }, titre: 'Radioactivité' });
    expect(indicesDuNom('FC2-Parois-du-thorax-Partie3.pdf')).toMatchObject({ genre: 'fiche', numero: 2, partie: { n: 3, total: null }, titre: 'Parois du thorax' });
    expect(indicesDuNom('FC actu 5 Communication partie 2 Pages 1 a 6.pdf')).toMatchObject({ numero: 5, partie: { n: null }, pages: { debut: 1, fin: 6 }, titre: 'Communication partie 2' });
    expect(indicesDuNom('FC actu 5 Communication partie 2 FIN.pdf')).toMatchObject({ numero: 5, partie: { fin: true } });
    expect(indicesDuNom('F1 Membranes complet.pdf')).toMatchObject({ genre: 'fiche', numero: 1, titre: 'Membranes' });
    expect(indicesDuNom('QE_10_sujet_Balance.pdf').genre).toBe('qcm');
    expect(indicesDuNom('ACC sujet Cytosquelette.pdf').genre).toBe('annale');
    expect(indicesDuNom('EBC1 sujet en ligne.pdf').genre).toBe('ebc');
    expect(indicesDuNom('Fonds de schéma thorax.pdf').genre).toBe('fond');
  });
});

describe('première page', () => {
  it('lit le numéro, le titre, l\'édition, la partie et les plages annoncées', () => {
    const c = lireCouverture(couverture({ numero: 2, titre: 'Chapitre fictif', plages: [[1, 1, 14], [2, 15, 30], [3, 31, 36]] }).lignes);
    expect(c).toMatchObject({ reconnue: true, numero: 2, titre: 'Chapitre fictif', edition: '2026-2027', matiere: 'Matière fictive', partie: { n: 3 } });
    expect(c.plages).toEqual([{ n: 1, debut: 1, fin: 14 }, { n: 2, debut: 15, fin: 30 }, { n: 3, debut: 31, fin: 36 }]);
    expect(lireCouverture(couverture({ numero: 4, titre: 'X', partie: '2sur4' }).lignes).partie).toEqual({ n: 2, total: 4, fin: false });
    expect(lireCouverture(couverture({ numero: 4, titre: 'X', partie: '2/4' }).lignes).partie).toEqual({ n: 2, total: 4, fin: false });
    expect(lireCouverture(couverture({ numero: 4, titre: 'X', partie: 'FIN' }).lignes).partie.fin).toBe(true);
    expect(lireCouverture(['Une page de cours ordinaire', phrase('a')]).reconnue).toBe(false);
  });
  it('le nom est un indice, la première page décide ; un désaccord est un doute, jamais un rangement de travers', () => {
    const c = lireCouverture(couverture({ numero: 2, titre: 'Radioactivité', partie: '2sur4' }).lignes);
    const ok = identifier(indicesDuNom('FC actu 2 - Radioactivité 2sur4.pdf'), c, 'courante');
    expect(ok.doutes).toEqual([]);
    expect(ok.identification).toMatchObject({ numero: 2, edition: '2026-2027', partie: { n: 2, total: 4 } });
    const nomTrompeur = identifier(indicesDuNom('FC actu 3 - Radioactivité 2sur4.pdf'), c, 'courante');
    expect(nomTrompeur.identification?.numero).toBe(2); // la première page décide
    expect(nomTrompeur.doutes.join()).toMatch(/numéro de fiche différent/);
    expect(identifier(indicesDuNom('FC actu 2 - Radioactivité 2sur4.pdf'), c, 'precedente').doutes.join()).toMatch(/édition 2026-2027/);
    const sansCouv = identifier(indicesDuNom('FC actu 2 - Radioactivité 2sur4.pdf'), null, 'courante');
    expect(sansCouv.doutes.join()).toMatch(/première page non reconnue/);
    expect(identifier(indicesDuNom('Document.pdf'), null, null).identification).toBeNull();
  });
  it('réponse de Gemini pour une couverture scannée : vérifiée avant d\'être gardée', () => {
    const bonne = { couverture: true, edition: '2025 - 2026', matiere: 'UE', numero: 3, titre: 'Titre', partie: 2, total: 4, fin: false, plages: [{ partie: 1, debut: 1, fin: 5 }] };
    expect(couvertureDepuisGemini(bonne, 9)).toMatchObject({ reconnue: true, edition: '2025-2026', numero: 3, partie: { n: 2, total: 4 } });
    expect(couvertureDepuisGemini({ ...bonne, plages: [{ partie: 1, debut: 1, fin: 50 }] }, 9)).toBeNull(); // plage hors du fichier
    expect(couvertureDepuisGemini({ ...bonne, numero: 'trois' }, 9)).toBeNull();
    expect(couvertureDepuisGemini('texte libre', 9)).toBeNull();
    expect(couvertureDepuisGemini({ ...bonne, couverture: false }, 9)?.reconnue).toBe(false);
  });
});

describe('pages tapées, scannées, images (section 6.3 bis)', () => {
  it('en-tête et pied de page repérés, numéros imprimés lus (le téléphone et l\'année ne sont pas des numéros)', () => {
    const pages = fichier(1, 8);
    expect(gabaritsDeBord(pages).size).toBeGreaterThanOrEqual(2);
    expect(numerosImprimes(pages)).toEqual([null, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(texteUtile(pages[1]!, gabaritsDeBord(pages))).not.toMatch(/Tél|2026-2027/);
  });
  it('règle de décision', () => {
    expect(typerPage(phrase('a', 80), true, 1)).toBe('tapee'); // filigrane en image pleine page, texte complet : tapée
    expect(typerPage(phrase('a', 18), true, 1)).toBe('scannee'); // couche cachée très incomplète (18 mots) sur une image : scannée
    expect(typerPage('', true, 2)).toBe('image'); // seulement l'en-tête et le pied de page : page image
    expect(typerPage('', false, 1)).toBe('scannee');
    expect(typerPage('', false, 0)).toBe('blanche');
  });
  it('fiche tapée avec un filigrane en image sur CHAQUE page : reconnue comme tapée', () => {
    const pages = [couverture({ numero: 1, titre: 'Fiche' }), ...Array.from({ length: 6 }, (_, i) => tapee(i + 1, `t${i}`, 1))];
    const info = analyserPages(pages);
    expect(info.slice(1).every((p) => p.type === 'tapee')).toBe(true);
  });
  it('normalisation : NFC, ligatures, espaces', () => {
    expect(normaliser('e\u0301  \ufb01n\u00a0\ufb02eur')).toBe('é fin fleur');
  });
});

describe('fichiers cumulatifs (section 6.5 bis)', () => {
  it('partie 1 de 5 pages, partie 2 de 9 pages : seules les 4 dernières sont nouvelles, la couverture ne compte jamais', () => {
    const p1 = analyserPages(fichier(2, 5, '1sur2'));
    const p2 = analyserPages(fichier(2, 9, '2sur2'));
    expect(comparerFichiers(null, p1, true).nouvelles).toEqual([2, 3, 4, 5, 6]);
    const c = comparerFichiers(p1, p2, true);
    expect(c.nouvelles).toEqual([7, 8, 9, 10]);
    expect(c.aVerifier).toBeNull();
  });
  it('en-tête ou numéro de page différents : la page identique reste connue', () => {
    const p1 = analyserPages(fichier(2, 5));
    const autre = fichier(2, 9).map((p) => ({ ...p, lignes: p.lignes.map((l) => l.replace('2026-2027', 'Édition 2026-2027')) }));
    expect(comparerFichiers(p1, analyserPages(autre), true).nouvelles).toEqual([7, 8, 9, 10]);
  });
  it('page connue dont le texte change : modifiée (règles d\'actualisation), pas nouvelle', () => {
    const p1 = analyserPages(fichier(2, 5));
    const f2 = fichier(2, 9);
    f2[2] = tapee(2, 'change');
    const c = comparerFichiers(p1, analyserPages(f2), true);
    expect(c.modifiees).toEqual([3]);
    expect(c.nouvelles).toEqual([7, 8, 9, 10]);
  });
  it('cas rare : fichier qui ne contient que les nouvelles pages', () => {
    const p1 = analyserPages(fichier(2, 5));
    const f2 = [couverture({ numero: 2, titre: 'Chapitre fictif' }), tapee(6, 'n6'), tapee(7, 'n7'), image(8)];
    const c = comparerFichiers(p1, analyserPages(f2), true);
    expect(c.seulementNouvelles).toBe(true);
    expect(c.nouvelles).toEqual([2, 3, 4]);
  });
  it('scan sans texte ni numéros : position seule, et la vérification est demandée', () => {
    const scan = (n: number) => Array.from({ length: n }, () => ({ type: 'scannee' as const, numero: null, empreinte: null, mots: 0 }));
    const c = comparerFichiers(scan(6), scan(10), true);
    expect(c.nouvelles).toEqual([7, 8, 9, 10]);
    expect(c.aVerifier).toMatch(/illisibles/);
  });
});
