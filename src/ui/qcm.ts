// « Options » de l'onglet QCM (étape 6) : ce que le site a lu dans les PDF. Quatre listes (annales, QCM sup, colles, EBC), une matière, un document, puis une
// question avec ses réponses, sa page et ses signalements. Il n'écrit qu'une chose : le chapitre de mes fiches, pour des annales, un QE ou une question, quand
// je réponds. Tout texte venu du PDF ou de Gemini passe par `h`, donc jamais comme du HTML. Faire des QCM : ui/ongletQcm.ts et ui/seanceQcm.ts.
import type { TypeQuestion, Zone } from '../domain/annales';
import { seRange } from '../domain/chapitreQuestion';
import { nomDuChapitre, type Chapitre } from '../domain/chapitres';
import { EDITIONS, MATIERES, type IdMatiere } from '../domain/matieres';
import { avisMontres, corrigeEnImage, itemsMontres, lienFiche, mentionGemini, notes, qeRemplaces, questionsDe, sansReponseDite, signalements, type ChapitreAnnales, type FichierLu, type Groupe, type ItemMontre, type Question } from '../domain/questions';
import { correctionDe, trouveQuelqueChose, type EcartGarde } from '../domain/numerosAnnales';
import type { FiltreChapitre } from '../domain/routes';
import type { Serie, TypeSerie } from '../domain/series';
import { chapitreMontre, chapitres, surChangementCours } from '../services/cours';
import { EDITION } from '../services/espace';
import { textePartie } from '../domain/placeQuestion';
import { annales, chapitresConnus, surChangementQcm } from '../services/qcm';
import { etatFlashcards, tableau } from '../services/flashcards';
import { choix, corrigerPlace, placeur, toutPlacer } from '../services/faireQcm';
import { anneeVue } from '../domain/cours';
import { titreCourt } from '../domain/fiches';
import { ancreCours } from '../domain/routes';
import { partirLire } from './retourLecture';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { icone } from './icones';
import { lotImages, oublierLot, zonesEnImages as zonesEn, type LotImages } from './imagesQcm';
import { choixReponse, origineReponse, propositionsJustes } from './reponseQuestion';
import { redessinPrudent } from './redessin';
import { pucesMatieres, segments } from './segments';

// Un chapitre à l'écran : déjà lu (`c`), ou seulement vu dans le Drive (`g`). Deux éditions du même chapitre n'en font qu'un.
export interface Entree { cle: string; m: IdMatiere; c: ChapitreAnnales | undefined; g: Groupe[]; titre: string; s: Serie | undefined; ed: string | null }
export type Liste = 'annales' | 'sup' | 'colles' | 'ebc';
export const LISTES: { valeur: Liste; texte: string; types: readonly TypeSerie[]; vide: string }[] = [
  { valeur: 'annales', texte: 'Annales', types: [], vide: 'Aucune annale dans cette matière. Le site lit les sujets et les corrigés du dossier «\u00a0ACC\u00a0» de chaque matière.' },
  { valeur: 'sup', texte: 'QCM sup', types: ['seance', 'qe'], vide: 'Aucune Séance ni aucun QE dans cette matière. Le site les lit dans le dossier «\u00a0QE\u00a0» de chaque matière.' },
  { valeur: 'colles', texte: 'Colles', types: ['colle'], vide: 'Aucune colle dans cette matière. Le site les lit dans le dossier «\u00a0QE\u00a0» de chaque matière.' },
  { valeur: 'ebc', texte: 'EBC', types: ['ebc'], vide: 'Aucun examen blanc dans cette matière. Le site les lit à la racine du dossier de chaque matière.' },
];
export const dansListe = (t: TypeSerie | undefined, l: Liste): boolean => (t ? LISTES.find((x) => x.valeur === l)!.types.includes(t) : l === 'annales');
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const TYPES: Record<TypeQuestion, string> = { multiple: 'plusieurs réponses possibles', unique: 'une seule réponse', patron: 'une lettre par combinaison', cause: 'cause à effet' };
const nomAnnee = (q: Question): string => q.bandeau || String(q.a);

