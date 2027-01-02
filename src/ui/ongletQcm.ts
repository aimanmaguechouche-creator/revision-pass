// Onglet QCM (étape 7) : choisir un chapitre (ou une Séance, une colle, un EBC), puis combien de questions et lesquelles. Ce que le site a lu dans les PDF est
// derrière « Options » (ui/qcm.ts). Rien n'est écrit ici, sauf la séance au moment de « Commencer » (services/reponses.ts).
import { nomDuChapitre, type Chapitre } from '../domain/chapitres';
import { titreCourt } from '../domain/fiches';
import type { IdMatiere } from '../domain/matieres';
import { textePartie } from '../domain/placeQuestion';
import { qeRemplaces, questionsDe, type Question } from '../domain/questions';
import { anneeDe, candidates, choisir, etatDocument, faisable, texteNote, type EtatDocument, type Lesquelles, type Mode } from '../domain/reponses';
import { ANCRE_OPTIONS_QCM, ancreSeanceQcm, type FiltreChapitre } from '../domain/routes';
import type { TypeSerie } from '../domain/series';
import { chapitres, surChangementCours } from '../services/cours';
import { base } from '../services/donnees';
import { choix, ficheDuDocument, possible } from '../services/faireQcm';
import { surChangementFlashcards, tableau } from '../services/flashcards';
import { annales, reponses, surChangementQcm } from '../services/qcm';
import { bouton } from './bouton';
import { interrupteur } from './briques';
import { h } from './dom';
import { fenetreEtat } from './fenetreEtat';
import { icone } from './icones';
import { dansListe, entrees, etat, LISTES, ouvrirDansOptions, type Entree, type Liste } from './qcm';
import { redessinPrudent } from './redessin';
import { pucesMatieres, segments } from './segments';

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// La liste et la matière choisies restent d'un onglet à l'autre, tant que l'app est ouverte.
let liste: Liste = 'annales', matiere: IdMatiere | null = null, glisse = 0;
// `liste` : « Choisir mes questions » est ouvert ; `prises` : celles que j'ai touchées.
// La petite fenêtre. `e` : un document ; absent : toutes les questions à refaire de cette liste.
interface Depart { e: Entree | null; quoi: Lesquelles; combien: number | null; mode: Mode; vu: boolean; annees: Set<string> | null; options: boolean; liste?: boolean; prises?: Set<string> }
const questionsDoc = (e: Entree): Question[] => (e.c ? questionsDe(annales.toutes(), e.c.id) : []).filter(faisable);

