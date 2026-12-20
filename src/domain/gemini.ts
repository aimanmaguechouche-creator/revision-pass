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
export const appelsPourUnCours = (pages: number): number => (pages > 15 ? 2 * Math.ceil(pages / 15) + 1 : 3);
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
  const ok = (m: ModeleClasse): boolean => reste(m.id, d) >= d.cout && (m.niveau !== 1 || !SOUS_LE_SEUIL.includes(d.tache) || principalLibre);
  // Clé de secours : priorités 1 et 2 qui partent du niveau 1, quand le quota gratuit du principal est épuisé, AVANT de descendre.
  if (d.depart === 1 && d.priorite <= 2 && d.secours?.disponible && d.secours.resteBudget && restePrincipal(d) < d.cout) {
    const p = cl.find((m) => m.niveau === 1);
    if (p) return { modele: p.id, cle: 'secours', niveau: 1 };
  }
  let i = cl.findIndex((m) => m.niveau >= depart);
  if (i < 0) i = cl.length - 1;
  for (let k = i; k < cl.length; k++) if (ok(cl[k]!)) return { modele: cl[k]!.id, cle: 'normale', niveau: cl[k]!.niveau };
  // Tout le bas est épuisé : un meilleur modèle qui a du quota (au-dessus du seuil pour le principal), le plus proche d'abord.
  for (let k = i - 1; k >= 0; k--) if (ok(cl[k]!)) return { modele: cl[k]!.id, cle: 'normale', niveau: cl[k]!.niveau };
  return { attendre: true };
}

// ---- erreur 429 ---------------------------------------------------------------------------------------------------
// Format attendu (documentation de l'API Gemini, à confirmer sur une vraie erreur) : error.details contient
// « google.rpc.QuotaFailure » (violations[].quotaId, ex. « GenerateRequestsPerDayPerProjectPerModel-FreeTier ») et
// « google.rpc.RetryInfo » (retryDelay, ex. « 37s »).
export interface Erreur429 { limite: 'jour' | 'minute'; attenteMs: number | null }
export function analyser429(corps: string): Erreur429 {
  let details: { '@type'?: string; violations?: { quotaId?: string; quotaMetric?: string }[]; retryDelay?: string }[] = [];
  try {
    details = (JSON.parse(corps) as { error?: { details?: typeof details } }).error?.details ?? [];
  } catch { /* corps illisible : on traite comme une limite par minute */ }
  const ids = details.flatMap((x) => x.violations ?? []).map((v) => `${v.quotaId ?? ''} ${v.quotaMetric ?? ''}`).join(' ');
  const retry = details.find((x) => /RetryInfo/.test(x['@type'] ?? ''))?.retryDelay;
  const s = retry ? Number(/^([\d.]+)s$/.exec(retry)?.[1]) : NaN;
  return { limite: /PerDay/i.test(ids) ? 'jour' : 'minute', attenteMs: Number.isFinite(s) ? Math.ceil(s * 1000) : null };
}
export const attenteCroissante = (essai: number): number => Math.min(60_000, 5_000 * 2 ** essai);

// ---- compteur d'usage (par jour du quota, par modèle et par usage) -------------------------------------------------
export interface UsageModele { appels: number; entree: number; sortie: number; erreursQuota: number; taches: Record<string, number> }
export interface UsageGemini {
  jour: string; // jour du quota (Pacifique)
  parModele: Record<string, UsageModele>;
  epuises: string[];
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
export function noterAppel(u: UsageGemini, modele: string, tache: string, entree: number, sortie: number, cout = 0): UsageGemini {
  const m = u.parModele[modele] ?? { appels: 0, entree: 0, sortie: 0, erreursQuota: 0, taches: {} };
  return {
    ...u,
    parModele: { ...u.parModele, [modele]: { ...m, appels: m.appels + 1, entree: m.entree + entree, sortie: m.sortie + sortie, taches: { ...m.taches, [tache]: (m.taches[tache] ?? 0) + 1 } } },
    secours: cout ? { ...u.secours, depense: u.secours.depense + cout } : u.secours,
  };
}
export function noterEpuise(u: UsageGemini, modele: string): UsageGemini {
  const m = u.parModele[modele] ?? { appels: 0, entree: 0, sortie: 0, erreursQuota: 0, taches: {} };
  return { ...u, epuises: [...new Set([...u.epuises, modele])], parModele: { ...u.parModele, [modele]: { ...m, erreursQuota: m.erreursQuota + 1 } } };
}
export const etatQuota = (u: UsageGemini): EtatQuota => ({ utilises: Object.fromEntries(Object.entries(u.parModele).map(([k, v]) => [k, v.appels])), epuises: u.epuises });

// Format de la clé Gemini : ancien format « AIza… » ou nouveau format d'AI Studio « AQ.… » (clé d'authentification).
// Les deux s'envoient de la même façon, dans l'en-tête x-goog-api-key (jamais dans l'adresse).
export const estCleGemini = (v: string): boolean => {
  const c = v.trim();
  return /^AIza[0-9A-Za-z_-]{30,}$/.test(c) || /^AQ\.[0-9A-Za-z_-][0-9A-Za-z_.-]{29,}$/.test(c);
};
