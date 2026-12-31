// Éléments des Réglages (docs/style.md, « Réglages ») : panneau, case, interrupteur, « − valeur + », grand état, petite fenêtre. Toutes les rubriques n'utilisent qu'eux.
import { garderBoutons } from './garderBoutons';
import { REGLAGES } from '../domain/reglages';
import { bouton } from './bouton';
import { h } from './dom';
import { fermerParEchap } from './echap';
import { icone } from './icones';
import { enSavoirPlus, replierTexte } from './savoirPlus';

type Attrs = Record<string, string | boolean | undefined>;
type Contenu = Node | string | null;

// ---- petites fenêtres : une seule ouverte à la fois ---------------------------------------------------------------------------------------------------------
// Leur contenu est toujours dans la page, prêt (les fichiers doivent partir dans le geste) ; fermée, une fenêtre est cachée et ne prend aucun appui.
let ouverte: string | null = null;
const ecoutes = new Set<(avant: string | null) => void>();
export const fenetreOuverte = (): string | null => ouverte;
export const surFenetre = (f: (avant: string | null) => void): (() => void) => { ecoutes.add(f); return () => ecoutes.delete(f); };
export function montrerFenetre(id: string | null): void {
  if (ouverte === id) return;
  const avant = ouverte;
  ouverte = id;
  hauteurs.clear();
  for (const f of [...ecoutes]) f(avant);
  let montree: HTMLElement | null = null;
  for (const e of document.querySelectorAll<HTMLElement>('[data-fenetre-reglage]')) { e.hidden = e.dataset.fenetreReglage !== id; if (!e.hidden) montree = e; }
  const d = document.querySelector<HTMLElement>(`[data-ouvre="${id ?? avant}"]`);
  if (montree) montree.querySelector<HTMLElement>('.fenetre')?.focus({ preventScroll: true }); else if (id === null) d?.focus({ preventScroll: true });
}
interface OptionsFenetre { id: string; titre: string; contenu: Contenu[]; retour?: () => void; fermer?: () => void }
export function fenetreReglage(o: OptionsFenetre): HTMLElement {
  const fermer = (): void => { montrerFenetre(null); o.fermer?.(); };
  const croix = h('button', { class: 'bouton icone', type: 'button', 'aria-label': 'Fermer', 'data-fermer-fenetre': '' }, icone('X', 20));
  croix.addEventListener('click', fermer);
  const retour = o.retour ? h('button', { class: 'bouton icone', type: 'button', 'aria-label': 'Retour', 'data-retour-fenetre': '' }, icone('ChevronLeft', 20)) : null;
  retour?.addEventListener('click', o.retour!);
  const boite = h('div', { class: 'fenetre fen', role: 'dialog', tabindex: '-1', 'aria-label': o.titre, 'data-fenetre': o.id }, h('div', { class: 'fenetre-haut' }, retour, h('h2', {}, o.titre), croix), h('div', { class: 'fenetre-corps' }, ...o.contenu));
  // Le voile ne ferme rien : un toucher à côté ne fait jamais perdre ce qui est tapé.
  const racine = h('div', { class: 'fenetre-etat-racine', 'data-fenetre-reglage': o.id, hidden: ouverte !== o.id }, h('div', { class: 'voile', 'data-voile': '' }), boite);
  fermerParEchap(racine, fermer);
  return racine;
}
// Redessiner sans remonter en haut de la fenêtre ouverte ; revenir d'un détail retrouve la liste où je l'ai laissée.
const hauteurs = new Map<string, number>();
export const remplacer = (zone: HTMLElement, ...enfants: Contenu[]): void => poser(zone, enfants, false);
// Pareil, mais les boutons qui n'ont pas changé restent les mêmes : pour une rubrique redessinée pendant que je m'en sers.
export const remplacerEnGardant = (zone: HTMLElement, ...enfants: Contenu[]): void => poser(zone, enfants, true);
function poser(zone: HTMLElement, enfants: Contenu[], garder: boolean): void {
  const y = (): HTMLElement | null => zone.querySelector<HTMLElement>('[data-fenetre-reglage]:not([hidden]) .fenetre-corps');
  const titreDe = (e: HTMLElement | null): string => e?.parentElement?.getAttribute('aria-label') ?? '';
  const avant = y();
  if (avant) hauteurs.set(titreDe(avant), avant.scrollTop);
  const neufs = enfants.filter((x): x is Node | string => x !== null);
  if (garder) garderBoutons(zone, neufs.filter((x): x is HTMLElement => x instanceof HTMLElement));
  zone.replaceChildren(...neufs);
  const apres = y();
  if (!apres) return;
  apres.scrollTop = hauteurs.get(titreDe(apres)) ?? 0;
  if (avant && titreDe(avant) !== titreDe(apres) && document.activeElement === document.body) apres.parentElement!.focus({ preventScroll: true });
}

