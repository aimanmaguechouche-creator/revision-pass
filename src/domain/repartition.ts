// Jamais de J sans heure (décision du 31/12/2026, cahier 10.5) : un seul plan, d'aujourd'hui au 18 avril. Chaque jour est d'abord rempli avec ce qui y est prévu
// (domain/placement.ts) ; ce qui n'y tient pas change de jour, avec une vraie heure là-bas, sans jamais prendre la place de quelqu'un. Calculs purs : aucune date de J
// ne change, rien n'est écrit. Les jours ne se calculent plus chacun seul : tous les écrans lisent ce plan-ci.
import { comparerEntrees, dateJ, departJ, joursSansVacances, RETARD_LONG, type Entree, type Ligne } from './methodeJ';
import { ouvrirJournee, type Journee, type OptionsPlan, type Plan } from './placement';
import type { Plage } from './revision';

export const AVANT_MAX = 2; // un J3 ou plus cherche dans les 2 jours d'avant…
export const APRES_MAX = 3; // … et les 3 jours d'après ; ensuite, le premier jour qui a la place
const FORCES_MAX = 600; // garde-fou : jamais atteint, même en fin de semestre très chargé
export interface JourSource {
  jour: number;
  o: OptionsPlan | null; // null : repos ou vacances, rien ne s'y place
  plan?: Plan; // plan déjà fixé (aujourd'hui, gardé) : rien n'y est ajouté
  complet?: true; // journée déjà finie : aucun J n'y est avancé
}
export interface DemandeRepartition {
  sources: JourSource[]; // dans l'ordre des jours, à partir d'aujourd'hui
  attente: Entree[]; // ce qui attend déjà et n'est prévu aucun de ces jours-là : J mis à un jour suivant, retards pendant un repos
  apresJ0: (l: Ligne, jour: number) => { jour: number; entree: Entree }[]; // les J qui suivent, son J0 étant fait ce jour-là
  travailles: ReadonlySet<string>; // cours dont un J ou un renfort a été fait aujourd'hui
  prefere: Readonly<Record<string, number>>; // le jour déjà choisi la dernière fois, repris s'il convient encore : le plan ne bouge pas d'une ouverture à l'autre
  vacances: Plage[];
}
export interface JourReparti { jour: number; ordre: Entree[]; partis: Entree[]; plan: Plan; relire: boolean } // relire : « Relire le CM d'anatomie » est à placer ce jour-là ; partis : prévus ce jour-là, sans place
export type Ailleurs = { jour: number; debut: number; fin: number } | { avec: string }; // son nouveau jour ; ou regroupé avec ce J du même cours
export interface Repartition { jours: Map<number, JourReparti>; ailleurs: Map<string, Ailleurs>; deplaces: Record<string, number>; sansJour: Entree[] } // deplaces : ceux que ce plan a changés de jour ; sansJour : plus aucune place avant le 19 avril

const long = (e: Entree): boolean => e.contenu === 'complet';
// La même entrée, un autre jour. Avancée : comme un J du jour ; après sa date : un retard comme un autre, compté dans les 3 h de rattrapage.
export function entreeAu(e: Entree, jour: number, v: Plage[]): Entree {
  const { avance: _, deplace: _d, ouvert: _o, ...x } = e, avance = e.date > jour, premier = Math.min(e.date, ...e.regroupes.map((r) => dateJ(e.ligne, r, v))), retard = avance ? 0 : joursSansVacances(premier, jour, v); // le retard compte depuis le premier J regroupé, comme dans la liste du jour
  const groupe = e.renfort ? (long(e) ? (retard ? 5 : 4) : 6) : e.r === 0 ? 1 : e.r === 1 ? 2 : retard > RETARD_LONG ? 3 : e.date < jour ? 5 : 4;
  return { ...x, ouvert: null, commence: false, retard, groupe, soir: e.soir && jour === departJ(e.ligne), dispo: jour === e.ligne.j0 ? e.dispo : 0, ...(avance ? { avance: true as const } : {}) };
}
const unir = (a: Entree, e: Entree, jour: number, v: Plage[]): void => {
  a.regroupes = [...new Set([...a.regroupes, ...(e.renfort ? [] : [e.r, ...e.regroupes])])].filter((r) => r !== a.r).sort((x, y) => x - y);
  const { retard, groupe } = entreeAu(a, jour, v);
  a.retard = retard;
  if (!a.renfort) a.groupe = groupe;
};

// À son rang parmi ceux du jour (section 10.3 bis) ; les J0 et les J1 restent devant.
function inserer(ordre: Entree[], y: Entree): Entree[] {
  const k = ordre.findIndex((z) => !z.commence && z.groupe > 2 && comparerEntrees(z, y) > 0);
  return k < 0 ? [...ordre, y] : [...ordre.slice(0, k), y, ...ordre.slice(k)];
}

