// Lecture des annales classées SupMédical (étape 6, sections 8.3 à 8.5) : le texte d'un sujet et de son corrigé, avec sa place dans la page, devient des
// questions. Calculs purs, sans pdf.js. Règle générale : ce qui n'est pas compris est signalé, jamais deviné.
import type { IdMatiere } from './matieres';
import { sansAccents } from './reglages';

// ---- ce que donne le lecteur de PDF (coordonnées du PDF : y vers le haut) ----------------------------------------------------------
export interface Boite { x0: number; y0: number; x1: number; y1: number }
export interface TexteAnnale { t: string; x: number; y: number; l: number; h: number } // espaces compris
export interface ImageAnnale extends Boite { px: string } // px : taille de l'image d'origine (« 604x933 »)
export interface PageAnnale { largeur: number; hauteur: number; textes: TexteAnnale[]; images: ImageAnnale[]; traits: Boite[] }
export interface Zone extends Boite { p: number } // p : page du PDF, à partir de 1

export interface Cellule { x: number; x1: number; t: string; m?: { x: number; x1: number; t: string }[] } // m : ses morceaux, chacun à sa vraie place
export interface Ligne { p: number; x: number; x1: number; y: number; haut: number; bas: number; t: string; cellules: Cellule[] }

const EXPOSANTS: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '–': '⁻', n: 'ⁿ' };
const INDICES: Record<string, string> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋' };
const decale = (t: string, table: Record<string, string>): string => ([...t].every((c) => table[c] || c === ' ') ? [...t].map((c) => table[c] ?? c).join('') : t);
const propre = (t: string): string => t.normalize('NFC').replace(/[\s\u00a0]+/g, ' ').trim();

// Lignes d'une page, de haut en bas. Un petit texte collé à un plus grand (exposant, indice) reste dans sa ligne.
export function lignesDe(page: PageAnnale, p: number): Ligne[] {
  const pleins = page.textes.filter((e) => e.t.trim());
  const voisin = (e: TexteAnnale): TexteAnnale | undefined => pleins.find((g) => g !== e && g.h > e.h * 1.2 && e.y > g.y - g.h * 0.4 && e.y < g.y + g.h * 0.75 && e.x < g.x + g.l + g.h * 0.4 && e.x + e.l > g.x - g.h * 0.4);
  const groupes: { y: number; l: TexteAnnale[] }[] = [];
  const petits: { e: TexteAnnale; v: TexteAnnale }[] = [];
  for (const e of pleins) {
    const v = voisin(e);
    if (v) { petits.push({ e, v }); continue; }
    const g = groupes.find((x) => Math.abs(x.y - e.y) <= 2.5);
    if (g) g.l.push(e); else groupes.push({ y: e.y, l: [e] });
  }
  for (const { e, v } of petits) {
    let racine = v;
    for (let k = 0; k < 4; k++) { const x = petits.find((y) => y.e === racine); if (!x) break; racine = x.v; }
    const g = groupes.find((x) => x.l.includes(racine));
    const d = e.y - racine.y;
    const t = Math.abs(d) < racine.h * 0.08 ? e.t : decale(e.t, d > 0 ? EXPOSANTS : INDICES);
    if (g) g.l.push({ ...e, t }); else groupes.push({ y: e.y, l: [e] });
  }
  const espaces = page.textes.filter((e) => e.t && !e.t.trim() && e.l > 0.5);
  return groupes.sort((a, b) => b.y - a.y).map(({ y, l }) => {
    l.sort((a, b) => a.x - b.x);
    const cellules: Cellule[] = [];
    for (const e of l) {
      const c = cellules.at(-1);
      const trou = c ? e.x - c.x1 : Infinity;
      if (c && trou < e.h * 1.5) {
        const blanc = trou > e.h * 0.2 || (trou > e.h * 0.05 && espaces.some((s) => Math.abs(s.y - e.y) < 2.5 && s.x + s.l / 2 > c.x1 - 1 && s.x + s.l / 2 < e.x + 1));
        c.t += (blanc ? ' ' : '') + e.t;
        c.x1 = Math.max(c.x1, e.x + e.l);
        c.m!.push({ x: e.x, x1: e.x + e.l, t: (blanc ? ' ' : '') + e.t });
      } else cellules.push({ x: e.x, x1: e.x + e.l, t: e.t, m: [{ x: e.x, x1: e.x + e.l, t: e.t }] });
    }
    const net = cellules.map((c) => ({ ...c, t: propre(c.t) })).filter((c) => c.t);
    return { p, y, x: l[0]!.x, x1: Math.max(...l.map((e) => e.x + e.l)), haut: Math.max(...l.map((e) => e.y + e.h * 0.95)), bas: Math.min(...l.map((e) => e.y - e.h * 0.28)), t: net.map((c) => c.t).join(' '), cellules: net };
  }).filter((l) => l.t);
}

// ---- en-tête, pied de page, filigrane ------------------------------------------------------------------------------------------------
const mots = (t: string): number => (t.match(/\p{L}{2,}/gu) ?? []).length;
const MOTS_TAPEE = 25;
const memePlace = (a: Boite, b: Boite): boolean => Math.abs(a.x0 - b.x0) < 3 && Math.abs(a.y0 - b.y0) < 3 && Math.abs(a.x1 - b.x1) < 3 && Math.abs(a.y1 - b.y1) < 3;
const memeBoite = (a: ImageAnnale, b: ImageAnnale): boolean => a.px === b.px && memePlace(a, b);
export interface Cadre { haut: number; bas: number; recurrentes: ImageAnnale[] } // haut et bas : entre l'en-tête et le pied de page
export type TypePageAnnale = 'texte' | 'scan' | 'vide';
export interface PageLue { p: number; type: TypePageAnnale; lignes: Ligne[]; images: ImageAnnale[]; traits: Boite[]; cadre: Cadre; largeur: number; hauteur: number }

const TITRE_SEUL = /^(?:q(?:uestion)?\s*(?:n\s*[°º]\s*)?\d{1,2}\s*[.:)]?|\d{1,2}\s*[.)])$/i;
const gabarit = (t: string): string => sansAccents(t).replace(/\d+/g, '#');
// Seule sur sa ligne au-dessus de questions : ni PASS ni année d'examen sûre. Ce qui suit n'est à personne, jusqu'à la prochaine vraie année.
const ANNEE_SCOLAIRE = /^20\d\d\s*[-–/]\s*20\d\d$/;
const PIED = /^supmedical\b.*\d{5}|tel\s*:\s*0\d/;
// En-tête ou pied d'examen : « Nom : … Prénom : … », « Numéro d'étudiant », « Page 3/12 », le titre de l'examen recopié sur les pages. Il n'est pas toujours au bord de la
// page : une question coupée par un changement de page le recevait au milieu de son énoncé. Mêmes règles pour le texte et pour ce que Gemini a lu.
const CHAMP = String.raw`(?:noms?(?:\s+de\s+(?:naissance|famille))?|pr[ée]noms?|(?:num[ée]ro|n\s*[°º])\s*(?:de\s+|d\s*['’]\s*)?(?:[ée]tudiante?|candidate?|anonymat|table|place))(?:\s*\([es]\))?(?!\p{L})`;
const LIGNE_IDENTITE = new RegExp(String.raw`^(?=.*${CHAMP})(?:${CHAMP}|(?:et|groupe|classe|fili[èe]re|date|signature)(?!\p{L})|[\s:._…/,;&|\d–-])+$`, 'iu');
const COMMENCE_PAR_NOM = /^(?:noms?|pr[ée]noms?)\s*:/i; // « Nom : Dupont », seul sur sa ligne dans un PDF ; un texte de Gemini peut continuer derrière
const IDENTITE = new RegExp(String.raw`(?<!\p{L})(?:(?:${CHAMP}\s*[:._…][\s:._…]*){2,}|(?:num[ée]ro|n\s*[°º])\s*d\s*['’]\s*[ée]tudiant\s*[:._…][\s:._…]*)`, 'giu');
const LIGNE_PAGE = /^[-–\s]*page\s*(?:n\s*[°º]\s*)?\d{1,3}(?:\s*(?:\/|sur|de)\s*\d{1,3})?[-–\s]*$/i;
const TITRE_EXAMEN = /^(?:(?:sujet|corrige|correction)\s+(?:(?:de|du)\s+|de\s+l['’]|d['’])?)?(?:examen|epreuve|concours|ebc|colle|seance|partiel)\b(?!.*[?]).{0,80}$/;
const ENTETE_DANS_TEXTE = /(?<!\p{L})(?:(?:examen|[ée]preuve|concours)\s+blanc(?:he)?\s*(?:n\s*[°º]?\s*\d+)?(?:\s*[-–]\s*20\d\d\s*[-–/]\s*20\d\d)?|page\s*\d{1,3}\s*(?:\/|sur)\s*\d{1,3})(?!\p{L})\s*[-–|]?/giu;
// Le même ménage dans un texte rendu par Gemini, où tout peut être sur une seule ligne ; `titre` : celui de la première page.
export function sansEntete(t: string, titre: string | null = null): string {
  const lignes = t.split('\n').filter((l) => !LIGNE_IDENTITE.test(l.trim()) && !LIGNE_PAGE.test(l) && !(titre && l.trim() === titre));
  let r = lignes.join('\n').replace(IDENTITE, ' ').replace(ENTETE_DANS_TEXTE, ' ');
  if (titre && titre.length >= 8 && TITRE_EXAMEN.test(sansAccents(titre))) r = r.split(titre).join(' ');
  return r === t ? t : r.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
}
// Les pages d'un fichier, nettoyées. Le filigrane et le logo sont des images à part, les mêmes au même endroit sur la plupart des pages qui ont du texte : sur une
// page scannée, l'image pleine page est la page elle-même, elle n'est jamais écartée.
export function preparer(pages: PageAnnale[]): PageLue[] {
  const brutes = pages.map((x, i) => lignesDe(x, i + 1));
  // « Q5 », « 7. », « A. VRAI » en haut de chaque page d'un corrigé se ressemblent d'une page à l'autre, mais ce n'est jamais un en-tête.
  const auBord = (l: Ligne, h: number): boolean => (l.y > h * 0.88 || l.y < h * 0.1) && !TITRE_SEUL.test(l.t) && !lireVraiFaux(l.t).length;
  const compte = new Map<string, number>();
  brutes.forEach((ls, i) => { for (const g of new Set(ls.filter((l) => auBord(l, pages[i]!.hauteur)).map((l) => gabarit(l.t)))) compte.set(g, (compte.get(g) ?? 0) + 1); });
  const seuil = Math.max(2, Math.ceil(pages.length / 2));
  // Plus loin du bord : la même ligne à la même hauteur sur la moitié des pages. Le titre de l'examen, lui, est reconnu où qu'il soit, s'il revient ; jamais sur la
  // première page, où il dit ce qu'est le document.
  const jamaisEntete = (t: string): boolean => ANNEE_SCOLAIRE.test(t) || /\?|proposition|^grille|^tableau/i.test(t) || TITRE_SEUL.test(t) || LETTRE.test(t) || !!lireBandeau(t) || !!lireFiliere(t) || /^(?:questions?\b|\d{1,2}\s*[.)]\s*\S)/i.test(t) || lireVraiFaux(t).length > 0;
  const avec = brutes.filter((ls) => ls.length >= 2).length, ailleurs = (l: Ligne, oui: (x: Ligne) => boolean): number => brutes.filter((ls) => ls.some((x) => gabarit(x.t) === gabarit(l.t) && oui(x))).length;
  // Sur la première page, seulement sous un item A : au-dessus, c'est la couverture.
  const premierA = brutes[0]?.findIndex((l) => LETTRE.test(l.t)) ?? -1, sousA = new Set(premierA < 0 ? [] : brutes[0]!.slice(premierA + 1));
  const entete = (l: Ligne, h: number): boolean => (l.p > 1 || sousA.has(l)) && (LIGNE_IDENTITE.test(l.t) || COMMENCE_PAR_NOM.test(l.t) || LIGNE_PAGE.test(l.t) || (!jamaisEntete(l.t) && (((l.y > h * 0.8 || l.y < h * 0.15) && ailleurs(l, (x) => Math.abs(x.y - l.y) < 4) >= Math.max(2, Math.ceil(avec / 2)))
    || (TITRE_EXAMEN.test(sansAccents(l.t)) && ailleurs(l, () => true) >= 2))));
  // « 2025-2026 » : l'édition, en haut ou en bas de page. Au milieu, « 2024 - 2025 » annonce des questions d'une année que le site ne sait pas ranger (voir ANNEE_SCOLAIRE).
  const edition = (l: Ligne, h: number): boolean => ANNEE_SCOLAIRE.test(l.t) && (l.p === 1 || l.y > h * 0.88 || l.y < h * 0.1 || brutes.filter((ls) => ls.some((x) => x.t === l.t && Math.abs(x.y - l.y) < 4)).length >= 2);
  const bord = (l: Ligne, h: number): boolean => entete(l, h) || edition(l, h) || (l.y < h * 0.1 && /^\d{1,3}$/.test(l.t)) || PIED.test(sansAccents(l.t)) || (auBord(l, h) && !/^\d{1,2}\s*[.)]\s+\S|^question\s*\d.*\?/i.test(l.t) && !lireBandeau(l.t) && (compte.get(gabarit(l.t)) ?? 0) >= seuil);
  const utiles = brutes.map((ls, i) => ls.filter((l) => !bord(l, pages[i]!.hauteur)));
  const tapee = utiles.map((ls) => ls.reduce((s, l) => s + mots(l.t), 0) >= MOTS_TAPEE);
  const avecTexte = pages.filter((_, i) => utiles[i]!.length >= 2); // une page scannée n'a aucun texte : elle ne compte pas
  const quota = Math.max(2, Math.ceil(avecTexte.length / 2));
  const recurrentes: ImageAnnale[] = [];
  for (const im of avecTexte.flatMap((x) => x.images)) if (!recurrentes.some((r) => memeBoite(r, im)) && avecTexte.filter((x) => x.images.some((y) => memeBoite(y, im))).length >= quota) recurrentes.push(im);
  return pages.map((x, i) => {
    const h = x.hauteur;
    const bords = brutes[i]!.filter((l) => bord(l, h) && (l.y > h * 0.8 || l.y < h * 0.15)); // un en-tête au milieu de la page n'en réduit pas le cadre
    const logos = recurrentes.filter((r) => r.y0 > h * 0.85);
    const cadre: Cadre = {
      haut: Math.min(h * 0.96, ...bords.filter((l) => l.y > h / 2).map((l) => l.bas - 1), ...logos.map((r) => r.y0)),
      bas: Math.max(h * 0.03, ...bords.filter((l) => l.y < h / 2).map((l) => l.haut + 1)), recurrentes,
    };
    const images = x.images.filter((im) => !recurrentes.some((r) => memeBoite(r, im)) && im.x1 - im.x0 > 6 && im.y1 - im.y0 > 6);
    // Une image grande comme une page, et trop peu de texte pour une question : page scannée (ou formulaire en image).
    const grande = images.some((im) => (im.x1 - im.x0) * (im.y1 - im.y0) > 0.25 * x.largeur * h);
    return { p: i + 1, type: tapee[i] ? 'texte' as const : grande ? 'scan' as const : utiles[i]!.length ? 'texte' as const : 'vide' as const, lignes: utiles[i]!, images, traits: x.traits.filter((t) => !recurrentes.some((r) => memePlace(r, t))), cadre, largeur: x.largeur, hauteur: h };
  });
}

