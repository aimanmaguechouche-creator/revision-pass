// Emploi du temps de la fac et de la mineure (étape 13 bis, cahier 10.6 bis et suivants) : ce que disent les PDF, lu par la POSITION du texte.
// Jamais d'après le gras ni la taille des lettres, qui changent d'une semaine à l'autre. Calculs purs ; les exemples des tests sont inventés.
import { sansAccents } from './reglages';
import { devinerMatiere, estMatiere, type IdMatiere } from './matieres';
import { jourSemaine } from './methodeJ';
import { jourDe } from './revision';

// ---- le texte d'une page ----------------------------------------------------------------------------------------------------------------
export interface Texte { t: string; x: number; y: number; l: number; h: number } // y : du bas vers le haut, comme dans un PDF
export interface PageTexte { largeur: number; textes: Texte[] }
interface Bloc { t: string; x: number; haut: number; bas: number; h: number; n: number } // plusieurs lignes d'une même case ; x : son milieu

const propre = (t: string): string => t.replace(/[\s\u00a0]+/g, ' ').trim();
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DATE = /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (\d{1,2})(?:er)? ([a-z]+) (\d{4})$/;
export interface DateLue { jour: number | null; nom: string } // null : le jour de la semaine ne va pas avec la date
export function lireDate(t: string): DateLue | null {
  const m = DATE.exec(sansAccents(propre(t)));
  if (!m) return null;
  const mois = MOIS.indexOf(m[3]!) + 1;
  const jour = mois ? jourDe(`${m[4]}-${String(mois).padStart(2, '0')}-${m[2]!.padStart(2, '0')}`) : null;
  return { jour: jour !== null && JOURS[jourSemaine(jour)] === m[1] ? jour : null, nom: m[1]! };
}
export interface Heures { debut: number; fin: number }
const HORAIRE = /(\d{1,2})\s*[hH:]\s*(\d{2})?\s*[-–—]\s*(\d{1,2})\s*[hH:]\s*(\d{2})?/;
export function lireHoraire(t: string): Heures | null {
  const m = HORAIRE.exec(t);
  if (!m) return null;
  const minutes = (h: string, min: string | undefined): number => Number(h) * 60 + Number(min ?? 0);
  const [debut, fin] = [minutes(m[1]!, m[2]), minutes(m[3]!, m[4])];
  return debut < fin && fin <= 24 * 60 && Number(m[2] ?? 0) < 60 && Number(m[4] ?? 0) < 60 ? { debut, fin } : null;
}
// Morceaux d'une même ligne recollés : un PDF peut couper une ligne en plusieurs textes.
export function enLignes(l: Texte[]): Texte[] {
  const r: Texte[] = [];
  for (const x of [...l].filter((y) => y.t.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const d = r.find((y) => Math.abs(y.y - x.y) <= Math.max(1, y.h * 0.15) && Math.abs(y.h - x.h) <= y.h * 0.2 && x.x >= y.x && x.x - (y.x + y.l) <= y.h * 0.8 && x.x - (y.x + y.l) >= -y.h * 0.5);
    if (d) { d.t += `${x.x - (d.x + d.l) > d.h * 0.12 || / $/.test(d.t) || /^ /.test(x.t) ? ' ' : ''}${x.t}`; d.l = x.x + x.l - d.x; } else r.push({ ...x });
  }
  return r.map((x) => ({ ...x, t: propre(x.t) }));
}
const milieu = (x: Texte): number => x.x + x.l / 2;
// Lignes d'un même champ : même taille et serrées. `etage` : deux étages différents de la case ne se collent jamais (l'UE touche parfois la sous-partie).
function enBlocs(l: Texte[], etage: (y: number) => number): Bloc[] {
  const r: Bloc[] = [];
  for (const x of [...l].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const d = r.at(-1);
    if (d && Math.abs(d.h - x.h) <= x.h * 0.08 && d.bas - x.y <= x.h * 1.45 && etage(d.bas) === etage(x.y) && !vide(d.t) && !vide(x.t)) Object.assign(d, { t: `${d.t} ${x.t}`, bas: x.y, n: d.n + 1 });
    else r.push({ t: x.t, x: milieu(x), haut: x.y, bas: x.y, h: x.h, n: 1 });
  }
  return r;
}
const vide = (t: string): boolean => /^[-–—\s.]*$/.test(t);

// ---- ce qui est lu --------------------------------------------------------------------------------------------------------------------------
export type Genre = 'cours' | 'stage' | 'mineure';
export interface CoursLu { jour: number; debut: number; fin: number; genre: Genre; ue: string; sous: string; titre: string; prof: string } // '' : non renseigné
export interface Signale { jour: number | null; debut: number | null; fin: number | null; raison: 'vide' | 'illisible' | 'date'; texte: string }
export interface Lu { genre: 'fac' | 'mineure'; semaine: string | null; edite?: number; jours: number[]; cours: CoursLu[]; signales: Signale[]; demis?: string[]; numeros?: [number, number][] } // numeros : [lundi, numéro écrit par la fac], page par page ; jours : ceux que le PDF décrit ; demis : leurs matinées et après-midis vraiment lues (absent : jours entiers) ; edite : sa date, écrite en bas de page
export const demiDe = (jour: number, debut: number): string => `${jour}${debut < 750 ? 'm' : 's'}`; // avant ou après 12 h 30
export class ErreurEmploi extends Error {}

const PAS_LE_BON = 'Ce PDF n\'est pas un emploi du temps de la fac ni de la mineure.';
const mediane = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!;

// Où se trouve un bloc dans sa case, de l'horaire (0) à l'enseignant (1). Mesuré sur les vrais PDF : BCC 0,34 à 0,40 ; UE 0,46 à 0,52 ; sous-partie 0,61 à
// 0,67 ; intitulé 0,80 à 0,84, ou 0,72 à 0,73 quand il remplit aussi la place d'une sous-partie absente.
type Champ = 'bcc' | 'ue' | 'sous' | 'titre' | 'prof';
const champDe = (f: number, n: number): Champ => (f < 0.43 ? 'bcc' : f < 0.565 ? 'ue' : f < 0.69 && n < 3 ? 'sous' : f < 0.93 ? 'titre' : 'prof');
const etageDe = (f: number): number => (f < 0.43 ? 0 : f < 0.55 ? 1 : 2);
const HAUTEUR_RANGEE = 0.83; // d'une rangée d'horaires à la suivante, pour une largeur de colonne
const HAUTEUR_CASE = 0.82; // part de l'écart entre deux créneaux où finit une case ; sert seulement si aucun enseignant n'est écrit

function lireFac(pages: Texte[][]): Lu {
  const cours: CoursLu[] = [], signales: Signale[] = [], jours = new Set<number>(), demis = new Set<string>(), numeros: [number, number][] = [];
  let semaine: string | null = null, edite: number | undefined;
  for (const brut of pages) {
    const l = brut.filter((x) => !/@|information complementaire|merci de contacter/.test(sansAccents(x.t)));
    const s = l.find((x) => /^semaine\b/i.test(x.t));
    const numero = s ? /\d+/.exec(s.t)?.[0] ?? l.filter((x) => Math.abs(x.y - s.y) <= s.h * 0.3 && /^\d{1,2}$/.test(x.t))[0]?.t ?? null : null;
    semaine ??= numero;
    const e = l.map((x) => /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(x.t)).find((m) => m);
    edite ??= (e && jourDe(`${e[3]}-${e[2]}-${e[1]}`)) ?? undefined;
    // La rangée des jours est celle qui a le plus de dates : le titre de la page en a deux.
    const dates = l.flatMap((x) => { const d = lireDate(x.t); return d ? [{ ...d, x: milieu(x), y: x.y }] : []; });
    const rangee = dates.map((d) => dates.filter((e) => Math.abs(e.y - d.y) <= 8)).sort((a, b) => b.length - a.length)[0] ?? [];
    const colonnes = rangee.sort((a, b) => a.x - b.x);
    const jourVu = colonnes.find((c) => c.jour !== null)?.jour;
    if (Number(numero) && jourVu !== undefined && jourVu !== null) numeros.push([lundiDe(jourVu), Number(numero)]);
    const horaires = l.flatMap((x) => { const h = lireHoraire(x.t); return h && HORAIRE.exec(x.t)![0].length >= x.t.length - 2 ? [{ ...h, x: milieu(x), y: x.y }] : []; });
    if (!colonnes.length || !horaires.length) continue;
    const ecart = colonnes.length > 1 ? mediane(colonnes.slice(1).map((c, i) => c.x - colonnes[i]!.x)) : Infinity;
    const colonneDe = (x: number): (typeof colonnes)[number] | null => { const c = colonnes.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)); return Math.abs(c.x - x) < ecart * 0.5 ? c : null; };
    const hauts = [...new Set(horaires.map((h) => Math.round(h.y)))].sort((a, b) => b - a).filter((y, i, t) => i === 0 || t[i - 1]! - y > 20);
    const pas = hauts.length > 1 ? mediane(hauts.slice(1).map((y, i) => hauts[i]! - y)) : Math.min(Number.isFinite(ecart) ? ecart * HAUTEUR_RANGEE : Infinity, ...hauts.map((y) => y - Math.min(...l.map((x) => x.y)))); // une seule rangée : d'après la largeur des colonnes
    for (const c of colonnes) if (c.nom !== 'vendredi') { if (c.jour === null) signales.push({ jour: null, debut: null, fin: null, raison: 'date', texte: c.nom }); else jours.add(c.jour); }
    for (const [i, y] of hauts.entries()) {
      const rang = horaires.filter((h) => Math.abs(h.y - y) <= 20);
      const dedans = l.filter((x) => x.y < y - 5 && x.y > (hauts[i + 1] ?? y - pas) + 5);
      const enTetes = dedans.filter((x) => /^med$/i.test(x.t));
      const contenu = dedans.filter((x) => !enTetes.some((m) => Math.abs(m.y - x.y) <= m.h * 0.5)); // sans la ligne MED, MAIEU, DENT…
      const reponses = contenu.filter((x) => /^(oui|non)$/i.test(x.t) || vide(x.t));
      const cases = rang.flatMap((h) => {
        const col = colonneDe(h.x);
        if (!col || col.nom === 'vendredi') return [];
        const med = enTetes.filter((m) => colonneDe(milieu(m)) === col).sort((a, b) => a.x - b.x)[0];
        const rep = med && reponses.filter((r) => Math.abs(milieu(r) - milieu(med)) <= med.l * 1.2 && r.y < med.y && med.y - r.y < med.h * 5).sort((a, b) => b.y - a.y)[0];
        const sousReponses = rep ? rep.y - rep.h * 0.5 : med ? med.y - med.h * 1.5 : y;
        return [{ h, col, rep, textes: contenu.filter((x) => colonneDe(milieu(x)) === col && x.y < sousReponses) }];
      });
      const bas = Math.max(0, ...cases.flatMap((k) => k.textes.map((b) => y - b.y)));
      const fond = bas >= pas * 0.73 ? bas : pas * HAUTEUR_CASE;
      for (const { h, col, rep, textes } of cases) {
        if (col.jour === null) continue;
        demis.add(demiDe(col.jour, h.debut));
        const v: Record<Champ, string> = { bcc: '', ue: '', sous: '', titre: '', prof: '' };
        for (const b of enBlocs(textes, (z) => etageDe((y - z) / fond))) if (!vide(b.t)) { const k = /^BCC\s*\d/i.test(b.t) ? 'bcc' : champDe((y - (b.haut + b.bas) / 2) / fond, b.n); v[k] = propre(`${v[k]} ${b.t}`); }
        const { bcc, ...u } = v;
        const plein = !!(bcc || u.ue || u.sous || u.titre || u.prof), oui = !!rep && /^oui$/i.test(rep.t), base = { jour: col.jour, debut: h.debut, fin: h.fin };
        if (oui && (u.ue || u.sous || u.titre)) cours.push(coursDe(base, u));
        else if (oui) signales.push({ ...base, raison: 'vide', texte: '' });
        else if (plein && (!rep || vide(rep.t))) signales.push({ ...base, raison: 'illisible', texte: [u.ue, u.sous, u.titre].filter(Boolean).join(' · ') });
      }
    }
  }
  if (!jours.size && !signales.length) throw new ErreurEmploi(PAS_LE_BON);
  return { genre: 'fac', semaine, ...(edite === undefined ? {} : { edite }), jours: [...jours].sort((a, b) => a - b), demis: [...demis], ...(numeros.length ? { numeros } : {}), cours: fusionner(cours), signales: signales.filter((x, i, t) => t.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i) };
}
const pareil = (a: string, b: string): boolean => cleTexte(a) === cleTexte(b);
export const cleTexte = (t: string): string => sansAccents(propre(t)).replace(/[^a-z0-9]+/g, ' ').trim();
// Une matière d'anatomie écrite à la place de l'intitulé est sa sous-partie ; un intitulé qui répète la sous-partie n'apprend rien de plus.
function coursDe(b: Pick<CoursLu, 'jour' | 'debut' | 'fin'>, u: Pick<CoursLu, 'ue' | 'sous' | 'titre' | 'prof'>): CoursLu {
  if ([u.ue, u.sous, u.titre].some((t) => /^stage\b/.test(cleTexte(t)))) return { ...b, genre: 'stage', ue: '', sous: '', titre: 'Stage PASS', prof: '' };
  const deplace = /anatomie/.test(cleTexte(u.ue)) && !u.sous && !!u.titre && !!anatomieDe(u.titre);
  const x = deplace ? { ...u, sous: u.titre, titre: '' } : u;
  return { ...b, genre: 'cours', ...x };
}
const NOMS_ANATOMIE = /\b(paroi|tronc|membres?|thorax|abdomen|bassin|genitaux|pelvis|tete|cou)\b/;
const anatomieDe = (t: string): IdMatiere | null => { const c = cleTexte(t), m = NOMS_ANATOMIE.test(c) ? devinerMatiere(t) : null; return m?.startsWith('anat-') ? m : null; };

