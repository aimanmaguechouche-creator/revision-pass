// Règles pures de l'usage de Gemini (sections 2.2 et 2.4, « Intelligence artificielle ») : remise à zéro du quota
// (minuit heure du Pacifique), classement des modèles, niveau de départ de chaque tâche, seuil réservé du jour,
// choix du modèle, lecture d'une erreur 429. Aucun identifiant de modèle ici : les noms préférés sont dans consignes.ts.

// ---- jour du quota ----------------------------------------------------------------------------------------------
const FUSEAU_QUOTA = 'America/Los_Angeles';
function partiesLA(ms: number): { y: number; m: number; d: number; h: number; mi: number; s: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: FUSEAU_QUOTA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute), s: Number(p.second) };
}
const decalage = (ms: number): number => { const p = partiesLA(ms); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; };
// Jour du quota (date du Pacifique) : le compteur repart à zéro quand il change.
export const jourQuota = (ms: number): string => { const p = partiesLA(ms); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
// Prochaine remise à zéro : minuit à Los Angeles, jamais « 9 h » en dur (8 h à Paris quand les changements d'heure sont décalés).
export function prochaineRemiseAZero(ms: number): number {
  const p = partiesLA(ms);
  const minuitMur = Date.UTC(p.y, p.m - 1, p.d + 1, 0, 0, 0);
  let t = minuitMur - decalage(minuitMur + 8 * 3_600_000);
  t = minuitMur - decalage(t); // le décalage du moment exact (heure d'été ou non)
  return t;
}
export const heureParis = (ms: number): string => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(ms)).replace(':', ' h ');

// ---- modèles ------------------------------------------------------------------------------------------------------
export type Niveau = 1 | 2 | 3;
export interface Limites { parMinute: number | null; jetonsMinute: number | null; parJour: number | null } // null : illimité ou inconnu
export interface ModeleClasse { id: string; niveau: Niveau }
export const NOMS_NIVEAUX: Record<Niveau, string> = { 1: 'principal', 2: 'intermédiaire', 3: 'rapide' };

// Types de tâches et leur niveau de départ (tableau « Répartition des appels », section 2.4), réglables.
export const TACHES = [
  { id: 'flashcards', nom: 'Flashcards, podcasts, mini fiches, exercices de schéma, pièges, annales, reformulations', niveau: 1 as Niveau },
  { id: 'corrige', nom: 'Corrigé des Séances, écriture des QCM générés', niveau: 1 as Niveau },
  { id: 'verification', nom: 'Deuxième correction des Séances, vérification des QCM générés', niveau: 1 as Niveau },
  { id: 'carnet', nom: 'Carnet, bilan de colle, carte mentale, tableaux de confusions', niveau: 1 as Niveau },
  { id: 'explication', nom: '« Expliquer », questions de suivi, « À reformuler »', niveau: 2 as Niveau },
  { id: 'lecture-page', nom: 'Lecture d\'une page scannée ou d\'une image (première page des fiches comprise)', niveau: 3 as Niveau },
  { id: 'rattachement', nom: 'Rattachements, repérages et textes pour la recherche', niveau: 3 as Niveau },
] as const;
export type TypeTache = (typeof TACHES)[number]['id'];
export const departParDefaut = (): Record<TypeTache, Niveau> => Object.fromEntries(TACHES.map((t) => [t.id, t.niveau])) as Record<TypeTache, Niveau>;
// Tâches dont l'usage du niveau 1 est soumis au seuil réservé (« 1 si le quota du jour reste au-dessus du seuil, sinon 2 »).
export const SOUS_LE_SEUIL: TypeTache[] = ['carnet', 'corrige', 'verification', 'lecture-page', 'rattachement', 'explication'];
export type Priorite = 1 | 2 | 3 | 4 | 5;

