// Page Réglages (section 13) : deux colonnes, rubriques à gauche, contenu à droite, recherche en haut à gauche.
import { blocAgenda } from './agenda';
import { chercherReglages, IDS_RUBRIQUES, REGLAGES, RUBRIQUES, type Reglage } from '../domain/reglages';
import { ONGLETS, type IdOnglet } from '../domain/routes';
import { lireJournal, surChangementJournal, texteDuJournal } from '../services/journal';
import { BUILD, MODE, texteVersion } from '../services/version';
import { h, vider } from './dom';
import { blocConnexion, blocDossiers } from './google';
import { blocSauvegardes, ligneReglage as ligneBloc } from './sauvegardes';
import { effacerDonneesLocalesDeCetteVersion } from '../services/donnees';
import { sauvegarde } from '../services/donnees';
import { EST_TEST } from '../services/version';
import { icone } from './icones';
import { blocCours } from './cours';
import { blocLectureDiagnostic } from './diagnosticCours';
import { blocGemini } from './gemini';
import { blocHoraires, blocIntervalles, blocPause, blocReglesJ, blocSimuler, blocVacances } from './reglagesRevision';
import { blocCorbeille, blocCorbeilleTableau, blocFonctionsFlashcards, blocReglagesFlashcards, remettreParDefaut } from './flashcards';

// Ce que montre la liste de gauche : l'ordre, le nom court, la couleur et l'icône de chaque rubrique. Les rubriques encore vides ne sont pas montrées (les anciennes
// adresses fonctionnent toujours). Le domaine garde ses noms longs : ils servent à la recherche.
const AFFICHAGE: { id: string; nom: string; couleur: string; icone: string }[] = [
  { id: 'planning', nom: 'Planning et horaires', couleur: '#8fdcff', icone: 'Calendar' },
  { id: 'flashcards', nom: 'Flashcards', couleur: '#ff9cc9', icone: 'Layers' },
  { id: 'cours', nom: 'Mes cours et le Drive', couleur: '#e9c06a', icone: 'BookOpen' },
  { id: 'compte', nom: 'Compte et Gemini', couleur: '#b7a6f7', icone: 'Brain' },
  { id: 'sauvegardes', nom: 'Sauvegardes', couleur: '#64b994', icone: 'CloudCheck' },
  { id: 'fonctions', nom: 'Fonctions', couleur: '#5fd6c4', icone: 'SlidersHorizontal' },
  { id: 'diagnostic', nom: 'Aide', couleur: '#ff9f8c', icone: 'GraduationCap' },
];
const nomAffiche = (id: string): string => AFFICHAGE.find((a) => a.id === id)?.nom ?? RUBRIQUES.find((x) => x.id === id)!.titre;

let requete = ''; // la recherche reste affichée quand on change de rubrique
let textePret = '';
let nettoyagesBlocs: (() => void)[] = [];

function contexteDuJournal(): Record<string, string> {
  return {
    Version: texteVersion(),
    Édition: `${MODE} (${BUILD})`,
    'Mode app': matchMedia('(display-mode: standalone)').matches ? 'écran d\'accueil' : 'onglet Safari',
    Fenêtre: `${innerWidth} × ${innerHeight}`,
    Réseau: navigator.onLine ? 'en ligne' : 'hors ligne',
    Navigateur: navigator.userAgent,
    Copié: new Date().toISOString(),
  };
}

// Le texte à copier est préparé à l'avance : Safari n'autorise la copie que directement dans le geste (section 2.4).
function preparerTexte(): void {
  textePret = texteDuJournal(contexteDuJournal());
}

function ligneReglage(g: Reglage, valeur: Node | string, action?: Node): HTMLElement {
  return h(
    'div',
    { class: 'reglage', 'data-reglage': g.id },
    h('div', { class: 'reglage-texte' },
      h('div', { class: 'reglage-nom' }, g.nom, g.gemini ? h('span', { class: 'mention' }, 'Gemini') : null),
      h('div', { class: 'reglage-explication' }, g.explication),
    ),
    h('div', { class: 'reglage-valeur' }, valeur, action),
  );
}

