// Fiches fictives pour les tests (aucun contenu de cours) : pages d'un fichier cumulatif, avec en-tête et pied de page numérotés.
import type { PageBrute } from '../../src/domain/pages';

// Mots distincts d'une graine à l'autre par leurs LETTRES (les chiffres sont masqués pour repérer l'en-tête et le pied de page).
const lettres = (t: string): string => t.replace(/\d/g, (c) => 'abcdefghij'[Number(c)]!);
export const phrase = (graine: string, mots = 60): string => Array.from({ length: mots }, (_, i) => `${lettres(graine)}mot${lettres(String(i))}`).join(' ');
export const ENTETE = '2026-2027';
export const pied = (n: number): string => `Prépa Fictive - 1 rue de l'Exemple 59000 LILLE - Tél : 03 20 00 00 07   ${n}`;
export function couverture(o: { numero: number; titre: string; partie?: string; plages?: [number, number, number][]; edition?: string }): PageBrute {
  return { images: 2, lignes: [o.edition ?? ENTETE, 'Prépa Fictive - 1 rue de l\'Exemple 59000 LILLE - Tél : 03 20 00 00 07', 'Matière fictive', `Fiche de cours n°${o.numero}`, o.titre, 'Actualisation',
    ...(o.partie ? [o.partie] : []), ...(o.plages ?? []).map(([n, d, f]) => `Partie ${n} pages ${d} à ${f}`)] };
}
// Lignes de 8 mots (une ligne ne dépasse jamais la largeur de la page).
const decouper = (t: string): string[] => { const m = t.split(' '); return Array.from({ length: Math.ceil(m.length / 8) }, (_, i) => m.slice(i * 8, i * 8 + 8).join(' ')); };
// Page tapée n° imprimé `n` (contenu « graine »), ou page image (seulement l'en-tête et le pied).
export const tapee = (n: number, graine = `p${n}`, images = 1): PageBrute => ({ images, lignes: [ENTETE, `Titre ${lettres(graine)}`, ...decouper(phrase(graine)), pied(n)] });
export const image = (n: number): PageBrute => ({ images: 3, lignes: [ENTETE, pied(n)] });
// Fichier cumulatif : couverture puis pages 1..nb (une page image toutes les 4 pages).
export const fichier = (numero: number, nb: number, partie?: string): PageBrute[] =>
  [couverture({ numero, titre: 'Chapitre fictif', partie }), ...Array.from({ length: nb }, (_, i) => (i % 4 === 3 ? image(i + 1) : tapee(i + 1)))];