function lireMineure(pages: Texte[][]): Lu {
  const cours: CoursLu[] = [], signales: Signale[] = [], jours = new Set<number>();
  for (const l of pages) {
    const dates = l.flatMap((x) => { const d = lireDate(x.t); return d ? [{ ...d, x: milieu(x), y: x.y }] : []; });
    for (const d of dates) if (d.jour === null) signales.push({ jour: null, debut: null, fin: null, raison: 'date', texte: d.nom }); else jours.add(d.jour);
    for (const x of l) {
      const h = lireHoraire(x.t);
      const dessus = dates.filter((d) => d.y > x.y);
      if (!h || !dessus.length) continue;
      const y = Math.min(...dessus.map((d) => d.y)); // la rangée de dates juste au-dessus
      const col = dessus.filter((d) => Math.abs(d.y - y) <= x.h).reduce((a, b) => (Math.abs(b.x - milieu(x)) < Math.abs(a.x - milieu(x)) ? b : a));
      if (col.jour !== null) cours.push({ jour: col.jour, ...h, genre: 'mineure', ue: '', sous: '', titre: 'Mineure', prof: '' });
    }
  }
  if (!cours.length) throw new ErreurEmploi(PAS_LE_BON);
  return { genre: 'mineure', semaine: null, jours: [...jours].sort((a, b) => a - b), cours: fusionner(cours), signales };
}
// Créneaux qui se suivent sans trou et disent la même chose : un seul cours.
export function fusionner(l: CoursLu[]): CoursLu[] {
  const r: CoursLu[] = [];
  for (const x of [...l].sort((a, b) => a.jour - b.jour || a.debut - b.debut || a.fin - b.fin)) {
    const d = r.at(-1);
    if (d && d.jour === x.jour && d.genre === x.genre && d.debut === x.debut && d.fin === x.fin && pareil(d.titre, x.titre) && pareil(d.sous, x.sous)) continue; // le même créneau, deux fois
    if (d && d.jour === x.jour && d.fin === x.debut && d.genre === x.genre && pareil(d.ue, x.ue) && pareil(d.sous, x.sous) && pareil(d.titre, x.titre) && (x.titre || pareil(d.prof, x.prof))) {
      d.fin = x.fin;
      if (x.prof && !pareil(d.prof, x.prof)) d.prof = d.prof ? `${d.prof}, ${x.prof}` : x.prof;
    } else r.push({ ...x });
  }
  return r;
}
export function lireEmploi(pages: PageTexte[]): Lu {
  const l = pages.map((p) => enLignes(p.textes));
  const tout = l.flat();
  if (!tout.length) throw new ErreurEmploi('Ce PDF n\'a pas de texte lisible.');
  if (tout.some((x) => /^med$/i.test(x.t)) && tout.some((x) => lireDate(x.t))) return lireFac(l);
  if (tout.some((x) => lireDate(x.t)?.nom === 'vendredi') && tout.some((x) => lireHoraire(x.t))) return lireMineure(l);
  throw new ErreurEmploi(PAS_LE_BON);
}