// ---- explications -----------------------------------------------------------------------------------------------------------------------------------------
// Ce qui touche à mes données ou peut coûter de l'argent est écrit en entier ; pour le reste : une phrase, la suite derrière « En savoir plus ».
const TOUJOURS = new Set(['cle-gemini', 'cle-secours', 'copie-nommee', 'restaurer', 'importer', 'corbeille', 'corbeille-tableau', 'corbeille-tutorat', 'copie-stable', 'effacer-local', 'fichiers-disparus', 'google-client', 'google-methode']);
const reglage = (id: string) => REGLAGES.find((r) => r.id === id)!;
const deplies = new Map<string, { ouvert: boolean }>();
// `phrase` : une phrase choisie à la place de la première ; `plus` : ce qui s'ajoute derrière « En savoir plus ».
export function explication(id: string, phrase?: string, ...plus: (string | HTMLElement)[]): HTMLElement {
  const texte = reglage(id).explication;
  const i = TOUJOURS.has(id) ? -1 : texte.search(/[.!?] (?=[A-ZÀÉÊ0-9«])/);
  if (!deplies.has(id)) deplies.set(id, { ouvert: false });
  const suite = phrase ? texte : i < 0 ? '' : texte.slice(i + 2);
  return h('div', { class: 'fen-explication', 'data-reglage': id }, h('p', {}, phrase ?? (i < 0 ? texte : texte.slice(0, i + 1))), suite || plus.length ? enSavoirPlus(deplies.get(id)!, ...(suite ? [suite] : []), ...plus) : null);
}
// Aucune phrase en haut : tout est derrière « En savoir plus », en bas de la liste.
export const toutEnSavoirPlus = (id: string, ...plus: (string | HTMLElement)[]): HTMLElement => { if (!deplies.has(id)) deplies.set(id, { ouvert: false }); return h('div', { class: 'fen-explication', 'data-reglage': id }, enSavoirPlus(deplies.get(id)!, reglage(id).explication, ...plus)); };
// Un détail : une ligne par information. Ce qui est technique (nom du fichier, raison, façon de lire) est derrière « Détails techniques ».
export type Fait = [string, Contenu];
export const faits = (l: Fait[], attrs: Attrs = {}): HTMLElement => h('dl', { class: 'faits', ...attrs }, ...l.map(([nom, valeur]) => h('div', {}, h('dt', {}, nom), h('dd', {}, valeur))));
export function detailsTechniques(cle: string, l: Fait[]): HTMLElement { const id = `technique ${cle}`; if (!deplies.has(id)) deplies.set(id, { ouvert: false }); return replierTexte('Détails techniques', deplies.get(id)!, faits(l, { 'data-technique': '' })); }
export const groupe = (titre: string, ...x: Contenu[]): HTMLElement => h('section', { class: 'fen-groupe' }, h('h3', {}, titre), ...x);
// Un groupe replié : fermé, son contenu est caché pour de bon (aucun appui, rien pour VoiceOver).
export function repli(id: string, titre: string, ouvert: boolean, basculer: (oui: boolean) => void, ...x: Contenu[]): HTMLElement {
  const liste = h('div', { class: 'fen-liste', hidden: !ouvert }, ...x), d = h('details', { class: 'repli', 'data-repli': id, open: ouvert }, h('summary', {}, titre), liste);
  d.addEventListener('toggle', () => { liste.hidden = !d.open; basculer(d.open); });
  return d;
}
export const rien = (texte: string, attrs: Attrs = {}): HTMLElement => h('p', { class: 'vide', ...attrs }, texte);

