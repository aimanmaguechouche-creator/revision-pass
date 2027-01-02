// Connexion Google (section 2.4) : jeton en mémoire, compte lié, renouvellement au geste, garde-fou multi-comptes,
// file d'attente des lectures refusées par une session expirée.
import {
  jetonStockeValable, jetonUtilisable, lireRetourRedirection, memeCompte, messageMauvaisCompte, renouvellerAuAppui, SCOPE,
  type CompteGoogle, type EtatGoogle,
} from '../domain/google';
import { dormirVraiment, ErreurGoogle, lireCompte, type DepsDrive } from './drive';
import { consigner } from './journal';
import { ecrireReglagesGoogle, lireReglagesGoogle, type ReglagesGoogle } from './stockageGoogle';
import { cleLocale } from './espace';
import { effacerJeton, enregistrerJeton, lireJeton } from './stockageJeton';

interface ReponseJeton { access_token?: string; expires_in?: number | string; error?: string }
interface ClientJeton {
  requestAccessToken: (o?: { prompt?: string; hint?: string }) => void;
}
interface GoogleGlobal {
  accounts: { oauth2: { initTokenClient: (c: Record<string, unknown>) => ClientJeton } };
}

let reglages: ReglagesGoogle = lireReglagesGoogle();
let jeton: string | null = null;
let expiration: number | null = null; // en mémoire : vérifié de façon synchrone au moment de l'appui
let etat: EtatGoogle = 'deconnecte';
let message = '';
let client: ClientJeton | null = null;
let clientPour = '';
let echecRecent = false;
let enCours = false;
let choixVolontaire = false; // « Changer de compte » : le compte choisi remplacera le compte lié
let essaiAutreCompte = false; // test volontaire : un autre compte doit être refusé
const activites = new Set<string>();
const ecouteurs = new Set<() => void>();
const file = new Map<string, () => Promise<void>>();
export const maintenant = (): number => Date.now();

// Réouverture de l'app : un jeton encore valable, du même compte et du même identifiant client, est repris (pas de nouvelle fenêtre).
// Un jeton expiré, d'un autre compte ou d'un autre identifiant client est effacé aussitôt.
let minuteurEffacement: ReturnType<typeof setTimeout> | null = null;
function programmerEffacement(expirationMs: number): void {
  if (minuteurEffacement) clearTimeout(minuteurEffacement);
  minuteurEffacement = setTimeout(effacerJeton, Math.max(0, Math.min(expirationMs - Date.now(), 2 ** 31 - 1)));
}
{
  const stocke = lireJeton();
  if (stocke && jetonStockeValable(stocke, reglages.compte, reglages.clientId, Date.now())) {
    jeton = stocke.jeton;
    expiration = stocke.expiration;
    etat = 'connecte';
    programmerEffacement(stocke.expiration);
  } else if (stocke) effacerJeton();
}

const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementGoogle = (f: () => void): (() => void) => {
  ecouteurs.add(f);
  return () => ecouteurs.delete(f);
};
export const lireEtatGoogle = () => ({ etat, message, compte: reglages.compte, clientId: reglages.clientId, methode: reglages.methode, enCours, enFile: file.size });
export const getReglagesGoogle = (): ReglagesGoogle => reglages;
// Après une restauration : relire les réglages enregistrés (le compte lié et le jeton en mémoire restent ceux de l'appareil).
export function rechargerReglagesGoogle(): void {
  const lu = lireReglagesGoogle();
  reglages = { ...lu, compte: reglages.compte ?? lu.compte };
  if (reglages.clientId !== clientPour) preparerClient();
  notifier();
}
export function modifierReglagesGoogle(f: (r: ReglagesGoogle) => void): boolean {
  const avant = reglages.clientId;
  f(reglages);
  if (reglages.clientId !== avant) effacerJeton(); // un jeton n'est valable que pour l'identifiant client qui l'a obtenu
  const garde = ecrireReglagesGoogle(reglages);
  if (reglages.clientId !== clientPour) preparerClient();
  notifier();
  return garde;
}

// Activités pendant lesquelles on ne renouvelle jamais (examen blanc, trait d'Apple Pencil).
export function bloquerRenouvellement(raison: string): () => void {
  activites.add(raison);
  return () => void activites.delete(raison);
}

export const jetonActuel = (): string | null => (jetonUtilisable(etat, expiration, maintenant()) ? jeton : null);
export const depsDrive = (): DepsDrive => ({ jeton: jetonActuel, fetch: (...a) => fetch(...a), dormir: dormirVraiment });

function fixer(e: EtatGoogle, m = ''): void {
  etat = e;
  message = m;
  notifier();
}

