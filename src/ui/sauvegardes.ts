// Rubrique « Sauvegardes » : grand état, « Créer une copie », puis une case par action : restaurer, exporter (le fichier part directement dans le geste), importer.
import { libelleGenre, nomCopieAffiche, type InfoCopie } from '../domain/sauvegarde';
import { minuteDuJour } from '../domain/methodeJ';
import { texteHeure } from '../domain/plages';
import { jourRevision } from '../domain/revision';
import { base, sauvegarde } from '../services/donnees';
import { jetonActuel } from '../services/google';
import { bouton } from './bouton';
import { boutonFort, caseBouton, caseListe, confirmation, explication, faits, fenetreOuverte, fenetreReglage, grandEtat, groupe, montrerFenetre, remplacer, rien, surFenetre, tuile } from './briques';
import { h } from './dom';
import { ExportPret } from './exportPret';
import { redessinPrudent } from './redessin';
import { dateLongue, phraseEnvoi, texteApercu } from './indicateur';

const EXPORT_REFAIT = 'Tes données viennent de changer : le fichier se refait avec tes dernières modifications, encore un instant…';
const ICONES = { ok: ['Cloud', '#64b994'], encours: ['CloudUpload', '#8fdcff'], attente: ['Cloud', '#e9c06a'], 'hors-ligne': ['CloudOff', '#e9c06a'], bloquee: ['CloudAlert', '#ff5c6c'] } as const;
// Le panneau du nuage : c'est lui qui pose les questions (première utilisation, conflit, blocage).
const ouvrirNuage = (): void => { const n = document.querySelector<HTMLElement>('[data-nuage]'); if (n && n.getAttribute('aria-expanded') !== 'true') n.click(); };
// L'état du nuage, en un titre et une ligne : les mêmes mots, coupés en deux.
function etat(): { titre: string; sous: string } {
  const { etat: e, libelle } = sauvegarde.indicateur();
  const t = sauvegarde.meta?.derniereSauvegarde;
  if (e === 'ok') return { titre: 'Tout est sauvegardé', sous: !t ? 'Rien n\'est en attente' : `Sur ton Drive, ${jourRevision(t) === jourRevision(Date.now()) ? '' : `le ${new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} `}à ${texteHeure(minuteDuJour(t))}` };
  const court = libelle.replace(' — toucher pour voir', ''), i = court.search(/ : |, /);
  const suite = i < 0 ? '' : court.slice(i).replace(/^( : |, )/, '');
  return { titre: i < 0 ? court : court.slice(0, i), sous: suite ? `${suite[0]!.toUpperCase()}${suite.slice(1)}` : e === 'encours' ? 'Encore un instant' : sauvegarde.blocage?.message ?? 'Touche « Voir » pour savoir ce qui est attendu' };
}