// ---- budget du jour (seuil réservé) -----------------------------------------------------------------------------
export const RESERVE_PAR_DEFAUT = 6;
export interface CoursDuJour { pages: number; cartesPretes: boolean }
// Sans panne : une écriture par morceau de 20 pages, une relecture à la fin (deux au-delà d'environ 100 cartes, soit une quarantaine de pages),
// et un appel de réserve pour les notions à étoiles oubliées.
export const appelsPourUnCours = (pages: number): number => Math.ceil(pages / 20) + Math.ceil(pages / 40) + 1;
// null pour les cours : emploi du temps pas importé ou tableau de suivi vide → réserve par défaut (6 appels).
export function seuilReserve(o: { aujourdhui: CoursDuJour[] | null; demainNonPrets: number | null; podcast: boolean; marge: number }): { seuil: number; parDefaut: boolean } {
  if (o.aujourdhui === null) return { seuil: RESERVE_PAR_DEFAUT, parDefaut: true };
  const a = o.aujourdhui.filter((c) => !c.cartesPretes).reduce((s, c) => s + appelsPourUnCours(c.pages), 0);
  const b = o.podcast ? (o.demainNonPrets ?? 0) : 0;
  return { seuil: a + b + o.marge, parDefaut: false };
}

// ---- choix du modèle --------------------------------------------------------------------------------------------
export interface EtatQuota {
  utilises: Record<string, number>; // appels du jour par modèle (estimation : l'erreur de Google fait foi)
  epuises: string[]; // marqués épuisés par une erreur 429 « par jour », jusqu'à la remise à zéro
  recues?: Record<string, number>; // réponses reçues : seules à pouvoir ouvrir la clé de secours payante, jamais des surcharges
}
export interface DemandeModele {
  classement: ModeleClasse[];
  limites: Record<string, Limites>;
  quota: EtatQuota;
  depart: Niveau;
  tache: TypeTache;
  cout: number; // appels nécessaires
  seuil: number;
  priorite: Priorite;
  pauses?: string[]; // modèles en panne chez Google, mis de côté un moment (leur quota n'est pas touché)
  secours?: { disponible: boolean; resteBudget: boolean }; // clé de secours : existe, et plafond mensuel pas atteint
}
export type Choix = { modele: string; cle: 'normale' | 'secours'; niveau: Niveau } | { attendre: true };

const reste = (id: string, d: DemandeModele): number => {
  if (d.quota.epuises.includes(id)) return 0;
  const lim = d.limites[id]?.parJour ?? null;
  return lim === null ? Infinity : Math.max(0, lim - (d.quota.utilises[id] ?? 0));
};
// Quota restant du modèle principal (niveau 1) : le total des modèles de ce niveau.
export const restePrincipal = (d: Pick<DemandeModele, 'classement' | 'limites' | 'quota'>): number =>
  d.classement.filter((m) => m.niveau === 1).reduce((s, m) => s + reste(m.id, d as DemandeModele), 0);

// Le meilleur d'abord, puis par ordre décroissant (section 2.2).
export function choisirModele(d: DemandeModele): Choix {
  const cl = d.classement;
  if (!cl.length) return { attendre: true };
  // Au-dessus du seuil réservé : le principal ne sert à une tâche non réservée que s'il reste au moins le seuil une fois son coût retiré.
  const principalLibre = restePrincipal(d) - d.cout >= d.seuil;
  let depart = d.depart;
  if (depart === 1 && SOUS_LE_SEUIL.includes(d.tache) && !principalLibre) depart = 2;
  const enPause = (m: ModeleClasse): boolean => !!d.pauses?.includes(m.id);
  const ok = (m: ModeleClasse): boolean => !enPause(m) && reste(m.id, d) >= d.cout && (m.niveau !== 1 || !SOUS_LE_SEUIL.includes(d.tache) || principalLibre);
  // Clé de secours : priorités 1 et 2 qui partent du niveau 1, quand le quota gratuit du principal est épuisé, AVANT de descendre.
  if (d.depart === 1 && d.priorite <= 2 && d.secours?.disponible && d.secours.resteBudget && restePrincipal({ ...d, quota: { ...d.quota, utilises: d.quota.recues ?? d.quota.utilises } }) < d.cout) {
    const p = cl.find((m) => m.niveau === 1 && !enPause(m));
    if (p) return { modele: p.id, cle: 'secours', niveau: 1 };
  }
  let i = cl.findIndex((m) => m.niveau >= depart);
  if (i < 0) i = cl.length - 1;
  for (let k = i; k < cl.length; k++) if (ok(cl[k]!)) return { modele: cl[k]!.id, cle: 'normale', niveau: cl[k]!.niveau };
  // Tout le bas est épuisé : un meilleur modèle qui a du quota (au-dessus du seuil pour le principal), le plus proche d'abord.
  for (let k = i - 1; k >= 0; k--) if (ok(cl[k]!)) return { modele: cl[k]!.id, cle: 'normale', niveau: cl[k]!.niveau };
  return { attendre: true };
}

