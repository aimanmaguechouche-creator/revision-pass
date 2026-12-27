// Rubrique « Mes cours et le Drive » (suite de l'étape 2) : bouton « Actualiser », dossiers de matières, import de l'année
// précédente, fiches rangées, fichiers en attente (à confirmer, signalés, Gemini), fichiers disparus, place de l'archive.
// Tout texte venu du Drive ou de Gemini s'affiche comme du texte (textContent), jamais comme du HTML.
import { ficheDe, nombreDeFichiers, nouvellePasLue, type FichierSuivi } from '../domain/chapitres';
import { indicesDuNom } from '../domain/fiches';
import { ANNEE_COURANTE, dossiersDe, EDITIONS, matiere, MATIERES, situer, type IdMatiere } from '../domain/matieres';
import { etatAncienne, importDe, matiereDuDossier } from '../domain/rangement';
import { lireListe, surChangementFichiers } from '../services/fichiers';
import { accepterDisparus, chapitres, etatCours, lesDeuxVersions, modifierFichier, modifierReglagesMatieres, placeArchive, reessayerFichier, surChangementCours, verifierMaintenant } from '../services/cours';
import { surChangementFlashcards } from '../services/flashcards';
import { getReglagesGoogle, jetonActuel } from '../services/google';
import { consigner } from '../services/journal';
import { PAGE_ILLISIBLE } from '../services/rangement';
import { sommairePages } from './parties';
import { h, vider } from './dom';
import { enregistrement } from './enregistre';
import { redessinPrudent } from './redessin';
import { ligneReglage } from './ligneReglage';
import { listeFichesPrincipales } from './versionCours';

const bouton = (texte: string, f: () => void | Promise<unknown>, accent = false): HTMLButtonElement => {
  const b = h('button', { class: accent ? 'bouton accent' : 'bouton', type: 'button' }, texte);
  b.addEventListener('click', () => { void f(); });
  return b;
};
const date = (ms: number): string => new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const LECTURE: Record<string, string> = { texte: 'lu par le texte', gemini: 'lu par Gemini', mixte: 'lu par le texte et Gemini' };
const nomMatiere = (id: IdMatiere | null): string => (id ? matiere(id)?.court ?? id : 'matière ?');

function selectMatiere(valeur: IdMatiere | null | undefined, surChoix: (v: IdMatiere | null) => void, label: string): HTMLSelectElement {
  const s = h('select', { class: 'champ', 'aria-label': label },
    ...(valeur === undefined ? [h('option', { value: '', selected: true }, 'À choisir…')] : []),
    ...MATIERES.map((m) => h('option', { value: m.id, selected: valeur === m.id }, m.court)),
    h('option', { value: 'ignorer', selected: valeur === null }, 'Ignorer'));
  s.addEventListener('change', () => { if (s.value) surChoix(s.value === 'ignorer' ? null : (s.value as IdMatiere)); });
  return s;
}

