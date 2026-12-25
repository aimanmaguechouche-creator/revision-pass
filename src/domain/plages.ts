// Mes horaires de révision (étape 13) : un jour = une liste de plages, plus une variante facultative pour les jours de CM d'anatomie (ses plages, et un
// soir réservé au J0 d'anatomie). Et ce que je dis d'une journée précise : « Occupé », « C'est fini », fin des cours du matin, « Placer ce soir ».
// Calculs purs. Une heure est un nombre de minutes depuis minuit, dans le jour de révision (0 h 30 = 24 h 30).
import { horairesParDefaut, horaireValable, jourSemaine, lireHoraires, type Horaire, type PeriodeHoraires } from './methodeJ';
import { isoDe, jourDe } from './revision';

// ---- plages : réglage « plages » --------------------------------------------------------------------------------------------------------------
export interface VarianteAnatomie { plages: Horaire[]; soir: Horaire }
export interface JourPlages { plages: Horaire[]; anatomie?: VarianteAnatomie }
export interface PeriodePlages { des: string; jours: JourPlages[] } // 7 jours, du lundi au dimanche ; chaque période vaut jusqu'à la suivante
export interface ReglagesPlages { periodes: PeriodePlages[]; cours: boolean[] } // cours : les jours de la semaine où j'ai cours
export const PLAGES_MAX = 4;
export const coursParDefaut = (): boolean[] => [true, true, true, true, false, false, false];
const plageValable = (x: Partial<Horaire> | null | undefined): x is Horaire => horaireValable(x) && x.debut < x.fin;
// Dans l'ordre, sans se toucher ni se chevaucher.
export const plagesValables = (l: unknown): l is Horaire[] => Array.isArray(l) && l.length <= PLAGES_MAX && l.every(plageValable) && l.every((x, i) => i === 0 || l[i - 1]!.fin < x.debut);
const varianteValable = (x: Partial<VarianteAnatomie> | null | undefined): x is VarianteAnatomie => !!x && plagesValables(x.plages) && plageValable(x.soir) && (x.plages.at(-1)?.fin ?? 0) <= x.soir.debut;
export const jourValable = (x: Partial<JourPlages> | null | undefined): x is JourPlages => !!x && plagesValables(x.plages) && (x.anatomie === undefined || varianteValable(x.anatomie));
const copie = (l: Horaire[]): Horaire[] => l.map(({ debut, fin }) => ({ debut, fin }));
export const copieJour = (x: JourPlages): JourPlages => ({ plages: copie(x.plages), ...(x.anatomie ? { anatomie: { plages: copie(x.anatomie.plages), soir: { ...x.anatomie.soir } } } : {}) });
// Anciennes heures de l'étape 12 : chaque début-fin devient une plage ; un jour sans heure n'en a aucune.
export const convertir = (l: PeriodeHoraires[]): PeriodePlages[] => l.map((p) => ({ des: p.des, jours: p.jours.map((x) => ({ plages: x.debut < x.fin ? [{ debut: x.debut, fin: x.fin }] : [] })) }));
export const plagesParDefaut = (): ReglagesPlages => ({ periodes: convertir(horairesParDefaut()), cours: coursParDefaut() });
// `anciens` : le champ `tableau.horaires`, jamais modifié ni effacé. Tant que je n'ai rien changé ici, il est converti à chaque lecture, sans rien écrire.
export function lireReglagesPlages(brut: unknown, anciens: PeriodeHoraires[] | undefined): ReglagesPlages {
  const x = (brut && typeof brut === 'object' ? brut : {}) as { periodes?: unknown; cours?: unknown };
  const periodes = (Array.isArray(x.periodes) ? (x.periodes as (Partial<PeriodePlages> | null)[]) : []).filter((p): p is PeriodePlages => !!p && typeof p.des === 'string' && jourDe(p.des) !== null && Array.isArray(p.jours) && p.jours.length === 7 && p.jours.every(jourValable));
  const cours = Array.isArray(x.cours) && x.cours.length === 7 && x.cours.every((c) => typeof c === 'boolean') ? [...(x.cours as boolean[])] : coursParDefaut();
  return { periodes: periodes.length ? periodes.map((p) => ({ des: p.des, jours: p.jours.map(copieJour) })).sort((a, b) => a.des.localeCompare(b.des)) : convertir(lireHoraires(anciens)), cours };
}
export function jourPlagesLe(l: PeriodePlages[], jour: number): JourPlages {
  const p = l.filter((x) => jourDe(x.des)! <= jour).at(-1) ?? l[0]!;
  return p.jours[jourSemaine(jour)]!;
}

