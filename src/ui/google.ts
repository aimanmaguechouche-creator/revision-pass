// Blocs des réglages liés à Google : connexion (rubrique « Compte et Gemini ») et dossiers suivis (« Mes cours et le Drive »).
import { AUTORISATIONS, MESSAGE_SESSION_EXPIREE } from '../domain/google';
import { REGLAGES } from '../domain/reglages';
import { messageIllisibles } from '../domain/verification';
import { ajouterDossier, actualiserListe, lireListe, retirerDossier, surChangementFichiers } from '../services/fichiers';
import {
  changerDeCompte, chargerGis, connecter, essayerUnAutreCompte, getReglagesGoogle, lireEtatGoogle, modifierReglagesGoogle, reconnecter, surChangementGoogle,
} from '../services/google';
import { h, vider } from './dom';
import { enregistrement } from './enregistre';
import { redessinPrudent } from './redessin';

// Ces boutons demandent eux-mêmes le jeton dans leur geste : le renouvellement automatique doit leur laisser la place.
const GESTE = { 'data-geste': '' };
const par = (id: string) => REGLAGES.find((r) => r.id === id)!;
function ligne(id: string, valeur: Node | string, ...actions: (Node | null)[]): HTMLElement {
  const g = par(id);
  return h('div', { class: 'reglage', 'data-reglage': id },
    h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, g.nom), h('div', { class: 'reglage-explication' }, g.explication)),
    h('div', { class: 'reglage-valeur' }, valeur, ...actions));
}
const bouton = (texte: string, f: () => void, accent = false, attrs: Record<string, string> = {}): HTMLButtonElement => {
  const b = h('button', { class: accent ? 'bouton accent' : 'bouton', type: 'button', ...attrs }, texte);
  b.addEventListener('click', f); // aucun await avant l'appel : la fenêtre de connexion doit partir dans le geste
  return b;
};

// Réglages Google : écrits aussitôt dans le stockage du navigateur (puis copiés dans la base) ; le signe dit si c'est fait.
const signer = (garde: boolean): void => void enregistrement(garde ? Promise.resolve() : Promise.reject(new Error('stockage du navigateur refusé')), 'réglages Google');

