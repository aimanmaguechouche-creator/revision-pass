// Identification des fiches, pages tapées / scannées / images, fichiers cumulatifs (sections 6.3, 6.3 bis, 6.5 bis).
import { describe, expect, it } from 'vitest';
import { couvertureDepuisGemini, identifier, indicesDuNom, lireCouverture, titreCourt, titresEquivalents } from '../src/domain/fiches';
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
    // Décision du 20/12/2026 (section 6.5 bis) : « partie 2 » est le numéro de partie, plus un morceau du titre.
    expect(indicesDuNom('FC actu 5 Communication partie 2 Pages 1 a 6.pdf')).toMatchObject({ numero: 5, partie: { n: 2 }, pages: { debut: 1, fin: 6 }, titre: 'Communication' });
    expect(indicesDuNom('FC actu 5 Communication partie 2 FIN.pdf')).toMatchObject({ numero: 5, partie: { fin: true } });
    expect(indicesDuNom('F1 Membranes complet.pdf')).toMatchObject({ genre: 'fiche', numero: 1, titre: 'Membranes' });
    expect(indicesDuNom('QE_40_sujet_Theme.pdf').genre).toBe('qcm');
    expect(indicesDuNom('ACC sujet Cytosquelette.pdf').genre).toBe('annale');
    expect(indicesDuNom('EBC91 sujet version fictive.pdf').genre).toBe('ebc');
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
    // Décision du 20/12/2026 : le numéro du nom n'est qu'un indice (numéro d'actu en biophysique) ; pas de doute pour lui seul.
    expect(nomTrompeur.doutes).toEqual([]);
    expect(identifier(indicesDuNom('FC actu 2 - Radioactivité 3sur4.pdf'), c, 'courante').doutes.join()).toMatch(/partie différente/);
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

// Retours de l'iPad du 20/12 (sections 6.3 et 6.5 bis) : noms de fichiers réels, couvertures au format SupMédical.
const couv = (...lignes: string[]) => lireCouverture(['2025-2026', 'SupMédical Lille - Tél : 03 20 00 00 00', ...lignes]);
describe('première page : titre, partie et plage lus correctement', () => {
  it('exposant « ère » / « ème » sur sa propre ligne : jamais pris pour le titre, la partie est lue', () => {
    const c = couv('Biologie cellulaire approfondie', 'Fiche de cours n°2', 'ère', '1 partie', 'Le cytosquelette');
    expect(c).toMatchObject({ numero: 2, titre: 'Le cytosquelette', partie: { n: 1 } });
    const d = couv('Biologie cellulaire approfondie', 'Fiche de cours n°2', 'ème ème', '2 partie sur 4', 'Le cytosquelette');
    expect(d).toMatchObject({ titre: 'Le cytosquelette', partie: { n: 2 } });
  });
  it('« Pages 1 à 6 », « partie 2/6 » sur la ligne de la fiche ou à part : jamais pris pour le titre', () => {
    expect(couv('Biologie cellulaire approfondie', 'Fiche de cours n°5 – Pages 1 à 6', 'Communication cellulaire')).toMatchObject({ numero: 5, titre: 'Communication cellulaire' });
    expect(couv('Biophysique', 'Fiche de cours n°3 : partie 2/6', 'Radioactivité')).toMatchObject({ numero: 3, titre: 'Radioactivité', partie: { n: 2, total: 6 } });
    expect(couv('Biophysique', 'Fiche de cours n°3', 'Partie 2/6', 'Radioactivité')).toMatchObject({ titre: 'Radioactivité', partie: { n: 2, total: 6 } });
  });
  it('titre en deux lignes (« Tests Statistiques : » puis la suite) : réunies, sans deux-points final', () => {
    expect(couv('Biostatistiques', 'Fiche de cours n°6', 'Tests Statistiques :', 'Comparaison de moyennes').titre).toBe('Tests Statistiques : Comparaison de moyennes');
    expect(couv('Biologie de la reproduction', 'Fiche de cours n°1', 'Gamétogenèse :').titre).toBe('Gamétogenèse');
  });
});

