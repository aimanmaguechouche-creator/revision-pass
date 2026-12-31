// Écriture dans l'agenda « Révisions » (étape 13, livraison 3 ; cahier 10.5, 11.1 et 2.3 bis, point 7) : ce que l'agenda doit montrer, et la liste des
// différences à envoyer. Calculs purs : rien n'est appelé ici. Le site fait foi, Google n'est qu'un affichage : aucune place n'est jamais écrite dans mes données.
import { ETIQUETTE, marqueAgenda, type AgendaBrut, type EvenementBrut } from './agenda';
import type { Edition } from './espace';
import type { IdMatiere } from './matieres';
import { DERNIER_TOUR, minuteDuJour } from './methodeJ';
import { MINUIT } from './plages';
import { isoDe, jourDe, jourRevision } from './revision';

// ---- l'agenda du site -----------------------------------------------------------------------------------------------------------------------------
export const nomAgenda = (v: Edition): string => (v === 'test' ? 'Révisions (TEST)' : 'Révisions');
export const agendaNeuf = (v: Edition): Record<string, string> => ({
  summary: nomAgenda(v), timeZone: 'Europe/Paris',
  description: `Tes J, placés par ton site de révision. Ce que tu changes ici est remis en place par le site. Garde la ligne suivante : elle lui sert à reconnaître cet agenda.\n${marqueAgenda(v)}`,
});
// Reconnus par leur marque, jamais par leur nom ; jamais l'agenda principal, ni celui de quelqu'un d'autre. Il n'y en a normalement qu'un : deux seulement si
// deux appareils l'ont créé au même instant. Tous les appareils prennent alors le premier, et vident les autres de ce que le site y a mis.
export const agendasDuSite = (l: (AgendaBrut & { accessRole?: string })[], v: Edition): string[] =>
  l.filter((a) => typeof a.id === 'string' && !a.primary && !a.deleted && a.accessRole === 'owner' && (a.description ?? '').includes(marqueAgenda(v))).map((a) => a.id!).sort();

// ---- un événement voulu ------------------------------------------------------------------------------------------------------------------------------
// Horaires fixes (étape 13 bis) : mes cours importés, le stage, la mineure, les colles et séances du tutorat. Leur heure ne vient jamais du plan.
export type TypeFixe = 'cours' | 'stage' | 'mineure' | 'colle' | 'seance';
export type TypeEnvoi = 'j' | 'renfort' | 'eclair' | TypeFixe;
const FIXES: readonly string[] = ['cours', 'stage', 'mineure', 'colle', 'seance'] satisfies TypeFixe[];
const TYPES: readonly string[] = ['j', 'renfort', 'eclair', ...FIXES];
export const estFixe = (type: string | undefined): type is TypeFixe => FIXES.includes(type ?? '');
export interface Voulu {
  objet: string; // identifiant du J, du renfort, ou « eclair:<date> » : un objet n'a jamais qu'un événement
  type: TypeEnvoi;
  jour: number;
  heures: { debut: number; fin: number } | null; // minutes du jour de révision ; null : toute la journée
  titre: string;
  couleur: string;
  description?: string; // cours : enseignant et sous-partie
  perso?: true; // dans mon agenda personnel : créneau occupé, rappel un jour avant
  rappel?: true; // colle ou séance dans l'agenda de la version de test : le rappel seulement
  fait?: true;
  siDeja?: true; // plus de place aujourd'hui : gardé seulement s'il y avait déjà un créneau ; pareil pour un J éclair fait
  commence?: true; // séance en cours : pendant qu'elle dure, le plan déplace ce qui reste à faire, l'événement garde son créneau
  sansHeure?: true; // fait, mais le site n'en connaît pas l'heure : celles d'un événement déjà « ✓ » ce jour-là restent
}
export const idEclair = (jour: number): string => `eclair:${isoDe(jour)}`;
// Couleurs de Google Agenda (liste fixe) les plus proches de celles du site.
export const COULEURS: Record<IdMatiere, string> = {
  biomarqueurs: '7', // Paon
  biostat: '9', // Myrtille
  biophysique: '3', // Raisin
  reproduction: '4', // Flamant
  bca: '10', // Basilic
  'anat-abdomen': '5', // Banane
  'anat-tronc': '6', // Mandarine
  'anat-tete': '2', // Sauge
};
export const FAIT_GRIS = '8'; // Graphite : ce qui est fait, quelle que soit la matière
export const SANS_MATIERE = '8'; // Graphite : le J éclair de demain, quand sa matière dépend de celui d'aujourd'hui
const FAIT = '✓ ';
const TITRE_MAX = 200;
// `partie` : le numéro de la ligne parmi celles de son chapitre (absent : une seule). Titre trop long : c'est le nom du chapitre qui est coupé, jamais
// « partie N ». Les pages, elles, ne sont que dans le site (onglet Planning).
export function titreEnvoi(x: { type: TypeEnvoi; r?: number; regroupes?: readonly number[]; nom: string | null; partie?: number | undefined; fait: boolean }): string {
  const quoi = x.type === 'eclair' ? 'J éclair' : `${x.type === 'renfort' ? 'Renfort ' : ''}J${x.r}${x.regroupes?.length ? ` (+ ${x.regroupes.map((r) => `J${r}`).join(', ')})` : ''}`;
  const debut = `${x.fait ? FAIT : ''}${quoi}${x.nom ? ' · ' : ''}`, fin = x.partie ? `, partie ${x.partie}` : '';
  return `${debut}${(x.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, Math.max(0, TITRE_MAX - debut.length - fin.length)).trim()}${fin}`.trim();
}

