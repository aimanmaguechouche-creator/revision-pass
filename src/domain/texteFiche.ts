// Texte d'une page préparé pour la génération des flashcards (sections 6.3 « Étoiles » et 9.1) : colonnes séparées, exposants et
// indices, notions étoilées repérées par leur police (jamais par le caractère seul), passages retirés (bleu barré) enlevés.
// Règles pures : le lecteur de PDF (services/pdf.ts) donne les éléments, avec le vrai nom de leur police.
import { empreinte, FILIGRANES, gabarit, gabaritsDeBord, normaliser } from './pages';

export interface ElementTexte { t: string; x: number; y: number; l: number; h: number; police: string | null }
export interface Zone { x0: number; y0: number; x1: number; y1: number }
// traits : traits horizontaux fins ; bleus : surlignages bleus.
export interface PageElements { elements: ElementTexte[]; traits: Zone[]; bleus: Zone[]; images: number }
export interface NotionEtoilee { cle: string; texte: string; etoiles: number; page: number }
export interface PagePreparee { page: number; lignes: string[]; notions: NotionEtoilee[]; retires: string[] }

// ---- étoiles -------------------------------------------------------------------------------------------------------------
// Le nom de police intégré a un préfixe aléatoire (« AAAAAM+Wingdings-Regular »). La police « Symbol » (lettres grecques, µ, ∝) n'en fait pas partie.
export const policeDeSymboles = (nom: string | null): boolean => /wingdings|dingbat/i.test((nom ?? '').replace(/^[^+]*\+/, ''));
const ETOILES_CONNUES = ['\uf0b5', '\u00b5', '\u03bc', '\u272a']; // le même signe Wingdings, selon la façon dont le PDF a été créé
const LEGENDE = /notion\s+tomb[ée]e\s+\d+\s+fois/i;
export interface Legende { signes: Set<string>; illisible: boolean }
// Légende de la couverture : les signes écrits, dans une police de symboles, sur les lignes « Notion tombée N fois au concours ».
// illisible : la légende existe, mais aucun signe n'est identifiable (police inconnue) : les étoiles se lisent alors sur l'image.
export function lireLegende(couverture: ElementTexte[] | null): Legende {
  const lignes = (couverture ?? []).filter((e) => LEGENDE.test(e.t));
  const signes = new Set<string>();
  for (const l of lignes) for (const e of couverture!) if (Math.abs(e.y - l.y) <= 4 && e.x < l.x && policeDeSymboles(e.police)) for (const c of e.t.replace(/\s/g, '')) signes.add(c);
  if (ETOILES_CONNUES.some((s) => signes.has(s))) for (const s of ETOILES_CONNUES) signes.add(s); // même dessin, codé autrement d'une page à l'autre
  if (signes.size) return { signes, illisible: false };
  return { signes: new Set(ETOILES_CONNUES), illisible: lignes.length > 0 };
}
const nbEtoiles = (e: ElementTexte, l: Legende): number => {
  const t = e.t.replace(/\s/g, '');
  if (!t) return 0;
  if (/^\u272a+$/.test(t)) return t.length;
  return policeDeSymboles(e.police) && [...t].every((c) => l.signes.has(c)) ? [...t].length : 0;
};

// ---- police « Symbol » : lettres grecques et signes, rangés dans une zone privée d'Unicode ------------------------------------
const GREC: Record<string, string> = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((c, i) => [c, [...'αβχδεφγηιϕκλμνοπθρστυϖωξψζ'][i]!])
  .concat([...'DFGLPQSWXYJC'].map((c, i) => [c, [...'ΔΦΓΛΠΘΣΩΞΨϑΧ'][i]!])));
const SIGNES: Record<number, string> = { 0xb1: '±', 0xb4: '×', 0xb3: '≥', 0xa3: '≤', 0xb9: '≠', 0xbb: '≈', 0xae: '→', 0xb7: '·', 0xa5: '∞', 0xd6: '√', 0xe5: '∑', 0xf2: '∫', 0xb6: '∂', 0xa7: '▪', 0xd8: '➢', 0xe0: '→', 0xe8: '→', 0xf3: '⇨' };
export function lisible(t: string, police: string | null): string {
  const symbole = /symbol/i.test(police ?? '');
  return [...t].map((c) => {
    const n = c.codePointAt(0)!;
    if (n < 0xf000 || n > 0xf0ff) return c;
    const bas = n - 0xf000;
    const lettre = String.fromCharCode(bas);
    if (symbole && GREC[lettre]) return GREC[lettre]!;
    return SIGNES[bas] ?? (symbole && bas >= 0x20 && bas < 0x7f ? lettre : ' ');
  }).join('');
}

