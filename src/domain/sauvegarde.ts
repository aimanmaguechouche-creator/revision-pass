// Règles pures de la sauvegarde (sections 2.3 et 2.3 bis) : format des fichiers, migrations, contrôles d'intégrité,
// garde-fou des 20 %, numéros de révision et conflits, propriétés Drive, copies datées. Rien ici ne touche au réseau
// ni au navigateur : tout se teste sur des données inventées.
import { definition, magasinsComptes, magasinsSauvegardes, type FichierSauvegarde } from './classement';
import type { Edition } from './espace';

export const FORMAT_ACTUEL = 1;
export const APP = 'revision-pass';
export const FICHIERS: FichierSauvegarde[] = ['contenu', 'traits', 'progression']; // ordre d'envoi
export type Tables = Record<string, Record<string, unknown>[]>;

export interface Enveloppe {
  app: typeof APP;
  fichier: FichierSauvegarde;
  format: number; // numéro de format (section 2.3 bis, point 4)
  ed: Edition;
  rev: number; // numéro de révision de la série envoyée
  ctx: string; // contexte (onglet Safari ou app installée) qui a écrit ce fichier
  date: string;
  version: number; // version de ce fichier : augmente quand ses données changent
  cv?: number; // progression : version du contenu utilisée
  tv?: number; // progression : version des traits utilisée
  rst?: string; // identifiant de la restauration en cours, s'il y en a une
  tables: Tables;
  extras?: Record<string, unknown>; // champs que ce code ne connaît pas : conservés tels quels
}

// ---- migrations : ancien format → nouveau, une fonction par saut de format ---------------------------------------
export type Migrations = Record<number, (e: Enveloppe) => Enveloppe>;
export const MIGRATIONS: Migrations = {}; // le format 1 est le premier : aucune migration à ce jour

export function migrerEnveloppe(e: Enveloppe, migrations: Migrations = MIGRATIONS, cible = FORMAT_ACTUEL): Enveloppe {
  let cur = e;
  while (cur.format < cible) {
    const m = migrations[cur.format];
    if (!m) throw new Error(`Aucune migration depuis le format ${cur.format}.`);
    const suivant = m(structuredClone(cur));
    cur = { ...suivant, format: cur.format + 1 };
  }
  return cur;
}

export type Validation = { ok: true; enveloppe: Enveloppe } | { ok: false; raison: string; plusRecent: boolean };
const estObjet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

export function validerEnveloppe(brut: unknown, attendu: FichierSauvegarde): Validation {
  const non = (raison: string, plusRecent = false): Validation => ({ ok: false, raison, plusRecent });
  if (!estObjet(brut) || brut.app !== APP) return non('Ce fichier n\'est pas une sauvegarde de Révision PASS.');
  if (brut.fichier !== attendu) return non(`Ce fichier n'est pas le fichier « ${attendu} ».`);
  const f = brut.format;
  if (typeof f !== 'number' || !Number.isInteger(f) || f < 1) return non('Le numéro de format de la sauvegarde est illisible.');
  if (f > FORMAT_ACTUEL) return non('Cette sauvegarde vient d\'une version plus récente du site. Mets à jour le site.', true);
  if (typeof brut.rev !== 'number' || typeof brut.version !== 'number' || typeof brut.ctx !== 'string') return non('La sauvegarde est incomplète (numéros manquants).');
  if (!estObjet(brut.tables)) return non('La sauvegarde est incomplète (tables manquantes).');
  for (const [nom, lignes] of Object.entries(brut.tables)) {
    if (!Array.isArray(lignes) || lignes.some((l) => !estObjet(l))) return non(`La table « ${nom} » de la sauvegarde est abîmée.`);
  }
  return { ok: true, enveloppe: brut as unknown as Enveloppe };
}

// La progression indique la version du contenu et celle des traits qu'elle utilise : le contenu lu doit être de cette
// version ou plus récent (section 2.3, « restauration sûre »).
export function coherenceVersions(contenu: Enveloppe, traits: Enveloppe, progression: Enveloppe): string | null {
  if (typeof progression.cv === 'number' && contenu.version < progression.cv) return 'Le fichier « contenu » de la sauvegarde est plus ancien que celui qu\'utilise la progression.';
  if (typeof progression.tv === 'number' && traits.version < progression.tv) return 'Le fichier « traits » de la sauvegarde est plus ancien que celui qu\'utilise la progression.';
  return null;
}