// ---- panneaux et cases ------------------------------------------------------------------------------------------------------------------------------------
export const tuile = (nom: string, couleur: string, taille = 20): HTMLElement => h('span', { class: 'tu', style: `--k: ${couleur}`, 'aria-hidden': 'true' }, icone(nom, taille));
export const panneau = (titre: string | null, action: Node | null, ...x: Contenu[]): HTMLElement => h('section', { class: 'pan' }, titre === null ? null : h('div', { class: 'pan-tete' }, h('h3', {}, titre), action), ...x);
export const paire = (attrs: Attrs, ...x: Contenu[]): HTMLElement => h('div', { class: 'gr', ...attrs }, ...x);
interface Case { nom: string; sous?: Contenu; icone?: string; couleur?: string; tuile?: Node; attrs?: Attrs; classe?: string; etiquette?: string | null; classeNom?: string }
const texteCase = (o: Case): HTMLElement => h('span', { class: 'case-texte' }, h('span', { class: `case-nom ${o.classeNom ?? ''}`.trim() }, o.nom), o.sous ? h('small', {}, o.sous) : null);
// Ce qui attend une réponse de moi (« à vérifier ») : beige, jamais rouge (réservé aux erreurs et aux suppressions).
export const etiquette = (texte: string): HTMLElement => h('span', { class: 'etiquette-avis' }, texte);
const tuileCase = (o: Case): Node | null => o.tuile ?? (o.icone ? tuile(o.icone, o.couleur!) : null);
// Toute la case est le bouton. `ouvre` : la petite fenêtre qu'elle montre (chevron à droite).
export function caseBouton(o: Case & { ouvre?: string; detail?: boolean; appui?: () => void | Promise<unknown> }): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `case${o.ouvre || o.detail ? ' ouvre' : ''} ${o.classe ?? ''}`.trim(), ...(o.ouvre ? { 'data-ouvre': o.ouvre, 'aria-haspopup': 'dialog' } : {}), ...o.attrs }, tuileCase(o), texteCase(o), o.etiquette ? etiquette(o.etiquette) : null, o.ouvre || o.detail ? icone('ChevronRight', 20) : null);
  b.addEventListener('click', () => { void o.appui?.(); if (o.ouvre) montrerFenetre(o.ouvre); });
  return b;
}
// Une ligne de liste dans une petite fenêtre : le nom, une courte ligne, au plus une étiquette. La toucher ouvre le reste dans la même fenêtre, avec la flèche de retour.
export const caseListe = (o: Case, ouvrir: () => void): HTMLButtonElement => caseBouton({ ...o, classe: `ligne-liste ${o.classe ?? ''}`.trim(), detail: true, appui: ouvrir });
// Toucher un nom montre ou cache l'explication du réglage. `montrerExplication` : la montrer d'avance (résultat d'une recherche).
const expliquees = new Set<string>();
export const montrerExplication = (id: string): void => { expliquees.add(id); };
function expliquer(id: string, nom: string, sous: Contenu = null, classe = 'case-texte'): { bouton: HTMLElement; texte: HTMLElement } {
  const texte = h('p', { class: 'case-explication', id: `explication-${id}`, hidden: !expliquees.has(id) }, reglage(id).explication);
  const b = h('button', { type: 'button', class: classe, 'data-expliquer': id, 'aria-expanded': String(expliquees.has(id)), 'aria-controls': `explication-${id}` }, h('span', { class: 'case-nom' }, nom, h('span', { class: 'sr-seul' }, ' : explication')), sous ? h('small', {}, sous) : null);
  b.addEventListener('click', () => { const oui = !expliquees.has(id); if (oui) expliquees.add(id); else expliquees.delete(id); texte.hidden = !oui; b.setAttribute('aria-expanded', String(oui)); });
  return { bouton: b, texte };
}
// Le même geste sur le titre d'un panneau.
export function titreExplique(id: string, nom: string): [HTMLElement, HTMLElement] { const x = expliquer(id, nom, null, 'titre-explique'); return [h('h3', {}, x.bouton), x.texte]; }
export function panneauExplique(id: string, titre: string, ...x: Contenu[]): HTMLElement { const [t, e] = titreExplique(id, titre); return h('section', { class: 'pan', 'data-reglage': id }, h('div', { class: 'pan-tete' }, t), e, ...x); }
// Une case avec sa commande à droite. `reglage` : le nom montre son explication.
export function caseCommande(o: Case & { reglage?: string }, ...commandes: Contenu[]): HTMLElement {
  const x = o.reglage ? expliquer(o.reglage, o.nom, o.sous) : null;
  return h('div', { class: `case ${o.classe ?? ''}`.trim(), 'data-reglage': o.reglage, ...o.attrs }, tuileCase(o), x?.bouton ?? texteCase(o), ...commandes, x?.texte ?? null);
}
// « ? », « ! » et « : » ne passent jamais seuls à la ligne.
const insecable = (t: string): string => t.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
// Grand état d'une rubrique : ce qui est vrai maintenant, et une seule action.
export function grandEtat(o: { icone: string; couleur: string; titre: string; sous: Contenu; action: Node | null; reglage: string }): HTMLElement {
  const x = expliquer(o.reglage, insecable(o.titre), null, 'etat-titre');
  return h('section', { class: 'pan etat', 'data-reglage': o.reglage }, tuile(o.icone, o.couleur, 32), h('div', { class: 'etat-texte' }, x.bouton, h('span', { class: 'etat-sous' }, o.sous)), o.action, x.texte);
}
export const boutonFort = (texte: string, f: () => void | Promise<unknown>, attrs: Attrs = {}): HTMLButtonElement => bouton(texte, f, 'principal fort', attrs);
// Demande une confirmation juste sous la ligne touchée ; toucher de nouveau, ou tout nouveau dessin, l'annule.
export function demander(ligne: Element | null, question: string, oui: string, f: () => void | Promise<unknown>): void {
  const la = ligne?.nextElementSibling;
  if (la?.matches('[data-suppression]')) return la.remove();
  for (const x of document.querySelectorAll('[data-suppression]')) x.remove(); // une seule question à la fois
  const c = confirmation(question, oui, async () => { await f(); c.remove(); }, () => c.remove(), 'effacer-danger', { 'data-suppression': '' });
  ligne?.after(c);
  c.scrollIntoView({ block: 'nearest' });
}
export const corbeille = (nom: string, question: string, f: () => void | Promise<unknown>, oui = 'Supprimer'): HTMLButtonElement => { const b: HTMLButtonElement = bouton('', () => demander(b.closest('.plage, .case'), question, oui, f), 'icone poubelle', { 'aria-label': nom }); b.append(icone('Trash2', 20)); return b; };

