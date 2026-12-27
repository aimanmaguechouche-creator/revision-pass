// Indicateur de sauvegarde : petite icône de nuage à droite de la barre de navigation (section 2.3), et le panneau qui
// s'ouvre au toucher : état, « Sauvegarder maintenant », questions du démarrage, conflit, alertes provisoires (12 bis).
import { dateCourte, texteComptes } from '../domain/sauvegarde';
import { sauvegarde, surChangementBase } from '../services/donnees';
import { changerDeCompte } from '../services/google';
import type { ApercuSauvegarde } from '../services/sauvegarde';
import { h, vider } from './dom';
import { icone } from './icones';

const ICONES = { ok: 'CloudCheck', encours: 'CloudUpload', 'hors-ligne': 'CloudOff', bloquee: 'CloudAlert', attente: 'Cloud' } as const;
export const texteApercu = (a: ApercuSauvegarde): string => texteComptes(a.comptes);
export const dateLongue = (iso: string): string => (iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '—');

// Après « Sauvegarder maintenant » : jamais « C'est fait » si le Drive n'a pas répondu.
export const phraseEnvoi = (fait: boolean): string => (fait ? 'C\'est fait : ta sauvegarde est à jour sur le Drive.'
  : sauvegarde.indicateur().etat === 'ok' ? 'Rien n\'est en attente, mais le Drive n\'a pas pu être vérifié (connexion coupée ou session expirée).' : '');
const bouton = (texte: string, f: () => void | Promise<unknown>, accent = false): HTMLButtonElement => {
  const b = h('button', { class: accent ? 'bouton accent' : 'bouton', type: 'button' }, texte);
  b.addEventListener('click', () => { void f(); });
  return b;
};

// Un ou deux mots pour l'accueil : l'état réel de la sauvegarde.
const COURT = { ok: 'Sauvegardé', encours: 'Envoi…', 'hors-ligne': 'Hors ligne', bloquee: 'Bloquée', attente: 'En attente' } as const;

