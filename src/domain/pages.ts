// Pages d'un PDF de cours (sections 6.3 bis et 6.5 bis) : en-tête et pied de page, numéros imprimés, type de page
// (tapée, scannée, image), empreinte du texte et pages nouvelles d'un fichier cumulatif. Règles pures, sans pdf.js.

export type TypePage = 'tapee' | 'scannee' | 'image' | 'blanche';
// Ce que le lecteur de PDF donne pour une page : ses lignes de texte (de haut en bas) et le nombre d'images dessinées.
export interface PageBrute { lignes: string[]; images: number }
// Ce qui est gardé pour chaque page (jamais le texte lui-même) : de quoi comparer deux fichiers successifs.
// sig : empreinte du contenu (suites de 4 mots, hachées et échantillonnées, jamais le texte), pour reconnaître une page reprise
// dans un autre fichier même légèrement modifiée (surlignage, coupure de page déplacée). Absente des pages lues avant le 21/12/2026.
export interface InfoPage { type: TypePage; numero: number | null; empreinte: string | null; mots: number; sig?: string | null }

// Écart habituel entre la position d'une page dans le fichier et son numéro imprimé (0 : inconnu, ou numérotées dès la couverture).
export function ecartHabituel(pages: InfoPage[]): number {
  const ecarts = new Map<number, number>();
  pages.forEach((p, i) => { if (p.numero !== null) ecarts.set(i + 1 - p.numero, (ecarts.get(i + 1 - p.numero) ?? 0) + 1); });
  return [...ecarts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

// Normalisation avant comparaison : forme NFC, ligatures dépliées, espaces regroupés.
export function normaliser(t: string): string {
  return t.normalize('NFC').replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl').replace(/\ufb00/g, 'ff').replace(/\ufb03/g, 'ffi').replace(/\ufb04/g, 'ffl')
    .replace(/[\s\u00a0]+/g, ' ').trim();
}
export const gabarit = (ligne: string): string => normaliser(ligne).replace(/\d+/g, '#').toLowerCase();
const nombres = (ligne: string): number[] => [...normaliser(ligne).matchAll(/\d+/g)].map((m) => Number(m[0]));
// Filigrane retiré du texte extrait (section 6.3).
export const FILIGRANES = [/supm[ée]dical\s+lille/gi];
const LONGUEUR_BORD = 160; // un en-tête ou un pied de page est une ligne courte
const BORD = 3; // lignes du haut et du bas de chaque page où chercher l'en-tête et le pied de page

// En-têtes et pieds de page : lignes du bord de page qui reviennent (chiffres masqués) sur au moins la moitié des pages.
export function gabaritsDeBord(pages: PageBrute[]): Set<string> {
  const compte = new Map<string, number>();
  for (const p of pages) {
    const bord = new Set([...p.lignes.slice(0, BORD), ...p.lignes.slice(-BORD)].filter((l) => l.length <= LONGUEUR_BORD).map(gabarit).filter(Boolean));
    for (const g of bord) compte.set(g, (compte.get(g) ?? 0) + 1);
  }
  const seuil = Math.max(2, Math.ceil(pages.length / 2));
  return new Set([...compte].filter(([, n]) => n >= seuil).map(([g]) => g));
}

// Numéros de page imprimés : dans un gabarit de bord, le nombre qui avance avec la page (page − numéro constant).
export function numerosImprimes(pages: PageBrute[], bords = gabaritsDeBord(pages)): (number | null)[] {
  let meilleur: (number | null)[] = pages.map(() => null);
  let trouves = 0;
  for (const g of bords) {
    const vals = pages.map((p) => {
      const l = [...p.lignes.slice(0, BORD), ...p.lignes.slice(-BORD)].find((x) => gabarit(x) === g);
      return l === undefined ? null : nombres(l);
    });
    const nb = Math.max(0, ...vals.map((v) => v?.length ?? 0));
    for (let k = 0; k < nb; k++) {
      const ecarts = new Map<number, number>();
      vals.forEach((v, i) => { if (v && v[k] !== undefined) ecarts.set(i - v[k]!, (ecarts.get(i - v[k]!) ?? 0) + 1); });
      const [ecart, n] = [...ecarts].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
      if (n < 2 || n <= trouves) continue;
      const presents = vals.filter((v) => v && v[k] !== undefined).length;
      if (n < 0.8 * presents) continue; // le nombre doit avancer avec la page, pas rester fixe (téléphone, année)
      trouves = n;
      meilleur = vals.map((v, i) => (v && v[k] !== undefined && i - v[k]! === ecart ? v[k]! : null));
    }
  }
  return meilleur;
}

// Texte utile d'une page : sans en-tête, pied de page, numéro de page ni filigrane.
export function texteUtile(p: PageBrute, bords: Set<string>): string {
  const n = p.lignes.length;
  const garde = p.lignes.filter((l, i) => {
    const auBord = i < BORD || i >= n - BORD;
    if (auBord && bords.has(gabarit(l))) return false;
    return !/^\s*\d{1,3}\s*$/.test(l); // numéro de page isolé
  });
  let t = normaliser(garde.join(' '));
  for (const f of FILIGRANES) t = t.replace(f, ' ');
  return normaliser(t);
}
export const compterMots = (t: string): number => (t.match(/\p{L}{2,}/gu) ?? []).length;
const MOTS_TAPEE = 40;

// Règle de décision (section 6.3 bis) : tapée si le texte hors en-tête et pied de page est riche ; image si seul l'en-tête
// et le pied de page ont du texte ; scannée sinon. Une image pleine page (filigrane) ne change rien quand le texte est riche.
export function typerPage(utile: string, aDuTexte: boolean, images: number): TypePage {
  const mots = compterMots(utile);
  if (mots >= MOTS_TAPEE) return 'tapee';
  if (mots > 0) return images > 0 ? 'scannee' : 'tapee'; // quelques mots sans image : courte page tapée ; avec une image : couche cachée incomplète
  if (images === 0) return 'blanche';
  return aDuTexte ? 'image' : 'scannee';
}

// Empreinte courte du texte (FNV-1a 32 bits, plus la longueur) : sert à reconnaître une page identique.
export function empreinte(t: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(16).padStart(8, '0')}-${t.length}`;
}

// Signature d'une page : suites de 4 mots (sans accents ni casse) hachées ; une sur 4 est gardée (toujours les mêmes, choisies
// par leur valeur), de quoi estimer quelle part d'une page se retrouve dans un autre fichier. null : trop peu de texte.
const SUITE = 4;
export function signature(t: string): string | null {
  const mots = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const garde = new Set<string>();
  for (let i = 0; i + SUITE <= mots.length; i++) {
    const h = Number.parseInt(empreinte(mots.slice(i, i + SUITE).join(' ')).slice(0, 8), 16);
    if (h % 4 === 0) garde.add(h.toString(36));
  }
  return garde.size >= 3 ? [...garde].join(' ') : null;
}
// Part des suites de mots d'une page qu'on retrouve dans un ensemble (les pages d'un autre fichier).
export function partRetrouvee(sig: Set<string>, dans: Set<string>): number {
  let n = 0;
  for (const x of sig) if (dans.has(x)) n++;
  return sig.size ? n / sig.size : 0;
}

export function analyserPages(pages: PageBrute[]): InfoPage[] {
  const bords = gabaritsDeBord(pages);
  const nums = numerosImprimes(pages, bords);
  return pages.map((p, i) => {
    const utile = texteUtile(p, bords);
    const type = typerPage(utile, p.lignes.some((l) => normaliser(l) !== ''), p.images);
    return { type, numero: nums[i] ?? null, empreinte: type === 'tapee' && utile ? empreinte(utile) : null, mots: compterMots(utile), sig: signature(utile) };
  });
}
export const lecture = (pages: InfoPage[]): 'texte' | 'gemini' | 'mixte' => {
  const aLire = pages.filter((p) => p.type === 'scannee');
  return aLire.length === 0 ? 'texte' : aLire.length === pages.length ? 'gemini' : 'mixte';
};

// ---- fichiers cumulatifs (section 6.5 bis) --------------------------------------------------------------------
export interface Comparaison {
  nouvelles: number[]; // numéros de page dans le PDF (à partir de 1), couverture jamais comptée
  modifiees: number[]; // pages déjà connues (même numéro imprimé) dont le texte a changé : règles d'actualisation (section 6.6)
  seulementNouvelles: boolean; // cas rare : le fichier ne reprend pas le début
  aVerifier: string | null; // numéros illisibles ou incohérents
}

export function comparerFichiers(prec: InfoPage[] | null, cour: InfoPage[], couverture: boolean): Comparaison {
  const debut = couverture ? 1 : 0;
  const toutes = cour.map((_, i) => i + 1).slice(debut);
  if (!prec) return { nouvelles: toutes, modifiees: [], seulementNouvelles: false, aVerifier: null };
  const empreintes = new Set(prec.map((p) => p.empreinte).filter(Boolean));
  const numeros = new Set(prec.map((p) => p.numero).filter((n) => n !== null));
  const nouvelles: number[] = [];
  const modifiees: number[] = [];
  let parPosition = 0;
  for (let i = debut; i < cour.length; i++) {
    const p = cour[i]!;
    if (p.empreinte && empreintes.has(p.empreinte)) continue; // texte identique : déjà connue
    if (p.numero !== null && numeros.size) {
      if (!numeros.has(p.numero)) nouvelles.push(i + 1);
      else if (p.empreinte) modifiees.push(i + 1);
      continue;
    }
    if (p.type === 'blanche') continue;
    // ni texte reconnu ni numéro : la position seule (fichier cumulatif : le début reprend le fichier précédent)
    parPosition++;
    if (i >= prec.length) nouvelles.push(i + 1);
  }
  const connues = cour.length - debut - nouvelles.length;
  const seulementNouvelles = nouvelles.length > 0 && connues - modifiees.length <= 0 && prec.length > debut + 1;
  let aVerifier: string | null = null;
  if (parPosition > 0) aVerifier = 'numéros de page illisibles : pages reconnues par leur position';
  const suite = nouvelles.every((n, k) => k === 0 || n === nouvelles[k - 1]! + 1);
  if (!suite) aVerifier = 'pages nouvelles dispersées dans le fichier';
  if (!seulementNouvelles && nouvelles.length && cour.length <= prec.length) aVerifier = 'le nouveau fichier n\'est pas plus long que le précédent';
  return { nouvelles, modifiees, seulementNouvelles, aVerifier };
}
