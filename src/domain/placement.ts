// Placement des J (étape 13, cahier 10.5). Une seule fonction, `ouvrirJournee`, remplit une journée, aujourd'hui comme un jour à venir ; ce qui n'y tient pas
// change de jour (domain/repartition.ts). Calculs purs : rien n'est lu ni écrit ici, et rien ne change une date de J ni ce que j'ai fait.
// L'ordre (domain/methodeJ.ts) décide QUI a une place, l'heure décide de l'affichage : un J n'est accepté que si tous ceux qui passent avant lui gardent
// la leur. La place se vérifie toujours dans de vrais créneaux, jamais sur un total de minutes.
import { CONTENU_RENFORT, dateJ, departJ, DERNIER_TOUR, dureeJ, etatLigne, estRenfort, finirJ, finirRenfort, idJ, idRenfort, joursSansVacances, jourSemaine, RETARD_LONG, type Contenu, type Entree, type Horaire, type JourJ, type Ligne, type Rang, type ReglesJ } from './methodeJ';
import type { Choix } from './equilibre';
import { matiere } from './matieres';
import { MINUIT, PAUSE_MIN, retirer } from './plages';
import { jourRevision, vacancesLe, type Plage } from './revision';

export const TRAVAIL_MAX = 90; // une pause après 1 h 30 de travail
export const PAUSE_COURTE = 5;
export const CARTES_GARDEES = 15; // minutes de cartes gardées face à un J1
export const MARGE = 15; // sous ce nombre de minutes d'écart, le plan du jour est gardé tel quel
const CARTES_MORCEAU = 5;
const RESTE_MIN = 10; // séance commencée qui a déjà pris son temps : ce qu'on lui garde encore
const SOIR_MAX = MINUIT;
const APRES_TOUS = 1e7;
const EN_FIN_DE_JOURNEE = 5e6; // le J0 d'anatomie du jour, sans soir réservé : après les autres
export const MARGE_FIN = 15; // le dernier J peut finir jusqu'à 15 min après mon heure de fin, si cela évite de le changer de jour
const ESSAIS_MAX = 400; // arrangements essayés avant de dire qu'un J0 ou un J1 ne tient pas

export type GenrePlace = 'j' | 'cartes' | 'anatomie' | 'eclair' | 'reserve' | 'relire';
export interface Place { id: string; genre: GenrePlace; debut: number; fin: number; tard?: true } // tard : après ma dernière plage, avec mon accord
interface Element { id: string; genre: GenrePlace; duree: number; dispo: number; rang: number; premier: boolean; dans?: number; marge?: true | undefined } // marge : à son jour, il peut dépasser un peu la fin de la journée ; premier : J0 ou J1, qui peut raccourcir une pause ; dans : le début du seul créneau où le mettre

// ---- remplir de vrais créneaux ------------------------------------------------------------------------------------------------------------------------
// À chaque instant, le premier élément de l'ordre qui tient avant la fin du créneau. Les cartes (qui se coupent) prennent les trous que rien d'autre ne
// remplit. `null` si un seul élément, ou une seule minute de cartes, n'a pas trouvé de place.
// `avant` : le travail qui touche le début d'un créneau (J commencé, qui ne bouge pas, ou ce que je viens de finir) ; il compte pour la pause de ce qui
// le suit, moins le repos déjà pris.
// `tard` : la fin de la journée et jusqu'où un J peut la dépasser ; il y commence toujours avant l'heure de fin.
interface Avant { a: number; minutes: number; repos: number }
interface Tard { fin: number; marge: number }
const limiteDe = (x: Element, fin: number, tard: Tard | null): number => (tard && x.marge && fin === tard.fin ? tard.marge : fin);
function remplir(trous: Horaire[], elements: Element[], cartes: number, avant: Avant[] = [], tard: Tard | null = null): Place[] | null {
  const attente = [...elements].sort((a, b) => a.rang - b.rang);
  const places: Place[] = [];
  let reste = cartes;
  for (const { debut, fin } of trous) {
    const tient = (t: number): Element | undefined => attente.find((x) => (x.dans === undefined || x.dans === debut) && x.dispo <= t && t < fin && t + x.duree <= limiteDe(x, fin, tard));
    const morceau = (t: number, limite = fin): boolean => reste > 0 && limite - t >= Math.min(CARTES_MORCEAU, reste);
    const fait = avant.filter((x) => x.a === debut);
    let travail = fait.reduce((s, x) => s + x.minutes, 0), repos = Math.max(0, ...fait.map((x) => x.repos));
    for (let t = debut; t < fin;) {
      if (travail >= TRAVAIL_MAX) {
        const longue = Math.max(0, PAUSE_MIN - repos), courte = Math.max(0, PAUSE_COURTE - repos);
        const long = tient(t + longue), court = tient(t + courte);
        const mieux = court?.premier && (!long || court.rang < long.rang);
        const rienDautre = !long && (court || (!morceau(t + longue) && morceau(t + courte)));
        t += mieux || rienDautre ? courte : longue;
        travail = repos = 0;
        continue;
      }
      const x = tient(t);
      if (x) {
        attente.splice(attente.indexOf(x), 1);
        places.push({ id: x.id, genre: x.genre, debut: t, fin: t + x.duree });
        t += x.duree;
        travail += x.duree;
        continue;
      }
      const suivant = Math.min(...attente.filter((y) => (y.dans === undefined || y.dans === debut) && y.dispo > t && y.dispo < fin && y.dispo + y.duree <= limiteDe(y, fin, tard)).map((y) => y.dispo)); // un J0 dont le CM n'est pas fini
      const limite = Math.min(fin, suivant);
      if (morceau(t, limite)) {
        const n = Math.min(reste, limite - t);
        places.push({ id: 'cartes', genre: 'cartes', debut: t, fin: t + n });
        reste -= n;
        t += n;
        travail += n;
      } else if (suivant < fin) { if (suivant - t >= PAUSE_MIN) travail = 0; t = suivant; } else break;
    }
  }
  return attente.length || reste > 0 ? null : places;
}

