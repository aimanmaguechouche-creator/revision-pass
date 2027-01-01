// Onglet QCM, étape 6 : écran provisoire, en lecture seule, pour vérifier ce que le site a lu dans les annales. Matière, chapitres, nombre de questions par
// année, puis une question avec ses réponses, sa page et ses signalements. L'étape 7 (faire des QCM) le remplacera. Il n'écrit qu'une chose : le chapitre
// de mes fiches, quand je réponds. Tout texte venu du PDF ou de Gemini passe par `h`, donc jamais comme du HTML.
import type { TypeQuestion, Zone } from '../domain/annales';
import { nomDuChapitre, type Chapitre } from '../domain/chapitres';
import type { IdMatiere } from '../domain/matieres';
import { itemsMontres, lienFiche, questionsDe, signalements, type ChapitreAnnales, type FichierLu, type Groupe, type ItemMontre, type Question } from '../domain/questions';
import type { FiltreChapitre } from '../domain/routes';
import { chapitreMontre, chapitres, surChangementCours } from '../services/cours';
import { EDITION } from '../services/espace';
import { consigner } from '../services/journal';
import { annales, FichierChange, imagesDe, surChangementQcm } from '../services/qcm';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { icone } from './icones';
import { redessinPrudent } from './redessin';
import { pucesMatieres } from './segments';

// Un chapitre à l'écran : déjà lu (`c`), ou seulement vu dans le Drive (`g`). Deux éditions du même chapitre n'en font qu'un.
interface Entree { cle: string; m: IdMatiere; c: ChapitreAnnales | undefined; g: Groupe[]; titre: string }
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const TYPES: Record<TypeQuestion, string> = { multiple: 'plusieurs réponses possibles', unique: 'une seule réponse', patron: 'une lettre par combinaison', cause: 'cause à effet' };
const nomAnnee = (q: Question): string => q.bandeau || String(q.a);

function entrees(m: IdMatiere): Entree[] {
  const r = new Map<string, Entree>();
  const montrer = (cle: string, c: ChapitreAnnales | undefined, titre: string): Entree => { const e = r.get(cle) ?? { cle, m, c, g: [], titre }; r.set(cle, e); return e; };
  for (const c of annales.chapitres()) if (c.m === m) montrer(c.id, c, c.titre);
  for (const g of annales.groupes()) if (g.m === m) { const c = annales.chapitreDe(g); montrer(c?.id ?? g.cle, c, c?.titre ?? g.nom).g.push(g); }
  return [...r.values()].sort((a, b) => a.titre.localeCompare(b.titre, 'fr') || (a.c?.partie ?? '').localeCompare(b.c?.partie ?? ''));
}
const lien = (e: Entree, l: readonly Chapitre[]) => lienFiche(e.c ?? { m: e.m, titre: e.titre }, l, (n) => chapitreMontre(e.m, n));
// Où en est la lecture : une phrase, et si c'est un problème.
function etat(e: Entree): { texte: string; alerte?: boolean } | null {
  const en = annales.enCours;
  if (en && e.g.some((g) => g.cle === en.cle)) return { texte: en.total ? `Lecture, page ${en.page} sur ${en.total}…` : 'Lecture…' };
  const erreur = e.g.map((g) => annales.erreurs.get(g.cle)).find(Boolean);
  if (erreur) return { texte: erreur.message, alerte: true };
  if (!e.c) return e.g.every((g) => !g.sujet) ? { texte: 'Corrigé sans son sujet : rien à lire.', alerte: true } : { texte: EDITION === 'stable' ? 'Pas encore lu' : 'Pas encore lu : touche pour le lire' };
  const attente = e.c.attente + (e.c.avant ?? []).reduce((n, x) => n + (x.attente ?? 0), 0);
  if (attente) return { texte: `${pluriel(attente, 'page')} scannée${attente > 1 ? 's' : ''} à lire avec Gemini`, alerte: true };
  return e.g.some((g) => !annales.aJour(g)) ? { texte: e.g.some((g) => annales.ancienneLecture(g)) ? 'Va être relu : la lecture a été améliorée' : 'Nouvelle version à lire' } : null;
}

// Ce qui est ouvert, gardé d'un onglet à l'autre (pas après une fermeture de l'app : écran provisoire).
let matiereOuverte: IdMatiere | null = null;
let ouvert: string | null = null; // clé d'une entrée
let questionOuverte: string | null = null;
let filtreVu = '';

