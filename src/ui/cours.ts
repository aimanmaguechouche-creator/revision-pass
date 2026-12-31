// Rubrique « Mes cours et le Drive » : l'état de la vérification avec « Actualiser », les dossiers suivis (association aux matières comprise), puis une case par liste :
// fichiers en attente (à confirmer, signalés, Gemini), fiches principales, fiches rangées, place, liste des fichiers, fichiers disparus, import de l'année précédente.
// Tout texte venu du Drive ou de Gemini s'affiche comme du texte (textContent), jamais comme du HTML.
import { ficheDe, nombreDeFichiers, nouvellePasLue, type FichierSuivi } from '../domain/chapitres';
import { nomLisible, premierePage } from '../domain/cours';
import { ancreCours } from '../domain/routes';
import { indicesDuNom } from '../domain/fiches';
import { MESSAGE_SESSION_EXPIREE, type FichierDrive } from '../domain/google';
import { ANNEE_COURANTE, dossiersDe, EDITIONS, matiere, MATIERES, situer, type IdMatiere } from '../domain/matieres';
import { texteHeure } from '../domain/plages';
import { minuteDuJour } from '../domain/methodeJ';
import { jourRevision } from '../domain/revision';
import { bilanCours } from '../domain/bilanCours';
import { etatAncienne, importDe, matiereDuDossier } from '../domain/rangement';
import { messageIllisibles } from '../domain/verification';
import { actualiserListe, ajouterDossier, lireListe, retirerDossier, surChangementFichiers } from '../services/fichiers';
import { accepterDisparus, chapitres, etatCours, lesDeuxVersions, modifierFichier, modifierReglagesMatieres, placeArchive, reessayerFichier, surChangementCours, verifierMaintenant } from '../services/cours';
import { sauvegarde } from '../services/donnees';
import { surChangementFlashcards } from '../services/flashcards';
import { getReglagesGoogle, jetonActuel, lireEtatGoogle, surChangementGoogle } from '../services/google';
import { consigner } from '../services/journal';
import { PAGE_ILLISIBLE, PAS_PAR_SON_NOM } from '../services/rangement';
import { lignesPages } from './parties';
import { bouton } from './bouton';
import { boutonChoix, boutonFort, caseBouton, caseCommande, caseListe, confirmation, detailsTechniques, explication, faits, fenetreOuverte, fenetreReglage, grandEtat, groupe, interrupteur, montrerFenetre, paire, panneau, remplacerEnGardant, rien, surFenetre, toutEnSavoirPlus, valeursParDefaut, type Fait } from './briques';
import { h, vider } from './dom';
import { enregistrement } from './enregistre';
import { texteDossier } from './dossiers';
import { boutonVerifie } from './ficheVerifiee';
import { redessinPrudent } from './redessin';
import { fichesPrincipales } from './versionCours';

const PAR_PAGE = 100;
const date = (ms: number): string => new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const quandVerifie = (ms: number): string => `Vérifié ${jourRevision(ms) === jourRevision(Date.now()) ? '' : `le ${new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} `}à ${texteHeure(minuteDuJour(ms))}`;
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const ETIQUETTES: Record<string, string> = { 'a-confirmer': 'à confirmer', signale: 'à ranger', 'attente-gemini': 'en attente', 'nouvelle-version': 'pas encore lue' };
const LECTURE: Record<string, string> = { texte: 'lu par le texte', gemini: 'lu par Gemini', mixte: 'lu par le texte et Gemini' };
const nomMatiere = (id: IdMatiere | null): string => (id ? matiere(id)?.court ?? id : 'matière ?');
// Le nom d'une fiche comme je le connais : « 7. Récepteurs », jamais le nom du fichier quand le titre est connu.
const nomFiche = (f: FichierSuivi): string => {
  const { numero, titre } = f.identification ?? indicesDuNom(f.nom);
  return titre ? `${numero === null ? '' : `${numero}. `}${titre}` : nomLisible(f);
};
const mo = (octets: number): string => (octets < 1_048_576 ? 'moins de 1 Mo' : octets >= 1_073_741_824 ? `${(octets / 1_073_741_824).toFixed(1).replace('.', ',')} Go` : `${Math.round(octets / 1_048_576)} Mo`);
// Réglages Google : écrits aussitôt dans le stockage du navigateur (puis copiés dans la base) ; le signe dit si c'est fait.
const signer = (garde: boolean): void => void enregistrement(garde ? Promise.resolve() : Promise.reject(new Error('stockage du navigateur refusé')), 'réglages Google');

function selectMatiere(valeur: IdMatiere | null | undefined, surChoix: (v: IdMatiere | null) => void, label: string): HTMLSelectElement {
  const s = h('select', { class: 'champ grand', 'aria-label': label },
    ...(valeur === undefined ? [h('option', { value: '', selected: true }, 'À choisir…')] : []),
    ...MATIERES.map((m) => h('option', { value: m.id, selected: valeur === m.id }, m.court)),
    h('option', { value: 'ignorer', selected: valeur === null }, 'Ignorer'));
  s.addEventListener('change', () => { if (s.value) surChoix(s.value === 'ignorer' ? null : (s.value as IdMatiere)); });
  return s;
}