// Un élément de plus : à son rang dans la journée ; s'il y dérange quelqu'un, dans ce que les autres laissent libre, ou dans un créneau plus tardif.
const essais = (x: Element, trous: Horaire[]): Element[] => [x, { ...x, rang: x.rang + APRES_TOUS }, ...trous.filter((h) => h.debut > x.dispo && h !== trous[0] && h.fin - h.debut >= x.duree).map((h) => ({ ...x, dispo: h.debut }))];
// D'autres arrangements, avant de dire qu'un J0 ou un J1 ne tient pas : chacun dans un créneau précis, les plus longs d'abord. Le J0 d'anatomie du jour cherche
// à partir du dernier créneau, les autres à partir du premier. `null` : aucun ne garde tout le monde.
function chercher(trous: Horaire[], elements: Element[], cartes: number, avant: Avant[], tard: Tard | null): Element[] | null {
  const ordre = [...elements].sort((a, b) => b.duree - a.duree || a.rang - b.rang), reste = trous.map((h) => (tard && h.fin === tard.fin ? tard.marge : h.fin) - h.debut);
  let n = 0;
  const poser = (i: number, l: Element[]): Element[] | null => {
    if (i === ordre.length) {
      n++;
      if (remplir(trous, l, cartes, avant, tard)) return l;
      const courts = l.map((x) => ({ ...x, rang: x.dispo * 1000 + x.duree }));
      return remplir(trous, courts, cartes, avant, tard) ? courts : null;
    }
    const x = ordre[i]!, k = trous.map((_, j) => j);
    for (const j of x.rang >= EN_FIN_DE_JOURNEE ? k.reverse() : k) {
      const h = trous[j]!;
      if (n >= ESSAIS_MAX || reste[j]! < x.duree || Math.max(h.debut, x.dispo) + x.duree > limiteDe(x, h.fin, tard)) continue;
      reste[j]! -= x.duree;
      const r = poser(i + 1, [...l, { ...x, dans: h.debut }]);
      reste[j]! += x.duree;
      if (r) return r;
    }
    return null;
  };
  return poser(0, []);
}

