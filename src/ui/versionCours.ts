// « Fiche principale » (biostatistique, domain/versions.ts) : le prof reprend le cours de 2025-2026 ou celui de 2024-2025. Tant que je n'ai rien
// coché, la page du chapitre me laisse lire chaque année (l'année est dans l'adresse, rien n'est écrit). Une fois la case cochée, l'autre fiche n'est
// plus nulle part dans l'onglet Cours : je ne change que dans Réglages > « Mes cours et le Drive ». Seul mon choix est écrit.
import { fichePrincipale, type Chapitre } from '../domain/chapitres';
import { routeChapitre } from '../domain/cours';
import { ancreCours } from '../domain/routes';
import { lireNumero } from '../domain/versions';
import { chapitreRegarde, chapitres, choisirVersion, dort } from '../services/cours';
import { cartesDe, generationDe, surChangementFlashcards } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, messageAnnulable } from './enregistre';

// Cocher la fiche de cette année, avec « Annuler » pendant quelques secondes. Renvoie true si c'est enregistré.
export async function cocherFiche(c: Chapitre, version: string): Promise<boolean> {
  let annuler = (): Promise<boolean> => Promise.resolve(false);
  const ok = await enregistrement(choisirVersion(c, version).then((f) => { annuler = f; }), 'fiche principale');
  if (ok) messageAnnulable(`Fiche principale : ${version}`, () => enregistrement(annuler(), 'fiche principale'));
  return ok;
}
const actives = (c: Chapitre, numero: number): number => cartesDe(c.matiere, numero).filter((x) => x.etat === 'active').length;
// Ce que deviennent mes cartes des autres années si `vers` devient ma fiche principale : dit avant, une phrase par paquet. Rien pour celles qui
// dorment déjà. 2025-2026 et 2026-2027 ont le même numéro, donc les mêmes cartes. Ma fiche principale disparue du site compte aussi.
function sommeils(c: Chapitre, vers: { version: string; numero: number }, si = 'Si tu passes à'): HTMLElement[] {
  const x = c.choix!;
  const toutes = [...x.versions, ...(x.absente ? [{ version: x.absente, numero: x.numeroChoisi! }] : [])];
  return [...new Set(toutes.map((v) => v.numero))].filter((n) => n !== vers.numero && !dort(c.matiere, n)).flatMap((numero) => {
    const n = actives(c, numero);
    if (!n) return [];
    const annees = toutes.filter((v) => v.numero === numero).map((v) => v.version).join(' et ');
    const un = n === 1;
    const quand = x.versions.some((v) => v.numero === numero) ? 'si tu changes à nouveau' : 'quand cette fiche sera de nouveau dans le site et redeviendra ta fiche principale';
    return [h('p', { class: 'detail', 'data-sommeil': annees }, `${si} ${vers.version}, ${un ? 'ta carte' : `tes ${n} cartes`} de ${annees} ${un ? 'est mise' : 'sont mises'} en sommeil : ni ${un ? 'affichée' : 'affichées'}, ni à réviser, mais jamais ${un ? 'effacée. Elle revient' : 'effacées. Elles reviennent'} avec ${un ? 'son niveau et ses dates' : 'leur niveau et leurs dates'} ${quand}.`)];
  });
}
const memesCartes = (c: Chapitre, de: { version: string; numero: number }, vers: { version: string; numero: number }): HTMLElement[] => (de.numero === vers.numero && actives(c, de.numero)
  ? [h('p', { class: 'detail' }, `${de.version} et ${vers.version} partagent les mêmes cartes et la même progression : rien ne change pour elles.`)] : []);
// Une génération commencée sur une autre fiche que `numero` attend : dit, avec ce qui la fait repartir.
const generationsEnPause = (c: Chapitre, numero: number, reprise: string): HTMLElement[] => c.choix!.versions.filter((v) => v.numero !== numero && generationDe(c.matiere, v.numero)?.travail)
  .map((v) => h('p', { class: 'detail', 'data-generation-en-pause': v.version }, `La génération des flashcards de ${v.version} est en pause, ce qui est déjà fait est gardé : ${reprise}.`));

