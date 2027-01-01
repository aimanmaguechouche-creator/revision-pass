// Onglet Cours (étape 5, sections 7.1 à 7.4) : liste des matières, page d'une matière (chapitres, vidéos à classer, fonds de schéma
// en anatomie), page d'un chapitre (cartes et parties : ui/flashcards.ts ; options, vidéos rattachées, raccourcis, fichiers d'origine) et lecteur PDF.
// Tout texte venu du Drive, d'un PDF ou de moi s'affiche avec textContent, jamais comme du HTML (section 2.4).
import { ficheDe, fichePrincipale, nomDuChapitre, NOUVELLE_PAS_LUE, nouvellePasLue, trouverChapitre, type Chapitre, type FichierSuivi } from '../domain/chapitres';
import {
  aDesFonds, chapitresDe, dateCourte, editionMontree, fichiersDuChapitre, fondsDeMatiere, fondsDuChapitre, lienDrive, libelleEdition, nombreDeFonds, nomLisible, nomTelechargement,
  ouvrirChapitre, routeChapitre, sectionsDeMatiere, videosDeMatiere,
} from '../domain/cours';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, MATIERES, matiere, type IdMatiere } from '../domain/matieres';
import { iconeDeMatiere } from './tuile';
import { ancreCours, ancreFiltre, type RouteCours } from '../domain/routes';
import { nomChapitre } from '../domain/versions';
import { chapitreRegarde, chapitres as chapitresMontres, etatCours, lesDeuxVersions, modifierFichier, retenirAnnee, surChangementCours } from '../services/cours';
import { consigner } from '../services/journal';
import { apercuDuFond, lecture } from '../services/lectureCours';
import { ErreurLecture } from '../services/lecturePdf';
import { h, vider } from './dom';
import { blocFlashcards, boutonSeance } from './flashcards';
import { cibleDe } from './seance';
import { retourLecture } from './retourLecture';
import { redessinPrudent } from './redessin';
import { icone } from './icones';
import { partager, preparerPdf } from './partage';
import { blocVersion } from './versionCours';
import { blocMemeCours } from './memeCours';
import { fenetre, type Fenetre } from './fenetre';
import { couleurDe, tuileMatiere, tuileOutil, type Outil } from './tuile';
import { blocMatiere, NOM_BLOC, nomComplet, numeroChapitre } from './blocMatiere';
import { boutonReglages } from './boutonReglages';
import { etiquetteJ, infosChapitre, type InfosChapitre, texteAFaire, texteVu, dateCourteJ } from './infosChapitre';
import { rondMini } from './rond';
import { segments } from './segments';
import { etatFlashcards, revision, surChangementFlashcards } from '../services/flashcards';
import { etiquette } from './briques';
import { boutonVerifie } from './ficheVerifiee';

export interface EcranCours { element: HTMLElement; nettoyer: () => void }
const titreChapitre = (c: Chapitre): string => `${ficheDe(c)}. ${c.titre}`; // l'année est à côté (`libelleEdition`)
const lien = (route: RouteCours, contenu: (Node | string | null)[], attrs: Record<string, string> = {}): HTMLAnchorElement => h('a', { href: ancreCours(route), ...attrs }, ...contenu);
const routeMatiere = (m: IdMatiere): RouteCours => ({ vue: 'matiere', matiere: m, chapitre: null, fichier: null, page: 1 });
const routeFonds = (m: IdMatiere): RouteCours => ({ vue: 'fonds', matiere: m, chapitre: null, fichier: null, page: 1 });

// Ce qui change l'affichage : sans changement, rien n'est redessiné (une saisie en cours n'est jamais interrompue).
function signature(f: FichierSuivi[]): string {
  return f.map((x) => [x.id, x.statut, x.genre, x.matiere, x.disparu, x.nomAffiche, x.rattache, x.md5, x.verifie, x.modifie, x.nom, x.identification?.numero, x.identification?.titre, x.identification?.partie.n, x.dernierePartie, x.identification?.edition, x.pages?.length, x.couverture, nouvellePasLue(x)].map((y) => (typeof y === 'object' ? JSON.stringify(y) : y)).join('|')).join('\n');
}

