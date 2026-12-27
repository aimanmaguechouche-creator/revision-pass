// Connexion Google (rubrique « Compte et Gemini ») : un panneau avec l'état réel, et la petite fenêtre « Connexion avancée ».
import { AUTORISATIONS, MESSAGE_SESSION_EXPIREE } from '../domain/google';
import { changerDeCompte, chargerGis, connecter, essayerUnAutreCompte, getReglagesGoogle, lireEtatGoogle, modifierReglagesGoogle, reconnecter, surChangementGoogle } from '../services/google';
import { caseBouton, explication, fenetreReglage, groupe, montrerFenetre, remplacer, titreExplique, tuile } from './briques';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { redessinPrudent } from './redessin';
import { segments } from './segments';

// Ces boutons demandent eux-mêmes le jeton dans leur geste : le renouvellement automatique doit leur laisser la place.
const GESTE = { 'data-geste': '' };
const bouton = (texte: string, f: () => void, classe = '', attrs: Record<string, string> = {}): HTMLButtonElement => {
  const b = h('button', { class: `bouton ${classe}`.trim(), type: 'button', ...attrs }, texte);
  b.addEventListener('click', f); // aucun await avant l'appel : la fenêtre de connexion doit partir dans le geste
  return b;
};
// Réglages Google : écrits aussitôt dans le stockage du navigateur (puis copiés dans la base) ; le signe dit si c'est fait.
const signer = (garde: boolean): void => void enregistrement(garde ? Promise.resolve() : Promise.reject(new Error('stockage du navigateur refusé')), 'réglages Google');

// `avancee` : la case « Connexion avancée », rangée plus bas dans la page.
export function blocConnexion(): { element: HTMLElement; avancee: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'zone-cases bloc-google', 'data-bloc': 'connexion' });
  const avancee = h('div', { class: 'zone-cases', 'data-bloc': 'connexion-avancee' });
  let confirmation = false;
  const permis = { ouvert: false };
  const dessiner = (): void => {
    const s = lireEtatGoogle();
    const statut = s.etat === 'connecte' ? 'Connecté' : s.etat === 'expiree' ? MESSAGE_SESSION_EXPIREE : s.etat === 'mauvais-compte' ? 'Mauvais compte' : 'Pas connecté';
    const actions: HTMLElement[] = [];
    if (!s.clientId) actions.push(bouton('Ajouter l\'identifiant client', () => montrerFenetre('connexion-avancee'), 'accent', { 'data-ouvre': 'connexion-avancee' }));
    else if (!s.compte || s.etat === 'deconnecte') actions.push(bouton(s.compte ? 'Se reconnecter' : 'Se connecter à Google', () => { connecter(); }, 'accent', GESTE));
    else if (s.etat !== 'connecte') actions.push(bouton('Reconnecter', () => { reconnecter(); }, 'accent', GESTE));
    if (s.compte && s.clientId && !confirmation) actions.push(bouton('Changer de compte', () => { confirmation = true; dessiner(); }, '', GESTE));
    remplacer(zone, h('section', { class: 'pan compte', 'data-reglage': 'google-compte' }, tuile('User', '#b7a6f7'), ...titreExplique('google-compte', 'Google'),
      h('p', { class: `compte-statut${s.etat === 'connecte' ? ' bien' : ''}`, 'data-statut': s.etat }, statut), h('p', { class: 'compte-lie', 'data-compte': '' }, s.compte ? `Compte lié : ${s.compte.email}` : 'Aucun compte lié'),
      s.message ? h('p', { class: 'message alerte', role: 'status' }, s.message) : null, s.enCours ? h('p', { class: 'message', role: 'status' }, 'Connexion en cours…') : null,
      confirmation ? h('div', { class: 'confirmation', role: 'alertdialog' }, h('p', {}, 'Le compte lié sera remplacé par celui que tu choisis dans la fenêtre Google. Tes données du site ne sont pas effacées. Continuer ?'),
        h('div', { class: 'actions' }, bouton('Choisir un autre compte', () => { confirmation = false; changerDeCompte(); dessiner(); }, 'accent', GESTE), bouton('Annuler', () => { confirmation = false; dessiner(); }))) : null,
      h('div', { class: 'compte-actions' }, ...actions)));

    const champ = h('input', { class: 'champ grand', type: 'text', value: s.clientId, placeholder: '123456789-abc….apps.googleusercontent.com', 'aria-label': 'Identifiant client Google', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const garderId = (): void => { if (champ.value.trim() !== getReglagesGoogle().clientId) signer(modifierReglagesGoogle((r) => { r.clientId = champ.value.trim(); })); };
    champ.addEventListener('change', garderId);
    champ.addEventListener('input', () => { if (/^[\w-]+\.apps\.googleusercontent\.com$/.test(champ.value.trim())) garderId(); }); // collé en entier : gardé sans attendre de quitter le champ
    const droits = h('details', { class: 'autorisations savoir-plus', open: permis.ouvert }, h('summary', {}, 'Ce que chaque autorisation permet'), h('ul', {}, ...AUTORISATIONS.map((a) => h('li', {}, a.explication))));
    droits.addEventListener('toggle', () => { permis.ouvert = droits.open; });
    remplacer(avancee, caseBouton({ nom: 'Connexion avancée', icone: 'Settings', couleur: '#b7a6f7', ouvre: 'connexion-avancee' }),
      fenetreReglage({ id: 'connexion-avancee', titre: 'Connexion avancée', contenu: [
        groupe('Identifiant client', explication('google-client'), champ),
        groupe('Méthode de connexion', explication('google-methode'), segments([{ valeur: 'fenetre', texte: 'Fenêtre de connexion' }, { valeur: 'redirection', texte: 'Redirection (secours)' }], s.methode, (v) => signer(modifierReglagesGoogle((r) => { r.methode = v === 'redirection' ? 'redirection' : 'fenetre'; })), 'Méthode de connexion', { class: 'segments plein' })),
        s.compte && s.clientId && s.methode === 'fenetre' ? groupe('Vérification', bouton('Tester un autre compte', () => { montrerFenetre(null); essayerUnAutreCompte(); }, 'large', GESTE)) : null, droits] }));
  };
  chargerGis();
  dessiner();
  const r = redessinPrudent(zone, dessiner, [avancee]); // jamais pendant qu'on tape l'identifiant
  const arret = surChangementGoogle(r.redessiner);
  return { element: zone, avancee, nettoyer: () => { arret(); r.nettoyer(); } };
}
