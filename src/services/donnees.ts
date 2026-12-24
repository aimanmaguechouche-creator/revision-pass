// Branchement des données du navigateur et de la sauvegarde sur le reste du site : base locale, verrou « un seul onglet »,
// moteur de sauvegarde, copie des réglages Google dans la base, déclencheurs (ouverture, premier plan, arrière-plan, réseau).
import { BUILD, EST_TEST } from './version';
import { BaseLocale, ErreurBase, type Op } from './base';
import { ClientDrive } from './driveSauvegarde';
import { cleLocale, EDITION, ESPACE } from './espace';
import { depsDrive, lireEtatGoogle, mettreEnFile, jetonActuel, rechargerReglagesGoogle, signalerSessionExpiree, surChangementGoogle, getReglagesGoogle } from './google';
import { actualiserListe } from './fichiers';
import { consigner } from './journal';
import { MagasinReglages } from './reglages';
import { Sauvegarde } from './sauvegarde';
import { MESSAGE_DEJA_OUVERT, prendreVerrou } from './verrou';

export const base = new BaseLocale(ESPACE.nomBase);
// Après une restauration ou des données relues depuis le Drive : chaque partie du site relit la base.
const ecouteursRestauration = new Set<() => void>();
export const surRestauration = (f: () => void): (() => void) => { ecouteursRestauration.add(f); return () => ecouteursRestauration.delete(f); };
// Lecture coupée par l'iPad au démarrage : refaite un peu plus tard, sinon l'écran resterait vide jusqu'au prochain retour dans l'app.
export const relireBientot = (e: unknown, f: () => void): void => { if (e instanceof ErreurBase && e.code === 'interrompue') setTimeout(f, 15_000); };
export const sauvegarde = new Sauvegarde({
  base,
  drive: new ClientDrive(depsDrive(), EDITION),
  espace: ESPACE,
  horloge: () => Date.now(),
  enLigne: () => navigator.onLine,
  jetonUtilisable: () => jetonActuel() !== null,
  etatGoogle: () => lireEtatGoogle().etat,
  compte: () => lireEtatGoogle().compte,
  sessionExpiree: signalerSessionExpiree,
  mettreEnFile,
  build: BUILD,
  dateBuild: __PASS_DATE__,
  journal: consigner,
  apresRestauration: () => { void appliquerReglagesSauvegardes(); ecouteursRestauration.forEach((f) => f()); },
});

// Etat « base » à montrer à l'interface : mise à jour demandée par une version plus récente, ou en attente.
export const etatBase = { nouvelleVersion: false, bloquee: false, lectureSeule: '' };
const ecouteursBase = new Set<() => void>();
export const surChangementBase = (f: () => void): (() => void) => { ecouteursBase.add(f); return () => ecouteursBase.delete(f); };
const notifierBase = (): void => ecouteursBase.forEach((f) => f());

// Une action de l'utilisateur : écrite en un bloc dans la base, puis envoyée sur Drive dès que possible (regroupée).
export async function enregistrer(ops: Op[], opts: { seulementTraits?: boolean } = {}): Promise<void> {
  await base.ecrire(ops);
  sauvegarde.apresModification(opts);
  if (document.visibilityState === 'hidden') void sauvegarde.envoyerSiEnAttente().catch((e) => consigner('sauvegarde (envoi)', e)); // écrite juste après avoir quitté l'app
}

// Résolue quand la base de l'iPad est ouverte et que l'on sait si ce site peut y écrire : c'est rapide et ne dépend JAMAIS de Google.
let signalerLocal: () => void = () => undefined;
const localPret = new Promise<void>((ok) => { signalerLocal = ok; });
export const reglagesBase = new MagasinReglages({
  pret: localPret,
  lire: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
  ecrire: (id, valeur) => enregistrer([{ store: 'reglages', put: { id, valeur } }]),
});