// ---- script Google Identity Services : chargé en arrière-plan, jamais bloquant ------------------------------
let chargement: Promise<void> | null = null;
export function chargerGis(): void {
  const g = (window as unknown as { google?: GoogleGlobal }).google;
  if (g?.accounts?.oauth2) return preparerClient();
  if (chargement || !navigator.onLine) return;
  chargement = new Promise<void>((ok) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => ok();
    document.head.append(s);
  }).then(() => {
    chargement = null; // permet un nouvel essai au retour du réseau
    preparerClient();
  });
}
function preparerClient(): void {
  const g = (window as unknown as { google?: GoogleGlobal }).google;
  if (!g?.accounts?.oauth2 || !reglages.clientId) {
    client = null;
    return;
  }
  clientPour = reglages.clientId;
  client = g.accounts.oauth2.initTokenClient({
    client_id: reglages.clientId,
    scope: SCOPE,
    callback: (r: ReponseJeton) => void recevoirJeton(r),
    error_callback: () => {
      // fenêtre fermée ou bloquée : pas de nouvel essai à chaque appui, le bandeau prend le relais
      enCours = false;
      echecRecent = true;
      choixVolontaire = false;
      essaiAutreCompte = false;
      if (etat !== 'mauvais-compte') fixer(reglages.compte ? 'expiree' : 'deconnecte', reglages.compte ? '' : 'La fenêtre de connexion Google a été fermée ou bloquée. Réessaie.');
    },
  });
  notifier();
}

// ---- demande d'un jeton : à appeler directement dans le geste, sans aucune attente avant ---------------------
export function demanderJeton(opts: { choisirCompte?: boolean } = {}): boolean {
  if (!reglages.clientId) return false;
  if (reglages.methode === 'redirection') {
    redirigerVersGoogle(opts.choisirCompte ?? false);
    return true;
  }
  if (!client) {
    chargerGis();
    fixer(etat, 'Le service de connexion Google n\'est pas encore chargé. Vérifie ta connexion Internet et réessaie dans un instant.');
    return false;
  }
  enCours = true;
  echecRecent = false;
  if (opts.choisirCompte || !reglages.compte) client.requestAccessToken({ prompt: opts.choisirCompte ? 'select_account' : '' });
  else client.requestAccessToken({ prompt: '', hint: reglages.compte.email }); // sans écran de choix ni de consentement
  notifier();
  return true;
}

export function connecter(): boolean {
  choixVolontaire = false;
  essaiAutreCompte = false;
  return demanderJeton({ choisirCompte: !reglages.compte });
}
export function changerDeCompte(): boolean {
  choixVolontaire = true;
  return demanderJeton({ choisirCompte: true });
}
export function essayerUnAutreCompte(): boolean {
  essaiAutreCompte = true;
  return demanderJeton({ choisirCompte: true });
}
export const reconnecter = (): boolean => demanderJeton();

async function recevoirJeton(r: ReponseJeton): Promise<void> {
  enCours = false;
  if (!r.access_token) {
    echecRecent = true;
    choixVolontaire = false;
    essaiAutreCompte = false;
    fixer(reglages.compte ? 'expiree' : 'deconnecte', reglages.compte ? '' : 'La connexion Google n\'a pas abouti.');
    return;
  }
  await adopterJeton(r.access_token, Number(r.expires_in) || 3600);
}

// Garde-fou : après chaque nouveau jeton, l'identité du compte est revérifiée AVANT toute lecture ou écriture.
export async function adopterJeton(nouveau: string, dureeS: number): Promise<void> {
  const volontaire = choixVolontaire;
  const test = essaiAutreCompte;
  choixVolontaire = false;
  essaiAutreCompte = false;
  // Le jeton n'est PAS utilisable tant que l'identité n'est pas vérifiée : il ne sert qu'à lire le compte.
  jeton = null;
  expiration = null;
  let courant: CompteGoogle;
  try {
    courant = await lireCompte({ jeton: () => nouveau, fetch: (...a) => fetch(...a), dormir: dormirVraiment });
  } catch (e) {
    consigner('connexion Google', e);
    fixer(reglages.compte ? 'expiree' : 'deconnecte', 'Impossible de vérifier ton compte Google pour l\'instant. Réessaie dans un instant.');
    return;
  }
  const lie = reglages.compte;
  const accepter = (): void => {
    const fin = maintenant() + dureeS * 1000;
    jeton = nouveau;
    expiration = fin;
    enregistrerJeton({ jeton: nouveau, expiration: fin, permissionId: courant.permissionId, clientId: reglages.clientId });
    programmerEffacement(fin);
  };
  if (!lie || (volontaire && !test)) {
    accepter();
    reglages.compte = courant;
    ecrireReglagesGoogle(reglages);
    echecRecent = false;
    fixer('connecte');
    void reprendreFile();
    return;
  }
  if (!memeCompte(lie, courant)) {
    // aucune lecture ni écriture : jamais de sauvegarde vide ni de J dans le mauvais compte
    expiration = null;
    effacerJeton();
    echecRecent = true;
    fixer('mauvais-compte', messageMauvaisCompte(lie));
    return;
  }
  accepter();
  if (courant.email !== lie.email) {
    reglages.compte = courant; // même compte, adresse changée chez Google
    ecrireReglagesGoogle(reglages);
  }
  echecRecent = false;
  fixer('connecte');
  void reprendreFile();
}