// ---- aujourd'hui et demain ------------------------------------------------------------------------------------------------------------------------------
export interface OptionsPlan {
  minute: number; // maintenant ; 0 pour demain
  plages: Horaire[];
  soir: Horaire | null; // réservé au J0 d'anatomie du jour
  pris: Horaire[]; // ce qui bloque, pause après une colle comprise
  ordre: Entree[];
  limite: number | null; // rattrapage encore possible aujourd'hui, en minutes ; null : pause pédagogique
  eclair: number;
  anatomie: number;
  cartes: (sansPlace: ReadonlySet<string>) => number; // minutes de cartes à revoir ; celles d'un cours (son identifiant) dont le J n'a pas de place y comptent
  relire?: Relire | null; // « Relire le CM d'anatomie », le jour d'un CM d'anatomie
  reserve: number; // minutes gardées pour les J0 que je n'ai pas encore ajoutés
  travail?: { minutes: number; fin: number } | null; // ce que je viens de finir sans pause
  ceSoir: string[]; // J0 que j'accepte de faire après ma dernière plage
}
// « Relire le CM d'anatomie » (décision du 01/01/2027) : 15 min, facultatif, un seul par jour. Pas un J : il ne prend que ce qui reste quand tout le reste est placé.
export const RELIRE_MIN = 15;
export const RELIRE_DES = 18 * 60; // le soir de préférence
// dispo : la fin du CM ; soir : le soir des jours d'anatomie, s'il existe ; debut : déjà commencé à cette heure-là, il n'en bouge plus.
export interface Relire { dispo: number; soir: Horaire | null; debut: number | null }
function placeRelire(x: Relire, o: OptionsPlan, places: Place[]): Place | null {
  const tient = (l: Horaire[], des: number): number | undefined => retirer(l, [...o.pris, ...places]).map((h) => ({ debut: Math.max(h.debut, des), fin: h.fin })).find((h) => h.fin - h.debut >= RELIRE_MIN)?.debut;
  const place = (debut: number | undefined): Place | null => (debut === undefined ? null : { id: 'relire', genre: 'relire', debut, fin: debut + RELIRE_MIN });
  if (x.debut !== null) return places.some((p) => p.debut < x.debut! + RELIRE_MIN && p.fin > x.debut!) ? null : place(x.debut);
  const des = Math.max(o.minute, x.dispo), soir = x.soir ? [x.soir] : [];
  const tot = retirer(o.plages, [...o.pris, ...places]).map((h) => ({ debut: Math.max(h.debut, des), fin: h.fin })).filter((h) => h.fin - h.debut >= RELIRE_MIN).at(-1);
  return place(tient(o.plages, Math.max(des, RELIRE_DES)) ?? tient(soir, des) ?? (tot && tot.fin - RELIRE_MIN));
}
export interface Plan { places: Place[]; sansPlace: string[]; cartesSansPlace: number; cartes: number }
// Une journée remplie, où l'on peut encore ajouter un J venu d'un autre jour. `essayer` : l'heure où elle finirait avec lui ; `null` : il n'y tient pas, ou
// quelqu'un y perdrait sa place. `valider` : le dernier essai réussi est gardé.
export interface Journee { plan: () => Plan; essayer: (e: Entree) => number | null; valider: () => void }
export function ouvrirJournee(o: OptionsPlan): Journee {
  const premiere = placer(o, o.cartes(new Set())), p = premiere.plan();
  const sans = new Set(o.ordre.filter((e) => p.sansPlace.includes(e.id)).map((e) => e.ligne.id));
  const cartes = sans.size ? o.cartes(sans) : p.cartes;
  return cartes === p.cartes ? premiere : placer(o, cartes); // replacé une seule fois
}
export const planDuJour = (o: OptionsPlan): Plan => ouvrirJournee(o).plan();
const parHeure = (a: Place, b: Place): number => a.debut - b.debut || a.fin - b.fin;
const passe = (minute: number): Horaire => ({ debut: 0, fin: Math.max(0, minute) });
function placer(o: OptionsPlan, cartesTotal: number): Journee {
  const fixes: Place[] = [];
  const pris = [...o.pris, passe(o.minute)];
  const finJour = Math.max(0, ...o.plages.map((h) => h.fin), o.soir?.fin ?? 0);
  const tard: Tard = { fin: finJour, marge: Math.max(finJour, Math.min(finJour + MARGE_FIN, ...o.pris.filter((h) => h.fin > finJour).map((h) => h.debut))) };
  const elements = new Map<string, Element>();
  const element = (e: Entree, rang: number): Element => ({ id: e.id, genre: 'j', duree: e.commence ? Math.max(RESTE_MIN, e.duree - (e.ouvert?.actif ?? 0)) : e.duree, dispo: e.dispo, rang: e.commence ? rang - o.ordre.length : e.soir ? EN_FIN_DE_JOURNEE + rang : rang, premier: e.groupe <= 2, ...(e.avance ? {} : { marge: true as const }) }); // la marge évite de changer de jour, elle n'accueille pas un J venu d'ailleurs (`essayer`)
  o.ordre.forEach((e, rang) => {
    const debut = e.ouvert?.debut ?? null;
    // Un J commencé ne bouge jamais, sauf si un événement est venu se poser sur ce qui lui reste : jamais deux choses en même temps.
    if (e.commence && debut !== null && debut + e.duree > o.minute && !o.pris.some((p) => p.debut < debut + e.duree && p.fin > Math.max(debut, o.minute)) && !fixes.some((p) => p.debut < debut + e.duree && p.fin > debut)) {
      fixes.push({ id: e.id, genre: 'j', debut, fin: debut + e.duree });
      return;
    }
    elements.set(e.id, element(e, rang));
  });
  pris.push(...fixes);
  const commences = [...fixes];
  const fini = o.travail && o.travail.fin <= o.minute && o.minute - o.travail.fin < PAUSE_MIN ? o.travail : null;
  const suite = fini && commences.find((p) => Math.abs(p.debut - fini.fin) < PAUSE_COURTE); // enchaîné : les deux temps s'ajoutent
  const avant: Avant[] = [...commences.map((p) => ({ a: p.fin, minutes: p.fin - p.debut + (p === suite ? fini!.minutes : 0), repos: 0 })), ...(fini && !commences.length ? [{ a: o.minute, minutes: fini.minutes, repos: o.minute - fini.fin }] : [])];
  // Le soir d'anatomie, pour le premier J0 d'anatomie du jour. Déjà pris, ou trop court : l'après-midi, comme les autres.
  for (const e of o.soir ? o.ordre.filter((x) => x.soir && elements.has(x.id)) : []) {
    const x = elements.get(e.id)!;
    const t = [o.soir!.fin, tard.marge].flatMap((fin) => retirer([{ debut: o.soir!.debut, fin }], pris).map((h) => ({ ...h, debut: Math.max(h.debut, x.dispo) })).filter((h) => h.debut < o.soir!.fin && h.fin - h.debut >= x.duree))[0];
    if (!t) continue;
    fixes.push({ id: x.id, genre: 'j', debut: t.debut, fin: t.debut + x.duree });
    elements.delete(x.id);
    break;
  }
  const libres = retirer(o.plages, pris);
  let trous = libres;
  let acceptes: Element[] = [];
  let cartes = 0;
  let plan: Place[] = [];
  let marge: Tard | null = null; // la marge de fin, seulement une fois qu'un J en a besoin
  const essayer = (l: Element[], c: number, dans = trous, m = marge): boolean => {
    const p = remplir(dans, l, c, avant, m);
    if (!p) return false;
    [plan, acceptes, cartes, trous, marge] = [p, l, c, dans, m];
    return true;
  };
  // Un J0 ou un J1 qui ne tient pas : d'autres arrangements d'abord. Puis la marge de fin, pour ce J en dernier de préférence.
  const arranger = (x: Element, m: Tard | null): boolean => { const l = x.premier && x.genre === 'j' ? chercher(trous, [...acceptes, x].map(({ dans: _, ...y }) => y), cartes, avant, m) : null; return !!l && essayer(l, cartes, trous, m); };
  const prendre = (x: Element): boolean => {
    const l = essais(x, trous);
    if (l.some((y) => essayer([...acceptes, y], cartes)) || arranger(x, marge)) return true;
    return !!x.marge && !marge && tard.marge > tard.fin && ([l[1]!, l[0]!, ...l.slice(2)].some((y) => essayer([...acceptes, y], cartes, trous, tard)) || arranger(x, tard));
  };
  const cartesJusqua = (max: number): void => { for (let c = max; c > cartes && !essayer(acceptes, c);) c--; };
  const sans: Element[] = [];
  const groupe = (f: (e: Entree) => boolean): void => { for (const e of o.ordre) { const x = elements.get(e.id); if (x && f(e) && !prendre(x)) sans.push(x); } };
  const compte = (e: Entree): boolean => [3, 5, 6].includes(e.groupe);
  // Ce qui cède en dernier est accepté en premier.
  groupe((e) => e.commence);
  groupe((e) => !e.commence && e.groupe === 1);
  for (let r = o.reserve, n = 1; r > 0; n++) {
    const taille = [90, 60, 45, 30].map((d) => Math.min(d, r)).find((d) => prendre({ id: `reserve:${n}`, genre: 'reserve', duree: d, dispo: 0, rang: 1e6 + n, premier: true }));
    if (!taille) break;
    r -= taille;
  }
  cartesJusqua(Math.min(CARTES_GARDEES, cartesTotal));
  groupe((e) => !e.commence && e.groupe === 2);
  cartesJusqua(cartesTotal);
  if (o.anatomie) prendre({ id: 'anatomie', genre: 'anatomie', duree: o.anatomie, dispo: 0, rang: 1e6, premier: false });
  let rattrapage = o.ordre.filter((e) => e.commence && compte(e)).reduce((s, e) => s + e.duree, 0);
  for (const e of o.ordre) {
    const x = elements.get(e.id);
    if (!x || e.commence || e.groupe <= 2) continue;
    if ((compte(e) && o.limite !== null && rattrapage + e.duree > o.limite) || !prendre(x)) sans.push(x);
    else if (compte(e)) rattrapage += e.duree;
  }
  const plus: Entree[] = []; // venus d'un autre jour
  const finir = (): Plan => {
    // Le J éclair ne prend que la place qui reste une fois tous les J placés, ceux venus d'un autre jour compris : il n'en déplace aucun. Juste après la dernière
    // activité, ou au créneau libre suivant s'il n'y reste pas 20 min ; sinon dans le dernier trou assez long ; sinon aucune place. Le J0 d'anatomie du soir ne
    // compte pas : le J éclair reste avant.
    const derniere = Math.max(0, ...[...commences, ...plan].map((p) => p.fin));
    const reste20 = o.eclair ? retirer(o.plages, [...pris, ...fixes, ...plan]).filter((x) => x.fin - x.debut >= o.eclair) : [];
    const h = reste20.find((x) => x.debut >= derniere) ?? reste20.at(-1);
    let places: Place[] = [...fixes, ...(h ? [{ id: 'eclair', genre: 'eclair' as const, debut: h.debut, fin: h.debut + o.eclair }] : []), ...plan];
    // « Placer ce soir » : après ma dernière plage, avant minuit.
    const reste = [...sans];
    for (const id of o.ceSoir) {
      const x = reste.find((y) => y.id === id);
      const debut = x && creneauDuSoir(x, o, places);
      if (debut === undefined || debut === null) continue;
      places = [...places, { id, genre: 'j', debut, fin: debut + x!.duree, tard: true }];
      reste.splice(reste.indexOf(x!), 1);
    }
    const ids = new Set(reste.map((x) => x.id)), relire = o.relire && placeRelire(o.relire, o, places);
    if (relire) places = [...places, relire];
    return { places: places.sort(parHeure), sansPlace: o.ordre.filter((e) => ids.has(e.id)).map((e) => e.id), cartes: cartesTotal, cartesSansPlace: cartesTotal - cartes };
  };
  let garde: (() => void) | null = null;
  return {
    plan: finir,
    valider: () => { garde?.(); garde = null; },
    essayer: (e) => {
      garde = null;
      if (compte(e) && o.limite !== null && rattrapage + e.duree > o.limite) return null;
      if (trous.reduce((n, h) => n + h.fin - h.debut, 0) + tard.marge - tard.fin < e.duree + plan.reduce((n, p) => n + p.fin - p.debut, 0)) return null; // inutile de chercher
      const avantLui = [plan, acceptes, cartes, trous, marge] as const;
      const fin = prendre({ ...element(e, o.ordre.length + plus.length), marge: undefined }) ? Math.max(...finir().places.filter((p) => p.genre !== 'eclair' && p.genre !== 'relire').map((p) => p.fin)) : null;
      const apresLui = [plan, acceptes, cartes, trous, marge] as const;
      [plan, acceptes, cartes, trous, marge] = avantLui;
      if (fin !== null) garde = () => { [plan, acceptes, cartes, trous, marge] = apresLui; plus.push(e); if (compte(e)) rattrapage += e.duree; };
      return fin;
    },
  };
}
// Heure possible ce soir, après ma dernière plage et avant minuit ; null : plus assez de temps.
export function creneauDuSoir(x: { duree: number; dispo: number }, o: Pick<OptionsPlan, 'minute' | 'plages' | 'soir' | 'pris'>, places: Place[]): number | null {
  const des = Math.max(o.minute, x.dispo, o.plages.at(-1)?.fin ?? 0, o.soir?.fin ?? 0);
  return retirer([{ debut: des, fin: SOIR_MAX }], [...o.pris, ...places]).find((h) => h.fin - h.debut >= x.duree)?.debut ?? null;
}