// ---- tables ↔ fichiers ------------------------------------------------------------------------------------------
// Découpe les données locales par fichier. Les images ajoutées n'emportent pas leurs octets (un fichier chacune).
export function tablesPourFichier(tout: Tables, fichier: FichierSauvegarde): Tables {
  const r: Tables = {};
  for (const nom of magasinsSauvegardes(fichier)) {
    if (nom === 'inconnus') continue;
    r[nom] = (tout[nom] ?? []).map((l) => (nom === 'images-ajoutees' ? sansOctets(l) : l));
  }
  for (const l of tout.inconnus ?? []) {
    if (l.fichier === fichier && typeof l.nom === 'string' && Array.isArray(l.lignes)) r[l.nom] = l.lignes as Record<string, unknown>[];
  }
  return r;
}
function sansOctets(l: Record<string, unknown>): Record<string, unknown> {
  const { octets: _octets, ...reste } = l;
  return reste;
}

// Données lues dans un fichier → ce que le navigateur enregistre. Un magasin inconnu de ce code n'est jamais perdu :
// il est gardé dans « inconnus » et ressorti sous son nom d'origine à l'envoi suivant.
export function repartirTables(env: Enveloppe): { connues: Tables; inconnues: Record<string, unknown>[] } {
  const connues: Tables = {};
  const inconnues: Record<string, unknown>[] = [];
  for (const [nom, lignes] of Object.entries(env.tables)) {
    const d = definition(nom);
    if (d && d.classe === 'sauvegarde' && d.fichier === env.fichier && nom !== 'inconnus') connues[nom] = lignes;
    else inconnues.push({ id: `${env.fichier}:${nom}`, fichier: env.fichier, nom, lignes });
  }
  if (env.extras && Object.keys(env.extras).length) inconnues.push({ id: `${env.fichier}:@extras`, fichier: env.fichier, nom: '@extras', lignes: [], extras: env.extras });
  return { connues, inconnues };
}

export function compter(tables: Tables): number {
  return magasinsComptes().reduce((n, nom) => n + (tables[nom]?.length ?? 0), 0);
}
export function compterParMagasin(tables: Tables): Record<string, number> {
  const r: Record<string, number> = {};
  for (const nom of magasinsSauvegardes()) if (tables[nom]?.length) r[nom] = tables[nom]!.length;
  // Le magasin « questions » garde aussi une ligne par chapitre et par fichier d'annales (domain/questions.ts) : seules les vraies questions sont annoncées.
  if (r.questions) { const n = tables.questions!.filter((x) => x.k === undefined || x.k === 'q').length; if (n) r.questions = n; else delete r.questions; }
  // Pareil pour « reponses » : une séance de QCM y a aussi sa ligne.
  if (r.reponses) { const n = tables.reponses!.filter((x) => x.k === undefined || x.k === 'r').length; if (n) r.reponses = n; else delete r.reponses; }
  return r;
}
// Les réglages et les données inconnues ne comptent pas comme « des données » : une base qui n'a que ses réglages est vide.
export function estVide(tables: Tables): boolean {
  return magasinsSauvegardes().every((nom) => nom === 'reglages' || nom === 'inconnus' || !(tables[nom]?.length));
}

// ---- garde-fou et intégrité ---------------------------------------------------------------------------------------
export const SEUIL_PERTE = 0.2;
export interface ResultatGarde { bloque: boolean; raison: string }
export function gardeFou(actuel: number, dernierDrive: number | null): ResultatGarde {
  if (dernierDrive === null || dernierDrive <= 0) return { bloque: false, raison: '' };
  if (actuel === 0) return { bloque: true, raison: `Les données de ce navigateur sont vides alors que la dernière sauvegarde en contenait ${dernierDrive}.` };
  const perte = (dernierDrive - actuel) / dernierDrive;
  if (perte > SEUIL_PERTE) return { bloque: true, raison: `Ce navigateur a perdu ${Math.round(perte * 100)} % de ses éléments (${actuel} au lieu de ${dernierDrive}) depuis la dernière sauvegarde.` };
  return { bloque: false, raison: '' };
}

