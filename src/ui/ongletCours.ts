// Onglet Cours (étape 5, sections 7.1 à 7.4) : liste des matières, page d'une matière (chapitres, vidéos à classer, fonds de schéma
// en anatomie), page d'un chapitre (cartes et parties : ui/flashcards.ts ; options, vidéos rattachées, raccourcis, fichiers d'origine) et lecteur PDF.
// Tout texte venu du Drive, d'un PDF ou de moi s'affiche avec textContent, jamais comme du HTML (section 2.4).
import { ficheDe, fichePrincipale, nomDuChapitre, NOUVELLE_PAS_LUE, nouvellePasLue, trouverChapitre, type Chapitre, type FichierSuivi } from '../domain/chapitres';
import {
  aDesFonds, chapitresDe, dateCourte, editionMontree, fichiersDuChapitre, fondsDeMatiere, fondsDuChapitre, lienDrive, libelleEdition, nombreDeFonds, nomLisible, nomTelechargement,
  ouvrirChapitre, routeChapitre, sectionsDeMatiere, videosDeMatiere,
} from '../domain/cours';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, MATIERES, matiere, type IdMatiere } from '../domain/matieres';
import { ancreCours, ancreFiltre, type RouteCours } from '../domain/routes';
import { nomChapitre } from '../domain/versions';
import { chapitreRegarde, chapitres as chapitresMontres, etatCours, lesDeuxVersions, modifierFichier, retenirAnnee, surChangementCours } from '../services/cours';
import { consigner } from '../services/journal';
import { apercuDuFond, lecture } from '../services/lectureCours';
import { ErreurLecture } from '../services/lecturePdf';
import { h, vider } from './dom';
import { blocFlashcards } from './flashcards';
import { retourSeance } from './seance';
import { redessinPrudent } from './redessin';
import { icone } from './icones';
import { partager, preparerPdf } from './partage';
import { blocVersion } from './versionCours';
import { blocMemeCours } from './memeCours';
import { fenetre, type Fenetre } from './fenetre';
import { couleurDe, tuileMatiere, tuileOutil, type Outil } from './tuile';

export interface EcranCours { element: HTMLElement; nettoyer: () => void }
const titreChapitre = (c: Chapitre): string => `${ficheDe(c)}. ${c.titre}`; // l'année est à côté (`libelleEdition`)
const lien = (route: RouteCours, contenu: (Node | string | null)[], attrs: Record<string, string> = {}): HTMLAnchorElement => h('a', { href: ancreCours(route), ...attrs }, ...contenu);
const routeMatiere = (m: IdMatiere): RouteCours => ({ vue: 'matiere', matiere: m, chapitre: null, fichier: null, page: 1 });
const routeFonds = (m: IdMatiere): RouteCours => ({ vue: 'fonds', matiere: m, chapitre: null, fichier: null, page: 1 });

// Ce qui change l'affichage : sans changement, rien n'est redessiné (une saisie en cours n'est jamais interrompue).
function signature(f: FichierSuivi[]): string {
  return f.map((x) => [x.id, x.statut, x.genre, x.matiere, x.disparu, x.nomAffiche, x.rattache, x.md5, x.modifie, x.nom, x.identification?.numero, x.identification?.titre, x.identification?.partie.n, x.dernierePartie, x.identification?.edition, x.pages?.length, x.couverture, nouvellePasLue(x)].join('|')).join('\n');
}