export function ecranQcm(filtre?: FiltreChapitre): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-qcm', 'data-ecran': 'qcm', 'data-onglet-qcm': '' });
  let depart: Depart | null = null, lance = false;
  const fiche: Chapitre | undefined = filtre && chapitres().find((c) => c.matiere === filtre.matiere && c.numero === filtre.chapitre);
  if (filtre) matiere = filtre.matiere;

  const ouvrir = (e: Entree): void => {
    const qs = questionsDoc(e);
    if (!e.c || !qs.length) return versOptions(e); // pas encore lu, ou rien à faire : ce que le site sait de ce document
    e.g.forEach((g) => annales.ouvrir(g));
    const s = reponses.dernieres(), auj = tableau.aujourdhui(), tout = { annees: null, possible: null };
    depart = { e, quoi: candidates(qs, s, auj, { ...tout, quoi: 'jamais' }).length ? 'jamais' : candidates(qs, s, auj, { ...tout, quoi: 'refaire' }).length ? 'refaire' : 'toutes', combien: 10, mode: 'fin', vu: true, annees: null, options: false };
    maj();
  };
  const versOptions = (e: Entree): void => { ouvrirDansOptions(e, LISTES.find((x) => dansListe(e.s?.t, x.valeur))!.valeur); location.hash = ANCRE_OPTIONS_QCM; };
  const titreDe = (e: Entree): string => `${e.titre}${e.c?.partie ? `, ${textePartie(e.c.partie)}` : ''}`;
  const annees = (qs: Question[]): string => { const l = [...new Set(qs.filter((q) => !q.s).map((q) => q.a))]; return !l.length ? '' : l.length > 1 ? `${Math.min(...l)} à ${Math.max(...l)}` : String(l[0]); };

  // « 4 annales sans J pour les faire » : une fois par chapitre, même s'il a un document par partie.
  let dits = new Set<string>();
  function sansJ(e: Entree): HTMLElement | null {
    const c = e.c && !e.s ? ficheDuDocument(e.c) : undefined, n = c && !dits.has(c.cle) ? choix.sansJ(c) : 0;
    if (!c || !n) return null;
    dits.add(c.cle);
    return h('small', { class: 'etendu', 'data-sans-j': String(n) }, `${pluriel(n, 'annale')} sans J pour ${n > 1 ? 'les' : 'la'} faire`);
  }
  // ---- un bloc par chapitre, ou par document
  function bloc(e: Entree, x: EtatDocument): HTMLElement {
    const s = etat(e), lu = !!e.c && x.total > 0;
    const b = h('button', { type: 'button', class: 'qcm-bloc', 'data-document': e.c?.id ?? e.cle },
      h('b', {}, e.titre), h('span', { class: 'qcm-note' }, x.note === null ? '' : texteNote(x.note)),
      h('small', {}, [e.c?.partie ? majuscule(textePartie(e.c.partie)) : '', e.c?.sous ?? '', e.s ? e.ed ?? '' : annees(questionsDoc(e))].filter(Boolean).join(' · ')), h('small', { class: 'a-droite' }, lu ? `${x.faites} sur ${x.total} faite${x.total > 1 ? 's' : ''}` : ''),
      s ? h('small', { class: `etendu${s.alerte ? ' alerte-texte' : ''}`, 'data-etat-lecture': '' }, s.texte) : e.c && !x.total ? h('small', { class: 'etendu' }, 'Aucune question avec sa réponse') : null, lu ? sansJ(e) : null,
      lu ? (() => { const t = h('i', {}); t.style.width = `${(x.faites / x.total) * 100}%`; return h('span', { class: `qcm-barre${e.s ? '' : ' annales'}`, 'aria-hidden': 'true' }, t); })() : null);
    b.addEventListener('click', () => ouvrir(e));
    return b;
  }

  // ---- la petite fenêtre
  // Une partie seulement du chapitre est vue : une question au moins est possible ou non, et au moins une ne l'est pas.
  function partiel(qs: readonly Question[]): boolean { const l = qs.map(possible); return l.some((x) => x !== null) && l.some((x) => x !== true); }
  function fenetreDepart(d: Depart): HTMLElement {
    const e = d.e, qs = e ? questionsDoc(e) : aRefaireIci(), x = e && resume(qs), auj = tableau.aujourdhui(), der = reponses.dernieres();
    const coupe = !!e && partiel(qs), filtreVu = coupe && d.vu ? (q: Question): boolean => possible(q) === true : null;
    const c = { quoi: e ? d.quoi : ('refaire' as const), annees: d.annees, possible: filtreVu };
    const n = candidates(qs, der, auj, c).length, combien = Math.min(n, d.combien ?? n);
    const ouverte = reponses.ouvertes().find((s) => !s.j && s.doc === (e?.c?.id ?? null) && (!!e || s.m === matiere));
    const champ = (nom: string, el: HTMLElement): HTMLElement => h('div', { class: 'qcm-champ' }, h('span', {}, nom), el);
    const changer = (f: () => void) => (): void => { f(); maj(); };
    const listeAnnees = [...new Set(qs.filter((q) => !q.s).map(anneeDe))];
    const miennes = qs.filter((q) => d.prises?.has(q.id)); // dans l'ordre de la liste, jamais mélangées
    const commencer = async (): Promise<void> => {
      if (lance) return;
      lance = true;
      try {
        if (base.lectureSeule) throw new Error(base.lectureSeule);
        if (ouverte) await reponses.finir(ouverte.id); // ce que j'ai répondu est gardé
        const prises = d.liste ? miennes : choisir(qs, der, auj, { ...c, combien: d.combien }, Math.random);
        const s = await reponses.commencer({ m: qs[0]!.m, titre: e ? titreDe(e) : 'À refaire', doc: e?.c?.id ?? null, questions: prises, mode: d.mode });
        if (!s) throw new Error('Aucune question à faire ici.');
        location.hash = ancreSeanceQcm(s.id);
      } finally { lance = false; }
    };
    const plus = h('button', { type: 'button', class: 'bouton', 'aria-expanded': String(d.options), 'data-options-depart': '' }, 'Options');
    plus.addEventListener('click', changer(() => { d.options = !d.options; }));
    const fermer = (): void => { depart = null; maj(); };
    if (e && d.liste) return fenetreEtat(titreDe(e), 'lancer-qcm', [listeQuestions(d, e, qs, miennes.length, commencer)], fermer);
    return fenetreEtat(e ? titreDe(e) : 'À refaire', 'lancer-qcm', [
      h('div', { class: 'qcm-lancer' },
        h('p', { class: 'detail' }, x ? `${LISTES.find((y) => dansListe(e!.s?.t, y.valeur))!.texte}, ${x.faites} sur ${x.total} faite${x.total > 1 ? 's' : ''}${x.note !== null ? `, dernière note ${texteNote(x.note)}` : ''}` : 'Ratées ou hésitantes, il y a 2 semaines ou plus'),
        ouverte ? h('div', { class: 'encadre qcm-ouverte' }, h('p', {}, `Une séance est en cours\u00a0: question ${ouverte.i + 1} sur ${ouverte.qs.length}.`), h('a', { class: 'bouton accent', href: ancreSeanceQcm(ouverte.id), 'data-reprendre': ouverte.id }, 'Reprendre'), h('p', { class: 'detail' }, 'Si tu en commences une autre, celle-ci s\'arrête\u00a0: tes réponses sont gardées.')) : null,
        e ? champ('Questions', segments([{ valeur: 'jamais', texte: 'Jamais faites' }, { valeur: 'refaire', texte: 'À refaire' }, { valeur: 'toutes', texte: 'Toutes' }], d.quoi, (v) => { d.quoi = v; maj(); }, 'Questions')) : null,
        champ('Combien', segments(['5', '10', '20', 'tout'].map((v) => ({ valeur: v, texte: v === 'tout' ? 'Tout' : v })), d.combien === null ? 'tout' : String(d.combien), (v) => { d.combien = v === 'tout' ? null : Number(v); maj(); }, 'Combien')),
        champ('Correction', segments<Mode>([{ valeur: 'fin', texte: 'À la fin' }, { valeur: 'direct', texte: 'Après chaque question' }], d.mode, (v) => { d.mode = v; maj(); }, 'Correction')),
        coupe ? h('label', { class: 'qcm-vu' }, h('span', {}, h('b', {}, 'Seulement ce que j\'ai vu'), h('small', {}, 'Ce chapitre n\'est pas encore vu en entier.')), interrupteur('Seulement ce que j\'ai vu', d.vu, async (v) => { d.vu = v; setTimeout(maj); return true; }, { 'data-seulement-vu': '' })) : null,
        e && d.options ? h('div', { class: 'qcm-options-depart' },
          listeAnnees.length > 1 ? champ('Années', h('div', { class: 'qcm-annees', role: 'group', 'aria-label': 'Années' }, ...listeAnnees.map((a) => {
            const oui = !d.annees || d.annees.has(a), b = h('button', { type: 'button', class: `bouton petit${oui ? ' choisi' : ''}`, 'aria-pressed': String(oui), 'data-annee-choix': a }, a);
            b.addEventListener('click', changer(() => { const s = new Set(d.annees ?? listeAnnees); if (!s.delete(a)) s.add(a); d.annees = s.size && s.size < listeAnnees.length ? s : null; }));
            return b;
          }))) : null,
          bouton('Pages lues, signalements, lien avec ma fiche', () => versOptions(e), '', { 'data-vers-options': '' })) : null,
        n ? null : h('p', { class: 'detail', role: 'status', 'data-aucune': '' }, coupe && d.vu ? 'Aucune question de ce choix ne porte sur ce que tu as déjà vu.' : 'Aucune question dans ce choix.'),
        e ? h('div', {}, bouton('Choisir mes questions', () => { d.liste = true; maj(); }, 'petit', { 'data-choisir-mes-questions': '' })) : null,
        h('div', { class: 'qcm-pied' }, e ? plus : null, bouton(n ? `Commencer (${combien})` : 'Commencer', commencer, 'principal', { disabled: !n, 'data-commencer-qcm': '' }))),
    ], fermer);
  }
  // « Choisir mes questions » : rangées par année, j'en touche une ou plusieurs. Aucune réponse n'est montrée ici.
  function listeQuestions(d: Depart, e: Entree, qs: Question[], n: number, commencer: () => Promise<void>): HTMLElement {
    const groupes = new Map<string, Question[]>();
    for (const q of qs) { const nom = q.s ? 'Questions' : anneeDe(q); groupes.set(nom, [...(groupes.get(nom) ?? []), q]); }
    const sans = questionsDe(annales.toutes(), e.c!.id).length - qs.length;
    return h('div', { class: 'qcm-lancer', 'data-choisir-questions': '' },
      h('p', { class: 'detail' }, 'Touche une ou plusieurs questions, puis «\u00a0Commencer\u00a0».'),
      ...[...groupes].map(([nom, l]) => h('div', { class: 'qcm-champ', 'data-annee-questions': nom }, h('span', {}, nom), h('div', { class: 'qcm-numeros', role: 'group', 'aria-label': nom }, ...l.map((q) => {
        const oui = !!d.prises?.has(q.id), b = h('button', { type: 'button', class: `bouton numero-question${oui ? ' choisi' : ''}`, 'aria-pressed': String(oui), 'aria-label': `Question ${q.n}`, 'data-prendre': q.id }, `Q${q.n}`);
        b.addEventListener('click', () => { const s = (d.prises ??= new Set()); if (!s.delete(q.id)) s.add(q.id); maj(); });
        return b;
      })))),
      sans > 0 ? h('p', { class: 'detail', 'data-sans-reponse': String(sans) }, `${pluriel(sans, 'question')} sans réponse trouvée\u00a0: à voir dans «\u00a0Options\u00a0».`) : null,
      h('div', { class: 'qcm-pied collant' }, bouton('Retour', () => { d.liste = false; maj(); }, '', { 'data-retour-depart': '' }), bouton(n ? `Commencer (${n})` : 'Commencer', commencer, 'principal', { disabled: !n, 'data-commencer-qcm': '' })));
  }
  const resume = (qs: readonly Question[]): EtatDocument => etatDocument(qs, reponses.parQuestion(), reponses.dernieres(), tableau.aujourdhui());
  const aRefaireIci = (): Question[] => candidates([...annales.toutes()].filter((q) => q.m === matiere && dansListe(q.s, liste)), reponses.dernieres(), tableau.aujourdhui(), { quoi: 'refaire', annees: null, possible: null });

  // ---- l'écran
  function maj(): void {
    const puces = ecran.querySelector<HTMLElement>('.puces-matieres');
    if (puces) glisse = puces.scrollLeft;
    const defile = depart?.liste ? ecran.querySelector('[data-choisir-questions]')?.closest('.fenetre-corps')?.scrollTop ?? 0 : 0; // la liste ne remonte pas à chaque toucher
    ecran.replaceChildren();
    dits = new Set();
    const options = h('a', { class: 'bouton', href: ANCRE_OPTIONS_QCM, 'data-options-qcm': '' }, 'Options');
    const retour = filtre ? (() => { const a = h('a', { class: 'bouton retour-qcm', href: '#/qcm', 'data-tous-les-qcm': '' }, 'Tous les QCM'); a.prepend(icone('ChevronLeft', 18)); return a; })() : null;
    ecran.append(h('header', { class: 'entete' }, h('div', { class: 'entete-titre' }, retour, h('h1', {}, fiche ? nomDuChapitre(chapitres(), fiche.matiere, fiche.numero) : 'QCM')), options));
    if (!annales.charge || !reponses.charge) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    // Une séance en cours n'est montrée que dans sa matière : à l'ouverture de l'app, c'est donc la sienne qui s'affiche.
    matiere ??= reponses.ouvertes().find((s) => !s.j)?.m ?? [...annales.toutes()][0]?.m ?? annales.groupes()[0]?.m ?? 'biomarqueurs';
    if (!filtre) {
      ecran.append(segments(LISTES, liste, (v) => { liste = v; maj(); }, 'Annales, QCM sup, colles ou EBC', { class: 'segments plein' }));
      const p = pucesMatieres(matiere, (m) => { matiere = m; maj(); });
      ecran.append(p);
      p.scrollLeft = glisse;
    }
    for (const s of reponses.ouvertes()) if (!s.j && s.m === matiere) ecran.append(h('section', { class: 'grand-bloc qcm-rang', 'data-en-cours': s.id }, h('div', {}, h('h2', {}, titreCourt(s.titre)), h('p', { class: 'detail' }, `Séance en cours, question ${s.i + 1} sur ${s.qs.length}`)), h('a', { class: 'bouton accent', href: ancreSeanceQcm(s.id), 'data-reprendre': s.id }, 'Reprendre')));
    const refaire = filtre ? [] : aRefaireIci();
    if (refaire.length) ecran.append(h('section', { class: 'grand-bloc qcm-rang', 'data-a-refaire': String(refaire.length) }, h('div', {}, h('h2', {}, `${pluriel(refaire.length, 'question')} à refaire`), h('p', { class: 'detail' }, 'Ratées ou hésitantes, il y a 2 semaines ou plus')),
      bouton('Refaire', () => { depart = { e: null, quoi: 'refaire', combien: 10, mode: 'fin', vu: false, annees: null, options: false }; maj(); }, 'accent', { 'data-refaire-qcm': '' })));
    const tous = entrees(matiere);
    const l = filtre ? tous.filter((e) => (!e.s || e.s.t === 'qe') && !!fiche && !!e.c && ficheDuDocument(e.c)?.cle === fiche.cle) : tous.filter((e) => dansListe(e.s?.t, liste));
    if (!l.length) ecran.append(h('p', { class: 'vide', 'data-aucun-qcm': '' }, filtre ? 'Aucune annale ni aucun QE lu pour ce chapitre. Ce que le site a lu est dans «\u00a0Options\u00a0».' : LISTES.find((x) => x.valeur === liste)!.vide));
    const grille = (x: Entree[]): HTMLElement => h('div', { class: 'qcm-blocs' }, ...x.map((e) => bloc(e, resume(questionsDoc(e)))));
    // QE de l'an dernier déjà refaits cette année : à part, comme dans « Options ».
    const caches = qeRemplaces(l.map((e) => Object.assign(e, { lu: !!e.c }))), vus = l.filter((e) => !caches.has(e as Entree & { lu: boolean }));
    const sortes: [string, Entree[]][] = filtre ? [['Annales', vus.filter((e) => !e.s)], ['QE', vus.filter((e) => e.s)]] : liste === 'sup' ? ([['Séances', 'seance'], ['QE', 'qe']] as [string, TypeSerie][]).map(([nom, t]) => [nom, vus.filter((e) => e.s?.t === t)]) : [['', vus]];
    for (const [nom, x] of sortes) if (x.length) ecran.append(nom ? h('h2', { class: 'qcm-sorte' }, nom) : '', grille(x));
    if (caches.size) ecran.append(h('details', { class: 'qcm-volet' }, h('summary', {}, `${caches.size} QE de l'an dernier, remplacé${caches.size > 1 ? 's' : ''} par ceux de cette année`), grille([...caches])));
    if (depart?.e) { const c = depart.e; depart.e = tous.find((e) => e.cle === c.cle) ?? c; }
    if (depart) ecran.append(fenetreDepart(depart));
    if (defile) ecran.querySelector('[data-choisir-questions]')!.closest('.fenetre-corps')!.scrollTop = defile;
  }
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const arrets = [surChangementQcm(prudent.redessiner), surChangementCours(prudent.redessiner), surChangementFlashcards(prudent.redessiner), prudent.nettoyer];
  return { element: ecran, nettoyer: () => arrets.forEach((f) => f()) };
}
