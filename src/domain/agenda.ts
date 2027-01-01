// Google Agenda, en lecture seule (étape 13, livraison 2 ; cahier 10.5 et 2.3 bis, point 7) : ce que veut dire un événement lu (bloque-t-il, et quand ?),
// mes choix (agendas cochés, événements à ne pas compter) et les événements rangés jour par jour. Calculs purs, aucun titre ne sort d'ici.
import { DERNIER_TOUR, minuteDuJour } from './methodeJ';
import { MINUIT, type Bloc } from './plages';
import { HEURE_DEBUT_JOUR, jourDe, jourRevision, type Plage } from './revision';

// ---- agendas ----------------------------------------------------------------------------------------------------------------------------------
export const PRINCIPAL = 'primary'; // nom que Google donne à l'agenda principal : son vrai identifiant est une adresse e-mail, elle n'est jamais gardée
export interface AgendaGoogle { id: string; nom: string }
export interface AgendaBrut { id?: string; summary?: string; summaryOverride?: string; description?: string; primary?: boolean; deleted?: boolean }
// Marque mise par le site dans la description de ses propres agendas (livraison 3) : c'est elle qui les fait reconnaître, jamais leur nom.
export const marqueAgenda = (version: 'stable' | 'test'): string => `[revision-pass:${version}]`;
const MARQUE = /\[revision-pass:[a-z]+\]/;
// Les agendas proposés : le principal d'abord, jamais ceux du site.
export function lireAgendas(l: AgendaBrut[]): AgendaGoogle[] {
  return l.filter((a) => typeof a.id === 'string' && !a.deleted && (a.primary || !MARQUE.test(a.description ?? '')))
    .map((a) => (a.primary ? { id: PRINCIPAL, nom: 'Agenda principal' } : { id: a.id!, nom: (a.summaryOverride || a.summary || 'Agenda sans nom').slice(0, 100) }))
    .sort((a, b) => Number(b.id === PRINCIPAL) - Number(a.id === PRINCIPAL) || a.nom.localeCompare(b.nom, 'fr'));
}

// ---- mes choix : réglage « agenda » -----------------------------------------------------------------------------------------------------------------
// `ignores` : événements à ne pas compter, par identifiant (celui d'une seule date, ou celui de toute une série). `vu` : l'écran des 7 jours a été regardé.
export interface ReglagesAgenda { coches: string[]; ignores: string[]; vu: boolean }
export const REGLAGE_AGENDA = 'agenda';
export const cochesParDefaut = (): string[] => [PRINCIPAL];
export function lireReglagesAgenda(brut: unknown): ReglagesAgenda {
  const x = (brut && typeof brut === 'object' ? brut : {}) as { coches?: unknown; ignores?: unknown; vu?: unknown };
  const textes = (l: unknown): string[] | null => (Array.isArray(l) ? [...new Set(l.filter((i): i is string => typeof i === 'string' && i !== ''))] : null);
  return { coches: textes(x.coches) ?? cochesParDefaut(), ignores: textes(x.ignores) ?? [], vu: x.vu === true };
}

