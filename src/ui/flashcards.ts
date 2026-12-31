// Flashcards : bloc de la page chapitre (génération, avancement, curseur), onglet Flashcards (lancer ou reprendre une séance), « Gérer les
// cartes » (liste d'un chapitre, « Modifier / Supprimer »), réglages et corbeille. Tout texte venu de Gemini s'affiche avec textContent (section 2.4).
import { ficheDe, fichePrincipale, nomDuChapitre, rangDe, trouverChapitre, type Chapitre } from '../domain/chapitres';
import {
  cleChapitre, detailAffiche, estPassagere, estVisible, etatParties, modelesIndisponibles, lieuDeLaSource, nbEtoilees, NOMS_DETAILS, NOMS_PAQUETS, paquetsDe, profilDe, reglagesFlashcardsParDefaut, texteReprise, trierCartes,
  type Carte, type Detail, type Generation, type Paquet,
  sansModele,
} from '../domain/flashcards';
import { heureParis } from '../domain/gemini';
import { estLeger, modelesPourCartes, nomModele } from '../domain/modeles';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, MATIERES, matiere, type IdMatiere } from '../domain/matieres';
import { lireNumero, nomChapitre, rangNumero } from '../domain/versions';
import { pageDePartie, premierePage } from '../domain/cours';
import { ANCRE_GERER, ancreCours, ancreFiltre, ancreSeance, type FiltreChapitre, type RouteSeance } from '../domain/routes';
import { COURTS_MAITRISE, dateLisible, isoDe, retour } from '../domain/revision';
import type { PaquetMatiere } from '../domain/seance';
import { chapitreMontre, dort, etatCours, lesDeuxVersions, remettreGeminiParDefaut, remettreMatieresParDefaut, surChangementCours } from '../services/cours';
import {
  attendContinuer, cartesDe, cartesSupprimees, cocherPrincipale, etatFlashcards, generateur, generationDe, modifierReglagesFlashcards, pretAGenerer, reglerAvance, reglerEclair, reglerRelecture, restaurerCarte, revision, supprimerCarte, surChangementFlashcards, tableau, tutorat,
} from '../services/flashcards';
import { brouillons, garderBrouillon, type Brouillon } from '../services/brouillons';
import { base } from '../services/donnees';
import { consigner } from '../services/journal';
import { heuresTutorat, titreTutorat } from '../domain/tutorat';
import { bouton } from './bouton';
import { h, vider } from './dom';
import { editeurCarte } from './editeurCarte';
import { icone } from './icones';
import { pagesPartie, sommairePages } from './parties';
import { partirLire } from './retourLecture';
import { redessinPrudent } from './redessin';
import { bloc, remettreRevisionParDefaut } from './reglagesRevision';
import { cibleDe, lancerSeance, texteReprendre } from './seance';
import { caseBouton, caseCommande, explication, fenetreReglage, interrupteur, montrerFenetre, panneauExplique, remplacer, rien, tuile } from './briques';
import { tuileNumero, couleurDe, iconeDeMatiere } from './tuile';
import { decor, numeroChapitre } from './blocMatiere';
import { boutonReglages } from './boutonReglages';
import { infosChapitre } from './infosChapitre';
import { rondScore } from './rond';
import { NOM_PUCE, pucesMatieres, segments } from './segments';
import { fenetre, type Fenetre } from './fenetre';
import { enregistrement } from './enregistre';
import { texteCarte } from './texteCarte';
import { cocherFiche } from './versionCours';

interface Bloc { element: HTMLElement; nettoyer: () => void }
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const etoiles = (n: number): string => '✪'.repeat(n);
const nomDuModele = (id: string): string => nomModele(id, etatCours().modelesDispo);
const enListe = (l: string[]): string => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0] ?? '');
const lienGemini = (): HTMLElement => h('a', { class: 'lien', href: '#/reglages/compte' }, 'Réglages > Compte et Gemini');
// Ce qui manque côté Gemini pour générer, dit clairement avec un lien vers le réglage ; null si tout est là.
function manqueGemini(): HTMLElement | null {
  const c = etatCours();
  if (!c.charge) return null;
  if (!c.aCle) return h('p', { class: 'message', 'data-manque-gemini': 'cle' }, 'Il faut d\'abord ta clé Gemini : ', lienGemini(), '.');
  if (!c.reglagesGemini.classement.length) return h('p', { class: 'message alerte-texte', 'data-manque-gemini': 'modele' }, 'Aucun modèle Gemini n\'est choisi. Choisis-en un dans ', lienGemini(), '.');
  if (!modelesPourCartes(c.reglagesGemini).length) return h('p', { class: 'message alerte-texte', 'data-manque-gemini': 'modele' }, 'Les modèles Flash-Lite n\'écrivent jamais tes cartes. Ajoute un meilleur modèle dans ', lienGemini(), '.');
  return null;
}
// Commencer ou reprendre une séance : le même bouton partout, avec la place exacte.
export function boutonSeance(r: RouteSeance, commencer: string, reprendre: string, classe: string, attrs: Record<string, string> = {}): HTMLButtonElement {
  const cible = cibleDe(r);
  const x = cible && revision.enCours(cible);
  return bouton(x ? texteReprendre(reprendre, x.place) : commencer, () => lancerSeance(r), classe, { 'data-seance': x ? 'reprendre' : 'commencer', disabled: base.lectureSeule !== null, ...attrs });
}