export function ecranQcm(filtre?: FiltreChapitre): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran', 'data-ecran': 'qcm' });
  const voulu = filtre ? `${filtre.matiere}:${filtre.chapitre}` : '';
  let chercher = !!filtre && voulu !== filtreVu; // venu d'un chapitre de l'onglet Cours : ses annales s'ouvrent, une seule fois
  if (chercher) { matiereOuverte = filtre!.matiere; ouvert = questionOuverte = null; }
  filtreVu = voulu;
  let vivant = true;
  let changeLien: string | null = null; // chapitre dont le volet « Changer » est ouvert
  let images: { cle: string; element: HTMLElement; urls: string[] } | null = null; // gardées tant que la question reste la même : un redessin ne les fait pas clignoter
  const oublierImages = (): void => { images?.urls.forEach((u) => URL.revokeObjectURL(u)); images = null; };
  const aller = (quoi: () => void): void => { quoi(); maj(); ecran.closest('.centre')?.scrollTo(0, 0); };

  const entete = (titre: string, retour?: [string, () => void]): HTMLElement => h('header', { class: 'entete' }, h('div', { class: 'entete-titre' },
    retour ? (() => { const b = bouton(retour[0], () => aller(retour[1]), 'retour-qcm', { 'data-retour': '' }); b.prepend(icone('ChevronLeft', 18)); return b; })() : null, h('h1', {}, titre)));

  // ---- une image découpée dans le PDF
  function zonesEnImages(source: FichierLu | undefined, zones: Zone[], quoi: string, petit = false): HTMLElement {
    const boite = h('div', { class: `qcm-images${petit ? ' figure' : ''}`, 'data-images': quoi }, h('p', { class: 'detail' }, 'Image…'));
    if (!source) { boite.replaceChildren(h('p', { class: 'detail' }, 'Ce PDF n\'est plus suivi.')); return boite; }
    const miennes = images!;
    const charger = (): void => void imagesDe(source, zones).then((l) => {
      if (!vivant || images !== miennes) return;
      boite.replaceChildren(...l.map((octets, i) => {
        const url = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
        miennes.urls.push(url);
        return h('img', { src: url, alt: quoi, ...(petit ? { style: `max-width: min(100%, ${Math.round((zones[i]!.x1 - zones[i]!.x0) * 1.6)}px)` } : {}) });
      }));
    }).catch((e) => {
      if (!(e instanceof FichierChange)) consigner('image d\'une question', e);
      if (vivant) boite.replaceChildren(h('p', { class: 'message alerte-texte' }, e instanceof Error && e.message ? e.message : 'Image impossible à afficher.'), bouton('Réessayer', charger, 'petit'));
    });
    charger();
    return boite;
  }

  // ---- une question
  function vueQuestion(e: Entree, l: Question[], q: Question): void {
    const fichier = (id: string | null): FichierLu | undefined => annales.chapitres().flatMap((c) => [c, ...(c.avant ?? [])]).flatMap((p) => [p.sujet, ...(p.corrige ? [p.corrige] : [])]).find((f) => f.f === id);
    const cle = JSON.stringify([q, fichier(q.sujet)?.v, q.corrige && fichier(q.corrige)?.v]);
    const i = l.indexOf(q), voisin = (n: number, texte: string): HTMLElement => bouton(texte, () => aller(() => { questionOuverte = l[i + n]!.id; }), '', { disabled: !l[i + n], [`data-question-${n > 0 ? 'suivante' : 'precedente'}`]: '' });
    ecran.append(entete(`${nomAnnee(q)}, question ${q.n}`, [e.titre, () => { questionOuverte = null; }]));
    if (images?.cle !== cle) {
      oublierImages();
      images = { cle, element: h('div', { class: 'qcm-question' }), urls: [] };
      const avis = signalements(q);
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
          dit ? h('p', { class: 'detail', 'data-justification': x.l }, `${dit}${x.j ? `\u00a0: ${x.j}` : ''}`) : null));
      };
      images.element.append(
        h('section', { class: 'grand-bloc', 'data-question-sujet': '' },
          q.annulee ? h('p', { class: 'message' }, 'Concours annulé cette année-là.') : null,
          ...(q.image
            ? [q.zonesCommun.length ? zonesEnImages(fichier(q.sujet), q.zonesCommun, 'Données communes') : null, zonesEnImages(fichier(q.sujet), q.zones, 'Question')]
            : [q.commun ? h('p', { class: 'qcm-commun', 'data-commun': '' }, q.commun) : null, h('p', { class: 'qcm-enonce', 'data-enonce': '' }, q.enonce), q.figures.length ? zonesEnImages(fichier(q.sujet), q.figures, 'Figure', true) : null]),
          h('ol', { class: 'qcm-items' }, ...itemsMontres(q).map(item))),
        h('section', { class: 'grand-bloc', 'data-question-reponse': '' },
          h('p', { class: 'qcm-reponse', 'data-reponses': q.rep ?? '' }, q.rep ? `Réponse${q.rep.length > 1 ? 's' : ''}\u00a0: ${[...q.rep].join(', ')}` : 'Réponse pas trouvée'),
          h('p', { class: 'detail' }, TYPES[q.type]),
          ...avis.map((t) => h('p', { class: 'message alerte-texte', 'data-signalement': '' }, `À vérifier\u00a0: ${t}`)),
          q.mod?.length ? h('p', { class: 'detail', 'data-modifiee': '' }, `Changé dans la dernière édition\u00a0: ${q.mod.join(', ')}`) : null),
        q.zones.length ? volet(q.image ? `Sujet, ${pages(q.zones)}` : `Voir la question dans le sujet, ${pages(q.zones)}`, { 'data-voir-sujet': '' }, fichier(q.sujet), [...q.zonesCommun, ...q.zones]) : '',
        q.zonesCorrige.length ? volet(`Voir le corrigé, ${pages(q.zonesCorrige)}`, { 'data-voir-corrige': '' }, fichier(q.corrige), q.zonesCorrige) : h('p', { class: 'detail' }, q.corrige ? 'Pas de corrigé détaillé pour cette question\u00a0: la grille seulement.' : 'Pas de corrigé.'),
      );
    }
    ecran.append(images.element, h('div', { class: 'actions' }, voisin(-1, 'Question précédente'), voisin(1, 'Question suivante')));
  }

  // ---- un chapitre : son lien avec mes fiches, ses années, ses signalements
  function vueChapitre(e: Entree): void {
    const l = e.c ? questionsDe(annales.toutes(), e.c.id) : [];
    ecran.append(entete(e.titre, ['QCM', () => { ouvert = questionOuverte = null; }]));
    const s = etat(e);
    ecran.append(h('p', { class: 'detail' }, [e.c?.partie ? `Partie ${e.c.partie.replace('/', ' sur ')}` : '', e.c?.ed ? `édition ${e.c.ed}` : '', e.c ? pluriel(l.length, 'question') : ''].filter(Boolean).join(', ')));
    if (s) ecran.append(h('p', { class: `message${s.alerte ? ' alerte-texte' : ''}`, 'data-etat-lecture': '', role: 'status' }, s.texte));
    if (s?.alerte && e.g.some((g) => g.sujet && !annales.aJour(g))) ecran.append(h('div', { class: 'actions' }, bouton('Réessayer', () => e.g.forEach((g) => annales.ouvrir(g)), '', { 'data-relire': '' })));
    if (!e.c) return;
    ecran.append(blocLien(e, e.c));
    for (const t of e.c.avis) ecran.append(h('p', { class: 'message alerte-texte', 'data-avis-chapitre': '' }, `À vérifier\u00a0: ${t}`));
    if (annales.illisibles(e.c) && !s) ecran.append(h('div', { class: 'actions' }, bouton('Renvoyer ces pages à Gemini', () => annales.reessayerPages(e.c!.id), '', { 'data-renvoyer-pages': '' })));
    const annees = new Map<string, Question[]>();
    for (const q of l) annees.set(nomAnnee(q), [...(annees.get(nomAnnee(q)) ?? []), q]);
    for (const [nom, qs] of annees) ecran.append(h('section', { class: 'grand-bloc qcm-annee', 'data-annee': nom }, h('h2', {}, nom, h('small', {}, pluriel(qs.length, 'question'))),
      h('div', { class: 'qcm-numeros' }, ...qs.map((q) => {
        const n = signalements(q).length;
        return bouton(`Q${q.n}${n ? ' !' : ''}`, () => aller(() => { questionOuverte = q.id; }), 'numero-question', { 'data-question': q.id, 'aria-label': `Question ${q.n}${n ? ', à vérifier' : ''}` });
      }))));
  }
  function blocLien(e: Entree, c: ChapitreAnnales): HTMLElement {
    const tous = chapitres(), x = lien(e, tous);
    const nom = x.numero !== null ? nomDuChapitre(tous, e.m, x.numero) : null;
    const choisir = (n: number | null): Promise<boolean> => { changeLien = null; return enregistrement(annales.lier(c.id, n)); };
    const choix = (l: Chapitre[]): HTMLElement[] => l.map((y) => bouton(nomDuChapitre(tous, e.m, y.numero), () => choisir(y.commun ?? y.numero), '', { 'data-lier': String(y.numero) }));
    const changer = h('details', { class: 'qcm-volet', 'data-changer-lien': '', open: changeLien === c.id }, h('summary', {}, nom || x.choisi ? 'Changer' : 'Choisir un autre chapitre'));
    const remplir = (): void => { // ses boutons n'existent que volet ouvert ; un redessin le laisse ouvert
      if (changer.open) changeLien = c.id; else if (changeLien === c.id) changeLien = null;
      if (changer.open && changer.children.length === 1) changer.append(h('div', { class: 'actions' }, ...choix(tous.filter((y) => y.matiere === e.m && y.numero !== x.numero)), x.choisi && x.numero === null ? null : bouton('Aucun chapitre', () => choisir(null), '', { 'data-lier': 'aucun' })));
    };
    changer.addEventListener('toggle', remplir);
    if (changer.open) remplir();
    if (nom || x.choisi) return h('section', { class: 'grand-bloc', 'data-lien-fiche': String(x.numero ?? 'aucun') }, h('p', { class: 'qcm-lien' }, nom ? `Va avec ta fiche\u00a0: ${nom}` : 'Ne va avec aucune de tes fiches'), changer);
    return h('section', { class: 'grand-bloc', 'data-lien-fiche': 'demander' }, h('p', { class: 'qcm-lien' }, x.propositions.length ? 'Avec quel chapitre de tes fiches vont ces annales\u00a0?' : 'Aucune de tes fiches n\'a ce titre pour l\'instant.'),
      x.propositions.length ? h('div', { class: 'actions' }, ...choix(x.propositions)) : null, changer);
  }

  // ---- la liste
  function vueListe(): void {
    ecran.append(entete('QCM'), h('p', { class: 'detail' }, 'Écran provisoire\u00a0: il montre ce que le site a lu dans tes annales. Pour répondre aux questions, attends l\'étape 7.'));
    if (!annales.charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    const nombres: Partial<Record<IdMatiere, number>> = {};
    for (const q of annales.toutes()) nombres[q.m] = (nombres[q.m] ?? 0) + 1;
    matiereOuverte ??= annales.toutes()[0]?.m ?? annales.groupes()[0]?.m ?? 'biomarqueurs';
    ecran.append(pucesMatieres(matiereOuverte, (m) => aller(() => { matiereOuverte = m; }), { nombres }));
    const l = entrees(matiereOuverte);
    if (!l.length) { ecran.append(h('p', { class: 'vide', 'data-aucune-annale': '' }, 'Aucune annale dans cette matière. Le site lit les sujets et les corrigés du dossier «\u00a0ACC\u00a0» de chaque matière.')); return; }
    ecran.append(h('ul', { class: 'qcm-chapitres' }, ...l.map((e) => {
      const qs = e.c ? questionsDe(annales.toutes(), e.c.id) : [], s = etat(e);
      const annees = [...new Set(qs.map((q) => q.a))], aVerifier = qs.filter((q) => signalements(q).length).length + (e.c?.avis.length ?? 0);
      const b = h('button', { type: 'button', class: 'chap-bloc', 'data-annales': e.cle }, h('span', { class: 'chap-nom' }, `${e.titre}${e.c?.partie ? `, partie ${e.c.partie.replace('/', ' sur ')}` : ''}`),
        h('span', { class: 'chap-sous' }, e.c ? `${pluriel(qs.length, 'question')}${annees.length ? `, ${annees.length > 1 ? `${Math.min(...annees)} à ${Math.max(...annees)}` : annees[0]}` : ''}` : ''),
        s ? h('span', { class: `chap-sous${s.alerte ? ' alerte-texte' : ''}`, 'data-etat-lecture': '' }, s.texte) : null,
        aVerifier ? h('span', { class: 'chap-sous alerte-texte' }, `${aVerifier} à vérifier`) : null);
      b.addEventListener('click', () => ouvrir(e));
      return h('li', {}, b);
    })));
  }
  const ouvrir = (e: Entree): void => { e.g.forEach((g) => annales.ouvrir(g)); aller(() => { ouvert = e.cle; questionOuverte = null; }); };

  function maj(): void {
    if (chercher && annales.charge) {
      const tous = chapitres();
      const miens = entrees(filtre!.matiere).filter((e) => lien(e, tous).numero === (tous.find((c) => c.matiere === filtre!.matiere && c.numero === filtre!.chapitre)?.commun ?? filtre!.chapitre));
      chercher = false;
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