// ---- commandes --------------------------------------------------------------------------------------------------------------------------------------------
// `changer` rend faux si ce n'est pas enregistré : l'interrupteur revient alors à sa place.
export function interrupteur(nom: string, coche: boolean, changer: (v: boolean) => Promise<boolean>, attrs: Attrs = {}): HTMLInputElement {
  const x = h('input', { type: 'checkbox', role: 'switch', class: 'interrupteur', checked: coche, 'aria-label': nom, ...attrs });
  x.addEventListener('change', () => { x.blur(); const v = x.checked; void changer(v).then((ok) => { if (!ok) x.checked = !v; }); });
  return x;
}
// Un bouton allumé ou éteint, à côté d'autres sur la même ligne. Pas enregistré : il revient à sa place.
export function boutonChoix(texte: string, nom: string, allume: boolean, changer: (v: boolean) => Promise<boolean>, attrs: Attrs = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'bouton-choix', 'aria-pressed': String(allume), 'aria-label': nom, ...attrs }, texte);
  const poser = (v: boolean): void => b.setAttribute('aria-pressed', String(v));
  b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; poser(v); void changer(v).then((ok) => { if (!ok) poser(!v); }); });
  return b;
}
interface Pas {
  nom: string; valeur: number | null; min: number; max: number; pas: number; entier?: boolean;
  texte: (n: number) => string; // « 3 h », « 15 min »
  unite?: string; // dit pendant la saisie : « en minutes »
  vide?: string; // ce que veut dire un champ vide (« illimité ») ; sans lui, une valeur est obligatoire
  refus?: (n: number) => string | null; // une raison de plus de refuser (deux seuils à l'envers)
  poser: (n: number | null) => Promise<boolean>; // faux : pas enregistré
  large?: boolean;
}
// Appuis très rapides : la valeur demandée est gardée jusqu'à son enregistrement, même si la case est redessinée entre-temps.
const demandees = new Map<string, number | null>();
const affichees = new Map<string, (n: number | null) => void>();
// « − valeur + ». Toucher la valeur permet de la taper ; elle est enregistrée dès la frappe, et un nombre refusé ne reste jamais affiché.
export function pas(o: Pas): { element: HTMLElement; note: HTMLElement } {
  let garde = demandees.has(o.nom) ? demandees.get(o.nom)! : o.valeur;
  let sure = o.valeur; // la dernière valeur vraiment enregistrée : c'est elle qui revient après un échec
  const note = h('span', { class: 'note-pas', role: 'status' });
  const champ = h('input', { class: 'pas-champ', type: 'text', inputmode: o.entier === false ? 'decimal' : 'numeric', autocomplete: 'off', 'aria-label': o.nom, placeholder: o.vide });
  const lisible = h('b', { class: 'pas-texte', 'aria-hidden': 'true' });
  const bornes = `Entre ${String(o.min).replace('.', ',')} et ${o.max.toLocaleString('fr-FR')}`;
  const dire = (t: string, erreur = false): void => { note.textContent = t; note.classList.toggle('alerte-texte', erreur); };
  const montrer = (n: number | null): void => { garde = n; champ.value = n === null ? '' : String(n); lisible.textContent = n === null ? o.vide ?? '' : o.texte(n); };
  const probleme = (n: number): string | null => (n < o.min || n > o.max || Number.isNaN(n) || (o.entier !== false && !Number.isInteger(n)) ? `${bornes}.` : o.refus?.(n) ?? null);
  const enregistrer = (n: number | null): void => {
    garde = n;
    lisible.textContent = n === null ? o.vide ?? '' : o.texte(n);
    demandees.set(o.nom, n);
    void o.poser(n).then((ok) => {
      if (ok) sure = n;
      if (demandees.get(o.nom) !== n) return; // une demande plus récente suit
      demandees.delete(o.nom);
      if (!ok) affichees.get(o.nom)?.(sure);
    });
  };
  const lu = (): number | null => (champ.value.trim() === '' ? null : Number(champ.value.trim().replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')));
  champ.addEventListener('focus', () => { if (o.entier === false) champ.value = champ.value.replace('.', ','); champ.select(); dire(`${o.unite ? `${o.unite}, ` : ''}${bornes.toLowerCase()}`); });
  champ.addEventListener('input', () => {
    const n = lu();
    if (n === null) { dire(o.vide ? `Vide : ${o.vide}` : `${bornes}.`, !o.vide); return; } // enregistré en quittant le champ : je suis peut-être en train de retaper
    const p = probleme(n);
    dire(p ?? '', p !== null);
    if (p === null && n !== garde) enregistrer(n);
  });
  champ.addEventListener('blur', () => {
    const n = lu(), p = n === null ? (o.vide ? null : `${bornes}.`) : probleme(n);
    if (p !== null) dire(`${p} Valeur précédente gardée.`, true); else { dire(''); if (n !== garde) enregistrer(n); }
    montrer(garde);
  });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });
  const aller = (sens: 1 | -1) => (): void => {
    const de = garde ?? (sens > 0 ? o.min : o.max), cran = de / o.pas, proche = Math.round(cran);
    const k = Math.abs(cran - proche) < 1e-6 ? proche + sens : sens > 0 ? Math.ceil(cran) : Math.floor(cran);
    const n = garde === null ? Math.max(o.min, o.pas) : Math.min(o.max, Math.max(o.min, Math.round(k * o.pas * 100) / 100));
    if (garde === null && sens < 0) return;
    const p = probleme(n);
    if (p !== null || n === garde) return dire(p ?? `${bornes}.`, true);
    dire('');
    enregistrer(n);
    champ.value = String(n);
  };
  const signe = (texte: string, nom: string, sens: 1 | -1): HTMLElement => { const b = h('button', { type: 'button', 'data-pas': nom }, h('span', { 'aria-hidden': 'true' }, texte), h('span', { class: 'sr-seul' }, `${nom} : ${o.nom}`)); b.addEventListener('click', aller(sens)); return b; };
  montrer(garde);
  affichees.set(o.nom, montrer);
  return { element: h('div', { class: `pas${o.large ? ' large' : ''}` }, signe('−', 'Moins', -1), h('span', { class: 'pas-valeur' }, champ, lisible), signe('+', 'Plus', 1)), note };
}
// La petite ligne d'une case avec « − valeur + » : le texte habituel, remplacé par les bornes ou un refus.
export const sousPas = (texte: string, note: HTMLElement): Node => h('span', { class: 'sous-pas' }, h('span', { class: 'sous-fixe' }, texte), note);
export function casePas(o: Case & { reglage?: string }, p: Pas): HTMLElement {
  const x = pas(p);
  return caseCommande({ ...o, sous: sousPas(typeof o.sous === 'string' ? o.sous : '', x.note) }, x.element);
}