export function entrees(m: IdMatiere): Entree[] {
  const r = new Map<string, Entree>();
  const montrer = (cle: string, c: ChapitreAnnales | undefined, titre: string, g?: Groupe): Entree => { const e = r.get(cle) ?? { cle, m, c, g: [], titre: titreCourt(titre), s: c?.s ?? g?.s, ed: c?.ed ?? (g?.annee ? EDITIONS[g.annee] : null) }; r.set(cle, e); return e; };
  for (const c of annales.chapitres()) if (c.m === m) montrer(c.id, c, c.titre);
  for (const g of annales.groupes()) if (g.m === m) { const c = annales.chapitreDe(g); montrer(c?.id ?? g.cle, c, c?.titre ?? g.nom, g).g.push(g); }
  return [...r.values()].sort((a, b) => (a.s && b.s ? (b.ed ?? '').localeCompare(a.ed ?? '') : 0) || a.titre.localeCompare(b.titre, 'fr', { numeric: true }) || (a.c?.partie ?? '').localeCompare(b.c?.partie ?? ''));
}
export const lien = (e: Entree, l: readonly Chapitre[]) => lienFiche(e.c ?? { m: e.m, titre: e.titre, ...(e.s ? { s: e.s } : {}) }, l, (n) => chapitreMontre(e.m, n));
// Où en est la lecture : une phrase, et si c'est un problème.
export function etat(e: Entree): { texte: string; alerte?: boolean } | null {
  const en = annales.enCours;
  if (en && e.g.some((g) => g.cle === en.cle)) return { texte: en.total ? `Lecture, page ${en.page} sur ${en.total}…` : 'Lecture…' };
  const erreur = e.g.map((g) => annales.erreurs.get(g.cle)).find(Boolean);
  if (erreur) return { texte: erreur.message, alerte: true };
  if (!e.c) return e.g.every((g) => !g.sujet) ? { texte: 'Corrigé sans son sujet : rien à lire.', alerte: true } : e.s && e.g.every((g) => !g.corrige && annales.aJour(g)) ? { texte: 'Sujet sans son corrigé : pas lu.', alerte: true } : { texte: EDITION === 'stable' ? 'Pas encore lu' : 'Pas encore lu : touche pour le lire' };
  const attente = e.c.attente + (e.c.avant ?? []).reduce((n, x) => n + (x.attente ?? 0), 0);
  if (attente) return { texte: `${pluriel(attente, 'page')} scannée${attente > 1 ? 's' : ''} à lire avec Gemini`, alerte: true };
  if (annales.enRangement === e.c.id) return { texte: 'Gemini cherche le chapitre de chaque question…' };
  if (annales.enRecherche === e.c.id) return { texte: 'Gemini cherche dans le corrigé les réponses pas trouvées…' };
  const sans = annales.erreurs.get(`reponse:${e.c.id}`);
  if (sans) return { texte: `Réponses pas encore cherchées par Gemini\u00a0: ${sans.message}` };
  const numeros = annales.erreurs.get(`numeros:${e.c.id}`);
  if (numeros) return { texte: `Numéros différents entre le sujet et le corrigé, pas encore comparés par Gemini\u00a0: ${numeros.message}` };
  const rate = annales.erreurs.get(`ranger:${e.c.id}`);
  if (rate) return { texte: `Questions pas encore rangées par chapitre\u00a0: ${rate.message}` };
  return e.g.some((g) => !annales.aJour(g)) ? { texte: e.g.some((g) => annales.ancienneLecture(g)) ? 'Va être relu : la lecture a été améliorée' : 'Nouvelle version à lire' } : null;
}

// Ce qui est ouvert, gardé d'un onglet à l'autre (pas après une fermeture de l'app).
let listeOuverte: Liste = 'annales';
let matiereOuverte: IdMatiere | null = null;
let ouvert: string | null = null; // clé d'une entrée
let questionOuverte: string | null = null;
let filtreVu = '';

