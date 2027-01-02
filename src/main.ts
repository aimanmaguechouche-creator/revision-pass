import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/patrick-hand/latin-400.css';
import './styles.css';
import './ecrans.css';
import './accueil.css';
import { analyserAncre } from './domain/routes';
import { IDS_RUBRIQUES } from './domain/reglages';
import { installerCapture } from './services/journal';
import { demarrerListe } from './services/fichiers';
import { demarrerDonnees } from './services/donnees';
import { demarrerCours } from './services/cours';
import { demarrerFlashcards } from './services/flashcards';
import { demarrerQcm } from './services/qcm';
import { consigner } from './services/journal';
import { installerRenouvellement, traiterRetourRedirection } from './services/google';
import { demarrerMiseAJour } from './services/miseAJour';
import { cleLocale } from './services/espace';
import { creerCoque } from './ui/coque';
import { vider } from './ui/dom';
import { ecranAccueil } from './ui/accueil';
import { ecranAgenda } from './ui/agendaSemaine';
import { surveillerPause } from './ui/pause';
import { aLOuverture, surveillerAbsence } from './ui/reouverture';
import { ecranOnglet } from './ui/ecrans';
import { ecranLectures } from './ui/qcm';
import { ecranQcm } from './ui/ongletQcm';
import { ecranSeanceQcm } from './ui/seanceQcm';
import { ecranFlashcards } from './ui/flashcards';
import { ecranCours } from './ui/ongletCours';
import { ecranImporter } from './ui/importer';
import { ecranPlanning } from './ui/planning';
import { ecranReglages } from './ui/reglages';
import { ecranSeance } from './ui/seance';
import { annoncerArrivees } from './ui/versionCours';

installerCapture();
// Retour de la connexion par redirection : lire le jeton et nettoyer l'adresse AVANT de démarrer la navigation.
const retourGoogle = traiterRetourRedirection();

// Réouverture de l'app, ou retour de la connexion Google par redirection : l'adresse arrive sans page (rien après le « # »).
// Le site reprend alors la dernière page ouverte au lieu de revenir à l'Accueil.
const CLE_PAGE = cleLocale('pass.page');
const PAGE_VALIDE = /^#\/[a-z0-9/-]+$/i;
// Absent depuis 10 minutes ou plus : l'accueil, que l'iPad ait fermé l'app ou non (ui/reouverture.ts).
if (!retourGoogle && aLOuverture()) history.replaceState(null, '', `${location.pathname}${location.search}#/accueil`);
if (!location.hash || location.hash === '#' || location.hash === '#/') {
  let derniere: string | null = null;
  try { derniere = localStorage.getItem(CLE_PAGE); } catch { /* stockage indisponible : Accueil */ }
  if (derniere && PAGE_VALIDE.test(derniere)) history.replaceState(null, '', location.pathname + location.search + derniere);
}

const coque = creerCoque();
document.getElementById('app')!.append(coque.racine);
let nettoyer: (() => void) | null = null;

function afficher(): void {
  const route = analyserAncre(location.hash, IDS_RUBRIQUES);
  nettoyer?.();
  nettoyer = null;
  vider(coque.centre);
  if (route.page === 'reglages') {
    const { element, nettoyer: arret } = ecranReglages(route.rubrique, route.onglet);
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'cours') {
    const { element, nettoyer: arret } = ecranCours(route.cours);
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'flashcards') {
    const { element, nettoyer: arret } = route.seance ? ecranSeance(route.seance) : ecranFlashcards(route.filtre, route.gerer);
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'accueil') {
    const { element, nettoyer: arret } = ecranAccueil();
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'agenda') {
    const { element, nettoyer: arret } = ecranAgenda();
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'planning') {
    const { element, nettoyer: arret } = route.seance ? ecranSeance(route.seance) : route.vue === 'importer' ? ecranImporter() : ecranPlanning(route.vue);
    nettoyer = arret;
    coque.centre.append(element);
  } else if (route.page === 'qcm') {
    const { element, nettoyer: arret } = route.qcm?.vue === 'seance' ? ecranSeanceQcm(route.qcm.id, route.qcm.n) : route.qcm ? ecranLectures(route.filtre) : ecranQcm(route.filtre);
    nettoyer = arret;
    coque.centre.append(element);
  } else {
    coque.centre.append(ecranOnglet(route.page));
  }
  coque.marquerActif(route.page);
  if (PAGE_VALIDE.test(location.hash)) { try { localStorage.setItem(CLE_PAGE, location.hash); } catch { /* sans importance */ } }
}

demarrerListe();
installerRenouvellement();
annoncerArrivees();
window.addEventListener('hashchange', afficher);
afficher();
surveillerAbsence();
surveillerPause();
void demarrerMiseAJour();
// Les annales démarrent à part : la sauvegarde ne les attend jamais.
// Données du navigateur et sauvegarde : jamais bloquant pour l'affichage ; tout échec est consigné, jamais un écran blanc.
demarrerDonnees(async () => { await demarrerCours(); await demarrerFlashcards(); void demarrerQcm().catch((e) => consigner('démarrage des annales', e)); }).catch((e) => consigner('démarrage des données', e));
