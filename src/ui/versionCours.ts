// « Fiche principale » (domain/versions.ts). La fiche 2026-2027 l'est toute seule, dans toutes les matières, dès qu'elle est là. Sinon, en biostatistique, le
// prof reprend le cours de 2025-2026 ou celui de 2024-2025. Tant que je n'ai rien coché, la page du chapitre me laisse lire chaque année (l'année est dans
// l'adresse, rien n'est écrit). Ensuite, l'autre fiche n'est plus nulle part dans l'onglet Cours : je ne change que dans Réglages > « Mes cours et le Drive ».
// Seul mon choix est écrit.
import { arriveeRecente, ficheDe, fichePrincipale, phraseArrivee, texteArrivees, type Chapitre } from '../domain/chapitres';
import { dateCourte, routeChapitre } from '../domain/cours';
import { ANNEE_COURANTE, matiere } from '../domain/matieres';
import { ancreCours } from '../domain/routes';
import { chapitreMontre, chapitreRegarde, chapitres, dort, etatCours, surArriveeFiche } from '../services/cours';
import { cartesDe, cartesSous, cocherPrincipale, generationDe, surChangementFlashcards, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { caseCommande, repli as replier } from './briques';
import { h } from './dom';
import { icone } from './icones';
import { enregistrement, messageAnnulable, messageDiscret } from './enregistre';
import { enSavoirPlus } from './savoirPlus';

// « Fiche 2026-2027 arrivée : elle remplace 2025-2026 » : dit une fois, sans rien demander.
export const annoncerArrivees = (): void => surArriveeFiche((l) => messageDiscret(texteArrivees(l)));
// Cocher la fiche de cette année, avec « Annuler » pendant quelques secondes. Renvoie true si c'est enregistré.
export async function cocherFiche(c: Chapitre, version: string): Promise<boolean> {
  let annuler = (): Promise<boolean> => Promise.resolve(false);
  const ok = await enregistrement(cocherPrincipale(c, version).then((f) => { annuler = f; }), 'fiche principale');
  if (ok) messageAnnulable(`Fiche principale : ${version}`, () => enregistrement(annuler(), 'fiche principale'));
  return ok;
}
// 2026-2027 avait un autre numéro que l'ancienne fiche : ses cartes sont montrées avec celles de l'ancienne, mais elles sont rangées à part. Combien ?
const rangeesAPart = (c: Chapitre, vers: { version: string; numero: number }): number => (c.choix!.principale === ANNEE_COURANTE && vers.version !== ANNEE_COURANTE
  ? cartesSous(c.matiere, [...new Set([...(c.numeros ?? []), ...c.choix!.versions.map((v) => v.numero)])].filter((n) => n !== vers.numero && n !== c.numero && chapitreMontre(c.matiere, n) === c.numero)) : 0);
const actives = (c: Chapitre, numero: number): number => cartesDe(c.matiere, numero).filter((x) => x.etat === 'active').length;
// Ce que deviennent mes cartes des autres années si `vers` devient ma fiche principale : dit avant, une phrase par paquet. Rien pour celles qui
// dorment déjà, ni pour celles de l'ancienne fiche quand 2026-2027 l'actualise. Ma fiche principale disparue du site compte aussi.
function sommeils(c: Chapitre, vers: { version: string; numero: number }, si = 'Si tu passes à'): HTMLElement[] {
  const x = c.choix!;
  const toutes = [...x.versions, ...(x.absente ? [{ version: x.absente, numero: x.numeroChoisi! }] : [])];
  const aPart = rangeesAPart(c, vers);
  const paquets = [...new Set(toutes.map((v) => v.numero))].filter((n) => n !== vers.numero && !dort(c.matiere, n))
    .map((numero) => ({ n: actives(c, numero), annees: toutes.filter((v) => v.numero === numero).map((v) => v.version).join(' et '), revient: x.versions.some((v) => v.numero === numero) }));
  return [...paquets, { n: aPart, annees: ANNEE_COURANTE, revient: true }].flatMap(({ n, annees, revient }) => {
    if (!n) return [];
    const un = n === 1;
    const quand = revient ? 'si tu changes à nouveau' : 'quand cette fiche sera de nouveau dans le site et redeviendra ta fiche principale';
    return [h('p', { class: 'detail', 'data-sommeil': annees }, `${si} ${vers.version}, ${un ? 'ta carte' : `tes ${n} cartes`} de ${annees} ${un ? 'est mise' : 'sont mises'} en sommeil : ni ${un ? 'affichée' : 'affichées'}, ni à réviser, mais jamais ${un ? 'effacée. Elle revient' : 'effacées. Elles reviennent'} avec ${un ? 'son niveau et ses dates' : 'leur niveau et leurs dates'} ${quand}.`)];
  });
}
function memesCartes(c: Chapitre, de: { version: string; numero: number }, vers: { version: string; numero: number }): HTMLElement[] {
  const aPart = rangeesAPart(c, vers), n = actives(c, de.numero) - aPart;
  if (de.numero !== vers.numero || n <= 0) return [];
  return [h('p', { class: 'detail', 'data-memes-cartes': '' }, aPart
    ? `${n === 1 ? 'Ta dernière carte sert' : `Tes ${n} autres cartes servent`} aux deux années : rien ne change pour ${n === 1 ? 'elle' : 'elles'}.`
    : `${de.version} et ${vers.version} partagent les mêmes cartes et la même progression : rien ne change pour elles.`)];
}
// Des cours de ce chapitre sont dans le tableau de suivi (étape 12) : dit avant de changer de fiche.
function suivis(c: Chapitre): HTMLElement[] {
  const n = tableau.lignesDuChapitre(c).length;
  return n ? [h('p', { class: 'detail', 'data-cours-suivis': String(n) }, `${n > 1 ? `Tes ${n} cours suivis de ce chapitre gardent leurs J, leurs dates et leurs ressentis. Leurs` : 'Ton cours suivi de ce chapitre garde ses J, ses dates et ses ressentis. Ses'} pages sont retrouvées dans l'autre fiche ; en cas de doute, l'onglet Planning te demande.`)] : [];
}
// Une génération commencée sur une autre fiche que `numero` attend : dit, avec ce qui la fait repartir.
const generationsEnPause = (c: Chapitre, numero: number, reprise: string): HTMLElement[] => c.choix!.versions.filter((v) => v.numero !== numero && generationDe(c.matiere, v.numero)?.travail)
  .map((v) => h('p', { class: 'detail', 'data-generation-en-pause': v.version }, `La génération des flashcards de ${v.version} est en pause, ce qui est déjà fait est gardé : ${reprise}.`));

// ---- page du chapitre ------------------------------------------------------------------------------------------------------------
// Les phrases sur les cartes et les générations arrivent après la page (app rouverte ici) et changent avec elles : le reste n'est pas redessiné.
export function blocVersion(c: Chapitre): { element: HTMLElement; nettoyer: () => void } | null {
  const plus = { ouvert: false };
  const element = contenu(c, plus);
  if (!element) return null;
  const zone = h('div', {}, element);
  return { element: zone, nettoyer: surChangementFlashcards(() => {
    const neuf = contenu(c, plus)!;
    if (neuf.textContent !== zone.textContent) zone.replaceChildren(neuf);
  }) };
}
function contenu(c: Chapitre, plus: { ouvert: boolean }): HTMLElement | null {
  const x = c.choix;
  if (!x) return null;
  if (fichePrincipale(c)) { // rien à cocher : l'année est à côté du titre, et l'arrivée de 2026-2027 est rappelée quelques jours
    const a = arriveeRecente(c, etatCours().fichiersSuivis, Date.now());
    return a && h('p', { class: 'detail', 'data-fiche-arrivee': '' }, `${phraseArrivee(a, ` le ${dateCourte(new Date(a.date).toISOString())}`)}. En cas d'erreur de rangement : Réglages > Mes cours et le Drive > Fiches principales.`);
  }
  const box = h('input', { type: 'checkbox', 'data-cocher-fiche': '' });
  box.addEventListener('change', () => { box.blur(); void cocherFiche(c, c.version!).then((ok) => { if (!ok) box.checked = false; }); }); // lâchée tout de suite : la page peut se redessiner
  return h('section', { class: 'bloc-version', 'data-version-cours': c.version },
    x.absente ? h('p', { class: 'message alerte-texte', 'data-version-absente': '' }, `Ta fiche principale (${x.absente}) n'est plus dans le site. Ses cartes sont gardées. En attendant, tu peux lire ${x.versions.length > 1 ? 'les autres années' : `la fiche ${c.version}`}.`) : null,
    x.versions.length > 1 ? h('p', {}, h('strong', {}, 'Quelle fiche le prof reprend-il ?')) : null,
    h('div', { class: 'actions', role: 'group', 'aria-label': 'Année de la fiche' },
      ...(x.versions.length > 1 ? x.versions.map((v) => h('a', { class: 'bouton version', href: ancreCours(routeChapitre(chapitreRegarde(c.matiere, v.numero, v.version)!)), 'data-version': v.version, 'aria-current': v.version === c.version ? 'true' : undefined }, v.version)) : []),
      h('label', { class: 'bouton case-ligne' }, box, 'Fiche principale')),
    ...sommeils(c, { version: c.version!, numero: c.numero }, 'Si tu coches'),
    ...generationsEnPause(c, c.numero, 'elle reprend si tu coches cette fiche'),
    enSavoirPlus(plus, x.versions.length > 1
      ? 'Tu peux tout lire, rien n\'est encore choisi. Quand tu sais quelle fiche le prof reprend, affiche-la et coche la case : l\'autre ne sera plus montrée ici.'
      : 'Coche la case pour travailler avec cette fiche.'));
}

// ---- Réglages > « Mes cours et le Drive » : la petite fenêtre « Fiches principales » -----------------------------------------------------
// `ouvert` : le chapitre dont « Changer » est touché (montré seul, avec une flèche de retour) ; `ouvrir` le retient et redessine. `repli` : la liste des fiches remplacées.
export function fichesPrincipales(ouvert: string | null, ouvrir: (cle: string | null) => void, repli = { ouvert: false }): { resume: string; titre: string; contenu: HTMLElement[]; detail: boolean } {
  const tous = chapitres().filter((c) => c.choix);
  const nom = (c: Chapitre): string => `${ficheDe(c)}. ${c.titre}`;
  const actuelle = (c: Chapitre) => {
    const x = c.choix!, version = x.principale === ANNEE_COURANTE ? ANNEE_COURANTE : x.choisie!;
    return { version, numero: x.versions.find((v) => v.version === version)?.numero ?? x.numeroChoisi! };
  };
  const etat = (c: Chapitre): string => { const x = c.choix!; return x.absente ? ' (n\'est plus dans le site)' : x.principale === ANNEE_COURANTE && x.remplace ? ` (remplace ${x.remplace})` : ''; };
  const ligne = (c: Chapitre): HTMLElement => h('div', { 'data-fiche-principale': c.cle }, caseCommande({ nom: nom(c), sous: `${matiere(c.matiere)!.court} : ${actuelle(c).version}${etat(c)}` },
    bouton('Changer', () => ouvrir(c.cle), '', { 'data-changer-fiche': '', 'aria-label': `Changer la fiche principale de « ${c.titre} »` })), ...generationsEnPause(c, actuelle(c).numero, 'elle reprend si tu reviens à cette fiche'));
  const changer = (c: Chapitre): HTMLElement => {
    const x = c.choix!, neuve = x.principale === ANNEE_COURANTE, de = actuelle(c);
    const autres = x.versions.filter((v) => v.version !== de.version);
    const enCours = !x.absente && !!generationDe(c.matiere, de.numero)?.travail && autres.some((v) => v.numero !== de.numero);
    const passer = (v: string) => async (): Promise<void> => { if (await cocherFiche(c, v)) ouvrir(null); };
    return h('div', { class: 'fen-liste', role: 'group', 'aria-label': `Changer la fiche principale de « ${c.titre} »`, 'data-fiche-principale': c.cle },
      h('p', {}, 'Ta fiche principale : ', h('strong', {}, de.version), etat(c)),
      ...autres.flatMap((v) => [...sommeils(c, v), ...memesCartes(c, de, v)]),
      ...suivis(c),
      neuve ? h('p', { class: 'detail', 'data-retour-ancienne': '' }, `À faire seulement en cas d'erreur de rangement. Le site garde ensuite ton choix jusqu'à l'arrivée d'un nouveau fichier ${ANNEE_COURANTE}.`) : null,
      enCours ? h('p', { class: 'detail' }, `La génération de ses flashcards est en cours : elle se met en pause et reprendra si tu reviens à ${de.version}.`) : null,
      ...generationsEnPause(c, de.numero, 'elle reprend si tu reviens à cette fiche'),
      ...autres.map((v) => bouton(`Passer à ${v.version}`, passer(v.version), neuve ? 'large' : 'large accent', { 'data-passer-fiche': v.version })),
      bouton(x.absente ? 'Annuler' : `Garder ${de.version}`, () => ouvrir(null), 'large', { 'data-garder-fiche': '' }));
  };
  const miennes = tous.filter((c) => c.choix!.choisie && c.choix!.principale !== ANNEE_COURANTE);
  const remplacees = tous.filter((c) => c.choix!.principale === ANNEE_COURANTE);
  const sans = tous.filter((c) => !fichePrincipale(c) && !c.choix!.choisie);
  const resume = sans.length ? `${[...new Set(sans.map((c) => matiere(c.matiere)!.court.toLowerCase()))].join(', ')} : ${sans.length} à choisir` : miennes.length + remplacees.length ? `${miennes.length + remplacees.length} choisie${miennes.length + remplacees.length > 1 ? 's' : ''}` : 'aucune';
  const pauses = [...miennes, ...remplacees].filter((c) => generationsEnPause(c, actuelle(c).numero, '').length).length;
  const montre = [...miennes, ...remplacees].find((c) => c.cle === ouvert);
  if (montre) return { resume: pauses ? `${resume}, génération en pause` : resume, titre: nom(montre), contenu: [changer(montre)], detail: true };
  const deplier = remplacees.length ? replier('fiches-remplacees', `Remplacées par la fiche ${ANNEE_COURANTE} (${remplacees.length})`, repli.ouvert, (oui) => { repli.ouvert = oui; }, ...remplacees.map(ligne)) : null;
  const contenu: (HTMLElement | null)[] = [
    miennes.length ? h('div', { class: 'fen-liste' }, ...miennes.map(ligne)) : remplacees.length ? null : h('p', { class: 'vide' }, 'Aucune fiche principale cochée pour l\'instant.'),
    sans.length ? h('div', { class: 'fen-groupe', 'data-sans-fiche-principale': String(sans.length) }, h('h3', {}, 'Pas encore cochée'), h('p', { class: 'detail' }, 'À faire sur la page du chapitre.'),
      ...sans.map((c) => h('a', { class: 'case ouvre', href: ancreCours(routeChapitre(c)) }, h('span', { class: 'case-texte' }, h('span', { class: 'case-nom deux-lignes' }, nom(c)), h('small', {}, matiere(c.matiere)!.court)), icone('ChevronRight', 20)))) : null,
    deplier];
  return { resume: pauses ? `${resume}, génération en pause` : resume, titre: 'Fiches principales', detail: false, contenu: contenu.filter((x) => x !== null) };
}
