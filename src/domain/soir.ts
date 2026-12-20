// Tâches du soir (section 6.4) : une fois par jour, à 18 h si le site est ouvert, sinon à la première ouverture (ou au
// premier retour au premier plan) suivante. Chaque exécution appartient à un soir ; un soir n'est fait que si toutes ses
// tâches ont réussi. Pour l'instant, une seule tâche : la vérification du Drive.

export const HEURE_SOIR = 18;
export const TACHES_SOIR = ['drive'] as const;
export type TacheSoir = (typeof TACHES_SOIR)[number];
export interface EtatSoir { soir: string; faites: TacheSoir[] } // soir en cours et tâches déjà réussies pour ce soir
export interface SuiviSoirs { dernierFait: string | null; enCours: EtatSoir | null }
export const suiviParDefaut = (): SuiviSoirs => ({ dernierFait: null, enCours: null });

// Date et heure locales (fuseau de l'appareil, ou celui donné pour les tests).
function local(ms: number, fuseau?: string): { y: number; m: number; d: number; h: number; min: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), min: Number(p.minute) };
}
const jour = (y: number, m: number, d: number): string => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

// Après 18 h : le soir même ; avant 18 h (rattrapage) : le soir de la veille.
export function soirDe(ms: number, fuseau?: string): string {
  const l = local(ms, fuseau);
  return l.h >= HEURE_SOIR ? jour(l.y, l.m, l.d) : jour(l.y, l.m, l.d - 1);
}

// Tâches qui restent à faire maintenant (vide : rien à faire). Le soir le plus récent seulement : un soir manqué n'est pas rejoué deux fois.
export function tachesAFaire(s: SuiviSoirs, ms: number, fuseau?: string): { soir: string; taches: TacheSoir[] } {
  const soir = soirDe(ms, fuseau);
  if (s.dernierFait !== null && s.dernierFait >= soir) return { soir, taches: [] };
  const faites = s.enCours?.soir === soir ? s.enCours.faites : [];
  return { soir, taches: TACHES_SOIR.filter((t) => !faites.includes(t)) };
}

// Après une tâche : réussie (ou repli prévu) → notée ; erreur passagère → le soir reste ouvert, retentée à la prochaine occasion.
export function apresTache(s: SuiviSoirs, soir: string, tache: TacheSoir, reussie: boolean): SuiviSoirs {
  if (!reussie) return s;
  const faites = [...new Set([...(s.enCours?.soir === soir ? s.enCours.faites : []), tache])];
  if (TACHES_SOIR.every((t) => faites.includes(t))) return { dernierFait: soir > (s.dernierFait ?? '') ? soir : s.dernierFait, enCours: null };
  return { ...s, enCours: { soir, faites } };
}

// Délai jusqu'au prochain 18 h (pour déclencher les tâches si le site est ouvert à ce moment-là).
export function delaiAvantSoir(ms: number, fuseau?: string): number {
  const l = local(ms, fuseau);
  const minutes = l.h * 60 + l.min;
  const cible = HEURE_SOIR * 60;
  const attente = minutes < cible ? cible - minutes : 24 * 60 - minutes + cible;
  return attente * 60_000 - (ms % 60_000) + 1_000;
}
