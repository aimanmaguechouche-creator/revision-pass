// Équilibrer deux jours qui se suivent (étape 13, cahier 10.5) : ne pas finir vers 17 h un jour et vers 22 h le lendemain. Calculs purs : ici se choisit
// seulement QUI est avancé d'un jour ou repoussé à demain ; c'est le même plan que d'habitude (domain/placement.ts) qui est refait à chaque essai.
import type { Entree } from './methodeJ';
import type { OptionsPlan, Plan } from './placement';

export const ECART_MAX = 45; // minutes entre les deux fins : au-delà, on équilibre
export const DEPASSE_MAX = 15; // aujourd'hui ne finit jamais plus tard que demain de plus que ça, à cause d'un J avancé
export const GAIN_MIN = 15; // « vraiment plus tôt » : la même marge que pour garder un plan
// `montres` : tout J avancé aujourd'hui, même s'il ne tient plus : fait sur papier, je dois pouvoir le noter jusqu'au soir.
export interface Choix { avances: string[]; repousses: string[]; montres?: string[] } // identifiants de J et de renforts
export const SANS_CHOIX: Choix = { avances: [], repousses: [] };
export interface JourneePlacee { o: OptionsPlan; plan: Plan }
export interface Essai { auj: JourneePlacee; demain: JourneePlacee }

// La fin d'une journée ; rien de placé : le moment où elle aurait commencé.
export const finDuJour = ({ o, plan: { places } }: JourneePlacee, l = places.filter((p) => p.genre !== 'relire')): number => (l.length ? Math.max(...l.map((p) => p.fin)) : Math.max(o.minute, o.plages[0]?.debut ?? 0));
// Tout ce qui est prévu a une place : J, renforts, cartes, anatomie, J éclair, et le temps gardé pour les J0.
export function toutPlace({ o, plan }: JourneePlacee): boolean {
  const minutes = (genre: string): number => plan.places.filter((p) => p.genre === genre).reduce((s, p) => s + p.fin - p.debut, 0);
  return !plan.sansPlace.length && plan.cartesSansPlace <= 0 && minutes('anatomie') >= o.anatomie && minutes('eclair') >= o.eclair && minutes('reserve') >= o.reserve;
}
const place = (x: JourneePlacee, id: string): boolean => x.plan.places.some((p) => p.id === id);
const personneNePerd = (avant: JourneePlacee, apres: JourneePlacee): boolean => apres.plan.sansPlace.every((id) => avant.plan.sansPlace.includes(id)) && apres.plan.cartesSansPlace <= Math.max(0, avant.plan.cartesSansPlace);

// `avant` : ce que le plan d'aujourd'hui avait déjà choisi, repris d'abord pour qu'un J n'apparaisse pas puis disparaisse. `travailles` : cours dont un J ou un
// renfort a été fait aujourd'hui. `essayer` : les deux journées avec ce choix.
export function equilibrer({ auj, avant, travailles, essayer }: { auj: number; avant: Choix; travailles: ReadonlySet<string>; essayer: (c: Choix) => Essai }): Choix {
  const depart = essayer(SANS_CHOIX);
  if (depart.auj.o.reserve > 0) return SANS_CHOIX; // des J0 d'aujourd'hui ne sont pas encore ajoutés : l'heure de fin n'est pas connue
  let choix = SANS_CHOIX, e = depart;
  const ecart = (x: Essai): number => finDuJour(x.demain) - finDuJour(x.auj);
  const avancable = (y: Entree): boolean => !y.renfort && y.r >= 3 && y.date === auj + 1 && !y.retard && !y.regroupes.length && !y.commence && !travailles.has(y.ligne.id) && !e.auj.o.ordre.some((z) => z.ligne.id === y.ligne.id);
  const repoussable = (y: Entree): boolean => (y.renfort ? y.contenu !== 'complet' : y.r >= 3) && y.date === auj && !y.retard && !y.regroupes.length && !y.commence;
  const avancer = (y: Entree, neuf: boolean): boolean => {
    if (!avancable(y) || !toutPlace(e.auj)) return false;
    const c = { ...choix, avances: [...choix.avances, y.id] }, x = essayer(c);
    const juste = toutPlace(x.auj) && place(x.auj, y.id) && finDuJour(x.auj) <= finDuJour(x.demain) + DEPASSE_MAX && personneNePerd(e.demain, x.demain) && (!neuf || finDuJour(x.demain) <= finDuJour(e.demain) - GAIN_MIN);
    if (juste) [choix, e] = [c, x];
    return juste;
  };
  const repousser = (y: Entree, neuf: boolean): boolean => {
    if (!repoussable(y)) return false;
    const c = { ...choix, repousses: [...choix.repousses, y.id] }, x = essayer(c);
    if (!toutPlace(x.demain) || !place(x.demain, y.id) || !personneNePerd(e.auj, x.auj)) return false;
    const mieux = Math.abs(ecart(e)) - Math.abs(ecart(x));
    const juste = neuf ? finDuJour(x.auj) <= finDuJour(e.auj) - GAIN_MIN && mieux >= GAIN_MIN : mieux >= 0 || !place(e.auj, y.id);
    if (juste) [choix, e] = [c, x];
    return juste;
  };
  const reprendre = (ids: string[], ou: () => Entree[], f: (y: Entree, neuf: boolean) => boolean): void => { for (const id of ids) { const y = ou().find((z) => z.id === id); if (y) f(y, false); } };
  const suivant = (ou: () => Entree[], f: (y: Entree, neuf: boolean) => boolean): boolean => [...ou()].reverse().some((y) => f(y, true)); // le dernier de l'ordre d'abord

  reprendre(avant.avances, () => e.demain.o.ordre, avancer);
  if (!choix.avances.length) reprendre(avant.repousses, () => e.auj.o.ordre, repousser);
  // Journée déjà finie : rien n'est ajouté.
  const finie = travailles.size > 0 && !e.auj.plan.places.length;
  if (choix.repousses.length && !finie && ecart(e) > ECART_MAX) [choix, e] = [SANS_CHOIX, depart]; // la journée s'est allégée entre-temps : ils y reviennent
  if (!choix.repousses.length && !finie) while (ecart(e) > ECART_MAX && suivant(() => e.demain.o.ordre, avancer));
  if (!choix.avances.length) while (-ecart(e) > ECART_MAX && suivant(() => e.auj.o.ordre, repousser));
  return choix;
}