// ---- le plan gardé -----------------------------------------------------------------------------------------------------------------------------------------
// Gardé en entier tant qu'il reste juste : rien de nouveau, et moins de 15 min d'écart. Sinon, refait en entier à partir de maintenant.
export interface Attendu { id: string; duree: number; dispo: number; commence: boolean; debut: number | null }
// `avances`, `repousses` : ce que l'équilibrage a choisi (domain/equilibre.ts) ; `montres` : tout ce qu'il a avancé dans la journée ; gardé avec le plan, jamais dans les données sauvegardées.
// `autres` : ce que l'équilibrage (ou la veille d'un repos) avait choisi avant qu'un repos posé dans la journée ne prenne sa place : repos annulé, il revient.
export type ModeChoix = 'equilibre' | 'approche' | 'veille' | 'repos';
const NIVEAUX: Record<ModeChoix, number> = { equilibre: 0, approche: 1, veille: 1, repos: 2 };
export interface PlanGarde extends Plan { id: string; jour: number; cle: string; attendus: Attendu[]; avances?: string[]; repousses?: string[]; montres?: string[]; autres?: Partial<Record<ModeChoix, Choix>>;
  relu?: true; // « Relire le CM d'anatomie » : son heure est passée, il ne revient pas aujourd'hui
  venus?: string[]; // J d'un jour suivant trop plein, avancés aujourd'hui (domain/repartition.ts)
  venusVus?: string[]; // tous ceux de la journée : l'un d'eux ne tient plus, il reste à noter jusqu'au soir
  deplaces?: Record<string, number>; // le jour donné à chaque J qui a changé de jour
}
// Pourquoi ce plan a avancé ou repoussé des J : c'est écrit à la fin de sa clé, après les réglages du jour.
export function modeDuPlan({ cle }: Pick<PlanGarde, 'cle'>): ModeChoix | null {
  const fin = cle.slice(cle.lastIndexOf(']') + 1);
  return fin.includes(' repos') ? 'repos' : fin.includes(' avant ') ? 'veille' : fin.includes(' approche') ? 'approche' : fin.includes(' équilibré') ? 'equilibre' : null;
}
// Les choix à garder de côté quand la journée passe à ce mode : ceux des modes plus ordinaires, jamais les autres.
export function choixDeCote(p: PlanGarde, mode: ModeChoix | null): PlanGarde['autres'] {
  if (!mode) return undefined;
  const sien = modeDuPlan(p);
  const tous: PlanGarde['autres'] = { ...p.autres, ...(sien && (p.avances?.length || p.repousses?.length || p.montres?.length) ? { [sien]: { avances: p.avances ?? [], repousses: p.repousses ?? [], montres: p.montres ?? [] } } : {}) };
  const l = Object.entries(tous).filter(([m]) => NIVEAUX[m as ModeChoix] < NIVEAUX[mode]);
  return l.length ? Object.fromEntries(l) : undefined;
}
export const idPlan = (jour: number): string => `plan:${jour}`;
export const attendusDe = (o: OptionsPlan): Attendu[] => [
  ...o.ordre.map((e) => ({ id: e.id, duree: e.duree, dispo: e.dispo, commence: e.commence, debut: e.ouvert?.debut ?? null })),
  ...([['anatomie', o.anatomie], ['eclair', o.eclair]] as const).filter(([, n]) => n > 0).map(([id, duree]) => ({ id, duree, dispo: 0, commence: false, debut: null })),
  ...(o.relire ? [{ id: 'relire', duree: RELIRE_MIN, dispo: o.relire.dispo, commence: false, debut: null }] : []),
];
// Tout ce qui, en changeant, refait le plan. `limite` : la limite entière, pas ce qu'il en reste, sinon chaque J fait le referait.
export const cleDuPlan = (o: OptionsPlan, limite: number | null): string => JSON.stringify([o.plages, o.soir, o.pris, limite, o.reserve, o.ceSoir]);
export function encoreJuste(p: PlanGarde, o: OptionsPlan, cle: string): boolean {
  if (p.cle !== cle) return false;
  const avant = new Map(p.attendus.map((x) => [x.id, x]));
  const places = new Map(p.places.filter((x) => x.genre !== 'cartes').map((x) => [x.id, x]));
  const attendus = attendusDe(o);
  let ecart = 0;
  for (const x of attendus) {
    const a = avant.get(x.id);
    if (!a || a.dispo !== x.dispo || (a.commence && !x.commence)) return false; // nouveau, ou séance abandonnée
    ecart += Math.abs(a.duree - x.duree);
    const l = places.get(x.id);
    if (x.id === 'relire') continue; // facultatif : son heure passée ne met pas ma journée en retard
    if (!l) { if (x.commence && !a.commence) return false; continue; }
    if (x.commence ? (!a.commence && Math.abs((x.debut ?? -Infinity) - l.debut) >= MARGE) || o.minute - l.fin >= MARGE : o.minute - l.debut >= MARGE) return false; // en retard sur le plan
  }
  if (ecart >= MARGE) return false;
  const la = new Set(attendus.map((x) => x.id));
  // Parti (fait, supprimé) en laissant un vrai trou devant moi : les autres peuvent remonter.
  for (const x of places.values()) if (x.genre !== 'reserve' && x.genre !== 'relire' && !la.has(x.id) && x.fin - Math.max(o.minute, x.debut) >= MARGE) return false;
  const sans = new Set(o.ordre.filter((e) => p.sansPlace.includes(e.id)).map((e) => e.ligne.id));
  const prevues = p.places.filter((x) => x.genre === 'cartes').reduce((s, x) => s + Math.max(0, x.fin - Math.max(x.debut, o.minute)), 0);
  return Math.abs(o.cartes(sans) - p.cartesSansPlace - prevues) < MARGE;
}
// Ce qui reste à faire d'un plan gardé.
export function resteDuPlan(p: PlanGarde, o: OptionsPlan): Plan {
  const la = new Set(attendusDe(o).map((x) => x.id));
  const cartes = o.cartes(new Set(o.ordre.filter((e) => p.sansPlace.includes(e.id)).map((e) => e.ligne.id)));
  return { cartes, cartesSansPlace: Math.min(cartes, p.cartesSansPlace), sansPlace: p.sansPlace.filter((id) => la.has(id)), places: p.places.filter((x) => (x.genre === 'cartes' ? cartes > 0 && x.fin > o.minute : x.genre === 'reserve' || x.genre === 'relire' ? x.fin > o.minute && (x.genre === 'reserve' || la.has(x.id)) : la.has(x.id))) };
}

