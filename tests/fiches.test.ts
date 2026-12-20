// Identification des fiches, pages tapées / scannées / images, fichiers cumulatifs (sections 6.3, 6.3 bis, 6.5 bis).
import { describe, expect, it } from 'vitest';
import { couvertureDepuisGemini, identifier, indicesDuNom, lireCouverture, titresEquivalents } from '../src/domain/fiches';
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