// ---- page chapitre : le grand bloc, les parties, et les réglages d'« Options » --------------------------------------------------------------------------------------
// Cartes d'un cours supprimé du tableau de suivi (étape 12) : jamais effacées, dites en une phrase.
const dormantes = (n: number): HTMLElement | null => (n ? h('p', { class: 'detail', 'data-cartes-dormantes': String(n) }, `${n > 1 ? `${n} cartes sont` : '1 carte est'} en sommeil : ${n > 1 ? 'leur' : 'son'} cours a été supprimé du tableau de suivi. ${n > 1 ? 'Elles reviennent' : 'Elle revient'} si tu le restaures (Réglages > Sauvegardes et données) ou si tu le rajoutes.`) : null);
const iconeCartes = (): HTMLElement => h('span', { class: 'icone-cartes' }, icone('Layers', 18));
const lireFiche = (c: Chapitre): HTMLElement => h('a', { class: 'bouton grand', href: ancreCours(premierePage(c)), 'data-lire': '' }, icone('FileText', 20), 'Lire la fiche');
// À revoir aujourd'hui et jamais vues ; rien des deux : à jour.
const texteAFaire = (dues: number, neuves: number): string => (dues ? `${dues} à revoir aujourd'hui${neuves ? `, ${pluriel(neuves, 'nouvelle')}` : ''}` : neuves ? pluriel(neuves, 'nouvelle') : 'À jour aujourd\'hui');
export interface BlocChapitre extends Bloc { parties: HTMLElement; options: HTMLElement }
export function blocFlashcards(c: Chapitre, fermerOptions: () => void = () => undefined): BlocChapitre {
  const zone = h('section', { class: 'grand-bloc bloc-flashcards', 'data-flashcards-chapitre': '' });
  const zoneParties = h('section', { class: 'grand-bloc', 'data-parties-chapitre': '' });
  const zoneOptions = h('div', { class: 'options', 'data-options-cartes': '' });
  let avant = '';
  let minuteur: ReturnType<typeof setInterval> | null = null;
  let confirmer = false; // « Refaire les cartes » demande une confirmation
  let question: ((version: string) => Promise<unknown>) | null = null; // plusieurs années, aucune fiche principale : je choisis avant tout appel à Gemini
  let attendre = false; // « Attendre » touché : confirmé à l'écran (c'est déjà ce qui se passe si je ne touche rien)

  const suiteArret = (g: Generation): string => {
    const reprise = generateur.heureReprise(g);
    if (generateur.parHeure(g)) return `Prochain essai ${reprise && reprise > Date.now() ? `à ${heureParis(reprise)}` : 'dans un instant'}. Ce qui est déjà fait est gardé ; tu peux aussi toucher « Réessayer ».`;
    const loin = reprise !== null && reprise - Date.now() > 6 * 3_600_000;
    return `La génération reprendra toute seule${reprise && reprise > Date.now() ? loin ? ` ${texteReprise(reprise, Date.now())}` : ` à ${heureParis(reprise)}` : ''}. Ce qui est déjà fait est gardé ; tu peux aussi toucher « Réessayer ».`;
  };
  // Meilleurs modèles indisponibles : attendre (par défaut), ou continuer cette génération avec un moins bon, jamais Flash-Lite.
  function choixModele(g: Generation): Node[] {
    const t = g.travail!;
    const r = etatCours().reglagesGemini;
    const principaux = modelesPourCartes(r, true).map((m) => m.id);
    const autres = modelesPourCartes(r).map((m) => m.id).filter((id) => !principaux.includes(id));
    if (!t.erreur || t.moinsBon || !autres.length || !modelesIndisponibles(t.erreur.code)) return [];
    const moins = enListe(autres.map(nomDuModele));
    return [h('div', { class: 'encadre', role: 'group', 'aria-label': 'Attendre ou continuer avec un modèle moins bon', 'data-choix-modele': '' },
      h('p', {}, h('strong', {}, principaux.length ? `Tes meilleurs modèles (${enListe(principaux.map(nomDuModele))}) ne sont pas disponibles.` : 'Aucun de tes meilleurs modèles n\'est choisi.')),
      h('div', { class: 'actions' },
        principaux.length ? bouton('Attendre', () => { attendre = true; dessiner(); }, 'accent', { 'data-attendre': '', 'aria-pressed': 'true' }) : null,
        bouton('Continuer avec un modèle moins bon', () => generateur.continuerMoinsBon(g.id), '', { 'data-moins-bon': '' })),
      h('p', { class: 'detail', ...(attendre ? { role: 'status' } : {}) }, ...(principaux.length
        ? [`${attendre ? 'C\'est noté, tu n\'as rien d\'autre à faire : ' : '« Attendre » est le choix par défaut, sans rien toucher : '}la génération reprendra toute seule avec tes meilleurs modèles.`]
        : ['Choisis un modèle « principal » dans ', lienGemini(), ' : la génération reprendra toute seule.'])),
      h('p', { class: 'detail' }, `« Continuer » : pour cette génération seulement, avec ${moins}. Les cartes peuvent être moins bonnes.`))];
  }
  // Tout est écrit, seule la relecture manque.
  function sansRelecture(g: Generation): Node[] {
    const n = cartesDe(c.matiere, c.numero).filter((x) => x.etat === 'en-relecture').length;
    if (!g.travail!.erreur || g.travail!.lots.length || !n) return [];
    return [h('div', { class: 'encadre', 'data-sans-relecture': '' },
      h('p', { class: 'detail' }, `${n > 1 ? `${n} cartes sont écrites` : '1 carte est écrite'}, il ne manque que la relecture. Tu peux les voir tout de suite : elles seront marquées « À vérifier : pas relue » et Gemini ne les relira plus.${g.travail!.anciennes ? ' Tes anciennes cartes iront dans la corbeille pendant 30 jours.' : ''}`),
      h('div', { class: 'actions' }, bouton('Voir les cartes sans relecture', () => generateur.montrerSansRelecture(g.id), '', { 'data-voir-sans-relecture': '' })))];
  }
  function avancement(g: Generation): Node[] {
    const actif = etatFlashcards().enCours === g.id;
    const t = actif ? { ...g.travail!, erreur: null } : g.travail!; // pendant un essai, l'heure du suivant est déjà notée
    if (t.erreur && sansModele(t.erreur)) {
      const pret = modelesPourCartes(etatCours().reglagesGemini).length > 0;
      return [
        h('div', { 'data-erreur-generation': 'sans-modele' }, pret ? h('p', { class: 'message' }, 'Un modèle Gemini est maintenant choisi : touche « Réessayer ».') : manqueGemini()),
        h('p', { class: 'detail' }, 'Ce qui est déjà fait est gardé.'),
        h('div', { class: 'actions' }, bouton('Réessayer', () => generateur.reessayer(g.id), '', { 'data-reessayer-generation': '', disabled: !pret }),
          t.anciennes ? bouton('Garder les cartes actuelles', () => generateur.abandonner(g.id), '', { 'data-abandonner': '' }) : null),
        ...sansRelecture(g),
      ];
    }
    if (t.erreur) {
      const choix = choixModele(g);
      const attente = t.erreur.code === 'attente' && t.erreur.reprise;
      return [
        h('p', { class: `message${attente ? '' : ' alerte-texte'}`, role: 'status', 'data-erreur-generation': t.erreur.code }, attente && /^Quota/.test(t.erreur.message)
          ? `${choix.length ? `Quota du jour atteint pour ${enListe(modelesPourCartes(etatCours().reglagesGemini, true).map((m) => nomDuModele(m.id)))}` : 'Quota Gemini du jour atteint'}, reprise ${texteReprise(t.erreur.reprise!, Date.now())}. Ce qui est déjà fait est gardé.${etatCours().reglagesGemini.classement.some((m) => estLeger(m.id)) ? ' Les modèles Flash-Lite ne servent jamais à écrire tes cartes.' : ''}`
          : attente || estPassagere(t.erreur.code) ? `${t.erreur.message} ${suiteArret(g)}` : t.erreur.message),
        ...choix, ...sansRelecture(g),
        h('div', { class: 'actions' }, bouton('Réessayer', () => generateur.reessayer(g.id), '', { 'data-reessayer-generation': '' }),
          t.anciennes ? bouton('Garder les cartes actuelles', () => generateur.abandonner(g.id), '', { 'data-abandonner': '' }) : null),
        ...(t.anciennes ? [h('p', { class: 'detail' }, 'Tes cartes actuelles sont toujours là. « Garder les cartes actuelles » arrête la réécriture.')] : []),
      ];
    }
    attendre = false;
    // Une case par morceau à écrire, et une pour la relecture finale, qui avance avec les cartes déjà relues.
    const relire = etatFlashcards().relecture ? 1 : 0;
    const relues = t.lots.length ? 0 : 1 - cartesDe(c.matiere, c.numero).filter((x) => x.etat === 'en-relecture').length / Math.max(1, t.cartes);
    const fait = t.total - t.lots.length + (t.lots.length ? (t.etape === 'cartes' ? 0 : 0.6) : relire * Math.max(0, relues));
    const min = Math.max(1, Math.ceil(generateur.resteMs(g) / 60_000));
    return [
      h('progress', { max: String(t.total + relire), value: String(fait), 'aria-label': 'Avancement de la génération' }),
      h('p', { class: 'message', role: 'status', 'data-avancement': '' }, actif ? etatFlashcards().detail || 'Préparation…' : etatFlashcards().enCours ? 'En attente : un autre chapitre est en cours.' : pretAGenerer() ? 'En attente…' : 'En pause : la génération reprendra quand la sauvegarde sera prête (icône de nuage en bas à droite).'),
      actif && etatFlashcards().relais ? h('p', { class: 'message', role: 'status', 'data-relais': '' }, etatFlashcards().relais) : h('span', { hidden: true }),
      h('p', { class: 'message', 'data-duree': '' }, `${actif && etatFlashcards().surcharge ? 'Durée impossible à prévoir tant que Google est surchargé.' : `Encore environ ${min} min.`} ${pluriel(t.cartes, 'carte')} pour l'instant.`),
      h('p', { class: 'detail', 'data-rester': '' }, 'Reste dans l\'app, écran allumé : la quitter interrompt la génération. Elle reprend à ton retour, mais la demande coupée est perdue et compte dans ton quota.'),
      ...(t.moinsBon ? [h('p', { class: 'detail', 'data-moins-bon-permis': '' }, 'Avec ton accord, un modèle moins bon peut servir pour cette génération (jamais Flash-Lite).')] : []),
      ...(t.anciennes ? [h('p', { class: 'detail', 'data-refaire-en-cours': '' }, 'Tes cartes actuelles restent en place jusque-là.')] : []),
    ];
  }
  function refaire(possible: boolean): Node[] {
    if (!generateur.lotsRefaire(c).length) return []; // fiche pas encore lue, ou absente
    if (!confirmer) return [h('div', { class: 'refaire' }, bouton('Refaire les cartes', () => { confirmer = true; dessiner(); }, '', { 'data-refaire': '', disabled: !possible }),
      possible ? null : manqueGemini() ?? h('span', { class: 'detail' }, 'Possible quand la sauvegarde sera prête (son état est en haut à droite de l\'Accueil).'))];
    const fin = (): void => { confirmer = false; dessiner(); };
    return [h('div', { class: 'encadre', role: 'group', 'aria-label': 'Refaire les cartes', 'data-confirmer-refaire': '' },
      h('p', {}, h('strong', {}, c.choix ? `Refaire toutes les flashcards de ce chapitre, fiche ${c.version} ?` : 'Refaire toutes les flashcards de ce chapitre ?')),
      h('p', { class: 'detail' }, `Gemini réécrit les cartes à partir de la fiche (environ ${pluriel(generateur.appelsPrevus(c), 'appel')}, 1 ou 2 de plus si une notion à étoiles est oubliée). Tes cartes actuelles restent en place jusqu'à ce que les nouvelles soient prêtes, puis vont dans la corbeille pendant 30 jours. Les cartes que tu as créées ou modifiées sont gardées.`),
      h('p', { class: 'detail', 'data-avis-progression': '' }, 'Ta progression : une carte dont la question et la réponse restent presque les mêmes garde son niveau. Les autres repartent de zéro, et une séance en cours sur ce chapitre s\'arrête.'),
      c.memeCours ? h('p', { class: 'detail', 'data-avis-reunis-refaire': '' }, 'Tu as réuni deux fiches (« C\'est le même cours ») : les cartes des deux sont remplacées. Si tu annules la réunion plus tard, les anciennes ne reviennent pas toutes seules : il faudra les restaurer depuis la corbeille, ou générer à nouveau.') : null,
      h('div', { class: 'actions' }, bouton('Confirmer', async () => { confirmer = false; await avecVersion(() => generateur.refaire(c.matiere, c.numero), true)(); fermerOptions(); }, 'accent', { 'data-refaire-oui': '', disabled: !possible }), bouton('Annuler', fin, '', { 'data-refaire-non': '' })))];
  }
  // Plusieurs années et aucune fiche principale : la question d'abord, et ma réponse coche la case. `memeFiche` : la demande ne vaut que pour la fiche
  // montrée (une partie, une notion) ; si je choisis une autre année, sa page s'affiche et rien ne part. Fiche 2024-2025 seule : la générer vaut choix.
  const avecVersion = (lancer: (numero: number) => Promise<unknown>, memeFiche = false) => async (): Promise<unknown> => {
    if (c.choix && !fichePrincipale(c)) {
      question = async (version) => {
        const { numero } = c.choix!.versions.find((v) => v.version === version)!;
        if (!await cocherFiche(c, version)) return;
        question = null;
        if (memeFiche && version !== c.version) return;
        await lancer(numero);
      };
      return dessiner();
    }
    if (!c.choix && c.version === ANNEE_ANCIENNE) await cocherPrincipale(c, c.version);
    return lancer(c.numero);
  };
  // `pause` : une autre année est arrivée pendant une génération. Mon choix suffit : celle de la fiche cochée repart toute seule.
  const quelleVersion = (pause = false): HTMLElement => h('div', { class: 'encadre', role: 'group', 'aria-label': 'Choisir la fiche principale', 'data-choisir-version': '' },
    h('p', {}, h('strong', {}, 'Quelle fiche le prof reprend-il ?')),
    pause ? h('p', { class: 'detail', 'data-pause-version': '' }, 'Ce cours a une fiche d\'une autre année : la génération est en pause, ce qui est déjà fait est gardé. Elle reprend si tu gardes la même fiche.') : null,
    h('p', { class: 'detail' }, 'Ta réponse devient ta fiche principale, et les flashcards sont écrites d\'après elle. Rien n\'est envoyé à Gemini avant. Pour changer plus tard : Réglages > Mes cours et le Drive.'),
    h('div', { class: 'actions' }, ...c.choix!.versions.map((v) => bouton(v.version, () => (pause ? cocherFiche(c, v.version) : question?.(v.version)), '', { 'data-generer-version': v.version })),
      pause ? null : bouton('Annuler', () => { question = null; dessiner(); }, '', { 'data-choisir-version-non': '' })));
  // Les parties : lire, réviser ou créer une seule partie. Une partie qui n'a plus que des cartes (plus dans la fiche) garde « Réviser ».
  function dessinerParties(visibles: Carte[], creer: ((partie: number) => HTMLElement | null)): void {
    const numeros = [...new Set([...c.parties.map((p) => p.n), ...visibles.map((x) => x.partie)])].sort((a, b) => a - b);
    const seule = numeros.length < 2;
    zoneParties.hidden = !c.parties.length && seule;
    if (zoneParties.hidden) return zoneParties.replaceChildren();
    const bloc = (n: number): HTMLElement => {
      const morceaux = c.parties.filter((p) => p.n === n);
      const siennes = visibles.filter((x) => x.partie === n).length;
      const dues = revision.duesChapitre(c.matiere, c.numero, n);
      const neuves = revision.nouvellesChapitre(c.matiere, c.numero, n);
      // Un bouton par morceau de pages : il ouvre la fiche à cet endroit.
      const lire = (p: Chapitre['parties'][number]): HTMLElement => {
        const pages = pagesPartie(p), autre = p.edition !== c.document.edition ? p.edition : null;
        return h('a', { class: 'bouton', href: ancreCours(pageDePartie(c, p.n, p.etape)), 'data-partie': String(p.n), 'aria-label': `Lire la partie ${p.n}, ${/^\d+$/.test(pages) ? 'page' : 'pages'} ${pages}${autre ? `, fiche ${autre}` : ''}` },
          h('span', { class: 'icone-fiche' }, icone('FileText', 16)), h('span', { class: 'morceau-texte' }, `p. ${pages}`), autre ? h('span', { class: 'mention' }, autre) : null);
      };
      const reviser = seule || !siennes ? null : boutonSeance({ g: 'chapitre', m: c.matiere, c: c.numero, p: n }, 'Réviser', '', '', { 'data-reviser-partie': String(n) });
      reviser?.prepend(iconeCartes());
      const cree = creer(n);
      cree?.prepend(iconeCartes());
      return h('li', { class: 'bloc-interieur partie', 'data-bloc-partie': String(n) },
        h('div', { class: 'partie-haut' }, tuileNumero(n, c.matiere),
          h('div', { class: 'partie-nom' }, h('strong', {}, `Partie ${n}`),
            seule || !siennes ? null : h('span', { class: 'detail', 'data-cartes-partie': String(siennes) }, pluriel(siennes, 'carte')),
            morceaux.length ? null : h('span', { class: 'detail' }, 'plus dans la fiche')),
          seule || !siennes ? null : h('span', { class: `etiquette${dues ? ' a-revoir' : ''}`, 'data-dues-partie': String(dues) }, dues ? `${dues} à revoir` : neuves ? pluriel(neuves, 'nouvelle') : 'À jour')),
        morceaux.length ? h('div', { class: 'partie-pages', 'data-morceaux': morceaux.length > 4 ? 'plus' : String(morceaux.length) }, ...morceaux.map(lire)) : null,
        reviser || cree ? h('div', { class: 'partie-bas' }, reviser, cree) : null);
    };
    zoneParties.replaceChildren(h('h2', {}, seule ? 'La fiche' : `Les ${numeros.length} parties`), h('ul', { class: 'parties', 'data-sommaire-cours': sommairePages(c) }, ...numeros.map(bloc)));
  }
  function dessiner(): void {
    const enregistree = generationDe(c.matiere, c.numero), avancee = !!enregistree?.travail?.avance;
    const g = avancee ? { ...enregistree!, travail: null } : enregistree; // une préparation d'avance ne bloque rien ici : « Créer » en fait ma demande
    const cartes = cartesDe(c.matiere, c.numero);
    const toutes = cartes.filter((x) => x.etat === 'active');
    const actives = toutes.filter((x) => !tableau.endormie(x));
    const { reglages } = etatFlashcards();
    const detail = detailAffiche(reglages, c.matiere, c.numero);
    const visibles = actives.filter((x) => estVisible(x, detail));
    const fichiers = etatCours().fichiersSuivis;
    const parties = etatParties(c, fichiers, g, cartes);
    for (const p of parties) if (!p.aFaire) p.aFaire = generateur.reserve(c, p.n).length || (avancee ? generateur.resteAFaire(c, p.n, null) : 0); // prêtes d'avance, ou en train de l'être : « Créer » les montre
    const reserve = generateur.reserve(c).length;
    const aFaire = parties.reduce((s, p) => s + p.aFaire, 0);
    const enSommeil = dort(c.matiere, c.numero); // ma version n'a plus sa fiche : celle-ci n'est montrée que pour la lire
    const score = tableau.scoreDuChapitre(c);
    const pasLues = !parties.length || c.parties.every((p) => !fichiers.find((f) => f.id === p.document)?.pages);
    const manque = manqueGemini();
    const pret = pretAGenerer();
    const aCreer = !enSommeil && etatFlashcards().charge && !g?.travail && !question && !pasLues && aFaire > 0;
    const lancer = (partie: number | null) => avecVersion((n) => generateur.demander(c.matiere, n, partie), partie !== null);
    const attente = parties.filter((p) => p.aFaire);
    const boutonCreer = (classe: string): HTMLElement => bouton(reserve ? 'Montrer les flashcards' : 'Créer les flashcards', lancer(null), classe, { 'data-generer': '', disabled: !pret || !!manque });

    // En haut : combien de cartes, « Réviser » et « Lire la fiche », le score. Un seul bouton principal : « Réviser », ou « Créer les flashcards » avant.
    const seance = visibles.length && !enSommeil ? boutonSeance({ g: 'chapitre', m: c.matiere, c: c.numero, p: null }, 'Réviser', '', 'principal grand', { 'data-reviser': '' }) : null;
    seance?.prepend(icone('Play', 20));
    const dues = seance ? revision.duesChapitre(c.matiere, c.numero) : 0;
    const neuves = seance ? revision.nouvellesChapitre(c.matiere, c.numero) : 0;
    const haut = !etatFlashcards().charge ? ['…', null] as const // mes cartes ne sont pas encore lues : rien n'est affirmé
      : enSommeil ? ['Cartes en sommeil', h('p', { class: 'message', 'data-en-sommeil': '' }, 'Les flashcards de cette fiche sont en sommeil. Coche « Fiche principale » ci-dessus pour les réviser ou en créer.')] as const
      : seance ? [pluriel(visibles.length, 'carte'), h('p', { class: 'a-revoir-jour', 'data-a-revoir': String(dues) }, texteAFaire(dues, neuves))] as const
      : actives.length ? ['Aucune carte à ce niveau', h('p', { class: 'message' }, `${pluriel(actives.length, 'carte')} au total : choisis un autre niveau dans « Options ».`)] as const
      : toutes.length ? ['Cartes en sommeil', dormantes(toutes.length)] as const
      : ['Pas encore de cartes', aCreer ? h('p', { class: 'message', 'data-pages-a-creer': String(aFaire) }, reserve ? `${pluriel(reserve, 'carte')} ${reserve > 1 ? 'déjà prêtes' : 'déjà prête'} d'avance.` : `Gemini les écrit à partir de la fiche, ${pluriel(aFaire, 'page')}.`) : null] as const;
    const contenu: (Node | null)[] = [h('div', { class: 'chapitre-haut' },
      h('div', { class: 'chapitre-principal' },
        h('p', { class: 'grand-nombre', ...(actives.length && !enSommeil ? { 'data-nb-cartes': String(actives.length), 'data-nb-visibles': String(visibles.length) } : {}) }, haut[0]), haut[1],
        h('div', { class: 'grands-boutons' }, seance ?? (aCreer && !actives.length ? boutonCreer('principal grand') : null), lireFiche(c))),
      (actives.length && !enSommeil) || score ? rondScore(score) : null)];

    if (enSommeil) {
      zone.replaceChildren(...contenu.filter((x): x is Node => !!x));
      zoneOptions.replaceChildren();
      return dessinerParties([], () => null);
    }
    if (question && !g?.travail) contenu.push(quelleVersion());
    else if (g?.travail && c.choix && !fichePrincipale(c)) contenu.push(quelleVersion(true));
    else if (g?.travail && attendContinuer(g)) contenu.push(h('div', { class: 'encadre', role: 'group', 'aria-label': 'Continuer la génération', 'data-continuer-generation': '' },
      h('p', {}, h('strong', {}, `La fiche ${ANNEE_COURANTE} est arrivée pendant que cette génération attendait ta réponse.`)),
      h('p', { class: 'detail' }, 'Ce qui est déjà fait est gardé. Rien n\'est envoyé à Gemini tant que tu n\'as pas touché « Continuer » : la suite sera écrite d\'après la nouvelle fiche.'),
      h('div', { class: 'actions' }, bouton('Continuer', () => generateur.continuer(g.id), 'accent', { 'data-continuer': '', disabled: !pretAGenerer() }))));
    else if (g?.travail) contenu.push(...avancement(g));
    else if (!etatFlashcards().charge) contenu.push(h('p', { class: 'message' }, 'Chargement…'));
    else if (pasLues) contenu.push(h('p', { class: 'message', 'data-pas-lue': '' }, 'Fiche pas encore lue : touche « Actualiser » dans ', h('a', { class: 'lien', href: '#/reglages/cours' }, 'Réglages > Mes cours et le Drive'), '.'));
    else if (!aFaire) { if (!actives.length) contenu.push(toutTraite()); } else {
      // Des pages sans carte à côté de cartes déjà faites (partie suivante, fiche actualisée) : un bouton simple, sous le principal.
      if (actives.length) contenu.push(h('div', { class: 'actions pages-neuves' }, boutonCreer(''), h('span', { class: 'detail' }, reserve ? `${pluriel(reserve, 'carte')} ${reserve > 1 ? 'déjà prêtes' : 'déjà prête'} d'avance.` : `${pluriel(aFaire, 'page')} à traiter (les pages déjà traitées ne sont pas refaites).`)));
      if (manque) contenu.push(manque);
      else if (!pret) contenu.push(h('p', { class: 'message', 'data-sauvegarde-attendue': '' }, 'Possible quand la sauvegarde sera prête : son état est en haut à droite de l\'Accueil, et le nuage apparaît à droite de la barre du bas si elle attend quelque chose de toi.'));
    }
    if (g?.manquantes.length && !g.travail) {
      contenu.push(h('p', { class: 'message alerte-texte', 'data-manquantes': String(g.manquantes.length) }, g.manquantes.length > 1 ? `${g.manquantes.length} notions à étoiles n'ont pas encore de carte :` : '1 notion à étoiles n\'a pas encore de carte :'),
        h('ul', { class: 'liste-manquantes' }, ...g.manquantes.map((m) => h('li', {}, `${etoiles(m.etoiles)} ${m.texte} (page ${m.page})`))),
        h('div', { class: 'actions' }, bouton('Réessayer', avecVersion(() => generateur.demanderManquantes(g.id), true), '', { 'data-reessayer-manquantes': '' })));
    }
    zone.replaceChildren(...contenu.filter((x): x is Node => !!x));

    dessinerParties(visibles, (n) => (aCreer && attente.length > 1 && attente.some((p) => p.n === n)
      ? bouton(actives.some((x) => x.partie === n) ? 'Créer la suite' : 'Créer', lancer(n), '', { 'data-generer-partie': String(n), 'aria-label': `Créer les flashcards de la partie ${n} seulement`, disabled: !pret || !!manque }) : null));

    // Options : niveau affiché, type de chapitre, gérer et refaire les cartes ; puis, en petit, ce que je n'ai pas à savoir à chaque fois.
    const cle = cleChapitre(c.matiere, c.numero);
    const options: (Node | null)[] = [h('div', { class: 'option' }, h('h3', {}, 'Cartes affichées'),
      h('div', { class: 'crans', role: 'group', 'aria-label': 'Niveau de détail de ce chapitre', 'data-curseur': 'chapitre', 'data-valeur': String(detail) }, ...([1, 2, 3] as Detail[]).map((d) => bouton(NOMS_DETAILS[d], () => (d === detail ? undefined : enregistrement(modifierReglagesFlashcards((r) => { r.chapitres[cle] = d; }), 'curseur')), d === detail ? 'choisi' : '', { 'data-cran': String(d), 'aria-pressed': String(d === detail) }))),
      reglages.chapitres[cle] ? h('div', { class: 'actions' }, bouton('Comme la matière', () => enregistrement(modifierReglagesFlashcards((r) => { delete r.chapitres[cle]; })), 'petit', { 'data-curseur-defaut': '' })) : null,
      actives.length ? h('p', { class: 'detail', 'data-detail-cartes': '' }, `${visibles.length === actives.length ? pluriel(actives.length, 'carte') : `${visibles.length} affichée${visibles.length > 1 ? 's' : ''} sur ${actives.length}`}${nbEtoilees(actives) ? `, dont ${nbEtoilees(actives)} à étoiles` : ''}`) : null)];
    if (c.matiere === 'biophysique') {
      const profil = profilDe(reglages, c.matiere, c.numero);
      const sel = h('select', { class: 'champ', 'aria-label': 'Type de chapitre', 'data-profil': '', disabled: !!g?.travail },
        h('option', { value: 'methode', selected: profil === 'methode' }, 'Méthode (formules et cours)'), h('option', { value: 'cours', selected: profil === 'cours' }, 'Physiologie (cours seulement)'));
      sel.addEventListener('change', () => { void enregistrement(modifierReglagesFlashcards((r) => { r.profils[cle] = sel.value === 'cours' ? 'cours' : 'methode'; }), 'type de chapitre'); });
      options.push(h('div', { class: 'option' }, h('h3', {}, 'Type de chapitre'), sel, h('p', { class: 'detail' }, 'À choisir avant de créer les cartes : un chapitre de méthode a un paquet « Formules » en plus. Ne change pas les cartes déjà créées.')));
    }
    if (actives.length) {
      const suite = !g?.travail && !question ? refaire(pret && !manque) : [];
      options.push(h('div', { class: 'option' }, h('a', { class: 'bouton', href: ancreFiltre('flashcards', { matiere: c.matiere, chapitre: c.numero }), 'data-gerer-cartes': '' }, icone('Layers', 18), 'Gérer les cartes'), ...suite.filter((x): x is Node => !!x)));
    }
    const bilan = g?.bilans.at(-1);
    if (bilan && !g?.travail) {
      // Les modèles qui ont écrit les cartes que j'ai, le plus utilisé d'abord. Le reste (appels, pages, corbeille) est gardé dans la base, pas affiché.
      const parModele = new Map<string, number>();
      for (const x of actives) if (x.modele) parModele.set(x.modele, (parModele.get(x.modele) ?? 0) + 1);
      const noms = [...new Set([...parModele].sort((x, y) => y[1] - x[1]).map(([id]) => nomDuModele(id)))];
      if (noms.length) options.push(h('p', { class: 'detail', 'data-bilan': String(bilan.date) }, `Cartes écrites par ${enListe(noms)}`));
    }
    if (actives.length) options.push(dormantes(toutes.length - actives.length));
    zoneOptions.replaceChildren(...options.filter((x): x is Node => !!x));
  }
  const toutTraite = (): HTMLElement => h('p', { class: 'detail', 'data-tout-genere': '' }, 'Toutes les pages de ce chapitre ont été traitées. De nouvelles pages (partie suivante, fiche actualisée) pourront être générées à part.');
  const cleAffichage = (): string => {
    const e = etatFlashcards();
    const g = generationDe(c.matiere, c.numero);
    return JSON.stringify([e.charge, e.enCours, e.detail, e.relais, e.surcharge, e.reglages, g?.travail, g?.manquantes, g?.bilans.length, g?.faites.length, cartesDe(c.matiere, c.numero).map((x) => x.etat + x.detail + x.etoiles), etatCours().aCle, etatCours().charge, modelesPourCartes(etatCours().reglagesGemini), modelesPourCartes(etatCours().reglagesGemini, true).length, etatCours().modelesDispo.length, pretAGenerer(), base.lectureSeule, placesSeances(), tableau.version, tableau.scoreDuChapitre(c), revision.duesChapitre(c.matiere, c.numero), revision.nouvellesChapitre(c.matiere, c.numero)]);
  };
  const placesSeances = (): unknown => [null, ...new Set(cartesDe(c.matiere, c.numero).map((x) => x.partie))].map((p) => revision.enCours({ g: 'chapitre', m: c.matiere, c: c.numero, p })?.place);
  avant = cleAffichage();
  dessiner();
  const prudent = redessinPrudent(zone, dessiner, [zoneParties, zoneOptions]); // jamais sous mon doigt (audit du 22/12/2026, n° 13)
  const maj = (): void => { const k = cleAffichage(); if (k !== avant) { avant = k; prudent.redessiner(); } };
  const arrets = [surChangementFlashcards(maj), surChangementCours(maj), prudent.nettoyer];
  minuteur = setInterval(() => { if (generationDe(c.matiere, c.numero)?.travail) prudent.redessiner(); else maj(); }, 30_000); // temps restant, et le jour qui change à 4 h
  return { element: zone, parties: zoneParties, options: zoneOptions, nettoyer: () => { arrets.forEach((f) => f()); if (minuteur) clearInterval(minuteur); } };
}