describe('titres : comparaison souple', () => {
  it('ignore casse, accents, mots collés, (F), (1), 2sur4, Pages 1 a 6, FIN, partie N, sigles', () => {
    expect(titresEquivalents('AnalyseDescriptive', 'Analyse descriptive')).toBe(true);
    expect(titresEquivalents('EstimationsIC', 'Estimation – Intervalles de confiance')).toBe(true);
    expect(titresEquivalents('Radioactivite 2sur4 (F)', 'Radioactivité')).toBe(true);
    expect(titresEquivalents('Radioactivite 1sur4 (F)(1)', 'Radioactivité')).toBe(true);
    expect(titresEquivalents('Communication partie 2 Pages 1 a 6', 'Communication cellulaire')).toBe(true);
    expect(titresEquivalents('transports membranaires pages 1 a 7 FIN', 'Transports membranaires')).toBe(true);
    expect(titresEquivalents('RMN', 'Résonance magnétique nucléaire')).toBe(true);
    expect(titresEquivalents('Radioactivite', 'Communication cellulaire')).toBe(false);
  });
});

describe('le nom du fichier : partie et plage (section 6.5 bis)', () => {
  it('« FC actu 5 Communication partie 2 Pages 1 a 6 », « … Pages 1 a 15 », « … partie 2 FIN » : partie 2, fiche 5', () => {
    expect(indicesDuNom('FC actu 5 Communication partie 2 Pages 1 a 6.pdf')).toMatchObject({ numero: 5, partie: { n: 2, fin: false }, pages: { debut: 1, fin: 6 } });
    expect(indicesDuNom('FC actu 5 Communication partie 2 Pages 1 a 15.pdf')).toMatchObject({ numero: 5, partie: { n: 2 }, pages: { debut: 1, fin: 15 } });
    expect(indicesDuNom('FC actu 5 Communication partie 2 FIN.pdf')).toMatchObject({ numero: 5, partie: { n: 2, fin: true } });
    expect(indicesDuNom('FC actu 5 Communication partie 2 FIN.pdf').titre).toBe('Communication');
  });
});

describe('la première page fait foi (6.3) : rangé sans me demander, sauf vrai conflit', () => {
  const sup = (...l: string[]) => couv(...l);
  it('biophysique, biostatistique : « FC actu N » est le numéro de l\'actu, pas celui de la fiche', () => {
    const r = identifier(indicesDuNom('FC actu 17 - RMN.pdf'), sup('Biophysique', 'Fiche de cours n°5', 'Résonance magnétique nucléaire'), 'precedente');
    expect(r).toMatchObject({ doutes: [], identification: { numero: 5, titre: 'Résonance magnétique nucléaire' } });
  });
  it('titre du nom écrit autrement : aucun doute', () => {
    for (const [nom, titre] of [['FC actu 2 - AnalyseDescriptive.pdf', 'Analyse descriptive'], ['FC actu 4 - EstimationsIC.pdf', 'Estimation – Intervalles de confiance'], ['FC actu 2 - Radioactivite 2sur4 (F).pdf', 'Radioactivité']] as const) {
      const r = identifier(indicesDuNom(nom), sup('Biophysique', 'Fiche de cours n°2', titre, ...(nom.includes('2sur4') ? ['2/4'] : [])), 'precedente');
      expect(r.doutes, nom).toEqual([]);
    }
  });
  it('titre du nom présent sur la première page, même hors du titre lu (« Optique et Basses fréquences / Les spectrométries optiques ») : aucun doute', () => {
    const nom = indicesDuNom('FC actu 19 - Spectrometries optiques 2sur2 (F).pdf');
    const surDeuxLignes = ['Biophysique', 'Fiche de cours n°6', 'Optique et Basses fréquences', 'Les spectrométries optiques', '2/2'];
    expect(identifier(nom, couv(...surDeuxLignes), 'precedente').doutes).toEqual([]);
    expect(identifier(nom, sup('Biophysique', 'Fiche de cours n°6', 'Optique et Basses fréquences : Les spectrométries optiques', '2/2'), 'precedente').doutes).toEqual([]);
  });
  it('décision du 21/12/2026 : le numéro ET le titre du nom ne sont que des indices ; seule la première page décide', () => {
    // Noms anarchiques (deux chapitres différents nommés « FC actu 3 ») ; première page lue autrement que le nom.
    const r = identifier(indicesDuNom('FC actu 3 - Génétique.pdf'), sup('Biologie cellulaire approfondie', 'Fiche de cours n°7', 'Communication cellulaire'), 'precedente');
    expect(r).toMatchObject({ doutes: [], identification: { numero: 7, titre: 'Communication cellulaire' } });
    const surUneLigne = ['Biophysique', 'Fiche de cours n°6 partie 2/2', 'Optique et Basses fréquences :', 'Autre intitulé – Partie 2/2'];
    expect(identifier(indicesDuNom('FC actu 19 - Spectrometries optiques 2sur2 (F).pdf'), couv(...surUneLigne), 'precedente')).toMatchObject({ doutes: [], identification: { numero: 6, partie: { n: 2, total: 2 } } });
  });
  it('vrai conflit gardé : le nom dit partie 3, la première page dit partie 2/6', () => {
    const r = identifier(indicesDuNom('FC actu 15 Radioactivite 3sur6.pdf'), sup('Biophysique', 'Fiche de cours n°3', 'Radioactivité', 'partie 2/6'), 'precedente');
    expect(r.doutes.join()).toMatch(/partie différente/);
  });
  it('vrai conflit gardé : la première page donne une autre matière que le dossier', () => {
    const r = identifier(indicesDuNom('FC actu 2 - Radioactivite.pdf'), sup('Biostatistiques', 'Fiche de cours n°2', 'Analyse descriptive'), 'precedente', 'biophysique');
    expect(r.doutes.join()).toMatch(/matière/);
    expect(identifier(indicesDuNom('FC actu 2 - Radioactivite.pdf'), sup('Biophysique', 'Fiche de cours n°2', 'Radioactivité'), 'precedente', 'biophysique').doutes).toEqual([]);
  });
});