// Le tableau de suivi a son propre garde-fou (étape 12) : quelques centaines de lignes et de J, noyés dans des milliers de cartes, pourraient tous
// disparaître sans que les 20 % ci-dessus le voient. Une ligne supprimée à la main est encore dans la corbeille, avec ses J : elle compte. Annuler une
// séance retire au plus 7 lignes de « jours » : ce n'est pas une perte.
export interface CompteSuivi { lignes: number; jours: number }
const supprimees = (l: Record<string, unknown>[] | undefined): Record<string, unknown>[] => (l ?? []).filter((c) => c.magasin === 'lignes');
const joursDe = (c: Record<string, unknown>): number => (Array.isArray(c.jours) ? c.jours.length : 0);
export const compterCorbeilleSuivi = (corbeille: Record<string, unknown>[] | undefined): CompteSuivi => ({ lignes: supprimees(corbeille).length, jours: supprimees(corbeille).reduce((n, c) => n + joursDe(c), 0) });
export function compterSuivi(t: Tables): CompteSuivi {
  const c = compterCorbeilleSuivi(t.corbeille);
  return { lignes: (t.lignes?.length ?? 0) + c.lignes, jours: (t.jours?.length ?? 0) + c.jours };
}
export function gardeFouSuivi(actuel: CompteSuivi, avant: CompteSuivi | null): ResultatGarde {
  if (!avant) return { bloque: false, raison: '' };
  const perdu = (a: number, b: number, permis: number): boolean => b - a > permis && b - a > SEUIL_PERTE * b;
  const lignes = (actuel.lignes === 0 && avant.lignes > 0) || perdu(actuel.lignes, avant.lignes, 2);
  if (!lignes && !perdu(actuel.jours, avant.jours, 7)) return { bloque: false, raison: '' };
  return { bloque: true, raison: `Il manque une partie de ton tableau de suivi : ${lignes ? `${actuel.lignes} cours au lieu de ${avant.lignes}` : `${actuel.jours} J au lieu de ${avant.jours}`} dans la dernière sauvegarde.` };
}

const idsDe = (l: Record<string, unknown>[] | undefined): Set<unknown> => new Set((l ?? []).map((x) => x.id));
export function referencesOrphelines(t: Tables): { magasin: string; id: unknown; vers: string }[] {
  const corbeille = new Set((t.corbeille ?? []).map((c) => c.idOrigine));
  const q = idsDe(t.questions), f = idsDe(t.flashcards), l = idsDe(t.lignes);
  const sorties: { magasin: string; id: unknown; vers: string }[] = [];
  const verifier = (magasin: string, champ: string, cible: Set<unknown>, vers: string, sinon?: string): void => {
    for (const x of t[magasin] ?? []) { const v = x[champ] ?? (sinon ? x[sinon] : undefined); if (v !== undefined && !cible.has(v) && !corbeille.has(v)) sorties.push({ magasin, id: x.id, vers }); }
  };
  verifier('reponses', 'question', q, 'questions');
  verifier('niveaux-cartes', 'carte', f, 'flashcards', 'id'); // l'identifiant d'une ligne est celui de sa carte
  verifier('jours', 'ligne', l, 'lignes');
  return sorties;
}

export interface ProblemeIntegrite { code: string; message: string }
// Contrôle avant chaque envoi (section 2.3 bis, point 5). `misDeCote` : éléments déjà mis de côté après une coupure.
export function controleIntegrite(t: Tables, revisions: { locale: number; envoyee: number }, misDeCote: ReadonlySet<unknown> = new Set()): ProblemeIntegrite[] {
  const p: ProblemeIntegrite[] = [];
  for (const nom of magasinsSauvegardes()) {
    const sansId = (t[nom] ?? []).filter((x) => x.id === undefined || x.id === null || x.id === '').length;
    if (sansId) p.push({ code: 'sans-id', message: nom === 'flashcards' ? `${sansId} flashcard(s) sans identifiant.` : `${sansId} élément(s) sans identifiant dans « ${nom} ».` });
  }
  for (const o of referencesOrphelines(t)) {
    if (misDeCote.has(o.id)) continue;
    p.push({ code: 'orphelin', message: o.magasin === 'jours' ? `Un J est rattaché à une ligne inexistante (${String(o.id)}).` : o.magasin === 'reponses' ? `Une réponse est rattachée à une question inconnue (${String(o.id)}).` : `« ${o.magasin} » ${String(o.id)} pointe vers un élément absent de « ${o.vers} ».` });
  }
  if (revisions.envoyee > revisions.locale) p.push({ code: 'revisions', message: `Numéros de révision incohérents (envoyée ${revisions.envoyee}, locale ${revisions.locale}).` });
  return p;
}

