// Rubrique « Mes cours et le Drive » : l'état de la vérification avec « Actualiser », les dossiers suivis (association aux matières comprise), puis une case par liste :
// fichiers en attente (à confirmer, signalés, Gemini), fiches principales, fiches rangées, place, liste des fichiers, fichiers disparus, import de l'année précédente.
// Tout texte venu du Drive ou de Gemini s'affiche comme du texte (textContent), jamais comme du HTML.
import { ficheDe, nombreDeFichiers, nouvellePasLue, type FichierSuivi } from '../domain/chapitres';
import { indicesDuNom } from '../domain/fiches';
import { MESSAGE_SESSION_EXPIREE } from '../domain/google';
import { ANNEE_COURANTE, dossiersDe, EDITIONS, matiere, MATIERES, situer, type IdMatiere } from '../domain/matieres';
import { texteHeure } from '../domain/plages';
import { minuteDuJour } from '../domain/methodeJ';
import { jourRevision } from '../domain/revision';
import { etatAncienne, importDe, matiereDuDossier } from '../domain/rangement';
import { messageIllisibles } from '../domain/verification';
import { actualiserListe, ajouterDossier, lireListe, retirerDossier, surChangementFichiers } from '../services/fichiers';
import { accepterDisparus, chapitres, etatCours, lesDeuxVersions, modifierFichier, modifierReglagesMatieres, placeArchive, reessayerFichier, surChangementCours, verifierMaintenant } from '../services/cours';
import { surChangementFlashcards } from '../services/flashcards';
import { getReglagesGoogle, jetonActuel, lireEtatGoogle, surChangementGoogle } from '../services/google';
import { consigner } from '../services/journal';
import { PAGE_ILLISIBLE } from '../services/rangement';
import { sommairePages } from './parties';
import { bouton } from './bouton';
import { boutonFort, caseBouton, caseCommande, confirmation, explication, fenetreOuverte, fenetreReglage, grandEtat, groupe, interrupteur, montrerFenetre, paire, panneau, remplacer, repli, rien, surFenetre, valeursParDefaut } from './briques';
import { h, vider } from './dom';
import { enregistrement } from './enregistre';
import { redessinPrudent } from './redessin';
import { fichesPrincipales } from './versionCours';