// Préparation d'avance (section 9.1) : seulement un modèle principal gratuit, et jamais sous le seuil réservé. Sinon elle attend, sans descendre le classement.
export function pourAvance(d: DemandeModele): DemandeModele {
  const libre = restePrincipal(d) - d.cout >= d.seuil;
  return { ...d, secours: undefined, classement: libre ? d.classement.filter((m) => m.niveau === 1) : [] };
}

// ---- erreur 429 ---------------------------------------------------------------------------------------------------
// Format (google/rpc/error_details.proto, et vraies erreurs publiées) : error.details contient « google.rpc.QuotaFailure »
// (violations[].quotaId, ex. « GenerateRequestsPerDayPerProjectPerModel-FreeTier », et quotaValue) et « google.rpc.RetryInfo »
// (retryDelay, ex. « 37s »). Une limite du jour est souvent accompagnée d'un court retryDelay : il ne compte pas. Google renvoie
// aussi (API « Interactions », documentation lue le 22/12/2026) un code en toutes lettres, « quota_exceeded » pour le jour, et des 429 sans aucun détail : la limite est alors inconnue (quelques essais, puis le modèle suivant).
export interface Erreur429 { limite: 'jour' | 'minute'; attenteMs: number | null }
interface ErreurGoogle { code?: number | string; status?: string; message?: string; details?: { '@type'?: string; violations?: { quotaId?: string; quotaMetric?: string; quotaValue?: string }[]; retryDelay?: string }[] }
function corpsErreur(corps: string): ErreurGoogle {
  try {
    const o = JSON.parse(corps) as { error?: ErreurGoogle } | { error?: ErreurGoogle }[];
    return (Array.isArray(o) ? o[0] : o)?.error ?? {};
  } catch { return {}; }
}
export function analyser429(corps: string): Erreur429 {
  const lus = corpsErreur(corps).details; // corps illisible : on traite comme une limite par minute
  const details = Array.isArray(lus) ? lus : [];
  const ids = details.flatMap((x) => x.violations ?? []).map((v) => `${v.quotaId ?? ''} ${v.quotaMetric ?? ''}`).join(' ');
  const retry = details.find((x) => /RetryInfo/.test(x['@type'] ?? ''))?.retryDelay;
  const s = retry ? Number(/^([\d.]+)s$/.exec(retry)?.[1]) : NaN;
  return { limite: /PerDay/i.test(ids) || corpsErreur(corps).code === 'quota_exceeded' ? 'jour' : 'minute', attenteMs: Number.isFinite(s) ? Math.ceil(s * 1000) : null };
}
// Ce qui peut aller au journal : jamais le corps brut (il pourrait reprendre la demande). Le message n'est gardé que pour 429 et 5xx.
export interface DetailErreur { code: number | null; statut: string; message: string; quotas: string[] }
export function detailErreur(corps: string, http: number): DetailErreur {
  const e = corpsErreur(corps);
  const code = typeof e.code === 'number' ? e.code : null;
  const h = http >= 400 ? http : code ?? http;
  return {
    code, statut: String(e.status ?? (typeof e.code === 'string' ? e.code : '')).slice(0, 40), message: h === 429 || h >= 500 ? String(e.message ?? '').replace(/\s+/g, ' ').slice(0, 200) : '',
    quotas: (Array.isArray(e.details) ? e.details : []).flatMap((x) => x.violations ?? []).map((v) => `${v.quotaId ?? '?'}${v.quotaValue ? ` (${v.quotaValue})` : ''}`).slice(0, 4),
  };
}
export const attenteCroissante = (essai: number): number => Math.min(60_000, 5_000 * 2 ** essai);

