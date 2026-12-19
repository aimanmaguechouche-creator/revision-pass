import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import './styles.css';
import { analyserAncre } from './domain/routes';
import { IDS_RUBRIQUES } from './domain/reglages';
import { installerCapture } from './services/journal';
import { demarrerListe } from './services/fichiers';
import { demarrerDonnees } from './services/donnees';
import { consigner } from './services/journal';
import { installerRenouvellement, traiterRetourRedirection } from './services/google';
import { demarrerMiseAJour } from './services/miseAJour';
import { creerCoque } from './ui/coque';
import { vider } from './ui/dom';
import { ecranOnglet } from './ui/ecrans';
import { ecranReglages } from './ui/reglages';

installerCapture();
// Retour de la connexion par redirection : lire le jeton et nettoyer l'adresse AVANT de démarrer la navigation.
traiterRetourRedirection();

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
  } else {
    coque.centre.append(ecranOnglet(route.page));
  }
  coque.marquerActif(route.page);
}

demarrerListe();
installerRenouvellement();
window.addEventListener('hashchange', afficher);
afficher();
void demarrerMiseAJour();
// Données du navigateur et sauvegarde : jamais bloquant pour l'affichage ; tout échec est consigné, jamais un écran blanc.
demarrerDonnees().catch((e) => consigner('démarrage des données', e));