// ---- identifiant calculé --------------------------------------------------------------------------------------------------------------------------------
// Le même J a toujours le même identifiant, sans rien enregistrer : un envoi répété répond « existe déjà ». Lettres a à v et chiffres (règle de Google).
// `n` : numéro suivant, si Google refuse de reprendre l'identifiant d'un événement effacé.
const LETTRES = '0123456789abcdefghijklmnopqrstuv';
export function idGoogle(v: Edition, objet: string, n = 0): string {
  let bits = 0, reste = 0, r = '';
  for (const o of new TextEncoder().encode(n ? `${objet}#${n}` : objet)) {
    reste = (reste << 8) | o;
    for (bits += 8; bits >= 5; bits -= 5) r += LETTRES[(reste >> (bits - 5)) & 31];
    reste &= (1 << bits) - 1;
  }
  return `pass${v === 'test' ? 't' : 's'}${r}${bits ? LETTRES[(reste << (5 - bits)) & 31] : ''}`;
}

// Le contraire : cet identifiant est-il celui que le site a calculé pour cet objet ? Un événement que j'ai copié dans Google garde l'étiquette, pas l'identifiant.
export function estCalcule(id: string, v: Edition, objet: string): boolean {
  const debut = idGoogle(v, '');
  if (!id.startsWith(debut)) return false;
  const octets: number[] = [];
  let bits = 0, reste = 0;
  for (const c of id.slice(debut.length)) {
    const k = LETTRES.indexOf(c);
    if (k < 0) return false;
    reste = (reste << 5) | k;
    if ((bits += 5) >= 8) { octets.push((reste >> (bits - 8)) & 255); bits -= 8; }
    reste &= (1 << bits) - 1;
  }
  const t = new TextDecoder().decode(new Uint8Array(octets));
  return t === objet || (t.startsWith(`${objet}#`) && /^\d+$/.test(t.slice(objet.length + 1)));
}