export function ecranCours(route: RouteCours | undefined): EcranCours {
  const ecran = h('section', { class: 'ecran ecran-cours', 'data-ecran': 'cours' });
  let nettoyerVue: (() => void) | null = null;
  let sig = '';
  let absente: { charge: boolean } | null = null; // lecteur sans sa fiche : la liste n'était pas encore lue (app rouverte sur cette page), ou elle n'y est plus
  let saisie = false; // un nom en cours de saisie : pas de redessin
  let fenetreOuverte: string | null = null; // petite fenêtre de la page d'un chapitre : rouverte après un redessin
  const fenetres = new Map<string, Fenetre>();
  let chapitres: Chapitre[] = [];
  let fichiers: FichierSuivi[] = [];
  const arretsObservateurs: (() => void)[] = []; // tout ce qu'il faut arrêter avant de redessiner (observateurs, préparations, lecteur)

  const entete = (titre: string, retour: { route: RouteCours | null; texte: string } | null, plus: (Node | string | null)[] = []): HTMLElement => h('header', { class: 'entete' },
    h('div', { class: 'entete-titre' },
      retour ? h('a', { class: 'retour', href: retour.route ? ancreCours(retour.route) : '#/cours', 'data-retour': '' }, icone('ChevronLeft', 18), retour.texte) : null,
      h('h1', {}, titre), ...plus),
    h('a', { class: 'bouton-icone', href: '#/reglages/fonctions/cours', 'aria-label': 'Réglages de l\'onglet Cours', title: 'Réglages de l\'onglet Cours' }, icone('Settings', 18)));
  const pasDeFiches = (): HTMLElement => h('p', { class: 'vide' }, 'Aucune fiche pour l\'instant. Suis ton dossier de cours (Réglages > Compte et Gemini, puis Mes cours et le Drive) et touche « Actualiser » : les fiches apparaissent ici.');

  // ---- 1. liste des matières ----------------------------------------------------------------------------------------------
  function vueMatieres(): void {
    ecran.append(entete('Cours', null), h('ul', { class: 'matieres', 'data-matieres': '' },
      ...MATIERES.map((m) => h('li', {}, h('a', { class: 'carte-matiere', href: `#/cours/${m.id}`, 'data-matiere': m.id }, m.court)))));
    if (!chapitres.length) ecran.append(pasDeFiches());
  }

  // ---- 2. page d'une matière ----------------------------------------------------------------------------------------------
  const onglets = (m: IdMatiere, actif: 'chapitres' | 'fonds'): HTMLElement => h('nav', { class: 'sous-onglets', 'aria-label': 'Parties de la matière' },
    h('a', { href: ancreCours(routeMatiere(m)), 'aria-current': actif === 'chapitres' ? 'page' : undefined, 'data-sous-onglet': 'chapitres' }, 'Chapitres'),
    h('a', { href: ancreCours(routeFonds(m)), 'aria-current': actif === 'fonds' ? 'page' : undefined, 'data-sous-onglet': 'fonds' }, `Fonds de schéma (${nombreDeFonds(fichiers, m)})`));

  function ligneChapitre(c: Chapitre): HTMLElement {
    const marques = [
      c.incomplete === true ? h('span', { class: 'mention', 'data-incomplete': '' }, 'incomplète') : null,
      c.parties.length > 1 ? h('span', { class: 'mention' }, `${new Set(c.parties.map((p) => p.n)).size} parties`) : null,
      libelleEdition(c) ? h('span', { class: 'mention' }, libelleEdition(c)!) : null,
      c.choix && !fichePrincipale(c) ? h('span', { class: 'mention', 'data-version-a-choisir': '' }, 'fiche principale à cocher') : null,
      c.aVerifier.length ? h('span', { class: 'mention alerte-texte', 'data-a-verifier-cours': '' }, 'à vérifier') : null,
    ];
    return h('li', {}, lien(ouvrirChapitre(c), [h('span', { class: 'chapitre-titre' }, titreChapitre(c)), ...marques], { class: 'ligne-chapitre', 'data-chapitre-cours': String(c.numero) }));
  }

  function vueMatiere(m: IdMatiere): void {
    const info = matiere(m)!;
    ecran.append(entete(info.court, { route: null, texte: 'Cours' }));
    if (aDesFonds(m)) ecran.append(onglets(m, 'chapitres'));
    const sections = sectionsDeMatiere(m, chapitres);
    if (!sections.length) ecran.append(pasDeFiches());
    for (const s of sections) {
      if (s.titre) ecran.append(h('h2', { class: 'groupe' }, s.titre));
      ecran.append(h('ul', { class: 'liste-chapitres', 'data-chapitres': '' }, ...s.chapitres.map(ligneChapitre)));
    }
    const v = videosDeMatiere(fichiers, m, chapitres);
    if (v.aClasser.length) {
      ecran.append(h('h2', { class: 'groupe' }, 'Vidéos'), h('p', { class: 'detail' }, 'Vidéos pas encore classées. Donne-leur un nom lisible (ce nom ne vaut que dans le site) et rattache-les à un chapitre.'),
        h('ul', { class: 'liste-videos', 'data-videos': '' }, ...v.aClasser.map((f) => ligneVideo(f, chapitresDe(chapitres, m)))));
    }
  }

  // ---- vidéos : nom lisible, rattachement ----------------------------------------------------------------------------------
  async function enregistrer(f: FichierSuivi, patch: Partial<FichierSuivi>): Promise<void> {
    try {
      await modifierFichier(f, patch);
    } catch (e) {
      consigner('onglet Cours', e);
      ecran.prepend(h('p', { class: 'message alerte-texte', role: 'alert' }, e instanceof Error ? e.message : 'Enregistrement impossible.'));
    }
  }
  // Champ du nom lisible, avec « Enregistrer » et « Annuler », à la place de ce que `zone` montrait ; `afficher` le remet.
  function saisirNom(f: FichierSuivi, zone: HTMLElement, afficher: () => void): void {
    saisie = true;
    vider(zone);
    const champ = h('input', { class: 'champ', type: 'text', value: nomLisible(f), 'aria-label': 'Nom lisible', 'data-champ-nom': '', maxlength: '200' });
    const ok = h('button', { class: 'bouton accent petit', type: 'button', 'data-enregistrer-nom': '' }, 'Enregistrer');
    const non = h('button', { class: 'bouton petit', type: 'button', 'data-annuler-nom': '' }, 'Annuler');
    const valider = (): void => { const v = champ.value.replace(/\s+/g, ' ').trim(); saisie = false; void enregistrer(f, { nomAffiche: v || null }).then(afficher); }; // vide : retour au nom du fichier
    ok.addEventListener('click', valider);
    non.addEventListener('click', afficher);
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') valider(); else if (e.key === 'Escape') afficher(); });
    zone.append(champ, ok, non);
    champ.focus();
    champ.select();
  }
  // Nom d'un fichier avec son bouton « Renommer » (saisie sur place).
  function nomRenommable(f: FichierSuivi, classe: string): HTMLElement {
    const zone = h('span', { class: `nom-renommable ${classe}` });
    const afficher = (): void => {
      saisie = false;
      majSiBesoin(); // les mises à jour reçues pendant la saisie
      vider(zone);
      const b = h('button', { class: 'bouton petit', type: 'button', 'data-renommer': '', 'aria-label': `Renommer « ${nomLisible(f)} »` }, 'Renommer');
      b.addEventListener('click', () => saisirNom(f, zone, afficher));
      zone.append(h('span', { class: 'nom', 'data-nom': '' }, nomLisible(f)), b);
    };
    afficher();
    return zone;
  }
  function ligneVideo(f: FichierSuivi, cibles: Chapitre[]): HTMLElement {
    const ouvrir = h('a', { class: 'bouton petit', href: lienDrive(f.drive), target: '_blank', rel: 'noopener noreferrer', 'data-ouvrir-drive': '' }, icone('ExternalLink', 15), 'Ouvrir dans Drive');
    const sel = h('select', { class: 'champ petit', 'aria-label': `Rattacher « ${nomLisible(f)} » à un chapitre`, 'data-rattacher': '' },
      h('option', { value: '', selected: true }, 'Rattacher à un chapitre…'), ...cibles.map((c) => h('option', { value: String(c.commun ?? c.numero) }, nomDuChapitre(chapitres, c.matiere, c.numero))));
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      sel.blur(); // choix fait : un menu qui garde le curseur retiendrait le dessin (`redessinPrudent`), et la vidéo ne bougerait pas
      void enregistrer(f, { rattache: Number(sel.value) });
    });
    return h('li', { class: 'ligne-video', 'data-video': f.id }, h('span', { class: 'icone-video' }, icone('Video', 18)), nomRenommable(f, 'nom-video'), h('span', { class: 'date-video' }, dateCourte(f.modifie)), h('span', { class: 'actions-video' }, ouvrir, sel));
  }

  // ---- 3. fonds de schéma (anatomie) ---------------------------------------------------------------------------------------
  const urlsApercu: string[] = [];
  function carteFond(f: FichierSuivi): HTMLElement {
    const image = h('div', { class: 'apercu', 'data-apercu': '' }, icone('FileText', 28));
    const route: RouteCours = { vue: 'lecteur', matiere: f.matiere!, chapitre: null, fichier: f.id, page: 1 };
    // L'aperçu est fabriqué quand la carte arrive à l'écran, un à la fois (mémoire des canvas de Safari).
    const voir = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      voir.disconnect();
      void apercuDuFond(f).then((octets) => {
        if (!octets || !image.isConnected) return;
        const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: 'image/jpeg' }));
        urlsApercu.push(url);
        const img = h('img', { src: url, alt: `Aperçu de « ${nomLisible(f)} »`, class: 'apercu-image' });
        vider(image);
        image.append(img);
        image.setAttribute('data-pret', '');
      });
    });
    voir.observe(image);
    arretsObservateurs.push(() => voir.disconnect());
    return h('li', { class: 'carte-fond', 'data-fond': f.id },
      lien(route, [image], { class: 'carte-fond-lien', 'aria-label': `Ouvrir « ${nomLisible(f)} »`, 'data-ouvrir-fond': '' }),
      nomRenommable(f, 'nom-fond'));
  }
  function vueFonds(m: IdMatiere): void {
    const info = matiere(m)!;
    ecran.append(entete(info.court, { route: null, texte: 'Cours' }), onglets(m, 'fonds'));
    const groupes = fondsDeMatiere(fichiers, m, chapitres);
    if (!groupes.length) ecran.append(h('p', { class: 'vide' }, 'Aucun fond de schéma pour cette matière pour l\'instant. Ils arrivent avec « Actualiser » (Réglages > Mes cours et le Drive).'));
    for (const g of groupes) {
      ecran.append(h('h2', { class: 'groupe', 'data-groupe-fonds': g.chapitre ? String(g.chapitre.numero) : 'autres' }, g.chapitre ? titreChapitre(g.chapitre) : 'Autres'),
        h('ul', { class: 'cartes-fonds' }, ...g.fonds.map(carteFond)));
    }
  }

  // ---- 4. page d'un chapitre ----------------------------------------------------------------------------------------------
  // Une petite fenêtre ouverte le reste quand la page se redessine (fiche arrivée, vidéo renommée).
  function petiteFenetre(declencheur: HTMLElement, titre: string, id: string, contenu: Node[], sousLeBouton = false): Fenetre {
    const f = fenetre(declencheur, titre, id, contenu, (ouverte) => { fenetreOuverte = ouverte ? id : null; }, sousLeBouton);
    arretsObservateurs.push(f.nettoyer);
    fenetres.set(id, f);
    return f;
  }
  // Vidéo rattachée : un appui l'ouvre dans le Drive ; « … » pour la renommer ou la remettre dans la matière.
  function blocVideo(f: FichierSuivi, seule: boolean): HTMLElement {
    const li = h('li', { class: `video-chapitre${seule ? ' seule' : ''}`, 'data-video': f.id });
    const afficher = (): void => {
      saisie = false;
      majSiBesoin();
      const plus = h('button', { class: 'bouton icone', type: 'button', 'data-plus-video': '', 'aria-label': `Renommer ou déplacer « ${nomLisible(f)} »` }, icone('Ellipsis', 20));
      const renommer = h('button', { class: 'bouton', type: 'button', 'data-renommer': '', 'aria-label': `Renommer « ${nomLisible(f)} »` }, icone('Pencil', 18), 'Renommer');
      const detacher = h('button', { class: 'bouton', type: 'button', 'data-detacher': '' }, 'Remettre dans la matière');
      const w = petiteFenetre(plus, nomLisible(f), `video:${f.id}`, [h('div', { class: 'pile' }, renommer, detacher)]);
      renommer.addEventListener('click', () => { w.fermer(); saisirNom(f, li, afficher); });
      detacher.addEventListener('click', () => { w.fermer(); void enregistrer(f, { rattache: null }); });
      li.replaceChildren(
        h('a', { class: 'video-lien', href: lienDrive(f.drive), target: '_blank', rel: 'noopener noreferrer', 'data-ouvrir-drive': '' },
          h('span', { class: 'rond-lecture', 'aria-hidden': 'true' }, icone('Play', seule ? 26 : 18)), h('span', { class: 'video-texte' }, h('span', { class: 'nom', 'data-nom': '' }, nomLisible(f)), h('span', { class: 'detail' }, `${dateCourte(f.modifie)}, dans le Drive`))),
        plus, w.element);
    };
    afficher();
    return li;
  }
  // Fichiers d'origine, téléchargeables un par un : chacun est préparé dès l'ouverture de la page (le partage doit se faire dans le geste).
  function blocFichiers(origine: FichierSuivi[]): Node[] {
    const liste = h('ul', { class: 'fichiers-origine', 'data-fichiers-origine': '' });
    const ligne = h('button', { class: 'ligne-outil', type: 'button', 'data-telecharger': '' }, tuileOutil('fiche', 'Download'), h('span', {}, `Télécharger, ${origine.length} PDF`));
    const w = petiteFenetre(ligne, 'Télécharger', 'telecharger', [liste]);
    const pret = new Map<string, File>();
    let vivant = true;
    arretsObservateurs.push(() => { vivant = false; });
    const boutons = origine.map((f) => {
      // Grisé tant que le fichier se prépare : le partage doit partir dans le geste.
      const b = h('button', { class: 'bouton icone', type: 'button', disabled: true, 'aria-busy': 'true', 'data-telecharger-fichier': f.id, 'aria-label': `Télécharger « ${f.nom} »` }, icone('Download', 20));
      b.addEventListener('click', () => { const fichier = pret.get(f.id); if (fichier) void partager(fichier); });
      const d = h('a', { class: 'bouton icone', href: lienDrive(f.drive), target: '_blank', rel: 'noopener noreferrer', 'data-ouvrir-drive-fichier': f.id, 'aria-label': `Ouvrir « ${f.nom} » dans le Drive` }, icone('ExternalLink', 20));
      const etat = h('span', { class: 'mention', 'data-etat-fichier': '', hidden: true });
      liste.append(h('li', {}, h('div', { class: 'fichier-textes' }, h('span', { class: 'fichier-nom', title: f.nom }, f.nom.replace(/\.pdf$/i, '')), nouvellePasLue(f) ? h('span', { class: 'mention', 'data-nouvelle-version': f.id }, NOUVELLE_PAS_LUE) : null, etat), b, d));
      return { b, etat };
    });
    void (async () => {
      for (const [i, f] of origine.entries()) {
        if (!vivant) return;
        const { b, etat } = boutons[i]!;
        try {
          const r = await lecture.obtenir(f);
          pret.set(f.id, preparerPdf(r.octets, nomTelechargement(f)));
          b.disabled = false;
        } catch (e) {
          etat.textContent = 'Pas disponible';
          etat.title = e instanceof Error ? e.message : '';
          etat.hidden = false;
        }
        b.removeAttribute('aria-busy');
      }
    })();
    return [ligne, w.element];
  }

  function vueChapitre(m: IdMatiere, numero: number, annee?: string): void {
    const c = chapitreRegarde(m, numero, annee);
    if (!c) {
      ecran.append(entete(matiere(m)!.court, { route: null, texte: 'Cours' }), h('p', { class: 'vide' }, `Le ${nomChapitre(numero).toLowerCase()} n'existe pas (ou plus) dans cette matière.`), h('p', {}, lien(routeMatiere(m), ['Retour à la matière'], { class: 'bouton' })));
      return;
    }
    retenirAnnee(c);
    ecran.classList.add('ecran-chapitre');

    // En-tête : matière, titre, année de la fiche et « Options ».
    const options = h('button', { class: 'bouton', type: 'button', 'data-options': '' }, icone('SlidersHorizontal', 18), 'Options');
    ecran.append(h('header', { class: `entete-chapitre ${couleurDe(m)}` }, tuileMatiere(m, 58),
      h('div', { class: 'entete-textes' },
        h('a', { class: 'retour', href: ancreCours(routeMatiere(m)), 'data-retour': '' }, icone('ChevronLeft', 18), matiere(m)!.court),
        h('div', { class: 'entete-ligne' }, h('h1', {}, titreChapitre(c)),
          c.incomplete === true ? h('span', { class: 'mention', 'data-incomplete': '' }, 'incomplète') : null,
          c.aVerifier.length ? h('span', { class: 'mention alerte-texte', 'data-a-verifier-cours': '' }, 'à vérifier') : null)),
      h('div', { class: 'entete-outils' }, h('span', { class: 'annee', 'data-edition': '' }, `édition ${editionMontree(c)}`), options)));

    // Ce qui attend une réponse de moi reste sur la page ; le reste (arrivée d'une fiche, cours réunis) est dans « Options ».
    const version = blocVersion(c), reunir = blocMemeCours(c, () => wOptions.fermer());
    for (const x of [version, reunir]) if (x) arretsObservateurs.push(x.nettoyer);
    const versionAttend = !fichePrincipale(c), reunirAttend = !!(c.jumeau ?? c.proche);
    if (version && versionAttend) ecran.append(version.element);
    if (reunir && reunirAttend) ecran.append(reunir.element);

    const zoneOptions = h('div', { class: 'options-contenu' });
    const wOptions = petiteFenetre(options, 'Options', 'options', [zoneOptions], true);
    const flashcards = blocFlashcards(c, wOptions.fermer);
    arretsObservateurs.push(flashcards.nettoyer);
    for (const x of [
      flashcards.options,
      reunir && !reunirAttend ? reunir.element : null,
      version && !versionAttend ? version.element : null,
      c.incomplete === true ? h('p', { class: 'detail', 'data-detail-incomplete': '' }, 'Cette fiche est incomplète : la dernière partie n\'est pas encore arrivée.') : null,
      ...c.aVerifier.map((a) => h('p', { class: 'detail alerte-texte', 'data-detail-a-verifier': '' }, `À vérifier : ${a}`)),
      c.decoupage ? h('p', { class: 'detail', 'data-decoupage': '' }, `Si la fiche ${ANNEE_COURANTE} est déjà complète, dis-le dans Réglages > Mes cours et le Drive > Fiches rangées, « Corriger » : coche « C'est la seule partie (ou la dernière) ». Les anciennes pages ne seront plus montrées.`) : null,
      h('a', { class: 'bouton', href: '#/reglages/fonctions/cours', 'aria-label': 'Réglages de l\'onglet Cours' }, icone('Settings', 18), 'Réglages de l\'onglet Cours'),
    ]) if (x) zoneOptions.append(x);

    // Colonne de droite : s'entraîner, puis vidéos et fichiers.
    const filtre = { matiere: m, chapitre: c.commun ?? c.numero }; // QCM, annales et carnet : les mêmes pour toutes les versions du cours
    const outil = (o: Outil, nomIcone: string, texte: string, href: string, attrs: Record<string, string> = {}): HTMLElement => h('a', { class: 'ligne-outil', href, ...attrs }, tuileOutil(o, nomIcone), h('span', {}, texte));
    const droite = h('div', { class: 'chapitre-droite' }, h('section', { class: 'grand-bloc' }, h('h2', {}, 'S\'entraîner'), h('div', { class: 'pile', 'data-raccourcis': '' },
      outil('qcm', 'SquareCheck', 'QCM', ancreFiltre('qcm', filtre)), outil('annales', 'GraduationCap', 'Annales', ancreFiltre('qcm', filtre)), outil('carnet', 'NotebookPen', 'Carnet', ancreFiltre('carnet', filtre)),
      fondsDuChapitre(fichiers, c) ? outil('fiche', 'Shapes', 'Fonds de schéma', ancreCours(routeFonds(m)), { 'data-fonds-chapitre': '' }) : null)));
    const videos = videosDeMatiere(fichiers, m, chapitres).parChapitre.get(trouverChapitre(chapitres, m, c.numero)!.numero) ?? []; // les mêmes pour toutes les années
    const origine = fichiersDuChapitre(c, fichiers);
    if (videos.length || origine.length) droite.append(h('section', { class: 'grand-bloc' }, h('h2', {}, videos.length ? 'Vidéos et fichiers' : 'Fichiers'),
      videos.length ? h('ul', { class: 'videos-chapitre', 'data-videos-chapitre': '' }, ...videos.map((f) => blocVideo(f, videos.length === 1))) : null,
      ...(origine.length ? blocFichiers(origine) : [])));

    ecran.append(h('div', { class: 'chapitre-colonnes' }, h('div', { class: 'chapitre-gauche' }, flashcards.element, flashcards.parties), droite), wOptions.element);
  }

  // ---- 5. lecteur ----------------------------------------------------------------------------------------------------------
  function vueLecteur(r: RouteCours): void {
    const f = fichiers.find((x) => x.id === r.fichier);
    let c = r.chapitre !== null ? chapitreRegarde(r.matiere, r.chapitre, r.version) ?? null : null;
    // Plusieurs années pour ce cours : le titre est celui de la fiche ouverte, même si ce n'est pas (ou plus) ma fiche principale. Rien de coché : en
    // sortir mène à l'année que je lisais, même si l'adresse ne la dit pas (« Voir dans le cours »).
    const contient = (x: Chapitre | undefined): boolean => !!x && fichiersDuChapitre(x, fichiers).some((y) => y.id === r.fichier);
    const sienne = !c?.choix || contient(c) ? c : c.choix.versions.map((v) => chapitreRegarde(r.matiere, v.numero, v.version)).find(contient) ?? lesDeuxVersions().find((x) => x.matiere === r.matiere && contient(x)) ?? c;
    if (c?.choix && !fichePrincipale(c)) c = sienne;
    const pageChapitre = !!c && ouvrirChapitre(c).vue === 'chapitre';
    const retourRoute = f && f.genre === 'fond' ? routeFonds(r.matiere) : c && pageChapitre ? routeChapitre(c) : routeMatiere(r.matiere);
    const retourTexte = f && f.genre === 'fond' ? 'Fonds de schéma' : c && pageChapitre ? 'Chapitre' : matiere(r.matiere)!.court;
    ecran.className = 'ecran ecran-cours ecran-lecteur';
    if (!f) {
      ecran.append(entete(matiere(r.matiere)!.court, { route: retourRoute, texte: retourTexte }), h('p', { class: 'vide', 'data-fiche-absente': '' }, etatCours().charge ? 'Cette fiche n\'est pas (ou plus) dans la liste des fichiers du site.' : 'Ouverture de la fiche…'));
      absente = { charge: etatCours().charge };
      return;
    }
    // Page d'une autre année que celle du chapitre (partie pas encore remplacée, carte écrite d'après l'ancienne fiche) : l'année et le titre du fichier.
    const annee = f.annee === 'ancienne' ? ANNEE_ANCIENNE : f.identification?.edition;
    const titre = !sienne ? nomLisible(f) : !c!.choix || (sienne.version === annee && !libelleEdition(sienne)) ? nomDuChapitre(chapitres, sienne.matiere, sienne.numero)
      : sienne.version === annee || f.genre !== 'fiche' || !f.identification ? `${titreChapitre(sienne)} (${sienne.version})` : `${f.identification.numero}. ${f.identification.titre} (${annee})`;
    // Le début de la barre (retour, titre, accès à la page du chapitre) est recréé à chaque fois : un nœud n'a qu'un parent.
    const debut = (): Node[] => ([
      h('a', { class: 'retour', href: ancreCours(retourRoute), 'data-retour': '' }, icone('ChevronLeft', 18), retourTexte),
      h('h1', { class: 'lecteur-titre' }, titre),
      c && !pageChapitre ? h('a', { class: 'bouton accent lecteur-chapitre', href: ancreCours(routeChapitre(c)), 'data-details-chapitre': '' }, icone('Layers', 18), 'Flashcards, vidéos et raccourcis') : null,
      retourSeance(f.id) ? h('a', { class: 'bouton accent lecteur-chapitre', href: retourSeance(f.id)!, 'data-retour-seance': '' }, icone('ChevronLeft', 18), 'Revenir à la séance') : null,
    ] as (Node | null)[]).filter((x): x is Node => !!x);
    const zone = h('div', { class: 'lecteur-zone', 'data-zone-lecteur': '' });
    ecran.append(zone);
    let vivant = true;
    let lect: { detruire: () => Promise<void> } | null = null;
    arretsObservateurs.push(() => { vivant = false; void lect?.detruire(); });

    const ouvrir = async (): Promise<void> => {
      zone.replaceChildren(h('div', { class: 'lecteur-barre' }, ...debut()), h('div', { class: 'lecteur-message', role: 'status', 'data-etat-lecteur': 'chargement' }, 'Ouverture de la fiche…'));
      try {
        const pdf = await lecture.obtenir(f);
        if (!vivant) return;
        const { creerLecteur } = await import('./lecteur');
        if (!vivant) return;
        const l = creerLecteur({ octets: pdf.octets, nomFichier: nomTelechargement(f), page: r.page, debutBarre: debut(), lienDrive: lienDrive(f.drive) });
        zone.replaceChildren(l.element);
        lect = l;
        await l.ouvrir();
        if (!vivant) return;
        if (nouvellePasLue(f) || pdf.ancienne || pdf.source === 'archive') {
          l.element.prepend(h('p', { class: 'lecteur-note', 'data-note-lecteur': '' }, nouvellePasLue(f)
            ? 'Une nouvelle version est sur le Drive, pas encore lue par le site : tu lis l\'ancienne en attendant.'
            : pdf.source === 'archive'
            ? 'Ce fichier n\'est plus sur le Drive : tu lis sa copie d\'archive.'
            : 'Hors ligne : tu lis la version gardée sur l\'iPad, elle a peut-être été mise à jour depuis.'));
        }
        l.element.setAttribute('data-etat-lecteur', 'ouvert');
      } catch (e) {
        if (!vivant) return;
        await lect?.detruire().catch(() => undefined); // libère le document, le worker et les observateurs du lecteur à moitié ouvert
        lect = null;
        const message = e instanceof ErreurLecture ? e.message : 'Ce fichier PDF n\'a pas pu être ouvert. Touche « Réessayer ».';
        if (!(e instanceof ErreurLecture)) consigner('lecteur PDF', e);
        const reessayer = h('button', { class: 'bouton accent', type: 'button', 'data-reessayer': '' }, 'Réessayer');
        reessayer.addEventListener('click', () => { void ouvrir(); });
        zone.replaceChildren(h('div', { class: 'lecteur-barre' }, ...debut()),
          h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-lecteur': '' }, message), h('div', { class: 'actions' }, reessayer));
      }
    };
    void ouvrir();
  }

  // ---- affichage -----------------------------------------------------------------------------------------------------------
  function dessiner(): void {
    const rouvrir = fenetreOuverte;
    for (const a of arretsObservateurs.splice(0)) a();
    fenetres.clear();
    for (const u of urlsApercu.splice(0)) URL.revokeObjectURL(u);
    nettoyerVue?.();
    nettoyerVue = null;
    vider(ecran);
    ecran.className = 'ecran ecran-cours';
    const etat = etatCours();
    fichiers = etat.fichiersSuivis;
    chapitres = chapitresMontres();
    sig = signature(fichiers) + JSON.stringify([etat.choixVersions, etat.liens]);
    absente = null;
    if (!route) vueMatieres();
    else if (route.vue === 'matiere') vueMatiere(route.matiere);
    else if (route.vue === 'fonds') (aDesFonds(route.matiere) ? vueFonds(route.matiere) : vueMatiere(route.matiere));
    else if (route.vue === 'chapitre') vueChapitre(route.matiere, route.chapitre ?? 0, route.version);
    else vueLecteur(route);
    fenetreOuverte = null;
    if (rouvrir) fenetres.get(rouvrir)?.ouvrir();
  }
  function majSiBesoin(): void {
    if (saisie) return;
    if (route?.vue === 'lecteur' && !absente) return; // le lecteur ouvert n'est jamais redessiné sous mes yeux
    if (absente && absente.charge !== etatCours().charge) return dessiner();
    if (signature(etatCours().fichiersSuivis) + JSON.stringify([etatCours().choixVersions, etatCours().liens]) === sig) return;
    dessiner();
  }
  dessiner();
  const prudent = redessinPrudent(ecran, majSiBesoin); // jamais sous mon doigt (audit du 22/12/2026, n° 13)
  const arret = surChangementCours(prudent.redessiner);
  return {
    element: ecran,
    nettoyer: () => {
      arret();
      prudent.nettoyer();
      for (const a of arretsObservateurs.splice(0)) a();
      for (const u of urlsApercu.splice(0)) URL.revokeObjectURL(u);
    },
  };
}