// ---- demain : on suppose le plan d'aujourd'hui fait ---------------------------------------------------------------------------------------------------------
export function supposerFait(lignes: Ligne[], jours: JourJ[], ids: ReadonlySet<string>, jour: number, v: Plage[], regles?: ReglesJ): JourJ[] {
  return lignes.flatMap((l) => {
    const siens = jours.filter((j) => j.ligne === l.id);
    const e = etatLigne(l, siens, jour, v, regles);
    const avance = !e.seance && e.suivant && ids.has(idJ(l.id, e.suivant.r)) ? e.suivant.date - jour : 0; // un J avancé
    const ecrits = avance ? finirJ(l, siens, jour, v, { s: null, f: null }, regles, avance) : e.seance && ids.has(idJ(l.id, e.seance.r)) ? finirJ(l, siens, jour, v, { s: null, f: null }, regles) : e.renfort && ids.has(idRenfort(l.id, e.renfort.r)) ? finirRenfort(l, siens, jour, v, { f: null }, regles) : null;
    return ecrits ? [...siens.filter((j) => !ecrits.some((x) => x.id === j.id)), ...ecrits] : siens;
  });
}

// ---- la réserve pour les J0 ------------------------------------------------------------------------------------------------------------------------------------
export const RESERVE_J0 = 150;
export const FIN_RESERVE = 15 * 60;
const SANS_AJOUT_MAX = 7;
// `sansCours` : vacances, pause pédagogique, jour férié, « Pas de cours », ou jour de la semaine sans cours. `ajoutes` : durée des J0 du jour déjà ajoutés.
export function reserveJ0(x: { minute: number; sansCours: boolean; ajoutes: number; dernierAjout: number | null; auj: number; creux: Plage[] }): number {
  if (x.sansCours || x.minute >= FIN_RESERVE || x.dernierAjout === null || joursSansVacances(x.dernierAjout, x.auj, x.creux) > SANS_AJOUT_MAX) return 0;
  return Math.max(0, RESERVE_J0 - x.ajoutes);
}

