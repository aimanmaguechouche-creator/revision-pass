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
    if (registration?.waiting && navigator.serviceWorker.controller) signalerDisponible();
  } catch (e) {
    consigner('mise à jour', e); // réseau coupé en route : sans gravité, on réessaiera au prochain retour
  }
}

export async function demarrerMiseAJour(): Promise<void> {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    try {
      registration = await navigator.serviceWorker.register('./sw.js');
      const surWaiting = (): void => {
        if (registration?.waiting && navigator.serviceWorker.controller) signalerDisponible();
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

// Appui sur le bandeau. Renvoie un message à afficher si la mise à jour n'a pas pu se faire.
export async function appliquerMiseAJour(): Promise<string | null> {
  if (miseAJourBloquee()) return 'Termine d\'abord l\'activité en cours (examen, dessin ou séance), puis recommence.';
  try {
    await registration?.update();
    const attente = async (): Promise<ServiceWorker | null> => {
      for (let i = 0; i < 40 && !registration?.waiting; i++) await new Promise((r) => setTimeout(r, 250));
      return registration?.waiting ?? null;
    };
    const worker = registration ? await attente() : null;
    if (!worker) {
      if (registration) return 'La nouvelle version n\'est pas encore prête. Réessaie dans un instant.';
      location.reload();
      return null;
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage('ACTIVER');
    return null;
  } catch (e) {
    consigner('mise à jour', e);
    return 'La mise à jour a échoué. Vérifie le Wi-Fi et réessaie.';
  }
}
