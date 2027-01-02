// L'onglet Accueil (étape 15). Rien n'est écrit d'ici (les notes : ui/penseBete.ts).
import { alertes, type Alerte } from '../domain/alertes';
import { minuteDuJour } from '../domain/methodeJ';
import { texteHeure } from '../domain/plages';
import { sauvegarde, surChangementBase } from '../services/donnees';
import { surChangementCours } from '../services/cours';
import { agenda, etatFlashcards, surChangementFlashcards, tableau, tutorat } from '../services/flashcards';
import { boutonReglages } from './boutonReglages';
import { h } from './dom';
import { penseBete } from './penseBete';
import { demanderAuPlanning } from './planning';
import { parImage, redessinPrudent } from './redessin';
import { commencesDuJour, sourcesAlertes } from './sourcesAlertes';

const majuscule = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());

export function ecranAccueil(): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-accueil', 'data-ecran': 'accueil' });
  let dessinee = -1; // la minute du dernier dessin
  let calculs: ReturnType<typeof tableau.ensemble> | null = null;
  const ensemble = (): ReturnType<typeof tableau.ensemble> => (calculs ??= tableau.ensemble());

  const titreDate = h('h1', {}), titreHeure = h('span', { 'data-heure': '' });
  const corps = h('div', { class: 'acc-corps' }), fenetres = h('div', {});
  ecran.append(h('header', { class: 'acc-haut' }, h('div', { class: 'acc-date' }, titreDate, titreHeure),
    // L'état de la sauvegarde (le nuage) vient s'y poser : `marquerActif`, src/ui/coque.ts. Cet en-tête n'est jamais refait.
    h('div', { class: 'accueil-etat' }, h('span', { class: 'accueil-fente', 'data-fente-nuage': '' }), boutonReglages('#/reglages', 'Réglages', 44))), corps, fenetres);

  const aller = (a: Alerte): void => {
    const auj = tableau.aujourdhui();
    if (a.genre === 'sauvegarde') {
      redessine();
      const nuage = document.querySelector<HTMLElement>('[data-nuage]');
      if (nuage?.getAttribute('aria-expanded') === 'false') nuage.click();
      return;
    }
    const section = { ressenti: '[data-sans-ressenti]', completer: '[data-a-confirmer], [data-a-verifier]', 'sans-place': '[data-sans-jour]' } as const;
    const c = a.genre === 'colle' ? tutorat.colles(auj + 1)[0] : undefined, j = a.genre === 'commence' ? commencesDuJour()[0] : undefined;
    demanderAuPlanning({ journee: c ? { jour: auj + 1, bloc: `tut:${c.id}` } : j ? { bloc: `j:${j.j}` } : { section: section[a.genre as keyof typeof section] } });
  };
  const pense = penseBete({ redessine: () => redessine(), aller });

  const dessiner = (): void => {
    calculs = null;
    const maintenant = Date.now();
    dessinee = Math.floor(maintenant / 60_000);
    titreDate.textContent = majuscule(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(maintenant));
    titreHeure.textContent = texteHeure(minuteDuJour(maintenant) % (24 * 60));
    if (!etatFlashcards().charge || !tableau.charge) { corps.replaceChildren(h('p', { class: 'vide', 'data-chargement': '' }, 'Chargement…')); fenetres.replaceChildren(); return; }
    const lesAlertes = alertes(sourcesAlertes(() => ensemble().liste, maintenant));
    corps.replaceChildren(h('div', { class: 'acc-droite' }, pense.bloc(lesAlertes)));
    const f = pense.fenetres(lesAlertes);
    fenetres.replaceChildren(...(f ? [f] : []));
  };

  const prudent = redessinPrudent(ecran, dessiner);
  const redessine = (): void => prudent.apresAction();
  const annonces = parImage(prudent.redessiner);
  const horloge = setInterval(() => { if (Math.floor(Date.now() / 60_000) !== dessinee) annonces.demander(); }, 5000);
  const arrets = [surChangementFlashcards(annonces.demander), agenda.surChangement(annonces.demander), surChangementCours(annonces.demander), sauvegarde.surChangement(annonces.demander), surChangementBase(annonces.demander), annonces.arreter, prudent.nettoyer, () => clearInterval(horloge)];
  dessiner();
  return { element: ecran, nettoyer: () => arrets.forEach((a) => a?.()) };
}