// ---- connexion ------------------------------------------------------------------------------------------
export function blocConnexion(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-google', 'data-bloc': 'connexion' });
  let confirmation = false;
  const dessiner = (): void => {
    const s = lireEtatGoogle();
    vider(zone);

    const champ = h('input', { class: 'champ', type: 'text', value: s.clientId, placeholder: '123456789-abc….apps.googleusercontent.com', 'aria-label': 'Identifiant client Google', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const garderId = (): void => { if (champ.value.trim() !== getReglagesGoogle().clientId) signer(modifierReglagesGoogle((r) => { r.clientId = champ.value.trim(); })); };
    champ.addEventListener('change', garderId);
    champ.addEventListener('input', () => { if (/^[\w-]+\.apps\.googleusercontent\.com$/.test(champ.value.trim())) garderId(); }); // collé en entier : gardé sans attendre de quitter le champ
    zone.append(ligne('google-client', champ));

    const selecteur = h('select', { class: 'champ', 'aria-label': 'Méthode de connexion' },
      h('option', { value: 'fenetre' }, 'Fenêtre de connexion'),
      h('option', { value: 'redirection' }, 'Redirection (secours)'));
    selecteur.value = s.methode;
    selecteur.addEventListener('change', () => signer(modifierReglagesGoogle((r) => { r.methode = selecteur.value === 'redirection' ? 'redirection' : 'fenetre'; })));
    zone.append(ligne('google-methode', selecteur));

    let statut: string;
    if (s.etat === 'connecte') statut = 'Connecté';
    else if (s.etat === 'expiree') statut = MESSAGE_SESSION_EXPIREE;
    else if (s.etat === 'mauvais-compte') statut = 'Mauvais compte';
    else statut = 'Pas connecté';
    const compte = s.compte ? `Compte lié : ${s.compte.email}` : 'Aucun compte lié';
    const actions: HTMLElement[] = [];
    if (!s.clientId) actions.push(h('span', { class: 'vide' }, 'Colle d\'abord l\'identifiant client ci-dessus.'));
    else if (!s.compte || s.etat === 'deconnecte') actions.push(bouton(s.compte ? 'Se reconnecter' : 'Se connecter à Google', () => { connecter(); }, true, GESTE));
    else if (s.etat !== 'connecte') actions.push(bouton('Reconnecter', () => { reconnecter(); }, true, GESTE));
    if (s.compte && s.clientId) {
      if (!confirmation) actions.push(bouton('Changer de compte', () => { confirmation = true; dessiner(); }, false, GESTE));
      if (s.methode === 'fenetre') actions.push(bouton('Tester un autre compte', () => { essayerUnAutreCompte(); }, false, GESTE));
    }
    zone.append(ligne('google-compte', h('div', {}, h('div', { class: 'compte-lie', 'data-compte': '' }, compte), h('div', { class: 'compte-statut', 'data-statut': s.etat }, statut)), ...actions));
    if (confirmation) {
      zone.append(h('div', { class: 'confirmation', role: 'alertdialog' },
        h('p', {}, 'Le compte lié sera remplacé par celui que tu choisis dans la fenêtre Google. Tes données du site ne sont pas effacées. Continuer ?'),
        bouton('Choisir un autre compte', () => { confirmation = false; changerDeCompte(); }, true, GESTE),
        bouton('Annuler', () => { confirmation = false; dessiner(); })));
    }
    if (s.message) zone.append(h('p', { class: 'message alerte', role: 'status' }, s.message));
    if (s.enCours) zone.append(h('p', { class: 'message', role: 'status' }, 'Connexion en cours…'));

    zone.append(h('details', { class: 'autorisations' },
      h('summary', {}, 'Ce que chaque autorisation permet'),
      h('ul', {}, ...AUTORISATIONS.map((a) => h('li', {}, a.explication)))));
  };
  chargerGis();
  dessiner();
  const r = redessinPrudent(zone, dessiner); // jamais pendant qu'on tape l'identifiant
  const arret = surChangementGoogle(r.redessiner);
  return { element: zone, nettoyer: () => { arret(); r.nettoyer(); } };
}

// ---- dossiers suivis et liste des fichiers ---------------------------------------------------------------
const PAR_PAGE = 100;
export function blocDossiers(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-google', 'data-bloc': 'dossiers' });
  let message = '';
  let combien = PAR_PAGE;
  let filtre = '';
  let listeOuverte = false; // liste des fichiers repliée par défaut (gardée ouverte d'un dessin à l'autre)
  const dessiner = (): void => {
    vider(zone);
    const reg = getReglagesGoogle();
    const champ = h('input', { class: 'champ', type: 'url', placeholder: 'https://drive.google.com/drive/folders/…', 'aria-label': 'Lien du dossier à suivre', autocomplete: 'off', autocapitalize: 'off' });
    const ajouter = bouton('Suivre ce dossier', () => {
      const r = ajouterDossier(champ.value);
      message = r.message;
      if (r.ok) { champ.value = ''; signer(r.garde !== false); }
      dessiner();
    }, true);
    zone.append(ligne('dossiers-suivis', champ, ajouter));
    if (message) zone.append(h('p', { class: 'message', role: 'status' }, message));

    if (!reg.dossiers.length) zone.append(h('p', { class: 'vide' }, 'Aucun dossier suivi pour l\'instant. Colle le lien d\'un dossier du Drive ci-dessus.'));
    else {
      zone.append(h('ul', { class: 'dossiers' }, ...reg.dossiers.map((d) => {
        const retirer = bouton('Ne plus suivre', () => { signer(retirerDossier(d.id)); message = 'Dossier retiré de la liste. Rien n\'a été modifié sur ton Drive.'; dessiner(); });
        return h('li', { 'data-dossier': d.id }, h('span', { class: 'dossier-nom' }, d.nom ?? 'Dossier (nom lu à la prochaine lecture)'), retirer);
      })));
    }

    const l = lireListe();
    const g = lireEtatGoogle();
    const texteEtat =
      l.etat === 'lecture' ? `Lecture en cours… ${l.dossiersLus} dossier${l.dossiersLus > 1 ? 's' : ''} parcouru${l.dossiersLus > 1 ? 's' : ''}`
      : l.etat === 'attente-session' ? (g.etat === 'mauvais-compte' ? g.message : `${MESSAGE_SESSION_EXPIREE}. La lecture reprend toute seule après la reconnexion.`)
      : l.etat === 'echec' ? `${l.erreur} La dernière liste connue reste affichée ; elle n'est pas vide pour autant.`
      : l.etat === 'a-jour' && l.derniere ? `Lu à ${l.derniere.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : ${l.fichiers.length} fichier${l.fichiers.length > 1 ? 's' : ''}${l.illisibles.length ? `. ${messageIllisibles(l.illisibles)}` : ''}`
      : '';
    const actu = bouton('Actualiser la liste', () => { void actualiserListe(); }, false, { 'data-geste': '' });
    if (reg.dossiers.length) zone.append(ligne('liste-fichiers', h('span', { class: 'etat-liste', 'data-etat': l.etat, role: 'status' }, texteEtat), actu));

    if (l.fichiers.length) {
      const f = h('input', { class: 'champ', type: 'search', placeholder: 'Filtrer par nom…', 'aria-label': 'Filtrer les fichiers', value: filtre, autocomplete: 'off' });
      f.addEventListener('input', () => { filtre = f.value; combien = PAR_PAGE; dessinerListe(); });
      const plie = h('details', { class: 'repli', 'data-repli': 'fichiers', open: listeOuverte },
        h('summary', {}, `Afficher les fichiers (${l.fichiers.length})`), f, liste);
      plie.addEventListener('toggle', () => { listeOuverte = plie.open; });
      zone.append(plie);
      dessinerListe();
    }
  };
  const liste = h('div', { class: 'fichiers', 'data-liste': '' });
  const dessinerListe = (): void => {
    vider(liste);
    const l = lireListe();
    const noms = new Map(getReglagesGoogle().dossiers.map((d) => [d.id, d.nom ?? '']));
    const mot = filtre.trim().toLowerCase();
    const visibles = mot ? l.fichiers.filter((x) => `${x.chemin} ${x.nom}`.toLowerCase().includes(mot)) : l.fichiers;
    if (!visibles.length) return void liste.append(h('p', { class: 'vide' }, 'Aucun fichier ne correspond.'));
    liste.append(h('ul', {}, ...visibles.slice(0, combien).map((x) =>
      h('li', { class: 'fichier' }, h('span', { class: 'fichier-nom' }, x.nom), h('span', { class: 'fichier-chemin' }, [noms.get(x.racine), x.chemin].filter(Boolean).join(' / '))))));
    if (visibles.length > combien) {
      liste.append(bouton(`Afficher la suite (${visibles.length - combien} de plus)`, () => { combien += PAR_PAGE; dessinerListe(); }));
    }
  };
  dessiner();
  const redessiner = (): void => {
    if (!zone.isConnected) return;
    if (document.activeElement?.tagName === 'INPUT') dessinerListeSeule();
    else dessiner();
  };
  const dessinerListeSeule = (): void => { if (liste.isConnected) dessinerListe(); };
  const a1 = surChangementFichiers(redessiner);
  const a2 = surChangementGoogle(redessiner);
  return { element: zone, nettoyer: () => { a1(); a2(); } };
}
