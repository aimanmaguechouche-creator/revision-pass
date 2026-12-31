// « Fiches par matière » : combien de fiches rangées, et pourquoi chaque PDF d'un dossier « Cours » ne l'est pas (noms inventés).
import { describe, expect, it } from 'vitest';
import { bilanCours } from '../src/domain/bilanCours';
import type { FichierSuivi } from '../src/domain/chapitres';
import { classer, reglagesMatieresParDefaut } from '../src/domain/rangement';
import { fiche } from './aides/suivis';

const RACINE = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2';
const CAPEC = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Cappec 25-26 / S2';
const R = reglagesMatieresParDefaut();
const COURS = 'Biologie de la reproduction / Cours';
let n = 0;
const dehors = (nom: string, chemin: string, o: Partial<FichierSuivi> = {}, r = R): FichierSuivi => {
  const racine = o.racine ?? 'R', c = classer({ nom, chemin, mime: 'application/pdf' }, racine === 'C' ? CAPEC : RACINE, r);
  return { ...fiche(`d${n++}`, 'precedente', 1, 'x'), nom, chemin, racine, genre: c.genre, matiere: c.matiere, annee: c.annee, statut: 'autre', raison: c.raison, identification: null, pages: null, ...o };
};
const bilan = (l: FichierSuivi[], r = R) => bilanCours(l, (id) => (id === 'C' ? CAPEC : RACINE), r);
const de = (l: FichierSuivi[], m: string | null, r = R) => bilan(l, r).find((b) => b.matiere === m)!;

describe('fiches par matière', () => {
  it('compte les fiches rangées de chaque matière, y compris zéro ; un fichier disparu ne compte pas', () => {
    const l = [fiche('a', 'precedente', 1, 'Un', { matiere: 'reproduction' }), fiche('b', 'precedente', 2, 'Deux', { matiere: 'reproduction' }), { ...fiche('c', 'precedente', 3, 'Trois', { matiere: 'reproduction' }), disparu: 5 }];
    expect(de(l, 'reproduction')).toEqual({ matiere: 'reproduction', rangees: 2, dehors: [] });
    expect(de(l, 'biostat').rangees).toBe(0);
    expect(bilan(l).some((b) => b.matiere === null)).toBe(false);
  });
  it('une phrase simple pour chaque PDF laissé dehors', () => {
    const raison = (f: FichierSuivi, m: string | null = 'reproduction', r = R): string | undefined => de([f], m, r).dehors[0]?.raison;
    expect(raison(dehors('Un.pdf', COURS))).toBe('Pas encore ouvert : touche « Actualiser ».');
    expect(raison(dehors('Un.pdf', COURS, { raison: 'sa première page n\'est pas celle d\'une fiche de cours' }))).toMatch(/^Ouvert : sa première page n'est pas/);
    expect(raison(dehors('Un.pdf', COURS, { raison: 'sa première page est celle d\'une autre matière (« Biostatistiques »)' }))).toMatch(/autre matière \(« Biostatistiques »\)/);
    expect(raison(dehors('Un.pdf', COURS, { raison: 'première page scannée, pas encore lue : x' }))).toMatch(/Gemini la lira/);
    expect(raison(dehors('Un.pdf', COURS, { raison: 'doublon de « Deux.pdf » (même contenu) : seul l\'autre est lu' }))).toBe('Même contenu que « Deux.pdf » : un seul exemplaire est gardé.');
    expect(raison(dehors('Un.pdf', COURS, { statut: 'a-confirmer' }))).toMatch(/Fichiers à confirmer/);
    expect(raison(dehors('Un.pdf', COURS, { confirme: true, raison: 'ignoré par moi' }))).toMatch(/ignorer/);
    expect(raison(dehors('FC actu 1.pdf', `${COURS} / Anciennes`))).toMatch(/sous-dossier « Anciennes »/);
    expect(raison(dehors('FC actu 1.pdf', 'Biologie de la reproduction / Cours 2026'))).toBe('Son dossier s\'appelle « Cours 2026 », pas « Cours ».');
    expect(raison(dehors('FC actu 1.pdf', COURS, { racine: 'C' }))).toMatch(/CAPEC/);
    expect(raison(dehors('FC2 x.pdf', 'Anatomie par module / Thorax / Cours'), 'anat-tronc')).toMatch(/Anatomie/);
    const r = { ...R, imports: { reproduction: { cours: false, qcm: true, annales: true } } };
    expect(raison(dehors('FC actu 1.pdf', COURS, {}, r), 'reproduction', r)).toMatch(/décoché/);
    expect(raison(dehors('FC actu 1.pdf', 'Dossier inconnu / Cours'), null)).toMatch(/aucune matière/);
  });
  it('ni les autres dossiers, ni les dossiers que j\'ignore, ni ce qui n\'est pas un PDF', () => {
    const r = { ...R, associations: { 'supmed:biostatistiques': null } };
    const l = [dehors('ACC 1.pdf', 'Biologie de la reproduction / ACC'), dehors('FC actu 1.pdf', 'Biostatistiques / Cours', {}, r), dehors('a.docx', COURS, { raison: 'pas un PDF' }), dehors('v.mp4', COURS, { genre: 'video' })];
    expect(bilan(l, r).flatMap((b) => b.dehors)).toEqual([]);
  });
});