// Depuis l'onglet : « Options » d'un document ouvre sa page ici.
export function ouvrirDansOptions(e: Entree, liste: Liste): void { matiereOuverte = e.m; listeOuverte = liste; ouvert = e.cle; questionOuverte = null; e.g.forEach((g) => annales.ouvrir(g)); }
export function ecranLectures(filtre?: FiltreChapitre): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran', 'data-ecran': 'qcm', 'data-lectures': '' });
  const voulu = filtre ? `${filtre.matiere}:${filtre.chapitre}` : '';
  let chercher = !!filtre && voulu !== filtreVu; // venu d'un chapitre de l'onglet Cours : ses annales s'ouvrent, une seule fois
  if (chercher) { matiereOuverte = filtre!.matiere; ouvert = questionOuverte = null; }
  filtreVu = voulu;
  let vivant = true;
  let changeLien: string | null = null; // chapitre ou question dont le volet « Changer » est ouvert
  let images: { cle: string; element: HTMLElement; lot: LotImages } | null = null; // gardées tant que la question reste la même : un redessin ne les fait pas clignoter
  const oublierImages = (): void => { oublierLot(images?.lot); images = null; };
  const aller = (quoi: () => void): void => { quoi(); maj(); ecran.closest('.centre')?.scrollTo(0, 0); };

  const entete = (titre: string, retour?: [string, () => void]): HTMLElement => h('header', { class: 'entete' }, h('div', { class: 'entete-titre' },
    retour ? (() => { const b = bouton(retour[0], () => aller(retour[1]), 'retour-qcm', { 'data-retour': '' }); b.prepend(icone('ChevronLeft', 18)); return b; })() : null, h('h1', {}, titre)));

  // ---- une image découpée dans le PDF
  const zonesEnImages = (source: FichierLu | undefined, zones: Zone[], quoi: string, petit = false): HTMLElement => zonesEn(images!.lot, source, zones, quoi, { petit }).element;

  // ---- une question
  function vueQuestion(e: Entree, l: Question[], q: Question): void {
    const fichier = (id: string | null): FichierLu | undefined => annales.chapitres().flatMap((c) => [c, ...(c.avant ?? [])]).flatMap((p) => [p.sujet, ...(p.corrige ? [p.corrige] : [])]).find((f) => f.f === id);
    const cle = JSON.stringify([q, fichier(q.sujet)?.v, q.corrige && fichier(q.corrige)?.v]);
    const i = l.indexOf(q), voisin = (n: number, texte: string): HTMLElement => bouton(texte, () => aller(() => { questionOuverte = l[i + n]!.id; }), '', { disabled: !l[i + n], [`data-question-${n > 0 ? 'suivante' : 'precedente'}`]: '' });
    ecran.append(entete(`${nomAnnee(q)}, question ${q.n}`, [e.titre, () => { questionOuverte = null; }]));
    if (images?.cle !== cle) {
      oublierImages();
      const lot: LotImages = lotImages(() => vivant && images?.lot === lot);
      images = { cle, element: h('div', { class: 'qcm-question' }), lot };
      const avis = signalements(q), enImage = corrigeEnImage(q) && !!fichier(q.corrige);
      const pages = (z: Zone[]): string => { const p = [...new Set(z.map((x) => x.p))]; return `page${p.length > 1 ? 's' : ''} ${p.join(' et ')}`; };
      // Images à l'intérieur d'un volet : dessinées seulement quand je l'ouvre.
      const volet = (titre: string, attrs: Record<string, string>, source: FichierLu | undefined, zones: Zone[]): HTMLElement => {
        const d = h('details', { class: 'qcm-volet', ...attrs }, h('summary', {}, titre));
        d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) d.append(zonesEnImages(source, zones, titre)); });
        return d;
      };
      // En image, le texte des propositions est dans l'image : ici leur lettre, et VRAI ou FAUX même sans explication.
      const item = (x: ItemMontre): HTMLElement => {
        const dit = x.vrai === undefined ? (q.image && x.juste ? 'Bonne réponse' : null) : q.image || x.v !== undefined || x.j ? (x.vrai ? 'VRAI' : 'FAUX') : null;
        return h('li', { 'data-item': x.l, class: x.juste ? 'juste' : '' }, h('span', { class: 'qcm-lettre' }, x.l), h('div', {}, q.image ? null : h('p', {}, x.t),
          dit ? h('p', { class: 'detail', 'data-justification': x.l }, `${dit}${x.j && !enImage ? `\u00a0: ${x.j}` : ''}`) : null));
      };
      images.element.append(
        h('section', { class: 'grand-bloc', 'data-question-sujet': '' },
          q.annulee ? h('p', { class: 'message' }, 'Concours annulé cette année-là.') : null,
          ...(q.image
            ? [q.zonesCommun.length ? zonesEnImages(fichier(q.sujet), q.zonesCommun, 'Données communes') : null, zonesEnImages(fichier(q.sujet), q.zones, 'Question')]
            : [q.commun ? h('p', { class: 'qcm-commun', 'data-commun': '' }, q.commun) : null, h('p', { class: 'qcm-enonce', 'data-enonce': '' }, q.enonce), q.figures.length ? zonesEnImages(fichier(q.sujet), q.figures, 'Figure', true) : null]),
          h('ol', { class: 'qcm-items' }, ...itemsMontres(q).map(item))),
        h('section', { class: 'grand-bloc', 'data-question-reponse': '' },
          h('p', { class: 'qcm-reponse', 'data-reponses': q.rep ?? '' }, q.rep ? `Réponse${q.rep.length > 1 ? 's' : ''}\u00a0: ${[...q.rep].join(', ')}` : sansReponseDite(q) ? 'Pas de réponse dans le corrigé' : 'Réponse pas trouvée'),
          h('p', { class: 'detail' }, `${TYPES[q.type]}${q.par === 'gemini' ? ', lue par Gemini' : ''}`),
          sansReponseDite(q) ? h('p', { class: 'detail', 'data-sans-reponse': '' }, 'Elle n\'est ni notée ni proposée dans tes QCM.') : null,
          propositionsJustes(q),
          origineReponse(q),
          ...notes(q).map((t) => h('p', { class: 'detail', 'data-note-question': '' }, t)),
          ...avis.map((t) => h('p', { class: 'message alerte-texte', 'data-signalement': '' }, `À vérifier\u00a0: ${t}`)),
          q.mod?.length ? h('p', { class: 'detail', 'data-modifiee': '' }, `Changé dans la dernière édition\u00a0: ${q.mod.join(', ')}`) : null),
        q.zones.length ? volet(q.image ? `Sujet, ${pages(q.zones)}` : `Voir la question dans le sujet, ${pages(q.zones)}`, { 'data-voir-sujet': '' }, fichier(q.sujet), [...q.zonesCommun, ...q.zones]) : '',
        enImage ? h('section', { class: 'grand-bloc', 'data-corrige-image': '' }, h('p', { class: 'detail' }, `Ce corrigé contient des formules\u00a0: le voici en image, ${pages(q.zonesCorrige)}.`), zonesEnImages(fichier(q.corrige), q.zonesCorrige, 'Corrigé')) : q.zonesCorrige.length ? volet(`Voir le corrigé, ${pages(q.zonesCorrige)}`, { 'data-voir-corrige': '' }, fichier(q.corrige), q.zonesCorrige) : h('p', { class: 'detail' }, q.corrige ? 'Pas de corrigé détaillé pour cette question\u00a0: la grille seulement.' : 'Pas de corrigé.'),
      );
    }
    ecran.append(images.element, voletChoix(`reponse:${q.id}`, q.rep ? 'Corriger la réponse' : 'Mettre la réponse moi-même', { 'data-corriger-reponse': '' }, () => [choixReponse(q, () => { changeLien = null; })]), seRange(q) ? blocChapitre(q) : '', blocPlace(q) ?? '', h('div', { class: 'actions' }, voisin(-1, 'Question précédente'), voisin(1, 'Question suivante')));
  }

  // Sa place dans ma fiche : « page 12, à lire jusqu'à la page 14 », avec « − » et « + » pour corriger. Ma correction n'est jamais remplacée.
  function blocPlace(q: Question): HTMLElement | null {
    const c = choix.ficheDeQuestion(q), suite = c ? tableau.vueChapitre(c).suite : [];
    if (!c || !suite.length) return null;
    const r = choix.trouvee(q, c), moi = q.pl?.par === 'moi', plusieurs = new Set(suite.map((x) => x.fichier)).size > 1;
    const nom = (i: number): string => `page ${suite[i]!.page}${plusieurs ? ` (partie ${c.parties[suite[i]!.morceau]?.n ?? 1})` : ''}`;
    const href = r ? ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: suite[r.page]!.fichier, page: suite[r.page]!.page, ...anneeVue(c) }) : '';
    const lire = r ? h('a', { class: 'bouton', href, 'data-voir-page': '' }, 'Voir la page') : null;
    const ici = { matiere: matiereOuverte, liste: listeOuverte, ouvert, question: q.id };
    lire?.addEventListener('click', () => partirLire(href, { texte: 'QCM', ancre: location.hash, revenir: () => { matiereOuverte = ici.matiere; listeOuverte = ici.liste; ouvert = ici.ouvert; questionOuverte = ici.question; } }));
    const corriger = (f: (x: { page: number; fin: number }) => { page: number; fin: number }): Promise<boolean> => enregistrement(corrigerPlace(q.id, f));
    const reglage = (titre: string, cle: 'page' | 'fin', i: number, min: number): HTMLElement => h('div', { class: 'qcm-place' }, h('span', { class: 'detail' }, titre), h('span', { class: 'pages-cadre' },
      bouton('−', () => corriger((x) => ({ ...x, [cle]: x[cle] - 1 })), 'petit pas', { 'aria-label': `${titre}, une page de moins`, [`data-${cle}-moins`]: '', disabled: i <= min }),
      h('span', { class: 'pages-texte' }, h('strong', {}, nom(i))),
      bouton('+', () => corriger((x) => ({ ...x, [cle]: x[cle] + 1, ...(cle === 'page' ? { fin: Math.max(x.fin, x.page + 1) } : {}) })), 'petit pas', { 'aria-label': `${titre}, une page de plus`, [`data-${cle}-plus`]: '', disabled: i >= suite.length - 1 })));
    return h('section', { class: 'grand-bloc', 'data-place-question': r ? q.pl!.par : 'sans' },
      h('p', { class: 'qcm-lien', 'data-place': '' }, r ? `Dans ta fiche\u00a0: ${nom(r.page)}${r.fin > r.page ? `, à lire jusqu'à la ${nom(r.fin)}` : ''}` : 'Dans ta fiche\u00a0: pas de place'),
      h('p', { class: 'detail' }, r ? (moi ? 'Choisie par toi.' : 'Trouvée par Gemini.') : q.pl?.page ? `${moi ? 'La page que tu avais choisie' : 'Sa page'} n'est plus dans ta fiche.` : q.pl ? 'Gemini n\'était pas sûr.' : 'Pas encore cherchée.'),
      etatFlashcards().placerQuestions ? null : h('p', { class: 'detail' }, '«\u00a0Placer les questions dans le cours\u00a0» est éteint dans les réglages\u00a0: cette place ne sert pas.'),
      r ? h('div', { class: 'qcm-places' }, reglage('Page de la notion', 'page', r.page, 0), reglage('À lire jusqu\'à', 'fin', r.fin, r.page)) : null,
      h('div', { class: 'actions' }, lire, r ? null : bouton('Choisir la page', () => corriger((x) => x), '', { 'data-choisir-place': '' })));
  }

  // Volet « Changer » : ses boutons n'existent que volet ouvert ; un redessin le laisse ouvert.
  function voletChoix(cle: string, titre: string, attrs: Record<string, string>, boutons: () => (HTMLElement | null)[]): HTMLElement {
    const d = h('details', { class: 'qcm-volet', ...attrs, open: changeLien === cle }, h('summary', {}, titre));
    const remplir = (): void => {
      if (d.open) changeLien = cle; else if (changeLien === cle) changeLien = null;
      if (d.open && d.children.length === 1) d.append(h('div', { class: 'actions' }, ...boutons()));
    };
    d.addEventListener('toggle', remplir);
    if (d.open) remplir();
    return d;
  }
  // Le chapitre d'une question de Séance, de colle ou d'EBC : choisi par Gemini, ou par moi.
  const montreChap = (q: Question): number | null => (q.chap && q.chap.n !== null ? chapitreMontre(q.m, q.chap.n) : null);
  function blocChapitre(q: Question): HTMLElement {
    const tous = chapitres(), n = montreChap(q), connus = chapitresConnus(q.m);
    const choisir = (x: number | null): Promise<boolean> => { changeLien = null; return enregistrement(annales.rangerMoi(q.id, x)); };
    return h('section', { class: 'grand-bloc', 'data-chapitre-question': n === null ? (q.chap ? 'sans' : 'attente') : String(n) },
      h('p', { class: 'qcm-lien' }, n !== null ? `Chapitre\u00a0: ${nomDuChapitre(tous, q.m, n)}` : q.chap ? 'Sans chapitre' : connus.length ? 'Chapitre pas encore cherché' : 'Aucune fiche dans cette matière pour l\'instant'),
      q.chap ? h('p', { class: 'detail' }, q.chap.par === 'moi' ? 'Choisi par toi.' : n !== null ? 'Choisi par Gemini.' : 'Gemini n\'a pas trouvé de chapitre sûr. La question sera reproposée quand un nouveau chapitre arrivera.') : null,
      voletChoix(q.id, n !== null ? 'Changer' : 'Choisir le chapitre', { 'data-changer-chapitre': '' }, () => [
        ...connus.filter((c) => chapitreMontre(q.m, c.n) !== n).map((c) => bouton(nomDuChapitre(tous, q.m, chapitreMontre(q.m, c.n)), () => choisir(c.n), '', { 'data-ranger': String(c.n) })),
        q.chap?.par === 'moi' && n === null ? null : bouton('Sans chapitre', () => choisir(null), '', { 'data-ranger': 'aucun' })]));
  }

  // ---- un chapitre : son lien avec mes fiches, ses années, ses signalements
  function vueChapitre(e: Entree): void {
    const l = e.c ? questionsDe(annales.toutes(), e.c.id) : [];
    ecran.append(entete(e.titre, ['QCM', () => { ouvert = questionOuverte = null; }]));
    const s = etat(e);
    if (e.c?.sous) ecran.append(h('p', { class: 'qcm-lien', 'data-nom-partie': '' }, e.c.sous));
    ecran.append(h('p', { class: 'detail' }, [e.c?.partie ? textePartie(e.c.partie).replace('p', 'P') : '', e.c?.ed ? `édition ${e.c.ed}` : '', e.c ? pluriel(l.length, 'question') : ''].filter(Boolean).join(', ')));
    if (s) ecran.append(h('p', { class: `message${s.alerte ? ' alerte-texte' : ''}`, 'data-etat-lecture': '', role: 'status' }, s.texte));
    if (s?.alerte && e.g.some((g) => g.sujet && !annales.aJour(g))) ecran.append(h('div', { class: 'actions' }, bouton('Réessayer', () => e.g.forEach((g) => annales.ouvrir(g)), '', { 'data-relire': '' })));
    if (!e.c) return;
    if (!e.s || e.s.t === 'qe') ecran.append(blocLien(e, e.c));
    const gemini = mentionGemini(l);
    if (gemini) ecran.append(h('p', { class: 'message', 'data-lu-par-gemini': '' }, gemini));
    for (const t of avisMontres(e.c)) ecran.append(h('p', { class: 'message alerte-texte', 'data-avis-chapitre': '' }, `À vérifier\u00a0: ${t}`));
    for (const x of e.c.ecarts ?? []) ecran.append(blocEcart(e, e.c, x));
    if (annales.illisibles(e.c) && !s) ecran.append(h('div', { class: 'actions' }, bouton('Renvoyer ces pages à Gemini', () => annales.reessayerPages(e.c!.id), '', { 'data-renvoyer-pages': '' })));
    const relue = annales.relues.get(e.c.sujet.f);
    if (relue) ecran.append(h('p', { class: 'message', 'data-relue-par': '' }, relue.habituel ? `Le meilleur modèle n'était pas disponible (quota épuisé, réservé à tes cours du jour, ou surcharge)\u00a0: pages relues avec le modèle habituel, ${relue.modele}.` : `Pages relues avec un modèle plus puissant, ${relue.modele}.`));
    const annees = new Map<string, Question[]>(), tous = chapitres();
    // Annales : par année. Séance, colle, EBC : par chapitre, « Sans chapitre » à la fin. QE : toutes ensemble.
    const groupe = (q: Question): string => (!q.s ? nomAnnee(q) : !seRange(q) ? 'Questions' : montreChap(q) !== null ? nomDuChapitre(tous, q.m, montreChap(q)!) : q.chap ? 'Sans chapitre' : 'Questions');
    const rang = (q: Question): number => (seRange(q) ? montreChap(q) ?? Infinity : 0);
    for (const q of e.s ? [...l].sort((a, b) => (rang(a) === rang(b) ? a.n - b.n : rang(a) - rang(b))) : l) annees.set(groupe(q), [...(annees.get(groupe(q)) ?? []), q]);
    for (const [nom, qs] of annees) ecran.append(h('section', { class: 'grand-bloc qcm-annee', 'data-annee': nom }, h('h2', {}, nom, h('small', {}, pluriel(qs.length, 'question'))),
      h('div', { class: 'qcm-numeros' }, ...qs.map((q) => {
        const n = signalements(q).length;
        return bouton(`Q${q.n}${n ? ' !' : ''}`, () => aller(() => { questionOuverte = q.id; }), 'numero-question', { 'data-question': q.id, 'aria-label': `Question ${q.n}${n ? ', à vérifier' : ''}` });
      }))));
  }
  // Le sujet et le corrigé n'ont pas les mêmes numéros : ce que Gemini propose, et mon accord. Rien n'est appliqué avant.
  function blocEcart(e: Entree, c: ChapitreAnnales, x: EcartGarde): HTMLElement {
    const nums = (l: readonly number[]): string => l.join(', '), rep = (n: number): string => { const q = questionsDe(annales.toutes(), c.id).find((y) => y.n === n && x.k === `${y.a}${y.v ? `-${y.v}` : ''}`); return q?.rep && x.accord === 'oui' ? ` (${[...q.rep].join(', ')})` : ''; };
    const dire = (a: 'oui' | 'non') => (): Promise<boolean> => enregistrement(annales.accorder(c.id, x, a));
    const trouve = trouveQuelqueChose(x), etat = x.accord ?? (!x.prop ? 'attente' : trouve ? 'proposition' : 'rien');
    const justes = (k: ReturnType<typeof correctionDe>): string => { const l = k ? k.rep || Object.keys(k.d?.vf ?? {}).filter((y) => k.d!.vf[y]).sort().join('') : ''; return l ? `, qui dit VRAI à ${[...l].join(', ')}` : ''; };
    return h('section', { class: 'grand-bloc', 'data-ecart': etat },
      h('p', { class: 'qcm-lien' }, e.s ? 'Numéros différents dans le corrigé' : `${x.libelle}\u00a0: numéros différents dans le corrigé`),
      h('p', { class: 'detail' }, `Questions du sujet sans correction\u00a0: ${nums(x.questions)}. Corrections du corrigé sans question\u00a0: ${nums(x.corrections.map((y) => y.n))}.`),
      trouve ? h('ul', { class: 'detail' }, ...x.questions.map((n) => { const k = correctionDe(x, n); return h('li', { 'data-association': String(n) }, k ? `Question ${n}${rep(n)}\u00a0: correction ${k.n}${justes(k)}` : `Question ${n}\u00a0: pas trouvée`); })) : null,
      h('p', { class: etat === 'proposition' || etat === 'rien' ? 'message alerte-texte' : 'detail' }, etat === 'attente' ? 'Gemini va comparer leurs textes, puis tu décideras. En attendant, aucune réponse n\'est donnée.' : etat === 'proposition' ? 'À vérifier\u00a0: Gemini propose cette association d\'après les textes. Elle ne sert que si tu l\'acceptes.' : etat === 'rien' ? 'À vérifier\u00a0: Gemini n\'a pas su dire quelle correction va avec quelle question. Ouvre la question et mets la réponse toi-même.' : etat === 'oui' ? 'Association acceptée par toi.' : 'Association refusée par toi\u00a0: ces questions restent sans réponse du corrigé.'),
      trouve ? h('div', { class: 'actions' }, x.accord === 'oui' ? null : bouton('Accepter', dire('oui'), x.accord ? '' : 'principal', { 'data-accepter-numeros': '' }), x.accord === 'non' ? null : bouton(x.accord ? 'Annuler cette association' : 'Refuser', dire('non'), '', { 'data-refuser-numeros': '' })) : null);
  }
  function blocLien(e: Entree, c: ChapitreAnnales): HTMLElement {
    const tous = chapitres(), x = lien(e, tous);
    const nom = x.numero !== null ? nomDuChapitre(tous, e.m, x.numero) : null;
    const choisir = (n: number | null): Promise<boolean> => { changeLien = null; return enregistrement(annales.lier(c.id, n)); };
    const choix = (l: Chapitre[]): HTMLElement[] => l.map((y) => bouton(nomDuChapitre(tous, e.m, y.numero), () => choisir(y.commun ?? y.numero), '', { 'data-lier': String(y.numero) }));
    const changer = voletChoix(c.id, nom || x.choisi ? 'Changer' : 'Choisir un autre chapitre', { 'data-changer-lien': '' }, () => [...choix(tous.filter((y) => y.matiere === e.m && y.numero !== x.numero)), x.choisi && x.numero === null ? null : bouton('Aucun chapitre', () => choisir(null), '', { 'data-lier': 'aucun' })]);
    if (nom || x.choisi) return h('section', { class: 'grand-bloc', 'data-lien-fiche': String(x.numero ?? 'aucun') }, h('p', { class: 'qcm-lien' }, nom ? `Va avec ta fiche\u00a0: ${nom}${c.partie ? `, ${textePartie(c.partie)}` : ''}${c.sous ? ` (${c.sous})` : ''}` : 'Ne va avec aucune de tes fiches'), changer);
    return h('section', { class: 'grand-bloc', 'data-lien-fiche': 'demander' }, h('p', { class: 'qcm-lien' }, x.propositions.length ? `Avec quel chapitre de tes fiches ${e.s ? 'va ce QE' : 'vont ces annales'}\u00a0?` : 'Aucune de tes fiches n\'a ce titre pour l\'instant.'),
      x.propositions.length ? h('div', { class: 'actions' }, ...choix(x.propositions)) : null, changer);
  }

  // ---- la liste
  // « Tout lire maintenant » : toutes les matières, d'affilée ; l'écran dit toujours combien il en reste et pourquoi c'est arrêté.
  function blocToutLire(): HTMLElement | null {
    const t = annales.etatTout(), n = annales.restantes().length, ratees = annales.ratees(), en = annales.enCours, lecture = t?.etat === 'lecture';
    if (!t && !n) return null;
    const seuls = annales.groupes().filter((g) => g.s && g.sujet && !g.corrige && annales.aJour(g) && !annales.chapitreDe(g)).length;
    const reste = `${pluriel(n, 'série')} à lire`;
    const suite = ' La lecture reprendra toute seule où elle en était.';
    const obstacles = {
      session: `Ta session Google a expiré\u00a0: touche le bandeau en haut de l'écran pour te reconnecter.${suite}`, 'hors-ligne': `Pas de réseau.${suite}`,
      flashcards: `En pause\u00a0: des flashcards sont en cours d'écriture.${suite}`, sauvegarde: `En attente de ta sauvegarde (icône de nuage en bas à droite).${suite}`,
    };
    const dit: (string | null)[] = !t ? [] : lecture
      ? [en ? `${en.nom}${en.total ? `, page ${en.page} sur ${en.total}` : ''}` : annales.enRangement ? 'Gemini cherche le chapitre de chaque question…' : null, 'Reste dans l\'app\u00a0: l\'écran reste allumé.']
      : t.etat === 'pause' ? [t.obstacle ? obstacles[t.obstacle] : t.coupure ? `Google ne répond pas pour l'instant.${suite} Tu peux aussi toucher «\u00a0Reprendre\u00a0».` : null]
      : t.etat === 'limite' ? [`Version de test\u00a0: arrêt après ${pluriel(annales.limite!, 'série')}. Touche encore le bouton pour les suivantes.`]
      : t.etat === 'arrete' ? ['Lecture arrêtée. Ce qui est lu est gardé. Le reste ne se lira que si tu l\'ouvres, si tu touches ce bouton, ou à la prochaine ouverture de l\'app.']
      : [n ? 'Lecture terminée.' : 'Tout est lu.'];
    if (t?.gemini) dit.push(`Gemini ne peut pas lire les pages scannées pour l'instant\u00a0: ${t.gemini} Elles seront reprises toutes seules, app ouverte.`);
    if (t && ratees) dit.push(`${pluriel(ratees, 'série')} n'${ratees > 1 ? 'ont' : 'a'} pas pu être lue${ratees > 1 ? 's' : ''}\u00a0: la raison est écrite dans sa liste.`);
    if (t && seuls) dit.push(`${pluriel(seuls, 'sujet')} sans corrigé\u00a0: pas lu${seuls > 1 ? 's' : ''}.`);
    return h('section', { class: 'grand-bloc', 'data-tout-lire': t?.etat ?? 'non' },
      h('p', { role: 'status', 'data-reste': String(n) }, lecture ? `Lecture en cours, il reste ${pluriel(n, 'série')}.` : n ? reste[0]!.toUpperCase() + reste.slice(1) : 'Plus rien à lire'),
      ...dit.filter((x): x is string => !!x).map((x) => h('p', { class: 'detail' }, x)),
      h('div', { class: 'actions' },
        !lecture && n && !(t?.etat === 'pause' && t.obstacle) ? bouton(t?.etat === 'pause' ? 'Reprendre' : 'Tout lire maintenant', () => annales.toutLire(), 'accent', { 'data-tout-lire-lancer': '' }) : null,
        lecture || t?.etat === 'pause' ? bouton('Arrêter', () => annales.arreterTout(), '', { 'data-tout-lire-arreter': '' }) : null));
  }

  // « Tout placer dans le cours » : les questions déjà lues, associées à leur page. Les PDF à lire passent d'abord.
  function blocToutPlacer(): HTMLElement | null {
    if (!etatFlashcards().placerQuestions) return h('section', { class: 'grand-bloc', 'data-tout-placer': 'eteint' }, h('p', {}, 'Placer les questions dans le cours\u00a0: éteint dans Réglages > Fonctions par onglet.'));
    const r = placeur.reste(), { etat, obstacle, gemini } = placeur.etat(), en = placeur.enCours, pasLues = annales.restantes().length, attend = etat === 'pause' && !!annales.enCours;
    if (etat === 'non' && !r.questions && !r.sansFiche && !r.sansTexte) return null;
    const raisons = { session: 'Ta session Google a expiré\u00a0: touche le bandeau en haut de l\'écran pour te reconnecter.', 'hors-ligne': 'Pas de réseau.', flashcards: 'En pause\u00a0: des flashcards sont en cours d\'écriture.', sauvegarde: 'En attente de ta sauvegarde (icône de nuage en bas à droite).' };
    const suite = ' Cela reprendra tout seul, app ouverte.';
    const dit: (string | null)[] = [
      en ? `${titreCourt(en.chapitre.titre)}. Reste dans l'app\u00a0: l'écran reste allumé.` : null,
      attend ? 'Attend la fin de la lecture des PDF.' : etat === 'pause' && (obstacle || gemini) ? `${obstacle ? raisons[obstacle] : `Gemini ne répond pas pour l'instant\u00a0: ${gemini}`}${suite}` : null,
      etat === 'limite' ? `Version de test\u00a0: arrêt après ${pluriel(placeur.limite!, 'chapitre')}. Touche encore le bouton pour les suivants.` : null,
      etat === 'arrete' ? 'Arrêté. Les places trouvées sont gardées.' : null,
      r.rates && etat !== 'en-cours' ? `${pluriel(r.rates, 'chapitre')} sans réponse utilisable de Gemini\u00a0: réessayé plus tard, ou si tu touches le bouton.` : null,
      r.sansFiche ? `${pluriel(r.sansFiche, 'document')} sans fiche dans tes cours\u00a0: sauté${r.sansFiche > 1 ? 's' : ''}.` : null,
      r.sansTexte ? `${pluriel(r.sansTexte, 'chapitre')} en images jamais lues\u00a0: sauté${r.sansTexte > 1 ? 's' : ''}.` : null,
      pasLues ? `${pluriel(pasLues, 'série')} pas encore lue${pasLues > 1 ? 's' : ''}\u00a0: leurs questions viendront après.` : null,
    ];
    return h('section', { class: 'grand-bloc', 'data-tout-placer': etat },
      h('p', { role: 'status', 'data-reste-places': String(r.questions) }, r.questions ? `${pluriel(r.questions, 'question')} à placer dans le cours, ${pluriel(r.chapitres, 'chapitre')}` : 'Plus rien à placer dans le cours'),
      ...dit.filter((x): x is string => !!x).map((x) => h('p', { class: 'detail' }, x)),
      h('div', { class: 'actions' },
        etat !== 'en-cours' && r.questions && !attend && !(etat === 'pause' && obstacle) ? bouton(etat === 'pause' ? 'Reprendre' : 'Tout placer dans le cours', toutPlacer, '', { 'data-tout-placer-lancer': '' }) : null,
        etat === 'en-cours' || etat === 'pause' ? bouton('Arrêter', () => placeur.arreter(), '', { 'data-tout-placer-arreter': '' }) : null));
  }

  function vueListe(): void {
    const b = h('a', { class: 'bouton retour-qcm', href: '#/qcm', 'data-retour-onglet': '' }, 'QCM'); b.prepend(icone('ChevronLeft', 18));
    ecran.append(h('header', { class: 'entete' }, h('div', { class: 'entete-titre' }, b, h('h1', {}, 'Options des QCM'))), h('p', { class: 'detail' }, 'Ce que le site a lu dans tes annales, tes QCM sup, tes colles et tes examens blancs.'));
    if (!annales.charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    const tout = blocToutLire();
    if (tout) ecran.append(tout);
    const places = blocToutPlacer();
    if (places) ecran.append(places);
    ecran.append(segments(LISTES, listeOuverte, (v) => aller(() => { listeOuverte = v; }), 'Annales, QCM sup, colles ou EBC'));
    const douteuses = annales.toutes().filter((q) => !q.hors && signalements(q).length), parMatiere = MATIERES.map((m) => ({ m, n: douteuses.filter((q) => q.m === m.id).length })).filter((x) => x.n);
    ecran.append(h('p', { class: 'detail', 'data-total-a-verifier': String(douteuses.length) }, douteuses.length ? `${pluriel(douteuses.length, 'question')} à vérifier en tout\u00a0: ${parMatiere.map((x) => `${x.m.court} ${x.n}`).join(', ')}.` : 'Aucune question à vérifier.'));
    const nombres: Partial<Record<IdMatiere, number>> = {};
    for (const q of annales.toutes()) if (!q.hors && dansListe(q.s, listeOuverte)) nombres[q.m] = (nombres[q.m] ?? 0) + 1;
    matiereOuverte ??= annales.toutes()[0]?.m ?? annales.groupes()[0]?.m ?? 'biomarqueurs';
    ecran.append(pucesMatieres(matiereOuverte, (m) => aller(() => { matiereOuverte = m; }), { nombres }));
    const l = entrees(matiereOuverte).filter((e) => dansListe(e.s?.t, listeOuverte));
    if (!l.length) { ecran.append(h('p', { class: 'vide', 'data-aucune-annale': '' }, LISTES.find((x) => x.valeur === listeOuverte)!.vide)); return; }
    const liste = (l: Entree[]): HTMLElement => h('ul', { class: 'qcm-chapitres' }, ...l.map((e) => {
      const qs = e.c ? questionsDe(annales.toutes(), e.c.id) : [], s = etat(e);
      const annees = [...new Set(qs.map((q) => q.a))], aVerifier = qs.filter((q) => signalements(q).length).length + (e.c ? avisMontres(e.c).length + (e.c.ecarts ?? []).filter((x) => x.prop && !x.accord && trouveQuelqueChose(x)).length : 0);
      const b = h('button', { type: 'button', class: 'chap-bloc', 'data-annales': e.cle }, h('span', { class: 'chap-nom' }, `${e.titre}${e.c?.partie ? `, ${textePartie(e.c.partie)}` : ''}`),
        e.c?.sous ? h('span', { class: 'chap-sous', 'data-nom-partie': '' }, e.c.sous) : null,
        h('span', { class: 'chap-sous' }, e.s ? [e.ed, e.c ? pluriel(qs.length, 'question') : ''].filter(Boolean).join(', ') : e.c ? `${pluriel(qs.length, 'question')}${annees.length ? `, ${annees.length > 1 ? `${Math.min(...annees)} à ${Math.max(...annees)}` : annees[0]}` : ''}` : ''),
        s ? h('span', { class: `chap-sous${s.alerte ? ' alerte-texte' : ''}`, 'data-etat-lecture': '' }, s.texte) : null,
        aVerifier ? h('span', { class: 'chap-sous alerte-texte' }, `${aVerifier} à vérifier`) : null);
      b.addEventListener('click', () => ouvrir(e));
      return h('li', {}, b);
    }));
    // QE de l'an dernier déjà refaits cette année : à part, jamais effacés.
    const caches = qeRemplaces(l.map((e) => Object.assign(e, { lu: !!e.c }))), vus = l.filter((e) => !caches.has(e as Entree & { lu: boolean }));
    const parType = (t: TypeSerie): Entree[] => vus.filter((e) => e.s?.t === t);
    if (listeOuverte !== 'sup') ecran.append(liste(vus));
    else for (const [t, nom] of [['seance', 'Séances'], ['qe', 'QE']] as const) if (parType(t).length) ecran.append(h('h2', { class: 'qcm-sorte' }, nom), liste(parType(t)));
    if (caches.size) ecran.append(h('details', { class: 'qcm-volet', 'data-qe-remplaces': '' }, h('summary', {}, `${caches.size} QE de l'an dernier, remplacé${caches.size > 1 ? 's' : ''} par ceux de cette année`), liste([...caches])));
  }
  const ouvrir = (e: Entree): void => { e.g.forEach((g) => annales.ouvrir(g)); aller(() => { ouvert = e.cle; questionOuverte = null; }); };

  function maj(): void {
    if (chercher && annales.charge) {
      const tous = chapitres();
      const relies = entrees(filtre!.matiere).filter((e) => !e.s || e.s.t === 'qe').filter((e) => lien(e, tous).numero === (tous.find((c) => c.matiere === filtre!.matiere && c.numero === filtre!.chapitre)?.commun ?? filtre!.chapitre));
      chercher = false;
      const miens = relies.some((e) => !e.s) ? relies.filter((e) => !e.s) : relies; // ses annales d'abord, sinon son QE
      listeOuverte = miens[0]?.s ? 'sup' : 'annales';
      if (miens.length === 1) { ouvert = miens[0]!.cle; miens[0]!.g.forEach((g) => annales.ouvrir(g)); }
    }
    ecran.replaceChildren();
    const l = ouvert && matiereOuverte ? entrees(matiereOuverte) : [];
    // Un chapitre pas encore lu s'appelle par son fichier, puis par son titre une fois lu.
    const e = l.find((x) => x.cle === ouvert) ?? l.find((x) => x.g.some((g) => g.cle === ouvert));
    if (e) ouvert = e.cle;
    const qs = e?.c ? questionsDe(annales.toutes(), e.c.id) : [], q = qs.find((x) => x.id === questionOuverte);
    if (!q) oublierImages();
    if (e && q) vueQuestion(e, qs, q); else if (e) vueChapitre(e); else vueListe();
  }
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const arrets = [surChangementQcm(prudent.redessiner), surChangementCours(prudent.redessiner), prudent.nettoyer];
  return { element: ecran, nettoyer: () => { vivant = false; arrets.forEach((f) => f()); oublierImages(); } };
}