describe('première page en plusieurs lignes (vrais fichiers de biologie cellulaire et de biomarqueurs, texte fictif)', () => {
  it('titre sur deux lignes, puis « Partie-2 : sous-titre » : titre complet et partie 2', () => {
    const c = lireCouverture(['2025-2026', 'Matière fictive', 'ACTUALISATION', 'Pages 1 à 14', 'Fiche de cours n°2', 'Titre fictif des choses et', 'des machins :', 'Partie-2 : Sous-titre fictif dans', 'la suite', 'Notion tombée 1 fois au concours']);
    expect(c).toMatchObject({ numero: 2, titre: 'Titre fictif des choses et des machins', partie: { n: 2 } });
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°2', 'Titre fictif', 'PARTIE – 1 : Sous-titre']).partie.n).toBe(1);
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°3', 'Titre fictif :', 'Partie- 2 : Sous-titre', 'Pages 1 à 3']).titre).toBe('Titre fictif');
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°2 partie 2/5', 'Domaine fictif :', 'Sujet Fictif – Partie 2/5', 'Les choses']).titre).toBe('Domaine fictif : Sujet Fictif');
  });
  it('« Partie 2 (pages 14 à 20 + 24 à 31) » : une partie en deux morceaux ; le titre vient après les plages', () => {
    const c = lireCouverture(['2025-2026', 'Matière fictive', 'Fiche de cours n°2', 'Partie 1 (pages 1 à 13)', 'Partie 2 (pages 14 à 20 + 24 à 31)', 'Titre fictif', 'sur deux lignes', 'Notion tombée 1 fois au concours']);
    expect(c.plages).toEqual([{ n: 1, debut: 1, fin: 13 }, { n: 2, debut: 14, fin: 20 }, { n: 2, debut: 24, fin: 31 }]);
    expect(c.titre).toBe('Titre fictif sur deux lignes');
  });
  it('biostatistique : la légende de la première page (« Tombé une fois… », carrés vides) n\'entre jamais dans le titre', () => {
    const base = ['2025-2026', 'Matière fictive', 'Fiche de cours n°3', 'Titre fictif des tests', 'et des choses'];
    const attendu = { numero: 3, titre: 'Titre fictif des tests et des choses' };
    expect(lireCouverture([...base, '□ Tombé une fois au concours', '□ Tombé deux fois au concours'])).toMatchObject(attendu);
    expect(lireCouverture([...base, 'Tombé une fois au concours \u25A1', '\uF0A8 Tombé deux fois au concours'])).toMatchObject(attendu);
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°3', 'Titre fictif des tests', '\u25A1 Tombé une fois au concours \u25A1 Tombé deux fois au concours', 'Partie 1'])).toMatchObject({ titre: 'Titre fictif des tests' });
    // la légende sur la ligne du titre : le titre reste
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°3', 'Titre fictif des tests \u25A1 Tombé une fois au concours \u25A1 Tombé deux fois au concours']).titre).toBe('Titre fictif des tests');
    // légende avant le titre
    expect(lireCouverture(['2025-2026', 'Fiche de cours n°3', '\u25A1 Tombé une fois au concours', 'Titre fictif des tests']).titre).toBe('Titre fictif des tests');
  });
  it('la reconnaissance ne change pas (numéro, partie, plages) et un titre de Gemini est nettoyé de même', () => {
    const c = lireCouverture(['2025-2026', 'Fiche de cours n°3', 'Partie 1 (pages 1 à 5)', 'Titre fictif', '□ Tombé une fois au concours']);
    expect(c).toMatchObject({ reconnue: true, numero: 3, titre: 'Titre fictif', plages: [{ n: 1, debut: 1, fin: 5 }] });
    expect(couvertureDepuisGemini({ couverture: true, fin: false, plages: [], numero: 3, partie: null, total: null, titre: 'Titre fictif □ Tombé deux fois au concours', matiere: null, edition: '2025-2026' }, 10)?.titre).toBe('Titre fictif');
  });
});

