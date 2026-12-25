// Règles pures de la connexion Google et du suivi des dossiers (sections 2.4 « Google » et 6.1). Rien ici ne touche au réseau.

// Autorisations demandées (section 2.4, base vérifiée en décembre 2026 : à revérifier dans la documentation Google).
export const AUTORISATIONS: { code: string; explication: string }[] = [
  { code: 'https://www.googleapis.com/auth/drive.readonly', explication: 'Lire les fichiers de ton Drive (le site ne lit que les dossiers que tu suis, et ne modifie jamais tes fichiers).' },
  { code: 'https://www.googleapis.com/auth/drive.file', explication: 'Écrire uniquement les fichiers créés par le site (sauvegardes, archive des cours).' },
  { code: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', explication: 'Lister tes agendas.' },
  { code: 'https://www.googleapis.com/auth/calendar.events', explication: 'Lire tes événements et écrire les séances, colles et cours importés.' },
  { code: 'https://www.googleapis.com/auth/calendar.app.created', explication: 'Créer l\'agenda « Révisions » et gérer ses événements.' },
];
export const SCOPE = AUTORISATIONS.map((a) => a.code).join(' ');

export const DELAI_RENOUVELLEMENT_MS = 10 * 60 * 1000; // renouveler quand il reste moins de 10 minutes

export interface CompteGoogle {
  email: string;
  permissionId: string;
}

export type EtatGoogle = 'deconnecte' | 'connecte' | 'expiree' | 'mauvais-compte';

// Le jeton doit-il être renouvelé au prochain appui ? (sans jeton, ou moins de 10 minutes restantes)
export function doitRenouveler(expirationMs: number | null, maintenantMs: number): boolean {
  return expirationMs === null || expirationMs - maintenantMs < DELAI_RENOUVELLEMENT_MS;
}

// Le jeton permet-il de lire et d'écrire ? Seul un jeton non expiré, du bon compte, le permet.
export function jetonUtilisable(etat: EtatGoogle, expirationMs: number | null, maintenantMs: number): boolean {
  return etat === 'connecte' && expirationMs !== null && expirationMs > maintenantMs;
}

// ---- jeton gardé entre deux ouvertures de l'app (au plus une fenêtre de connexion par heure) ---------------------
// Décision de l'utilisateur (CLAUDE.md) : le jeton ne dure qu'environ une heure ; gardé aussi sur l'appareil pendant sa seule heure
// de vie (jamais dans une sauvegarde), il évite une nouvelle fenêtre à chaque réouverture. Il n'est repris que pour le même compte
// et le même identifiant client, et pas près de son expiration ; il est effacé dès qu'il expire.
export interface JetonStocke { jeton: string; expiration: number; permissionId: string; clientId: string }
export function lireJetonStocke(brut: string | null): JetonStocke | null {
  if (!brut) return null;
  try {
    const o = JSON.parse(brut) as Partial<JetonStocke>;
    if (typeof o.jeton !== 'string' || !o.jeton || typeof o.expiration !== 'number' || typeof o.permissionId !== 'string' || typeof o.clientId !== 'string') return null;
    return { jeton: o.jeton, expiration: o.expiration, permissionId: o.permissionId, clientId: o.clientId };
  } catch {
    return null;
  }
}
const MARGE_REPRISE_MS = 60_000;
export const jetonStockeValable = (j: JetonStocke | null, compte: CompteGoogle | null, clientId: string, maintenantMs: number): boolean =>
  !!j && !!compte && j.permissionId === compte.permissionId && j.clientId === clientId && j.expiration - maintenantMs > MARGE_REPRISE_MS;

export const memeCompte = (lie: CompteGoogle, courant: CompteGoogle): boolean => lie.permissionId === courant.permissionId;

export const messageMauvaisCompte = (lie: CompteGoogle): string =>
  `Mauvais compte Google. Reconnecte-toi avec ${lie.email}.`;

export const MESSAGE_SESSION_EXPIREE = 'Session Google expirée — toucher pour reconnecter';

// Faut-il laisser un appui déclencher le renouvellement ? Un appui qui a lui-même besoin du geste
// (partager, copier, télécharger, lancer un son…) porte l'attribut data-geste et passe son tour.
export interface ContexteAppui {
  etat: EtatGoogle;
  expirationMs: number | null;
  maintenantMs: number;
  compteLie: boolean;
  clientPret: boolean;
  methode: 'fenetre' | 'redirection';
  enLigne: boolean;
  activiteEnCours: boolean; // examen blanc, trait d'Apple Pencil, dessin…
  echecRecent: boolean; // après un échec ou une fenêtre fermée : on attend l'appui sur le bandeau
  boutonGeste: boolean;
}
export function renouvellerAuAppui(c: ContexteAppui): boolean {
  if (!c.compteLie || !c.clientPret || c.methode !== 'fenetre') return false;
  if (!c.enLigne || c.activiteEnCours || c.echecRecent || c.boutonGeste) return false;
  if (c.etat === 'mauvais-compte') return false;
  return doitRenouveler(c.expirationMs, c.maintenantMs);
}

// Lien de dossier collé dans les réglages → identifiant du dossier (ou null).
export function idDossierDepuisLien(texte: string): string | null {
  const t = texte.trim();
  if (!t) return null;
  const valide = (s: string | undefined): string | null => (s && /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : null);
  if (/^[A-Za-z0-9_-]{10,}$/.test(t)) return t; // l'identifiant seul
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.hostname !== 'drive.google.com' && url.hostname !== 'docs.google.com') return null;
  const dansChemin = /\/folders\/([A-Za-z0-9_-]+)/.exec(url.pathname)?.[1];
  return valide(dansChemin) ?? valide(url.searchParams.get('id') ?? undefined);
}