// ---- vers Google, et retour ---------------------------------------------------------------------------------------------------------------------------------
export interface EvenementSite extends EvenementBrut { colorId?: string; description?: string; reminders?: { useDefault?: boolean; overrides?: unknown[] }; recurrence?: string[] }
// L'heure est celle de Paris, sans décalage écrit : Google applique l'heure d'été.
const instant = (jour: number, minute: number): { dateTime: string; timeZone: string } => {
  const m = Math.round(minute), dans = m % MINUIT;
  return { dateTime: `${isoDe(jour + Math.floor(m / MINUIT))}T${String(Math.floor(dans / 60)).padStart(2, '0')}:${String(dans % 60).padStart(2, '0')}:00`, timeZone: 'Europe/Paris' };
};
// Les heures envoyées, notées aussi dans l'étiquette privée de l'événement : déplacé à la main, ou relu par un autre appareil, on sait encore où le site l'avait mis.
type Place = Pick<Voulu, 'jour' | 'heures'>;
const HEURES = 'passHeures';
const ecrirePlace = (v: Voulu): Record<string, string> => ({ [HEURES]: `${isoDe(v.jour)} ${v.heures ? `${Math.round(v.heures.debut)}-${Math.round(v.heures.fin)}` : 'journee'}` });
function lirePlace(t: string | undefined): Place | null {
  const m = /^(\d{4}-\d\d-\d\d) (?:(\d{1,4})-(\d{1,4})|journee)$/.exec(t ?? ''), jour = m && jourDe(m[1]!);
  return m && jour ? { jour, heures: m[2] ? { debut: Number(m[2]), fin: Number(m[3]) } : null } : null;
}
const RAPPEL = { method: 'popup', minutes: 24 * 60 }; // un jour avant
// L'événement complet, jamais un morceau : passer de « toute la journée » à une heure ne laisse rien d'avant. Ni lien, ni rappel, ni créneau bloqué, sauf dans mon
// agenda personnel (`perso`).
export function corps(v: Voulu, version: Edition): Record<string, unknown> {
  return {
    status: 'confirmed', summary: v.titre, colorId: v.couleur, transparency: v.perso ? 'opaque' : 'transparent', reminders: { useDefault: false, overrides: v.perso || v.rappel ? [RAPPEL] : [] }, ...(v.description ? { description: v.description } : {}),
    start: v.heures ? instant(v.jour, v.heures.debut) : { date: isoDe(v.jour) }, end: v.heures ? instant(v.jour, v.heures.fin) : { date: isoDe(v.jour + 1) },
    extendedProperties: { private: { [ETIQUETTE.version]: version, [ETIQUETTE.type]: v.type, [ETIQUETTE.objet]: v.objet, ...ecrirePlace(v) } },
  };
}
// Ce que Google montre. `abime` : changé à la main, à remettre en place ; `perdu` : n'y est plus (effacé, agenda supprimé), gardé pour ses heures ; `place` : les
// dernières heures envoyées par le site, lues dans l'étiquette.
export interface Envoye { id: string; v: Voulu; abime?: true; perdu?: true; place?: Place }
// Un événement lu dans l'agenda du site. `null` : pas à nous (pas notre étiquette, ou d'un type que cette étape n'écrit pas) : jamais touché.
export function lireEnvoye(b: EvenementSite, version: Edition): Envoye | null {
  const p = b.extendedProperties?.private, type = p?.[ETIQUETTE.type] ?? '', objet = p?.[ETIQUETTE.objet];
  if (!b.id || b.status === 'cancelled' || p?.[ETIQUETTE.version] !== version || !TYPES.includes(type) || !objet) return null;
  const titre = b.summary ?? '', de = jourDe(b.start?.date ?? ''), a = jourDe(b.end?.date ?? '');
  const [debut, fin] = [Date.parse(b.start?.dateTime ?? ''), Date.parse(b.end?.dateTime ?? '')];
  const jour = de ?? (Number.isNaN(debut) ? 0 : jourRevision(debut));
  const heures = de !== null || Number.isNaN(debut) || Number.isNaN(fin) ? null : { debut: minuteDuJour(debut), fin: minuteDuJour(debut) + Math.round((fin - debut) / 60_000) };
  const rappels = (b.reminders?.overrides ?? []) as { method?: string; minutes?: number }[], fixe = estFixe(type);
  const rappele = fixe && rappels.length === 1 && rappels[0]!.method === RAPPEL.method && rappels[0]!.minutes === RAPPEL.minutes, libre = b.transparency === 'transparent', perso = rappele && !libre;
  const intact = (de !== null ? a === de + 1 : heures !== null) && b.reminders?.useDefault === false && (perso || (libre && (rappele || !rappels.length))) && !b.recurrence?.length && !b.recurringEventId;
  const place = lirePlace(p[HEURES]);
  return { id: b.id, ...(place ? { place } : {}), v: { objet, type: type as TypeEnvoi, jour, heures, titre, couleur: b.colorId ?? '', ...(fixe && b.description ? { description: b.description } : {}), ...(perso ? { perso: true as const } : rappele ? { rappel: true as const } : {}), ...(titre.startsWith(FAIT) ? { fait: true } : {}) }, ...(intact ? {} : { abime: true }) };
}

