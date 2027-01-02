// Une séance de QCM en plein écran (étape 7) : la question et ses cases, puis le bilan et la correction. Aucune donnée ici : chaque appui passe par `reponses`
// (services/reponses.ts), qui l'a déjà écrit quand l'écran change. Tout texte venu d'un PDF passe par `h`, donc jamais comme du HTML.
import { enPause, signalerTravail } from './pause';
import { MATIERES } from '../domain/matieres';
import { nomDuChapitre } from '../domain/chapitres';
import type { TypeQuestion } from '../domain/annales';
import { titreCourt } from '../domain/fiches';
import { corrigeEnImage, itemsMontres, sansReponseDite, type Question } from '../domain/questions';
import { anneeDe, ERREURS, lettresDe, mauvaises, NOMS_ERREURS, note20, pointsDe, repDe, saisieDe, sansCase, texteDemande, texteLettre, texteNote, textePoints, type Reponse, type SeanceQcm } from '../domain/reponses';
import { ancreSeance, ancreSeanceQcm } from '../domain/routes';
import { estSeanceDuJ, idQcmDuJ } from '../domain/reponses';
import { base, sauvegarde } from '../services/donnees';
import { documentDe, ficheDeQuestion, fichierLu, lireLeCours } from '../services/faireQcm';
import { chapitres, surChangementCours } from '../services/cours';
import { consigner } from '../services/journal';
import { bloquerMiseAJour } from '../services/miseAJour';
import { annales, qcmDuJ, reponses, surChangementQcm } from '../services/qcm';
import { agrandir, ajusterQcm, fermerGrande } from './ajusterQcm';
import { bouton } from './bouton';
import { h } from './dom';
import { fenetreEtat } from './fenetreEtat';
import { icone } from './icones';
import { lotImages, oublierLot, zonesEnImages, type LotImages } from './imagesQcm';
import { copierTexte, fichierImage, partagerQuestion } from './partageQuestion';
import { ligneProgression, pleinEcran } from './pleinEcran';
import { choixReponse, oublierChoix, origineReponse, propositionsJustes } from './reponseQuestion';
import { redessinPrudent } from './redessin';
import { partirLire } from './retourLecture';

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const TYPES: Record<TypeQuestion, string> = { multiple: '', unique: 'une seule réponse', patron: 'une seule lettre, selon la combinaison', cause: 'cause à effet, une seule lettre' };
const A4 = { x0: 0, y0: 0, x1: 595, y1: 842 };
const DOUBLE_APPUI_MS = 300; // « Suivante » deux fois de suite sans le vouloir : la question d'après serait sautée
const dureeLisible = (ms: number): string => (ms < 60_000 ? 'moins d\'une minute' : `${Math.round(ms / 60_000)} min`);