export type ClasseErreur = 'session' | 'passagere' | 'definitive';
// 401 : session expirée (opération mise en file) ; 403 « rate limit », 429, 5xx, réseau : on réessaie ; le reste : définitive.
// Une API pas activée dans le projet Google répond aussi 403, avec le mot « usageLimits » : ce n'est pas une limite, réessayer n'y changerait rien.
export function classerErreur(statut: number, raison = ''): ClasseErreur {
  if (statut === 401) return 'session';
  if (refusDe(statut, raison)) return 'definitive';
  if (statut === 0 || statut === 429 || statut >= 500) return 'passagere';
  if (statut === 403 && /rate|quota|limit/i.test(raison)) return 'passagere';
  return 'definitive';
}
// Les refus que je peux régler moi-même : API pas activée, ou case pas cochée dans la fenêtre d'autorisation.
export type Refus = 'api' | 'autorisation';
export const refusDe = (statut: number, raison: string): Refus | null =>
  statut !== 403 ? null : /accessNotConfigured|SERVICE_DISABLED/.test(raison) ? 'api' : /insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(raison) ? 'autorisation' : null;
export const attenteAvantEssai = (essai: number): number => 1000 * 2 ** essai; // 1 s, 2 s, 4 s…

// Retour de la connexion par redirection (secours) : le jeton revient dans l'ancre, avec le paramètre state.
export type RetourRedirection =
  | { type: 'aucun' }
  | { type: 'jeton'; jeton: string; dureeS: number }
  | { type: 'refus'; raison: string };
export function lireRetourRedirection(ancre: string, stateAttendu: string | null): RetourRedirection {
  if (!/access_token=|error=/.test(ancre)) return { type: 'aucun' };
  const p = new URLSearchParams(ancre.replace(/^#\/?/, ''));
  if (!stateAttendu || p.get('state') !== stateAttendu) return { type: 'refus', raison: 'réponse inattendue (state différent)' };
  const erreur = p.get('error');
  if (erreur) return { type: 'refus', raison: erreur };
  const jeton = p.get('access_token');
  if (!jeton) return { type: 'refus', raison: 'jeton absent' };
  return { type: 'jeton', jeton, dureeS: Number(p.get('expires_in')) || 3600 };
}

// Fichiers du Drive suivi ------------------------------------------------------------------------------
export interface FichierDrive {
  id: string;
  nom: string;
  chemin: string; // dossiers parents, depuis le dossier suivi
  mime: string;
  modifie: string;
  taille: number | null;
  racine: string; // identifiant du dossier suivi
  md5: string | null; // empreinte md5Checksum (absente pour un Google Docs)
  canCopy: boolean | null; // copie autorisée par le propriétaire (archive des cours)
}
export const MIME_DOSSIER = 'application/vnd.google-apps.folder';
export const MIME_RACCOURCI = 'application/vnd.google-apps.shortcut';
// Le semestre 1 est terminé : rien du S1 n'est lu (section 6.1).
export const estDossierS1 = (nom: string): boolean => /^\s*(s1|semestre 1)\s*$/i.test(nom);