function blocDiagnostic(): HTMLElement[] {
  const par = (id: string) => REGLAGES.find((r) => r.id === id)!;
  const nb = lireJournal().length;
  const compteur = h('span', {}, nb === 0 ? 'Aucune erreur' : nb === 1 ? '1 erreur' : `${nb} erreurs`);
  const message = h('p', { class: 'message', role: 'status' });
  const secours = h('textarea', { class: 'secours', readonly: true, rows: '8', 'aria-label': 'Journal à copier à la main', hidden: true });

  const bouton = h('button', { class: 'bouton accent', type: 'button' }, 'Signaler un problème');
  bouton.addEventListener('click', () => {
    // Aucune attente avant l'appel : la copie doit partir directement dans le geste.
    const texte = textePret;
    const montrerSecours = (): void => {
      secours.value = texte;
      secours.hidden = false;
      secours.select();
      message.textContent = 'La copie automatique n\'a pas marché. Le journal est affiché ci-dessous : sélectionne-le, copie-le, puis donne-le à Claude Code.';
    };
    if (!navigator.clipboard?.writeText) return montrerSecours();
    navigator.clipboard.writeText(texte).then(
      () => {
        secours.hidden = true;
        message.textContent = 'Journal copié. Colle-le dans ta conversation avec Claude Code.';
      },
      montrerSecours,
    );
  });

  const entrees = lireJournal();
  const liste = entrees.length
    ? h('ul', { class: 'journal' }, ...[...entrees].reverse().slice(0, 30).map((e) =>
        h('li', {}, h('span', { class: 'journal-date' }, e.date.replace('T', ' ').slice(0, 19)), ' ', h('span', { class: 'journal-source' }, e.source), ' ', e.message)))
    : h('p', { class: 'vide' }, 'Aucune erreur enregistrée pour l\'instant.');

  const outilsTest: HTMLElement[] = [];
  if (EST_TEST) {
    const etat = h('p', { class: 'message', role: 'status' });
    const copier = h('button', { class: 'bouton', type: 'button' }, 'Copier mes vraies données');
    copier.addEventListener('click', async () => { etat.textContent = 'Copie en cours…'; await sauvegarde.copierDonneesStables(); etat.textContent = sauvegarde.message; });
    const effacer = h('button', { class: 'bouton', type: 'button', 'data-effacer-local': '' }, 'Effacer les données locales de cette version');
    // La confirmation est une ligne à part (sous le réglage), pas dans la colonne de droite : la phrase passe à la ligne et ne cache aucun bouton.
    const confirmer = h('button', { class: 'bouton effacer-danger', type: 'button' }, 'Effacer');
    const annuler = h('button', { class: 'bouton', type: 'button' }, 'Annuler');
    const confirmation = h('div', { class: 'confirmation', role: 'alertdialog', hidden: true, 'data-confirmation-effacer': '' },
      h('p', {}, 'Cela efface la base et les clés de la version de test sur cet appareil (jamais celles de la version stable). Tes sauvegardes sur le Drive ne sont pas touchées. Continuer ?'),
      h('div', { class: 'actions' }, confirmer, annuler));
    effacer.addEventListener('click', () => { confirmation.hidden = false; effacer.hidden = true; });
    annuler.addEventListener('click', () => { confirmation.hidden = true; effacer.hidden = false; });
    confirmer.addEventListener('click', () => { void effacerDonneesLocalesDeCetteVersion(); });
    outilsTest.push(ligneBloc('copie-stable', copier), ligneBloc('effacer-local', effacer), confirmation, etat);
  }
  return [
    ligneReglage(par('version'), texteVersion()),
    ...outilsTest,
    ligneReglage(par('journal'), compteur),
    h('div', { class: 'journal-bloc' }, liste),
    ligneReglage(par('signaler'), bouton),
    message,
    secours,
  ];
}

function contenuRubrique(id: string, onglet: IdOnglet | null): HTMLElement {
  const rubrique = RUBRIQUES.find((r) => r.id === id)!;
  const corps: HTMLElement[] = [];
  if (id === 'diagnostic') {
    preparerTexte();
    const lecture = blocLectureDiagnostic();
    nettoyagesBlocs.push(lecture.nettoyer);
    corps.push(...blocDiagnostic(), lecture.element);
    if (EST_TEST) { const simuler = blocSimuler(); nettoyagesBlocs.push(simuler.nettoyer); corps.push(simuler.element); }
  } else if (id === 'sauvegardes') {
    for (const bloc of [blocSauvegardes(), blocCorbeilleTableau(), blocCorbeille()]) {
      nettoyagesBlocs.push(bloc.nettoyer);
      corps.push(bloc.element);
    }
  } else if (id === 'compte' || id === 'cours') {
    for (const bloc of id === 'compte' ? [blocConnexion(), blocGemini()] : [blocDossiers(), blocCours()]) {
      nettoyagesBlocs.push(bloc.nettoyer);
      corps.push(bloc.element);
    }
  } else if (id === 'flashcards' || (id === 'fonctions' && (!onglet || onglet === 'flashcards'))) {
    for (const bloc of id === 'flashcards' ? [blocReglagesFlashcards(), blocIntervalles()] : [blocFonctionsFlashcards()]) {
      nettoyagesBlocs.push(bloc.nettoyer);
      corps.push(bloc.element);
    }
  } else if (id === 'planning') {
    for (const bloc of [blocAgenda(), blocVacances(), blocHoraires(), blocPause(), blocReglesJ()]) {
      nettoyagesBlocs.push(bloc.nettoyer);
      corps.push(bloc.element);
    }
  } else {
    if (id === 'fonctions' && onglet) {
      const titre = ONGLETS.find((o) => o.id === onglet)!.titre;
      corps.push(h('h3', { class: 'groupe' }, titre));
    }
    corps.push(h('p', { class: 'vide' }, 'Aucun réglage dans cette rubrique pour l\'instant : ils arrivent avec les fonctions correspondantes.'));
  }

  // « Valeurs par défaut », avec confirmation : ne touche jamais aux données.
  const etat = h('p', { class: 'message', role: 'status' });
  const zone = h('div', { class: 'defaut' });
  const afficherBouton = (): void => {
    vider(zone);
    const b = h('button', { class: 'bouton', type: 'button' }, 'Valeurs par défaut');
    b.addEventListener('click', demander);
    zone.append(b);
  };
  const demander = (): void => {
    vider(zone);
    const oui = h('button', { class: 'bouton accent', type: 'button' }, 'Confirmer');
    const non = h('button', { class: 'bouton', type: 'button' }, 'Annuler');
    oui.addEventListener('click', () => {
      afficherBouton();
      void remettreParDefaut(id).then((change) => {
        etat.textContent = change ? 'Réglages remis à leur valeur par défaut. Tes données n\'ont pas été touchées.' : 'Aucun réglage modifié dans cette rubrique : rien à remettre. Tes données n\'ont pas été touchées.';
      }).catch(() => { etat.textContent = 'Réglages non enregistrés : réessaie.'; });
    });
    non.addEventListener('click', () => {
      afficherBouton();
      etat.textContent = '';
    });
    zone.append(h('span', { class: 'defaut-question' }, 'Remettre les réglages de cette rubrique à leur valeur par défaut ? Tes données ne sont pas touchées.'), oui, non);
  };
  afficherBouton();

  return h('div', { class: 'rubrique', 'data-rubrique': id },
    h('div', { class: 'rubrique-haut' }, h('h2', {}, nomAffiche(id)), zone),
    h('p', { class: 'intro' }, rubrique.intro),
    h('div', { class: 'rubrique-corps' }, ...corps),
    h('footer', { class: 'rubrique-pied' }, etat), // dans la page, après le contenu ; à l'écran, juste sous le titre (CSS)
  );
}