// ---- un événement ----------------------------------------------------------------------------------------------------------------------------------------
// Étiquette privée des événements créés par le site (livraison 3) : version (stable ou test), type et identifiant de l'objet.
export const ETIQUETTE = { version: 'passVersion', type: 'passType', objet: 'passObjet' } as const;
const SANS_BLOQUER = ['j', 'renfort', 'eclair', 'bloc']; // J, renfort, J éclair, bloc de révision : jamais, quelle que soit la version. Tout autre type, même inconnu, bloque
const PAUSE_APRES = ['colle', 'seance', 'tutorat'];
export type Raison = 'site' | 'anniversaire' | 'lieu' | 'refuse' | 'journee' | 'disponible' | 'vide';
export const TEXTES_RAISON: Record<Raison, string> = { site: 'créé par le site', anniversaire: 'anniversaire', lieu: 'lieu de travail', refuse: 'invitation refusée', journee: 'toute la journée', disponible: 'marqué « disponible »', vide: 'sans durée' };
interface Commun { id: string; serie?: string; titre: string; raison?: Raison; etiquette?: string; objet?: string; edition?: string } // `serie` : événement répété ; `raison` : pourquoi il ne bloque pas ; `etiquette`, `objet`, `edition` : le type, l'identifiant et la version posés par le site
export type Evenement = Commun & ({ jours: Plage } | { jours?: undefined; debut: number; fin: number }); // toute la journée, ou deux instants (millisecondes)
interface Moment { date?: string; dateTime?: string }
export interface EvenementBrut {
  id?: string; status?: string; summary?: string; start?: Moment; end?: Moment; transparency?: string; eventType?: string; recurringEventId?: string;
  attendees?: { self?: boolean; responseStatus?: string }[]; extendedProperties?: { private?: Record<string, string> };
}
// `null` : annulé, il n'existe plus. Un événement illisible lève une erreur : la lecture entière est alors ratée, jamais un trou en silence.
export function lireEvenement(b: EvenementBrut): Evenement | null {
  if (b.status === 'cancelled') return null;
  const prive = b.extendedProperties?.private;
  const etiquette = prive && Object.values(ETIQUETTE).some((c) => c in prive) ? prive[ETIQUETTE.type] ?? '' : undefined;
  const commun: Commun = { id: b.id ?? '', titre: (b.summary ?? '').trim().slice(0, 200), ...(b.recurringEventId ? { serie: b.recurringEventId } : {}), ...(etiquette === undefined ? {} : { etiquette }), ...(prive?.[ETIQUETTE.objet] ? { objet: prive[ETIQUETTE.objet] } : {}), ...(prive?.[ETIQUETTE.version] ? { edition: prive[ETIQUETTE.version] } : {}) };
  const [de, a] = [jourDe(b.start?.date ?? ''), jourDe(b.end?.date ?? '')];
  const [debut, fin] = [Date.parse(b.start?.dateTime ?? ''), Date.parse(b.end?.dateTime ?? '')];
  const journee = de !== null && a !== null;
  if (!commun.id || (!journee && (Number.isNaN(debut) || Number.isNaN(fin)))) throw new Error('Événement illisible.');
  const raison: Raison | null = etiquette !== undefined && SANS_BLOQUER.includes(etiquette) ? 'site'
    : b.eventType === 'birthday' ? 'anniversaire'
      : b.eventType === 'workingLocation' ? 'lieu'
        : b.attendees?.some((x) => x.self && x.responseStatus === 'declined') ? 'refuse'
          : journee ? 'journee'
            : b.transparency === 'transparent' ? 'disponible'
              : fin <= debut ? 'vide' : null;
  return { ...commun, ...(raison ? { raison } : {}), ...(journee ? { jours: [de, Math.max(de, a - 1)] as Plage } : { debut, fin }) }; // le dernier jour donné par Google n'est pas compris
}
export const nomEvenement = (e: Evenement): string => e.titre || 'Sans titre';
const sansAccent = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Une colle ou une séance du tutorat : 15 min de pause après (domain/plages.ts).
const typeDe = (e: Evenement): Bloc['type'] => (e.etiquette !== undefined && PAUSE_APRES.includes(e.etiquette)) || /\b(colles?|kholles?|tutorats?)\b/.test(sansAccent(e.titre)) ? 'colle' : 'autre';
// « J7 Membranes » : peut-être un J de mon ancien système. « J-3 avant l'examen » n'en est pas un.
export const ancienJ = (e: Evenement): boolean => e.etiquette === undefined && /^[^\p{L}\p{N}]*j\s?\+?\s?\d{1,3}(?![\p{L}\p{N}])/iu.test(e.titre);

// ---- jour par jour ----------------------------------------------------------------------------------------------------------------------------------------
// Un événement un jour donné, en minutes du jour de révision. `etat` : il bloque, je ne le compte pas, ou la raison pour laquelle il ne bloque pas.
// `id` contient l'heure de début : « C'est fini » ne vaut plus si l'événement est déplacé ensuite.
export interface Passage extends Bloc { evenement: Evenement; jour: number; etat: 'bloque' | 'ignore' | Raison }
const DEBUT = HEURE_DEBUT_JOUR * 60, FIN = MINUIT + DEBUT;
function morceaux(e: Evenement): { jour: number; debut: number; fin: number }[] {
  if (e.jours) return suite(e.jours[0], e.jours[1]).map((jour) => ({ jour, debut: DEBUT, fin: FIN }));
  const a = jourRevision(e.debut);
  let b = jourRevision(e.fin), fin = minuteDuJour(e.fin);
  if (b > a && fin === DEBUT) { b--; fin = FIN; } // fini à 4 h pile : rien le jour suivant
  return suite(a, b).map((jour) => { const debut = jour === a ? minuteDuJour(e.debut) : DEBUT; return { jour, debut, fin: Math.max(debut, jour === b ? fin : FIN) }; });
}
const suite = (a: number, b: number): number[] => Array.from({ length: Math.max(0, Math.min(b, DERNIER_TOUR) - a + 1) }, (_, i) => a + i);
export const estIgnore = (e: Evenement, ignores: ReadonlySet<string>): boolean => ignores.has(e.id) || (e.serie !== undefined && ignores.has(e.serie));
// Du jour `des` (le lundi de la semaine en cours : l'onglet Agenda montre aussi les jours passés) au 18 avril. Le même événement dans deux agendas cochés n'est montré qu'une fois ; il bloque si l'un des deux bloque.
export function parJour(l: Evenement[], ignores: ReadonlySet<string>, des: number): Map<number, Passage[]> {
  const r = new Map<number, Map<string, Passage>>();
  for (const e of l) {
    const etat = e.raison ?? (estIgnore(e, ignores) ? 'ignore' : 'bloque');
    for (const { jour, debut, fin } of morceaux(e)) {
      if (jour < des || jour >= DERNIER_TOUR) continue;
      const id = `g:${e.id}@${e.jours ? 'jour' : debut}`, duJour = r.get(jour) ?? new Map<string, Passage>();
      if (!duJour.has(id) || etat === 'bloque') duJour.set(id, { id, debut, fin, type: typeDe(e), evenement: e, jour, etat });
      r.set(jour, duJour);
    }
  }
  return new Map([...r].map(([jour, m]) => [jour, [...m.values()].sort((a, b) => Number(!a.evenement.jours) - Number(!b.evenement.jours) || a.debut - b.debut || a.fin - b.fin || a.id.localeCompare(b.id))]));
}