// ---- une journée précise : réglage « journee:<date> » --------------------------------------------------------------------------------------------
export type TypeBloc = 'cours' | 'colle' | 'autre'; // cours ou TD ; colle ou tutorat (15 min de pause après) ; autre
export const TYPES_BLOC: [TypeBloc, string][] = [['cours', 'Cours ou TD'], ['colle', 'Colle ou tutorat'], ['autre', 'Autre']];
export interface Bloc { id: string; debut: number; fin: number; type: TypeBloc }
// `finis` : « C'est fini », l'heure où j'ai touché le bouton, par identifiant de bloc. Le bloc garde ses heures : on peut annuler.
// `matin` : fin de mes cours du matin ; « aucun » : pas de cours ; absent : comme d'habitude. `soir` : J0 que j'accepte de faire après ma dernière plage.
// `repos` : « Jour de repos », seulement un samedi ou un dimanche (`estRepos`).
export interface Journee { occupes: Bloc[]; finis: Record<string, number>; matin?: number | 'aucun'; soir: string[]; repos?: true }
export const REGLAGE_JOURNEE = 'journee:';
export const idJournee = (jour: number): string => `${REGLAGE_JOURNEE}${isoDe(jour)}`;
export const journeeVide = (): Journee => ({ occupes: [], finis: {}, soir: [] });
export const estRepos = (jour: number, j: Pick<Journee, 'repos'>): boolean => !!j.repos && jourSemaine(jour) >= 5;
export const MINUIT = 24 * 60;
const minuteValable = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= MINUIT + 4 * 60;
export const blocValable = (x: Partial<Bloc> | null | undefined): x is Bloc => !!x && typeof x.id === 'string' && minuteValable(x.debut) && minuteValable(x.fin) && x.debut < x.fin && TYPES_BLOC.some(([t]) => t === x.type);
export function lireJournee(brut: unknown): Journee {
  const x = (brut && typeof brut === 'object' ? brut : {}) as { occupes?: unknown; finis?: unknown; matin?: unknown; soir?: unknown; repos?: unknown };
  const finis = Object.fromEntries(Object.entries(x.finis && typeof x.finis === 'object' ? x.finis : {}).filter(([, v]) => minuteValable(v))) as Record<string, number>;
  return {
    occupes: (Array.isArray(x.occupes) ? (x.occupes as Bloc[]) : []).filter(blocValable).map(({ id, debut, fin, type }) => ({ id, debut, fin, type })).sort((a, b) => a.debut - b.debut || a.fin - b.fin || a.id.localeCompare(b.id)), finis,
    ...(x.matin === 'aucun' || minuteValable(x.matin) ? { matin: x.matin } : {}), soir: Array.isArray(x.soir) ? x.soir.filter((i): i is string => typeof i === 'string') : [], ...(x.repos === true ? { repos: true as const } : {}),
  };
}

// ---- le temps libre d'un jour ----------------------------------------------------------------------------------------------------------------------
export const PAUSE_MIN = 15;
export const REPAS: Horaire = { debut: 12 * 60, fin: 13 * 60 };
const APRES_COURS = 30; // les révisions du matin commencent 30 min après la fin des cours
const MATIN_LIBRE = 9 * 60;
// Un bloc arrêté par « C'est fini » se termine à cette heure-là ; après une colle ou une séance du tutorat, 15 min de pause.
export const occupation = (b: Bloc, finis: Record<string, number> = {}): Horaire => ({ debut: b.debut, fin: Math.max(b.debut, Math.min(b.fin, finis[b.id] ?? Infinity)) + (b.type === 'colle' ? PAUSE_MIN : 0) });
export function retirer(l: Horaire[], pris: Horaire[]): Horaire[] {
  return pris.reduce((reste, p) => (p.fin <= p.debut ? reste : reste.flatMap((x) => [{ debut: x.debut, fin: Math.min(x.fin, p.debut) }, { debut: Math.max(x.debut, p.fin), fin: x.fin }].filter((y) => y.debut < y.fin && y.debut >= x.debut && y.fin <= x.fin))), l);
}
// Mes plages d'un jour, avec la fin de mes cours du matin : libre plus tôt, le temps gagné s'ajoute (jamais pendant le repas) ; encore en cours, rien avant.
export function plagesDuJour(j: JourPlages, matin: Journee['matin'], anatomie: boolean): { plages: Horaire[]; soir: Horaire | null } {
  const v = anatomie ? j.anatomie : undefined;
  const plages = copie(v?.plages ?? j.plages);
  const soir = v ? { ...v.soir } : null;
  if (matin === undefined) return { plages, soir };
  const des = matin === 'aucun' ? MATIN_LIBRE : matin + APRES_COURS;
  const premiere = plages[0]?.debut ?? REPAS.debut;
  const gagne = des < premiere ? retirer([{ debut: des, fin: premiere }], [REPAS]) : [];
  const l = [...gagne, ...(matin === 'aucun' ? plages : retirer(plages, [{ debut: 0, fin: des }]))];
  // Deux morceaux qui se touchent n'en font qu'un.
  return { plages: l.reduce<Horaire[]>((r, x) => { const d = r.at(-1); if (d && d.fin === x.debut) d.fin = x.fin; else r.push({ ...x }); return r; }, []), soir };
}
export const minutesLibres = (l: Horaire[]): number => l.reduce((s, x) => s + x.fin - x.debut, 0);
const PAUSES = 0.87;
// Ne sert plus qu'à dire la charge d'une journée : c'est le plan qui décide de ce qui rentre (domain/placement.ts).
export const tempsUtile = (plages: Horaire[], pris: Horaire[], minute: number): number => minutesLibres(retirer(plages, [...pris, { debut: 0, fin: Math.max(0, minute) }])) * PAUSES;

// ---- jours fériés ------------------------------------------------------------------------------------------------------------------------------------
function paques(a: number): number { // calendrier grégorien (Meeus)
  const n = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((8 * c + 13) / 25), t = (19 * n + c - e - g + 15) % 30, i = Math.floor(d / 4), k = d % 4, l = (32 + 2 * f + 2 * i - t - k) % 7, m = Math.floor((n + 11 * t + 22 * l) / 451);
  const mois = Math.floor((t + l - 7 * m + 114) / 31), jour = ((t + l - 7 * m + 114) % 31) + 1;
  return jourDe(`${a}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`)!;
}
const FIXES = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'];
export function estFerie(jour: number): boolean {
  const iso = isoDe(jour);
  const p = paques(Number(iso.slice(0, 4)));
  return FIXES.includes(iso.slice(5)) || [p + 1, p + 39, p + 50].includes(jour);
}
export const texteHeure = (minute: number): string => { const m = minute % MINUIT; return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`; };
