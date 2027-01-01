// Fausses pages d'annales, écrites comme un tableau de lignes : tout est inventé (ce dépôt est public). Une ligne : un texte, ou [texte, x], ou plusieurs
// textes placés [[t, x], [t, x]]. `null` : une ligne vide. Une image se pose avec { px, x0, y0, x1, y1 }.
import type { Boite, ImageAnnale, PageAnnale, TexteAnnale } from '../../src/domain/annales';
type Place = [string, number];
export type LignePage = string | null | Place | Place[];
const LARGEUR = 595, HAUTEUR = 842;
export const FILIGRANE: ImageAnnale = { px: '600x930', x0: 70, y0: 58, x1: 524, y1: 760 };
export const LOGO: ImageAnnale = { px: '200x45', x0: 70, y0: 780, x1: 220, y1: 814 };
export const yDeLigne = (i: number): number => 740 - i * 16;
export function page(lignes: LignePage[], o: { images?: ImageAnnale[]; traits?: Boite[]; numero?: number; nue?: boolean } = {}): PageAnnale {
  const textes: TexteAnnale[] = [];
  const poser = (t: string, x: number, y: number): void => { textes.push({ t, x, y, l: t.length * 5.2, h: 11 }); };
  lignes.forEach((l, i) => {
    if (!l) return;
    if (typeof l === 'string') poser(l, /^(?:[A-E]|[1-5])[.)] /.test(l) ? 90 : 70, yDeLigne(i));
    else if (typeof l[0] === 'string') poser(l[0], l[1] as number, yDeLigne(i));
    else for (const [t, x] of l as Place[]) poser(t, x, yDeLigne(i));
  });
  if (!o.nue) { poser('2025-2026', 480, 790); poser('Prépa inventée, 1 rue du Test 75000 VILLE', 180, 40); if (o.numero) poser(String(o.numero), 520, 28); }
  return { largeur: LARGEUR, hauteur: HAUTEUR, textes, images: [...(o.nue ? [] : [FILIGRANE, LOGO]), ...(o.images ?? [])], traits: o.traits ?? [] };
}
export const couverture = (titre: string, role: 'SUJET' | 'CORRIGE', matiere = 'Matière inventée'): PageAnnale => page([[matiere, 200], null, ['Annales Classées Corrigées', 200], null, [titre, 200], null, [role, 260]]);
export const ENONCE = 'Parmi les propositions suivantes, laquelle (lesquelles) est (sont) exacte(s) ?';
export const cinq = (mot: string): string[] => ['A', 'B', 'C', 'D', 'E'].map((l) => `${l}. Proposition ${l} inventée sur ${mot}`);
// Un corrigé complet : « A. VRAI » ou « A. FAUX : … ».
export const vraiFaux = (justes: string, lettres = 'ABCDE'): string[] => [...lettres].map((l) => (justes.includes(l) ? `${l}. VRAI` : `${l}. FAUX : raison inventée ${l}`));