export function repartir({ sources, attente, apresJ0, travailles, prefere, vacances }: DemandeRepartition): Repartition {
  const jours = new Map<number, { jour: number; ordre: Entree[]; partis: Entree[]; journee: Journee | null; o: OptionsPlan; plan?: Plan; complet?: true }>();
  const deCours = new Map<string, [number, Entree][]>(); // ce que chaque cours a, jour par jour : jamais deux séances le même jour, jamais dans le désordre
  const occuper = (e: Entree, jour: number): void => { deCours.set(e.ligne.id, [...(deCours.get(e.ligne.id) ?? []).filter(([, y]) => y.id !== e.id), [jour, e]]); };
  const auj = sources[0]!.jour;
  const proprietaire = new Map(sources.map((s) => [s.jour, (s.o?.ordre ?? []).map((e) => ({ ...e }))]));
  const deplaces: Record<string, number> = {};
  const vus = new Set<string>(attente.map((e) => e.id));
  // ---- 1. chaque jour avec les siens ; un J0 ou un J1 qui n'y tient pas passe en premier le jour d'après -----------------------------------------------
  const reportes = new Set<string>();
  let j0 = attente.filter((e) => e.r === 0 && !e.renfort), j1 = attente.filter((e) => e.r === 1 && !e.renfort);
  const regroupe = new Map<string, string>(); // J1 qui a attendu jusqu'au J suivant du même cours
  const enTrop: { e: Entree; jour: number; des: number }[] = [];
  const premier = sources.find((s) => s.o)?.jour ?? auj;
  // Le plus en retard d'abord (au-delà de 10 jours), puis dans l'ordre de leurs dates, comme la veille : chacun reprend le même jour.
  const urgent = (e: Entree): number => (e.groupe === 3 ? e.retard : 0);
  for (const e of [...attente].sort((x, y) => urgent(y) - urgent(x) || x.date - y.date)) if (e.r > 1 || e.renfort) { enTrop.push({ e: { ...e }, jour: premier, des: premier }); occuper(e, premier - 0.5); }
  const sansJ0 = new Set(j0.map((e) => e.ligne.id)); // cours dont le J0 attend : ses autres J viennent après lui
  const retirer = (id: string): void => { for (const l of proprietaire.values()) l.splice(0, l.length, ...l.filter((x) => x.ligne.id !== id)); };
  sansJ0.forEach(retirer);
  for (const s of sources) {
    if (!s.o) continue;
    const { jour } = s;
    const siens = proprietaire.get(jour)!.filter((e) => !vus.has(e.id) && (!sansJ0.has(e.ligne.id) || (e.r === 0 && !e.renfort)));
    const suivent = j1.filter((e) => { const x = siens.find((y) => y.ligne.id === e.ligne.id && !y.renfort); if (x) { unir(x, e, jour, vacances); regroupe.set(e.id, x.id); } return !x; });
    const g = (n: number): Entree[] => siens.filter((e) => e.groupe === n && !e.commence);
    const ordre = [...siens.filter((e) => e.commence), ...j0.map((e) => entreeAu(e, jour, vacances)), ...g(1), ...suivent.map((e) => entreeAu(e, jour, vacances)), ...g(2), ...siens.filter((e) => e.groupe > 2 && !e.commence)];
    const journee = s.plan ? null : ouvrirJournee({ ...s.o, ordre }), plan = s.plan ?? journee!.plan(), sans = new Set(plan.sansPlace);
    jours.set(jour, { jour, ordre: ordre.filter((e) => !sans.has(e.id)), partis: ordre.filter((e) => sans.has(e.id)), journee, o: s.o, ...(s.plan ? { plan: s.plan } : {}), ...(s.complet ? { complet: true } : {}) });
    j0 = []; j1 = [];
    for (const e of ordre) {
      if (e.avance && sans.has(e.id)) continue; // avancé, puis plus de place : il est toujours à sa date
      vus.add(e.id);
      if (!sans.has(e.id)) {
        occuper(e, jour);
        if (reportes.has(e.id)) { deplaces[e.id] = jour; e.deplace = true; }
        if (e.r !== 0 || e.renfort || !sansJ0.has(e.ligne.id)) continue;
        sansJ0.delete(e.ligne.id);
        for (const { jour: d, entree } of apresJ0(e.ligne, jour)) { // à son rang, comme il y sera ce jour-là : les heures ne bougent pas d'ici là
          const l = proprietaire.get(d), k = l?.findIndex((z) => !z.commence && comparerEntrees(z, entree) > 0) ?? -1;
          l?.splice(k < 0 ? l.length : k, 0, entree);
        }
      } else if (e.r > 1 || e.renfort) { enTrop.push({ e, jour, des: jour + 1 }); occuper(e, jour); }
      else if (e.r === 1) { j1.push(e); reportes.add(e.id); }
      else { j0.push(e); reportes.add(e.id); sansJ0.add(e.ligne.id); retirer(e.ligne.id); }
    }
  }
  // ---- 2. ce qui reste : un autre jour, sans chasser personne ------------------------------------------------------------------------------------------
  const sansJour = [...j0, ...j1];
  const ailleurs = new Map<string, Ailleurs>([...regroupe].map(([id, avec]) => [id, { avec }]));
  let forces = 0;
  for (const x of enTrop) {
    const { e, jour: la, des } = x, siennes = (deCours.get(e.ligne.id) ?? []).filter(([, y]) => y.id !== e.id);
    deCours.set(e.ligne.id, siennes);
    const apres = siennes.filter(([, y]) => !y.renfort && y.r > e.r).sort(([a], [b]) => a - b)[0]; // le J suivant du même cours
    const borne = apres ? apres[0] : Infinity;
    const dernier = Math.max(travailles.has(e.ligne.id) ? auj : -Infinity, ...siennes.filter(([d]) => d < borne).map(([d]) => d)); // le J ou le renfort d'avant
    const essayer = (d: number): number | null => {
      const j = jours.get(d);
      if (!j?.journee || d <= dernier || d >= borne) return null;
      if (d < e.date && (e.renfort || e.r < 3 || e.regroupes.length > 0 || d < e.date - AVANT_MAX || j.complet)) return null;
      return j.journee.essayer(entreeAu(e, d, vacances));
    };
    const poser = (d: number): void => {
      const j = jours.get(d)!, y: Entree = { ...entreeAu(e, d, vacances), deplace: true };
      deplaces[e.id] = d;
      j.journee!.essayer(y);
      j.journee!.valider();
      j.ordre = inserer(j.ordre, y);
      occuper(y, d);
    };
    // En retard de plus de 10 jours, il passe avant les J du jour (section 10.3 bis) : sans cela, des semaines trop pleines le repousseraient sans fin. Ceux qu'il
    // remplace cherchent un autre jour à leur tour.
    const forcer = (d: number): boolean => {
      const j = jours.get(d);
      if (!j?.journee || d === auj || d <= dernier || d >= borne || forces > FORCES_MAX) return false; // aujourd'hui : l'ordre de la liste l'a déjà dit
      const y: Entree = { ...entreeAu(e, d, vacances), deplace: true };
      if (y.groupe !== 3) return false;
      const ordre = inserer(j.ordre, y), journee = ouvrirJournee({ ...j.o, ordre }), sans = new Set(journee.plan().sansPlace);
      if (sans.has(e.id)) return false;
      forces++;
      j.journee = journee;
      j.ordre = ordre.filter((z) => !sans.has(z.id));
      for (const z of ordre) if (sans.has(z.id)) { if (z.date === d && !z.deplace) j.partis.push(z); delete deplaces[z.id]; enTrop.push({ e: z, jour: d, des: d + 1 }); }
      deplaces[e.id] = d;
      occuper(y, d);
      return true;
    };
    // Près de sa date : le jour qui finit le plus tôt, repris la fois suivante. Plus loin : le premier jour possible.
    const proche = e.date + APRES_MAX, voulu = prefere[e.id];
    let choisi = voulu !== undefined && voulu !== la && voulu <= proche && essayer(voulu) !== null ? voulu : null, force = false;
    if (choisi === null) {
      let tot = Infinity;
      for (let d = Math.max(auj, e.date - AVANT_MAX); d <= proche; d++) { const fin = d === la && des > la ? null : essayer(d); if (fin !== null && fin < tot) [tot, choisi] = [fin, d]; }
    }
    if (choisi === null) for (const s of sources) {
      if (s.jour < des || s.jour <= proche || s.jour >= borne) continue;
      if (essayer(s.jour) !== null) { choisi = s.jour; break; }
      if ((force = forcer(s.jour))) break;
    }
    if (force) continue;
    if (choisi !== null) poser(choisi);
    else if (apres) { unir(apres[1], e, apres[0], vacances); ailleurs.set(e.id, { avec: apres[1].id }); deplaces[e.id] = apres[0]; } // aucune place avant le J suivant : on enlève du travail
    else { sansJour.push(e); deplaces[e.id] = sources.at(-1)!.jour; } // dans les deux cas il est noté : sinon il reviendrait dans la liste d'aujourd'hui, qui se referait
  }
  const r = new Map<number, JourReparti>();
  for (const { jour, ordre, partis, journee, plan, o } of jours.values()) {
    const p = plan ?? { ...journee!.plan(), sansPlace: partis.map((e) => e.id) }; // ceux qu'un retard de plus de 10 jours a remplacés ne sont dits qu'à leur nouveau jour
    r.set(jour, { jour, ordre, partis, plan: p, relire: !!o.relire });
    for (const y of p.places) if (y.genre === 'j') ailleurs.set(y.id, { jour, debut: y.debut, fin: y.fin });
  }
  return { jours: r, ailleurs, deplaces, sansJour };
}