export function ecranSeanceQcm(id: string, n: number | null): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-seance ecran-qcm', 'data-ecran': 'qcm', 'data-seance-qcm': id });
  const plein = pleinEcran();
  let corrigee = n === null ? null : n - 1; // rang de la question corrigée, séance finie
  let sujet: { cle: string; element: HTMLElement; lot: LotImages; pret: boolean; corrige: HTMLElement | null } | null = null;
  let fenetre: { quoi: 'finir' } | { quoi: 'reponse' } | { quoi: 'erreur'; l: string } | null = null;
  let erreur = '', erreurs = 0, gele = false, changeeA = -Infinity, vivant = true, quitteVersCours = false, copie = '';
  let debloquer: (() => void) | null = null;
  // Un J : ses questions se terminent avec lui (services/qcmDuJ.ts), et le temps de la correction s'ajoute au sien.
  const duJ = (): string | null => { const s = reponses.seance(id); return s && estSeanceDuJ(s) ? s.j! : null; };
  const correction = (): void => { if (duJ() && reponses.seance(id)!.fin !== null) void qcmDuJ.compterCorrection(id).catch((e) => consigner('temps de correction', e)); };
  const surVisibilite = (): void => { if (document.visibilityState !== 'visible') { reponses.suspendre(); correction(); } else if (enPause()) reponses.suspendre(); else reponses.reperer(); };
  document.addEventListener('visibilitychange', surVisibilite);
  document.addEventListener('pass-pause', surVisibilite); // le chrono s'arrête pendant ma pause
  reponses.entrer(id);

  // Écrit d'abord, puis l'écran change. Échec : rien ne change, et l'écran dit pourquoi.
  async function agir(f: () => Promise<unknown>, enCours = false): Promise<boolean> { // `enCours` : la question n'est pas finie, la pause attend
    if (gele) return false;
    gele = true;
    try { if (await f() !== false) signalerTravail(null, enCours); erreur = ''; return true; } catch (e) {
      consigner('séance de QCM', e);
      erreur = `Pas enregistré\u00a0: ${e instanceof Error && e.message ? e.message : 'réessaie.'}`; erreurs++;
      return false;
    } finally { gele = false; maj(); }
  }
  const trop = (): boolean => performance.now() - changeeA < DOUBLE_APPUI_MS;
  const enHaut = (): void => { changeeA = performance.now(); copie = ''; ecran.closest('.centre')?.scrollTo(0, 0); };
  // Une correction à l'autre : l'adresse suit (le retour de la fiche ramène exactement ici), sans tout refaire.
  const voir = (i: number | null): void => { correction(); corrigee = i; fenetre = null; history.replaceState(null, '', ancreSeanceQcm(id, i === null ? null : i + 1)); maj(); enHaut(); };
  const aller = (i: number): void => { if (!trop()) void agir(() => reponses.aller(id, i)).then((ok) => { if (ok) enHaut(); }); };
  const finir = (): void => { fenetre = null; void agir(() => (duJ() ? qcmDuJ.terminer(id.slice(idQcmDuJ('').length)) : reponses.finir(id))).then((ok) => { if (ok) enHaut(); }); };
  const retourHref = (): string => { const j = duJ(); return j ? ancreSeance({ g: 'j', j }) : '#/qcm'; };
  const retourTexte = (): string => (duJ() ? 'Retour au J' : 'Retour aux QCM');

  // ---- la question, au-dessus des cases
  function preparerSujet(q: Question, avecCorrige: boolean): NonNullable<typeof sujet> {
    const f = fichierLu(q.sujet), c = fichierLu(q.corrige), cle = `${q.id} ${f?.v ?? ''} ${q.zones.length}`;
    if (sujet?.cle !== cle) {
      oublierLot(sujet?.lot);
      const lot: LotImages = lotImages(() => vivant && sujet?.lot === lot);
      const s: NonNullable<typeof sujet> = sujet = { cle, element: h('div', { class: 'qcm-sujet' }), lot, pret: false, corrige: null };
      const attentes: Promise<void>[] = [], image = (...a: Parameters<typeof zonesEnImages> extends [unknown, ...infer R] ? R : never): HTMLElement => { const z = zonesEnImages(lot, ...a); attentes.push(z.pret); return z.element; };
      const doc = documentDe(q), volet = (titre: string, page: number): HTMLElement => {
        const d = h('details', { class: 'qcm-volet' }, h('summary', {}, titre));
        d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) d.append(zonesEnImages(lot, f, [{ p: page, ...A4 }], titre).element); });
        return d;
      };
      s.element.append(...[
        q.annulee ? h('p', { class: 'message' }, 'Concours annulé cette année-là.') : null,
        ...(q.image
          ? [q.zonesCommun.length ? image(f, q.zonesCommun, 'Données communes', { partager: true, agrandir }) : null, image(f, q.zones, 'Question', { partager: true, agrandir })]
          : [q.commun ? h('p', { class: 'qcm-commun', 'data-commun': '' }, q.commun) : null, h('p', { class: 'qcm-enonce', 'data-enonce': '' }, q.enonce), q.figures.length ? image(f, q.figures, 'Figure', { petit: true, partager: true, agrandir }) : null]),
        doc && doc.consignes !== null && (q.type === 'cause' || q.type === 'patron') ? volet('Rappel des consignes', doc.consignes) : null,
        doc && doc.formulaire !== null && q.m === 'biophysique' ? volet('Formulaire', doc.formulaire) : null,
      ].filter((x): x is HTMLElement => !!x));
      void Promise.all(attentes).then(() => { s.pret = true; if (vivant && sujet === s) maj(); });
    }
    if (avecCorrige && !sujet!.corrige && corrigeEnImage(q) && c) sujet!.corrige = h('div', { 'data-corrige-image': '' }, h('p', { class: 'detail' }, 'Ce corrigé contient des formules\u00a0: le voici en image.'), zonesEnImages(sujet!.lot, c, q.zonesCorrige, 'Corrigé', { agrandir }).element);
    return sujet!;
  }
  // Patron : ses propositions sont numérotées, et les cases sont les lettres des combinaisons.
  const complements = (q: Question, dit: boolean): HTMLElement | null => (q.type !== 'patron' || q.image ? null : h('ol', { class: 'qcm-complements' }, ...itemsMontres(q).map((x) => h('li', { 'data-complement': x.l }, h('b', {}, x.l), h('span', {}, x.t, dit && x.vrai !== undefined ? h('em', {}, `${x.vrai ? 'VRAI' : 'FAUX'}${x.j ? `\u00a0: ${x.j}` : ''}`) : null)))));
  const entete = (q: Question, droite: HTMLElement | null): HTMLElement => h('div', { class: 'qcm-tete' }, h('p', { class: 'detail' }, h('b', { class: 'qcm-an' }, q.s ? q.bandeau : anneeDe(q)), ` · Question ${q.n}${TYPES[q.type] ? ` · ${TYPES[q.type]}` : ''}`), droite);

  // ---- répondre
  // Pendant un J : une notion du CM suivant. La question sort sans compter et attend la suite du cours.
  const pasVu = (s: SeanceQcm, q: Question): HTMLElement | null => (s.j ? bouton('Pas encore vu', () => { if (!trop()) void agir(() => qcmDuJ.pasEncoreVu(id, q.id)).then((ok) => { if (ok) enHaut(); }); }, 'petit', { 'data-pas-vu': '' }) : null);
  function vueQuestion(s: SeanceQcm, q: Question): void {
    const x = saisieDe(s, q.id), seule = q.type !== 'multiple', derniere = s.i === s.qs.length - 1, direct = s.mode === 'direct', vide = !x.c; // comme au concours : pas de suite sans réponse
    const item = (l: string): HTMLElement => {
      const on = x.c.includes(l), doute = x.h.includes(l);
      const prop = h('button', { type: 'button', class: `qcm-prop${on ? ' on' : ''}`, 'aria-pressed': String(on), 'aria-label': `${l}${q.image ? '' : ` : ${texteLettre(q, l)}`}`, 'data-proposition': l }, h('span', { class: 'qcm-case' }, l), q.image ? null : h('span', { class: 'qcm-texte' }, texteLettre(q, l)));
      prop.addEventListener('click', () => void agir(() => reponses.cocher(id, q.id, l), true));
      const hes = h('button', { type: 'button', class: `bouton qcm-hesite${doute ? ' on' : ''}`, 'aria-pressed': String(doute), 'aria-label': `J'hésite, ${l}`, title: 'J\'hésite', 'data-hesite': l }, '?');
      hes.addEventListener('click', () => void agir(() => reponses.hesiter(id, q.id, l), true));
      return h('li', { class: 'qcm-item' }, prop, hes);
    };
    ecran.append(h('div', { class: 'seance-corps qcm-seance' },
      h('section', { class: 'grand-bloc', 'data-question': q.id },
        entete(q, derniere && !direct ? pasVu(s, q) : h('span', { class: 'qcm-tete-droite' }, pasVu(s, q), bouton('Terminer', () => { fenetre = { quoi: 'finir' }; maj(); }, 'petit', { 'data-arreter': '' }))),
        preparerSujet(q, false).element, complements(q, false), h('ol', { class: `qcm-props${q.image ? ' lettres en-rang' : ''}`, 'aria-label': seule ? 'Une seule réponse' : 'Plusieurs réponses possibles' }, ...lettresDe(q).map(item))),
      h('div', { class: 'qcm-bas' },
        s.i ? bouton('Précédente', () => aller(s.i - 1), '', { 'data-precedente': '' }) : null,
        direct ? null : bouton('Voir la réponse', () => void agir(() => reponses.valider(id, q.id)).then(() => enHaut()), '', { disabled: vide, 'data-voir-reponse': '' }),
        vide ? h('p', { class: 'detail qcm-indice', 'data-indice': '' }, 'Coche au moins une réponse.') : null,
        direct ? bouton('Valider', () => { if (!trop()) void agir(() => reponses.valider(id, q.id)).then(() => enHaut()); }, 'principal', { disabled: vide, 'data-valider': '' })
          : derniere ? bouton('Terminer', () => demanderFin(s), 'principal', { 'data-terminer': '' }) : bouton('Valider', () => aller(s.i + 1), 'principal', { disabled: vide, 'data-valider': '' }))));
  }
  function demanderFin(s: SeanceQcm): void { if (trop()) return; if (sansCase(s).length || duJ()) { fenetre = { quoi: 'finir' }; maj(); } else finir(); }

  // ---- la correction d'une question
  function vueCorrection(s: SeanceQcm, q: Question, r: Reponse, i: number): void {
    const rep = repDe(q, r), ratees = mauvaises(r, rep), enImage = corrigeEnImage(q) && !!fichierLu(q.corrige), dits = new Map(itemsMontres(q).map((x) => [x.l, x])), ouverte = s.fin === null;
    const item = (l: string): HTMLElement => {
      const juste = rep.includes(l), coche = r.c.includes(l), ratee = ratees.includes(l), d = q.type === 'patron' ? undefined : dits.get(l), type = r.e?.[l];
      const dit = d?.vrai === undefined ? (juste ? 'Bonne réponse' : '') : d.vrai ? 'VRAI' : 'FAUX';
      const em = h('em', {}, dit ? `${dit}${d?.j && !enImage ? `\u00a0: ${d.j}` : ''} ` : '', juste && !coche ? h('span', { class: 'qcm-oubli' }, 'Oubliée') : null, coche && !juste ? h('b', {}, `${dit ? '· ' : ''}Cochée à tort`) : null, r.h.includes(l) ? `${dit || ratee ? ' · ' : ''}Hésité` : null);
      const b = ratee ? h('button', { type: 'button', class: 'bouton qcm-hesite', 'aria-label': `Type d'erreur, ${l}`, title: 'Type d\'erreur', 'data-type-erreur': l }, '⋯') : null;
      b?.addEventListener('click', () => { fenetre = { quoi: 'erreur', l }; maj(); });
      return h('li', { class: 'qcm-item' }, h('div', { class: `qcm-prop${juste ? ' juste' : coche ? ' faux' : ''}${coche ? ' coche' : ''}`, 'data-item': l }, h('span', { class: 'qcm-case' }, l), h('span', { class: 'qcm-texte' }, q.image ? null : texteLettre(q, l), em.textContent ? em : null)), type ? h('span', { class: 'qcm-type', 'data-type-choisi': type }, NOMS_ERREURS[type]) : null, b);
    };
    const p = preparerSujet(q, true), lire = lireLeCours(q), total = s.qs.length, texte = texteDemande(q, r, MATIERES.find((m) => m.id === q.m)!.nom);
    const demander = bouton(p.pret ? 'Demander à Gemini ou Claude' : 'Image en préparation…', () => {
      void partagerQuestion(texte, p.lot.octets.map((o, k) => fichierImage(o, k + 1))).then((x) => { if (x !== 'annule') copie = x === 'impossible' ? 'Le menu de partage ne s\'ouvre pas ici.' : 'Le texte n\'est pas arrivé\u00a0?'; maj(); });
    }, '', { disabled: !p.pret, 'data-demander': '' });
    const suivant = (): void => { if (trop()) return; if (ouverte) { if (i === total - 1) demanderFin(s); else aller(i + 1); } else voir(i < total - 1 ? i + 1 : null); };
    const lien = lire ? h('a', { class: 'bouton', href: lire, 'data-lire-cours': '' }, 'Lire le cours') : null;
    lien?.addEventListener('click', () => { quitteVersCours = true; partirLire(lire!, { texte: 'QCM', ancre: location.hash }); });
    ecran.append(h('div', { class: 'seance-corps qcm-seance' },
      h('section', { class: 'grand-bloc', 'data-correction': q.id }, entete(q, h('span', { class: 'qcm-tete-droite' }, bouton('Corriger la réponse', () => { oublierChoix(); fenetre = { quoi: 'reponse' }; maj(); }, 'petit', { 'data-changer-reponse': '' }), h('b', { class: 'qcm-note', 'data-points': '' }, textePoints(pointsDe(q, r))))), p.element, complements(q, true),
        h('ol', { class: `qcm-props${q.image ? ` lettres${enImage ? ' en-rang' : ''}` : ''}` }, ...lettresDe(q).map(item)), propositionsJustes(q), p.corrige),
      copie ? h('p', { class: 'message qcm-copie', role: 'status' }, copie, ' ', bouton('Copier le texte', async () => { copie = (await copierTexte(texte)) ? 'Texte copié\u00a0: colle-le dans Gemini ou Claude.' : 'Copie impossible ici.'; maj(); }, 'petit', { 'data-copier': '' })) : null,
      h('div', { class: 'qcm-bas' }, i ? bouton('Précédente', () => { if (ouverte) aller(i - 1); else if (!trop()) voir(i - 1); }, '', { 'data-precedente': '' }) : null, lien, demander,
        !ouverte && i < total - 1 ? bouton('Bilan', () => voir(null), '', { 'data-bilan': '' }) : null,
        bouton(i < total - 1 ? 'Suivante' : ouverte ? 'Terminer' : 'Retour au bilan', suivant, 'principal', { [ouverte && i === total - 1 ? 'data-terminer' : 'data-suivante']: '' }))));
  }

  // ---- le bilan
  function vueBilan(s: SeanceQcm): void {
    const l = s.qs.flatMap((q, i) => { const r = reponses.reponse(id, q), x = annales.question(q); return r ? [{ i, r, q: x, p: pointsDe(x, r) }] : []; }), note = note20(l.map((x) => x.p)), ratees = l.filter((x) => x.p < 5);
    ecran.append(h('div', { class: 'seance-corps qcm-seance', 'data-bilan-qcm': '' },
      h('section', { class: 'grand-bloc qcm-rang' },
        note === null ? null : h('p', { class: 'qcm-grande-note', 'data-note': '' }, texteNote(note).replace(' / 20', ''), h('small', {}, ' / 20')),
        h('div', {}, h('h2', {}, titreCourt(s.titre)), h('p', { class: 'detail' }, l.length ? `${pluriel(l.length, 'question')}, ${ratees.length ? `${ratees.length} à revoir` : 'aucune erreur'}, ${dureeLisible(s.ms)}` : 'Aucune question faite\u00a0: rien n\'est compté.')),
        l.length ? bouton(ratees.length ? 'Voir mes erreurs' : 'Voir la correction', () => voir((ratees[0] ?? l[0]!).i), 'principal', { 'data-voir-erreurs': '' }) : null),
      l.length ? h('section', { class: 'grand-bloc' }, h('h2', {}, 'Toutes les questions'), h('div', { class: 'qcm-nums' }, ...l.map((x) => {
        const b = h('button', { type: 'button', class: `bouton${x.p === 5 ? ' plein' : x.p === 0 ? ' zero' : ''}`, 'data-corriger': String(x.i + 1) }, h('span', {}, `${x.q ? (x.q.s ? '' : `${anneeDe(x.q)} `) : ''}Q${x.q?.n ?? '?'}`), h('small', {}, textePoints(x.p)));
        b.addEventListener('click', () => voir(x.i));
        return b;
      }))) : null,
      h('div', { class: 'qcm-bas' }, h('a', { class: `bouton${duJ() ? ' principal' : ''}`, href: retourHref(), 'data-retour-qcm': '' }, duJ() ? 'Continuer\u00a0: ton ressenti' : 'Retour aux QCM'))));
  }

  // ---- les petites fenêtres
  function dessinerFenetre(s: SeanceQcm, q: Question | undefined, r: Reponse | undefined): void {
    const fermer = (): void => { fenetre = null; maj(); };
    if (fenetre?.quoi === 'finir' && s.fin === null) {
      const vides = sansCase(s).length, une = vides === 1;
      ecran.append(fenetreEtat(duJ() ? 'Compter ce J comme fait ?' : 'Terminer la séance ?', 'finir-qcm', [
        h('p', {}, !vides ? 'Toutes les questions ont une réponse.' : `${une ? 'Une question n\'a' : `${vides} questions n'ont`} aucune case cochée\u00a0: ${une ? 'elle ne comptera' : 'elles ne compteront'} pas${duJ() ? `, ${une ? 'elle reviendra' : 'elles reviendront'} au J suivant` : ''}.`),
        h('div', { class: 'qcm-pied' }, bouton('Continuer', fermer), bouton('Terminer', () => finir(), 'principal', { 'data-confirmer-fin': '' }))], fermer));
    }
    if (fenetre?.quoi === 'reponse' && q && r) ecran.append(fenetreEtat('Corriger la réponse', 'corriger-reponse', [h('p', { class: 'qcm-reponse' }, q.rep ? `Réponse du site\u00a0: ${[...q.rep].join(', ')}` : sansReponseDite(q) ? 'Pas de réponse dans le corrigé' : 'Réponse pas trouvée'), ...[origineReponse(q)].filter((x): x is HTMLElement => !!x), choixReponse(q, fermer)], fermer));
    if (fenetre?.quoi === 'erreur' && q && r) {
      const l = fenetre.l;
      ecran.append(fenetreEtat(`Proposition ${l} : pourquoi ?`, 'type-erreur', [h('div', { class: 'qcm-menu' }, ...ERREURS.map((e) => {
        const on = r.e?.[l] === e, b = bouton(NOMS_ERREURS[e], () => { fenetre = null; void agir(() => reponses.typer(r.id, l, on ? null : e)); }, on ? 'on' : '', { 'aria-pressed': String(on), 'data-erreur': e });
        return b;
      }))], fermer));
    }
  }

  function maj(): void {
    if (!vivant) return;
    ecran.replaceChildren();
    const s = reponses.seance(id), ouverte = !!s && s.fin === null;
    if (!s) {
      plein.fermer();
      ecran.append(h('header', { class: 'entete' }, h('div', { class: 'entete-titre' }, h('h1', {}, 'QCM'))), h('p', { class: 'vide' }, reponses.charge && annales.charge ? 'Cette séance n\'existe plus.' : 'Chargement…'), reponses.charge ? h('a', { class: 'bouton', href: '#/qcm' }, 'Retour aux QCM') : '');
      return;
    }
    if (ouverte) debloquer ??= bloquerMiseAJour('séance'); else { debloquer?.(); debloquer = null; }
    sauvegarde.seance(ouverte); // un envoi par minute au plus ; fin de séance : tout de suite
    const i = ouverte ? s.i : corrigee, qid = i === null ? undefined : s.qs[i], q = qid === undefined ? undefined : annales.question(qid), r = qid === undefined ? undefined : reponses.reponse(id, qid);
    const faites = s.qs.filter((x) => reponses.reponse(id, x)).length;
    const retour = h('a', { class: 'bouton icone', href: retourHref(), 'aria-label': retourTexte(), title: retourTexte(), 'data-retour': '' }, icone('ChevronLeft', 22));
    const c = q && ficheDeQuestion(q);
    if (q) ecran.append(plein.acces, ligneProgression(`${i! + 1} / ${s.qs.length}`, `Question ${i! + 1} sur ${s.qs.length}`, (i! + (r ? 1 : 0)) / s.qs.length));
    ecran.append(h('header', { class: 'entete-seance hors-plein-ecran' }, retour, h('div', { class: 'entete-textes' }, h('h1', {}, titreCourt(s.titre)), h('p', { class: 'detail' }, q ? `Question ${i! + 1} sur ${s.qs.length}${c ? `, ${titreCourt(nomDuChapitre(chapitres(), c.matiere, c.numero))}` : ''}` : ouverte ? '' : 'Terminée')), h('div', { class: 'seance-droite' }, plein.bouton)));
    if (base.lectureSeule) ecran.append(h('p', { class: 'message alerte-texte', role: 'alert' }, base.lectureSeule));
    if (erreur) ecran.append(h('p', { class: 'message alerte-texte qcm-erreur', role: 'alert', 'data-erreur-qcm': '' }, erreur));
    if (!annales.charge) ecran.append(h('p', { class: 'vide' }, 'Chargement…'));
    else if (q && r) vueCorrection(s, q, r, i!);
    else if (ouverte && q) vueQuestion(s, q);
    else if (ouverte) ecran.append(h('p', { class: 'vide' }, faites || s.qs.length ? 'Cette question n\'est plus dans le site.' : 'Plus aucune question dans cette séance.'), h('div', { class: 'qcm-bas' }, i! < s.qs.length - 1 ? bouton('Suivante', () => aller(i! + 1)) : null, bouton('Terminer', () => finir(), 'principal', { 'data-terminer': '' })));
    else vueBilan(s);
    dessinerFenetre(s, q, r);
    ajuste.mesurer();
    if (q) { if (!enPause()) reponses.reperer(); plein.ouvrir(id, { total: true, alertes: [base.lectureSeule ? 'lecture' : '', erreur ? `erreur ${erreurs}` : ''].filter(Boolean) }); } else plein.fermer();
  }
  const ajuste = ajusterQcm(ecran);
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const arrets = [surChangementQcm(() => { if (!gele) prudent.redessiner(); }), surChangementCours(prudent.redessiner), prudent.nettoyer];
  return {
    element: ecran,
    nettoyer: () => {
      vivant = false;
      arrets.forEach((f) => f());
      plein.nettoyer();
      ajuste.nettoyer();
      fermerGrande();
      oublierLot(sujet?.lot);
      reponses.suspendre();
      correction();
      document.removeEventListener('visibilitychange', surVisibilite);
      document.removeEventListener('pass-pause', surVisibilite);
      debloquer?.();
      // Ouverte sans rien cocher : aucune trace dans l'onglet.
      const s = reponses.seance(id);
      if (s && s.fin === null && !s.j && !quitteVersCours && !s.vues.length && !Object.keys(s.cas).length) void reponses.finir(id).catch((e) => consigner('séance de QCM', e));
      sauvegarde.seance(false);
    },
  };
}