export function blocCours(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-cours', 'data-bloc': 'cours' });
  let message = '';
  let place = '';
  let corrections = new Map<string, HTMLElement>(); // formulaires « Corriger » affichés : gardés tels quels d'un dessin à l'autre, avec ce que j'y ai tapé
  let ficheAChanger: string | null = null; // « Changer » touché dans « Fiches principales »
  const remplacees = { ouvert: false }; // liste « Remplacées par la fiche 2026-2027 » : repliée par défaut
  let autresOuvertes = false; // fiches sans rien à vérifier : repliées par défaut
  const ecrireFichier = async (f: FichierSuivi, patch: Partial<FichierSuivi>, texte: string, memeProposition = false): Promise<void> => {
    try {
      await modifierFichier(f, patch, memeProposition);
      message = texte;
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
    return etatCours().disparusEnMasse ? 'Vérification arrêtée : beaucoup de fichiers ont disparu d\'un coup. Réponds plus bas, dans « Fichiers disparus du Drive suivi ».' : 'Vérification terminée.';
  };
  const dessiner = (): void => {
    vider(zone);
    const c = etatCours();
    const suivis = getReglagesGoogle().dossiers;
    if (!c.charge) return void zone.append(h('p', { class: 'vide' }, 'Lecture de tes réglages…')); // jamais les valeurs par défaut à la place des vraies
    const principales = ligneReglage('fiches-principales', listeFichesPrincipales(ficheAChanger, (cle) => { ficheAChanger = cle; dessiner(); }, remplacees));
    // Sans dossier suivi, rien d'autre à afficher ici (le bloc « Dossiers suivis » le dit) ; mais c'est le seul endroit où changer de fiche principale.
    if (!suivis.length) return void (chapitres().some((x) => x.choix) && zone.append(principales));

    // 1. Actualiser
    const p = c.progres;
    const etat = p.phase === 'liste' ? 'Lecture de la liste du Drive…'
      : p.phase === 'fichiers' ? `Lecture des fiches : ${p.faits + 1} sur ${p.total}${p.nom ? ` (${p.nom})` : ''}`
      : c.derniereVerification ? `Dernière vérification : ${date(c.derniereVerification)}` : 'Pas encore vérifié.';
    const actu = bouton('Actualiser', async () => {
      message = jetonActuel() ? '' : 'Connecte-toi à Google (Réglages > Compte et Gemini) : la vérification partira toute seule ensuite.';
      dessiner();
      message = phraseVerification(await verifierMaintenant());
      prudent.redessiner(); // la vérification a pu durer : je suis peut-être en train d'écrire
    }, true);
    actu.disabled = p.phase !== 'repos';
    zone.append(ligneReglage('actualiser', h('span', { role: 'status', 'data-etat-verif': p.phase }, etat), actu));
    if (message) zone.append(h('p', { class: 'message', role: 'status' }, message));

    // 2. Dossiers de matières (Supmed et Cappec séparément)
    const r = c.reglagesMatieres;
    const noms = new Map(suivis.map((d) => [d.id, d.nom ?? '']));
    const dossiers = new Map<string, { nom: string; source: string }>();
    for (const f of lireListe().fichiers) {
      const pl = situer(dossiersDe(noms.get(f.racine) ?? '', f.chemin));
      if (pl.cle && pl.dossierMatiere && !pl.ignore) dossiers.set(pl.cle, { nom: pl.dossierMatiere, source: pl.source === 'cappec' ? 'CAPEC' : 'SupMédical' });
    }
    const listeDossiers = [...dossiers].sort((a, b) => a[1].source.localeCompare(b[1].source) || a[1].nom.localeCompare(b[1].nom));
    zone.append(ligneReglage('association-matieres', listeDossiers.length ? h('ul', { class: 'liste-simple' }, ...listeDossiers.map(([cle, d]) =>
      h('li', { 'data-dossier-matiere': cle }, h('span', {}, `${d.source} · ${d.nom}`), selectMatiere(matiereDuDossier(r, cle, d.nom), (v) => {
        void enregistrement(modifierReglagesMatieres((x) => { x.associations[cle] = v; })).then((ok) => { message = ok ? 'Association enregistrée : elle sert dès la prochaine vérification.' : ''; dessiner(); });
      }, `Matière du dossier ${d.nom}`)))) : h('span', { class: 'vide' }, 'Les dossiers de matières apparaissent après la lecture du Drive.')));

    // 3. Import de l'année précédente
    zone.append(ligneReglage('import-precedente', h('table', { class: 'tableau' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Matière'), h('th', {}, 'Cours'), h('th', {}, 'QCM sup'), h('th', {}, 'Annales'))),
      h('tbody', {}, ...MATIERES.map((m) => {
        const val = importDe(r, m.id);
        const caseA = (cle: 'cours' | 'qcm' | 'annales') => {
          const x = h('input', { type: 'checkbox', checked: val[cle], disabled: m.anatomie && cle !== 'annales', 'aria-label': `${m.court} : ${cle}` });
          x.addEventListener('change', () => { void enregistrement(modifierReglagesMatieres((y) => { y.imports[m.id] = { ...importDe(y, m.id), [cle]: x.checked }; })).then((ok) => { if (!ok) x.checked = !x.checked; }); });
          return h('td', {}, x);
        };
        return h('tr', {}, h('td', {}, m.court), caseA('cours'), caseA('qcm'), caseA('annales'));
      })))));

    // 4. Fiches principales, puis fiches rangées : un chapitre = un document, avec ses parties
    zone.append(principales);
    const rangees = lesDeuxVersions(); // les deux versions d'un même cours
    const parId = new Map(c.fichiersSuivis.map((f) => [f.id, f]));
    // Les fiches qui ont un « À vérifier » d'abord ; les autres dans une partie repliée.
    const ligneChapitre = (ch: (typeof rangees)[number]): HTMLElement => {
      const doc = parId.get(ch.document.fichier);
      const n = doc?.identification?.partie.n ?? ch.decoupage ?? doc?.dernierePartie ?? null;
      // Fiche déjà rangée : je peux dire que sa dernière partie est arrivée (le site ne le devine pas).
      const corriger = doc && n !== null && (ch.incomplete !== false || !!ch.decoupage || doc.dernierePartie != null) ? ((): HTMLElement => {
        const { element, box } = caseDernierePartie(doc.dernierePartie != null);
        box.addEventListener('change', () => { box.blur(); void ecrireFichier(doc, { dernierePartie: box.checked ? n : null }, box.checked ? `Noté : la partie ${n} de « ${ch.titre} » est la dernière.` : `Noté : la partie ${n} de « ${ch.titre} » n'est peut-être pas la dernière.`); });
        return h('details', { 'data-corriger-fiche': '' }, h('summary', {}, 'Corriger'), h('div', { class: 'actions' }, element));
      })() : null;
      return h('li', { 'data-chapitre': ch.cle },
        h('strong', {}, `${nomMatiere(ch.matiere)} · Fiche ${ficheDe(ch)} — ${ch.titre}`),
        h('span', { class: 'detail' }, ` ${ch.document.edition} · ${nombreDeFichiers(ch) > 1 ? `${nombreDeFichiers(ch)} fichiers (un par partie, pages comptées dans chacun)` : `${ch.document.pages} pages`}${doc?.lecture ? ` · ${LECTURE[doc.lecture]}` : ''}${ch.incomplete ? ' · incomplète' : ''}`),
        ch.parties.length ? h('div', { class: 'detail', 'data-sommaire': '' }, sommairePages(ch)) : null,
        ch.choix?.remplace ? h('div', { class: 'detail', 'data-remplace-annee': '' }, `Remplace la fiche ${ch.choix.remplace}.`) : null,
        ch.choix?.nouveaux.length && ch.choix.principale !== ANNEE_COURANTE ? h('div', { class: 'detail', 'data-annee-ecartee': '' }, `Fiche ${ANNEE_COURANTE} mise de côté : ta fiche principale est ${ch.choix.principale ?? ch.choix.choisie}.`) : null,
        ...ch.remplaces.map((id) => h('div', { class: 'detail', 'data-remplace': '' }, `Remplacé par une version plus récente : ${parId.get(id)?.nom ?? id}`)),
        ...ch.aVerifier.map((a) => h('div', { class: 'detail alerte-texte' }, `À vérifier : ${a}`)), corriger);
    };
    const dossierAncien = etatAncienne(suivis, c.fichiersSuivis, r).map((t) => h('p', { class: 'detail', 'data-annee-ancienne': '' }, t));
    const aVoir = rangees.filter((ch) => ch.aVerifier.length);
    const sansSouci = rangees.filter((ch) => !ch.aVerifier.length);
    let autres: HTMLElement | null = null;
    if (sansSouci.length) {
      autres = h('details', { class: 'repli', 'data-repli': 'fiches-sans-souci', open: autresOuvertes },
        h('summary', {}, `${aVoir.length ? 'Autres fiches rangées' : 'Fiches rangées sans rien à vérifier'} (${sansSouci.length})`),
        h('ul', { class: 'liste-simple' }, ...sansSouci.map(ligneChapitre)));
      autres.addEventListener('toggle', () => { autresOuvertes = (autres as HTMLDetailsElement).open; });
    }
    zone.append(ligneReglage('fiches-rangees', rangees.length || dossierAncien.length ? h('div', {}, ...dossierAncien,
      aVoir.length ? h('ul', { class: 'liste-simple', 'data-a-verifier': '' }, ...aVoir.map(ligneChapitre)) : h('p', { class: 'vide' }, 'Aucune fiche à vérifier.'),
      autres) : h('span', { class: 'vide' }, 'Aucune fiche rangée pour l\'instant.')));

    // 5. Fichiers en attente : à confirmer, signalés, en attente de Gemini
    const attente = c.fichiersSuivis.filter((f) => f.disparu === null && (f.statut === 'a-confirmer' || f.statut === 'signale' || f.statut === 'attente-gemini' || nouvellePasLue(f)));
    const anciennes = corrections;
    corrections = new Map();
    zone.append(ligneReglage('fichiers-a-confirmer', attente.length ? h('ul', { class: 'liste-simple' }, ...attente.map((f) => {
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
      if (nouvellePasLue(f)) return h('li', { 'data-attente': 'nouvelle-version' }, h('strong', {}, f.nom), h('span', { class: 'detail' }, ` ${f.raison}`),
        h('div', { class: 'detail' }, `En attendant, l'ancienne version et son rangement sont gardés.${illisible ? '' : ' Le site réessaie à chaque vérification du Drive.'}`), illisible ? h('div', { class: 'actions' }, reessayer) : null);
      const id = f.identification;
      const sansReponse = f.statut === 'signale' || (f.statut === 'attente-gemini' && !!id); // première page mal lue : je peux décider moi-même
      const actions: HTMLElement[] = [];
      if ((f.statut === 'a-confirmer' && (id || f.genre === 'fond')) || (sansReponse && id && f.pages)) actions.push(bouton('Confirmer', () => ecrireFichier(f, { statut: 'range', confirme: true, raison: null }, `« ${f.nom} » est rangé.`, true)));
      if (f.statut === 'signale') actions.push(reessayer);
      if (f.genre === 'fiche' && (f.statut === 'a-confirmer' || (sansReponse && f.pages))) {
        const cle = JSON.stringify([f.id, f.md5, f.identification]); // une autre proposition a un nouveau formulaire
        corrections.set(cle, anciennes.get(cle) ?? formulaireCorrection(f, (patch) => ecrireFichier(f, patch, `« ${f.nom} » est corrigé et rangé.`)));
        actions.push(corrections.get(cle)!);
      }
      if (f.statut !== 'attente-gemini' || id) actions.push(bouton('Ignorer ce fichier', () => ecrireFichier(f, { statut: 'autre', confirme: true, raison: 'ignoré par moi' }, `« ${f.nom} » est ignoré (rien n'est supprimé).`)));
      return h('li', { 'data-attente': f.statut },
        h('strong', {}, f.nom),
        h('span', { class: 'detail' }, ` ${f.statut === 'signale' && !id ? 'Signalé' : f.statut === 'attente-gemini' ? 'En attente de Gemini' : 'À confirmer'} : ${f.raison ?? ''}`),
        id ? h('div', { class: 'detail' }, `Proposition : ${nomMatiere(f.matiere)} · fiche ${id.numero}${id.partie.n ? ` · partie ${id.partie.n}${id.partie.total ? ` sur ${id.partie.total}` : ''}` : ''}${id.partie.fin ? ' · FIN' : ''} · ${id.edition} — ${id.titre}`) : null,
        h('div', { class: 'actions' }, ...actions));
    })) : h('span', { class: 'vide' }, 'Aucun fichier en attente.')));

    // 6. Fichiers disparus du Drive suivi
    const disparus = c.fichiersSuivis.filter((f) => f.disparu !== null && f.statut !== 'autre');
    const normal = bouton(`C'est normal : continuer sans ces ${c.disparusEnMasse} fichiers`, async () => { message = phraseVerification(await accepterDisparus()); prudent.redessiner(); }, true);
    normal.disabled = p.phase !== 'repos';
    if (c.disparusEnMasse) zone.append(h('div', { class: 'confirmation', role: 'alertdialog', 'data-disparus-masse': '' },
      h('p', {}, `${c.disparusEnMasse} fichiers ne sont plus dans tes dossiers suivis : dossier déplacé, supprimé, ou partage retiré ? Rien n'a été modifié dans le site, et les nouvelles fiches attendent ta réponse. Si un dossier a été déplacé, suis-le d'abord à son nouvel endroit, puis touche « Actualiser ».`),
      h('p', { class: 'message' }, 'Si c\'est normal : rien ne sera supprimé (cours déjà rangés, flashcards, copies d\'archive). Ces fichiers seront seulement notés « disparus ».'),
      normal));
    zone.append(ligneReglage('fichiers-disparus', disparus.length ? h('ul', { class: 'liste-simple' }, ...disparus.map((f) =>
      h('li', {}, h('strong', {}, f.nom), h('span', { class: 'detail' }, ` disparu le ${date(f.disparu!)} · ${f.archive ? 'copie d\'archive disponible' : 'pas de copie d\'archive'}`)))) : h('span', { class: 'vide' }, 'Aucun.')));

    // 7. Place de l'archive des cours
    zone.append(ligneReglage('place-archive', h('span', { role: 'status' }, place || '—'), bouton('Calculer la place', async () => {
      place = 'Calcul…';
      dessiner();
      try {
        const x = jetonActuel() ? await placeArchive() : null;
        place = x ? `${x.fichiers} fichier${x.fichiers > 1 ? 's' : ''} · ${(x.octets / 1_048_576).toFixed(1)} Mo` : 'Connecte-toi à Google pour calculer.';
      } catch (e) {
        consigner('archive des cours', e);
        place = 'Calcul impossible pour l\'instant (réseau ou Google).';
      }
      prudent.redessiner();
    })));
  };

  dessiner();
  const prudent = redessinPrudent(zone, dessiner); // jamais sous mon doigt ni pendant une saisie (audit du 22/12/2026, n° 13)
  const a1 = surChangementCours(prudent.redessiner);
  const a2 = surChangementFichiers(prudent.redessiner);
  // Mes cartes arrivent parfois après la rubrique : « Fiches principales » dit combien vont dormir.
  const texteFiches = (): string => listeFichesPrincipales(ficheAChanger, () => undefined).textContent ?? '';
  let fichesVues = texteFiches();
  const a3 = surChangementFlashcards(() => { const t = texteFiches(); if (t !== fichesVues) { fichesVues = t; prudent.redessiner(); } });
  return { element: zone, nettoyer: () => { a1(); a2(); a3(); prudent.nettoyer(); } };
}

// « C'est la seule partie (ou la dernière) » : le chapitre n'attend aucune suite, et toutes les pages du fichier comptent.
function caseDernierePartie(cochee: boolean): { element: HTMLElement; box: HTMLInputElement } {
  const box = h('input', { type: 'checkbox', checked: cochee });
  return { box, element: h('label', { class: 'case-derniere' }, box, ' C\'est la seule partie (ou la dernière)') };
}
// Corriger le rangement proposé, ou ranger moi-même un fichier que Gemini n'a pas su lire : numéro, titre, partie, nombre de parties, édition.
function formulaireCorrection(f: FichierSuivi, valider: (patch: Partial<FichierSuivi>) => void): HTMLElement {
  const nom = indicesDuNom(f.nom);
  const id = f.identification ?? { numero: nom.numero, titre: nom.titre, edition: f.annee ? EDITIONS[f.annee] : '', partie: nom.partie, plages: [] };
  const champ = (label: string, v: string, type = 'number', classe = 'champ court') => h('input', { class: classe, type, value: v, 'aria-label': label, placeholder: label });
  const numero = champ('n° de fiche', String(id.numero ?? ''));
  const titre = champ('titre', id.titre ?? '', 'text', 'champ');
  const partie = champ('partie', String(id.partie.n ?? ''));
  const total = champ('sur', String(id.partie.total ?? ''));
  const edition = champ('édition (2026-2027)', id.edition, 'text', 'champ court edition');
  const finSansNumero = id.partie.fin && id.partie.n === null; // « FIN » dans le nom : déjà la dernière
  const derniere = caseDernierePartie(f.dernierePartie != null || finSansNumero);
  const erreur = h('span', { class: 'detail alerte-texte', role: 'alert' });
  return h('details', {}, h('summary', {}, 'Corriger'),
    h('div', { class: 'actions' }, numero, titre, partie, total, edition, derniere.element,
      bouton('Enregistrer la correction', () => {
        const n = Number(numero.value);
        const ed = /^(20\d\d)-(20\d\d)$/.exec(edition.value.trim());
        if (!Number.isInteger(n) || n < 1 || !ed || Number(ed[2]) !== Number(ed[1]) + 1) { erreur.textContent = 'Indique un numéro de fiche et une édition du type 2026-2027.'; return; }
        const pn = partie.value ? Number(partie.value) : null;
        const pt = total.value ? Number(total.value) : null;
        const seule = derniere.box.checked;
        valider({ statut: 'range', confirme: true, raison: null, dernierePartie: seule ? pn ?? 1 : null,
          identification: { numero: n, titre: titre.value.trim() || `Fiche ${n}`, edition: edition.value.trim(), partie: { n: pn, total: pt, fin: id.partie.fin && (!finSansNumero || seule) }, plages: id.plages } });
      }, true), erreur));
}
