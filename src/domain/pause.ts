// La pause après 1 h 30 de travail sans arrêt (étape 15, point 15). Calculs purs, avec des heures (jamais un compteur) : ils restent justes si l'iPad
// se met en veille ou ferme l'app.
const MIN = 60_000;
export const SANS_ARRET = 90 * MIN;
export const ARRET = 10 * MIN; // un arrêt de cette durée remet à zéro
export const PAUSE = 15 * MIN;
export const PAUSE_OUBLIEE = 60 * MIN; // « On reprend ? » n'attend pas plus longtemps
export const RELECTURE_OUBLIEE = 150 * MIN; // une relecture plus longue a été oubliée ouverte : elle ne compte pas

export interface Travail {
  debut: number; // début du travail sans arrêt
  dernier: number; // dernière action
  seuil: number; // à partir de quand la pause est proposée
  occupe: boolean; // une relecture est en cours : on ne propose rien
  fin: number | null; // pause en cours : son heure de fin
}

// Une action finie (carte, question, relecture), commencée à `du` (une relecture) et finie à `au`.
export function travailler(t: Travail | null, du: number, au: number, occupe = false): Travail {
  const oubliee = au - du > RELECTURE_OUBLIEE, depart = oubliee ? au : du;
  const neuf = !t || oubliee || depart - t.dernier >= ARRET;
  return { ...(neuf ? { debut: depart, seuil: depart + SANS_ARRET } : { debut: t.debut, seuil: t.seuil }), dernier: au, occupe, fin: null };
}
export const aProposer = (t: Travail | null, maintenant: number): boolean => !!t && t.fin === null && !t.occupe && t.dernier >= t.seuil && maintenant - t.dernier < ARRET;
export const pasMaintenant = (t: Travail, maintenant: number): Travail => ({ ...t, seuil: maintenant + SANS_ARRET });
export const accepter = (t: Travail, maintenant: number): Travail => ({ ...t, fin: maintenant + PAUSE });
// La pause en cours : ce qui reste (0 : « On reprend ? »), ou null s'il n'y en a pas.
export function reste(t: Travail | null, maintenant: number): number | null {
  return t && t.fin !== null && maintenant < t.fin + PAUSE_OUBLIEE ? Math.max(0, t.fin - maintenant) : null;
}
export function lireTravail(texte: string | null): Travail | null {
  try {
    const x = JSON.parse(texte ?? '') as Partial<Travail>, nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    return x && nombre(x.debut) && nombre(x.dernier) && nombre(x.seuil) ? { debut: x.debut, dernier: x.dernier, seuil: x.seuil, occupe: x.occupe === true, fin: nombre(x.fin) ? x.fin : null } : null;
  } catch { return null; }
}