// ---- pannes d'un modèle -------------------------------------------------------------------------------------------------------
export type RaisonPanne = 'debit' | 'surcharge' | 'delai' | 'reseau';
export const TEXTES_PANNE: Record<RaisonPanne | 'jour', string> = {
  jour: 'quota du jour atteint', debit: 'trop de demandes par minute', surcharge: 'surchargé chez Google', delai: 'trop long à répondre', reseau: 'injoignable (réseau)',
};
// Essais d'affilée sur un modèle avant de passer au suivant. Modèle qui sort de pause : un seul (une panne qui dure ne vide pas le quota).
export const ESSAIS_PANNE: Record<RaisonPanne, number> = { debit: 3, surcharge: 3, delai: 2, reseau: 2 };
export interface Pause { jusqua: number; raison: RaisonPanne; echecs: number }
const PAUSES_MIN = [10, 20, 40, 80, 160, 240];
const PAUSE_MAX_MIN = 240;
// Un autre modèle est (ou était il y a peu) surchargé : c'est Google entier qui est chargé, chaque essai coûte du quota pour rien.
const surcharges = (u: UsageGemini, modele: string, maintenant: number): string[] =>
  Object.entries(u.pauses ?? {}).filter(([k, p]) => k !== modele && p.raison === 'surcharge' && p.jusqua > maintenant - 60 * 60_000).map(([k]) => k);
// Essais permis d'affilée sur ce modèle.
export const essaisPermis = (u: UsageGemini, modele: string, raison: RaisonPanne, maintenant: number): number =>
  u.pauses?.[modele] || (raison === 'surcharge' && surcharges(u, modele, maintenant).length) ? 1 : ESSAIS_PANNE[raison];
export const attenteAvantEssai = (raison: RaisonPanne, essai: number): number => (raison === 'surcharge' ? 10_000 * 3 ** (essai - 1) : attenteCroissante(essai - 1));
export function mettreEnPause(u: UsageGemini, modele: string, raison: RaisonPanne, maintenant: number, attenteMs: number | null): UsageGemini {
  const echecs = (u.pauses?.[modele]?.echecs ?? 0) + 1;
  const autres = raison === 'surcharge' ? surcharges(u, modele, maintenant) : [];
  const min = Math.min(PAUSE_MAX_MIN, PAUSES_MIN[Math.min(echecs, PAUSES_MIN.length) - 1]! * (autres.length ? 3 : 1));
  const jusqua = maintenant + Math.max(min * 60_000, attenteMs ?? 0);
  // Plusieurs modèles surchargés : ceux déjà en pause attendent ensemble, sinon chacun relancerait tout à son tour. Celui dont la pause
  // est finie n'est pas remis en pause sans avoir été essayé : il est peut-être de nouveau libre.
  const ensemble = Object.fromEntries(autres.filter((k) => u.pauses![k]!.jusqua > maintenant).map((k) => [k, { ...u.pauses![k]!, jusqua: Math.max(u.pauses![k]!.jusqua, jusqua) }]));
  return { ...u, pauses: { ...u.pauses, ...ensemble, [modele]: { jusqua, raison, echecs } } };
}
export function leverPause(u: UsageGemini, modele: string): UsageGemini {
  if (!u.pauses?.[modele]) return u;
  const { [modele]: _finie, ...pauses } = u.pauses;
  return { ...u, pauses };
}
export const enPause = (u: UsageGemini, maintenant: number): Record<string, Pause> => Object.fromEntries(Object.entries(u.pauses ?? {}).filter(([, p]) => p.jusqua > maintenant));

// Essai espacé d'une génération qui a déjà trop raté (un appel par heure, tout seul) : l'heure d'attente remplace les mises de côté, et un modèle
// n'est plus essayé quand il ne lui reste que cette réserve. Le moins souvent en panne passe d'abord : sinon le même serait toujours
// essayé. Jamais avec la clé de secours payante.
export const RESERVE_ESSAIS = 5;
export const pourEssaiEspace = (d: DemandeModele, u: UsageGemini): DemandeModele => ({
  ...d, pauses: [], secours: undefined,
  limites: Object.fromEntries(Object.entries(d.limites).map(([id, l]) => [id, { ...l, parJour: l.parJour === null ? null : l.parJour - RESERVE_ESSAIS }])),
  classement: [...d.classement].sort((a, b) => (u.pauses?.[a.id]?.echecs ?? 0) - (u.pauses?.[b.id]?.echecs ?? 0)),
});

