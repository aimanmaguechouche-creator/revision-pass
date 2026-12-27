// Page Diagnostic (section 2.2 bis) : lire un fichier suivi et montrer ce que le site en a compris ; « Tester la copie
// d'archive » (version de test seulement). L'état est gardé ici : la page Diagnostic se redessine à chaque nouvelle erreur.
import { REGLAGES } from '../domain/reglages';
import { diagnostiquer, etatCours, surChangementCours, testerCopieArchive, type Diagnostic } from '../services/cours';
import { consigner } from '../services/journal';
import { EST_TEST } from '../services/version';
import { h } from './dom';
import { ligneReglage } from './ligneReglage';

const NOMS_TYPES = { tapee: 'tapée', scannee: 'scannée', image: 'image', blanche: 'blanche' } as const;
const NOMS_LECTURE = { texte: 'par le texte (sans Gemini)', gemini: 'par Gemini', mixte: 'texte et Gemini' } as const;

let choisi = '';
let enCours = false;
let resultat: Diagnostic | null = null;
let message = '';
let messageArchive = '';

function afficherResultat(d: Diagnostic): HTMLElement {
  const i = d.identification;
  const c = d.couverture;
  return h('div', { class: 'diagnostic-resultat', 'data-diagnostic': '' },
    h('p', {}, `Lecture : ${NOMS_LECTURE[d.lecture]}. ${d.pages.length} page${d.pages.length > 1 ? 's' : ''}.`),
    c ? h('p', {}, `Première page lue${d.parGemini ? ` par Gemini (${d.parGemini})` : ' par son texte'} : ${[c.matiere, c.numero !== null ? `fiche n°${c.numero}` : null, c.titre, c.edition, c.partie.n !== null ? `partie ${c.partie.n}${c.partie.fin ? ' (fin)' : ''}` : null].filter(Boolean).join(' · ')}`)
      : h('p', {}, 'Première page : pas reconnue comme une couverture de fiche.'),
    d.erreurGemini ? h('p', { class: 'alerte-texte' }, `Gemini : ${d.erreurGemini}`) : null,
    c?.plages.length ? h('p', {}, `Plages annoncées : ${c.plages.map((p) => `partie ${p.n} pages ${p.debut ?? '(début)'} à ${p.fin ?? '(fin)'}`).join(' ; ')}`) : null,
    i ? h('p', {}, `Identification : fiche n°${i.numero} « ${i.titre} », édition ${i.edition}, partie ${i.partie.n ?? '?'}.`) : h('p', {}, 'Identification : impossible sans confirmation.'),
    d.doutes.length ? h('p', { class: 'alerte-texte' }, `Doutes : ${d.doutes.join(' ; ')}`) : null,
    d.premierePage.length ? h('details', {}, h('summary', {}, 'Texte lu sur la première page'), h('ol', { class: 'liste-simple', 'data-premiere-page': '' }, ...d.premierePage.map((l) => h('li', {}, l)))) : null,
    h('table', { class: 'tableau' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Page'), h('th', {}, 'Type'), h('th', {}, 'Numéro imprimé'), h('th', {}, 'Mots'))),
      h('tbody', {}, ...d.pages.map((p, n) => h('tr', {}, h('td', {}, String(n + 1)), h('td', {}, NOMS_TYPES[p.type]), h('td', {}, p.numero === null ? '—' : String(p.numero)), h('td', {}, String(p.mots)))))));
}

function contenu(redessiner: () => void): HTMLElement[] {
  const par = (id: string) => REGLAGES.find((r) => r.id === id)!;
  const fichiers = etatCours().fichiersSuivis.filter((f) => !f.disparu).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const sortie: HTMLElement[] = [];
  if (!fichiers.length) {
    sortie.push(ligneReglage(par('diagnostic-lecture').id, h('p', { class: 'vide' }, 'Aucun fichier suivi pour l\'instant : ajoute un dossier de cours puis touche « Actualiser ».')));
    return sortie;
  }
  if (!fichiers.some((f) => f.id === choisi)) { choisi = fichiers[0]!.id; resultat = null; }
  const select = h('select', { class: 'champ', 'aria-label': 'Fichier à lire' }, ...fichiers.map((f) => h('option', { value: f.id, selected: f.id === choisi }, f.nom)));
  select.addEventListener('change', () => { choisi = select.value; resultat = null; message = ''; redessiner(); });
  const lancer = (avecGemini: boolean) => async () => {
    const f = fichiers.find((x) => x.id === choisi);
    if (!f || enCours) return;
    enCours = true;
    message = 'Lecture en cours…';
    redessiner();
    try {
      resultat = await diagnostiquer(f, avecGemini);
      message = '';
    } catch (e) {
      resultat = null;
      consigner('diagnostic : lecture d\'un fichier', e);
      message = 'Lecture impossible (réseau, session Google ou PDF illisible). Réessaie ; le détail est dans le journal.';
    }
    enCours = false;
    redessiner();
  };
  const b1 = h('button', { class: 'bouton', type: 'button' }, 'Lire le fichier');
  b1.addEventListener('click', () => void lancer(false)());
  const b2 = h('button', { class: 'bouton', type: 'button' }, 'Lire la première page avec Gemini');
  b2.addEventListener('click', () => void lancer(true)());
  b1.disabled = b2.disabled = enCours;
  b2.disabled ||= !etatCours().aCle;
  sortie.push(ligneReglage(par('diagnostic-lecture').id, select, h('div', { class: 'actions' }, b1, b2)));
  if (message) sortie.push(h('p', { class: 'message', role: 'status' }, message));
  if (resultat) sortie.push(afficherResultat(resultat));

  if (EST_TEST) {
    const b = h('button', { class: 'bouton', type: 'button' }, 'Tester la copie d\'archive');
    b.disabled = enCours;
    b.addEventListener('click', () => {
      const f = fichiers.find((x) => x.id === choisi);
      if (!f) return;
      messageArchive = 'Essai en cours…';
      redessiner();
      testerCopieArchive(f.drive, f.nom).then((t) => { messageArchive = t; }, (e) => {
        consigner('test de la copie d\'archive', e);
        messageArchive = 'Essai impossible (réseau ou session Google). Réessaie ; le détail est dans le journal.';
      }).finally(redessiner);
    });
    sortie.push(ligneReglage(par('tester-archive').id, h('span', {}, 'Avec le fichier choisi ci-dessus'), b));
    if (messageArchive) sortie.push(h('p', { class: 'message', role: 'status' }, messageArchive));
  }
  return sortie;
}

export function blocLectureDiagnostic(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { 'data-bloc': 'diagnostic-cours' });
  const dessiner = (): void => { if (zone.isConnected || !zone.childElementCount) zone.replaceChildren(...contenu(dessiner)); };
  dessiner();
  const arret = surChangementCours(() => {
    const actif = document.activeElement;
    if (actif && zone.contains(actif) && actif.tagName === 'SELECT') return;
    dessiner();
  });
  return { element: zone, nettoyer: arret };
}