// ---- passages retirés : surlignés en bleu ET barrés (section 6.6) -----------------------------------------------------------
export function estRetire(e: ElementTexte, p: Pick<PageElements, 'traits' | 'bleus'>): boolean {
  if (!e.t.trim() || e.l <= 0) return false;
  const part = (z: Zone): number => Math.max(0, Math.min(e.x + e.l, z.x1) - Math.max(e.x, z.x0));
  const milieu = e.y + e.h * 0.3;
  if (!p.bleus.some((b) => part(b) >= e.l * 0.5 && b.y0 <= milieu && b.y1 >= milieu)) return false;
  // Un trait qui barre passe à mi-hauteur des lettres ; un soulignement ou un bord de tableau passe dessous ou dessus.
  const barre = p.traits.filter((t) => { const y = (t.y0 + t.y1) / 2; return y > e.y + e.h * 0.1 && y < e.y + e.h * 0.55; }).reduce((s, t) => s + part(t), 0);
  return barre >= e.l * 0.5;
}

// ---- lignes ------------------------------------------------------------------------------------------------------------------
interface Morceau { e: ElementTexte; y: number; t: string; etoiles: number }
function morceaux(elements: ElementTexte[], legende: Legende): Morceau[] {
  const pleins = elements.filter((e) => e.t.trim());
  return pleins.map((e) => {
    const etoiles = nbEtoiles(e, legende);
    const t = lisible(e.t, e.police);
    if (etoiles) return { e, y: e.y, t: '', etoiles };
    // Exposant ou indice : plus petit, collé à la fin d'un élément plus grand, décalé en hauteur.
    const hote = e.t.trim().length > 8 ? undefined : pleins.find((p) => p !== e && p.h > e.h * 1.2 && Math.abs(e.x - (p.x + p.l)) <= 2.5 && Math.abs(e.y - p.y) > p.h * 0.05 && Math.abs(e.y - p.y) < p.h * 0.75);
    if (!hote) return { e, y: e.y, t, etoiles };
    return { e, y: hote.y, t: `${e.y > hote.y ? '^' : '_'}{${t.trim()}}`, etoiles };
  });
}
interface Ligne { y: number; m: Morceau[] }
function enLignes(liste: Morceau[]): Ligne[] {
  const lignes: Ligne[] = [];
  for (const m of [...liste].sort((a, b) => b.e.h - a.e.h)) {
    const l = lignes.find((z) => Math.abs(z.y - m.y) <= 2.5);
    if (l) l.m.push(m);
    else lignes.push({ y: m.y, m: [m] });
  }
  for (const l of lignes) l.m.sort((a, b) => a.e.x - b.e.x);
  return lignes.sort((a, b) => b.y - a.y);
}
const PUCES = /^(?:[\s▪•○►➢§\-–·|]|o\s)+/;
export const nettoyerNotion = (t: string): string => normaliser(t).replace(PUCES, '').trim();
export const marque = (n: number, etoiles: number): string => `⟦N${n} ${'✪'.repeat(etoiles)}⟧`;

// Clé d'une notion : son texte et le contenu de sa page (pas le numéro, qui change quand une page est ajoutée avant). Deux notions
// écrites pareil sur deux pages, ou deux fois sur la même, gardent donc deux clés : aucune ne passe pour déjà couverte.
function donnerCles(notions: NotionEtoilee[], lignes: string[]): void {
  const contenu = lignes.join(' ').replace(/⟦N\d+ ✪+⟧/g, ' ');
  notions.forEach((n, i) => {
    const base = empreinte(cleTexte(`${n.texte}|${contenu}`));
    const memes = notions.slice(0, i).filter((x) => x.cle === base || x.cle.startsWith(`${base}~`)).length;
    n.cle = memes ? `${base}~${memes + 1}` : base;
  });
}

