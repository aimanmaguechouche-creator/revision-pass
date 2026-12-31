// Répétition espacée (sections 9.4 et 10.5 bis) : jour de révision, intervalles, prochain retour, vacances. Calculs purs : la seule source est
// l'historique (jour, niveau donné, intervalle obtenu). Les dates de retour ne sont jamais enregistrées, elles se recalculent.
// Une date est un numéro de jour du calendrier (0 = 1er janvier 1970) : jamais des tranches de 24 h, donc aucun effet du changement d'heure.

// ---- jours ----------------------------------------------------------------------------------------------------------------
export const HEURE_DEBUT_JOUR = 4; // le jour de révision change à 4 h du matin, heure de Paris
const JOUR_MS = 86_400_000;
const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' });
const heuresLues = new Map<number, number>(); // une même heure donne toujours le même jour : relu des centaines de fois par le plan, lent à écrire autrement
export function jourRevision(ms: number): number {
  const h = Math.floor(ms / 3_600_000), su = heuresLues.get(h);
  if (su !== undefined) return su;
  const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  const jour = Date.UTC(p.year!, p.month! - 1, p.day!) / JOUR_MS - (p.hour! < HEURE_DEBUT_JOUR ? 1 : 0);
  if (heuresLues.size > 5000) heuresLues.clear();
  heuresLues.set(h, jour);
  return jour;
}
// « 2026-12-24 » ↔ numéro de jour ; null si la date n'existe pas.
export function jourDe(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const j = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / JOUR_MS : NaN;
  return Number.isFinite(j) && isoDe(j) === iso ? j : null;
}
export const isoDe = (jour: number): string => new Date(jour * JOUR_MS).toISOString().slice(0, 10);
export const dateLisible = (jour: number, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' }).format(jour * JOUR_MS);

// ---- vacances (périodes sans J) ----------------------------------------------------------------------------------------------
export interface Periode { debut: string; fin: string } // dates comprises, « 2026-12-17 »
export type Plage = [number, number]; // premier et dernier jour
export const VACANCES_PAR_DEFAUT: Periode[] = [{ debut: '2026-12-17', fin: '2027-01-03' }];
// Réglage jamais enregistré : les vacances de Noël. Liste vidée par moi : vide.
export function lireVacances(brut: unknown): Periode[] {
  if (!Array.isArray(brut)) return structuredClone(VACANCES_PAR_DEFAUT);
  return (brut as Partial<Periode>[]).filter((p): p is Periode => !!p && typeof p.debut === 'string' && typeof p.fin === 'string' && periodeValable(p as Periode)).map((p) => ({ debut: p.debut, fin: p.fin }));
}
export const periodeValable = (p: Periode): boolean => { const [a, b] = [jourDe(p.debut), jourDe(p.fin)]; return a !== null && b !== null && a <= b; };
// Périodes triées ; celles qui se touchent ou se recouvrent n'en font qu'une.
export function plages(l: Periode[]): Plage[] {
  const r: Plage[] = [];
  for (const [a, b] of l.filter(periodeValable).map((p): Plage => [jourDe(p.debut)!, jourDe(p.fin)!]).sort((x, y) => x[0] - y[0])) {
    const der = r.at(-1);
    if (der && a <= der[1] + 1) der[1] = Math.max(der[1], b);
    else r.push([a, b]);
  }
  return r;
}
export const vacancesLe = (jour: number, v: Plage[]): Plage | null => v.find(([a, b]) => jour >= a && jour <= b) ?? null;
// Le compte des jours depuis `depuis` : les jours de vacances ne comptent pas, sauf ceux de la période où la carte a été révisée (elle suit alors
// la répétition normale). Le retour d'une carte et le temps écoulé suivent ce même compte.
const compte = (jour: number, depuis: number, v: Plage[]): boolean => { const p = vacancesLe(jour, v); return !p || vacancesLe(depuis, v) === p; };
export function ajouterJours(depuis: number, n: number, v: Plage[]): number {
  let jour = depuis;
  for (let reste = n; reste > 0;) if (compte(++jour, depuis, v)) reste--;
  return jour;
}
export function joursEcoules(depuis: number, jusqua: number, v: Plage[]): number {
  let n = 0;
  for (let j = depuis + 1; j <= jusqua; j++) if (compte(j, depuis, v)) n++;
  return n;
}

// ---- intervalles (section 9.4) ----------------------------------------------------------------------------------------------------
export type Maitrise = 1 | 2 | 3 | 4;
export const MAITRISES: Maitrise[] = [1, 2, 3, 4];
export const NOMS_MAITRISE: Record<Maitrise, string> = { 1: 'Pas du tout maîtrisé', 2: 'Partiellement maîtrisé', 3: 'Maîtrisé', 4: 'Tout à fait maîtrisé' };
export const COURTS_MAITRISE: Record<Maitrise, string> = { 1: 'Pas du tout', 2: 'Partiellement', 3: 'Maîtrisé', 4: 'Tout à fait' };
export interface Intervalles { jours: Record<Maitrise, number>; fois: { 3: number; 4: number }; plafond: number }
export const intervallesParDefaut = (): Intervalles => ({ jours: { 1: 1, 2: 2, 3: 4, 4: 7 }, fois: { 3: 2, 4: 2.5 }, plafond: 30 });
export const BORNES = { jours: [1, 365], fois: [1, 10], plafond: [1, 365] } as const;
export function lireIntervalles(brut: unknown): Intervalles {
  const d = intervallesParDefaut();
  const o = (brut && typeof brut === 'object' ? brut : {}) as { jours?: Record<string, unknown>; fois?: Record<string, unknown>; plafond?: unknown };
  const nombre = (x: unknown, defaut: number, [min, max]: readonly [number, number], entier = true): number => (typeof x === 'number' && x >= min && x <= max && (!entier || Number.isInteger(x)) ? x : defaut);
  return {
    jours: { 1: nombre(o.jours?.[1], d.jours[1], BORNES.jours), 2: nombre(o.jours?.[2], d.jours[2], BORNES.jours), 3: nombre(o.jours?.[3], d.jours[3], BORNES.jours), 4: nombre(o.jours?.[4], d.jours[4], BORNES.jours) },
    fois: { 3: nombre(o.fois?.[3], d.fois[3], BORNES.fois, false), 4: nombre(o.fois?.[4], d.fois[4], BORNES.fois, false) },
    plafond: nombre(o.plafond, d.plafond, BORNES.plafond),
  };
}
// Arrondi au jour le plus proche (17,5 → 18), puis plafond.
export function intervalle(niveau: Maitrise, precedent: number, r: Intervalles): number {
  const n = niveau <= 2 ? r.jours[niveau] : Math.max(r.jours[niveau], precedent * r.fois[niveau as 3 | 4]);
  return Math.min(r.plafond, Math.max(1, Math.round(n)));
}

// ---- historique d'une carte ----------------------------------------------------------------------------------------------------------
// Une entrée par jour où la carte a été vue. L'intervalle obtenu ce jour-là est gardé : un réglage changé plus tard ne vaut que pour les
// réponses suivantes. Format court : c'est ce qui part le plus souvent dans la sauvegarde (2 Mo au plus, section 2.3).
export type Entree = [jour: number, niveau: Maitrise, intervalle: number];
export interface Suivi { id: string; h: Entree[] } // `id` : celui de la carte
export interface Regles { intervalles: Intervalles; vacances: Plage[] }

// Réponse donnée un jour. Plusieurs le même jour : la moins bonne compte. Carte révisée avant sa date : l'intervalle précédent est le temps
// vraiment écoulé, pas celui qui était prévu ; réussie (niveaux 3 et 4), elle ne revient jamais plus tôt que la date prévue avant cette journée.
// L'intervalle gardé est alors le nombre de jours jusqu'à cette date (il peut dépasser le plafond si je révise pendant les vacances).
// Renvoie le même tableau si rien ne change.
export function noter(h: Entree[], jour: number, niveau: Maitrise, r: Regles): Entree[] {
  const der = h.at(-1);
  const memeJour = !!der && der[0] >= jour; // jamais une entrée avant la dernière
  if (memeJour && niveau >= der[1]) return h;
  const avant = memeJour ? h.slice(0, -1) : h;
  const quand = memeJour ? der[0] : jour;
  const prec = avant.at(-1);
  const precedent = prec ? Math.min(prec[2], joursEcoules(prec[0], quand, r.vacances)) : 0;
  const prevue = niveau >= 3 ? joursEcoules(quand, retour(avant, r.vacances) ?? quand, r.vacances) : 0;
  return [...avant, [quand, niveau, Math.max(intervalle(niveau, precedent, r.intervalles), prevue)]];
}
// Jour du prochain retour ; null : jamais vue.
export const retour = (h: Entree[] | undefined, v: Plage[]): number | null => { const d = h?.at(-1); return d ? ajouterJours(d[0], d[2], v) : null; };
export const niveauDe = (h: Entree[] | undefined): Maitrise | null => h?.at(-1)?.[1] ?? null;
// Ce que chaque bouton annonce : jours du calendrier avant le retour.
export const joursAvantRetour = (h: Entree[], jour: number, niveau: Maitrise, r: Regles): number => { const n = noter(h, jour, niveau, r); return retour(n, r.vacances)! - Math.max(jour, n.at(-1)![0]); };
export const texteRetour = (jours: number): string => (jours <= 1 ? 'demain' : `${jours} j`);