// ---- onglet Flashcards ----------------------------------------------------------------------------------------------------------
// La matière choisie dans l'onglet et dans « Gérer les cartes » : retenue tant que l'app est ouverte, comme les choix du Planning.
const matieresChoisies: { onglet: IdMatiere | null; gerer: IdMatiere | null } = { onglet: null, gerer: null };
export function ecranFlashcards(filtre: FiltreChapitre | undefined, gerer = false): Bloc {
  const ecran = h('section', { class: 'ecran', 'data-ecran': 'flashcards' });
  let masquees = false; // montrer aussi les cartes masquées par le curseur
  // Cartes ouvertes en modification, avec celles dont le texte n'a pas été enregistré la dernière fois. L'écran n'est jamais redessiné pendant
  // que j'écris (`redessinPrudent`) ; quand il l'est, elles restent ouvertes et leur texte est remis (il est dans les brouillons).
  const ouvertes = new Set(Object.keys(brouillons()));
  let message = '';
  let avant = '';
  const entete = (titre: string, retour?: [ancre: string, nom: string], plus: (Node | null)[] = []): HTMLElement => h('header', { class: 'entete' },
    h('div', { class: 'entete-titre' }, retour ? h('a', { class: 'retour', href: retour[0], 'data-retour': '' }, icone('ChevronLeft', 18), retour[1]) : null, h('h1', {}, titre)),
    h('div', { class: 'entete-droite' }, ...plus, boutonReglages('#/reglages/flashcards', 'Réglages de l\'onglet Flashcards')));
  // Niveau et date de retour, recalculés depuis l'historique de la carte.
  const maitrise = (id: string): HTMLElement => {
    const histoire = revision.historique(id);
    const der = histoire.at(-1);
    if (!der) return h('span', { class: 'mention', 'data-maitrise': '0' }, 'Jamais vue');
    const jour = retour(histoire, revision.regles().vacances)!;
    return h('span', { class: `mention maitrise-${der[1]}`, 'data-maitrise': String(der[1]) }, `${COURTS_MAITRISE[der[1]]} · ${jour <= revision.aujourdhui() ? 'à revoir' : `revient le ${dateLisible(jour, { day: 'numeric', month: 'long' })}`}`);
  };
  const titreDe = (chapitres: Chapitre[], m: IdMatiere, n: number): string => nomDuChapitre(chapitres, m, n);
  // Les cartes d'une version du cours que je n'ai pas choisie n'apparaissent nulle part ici.
  const eveillees = (cartes: Carte[]): Carte[] => cartes.filter((c) => c.etat === 'active' && !dort(c.matiere, c.chapitre) && !tableau.endormie(c));

  // Chapitres qui ont des cartes, rangés par matière, dans l'ordre des numéros de fiche que je vois.
  const rang = (m: IdMatiere, n: number): number => { const c = trouverChapitre(lesDeuxVersions(), m, n); return c ? rangDe(c) : rangNumero(n); };
  const parMatiere = (actives: Carte[]): { m: IdMatiere; nom: string; numeros: number[] }[] => MATIERES.map((m) => ({ m: m.id, nom: m.court, numeros: [...new Set(actives.filter((c) => c.matiere === m.id).map((c) => c.chapitre))].sort((a, b) => rang(m.id, a) - rang(m.id, b)) })).filter((x) => x.numeros.length);

  // L'onglet sert à lancer des séances : ce qui est commencé, le J éclair, ce qui est à réviser aujourd'hui, puis tous les chapitres. La liste des cartes est à part.
  let matiereDepart: IdMatiere | null = null; // tant que je n'ai rien choisi : la première matière qui a des cartes à revoir
  let fenetreOuverte: string | null = null; // petite fenêtre d'un chapitre en plusieurs parties : rouverte après un redessin
  const fenetres = new Map<string, Fenetre>();
  function vueOnglet(chapitres: Chapitre[]): void {
    const { cartes, charge } = etatFlashcards();
    const actives = eveillees(cartes);
    ecran.append(entete('Flashcards', undefined, [h('a', { class: 'bouton', href: ANCRE_GERER, 'data-gerer-cartes': '' }, 'Gérer les cartes')]));
    if (!charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    for (const [id, b] of Object.entries(brouillons())) if (!cartes.some((c) => c.id === id && c.etat === 'active')) ecran.append(vueOrpheline(id, b)); // son chapitre n'a peut-être plus aucune carte
    if (!actives.length) {
      ecran.append(h('p', { class: 'vide', 'data-aucune-carte': '' }, 'Aucune flashcard pour l\'instant. Ouvre un chapitre dans l\'onglet Cours et touche « Créer les flashcards ».'), h('div', { class: 'actions' }, h('a', { class: 'bouton', href: '#/cours' }, 'Ouvrir l\'onglet Cours')));
      return;
    }
    const liste = parMatiere(actives).map((x) => ({ ...x, paquet: revision.matiere(x.m) }));
    matiereDepart ??= (liste.find((x) => x.paquet.dues.length + x.paquet.nouvelles.length > 0) ?? liste[0])?.m ?? null;
    ecran.append(h('div', { class: 'fc-haut' }, h('div', { class: 'fc-gauche' }, ...blocEclair(), ...blocCommence(chapitres)), blocAujourdhui(liste)),
      ...derniereReponse(), blocTous(chapitres, actives, liste), ...fenetres.size ? [...fenetres.values()].map((f) => f.element) : []);
  }

  // La séance commencée la plus récente en grand, les autres dessous : nom, avancée, « Reprendre ».
  function blocCommence(chapitres: Chapitre[]): HTMLElement[] {
    const enCours = revision.aReprendre();
    const nom = (s: typeof enCours[number]['seance']): string => (s.g === 'chapitre' ? `${titreDe(chapitres, s.m, s.c!)}${s.p !== null ? `, partie ${s.p}` : ''}` : matiere(s.m)!.court);
    const route = (s: typeof enCours[number]['seance']): RouteSeance => (s.g === 'chapitre' ? { g: 'chapitre', m: s.m, c: s.c!, p: s.p, onglet: true } : { g: 'matiere', m: s.m });
    const cle = (s: typeof enCours[number]['seance']): string => (s.g === 'chapitre' ? `${s.m}:${s.c}${s.p !== null ? `:${s.p}` : ''}` : s.m);
    const [premiere, ...autres] = enCours;
    if (!premiere) return [];
    const { faits, total } = premiere.place;
    const grand = h('section', { class: 'grand-bloc seance-commencee', 'data-a-reprendre': cle(premiere.seance), 'data-seance-commencee': '' },
      h('span', { class: 'detail' }, 'Séance commencée'), h('span', { class: 'bm-titre' }, nom(premiere.seance)), h('span', { class: 'detail' }, matiere(premiere.seance.m)!.court),
      h('div', { class: 'barre-avance' }, h('span', { class: 'piste', 'aria-hidden': 'true' }, h('span', { style: `width: ${total ? Math.round((100 * faits) / total) : 0}%` })), `${faits} sur ${total}`),
      boutonSeance(route(premiere.seance), 'Reprendre', '', 'principal', { 'data-reprendre-grand': '' }));
    const suite = autres.length ? [h('div', { class: 'autres-seances', 'data-autres-seances': '' }, ...autres.map((x) => h('div', { class: 'ligne-reprise paquet-jour', 'data-a-reprendre': cle(x.seance) },
      h('span', { class: 'detail' }, h('span', { class: 'paquet-titre' }, nom(x.seance)), matiere(x.seance.m)!.court), boutonSeance(route(x.seance), 'Reprendre', '', 'accent petit'))))] : [];
    return [grand, ...suite];
  }

  // Un bloc de matière par matière qui a des cartes aujourd'hui (dues, et jamais vues des parties commencées) ; toucher le bloc lance la séance.
  function blocAujourdhui(matieres: { m: IdMatiere; paquet: PaquetMatiere }[]): HTMLElement {
    const enCours = revision.aReprendre();
    const blocs: HTMLElement[] = [];
    for (const { m, paquet: { dues, nouvelles } } of matieres) {
      if (enCours.some(({ seance: s }) => s.g === 'matiere' && s.m === m)) continue; // sa séance est déjà à gauche
      const n = dues.length + nouvelles.length;
      if (!n) continue;
      const b = boutonSeance({ g: 'matiere', m }, 'Réviser', '', '', { 'data-reviser-matiere': m, 'data-paquet-jour': m });
      b.className = `bloc-matiere ${couleurDe(m)}`;
      b.replaceChildren(decor(m), h('span', { class: 'bm-ligne' }, h('span', { class: 'bm-icone' }, icone(iconeDeMatiere(m), 26)), h('span', { class: 'bm-nom', style: 'font-size: 17px' }, matiere(m)!.court)),
        h('span', { class: 'bm-bas' }, h('span', { class: 'bm-gros' }, String(n), h('small', {}, n > 1 ? 'cartes' : 'carte')),
          h('span', { class: 'bm-nb' }, nouvelles.length ? `${dues.length} à revoir, ${pluriel(nouvelles.length, 'nouvelle')}` : 'à revoir')));
      blocs.push(h('li', {}, b));
    }
    const rien = !blocs.length && !enCours.length;
    return h('section', { class: 'fc-droite', 'data-bloc-aujourdhui': String(blocs.length + enCours.length) }, h('h2', {}, 'À réviser aujourd\'hui'),
      rien ? h('div', { class: 'grand-bloc a-jour grand', 'data-a-jour': '' }, h('span', { class: 'coche-verte' }, icone('Check', 40)), h('strong', {}, 'Tu es à jour'), h('p', { class: 'revoir-texte' }, 'Aucune carte à revoir aujourd\'hui'))
        : blocs.length ? h('ul', { class: 'grille-3' }, ...blocs) : h('p', { class: 'detail' }, 'Le reste est dans la séance commencée.'),
      ...[...matieres.flatMap((x) => { const a = aPart(x.m, x.paquet.aPart); return a ? [a] : []; })]);
  }
  // Cartes jamais vues qui n'entrent pas dans « À réviser aujourd'hui » : comptées à part.
  function aPart(m: IdMatiere, n: number): HTMLElement | null {
    const vacances = revision.enVacances();
    return n ? h('p', { class: 'detail', 'data-a-part': m }, `${matiere(m)!.court}\u00a0: ${pluriel(n, 'nouvelle')} ${vacances ? `à partir du ${dateLisible(vacances[1] + 1, { day: 'numeric', month: 'long' })}, ou en révisant ${n > 1 ? 'leur' : 'son'} chapitre` : 'à part (chapitre ou partie pas encore commencé)'}.`) : null;
  }

  // « Tous les chapitres » : une puce par matière, puis ses chapitres en blocs. Un chapitre en plusieurs parties ouvre une petite fenêtre.
  function blocTous(chapitres: Chapitre[], actives: Carte[], liste: { m: IdMatiere; nom: string; numeros: number[]; paquet: PaquetMatiere }[]): HTMLElement {
    const m = matieresChoisies.onglet ?? matiereDepart;
    const x = liste.find((y) => y.m === m);
    const nombres: Partial<Record<IdMatiere, number>> = {};
    for (const y of liste) { const n = y.paquet.dues.length + y.paquet.nouvelles.length; if (n) nombres[y.m] = n; }
    return h('section', { class: 'fc-bas', 'data-bloc-chapitres': '' }, h('h2', {}, 'Tous les chapitres'),
      pucesMatieres(m, (v) => { matieresChoisies.onglet = v; avant = ''; maj(); }, { nombres }),
      x ? h('ul', { class: 'liste-4', 'data-chapitres-matiere': x.m }, ...x.numeros.map((n) => ligneChapitre(chapitres, x.m, n, actives.filter((c) => c.matiere === x.m && c.chapitre === n))))
        : h('p', { class: 'detail', 'data-aucune-carte-matiere': '' }, 'Aucune carte dans cette matière pour l\'instant.'));
  }
  // Toucher un chapitre lance sa séance, ou la reprend à la même carte ; en plusieurs parties : une petite fenêtre. Jamais la liste de ses cartes.
  function ligneChapitre(chapitres: Chapitre[], m: IdMatiere, n: number, cartes: Carte[]): HTMLElement {
    const visibles = cartes.filter((c) => estVisible(c, detailAffiche(etatFlashcards().reglages, m, n)));
    const signes = visibles.filter((c) => c.signe).length;
    const route = (p: number | null): RouteSeance => ({ g: 'chapitre', m, c: n, p, onglet: true });
    const x = revision.enCours({ g: 'chapitre', m, c: n, p: null });
    const parties = [...new Set(visibles.map((c) => c.partie))].sort((a, b) => a - b);
    const plusieurs = parties.length > 1;
    const ch = chapitres.find((y) => y.matiere === m && y.numero === n);
    const b = bouton('', () => (plusieurs ? undefined : lancerSeance(route(null))), `chap-bloc bloc-interieur ${couleurDe(m)}`, { 'data-lancer-chapitre': `${m}:${n}`, 'data-seance': x ? 'reprendre' : 'commencer', disabled: !visibles.length || base.lectureSeule !== null });
    b.append(numeroChapitre(ch ? ficheDe(ch) : String(lireNumero(n).fiche), m, ch ? infosChapitre(ch).fraicheur : null), h('span', { class: 'chap-textes' }, h('span', { class: 'chap-nom' }, titreDe(chapitres, m, n).replace(/^\S+\.\s/, '')),
      h('span', { class: 'chap-sous' }, h('span', { class: 'mention' }, visibles.length ? `${pluriel(visibles.length, 'carte')}${plusieurs ? `, ${parties.length} parties` : ''}` : 'aucune carte au niveau choisi'),
        signes ? h('span', { class: 'mention alerte-texte' }, `${signes} à vérifier`) : null, visibles.length && x ? h('span', { class: 'ligne-action' }, texteReprendre('', x.place)) : null)));
    if (!plusieurs) return h('li', {}, b);
    const lignes = parties.map((p) => {
      const r = route(p), nb = visibles.filter((c) => c.partie === p).length;
      const l = boutonSeance(r, 'Réviser', '', 'partie-ligne', { 'data-reviser-partie': String(p) });
      const y = revision.enCours({ g: 'chapitre', m, c: n, p });
      l.replaceChildren(h('span', {}, `Partie ${p}, ${pluriel(nb, 'carte')}`), h('span', { class: 'ligne-action' }, y ? texteReprendre('', y.place) : 'Réviser'));
      return l;
    });
    const tout = boutonSeance(route(null), 'Tout le chapitre', '', 'principal', { 'data-reviser-chapitre': `${m}:${n}` });
    tout.replaceChildren(`Tout le chapitre, ${pluriel(visibles.length, 'carte')}${x ? ` · ${texteReprendre('', x.place)}` : ''}`);
    const id = `${m}:${n}`;
    const w = fenetre(b, titreDe(chapitres, m, n), `chapitre:${id}`, [h('div', { class: 'deux-parties', 'data-parties-seance': '' }, tout, ...lignes)], (ouverte) => { fenetreOuverte = ouverte ? id : fenetreOuverte === id ? null : fenetreOuverte; });
    fenetres.set(id, w);
    return h('li', {}, b);
  }
  function blocEclair(): HTMLElement[] {
    const e = revision.eclair();
    if (e.etat === 'desactive') return [];
    const nom = 'm' in e ? matiere(e.m)!.court : '';
    const texte = e.etat === 'vacances' ? `Pas de J éclair pendant les vacances\u00a0: il reprend le ${dateLisible(revision.enVacances()![1] + 1)}.`
      : e.etat === 'repos' ? 'Jour de repos : pas de J éclair aujourd\'hui.'
      : e.etat === 'vide' ? 'Rien pour l\'instant : il reprend les cartes notées « Pas du tout » ou « Partiellement ».'
      : e.etat === 'fait' ? `${nom} : fait aujourd'hui.`
      : e.etat === 'pret' && e.veille ? `Colle demain, ${e.veille.map((m) => matiere(m)!.court).join(' et ')} : ${pluriel(e.cartes.length, 'carte')} de ses chapitres`
      : e.etat === 'pret' ? `${nom}, ${pluriel(e.cartes.length, 'carte')}` : `${nom} : séance commencée.`;
    const lance = e.etat === 'pret' || e.etat === 'encours';
    // Même haut et même hauteur que les blocs de matières, sous son propre titre (src/ecrans.css).
    return [h('div', { class: 'fc-eclair' }, h('h2', {}, 'J éclair'),
      h('section', { class: `grand-bloc eclair-bloc${'m' in e ? ` ${couleurDe(e.m)}` : ''}`, 'data-eclair': e.etat, 'data-eclair-matiere': 'm' in e ? e.m : undefined },
        h('div', { class: 'bm-ligne' }, h('span', { class: 'tuile t42 outil-cartes' }, icone('Zap', 22)), h('span', { class: 'detail' }, e.etat === 'pret' ? `${texte} · 20 min` : texte)),
        lance ? boutonSeance({ g: 'eclair' }, 'Lancer', 'le J éclair', 'accent', { 'data-reviser-eclair': '' }) : null))];
  }
  // Séance terminée puis app fermée : la dernière réponse s'annule aussi d'ici. Séance en cours : le bouton est dans la séance.
  function derniereReponse(): HTMLElement[] {
    const d = revision.annulable();
    const s = d && revision.seance(d.seance);
    if (!d || !s || s.fin === null) return [];
    const c = etatFlashcards().cartes.find((x) => x.id === d.carte)!;
    const route: RouteSeance = s.g === 'chapitre' ? { g: 'chapitre', m: s.m, c: s.c!, p: s.p, onglet: true } : s.g === 'matiere' ? { g: 'matiere', m: s.m } : s.g === 'j' ? { g: 'j', j: s.j! } : s.g === 'anatomie' ? { g: 'anatomie' } : { g: 'eclair' };
    return [h('div', { class: 'paquet-jour', 'data-derniere-reponse': '' }, texteCarte(c.recto, 'detail coupe', `Dernière réponse : ${COURTS_MAITRISE[d.niveau]} · `),
      bouton('Annuler la dernière réponse', async () => { if (await revision.annuler()) location.hash = ancreSeance(route); }, 'petit', { 'data-annuler-reponse': '' }))];
  }

  // « Gérer les cartes » : je choisis la matière, puis le chapitre dont je veux voir, modifier ou supprimer les cartes.
  let paquetChoisi: Paquet | undefined;
  function vueGerer(chapitres: Chapitre[]): void {
    const { cartes, charge } = etatFlashcards();
    const actives = eveillees(cartes);
    ecran.append(entete('Gérer les cartes', ['#/flashcards', 'Flashcards']), h('p', { class: 'detail' }, 'Choisis un chapitre pour voir, modifier ou supprimer ses cartes.'));
    if (!charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    if (!actives.length) { ecran.append(h('p', { class: 'vide', 'data-aucune-carte': '' }, 'Aucune flashcard pour l\'instant.')); return; }
    const liste = parMatiere(actives);
    const x = liste.find((y) => y.m === matieresChoisies.gerer) ?? liste[0]!;
    ecran.append(pucesMatieres(x.m, (v) => { matieresChoisies.gerer = v; avant = ''; maj(); }, { seulement: liste.map((y) => y.m) }),
      h('ul', { class: 'grille-2', 'data-chapitres': '' }, ...x.numeros.map((n) => {
        const ch = chapitres.find((y) => y.matiere === x.m && y.numero === n), nb = actives.filter((c) => c.matiere === x.m && c.chapitre === n).length;
        return h('li', {}, h('a', { class: `chap-bloc bloc-interieur ${couleurDe(x.m)}`, href: ancreFiltre('flashcards', { matiere: x.m, chapitre: n }), 'data-cartes-chapitre': `${x.m}:${n}` },
          numeroChapitre(ch ? ficheDe(ch) : String(lireNumero(n).fiche), x.m, ch ? infosChapitre(ch).fraicheur : null),
          h('span', { class: 'chap-textes' }, h('span', { class: 'chap-nom chapitre-titre' }, titreDe(chapitres, x.m, n).replace(/^\S+\.\s/, '')), h('span', { class: 'chap-sous' }, h('span', { class: 'mention' }, pluriel(nb, 'carte'))))));
      })));
  }
  function vueCarte(c: Carte, chapitre: Chapitre | undefined): HTMLElement {
    const li = h('li', { class: 'flashcard', 'data-carte': c.id });
    const f = etatCours().fichiersSuivis.find((x) => x.id === c.source.fichier);
    const lieu = lieuDeLaSource(c.source, chapitre, etatCours().fichiersSuivis, generationDe(c.matiere, c.chapitre) ?? undefined);
    const total = f?.identification?.partie.total;
    const source = `${chapitre?.titre ?? nomChapitre(c.chapitre)}, partie ${c.partie}${total ? `/${total}` : ''}, édition ${c.source.edition}`;
    const href = lieu ? ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.chapitre, ...lieu }) : '';
    const voir = (): HTMLElement => {
      const a = h('a', { class: 'lien', href, 'data-voir-cours': '' }, `page ${lieu!.page}, voir dans le cours`);
      a.addEventListener('click', () => { if (!location.hash.startsWith('#/cours')) partirLire(href, { texte: 'Flashcards', ancre: location.hash }); });
      return a;
    };
    const lire = (): void => {
      li.replaceChildren(...[
        h('div', { class: 'flashcard-marques' },
          c.etoiles ? h('span', { class: 'etoiles', 'aria-label': `Tombée ${c.etoiles} fois au concours`, 'data-etoiles': String(c.etoiles) }, etoiles(c.etoiles)) : null,
          c.signe ? h('span', { class: 'mention alerte-texte', 'data-signe': c.signe }, `${c.signe === 'douteuse' ? 'Douteuse' : 'À vérifier'}${c.raison ? ` : ${c.raison}` : ''}`) : null,
          h('span', { class: 'mention' }, NOMS_DETAILS[c.detail]), maitrise(c.id)),
        texteCarte(c.recto, 'flashcard-recto'), texteCarte(c.verso, 'flashcard-verso'),
        h('div', { class: 'flashcard-pied' },
          h('span', { class: 'detail', 'data-source': '' }, `${source} · `, lieu ? voir() : 'page à vérifier', c.modele ? h('span', { 'data-modele-carte': c.modele }, ` · écrite par ${nomDuModele(c.modele)}`) : null),
          h('span', { class: 'actions' }, bouton('Modifier', modifier, 'petit', { 'data-modifier': '' }),
            bouton('Supprimer', async () => { message = 'Carte supprimée. Elle reste récupérable 30 jours dans Réglages > Sauvegardes et données.'; await supprimerCarte(c.id); maj(); }, 'petit', { 'data-supprimer': '' }))),
      ]);
    };
    const modifier = (): void => {
      const deja = ouvertes.has(c.id);
      ouvertes.add(c.id);
      const editeur = editeurCarte(c, { changee: () => { avant = ''; maj(); }, fin: (enregistree) => { if (enregistree) message = ''; ouvertes.delete(c.id); avant = ''; maj(); } });
      li.replaceChildren(...editeur.noeuds);
      if (!deja) editeur.focus();
    };
    if (ouvertes.has(c.id)) modifier(); else lire();
    return li;
  }
  // Ma carte a été supprimée ou remplacée (« Refaire les cartes », autre appareil) avant que j'enregistre : mon texte reste lisible.
  const vueOrpheline = (id: string, b: Brouillon): HTMLElement => h('div', { class: 'flashcard', 'data-brouillon-orphelin': '' },
    h('p', { class: 'message alerte-texte' }, 'Tu modifiais une carte qui a été supprimée ou remplacée depuis. Ton texte n\'est pas perdu : copie-le ici, ou restaure la carte dans Réglages > Sauvegardes et données.'),
    h('div', { class: 'flashcard-recto' }, b.recto), h('div', { class: 'flashcard-verso' }, b.verso),
    h('div', { class: 'actions' }, bouton('Effacer ce texte', () => { garderBrouillon(id, null); ouvertes.delete(id); avant = ''; maj(); }, 'petit')));

  function vueChapitre(chapitres: Chapitre[], m: IdMatiere, n: number): void {
    const c = chapitres.find((x) => x.matiere === m && x.numero === n);
    const { reglages, charge } = etatFlashcards();
    ecran.append(entete(titreDe(chapitres, m, n), [ANCRE_GERER, 'Gérer les cartes']));
    ecran.append(h('p', { class: 'detail' }, `${matiere(m)!.court} · `, h('a', { class: 'lien', href: `#/cours/${m}/${n}`, 'data-page-chapitre': '' }, 'Page du chapitre')));
    if (message) ecran.append(h('p', { class: 'message', role: 'status', 'data-message-cartes': '' }, message));
    if (!charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    if (dort(m, n)) {
      ecran.append(h('p', { class: 'message', 'data-en-sommeil': '' }, 'Ces cartes sont en sommeil : ta fiche principale est celle d\'une autre année. Rien n\'est effacé. Pour les retrouver, change de fiche principale dans ', h('a', { class: 'lien', href: '#/reglages/cours' }, 'Réglages > Mes cours et le Drive'), '.'));
      return;
    }
    const detail = detailAffiche(reglages, m, n);
    const toutes = cartesDe(m, n).filter((x) => x.etat === 'active');
    const actives = toutes.filter((x) => !tableau.endormie(x));
    const note = dormantes(toutes.length - actives.length);
    if (note) ecran.append(note);
    for (const [id, b] of Object.entries(brouillons())) if (b.matiere === m && b.chapitre === n && !toutes.some((x) => x.id === id)) ecran.append(vueOrpheline(id, b));
    if (!actives.length && note) return;
    if (!actives.length) {
      ecran.append(h('p', { class: 'vide', 'data-aucune-carte': '' }, generationDe(m, n)?.travail ? 'Les cartes de ce chapitre sont en préparation : elles apparaissent ici après leur relecture.' : 'Aucune flashcard pour ce chapitre. Ouvre la page du chapitre et touche « Créer les flashcards ».'));
      return;
    }
    const cachees = actives.filter((x) => !estVisible(x, detail) && !ouvertes.has(x.id)).length;
    ecran.append(h('p', { class: 'detail', 'data-niveau-affiche': String(detail) }, `Niveau affiché : ${NOMS_DETAILS[detail]} (réglable dans la page du chapitre).`));
    if (cachees) ecran.append(h('div', { class: 'actions' }, bouton(masquees ? 'Cacher les cartes hors du niveau choisi' : `Voir aussi ${cachees > 1 ? `les ${cachees} cartes masquées` : 'la carte masquée'}`, () => { masquees = !masquees; avant = ''; maj(); }, 'petit', { 'data-voir-masquees': '' })));
    const montrees = actives.filter((x) => masquees || estVisible(x, detail) || ouvertes.has(x.id));
    const ordre: Paquet[] = ['formules', 'cours', 'projections', 'fonctions'];
    const prevus = paquetsDe(profilDe(reglages, m, n));
    const presents = ordre.filter((p) => montrees.some((x) => x.paquet === p));
    // Formules et Cours : de vrais segments avec leur nombre de cartes, une liste à la fois.
    if (presents.length && !presents.includes(paquetChoisi!)) paquetChoisi = presents[0];
    if (presents.length > 1 || (presents.length === 1 && prevus.length > 1)) ecran.append(segments(presents.map((p) => ({ valeur: p, texte: NOMS_PAQUETS[p], nombre: montrees.filter((x) => x.paquet === p).length, attrs: { 'data-paquet': p } })), paquetChoisi!, (v) => { paquetChoisi = v; avant = ''; maj(); }, 'Paquet de cartes'));
    for (const p of presents) {
      if (p !== paquetChoisi) continue;
      ecran.append(h('ul', { class: 'flashcards', 'data-paquet-liste': p }, ...trierCartes(montrees.filter((x) => x.paquet === p)).map((x) => vueCarte(x, c))));
    }
    // Une carte en cours de modification dans un autre paquet reste à l'écran : jamais cachée par le choix du segment.
    const ailleurs = montrees.filter((x) => x.paquet !== paquetChoisi && ouvertes.has(x.id));
    if (ailleurs.length) ecran.append(h('ul', { class: 'flashcards', 'data-paquet-ouvertes': '' }, ...ailleurs.map((x) => vueCarte(x, c))));
    if (!montrees.length) ecran.append(h('p', { class: 'vide' }, 'Aucune carte à ce niveau de détail.'));
  }

  function maj(): void {
    const e = etatFlashcards();
    const fichiers = etatCours().fichiersSuivis;
    const ou = filtre && { ...filtre, chapitre: chapitreMontre(filtre.matiere, filtre.chapitre) }; // réuni à un autre depuis (« C'est le même cours »)
    const k = JSON.stringify([e.charge, e.reglages, ou ? cartesDe(ou.matiere, ou.chapitre) : e.cartes.map((c) => [c.id, c.etat, c.signe]), revision.version, revision.aujourdhui(), e.vacances, e.intervalles, e.jEclair, base.lectureSeule, message, etatCours().modelesDispo.length, etatCours().choixVersions, etatCours().liens, fichiers.map((f) => [f.id, f.md5, f.identification?.titre]), ou ? !!generationDe(ou.matiere, ou.chapitre)?.travail : 0, tableau.version]);
    if (k === avant) return;
    avant = k;
    vider(ecran);
    for (const f of fenetres.values()) f.nettoyer();
    fenetres.clear();
    const chapitres = lesDeuxVersions(); // chaque version sous son propre numéro : jamais le titre de l'autre
    if (ou) vueChapitre(chapitres, ou.matiere, ou.chapitre);
    else if (gerer) vueGerer(chapitres);
    else vueOnglet(chapitres);
    if (fenetreOuverte) fenetres.get(fenetreOuverte)?.ouvrir();
  }
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const minute = setInterval(prudent.redessiner, 60_000); // le jour change à 4 h, l'écran resté allumé
  const arrets = [surChangementFlashcards(prudent.redessiner), surChangementCours(prudent.redessiner), prudent.nettoyer, () => clearInterval(minute)];
  return { element: ecran, nettoyer: () => { arrets.forEach((f) => f()); for (const f of fenetres.values()) f.nettoyer(); } };
}

// ---- réglages (sections 13.1 et 13.2) ---------------------------------------------------------------------------------------------
const DETAILS: Detail[] = [1, 2, 3];
const cran = (d: Detail): string => String(d);
let matiereReglee: IdMatiere = 'biomarqueurs'; // celle dont le niveau est montré dans la petite fenêtre
export function blocReglagesFlashcards(): Bloc {
  const b = bloc('flashcards', () => etatFlashcards().reglages, () => {
    const { reglages: r } = etatFlashcards();
    const m = matiereReglee, choisi = r.matieres[m];
    const niveau = (texte: string, oui: boolean, valeur: string, poser: () => Promise<unknown>): HTMLElement => bouton(texte, async () => { if (await enregistrement(poser())) { montrerFenetre(null); b.refaire(); } }, 'choix-niveau', { 'aria-pressed': String(oui), 'data-niveau-matiere': valeur });
    return [
      panneauExplique('detail-general', 'Cartes affichées', segments(DETAILS.map((d) => ({ valeur: cran(d), texte: NOMS_DETAILS[d] })), cran(r.detail), (v) => { void enregistrement(modifierReglagesFlashcards((x) => { x.detail = Number(v) as Detail; })).then((ok) => { if (!ok) b.refaire(); }); }, 'Niveau de détail général', { class: 'segments plein', 'data-curseur': 'general' }),
        h('div', { class: 'g4 matieres', 'data-reglage': 'detail-matieres' }, ...MATIERES.map((x) => caseBouton({ nom: NOM_PUCE[x.id], sous: r.matieres[x.id] ? NOMS_DETAILS[r.matieres[x.id]!] : 'comme en haut', classe: `mat ${couleurDe(x.id)}`, tuile: tuile(iconeDeMatiere(x.id), 'var(--c)'), ouvre: 'detail-matiere', attrs: { 'data-detail-matiere': x.id }, appui: () => { matiereReglee = x.id; b.refaire(); } })))),
      fenetreReglage({ id: 'detail-matiere', titre: matiere(m)!.court, contenu: [explication('detail-matieres'), h('div', { class: 'fen-liste', role: 'group', 'aria-label': `Niveau de détail, ${matiere(m)!.court}` },
        niveau(`Comme en haut (${NOMS_DETAILS[r.detail]})`, !choisi, 'general', () => modifierReglagesFlashcards((x) => { delete x.matieres[m]; })),
        ...DETAILS.map((d) => niveau(NOMS_DETAILS[d], choisi === d, cran(d), () => modifierReglagesFlashcards((x) => { x.matieres[m] = d; }))))] }),
    ];
  });
  return b;
}
// Le même réglage à deux endroits : rubriques « Flashcards » et « Fonctions ».
export const blocEclairReglage = (): Bloc => bloc('j-eclair', () => etatFlashcards().jEclair, () => [caseCommande({ nom: 'J éclair', sous: '20 min par jour', icone: 'Zap', couleur: '#e9c06a', reglage: 'j-eclair' }, interrupteur('J éclair', etatFlashcards().jEclair, (v) => enregistrement(reglerEclair(v)), { 'data-j-eclair': '' }))]);
export const blocRelecture = (): Bloc => bloc('relecture', () => etatFlashcards().relecture, () => [caseCommande({ nom: 'Relecture des cartes', sous: 'par Gemini', icone: 'Check', couleur: '#64b994', reglage: 'relecture-cartes' },
  interrupteur('Relecture automatique des cartes par Gemini', etatFlashcards().relecture, (v) => enregistrement(reglerRelecture(v)), { 'data-relecture': '' }))]);
// « Valeurs par défaut » d'une rubrique : true si quelque chose a changé (les curseurs réglés chapitre par chapitre sont gardés).
export async function remettreParDefaut(rubrique: string): Promise<boolean> {
  const e = etatFlashcards();
  const d = reglagesFlashcardsParDefaut();
  if (rubrique === 'flashcards') {
    const rythme = await remettreRevisionParDefaut(rubrique);
    if (e.reglages.detail === d.detail && !Object.keys(e.reglages.matieres).length) return rythme;
    await modifierReglagesFlashcards((r) => { r.detail = d.detail; r.matieres = {}; });
    return true;
  }
  if (rubrique === 'planning') return remettreRevisionParDefaut(rubrique);
  if (rubrique === 'fonctions') {
    if (e.relecture && e.jEclair && e.cartesAvance) return false;
    if (!e.relecture) await reglerRelecture(true);
    if (!e.jEclair) await reglerEclair(true);
    if (!e.cartesAvance) await reglerAvance(true);
    return true;
  }
  if (rubrique === 'compte') return remettreGeminiParDefaut();
  if (rubrique === 'cours') return remettreMatieresParDefaut();
  return false;
}
// Une corbeille : une case avec son nombre, et sa petite fenêtre, qui reste ouverte même quand tout est restauré.
interface Supprimee { nom: Node | string; sous: string; attrs: Record<string, string>; restaurer: () => void | Promise<unknown> }
function blocSupprimees(id: string, titre: string, couleur: string, vide: string, lire: () => Promise<Supprimee[]>): Bloc {
  const zone = h('div', { class: 'zone-cases', 'data-bloc': id });
  let vivant = true;
  const montrer = (l: Supprimee[] | null): void => remplacer(zone,
    caseBouton({ nom: titre, sous: l === null ? 'lecture…' : l.length ? `${l.length}, gardé${id === 'corbeille' ? 'e' : ''}${l.length > 1 ? 's' : ''} 30 jours` : 'aucun'.concat(id === 'corbeille' ? 'e' : ''), icone: 'Trash2', couleur, ouvre: id, attrs: { 'data-voir-corbeille': id } }),
    fenetreReglage({ id, titre, contenu: [explication(id), l?.length ? h('div', { class: 'fen-liste' }, ...l.map((x) => h('div', { class: 'case', ...x.attrs }, h('div', { class: 'case-texte' }, h('div', { class: 'case-nom deux-lignes' }, x.nom), h('small', {}, x.sous)), bouton('Restaurer', x.restaurer)))) : rien(vide)] }));
  const dessiner = async (): Promise<void> => { const l = await lire(); if (vivant) montrer(l); };
  const lancer = (): void => void dessiner().catch((e) => consigner('corbeille', e));
  montrer(null);
  lancer();
  const arret = surChangementFlashcards(lancer);
  return { element: zone, nettoyer: () => { vivant = false; arret(); } };
}
const leJour = (ms: number): string => new Date(ms).toLocaleDateString('fr-FR');
// Cours supprimés du tableau de suivi (étape 12), avec leurs J.
export const blocCorbeilleTableau = (): Bloc => blocSupprimees('corbeille-tableau', 'Cours supprimés', '#ff9f8c', 'Aucun cours supprimé.', async () => (await tableau.supprimees()).map((x) => {
  const faits = x.jours.filter((j) => j.etat === 'fait').length;
  return { nom: x.enregistrement.titre, attrs: { 'data-ligne-supprimee': x.idOrigine }, sous: `${matiere(x.enregistrement.m)?.court ?? ''}, cours du ${isoDe(x.enregistrement.j0).slice(5).split('-').reverse().join('/')}, ${faits} J fait${faits > 1 ? 's' : ''}, supprimé le ${leJour(x.date).slice(0, 5)}`,
    restaurer: () => tableau.restaurer(x.id).catch((e) => { throw new Error(`Pas restauré : ${e instanceof Error ? e.message : 'réessaie.'}`); }) };
}));
// Colles et séances supprimées du tutorat (étape 13 bis).
export const blocCorbeilleTutorat = (): Bloc => blocSupprimees('corbeille-tutorat', 'Tutorat supprimé', '#b7a6f7', 'Aucun créneau supprimé.', async () => (await tutorat.supprimes()).map((x) => ({
  nom: titreTutorat(x.creneau), attrs: { 'data-tutorat-supprime': x.creneau.id }, sous: `${dateLisible(x.creneau.jour)}, ${heuresTutorat(x.creneau)}, supprimé le ${leJour(x.date).slice(0, 5)}`,
  restaurer: () => tutorat.restaurer(x.cle),
})));
// Corbeille (section 13.2, « Sauvegardes et données ») : cartes supprimées depuis moins de 30 jours.
export const blocCorbeille = (): Bloc => blocSupprimees('corbeille', 'Cartes supprimées', '#ff9cc9', 'Aucune carte supprimée.', async () => (await cartesSupprimees()).map((x) => ({
  nom: texteCarte(x.carte.recto, 'coupe'), attrs: { 'data-supprimee': x.carte.id }, sous: `${matiere(x.carte.matiere)?.court ?? ''}, ${nomChapitre(x.carte.chapitre).toLowerCase()}, supprimée le ${leJour(x.date)}`, restaurer: () => restaurerCarte(x.cle),
})));