// ---- file d'attente : rien n'est perdu quand la session expire ---------------------------------------------
export function mettreEnFile(cle: string, tache: () => Promise<void>): void {
  file.set(cle, tache);
  notifier();
}
export function signalerSessionExpiree(): void {
  jeton = null;
  expiration = null;
  effacerJeton();
  if (etat !== 'mauvais-compte') fixer(reglages.compte ? 'expiree' : 'deconnecte');
}
async function reprendreFile(): Promise<void> {
  const taches = [...file.entries()];
  file.clear();
  notifier();
  // Chaque tâche à part : une tâche en échec ne fait jamais perdre les suivantes, et son erreur va au journal
  // (jamais une « promesse refusée » non rattrapée).
  for (const [cle, t] of taches) {
    try {
      await t();
    } catch (e) {
      consigner(`file d'attente Google (${cle})`, e);
    }
  }
}
export const tailleFile = (): number => file.size;

// ---- renouvellement : au prochain appui qui convient, une fois par heure au plus ------------------------------
export function installerRenouvellement(): void {
  document.addEventListener('click', (ev) => {
    const cible = ev.target instanceof Element ? ev.target : null;
    const contexte = {
      etat,
      expirationMs: expiration,
      maintenantMs: maintenant(),
      compteLie: reglages.compte !== null,
      clientPret: client !== null,
      methode: reglages.methode,
      enLigne: navigator.onLine,
      activiteEnCours: activites.size > 0,
      echecRecent,
      boutonGeste: !!cible?.closest('[data-geste]'),
    };
    if (enCours) return;
    if (renouvellerAuAppui(contexte)) demanderJeton(); // synchrone : aucun await avant
  }, true);
  window.addEventListener('online', chargerGis);
  // Chargé en arrière-plan, une fois la page entièrement ouverte : le script de Google ne retarde jamais le démarrage du site.
  const lancer = (): void => void setTimeout(chargerGis, 0);
  if (document.readyState === 'complete') lancer();
  else window.addEventListener('load', lancer, { once: true });
}

// ---- connexion par redirection (secours, section 2.4) ------------------------------------------------------
const CLE_STATE = cleLocale('pass.google.state');
const CLE_RETOUR = cleLocale('pass.google.retour');
function redirigerVersGoogle(choisir: boolean): void {
  const state = crypto.getRandomValues(new Uint32Array(4)).join('-');
  localStorage.setItem(CLE_STATE, state);
  localStorage.setItem(CLE_RETOUR, choisir ? 'choix' : 'normal');
  const p = new URLSearchParams({
    client_id: reglages.clientId,
    redirect_uri: location.origin + location.pathname,
    response_type: 'token',
    scope: SCOPE,
    state,
    include_granted_scopes: 'true',
  });
  if (choisir || !reglages.compte) p.set('prompt', 'select_account');
  else p.set('login_hint', reglages.compte.email);
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
}

// À appeler avant de démarrer la navigation du site : lit le jeton dans l'ancre, vérifie state, nettoie l'adresse.
// Vrai : j'arrive bien de la connexion Google (la page où j'étais est alors gardée, étape 15).
export function traiterRetourRedirection(): boolean {
  const attendu = localStorage.getItem(CLE_STATE);
  const r = lireRetourRedirection(location.hash, attendu);
  if (r.type === 'aucun') return false;
  history.replaceState(null, '', location.pathname + location.search);
  localStorage.removeItem(CLE_STATE);
  const mode = localStorage.getItem(CLE_RETOUR);
  localStorage.removeItem(CLE_RETOUR);
  if (r.type === 'refus') {
    consigner('connexion Google', new Error(`retour refusé : ${r.raison}`));
    fixer(reglages.compte ? 'expiree' : 'deconnecte', 'La connexion Google n\'a pas abouti. Réessaie.');
    return true;
  }
  choixVolontaire = mode === 'choix';
  void adopterJeton(r.jeton, r.dureeS);
  return true;
}

export { ErreurGoogle };