const PAR_PAGE = 100;
const date = (ms: number): string => new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const quandVerifie = (ms: number): string => `Vérifié ${jourRevision(ms) === jourRevision(Date.now()) ? '' : `le ${new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} `}à ${texteHeure(minuteDuJour(ms))}`;
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const LECTURE: Record<string, string> = { texte: 'lu par le texte', gemini: 'lu par Gemini', mixte: 'lu par le texte et Gemini' };
const nomMatiere = (id: IdMatiere | null): string => (id ? matiere(id)?.court ?? id : 'matière ?');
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
  let coupee = false; // la dernière vérification demandée ici n'est pas allée au bout
  let placeDrive = '';
  let placeIpad: number | null = null; // ce que le site occupe sur l'iPad, dit par le navigateur ; null : pas encore ou jamais dit
  let corrections = new Map<string, HTMLElement>(); // formulaires « Corriger » commencés : gardés tels quels d'un dessin à l'autre, avec ce que j'y ai tapé
  let detail: string | null = null; // ce qui est ouvert dans la petite fenêtre (un fichier à corriger, une fiche à changer), avec une flèche de retour
  let dossier: string | null = null; // le dossier suivi montré dans sa petite fenêtre
  let aRetirer = false; // « Ne plus suivre » touché : la question est posée
  let lien = ''; // lien tapé, gardé d'un dessin à l'autre
  let combien = PAR_PAGE, filtre = '';
  const deplies = new Set<string>(); // matières dépliées dans « Fiches rangées »
  const remplacees = { ouvert: false }; // liste « Remplacées par la fiche 2026-2027 » : repliée par défaut
  const etatDefaut = h('p', { class: 'message', role: 'status', 'data-etat-defaut': '' });
  const ouvrir = (cle: string | null): void => { detail = cle; dessiner(); };
  const ecrireFichier = async (f: FichierSuivi, patch: Partial<FichierSuivi>, texte: string, memeProposition = false): Promise<void> => {
    try {
      await modifierFichier(f, patch, memeProposition);
      message = texte;
      if (detail === f.id) detail = null;
    } catch (e) {
      consigner('fichiers du Drive', e);
      message = e instanceof Error ? e.message : 'Enregistrement impossible.';
    }
    dessiner();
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

  // Ce qui attend une réponse se voit sur la case, sans ouvrir sa fenêtre.
  const avecAlerte = (texte: string, n: number, dire: (n: number) => string): Node | string => (n ? h('span', {}, `${texte}, `, h('span', { class: 'alerte-texte' }, dire(n))) : texte);

  // ---- dossiers suivis ---------------------------------------------------------------------------------------------------------------------------------
  const nomDossier = (d: { nom?: string | null }): string => d.nom ?? 'Dossier (nom lu à la prochaine lecture)';
  const fichiersDe = (id: string): number => lireListe().fichiers.filter((f) => f.racine === id).length;
  const panneauDossiers = (): HTMLElement => {
    const { dossiers } = getReglagesGoogle();
    return panneau('Dossiers suivis', bouton('+ Ajouter', () => { message = ''; montrerFenetre('ajouter-dossier'); }, '', { 'data-ouvre': 'ajouter-dossier', 'aria-label': 'Ajouter un dossier' }),
      dossiers.length ? h('div', { class: 'fen-liste dossiers' }, ...dossiers.map((d) => caseBouton({ nom: nomDossier(d), sous: avecAlerte(pluriel(fichiersDe(d.id), 'fichier'), aChoisir(d), (n) => `${pluriel(n, 'matière')} à choisir`), icone: 'Folder', couleur: '#e9c06a', ouvre: 'dossier', attrs: { 'data-dossier': d.id }, appui: () => { dossier = d.id; aRetirer = false; message = ''; dessiner(); } })))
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
      h('p', { class: 'fen-phrase' }, `${pluriel(fichiersDe(d.id), 'fichier')} dans ce dossier.`), messageDans('dossier'),
      groupe('Matières', explication('association-matieres'), ...(liste.length ? liste.map(([cle, x]) => h('div', { class: 'case', 'data-dossier-matiere': cle }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, x.nom), h('small', {}, x.source)),
        selectMatiere(matiereDuDossier(r, cle, x.nom), (v) => {
          void enregistrement(modifierReglagesMatieres((y) => { y.associations[cle] = v; })).then((ok) => { message = ok ? 'Association enregistrée : elle sert dès la prochaine vérification.' : ''; dessiner(); });
        }, `Matière du dossier ${x.nom}`))) : [rien('Les dossiers de matières apparaissent après la lecture du Drive.')])),
      aRetirer ? confirmation('Ne plus suivre ce dossier ? Rien n\'est modifié sur ton Drive, et tes cours déjà rangés restent dans le site.', 'Ne plus suivre ce dossier', () => { signer(retirerDossier(d.id)); message = 'Dossier retiré de la liste. Rien n\'a été modifié sur ton Drive.'; aRetirer = false; montrerFenetre(null); dessiner(); }, () => { aRetirer = false; dessiner(); }, 'effacer-danger')
        : bouton('Ne plus suivre', () => { aRetirer = true; dessiner(); }, 'large rouge')] });
  };

  // ---- liste des fichiers ------------------------------------------------------------------------------------------------------------------------------
  const liste = h('div', { class: 'fen-liste fichiers', 'data-liste': '' });
  const dessinerListe = (): void => {
    vider(liste);
    const l = lireListe();
    const noms = new Map(getReglagesGoogle().dossiers.map((d) => [d.id, d.nom ?? '']));
    const mot = filtre.trim().toLowerCase();
    const visibles = mot ? l.fichiers.filter((x) => `${x.chemin} ${x.nom}`.toLowerCase().includes(mot)) : l.fichiers;
    if (!visibles.length) return void liste.append(rien(l.fichiers.length ? 'Aucun fichier ne correspond.' : 'Aucun fichier lu pour l\'instant.'));
    liste.append(...visibles.slice(0, combien).map((x) => h('div', { class: 'case fichier' }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes fichier-nom' }, x.nom), h('small', { class: 'fichier-chemin' }, [noms.get(x.racine), x.chemin].filter(Boolean).join(' / '))))));
    if (visibles.length > combien) liste.append(bouton(`Afficher la suite (${visibles.length - combien} de plus)`, () => { combien += PAR_PAGE; dessinerListe(); }, 'large'));
  };
  const fenetreListe = (): HTMLElement => {
    const f = h('input', { class: 'champ grand', type: 'search', placeholder: 'Filtrer par nom…', 'aria-label': 'Filtrer les fichiers', value: filtre, autocomplete: 'off' });
    f.addEventListener('input', () => { filtre = f.value; combien = PAR_PAGE; dessinerListe(); });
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
    const ligne = (f: FichierSuivi): { element: HTMLElement; corriger: HTMLElement | null } => {
      const illisible = !!f.raison?.includes(PAGE_ILLISIBLE);
      const reessayer = bouton('Réessayer', async () => {
        message = jetonActuel() ? `Nouvelle lecture de « ${f.nom} »…` : 'Connecte-toi à Google (Réglages > Compte et Gemini) : la nouvelle lecture partira toute seule ensuite.';
        dessiner();
        const r = await reessayerFichier(f);
        const x = etatCours().fichiersSuivis.find((y) => y.id === f.id);
        message = r === 'passagere' || !x ? phraseVerification(r) : x.statut === 'range' && !nouvellePasLue(x) ? `« ${f.nom} » est lu et rangé.`
          : x.statut === 'a-confirmer' ? `« ${f.nom} » est lu : regarde la proposition.` : `« ${f.nom} » n'est toujours pas lu. ${x.statut === 'signale' && x.pages ? 'Touche « Corriger » pour le ranger toi-même.' : ''}`.trim();
        prudent.redessiner();
      });
      reessayer.disabled = p.phase !== 'repos';
      const boite = (statut: string, sous: string, plus: string | null, principale: HTMLElement | null, ...autres: HTMLElement[]): HTMLElement => h('div', { class: 'case attente', 'data-attente': statut },
        h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, f.nom), h('small', {}, sous), plus ? h('small', { class: 'clair' }, plus) : null), principale, autres.length ? h('div', { class: 'case-suite' }, ...autres) : null);
      if (nouvellePasLue(f)) return { corriger: null, element: boite('nouvelle-version', f.raison ?? '', `En attendant, l'ancienne version et son rangement sont gardés.${illisible ? '' : ' Le site réessaie à chaque vérification du Drive.'}`, illisible ? reessayer : null) };
      const id = f.identification;
      const sansReponse = f.statut === 'signale' || (f.statut === 'attente-gemini' && !!id); // première page mal lue : je peux décider moi-même
      const autres: HTMLElement[] = [];
      let corriger: HTMLElement | null = null;
      const confirmer = (f.statut === 'a-confirmer' && (id || f.genre === 'fond')) || (sansReponse && id && f.pages)
        ? bouton('Confirmer', () => ecrireFichier(f, { statut: 'range', confirme: true, raison: null }, `« ${f.nom} » est rangé.`, true), 'accent') : null;
      if (f.statut === 'signale') autres.push(reessayer);
      if (f.genre === 'fiche' && (f.statut === 'a-confirmer' || (sansReponse && f.pages))) {
        const cle = JSON.stringify([f.id, f.md5, f.identification]); // une autre proposition a un nouveau formulaire
        corriger = anciennes.get(cle) ?? formulaireCorrection(f, (patch) => ecrireFichier(f, patch, `« ${f.nom} » est corrigé et rangé.`));
        corrections.set(cle, corriger);
        if (detail !== f.id) autres.push(bouton('Corriger', () => ouvrir(f.id)));
      }
      if (f.statut !== 'attente-gemini' || id) autres.push(bouton('Ignorer ce fichier', () => ecrireFichier(f, { statut: 'autre', confirme: true, raison: 'ignoré par moi' }, `« ${f.nom} » est ignoré (rien n'est supprimé).`)));
      const element = boite(f.statut, `${nomMatiere(f.matiere)}. ${f.statut === 'signale' && !id ? 'Signalé' : f.statut === 'attente-gemini' ? 'En attente de Gemini' : 'À confirmer'} : ${f.raison ?? ''}`,
        id ? `Proposition : ${nomMatiere(f.matiere)} · fiche ${id.numero}${id.partie.n ? ` · partie ${id.partie.n}${id.partie.total ? ` sur ${id.partie.total}` : ''}` : ''}${id.partie.fin ? ' · FIN' : ''} · ${id.edition} — ${id.titre}` : null, confirmer, ...autres);
      return { element, corriger };
    };
    const lignes = attente.map((f) => ({ f, ...ligne(f) }));
    const seule = fenetreOuverte() === 'fichiers-a-confirmer' ? lignes.find((x) => x.f.id === detail && x.corriger) : undefined;
    if (seule) { seule.element.append(seule.corriger!); return fenetreReglage({ id: 'fichiers-a-confirmer', titre: 'Corriger', retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [messageDans('fichiers-a-confirmer'), seule.element] }); }
    return fenetreReglage({ id: 'fichiers-a-confirmer', titre: 'Fichiers à confirmer', contenu: [explication('fichiers-a-confirmer'), messageDans('fichiers-a-confirmer'), attente.length ? h('div', { class: 'fen-liste' }, ...lignes.map((x) => x.element)) : rien('Aucun fichier en attente.')] });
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
    const ligneChapitre = (ch: Rangee): HTMLElement => {
      const doc = parId.get(ch.document.fichier), d = derniere(ch);
      return h('div', { class: 'case attente', 'data-chapitre': ch.cle }, h('div', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, `Fiche ${ficheDe(ch)} — ${ch.titre}`),
        h('small', {}, `${nomMatiere(ch.matiere)} · ${ch.document.edition} · ${nombreDeFichiers(ch) > 1 ? `${nombreDeFichiers(ch)} fichiers (un par partie, pages comptées dans chacun)` : `${ch.document.pages} pages`}${doc?.lecture ? ` · ${LECTURE[doc.lecture]}` : ''}${ch.incomplete ? ' · incomplète' : ''}`),
        ch.parties.length ? h('small', { 'data-sommaire': '' }, sommairePages(ch)) : null,
        ch.choix?.remplace ? h('small', { 'data-remplace-annee': '' }, `Remplace la fiche ${ch.choix.remplace}.`) : null,
        ch.choix?.nouveaux.length && ch.choix.principale !== ANNEE_COURANTE ? h('small', { 'data-annee-ecartee': '' }, `Fiche ${ANNEE_COURANTE} mise de côté : ta fiche principale est ${ch.choix.principale ?? ch.choix.choisie}.`) : null,
        ...ch.remplaces.map((id) => h('small', { 'data-remplace': '' }, `Remplacé par une version plus récente : ${parId.get(id)?.nom ?? id}`)),
        ...ch.aVerifier.map((a) => h('small', { class: 'alerte-texte' }, `À vérifier : ${a}`))),
      d && detail !== ch.cle ? bouton('Corriger', () => ouvrir(ch.cle), '', { 'data-corriger-fiche': '' }) : null);
    };
    const seule = fenetreOuverte() === 'fiches-rangees' ? rangees.find((ch) => ch.cle === detail && derniere(ch)) : undefined;
    if (seule) {
      const { doc, n } = derniere(seule)!;
      return fenetreReglage({ id: 'fiches-rangees', titre: 'Corriger', retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [messageDans('fiches-rangees'), ligneChapitre(seule),
        caseCommande({ nom: SEULE_PARTIE, sous: 'le chapitre n\'attend aucune suite' }, interrupteur(SEULE_PARTIE, doc.dernierePartie != null, async (v) => { await ecrireFichier(doc, { dernierePartie: v ? n : null }, v ? `Noté : la partie ${n} de « ${seule.titre} » est la dernière.` : `Noté : la partie ${n} de « ${seule.titre} » n'est peut-être pas la dernière.`); return true; }))] });
    }
    const aVoir = rangees.filter((ch) => ch.aVerifier.length);
    const parMatiere = MATIERES.map((m) => ({ m, l: rangees.filter((ch) => ch.matiere === m.id && !ch.aVerifier.length) })).filter((x) => x.l.length);
    return fenetreReglage({ id: 'fiches-rangees', titre: 'Fiches rangées', contenu: [explication('fiches-rangees'), messageDans('fiches-rangees'),
      ...etatAncienne(getReglagesGoogle().dossiers, c.fichiersSuivis, c.reglagesMatieres).map((t) => h('p', { class: 'fen-phrase', 'data-annee-ancienne': '' }, t)),
      rangees.length ? null : rien('Aucune fiche rangée pour l\'instant.'),
      aVoir.length ? groupe('À vérifier', h('div', { class: 'fen-liste', 'data-a-verifier': '' }, ...aVoir.map(ligneChapitre))) : null,
      ...parMatiere.map(({ m, l }) => repli(`fiches-${m.id}`, `${m.court} (${l.length})`, deplies.has(m.id), (oui) => { if (oui) deplies.add(m.id); else deplies.delete(m.id); }, ...l.map(ligneChapitre)))] });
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
    const normal = bouton(`C'est normal : continuer sans ces ${c.disparusEnMasse} fichiers`, async () => { message = phraseVerification(await accepterDisparus()); prudent.redessiner(); }, 'accent');
    normal.disabled = c.progres.phase !== 'repos';
    return h('section', { class: 'pan', role: 'alertdialog', 'data-disparus-masse': '' },
      h('p', {}, `${c.disparusEnMasse} fichiers ne sont plus dans tes dossiers suivis : dossier déplacé, supprimé, ou partage retiré ? Rien n'a été modifié dans le site, et les nouvelles fiches attendent ta réponse. Si un dossier a été déplacé, suis-le d'abord à son nouvel endroit, puis touche « Actualiser ».`),
      h('p', { class: 'message' }, 'Si c\'est normal : rien ne sera supprimé (cours déjà rangés, flashcards, copies d\'archive). Ces fichiers seront seulement notés « disparus ».'), normal);
  };
  const fenetreDisparus = (l: FichierSuivi[]): HTMLElement => fenetreReglage({ id: 'fichiers-disparus', titre: 'Fichiers disparus', contenu: [explication('fichiers-disparus'), h('div', { class: 'fen-liste' }, ...l.map((f) =>
    h('div', { class: 'case' }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, f.nom), h('small', {}, `${nomMatiere(f.matiere)}, disparu le ${date(f.disparu!)} · ${f.archive ? 'copie d\'archive disponible' : 'pas de copie d\'archive'}`)))))] });
  const fenetreImport = (): HTMLElement => {
    const r = etatCours().reglagesMatieres;
    return fenetreReglage({ id: 'import-precedente', titre: 'Année précédente', contenu: [explication('import-precedente'), h('div', { class: 'fen-liste' }, ...MATIERES.map((m) => {
      const val = importDe(r, m.id);
      const un = (cle: 'cours' | 'qcm' | 'annales', nom: string): HTMLElement => h('span', { class: 'sw-nom' }, h('small', {}, nom), interrupteur(`${m.court} : ${cle}`, val[cle], (v) => enregistrement(modifierReglagesMatieres((y) => { y.imports[m.id] = { ...importDe(y, m.id), [cle]: v }; })), { disabled: m.anatomie && cle !== 'annales' }));
      return caseCommande({ nom: m.court, classe: 'import' }, un('cours', 'Cours'), un('qcm', 'QCM sup'), un('annales', 'Annales'));
    })), groupe('Associations et année précédente', valeursParDefaut(async () => { const oui = await remettre(); dessiner(); return oui; }, etatDefaut), etatDefaut)] });
  };

  const dessiner = (): void => {
    const c = etatCours(), suivis = getReglagesGoogle().dossiers;
    if (!c.charge) return remplacer(zone, rien('Lecture de tes réglages…')); // jamais les valeurs par défaut à la place des vraies
    const f = fichesPrincipales(fenetreOuverte() === 'fiches-principales' ? detail : null, ouvrir, remplacees);
    const principales = [caseBouton({ nom: 'Fiches principales', sous: f.resume, icone: 'FileText', couleur: '#8fdcff', ouvre: 'fiches-principales' }),
      fenetreReglage({ id: 'fiches-principales', titre: f.titre, ...(f.detail ? { retour: () => ouvrir(null), fermer: () => ouvrir(null) } : {}), contenu: [f.detail ? null : explication('fiches-principales'), ...f.contenu] })];
    const place = [caseBouton({ nom: 'Place sur l\'iPad', sous: placeIpad === null ? null : mo(placeIpad), icone: 'Cloud', couleur: '#64b994', ouvre: 'place' }), fenetrePlace()];
    const dire = message && fenetreOuverte() === null ? h('p', { class: 'message', role: 'status', 'data-message-cours': '' }, message) : null;
    if (!suivis.length) { // rien à vérifier ; mais c'est le seul endroit où changer de fiche principale
      const choix = chapitres().some((x) => x.choix);
      return remplacer(zone, dire, panneauDossiers(), fenetreAjouter(), choix ? paire({}, ...principales, ...place) : null);
    }
    const e = etat();
    const actu = boutonFort('Actualiser', async () => {
      message = jetonActuel() ? '' : 'Connecte-toi à Google (Réglages > Compte et Gemini) : la vérification partira toute seule ensuite.';
      dessiner();
      const r = await verifierMaintenant();
      coupee = r === 'passagere';
      message = phraseVerification(r);
      prudent.redessiner(); // la vérification a pu durer : je suis peut-être en train d'écrire
    });
    actu.disabled = c.progres.phase !== 'repos';
    const attente = enAttente(), rangees = lesDeuxVersions(), disparus = c.fichiersSuivis.filter((x) => x.disparu !== null && x.statut !== 'autre'), l = lireListe();
    const importees = MATIERES.filter((m) => Object.values(importDe(c.reglagesMatieres, m.id)).some(Boolean)).length;
    remplacer(zone,
      grandEtat({ icone: e.bien ? 'Check' : c.progres.phase !== 'repos' || l.etat === 'lecture' ? 'RefreshCw' : 'CircleHelp', couleur: e.bien ? '#64b994' : c.progres.phase !== 'repos' || l.etat === 'lecture' ? '#8fdcff' : '#ff9f8c', titre: e.titre, sous: h('span', { role: 'status', 'data-etat-verif': c.progres.phase }, e.sous), action: actu, reglage: 'actualiser' }),
      dire, questionDisparus(), panneauDossiers(), fenetreAjouter(), fenetreDossier(),
      paire({}, caseBouton({ nom: 'Fichiers à confirmer', sous: attente.length ? pluriel(attente.length, 'fichier') : 'aucun', icone: 'CircleHelp', couleur: '#ff9f8c', ouvre: 'fichiers-a-confirmer' }), fenetreAttente(attente),
        ...principales, caseBouton({ nom: 'Fiches rangées', sous: avecAlerte(pluriel(rangees.length, 'chapitre'), rangees.filter((x) => x.aVerifier.length).length, (n) => `${n} à vérifier`), icone: 'BookOpen', couleur: '#b7a6f7', ouvre: 'fiches-rangees' }), fenetreRangees(rangees), ...place,
        l.fichiers.length ? caseBouton({ nom: 'Liste des fichiers', sous: pluriel(l.fichiers.length, 'fichier'), icone: 'Layers', couleur: '#8fdcff', ouvre: 'liste-fichiers' }) : null, fenetreListe(),
        disparus.length ? caseBouton({ nom: 'Fichiers disparus', sous: pluriel(disparus.length, 'fichier'), icone: 'Ban', couleur: '#ff9f8c', ouvre: 'fichiers-disparus' }) : null, disparus.length ? fenetreDisparus(disparus) : null,
        caseBouton({ nom: 'Année précédente', sous: importees ? `importée pour ${pluriel(importees, 'matière')}` : 'pas importée', icone: 'History', couleur: '#e9c06a', ouvre: 'import-precedente' }), fenetreImport()));
  };

  dessiner();
  const prudent = redessinPrudent(zone, dessiner); // jamais sous mon doigt ni pendant une saisie (audit du 22/12/2026, n° 13)
  void mesurer();
  // Mes cartes arrivent parfois après la rubrique : « Fiches principales » dit combien vont dormir.
  const texteFiches = (): string => { const f = fichesPrincipales(detail, () => undefined); return f.resume + f.contenu.map((x) => x.textContent).join(''); };
  let fichesVues = texteFiches();
  const arrets = [surChangementCours(prudent.redessiner), surChangementFichiers(prudent.redessiner), surChangementGoogle(prudent.redessiner),
    surChangementFlashcards(() => { const t = texteFiches(); if (t !== fichesVues) { fichesVues = t; prudent.redessiner(); } }),
    surFenetre((avant) => { detail = null; if (avant === null) message = ''; dessiner(); })];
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