export function creerIndicateur(): { bouton: HTMLElement; panneau: HTMLElement; placer: (parent: HTMLElement, accueil: boolean) => void } {
  const pastille = h('span', { class: 'nuage-nombre', hidden: true });
  const nuage = h('button', { class: 'nav-lien nav-nuage', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-nuage': '' });
  const panneau = h('div', { class: 'panneau-sauvegarde', role: 'dialog', 'aria-label': 'Sauvegarde', hidden: true, 'data-panneau-sauvegarde': '' });
  let ouvert = false;
  let retour = '';
  let demande: number | null = null; // « Sauvegarder maintenant » demandé : nombre de séries réussies à ce moment-là
  let surAccueil = false;

  const dessinerPanneau = (): void => {
    vider(panneau);
    if (demande !== null && sauvegarde.seriesReussies > demande) { demande = null; retour = 'C\'est fait : ta sauvegarde est à jour sur le Drive.'; }
    const ind = sauvegarde.indicateur();
    panneau.append(h('p', { class: `etat-sauvegarde etat-${ind.etat}`, role: 'status', 'data-etat-sauvegarde': ind.etat }, ind.libelle));
    if (sauvegarde.message && sauvegarde.message !== sauvegarde.blocage?.message) panneau.append(h('p', { class: 'message' }, sauvegarde.message));
    if (retour) panneau.append(h('p', { class: 'message', role: 'status' }, retour));

    const p = sauvegarde.phase;
    const compte = sauvegarde.compteLie;
    if (p === 'question-premiere') {
      panneau.append(
        h('p', {}, `Aucune sauvegarde trouvée sur ${compte ?? 'ce compte Google'} : c'est bien ta première utilisation ?`),
        h('div', { class: 'actions' },
          bouton('Oui, c\'est ma première utilisation', () => sauvegarde.confirmerPremiereUtilisation(), true),
          bouton('Non, ce n\'est pas le bon compte', () => { changerDeCompte(); }),
          bouton('Chercher à nouveau', () => sauvegarde.ouverture())),
        h('p', { class: 'message' }, 'Tant que tu n\'as pas répondu, rien n\'est envoyé sur ton Drive.'));
    } else if (p === 'proposition' && sauvegarde.proposition) {
      const a = sauvegarde.proposition.apercu;
      panneau.append(
        h('p', {}, `Une sauvegarde a été trouvée sur ton Drive${a.corbeille ? ' (dans la corbeille de Google Drive)' : ''} : ${dateLongue(a.date)}, révision ${a.rev}.`),
        h('p', { class: 'message' }, `Elle contient : ${texteApercu(a)}.`),
        h('p', { class: 'message' }, 'Ce navigateur est vide : rien ne sera envoyé tant que tu n\'as pas restauré.'),
        h('div', { class: 'actions' }, bouton('Restaurer ma sauvegarde', () => sauvegarde.restaurerProposition(), true)));
    } else if (p === 'conflit' && sauvegarde.conflit) {
      const c = sauvegarde.conflit;
      panneau.append(
        h('p', {}, 'Deux versions de tes données existent : ce navigateur et le Drive ont chacun avancé. Une copie de sécurité des deux est faite sur ton Drive. Laquelle garder ?'),
        h('div', { class: 'deux-versions' },
          h('div', {}, h('strong', {}, 'Cet appareil'), h('p', { class: 'message' }, texteApercu(c.local))),
          h('div', {}, h('strong', {}, `Le Drive (${dateLongue(c.drive.date)})`), h('p', { class: 'message' }, texteApercu(c.drive)))),
        h('div', { class: 'actions' },
          bouton('Garder cet appareil', () => sauvegarde.resoudreConflit('local'), true),
          bouton('Garder le Drive', () => sauvegarde.resoudreConflit('drive'))));
    } else if (p === 'lecture-seule' && !sauvegarde.blocage) {
      panneau.append(h('p', {}, sauvegarde.messageLectureSeule || 'Ce site est en lecture seule.'));
    }

    const b = sauvegarde.blocage;
    if (b) {
      const actions: HTMLElement[] = [];
      if (b.action === 'envoyer-quand-meme') actions.push(bouton('Envoyer quand même', () => sauvegarde.envoyerQuandMeme(), true));
      if (b.action === 'sortir-corbeille') actions.push(bouton('Sortir de la corbeille', () => sauvegarde.sortirDeLaCorbeille(), true));
      if (b.action === 'reessayer') actions.push(bouton('Réessayer', () => sauvegarde.reessayer(), true));
      if (b.code === 'mauvais-compte') actions.push(bouton('Changer de compte', () => { changerDeCompte(); }));
      panneau.append(h('p', { class: 'message alerte', role: 'alert' }, b.message));
      if (actions.length) panneau.append(h('div', { class: 'actions' }, ...actions));
    }

    if (p === 'pret') {
      // Pendant une sauvegarde, le bouton est grisé : un second appui ne ferait rien de plus.
      const occupe = ind.etat === 'encours' || demande !== null;
      const b = bouton('Sauvegarder maintenant', () => {
        if (demande !== null || sauvegarde.indicateur().etat === 'encours') return;
        demande = sauvegarde.seriesReussies;
        retour = '';
        dessinerPanneau();
        void sauvegarde.envoyerMaintenant().then((fait) => {
          if (demande !== null) { // aucune nouvelle série n'a été nécessaire ou n'a abouti : l'état affiché au-dessus dit où l'on en est
            demande = null;
            retour = phraseEnvoi(fait);
            if (ouvert) dessinerPanneau();
          }
        });
      }, true);
      b.disabled = occupe;
      panneau.append(h('div', { class: 'actions' }, b));
    }

    const alertes = sauvegarde.alertes();
    if (alertes.length) panneau.append(h('div', { class: 'alertes' }, h('strong', {}, 'Alertes'), h('ul', {}, ...alertes.map((a) => h('li', { 'data-alerte': a.id }, a.texte)))));
    panneau.append(h('div', { class: 'actions' }, bouton('Fermer', () => basculer(false))));
  };

  // Hors de l'accueil, le nuage n'est là que si une chose m'attend (sauvegarde bloquée, question, conflit, restauration, alerte pas encore vue) ou si son panneau est ouvert.
  const rafraichir = (): void => {
    const ind = sauvegarde.indicateur();
    vider(nuage);
    nuage.setAttribute('aria-label', ind.libelle);
    nuage.setAttribute('title', ind.libelle);
    nuage.dataset.etat = ind.etat;
    const n = sauvegarde.alertesNonVues();
    pastille.hidden = n === 0 || ouvert;
    pastille.textContent = String(n);
    nuage.hidden = !surAccueil && !ouvert && ind.etat !== 'bloquee' && ind.etat !== 'attente' && ind.etat !== 'hors-ligne' && n === 0;
    nuage.append(icone(ICONES[ind.etat], 20), h('span', { class: 'nuage-texte' }, sauvegarde.phase === 'lecture-seule' ? 'Lecture seule' : COURT[ind.etat]), pastille);
    if (ouvert) dessinerPanneau();
  };
  const basculer = (v: boolean): void => {
    ouvert = v;
    panneau.hidden = !v;
    nuage.setAttribute('aria-expanded', String(v));
    if (v) { retour = ''; void sauvegarde.marquerAlertesVues(); }
    rafraichir();
  };
  nuage.addEventListener('click', () => basculer(!ouvert));
  sauvegarde.surChangement(rafraichir);
  surChangementBase(rafraichir); // second onglet : la lecture seule n'est annoncée que par la base
  rafraichir();
  // L'accueil montre l'état et ouvre le panneau dessous ; ailleurs, le nuage est à droite de la barre et le panneau au-dessus.
  const placer = (parent: HTMLElement, accueil: boolean): void => {
    surAccueil = accueil;
    nuage.classList.toggle('sur-accueil', accueil);
    nuage.classList.toggle('nav-lien', !accueil);
    panneau.classList.toggle('sous', accueil);
    if (accueil) parent.append(nuage, panneau); else { parent.append(nuage); document.querySelector('.coque')?.append(panneau); }
    rafraichir();
  };
  return { bouton: nuage, panneau, placer };
}
export { dateCourte };