export function ecranCours(route: RouteCours | undefined): EcranCours {
  const ecran = h('section', { class: 'ecran ecran-cours', 'data-ecran': 'cours' });
  let nettoyerVue: (() => void) | null = null;
  let sig = '', sigJour = '';
  let absente: { charge: boolean } | null = null; // lecteur sans sa fiche : la liste n'était pas encore lue (app rouverte sur cette page), ou elle n'y est plus
  let saisie = false; // un nom en cours de saisie : pas de redessin
  let annulerSaisie: (() => void) | null = null; // comme « Annuler » : fermer la fenêtre qui contient le champ l'appelle
  let dessin = false; // en train de dessiner
  let majEtiquette: (() => void) | null = null; // page d'un chapitre : l'étiquette du J change sur place
  let fenetreOuverte: string | null = null; // petite fenêtre de la page d'un chapitre : rouverte après un redessin
  const fenetres = new Map<string, Fenetre>();
  let chapitres: Chapitre[] = [];
  let fichiers: FichierSuivi[] = [];
  // Tant que mes fiches, mes cartes et mes J ne sont pas tous lus, les nombres sont inconnus : « … », jamais « Tu es à jour » ni « Jamais vu ».
  const pret = (): boolean => etatCours().charge && etatFlashcards().charge;
  const arretsObservateurs: (() => void)[] = []; // tout ce qu'il faut arrêter avant de redessiner (observateurs, préparations, lecteur)

  const entete = (titre: string, retour: { route: RouteCours | null; texte: string } | null, plus: (Node | string | null)[] = []): HTMLElement => h('header', { class: 'entete' },
    h('div', { class: 'entete-titre' },
      retour ? h('a', { class: 'retour', href: retour.route ? ancreCours(retour.route) : '#/cours', 'data-retour': '' }, icone('ChevronLeft', 18), retour.texte) : null,
      h('h1', {}, titre), ...plus),
    boutonReglages('#/reglages/cours', 'Réglages de l\'onglet Cours'));
  const pasDeFiches = (): HTMLElement => h('p', { class: 'vide' }, 'Aucune fiche pour l\'instant. Suis ton dossier de cours (Réglages > Compte et Gemini, puis Mes cours et le Drive) et touche « Actualiser » : les fiches apparaissent ici.');

  // Venu du Planning, d'une séance ou de Flashcards (« Lire le cours ») : le retour y ramène.
  const retourAilleurs = (): HTMLElement | null => {
    const r = retourLecture();
    if (!r) return null;
    const a = h('a', { class: 'retour', href: r.ancre, 'data-retour': '', [r.texte === 'Séance' ? 'data-retour-seance' : 'data-retour-ailleurs']: '' }, icone('ChevronLeft', 18), r.texte);
    a.addEventListener('click', () => r.revenir?.());
    return a;
  };

  // ---- 1. liste des matières ----------------------------------------------------------------------------------------------
  // Les mêmes nombres que l'onglet Flashcards : les cartes à revoir d'un côté, les nouvelles (parties commencées) à part.
  const nombres = (m: IdMatiere): { dues: number; nouvelles: number } => { const p = revision.matiere(m); return { dues: p.dues.length, nouvelles: p.nouvelles.length }; };
  const nouvellesDe = (n: number): string => `${n} nouvelle${n > 1 ? 's' : ''}`;
  function vueMatieres(): void {
    ecran.classList.add('ecran-matieres');
    ecran.append(entete('Cours', null), h('ul', { class: 'grille-matieres', 'data-matieres': '' },
      ...MATIERES.map((m) => {
        const { dues, nouvelles } = nombres(m.id), [nom, suite] = NOM_BLOC[m.id], nb = chapitresDe(chapitres, m.id).length;
        const badge = !pret() ? '…' : dues ? `${dues} à revoir` : nouvelles ? nouvellesDe(nouvelles) : null;
        return h('li', {}, blocMatiere(m.id, 'a', '', { href: `#/cours/${m.id}`, 'data-matiere': m.id },
          h('span', { class: 'bm-haut' }, h('span', { class: 'bm-icone' }, icone(iconeDeMatiere(m.id), 50)), badge ? h('span', { class: 'bm-arevoir', 'data-a-revoir-matiere': pret() ? String(dues) : '' }, badge) : null),
          h('span', { class: 'bm-bas' }, h('span', { class: 'bm-nom' }, nom), suite ? h('span', { class: 'bm-suite' }, suite) : null, h('span', { class: 'bm-nb' }, nb ? `${nb} chapitre${nb > 1 ? 's' : ''}` : etatCours().charge ? 'Aucune fiche' : '…'))));
      })));
    if (!chapitres.length && etatCours().charge) ecran.append(pasDeFiches());
  }

  // ---- 2. page d'une matière ----------------------------------------------------------------------------------------------
  // En-tête comme celui d'un chapitre ; en anatomie, « Chapitres » et « Fonds de schéma » à droite.
  const enteteMatiere = (m: IdMatiere, actif: 'chapitres' | 'fonds'): HTMLElement => h('header', { class: `entete-chapitre ${couleurDe(m)}` }, tuileMatiere(m, 58),
    h('div', { class: 'entete-textes' }, h('a', { class: 'retour', href: '#/cours', 'data-retour': '' }, icone('ChevronLeft', 18), 'Cours'), h('div', { class: 'entete-ligne' }, h('h1', {}, nomComplet(m)))),
    h('div', { class: 'entete-outils' },
      aDesFonds(m) ? segments([
        { valeur: 'chapitres', texte: 'Chapitres', attrs: { 'data-sous-onglet': 'chapitres' } },
        { valeur: 'fonds', texte: 'Fonds de schéma', nombre: nombreDeFonds(fichiers, m), attrs: { 'data-sous-onglet': 'fonds' } },
      ], actif, (v) => { location.hash = ancreCours(v === 'fonds' ? routeFonds(m) : routeMatiere(m)); }, 'Parties de la matière') : null,
      boutonReglages('#/reglages/cours', 'Réglages de l\'onglet Cours')));

  // En beige, comme dans les Réglages : le rouge reste pour les erreurs.
  const marqueAVerifier = (c: Chapitre): HTMLElement | null => { if (!c.aVerifier.length) return null; const e = etiquette('à vérifier'); e.dataset.aVerifierCours = ''; return e; };
  const marquesChapitre = (c: Chapitre): HTMLElement[] => [
    c.incomplete === true ? h('span', { class: 'mention', 'data-incomplete': '' }, 'incomplète') : null,
    c.parties.length > 1 ? h('span', { class: 'mention' }, `${new Set(c.parties.map((p) => p.n)).size} parties`) : null,
    libelleEdition(c) ? h('span', { class: 'mention' }, libelleEdition(c)!) : null,
    c.choix && !fichePrincipale(c) ? h('span', { class: 'mention', 'data-version-a-choisir': '' }, 'fiche principale à cocher') : null,
    marqueAVerifier(c),
  ].filter((x): x is HTMLElement => !!x);
  const numeroDe = (c: Chapitre): string => String(ficheDe(c));
  // Un chapitre de la liste : bloc intérieur, numéro, nom, « Vu il y a… », rond du score.
  const vuDe = (i: InfosChapitre): string => (pret() ? texteVu(i.fraicheur) : '…');
  const rondDe = (i: InfosChapitre): HTMLElement => rondMini(i.score, 58, pret() ? {} : { 'aria-label': 'Score en cours de lecture' });
  function ligneChapitre(c: Chapitre): HTMLElement {
    const i = infosChapitre(c);
    return h('li', {}, lien(ouvrirChapitre(c), [numeroChapitre(numeroDe(c), c.matiere, i.fraicheur), h('span', { class: 'chap-textes' }, h('span', { class: 'chap-nom chapitre-titre', 'data-titre': c.titre }, c.titre),
      h('span', { class: 'chap-sous' }, h('span', {}, vuDe(i)), ...marquesChapitre(c))), rondDe(i)],
    { class: `chap-bloc bloc-interieur ${couleurDe(c.matiere)}`, 'data-chapitre-cours': String(c.numero) }));
  }
  // Un grand bloc : un chapitre qui a un J à faire ou des cartes à revoir.
  function grandBloc(c: Chapitre, detail: string): HTMLElement {
    const i = infosChapitre(c);
    return h('li', {}, blocMatiere(c.matiere, 'a', 'bloc-chapitre', { href: ancreCours(ouvrirChapitre(c)), 'data-chapitre-cours': String(c.numero), 'data-grand-bloc': '' },
      h('span', { class: 'bm-haut' }, numeroChapitre(numeroDe(c), c.matiere, i.fraicheur), h('span', { class: 'bm-vu' }, vuDe(i)), rondDe(i)),
      h('span', { class: 'bm-bas' }, h('span', { class: 'bm-nom chapitre-titre', 'data-titre': c.titre }, c.titre), detail ? h('span', { class: 'bm-suite', 'data-a-faire': '' }, detail) : null,
        ...marquesChapitre(c).length ? [h('span', { class: 'chap-sous' }, ...marquesChapitre(c))] : [])));
  }

  function colonneDroite(m: IdMatiere, jAFaire: boolean): HTMLElement[] {
    const { dues, nouvelles } = nombres(m);
    const blocRevoir = (n: string, ...x: (Node | null)[]): HTMLElement => h('section', { class: 'grand-bloc bloc-revoir', 'data-bloc-revoir': n }, ...x);
    const reviser = (): HTMLElement => boutonSeance({ g: 'matiere', m }, 'Réviser', 'la matière', 'principal grand', { 'data-reviser-matiere': m });
    const bloc = !pret() ? blocRevoir('', h('p', { class: 'revoir-nombre' }, '…'))
      : dues ? blocRevoir(String(dues), h('p', { class: 'revoir-nombre' }, String(dues)), h('p', { class: 'revoir-texte' }, `carte${dues > 1 ? 's' : ''} à revoir aujourd'hui`), nouvelles ? h('p', { class: 'revoir-texte', 'data-nouvelles-matiere': String(nouvelles) }, `et ${nouvellesDe(nouvelles)}`) : null, reviser())
      : nouvelles ? blocRevoir('0', h('p', { class: 'revoir-nombre' }, String(nouvelles)), h('p', { class: 'revoir-texte', 'data-nouvelles-matiere': String(nouvelles) }, nouvelles > 1 ? 'nouvelles cartes' : 'nouvelle carte'), reviser())
      // Un J prévu aujourd'hui sur cette page : je ne suis pas « à jour », il n'y a seulement aucune carte à revoir.
      : jAFaire ? blocRevoir('0', h('div', { class: 'a-jour' }, h('strong', {}, 'Aucune carte à revoir')))
      : blocRevoir('0', h('span', { class: 'coche-verte' }, icone('Check', 30)), h('div', { class: 'a-jour' }, h('strong', {}, 'Tu es à jour'), h('p', { class: 'revoir-texte' }, 'Aucune carte aujourd\'hui')));
    const v = videosDeMatiere(fichiers, m, chapitres);
    const videos = v.aClasser.length ? h('section', { class: 'grand-bloc' }, h('h2', {}, 'Vidéos à classer'),
      h('ul', { class: 'liste-videos', 'data-videos': '' }, ...v.aClasser.map((f) => ligneVideo(f, chapitresDe(chapitres, m))))) : null;
    return [bloc, videos].filter((x): x is HTMLElement => !!x);
  }

  function vueMatiere(m: IdMatiere): void {
    ecran.classList.add('ecran-chapitre');
    ecran.append(enteteMatiere(m, 'chapitres'));
    const tous = sectionsDeMatiere(m, chapitres).flatMap((s) => s.chapitres);
    if (!tous.length && etatCours().charge) ecran.append(pasDeFiches());
    const infos = new Map(tous.map((c) => [c, infosChapitre(c)] as const));
    const aRevoir = !pret() ? [] : tous.filter((c) => infos.get(c)!.aFaire || infos.get(c)!.dues > 0);
    // Rien à revoir : le prochain chapitre dont un J est prévu, seul ; aucun J prévu : pas de bloc.
    const prochain = aRevoir.length || !pret() ? null : tous.filter((c) => infos.get(c)!.prochain).sort((a, b) => infos.get(a)!.prochain!.date - infos.get(b)!.prochain!.date)[0] ?? null;
    const haut = prochain ? [prochain] : aRevoir;
    const gauche = h('div', { class: 'matiere-gauche' });
    if (haut.length) gauche.append(h('h2', { class: 'groupe' }, prochain ? 'Prochain chapitre à revoir' : 'À revoir aujourd\'hui'), h('ul', { class: 'grille-2', 'data-chapitres': 'revoir' },
      ...haut.map((c) => { const i = infos.get(c)!; return grandBloc(c, prochain ? `J${i.prochain!.r} le ${dateCourteJ(i.prochain!.date)}` : texteAFaire(i)); })));
    const autres = tous.filter((c) => !haut.includes(c));
    if (autres.length) gauche.append(h('h2', { class: 'groupe' }, haut.length ? 'Les autres chapitres' : 'Chapitres'), h('ul', { class: 'grille-2', 'data-chapitres': '' }, ...autres.map(ligneChapitre)));
    ecran.append(h('div', { class: 'matiere-colonnes' }, gauche, h('div', { class: 'matiere-droite' }, ...colonneDroite(m, tous.some((c) => infos.get(c)!.aFaire)))));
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
    annulerSaisie = afficher;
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
  // Une vidéo à classer : son nom et « Classer », qui ouvre une petite fenêtre (ouvrir dans le Drive, renommer, rattacher, date).
  function ligneVideo(f: FichierSuivi, cibles: Chapitre[]): HTMLElement {
    const ouvrir = h('a', { class: 'bouton', href: lienDrive(f.drive), target: '_blank', rel: 'noopener noreferrer', 'data-ouvrir-drive': '' }, icone('ExternalLink', 18), 'Ouvrir dans le Drive');
    const sel = h('select', { class: 'champ', 'aria-label': `Rattacher « ${nomLisible(f)} » à un chapitre`, 'data-rattacher': '' },
      h('option', { value: '', selected: true }, 'Rattacher à un chapitre…'), ...cibles.map((c) => h('option', { value: String(c.commun ?? c.numero) }, nomDuChapitre(chapitres, c.matiere, c.numero))));
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      sel.blur(); // choix fait : un menu qui garde le curseur retiendrait le dessin (`redessinPrudent`), et la vidéo ne bougerait pas
      void enregistrer(f, { rattache: Number(sel.value) });
    });
    const classer = h('button', { class: 'bouton', type: 'button', 'data-classer': f.id, 'aria-label': `Classer « ${nomLisible(f)} »` }, 'Classer');
    const w = petiteFenetre(classer, 'Classer la vidéo', `classer:${f.id}`, [h('div', { class: 'pile' },
      h('p', { class: 'detail' }, 'Donne-lui un nom lisible (ce nom ne vaut que dans le site) et rattache-la à un chapitre.'),
      nomRenommable(f, 'nom-video'), h('span', { class: 'date-video' }, dateCourte(f.modifie)), ouvrir, sel)]);
    return h('li', { class: 'ligne-classer', 'data-video': f.id }, h('span', { class: 'nom-classer', 'data-nom-video': '' }, nomLisible(f)), classer, w.element);
  }

  // ---- 3. fonds de schéma (anatomie) ---------------------------------------------------------------------------------------
  const urlsApercu: string[] = [];
  function carteFond(f: FichierSuivi, chap = '', groupe = ''): HTMLElement {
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
    return h('li', { class: 'carte-fond', 'data-fond': f.id, 'data-groupe-fonds': groupe },
      lien(route, [image], { class: 'carte-fond-lien', 'aria-label': `Ouvrir « ${nomLisible(f)} »`, 'data-ouvrir-fond': '' }),
      nomRenommable(f, 'nom-fond'), chap ? h('span', { class: 'fond-chap' }, chap) : null);
  }
  function vueFonds(m: IdMatiere): void {
    ecran.classList.add('ecran-chapitre');
    ecran.append(enteteMatiere(m, 'fonds'));
    const groupes = fondsDeMatiere(fichiers, m, chapitres);
    if (!groupes.length) ecran.append(h('p', { class: 'vide' }, 'Aucun fond de schéma pour cette matière pour l\'instant. Ils arrivent avec « Actualiser » (Réglages > Mes cours et le Drive).'));
    else ecran.append(h('ul', { class: 'fond-grille', 'data-fonds': '' }, ...groupes.flatMap((g) => g.fonds.map((f) => carteFond(f, g.chapitre ? titreChapitre(g.chapitre) : 'Autres', g.chapitre ? String(g.chapitre.numero) : 'autres')))));
  }

  // ---- 4. page d'un chapitre ----------------------------------------------------------------------------------------------
  // Une petite fenêtre ouverte le reste quand la page se redessine (fiche arrivée, vidéo renommée).
  function petiteFenetre(declencheur: HTMLElement, titre: string, id: string, contenu: Node[], sousLeBouton = false): Fenetre {
    const f = fenetre(declencheur, titre, id, contenu, (ouverte) => {
      fenetreOuverte = ouverte ? id : null;
      if (!ouverte && saisie && f.element.querySelector('[data-champ-nom]')) annulerSaisie?.(); // sinon la page ne se redessinerait plus jamais
    }, sousLeBouton);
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
      ecran.append(entete(matiere(m)!.court, { route: null, texte: 'Cours' }), h('p', { class: 'vide' }, etatCours().charge ? `Le ${nomChapitre(numero).toLowerCase()} n'existe pas (ou plus) dans cette matière.` : '…'), h('p', {}, lien(routeMatiere(m), ['Retour à la matière'], { class: 'bouton' })));
      return;
    }
    retenirAnnee(c);
    ecran.classList.add('ecran-chapitre');

    // L'étiquette du J, seule à changer quand une réponse, un J ou le jour change : le reste de la page (téléchargements prêts, fenêtre) ne bouge pas.
    const etiquetteDuJ = h('span', { class: 'etiquette-j' });
    majEtiquette = (): void => {
      const e = pret() ? etiquetteJ(c) : { fort: '…', suite: null };
      etiquetteDuJ.hidden = !e;
      if (e && pret()) etiquetteDuJ.dataset.etiquetteJ = ''; else delete etiquetteDuJ.dataset.etiquetteJ;
      const x = e ? [h('strong', {}, e.fort), ...(e.suite ? [h('span', {}, e.suite)] : [])] : [];
      if (etiquetteDuJ.textContent !== x.map((y) => y.textContent).join('')) etiquetteDuJ.replaceChildren(...x);
    };
    majEtiquette();

    // En-tête : matière, titre, année de la fiche et « Options ».
    const options = h('button', { class: 'bouton', type: 'button', 'data-options': '' }, icone('SlidersHorizontal', 18), 'Options');
    ecran.append(h('header', { class: `entete-chapitre ${couleurDe(m)}` }, tuileMatiere(m, 58),
      h('div', { class: 'entete-textes' },
        retourAilleurs() ?? h('a', { class: 'retour', href: ancreCours(routeMatiere(m)), 'data-retour': '' }, icone('ChevronLeft', 18), matiere(m)!.court),
        h('div', { class: 'entete-ligne' }, h('h1', {}, titreChapitre(c)),
          c.incomplete === true ? h('span', { class: 'mention', 'data-incomplete': '' }, 'incomplète') : null,
          marqueAVerifier(c))),
      h('div', { class: 'entete-outils' }, h('span', { class: 'annee', 'data-edition': '' }, `édition ${editionMontree(c)}`),
        etiquetteDuJ, options)));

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
      ...c.aVerifier.map((a) => h('p', { class: 'detail texte-a-verifier', 'data-detail-a-verifier': '' }, `À vérifier : ${a}`)),
      boutonVerifie(c),
      c.decoupage ? h('p', { class: 'detail', 'data-decoupage': '' }, `Si la fiche ${ANNEE_COURANTE} est déjà complète, dis-le dans Réglages > Mes cours et le Drive > Fiches rangées, « Corriger » : coche « C'est la seule partie (ou la dernière) ». Les anciennes pages ne seront plus montrées.`) : null,
      h('a', { class: 'bouton', href: '#/reglages/cours', 'aria-label': 'Réglages de l\'onglet Cours' }, icone('Settings', 18), 'Réglages de l\'onglet Cours'),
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
      retourAilleurs() ?? h('a', { class: 'retour', href: ancreCours(retourRoute), 'data-retour': '' }, icone('ChevronLeft', 18), retourTexte),
      h('h1', { class: 'lecteur-titre' }, titre),
      c && !pageChapitre ? h('a', { class: 'bouton accent lecteur-chapitre', href: ancreCours(routeChapitre(c)), 'data-details-chapitre': '' }, icone('Layers', 18), 'Flashcards, vidéos et raccourcis') : null,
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
  // Ce que la révision et le tableau changent dans cette page : les nombres, « Vu il y a… », les scores, les J, une séance commencée.
  function signatureJour(): string {
    if (!route) return JSON.stringify([pret(), pret() && MATIERES.map((m) => nombres(m.id))]);
    if (route.vue === 'matiere' || (route.vue === 'fonds' && !aDesFonds(route.matiere))) {
      const m = route.matiere;
      return JSON.stringify([pret(), pret() && [nombres(m), chapitresDe(chapitresMontres(), m).map(infosChapitre), revision.enCours(cibleDe({ g: 'matiere', m })!)?.place]]);
    }
    return '';
  }
  const signatureCours = (): string => { const e = etatCours(); return signature(e.fichiersSuivis) + JSON.stringify([e.choixVersions, e.liens, e.charge]); };
  function dessiner(): void {
    const rouvrir = fenetreOuverte;
    const defilement = ecran.parentElement?.scrollTop;
    const corps = (): HTMLElement | null | undefined => (rouvrir ? fenetres.get(rouvrir)?.element.querySelector<HTMLElement>('.fenetre-corps') : null);
    const defilementFenetre = corps()?.scrollTop ?? 0;
    dessin = true;
    majEtiquette = null;
    for (const a of arretsObservateurs.splice(0)) a();
    fenetres.clear();
    for (const u of urlsApercu.splice(0)) URL.revokeObjectURL(u);
    nettoyerVue?.();
    nettoyerVue = null;
    vider(ecran);
    ecran.className = 'ecran ecran-cours';
    fichiers = etatCours().fichiersSuivis;
    chapitres = chapitresMontres();
    [sig, sigJour] = [signatureCours(), signatureJour()];
    absente = null;
    try {
      if (!route) vueMatieres();
      else if (route.vue === 'matiere') vueMatiere(route.matiere);
      else if (route.vue === 'fonds') (aDesFonds(route.matiere) ? vueFonds(route.matiere) : vueMatiere(route.matiere));
      else if (route.vue === 'chapitre') vueChapitre(route.matiere, route.chapitre ?? 0, route.version);
      else vueLecteur(route);
    } finally { dessin = false; }
    fenetreOuverte = null;
    if (rouvrir) fenetres.get(rouvrir)?.ouvrir();
    if (defilement && ecran.parentElement) ecran.parentElement.scrollTop = defilement;
    const c = corps();
    if (c && defilementFenetre) c.scrollTop = defilementFenetre;
  }
  function majSiBesoin(): void {
    if (saisie || dessin) return;
    if (route?.vue === 'lecteur' && !absente) return; // le lecteur ouvert n'est jamais redessiné sous mes yeux
    if (absente && absente.charge !== etatCours().charge) return dessiner();
    if (signatureCours() !== sig || signatureJour() !== sigJour) return dessiner();
    majEtiquette?.();
  }
  dessiner();
  const prudent = redessinPrudent(ecran, majSiBesoin); // jamais sous mon doigt (audit du 22/12/2026, n° 13)
  const minute = setInterval(prudent.redessiner, 60_000); // le jour change à 4 h, l'écran resté allumé
  const arrets = [surChangementCours(prudent.redessiner), surChangementFlashcards(prudent.redessiner), () => clearInterval(minute)];
  return {
    element: ecran,
    nettoyer: () => {
      arrets.forEach((f) => f());
      prudent.nettoyer();
      for (const a of arretsObservateurs.splice(0)) a();
      for (const u of urlsApercu.splice(0)) URL.revokeObjectURL(u);
    },
  };
}