// ---- les différences -----------------------------------------------------------------------------------------------------------------------------------------
export function pareil(e: Envoye, v: Voulu): boolean {
  const x = e.v;
  if (e.abime || x.jour !== v.jour || x.titre !== v.titre || x.couleur !== v.couleur || x.type !== v.type || !!x.perso !== !!v.perso || !!x.rappel !== !!v.rappel || (x.description ?? '') !== (v.description ?? '')) return false;
  if (v.sansHeure && x.fait) return true;
  return x.heures === null || v.heures === null ? x.heures === v.heures : x.heures.debut === Math.round(v.heures.debut) && x.heures.fin === Math.round(v.heures.fin);
}
// Un J fait le jour où son événement était placé garde les dernières heures envoyées, à la main comme dans le site : son créneau ne bouge plus. Seule exception :
// séance finie avant ce créneau, elle va à l'heure réelle (un autre J peut prendre la place libérée). Pendant sa séance non plus il ne bouge pas : sinon ses
// « dernières heures » seraient celles de ce qui restait à faire (`auj` : un événement d'un jour passé suit le plan, rien de non fait n'y reste). Lu dans ce qui a été envoyé, jamais écrit dans mes données.
export const garderHeures = (voulus: Voulu[], envoyes: ReadonlyMap<string, Envoye>, auj: number): Voulu[] => voulus.flatMap((v) => {
  const e = (v.fait || v.commence) && envoyes.get(v.objet), place = e ? e.place ?? e.v : null;
  // Pendant la séance, ce qui ne tient plus ce soir passe à un jour suivant dans le plan : l'événement reste à son jour et à ses heures.
  if (v.commence && place && place.jour >= auj && place.jour < v.jour) return { ...v, jour: place.jour, heures: place.heures };
  if (v.siDeja && !(place?.heures && place.jour === v.jour)) return [];
  if (!place?.heures || place.jour !== v.jour || (v.fait && v.heures && v.heures.fin < place.heures.debut)) return v;
  const { sansHeure: _, ...reste } = v;
  return { ...reste, heures: place.heures };
});
export type Envoi = { quoi: 'retirer'; objet: string; id: string } | { quoi: 'poser'; v: Voulu; id: string | null };
// Ce qui n'a plus lieu d'être part d'abord, puis aujourd'hui, les jours suivants, et le passé. `depuis` : jour de création de l'agenda ; ce qui a été fait
// avant n'y est pas ajouté (agenda recréé : aujourd'hui et la suite seulement), mais ce qui y est déjà est suivi.
export function differences(voulus: Voulu[], envoyes: ReadonlyMap<string, Envoye>, depuis: number, auj: number): Envoi[] {
  const la = new Set(voulus.map((v) => v.objet));
  const loin = (v: Voulu): number => (v.jour >= auj ? v.jour - auj : DERNIER_TOUR + auj - v.jour);
  return [
    ...[...envoyes].filter(([objet, e]) => !la.has(objet) && !e.perdu).map(([objet, e]): Envoi => ({ quoi: 'retirer', objet, id: e.id })),
    ...voulus.filter((v) => { const e = envoyes.get(v.objet); return e && !e.perdu ? !pareil(e, v) : v.jour >= Math.min(auj, depuis); }).sort((a, b) => loin(a) - loin(b) || (a.heures?.debut ?? 0) - (b.heures?.debut ?? 0))
      .map((v): Envoi => ({ quoi: 'poser', v, id: envoyes.get(v.objet)?.perdu ? null : envoyes.get(v.objet)?.id ?? null })),
  ];
}
// Le contrôle complet : ce que l'agenda contient vraiment. `connus` : ce que je croyais y avoir mis. Un double part ; un événement « ✓ » d'un jour passé que
// le site ne connaît plus (ancienne copie restaurée) reste : c'est du vrai travail, il n'est ni compté ni touché.
export function comparer(lus: Envoye[], voulus: Voulu[], connus: ReadonlyMap<string, Envoye>, version: Edition, auj: number): { envoyes: Map<string, Envoye>; doubles: string[]; premier: number } {
  const la = new Set(voulus.map((v) => v.objet)), envoyes = new Map<string, Envoye>(), doubles: string[] = [];
  const rang = (e: Envoye): number => (connus.get(e.v.objet)?.id === e.id ? 0 : e.id === idGoogle(version, e.v.objet) ? 1 : 2);
  for (const e of [...lus].sort((a, b) => rang(a) - rang(b) || a.id.localeCompare(b.id))) {
    const { objet, fait, jour } = e.v;
    if (envoyes.has(objet)) doubles.push(e.id);
    else if (la.has(objet) || !fait || jour >= auj || (connus.has(objet) && !connus.get(objet)!.perdu)) envoyes.set(objet, e);
  }
  for (const [objet, c] of connus) if (la.has(objet) && !envoyes.has(objet)) envoyes.set(objet, { ...c, perdu: true });
  return { envoyes, doubles, premier: Math.min(auj, ...lus.map((e) => e.v.jour)) };
}