// ---- lecture par Gemini, quand la lecture par position échoue (PDF scanné, autre mise en page) : une page à la fois, seulement si je le demande ------
export const CONSIGNE_EMPLOI = [
  'Tu lis une page de l\'emploi du temps d\'une faculté, donnée en image. Recopie seulement ce qui est écrit, sans rien deviner.',
  'Deux sortes de page : « fac » (une colonne par jour, chaque case a un horaire, une ligne MED, MAIEU, DENT, PHARMA, KINE et leurs réponses OUI ou NON) ; « mineure » (une colonne par vendredi, chaque case a seulement un horaire et un nom). Toute autre page : « autre », sans case.',
  '- cases : une par horaire. date : celle écrite en haut de sa colonne, « AAAA-MM-JJ ». debut et fin : l\'horaire écrit DANS la case, « HH:MM ».',
  '- med : la réponse sous MED seulement (« oui », « non », ou « vide » pour des tirets) ; « oui » dans une page « mineure ».',
  '- ue, sousPartie, intitule, enseignant : dans cet ordre dans la case ; une chaîne vide pour des tirets ou ce qui n\'est pas écrit.',
  '- N\'écris aucune case pour la colonne du vendredi d\'une page « fac ».',
].join('\n');
export const SCHEMA_EMPLOI = {
  type: 'OBJECT',
  properties: {
    genre: { type: 'STRING', enum: ['fac', 'mineure', 'autre'] },
    cases: { type: 'ARRAY', items: { type: 'OBJECT', properties: Object.fromEntries(['date', 'debut', 'fin', 'med', 'ue', 'sousPartie', 'intitule', 'enseignant'].map((k) => [k, { type: 'STRING' }])), required: ['date', 'debut', 'fin', 'med', 'ue', 'sousPartie', 'intitule', 'enseignant'] } },
  },
  required: ['genre', 'cases'],
} as const;
export function luDepuisGemini(o: unknown): Lu | null {
  const x = o as { genre?: unknown; cases?: unknown } | null;
  if (!x || (x.genre !== 'fac' && x.genre !== 'mineure' && x.genre !== 'autre') || !Array.isArray(x.cases)) return null;
  const { genre } = x, r: Lu = { genre: genre === 'mineure' ? 'mineure' : 'fac', semaine: null, jours: [], cours: [], signales: [] };
  if (genre === 'autre') return r;
  const jours = new Set<number>(), demis = new Set<string>();
  for (const c of x.cases as Record<string, unknown>[]) {
    const t = (k: string): string => (typeof c?.[k] === 'string' && !vide(c[k]) ? propre(c[k]).slice(0, 300) : '');
    const jour = jourDe(t('date')), h = lireHoraire(`${t('debut')}-${t('fin')}`);
    if (jour === null || !h) return null;
    if (genre === 'fac' && jourSemaine(jour) === 4) continue;
    jours.add(jour);
    demis.add(demiDe(jour, h.debut));
    const base = { jour, ...h }, u = { ue: t('ue'), sous: t('sousPartie'), titre: t('intitule'), prof: t('enseignant') };
    if (genre === 'mineure') r.cours.push({ ...base, genre: 'mineure', ue: '', sous: '', titre: 'Mineure', prof: '' });
    else if (/^oui$/i.test(t('med'))) { if (u.ue || u.sous || u.titre) r.cours.push(coursDe(base, u)); else r.signales.push({ ...base, raison: 'vide', texte: '' }); }
  }
  return { ...r, jours: [...jours].sort((a, b) => a - b), ...(genre === 'fac' ? { demis: [...demis] } : {}), cours: fusionner(r.cours) };
}
export const lusEnsemble = (l: Lu[]): Lu => {
  const utiles = l.filter((x) => x.jours.length);
  if (!utiles.length) throw new ErreurEmploi(PAS_LE_BON);
  return { genre: utiles[0]!.genre, semaine: null, jours: [...new Set(utiles.flatMap((x) => x.jours))].sort((a, b) => a - b), cours: fusionner(utiles.flatMap((x) => x.cours)), signales: utiles.flatMap((x) => x.signales), ...(utiles[0]!.genre === 'fac' ? { demis: [...new Set(utiles.flatMap((x) => x.demis ?? []))] } : {}) };
};