// ---- les heures indicatives : d'après-demain au 18 avril ---------------------------------------------------------------------------------------------------------
export interface Prevue { id: string; ligne: Ligne; renfort: boolean; r: Rang; duree: number; dispo?: number; contenu?: Contenu } // dispo : la fin de son CM, pour le J0 d'un cours importé
// Les J à venir et les renforts déjà prévus, jour par jour : ni retard, ni report. Ordre fixe, sans le score : J0 des cours importés, J1, autres J (cours le plus ancien d'abord), renforts.
export function toutesPrevues(lignes: Ligne[], joursDe: (id: string) => JourJ[], auj: number, v: Plage[], regles?: ReglesJ): Map<number, Prevue[]> {
  const r = new Map<number, Prevue[]>();
  const poser = (jour: number, x: Prevue): void => { if (jour < DERNIER_TOUR && !vacancesLe(jour, v)) r.set(jour, [...(r.get(jour) ?? []), x]); };
  for (const l of lignes) {
    const e = etatLigne(l, joursDe(l.id), auj, v, regles);
    for (const c of e.cases) if (c.etat === 'a-venir' || c.etat === 'attend-j0') poser(c.date, { id: idJ(l.id, c.r), ligne: l, renfort: false, r: c.r, duree: dureeJ(l, c.r, 'normal', 0, regles), ...(c.r === 0 && l.fin && c.date === l.j0 ? { dispo: l.fin } : {}) });
    if (e.renfort) poser(e.renfort.date, { id: idRenfort(l.id, e.renfort.r), ligne: l, renfort: true, r: e.renfort.r, duree: e.renfort.duree, contenu: CONTENU_RENFORT[e.renfort.taille] });
  }
  const rang = (x: Prevue): number => (x.renfort ? 2 : x.r === 0 ? -1 : x.r === 1 ? 0 : 1);
  for (const x of r.values()) x.sort((a, b) => rang(a) - rang(b) || a.ligne.j0 - b.ligne.j0 || a.ligne.cree - b.ligne.cree || a.ligne.id.localeCompare(b.ligne.id) || a.r - b.r);
  return r;
}
export const seancesPrevues = (lignes: Ligne[], joursDe: (id: string) => JourJ[], auj: number, jour: number, v: Plage[], regles?: ReglesJ): Prevue[] => toutesPrevues(lignes, joursDe, auj, v, regles).get(jour) ?? [];
// Les J qui suivent un J0 fait ce jour-là, en retard : au plus tôt le lendemain, en une seule séance s'ils tombent le même jour travaillé.
// `ouvre` : ce jour-là s'il est travaillé, sinon le premier qui suit ; `null` : plus aucun avant le 19 avril.
export function suiteDuJ0(l: Ligne, jours: JourJ[], jour: number, v: Plage[], regles: ReglesJ | undefined, ouvre: (jour: number) => number | null, score: number | null = null): { jour: number; entree: Entree }[] {
  const e = etatLigne(l, [...jours.filter((j) => j.r !== 0), { id: idJ(l.id, 0), ligne: l.id, r: 0, etat: 'fait', d: jour }], jour, v, regles);
  const r = new Map<number, { jour: number; entree: Entree }>();
  for (const c of e.cases) {
    const d = c.etat === 'a-venir' ? ouvre(c.date) : null;
    if (d === null) continue;
    const avant = r.get(d)?.entree;
    r.set(d, { jour: d, entree: { ...entreePrevue({ id: idJ(l.id, c.r), ligne: l, renfort: false, r: c.r, duree: dureeJ(l, c.r, 'normal', 0, regles) }, d, dateJ(l, c.r, v), v, score), regroupes: avant ? [...avant.regroupes, avant.r] : [] } });
  }
  return [...r.values()];
}
// Un jour qui suit des jours de repos (`avant`, du plus ancien au plus récent) : ses J, puis ceux de ces jours-là, une seule séance par cours, la plus avancée.
// Les J1 de ces jours-là passent avec ceux du jour, comme dans le vrai plan.
export function seancesApresRepos(lignes: Ligne[], joursDe: (id: string) => JourJ[], auj: number, jour: number, avant: number[], v: Plage[], regles?: ReglesJ, toutes = toutesPrevues(lignes, joursDe, auj, v, regles)): Prevue[] {
  const siennes = toutes.get(jour) ?? [];
  if (!avant.length || jour >= DERNIER_TOUR) return siennes;
  const vus = new Set(siennes.map((x) => x.ligne.id));
  const reste = [...avant].reverse().map((d) => {
    const l = d > auj ? toutes.get(d) ?? [] : lignes.flatMap((x): Prevue[] => { // aujourd'hui, ou hier : sa date est arrivée, il attend
      const { seance: s, renfort: n } = etatLigne(x, joursDe(x.id), auj, v, regles);
      if (s) return s.date === d ? [{ id: idJ(x.id, s.r), ligne: x, renfort: false, r: s.r, duree: dureeJ(x, s.r, 'normal', 0, regles) }] : [];
      return n?.date === d ? [{ id: idRenfort(x.id, n.r), ligne: x, renfort: true, r: n.r, duree: n.duree, contenu: CONTENU_RENFORT[n.taille] }] : [];
    });
    const derniere = l.filter((x) => !vus.has(x.ligne.id) && !l.some((y) => y.ligne.id === x.ligne.id && Number(!y.renfort) * 100 + y.r > Number(!x.renfort) * 100 + x.r));
    for (const x of derniere) vus.add(x.ligne.id);
    return derniere;
  });
  const reportes = reste.reverse().flat(), j1 = (x: Prevue): boolean => x.r <= 1 && !x.renfort; // un J0 à venir (cours importé) avec eux, en premier
  return [...siennes.filter(j1), ...reportes.filter(j1), ...siennes.filter((x) => !j1(x)), ...reportes.filter((x) => !j1(x))];
}
// Pendant un repos, un J0 attend le premier jour travaillé (`premier`) : il y passe avant tout, et les autres J de ce cours viennent au plus tôt le lendemain,
// en une seule séance s'ils tombent ensemble. `des` : le premier des jours sans travail où l'on est (repos, vacances collées).
export function joursAvecJ0Reporte(lignes: Ligne[], joursDe: (id: string) => JourJ[], auj: number, premier: number, des: number, v: Plage[], regles?: ReglesJ): { j0: Ligne[]; joursDe: (id: string) => JourJ[] } {
  const j0 = lignes.filter((l) => { const s = etatLigne(l, joursDe(l.id), auj, v, regles).seance; return s?.r === 0 && s.date >= des; });
  const ids = new Set(j0.map((l) => l.id));
  return { j0, joursDe: (id) => (ids.has(id) ? [...joursDe(id), { id: idJ(id, 0), ligne: id, r: 0, etat: 'fait', d: premier }] : joursDe(id)) };
}
// Un J à venir, comme une entrée de la liste du jour : mêmes groupes, même ordre (domain/methodeJ.ts).
export function entreePrevue(x: Prevue, jour: number, date = jour, v: Plage[] = [], score: number | null = null): Entree {
  const retard = joursSansVacances(date, jour, v), contenu = x.contenu ?? (x.renfort && x.duree >= 30 ? 'complet' : 'normal'), long = contenu === 'complet';
  const groupe = x.renfort ? (!long ? 6 : retard ? 5 : 4) : x.r === 0 ? 1 : x.r === 1 ? 2 : retard > RETARD_LONG ? 3 : retard ? 5 : 4;
  return {
    id: x.id, ligne: x.ligne, renfort: x.renfort, r: x.r, regroupes: [], date, retard, groupe, score, contenu, duree: x.duree, depart: x.duree, reel: false, commence: false, ouvert: null,
    soir: x.r === 0 && !x.renfort && departJ(x.ligne) === jour && !!matiere(x.ligne.m)?.anatomie, dispo: x.dispo ?? 0,
  };
}
// Une journée à venir toute seule, dans l'ordre donné. `reste` : ce qui n'y tient pas, et changera de jour.
export function planIndicatif(plages: Horaire[], pris: Horaire[], l: Prevue[]): { places: Place[]; reste: string[] } {
  const p = planDuJour({ minute: 0, plages, soir: null, pris, ordre: l.map((x) => entreePrevue(x, x.ligne.j0)), limite: null, eclair: 0, anatomie: 0, cartes: () => 0, reserve: 0, ceSoir: [] });
  return { places: p.places, reste: p.sansPlace };
}