describe('test iPad du 24/12/2026 : noms « FC actualisée - N°… » et parties annoncées sans plage complète', () => {
  const L1 = 'Partie 1 : jusqu\'à la page 4 incluse';
  const L2 = 'Partie 2 : de la page 5 jusqu\'à la fin';
  const page1 = (...l: string[]) => ['2024-2025', 'Matière fictive', 'Fiche de cours n°3', 'Chapitre fictif', ...l, 'Prépa Fictive - Tél : 03 20 00 00 07'];
  const pages = (nb: number) => analyserPages(fichier(3, nb));
  const nom2 = indicesDuNom('FC actualisée - N°3 - Partie 2 sur 2 - Chapitre Titre fictif.pdf');

  it('noms : numéro, partie et titre, sans « actualisée », « N° » ni « Chapitre »', () => {
    expect(indicesDuNom('FC actualisée - N°12 - Chapitre Titre.pdf')).toEqual({ genre: 'fiche', numero: 12, partie: { n: null, total: null, fin: false }, titre: 'Titre', pages: null });
    expect(indicesDuNom('FC actualisée - N°3 - Partie 1 - Chapitre Titre.pdf')).toEqual({ genre: 'fiche', numero: 3, partie: { n: 1, total: null, fin: false }, titre: 'Titre', pages: null });
    expect(nom2).toEqual({ genre: 'fiche', numero: 3, partie: { n: 2, total: 2, fin: false }, titre: 'Titre fictif', pages: null });
    for (const v of ['FC actualisée - N°12 - Chapitre Titre.pdf'.normalize('NFD'), 'FC Actualisee - n° 12 - chapitre Titre.pdf', 'FC actualisée – Nº12 – Chapitre : Titre.pdf', 'FC_actualisée_-_N°12_-_Chapitre_Titre.pdf'])
      expect(indicesDuNom(v), v).toMatchObject({ numero: 12, titre: 'Titre' });
  });
  it('noms : les formats d\'avant ne changent pas', () => {
    expect(indicesDuNom('FC actu 2 - Titre fictif 2sur4.pdf')).toMatchObject({ numero: 2, partie: { n: 2, total: 4 }, titre: 'Titre fictif' });
    expect(indicesDuNom('FC actu Titre sans numéro.pdf')).toMatchObject({ numero: null, titre: 'Titre sans numéro' });
    expect(indicesDuNom('Fiche de cours n°7 - Titre.pdf')).toMatchObject({ numero: 7, titre: 'Titre' });
  });
  it('le texte de la première page : les deux formulations, dans les deux ordres, sur une ligne ou coupées', () => {
    for (const l of [[L1, L2], [L2, L1], [`${L1} ${L2}`], [`${L1} ; ${L2}`], ['Partie 1 : jusqu’à la page 4', 'incluse', 'Partie 2 : de la page 5 jusqu’à la', 'fin'], ['PARTIE - 1 (jusqu\'à la page 4 incluse)', 'PARTIE - 2 (de la page 5 à la fin)']]) {
      const c = lireCouverture(page1(...l));
      expect(c, l.join('|')).toMatchObject({ reconnue: true, numero: 3, titre: 'Chapitre fictif', partie: { n: 2, total: null, fin: false } });
      expect([...c.plages].sort((a, b) => a.n - b.n), l.join('|')).toEqual([{ n: 1, debut: null, fin: 4 }, { n: 2, debut: 5, fin: null }]);
    }
  });
  it('une marque à part (« Partie 1/2 ») dit la partie du fichier, pas la liste', () => {
    expect(lireCouverture(page1('Partie 1/2', L1, L2)).partie).toEqual({ n: 1, total: 2, fin: false });
  });
  it('le titre après la liste des parties est bien lu', () => {
    expect(lireCouverture(['2024-2025', 'Fiche de cours n°3', 'Partie 1 : jusqu\'à la page 4', 'incluse', L2, 'Chapitre fictif']).titre).toBe('Chapitre fictif');
  });
  it('le nom dit « Partie 2 sur 2 », la première page liste les deux : partie 2 sur 2, sans doute, avec les pages de chacune', () => {
    const id = identifier(nom2, lireCouverture(page1(L1, L2)), 'ancienne', 'biostat', pages(8));
    expect(id.doutes).toEqual([]);
    // Page de garde non numérotée : la page 1 imprimée est la première après elle.
    expect(id.identification).toEqual({ numero: 3, titre: 'Chapitre fictif', edition: '2024-2025', partie: { n: 2, total: 2, fin: false }, plages: [{ n: 1, debut: 1, fin: 4 }, { n: 2, debut: 5, fin: 8 }] });
  });
  it('plages habituelles : la partie du nom est dans la liste, aucun désaccord ; absente de la liste, le doute reste', () => {
    const c = lireCouverture(couverture({ numero: 3, titre: 'Chapitre fictif', plages: [[1, 1, 4], [2, 5, 8]] }).lignes);
    expect(identifier(indicesDuNom('FC actu 3 - Chap partie 1.pdf'), c, 'courante')).toMatchObject({ doutes: [], identification: { partie: { n: 1 } } });
    expect(identifier(indicesDuNom('FC actu 3 - Chap partie 3.pdf'), c, 'courante').doutes).toHaveLength(1);
  });
  it('le fichier ne contient que sa partie (pages imprimées 5 à 8) : celles de la partie 1 ne sont pas inventées', () => {
    const seules = analyserPages([couverture({ numero: 3, titre: 'Chapitre fictif' }), ...[5, 6, 7, 8].map((n) => tapee(n))]);
    expect(identifier(nom2, lireCouverture(page1(L1, L2)), 'ancienne', null, seules).identification!.plages).toEqual([{ n: 2, debut: 5, fin: 8 }]);
  });
  it('une seule partie annoncée (« jusqu\'à la page 10 incluse ») : aucune plage, toutes les pages du fichier sont à elle', () => {
    const c = lireCouverture(page1('Partie 1 : jusqu\'à la page 10 incluse'));
    expect(c).toMatchObject({ partie: { n: 1, fin: false }, plages: [] });
    expect(lireCouverture(page1(L2))).toMatchObject({ partie: { n: 2, fin: false }, plages: [] });
  });

  const brute = { couverture: true, edition: '2024-2025', matiere: null, numero: 3, titre: 'Chapitre fictif', partie: null as number | null, total: null, fin: false, plages: [] as unknown[] };
  it('réponse de Gemini : début ou fin absents acceptés (la réponse entière était refusée)', () => {
    const plages = [{ partie: 1, debut: null, fin: 4 }, { partie: 2, debut: 5, fin: null }];
    for (const partie of [null, 1, 2]) {
      const c = couvertureDepuisGemini({ ...brute, partie, plages }, 9)!;
      expect(c).toMatchObject({ reconnue: true, plages: [{ n: 1, debut: null, fin: 4 }, { n: 2, debut: 5, fin: null }] });
      expect(identifier(nom2, c, 'ancienne', null, pages(8))).toMatchObject({ doutes: [], identification: { partie: { n: 2, total: 2 }, plages: [{ n: 1, debut: 1, fin: 4 }, { n: 2, debut: 5, fin: 8 }] } });
    }
    expect(couvertureDepuisGemini({ ...brute, partie: 1, plages: [{ partie: 1, fin: 4 }, { partie: 2, debut: 5 }] }, 9)?.plages).toHaveLength(2);
  });
  it('réponse de Gemini, une seule partie : toutes les pages, même si la page annoncée dépasse le fichier ou s\'arrête avant', () => {
    for (const nb of [8, 14]) expect(couvertureDepuisGemini({ ...brute, partie: 1, plages: [{ partie: 1, debut: null, fin: 10 }] }, nb), `${nb} pages`).toMatchObject({ reconnue: true, partie: { n: 1 }, plages: [] });
    expect(couvertureDepuisGemini({ ...brute, partie: 1, plages: [{ partie: 1, debut: 1, fin: 10 }] }, 14)).toMatchObject({ plages: [] });
    expect(couvertureDepuisGemini({ ...brute, partie: 3, plages: [{ partie: 3, debut: 9, fin: 14 }] }, 14)).toMatchObject({ plages: [{ n: 3, debut: 9, fin: 14 }] });
  });
  it('réponse de Gemini : la partie est lue dans la seule plage annoncée, même quand cette plage ne sert pas', () => {
    for (const p of [{ partie: 2, debut: 1, fin: 14 }, { partie: 2, debut: null, fin: 14 }, { partie: 2, debut: 5, fin: null }]) expect(couvertureDepuisGemini({ ...brute, plages: [p] }, 14), JSON.stringify(p)).toMatchObject({ partie: { n: 2 }, plages: [] });
  });
  it('réponse de Gemini : une valeur absurde reste refusée', () => {
    for (const p of [{ partie: 1, debut: 'un', fin: 4 }, { partie: 1, debut: 0, fin: 4 }, { partie: null, debut: null, fin: 4 }, { partie: 1, debut: 6, fin: 4 }, null]) expect(couvertureDepuisGemini({ ...brute, plages: [p, { partie: 2, debut: 5, fin: 9 }] }, 9), JSON.stringify(p)).toBeNull();
  });
});