// ---- propriétés posées sur les fichiers Drive ---------------------------------------------------------------------
// Drive limite chaque propriété à 124 octets, clé et valeur ensemble : clés et valeurs courtes.
export const MAX_PROPRIETE = 124;
export type TypeFichierDrive = 'courant' | 'dossier' | 'dossier-copies' | 'copie' | 'copie-fichier' | 'image' | 'dossier-archive' | 'archive';
export type GenreCopie = 'jour' | 'semaine' | 'nommee' | 'version' | 'securite';
export interface Proprietes {
  ed: Edition;
  type: TypeFichierDrive;
  fichier?: FichierSauvegarde;
  rev?: number;
  fmt?: number;
  ctx?: string;
  rst?: string;
  cv?: number;
  tv?: number;
  genre?: GenreCopie;
  date?: string; // jour de la copie (AAAA-MM-JJ)
  empreinte?: string; // image : SHA-256
  source?: string; // archive des cours : identifiant Drive du fichier d'origine
  md5?: string; // archive des cours : empreinte md5 du fichier d'origine
}
const CLES: [keyof Proprietes, string][] = [['ed', 'ed'], ['type', 'ty'], ['fichier', 'fi'], ['rev', 'rv'], ['fmt', 'fm'], ['ctx', 'cx'], ['rst', 'rs'], ['cv', 'cv'], ['tv', 'tv'], ['genre', 'ge'], ['date', 'dt'], ['empreinte', 'h'], ['source', 'sr'], ['md5', 'm5']];
export function versProprietes(p: Proprietes): Record<string, string> {
  const r: Record<string, string> = { app: 'pass' };
  for (const [champ, cle] of CLES) {
    const v = p[champ];
    if (v === undefined) continue;
    r[cle] = String(v);
  }
  for (const [k, v] of Object.entries(r)) {
    if (new TextEncoder().encode(k + v).length > MAX_PROPRIETE) throw new Error(`Propriété Drive trop longue : ${k}`);
  }
  return r;
}
export function lireProprietes(brut: Record<string, string> | undefined): Proprietes | null {
  if (!brut || brut.app !== 'pass' || (brut.ed !== 'stable' && brut.ed !== 'test') || !brut.ty) return null;
  const nb = (x: string | undefined): number | undefined => (x !== undefined && /^\d+$/.test(x) ? Number(x) : undefined);
  const p: Proprietes = { ed: brut.ed, type: brut.ty as TypeFichierDrive };
  if (brut.fi === 'contenu' || brut.fi === 'traits' || brut.fi === 'progression') p.fichier = brut.fi;
  const rev = nb(brut.rv), fmt = nb(brut.fm), cv = nb(brut.cv), tv = nb(brut.tv);
  if (rev !== undefined) p.rev = rev;
  if (fmt !== undefined) p.fmt = fmt;
  if (cv !== undefined) p.cv = cv;
  if (tv !== undefined) p.tv = tv;
  if (brut.cx) p.ctx = brut.cx;
  if (brut.rs) p.rst = brut.rs;
  if (brut.ge) p.genre = brut.ge as GenreCopie;
  if (brut.dt) p.date = brut.dt;
  if (brut.h) p.empreinte = brut.h;
  if (brut.sr) p.source = brut.sr;
  if (brut.m5) p.md5 = brut.m5;
  return p;
}

// ---- fichiers courants trouvés sur le Drive -----------------------------------------------------------------------
export interface FichierTrouve {
  id: string;
  nom: string;
  corbeille: boolean;
  modifie: string;
  props: Proprietes | null;
  parents?: string[];
}
export interface Courants {
  choisis: Partial<Record<FichierSauvegarde, FichierTrouve>>;
  doublons: FichierTrouve[]; // même type trouvé plusieurs fois : jamais effacé, signalé dans les réglages
}
// Plusieurs fichiers du même type : on prend la révision la plus élevée (puis le plus récent), on n'efface rien.
export function choisirCourants(trouves: { f: FichierSauvegarde; t: FichierTrouve }[]): Courants {
  const choisis: Courants['choisis'] = {};
  const doublons: FichierTrouve[] = [];
  const meilleur = (a: FichierTrouve, b: FichierTrouve): FichierTrouve => {
    const ra = a.props?.rev ?? -1, rb = b.props?.rev ?? -1;
    if (ra !== rb) return ra > rb ? a : b;
    if (a.corbeille !== b.corbeille) return a.corbeille ? b : a;
    return a.modifie >= b.modifie ? a : b;
  };
  for (const { f, t } of trouves) {
    const actuel = choisis[f];
    if (!actuel) { choisis[f] = t; continue; }
    const gagnant = meilleur(actuel, t);
    doublons.push(gagnant === actuel ? t : actuel);
    choisis[f] = gagnant;
  }
  return { choisis, doublons };
}