// ---- le retard de la semaine ----------------------------------------------------------------------------------------------------------------------------------------
// Les J d'une ligne tels qu'ils étaient à la fin de ce jour-là.
function joursAu(jours: JourJ[], jour: number): JourJ[] {
  const parent = (r: Rang): JourJ | undefined => jours.find((x) => x.r === r && !estRenfort(x) && x.etat === 'fait');
  return jours.flatMap((j): JourJ[] => {
    if (!estRenfort(j) || j.etat === 'prevu') return j.d <= jour ? [j] : [];
    const p = parent(j.r);
    if (!p || p.d > jour) return [];
    const quand = j.etat === 'absorbe' ? parent(j.avec!)?.d ?? j.d : j.d;
    return [quand <= jour ? j : { id: j.id, ligne: j.ligne, r: j.r, etat: 'prevu', d: p.d }];
  });
}
export interface Attente { nombre: number; minutes: number }
// Séances en attente à la fin d'un jour : leur date est arrivée, elles ne sont pas faites.
export function enAttente(lignes: Ligne[], joursDe: (id: string) => JourJ[], jour: number, v: Plage[], regles?: ReglesJ, duree = (l: Ligne, r: Rang): number => dureeJ(l, r, 'normal', 0, regles)): Attente {
  const l = lignes.filter((x) => jourRevision(x.cree) <= jour).flatMap((x) => {
    const e = etatLigne(x, joursAu(joursDe(x.id), jour), jour, v, regles);
    return e.seance ? [duree(x, e.seance.r)] : e.renfort && e.renfort.date <= jour ? [e.renfort.duree] : [];
  });
  return { nombre: l.length, minutes: l.reduce((s, n) => s + n, 0) };
}
// Les trois derniers dimanches finis, du plus ancien au plus récent. Alerte seulement si le retard a monté deux dimanches de suite.
// `repos` : un jour de repos. Une semaine qui en contient un ne dit rien de mon retard : pas d'alerte à son dimanche, et il est sauté les semaines suivantes.
const DIMANCHES_MAX = 12;
export function retardDesDimanches(lignes: Ligne[], joursDe: (id: string) => JourJ[], auj: number, v: Plage[], regles?: ReglesJ, repos: (jour: number) => boolean = () => false): { attentes: Attente[]; monte: boolean } {
  const dernier = auj - jourSemaine(auj) - 1;
  const chome = (d: number): boolean => Array.from({ length: 7 }, (_, k) => d - k).some(repos);
  const travailles = Array.from({ length: DIMANCHES_MAX }, (_, k) => dernier - 7 * k).filter((d) => !chome(d));
  const attentes = travailles.slice(0, 3).reverse().map((d) => enAttente(lignes, joursDe, d, v, regles));
  return { attentes, monte: attentes.length === 3 && !chome(dernier) && auj < DERNIER_TOUR && !vacancesLe(auj, v) && attentes[2]!.minutes > attentes[1]!.minutes && attentes[1]!.minutes > attentes[0]!.minutes };
}