function contenuRecherche(): HTMLElement {
  const trouves = chercherReglages(requete, REGLAGES, EST_TEST);
  const liste = trouves.length
    ? h('ul', { class: 'resultats' }, ...trouves.map((t) => {
        const rub = RUBRIQUES.find((r) => r.id === t.rubrique)!;
        return h('li', {},
          h('a', { href: `#/reglages/${rub.id}` },
            h('span', { class: 'reglage-nom' }, t.reglage ? t.reglage.nom : rub.titre),
            h('span', { class: 'reglage-explication' }, t.reglage ? `${rub.titre} · ${t.reglage.explication}` : rub.intro)));
      }))
    : h('p', { class: 'vide' }, `Aucun réglage ne correspond à « ${requete.trim()} ». Essaie un autre mot.`);
  const bloc = h('div', { class: 'rubrique', 'data-recherche': '' }, h('h2', {}, 'Résultats de la recherche'), liste);
  // Choisir un résultat ferme la recherche : la rubrique choisie s'affiche.
  bloc.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { requete = ''; }));
  return bloc;
}

export function ecranReglages(rubriqueDemandee: string | null, onglet: IdOnglet | null): { element: HTMLElement; nettoyer: () => void } {
  const rubrique = rubriqueDemandee && IDS_RUBRIQUES.includes(rubriqueDemandee) ? rubriqueDemandee : 'planning';
  const droite = h('div', { class: 'reglages-contenu' });
  const dessiner = (): void => {
    nettoyagesBlocs.forEach((f) => f());
    nettoyagesBlocs = [];
    vider(droite);
    droite.append(requete.trim() ? contenuRecherche() : contenuRubrique(rubrique, onglet));
  };

  const champ = h('input', { class: 'recherche-champ', type: 'search', placeholder: 'Chercher un réglage…', 'aria-label': 'Chercher un réglage', autocomplete: 'off', value: requete });
  champ.addEventListener('input', () => {
    requete = champ.value;
    dessiner();
  });

  const liens = AFFICHAGE.map((r) =>
    h('a', { class: 'rubrique-lien', href: `#/reglages/${r.id}`, style: `--rc: ${r.couleur}`, 'aria-current': !requete.trim() && r.id === rubrique ? 'page' : undefined },
      h('span', { class: 'rubrique-tuile', 'aria-hidden': 'true' }, icone(r.icone, 20)), h('span', {}, r.nom)));
  liens.forEach((a) => a.addEventListener('click', () => { requete = ''; }));

  const gauche = h('aside', { class: 'reglages-liste' },
    h('h1', {}, 'Réglages'),
    h('div', { class: 'recherche' }, icone('Search', 16), champ),
    h('nav', { class: 'rubriques', 'aria-label': 'Rubriques des réglages' }, ...liens),
    h('div', { class: 'reglages-version' }, texteVersion()),
  );

  dessiner();
  // Le journal peut changer pendant que la page est ouverte : on remet à jour le texte prêt à copier et l'affichage.
  const arret = surChangementJournal(() => {
    if (!requete.trim() && rubrique === 'diagnostic' && droite.isConnected) dessiner();
  });
  return { element: h('section', { class: 'ecran reglages', 'data-ecran': 'reglages' }, gauche, droite), nettoyer: () => { arret(); nettoyagesBlocs.forEach((f) => f()); nettoyagesBlocs = []; } };
}