// Prépare les pages demandées (numéros à partir de 1) d'un document. L'en-tête, le pied de page et le filigrane sont retirés en
// comparant toutes les pages du document. Les notions sont numérotées à la suite : « ⟦N3 ✪✪⟧ » juste après le passage étoilé.
export function preparerPages(doc: PageElements[], voulues: number[], legende: Legende, premier = 1): PagePreparee[] {
  const brutes = doc.map((p) => enLignes(morceaux(p.elements, legende)));
  const texteLigne = (l: Ligne): string => normaliser(l.m.map((m) => m.t).join(' '));
  const bords = gabaritsDeBord(brutes.map((ls) => ({ lignes: ls.map(texteLigne).filter(Boolean), images: 0 })));
  let n = premier;
  return voulues.map((page) => {
    const src = doc[page - 1]!;
    const retires: string[] = [];
    const garde = src.elements.filter((e) => { const r = estRetire(e, src); if (r) retires.push(lisible(e.t, e.police)); return !r; });
    const lignes = enLignes(morceaux(garde, legende));
    const notions: NotionEtoilee[] = [];
    const sortie: string[] = [];
    let titre = '';
    lignes.forEach((l, i) => {
      const brut = texteLigne(l);
      const auBord = i < 3 || i >= lignes.length - 3;
      if (!l.m.some((m) => m.etoiles) && ((auBord && bords.has(gabarit(brut))) || /^\d{1,3}$/.test(brut))) return; // une ligne étoilée n'est jamais un en-tête
      if (!titre && brut) titre = brut;
      let t = '';
      let cellule = ''; // texte de la colonne en cours, depuis la dernière étoile
      let fin: number | null = null;
      for (let k = 0; k < l.m.length; k++) {
        const m = l.m[k]!;
        const ecart = fin === null ? 0 : m.e.x - fin;
        if (m.etoiles) {
          let etoiles = m.etoiles;
          fin = m.e.x + m.e.l;
          while (l.m[k + 1]?.etoiles && l.m[k + 1]!.e.x - fin < m.e.h * 1.5) { k++; etoiles += l.m[k]!.etoiles; fin = l.m[k]!.e.x + l.m[k]!.e.l; }
          etoiles = Math.min(3, etoiles);
          // Étoile seule sur sa ligne : elle porte sur le texte juste au-dessus, dans la même colonne.
          // Une formule coupée en morceaux ne laisse parfois qu'un signe (« = ») : la ligne entière, sinon la ligne du dessus, la nomme.
          const candidats = [cellule, t.split('⟧').at(-1)!, auDessus(lignes.slice(0, i), m.e.x), i ? texteLigne(lignes[i - 1]!) : '', titre].map(nettoyerNotion);
          const texte = candidats.find((x) => /\p{L}/u.test(x)) ?? titre;
          notions.push({ cle: '', texte: texte.slice(0, 200), etoiles, page });
          t += ` ${marque(n++, etoiles)}`;
          cellule = '';
          continue;
        }
        if (fin !== null && ecart > Math.max(12, m.e.h * 1.2) && !m.t.startsWith('^{') && !m.t.startsWith('_{')) { t += ' | '; cellule = ''; }
        const colle = m.t.startsWith('^{') || m.t.startsWith('_{') || (fin !== null && ecart < m.e.h * 0.12);
        t += colle ? m.t : ` ${m.t}`;
        cellule += colle ? m.t : ` ${m.t}`;
        fin = m.e.x + m.e.l;
      }
      for (const f of FILIGRANES) t = t.replace(f, ' ');
      t = normaliser(t);
      if (t) sortie.push(t);
    });
    donnerCles(notions, sortie);
    return { page, lignes: sortie, notions, retires: retires.map(normaliser).filter(Boolean) };
  });
}
// Page scannée lue par Gemini : même forme qu'une page lue par son texte (notions numérotées, passages retirés à part).
export function pageDepuisLecture(page: number, lignes: { texte: string; etoiles: number; retire: boolean }[], premier: number): PagePreparee {
  const notions: NotionEtoilee[] = [];
  const sortie = lignes.filter((l) => !l.retire).map((l) => {
    if (!l.etoiles) return l.texte;
    const nu = l.texte.replace(/\s*✪+/g, ''); // étoiles recopiées dans le texte par Gemini
    const texte = nettoyerNotion(nu.split('|').at(-1)!) || nettoyerNotion(nu);
    notions.push({ cle: '', texte: texte.slice(0, 200), etoiles: l.etoiles, page });
    return `${nu} ${marque(premier + notions.length - 1, l.etoiles)}`;
  });
  donnerCles(notions, sortie);
  return { page, lignes: sortie, notions, retires: lignes.filter((l) => l.retire).map((l) => l.texte) };
}
function auDessus(lignes: Ligne[], x: number): string {
  for (const l of lignes.slice(-3).reverse()) {
    const proches = l.m.filter((m) => !m.etoiles && m.t.trim() && m.e.x <= x + 5 && x - m.e.x < 220);
    if (proches.length) return proches.map((m) => m.t).join(' ');
  }
  return '';
}

// ---- comparaison de textes -----------------------------------------------------------------------------------------------------
export const cleTexte = (t: string): string => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}+\-=<>→]+/gu, ' ').trim();
export const mots = (t: string): string[] => cleTexte(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Part des mots d'un extrait qu'on retrouve dans un texte.
export function partDeLExtrait(extrait: string, texte: string): number {
  const m = mots(extrait);
  const dans = new Set(mots(texte));
  return m.length ? m.filter((x) => dans.has(x)).length / m.length : 0;
}
