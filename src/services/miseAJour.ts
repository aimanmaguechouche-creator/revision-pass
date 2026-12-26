// Mise à jour du site installé (section 2.4) : vérification au lancement et au retour au premier plan,
// bandeau « Nouvelle version disponible », jamais de rechargement tout seul ni pendant une activité en cours.
import { BUILD } from './version';
import { consigner } from './journal';

export function versionDifferente(installee: string, publiee: unknown): boolean {
  return typeof publiee === 'string' && publiee.length > 0 && publiee !== installee;
}

// Activités qui ne doivent jamais être interrompues (examen, dessin, séance en cours) : chacune s'enregistre ici.
const activites = new Set<string>();
export function bloquerMiseAJour(raison: string): () => void {
  activites.add(raison);
  notifier();
  return () => {
    activites.delete(raison);
    notifier();
  };
}
export const miseAJourBloquee = (): boolean => activites.size > 0;

let disponible = false;
let registration: ServiceWorkerRegistration | null = null;
let dejaInstallee = false; // un service worker gardait déjà cette page à son ouverture
// À la toute première ouverture, le service worker passe lui aussi un instant par « en attente » : ce n'est pas une nouvelle version. Une
// vraie mise à jour publiée pendant cette première session est vue quand même, par `version.json`.
export const nouvelleVersionEnAttente = (r: Pick<ServiceWorkerRegistration, 'waiting'> | null, dejaInstallee: boolean, controlee: boolean): boolean => !!r?.waiting && dejaInstallee && controlee;
const enAttente = (): boolean => nouvelleVersionEnAttente(registration, dejaInstallee, !!navigator.serviceWorker?.controller);
const ecouteurs = new Set<() => void>();
function notifier(): void {
  ecouteurs.forEach((f) => f());
}
export function surChangementMiseAJour(f: () => void): void {
  ecouteurs.add(f);
}
export const miseAJourDisponible = (): boolean => disponible;

function signalerDisponible(): void {
  if (disponible) return;
  disponible = true;
  notifier();
}

async function verifier(): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const reponse = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (reponse.ok) {
      const publiee = (await reponse.json()) as { build?: unknown };
      if (versionDifferente(BUILD, publiee.build)) signalerDisponible();
    }
    await registration?.update();
    if (enAttente()) signalerDisponible();
  } catch (e) {
    consigner('mise à jour', e); // réseau coupé en route : sans gravité, on réessaiera au prochain retour
  }
}

export async function demarrerMiseAJour(): Promise<void> {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    dejaInstallee = !!navigator.serviceWorker.controller;
    try {
      registration = await navigator.serviceWorker.register('./sw.js');
      const surWaiting = (): void => {
        if (enAttente()) signalerDisponible();
      };
      surWaiting();
      registration.addEventListener('updatefound', () => {
        registration?.installing?.addEventListener('statechange', surWaiting);
      });
    } catch (e) {
      consigner('service worker', e);
    }
  }
  void verifier();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void verifier();
  });
}

// Appui sur le bandeau. Renvoie un message à afficher si la mise à jour n'a pas pu se faire : jamais un appui sans effet.
// Safari peut faire attendre la vérification (registration.update) tant que la nouvelle version se télécharge encore :
// l'attente est donc limitée, et ce cas a son propre message, que `dire` remplace quand le téléchargement aboutit ou échoue.
const ENCORE_EN_TELECHARGEMENT = 'La nouvelle version se télécharge encore (quelques minutes en Wi-Fi). Laisse l\'app ouverte : je te dis ici quand elle est prête.';
const PRETE = 'La nouvelle version est prête : touche le bandeau pour mettre à jour.';
const PAS_TELECHARGEE = 'La nouvelle version n\'arrive pas à se télécharger. Ferme l\'app, puis rouvre-la.';
const PATIENCE_MS = 10 * 60_000;

let suivi: ReturnType<typeof setTimeout> | undefined;
// Regarde le téléchargement en cours jusqu'à ce que la version soit prête. Rien n'est activé ni rechargé ici.
function suivre(reg: ServiceWorkerRegistration, dire: (m: string) => void, pas: number, patience: number): void {
  let attendu = 0;
  let renonce = false;
  const voir = (): void => {
    if (reg.waiting) {
      signalerDisponible();
      return dire(PRETE);
    }
    attendu += pas;
    if (!renonce && (!reg.installing || attendu >= patience)) {
      renonce = true;
      dire(PAS_TELECHARGEE); // on regarde quand même encore : si elle finit par arriver, le message est remplacé
    }
    suivi = setTimeout(voir, pas);
  };
  suivi = setTimeout(voir, pas);
}

export async function appliquerMiseAJour(
  reg: ServiceWorkerRegistration | null = registration,
  o: { delaiVerification: number; essais: number; pas: number; patience?: number } = { delaiVerification: 8000, essais: 40, pas: 250 },
  dire: (m: string) => void = () => undefined,
): Promise<string | null> {
  if (miseAJourBloquee()) return 'Termine d\'abord l\'activité en cours (examen, dessin ou séance), puis recommence.';
  clearTimeout(suivi);
  try {
    if (!reg) {
      location.reload();
      return null;
    }
    let vue = !!reg.installing;
    if (!reg.waiting) {
      await Promise.race([reg.update().catch(() => undefined), new Promise((r) => setTimeout(r, o.delaiVerification))]);
      for (let i = 0; i < o.essais && !reg.waiting; i++) {
        vue ||= !!reg.installing;
        await new Promise((r) => setTimeout(r, o.pas));
      }
    }
    const worker = reg.waiting;
    if (!worker) {
      if (reg.installing) {
        suivre(reg, dire, o.pas, o.patience ?? PATIENCE_MS);
        return ENCORE_EN_TELECHARGEMENT;
      }
      return vue ? PAS_TELECHARGEE : 'La nouvelle version n\'est pas encore prête. Réessaie dans un instant.';
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage('ACTIVER');
    return null;
  } catch (e) {
    consigner('mise à jour', e);
    return 'La mise à jour a échoué. Vérifie le Wi-Fi et réessaie.';
  }
}