// ---- réglages Google : copie dans la base (partie sauvegardée) ----------------------------------------------------
// Le stockage local reste la vue de travail instantanée ; la base garde la copie qui part dans la sauvegarde. Le compte lié
// est propre à l'appareil et n'est jamais sauvegardé.
interface ReglagesSauvegardes { clientId: string; methode: 'fenetre' | 'redirection'; dossiers: { id: string; nom: string | null }[] }
const extraire = (): ReglagesSauvegardes => { const r = getReglagesGoogle(); return { clientId: r.clientId, methode: r.methode, dossiers: r.dossiers.map((d) => ({ id: d.id, nom: d.nom })) }; };
let dernierMiroir = '';
export async function recopierReglagesDansLaBase(): Promise<void> {
  const r = extraire();
  const texte = JSON.stringify(r);
  if (texte === dernierMiroir || base.lectureSeule) return;
  dernierMiroir = texte;
  try {
    // Identique à ce que la base contient déjà (cas normal à chaque ouverture) : rien n'est écrit. Sinon chaque ouverture créait une
    // fausse modification en attente, et un faux conflit si un autre appareil avait avancé entre-temps.
    await reglagesBase.changer<ReglagesSauvegardes | undefined>('google', (v) => v as ReglagesSauvegardes | undefined, () => r, () => undefined);
  } catch (e) {
    dernierMiroir = '';
    consigner('réglages', e);
  }
}
// Après une restauration : les réglages sauvegardés repassent dans le stockage local (le compte lié est conservé).
export async function appliquerReglagesSauvegardes(): Promise<void> {
  try {
    const l = (await base.lire('reglages', 'google')) as { valeur?: ReglagesSauvegardes } | undefined;
    const v = l?.valeur;
    if (!v || typeof v.clientId !== 'string' || !Array.isArray(v.dossiers)) return;
    const cle = cleLocale('pass.google');
    const actuel = JSON.parse(localStorage.getItem(cle) ?? '{}') as Record<string, unknown>;
    localStorage.setItem(cle, JSON.stringify({ ...actuel, clientId: v.clientId, methode: v.methode, dossiers: v.dossiers }));
    dernierMiroir = JSON.stringify(v);
    rechargerReglagesGoogle();
    void actualiserListe();
  } catch (e) {
    consigner('réglages', e);
  }
}
async function reglagesAuDemarrage(): Promise<void> {
  const l = (await base.lire('reglages', 'google')) as { valeur?: ReglagesSauvegardes } | undefined;
  const r = getReglagesGoogle();
  if (!r.clientId && !r.dossiers.length && l?.valeur) await appliquerReglagesSauvegardes(); // stockage local vide, base non vide
  else await recopierReglagesDansLaBase();
}

// ---- démarrage ---------------------------------------------------------------------------------------------------
// `lireLocal` relit les réglages, les cours et les cartes depuis la base : appelé AVANT les échanges avec Google, qui peuvent durer
// (sinon l'écran montre des réglages par défaut pendant tout ce temps).
export async function demarrerDonnees(lireLocal: () => Promise<void>): Promise<void> {
  const local = async (): Promise<void> => { signalerLocal(); await lireLocal().catch((e) => consigner('lecture des données', e)); };
  const ecrivain = await prendreVerrou(ESPACE.nomVerrou);
  if (!ecrivain) {
    base.lectureSeule = MESSAGE_DEJA_OUVERT;
    etatBase.lectureSeule = MESSAGE_DEJA_OUVERT;
    sauvegarde.phase = 'lecture-seule';
    notifierBase();
    // Le second onglet retente quand il revient au premier plan (l'autre a pu être fermé).
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && etatBase.lectureSeule) location.reload(); });
    return local();
  }
  base.surEvenement((e) => {
    if (e === 'versionchange') etatBase.nouvelleVersion = true; // une version plus récente veut ouvrir la base : on la ferme
    if (e === 'bloquee') etatBase.bloquee = true;
    notifierBase();
  });
  // Chaque déclencheur rattrape ses erreurs (journal), jamais une « promesse refusée » non rattrapée.
  const reprendre = (): void => void sauvegarde.reprendre().catch((e) => consigner('sauvegarde (reprise)', e));
  const envoyer = (): void => void sauvegarde.envoyerSiEnAttente().catch((e) => consigner('sauvegarde (envoi)', e));
  surChangementGoogle(() => { void recopierReglagesDansLaBase(); if (lireEtatGoogle().etat === 'connecte' || lireEtatGoogle().etat === 'mauvais-compte') reprendre(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') envoyer(); // au passage en arrière-plan, tout part sans attendre
    else reprendre();
  });
  window.addEventListener('online', reprendre);
  window.addEventListener('pagehide', envoyer);
  await sauvegarde.demarrer(local);
  if (!base.lectureSeule) {
    const regler = (): Promise<void> => reglagesAuDemarrage().catch((e) => { consigner('réglages', e); relireBientot(e, () => void regler()); });
    await regler();
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => undefined); // réduit le risque d'effacement par Safari
  }
}

// ---- version de test : effacer ses données locales seulement ----------------------------------------------------
export async function effacerDonneesLocalesDeCetteVersion(): Promise<void> {
  if (!EST_TEST) throw new Error('Ce bouton n\'existe que dans la version de test.');
  base.fermer();
  await new Promise<void>((ok) => {
    const r = indexedDB.deleteDatabase(ESPACE.nomBase);
    r.onsuccess = r.onerror = r.onblocked = () => ok();
  });
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k?.startsWith(ESPACE.prefixe)) localStorage.removeItem(k); // clés préfixées « preview. » seulement : jamais celles de la version stable
  }
  location.reload();
}