export interface EtatSerie {
  presents: number;
  revMax: number | null; // null : aucune sauvegarde
  complete: boolean; // les trois fichiers existent, portent la même révision et la même restauration
  contexteDeLaRevMax: string | null;
}
export function etatSerie(c: Courants['choisis']): EtatSerie {
  const l = FICHIERS.map((f) => c[f]).filter((x): x is FichierTrouve => !!x);
  if (!l.length) return { presents: 0, revMax: null, complete: false, contexteDeLaRevMax: null };
  const revs = l.map((x) => x.props?.rev ?? 0);
  const revMax = Math.max(...revs);
  const complete = l.length === 3 && new Set(revs).size === 1 && new Set(l.map((x) => x.props?.rst ?? '')).size === 1;
  const plusHaut = l.find((x) => (x.props?.rev ?? 0) === revMax);
  return { presents: l.length, revMax, complete, contexteDeLaRevMax: plusHaut?.props?.ctx ?? null };
}

// ---- décision à l'ouverture, au retour au premier plan et avant chaque envoi --------------------------------------
export interface EntreeDecision {
  vide: boolean; // données locales vides (sauf réglages)
  jamaisSynchronise: boolean; // ce contexte n'a encore ni lu ni écrit de sauvegarde Drive
  enAttente: boolean; // modifications locales pas encore envoyées
  revDrive: number | null; // null : aucune sauvegarde trouvée (après une recherche RÉUSSIE)
  revEnvoyee: number; // dernière révision lue ou écrite par ce contexte
  driveEstNotre: boolean; // la révision la plus haute de Drive vient de ce contexte (envoi coupé du même contexte)
  serieIncomplete: boolean;
  premiereConfirmee: boolean;
}
export type Decision = 'question-premiere' | 'creer' | 'proposer-restauration' | 'conflit' | 'mettre-a-jour' | 'attendre-serie' | 'rien';
export function decider(e: EntreeDecision): Decision {
  if (e.revDrive === null) return e.vide && !e.premiereConfirmee ? 'question-premiere' : 'creer';
  if (e.serieIncomplete && !e.driveEstNotre) return 'attendre-serie';
  if (e.jamaisSynchronise) return e.vide ? 'proposer-restauration' : e.driveEstNotre ? 'rien' : 'conflit'; // le tout premier envoi de cet appareil, coupé : il reprend
  if (e.revDrive > e.revEnvoyee && !e.driveEstNotre) return e.enAttente ? 'conflit' : 'mettre-a-jour';
  return 'rien';
}
// Révision d'une restauration confirmée : au-dessus de TOUS les numéros existants (section 2.3).
export const revisionApresRestauration = (...existants: (number | null | undefined)[]): number =>
  Math.max(0, ...existants.map((x) => x ?? 0)) + 1;

// ---- copies datées ------------------------------------------------------------------------------------------------
export interface InfoCopie {
  id: string;
  nom: string;
  genre: GenreCopie;
  date: string; // AAAA-MM-JJ (heure de Paris)
  rev: number;
  corbeille?: boolean;
}
const FUSEAU = 'Europe/Paris';
const parties = (ms: number): Record<string, string> =>
  Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(ms).map((p) => [p.type, p.value]));