// « Valeurs par défaut », toujours avec confirmation. `remettre` rend vrai si quelque chose a changé.
export function valeursParDefaut(remettre: () => Promise<boolean>, etat: HTMLElement): HTMLElement {
  const zone = h('div', { class: 'defaut' });
  const repos = (): void => zone.replaceChildren(bouton('Valeurs par défaut', demander));
  const demander = (): void => {
    etat.textContent = '';
    zone.replaceChildren(h('span', { class: 'defaut-question' }, 'Remettre ces réglages à leur valeur par défaut ? Tes données ne sont pas touchées.'),
      bouton('Confirmer', () => { repos(); return remettre().then((change) => {
        etat.textContent = change ? 'Réglages remis à leur valeur par défaut. Tes données n\'ont pas été touchées.' : 'Aucun réglage modifié ici : rien à remettre. Tes données n\'ont pas été touchées.';
      }).catch(() => { etat.textContent = 'Réglages non enregistrés : réessaie.'; }); }, 'accent'), bouton('Annuler', repos));
  };
  repos();
  return zone;
}

// Une question avant ce qui efface, remplace ou retire : toujours visible, jamais derrière un autre appui.
export function confirmation(question: string, oui: string, f: () => void | Promise<unknown>, non: () => void, classe = 'accent', attrs: Attrs = {}): HTMLElement {
  return h('div', { class: 'confirmation', role: 'alertdialog', ...attrs }, h('p', {}, question), h('div', { class: 'actions' }, bouton(oui, f, classe), bouton('Annuler', non)));
}