// ---- année d'un bandeau --------------------------------------------------------------------------------------------------------------
// Une question = matière + année d'examen + numéro. Une même année peut avoir deux épreuves : la variante les sépare (« paces », « mai »).
export type Filiere = 'pass' | 'paces' | 'las'; // las : lue pour être écartée, jamais confondue avec PASS
export interface Bandeau { annee: number; variante: string | null; annulee: boolean; libelle: string }
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'septembre', 'octobre', 'novembre', 'decembre'];
export const estLas = (b: Pick<Bandeau, 'variante'>): boolean => /^las(?:-|$)/.test(b.variante ?? '');
// « L.AS », « LAS-2 », « LAS 1 » : la même chose. « PASS / LAS » : aussi pour PASS, donc gardé.
const lisserLas = (s: string): string => s.replace(/\bl\s?\.\s?a\.?\s?s\b\.?/g, 'las').replace(/\blas\s?[-–]?\s?[1-3]\b/g, 'las').replace(/\bpass\s*(?:[/&+,-]|et|ou)\s*las\b|\blas\s*(?:[/&+,-]|et|ou)\s*pass\b/g, 'pass');
const SUPPLEMENTAIRES = /^(?:acc|annales?(?:\s+classees?)?)\s+supp?lement/; // une nouvelle série d'années commence
// « 2025 », « 2021 PASS », « Juin 2024 », « Mai 2024 (annulée) », « 2013 2nd édition », « Année 2025-2026 » (examen de 2026). Autre chose dans la ligne : null.
export function lireBandeau(t: string, filiere: Filiere | null = null): Bandeau | null {
  const s = lisserLas(sansAccents(t)).replace(/[()[\]:.,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > 45) return null;
  const a = /(?:^|\s)(20\d\d)(?:\s*[-–/]\s*(20\d\d))?(?=\s|$)/.exec(s);
  if (!a || (a[2] && (Number(a[2]) !== Number(a[1]) + 1 || !/annee/.test(s)))) return null;
  const annee = Number(a[2] ?? a[1]);
  let f = filiere, mois: string | null = null, edition: string | null = null, annulee = false;
  for (const m of s.replace(a[0], ' ').split(/[\s–-]+/).filter(Boolean)) {
    if (m === 'pass' || m === 'paces' || (m === 'las' && !/\bpass\b/.test(s))) f = m;
    else if (MOIS.includes(m)) mois = m;
    else if (/^(?:1re|1ere|premiere|2e|2de|2nde?|2eme|seconde|deuxieme)$/.test(m)) edition = /^(?:1|p)/.test(m) ? null : '2e-edition';
    else if (/^annulee?s?$/.test(m)) annulee = true;
    else if (/\bsession\s*2\b/.test(s) && m === '2' || m === 'rattrapage') edition = '2e-session';
    else if (!/^(?:annee|universitaire|concours|examen|epreuve|terminale?|session|edition|annales?|sujets?|suite|normale?|de|du|d|las|[12]|s[12]|ue\s*\d{0,2})$/.test(m) && !(/\blas\b/.test(s) && /^(?:l[123]|mineure|majeure|sante|option|licence|parcours|acces|filiere)$/.test(m))) return null;
  }
  const habituelle: Filiere = annee >= 2021 ? 'pass' : 'paces'; // sans précision, ou écrite dans une édition et pas dans l'autre : la même question
  const v = [f && f !== habituelle ? f : null, mois, edition, annulee && !mois && !edition ? 'annulee' : null].filter(Boolean);
  // « PACES » puis « 2021 » sur deux lignes : le libellé affiché dit les deux.
  const libelle = filiere && filiere !== habituelle && !/pass|paces|las/.test(s) ? `${propre(t)} ${filiere.toUpperCase()}` : propre(t);
  return { annee, variante: v.length ? v.join('-') : null, annulee, libelle };
}
const lireFiliere = (t: string): Filiere | null => { const m = /^(?:annales?\s+|filiere\s+)?[([]?(pass|paces|las)[)\]]?$/.exec(lisserLas(sansAccents(t)).trim()); return (m?.[1] as Filiere | undefined) ?? null; };
export const idQuestion = (m: IdMatiere, b: Pick<Bandeau, 'annee' | 'variante'>, n: number): string => `${m}:${b.annee}${b.variante ? `-${b.variante}` : ''}:${n}`;

// ---- première page -------------------------------------------------------------------------------------------------------------------------
export type Role = 'sujet' | 'corrige';
export interface CouvertureAnnale { matiere: string | null; titre: string | null; partie: string | null; role: Role | null; edition: string | null; sous?: string; theme?: string } // sous : le nom de la partie (« Les miroirs ») ; theme : « Tests statistiques »
const PARTIE = /\s*[-–:(]*\s*partie\s*(\d+)(?:\s*(?:\/|sur)\s*(\d+))?\s*\)?/i;
// « Origines et sources – Partie 1/2 » sous « Partie 1/6 » : la partie dans la partie. Deux documents qui n'ont pas la même ne sont pas le même.
export const memeSousPartie = (a?: string, b?: string): boolean => { const [x, y] = [PARTIE.exec(a ?? ''), PARTIE.exec(b ?? '')]; return !x || !y || x[1] === y[1]; };
export const roleDuTexte = (t: string): Role | null => { const s = sansAccents(t); return /corrig|correc/.test(s) ? 'corrige' : /sujet|enonce/.test(s) ? 'sujet' : null; };
export function lireCouvertureAnnale(l: PageLue, brut: PageAnnale): CouvertureAnnale {
  const r: CouvertureAnnale = { matiere: null, titre: null, partie: null, role: null, edition: null };
  for (const x of lignesDe(brut, l.p)) { const e = /^(20\d\d)\s*[-–/]\s*(20\d\d)$/.exec(x.t); if (e) r.edition = `${e[1]}-${e[2]}`; }
  const titres: string[] = [];
  let apres = false;
  for (const { t } of l.lignes) {
    const s = sansAccents(t);
    if (/^(?:sujet|enonces?|corriges?|correction)s?$/.test(s)) { r.role = roleDuTexte(t); break; }
    if (/annales?\s+classees?/.test(s)) { apres = true; continue; }
    if (!apres) { r.matiere ??= t; continue; }
    titres.push(t.replace(/^(?:fc|fiche(?: de cours)?|chapitre)\s*(?:n\s*°\s*\d+\s*)?:\s*/i, ''));
  }
  // « Optique et Basses fréquences : » annonce le thème ; le titre est la ligne qui porte « Partie 1/2 », sinon tout ce qui suit le thème.
  const utiles = titres.length > 1 && /:\s*$/.test(titres[0]!) ? titres.slice(1) : titres;
  const k = utiles.findIndex((t) => PARTIE.test(t));
  if (utiles !== titres) r.theme = propre(titres[0]!).replace(/[\s:]+$/, '');
  // Sous « Partie 3/5 », le nom de la partie : une ligne par sujet ; une ligne qui commence par une minuscule continue celle d'avant.
  const noms = k >= 0 ? utiles.slice(k + 1).map(propre).filter((t) => /\p{L}{3}/u.test(t) && !/^20\d\d\s*[-–/]/.test(t)) : [];
  if (noms.length) r.sous = noms.reduce((a, t) => `${a}${/^\p{Ll}/u.test(t) ? ' ' : ' · '}${t}`);
  const entier = (k >= 0 ? utiles.slice(0, k + 1) : utiles).join(' ');
  const p = PARTIE.exec(entier);
  r.partie = p ? `${p[1]}${p[2] ? `/${p[2]}` : ''}` : null;
  r.titre = propre(entier.replace(PARTIE, ' ')).replace(/[\s:–-]+$/, '') || null;
  return r;
}

// ---- sujet -----------------------------------------------------------------------------------------------------------------------------------
export type TypeQuestion = 'multiple' | 'unique' | 'patron' | 'cause'; // section 8.5 ; les trois derniers : une seule lettre
export interface Item { l: string; t: string }
export interface QuestionSujet {
  b: Bandeau; n: number; type: TypeQuestion; enonce: string; items: Item[]; commun: string | null;
  zones: Zone[]; zonesCommun: Zone[]; figures: Zone[]; image: boolean; gemini: boolean; avis: string[];
}
export interface Annonces { unique: boolean; patron: boolean; cause: boolean }
export interface SujetLu { questions: QuestionSujet[]; avis: string[]; consignes: number | null; formulaire: number | null; serie?: true }

interface Encours { b: Bandeau; n: number; x: number; enonce: Ligne[]; items: { l: string; lignes: Ligne[]; x: number }[]; debut: Ligne; preambule: Ligne[]; commun: Commun | null; section: TypeQuestion | null; fin?: Repere }
interface Commun { de: number; a: number; lignes: Ligne[]; fin?: Repere }
interface Repere { p: number; haut: number } // où commence ce qui suit
const COMMUNES = /^(?:questions?\s+(?:n\s*[°º]\s*)?(\d{1,2})\s*(?:et|a|-|–|&|,)\s*(?:n\s*[°º]\s*)?(\d{1,2})\b(?:\s*[:.,–-]?\s*(?:donnees?|enonces?)\s+commune?s?)?|(?:donnees?|enonces?)\s+commune?s?\s+(?:aux|pour les)\s+questions?\s+(\d{1,2})\s*(?:et|a|-|–)\s*(\d{1,2}))/;
const QUESTION = /^(?:(?:correction|corrig[ée])\s+(?:de\s+la\s+)?)?question\s*(?:n\s*[°º]\s*)?(\d{1,2})(?!\d)\s*[.:)–-]*\s*(.*)$/i;
// « Q3. », « Q3 Parmi… », « Q n°3 : », « QCM 3 - » : la même annonce, abrégée. Sans signe derrière, il faut une majuscule (« Q10 est un cofacteur » n'en est pas une).
const Q_COURT = /^(?:(?:QCM|QCS|QRM|QRU|Q|Exercice|EXERCICE)\s*\.?\s*(?:[nN]\s*[°º]\s*)?|[nN]\s*[°º]\s*)(\d{1,2})(?!\d)(?:\s*[.:)/°–—-]+\s*(?![\d=<>])|\s+(?=[\p{Lu}«"“])|\s*$)(.*)$/u;
// « 45° » dans une figure et « 37°C » ne sont pas des titres ; « 3°) » et « 3° Parmi… » en sont.
const NUMERO = /^(\d{1,2})(?:\s*([.)]|°\s*\)|°(?=\s*(?!C\b)\p{Lu})|[-–—:/](?=\s*(?:\p{Lu}[\p{L}'’\s]|$)))\s*|\s+[-–]\s+|\s+)(.*)$/u;
// « A. », « A) », « A : », et « A- » suivi d'un blanc ou d'un mot (« D-glucose », « C-terminal », « E-cadhérine » n'en sont pas).
const LETTRE = /^(?:[-–—•▪□☐○●*]\s*)?[([]?\s*([A-E])\s*(?:[.):\]]+|[-–—/](?=\s|\p{Lu}[\p{Ll}'’]|$))\s*(.*)$/u;
const LETTRE_NUE = /^([A-E])\s+(?=[\p{Lu}\d])(.*)$/u; // « C Les cellules… » : le point oublié
// Une question annoncée par « Question » ou « Q ». `ouverte` : on est au milieu d'une question ; « Q1 : 12 » y est un quartile, pas un titre, il faut une vraie phrase.
const annonceQuestion = (t: string, ouverte = false): RegExpExecArray | null => { const m = QUESTION.exec(t); if (m) return m; const c = Q_COURT.exec(t); return c && (!ouverte || mots(c[2]!) > 3) ? c : null; };
const CHIFFRE = /^([1-6])\s*[.)]\s*(.*)$/;
const ESPECE = /^[A-E]\.\s*(?:coli|elegans|albicans|difficile|perfringens|botulinum|cerevisiae|melanogaster|rerio)\b/i;
const LARGE = (t: string): boolean => /^[\p{Lu}\d«"“[(]/u.test(t);

export const MAL_LU = /[\ue000-\uf8ff\ufffd\u0000-\u0008]/; // caractère sans correspondance : le texte n'est pas sûr
const memesMots = /suivante?s?|ci-?(?:dessous|contre|apres|joint)/;
const PARLE_D_UNE_FIGURE = /(?:arbre|figure|schema|image|cliche|photo\w*|graphique|courbe|tableau|gel|electrophoregramme)/;
export const renvoieAUneFigure = (enonce: string): boolean => { const s = sansAccents(enonce); return PARLE_D_UNE_FIGURE.test(s) && memesMots.test(s.replace(/propositions? suivantes?/g, '').replace(/parmi les suivantes/g, '')); };

function joindre(l: Ligne[], retours = false): string {
  if (!l.length) return '';
  const bord = Math.max(...l.map((x) => x.x1));
  let r = '';
  l.forEach((x, i) => { const avant = l[i - 1]; r += !avant ? x.t : /\p{L}-$/u.test(avant.t) ? x.t : retours && avant.x1 < bord - 110 ? `\n${x.t}` : ` ${x.t}`; });
  return r;
}
// Une formule qui laisse ouvert le nombre de bonnes réponses : « laquelle (lesquelles) », « quelle est (quelles sont) celle(s) », « la (les) proposition(s) ». Elle
// l'emporte sur tout, même si une seule réponse est juste (décision de l'utilisateur, 02/01/2027). Ne comptent pas : « patients chez lesquels », « vitesse (s) »,
// et « quels sont » dans l'histoire racontée avant la question.
const JUGE = String.raw`(?:in)?(?:exact|vrai|correct|just|fauss|faux|erron)`, CHOSES = String.raw`(?:propositions?|reponses?|affirmations?|items?|assertions?)`;
const PLURIEL = [
  String.raw`(?<!\b(?:chez|pour|dans|par|parmi|sur|sous|avec|sans|entre|vers|selon|durant|pendant)\s+)\b(?:lesquels|lesquelles)\b`,
  String.raw`\(\s*quel(?:le)?s\s+sont\b`, String.raw`\best\s*[(/]?\s*(?:ou\s+)?sont\b`, String.raw`\bpeut\s*[(/]?\s*(?:ou\s+)?peuvent\b`,
  String.raw`\b(?:quel|quelle|celle|${JUGE}e?)\s?\(\s?s\b`, String.raw`\b(?:${CHOSES}|${JUGE}e?)(?:\(e\))?\(e?s\b`,
  String.raw`\b(?:la|une?)\s*(?:ou|[(/])\s*(?:les|plusieurs)\s*\)?\s+(?:bonnes?\s+)?(?:${CHOSES}|${JUGE})`,
  String.raw`\bquelles\s+${CHOSES}`, String.raw`\bquelles\s+sont\s+(?:celles|les\s+(?:bonnes\s+)?${CHOSES})`, String.raw`\bcelles\s+qui\s+sont\s+${JUGE}`,
  String.raw`\b(?:cochez|selectionnez|indiquez|choisissez|donnez)\s+(?:toutes\s+)?les\s+(?:bonnes\s+)?${CHOSES}`,
].map((x) => new RegExp(x));
const SINGULIER = /laquelle\s+est|(?:quel(?:le)?)\s+est|selectionnez\s+(?:la|l'|l’)|celle\s+qui\s+est/;
export function auPluriel(enonce: string): boolean {
  const s = sansAccents(enonce), fin = s.lastIndexOf('?'), question = (fin < 0 ? s : s.slice(0, fin)).split(/[.?!]\s/).at(-1)!;
  return PLURIEL.some((x) => x.test(s)) || /\bquels?\s+sont\b/.test(question);
}
export const ANNONCE_UNIQUE = 'annoncée à réponse unique, mais plusieurs bonnes réponses';
// Questions lues avant le 02/01/2027 : leur type est corrigé à la lecture de la base, sans rien relire ni réécrire. Mes réponses ne changent pas ; leurs notes,
// toujours calculées d'après la question, suivent.
export function typeCorrige<T extends { type: TypeQuestion; enonce: string; rep: string | null; avis: string[] }>(q: T): T {
  if (q.type !== 'unique' && q.type !== 'multiple') return q;
  if (auPluriel(q.enonce)) return q.type === 'multiple' && !q.avis.includes(ANNONCE_UNIQUE) ? q : { ...q, type: 'multiple', avis: q.avis.filter((x) => x !== ANNONCE_UNIQUE) };
  const s = sansAccents(q.enonce);
  return q.type === 'multiple' && (q.rep?.length ?? 0) < 2 && /lesquelles|quels?\s+sont/.test(s) && SINGULIER.test(s) ? { ...q, type: 'unique' } : q; // pris pour un pluriel à cause de l'histoire
}
export function typeDe(enonce: string, items: Item[], annonces: Annonces, section: TypeQuestion | null, calcul: boolean): TypeQuestion {
  const s = sansAccents(enonce);
  if (items.length && /\d/.test(items[0]!.l)) return 'patron';
  if (!items.length) return 'cause';
  if (auPluriel(enonce)) return 'multiple';
  if (section === 'multiple' || section === 'unique') return section;
  if (SINGULIER.test(s)) return 'unique';
  return annonces.unique || calcul ? 'unique' : 'multiple';
}

const zoneDe = (pages: PageLue[], debut: Repere, fin: Repere | undefined): Zone[] => {
  const z: Zone[] = [];
  const derniere = fin?.p ?? pages.at(-1)!.p;
  for (const g of pages) {
    if (g.p < debut.p || g.p > derniere || g.type === 'scan') continue;
    const haut = g.p === debut.p ? Math.min(g.cadre.haut, debut.haut) : g.cadre.haut;
    const bas = fin && g.p === fin.p ? Math.max(g.cadre.bas, fin.haut) : g.cadre.bas;
    // Serré autour de ce qui est vraiment dessiné entre les deux.
    const dedans: Boite[] = [...g.lignes.map((l) => ({ x0: l.x, x1: l.x1, y0: l.bas, y1: l.haut })), ...g.images, ...g.traits.filter((t) => !(t.y1 - t.y0 > g.hauteur * 0.9))]
      .filter((b) => (b.y0 + b.y1) / 2 < haut && (b.y0 + b.y1) / 2 > bas);
    if (!dedans.length || haut - bas < 6) continue;
    z.push({ p: g.p, x0: Math.max(0, Math.min(...dedans.map((b) => b.x0)) - 8), x1: Math.min(g.largeur, Math.max(...dedans.map((b) => b.x1)) + 8), y0: Math.max(bas, Math.min(...dedans.map((b) => b.y0)) - 4), y1: Math.min(haut, Math.max(...dedans.map((b) => b.y1)) + 3) });
  }
  return z;
};

// Figure d'une question en texte : images et dessins entre l'énoncé et les items. `doute` : mieux vaut montrer toute la question en image.
function figureDe(pages: PageLue[], zones: Zone[], q: Encours): { figures: Zone[]; enonce: Ligne[]; doute: boolean } {
  const boites = zones.flatMap((z) => {
    const g = pages.find((x) => x.p === z.p)!;
    const dans = (b: Boite): boolean => (b.y0 + b.y1) / 2 > z.y0 && (b.y0 + b.y1) / 2 < z.y1;
    const souligne = (b: Boite): boolean => b.y1 - b.y0 < 2.5 && g.lignes.some((l) => b.y1 <= l.y + 2 && b.y0 > l.y - 6 && b.x0 > l.x - 4 && b.x1 < l.x1 + 4);
    const cadre = (b: Boite): boolean => g.lignes.filter((l) => l.y > b.y0 && l.y < b.y1 && l.x > b.x0 && l.x1 < b.x1).length >= 4 && b.x1 - b.x0 > g.largeur * 0.7; // encadrement de toute la question
    return [...g.images.filter(dans), ...g.traits.filter((b) => dans(b) && !souligne(b) && !cadre(b) && (b.x1 - b.x0 > 3 || b.y1 - b.y0 > 3))].map((b) => ({ ...b, p: z.p }));
  });
  if (!boites.length) return { figures: [], enonce: q.enonce, doute: false };
  const parPage = [...new Set(boites.map((b) => b.p))];
  const p = parPage[0]!;
  const f: Zone = { p, x0: Math.min(...boites.map((b) => b.x0)), x1: Math.max(...boites.map((b) => b.x1)), y0: Math.min(...boites.map((b) => b.y0)), y1: Math.max(...boites.map((b) => b.y1)) };
  let doute = parPage.length > 1;
  const surFigure = (l: Ligne): boolean => l.p === p && l.haut > f.y0 && l.bas < f.y1;
  const etiquettes = new Set<Ligne>();
  // Étiquettes de la figure (« I », « II », légendes) : elles vont avec l'image, pas dans l'énoncé.
  for (let k = 0; k < 3; k++) for (const l of q.enonce.slice(1)) {
    if (etiquettes.has(l)) continue;
    const pres = l.p === p && mots(l.t) <= 1 && l.t.length <= 6 && l.haut > f.y0 - 30 && l.bas < f.y1 + 30;
    if (!surFigure(l) && !pres) continue;
    etiquettes.add(l);
    f.x0 = Math.min(f.x0, l.x); f.x1 = Math.max(f.x1, l.x1); f.y0 = Math.min(f.y0, l.bas); f.y1 = Math.max(f.y1, l.haut);
  }
  const phrase = (l: Ligne): boolean => mots(l.t) > 6 && l.cellules.length < 2;
  if ([...etiquettes].some(phrase) || (!!q.enonce[0] && surFigure(q.enonce[0])) || q.items.some((i) => i.lignes.some((l) => surFigure(l) && Math.min(l.haut, f.y1) - Math.max(l.bas, f.y0) > 2))) doute = true;
  const g = pages.find((x) => x.p === p)!;
  return { figures: [{ p, x0: Math.max(0, f.x0 - 6), x1: Math.min(g.largeur, f.x1 + 6), y0: Math.max(g.cadre.bas, f.y0 - 4), y1: Math.min(g.cadre.haut, f.y1 + 4) }], enonce: q.enonce.filter((l) => !etiquettes.has(l)), doute };
}

// Une page scannée, lue par Gemini (domain/lectureAnnales.ts) : ses questions prennent l'année en cours si le bandeau est sur une page d'avant.
// `numero` null : la fin d'une question commencée sur la page d'avant.
export interface QuestionScannee { annee: string | null; numero: number | null; commun: string | null; enonce: string; items: Item[]; figure: boolean; zone: Boite | null }
// calcul : biostatistique et biophysique, questions en images (section 8.4) ; fixe : QE, Séance, colle ou EBC (domain/series.ts), un fichier sans aucune année écrite.
export interface OptionsSujet { calcul: boolean; scans?: Map<number, QuestionScannee[]>; min?: number; fixe?: Bandeau; max?: number }
// Première page d'une série : ce qui vient après la couverture (titre, consignes, grille à remplir). Le plus souvent, rien.
function apresCouverture(g: PageLue): Ligne[] {
  if (g.p !== 1) return g.lignes;
  const t = g.lignes.map((l) => sansAccents(l.t));
  if (t.some((x) => /grille\s+de\s+reponses?/.test(x))) return [];
  const a = g.lignes.findIndex((l) => LETTRE.test(l.t)); // « Nom : » ou « EBC 1 » en pied de la première page : la question au-dessus reste
  const fin = (a < 0 ? t : t.slice(0, a)).map((x) => /^(?:sujets?|enonces?|corriges?|corrections?)(?:\s.{0,12})?$|^(?:nom|groupe)\s*:|^(?:seance|colle|epreuve blanche|examen blanc|ebc)\s*(?:n\s*[°º]?\s*)?\d/.test(x)).lastIndexOf(true);
  return g.lignes.slice(fin + 1);
}
// Consignes d'un examen (« Instructions générales », « vérifiez que votre cahier comporte bien 25 pages »), sur une page à elles ou juste au-dessus de la question 1 :
// « 25 pages » ou « 1. Éteignez vos téléphones » y passaient pour des questions, et la vraie question 1 devenait la 25. Elles vont du premier signe sûr jusqu'à la
// question attendue : la 1 au début, sinon celle qui suit la dernière. Rend les lignes à ignorer ; série seulement.
const CONSIGNE_SURE = /^(?:instructions?|consignes?)(?:\s+(?:generales?|importantes?|particulieres?|de reponses?|pour l['’]epreuve|de l['’]epreuve|(?:a lire|aux?) .{0,30}))*\s*:?$|(?:verifi|assur)\p{L}*\b.*\b(?:cahier|livret|fascicule|votre\s+(?:sujet|epreuve))\b|\b(?:cahier|livret|fascicule|sujet)\b.*\b(?:comporte|contient|comprend|compte)\b.*\bpages?\b|\b(?:cahier|livret|fascicule)\b.*\bcomporte(?:\s+bien)?$|\bpages?\b.*numerotees?\s+de\s+\d/u;
const CONSIGNE_POSSIBLE = /telephone|calculatrice|montres? connectee|stylo|feutre|crayon|feuille|grille|brouillon|surveillant|anonymat|cahier|livret|fascicule|bareme|points? negatif|duree de l|composition|copie|salle|document/;
const numeroDe = (l: Ligne): number | null => { const q = annonceQuestion(l.t), m = q ?? NUMERO.exec(l.t); return m && (q || m[2] || LARGE(m[3]!)) ? Number(m[1]) : null; };
export function lignesDeConsignes(lignes: readonly Ligne[], auMilieu: boolean): Set<Ligne> {
  const ignorees = new Set<Ligne>();
  const lettre = (l: Ligne | undefined): string | null => (l && (LETTRE.exec(l.t)?.[1] ?? null)) ?? null;
  // Le premier item A suivi d'un item B : une vraie question, pas une consigne.
  const itemA = (de: number): number => { for (let i = de; i < lignes.length; i++) if (lettre(lignes[i]) === 'A' && (/\bB\s*[.):]/.test(lignes[i]!.t) || lignes.slice(i + 1, i + 12).find((l) => lettre(l)) && lettre(lignes.slice(i + 1, i + 12).find((l) => lettre(l))) === 'B')) return i; return -1; };
  // La question `n` avant l'item A. Une liste « 1. 2. 3. » commence aussi par 1 : si un « 2. » vient avant le « 1. » suivant, c'était elle, pas la question.
  const question = (n: number, de: number, a: number): number => {
    let c = -1, suite = false;
    for (let i = Math.max(0, de); i < a; i++) {
      const k = numeroDe(lignes[i]!), s = sansAccents(lignes[i]!.t);
      if (k === n + 1) suite = true;
      if (k !== n || CONSIGNE_SURE.test(s) || (CONSIGNE_POSSIBLE.test(s) && !/\?|proposition|suivant/.test(s))) continue;
      if (c < 0 || suite) { c = i; suite = false; }
    }
    // Les données communes écrites au-dessus d'elle sont à elle.
    for (let i = de; i < c; i++) { const m = COMMUNES.exec(sansAccents(lignes[i]!.t)); if (m && Number(m[1] ?? m[3]) === n) return i; }
    return c;
  };
  const oter = (de: number, a: number): void => { for (let i = de; i < a; i++) ignorees.add(lignes[i]!); };
  const premier = itemA(0);
  if (premier < 0) return ignorees;
  let sure = -1;
  for (let i = 0; i < premier; i++) if (CONSIGNE_SURE.test(sansAccents(lignes[i]!.t))) sure = i;
  const une = question(1, sure + 1, premier);
  // Sans signe sûr, la question 1 suffit (« 25 QCM » au-dessus d'elle), sauf si ce « 1. » est une liste, ou si une vraie question est au-dessus.
  const avant = lignes.slice(0, Math.max(0, une)), liste = lignes.slice(Math.max(0, une) + 1, premier).some((l) => numeroDe(l) === 2);
  if (sure >= 0 || !(liste || avant.some((l) => QUESTION.test(l.t) || /\?|proposition/.test(l.t)))) oter(0, une >= 0 ? une : sure + 1);
  if (!auMilieu) return ignorees;
  for (let i = premier + 1; i < lignes.length; i++) {
    if (!CONSIGNE_SURE.test(sansAccents(lignes[i]!.t))) continue;
    // Seulement entre deux questions : rien n'a commencé depuis le dernier item.
    let j = i - 1;
    while (j > 0 && !lettre(lignes[j])) j--;
    const memePage = lignes.findIndex((l) => l.p === lignes[i]!.p), debut = Math.max(j + 1, memePage), a = itemA(i);
    if (lettre(lignes[j]) !== 'E' || lignes.slice(j + 1, i).some((l) => QUESTION.test(l.t))) continue;
    let n = 0;
    for (let k = j; k >= 0 && !n; k--) if (!ignorees.has(lignes[k]!)) n = numeroDe(lignes[k]!) ?? 0;
    const fin = a < 0 ? lignes.length : question(n + 1, i + 1, a);
    oter(debut, fin < 0 ? i + 1 : fin);
    if (fin > i) i = fin;
  }
  return ignorees;
}
// Pages en image d'une série à faire lire : toutes si aucune question n'est tapée ; sinon seulement là où il manque des numéros. Un formulaire, une table ou une
// page d'instructions au milieu de questions qui se suivent n'est pas une question.
// `max` : le dernier numéro de l'autre document (sujet ou corrigé). S'il va plus loin, les images de la fin portent peut-être la suite.
export function scansUtiles(pages: readonly PageLue[], tapees: readonly { p: number; n: number }[], max = 0): number[] {
  const scans = pages.filter((g) => g.type === 'scan').map((g) => g.p);
  return !tapees.length ? scans : scans.filter((p) => {
    const avant = Math.max(0, ...tapees.filter((x) => x.p <= p).map((x) => x.n)), apres = tapees.filter((x) => x.p > p).map((x) => x.n);
    return apres.length ? Math.min(...apres) > avant + 1 : max > avant;
  });
}

export function lireSujet(pages: PageLue[], o: OptionsSujet): SujetLu {
  const avis: string[] = [];
  const annonces: Annonces = { unique: false, patron: false, cause: false };
  const fixe = o.fixe ?? null;
  let filiere: Filiere | null = null, b: Bandeau | null = fixe, section: TypeQuestion | null = null;
  let q: Encours | null = null, commun: Commun | null = null, dansCommun = false, dansConsignes = false;
  let preambule: Ligne[] = [];
  let consignes: number | null = null, formulaire: number | null = null, sansAnnee = 0;
  const finies: Encours[] = [], communs: Commun[] = [];
  const scannees: { b: Bandeau; x: QuestionScannee & { numero: number }; zones: Zone[] }[] = [];
  const consignesIgnorees = fixe ? lignesDeConsignes(pages.filter((g) => !o.scans?.has(g.p)).flatMap(apresCouverture), true) : new Set<Ligne>();
  const attendues = (): boolean => !b || b.annee >= (o.min ?? 0); // après la dernière année utile, une page scannée n'est pas lue, et ce n'est pas un défaut

  const haut = (g: PageLue, l: Ligne): number => Math.max(l.haut, ...g.traits.filter((t) => t.y0 <= l.y + 2 && t.y1 >= l.haut - 2 && t.y1 - t.y0 < 40 && t.y1 - t.y0 > 5 && t.x0 <= l.x && t.x1 >= l.x1).map((t) => t.y1)) + 2;
  const fermer = (r: Repere): void => {
    if (q && !q.fin) { q.fin = r; finies.push(q); }
    if (dansCommun && commun && !commun.fin) commun.fin = r;
    q = null; dansCommun = false;
  };
  const complete = (): boolean => !!q && q.items.length >= 5;
  const ouvrir = (g: PageLue, l: Ligne, n: number, reste: string): void => {
    const debut = preambule[0] ?? l;
    const gd = pages.find((x) => x.p === debut.p) ?? g;
    fermer({ p: debut.p, haut: haut(gd, debut) });
    q = { b: b!, n, x: l.x, enonce: reste ? [{ ...l, t: reste }] : [], items: [], debut, preambule, commun: commun && n >= commun.de && n <= commun.a ? commun : null, section };
    preambule = [];
  };
  // Cinq réponses sur une seule ligne : « A) 3   B) 6   C) 12 ».
  const plusieurs = (l: Ligne): Ligne[] => (l.cellules.length > 1 && l.cellules.every((c, i) => i === 0 || LETTRE.test(c.t)) && LETTRE.test(l.cellules[0]!.t) ? l.cellules.map((c) => ({ ...l, x: c.x, x1: c.x1, t: c.t, cellules: [c] })) : [l]);

  const annonceDe = (s: string): TypeQuestion | null => /patron/.test(s) && /question/.test(s) && s.length < 90 ? 'patron' : /cause\s+a\s+effet/.test(s) && s.length < 90 ? 'cause' : /questions?\s+a\s+(?:reponse|choix)\s+unique/.test(s) || (fixe && /complement\s+simple|une\s+seule\s+reponse\s+(?:est\s+)?(?:possible|exacte)/.test(s)) ? 'unique' : /questions?\s+a\s+choix\s+multiples?/.test(s) ? 'multiple' : null;
  // `suite` : la ligne d'après. Une année seule juste au-dessus d'un début de question est toujours un bandeau, jamais la suite d'un énoncé.
  const traiter = (g: PageLue, l: Ligne, apres: readonly Ligne[]): void => {
    const suite = apres[0];
    const s = sansAccents(l.t);
    const f = fixe ? null : lireFiliere(l.t);
    const enCause = !!q && !q.items.length && !/\bcar\b/.test(sansAccents(joindre(q.enonce)));
    if (f === 'las' && g.p === 1 && !b && !finies.length) return; // « LAS-2 » sur la couverture : il y a aussi des questions PASS dedans
    const avantQuestion = !!suite && (!!annonceQuestion(suite.t) || COMMUNES.test(sansAccents(suite.t)) || (NUMERO.exec(suite.t)?.[2] !== undefined && /\?|proposition|laquelle|lesquelles/.test(sansAccents(suite.t))));
    if (fixe && ANNEE_SCOLAIRE.test(l.t)) return;
    const nouvelle = !fixe && (SUPPLEMENTAIRES.test(s) || (ANNEE_SCOLAIRE.test(l.t) && (avantQuestion || !q)));
    if (f || nouvelle) { fermer({ p: l.p, haut: haut(g, l) }); preambule = []; filiere = f ?? (SUPPLEMENTAIRES.test(s) ? null : filiere); b = null; section = null; commun = null; return; }
    const nb = fixe || (enCause && !avantQuestion && q!.enonce.length && l.x > q!.x + 2 && !/[?:.]$/.test(q!.enonce.at(-1)!.t)) ? null : lireBandeau(l.t, filiere);
    if (nb) { fermer({ p: l.p, haut: haut(g, l) }); preambule = []; b = nb; section = null; commun = null; dansConsignes = false; return; }
    // Consignes (« Questions à patron de réponses ») : en tête du sujet, ou en tête d'une section.
    const t = annonceDe(s);
    if (t) {
      if (t !== 'multiple') annonces[t] = true;
      if (b && !(fixe && !q && !finies.length && g.p === 1)) { fermer({ p: l.p, haut: haut(g, l) }); section = t; } else consignes ??= l.p;
      dansConsignes = true;
      return;
    }
    if (/^annales\s+classees/.test(s)) { fermer({ p: l.p, haut: haut(g, l) }); return; }
    if (!b) { if (annonceQuestion(l.t) || (NUMERO.test(l.t) && /laquelle|lesquelles/.test(s))) sansAnnee++; return; }
    const c = COMMUNES.exec(s);
    if (c) {
      fermer({ p: l.p, haut: haut(g, l) });
      preambule = [];
      commun = { de: Number(c[1] ?? c[3]), a: Number(c[2] ?? c[4]), lignes: [l] };
      communs.push(commun);
      dansCommun = true; dansConsignes = false;
      return;
    }
    // Dans des données communes à 16 et 17, « 80. » est la fin d'une phrase coupée : seuls 16 et 17, ou une vraie phrase, ouvrent une question.
    const attendue = (n: number): boolean => !dansCommun || (n >= commun!.de && n <= commun!.a);
    const court = annonceQuestion(l.t), mq = annonceQuestion(l.t, (!!q && !complete()) || dansCommun) ?? (dansCommun && court && attendue(Number(court[1])) ? court : null);
    if (mq) { dansConsignes = false; ouvrir(g, l, Number(mq[1]), mq[2]!); return; }
    const mn = NUMERO.exec(l.t);
    if (mn && Number(mn[1]) >= 1 && Number(mn[1]) <= 80) {
      const n = Number(mn[1]), point = !!mn[2], reste = mn[3]!;
      if (!q) { if ((point || LARGE(reste)) && (attendue(n) || (/^[\p{Lu}«"“]/u.test(reste) && mots(reste) > 3))) { dansConsignes = false; ouvrir(g, l, n, reste); return; } } else {
        const attendu = q.items.length ? (/\d/.test(q.items[0]!.l) ? q.items.length + 1 : null) : q.enonce.length ? 1 : null;
        const commeUnItem = point && attendu === n && n <= 5 && !(q.items.length >= 4 && Math.abs(l.x - q.x) < 6 && Math.abs(l.x - q.items[0]!.x) > 6);
        if (!commeUnItem) {
          const aGauche = l.x <= q.x + 10;
          if (complete() ? (point && (reste ? LARGE(reste) || n > q.n : aGauche)) || (LARGE(reste) && aGauche && n > q.n && /^\p{Lu}/u.test(reste)) : q.items.length || !enCause || annonces.cause ? point && LARGE(reste) && aGauche && n > q.n : false) { ouvrir(g, l, n, reste); return; }
        }
      }
    }
    if (q) {
      const items = q.items;
      // Point oublié : seulement la lettre attendue, alignée sur les autres items (ou, pour A, suivie d'un B).
      const nue = LETTRE_NUE.exec(l.t), memePlaceQue = (x: Ligne): boolean => Math.abs(x.x - l.x) < 6;
      const oubli = nue && !ESPECE.test(l.t) && (items.length ? Math.abs(items[0]!.x - l.x) < 6 && nue[1] === 'ABCDE'[items.length] : nue[1] === 'A' && q.enonce.length > 0 && apres.slice(0, 6).some((x) => memePlaceQue(x) && (LETTRE.exec(x.t) ?? LETTRE_NUE.exec(x.t))?.[1] === 'B'));
      const ml = ESPECE.test(l.t) ? null : LETTRE.exec(l.t) ?? (oubli ? nue : null);
      if (ml) {
        const lettres = items.length > 0 && /[A-E]/.test(items[0]!.l);
        const suivante = 'ABCDE'[lettres ? items.length : 0];
        if (ml[1] === suivante && (!lettres || Math.abs(l.x - items[0]!.x) < 14 || l.cellules.length === 1)) {
          if (!lettres && items.length) { q.enonce.push(...items.flatMap((i) => i.lignes)); items.length = 0; } // une liste 1, 2, 3 dans l'énoncé
          items.push({ l: ml[1]!, lignes: [{ ...l, t: ml[2]! }], x: l.x });
          return;
        }
      }
      const mc = CHIFFRE.exec(l.t);
      if (mc && (items.length ? /\d/.test(items[0]!.l) && Number(mc[1]) === items.length + 1 : mc[1] === '1' && q.enonce.length)) { items.push({ l: mc[1]!, lignes: [{ ...l, t: mc[2]! }], x: l.x }); return; }
      const dernier = items.at(-1);
      // Après le dernier item, un texte plus à gauche que les lettres : ce n'est plus un item, c'est le début de la question suivante.
      if (dernier && complete() && (l.x < dernier.x - 4 || preambule.length)) { preambule.push(l); return; }
      (dernier ? dernier.lignes : q.enonce).push(l);
      return;
    }
    if (dansCommun) { commun!.lignes.push(l); return; }
    if (!dansConsignes && !(fixe && !finies.length)) preambule.push(l); // rien avant la première question d'une série : c'est encore la couverture
  };

  for (const g of pages) {
    const scan = o.scans?.get(g.p);
    if (g.type === 'scan' && !scan && fixe) { if (!finies.length && !q) formulaire ??= g.p; continue; }
    if (g.type === 'scan' && !scan) { if (!b && !finies.length) formulaire ??= g.p; else if (attendues()) avis.push(`page ${g.p} : image pas encore lue`); continue; }
    if (scan) {
      fermer({ p: g.p, haut: g.hauteur });
      for (const x of scan) {
        b = (x.annee ? lireBandeau(x.annee, filiere) : null) ?? b;
        const zone: Zone = { p: g.p, ...(x.zone ?? { x0: 0, y0: 0, x1: g.largeur, y1: g.hauteur }) }, avant = scannees.at(-1);
        if (fixe && !x.items.length && CONSIGNE_SURE.test(sansAccents(x.enonce))) continue; // des consignes prises pour une question
        if (x.numero === null) { if (avant) Object.assign(avant, { x: { ...avant.x, enonce: [avant.x.enonce, x.enonce].filter(Boolean).join(' '), items: [...avant.x.items, ...x.items.filter((i) => !avant.x.items.some((y) => y.l === i.l))], figure: avant.x.figure || x.figure }, zones: [...avant.zones, zone] }); continue; }
        if (b) scannees.push({ b, x: { ...x, numero: x.numero }, zones: [zone] }); else sansAnnee++;
      }
      continue;
    }
    const lignes = fixe ? apresCouverture(g) : g.lignes;
    for (const [i, brute] of lignes.entries()) {
      if (consignesIgnorees.has(brute)) { fermer({ p: brute.p, haut: haut(g, brute) }); preambule = []; const a = annonceDe(sansAccents(brute.t)); if (a === 'unique' || a === 'patron' || a === 'cause') annonces[a] = true; continue; }
      for (const l of plusieurs(brute)) traiter(g, l, i + 1 < lignes.length ? lignes.slice(i + 1, i + 9) : pages.find((x) => x.p > g.p)?.lignes.slice(0, 8) ?? []);
    }
  }
  const dernierePage = pages.at(-1);
  if (dernierePage) fermer({ p: dernierePage.p, haut: dernierePage.cadre.bas });
  if (sansAnnee) avis.push(`${sansAnnee} question${sansAnnee > 1 ? 's' : ''} sans année au-dessus`);

  const questions: QuestionSujet[] = finies.map((e) => {
    const gd = pages.find((x) => x.p === e.debut.p)!;
    const zones = zoneDe(pages, { p: e.debut.p, haut: haut(gd, e.debut) }, e.fin);
    const f = o.calcul ? { figures: [], enonce: e.enonce, doute: false } : figureDe(pages, zones, e);
    const items = e.items.map((i) => ({ l: i.l, t: joindre(i.lignes) }));
    const enonce = joindre([...e.preambule, ...f.enonce], true);
    const c = e.commun && e.commun.lignes.length ? e.commun : null;
    // Une figure à côté des propositions les mélange (« A. » disparaît dans une ligne) : la question est montrée en image, ses cinq lettres y sont.
    const melangees = o.calcul && !items.length && !/\bcar\b/.test(sansAccents(enonce)) && e.enonce.some((l) => /^E\s*[.)]/.test(l.t)) && e.enonce.filter((l) => LETTRE.test(l.t)).length >= 3;
    const type = typeDe(enonce, melangees ? [{ l: 'A', t: '' }] : items, annonces, e.section, o.calcul);
    const signaux: string[] = [];
    if (!melangees && items.length !== 5 && !(type === 'cause' && /\bcar\b/.test(sansAccents(enonce))) && !(type === 'patron' && items.length === 4)) signaux.push(items.length ? `${items.length} items lus au lieu de 5` : 'aucun item lu');
    const texte = enonce + items.map((i) => i.t).join(' ');
    const g0 = c && pages.find((x) => x.p === c.lignes[0]!.p)!;
    const zonesCommun = c ? zoneDe(pages, { p: c.lignes[0]!.p, haut: haut(g0!, c.lignes[0]!) }, c.fin) : [];
    const communAvecFigure = !o.calcul && zonesCommun.some((z) => pages.find((x) => x.p === z.p)!.images.some((im) => im.y0 < z.y1 && im.y1 > z.y0));
    const figureAbsente = !f.figures.length && !communAvecFigure && renvoieAUneFigure(enonce);
    return { b: e.b, n: e.n, type, enonce, items, commun: c ? joindre(c.lignes.slice(1), true) || joindre(c.lignes) : null, zones, zonesCommun, figures: f.figures, gemini: false,
      image: o.calcul || f.doute || figureAbsente || communAvecFigure || MAL_LU.test(texte) || signaux.length > 0 || items.some((i) => !i.t), avis: signaux };
  });
  for (const { b: bs, x, zones } of scannees) {
    const type = typeDe(x.enonce, x.items, annonces, null, o.calcul);
    questions.push({ b: bs, n: x.numero, type, enonce: x.enonce, items: x.items, commun: x.commun, zones, zonesCommun: [], figures: [], image: o.calcul || x.figure, gemini: true,
      avis: x.items.length !== 5 && type !== 'cause' && !(type === 'patron' && x.items.length === 4) ? [`${x.items.length} items lus au lieu de 5`] : [] });
  }
  // Dans l'ordre du sujet : une page scannée au milieu de pages tapées garde sa place, sinon ses questions passeraient pour mal numérotées.
  questions.sort((a, b) => (a.zones[0]?.p ?? 0) - (b.zones[0]?.p ?? 0));
  if (fixe) for (const p of scansUtiles(pages, finies.map((e) => ({ p: e.debut.p, n: e.n })), o.max)) if (!o.scans?.has(p)) avis.push(`page ${p} : image pas encore lue`);
  return { questions, avis, consignes, formulaire: finies.length ? formulaire : null, ...(fixe ? { serie: true as const } : {}) };
}

// ---- corrigé --------------------------------------------------------------------------------------------------------------------------------------
// justes : question à patron, la liste écrite à côté ou sous la lettre (« E (1,3,5) » : '135'). vide : « Q9 : - », le corrigé n'en donne aucune. illisible : le texte d'une case pas comprise.
export interface ReponseGrille { b: Bandeau; n: number; rep: string; annulee: boolean; gemini?: true; justes?: string; vide?: true; illisible?: string }
// dite : les lettres annoncées, à la fin d'une explication, ou pour la question entière (`entiere` : « Réponse(s) : ABCD » seul sur sa ligne) ; sansMot : items dont la correction est écrite sans le mot VRAI ni FAUX.
export interface DetailCorrige { b: Bandeau; n: number; vf: Record<string, boolean>; just: Record<string, string>; zones: Zone[]; gemini: boolean; dite?: string; entiere?: true; sansMot?: string[] }
export interface CorrigeLu { grille: ReponseGrille[]; details: DetailCorrige[]; avis: string[] }
const CASE = /^(?:Q(?:uestion|CM|CS|RM|RU)?\s*\.?\s*(?:n\s*[°º]\s*)?)?(\d{1,2})\s*[:.)=‐‑‒–—−-]*\s*((?:[A-E][\s,]*){1,5}|annul[ée]e)?\s*(?:\((.*)\))?$/i;
const CASE_VIDE = /^Q\D{0,12}\d{1,2}\s*[:.)=]?\s*[‐‑‒–—−-]+$/i;
// « 5. ACE », « 5 ACE » : seulement sous une année et sur une page sans VRAI ni FAUX (`large`), sinon ce pourrait être autre chose.
const estCase = (t: string, large = false): boolean => /^Q/i.test(t) ? /^Q(?:uestion|CM|CS|RM|RU)?\s*\.?\s*(?:n\s*[°º]\s*)?\d/i.test(t) : /^\d{1,2}\s*:\s*[A-E]{1,5}$/.test(t) || (large && /^\d{1,2}\s*[.)=–—-]*\s*[A-E]{1,5}$/.test(t));

// « (1,3,5) », « (1) » : la suite de la case au-dessus (propositions justes d'un patron de réponses), jamais un en-tête (« 2024 (2) » se lit comme une année).
const LISTE = /^\(\s*[1-5](?:\s*[,;.\s]\s*[1-5])*\s*[,;.]?\s*\)$/;
const chiffres = (t: string): string => [...new Set(t.replace(/[^1-5]/g, ''))].sort().join('');
// La grille se lit par colonnes : chaque « Q5 : ACE » prend l'année écrite au-dessus d'elle. « PASS / PACES », « Juin / Mai », « 2nde édition » : sur leur propre ligne.
export function lireGrille(pages: PageLue[], fixe: Bandeau | null = null): { grille: ReponseGrille[]; pages: Set<number>; avis: string[] } {
  const grille: ReponseGrille[] = [], lues = new Set<number>(), avis: string[] = [];
  const centre = (c: Cellule): number => (c.x + c.x1) / 2;
  for (const g of pages) {
    if (g.type !== 'texte') continue;
    const annoncee = g.lignes.some((l) => /tableau.{0,6}reponses/.test(sansAccents(l.t)));
    // Deux colonnes serrées se touchent parfois (« 2018 2017 ») : chaque année et chaque « Q5 » recommence une case, à sa vraie place.
    const placees = g.lignes.map((l) => ({ y: l.y, l: l.cellules.flatMap((c): Cellule[] => {
      const r: Cellule[] = [];
      for (const m of c.m ?? [c]) { const d = r.at(-1); if (d && !/^\s*(?:Q\s*\d|20\d\d)/i.test(m.t) && !(/^\s*\(/.test(m.t) && LISTE.test(propre(d.t)))) { d.t += m.t; d.x1 = m.x1; } else r.push({ x: m.x, x1: m.x1, t: m.t }); }
      return r.map((x) => ({ ...x, t: propre(x.t) }));
    }).flatMap((c): Cellule[] => {
      const t = c.t.split(/^\(\s*[1-5]/.test(c.t) ? /(?<=\))\s*(?=\(\s*[1-5])|\s+(?=Q\s*\d|20\d\d)/i : /\s+(?=Q\s*\d|20\d\d)/i);
      return t.length < 2 ? [c] : t.map((x, i) => ({ t: x, x: c.x + ((c.x1 - c.x) * i) / t.length, x1: c.x + ((c.x1 - c.x) * (i + 1)) / t.length }));
    }) }));
    const listes = placees.flatMap((p) => p.l.filter((c) => LISTE.test(c.t)).map((c) => ({ c, y: p.y })));
    const lignes = placees.map((p) => ({ y: p.y, l: p.l.filter((c) => !LISTE.test(c.t)) }));
    const posees: { r: ReponseGrille; c: Cellule; y: number }[] = [];
    const large = !g.lignes.some((l) => lireVraiFaux(l.t).length) && lignes.some((p) => p.l.some((c) => !!lireBandeau(c.t)));
    const cases = lignes.flatMap((p) => p.l).filter((c) => estCase(c.t, large) && CASE.exec(c.t)?.[2]);
    if (cases.length < (annoncee || large ? 1 : 3)) continue;
    lues.add(g.p);
    let entetes: { c: Cellule; seule: boolean }[] = [];
    let reponsesVues = false;
    for (const { y, l } of lignes) {
      const rep = l.filter((c) => estCase(c.t, large));
      if (!rep.length) {
        const e = l.filter((c) => lireBandeau(c.t) || lireBandeau(`2024 ${c.t}`) || ANNEE_SCOLAIRE.test(c.t));
        if (!e.length) continue;
        if (reponsesVues) { entetes = []; reponsesVues = false; }
        entetes.push(...e.map((c) => ({ c, seule: e.length === 1 && !!lireFiliere(c.t) })));
        continue;
      }
      reponsesVues = true;
      for (const c of rep) {
        const m = CASE.exec(c.t);
        const annee = entetes.filter((e) => /20\d\d/.test(e.c.t)).sort((a, b) => Math.abs(centre(a.c) - centre(c)) - Math.abs(centre(b.c) - centre(c)))[0];
        const autres = entetes.filter((e) => e !== annee && !/20\d\d/.test(e.c.t) && (e.seule || Math.abs(centre(e.c) - centre(c)) < 28));
        const b = fixe ?? (annee && lireBandeau([annee.c.t, ...autres.map((e) => e.c.t)].join(' ')));
        const k = Number(/\d{1,2}/.exec(c.t)?.[0]);
        if (b && CASE_VIDE.test(c.t)) { grille.push({ b, n: k, rep: '', annulee: false, vide: true }); continue; }
        if (b && k && !m) { grille.push({ b, n: k, rep: '', annulee: false, illisible: c.t }); continue; }
        if (!m || !b) { avis.push(`grille, page ${g.p} : « ${c.t} » pas comprise`); continue; }
        const annulee = /annul/i.test(`${m[2] ?? ''} ${m[3] ?? ''}`);
        const lettres = /annul/i.test(m[2] ?? '') ? '' : [...new Set((m[2] ?? '').toUpperCase().replace(/[^A-E]/g, ''))].sort().join('');
        if (!lettres && !annulee) { grille.push({ b, n: Number(m[1]), rep: '', annulee: false, illisible: c.t }); continue; }
        const r: ReponseGrille = { b, n: Number(m[1]), rep: lettres, annulee, ...(lettres.length === 1 && LISTE.test(`(${m[3] ?? ''})`) ? { justes: chiffres(m[3]!) } : {}) };
        posees.push({ r, c, y });
        grille.push(r);
      }
    }
    // À sa droite sur la même ligne, sinon juste au-dessus, dans la même colonne. Sans case au-dessus : ignorée, elle ne change aucune réponse.
    for (const x of listes) {
      const pres = posees.filter((p) => p.r.rep.length === 1 && !p.r.justes && (Math.abs(p.y - x.y) < 3 ? x.c.x >= p.c.x1 - 2 && x.c.x - p.c.x1 < 30 : p.y > x.y && p.y - x.y < 40 && (Math.abs(centre(p.c) - centre(x.c)) < 30 || (x.c.x < p.c.x1 && x.c.x1 > p.c.x))))
        .sort((a, b) => a.y - b.y || Math.abs(centre(a.c) - centre(x.c)) - Math.abs(centre(b.c) - centre(x.c)))[0];
      if (pres) pres.r.justes = chiffres(x.c.t);
    }
  }
  return { grille, pages: lues, avis };
}

// « A. VRAI », « B : FAUX : justification », « C. Vrai. », « A. FAUX, B. VRAI et E. FAUX : … », « A, C. Faux », « B. Vrai / D. Faux », « A. FAUX*** », et les fautes de
// frappe courantes (« VRA »).
const VF = /^(?:[-–—•▪□☐○●*]\s*)?[([]?([A-E1-5](?:\s*(?:,|;|&|\/|et)\s*[A-E1-5])*)\s*[.:)\]=\-–—]*\s*[.:)\]=\-–—\s]\s*\(?(vrai?|faux?|(?:in)?exacte?)(?![\p{L}])\)?\s*\**\s*[.:,–-]*\s*/iu;
// Les mêmes dites autrement : « Items A et C : Vrai », « A est fausse », « D. Son noyau est central : FAUX ». Le verdict doit être seul à sa place : « A. Fausse couche… » n'en est pas un.
const LES_ITEMS = /^(?:(?:les?|la)\s+)?(?:items?|propositions?|r[ée]ponses?|affirmations?)\s+(?=[A-E]\b)/i;
const EST_VF = /^([A-E](?:\s*(?:,|&|\/|et)\s*[A-E])*)\s*[.:)]?\s*(?:(?:est|sont)\s+(?:donc\s+)?|[.:)=→–-]\s*)(vraie?s?|fausses?|faux|(?:in)?exacte?s?|(?:in)?correcte?s?)\s*(?:[.:,;–-]\s*|$)/iu;
const VF_A_LA_FIN = /^[([]?([A-E])\s*[.):\]]\s*(.{8,}?)\s*(?:[:→=–-]\s*|[.]\s+|\()(VRAIE?|FAUX|FAUSSE)\)?\s*\.?$/u;
// « C. Rep : elle n'est pas présente » : la correction écrite à la place du mot FAUX.
const SANS_MOT = /^[([]?([A-E])\s*[.):\]-]+\s*(?:r[ée]p(?:onse)?|correction|corrig[ée])\s*[.:]+\s*(?=\S)(.*)$/iu;
// « … soit la réponse C », « donc réponses A et D. », « (fin du calcul, réponse A) » : la réponse dite en toutes lettres à la fin d'une explication.
const CONCLUSION = /(?:[,→(]|=>|(?:^|[\s(,;:=→])(?:soit|donc|d['’]où|c['’]est(?:\s+donc)?|est(?:\s+donc)?|sont(?:\s+donc)?))\s*(?:bien\s+)?(?:(?:la|les)\s+)?(?:bonnes?\s+)?r[ée]ponses?\s*:?\s*([A-E](?:\s*(?:,|et|&|\/)\s*[A-E])*)\s*[).]*$/iu;
const PAS_ELLE = /\b(?:pas|non|ni|sauf|exclu\p{L}*|elimin\p{L}*|ecart\p{L}*|faux|fausses?|inexactes?|impossible)\b/u;
const enLettres = (t: string): string => [...new Set(t.replace(/\bet\b/gi, ' ').toUpperCase().replace(/[^A-E]/g, ''))].sort().join('');
export function lireConclusion(t: string): string | null { const m = CONCLUSION.exec(t.normalize('NFC')); return m && !PAS_ELLE.test(sansAccents(t.slice(0, m.index + 1).split(/[,.;]/).at(-1)! + t.slice(m.index + 1))) ? enLettres(m[1]!) : null; }
export function lireVraiFaux(t: string): { l: string; v: boolean }[] & { reste?: string } {
  const r: { l: string; v: boolean }[] & { reste?: string } = [];
  let s = t.replace(LES_ITEMS, '');
  for (;;) {
    const m = VF.exec(s) ?? EST_VF.exec(s);
    if (!m) break;
    for (const l of new Set(m[1]!.toUpperCase().split(/\s*(?:,|;|&|\/|ET)\s*/))) r.push({ l, v: /^[vec]/i.test(m[2]!) });
    s = s.slice(m[0].length).replace(/^(?:et|,|;|\/)\s*(?=[A-E1-5](?:\s*(?:,|et)\s*[A-E1-5])*\s*[.:)])/i, '');
  }
  const fin = r.length ? null : VF_A_LA_FIN.exec(s);
  if (fin) { r.push({ l: fin[1]!, v: fin[3]!.startsWith('V') }); s = ''; }
  r.reste = r.length ? s : t;
  return r;
}
// « Réponses : AD », « Réponse D », « Réponse : E » : les lettres annoncées pour la question entière (séries seulement).
const REPONSE = /^R[ée]ponses?(?:\(s\))?\s*(?:exactes?|justes?|correctes?|attendues?)?\s*[:=]?\s*([A-E](?:\s*(?:[,;/&+-]|et)?\s*[A-E])*)\s*\.?$/i;
export const lireReponse = (t: string): string | null => { const m = REPONSE.exec(t.normalize('NFC')); return m ? [...new Set(m[1]!.replace(/\bet\b/gi, ' ').toUpperCase().replace(/[^A-E]/g, ''))].sort().join('') : null; };
const TITRE_ET_REPONSE = /^(?:q(?:uestion)?\s*)?(?:n\s*[°º]\s*)?(\d{1,2})\s*[.:)–-]*\s+(?=r[ée]ponses?\b)/i; // « 3. Réponse B » sur une seule ligne
export interface PageCorrigeScannee { grille: { annee: string; numero: number; reponses: string; annulee?: true }[]; questions: { annee: string | null; numero: number | null; vf: Record<string, boolean>; just: Record<string, string>; zone: Boite | null; rep?: string }[] }

// `connues` : les questions du sujet. Un nombre seul sur sa ligne n'est un titre que si le sujet a cette question cette année-là.
export function lireCorrige(pages: PageLue[], connues: { b: Bandeau; n: number; enonce?: string }[] | null, scans: Map<number, PageCorrigeScannee> = new Map(), min = 0, fixe: Bandeau | null = null): CorrigeLu {
  const g0 = lireGrille(pages, fixe);
  const avis = [...g0.avis];
  const grille = [...g0.grille];
  interface EnDetail { b: Bandeau; n: number; debut: Repere; fin?: Repere; vf: Record<string, boolean>; just: Record<string, Ligne[]>; dernier: Ligne[] | null; dites: string[]; sansMot: string[]; entiere: string | null }
  const faits: EnDetail[] = [];
  const scannes: DetailCorrige[] = [];
  let filiere: Filiere | null = null, b: Bandeau | null = fixe, d: EnDetail | null = null;
  const fermer = (r: Repere): void => { if (d) { d.fin = r; faits.push(d); } d = null; };
  const haut = (g: PageLue, l: Ligne): number => Math.max(l.haut, ...g.traits.filter((t) => t.y0 <= l.y + 2 && t.y1 >= l.haut - 2 && t.y1 - t.y0 < 40 && t.y1 - t.y0 > 5 && t.x0 <= l.x && t.x1 >= l.x1).map((t) => t.y1)) + 2;
  const consignesIgnorees = fixe ? lignesDeConsignes(pages.filter((g) => !scans.has(g.p)).flatMap(apresCouverture), false) : new Set<Ligne>();
  const ici = (n: number): boolean => !connues || !b || connues.some((c) => c.n === n && c.b.annee === b!.annee);
  // « 3. Parmi les propositions suivantes… » : le corrigé recopie la question ; un titre seulement si c'est bien l'énoncé du sujet à ce numéro.
  const lisse = (t: string): string => sansAccents(t).replace(/[^a-z0-9]+/g, '');
  const recopiee = (t: string): RegExpExecArray | null => { const m = /^(\d{1,2})\s*[.):]\s+(.{15,})$/.exec(t), x = m && lisse(m[2]!).slice(0, 40); return x && x.length >= 12 && connues?.some((c) => c.n === Number(m![1]) && (!b || c.b.annee === b.annee) && !!c.enonce && lisse(c.enonce).includes(x)) ? m : null; };
  for (const g of pages) {
    if (g0.pages.has(g.p) && !g.lignes.some((l) => lireVraiFaux(l.t).length)) continue; // la grille et le début du détail peuvent partager une page
    const scan = scans.get(g.p);
    if (scan) {
      fermer({ p: g.p, haut: g.hauteur });
      for (const x of scan.grille) { const y = lireBandeau(x.annee); const l = [...new Set(x.reponses.toUpperCase().replace(/[^A-E]/g, ''))].sort().join(''); if (y && (l || x.annulee)) grille.push({ b: y, n: x.numero, rep: l, annulee: y.annulee || !!x.annulee, gemini: true }); }
      for (const x of scan.questions) {
        b = (x.annee ? lireBandeau(x.annee, filiere) : null) ?? b;
        const zone: Zone = { p: g.p, ...(x.zone ?? { x0: 0, y0: 0, x1: g.largeur, y1: g.hauteur }) }, avant = scannes.at(-1);
        if (x.numero === null) { if (avant) { avant.vf = { ...x.vf, ...avant.vf }; avant.just = { ...x.just, ...avant.just }; avant.zones.push(zone); } continue; }
        if (b && x.rep) grille.push({ b, n: x.numero, rep: x.rep, annulee: false, gemini: true });
        if (b) scannes.push({ b, n: x.numero, vf: x.vf, just: x.just, zones: [zone], gemini: true });
      }
      continue;
    }
    if (g.type === 'scan' && fixe) continue; // voir la fin : seules celles où il manque des numéros comptent
    if (g.type === 'scan') { if (!b || b.annee >= min) avis.push(`corrigé, page ${g.p} : image pas encore lue`); continue; }
    const marge = Math.min(...g.lignes.map((l) => l.x));
    const lignes = fixe ? apresCouverture(g) : g.lignes;
    for (const [i, brute] of lignes.entries()) {
      if (consignesIgnorees.has(brute)) { fermer({ p: brute.p, haut: haut(g, brute) }); continue; }
      let l = brute;
      const ensemble = fixe && TITRE_ET_REPONSE.exec(l.t);
      if (ensemble && ici(Number(ensemble[1]))) { fermer({ p: l.p, haut: haut(g, l) }); d = { b: fixe, n: Number(ensemble[1]), debut: { p: l.p, haut: haut(g, l) }, vf: {}, just: {}, dernier: null, dites: [], sansMot: [], entiere: null }; l = { ...l, t: l.t.slice(ensemble[0].length) }; }
      const rep = fixe && d ? lireReponse(l.t) : null;
      if (rep) { grille.push({ b: fixe!, n: d!.n, rep, annulee: false }); d!.dernier = null; continue; }
      const f = fixe ? null : lireFiliere(l.t);
      if (f === 'las' && g.p === 1 && !b && !faits.length) continue;
      const suppl = !fixe && SUPPLEMENTAIRES.test(sansAccents(l.t));
      if (fixe && ANNEE_SCOLAIRE.test(l.t)) continue;
      const seule = ANNEE_SCOLAIRE.test(l.t) && (!d || /^\d{1,2}\s*[.):]?$/.test(lignes[i + 1]?.t ?? '') || !!annonceQuestion(lignes[i + 1]?.t ?? ''));
      if (f || suppl || seule) { fermer({ p: l.p, haut: haut(g, l) }); filiere = f ?? (suppl ? null : filiere); b = null; continue; }
      const nb = fixe ? null : lireBandeau(l.t, filiere);
      if (nb) { fermer({ p: l.p, haut: haut(g, l) }); b = nb; continue; }
      if (!b) continue;
      const vf = lireVraiFaux(l.t);
      if (vf.length && d) {
        // Une réponse déjà donnée revient : le titre de la question suivante n'a pas été reconnu. Mieux vaut le dire que mélanger deux questions.
        if (vf.some((x) => d!.vf[x.l] !== undefined)) { if (d.b.annee >= min && !estLas(d.b)) avis.push(`${d.b.libelle}, question ${d.n} : une réponse écrite deux fois dans le corrigé détaillé`); fermer({ p: l.p, haut: haut(g, l) }); continue; }
        // Une ligne peut grouper des items : ils partagent la même explication, sa suite comprise.
        const partagee: Ligne[] = vf.reste ? [{ ...l, t: vf.reste }] : [];
        for (const x of vf) { d.vf[x.l] = x.v; d.just[x.l] = partagee; }
        d.dernier = partagee;
        continue;
      }
      // Un nombre seul sans point n'est un titre qu'à gauche de la page : au milieu, c'est un morceau de formule (le bas d'une fraction).
      const titre = annonceQuestion(l.t), mq = titre ?? /^(\d{1,2})\s*[.):/–—-]$/.exec(l.t) ?? (l.x < marge + 40 ? /^(\d{1,2})$/.exec(l.t) : null) ?? /^(\d{1,2})\s*[.:)]\s*[A-E]{1,5}$/.exec(l.t) ?? recopiee(l.t);
      // « 19. » que le sujet n'a pas, mais suivi de « A. VRAI » : une autre question (numéros différents), jamais la suite de celle d'avant.
      const premiere = (): boolean => /^\d{1,2}\s*[.):]?$/.test(l.t) && lireVraiFaux((lignes[i + 1] ?? pages.find((x) => x.p > g.p)?.lignes[0])?.t ?? '').some((x) => x.l === 'A' || x.l === '1');
      if (mq && !COMMUNES.test(sansAccents(l.t)) && ((titre && mots(titre[2]!) < 3) || ici(Number(mq[1])) || premiere())) {
        fermer({ p: l.p, haut: haut(g, l) });
        d = { b, n: Number(mq[1]), debut: { p: l.p, haut: haut(g, l) }, vf: {}, just: {}, dernier: null, dites: [], sansMot: [], entiere: null };
        continue;
      }
      if (!d) continue;
      const sm = SANS_MOT.exec(l.t), entiere = fixe ? null : lireReponse(l.t), dite = entiere ?? lireConclusion(l.t);
      if (sm && d.vf[sm[1]!] === undefined && !d.just[sm[1]!]) { d.sansMot.push(sm[1]!); d.dernier = d.just[sm[1]!] = [{ ...l, t: sm[2]! }]; continue; }
      // « Réponse(s) : ABCD », puis « E : … » sans rien devant : l'explication de E, qui n'est pas dans la réponse.
      const suite = d.entiere ? LETTRE.exec(l.t) : null;
      if (suite && !d.entiere!.includes(suite[1]!) && !d.just[suite[1]!]) { d.dernier = d.just[suite[1]!] = [{ ...l, t: suite[2]! }]; continue; }
      if (dite) d.dites.push(dite);
      if (entiere) { d.entiere = entiere; d.dernier = null; continue; }
      d.dernier?.push(l);
    }
  }
  const fin = pages.at(-1);
  if (fin) fermer({ p: fin.p, haut: fin.cadre.bas });
  const details = faits.map((x) => ({ b: x.b, n: x.n, vf: x.vf, just: Object.fromEntries(Object.entries(x.just).map(([k, v]) => [k, joindre(v)]).filter(([, v]) => v)) as Record<string, string>, zones: zoneDe(pages, x.debut, x.fin), gemini: false,
    ...(new Set(x.dites).size === 1 ? { dite: x.dites[0]!, ...(x.entiere ? { entiere: true as const } : {}) } : {}), ...(x.sansMot.length ? { sansMot: x.sansMot } : {}) })); // deux conclusions différentes : aucune
  if (fixe) for (const p of scansUtiles(pages, faits.map((x) => ({ p: x.debut.p, n: x.n })), connues ? Math.max(0, ...connues.map((x) => x.n)) : 0)) if (!scans.has(p)) avis.push(`corrigé, page ${p} : image pas encore lue`);
  return { grille, details: [...details, ...scannes], avis };
}

