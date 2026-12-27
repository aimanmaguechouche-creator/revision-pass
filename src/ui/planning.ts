// Onglet Planning (étape 12) : ce que j'ai à faire aujourd'hui, dans l'ordre, puis le tableau de suivi (une ligne par CM). Tout s'écrit par services/tableau.ts.
import { ficheDe, rangDe, type Chapitre } from '../domain/chapitres';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import { idDe, texteFraicheur, type Fraicheur } from '../domain/faireJ';
import { dernierFait, estRenfort, idJ, idRenfort, passes, RESSENTIS, type Case, type Difficulte, type Entree, type Ligne, type Longueur, type Rang, type Reponses, type Ressenti } from '../domain/methodeJ';
import type { Place } from '../domain/placement';
import { texteHeure } from '../domain/plages';
import { borneMax, nbPages, pagesDe, textePages, type Etendue } from '../domain/pagesLigne';
import { dateLisible, isoDe, jourDe } from '../domain/revision';
import { ancreCours } from '../domain/routes';
import { datesDesJ, nomEntree, REPORTE, texteContenu, texteDuree, texteRetard } from '../domain/tableau';
import { base } from '../services/donnees';
import { chapitres, surChangementCours } from '../services/cours';
import { agenda, cartesDe as cartesDuChapitre, etatFlashcards, generationDe, modifierJournee, revision, surChangementFlashcards, tableau } from '../services/flashcards';
import type { ListeJour } from '../services/tableau';
import { consigner } from '../services/journal';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, messageAnnulable, messageDiscret } from './enregistre';
import { champHeure } from './heure';
import { icone } from './icones';
import { suivreEnvoi, vueAgenda } from './agenda';
import { boutonOccupe, dansLOrdre, heures, vueAutrePlace, vueMatin, vueOccupe, vueRetard, vuesOccupees, vueSuite } from './journee';
import { redessinPrudent } from './redessin';
import { boutonRepos, vueChoixRepos, vueRepos } from './repos';
import { lancerSeance } from './seance';
import { cocherFiche } from './versionCours';
import { fenetreEtat } from './fenetreEtat';
import { boutonReglages } from './boutonReglages';
import { pucesMatieres, segments } from './segments';
import { rondMini } from './rond';
import { couleurDe, iconeDeMatiere } from './tuile';

interface Formulaire {
  id: string; iso: string; m: IdMatiere | ''; cle: string; titre: string; // cle : `matière:numéro`, ou « autre » (texte libre)
  morceau: number | null; fin: number | null; // rangs dans la suite des pages ; null : ce que le site propose
  dif: Difficulte; long: Longueur; reponses: Partial<Record<Rang, Ressenti | 'non'>>; memeCm: boolean;
  finCours: number | null; // heure de fin du CM, facultative : son J0 n'est jamais placé avant
}
const scoreCourt = (score: number | null): HTMLElement | null => (score === null ? null : h('span', { class: 'score', 'data-score': String(score) }, `score ${score}`));
// La couleur et, toujours, le nombre de jours écrit.
export const pastille = (f: Fraicheur | null): HTMLElement => h('span', { class: `fraicheur ${f?.couleur ?? 'jamais'}`, 'data-couleur': f?.couleur ?? '', 'data-jours-depuis': f ? String(f.n) : '' }, texteFraicheur(f));
// Gardés tant que l'app est ouverte : regarder le cours pendant que je remplis le formulaire ne perd rien.
let form: Formulaire | null = null;
let ouverte: string | null = null; // ligne dont le détail est ouvert
let aNoter: string | null = null; // J dont je suis en train de donner le ressenti : `<ligne> <rang>`
let aSupprimer: string | null = null;
let saisie: Map<string, Ressenti | 'fait' | 'non'> | null = null; // saisie du soir ouverte : ce que j'ai coché, par identifiant de J, pas encore enregistré
let filtre: IdMatiere | '' = '';
const corrections = new Map<string, { morceau: number; fin: number }>(); // pages choisies pour une ligne, pas encore enregistrées
const neuf = (iso: string, m: IdMatiere | '' = ''): Formulaire => ({ id: crypto.randomUUID(), iso, m, cle: '', titre: '', morceau: null, fin: null, dif: 'moyen', long: 'moyenne', reponses: {}, memeCm: false, finCours: null });

const court = (jour: number): string => dateLisible(jour, { weekday: 'short', day: 'numeric', month: 'short' });
const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;
const DIFFICULTES: [Difficulte, string][] = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']];
const LONGUEURS: [Longueur, string][] = [['courte', '1 h'], ['moyenne', '2 h'], ['longue', 'Plus de 2 h']]; // noms enregistrés gardés
const nomChap = (c: Chapitre): string => `${ficheDe(c)}. ${c.titre}${c.jumeau ? ` (${c.document.edition})` : ''}`;
const titreDe = (l: Ligne): string => tableau.chapitreDe(l)?.titre ?? l.titre;
const trouver = (cle: string): Chapitre | undefined => chapitres().find((c) => c.cle === cle);
const lienCours = (l: Ligne): string | null => {
  const c = tableau.chapitreDe(l);
  if (!c) return null;
  const v = tableau.pages(l);
  const p = v.etat === 'ok' ? v.pages[0] : undefined;
  return ancreCours({ vue: p ? 'lecteur' : 'chapitre', matiere: c.matiere, chapitre: c.numero, fichier: p?.fichier ?? null, page: p?.de ?? 1 });
};

function choix<T extends string>(nom: string, valeur: T, options: readonly (readonly [T, string])[], f: (v: T) => void, attrs: Record<string, string> = {}): HTMLSelectElement {
  const s = h('select', { class: 'champ petit', 'aria-label': nom, ...attrs }, ...options.map(([v, t]) => h('option', { value: v, selected: v === valeur }, t)));
  s.addEventListener('change', () => { s.blur(); f(s.value as T); }); // lâché avant de redessiner, sinon le dessin attend (ui/redessin.ts)
  return s;
}
const champ = (nom: string, x: Node, ...suite: (Node | string | null)[]): HTMLElement => h('div', { class: 'champ-ligne' }, h('span', { class: 'champ-nom' }, nom), h('span', { class: 'champ-valeur' }, x, ...suite));

// « Ma journée » ou « Mes cours » : le choix tient tant que l'app est ouverte.
let vuePlanning: 'journee' | 'cours' = 'journee';
// Une fenêtre dessinée par l'état de l'écran se ferme par le bouton « Annuler » ou « Fermer » de son contenu : un seul chemin pour fermer.
const fermerPar = (contenu: HTMLElement): (() => void) => () => { [...contenu.querySelectorAll('button')].find((b) => /^(Annuler|Fermer)$/.test(b.textContent?.trim() ?? ''))?.click(); };
const enFenetre = (contenu: HTMLElement | null, titre: string, id: string): HTMLElement | null => (contenu ? fenetreEtat(titre, id, [contenu], fermerPar(contenu)) : null);

