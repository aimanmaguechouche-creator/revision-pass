// Rubrique « Aide » : « Un souci ? » avec « Signaler », la version, le journal d'erreurs, « Lire un fichier », puis les outils de la version de test.
import { effacerDonneesLocalesDeCetteVersion, sauvegarde } from '../services/donnees';
import { lireJournal, type EntreeJournal, surChangementJournal, nomSource, texteDuJournal } from '../services/journal';
import { BUILD, EST_TEST, MODE, texteVersion } from '../services/version';
import { bouton } from './bouton';
import { boutonFort, caseBouton, caseListe, confirmation, explication, faits, fenetreOuverte, fenetreReglage, grandEtat, paire, panneau, remplacer, rien, surFenetre } from './briques';
import { blocLectureDiagnostic } from './diagnosticCours';
import { h } from './dom';
import { redessinPrudent } from './redessin';
import { blocSimuler } from './reglagesRevision';

const nomme = (source: string): string => { const m = nomSource(source); return `${m[0]!.toUpperCase()}${m.slice(1)}`; };
const dateVersion = (): string => { const d = new Date(__PASS_DATE__); return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }).format(d); };
function contexte(): Record<string, string> {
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

export function blocAide(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'zone-cases', 'data-bloc': 'aide' }), cases = h('div', { class: 'zone-cases', 'data-bloc': 'aide-cases' });
  let textePret = '';
  const message = h('p', { class: 'message', role: 'status' });
  const secours = h('textarea', { class: 'secours', readonly: true, rows: '8', 'aria-label': 'Journal à copier à la main', hidden: true });
  const signaler = boutonFort('Signaler', () => {
    // Aucune attente avant l'appel : la copie doit partir directement dans le geste (section 2.4).
    const texte = textePret;
    const montrerSecours = (): void => {
      secours.value = texte;
      secours.hidden = false;
      secours.select();
      message.textContent = 'La copie automatique n\'a pas marché. Le journal est affiché ci-dessous : sélectionne-le, copie-le, puis donne-le à Claude Code.';
    };
    if (!navigator.clipboard?.writeText) return montrerSecours();
    navigator.clipboard.writeText(texte).then(() => { secours.hidden = true; message.textContent = 'Journal copié. Colle-le dans ta conversation avec Claude Code.'; }, montrerSecours);
  }, { 'aria-label': 'Signaler un problème' });
  let detail: string | null = null; // l'erreur ouverte dans le journal
  const cleDe = (e: EntreeJournal): string => `${e.date} ${e.source} ${e.message}`;
  const quand = (e: EntreeJournal, o: Intl.DateTimeFormatOptions): string => { const d = new Date(e.date); return Number.isNaN(d.getTime()) ? e.date : new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(d); };
  const ouvrir = (cle: string | null): void => { detail = cle; dessiner(); };
  const fenetreJournal = (entrees: EntreeJournal[]): HTMLElement => {
    const e = fenetreOuverte() === 'journal' ? entrees.find((x) => cleDe(x) === detail) : undefined;
    if (e) return fenetreReglage({ id: 'journal', titre: nomme(e.source), retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [h('p', { class: 'a-faire-texte' }, 'Si cette erreur revient, touche « Signaler » en haut de cette rubrique.'),
      faits([['Date', quand(e, { dateStyle: 'long', timeStyle: 'medium' })], ['Message', e.message]], { 'data-erreur': '' })] });
    return fenetreReglage({ id: 'journal', titre: 'Journal d\'erreurs', contenu: [explication('journal'), entrees.length ? h('div', { class: 'fen-liste journal' }, ...[...entrees].reverse().slice(0, 30).map((x) =>
      caseListe({ nom: nomme(x.source), sous: quand(x, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }, () => ouvrir(cleDe(x))))) : rien('Aucune erreur enregistrée pour l\'instant.')] });
  };
  const dessiner = (): void => {
    textePret = texteDuJournal(contexte()); // préparé à l'avance : Safari n'autorise la copie que directement dans le geste
    const entrees = lireJournal(), n = entrees.length;
    remplacer(zone, grandEtat({ icone: 'CircleHelp', couleur: '#ff9f8c', titre: 'Un souci ?', sous: 'Le journal est copié, tu le colles à Claude', action: signaler, reglage: 'signaler' }), message, secours);
    remplacer(cases, caseBouton({ nom: 'Version', sous: dateVersion(), icone: 'Info', couleur: '#8fdcff', ouvre: 'version' }),
      fenetreReglage({ id: 'version', titre: 'Version', contenu: [explication('version'), h('div', { class: 'case', 'data-version-complete': '' }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom' }, texteVersion()), h('small', {}, nomme(`${contexte()['Mode app']}, ${contexte().Réseau}`))))] }),
      caseBouton({ nom: 'Journal d\'erreurs', sous: n === 0 ? 'vide' : n === 1 ? '1 erreur' : `${n} erreurs`, icone: 'FileText', couleur: '#64b994', ouvre: 'journal' }),
      fenetreJournal(entrees));
  };
  dessiner();
  const lecture = blocLectureDiagnostic();
  const r = redessinPrudent(zone, dessiner, [cases]);
  const arrets = [surChangementJournal(r.redessiner), surFenetre(() => { if (detail) ouvrir(null); }), r.nettoyer, lecture.nettoyer];

  // Outils de la version de test : tout en bas, jamais dans la version stable.
  let outils: HTMLElement | null = null;
  if (EST_TEST) {
    const simuler = blocSimuler();
    arrets.push(simuler.nettoyer);
    const etat = h('p', { class: 'message', role: 'status' });
    const effacer = bouton('Effacer les données locales de cette version', () => { question.hidden = false; effacer.hidden = true; }, 'large rouge', { 'data-effacer-local': '' });
    const question = confirmation('Cela efface la base et les clés de la version de test sur cet appareil (jamais celles de la version stable). Tes sauvegardes sur le Drive ne sont pas touchées. Continuer ?',
      'Effacer', () => effacerDonneesLocalesDeCetteVersion(), () => { question.hidden = true; effacer.hidden = false; }, 'effacer-danger', { hidden: true, 'data-confirmation-effacer': '' });
    outils = panneau('Outils de test', null, paire({},
      caseBouton({ nom: 'Copier mes vraies données', icone: 'Copy', couleur: '#5fd6c4', ouvre: 'copie-stable' }),
      fenetreReglage({ id: 'copie-stable', titre: 'Copier mes vraies données', contenu: [explication('copie-stable'), etat, boutonFort('Copier mes données dans la version de test', async () => { etat.textContent = 'Copie en cours…'; await sauvegarde.copierDonneesStables(); etat.textContent = sauvegarde.message; })] }),
      simuler.element,
      caseBouton({ nom: 'Effacer les données locales', icone: 'Trash2', couleur: '#ff5c6c', ouvre: 'effacer-local' }), fenetreReglage({ id: 'effacer-local', titre: 'Effacer les données locales', contenu: [explication('effacer-local'), effacer, question] })));
  }
  const element = h('div', { class: 'zone-cases' }, zone, paire({}, cases, lecture.element), outils);
  return { element, nettoyer: () => arrets.forEach((f) => f()) };
}