// ---- sujet + corrigé = questions avec leurs réponses ------------------------------------------------------------------------------------------------------
// Patron de réponses : les compléments 1 à 4 justes donnent une seule lettre (section 8.4).
const COMBINAISONS: Record<string, string> = { A: '123', B: '13', C: '24', D: '4' };
export const patronDeLaLettre = (lettre: string | null): string | null => COMBINAISONS[lettre ?? ''] ?? null; // E : « autre combinaison », pas dite
export function lettreDuPatron(vf: Record<string, boolean>): string {
  const v = Object.keys(vf).filter((k) => vf[k] && /\d/.test(k)).sort().join('');
  return Object.keys(COMBINAISONS).find((l) => COMBINAISONS[l] === v) ?? 'E';
}
// « … laquelle est inexacte ? », « cochez la (les) proposition(s) fausse(s) » : il faut cocher les items FAUX. L'énoncé seul compte, jamais les items, et l'adjectif
// doit qualifier les propositions (« rejeter H0 alors qu'elle est fausse », « les faux positifs » ne disent rien). S'il y en a plusieurs, le dernier l'emporte.
const ADJ = String.raw`(?:(in[- ]?exact|incorrect|erronee?|fausse|faux(?!\s+(?:positif|negatif)))|(?:exact|correct|vrai|juste))(?:e?s?\b|e?\()`;
const NOMS = String.raw`(?:propositions?|reponses?|affirmations?|assertions?|items?|enonces?|phrases?|complements?|laquelle|lesquelles|lequel|lesquels)`;
const LIENS = String.raw`((?:[\s(),:«»"'’/]|\b(?:s|la|le|les|l|une|des|ou|et|qui|que|est|sont|soit|soient|n|ne|pas|non|suivante?s?|ci-dessous|parmi|celles?|ceux|lesquelles|sauf|toutes?|tous)\b)*?)`;
const JUGEES = new RegExp(String.raw`\b(?:${NOMS}|celles?|celui|ceux|quel(?:le)?s?|(?:indiqu|coch|selectionn|donn|trouv|choisi|entour|relev|design)\p{L}*)${LIENS}\b${ADJ}`, 'gu');
const EN_FIN = new RegExp(String.raw`\b${NOMS}\b.*(?<!\b(?:elle|il|h0|h1|h₀|h₁|hypothese|nulle|alternative)\s)((?:\b(?:est|sont|n['’]est|ne)\b|\))[\s()]*(?:(?:sont|est|pas|non)[\s()]+)*)${ADJ}[\s():s,;»"]*$`, 'u');
// « Quelle est la probabilité de cocher une réponse fausse ? » : un calcul sur des réponses, pas une consigne.
const PROBABILITE = /\b(?:probabilites?|proportion|pourcentage|chances?|risque|nombre|esperance|frequence)\s+(?:que\b|qu['’]|de\b|d['’])[^,:]*$/, INTERROGE = /^(?:laquelle|lesquel|lequel|quel)/;
const CONSIGNE = /\b(?:indiqu|coch|selectionn|donn|trouv|choisi|entour|relev|design)\p{L}*|\b(?:quel(?:le)?s?|laquelle|lesquel(?:le)?s|lequel|parmi)\b/u;
export function chercheLeFaux(enonce: string): boolean {
  let faux = false, demandee = false; // une fois la consigne trouvée, une simple affirmation (« Une proposition non démontrée est fausse ») n'y change rien
  for (const phrase of sansAccents(enonce).split(/[.?!;]/)) {
    const trouves = [...phrase.matchAll(JUGEES)], m = trouves.at(-1) ?? EN_FIN.exec(phrase);
    if (!m || (!INTERROGE.test(m[0]) && PROBABILITE.test(phrase.slice(0, m.index)))) continue;
    const consigne = CONSIGNE.test(phrase);
    if (demandee && !consigne) continue;
    demandee ||= consigne;
    faux = !!m[2] !== /\b(?:pas|non)\b/.test(m[1]!);
    if (/\b(?:sauf|excepte|a l['’]exception d)/.test(phrase.slice(m.index)) && !faux) faux = true; // « toutes exactes, sauf une »
  }
  return faux;
}
export function reponsesDuDetail(type: TypeQuestion, items: Item[], enonce: string, vf: Record<string, boolean>): string | null {
  const attendus = items.length ? items.map((i) => i.l) : 'ABCDE'.split('');
  if (attendus.some((l) => vf[l] === undefined)) return null;
  const faux = type !== 'cause' && chercheLeFaux(enonce);
  if (type === 'patron') return lettreDuPatron(faux ? Object.fromEntries(Object.entries(vf).map(([l, v]) => [l, !v])) : vf);
  return attendus.filter((l) => vf[l] !== faux).join('');
}
// Ce que le corrigé dit sans écrire VRAI ou FAUX devant chaque item, sans rien deviner. « Soit la réponse C » : accepté seulement si tout le reste est d'accord, et si
// C est ce qui manquait (ou s'il n'y a qu'une réponse possible). « C. Rep : … » à la place de FAUX : si le tableau ne dit pas le contraire, ou, sans tableau, si la phrase nie.
const NIE = /\b(?:pas|non|ne|n|aucune?|jamais|absente?s?|contraire|plutot|mais)\b/;
export function completer(q: Pick<QuestionSujet, 'type' | 'items' | 'enonce'>, d: Pick<DetailCorrige, 'vf' | 'just' | 'dite' | 'entiere' | 'sansMot'>, grille: string | null): Record<string, boolean> {
  if (q.type === 'patron' || q.type === 'cause') return d.vf;
  const lettres = q.items.length ? q.items.map((i) => i.l) : [...'ABCDE'], cible = !chercheLeFaux(q.enonce);
  const vf = { ...d.vf }, manque = (): string[] => lettres.filter((l) => vf[l] === undefined);
  for (const l of d.sansMot ?? []) if (vf[l] === undefined && manque().every((x) => d.sansMot!.includes(x)) && (grille ? grille.includes(l) !== cible : NIE.test(sansAccents(d.just[l] ?? '')))) vf[l] = false;
  const m = manque(), dite = d.dite ?? '';
  if (!m.length || !dite || [...dite].some((l) => !lettres.includes(l)) || lettres.some((l) => vf[l] !== undefined && dite.includes(l) !== (vf[l] === cible))) return vf;
  if (!d.entiere && m.join('') !== dite && !(q.type === 'unique' && dite.length === 1) && m.length !== lettres.length) return vf;
  if (!d.entiere && m.length === lettres.length && q.type !== 'unique' && grille !== dite) return vf; // rien d'autre ne confirme que c'est toute la réponse
  for (const l of m) vf[l] = dite.includes(l) === cible;
  return vf;
}
export const TRES_DIFFERENT = 'La grille et le corrigé détaillé ne disent pas la même chose';
export interface QuestionLue extends QuestionSujet { rep: string | null; grille: string | null; detail: string | null; vf: Record<string, boolean>; just: Record<string, string>; zonesCorrige: Zone[]; annulee: boolean; justes?: string; vide?: true }
const meme = (a: Bandeau, b: Bandeau): boolean => a.annee === b.annee && a.variante === b.variante;

// Un corrigé n'est jamais rattaché au hasard. `perdues` : questions dont le numéro n'est pas sûr (écrit deux fois, ou pas à sa place), sans réponse, et dites.
export const SANS_CORRIGE = 'aucun corrigé rattaché';
const empreinte = (q: QuestionSujet): string => sansAccents([q.enonce, ...q.items.map((i) => i.l + i.t)].join(' ')).replace(/[^\p{L}\p{N}]+/gu, '');
function sansDoublons(l: QuestionSujet[], serie: boolean, avis: string[]): { gardees: QuestionSujet[]; perdues: Map<QuestionSujet, string> } {
  // Recopiée à l'identique : gardée une fois, sans message.
  const uniques = l.filter((q, i) => !l.slice(0, i).some((x) => x.n === q.n && meme(x.b, q.b) && empreinte(x) === empreinte(q)));
  const perdues = new Map<QuestionSujet, string>();
  // À sa place : dans une des plus longues suites de numéros qui montent (année par année).
  const aSaPlace = (q: QuestionSujet): boolean => {
    const s = uniques.filter((x) => meme(x.b, q.b));
    const avant: number[] = [], apres: number[] = [];
    s.forEach((x, i) => { avant[i] = 1 + Math.max(0, ...s.slice(0, i).map((y, k) => (y.n < x.n ? avant[k]! : 0))); });
    for (let i = s.length - 1; i >= 0; i--) apres[i] = 1 + Math.max(0, ...s.slice(i + 1).map((y, k) => (y.n > s[i]!.n ? apres[i + 1 + k]! : 0)));
    const i = s.indexOf(q);
    return avant[i]! + apres[i]! - 1 === Math.max(...avant);
  };
  const gardees = uniques.filter((q) => {
    const memes = uniques.filter((x) => x.n === q.n && meme(x.b, q.b));
    if (memes.length === 1) { if (serie && !aSaPlace(q)) perdues.set(q, `numéro ${q.n} pas à sa place dans le sujet : ${SANS_CORRIGE}`); return true; }
    const places = memes.filter(aSaPlace), sure = places.length === 1 ? places[0]! : null;
    if (q !== (sure ?? memes[0])) return false;
    avis.push(`${q.b.libelle}, question ${q.n} : écrite deux fois dans le sujet, ${sure ? 'celle qui n\'est pas à sa place' : 'la seconde'} est laissée de côté`);
    if (!sure) perdues.set(q, `numéro ${q.n} écrit deux fois dans le sujet, pour deux questions différentes : ${SANS_CORRIGE}`);
    return true;
  });
  return { gardees, perdues };
}
// Un numéro donné deux fois dans le corrigé : la réponse vide ne compte pas ; deux réponses différentes, aucune n'est prise.
function une<T extends { b: Bandeau; n: number }>(l: readonly T[], dit: (x: T) => string): T[] {
  return l.filter((x) => {
    const memes = l.filter((y) => y.n === x.n && meme(y.b, x.b)), dits = memes.filter((y) => dit(y));
    return dits.length ? x === dits[0] && dits.every((y) => dit(y) === dit(x)) : x === memes[0];
  });
}
const ditVF = (x: { vf: Record<string, boolean> }): string => Object.keys(x.vf).sort().map((l) => l + String(x.vf[l])).join('');
const contredit = <T extends { b: Bandeau; n: number }>(l: readonly T[], dit: (x: T) => string, q: { b: Bandeau; n: number }): boolean => new Set(l.filter((x) => x.n === q.n && meme(x.b, q.b)).map(dit).filter(Boolean)).size > 1;
// ---- numéros différents entre le sujet et le corrigé -----------------------------------------------------------------------------------------------------------
// Une correction que son numéro ne permet pas de donner à une question ; `rep` : ce que dit le tableau pour ce numéro.
export interface CorrectionSeule { n: number; libelle: string; rep: string | null; d: Omit<DetailCorrige, 'b' | 'n'> | null }
export interface Ecart { k: string; libelle: string; questions: number[]; corrections: CorrectionSeule[] } // k : l'examen (« 2022 », « 2021-paces »)
export const NUMEROS_DIFFERENTS = `le sujet et le corrigé n'ont pas les mêmes numéros : ${SANS_CORRIGE}`;
export const cleExamen = (b: Pick<Bandeau, 'annee' | 'variante'>): string => `${b.annee}${b.variante ? `-${b.variante}` : ''}`;
// Sujet 3, 4 ; corrigé 4, 5 : le 4 commun n'est pas sûr, tout peut être décalé d'un numéro. Un numéro commun n'est mis en doute que s'il est entre un numéro
// qui manque dans le corrigé et un numéro en trop, assez proches pour que l'un soit l'autre.
export function numerosDouteux(sujet: readonly number[], corrige: readonly number[]): Set<number> {
  const s = new Set(sujet), c = new Set(corrige), communs = [...s].filter((n) => c.has(n)), r = new Set<number>();
  for (const x of s) if (!c.has(x)) for (const y of c) if (!s.has(y)) { const entre = communs.filter((n) => n > Math.min(x, y) && n < Math.max(x, y)); if (Math.abs(x - y) <= entre.length + 2) entre.forEach((n) => r.add(n)); }
  return r;
}
const sac = (t: string): Set<string> => new Set(sansAccents(t).split(/[^a-z0-9]+/).filter((m) => m.length > 4));
// Combien d'explications parlent des mots de leur proposition : dit si cette correction est bien celle de cette question.
const accord = (q: QuestionSujet, d: DetailCorrige): number => q.items.filter((i) => { const m = sac(i.t); return d.just[i.l] && [...sac(d.just[i.l]!)].some((x) => m.has(x)); }).length;
export interface Assemblage { ecarts: Ecart[]; questions: QuestionLue[]; avis: string[]; ecartees: QuestionSujet[]; las: QuestionSujet[] } // ecartees : avant la limite ; las : les questions LAS du sujet
export function assembler(s: SujetLu, corrige: CorrigeLu | null, anneeMin: number): Assemblage {
  // Les blocs LAS sortent avant tout rapprochement : ni montrés, ni signalés, et leurs réponses ne vont jamais à une question PASS.
  const c = corrige && { ...corrige, grille: corrige.grille.filter((x) => !estLas(x.b)), details: corrige.details.filter((x) => !estLas(x.b)) }, las = s.questions.filter((q) => estLas(q.b));
  const avis = [...s.avis, ...(c?.avis ?? [])];
  const { gardees: utiles, perdues } = sansDoublons(s.questions.filter((q) => q.b.annee >= anneeMin && !estLas(q.b)), !!s.serie, avis);
  // Même année et même numéro ; le libellé de l'année peut varier entre le sujet et le corrigé (« 2024 », « Juin 2024 ») tant qu'une seule question convient.
  const trouver = <T extends { b: Bandeau; n: number }>(l: T[], q: { b: Bandeau; n: number }): T | undefined => {
    const exacte = l.find((x) => x.n === q.n && meme(x.b, q.b));
    if (exacte) return exacte;
    const proches = l.filter((x) => x.n === q.n && x.b.annee === q.b.annee && !utiles.some((y) => y.n === x.n && meme(y.b, x.b)));
    return proches.length === 1 && utiles.filter((y) => y.n === q.n && y.b.annee === q.b.annee && !l.some((x) => x.n === y.n && meme(x.b, y.b))).length === 1 ? proches[0] : undefined;
  };
  // Tableau numéroté de travers (« Q6 à Q9 » pour les questions 10 à 13) : des numéros que ni le sujet ni le détail n'ont cette année-là. Il ne sert alors pas pour cette
  // année, et il n'est pas dit qu'il manque des questions.
  const decale = (b: Bandeau): boolean => !!c && utiles.some((q) => meme(q.b, b) && !trouver(c.grille, q)) && c.details.some((d) => meme(d.b, b)) && utiles.filter((q) => meme(q.b, b)).every((q) => trouver(c.details, q))
    && c.grille.some((g) => meme(g.b, b) && !utiles.some((q) => trouver([g], q)) && !c.details.some((d) => d.n === g.n && meme(d.b, b)));
  const decales = new Map<string, boolean>(), horsService = (b: Bandeau): boolean => { const k = `${b.annee}-${b.variante}`; if (!decales.has(k)) decales.set(k, decale(b)); return decales.get(k)!; };
  const examens = [...new Map(utiles.map((q) => [cleExamen(q.b), q.b])).entries()].map(([k, b]) => ({ k, b, qs: utiles.filter((q) => meme(q.b, b)) }));
  const deExamen = <T extends { b: Bandeau; n: number }>(l: readonly T[], b: Bandeau): T[] => {
    const siens = l.filter((x) => meme(x.b, b)), autres = l.filter((x) => x.b.annee === b.annee && !utiles.some((q) => meme(q.b, x.b)));
    return siens.length ? siens : examens.filter((e) => e.b.annee === b.annee).length === 1 && new Set(autres.map((x) => x.b.variante)).size === 1 ? autres : [];
  };
  const douteux = new Map<string, { d: Set<number>; g: Set<number> }>();
  if (c) for (const { k, b, qs } of examens) {
    const ds = deExamen(c.details, b), gs = horsService(b) ? [] : deExamen(c.grille, b), n = qs.map((q) => q.n);
    const sur = (x: number): boolean => {
      const d = ds.find((y) => y.n === x), q = qs.find((y) => y.n === x), g = gs.find((y) => y.n === x);
      if (!d || !q) return false;
      if (g?.rep && reponsesDuDetail(q.type, q.items, q.enonce, completer(q, d, g.rep)) === g.rep) return true; // le tableau dit la même chose
      const a = accord(q, d);
      return a > 1 && qs.every((y) => y === q || accord(y, d) < a);
    };
    const dd = new Set([...numerosDouteux(n, ds.map((x) => x.n))].filter((x) => !sur(x)));
    const dg = new Set([...numerosDouteux(n, gs.map((x) => x.n))].filter((x) => { const q = qs.find((y) => y.n === x), d = ds.find((y) => y.n === x), g = gs.find((y) => y.n === x); return !(q && d && g && !dd.has(x) && reponsesDuDetail(q.type, q.items, q.enonce, d.vf) === g.rep); }));
    douteux.set(k, { d: dd, g: dg });
  }
  const questions = utiles.map((q): QuestionLue => {
    const perdue = perdues.get(q), dout = douteux.get(cleExamen(q.b));
    const g = c && !perdue && !dout?.g.has(q.n) && !horsService(q.b) ? trouver(une(c.grille, (x) => x.rep), q) : null, d = c && !perdue && !dout?.d.has(q.n) ? trouver(une(c.details, ditVF), q) : null;
    const signaux = [...q.avis, ...(c && perdue ? [perdue] : [])];
    const vf = d ? completer(q, d, g?.rep || null) : {};
    const juges = Object.keys(vf).filter((l) => q.items.some((i) => i.l === l) || !q.items.length);
    // Un corrigé de série n'écrit parfois que la bonne réponse (« D. VRAI ») : c'est une réponse donnée, pas un corrigé incomplet.
    const faux = q.type !== 'cause' && chercheLeFaux(q.enonce), cible = !faux, seules = s.serie && juges.length && juges.length < (q.items.length || 5) && juges.every((l) => vf[l] === cible) && !/\d/.test(juges[0]!) ? [...juges].sort().join('') : null;
    const donnee = seules && (!g?.rep || g.rep === seules) && (q.type === 'unique' || q.type === 'cause' || g?.rep) ? seules : null;
    const grille = g?.rep || donnee;
    let detail = d ? reponsesDuDetail(q.type, q.items, q.enonce, vf) : null;
    // Question « inexacte » dont le corrigé écrit VRAI devant la réponse à cocher : les deux lectures existent, la grille tranche.
    if (detail && grille && detail !== grille && faux && reponsesDuDetail(q.type, q.items, '', vf) === grille) detail = grille;
    if (c && juges.length && detail === null && !donnee) signaux.push(`corrigé détaillé incomplet : ${q.items.map((i) => i.l).filter((l) => vf[l] === undefined).join(', ')} sans VRAI ni FAUX`);
    // Le détail fait foi quand il est complet, et rien n'est signalé (décision du 01/01/2027) : les deux valeurs restent enregistrées. Tout FAUX, il ne
    // donne aucune réponse : la grille, et c'est dit.
    if (grille && detail === '') signaux.push(`${TRES_DIFFERENT} : ${grille} dans la grille, aucune bonne réponse dans le détail (la grille est gardée)`);
    const rep = detail || grille;
    const vide = !!g?.vide && !rep && !juges.length; // « Q9 : - » : le corrigé le dit lui-même, rien à vérifier
    if (!rep && !perdue && (dout?.d.has(q.n) || dout?.g.has(q.n))) signaux.push(NUMEROS_DIFFERENTS); else if (c && !rep && !perdue && !vide) signaux.push(contredit(c.grille, (x) => x.rep, q) || contredit(c.details, ditVF, q) ? `le corrigé donne deux réponses différentes à ce numéro : ${SANS_CORRIGE}` : `pas de réponse trouvée dans le corrigé${g?.illisible ? ` : « ${g.illisible} » pas comprise dans le tableau` : ''}`);
    const type = q.type === 'unique' && rep && rep.length > 1 ? 'multiple' : q.type;
    if (q.type !== 'multiple' && type === 'multiple') signaux.push(ANNONCE_UNIQUE);
    return { ...q, type, rep, grille, detail, vf, just: d?.just ?? {}, zonesCorrige: d?.zones ?? [], annulee: q.b.annulee || !!g?.annulee || !!g?.b.annulee, gemini: q.gemini || !!d?.gemini || !!g?.gemini, avis: signaux, ...(type === 'patron' && g?.justes && rep === grille ? { justes: g.justes } : {}), ...(vide ? { vide } : {}) };
  });
  if (c) {
    const sansSujet = new Map<string, string>();
    for (const x of [...c.grille, ...c.details]) if (x.b.annee >= anneeMin && !utiles.some((q) => trouver([x], q)) && !('rep' in x && horsService(x.b))) sansSujet.set(`${x.b.annee}-${x.b.variante} ${x.n}`, `${x.b.libelle}, question ${x.n} : dans le corrigé, pas dans le sujet`);
    avis.push(...sansSujet.values());
  }
  const ecarts = !c ? [] : examens.flatMap(({ k, b, qs }): Ecart[] => {
    const dout = douteux.get(k)!, n = new Set(qs.map((q) => q.n)), seul = (x: { n: number }, s: Set<number>): boolean => !n.has(x.n) || s.has(x.n);
    const sans = questions.filter((q) => qs.some((y) => y.n === q.n) && meme(q.b, b) && !q.rep && !q.vide && ![...perdues.keys()].some((y) => y.n === q.n && meme(y.b, b)));
    const ds = une(deExamen(c.details, b), ditVF).filter((x) => seul(x, dout.d)), gs = horsService(b) ? [] : une(deExamen(c.grille, b), (x) => x.rep).filter((x) => x.rep && seul(x, dout.g));
    const corrections = [...new Set([...ds, ...gs].map((x) => x.n))].sort((x, y) => x - y).map((x): CorrectionSeule => {
      const d = ds.find((y) => y.n === x), g = gs.find((y) => y.n === x);
      const { b: _, n: __, ...reste } = d ?? { b: 0, n: 0 } as unknown as DetailCorrige;
      return { n: x, libelle: (d ?? g)!.b.libelle, rep: g?.rep ?? null, d: d ? reste : null };
    }).filter((x) => x.rep || Object.keys(x.d!.vf).length || x.d!.dite);
    return sans.length && corrections.length ? [{ k, libelle: b.libelle, questions: sans.map((q) => q.n), corrections }] : [];
  });
  return { ecarts, questions, avis, ecartees: s.questions.filter((q) => q.b.annee < anneeMin && !estLas(q.b)), las };
}

export const ANNEE_MIN = 2021, ANNEE_MIN_CALCUL = 2011;
export const estCalcul = (m: IdMatiere): boolean => m === 'biostat' || m === 'biophysique';
export const anneeMin = (m: IdMatiere): number => (estCalcul(m) ? ANNEE_MIN_CALCUL : ANNEE_MIN);