export function blocSauvegardes(): { element: HTMLElement; cases: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'zone-cases bloc-sauvegardes', 'data-bloc': 'sauvegardes' });
  const cases = h('div', { class: 'zone-cases', 'data-bloc': 'sauvegardes-cases' });
  let message = '';
  let nomCopie = ''; // nom tapé, gardé quand la rubrique se redessine (fin d'une sauvegarde)
  let copies: InfoCopie[] | null = null;
  let chargement = false;
  const apercus = new Map<string, string>();
  let detail: string | null = null; // la copie ouverte dans « Restaurer une copie »
  let aRestaurer: string | null = null;
  let importEnAttente: { nom: string; texte: string } | null = null;
  const exportPret = new ExportPret({
    version: async () => {
      if (sauvegarde.phase === 'lecture-seule' || !sauvegarde.meta) return null; // la base n'est pas encore lue
      const m = await base.lireMeta();
      return JSON.stringify([m.revisionLocale, m.versionContenu, m.versionTraits, sauvegarde.phase === 'conflit']); // conflit tranché : autres données, parfois sous le même numéro
    },
    exporter: () => sauvegarde.exporterDonnees(),
    pret: () => {
      if (message === EXPORT_REFAIT && exportPret.fichier) message = 'Le fichier est prêt, avec tes dernières modifications : touche « Exporter mes données ».';
      majLien();
      prudent.redessiner();
    },
  });
  // Lien déjà affiché (rubrique pas redessinée : j'écris dans un champ) : il mène quand même au nouveau fichier.
  const majLien = (): void => {
    const a = cases.querySelector<HTMLAnchorElement>('a[download]');
    if (a && exportPret.fichier) Object.assign(a, { href: exportPret.fichier.url, download: exportPret.fichier.nom });
  };
  const chargerCopies = async (): Promise<void> => {
    if (chargement) return;
    chargement = true;
    dessiner();
    try {
      copies = await sauvegarde.listerCopies();
      message = '';
    } catch {
      message = 'La liste des copies n\'a pas pu être lue (Google ne répond pas ou la session est expirée). Réessaie dans un instant.';
    }
    chargement = false;
    dessiner();
  };
  // Le nombre de copies, sans rien demander si Google n'est pas là : la fenêtre relit la liste de toute façon.
  const compter = (): void => { if (sauvegarde.phase === 'pret' && jetonActuel()) void sauvegarde.listerCopies().then((l) => { copies ??= l; prudent.redessiner(); }, () => undefined); };
  // Le message est là où je regarde : dans la fenêtre ouverte, sinon sous le grand état.
  const dire = (id: string | null): HTMLElement | null => ((message || (id === null && sauvegarde.message)) && fenetreOuverte() === id ? h('p', { class: 'message', role: 'status', 'data-message-sauvegardes': '' }, message || sauvegarde.message) : null);

  const fenetreCopie = (): HTMLElement => {
    const nom = h('input', { class: 'champ grand', type: 'text', placeholder: 'Avant import du semestre', 'aria-label': 'Nom de la copie', maxlength: '80', autocomplete: 'off' });
    nom.value = nomCopie;
    nom.addEventListener('input', () => { nomCopie = nom.value; });
    return fenetreReglage({ id: 'copie-nommee', titre: 'Créer une copie', contenu: [explication('copie-nommee'), nom, dire('copie-nommee'),
      boutonFort('Créer la copie', async () => { const n = nomCopie; nomCopie = ''; montrerFenetre(null); message = 'Copie en cours…'; dessiner(); await sauvegarde.creerCopieNommee(n); message = sauvegarde.message; copies = null; dessiner(); compter(); })] });
  };
  // Le genre de la copie, s'il n'est pas déjà dans son nom.
  const dessous = (c: InfoCopie): string => [c.nom.endsWith(libelleGenre(c.genre)) ? '' : libelleGenre(c.genre), c.corbeille ? 'dans la corbeille du Drive' : ''].filter(Boolean).join(', ');
  // « 2026-12-27 10h11 — quotidienne » : la date en clair, puis le reste du nom.
  const nomEtDate = (c: InfoCopie): { nom: string; suite: string } => {
    const nom = nomCopieAffiche(c.nom), x = /^(\d{4})-(\d\d)-(\d\d) (\d\d)h(\d\d) — (.+)$/.exec(nom);
    if (!x) return { nom, suite: dessous(c) };
    return { nom: `${new Date(Date.UTC(Number(x[1]), Number(x[2]) - 1, Number(x[3]))).toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}, ${x[4]} h ${x[5]}`, suite: x[6]! };
  };
  const detailCopie = (c: InfoCopie): HTMLElement => {
    const ap = apercus.get(c.id);
    return h('div', { class: 'fen-liste', 'data-copie': c.id }, faits([...(nomEtDate(c).suite === libelleGenre(c.genre) ? [] : [['Nom', nomEtDate(c).suite] as [string, string]]), ['Genre', libelleGenre(c.genre)], ...(c.corbeille ? [['Où', 'dans la corbeille du Drive'] as [string, string]] : [])]),
      ap ? h('p', { class: 'message' }, ap) : bouton('Voir le contenu', async () => { const a = await sauvegarde.apercuCopie(c.id); apercus.set(c.id, a ? `Contient : ${texteApercu(a)} (${dateLongue(a.date)}).` : sauvegarde.message || 'Contenu illisible.'); dessiner(); }, 'large'),
      aRestaurer === c.id ? confirmation('Restaurer cette copie est définitif : une copie de sécurité de l\'état actuel est faite d\'abord, puis cette version devient la référence partout (onglet Safari et app installée). Continuer ?',
        'Restaurer cette copie', async () => { aRestaurer = null; montrerFenetre(null); message = 'Restauration en cours…'; dessiner(); await sauvegarde.restaurerCopie(c.id); message = sauvegarde.message; dessiner(); }, () => { aRestaurer = null; dessiner(); })
        : boutonFort('Restaurer', () => { aRestaurer = c.id; dessiner(); }));
  };
  const ouvrir = (id: string | null): void => { detail = id; aRestaurer = null; dessiner(); };
  const fenetreRestaurer = (): HTMLElement => {
    const c = fenetreOuverte() === 'restaurer' ? copies?.find((x) => x.id === detail) : undefined;
    if (c) return fenetreReglage({ id: 'restaurer', titre: nomEtDate(c).nom, retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [dire('restaurer'), detailCopie(c)] });
    return fenetreReglage({ id: 'restaurer', titre: 'Restaurer une copie', contenu: [explication('restaurer'), dire('restaurer'),
      copies?.length ? h('div', { class: 'fen-liste' }, ...copies.map((x) => caseListe({ nom: nomEtDate(x).nom, sous: `${nomEtDate(x).suite}${x.corbeille ? ', à la corbeille du Drive' : ''}`, attrs: { 'data-copie': x.id } }, () => ouvrir(x.id))))
        : rien(chargement ? 'Lecture de tes copies…' : copies ? 'Aucune copie pour l\'instant. La première copie quotidienne se fait après une journée où quelque chose a changé.' : 'Copies pas encore lues.'),
      copies || chargement ? null : bouton('Réessayer', chargerCopies, 'large')] });
  };
  const fenetreImporter = (): HTMLElement => {
    const fichier = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Fichier à importer', hidden: true });
    fichier.addEventListener('change', async () => {
      const f = fichier.files?.[0];
      if (!f) return;
      importEnAttente = { nom: f.name, texte: await f.text() };
      dessiner();
    });
    const imp = importEnAttente;
    return fenetreReglage({ id: 'importer', titre: 'Importer un export', contenu: [explication('importer'), dire('importer'), fichier,
      imp ? confirmation(`Importer « ${imp.nom} » remplace tes données actuelles, comme une restauration : une copie de sécurité de l'état actuel est faite d'abord. Continuer ?`, 'Confirmer l\'import',
        async () => { importEnAttente = null; montrerFenetre(null); message = 'Import en cours…'; dessiner(); await sauvegarde.importerDonnees(imp.texte); message = sauvegarde.message; dessiner(); }, () => { importEnAttente = null; dessiner(); }, 'accent confirmer-import')
        : boutonFort('Choisir un fichier…', () => fichier.click()),
      groupe('Le fichier d\'export', explication('exporter'))] });
  };
  const caseExport = (): HTMLElement => {
    const f = exportPret.fichier, dedans = (sous: string): (Node | null)[] => [tuile('Share', '#b7a6f7'), h('span', { class: 'case-texte' }, h('span', { class: 'case-nom' }, 'Exporter mes données'), h('small', {}, sous))];
    if (!f) return h('div', { class: 'case', 'data-export': 'attente' }, ...dedans(sauvegarde.phase === 'lecture-seule' ? 'indisponible' : exportPret.erreur || 'Préparation du fichier…'));
    const a = h('a', { class: 'case', href: f.url, download: f.nom, 'data-export': 'pret' }, ...dedans('dans Fichiers, sur l\'iPad'));
    a.addEventListener('click', (e) => {
      if (exportPret.toucher()) return; // le téléchargement part directement du toucher
      e.preventDefault();
      message = EXPORT_REFAIT;
      dessiner();
    });
    return a;
  };

  const dessiner = (): void => {
    const ind = sauvegarde.indicateur(), pret = sauvegarde.phase === 'pret', e = etat();
    const attend = !pret || ind.etat === 'bloquee' || (ind.etat === 'attente' && /toucher pour voir/.test(ind.libelle)); // une réponse ou une connexion est attendue : c'est l'action principale
    remplacer(zone, grandEtat({ icone: ICONES[ind.etat][0], couleur: ICONES[ind.etat][1], titre: e.titre, sous: h('span', { class: `etat-sauvegarde etat-${ind.etat}`, role: 'status' }, e.sous), reglage: 'sauvegarde-etat',
      action: attend ? boutonFort('Voir', ouvrirNuage) : boutonFort('Créer une copie', () => montrerFenetre('copie-nommee'), { 'data-ouvre': 'copie-nommee' }) }),
    pret ? null : h('p', { class: 'message' }, 'La sauvegarde n\'est pas encore prête. Touche « Voir » pour savoir ce qui est attendu.'), dire(null),
    sauvegarde.doublons.length ? h('p', { class: 'message alerte' }, `Doublon : ${sauvegarde.doublons.length} autre(s) fichier(s) de sauvegarde portent le même nom. Le site utilise celui de la révision la plus élevée et n'efface rien.`) : null, fenetreCopie());
    const maintenant = pret ? caseBouton({ nom: 'Sauvegarder maintenant', icone: 'RefreshCw', couleur: '#64b994', classe: 'en-dernier', appui: async () => { message = phraseEnvoi(await sauvegarde.envoyerMaintenant()); dessiner(); } }) : null;
    remplacer(cases, attend ? caseBouton({ nom: 'Créer une copie', icone: 'Copy', couleur: '#5fd6c4', ouvre: 'copie-nommee' }) : null,
      caseBouton({ nom: 'Restaurer une copie', sous: copies ? copies.length ? `${copies.length} copie${copies.length > 1 ? 's' : ''}` : 'aucune copie' : chargement ? 'lecture…' : null, icone: 'History', couleur: '#8fdcff', ouvre: 'restaurer' }), fenetreRestaurer(),
      caseExport(), caseBouton({ nom: 'Importer un export', icone: 'Import', couleur: '#e9c06a', ouvre: 'importer' }), fenetreImporter(), maintenant);
  };
  dessiner();
  const prudent = redessinPrudent(zone, dessiner, [cases]);
  void exportPret.verifier();
  const arrets = [sauvegarde.surChangement(() => { void exportPret.verifier(); prudent.redessiner(); }),
    surFenetre((avant) => { if (avant === null) message = ''; aRestaurer = null; detail = null; if (fenetreOuverte() === 'restaurer') void chargerCopies(); else dessiner(); })];
  compter();
  return { element: zone, cases, nettoyer: () => { arrets.forEach((f) => f()); prudent.nettoyer(); exportPret.arreter(); } };
}