describe('un numéro entre « FC » et « actu » (31/12/2026)', () => {
  it('numéro, titre et partie lus comme pour « FC actu 4 »', () => {
    for (const nom of ['FC 4 actu - Chapitre fictif 1sur2.pdf', 'FC4 actu Chapitre fictif 1sur2.pdf', 'FC-4 actu Chapitre fictif 1sur2.pdf', 'FC 4 - actu Chapitre fictif 1sur2.pdf', 'FC 4 actualisée - Chapitre fictif 1sur2.pdf']) {
      expect(indicesDuNom(nom), nom).toMatchObject({ genre: 'fiche', numero: 4, titre: 'Chapitre fictif', partie: { n: 1, total: 2 } });
    }
  });
});

describe('titre court, à l\'écran des QCM', () => {
  const M = 'Anatomie spécialisée Abdomen, petit bassin et organes génitaux';
  it('sans le nom du module, quelle que soit sa ponctuation ; le module tout seul et les autres titres ne changent pas', () => {
    for (const t of [`${M} Organe inventé`, `${M} : Organe inventé`, `${M} – Organe inventé`, 'ANATOMIE SPECIALISEE : abdomen petit-bassin et organes genitaux\nOrgane inventé', `${M}, Organe inventé`.normalize('NFD')]) expect(titreCourt(t)).toBe('Organe inventé');
    expect([titreCourt(`J3 · ${M} Organe inventé, partie 1 sur 2`), titreCourt(M), titreCourt(`J3 · ${M}`), titreCourt('Abdomen inventé')]).toEqual(['J3 · Organe inventé, partie 1 sur 2', M, `J3 · ${M}`, 'Abdomen inventé']);
  });
});