// ---- page du chapitre ------------------------------------------------------------------------------------------------------------
// Les phrases sur les cartes et les générations arrivent après la page (app rouverte ici) et changent avec elles : le reste n'est pas redessiné.
export function blocVersion(c: Chapitre): { element: HTMLElement; nettoyer: () => void } | null {
  const element = contenu(c);
  if (!element) return null;
  const zone = h('div', {}, element);
  return { element: zone, nettoyer: surChangementFlashcards(() => {
    const neuf = contenu(c)!;
    if (neuf.textContent !== zone.textContent) zone.replaceChildren(neuf);
  }) };
}
function contenu(c: Chapitre): HTMLElement | null {
  const x = c.choix;
  if (!x) return null;
  const principale = fichePrincipale(c);
  if (principale) {
    if (!x.proposee) return null; // une seule fiche : son année est à côté du titre
    const vers = x.versions.find((v) => v.version === x.proposee)!;
    return h('section', { class: 'bloc-version', 'data-version-cours': c.version, 'data-version-proposee': x.proposee },
      h('p', {}, h('strong', {}, `Une fiche ${x.proposee} est arrivée pour ce cours.`), ` Rien n'a changé : ta fiche principale est toujours ${principale}.`),
      ...sommeils(c, vers), ...memesCartes(c, { version: principale, numero: c.numero }, vers),
      h('div', { class: 'actions' }, bouton(`Passer à ${x.proposee}`, () => cocherFiche(c, x.proposee!), 'petit', { 'data-passer-version': '' }),
        bouton(`Garder ${principale}`, () => enregistrement(choisirVersion(c, principale), 'fiche principale'), 'petit', { 'data-garder-version': '' })));
  }
  const box = h('input', { type: 'checkbox', 'data-cocher-fiche': '' });
  box.addEventListener('change', () => { box.blur(); void cocherFiche(c, c.version!).then((ok) => { if (!ok) box.checked = false; }); }); // lâchée tout de suite : la page peut se redessiner
  return h('section', { class: 'bloc-version', 'data-version-cours': c.version },
    x.absente ? h('p', { class: 'message alerte-texte', 'data-version-absente': '' }, `Ta fiche principale (${x.absente}) n'est plus dans le site. Ses cartes sont gardées. En attendant, tu peux lire ${x.versions.length > 1 ? 'les autres années' : `la fiche ${c.version}`}.`) : null,
    h('div', { class: 'actions', role: 'group', 'aria-label': 'Année de la fiche' },
      ...(x.versions.length > 1 ? x.versions.map((v) => h('a', { class: 'bouton version', href: ancreCours(routeChapitre(chapitreRegarde(c.matiere, v.numero, v.version)!)), 'data-version': v.version, 'aria-current': v.version === c.version ? 'true' : undefined }, v.version)) : []),
      h('label', { class: 'case-ligne' }, box, 'Fiche principale')),
    h('p', { class: 'detail' }, x.versions.length > 1
      ? 'Tu peux tout lire, rien n\'est encore choisi. Quand tu sais quelle fiche le prof reprend, affiche-la et coche la case : l\'autre ne sera plus montrée ici.'
      : 'Coche la case pour travailler avec cette fiche.'),
    ...sommeils(c, { version: c.version!, numero: c.numero }, 'Si tu coches'),
    ...generationsEnPause(c, c.numero, 'elle reprend si tu coches cette fiche'));
}

// ---- Réglages > « Mes cours et le Drive » : la liste « Fiches principales » -----------------------------------------------------------
// `ouvert` : le chapitre dont « Changer » est touché ; `ouvrir` le retient et redessine la rubrique.
export function listeFichesPrincipales(ouvert: string | null, ouvrir: (cle: string | null) => void): HTMLElement {
  const tous = chapitres().filter((c) => c.choix);
  const nom = (c: Chapitre): string => `${lireNumero(c.numero).fiche}. ${c.titre}`;
  const lignes = tous.filter((c) => c.choix!.choisie).map((c) => {
    const x = c.choix!;
    const actuelle = { version: x.choisie!, numero: x.versions.find((v) => v.version === x.choisie)?.numero ?? x.numeroChoisi! };
    const autres = x.versions.filter((v) => v.version !== x.choisie);
    const enCours = !x.absente && !!generationDe(c.matiere, actuelle.numero)?.travail && autres.some((v) => v.numero !== actuelle.numero);
    const passer = (version: string) => async (): Promise<void> => { if (await cocherFiche(c, version)) ouvrir(null); };
    return h('li', { 'data-fiche-principale': c.cle }, h('span', {}, `${nom(c)} : `, h('strong', {}, x.choisie!), x.absente ? ' (n\'est plus dans le site)' : ''), ' ',
      ouvert === c.cle
        ? h('div', { class: 'encadre', role: 'group', 'aria-label': `Changer la fiche principale de « ${c.titre} »` },
          ...autres.flatMap((v) => [...sommeils(c, v), ...memesCartes(c, actuelle, v)]),
          enCours ? h('p', { class: 'detail' }, `La génération de ses flashcards est en cours : elle se met en pause et reprendra si tu reviens à ${x.choisie}.`) : null,
          h('div', { class: 'actions' }, ...autres.map((v) => bouton(`Passer à ${v.version}`, passer(v.version), 'accent', { 'data-passer-fiche': v.version })),
            bouton(x.absente ? 'Annuler' : `Garder ${x.choisie}`, () => ouvrir(null), '', { 'data-garder-fiche': '' })))
        : bouton('Changer', () => ouvrir(c.cle), 'petit', { 'data-changer-fiche': '', 'aria-label': `Changer la fiche principale de « ${c.titre} »` }),
      ...generationsEnPause(c, actuelle.numero, 'elle reprend si tu reviens à cette fiche'));
  });
  const sans = tous.filter((c) => !c.choix!.choisie);
  return h('div', {},
    lignes.length ? h('ul', { class: 'liste-simple' }, ...lignes) : h('p', { class: 'vide' }, 'Aucune fiche principale cochée pour l\'instant.'),
    sans.length ? h('p', { class: 'detail', 'data-sans-fiche-principale': String(sans.length) }, 'Pas encore cochée, à faire sur la page du chapitre : ',
      ...sans.flatMap((c, i) => [i ? ', ' : '', h('a', { class: 'lien', href: ancreCours(routeChapitre(c)) }, nom(c))]), '.') : null);
}