export function ecranPlanning(): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran', 'data-ecran': 'planning' });
  const dessiner = (): void => {
    const defilement = ecran.parentElement?.scrollTop;
    const defilementFenetre = ecran.querySelector('.fenetre-corps')?.scrollTop ?? 0;
    const pret = etatFlashcards().charge && tableau.charge;
    const lecture = base.lectureSeule !== null;
    ecran.replaceChildren(h('header', { class: 'entete entete-planning' }, h('h1', {}, 'Planning'),
      segments([{ valeur: 'journee', texte: 'Ma journée', attrs: { 'data-vue-planning': 'journee' } }, { valeur: 'cours', texte: 'Mes cours', attrs: { 'data-vue-planning': 'cours' } }], vuePlanning, (v) => { vuePlanning = v as 'journee' | 'cours'; redessine(); }, 'Vue du Planning'),
      h('div', { class: 'entete-droite' },
        ajouterCours(pret && !lecture),
        boutonReglages('#/reglages/planning', 'Réglages de l\'onglet Planning', 46))));
    if (!pret) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    ecran.append(...vueAgenda(redessine));
    if (!tableau.toutes().length) {
      if (!form) ecran.append(h('p', { class: 'vide', 'data-tableau-vide': '' }, 'Aucun cours suivi pour l\'instant. Après un CM, touche « + Ajouter un cours » : le site calcule ses J et prépare ses flashcards.'));
      const a = vueAnatomie();
      ecran.append(...(a.length && revision.enVacances() ? [h('div', { 'data-facultatif': '0' }, h('h3', { class: 'sous-groupe' }, 'Si tu veux avancer'), ...a)] : a));
    } else if (vuePlanning === 'cours') ecran.append(...vueAVerifier(), ...vueSansRessenti(), vueTableau());
    else ecran.append(...vueAVerifier(), ...vueSansRessenti(), h('div', { class: 'planning-colonnes' }, h('div', { class: 'planning-gauche' }, vueJour(), vueSuite((x) => titreDe(x.ligne), redessine)), h('aside', { class: 'planning-droite', 'data-actions-jour': '' }, boutonsDuJour())));
    // Une seule petite fenêtre à la fois : en ouvrir une ferme l'autre avant que son bouton agisse.
    ecran.append(...[ouverte !== null && vuePlanning === 'cours' && tableau.ligne(ouverte) ? fenetreEtat(titreDe(tableau.ligne(ouverte)!), 'detail-cours', [detail(tableau.ligne(ouverte)!)], () => { ouverte = null; aSupprimer = null; redessine(); }) : null, form ? fenetreEtat('Ajouter un cours', 'ajouter-cours', [vueFormulaire(form)], () => { form = null; redessine(); }) : null, ...fenetresDuJour()].filter((x): x is HTMLElement => x !== null).slice(0, 1));
    if (defilement !== undefined && ecran.parentElement) ecran.parentElement.scrollTop = defilement;
    const corpsFenetre = ecran.querySelector('.fenetre-corps');
    if (corpsFenetre && defilementFenetre) corpsFenetre.scrollTop = defilementFenetre;
  };
  const redessine = (): void => dessiner();
  const ajouterCours = (actif: boolean): HTMLElement => {
    const b = bouton('Ajouter un cours', () => { form ??= neuf(isoDe(tableau.aujourdhui())); redessine(); }, 'accent ajouter-grand', { 'data-ajouter-cours': '', disabled: !actif });
    b.prepend(icone('Plus', 20));
    return b;
  };
  ecran.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.closest('[data-ajouter-cours], [data-occupe], [data-repos], [data-ouvrir-saisie]')) return;
    ecran.querySelectorAll<HTMLElement>('.fenetre-etat-racine .fenetre-corps > *').forEach((c) => fermerPar(c)());
  }, true);
  // Une action : rien si elle est refusée ou ignorée (double appui) ; ce qui échoue est dit en haut de l'écran.
  async function agir(f: () => Promise<unknown>): Promise<boolean> {
    try {
      const r = await f();
      redessine();
      return r !== null && r !== false;
    } catch (e) {
      consigner('planning', e);
      redessine();
      const texte = e instanceof Error ? e.message : 'Enregistrement impossible.';
      ecran.querySelector('.entete')?.after(h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-planning': '' }, `Pas enregistré : ${texte}`));
      ecran.querySelector('[data-erreur-planning]')?.scrollIntoView({ block: 'nearest' });
      return false;
    }
  }

  // ---- pages : « − » et « + » sur la dernière page --------------------------------------------------------------------------------------------
  // `sauf` : la ligne corrigée. Renvoie aussi l'étendue choisie, bornée par les pages des autres cours.
  function pages(c: Chapitre, x: { morceau: number | null; fin: number | null }, defaut: Etendue | null, poser: (v: { morceau: number; fin: number }) => void, sauf?: string): { element: HTMLElement; plage: Etendue | null; vues: ReturnType<typeof pagesDe> } {
    const { suite, situation: { libres, pris: tous, vues } } = tableau.proposer(c, sauf);
    // Les pages proposées à une ligne « à vérifier » restent à elle ici ; pour cette ligne-ci, seules celles des autres comptent (`sauf`).
    const pris = tous;
    const morceaux = [...(defaut && !libres.some((m) => m.de === defaut[0]) && !Array.from({ length: defaut[1] - defaut[0] + 1 }, (_, i) => defaut[0] + i).some((k) => pris.has(k)) ? [{ de: defaut[0], a: defaut[1] }] : []), ...libres];
    const m = morceaux.find((y) => y.de === (x.morceau ?? defaut?.[0])) ?? morceaux[0];
    if (!m) return { element: h('span', { class: 'detail', 'data-sans-page': '' }, vues.size ? 'Toutes les pages de cette fiche ont déjà un cours.' : 'Cette fiche n\'a pas de page à suivre.'), plage: null, vues: [] };
    const max = borneMax(suite, pris, m.de);
    const fin = Math.min(max, Math.max(m.de, x.morceau === m.de && x.fin !== null ? x.fin : defaut && defaut[0] === m.de ? defaut[1] : m.a));
    const plage: Etendue = [m.de, fin];
    const p = pagesDe(suite, ...plage);
    const pas = (n: number): void => { poser({ morceau: m.de, fin: fin + n }); redessine(); };
    return {
      plage, vues: p,
      element: h('span', { class: 'pages-choix' },
        morceaux.length > 1 ? choix('Où commence ce cours', String(m.de), morceaux.map((y) => [String(y.de), `Depuis : ${textePages(pagesDe(suite, y.de, y.de))}${new Set(suite.map((s) => s.fichier)).size > 1 ? ` (partie ${c.parties[suite[y.de]!.morceau]?.n ?? 1})` : ''}`] as const), (v) => { const y = morceaux.find((z) => String(z.de) === v)!; poser({ morceau: y.de, fin: y.a }); redessine(); }, { 'data-morceau': '' }) : null,
        bouton('−', () => pas(-1), 'petit pas', { 'aria-label': 'Une page de moins', disabled: fin <= m.de }),
        h('strong', { 'data-pages': '' }, textePages(p)), h('span', { class: 'detail' }, pluriel(nbPages(p), 'page')),
        bouton('+', () => pas(1), 'petit pas', { 'aria-label': 'Une page de plus', disabled: fin >= max })),
    };
  }

  // ---- ajouter un cours -------------------------------------------------------------------------------------------------------------------------
  function vueFormulaire(f: Formulaire): HTMLElement {
    const auj = tableau.aujourdhui();
    const j0 = jourDe(f.iso);
    const c = f.cle && f.cle !== 'autre' ? trouver(f.cle) : undefined;
    const date = h('input', { class: 'champ petit', type: 'date', value: f.iso, max: isoDe(auj), 'aria-label': 'Date du cours' });
    date.addEventListener('change', () => { f.iso = date.value; f.memeCm = false; date.blur(); redessine(); });
    const liste = f.m ? chapitres().filter((x) => x.matiere === f.m).sort((a, b) => rangDe(a) - rangDe(b)) : [];
    const p = c && !aCocher(c) ? pages(c, f, null, (v) => Object.assign(f, v)) : null;
    const j0Fait = !!c && !!p && j0 !== null && tableau.dejaRevise(c, p.plage, j0);
    const passesJ = j0 === null ? [] : passes({ j0 }, auj, vacancesJ());
    const reponse = (r: Rang): Ressenti | 'non' => f.reponses[r] ?? (r === 0 && j0Fait ? 67 : 'non');
    const titre = h('input', { class: 'champ petit', type: 'text', value: f.titre, placeholder: 'Titre du cours', 'aria-label': 'Titre du cours', maxlength: '120', autocomplete: 'off' });
    titre.addEventListener('input', () => { f.titre = titre.value; });
    const deja = f.m && j0 !== null && f.cle ? tableau.memeJour(f.m, c ?? null, f.titre, j0) : [];
    const valider = async (suivant: boolean): Promise<void> => {
      if (!f.m) throw new Error('choisis la matière.');
      if (!f.cle) throw new Error('choisis le chapitre.');
      if (j0 === null) throw new Error('choisis la date du cours.');
      if (c && aCocher(c)) throw new Error('coche d\'abord la fiche à suivre.');
      if (tableau.memeJour(f.m, c ?? null, f.titre, j0).length && !f.memeCm) { redessine(); ecran.querySelector('[data-meme-cm]')?.scrollIntoView({ block: 'nearest' }); return; }
      const reponses = Object.fromEntries(passesJ.map((r) => [r, reponse(r) === 'non' ? null : reponse(r)])) as Reponses;
      const ok = await agir(async () => {
        const l = await tableau.ajouter({ id: f.id, m: f.m as IdMatiere, chapitre: c ?? null, titre: f.cle === 'autre' ? f.titre : '', j0, plage: p?.plage ?? null, ...(p ? { pagesVues: p.vues } : {}), dif: f.dif, long: f.long, ...(j0 === auj ? { fin: f.finCours } : {}), reponses });
        if (l && form === f) form = suivant ? neuf(f.iso, f.m) : null;
        return l;
      });
      if (ok) messageDiscret(suivant ? 'Cours ajouté. Choisis maintenant le 2ᵉ chapitre.' : 'Cours ajouté');
    };
    return h('section', { class: 'encadre formulaire', 'data-formulaire': '', 'aria-label': 'Ajouter un cours' }, h('h2', { class: 'groupe' }, 'Ajouter un cours'),
      champ('Date du cours', date, j0 !== null ? h('span', { class: 'detail' }, dateLisible(j0)) : null),
      champ('Matière', choix<string>('Matière', f.m, [['', 'Choisir…'], ...MATIERES.map((m) => [m.id, m.court] as const)], (v) => { Object.assign(f, { m: v, cle: '', morceau: null, fin: null, memeCm: false }); redessine(); })),
      f.m ? champ('Chapitre', choix<string>('Chapitre', f.cle, [['', 'Choisir…'], ...liste.map((x) => [x.cle, nomChap(x)] as const), ['autre', 'La fiche n\'est pas encore là : écrire le titre']], (v) => { Object.assign(f, { cle: v, morceau: null, fin: null, memeCm: false }); redessine(); }), f.cle === 'autre' ? titre : null) : null,
      f.cle === 'autre' ? h('p', { class: 'detail' }, 'Les J comptent normalement. Le site proposera les pages quand la fiche arrivera.') : null,
      c && aCocher(c) ? questionFiche(c) : null,
      p ? champ('Pages vues', p.element) : null,
      c ? h('p', { class: 'detail', 'data-cartes-prevues': '' }, texteCartes(c, p?.vues ?? [])) : null,
      j0 === auj ? champ('Fin du cours', champHeure('Fin du cours (facultatif)', f.finCours, (m) => { f.finCours = m; }), h('span', { class: 'detail' }, 'facultatif, pour un cours de l\'après-midi : son J0 ne sera pas placé avant')) : null,
      champ('Difficulté', choix('Difficulté', f.dif, DIFFICULTES, (v) => { f.dif = v; }), h('span', { class: 'champ-nom' }, 'Durée du CM'), choix('Durée du CM', f.long, LONGUEURS, (v) => { f.long = v; })),
      passesJ.length && f.cle ? h('div', { 'data-j-passes': '' }, h('p', {}, 'Ce cours est passé : dis ce que tu as déjà fait.'), j0Fait ? h('p', { class: 'detail' }, 'Tu as déjà révisé des cartes de ces pages : le J0 est proposé « fait ».') : null,
        ...passesJ.map((r) => champ(`J${r}, ${court(revisionDate(j0!, r))}`, choix<string>(`J${r}`, String(reponse(r)), [['non', 'Pas fait'], ...RESSENTIS.map((x) => [String(x.valeur), `Fait : ${x.nom.toLowerCase()}`] as const)], (v) => { f.reponses[r] = v === 'non' ? 'non' : Number(v) as Ressenti; redessine(); }))),
        reponse(0) === 'non' && passesJ.some((r) => r > 0 && reponse(r) !== 'non') ? h('p', { class: 'message alerte-texte' }, 'Le J0 n\'est pas fait : les autres J ne comptent pas encore.') : null) : null,
      deja.length && !f.memeCm ? h('div', { class: 'confirmation', role: 'alertdialog', 'data-meme-cm': '' }, h('p', {}, `« ${c?.titre ?? f.titre} » a déjà un cours ce jour-là${tableau.pages(deja[0]!).pages.length ? ` (${textePages(tableau.pages(deja[0]!).pages)})` : ''}. C'est le même CM, ou un autre ?`),
        h('div', { class: 'actions' }, bouton('Même CM', () => memeCm(f, deja.at(-1)!, c, p?.plage ?? null)), bouton('Nouveau CM', () => { f.memeCm = true; redessine(); }))) : null,
      h('div', { class: 'actions' }, bouton('Ajouter', () => valider(false), 'accent', { 'data-valider-cours': '' }), bouton('Ajouter, puis un 2ᵉ chapitre', () => valider(true), '', { 'data-deuxieme-chapitre': '' }), bouton('Annuler', () => { form = null; redessine(); })));
  }
  // Deux heures d'affilée du même cours ne font qu'une ligne : elle prend les pages en plus, rien d'autre ne change.
  async function memeCm(f: Formulaire, l: Ligne, c: Chapitre | undefined, plage: Etendue | null): Promise<void> {
    const avant = tableau.pages(l).plage;
    const suite = c && tableau.proposer(c, l.id).suite;
    const colle = avant && plage && avant[1] + 1 === plage[0];
    const fin = f.finCours !== null && l.j0 === tableau.aujourdhui() ? { fin: f.finCours } : {}; // l'heure tapée ici vaut pour tout le CM : son J0 ne passe jamais avant
    const ok = await agir(async () => { const r = colle || 'fin' in fin ? await tableau.corriger(l.id, { ...(colle ? { plage: [avant[0], plage[1]] as Etendue, pagesVues: pagesDe(suite!, avant[0], plage[1]) } : {}), ...fin }) : l; if (r && form === f) form = null; return r; });
    if (ok) messageDiscret(colle ? `Même CM : ses pages vont maintenant jusqu'à la ${plage[1] - avant[0] + 1}ᵉ` : 'fin' in fin ? 'Même CM : heure de fin enregistrée' : 'Même CM : rien n\'a été ajouté');
  }
  const aCocher = (c: Chapitre): boolean => !!c.choix && !c.choix.principale;
  const questionFiche = (c: Chapitre): HTMLElement => h('div', { 'data-quelle-fiche': '' }, h('p', {}, 'Quelle fiche suit ton prof ? Ta réponse coche la fiche principale, avant toute génération.'),
    h('div', { class: 'actions' }, ...c.choix!.versions.map((v) => bouton(v.version, async () => { if (await cocherFiche(c, v.version)) { if (form) { const n = chapitres().find((x) => x.matiere === c.matiere && x.numero === v.numero) ?? c; Object.assign(form, { cle: n.cle, morceau: null, fin: null }); } redessine(); } }, '', { 'data-choisir-fiche': v.version }))));
  function texteCartes(c: Chapitre, vues: ReturnType<typeof pagesDe>): string {
    if (!vues.length) return '';
    const n = cartesDuChapitre(c.matiere, c.numero).filter((x) => x.etat === 'active' && vues.some((p) => p.fichier === x.source.fichier && p.md5 === x.source.md5 && x.source.page >= p.de && x.source.page <= p.a)).length;
    return n ? `${pluriel(n, 'flashcard')} déjà là pour ces pages.` : 'Ses flashcards seront préparées pour ces pages seulement.';
  }
  const vacancesJ = (): ReturnType<typeof tableau.lesVacances> => tableau.lesVacances();
  const revisionDate = (j0: number, r: Rang): number => tableau.dateDuJ(j0, r);

  // ---- à vérifier -----------------------------------------------------------------------------------------------------------------------------------
  function vueAVerifier(): HTMLElement[] {
    const l = tableau.aVerifier();
    if (!l.length) return [];
    return [h('section', { class: 'encadre', 'data-a-verifier': String(l.length) }, h('h2', { class: 'groupe' }, 'Pages à vérifier'), ...l.map(({ ligne, chapitre: c, proposition, raison }) => {
      const p = aCocher(c) ? null : pages(c, corrections.get(ligne.id) ?? { morceau: null, fin: null }, proposition, (v) => corrections.set(ligne.id, v), ligne.id);
      return h('div', { class: 'ligne-verifier', 'data-verifier': ligne.id },
        h('p', {}, h('strong', {}, titreDe(ligne)), ` (cours du ${court(ligne.j0)}) : `, raison === 'changee' ? `la fiche a changé et le site n'est pas sûr des pages. Avant : ${textePages(ligne.pages)}.` : 'sa fiche est là. Quelles pages as-tu vues ?'),
        p ? h('div', { class: 'actions' }, p.element, p.plage ? bouton('Confirmer ces pages', async () => { if (await agir(() => tableau.corriger(ligne.id, { chapitre: c, plage: p.plage, pagesVues: p.vues }))) { corrections.delete(ligne.id); redessine(); messageDiscret('Pages enregistrées'); } }, 'accent petit', { 'data-confirmer-pages': '' }) : null) : questionFiche(c));
    }))];
  }

  // ---- commencer, reprendre -----------------------------------------------------------------------------------------------------------------------------
  // Le J ou le renfort de cette ligne à faire aujourd'hui.
  function aFaire(l: Ligne): string | null {
    const { seance, renfort } = tableau.vue(l).etat;
    return seance ? idJ(l.id, seance.r) : renfort && renfort.date <= tableau.aujourdhui() ? idRenfort(l.id, renfort.r) : null;
  }
  const boutonJ = (j: string, nom: string): HTMLElement => {
    const s = revision.seanceJ(j);
    return bouton(s ? 'Reprendre' : 'Commencer', () => lancerSeance({ g: 'j', j }), 'accent petit', { [s ? 'data-reprendre-j' : 'data-commencer-j']: j, 'aria-label': `${s ? 'Reprendre' : 'Commencer'} : ${nom}`, disabled: base.lectureSeule !== null });
  };
  // App fermée entre la dernière carte et le ressenti : le J est fait, il ne manque que ma réponse.
  function vueSansRessenti(): HTMLElement[] {
    return tableau.sansRessenti().map(({ ligne: l, jour }) => h('div', { class: 'encadre ressenti', role: 'group', 'aria-label': 'Ressenti', 'data-sans-ressenti': jour.id }, h('span', {}, `J${jour.r} de « ${titreDe(l)} » est fait. Comment tu maîtrises ce cours ?`),
      ...RESSENTIS.map((x) => bouton(x.nom, async () => { await agir(() => tableau.corrigerRessenti(l.id, jour.r, x.valeur)); }, 'petit', { 'data-ressenti-manquant': String(x.valeur), disabled: base.lectureSeule !== null }))));
  }

  // ---- saisie du soir : les J faits hors du site, tous d'un coup ------------------------------------------------------------------------------------------
  function vueSaisie(x: ReturnType<typeof tableau.liste>): HTMLElement {
    const coches = saisie!;
    const lignes = [...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif];
    const auj = tableau.aujourdhui();
    const faits = tableau.toutes().flatMap((l) => { const j = dernierFait(tableau.joursDe(l.id)); return j && j.d === auj ? [{ l, j }] : []; });
    const rang = (id: string, texte: string, detail: string, choixPossibles: { valeur: Ressenti | 'fait' | 'non'; nom: string }[], defaut: Ressenti | 'non' | null): HTMLElement => h('li', { class: 'entree-j', 'data-saisie': id }, h('div', { class: 'entree-texte' }, h('span', { class: 'paquet-titre' }, texte), h('span', { class: 'detail' }, detail)),
      h('div', { class: 'ressenti', role: 'group', 'aria-label': texte }, ...choixPossibles.map((y) => { const actif = (coches.get(id) ?? defaut) === y.valeur; return bouton(y.nom, () => { coches.set(id, y.valeur); redessine(); }, `petit${actif ? ' choisi' : ''}`, { 'aria-pressed': String(actif), 'data-valeur': String(y.valeur) }); })));
    const nombre = [...lignes.map((e) => idDe(e.ligne.id, e.r, e.renfort)), ...faits.map((y) => y.j.id)].filter((id) => coches.has(id) && coches.get(id) !== 'non').length;
    return h('section', { class: 'encadre', 'data-saisie-soir': '' }, h('h3', { class: 'sous-groupe' }, 'Saisie du soir'), h('p', { class: 'detail' }, 'Pour les J faits hors du site, sur papier par exemple. Tes flashcards ne changent pas, et aucun temps n\'est mesuré.'),
      h('ul', { class: 'liste-j' }, ...lignes.map((e) => rang(idDe(e.ligne.id, e.r, e.renfort), titreDe(e.ligne), nomEntree(e), e.renfort ? [{ valeur: 'non', nom: 'Pas fait' }, { valeur: 'fait', nom: 'Fait' }] : [{ valeur: 'non', nom: 'Pas fait' }, ...RESSENTIS], 'non')),
        ...faits.map(({ l, j }) => rang(j.id, titreDe(l), `J${j.r}, déjà fait : tu peux corriger ton ressenti`, RESSENTIS, j.s ?? null))),
      lignes.length + faits.length ? null : h('p', { class: 'vide' }, 'Aucun J à noter aujourd\'hui.'),
      h('div', { class: 'actions' }, bouton(nombre ? `Enregistrer (${nombre})` : 'Enregistrer', async () => {
        let n = 0;
        const ok = await agir(async () => {
          const notes = lignes.flatMap((e) => { const v = coches.get(idDe(e.ligne.id, e.r, e.renfort)); return v === undefined || v === 'non' ? [] : [{ id: e.ligne.id, r: e.r, renfort: e.renfort, s: v === 'fait' ? null : v }]; });
          const r = await tableau.saisir(notes);
          if (r === null) return null;
          n = r;
          for (const { l, j } of faits) { const v = coches.get(j.id); if (typeof v === 'number' && v !== j.s && await tableau.corrigerRessenti(l.id, j.r, v)) n++; }
          saisie = null;
          return true;
        });
        if (ok && n) messageDiscret(`${n} J enregistré${n > 1 ? 's' : ''}`);
      }, 'accent', { 'data-enregistrer-saisie': '', disabled: !nombre || base.lectureSeule !== null }), bouton('Fermer', () => { saisie = null; redessine(); })));
  }

  // ---- les 15 min d'anatomie : ce n'est pas un J, elles ne cochent rien ----------------------------------------------------------------------------------
  function vueAnatomie(x = tableau.anatomie(), place?: Place): HTMLElement[] {
    if (!x) return [];
    const nom = `${texteDuree(x.min)} d'anatomie`, reprendre = x.etat === 'encours';
    return [h(place ? 'li' : 'div', { class: 'entree-j', 'data-anatomie': x.etat },
      h('div', { class: 'entree-texte' }, place ? h('strong', { class: 'heures' }, heures(place)) : null, h('span', { class: 'paquet-titre' }, nom),
        x.etat === 'fait' ? h('span', { class: 'entree-quoi' }, h('span', { class: 'puce fait' }, 'fait'))
          : h('span', { class: 'detail', 'data-anatomie-cartes': String(x.cartes.length) }, `${pluriel(x.cartes.length, 'carte')} ${reprendre ? (x.cartes.length > 1 ? 'restantes' : 'restante') : 'à revoir'}, au chronomètre`)),
      x.etat === 'fait' ? null : h('div', { class: 'entree-actions' }, bouton(reprendre ? 'Reprendre' : 'Commencer', () => lancerSeance({ g: 'anatomie' }), 'accent petit', { [reprendre ? 'data-reprendre-anatomie' : 'data-commencer-anatomie']: '', 'aria-label': `${reprendre ? 'Reprendre' : 'Commencer'} : ${nom}`, disabled: base.lectureSeule !== null })))];
  }

  // ---- aujourd'hui -----------------------------------------------------------------------------------------------------------------------------------
  function vueJour(): HTMLElement {
    const auj = tableau.aujourdhui();
    const x = tableau.liste();
    const libre = x.vacances || x.repos; // rien n'est obligatoire
    const total = x.aujourdhui.reduce((s, e) => s + e.duree, 0);
    const faits = tableau.toutes().flatMap((l) => tableau.joursDe(l.id).filter((j) => j.etat === 'fait' && j.d === auj).map((j) => ({ l, j })));
    const finDes = tableau.dernierTourLe(auj);
    const j0Sans = x.sansPlace.filter((e) => e.r === 0 && !e.renfort), autresSans = x.sansPlace.filter((e) => !j0Sans.includes(e));
    // Toute la journée dans l'ordre des heures : J, cartes, anatomie, J éclair, place gardée, et mes blocs « Occupé » et mes événements Google.
    const anatomie = x.places.find((p) => p.genre === 'anatomie');
    const journee = dansLOrdre([
      ...x.aujourdhui.map((e) => ({ debut: e.place.debut, element: vueEntree(e, x, e.place) })),
      ...x.places.filter((p) => p.genre !== 'j').map((p) => ({ debut: p.debut, element: (p.genre === 'anatomie' && vueAnatomie(x.anatomie, p)[0]) || vueAutrePlace(p) })),
      ...vuesOccupees(auj, redessine),
    ]);
    // Plus rien dans le plan, ni rien qui attende une place : le site le dit, il n'ajoute rien pour remplir mes plages.
    const finie = (faits.length > 0 || revision.eclair().etat === 'fait') && !x.places.length && !x.sansPlace.length && !x.notables.length && !x.retires.cartes && !x.retires.anatomie && !x.retires.eclair;
    const listes = new Set([...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif].map((e) => idDe(e.ligne.id, e.r, e.renfort)));
    const autres = revision.seancesJ().filter(({ seance: s }) => !listes.has(s.j!) && tableau.ligne(s.l!)); // commencé avant 4 h, le J suivant vient d'arriver
    return h('section', { 'data-aujourdhui': String(x.aujourdhui.length) },
      h('div', { class: 'entete-tableau' }, h('h2', { class: 'groupe' }, `Aujourd'hui, ${dateLisible(auj)}`)),
      ...autres.map(({ seance: s }) => { const nom = `${estRenfort({ id: s.j!, ligne: s.l!, r: 0 }) ? 'Renfort du ' : ''}J${s.j!.split(':').at(-1)!.replace('R', '')}`; return h('div', { class: 'paquet-jour', 'data-j-de-la-veille': s.j! }, h('span', { class: 'detail' }, `${nom} de « ${titreDe(tableau.ligne(s.l!)!)} », commencé hier soir`), boutonJ(s.j!, nom)); }),
      finDes ? h('p', { class: 'detail', 'data-dernier-tour': '' }, 'Depuis le 19 avril, plus aucun J : c\'est la période du dernier tour. Seul le J0 d\'un cours d\'avant cette date reste à faire.') : null,
      x.vacances ? h('p', { class: 'detail', 'data-vacances': '' }, 'C\'est les vacances : rien n\'est obligatoire. Ce que tu fais quand même compte.') : null,
      ...vueRepos(redessine),
      libre ? null : vueMatin(auj, redessine),
      ...(x.repos ? [] : vueRetard(x.sansPlace.length)),
      !libre && (x.aujourdhui.length || x.sansPlace.length) ? h('p', { class: 'detail', 'data-resume-jour': '' }, `${texteDuree(total)} de J${x.aujourdhui.some((e) => e.reel) ? ' (ton temps réel quand il est connu)' : ' (durées de départ)'}${resume(x)}.`) : null,
      j0Sans.length ? h('div', { 'data-j0-sans-place': String(j0Sans.length) }, h('h3', { class: 'sous-groupe' }, 'Pas de place aujourd\'hui'), h('ol', { class: 'liste-j' }, ...j0Sans.map((e) => vueEntree(e, x)))) : null,
      journee.length ? h('ol', { class: 'liste-j', 'data-journee': '' }, ...journee) : null,
      x.aujourdhui.length || x.sansPlace.length || libre ? null : h('p', { class: 'vide', 'data-rien-aujourdhui': '' }, finie ? 'Tout est fait pour aujourd\'hui : ta journée est finie.' : faits.length ? 'Tous les J d\'aujourd\'hui sont faits.' : 'Aucun J aujourd\'hui.'),
      ...(libre || anatomie ? [] : vueAnatomie(x.anatomie)),
      x.facultatif.length || (libre && x.anatomie) ? h('div', { 'data-facultatif': String(x.facultatif.length) }, h('h3', { class: 'sous-groupe' }, 'Si tu veux avancer'), x.facultatif.length ? h('ol', { class: 'liste-j' }, ...x.facultatif.map((e) => vueEntree(e, x))) : null, ...vueAnatomie(x.anatomie)) : null,
      autresSans.length ? h('div', { 'data-sans-place': String(autresSans.length) }, h('h3', { class: 'sous-groupe' }, j0Sans.length ? 'Pas de place non plus' : 'Pas de place aujourd\'hui'), h('p', { class: 'detail' }, 'Le site les repropose demain, dans le même ordre. Tu peux quand même les faire.'), h('ol', { class: 'liste-j' }, ...autresSans.map((e) => vueEntree(e, x)))) : null,
      x.notables.length ? h('div', { 'data-notables': String(x.notables.length) }, h('h3', { class: 'sous-groupe' }, 'Avancé, plus d\'heure aujourd\'hui'), h('p', { class: 'detail' }, tableau.repos(auj + 1) ? 'Il passera après ton repos. Si tu l\'as déjà fait, note-le ici.' : 'Il reste prévu demain. Si tu l\'as déjà fait, note-le ici.'), h('ol', { class: 'liste-j' }, ...x.notables.map((e) => vueEntree(e, x)))) : null,
      x.repousses.length ? h('div', { 'data-repousses': String(x.repousses.length) }, h('h3', { class: 'sous-groupe' }, 'Repoussé à demain'), h('p', { class: 'detail' }, 'Pour finir moins tard aujourd\'hui. Tu peux quand même le faire.'), h('ol', { class: 'liste-j' }, ...x.repousses.map((e) => vueEntree(e, x)))) : null,
      faits.length ? h('p', { class: 'detail', 'data-faits-aujourdhui': String(faits.length) }, `Fait aujourd'hui : ${faits.map(({ l, j }) => `${estRenfort(j) ? 'renfort du ' : ''}J${j.r} de « ${titreDe(l)} »`).join(', ')}.`) : null);
  }
  // Colonne de droite : les quatre gestes du jour (« Fin des CM » est le champ d'heure de la colonne de gauche, `vueMatin`).
  function boutonsDuJour(): HTMLElement {
    return h('div', { class: 'quatre-boutons' }, boutonOccupe(redessine), boutonRepos(redessine), bouton('Saisie du soir', () => { saisie = new Map(); redessine(); }, 'petit', { 'data-ouvrir-saisie': '', 'aria-pressed': String(saisie !== null) }));
  }
  // Occupé, repos, saisie du soir : chacun dans sa petite fenêtre, tant que son état existe.
  function fenetresDuJour(): (HTMLElement | null)[] {
    if (vuePlanning !== 'journee' || !tableau.toutes().length) return [];
    return [enFenetre(vueOccupe(redessine), 'Occupé', 'occupe'), enFenetre(vueChoixRepos(redessine), 'Jour de repos', 'repos'), saisie ? enFenetre(vueSaisie(tableau.liste()), 'Saisie du soir', 'saisie') : null];
  }
  function resume(x: ReturnType<typeof tableau.liste>): string {
    const r = [x.retires.cartes ? `${texteDuree(x.retires.cartes)} de cartes à revoir` : '', x.retires.anatomie ? `${texteDuree(x.retires.anatomie)} d'anatomie` : '', x.retires.eclair ? '20 min de J éclair' : ''].filter(Boolean);
    return `. ${x.utile ? `Il te reste ${texteDuree(x.utile)} de travail possible dans tes plages, pauses retirées` : 'Tes plages d\'aujourd\'hui sont finies, ou presque'}${r.length ? `, dont ${r.join(', ')}` : ''}`;
  }
  // `place` : son heure dans le plan ; absente, il n'a pas de place (ou ce sont les vacances).
  function vueEntree(e: Entree, x: ListeJour, place?: Place): HTMLElement {
    const l = e.ligne;
    const cle = `${l.id} ${e.renfort ? 'R' : ''}${e.r}`;
    const reporte = tableau.reporte(e), avance = e.date - tableau.aujourdhui();
    const retard = !reporte && (e.groupe === 3 || e.groupe === 5 || (e.retard > 0 && !e.renfort));
    const lien = lienCours(l);
    const id = idDe(l.id, e.r, e.renfort);
    const noter = (s: Ressenti | null): Promise<void> => finir(e, s);
    const ceSoir = x.ceSoir[id];
    const soir = (oui: boolean): Promise<void> => enregistrement(modifierJournee(tableau.aujourdhui(), (j) => { j.soir = [...j.soir.filter((y) => y !== id), ...(oui ? [id] : [])]; }), 'planning').then(redessine);
    return h('li', { class: 'entree-j', 'data-entree': `${l.id}:${e.renfort ? 'R' : ''}${e.r}`, 'data-groupe': String(e.groupe) },
      h('div', { class: 'entree-texte' },
        place ? h('strong', { class: 'heures', 'data-heures': `${place.debut}-${place.fin}` }, heures(place)) : null,
        h('span', { class: 'paquet-titre' }, titreDe(l)),
        h('span', { class: 'detail' }, [matiere(l.m)!.court, `cours du ${court(l.j0)}`, pagesTexte(l)].filter(Boolean).join(' · ')),
        h('span', { class: 'entree-quoi' }, h('span', { class: `puce ${retard ? 'rate' : 'a-faire'}` }, nomEntree(e)), h('span', { 'data-duree': String(e.duree) }, e.reel ? `environ ${texteDuree(e.duree)} (ton temps réel)` : `${texteDuree(e.duree)} (${e.renfort && e.contenu !== 'complet' ? 'au chronomètre' : 'durée de départ'})`), scoreCourt(e.score), h('span', { class: 'detail' }, texteContenu(e)),
          retard ? h('span', { class: 'mention', 'data-retard': String(e.retard) }, e.groupe === 5 || e.groupe === 3 ? `à rattraper, ${texteRetard(e.retard)}` : texteRetard(e.retard)) : null,
          reporte ? h('span', { class: 'mention', 'data-reporte': '' }, REPORTE) : null, e.avance ? h('span', { class: 'mention', 'data-avance': String(avance) }, avance > 1 ? `avancé de ${avance} jours` : 'avancé d\'un jour') : null, x.repousses.includes(e) ? h('span', { class: 'mention', 'data-repousse': '' }, 'repoussé à demain') : null,
          e.commence ? h('span', { class: 'mention', 'data-commence': '' }, 'commencé') : null, place?.tard ? h('span', { class: 'mention' }, 'ce soir, après tes plages') : null)),
      aNoter === cle
        ? h('div', { class: 'ressenti', role: 'group', 'aria-label': 'Ressenti', 'data-ressenti': '' }, h('span', {}, 'Comment tu maîtrises ce cours ?'), ...RESSENTIS.map((x) => bouton(x.nom, () => noter(x.valeur), 'petit', { 'data-ressenti-valeur': String(x.valeur) })), bouton('Annuler', () => { aNoter = null; redessine(); }, 'petit'))
        : h('div', { class: 'entree-actions' },
          !place && ceSoir !== undefined ? bouton('Placer ce soir', () => soir(true), 'petit', { 'data-placer-soir': id, title: `Vers ${texteHeure(ceSoir)}`, 'aria-label': `Placer ce soir, vers ${texteHeure(ceSoir)} : ${titreDe(l)}`, disabled: base.lectureSeule !== null }) : null,
          place?.tard && !e.commence ? bouton('Pas ce soir', () => soir(false), 'petit', { 'data-pas-ce-soir': id, disabled: base.lectureSeule !== null }) : null,
          boutonJ(id, `${nomEntree(e)}, ${titreDe(l)}`), lien ? h('a', { class: 'bouton petit', href: lien }, 'Ouvrir le cours') : null,
          bouton('Fait', async () => { if (e.renfort) await noter(null); else { aNoter = cle; redessine(); } }, 'petit', { 'data-fait': '', 'aria-label': `${nomEntree(e)} fait, ${titreDe(l)}`, disabled: base.lectureSeule !== null })));
  }
  async function finir(e: Entree, s: Ressenti | null): Promise<void> {
    aNoter = null;
    const ok = await agir(() => (e.renfort ? tableau.renfortFait(e.ligne.id, e.r) : tableau.fait(e.ligne.id, e.r, s)));
    const der = tableau.dernierTravail(e.ligne.id);
    if (ok && der) messageAnnulable(`${e.renfort ? `Renfort du J${e.r}` : `J${e.r}`} fait`, () => agir(() => tableau.annuler(e.ligne.id, der.id)));
  }

  // ---- tableau ---------------------------------------------------------------------------------------------------------------------------------------
  const pagesTexte = (l: Ligne): string => { const p = tableau.pages(l); return p.pages.length ? `${textePages(p.pages)}${p.etat === 'a-verifier' ? ' (à vérifier)' : ''}` : 'fiche en attente'; };
  const NOMS_ETATS: Record<Case['etat'], string> = { fait: 'fait', regroupe: 'regroupé', 'a-faire': 'à faire', rate: 'raté', 'a-venir': 'à venir', 'attend-j0': 'attend le J0', 'dernier-tour': 'dernier tour' };
  // Le J à faire de ce cours n'attend qu'à cause d'un jour de repos.
  const estReporte = (l: Ligne): boolean => { const s = tableau.vue(l).etat.seance; return !!s && tableau.reporte({ ligne: l, renfort: false, ...s }); };
  function puces(l: Ligne, auj: number): HTMLElement {
    const { cases, renfort } = tableau.vue(l).etat, reporte = estReporte(l);
    return h('span', { class: 'puces' }, ...cases.map((c) => {
      const classe = c.etat === 'a-faire' && c.date < auj && !reporte ? 'rate' : c.etat;
      const quand = c.etat === 'fait' ? `, le ${court(c.jour!.d)}` : c.etat === 'dernier-tour' || c.etat === 'attend-j0' ? '' : `, ${court(c.date)}`;
      return h('span', { class: `puce ${classe}`, 'data-j': `${c.r} ${c.etat}`, title: `J${c.r} : ${NOMS_ETATS[c.etat]}${quand}`, 'aria-label': `J${c.r} ${NOMS_ETATS[c.etat]}${quand}` }, `J${c.r}`);
    }), renfort ? h('span', { class: 'puce renfort', 'data-j-renfort': String(renfort.r), title: `Renfort de ${renfort.duree} min, ${court(renfort.date)}` }, `renfort ${court(renfort.date)}`) : null);
  }
  function vueTableau(): HTMLElement {
    const auj = tableau.aujourdhui();
    const toutes = [...tableau.toutes()].reverse();
    const matieres = MATIERES.filter((m) => toutes.some((l) => l.m === m.id));
    if (filtre && !matieres.some((m) => m.id === filtre)) filtre = '';
    const lignes = toutes.filter((l) => !filtre || l.m === filtre);
    const repos = tableau.repos(auj);
    const etats = toutes.flatMap((l) => { const { seance: s } = tableau.vue(l).etat; return s ? [estReporte(l) || (repos && !s.retard) ? 'reporte' : s.date >= auj ? 'jour' : 'retard'] : []; });
    const compte = (quoi: string): number => etats.filter((x) => x === quoi).length;
    return h('section', { 'data-tableau-suivi': String(toutes.length) },
      h('div', { class: 'entete-tableau' }, h('h2', { class: 'groupe' }, 'Tableau de suivi'), matieres.length > 1 ? pucesMatieres(filtre || null, (m) => { filtre = m ?? ''; redessine(); }, { avecToutes: true, seulement: matieres.map((m) => m.id) }) : null),
      h('div', { class: 'suivi' }, ...lignes.map((l) => {
        const { etat: { suivant, seance, score }, fraicheur } = tableau.vue(l);
        const b = h('button', { class: `suivi-ligne bloc-interieur ${couleurDe(l.m)}`, type: 'button', 'aria-expanded': String(ouverte === l.id), 'data-ligne': l.id },
          h('span', { class: `tuile t46 ${couleurDe(l.m)}`, 'aria-hidden': 'true' }, icone(iconeDeMatiere(l.m), 22)),
          h('span', { class: 'suivi-cours' }, h('span', { class: 'detail sr-seul' }, matiere(l.m)!.court), h('span', { class: 'paquet-titre' }, titreDe(l)), h('span', { class: 'detail' }, `${court(l.j0)} · ${pagesTexte(l)}`)),
          puces(l, auj),
          h('span', { class: 'suivi-etat' }, pastille(fraicheur), h('span', { class: 'detail suivi-prochain' }, seance ? `J${seance.r} ${seance.date >= auj ? 'aujourd\'hui' : 'à faire'}` : suivant ? `J${suivant.r} ${court(suivant.date)}` : 'J terminés')),
          h('span', { class: 'suivi-rond' }, scoreCourt(score), rondMini(score, 54)));
        b.addEventListener('click', () => { ouverte = ouverte === l.id ? null : l.id; aSupprimer = null; corrections.delete(l.id); redessine(); });
        return h('div', { class: 'suivi-bloc' }, b);
      })),
      h('p', { class: 'detail', 'data-compte-suivi': '' }, `${pluriel(toutes.length, 'cours suivi', 'cours suivis')} · ${compte('jour')} J aujourd'hui · ${compte('retard')} en retard${compte('reporte') ? ` · ${pluriel(compte('reporte'), 'reporté')} (jour de repos)` : ''}`));
  }
  function detail(l: Ligne): HTMLElement {
    const c = tableau.chapitreDe(l);
    const v = tableau.vue(l);
    const auj = tableau.aujourdhui();
    const jours = tableau.joursDe(l.id);
    const der = tableau.dernierTravail(l.id);
    const derJ = dernierFait(jours);
    const lecture = base.lectureSeule !== null;
    const corriger = (x: Parameters<typeof tableau.corriger>[1]): void => { void enregistrement(tableau.corriger(l.id, x), 'planning').then(redessine); };
    const date = h('input', { class: 'champ petit', type: 'date', value: isoDe(l.j0), max: isoDe(auj), 'aria-label': 'Date du cours' });
    date.addEventListener('change', () => { const j0 = jourDe(date.value); date.blur(); if (j0 !== null && j0 !== l.j0) void agir(() => tableau.corriger(l.id, { j0 })); });
    const liste = chapitres().filter((x) => x.matiere === l.m).sort((a, b) => rangDe(a) - rangDe(b));
    const p = c && !aCocher(c) && v.pages.etat === 'ok' ? pages(c, corrections.get(l.id) ?? { morceau: null, fin: null }, v.pages.plage, (x) => corrections.set(l.id, x), l.id) : null;
    const change = p?.plage && JSON.stringify(p.plage) !== JSON.stringify(v.pages.plage);
    const g = c && generationDe(c.matiere, c.numero)?.travail;
    const ressenti = (nom: string): string => { const s = jours.find((x) => x.etat === 'fait' && !estRenfort(x) && `J${x.r}` === nom)?.s; return s === undefined || s === null ? '' : ` (${RESSENTIS.find((y) => y.valeur === s)?.nom.toLowerCase()})`; };
    const faits = jours.filter((j) => j.etat === 'fait').length;
    const siennes = tableau.cartesDe(l).length;
    const jid = aFaire(l);
    return h('div', { class: 'suivi-detail', 'data-detail': l.id },
      h('ul', { class: 'liste-simple detail', 'data-dates-j': '' }, ...datesDesJ(v.etat, jours, auj, court, estReporte(l)).map((x) => h('li', {}, h('strong', {}, x.nom), ` : ${x.texte}${ressenti(x.nom)}`))),
      h('p', { class: 'detail' }, siennes ? `${pluriel(siennes, 'flashcard')} pour ce cours, ${v.cartes?.[0] ?? 0} maîtrisée${(v.cartes?.[0] ?? 0) > 1 ? 's' : ''}.` : c ? 'Pas encore de flashcards pour ce cours.' : 'Fiche en attente : pas encore de flashcards.', g ? ' Des flashcards de ce chapitre sont en préparation.' : ''),
      champ('Date du cours', date),
      c || !liste.length ? null : champ('Chapitre', choix<string>('Chapitre', '', [['', 'Fiche en attente'], ...liste.map((x) => [x.cle, nomChap(x)] as const)], (k) => {
        const x = trouver(k);
        if (!x) return;
        const m = aCocher(x) ? undefined : tableau.proposer(x, l.id);
        const libre = m?.situation.libres[0];
        void agir(() => tableau.corriger(l.id, { chapitre: x, plage: libre ? [libre.de, libre.a] : null, ...(libre ? { pagesVues: pagesDe(m!.suite, libre.de, libre.a) } : {}) }));
      })),
      p ? champ('Pages vues', p.element, change ? bouton('Enregistrer ces pages', async () => { if (await agir(() => tableau.corriger(l.id, { plage: p.plage, pagesVues: p.vues }))) { corrections.delete(l.id); redessine(); messageDiscret('Pages enregistrées'); } }, 'accent petit', { 'data-enregistrer-pages': '' }) : null) : null,
      l.j0 === auj ? champ('Fin du cours', champHeure('Fin du cours', l.fin ?? null, (fin) => { void enregistrement(tableau.fixerFin(l.id, fin), 'planning'); }), h('span', { class: 'detail' }, 'son J0 n\'est pas placé avant')) : null,
      champ('Difficulté', choix('Difficulté', l.dif, DIFFICULTES, (dif) => corriger({ dif })), h('span', { class: 'champ-nom' }, 'Durée du CM'), choix('Durée du CM', l.long, LONGUEURS, (long) => corriger({ long }))),
      derJ ? champ(`Ressenti du J${derJ.r}`, choix<string>(`Ressenti du J${derJ.r}`, String(derJ.s ?? ''), [...(derJ.s === undefined || derJ.s === null ? [['', 'Pas donné'] as const] : []), ...RESSENTIS.map((x) => [String(x.valeur), x.nom] as const)], (s) => { if (s !== '') void agir(() => tableau.corrigerRessenti(l.id, derJ.r, Number(s) as Ressenti)); })) : null,
      aSupprimer === l.id
        ? h('div', { class: 'confirmation', role: 'alertdialog', 'data-confirmer-suppression': '' }, h('p', {}, `Supprimer ce cours du tableau ? ${faits ? `${pluriel(faits, 'J fait part', 'J faits partent')} avec lui` : 'Ses J partent avec lui'}${siennes ? `, et ${siennes > 1 ? `ses ${siennes} flashcards sont mises` : 'sa flashcard est mise'} en sommeil, jamais effacée${siennes > 1 ? 's' : ''}` : ''}. Tu peux le restaurer pendant 30 jours.`),
          h('div', { class: 'actions' }, bouton('Supprimer', async () => {
            aSupprimer = null;
            if (await agir(async () => { const r = await tableau.supprimer(l.id); if (r) ouverte = null; return r; })) messageAnnulable('Cours supprimé', () => agir(() => tableau.restaurer(`lignes:${l.id}`)));
          }, 'effacer-danger', { 'data-supprimer-oui': '' }), bouton('Annuler', () => { aSupprimer = null; redessine(); })))
        : h('div', { class: 'actions' },
          jid ? boutonJ(jid, `${jid.includes(':R') ? 'renfort du ' : ''}J${jid.split(':').at(-1)!.replace('R', '')}, ${titreDe(l)}`) : null,
          c ? h('a', { class: 'bouton petit', href: lienCours(l)! }, 'Ouvrir le cours') : null,
          !lecture && !g && tableau.aGenerer(l) ? bouton('Générer ses flashcards', () => agir(() => tableau.generer(l.id)).then(() => undefined), 'petit', { 'data-generer-ligne': '' }) : null,
          der ? bouton(`Annuler le ${estRenfort(der) ? 'renfort du ' : ''}J${der.r}`, () => agir(() => tableau.annuler(l.id, der.id)).then(() => undefined), 'petit', { 'data-annuler-dernier': '', disabled: lecture }) : null,
          bouton('Supprimer ce cours', () => { aSupprimer = l.id; redessine(); }, 'petit', { 'data-supprimer-ligne': '', disabled: lecture })));
  }

  dessiner();
  const prudent = redessinPrudent(ecran, dessiner);
  const minute = setInterval(() => prudent.redessiner(), 60_000); // le temps qui reste avance, et le jour change à 4 h
  const arrets = [surChangementFlashcards(prudent.redessiner), agenda.surChangement(prudent.redessiner), suivreEnvoi(ecran), surChangementCours(prudent.redessiner), prudent.nettoyer, () => clearInterval(minute)];
  return { element: ecran, nettoyer: () => { aNoter = aSupprimer = ouverte = null; arrets.forEach((f) => f()); } };
}
