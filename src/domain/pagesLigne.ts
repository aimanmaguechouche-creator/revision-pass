// Pages d'une ligne du tableau (étape 12, docs/etape-12-preparation-v3.md, points 3.1 et 3.11). La ligne garde le fichier, sa version et les pages vues
// au CM. Si la fiche change ensuite, ces pages sont retrouvées par leur contenu dans celle qui est montrée : un calcul, rien n'est réécrit. Revenir à
// l'ancienne fiche rend donc les pages d'avant. Dans le doute, la ligne garde ses anciennes pages et le site propose. Calculs purs.
import type { Chapitre, FichierSuivi } from './chapitres';
import type { Carte } from './flashcards';
import type { Ligne, PagesLigne } from './methodeJ';
import { partRetrouvee, type InfoPage } from './pages';

// Une page montrée du chapitre, dans l'ordre de lecture. `morceau` : le fichier de partie (ou l'étape) dont elle vient.
export interface PageSuite { fichier: string; md5: string | null; ed: string; page: number; morceau: number; sig: Set<string> | null }
export type Etendue = readonly [de: number, a: number]; // deux rangs dans la suite
const signature = (p: InfoPage | undefined): Set<string> | null => (p?.sig ? new Set(p.sig.split(' ')) : p?.empreinte ? new Set([p.empreinte]) : null);
export function suitePages(c: Chapitre, fichiers: FichierSuivi[]): PageSuite[] {
  const vues = new Set<string>();
  return c.parties.flatMap((p, morceau) => {
    const f = fichiers.find((x) => x.id === p.document);
    return [{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].flatMap((s) => Array.from({ length: s.fin - s.debut + 1 }, (_, i) => s.debut + i)).flatMap((page) => {
      const cle = `${p.document}:${page}`;
      if (vues.has(cle)) return [];
      vues.add(cle);
      return [{ fichier: p.document, md5: f?.md5 ?? null, ed: p.edition, page, morceau, sig: signature(f?.pages?.[page - 1]) }];
    });
  });
}
export function pagesDe(s: PageSuite[], de: number, a: number): PagesLigne[] {
  const r: PagesLigne[] = [];
  for (const x of s.slice(de, a + 1)) {
    const der = r.at(-1);
    if (der && der.fichier === x.fichier && der.a === x.page - 1) der.a = x.page;
    else r.push({ fichier: x.fichier, md5: x.md5, ed: x.ed, de: x.page, a: x.page });
  }
  return r;
}
export const nbPages = (l: PagesLigne[]): number => l.reduce((n, p) => n + p.a - p.de + 1, 0);
export function textePages(l: PagesLigne[]): string {
  return l.map((p, i) => `${i ? (p.fichier === l[i - 1]!.fichier ? 'et ' : 'puis ') : ''}p. ${p.de === p.a ? p.de : `${p.de} ${p.a === p.de + 1 ? 'et' : 'à'} ${p.a}`}${i && p.fichier !== l[i - 1]!.fichier ? ' du fichier suivant' : ''}`).join(', ').replace(/, et /g, ' et ');
}

// ---- retrouver une page ---------------------------------------------------------------------------------------------------------------------
const PAREILLE = 0.6; // au moins cette part de la page : le même seuil que pour une carte (`pageDeLaSource`)
const NET = 0.15; // et nettement mieux que toute autre page
interface Origine { fichier: string; md5: string | null; page: number }
// Ce que la page contenait, dans la version du fichier où elle a été vue.
function contenuDe(x: Origine, fichiers: FichierSuivi[]): Set<string> | null {
  const f = fichiers.find((y) => y.id === x.fichier);
  return signature((f?.md5 === x.md5 ? f.pages : f?.anciennes.find((v) => v.md5 === x.md5)?.pages)?.[x.page - 1]);
}
const memePage = (x: Origine, y: Origine): boolean => x.fichier === y.fichier && x.md5 === y.md5 && x.page === y.page;
function retrouver(x: Origine, s: PageSuite[], fichiers: FichierSuivi[]): { rang: number; exacte: boolean; lisible: boolean } {
  const exacte = s.findIndex((y) => memePage(x, y));
  if (exacte >= 0) return { rang: exacte, exacte: true, lisible: true };
  const sig = contenuDe(x, fichiers);
  if (!sig) return { rang: -1, exacte: false, lisible: false };
  const l = s.map((y, rang) => ({ rang, part: y.sig ? partRetrouvee(sig, y.sig) : 0 })).sort((a, b) => b.part - a.part);
  const [un, deux] = l;
  return { rang: un && un.part >= PAREILLE && un.part - (deux?.part ?? 0) >= NET ? un.rang : -1, exacte: false, lisible: true };
}
export const rangDePage = (x: Origine, s: PageSuite[], fichiers: FichierSuivi[]): number => retrouver(x, s, fichiers).rang; // -1 : plus dans la fiche
const pagesDeLigne = (l: Pick<Ligne, 'pages'>): Origine[] => l.pages.flatMap((p) => Array.from({ length: p.a - p.de + 1 }, (_, i) => ({ fichier: p.fichier, md5: p.md5, page: p.de + i })));

// ---- les lignes d'un chapitre ------------------------------------------------------------------------------------------------------------------
// ok : pages connues ; a-verifier : la fiche a changé et ce n'est pas sûr, la ligne garde ses anciennes pages ; a-proposer : la fiche est là, la ligne n'a
// pas encore de pages ; sans : ni pages, ni rien à proposer.
export interface VuePages { etat: 'ok' | 'a-verifier' | 'a-proposer' | 'sans'; plage: Etendue | null; pages: PagesLigne[]; proposition: Etendue | null; exacte: boolean }
export interface Morceau { de: number; a: number }
export interface Situation { vues: Map<string, VuePages>; pris: Set<number>; libres: Morceau[] } // `libres` : le prochain morceau à proposer d'abord
const rangs = ([de, a]: Etendue): number[] => Array.from({ length: a - de + 1 }, (_, i) => de + i);

// Où sont passées les pages d'une ligne. `sur` : ses deux bords sont retrouvés, dans l'ordre, et presque rien d'autre ne s'est glissé dedans.
function localiser(l: Ligne, s: PageSuite[], fichiers: FichierSuivi[]): { plage: Etendue | null; sur: boolean; exacte: boolean } {
  const x = pagesDeLigne(l).map((p) => retrouver(p, s, fichiers));
  const trouves = x.filter((y) => y.rang >= 0);
  if (!trouves.length) return { plage: null, sur: false, exacte: false };
  const croissant = trouves.every((y, i) => !i || y.rang > trouves[i - 1]!.rang);
  // Bord sans texte (schéma, page scannée) : à la même distance de la première page retrouvée, si la page y est aussi sans texte.
  const bord = (sens: 1 | -1): number | null => {
    const l2 = sens === 1 ? x : [...x].reverse();
    const k = l2.findIndex((y) => y.rang >= 0);
    if (l2.slice(0, k).some((y) => y.lisible)) return null;
    const rang = l2[k]!.rang;
    for (let i = 1; i <= k; i++) if (!s[rang - sens * i] || s[rang - sens * i]!.sig) return null;
    return rang - sens * k;
  };
  const [de, a] = [bord(1), bord(-1)];
  const plage: Etendue = [de ?? Math.min(...trouves.map((y) => y.rang)), a ?? Math.max(...trouves.map((y) => y.rang))];
  const lisibles = x.filter((y) => y.lisible).length;
  const exacte = x.every((y) => y.exacte);
  const ajoutees = plage[1] - plage[0] + 1 - x.length;
  return { plage, exacte, sur: croissant && de !== null && a !== null && trouves.length * 2 >= lisibles && ajoutees <= (exacte ? 0 : Math.max(3, x.length / 2)) };
}
export function situerLignes(lignes: Ligne[], s: PageSuite[], fichiers: FichierSuivi[]): Situation {
  const vues = new Map<string, VuePages>();
  const pris = new Set<number>();
  const ordre = [...lignes].sort((a, b) => a.j0 - b.j0 || a.cree - b.cree || a.id.localeCompare(b.id));
  const avec = ordre.filter((l) => l.pages.length).map((l) => ({ l, x: localiser(l, s, fichiers) }));
  // Pages jamais déplacées d'abord, puis celles retrouvées. Une page déjà prise par un autre CM : à vérifier.
  const douteuses: typeof avec = [];
  for (const y of [...avec.filter((z) => z.x.exacte), ...avec.filter((z) => !z.x.exacte)]) {
    if (y.x.plage && y.x.sur && !rangs(y.x.plage).some((k) => pris.has(k))) {
      rangs(y.x.plage).forEach((k) => pris.add(k));
      vues.set(y.l.id, { etat: 'ok', plage: y.x.plage, pages: pagesDe(s, ...y.x.plage), proposition: null, exacte: y.x.exacte });
    } else douteuses.push(y);
  }
  // Celles à vérifier : le site propose, et ne redonne ces pages à personne d'autre en attendant.
  for (const { l, x } of douteuses.sort((a, b) => a.l.j0 - b.l.j0 || a.l.cree - b.l.cree)) {
    const libre = x.plage ? rangs(x.plage).filter((k) => !pris.has(k)) : [];
    let proposition: Etendue | null = null;
    if (libre.length) { let a = libre[0]!; while (libre.includes(a + 1)) a++; proposition = [libre[0]!, a]; } else {
      const m = morceauxLibres(s, pris)[0];
      if (m) proposition = [m.de, Math.min(m.a, m.de + nbPages(l.pages) - 1)];
    }
    if (proposition) rangs(proposition).forEach((k) => pris.add(k));
    vues.set(l.id, { etat: 'a-verifier', plage: null, pages: l.pages, proposition, exacte: false });
  }
  const libres = morceauxLibres(s, pris);
  const attente = [...libres];
  for (const l of ordre) if (!l.pages.length) { const m = attente.shift(); vues.set(l.id, { etat: m ? 'a-proposer' : 'sans', plage: null, pages: [], proposition: m ? [m.de, m.a] : null, exacte: false }); }
  return { vues, pris, libres };
}
// Pages sans ligne, coupées comme la fiche : après la dernière page déjà vue d'abord (le CM suivant), puis ce qui est resté derrière.
function morceauxLibres(s: PageSuite[], pris: ReadonlySet<number>): Morceau[] {
  const r: Morceau[] = [];
  s.forEach((x, i) => {
    if (pris.has(i)) return;
    const der = r.at(-1);
    if (der && der.a === i - 1 && s[i - 1]!.morceau === x.morceau) der.a = i; else r.push({ de: i, a: i });
  });
  const vu = Math.max(-1, ...pris);
  return [...r.filter((m) => m.de > vu), ...r.filter((m) => m.de <= vu)];
}
// Ce que le site propose pour le CM suivant : la suite de la fiche, ou la partie écrite dans son intitulé. Une partie que j'ai coupée au milieu continue
// d'abord : c'est mon découpage qui compte, pas celui du PDF.
export function morceauPropose(c: Pick<Chapitre, 'parties'>, s: PageSuite[], { pris, libres }: Pick<Situation, 'pris' | 'libres'>, partie: number | null): Morceau | null {
  const k = partie === null ? -1 : c.parties.findIndex((p) => p.n === partie), m = libres.find((x) => s[x.de]!.morceau === k);
  if (!m) return libres[0] ?? null;
  const reste = libres.find((x) => x.a === m.de - 1);
  return reste && pris.has(reste.de - 1) && s[reste.de - 1]!.morceau === s[reste.de]!.morceau ? { de: reste.de, a: m.a } : m;
}
// La page exacte d'un CM vient d'être dite : les CM suivants pas encore confirmés repartent de la page d'après. `suivants` : dans l'ordre, leurs pages
// proposées ; `autres` : les pages des autres cours. Rend les nouvelles, `null` : plus de page.
export function recaler(s: PageSuite[], autres: ReadonlySet<number>, avant: Etendue | null, plage: Etendue, suivants: Etendue[]): (Etendue | null)[] {
  const pris = new Set([...autres, ...rangs(plage)]);
  let vieux = avant?.[1] ?? null, fin = plage[1];
  return suivants.map((x) => {
    const touche = rangs(x).some((k) => pris.has(k));
    if (!touche && x[0] !== (vieux ?? NaN) + 1) { vieux = x[1]; fin = x[1]; rangs(x).forEach((k) => pris.add(k)); return x; } // une autre partie de la fiche : elle ne dépend pas de celle-ci
    vieux = x[1];
    const libres = morceauxLibres(s, pris), m = libres.find((y) => y.de === fin + 1) ?? libres[0];
    if (!m) return null;
    const r: Etendue = [m.de, m.de <= x[1] ? Math.min(x[1], borneMax(s, pris, m.de)) : m.a];
    rangs(r).forEach((k) => pris.add(k));
    fin = r[1];
    return r;
  });
}
// « + » : jusqu'où peut aller la dernière page sans toucher à un autre CM.
export function borneMax(s: PageSuite[], pris: ReadonlySet<number>, de: number): number {
  let a = de;
  while (a + 1 < s.length && !pris.has(a + 1)) a++;
  return a;
}

// ---- cartes ------------------------------------------------------------------------------------------------------------------------------------------
// La ligne de chaque carte d'un chapitre, par la page d'où elle vient. Absente : aucune ligne n'a cette page.
export function cartesDesLignes(cartes: Pick<Carte, 'id' | 'source'>[], lignes: Ligne[], vues: ReadonlyMap<string, VuePages>, s: PageSuite[], fichiers: FichierSuivi[]): Map<string, string> {
  const siennes = lignes.filter((l) => l.pages.length).map((l) => ({ l, pages: pagesDeLigne(l) }));
  const connues = new Map<string, string | null>();
  const chercher = (x: Origine): string | null => {
    const exacte = siennes.find((y) => y.pages.some((p) => memePage(p, x)));
    if (exacte) return exacte.l.id;
    const { rang } = retrouver(x, s, fichiers);
    const montree = rang < 0 ? undefined : siennes.find((y) => { const p = vues.get(y.l.id)?.plage; return p && rang >= p[0] && rang <= p[1]; });
    if (montree) return montree.l.id;
    const sig = contenuDe(x, fichiers); // ligne à vérifier : comparée à ses anciennes pages
    return (sig && siennes.find((y) => vues.get(y.l.id)?.etat === 'a-verifier' && y.pages.some((p) => { const z = contenuDe(p, fichiers); return z && partRetrouvee(sig, z) >= PAREILLE; }))?.l.id) || null;
  };
  const r = new Map<string, string>();
  for (const c of cartes) {
    const cle = `${c.source.fichier}|${c.source.md5}|${c.source.page}`;
    if (!connues.has(cle)) connues.set(cle, chercher(c.source));
    const l = connues.get(cle);
    if (l) r.set(c.id, l);
  }
  return r;
}