// ---- compteur d'usage (par jour du quota, par modèle et par usage) -------------------------------------------------
export interface UsageModele { appels: number; entree: number; sortie: number; erreursQuota: number; echecs?: number; nonComptes?: number; taches: Record<string, number> } // appels : tous ceux envoyés, échecs compris
export interface UsageGemini {
  jour: string; // jour du quota (Pacifique)
  parModele: Record<string, UsageModele>;
  epuises: string[];
  pauses?: Record<string, Pause>; // gardées dans la base : fermer l'app ne relance pas un modèle en panne
  historique: { jour: string; appels: number; jetons: number }[]; // 30 derniers jours
  secours: { mois: string; depense: number }; // dépense estimée de la clé de secours, en euros
}
export const usageVide = (jour: string): UsageGemini => ({ jour, parModele: {}, epuises: [], historique: [], secours: { mois: jour.slice(0, 7), depense: 0 } });
// Nouveau jour du quota : les compteurs repartent à zéro (le jour fini passe dans l'historique) ; nouveau mois : dépense de secours remise à zéro.
export function usageDuJour(u: UsageGemini | null, jour: string): UsageGemini {
  if (!u) return usageVide(jour);
  let n = u;
  if (u.jour !== jour) {
    const tot = Object.values(u.parModele).reduce((s, m) => ({ appels: s.appels + m.appels, jetons: s.jetons + m.entree + m.sortie }), { appels: 0, jetons: 0 });
    n = { ...u, jour, parModele: {}, epuises: [], historique: [...u.historique, { jour: u.jour, ...tot }].slice(-30) };
  }
  if (n.secours.mois !== jour.slice(0, 7)) n = { ...n, secours: { mois: jour.slice(0, 7), depense: 0 } };
  return n;
}
const modeleVide = (): UsageModele => ({ appels: 0, entree: 0, sortie: 0, erreursQuota: 0, taches: {} });
const surModele = (u: UsageGemini, modele: string, f: (m: UsageModele) => UsageModele): UsageGemini => ({ ...u, parModele: { ...u.parModele, [modele]: f(u.parModele[modele] ?? modeleVide()) } });
// Compté à l'envoi : un échec, un nouvel essai ou une app fermée pendant l'appel comptent aussi.
export const noterAppel = (u: UsageGemini, modele: string, tache: string): UsageGemini =>
  surModele(u, modele, (m) => ({ ...m, appels: m.appels + 1, taches: { ...m.taches, [tache]: (m.taches[tache] ?? 0) + 1 } }));
export const noterJetons = (u: UsageGemini, modele: string, entree: number, sortie: number, cout = 0): UsageGemini => {
  const n = surModele(u, modele, (m) => ({ ...m, entree: m.entree + entree, sortie: m.sortie + sortie }));
  return cout ? { ...n, secours: { ...n.secours, depense: n.secours.depense + cout } } : n;
};
export const noterEchec = (u: UsageGemini, modele: string, deQuota: boolean, jamaisArrivee = false): UsageGemini =>
  surModele(u, modele, (m) => ({ ...m, echecs: (m.echecs ?? 0) + 1, nonComptes: (m.nonComptes ?? m.erreursQuota) + (deQuota || jamaisArrivee ? 1 : 0), erreursQuota: m.erreursQuota + (deQuota ? 1 : 0) }));
export const noterEpuise = (u: UsageGemini, modele: string): UsageGemini => ({ ...u, epuises: [...new Set([...u.epuises, modele])] });
// Appels qui entament le quota de Google : surcharges et délais compris (relevé AI Studio du 22/12/2026 : 4 échecs et 1 réussite = 5).
// Un refus de quota ou une demande jamais arrivée (réseau) n'en font pas partie. Son erreur « par jour » fait foi de toute façon.
export const appelsComptes = (m: UsageModele | undefined): number => (m ? m.appels - (m.nonComptes ?? m.erreursQuota) : 0);
export const etatQuota = (u: UsageGemini): EtatQuota => ({ utilises: Object.fromEntries(Object.entries(u.parModele).map(([k, v]) => [k, appelsComptes(v)])), recues: Object.fromEntries(Object.entries(u.parModele).map(([k, v]) => [k, v.appels - (v.echecs ?? 0)])), epuises: u.epuises });

// Format de la clé Gemini : ancien format « AIza… » ou nouveau format d'AI Studio « AQ.… » (clé d'authentification).
// Les deux s'envoient de la même façon, dans l'en-tête x-goog-api-key (jamais dans l'adresse).
export const estCleGemini = (v: string): boolean => {
  const c = v.trim();
  return /^AIza[0-9A-Za-z_-]{30,}$/.test(c) || /^AQ\.[0-9A-Za-z_-][0-9A-Za-z_.-]{29,}$/.test(c);
};