// ---- la matière d'un cours ------------------------------------------------------------------------------------------------------------------
// `table` : ce que j'ai corrigé dans les réglages (clé : `cleTexte` de l'UE, avec la sous-partie en anatomie).
export type TableUE = Record<string, IdMatiere>;
export const lireTableUE = (v: unknown): TableUE => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, m]) => !!k && estMatiere(m))) as TableUE;
export const cleUE = (c: Pick<CoursLu, 'ue' | 'sous'>): string => (/anatomie/.test(cleTexte(c.ue)) || !c.ue ? cleTexte(`${c.ue} ${c.sous}`) : cleTexte(c.ue));
export function matiereDe(c: Pick<CoursLu, 'genre' | 'ue' | 'sous' | 'titre'>, table: TableUE = {}): IdMatiere | null {
  if (c.genre !== 'cours') return null;
  const choisie = table[cleUE(c)];
  if (choisie) return choisie;
  if (/anatomie/.test(cleTexte(c.ue))) return anatomieDe(c.sous) ?? anatomieDe(c.titre);
  return devinerMatiere(c.ue) ?? (c.ue ? null : devinerMatiere(c.sous) ?? null);
}
export const CHOISIR_AU_CM = 'chapitre à choisir au CM';
// Le nom d'un cours : l'intitulé, sinon la sous-partie, sinon l'UE. `aChoisir` : le PDF ne dit pas quel chapitre.
export const nomLu = (c: Pick<CoursLu, 'ue' | 'sous' | 'titre'>): { titre: string; aChoisir: boolean } => ({ titre: c.titre || c.sous || c.ue, aChoisir: !c.titre });
export const lundiDe = (jour: number): number => jour - jourSemaine(jour);