export function dateParis(ms: number): string {
  const p = parties(ms);
  return `${p.year}-${p.month}-${p.day}`;
}
export const heureParis = (ms: number): number => Number(parties(ms).hour);
export const minuteParis = (ms: number): number => Number(new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, minute: '2-digit' }).format(ms));
// Le dernier dimanche soir (18 h, heure de Paris) écoulé : une copie hebdomadaire est due si aucune n'est datée de ce jour ou après.
export function dernierDimancheSoir(ms: number): string {
  for (let k = 0; k <= 7; k++) {
    const t = ms - k * 86_400_000;
    if (parties(t).weekday === 'Sun' && (k > 0 || heureParis(t) >= 18)) return dateParis(t);
  }
  return dateParis(ms);
}
export function copieHebdomadaireDue(copies: InfoCopie[], ms: number): boolean {
  const seuil = dernierDimancheSoir(ms);
  return !copies.some((c) => c.genre === 'semaine' && c.date >= seuil);
}
// Une copie par jour, seulement si quelque chose a changé depuis la dernière copie (jamais une copie identique).
export function copieDuJourDue(copies: InfoCopie[], ms: number, revActuelle: number): boolean {
  const jour = dateParis(ms);
  if (copies.some((c) => c.genre === 'jour' && c.date === jour)) return false;
  const derniere = Math.max(-1, ...copies.map((c) => c.rev));
  return revActuelle > derniere;
}
export const FIN_COPIES_HEBDO = '2027-06-30';
export const JOURS_COPIES_QUOTIDIENNES = 30;
// Copies à mettre à la corbeille du Drive : quotidiennes de plus de 30 jours ; hebdomadaires seulement après fin juin 2027.
// Les copies nommées, « avant la version » et de sécurité ne sont jamais supprimées automatiquement ; la plus récente jamais.
export function copiesAElaguer(copies: InfoCopie[], ms: number): InfoCopie[] {
  const limite = dateParis(ms - JOURS_COPIES_QUOTIDIENNES * 86_400_000);
  const plusRecente = [...copies].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return copies.filter((c) => c !== plusRecente && !c.corbeille && c.date < limite && (c.genre === 'jour' || (c.genre === 'semaine' && dateParis(ms) > FIN_COPIES_HEBDO)));
}
const LIBELLES: Record<GenreCopie, string> = { jour: 'quotidienne', semaine: 'hebdomadaire', nommee: 'copie nommée', version: 'avant une version', securite: 'copie de sécurité' };
export const libelleGenre = (g: GenreCopie): string => LIBELLES[g];
export const nomDossierCopie = (genre: GenreCopie, date: string, heure: string, libelle?: string): string =>
  `${date} ${heure} — ${libelle?.trim() || LIBELLES[genre]}`;

// « 22h0 » (anciennes copies) s'affiche « 22h00 » ; les nouvelles copies sont déjà nommées ainsi.
export const nomCopieAffiche = (nom: string): string => nom.replace(/\b(\d{2})h(\d)(?!\d)/, '$1h0$2');

// Ce que contient une sauvegarde, en français correct : « 1 réglage », « 2 réglages » (0 et 1 : singulier).
const NOMS_COMPTES: Record<string, [string, string]> = {
  questions: ['question', 'questions'], flashcards: ['flashcard', 'flashcards'], generations: ['chapitre avec flashcards', 'chapitres avec flashcards'], 'images-ajoutees': ['image ajoutée', 'images ajoutées'], traits: ['trait', 'traits'],
  lignes: ['ligne du tableau de suivi', 'lignes du tableau de suivi'], jours: ['J', 'J'], reponses: ['réponse', 'réponses'], 'niveaux-cartes': ['niveau de carte', 'niveaux de cartes'], seances: ['séance de flashcards', 'séances de flashcards'],
  reglages: ['réglage', 'réglages'], corbeille: ['élément dans la corbeille', 'éléments dans la corbeille'], inconnus: ['donnée d\'une version plus récente', 'données d\'une version plus récente'],
};
export function texteComptes(comptes: Record<string, number>): string {
  const l = Object.entries(comptes).map(([k, n]) => { const noms = NOMS_COMPTES[k]; return `${n} ${noms ? (n >= 2 ? noms[1] : noms[0]) : k}`; });
  return l.length ? l.join(', ') : 'aucune donnée (seulement des réglages)';
}

export const dateCourte = (iso: string): string => {
  const [a, m, j] = iso.slice(0, 10).split('-');
  return a && m && j ? `${j}/${m}` : iso;
};

// Le bouton de la version de test qui copie mes vraies données efface aussitôt tout identifiant de ce que la version de
// test pourrait écrire ou supprimer (section 2.3 bis, point 9). Chaque étape qui enregistre un tel identifiant l'ajoute ici.
export const CHAMPS_IDENTIFIANTS_ECRITURE: Record<string, string[]> = {
  // magasin → champs à effacer. Étape 13 : { jours: ['idEvenementGoogle'], … } ; étape 2.7 : dossier « Audio ».
};
export function effacerIdentifiantsEcriture(t: Tables): Tables {
  const r: Tables = {};
  for (const [nom, lignes] of Object.entries(t)) {
    const champs = CHAMPS_IDENTIFIANTS_ECRITURE[nom];
    r[nom] = champs ? lignes.map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !champs.includes(k)))) : lignes;
  }
  return r;
}