export function blocCours(remettre: () => Promise<boolean>): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'zone-cases bloc-cours', 'data-bloc': 'cours' });
  let message = '';
  let attend: (() => void) | null = null; // vérification demandée avant que la sauvegarde soit lue : part dès qu'elle l'est
  let coupee = false; // la dernière vérification demandée ici n'est pas allée au bout
  let placeDrive = '';
  let placeIpad: number | null = null; // ce que le site occupe sur l'iPad, dit par le navigateur ; null : pas encore ou jamais dit
  let corrections = new Map<string, HTMLElement>(); // formulaires « Corriger » commencés : gardés tels quels d'un dessin à l'autre, avec ce que j'y ai tapé
  let detail: string | null = null; // ce qui est ouvert dans la petite fenêtre (un fichier à corriger, une fiche à changer), avec une flèche de retour
  let corrige = false; // « Corriger » touché dans le détail d'un fichier : son formulaire est montré
  let matiereRangee: IdMatiere | null = null; // la matière ouverte dans « Fiches rangées »
  let dossier: string | null = null; // le dossier suivi montré dans sa petite fenêtre
  let aRetirer = false; // « Ne plus suivre » touché : la question est posée
  let lien = ''; // lien tapé, gardé d'un dessin à l'autre
  let combien = PAR_PAGE, filtre = '';
  const remplacees = { ouvert: false }; // liste « Remplacées par la fiche 2026-2027 » : repliée par défaut
  const etatDefaut = h('p', { class: 'message', role: 'status', 'data-etat-defaut': '' });
  const defaut = valeursParDefaut(async () => { const oui = await remettre(); prudent.apresAction(); return oui; }, etatDefaut); // gardé d'un dessin à l'autre : sa question reste posée
  const ouvrir = (cle: string | null): void => { detail = cle; corrige = false; dessiner(); };
  const ecrireFichier = async (f: FichierSuivi, patch: Partial<FichierSuivi>, texte: string, memeProposition = false): Promise<void> => {
    try {
      await modifierFichier(f, patch, memeProposition);
      message = texte;
      if (detail === f.id) detail = null;
    } catch (e) {
      consigner('fichiers du Drive', e);
      message = e instanceof Error ? e.message : 'Enregistrement impossible.';
    }
    prudent.apresAction(); // l'écriture a pu durer : mon doigt est peut-être déjà ailleurs
  };

  // Juste après l'ouverture, rien n'est écrit tant que la sauvegarde n'est pas lue : ma demande est gardée, puis faite. Une seule à la fois.
  const verifierDesQuePret = async (demande: () => Promise<'fait' | 'passagere'>): Promise<'fait' | 'passagere' | null> => {
    if (attend) return null;
    if (sauvegarde.phase !== 'pret' && jetonActuel()) {
      await new Promise<void>((ok) => { attend = ok; dessiner(); });
      attend = null;
    }
    return demande();
  };
  const phraseVerification = (r: 'fait' | 'passagere'): string => {
    const { laisses } = etatCours();
    if (r === 'passagere' && laisses.length) {
      const noms = laisses.map((n) => `« ${n} »`).join(', ');
      return laisses.length > 1 ? `Vérification faite, sauf ${laisses.length} fichiers que Google n'a pas donnés : ${noms}. Ils seront réessayés à la prochaine vérification.`
        : `Vérification faite, sauf un fichier que Google n'a pas donné : ${noms}. Il sera réessayé à la prochaine vérification.`;
    }
    if (r === 'passagere') return jetonActuel() ? 'La vérification n\'a pas pu aller au bout (réseau ou Google) : ce qui a déjà été lu est gardé, la suite sera refaite.' : message;
    return etatCours().disparusEnMasse ? 'Vérification arrêtée : beaucoup de fichiers ont disparu d\'un coup. Réponds plus bas.' : 'Vérification terminée.';
  };
  const etatListe = (): string => {
    const l = lireListe(), g = lireEtatGoogle();
    return l.etat === 'lecture' ? `Lecture en cours… ${pluriel(l.dossiersLus, 'dossier')} parcouru${l.dossiersLus > 1 ? 's' : ''}`
      : l.etat === 'attente-session' ? (g.etat === 'mauvais-compte' ? g.message : `${MESSAGE_SESSION_EXPIREE}. La lecture reprend toute seule après la reconnexion.`)
      : l.etat === 'echec' ? `${l.erreur} La dernière liste connue reste affichée ; elle n'est pas vide pour autant.`
      : l.etat === 'a-jour' && l.derniere ? `Lu à ${l.derniere.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : ${pluriel(l.fichiers.length, 'fichier')}${l.illisibles.length ? `. ${messageIllisibles(l.illisibles)}` : ''}` : '';
  };
  // « Tout est à jour » seulement si c'est vrai : dernière vérification allée au bout, rien laissé de côté, liste lue.
  const etat = (): { titre: string; sous: string; bien?: boolean } => {
    const c = etatCours(), p = c.progres, l = lireListe();
    if (p.phase === 'liste') return { titre: 'Vérification en cours', sous: 'Lecture de la liste du Drive…' };
    if (p.phase === 'fichiers') return { titre: 'Vérification en cours', sous: `Lecture des fiches : ${p.faits + 1} sur ${p.total}${p.nom ? ` (${p.nom})` : ''}` };
    if (attend) return { titre: 'En attente', sous: 'La vérification partira dès que ta sauvegarde sera lue' };
    if (l.etat === 'lecture') return { titre: 'Lecture du Drive', sous: etatListe() };
    const vu = c.derniereVerification ? quandVerifie(c.derniereVerification) : '';
    const deux = (...x: string[]): string => x.filter(Boolean).join('. ');
    if (c.disparusEnMasse) return { titre: 'Ta réponse est attendue', sous: deux(vu, `${c.disparusEnMasse} fichiers ont disparu d'un coup : réponds ci-dessous`) };
    if (l.etat === 'attente-session') return { titre: 'En attente de Google', sous: etatListe() };
    if (l.etat === 'echec') return { titre: 'Lecture impossible', sous: etatListe() };
    if (!vu && l.illisibles.length) return { titre: 'Pas encore vérifié', sous: messageIllisibles(l.illisibles) };
    if (!vu) return { titre: 'Pas encore vérifié', sous: 'Touche « Actualiser » pour ranger tes fiches' };
    if (c.laisses.length) return { titre: `À jour, sauf ${pluriel(c.laisses.length, 'fichier')}`, sous: deux(vu, `Pas encore donné par Google : ${c.laisses.join(', ')}`) };
    if (l.illisibles.length) return { titre: `À jour, sauf ${pluriel(l.illisibles.length, 'dossier')}`, sous: deux(vu, messageIllisibles(l.illisibles)) };
    if (coupee) return { titre: 'Vérification pas terminée', sous: deux(`La précédente : ${vu.replace(/^./, (x) => x.toLowerCase())}`, 'touche « Actualiser » pour réessayer') };
    if (l.etat !== 'a-jour') return { titre: 'Pas encore relu', sous: deux(vu, 'La liste du Drive n\'a pas été relue depuis l\'ouverture du site') };
    return { titre: 'Tout est à jour', sous: `${vu}${l.fichiers.length ? `, ${pluriel(l.fichiers.length, 'fichier')}` : ''}`, bien: true };
  };

  // ---- dossiers suivis ---------------------------------------------------------------------------------------------------------------------------------
  const nomDossier = (d: { nom?: string | null }): string => d.nom ?? 'Dossier (nom lu à la prochaine lecture)';
  const fichiersDe = (d: { id: string; nom: string | null }): string => {
    const { fichiers, etat, derniere, illisibles } = lireListe();
    return texteDossier(fichiers.filter((f) => f.racine === d.id).length, etat, derniere !== null && d.nom !== null && !illisibles.some((x) => x.racine === d.id));
  };
  const panneauDossiers = (): HTMLElement => {
    const { dossiers } = getReglagesGoogle();
    return panneau('Dossiers suivis', bouton('+ Ajouter', () => { message = ''; montrerFenetre('ajouter-dossier'); }, '', { 'data-ouvre': 'ajouter-dossier', 'aria-label': 'Ajouter un dossier' }),
      dossiers.length ? h('div', { class: 'fen-liste dossiers' }, ...dossiers.map((d) => caseBouton({ nom: nomDossier(d), sous: fichiersDe(d), etiquette: aChoisir(d) ? `${pluriel(aChoisir(d), 'matière')} à choisir` : null, icone: 'Folder', couleur: '#e9c06a', ouvre: 'dossier', attrs: { 'data-dossier': d.id }, appui: () => { dossier = d.id; aRetirer = false; message = ''; dessiner(); } })))
        : rien('Aucun dossier suivi pour l\'instant. Touche « Ajouter » et colle le lien d\'un dossier du Drive.'));
  };
  const messageDans = (id: string): HTMLElement | null => (message && fenetreOuverte() === id ? h('p', { class: 'message', role: 'status' }, message) : null);
  const fenetreAjouter = (): HTMLElement => {
    const champ = h('input', { class: 'champ grand', type: 'url', value: lien, placeholder: 'https://drive.google.com/drive/folders/…', 'aria-label': 'Lien du dossier à suivre', autocomplete: 'off', autocapitalize: 'off' });
    champ.addEventListener('input', () => { lien = champ.value; });
    return fenetreReglage({ id: 'ajouter-dossier', titre: 'Ajouter un dossier', contenu: [explication('dossiers-suivis'), champ, messageDans('ajouter-dossier'),
      boutonFort('Suivre ce dossier', () => {
        const r = ajouterDossier(champ.value);
        message = r.message;
        if (r.ok) { lien = ''; signer(r.garde !== false); montrerFenetre(null); }
        dessiner();
      })] });
  };
  // Les dossiers de matières trouvés dans un dossier suivi.
  const matieresDe = (d: { id: string; nom?: string | null }): [string, { nom: string; source: string }][] => {
    const dedans = new Map<string, { nom: string; source: string }>();
    for (const f of lireListe().fichiers) {
      if (f.racine !== d.id) continue;
      const pl = situer(dossiersDe(d.nom ?? '', f.chemin));
      if (pl.cle && pl.dossierMatiere && !pl.ignore) dedans.set(pl.cle, { nom: pl.dossierMatiere, source: pl.source === 'cappec' ? 'CAPEC' : 'SupMédical' });
    }
    return [...dedans].sort((a, b) => a[1].source.localeCompare(b[1].source) || a[1].nom.localeCompare(b[1].nom));
  };
  const aChoisir = (d: { id: string; nom?: string | null }): number => { const r = etatCours().reglagesMatieres; return matieresDe(d).filter(([cle, x]) => matiereDuDossier(r, cle, x.nom) === undefined).length; };
  const fenetreDossier = (): HTMLElement | null => {
    const d = getReglagesGoogle().dossiers.find((x) => x.id === dossier);
    if (!d) return null;
    const r = etatCours().reglagesMatieres, liste = matieresDe(d);
    return fenetreReglage({ id: 'dossier', titre: nomDossier(d), contenu: [
      h('p', { class: 'fen-phrase' }, ((t) => (/^\d/.test(t) ? `${t} dans ce dossier.` : `${t[0]!.toUpperCase()}${t.slice(1)}${t.endsWith('…') ? '' : '.'}`))(fichiersDe(d))), messageDans('dossier'),
      groupe('Matières', explication('association-matieres'), ...(liste.length ? liste.map(([cle, x]) => h('div', { class: 'case', 'data-dossier-matiere': cle }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, x.nom), h('small', {}, x.source)),
        selectMatiere(matiereDuDossier(r, cle, x.nom), (v) => {
          void enregistrement(modifierReglagesMatieres((y) => { y.associations[cle] = v; })).then((ok) => { message = ok ? 'Association enregistrée : elle sert dès la prochaine vérification.' : ''; prudent.apresAction(); });
        }, `Matière du dossier ${x.nom}`))) : [rien('Les dossiers de matières apparaissent après la lecture du Drive.')])),
      aRetirer ? confirmation('Ne plus suivre ce dossier ? Rien n\'est modifié sur ton Drive, et tes cours déjà rangés restent dans le site.', 'Ne plus suivre ce dossier', () => { signer(retirerDossier(d.id)); message = 'Dossier retiré de la liste. Rien n\'a été modifié sur ton Drive.'; aRetirer = false; montrerFenetre(null); dessiner(); }, () => { aRetirer = false; dessiner(); }, 'effacer-danger')
        : bouton('Ne plus suivre', () => { aRetirer = true; dessiner(); }, 'large rouge')] });
  };

  // ---- liste des fichiers ------------------------------------------------------------------------------------------------------------------------------
  const nouvelleListe = (): HTMLElement => h('div', { class: 'fen-liste fichiers', 'data-liste': '' });
  let liste = nouvelleListe();
  const cheminDe = (x: FichierDrive): string[] => [getReglagesGoogle().dossiers.find((d) => d.id === x.racine)?.nom, ...x.chemin.split('/')].map((t) => t?.trim()).filter((t): t is string => !!t);
  const dessinerListe = (): void => {
    vider(liste);
    const l = lireListe();
    const mot = filtre.trim().toLowerCase();
    const visibles = mot ? l.fichiers.filter((x) => `${x.chemin} ${x.nom}`.toLowerCase().includes(mot)) : l.fichiers;
    if (!visibles.length) return void liste.append(rien(l.fichiers.length ? 'Aucun fichier ne correspond.' : 'Aucun fichier lu pour l\'instant.'));
    // Les deux derniers dossiers seulement : le chemin entier est dans le détail.
    liste.append(...visibles.slice(0, combien).map((x) => caseListe({ nom: x.nom, classeNom: 'fichier-nom', sous: cheminDe(x).slice(-2).join(' / '), classe: 'fichier' }, () => ouvrir(x.id))));
    if (visibles.length > combien) liste.append(bouton(`Afficher la suite (${visibles.length - combien} de plus)`, () => { combien += PAR_PAGE; dessinerListe(); }, 'large'));
  };
  const fenetreListe = (): HTMLElement => {
    const vu = fenetreOuverte() === 'liste-fichiers' ? lireListe().fichiers.find((x) => x.id === detail) : undefined;
    if (vu) return fenetreReglage({ id: 'liste-fichiers', titre: 'Un fichier du Drive', retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [
      faits([['Nom', vu.nom], ...cheminDe(vu).map((t, i): Fait => [i ? '' : 'Dossiers', `${'› '.repeat(i ? 1 : 0)}${t}`]), ['Modifié le', new Date(vu.modifie).toLocaleDateString('fr-FR')]])] });
    const f = h('input', { class: 'champ grand', type: 'search', placeholder: 'Filtrer par nom…', 'aria-label': 'Filtrer les fichiers', value: filtre, autocomplete: 'off' });
    f.addEventListener('input', () => { filtre = f.value; combien = PAR_PAGE; dessinerListe(); });
    liste = nouvelleListe(); // jamais vider celle qui est à l'écran : ses lignes inchangées sont gardées (garderBoutons.ts)
    dessinerListe();
    return fenetreReglage({ id: 'liste-fichiers', titre: 'Liste des fichiers', contenu: [explication('liste-fichiers'), h('p', { class: 'etat-liste', 'data-etat': lireListe().etat, role: 'status' }, etatListe()),
      bouton('Actualiser la liste', () => { void actualiserListe(); }, 'large', { 'data-geste': '' }), f, liste] });
  };

  // ---- fichiers en attente : à confirmer, signalés, en attente de Gemini ---------------------------------------------------------------------------------
  const enAttente = (): FichierSuivi[] => etatCours().fichiersSuivis.filter((f) => f.disparu === null && (f.statut === 'a-confirmer' || f.statut === 'signale' || f.statut === 'attente-gemini' || nouvellePasLue(f)));
  const fenetreAttente = (attente: FichierSuivi[]): HTMLElement => {
    const anciennes = corrections;
    corrections = new Map();
    const p = etatCours().progres;
    const ligne = (f: FichierSuivi): { element: HTMLElement; corriger: HTMLElement | null; titre: string; dansListe: HTMLElement } => {
      const illisible = !!f.raison?.includes(PAGE_ILLISIBLE);
      const reessayer = bouton('Réessayer', async () => {
        message = jetonActuel() ? `Nouvelle lecture de « ${nomFiche(f)} »…` : 'Connecte-toi à Google (Réglages > Compte et Gemini) : la nouvelle lecture partira toute seule ensuite.';
        dessiner();
        const r = await verifierDesQuePret(() => reessayerFichier(f));
        if (!r) return;
        const x = etatCours().fichiersSuivis.find((y) => y.id === f.id);
        message = r === 'passagere' || !x ? phraseVerification(r) : x.statut === 'range' && !nouvellePasLue(x) ? `« ${nomFiche(x)} » est lu et rangé.`
          : x.statut === 'a-confirmer' ? `« ${nomFiche(x)} » est lu : regarde la proposition.` : `« ${nomFiche(x)} » n'est toujours pas lu. ${x.statut === 'signale' && x.pages ? 'Touche « Corriger » pour le ranger toi-même.' : ''}`.trim();
        prudent.redessiner();
      });
      reessayer.disabled = p.phase !== 'repos';
      const id = f.identification, neuve = nouvellePasLue(f), statut = neuve ? 'nouvelle-version' : f.statut;
      const sansReponse = f.statut === 'signale' || (f.statut === 'attente-gemini' && !!id); // première page mal lue : je peux décider moi-même
      const rangeable = f.genre === 'fiche' && (f.statut === 'a-confirmer' || (sansReponse && !!f.pages));
      const confirmable = (f.statut === 'a-confirmer' && (!!id || f.genre === 'fond')) || (sansReponse && !!id && !!f.pages);
      const aFaire = neuve ? `En attendant, l'ancienne version et son rangement sont gardés.${illisible ? '' : ' Le site réessaie à chaque vérification du Drive.'}`
        : f.statut === 'attente-gemini' ? (confirmable ? 'Gemini la relira plus tard. Si la proposition est bonne, tu peux déjà la confirmer.' : 'Gemini la lira dès qu\'il sera disponible : tu n\'as rien à faire.')
        : f.statut === 'a-confirmer' && f.raison?.startsWith(PAS_PAR_SON_NOM) ? `Son nom ne dit pas que c'est une fiche de cours, mais sa première page y ressemble. ${confirmable ? 'Confirme-la si c\'en est une, sinon ignore-la' : 'Range-la avec « Corriger », ou ignore-la'} : ton choix sera retenu.`
        : f.genre === 'fond' ? 'Vérifie que c\'est bien un fond de schéma de cette matière.'
        : confirmable ? 'Vérifie que cette proposition est la bonne.'
        : rangeable ? 'Le site n\'a pas su lire cette fiche : essaie encore, ou range-la toi-même avec « Corriger ».' : 'Le site n\'a pas pu lire ce fichier : essaie encore, ou ignore-le.';
      let corriger: HTMLElement | null = null;
      if (!neuve && rangeable) {
        const cle = JSON.stringify([f.id, f.md5, f.identification]); // une autre proposition a un nouveau formulaire
        corriger = anciennes.get(cle) ?? formulaireCorrection(f, (patch) => ecrireFichier(f, patch, `« ${patch.identification?.titre ?? nomFiche(f)} » est corrigé et rangé.`));
        corrections.set(cle, corriger);
      }
      const confirmer = !neuve && confirmable ? boutonFort('Confirmer', () => ecrireFichier(f, { statut: 'range', confirme: true, raison: null }, `« ${nomFiche(f)} » est rangé.`, true)) : null;
      const autres = [corriger ? bouton('Corriger', () => { corrige = true; dessiner(); }) : null, neuve ? (illisible ? reessayer : null) : f.statut === 'signale' ? reessayer : null,
        !neuve && (f.statut !== 'attente-gemini' || id) ? bouton('Ignorer ce fichier', () => ecrireFichier(f, { statut: 'autre', confirme: true, raison: 'ignoré par moi' }, `« ${nomFiche(f)} » est ignoré (rien n'est supprimé).`)) : null];
      const partie = id?.partie.n ? `${id.partie.n}${id.partie.total ? ` sur ${id.partie.total}` : ''}${id.partie.fin ? ', la dernière' : ''}` : id?.partie.fin ? 'la dernière' : null;
      const element = h('div', { class: 'fen-liste', 'data-attente': statut }, h('p', { class: 'a-faire-texte' }, aFaire),
        faits([['Matière', nomMatiere(f.matiere)], ...(id && !neuve ? [['Fiche', String(id.numero)], ['Titre', id.titre], ...(partie ? [['Partie', partie]] : []), ['Année', id.edition]] as Fait[] : [])], { 'data-proposition': '' }),
        confirmer, autres.some(Boolean) ? h('div', { class: 'actions' }, ...autres) : null, detailsTechniques(f.id, [['Fichier', f.nom], ['Raison', f.raison ?? 'aucune']]));
      const titre = nomFiche(f);
      return { element, corriger, titre, dansListe: caseListe({ nom: titre, sous: nomMatiere(f.matiere), etiquette: ETIQUETTES[statut === 'signale' && confirmable ? 'a-confirmer' : statut], attrs: { 'data-attente': statut } }, () => ouvrir(f.id)) };
    };
    const lignes = attente.map((f) => ({ f, ...ligne(f) }));
    const seule = fenetreOuverte() === 'fichiers-a-confirmer' ? lignes.find((x) => x.f.id === detail) : undefined;
    if (seule?.corriger && corrige) return fenetreReglage({ id: 'fichiers-a-confirmer', titre: 'Corriger', retour: () => ouvrir(seule.f.id), fermer: () => ouvrir(null), contenu: [messageDans('fichiers-a-confirmer'), h('div', { 'data-attente': seule.f.statut }, seule.corriger)] });
    if (seule) return fenetreReglage({ id: 'fichiers-a-confirmer', titre: seule.titre, retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [messageDans('fichiers-a-confirmer'), seule.element] });
    return fenetreReglage({ id: 'fichiers-a-confirmer', titre: 'Fichiers à confirmer', contenu: [explication('fichiers-a-confirmer', 'Ces fichiers attendent ta réponse.'), messageDans('fichiers-a-confirmer'), attente.length ? h('div', { class: 'fen-liste' }, ...lignes.map((x) => x.dansListe)) : rien('Aucun fichier en attente.')] });
  };

  // ---- fiches rangées : un chapitre = un document, avec ses parties, par matière ---------------------------------------------------------------------------
  const fenetreRangees = (rangees: ReturnType<typeof lesDeuxVersions>): HTMLElement => {
    const c = etatCours(), parId = new Map(c.fichiersSuivis.map((f) => [f.id, f]));
    type Rangee = (typeof rangees)[number];
    // Je peux dire que la dernière partie d'une fiche déjà rangée est arrivée (le site ne le devine pas).
    const derniere = (ch: Rangee): { doc: FichierSuivi; n: number } | null => {
      const doc = parId.get(ch.document.fichier);
      const n = doc?.identification?.partie.n ?? ch.decoupage ?? doc?.dernierePartie ?? null;
      return doc && n !== null && (ch.incomplete !== false || !!ch.decoupage || doc.dernierePartie != null) ? { doc, n } : null;
    };
    const titreDe = (ch: Rangee): string => `${ficheDe(ch)}. ${ch.titre}`;
    const pages = (ch: Rangee): boolean => ch.aVerifier.some((a) => /page/.test(a));
    const ligneChapitre = (ch: Rangee, sous: string): HTMLElement => caseListe({ nom: titreDe(ch), sous, etiquette: !ch.aVerifier.length ? null : pages(ch) ? 'pages à vérifier' : 'à vérifier', attrs: { 'data-chapitre': ch.cle } }, () => ouvrir(ch.cle));
    const enDetail = fenetreOuverte() === 'fiches-rangees';
    const seule = enDetail ? rangees.find((ch) => ch.cle === detail) : undefined;
    if (seule) {
      const doc = parId.get(seule.document.fichier), d = derniere(seule), x = seule.choix, nomDe = (id: string): string => parId.get(id)?.nom ?? id;
      const fichiers = [...new Set([seule.document.fichier, ...seule.parties.map((p) => p.fichier)])];
      return fenetreReglage({ id: 'fiches-rangees', titre: titreDe(seule), retour: () => ouvrir(null), fermer: () => { matiereRangee = null; ouvrir(null); }, contenu: [messageDans('fiches-rangees'),
        h('div', { class: 'fen-liste', 'data-chapitre': seule.cle },
          seule.aVerifier.length ? h('p', { class: 'a-faire-texte', 'data-a-faire': '' }, pages(seule) ? 'Vérifie que ces pages sont les bonnes.' : 'Vérifie que ces deux fiches sont bien le même cours.') : null,
          seule.aVerifier.length ? h('div', { class: 'actions' }, boutonVerifie(seule, 'accent'), h('a', { class: 'bouton', href: ancreCours(premierePage(seule)), 'data-ouvrir-fiche': '' }, 'Ouvrir la fiche')) : null,
          h('p', { class: 'fen-phrase' }, `${matiere(seule.matiere)!.court}, fiche ${seule.document.edition}.${seule.incomplete ? ' Elle est incomplète : une partie manque encore.' : ''}`),
          faits(seule.parties.length ? lignesPages(seule) : [['Fiche entière', pluriel(seule.document.pages, 'page')]], { 'data-sommaire': '' }),
          x?.remplace ? h('p', { class: 'fen-phrase', 'data-remplace-annee': '' }, `Elle remplace la fiche ${x.remplace}.`) : null,
          x?.nouveaux.length && x.principale !== ANNEE_COURANTE ? h('p', { class: 'fen-phrase', 'data-annee-ecartee': '' }, `Fiche ${ANNEE_COURANTE} mise de côté : ta fiche principale est ${x.principale ?? x.choisie}.`) : null,
          d ? caseCommande({ nom: SEULE_PARTIE, sous: 'le chapitre n\'attend aucune suite' }, interrupteur(SEULE_PARTIE, d.doc.dernierePartie != null, async (v) => { await ecrireFichier(d.doc, { dernierePartie: v ? d.n : null }, v ? `Noté : la partie ${d.n} de « ${seule.titre} » est la dernière.` : `Noté : la partie ${d.n} de « ${seule.titre} » n'est peut-être pas la dernière.`); return true; })) : null,
          detailsTechniques(seule.cle, [...fichiers.map((id, i): Fait => [i ? '' : fichiers.length > 1 ? 'Fichiers' : 'Fichier', nomDe(id)]), ...(nombreDeFichiers(seule) > 1 ? [['Pages', 'un fichier par partie, pages comptées dans chacun']] as Fait[] : []),
            ...(doc?.lecture ? [['Lecture', LECTURE[doc.lecture]!]] as Fait[] : []), ...seule.aVerifier.map((a): Fait => ['À vérifier', a]), ...seule.remplaces.map((id): Fait => ['Remplacé', nomDe(id)])]))] });
    }
    const deMatiere = enDetail && matiereRangee ? rangees.filter((ch) => ch.matiere === matiereRangee) : [];
    if (deMatiere.length) return fenetreReglage({ id: 'fiches-rangees', titre: matiere(matiereRangee!)!.court, retour: () => { matiereRangee = null; dessiner(); }, fermer: () => { matiereRangee = null; ouvrir(null); }, contenu: [messageDans('fiches-rangees'),
      h('div', { class: 'fen-liste' }, ...deMatiere.map((ch) => ligneChapitre(ch, ch.document.edition)))] });
    const aVoir = rangees.filter((ch) => ch.aVerifier.length);
    const parMatiere = MATIERES.map((m) => ({ m, n: rangees.filter((ch) => ch.matiere === m.id).length })).filter((x) => x.n);
    return fenetreReglage({ id: 'fiches-rangees', titre: 'Fiches rangées', contenu: [messageDans('fiches-rangees'), rangees.length ? null : rien('Aucune fiche rangée pour l\'instant.'),
      aVoir.length ? groupe('À vérifier', h('div', { class: 'fen-liste', 'data-a-verifier': '' }, ...aVoir.map((ch) => ligneChapitre(ch, matiere(ch.matiere)!.court)))) : null,
      parMatiere.length ? groupe('Par matière', h('div', { class: 'fen-liste' }, ...parMatiere.map(({ m, n }) => caseListe({ nom: m.court, sous: pluriel(n, 'chapitre'), attrs: { 'data-fiches-matiere': m.id } }, () => { matiereRangee = m.id; ouvrir(null); })))) : null,
      toutEnSavoirPlus('fiches-rangees', ...etatAncienne(getReglagesGoogle().dossiers, c.fichiersSuivis, c.reglagesMatieres).map((t) => h('p', { class: 'detail', 'data-annee-ancienne': '' }, t)))] });
  };

  // ---- fiches par matière : combien sont rangées, et pourquoi les autres PDF des dossiers « Cours » ne le sont pas (lecture seule) ------------------------
  const nomBilan = (m: IdMatiere | null): string => (m ? nomMatiere(m) : 'Dossiers sans matière');
  const fenetreBilan = (l: ReturnType<typeof bilanCours>): HTMLElement => {
    const b = fenetreOuverte() === 'bilan-cours' ? l.find((x) => (x.matiere ?? 'aucune') === detail) : undefined;
    const compte = (x: (typeof l)[number]): string => (x.matiere ? `${x.rangees ? (x.rangees > 1 ? `${x.rangees} fiches rangées` : '1 fiche rangée') : 'aucune fiche rangée'}, ` : '') + (x.dehors.length ? `${x.dehors.length} PDF non ${x.dehors.length > 1 ? 'rangés' : 'rangé'}` : 'aucun PDF laissé dehors');
    if (b) return fenetreReglage({ id: 'bilan-cours', titre: nomBilan(b.matiere), retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [h('p', { class: 'fen-phrase', 'data-bilan-compte': '' }, `${compte(b).replace(/^./, (x) => x.toUpperCase())}.`),
      b.dehors.length ? h('div', { class: 'fen-liste' }, ...b.dehors.map((x) => caseCommande({ nom: x.nom, classeNom: 'fichier-nom', sous: x.raison, attrs: { 'data-dehors': x.id } }))) : null] });
    return fenetreReglage({ id: 'bilan-cours', titre: 'Fiches par matière', contenu: [explication('bilan-cours', 'Touche une matière pour voir les PDF de ses dossiers « Cours » qui ne sont pas rangés, et pourquoi.'),
      h('div', { class: 'fen-liste' }, ...l.map((x) => caseListe({ nom: nomBilan(x.matiere), sous: compte(x), attrs: { 'data-bilan': x.matiere ?? 'aucune' } }, () => ouvrir(x.matiere ?? 'aucune'))))] });
  };

  // ---- place, fichiers disparus, année précédente --------------------------------------------------------------------------------------------------------
  const mesurer = async (): Promise<void> => { try { const u = (await navigator.storage?.estimate?.())?.usage; if (u !== undefined && u !== placeIpad) { placeIpad = u; prudent.redessiner(); } } catch { /* ce navigateur ne le dit pas */ } };
  const fenetrePlace = (): HTMLElement => fenetreReglage({ id: 'place', titre: 'Place sur l\'iPad', contenu: [h('p', { class: 'fen-phrase' }, 'Ce que le site garde sur cet iPad : tes données, l\'application et les fiches ouvertes récemment.'),
    h('p', { class: 'grand-nombre', 'data-place-ipad': '' }, placeIpad === null ? 'Pas indiquée par ce navigateur' : mo(placeIpad)),
    groupe('Copies de tes cours sur le Drive', explication('place-archive'), caseCommande({ nom: placeDrive || 'Pas encore calculée', attrs: { 'data-place-archive': '' } }, bouton('Calculer la place', async () => {
      placeDrive = 'Calcul…';
      dessiner();
      try {
        const x = jetonActuel() ? await placeArchive() : null;
        placeDrive = x ? `${pluriel(x.fichiers, 'fichier')} · ${(x.octets / 1_048_576).toFixed(1)} Mo` : 'Connecte-toi à Google pour calculer.';
      } catch (e) {
        consigner('archive des cours', e);
        placeDrive = 'Calcul impossible pour l\'instant (réseau ou Google).';
      }
      prudent.redessiner();
    })))] });
  const questionDisparus = (): HTMLElement | null => {
    const c = etatCours();
    if (!c.disparusEnMasse) return null;
    const normal = bouton(`C'est normal : continuer sans ces ${c.disparusEnMasse} fichiers`, async () => { const r = await verifierDesQuePret(accepterDisparus); if (r) message = phraseVerification(r); prudent.redessiner(); }, 'accent');
    normal.disabled = c.progres.phase !== 'repos';
    return h('section', { class: 'pan', role: 'alertdialog', 'data-disparus-masse': '' },
      h('p', {}, `${c.disparusEnMasse} fichiers ne sont plus dans tes dossiers suivis : dossier déplacé, supprimé, ou partage retiré ? Rien n'a été modifié dans le site, et les nouvelles fiches attendent ta réponse. Si un dossier a été déplacé, suis-le d'abord à son nouvel endroit, puis touche « Actualiser ».`),
      h('p', { class: 'message' }, 'Si c\'est normal : rien ne sera supprimé (cours déjà rangés, flashcards, copies d\'archive). Ces fichiers seront seulement notés « disparus ».'), normal);
  };
  const fenetreDisparus = (l: FichierSuivi[]): HTMLElement => {
    const f = fenetreOuverte() === 'fichiers-disparus' ? l.find((x) => x.id === detail) : undefined;
    if (f) return fenetreReglage({ id: 'fichiers-disparus', titre: nomFiche(f), retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [
      h('p', { class: 'a-faire-texte' }, f.archive ? 'Rien à faire : la copie d\'archive de ton Drive sert à sa place.' : 'Le site n\'a pas de copie d\'archive de ce fichier. Tes cartes sont gardées.'),
      faits([['Matière', nomMatiere(f.matiere)], ['Disparu le', date(f.disparu!)], ['Copie d\'archive', f.archive ? 'disponible' : 'aucune']]), detailsTechniques(f.id, [['Fichier', f.nom]])] });
    return fenetreReglage({ id: 'fichiers-disparus', titre: 'Fichiers disparus', contenu: [explication('fichiers-disparus'), h('div', { class: 'fen-liste' }, ...l.map((x) =>
      caseListe({ nom: nomFiche(x), sous: `${nomMatiere(x.matiere)}, disparu le ${new Date(x.disparu!).toLocaleDateString('fr-FR')}`, etiquette: x.archive ? null : 'sans copie', attrs: { 'data-disparu': x.id } }, () => ouvrir(x.id))))] });
  };
  const fenetreImport = (): HTMLElement => {
    const r = etatCours().reglagesMatieres;
    return fenetreReglage({ id: 'import-precedente', titre: 'Année précédente', contenu: [explication('import-precedente', 'Ce que tu gardes de l\'an dernier, en attendant les nouvelles fiches.'), h('div', { class: 'fen-liste' }, ...MATIERES.map((m) => {
      const val = importDe(r, m.id);
      const un = (cle: 'cours' | 'qcm' | 'annales', nom: string): HTMLElement => boutonChoix(nom, `${m.court} : ${cle}`, val[cle], (v) => enregistrement(modifierReglagesMatieres((y) => { y.imports[m.id] = { ...importDe(y, m.id), [cle]: v }; })), { disabled: m.anatomie && cle !== 'annales' });
      return caseCommande({ nom: m.court, classe: 'import' }, h('span', { class: 'choix-trois', role: 'group', 'aria-label': m.court }, un('cours', 'Cours'), un('qcm', 'QCM sup'), un('annales', 'Annales')));
    })), groupe('Associations et année précédente', defaut, etatDefaut)] });
  };

  const dessiner = (): void => {
    const curseur = document.activeElement;
    toutDessiner();
    if (curseur instanceof HTMLElement && curseur !== document.activeElement && zone.contains(curseur)) curseur.focus({ preventScroll: true }); // toujours là : le curseur y reste
  };
  const toutDessiner = (): void => {
    const c = etatCours(), suivis = getReglagesGoogle().dossiers;
    if (!c.charge) return remplacerEnGardant(zone, rien('Lecture de tes réglages…')); // jamais les valeurs par défaut à la place des vraies
    const f = fichesPrincipales(fenetreOuverte() === 'fiches-principales' ? detail : null, ouvrir, remplacees);
    const principales = [caseBouton({ nom: 'Fiches principales', sous: f.resume, etiquette: f.etiquette, icone: 'FileText', couleur: '#8fdcff', ouvre: 'fiches-principales' }),
      fenetreReglage({ id: 'fiches-principales', titre: f.titre, ...(f.detail ? { retour: () => ouvrir(null), fermer: () => ouvrir(null) } : {}), contenu: [f.detail ? null : explication('fiches-principales', 'La fiche qui sert quand un cours existe pour plusieurs années.'), ...f.contenu] })];
    const place = [caseBouton({ nom: 'Place sur l\'iPad', sous: placeIpad === null ? null : mo(placeIpad), icone: 'Cloud', couleur: '#64b994', ouvre: 'place' }), fenetrePlace()];
    const dire = message && fenetreOuverte() === null ? h('p', { class: 'message', role: 'status', 'data-message-cours': '' }, message) : null;
    if (!suivis.length) { // rien à vérifier ; mais c'est le seul endroit où changer de fiche principale
      const choix = chapitres().some((x) => x.choix);
      return remplacerEnGardant(zone, dire, panneauDossiers(), fenetreAjouter(), choix ? paire({}, ...principales, ...place) : null);
    }
    const e = etat();
    const actu = boutonFort('Actualiser', async () => {
      message = jetonActuel() ? '' : 'Connecte-toi à Google (Réglages > Compte et Gemini) : la vérification partira toute seule ensuite.';
      dessiner();
      const r = await verifierDesQuePret(verifierMaintenant);
      if (!r) return;
      coupee = r === 'passagere';
      message = phraseVerification(r);
      prudent.redessiner(); // la vérification a pu durer : je suis peut-être en train d'écrire
    });
    actu.disabled = c.progres.phase !== 'repos';
    const attente = enAttente(), rangees = lesDeuxVersions(), disparus = c.fichiersSuivis.filter((x) => x.disparu !== null && x.statut !== 'autre'), l = lireListe();
    const aVoir = rangees.filter((x) => x.aVerifier.length).length;
    const bilan = bilanCours(c.fichiersSuivis, (id) => suivis.find((d) => d.id === id)?.nom ?? null, c.reglagesMatieres), dehors = bilan.reduce((t, b) => t + b.dehors.length, 0);
    const importees = MATIERES.filter((m) => Object.values(importDe(c.reglagesMatieres, m.id)).some(Boolean)).length;
    remplacerEnGardant(zone,
      grandEtat({ icone: e.bien ? 'Check' : c.progres.phase !== 'repos' || l.etat === 'lecture' ? 'RefreshCw' : 'CircleHelp', couleur: e.bien ? '#64b994' : c.progres.phase !== 'repos' || l.etat === 'lecture' ? '#8fdcff' : '#ff9f8c', titre: e.titre, sous: h('span', { role: 'status', 'data-etat-verif': c.progres.phase }, e.sous), action: actu, reglage: 'actualiser' }),
      dire, questionDisparus(), panneauDossiers(), fenetreAjouter(), fenetreDossier(),
      paire({}, caseBouton({ nom: 'Fichiers à confirmer', sous: attente.length ? pluriel(attente.length, 'fichier') : 'aucun', icone: 'CircleHelp', couleur: '#ff9f8c', ouvre: 'fichiers-a-confirmer' }), fenetreAttente(attente),
        ...principales, caseBouton({ nom: 'Fiches rangées', sous: pluriel(rangees.length, 'chapitre'), etiquette: aVoir ? `${aVoir} à vérifier` : null, icone: 'BookOpen', couleur: '#b7a6f7', ouvre: 'fiches-rangees' }), fenetreRangees(rangees),
        caseBouton({ nom: 'Fiches par matière', sous: dehors ? `${dehors} PDF non ${dehors > 1 ? 'rangés' : 'rangé'}` : 'aucun PDF laissé dehors', icone: 'ClipboardCheck', couleur: '#8fdcff', ouvre: 'bilan-cours' }), fenetreBilan(bilan), ...place,
        l.fichiers.length ? caseBouton({ nom: 'Liste des fichiers', sous: pluriel(l.fichiers.length, 'fichier'), icone: 'Layers', couleur: '#8fdcff', ouvre: 'liste-fichiers' }) : null, fenetreListe(),
        disparus.length ? caseBouton({ nom: 'Fichiers disparus', sous: pluriel(disparus.length, 'fichier'), icone: 'Ban', couleur: '#ff9f8c', ouvre: 'fichiers-disparus' }) : null, disparus.length ? fenetreDisparus(disparus) : null,
        caseBouton({ nom: 'Année précédente', sous: importees ? `importée pour ${pluriel(importees, 'matière')}` : 'pas importée', icone: 'History', couleur: '#e9c06a', ouvre: 'import-precedente' }), fenetreImport()));
  };

  dessiner();
  const prudent = redessinPrudent(zone, dessiner); // jamais sous mon doigt ni pendant une saisie (audit du 22/12/2026, n° 13)
  void mesurer();
  // Mes cartes arrivent parfois après la rubrique : « Fiches principales » dit combien vont dormir.
  const texteFiches = (): string => { const f = fichesPrincipales(detail, () => undefined); return f.resume + (f.etiquette ?? '') + f.contenu.map((x) => x.textContent).join(''); };
  let fichesVues = texteFiches();
  const arrets = [sauvegarde.surChangement(() => { if (sauvegarde.phase === 'pret') attend?.(); }), surChangementCours(prudent.redessiner), surChangementFichiers(prudent.redessiner), surChangementGoogle(prudent.redessiner),
    surChangementFlashcards(() => { const t = texteFiches(); if (t !== fichesVues) { fichesVues = t; prudent.redessiner(); } }),
    surFenetre((avant) => { detail = null; corrige = false; matiereRangee = null; if (avant === null) message = ''; dessiner(); })];
  return { element: zone, nettoyer: () => { arrets.forEach((f) => f()); prudent.nettoyer(); } };
}

// « C'est la seule partie (ou la dernière) » : le chapitre n'attend aucune suite, et toutes les pages du fichier comptent.
const SEULE_PARTIE = 'C\'est la seule partie (ou la dernière)';
// Corriger le rangement proposé, ou ranger moi-même un fichier que Gemini n'a pas su lire : numéro, titre, partie, nombre de parties, édition.
function formulaireCorrection(f: FichierSuivi, valider: (patch: Partial<FichierSuivi>) => void): HTMLElement {
  const nom = indicesDuNom(f.nom);
  const id = f.identification ?? { numero: nom.numero, titre: nom.titre, edition: f.annee ? EDITIONS[f.annee] : '', partie: nom.partie, plages: [] };
  const champ = (label: string, v: string, nombre = true) => h('input', { class: 'champ grand', type: 'text', inputmode: nombre ? 'numeric' : undefined, value: v, 'aria-label': label, autocomplete: 'off' });
  const avecNom = (x: HTMLInputElement, large = false): HTMLElement => h('div', { class: large ? 'champ-nomme large' : 'champ-nomme' }, h('span', { 'aria-hidden': 'true' }, x.getAttribute('aria-label')), x);
  const numero = champ('n° de fiche', String(id.numero ?? ''));
  const titre = champ('titre', id.titre ?? '', false);
  const partie = champ('partie', String(id.partie.n ?? ''));
  const total = champ('sur', String(id.partie.total ?? ''));
  const edition = champ('édition (2026-2027)', id.edition, false);
  const finSansNumero = id.partie.fin && id.partie.n === null; // « FIN » dans le nom : déjà la dernière
  const derniere = interrupteur(SEULE_PARTIE, f.dernierePartie != null || finSansNumero, () => Promise.resolve(true));
  const erreur = h('p', { class: 'message alerte-texte', role: 'alert' });
  const entier = (x: HTMLInputElement): number | null => (x.value.trim() && Number.isInteger(Number(x.value)) ? Number(x.value) : null);
  return h('div', { class: 'fiche-champs' }, avecNom(titre, true), avecNom(numero), avecNom(edition), avecNom(partie), avecNom(total), caseCommande({ nom: SEULE_PARTIE, classe: 'large' }, derniere),
    boutonFort('Enregistrer la correction', () => {
      const n = Number(numero.value);
      const ed = /^(20\d\d)-(20\d\d)$/.exec(edition.value.trim());
      if (!Number.isInteger(n) || n < 1 || !ed || Number(ed[2]) !== Number(ed[1]) + 1) { erreur.textContent = 'Indique un numéro de fiche et une édition du type 2026-2027.'; return; }
      if ([partie, total].some((x) => x.value.trim() && entier(x) === null)) { erreur.textContent = 'La partie et le nombre de parties sont des nombres entiers.'; return; }
      const pn = entier(partie), pt = entier(total), seule = derniere.checked;
      valider({ statut: 'range', confirme: true, raison: null, dernierePartie: seule ? pn ?? 1 : null,
        identification: { numero: n, titre: titre.value.trim() || `Fiche ${n}`, edition: edition.value.trim(), partie: { n: pn, total: pt, fin: id.partie.fin && (!finSansNumero || seule) }, plages: id.plages } });
    }), erreur);
}
