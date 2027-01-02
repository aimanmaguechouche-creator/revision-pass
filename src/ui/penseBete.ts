// Le pense-bête de l'accueil (étape 15) : mes notes, les alertes, la fenêtre d'une note et la fenêtre « Pense-bête ». Les alertes viennent de
// ui/sourcesAlertes.ts et de domain/alertes.ts ; les notes ne s'écrivent que par services/postit.ts. Rien n'est calculé ici.
import { surAccueil, type Alerte } from '../domain/alertes';
import { dateEnGras, LONGUEUR_NOTE, type Note } from '../domain/postit';
import { dateLisible, isoDe, jourDe, jourRevision } from '../domain/revision';
import { base } from '../services/donnees';
import { consigner } from '../services/journal';
import { notes, tableau } from '../services/flashcards';
import type { NoteFaite } from '../services/postit';
import { fenetreDemain } from './coursDemain';
import { h } from './dom';
import { messageAnnulable, messageRefus } from './enregistre';
import { fenetreEtat } from './fenetreEtat';
import { deplacable } from './deplacer';
import { champDate } from './heure';
import { icone } from './icones';

type Quand = 'sans' | 'auj' | 'demain' | 'autre';
interface Saisie { avant: Note | null; texte: string; quand: Quand; iso: string; erreur: string | null; couleur: number }
// Gardés tant que l'app est ouverte : changer d'onglet ne perd pas ce qui est tapé.
let saisie: Saisie | null = null;
let tout = false; // la fenêtre « Pense-bête »
let demain = false; // la fenêtre « Cours de demain »
let faites: NoteFaite[] = [];
let erreurTout: string | null = null;

const majuscule = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());
export function dateNote(jour: number, auj: number): string {
  return jour === auj ? 'Aujourd\'hui' : jour === auj + 1 ? 'Demain' : majuscule(dateLisible(jour, { weekday: 'short', day: 'numeric', month: 'short' }));
}
const quandDe = (n: Note | null, auj: number): Quand => (!n || n.jour === null ? 'sans' : n.jour === auj ? 'auj' : n.jour === auj + 1 ? 'demain' : 'autre');
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const raison = (e: unknown): string => (e instanceof Error ? e.message : 'réessaie.');

export interface PenseBete { bloc: (alertes: Alerte[]) => HTMLElement; fenetres: (alertes: Alerte[]) => HTMLElement | null }

export function penseBete(d: { redessine: () => void; aller: (a: Alerte) => void }): PenseBete {
  const fermer = (): void => { saisie = null; tout = demain = false; erreurTout = null; d.redessine(); };
  const lireFaites = async (): Promise<void> => {
    try { faites = await notes.faites(); } catch (e) { consigner('pense-bête', e); }
    d.redessine();
  };
  const ouvrirNote = (n: Note | null): void => {
    const auj = tableau.aujourdhui(), quand = quandDe(n, auj);
    saisie = { avant: n, texte: n?.texte ?? '', quand, iso: n?.jour != null && quand === 'autre' ? isoDe(n.jour) : '', erreur: null, couleur: n?.couleur ?? notes.couleurProchaine() };
    d.redessine();
    document.querySelector<HTMLTextAreaElement>('[data-texte-note]')?.focus();
  };
  const ouvrirTout = (): void => { saisie = null; tout = true; erreurTout = null; d.redessine(); void lireFaites(); };

  // « Fait » : à la corbeille, avec « Annuler ».
  async function faite(n: Note, dire: (x: string) => void): Promise<void> {
    try {
      const cle = await notes.faite(n);
      if (!cle) return;
      saisie = null;
      messageAnnulable('Note faite', async () => { await remettre(cle, (x) => { dire(x); messageRefus(x); }); });
      if (tout) await lireFaites(); else d.redessine();
    } catch (e) { consigner('pense-bête', e); dire(`Pas enregistré : ${raison(e)}`); d.redessine(); }
  }
  async function remettre(cle: string, dire: (x: string) => void): Promise<void> {
    try {
      await notes.remettre(cle);
      if (tout) await lireFaites(); else d.redessine();
    } catch (e) { consigner('pense-bête', e); dire(`Pas enregistré : ${raison(e)}`); d.redessine(); }
  }
  // Appui long puis glisser : le nouvel ordre est enregistré ; refusé, l'ancien revient et c'est dit.
  async function ordonner(ids: string[] | null): Promise<void> {
    if (!ids) { d.redessine(); return; }
    try { if (!(await notes.ordonner(ids))) messageRefus('Ordre pas enregistré : le site est en lecture seule.'); }
    catch (e) { consigner('pense-bête', e); messageRefus(`Ordre pas enregistré : ${raison(e)}`); }
    d.redessine();
    if (tout) await lireFaites();
  }
  // « Fait » depuis la fenêtre d'une note : ce que je viens d'y corriger est enregistré d'abord, pour que « Faites » garde le bon texte.
  async function faiteDepuisFenetre(s: Saisie): Promise<void> {
    let n = s.avant!;
    const jour = jourDeSaisie(s);
    if (s.texte.trim() && jour !== undefined && (s.texte.trim() !== n.texte || jour !== n.jour)) {
      try {
        const r = await notes.modifier(n, s.texte, jour);
        if (r) s.avant = n = r;
      } catch (e) { consigner('pense-bête', e); s.erreur = `Pas enregistré : ${raison(e)}`; d.redessine(); return; }
    }
    await faite(n, (x) => { s.erreur = x; });
  }
  // Le jour choisi dans la fenêtre ; undefined : « Autre jour » sans date.
  function jourDeSaisie(s: Saisie): number | null | undefined {
    const auj = tableau.aujourdhui();
    return s.quand === 'sans' ? null : s.quand === 'auj' ? auj : s.quand === 'demain' ? auj + 1 : s.iso ? jourDe(s.iso) ?? undefined : undefined;
  }
  let envoi = false; // double appui
  async function valider(s: Saisie): Promise<void> {
    if (envoi) return;
    if (!s.texte.trim()) { if (!s.avant) { saisie = null; d.redessine(); } return; } // texte vide : rien n'est ajouté
    const jour = jourDeSaisie(s);
    if (jour === undefined) { s.erreur = 'Choisis une date, ou touche « Sans date ».'; d.redessine(); return; }
    envoi = true;
    try {
      const r = s.avant ? await notes.modifier(s.avant, s.texte, jour) : await notes.ajouter(s.texte, jour);
      if (r && saisie === s) saisie = null;
      else if (!r) s.erreur = 'Pas enregistré : le site est en lecture seule.';
    } catch (e) {
      consigner('pense-bête', e);
      s.erreur = `Pas enregistré : ${raison(e)}`; // la fenêtre reste ouverte, avec mon texte
    }
    envoi = false;
    d.redessine();
    if (tout) await lireFaites();
  }

  const mot = (n: Note, auj: number): HTMLElement => {
    const b = h('button', { type: 'button', class: `mot c${n.couleur}`, 'data-note': n.id }, h('span', {}, n.texte),
      n.jour === null ? null : h('small', { class: dateEnGras(n, auj) ? 'gras' : '', 'data-date-note': '' }, dateNote(n.jour, auj)));
    b.addEventListener('click', () => ouvrirNote(n));
    return b;
  };
  const alerte = (a: Alerte): HTMLElement => {
    const b = h('button', { type: 'button', class: `al${a.rouge ? ' rouge' : ''}`, 'data-alerte-genre': a.genre }, h('b', {}, a.titre), h('span', {}, a.detail));
    b.addEventListener('click', () => { tout = false; if (a.genre === 'demain') { demain = true; d.redessine(); } else d.aller(a); });
    return b;
  };

  function bloc(alertes: Alerte[]): HTMLElement {
    const auj = tableau.aujourdhui(), l = notes.toutes(), vues = surAccueil(alertes);
    const plus = h('button', { class: 'carre', type: 'button', 'aria-label': 'Ajouter une note', 'data-ajouter-note': '', ...verrou() }, icone('Plus', 20));
    plus.addEventListener('click', () => ouvrirNote(null));
    const voir = h('button', { class: 'lien-tout', type: 'button', 'data-tout-voir': '' }, vues.autres ? `+ ${vues.autres} autre${vues.autres > 1 ? 's' : ''}` : 'Tout voir');
    voir.addEventListener('click', ouvrirTout);
    return h('section', { class: 'grand acc-pense', 'data-pense-bete': '' },
      h('div', { class: 'acc-notes' }, h('div', { class: 'haut' }, h('h2', {}, 'Pense-bête'), plus),
        deplacable(h('div', { class: 'mots', 'data-defile-acc': 'notes', 'data-notes': String(l.length) }, ...l.map((n) => mot(n, auj))), '[data-note]', (ids) => { void ordonner(ids); })),
      h('div', { class: 'acc-alertes' }, h('div', { class: 'haut' }, h('h2', {}, 'Alertes'), voir),
        ...(vues.montrees.length ? vues.montrees.map(alerte) : [h('p', { class: 'detail', 'data-aucune-alerte': '' }, 'Rien à signaler')])));
  }

  function fenetreNote(s: Saisie): HTMLElement {
    const texte = h('textarea', { class: `post c${s.couleur}`, maxlength: String(LONGUEUR_NOTE), 'aria-label': 'Texte de la note', 'data-texte-note': '' }, s.texte);
    texte.addEventListener('input', () => { s.texte = texte.value; });
    const choix = ([['sans', 'Sans date'], ['auj', 'Aujourd\'hui'], ['demain', 'Demain'], ['autre', 'Autre jour']] as const).map(([v, nom]) => {
      const b = h('button', { type: 'button', class: `bouton${s.quand === v ? ' accent' : ''}`, 'aria-pressed': String(s.quand === v), 'data-quand': v }, nom);
      b.addEventListener('click', () => { s.quand = v; d.redessine(); });
      return b;
    });
    let date: HTMLInputElement | null = null;
    if (s.quand === 'autre') {
      date = champDate({ class: 'champ petit', value: s.iso, 'aria-label': 'Jour de la note' });
      date.addEventListener('change', () => { s.iso = date!.value; date!.blur(); });
    }
    const ok = h('button', { type: 'button', class: 'bouton accent', 'data-valider-note': '', ...verrou() }, s.avant ? 'Enregistrer' : 'Ajouter');
    ok.addEventListener('click', () => { void valider(s); });
    let fait: HTMLElement | null = null;
    if (s.avant) {
      fait = h('button', { type: 'button', class: 'bouton', 'data-note-faite': '', ...verrou() }, 'Fait');
      fait.addEventListener('click', () => { void faiteDepuisFenetre(s); });
    }
    return fenetreEtat(s.avant ? 'Note' : 'Nouvelle note', 'note', [texte,
      h('p', { class: 'detail' }, 'Pour quand ? (facultatif)'), h('div', { class: 'quand', role: 'group', 'aria-label': 'Pour quand ?' }, ...choix),
      h('div', { class: 'quand-date' }, date ?? ''),
      s.erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-note': '' }, s.erreur) : h('span', {}),
      h('div', { class: 'note-fin' }, fait ?? h('span', {}), ok)], fermer);
  }

  function fenetreTout(alertes: Alerte[]): HTMLElement {
    const auj = tableau.aujourdhui(), dire = (x: string): void => { erreurTout = x; };
    const rang = (n: Note, sous: string | null, geste: string, f: () => void, attrs: Record<string, string>): HTMLElement => {
      const b = h('button', { type: 'button', class: 'bouton', ...attrs, ...verrou() }, geste);
      b.addEventListener('click', f);
      const texte = h('span', {}, n.texte, sous ? h('small', {}, sous) : null);
      return h('div', { class: `rang c${attrs['data-remettre'] === undefined ? n.couleur : 'faite'}`, ...(attrs['data-faire-note'] ? { 'data-rang-note': n.id } : {}) }, h('i', { 'aria-hidden': 'true' }), texte, b);
    };
    const ouvrir = (n: Note): HTMLElement => {
      const x = rang(n, n.jour === null ? null : dateNote(n.jour, auj), 'Fait', () => { void faite(n, dire); }, { 'data-faire-note': n.id });
      const texte = x.querySelector('span')!;
      texte.setAttribute('role', 'button');
      texte.setAttribute('tabindex', '0');
      texte.addEventListener('click', () => ouvrirNote(n));
      return x;
    };
    const ecartee = (date: number): string => { const le = jourRevision(date), j = tableau.aujourdhui() - le; return j <= 0 ? 'Faite aujourd\'hui' : j === 1 ? 'Faite hier' : `Faite le ${dateLisible(le, { day: 'numeric', month: 'long' })}`; };
    const l = notes.toutes();
    return fenetreEtat('Pense-bête', 'pense-bete', [
      erreurTout ? h('p', { class: 'message alerte-texte', role: 'alert' }, erreurTout) : h('span', {}),
      h('h3', {}, 'Mes notes'), l.length ? deplacable(h('div', { class: 'rangs' }, ...l.map(ouvrir)), '[data-rang-note]', (ids) => { void ordonner(ids); }) : h('p', { class: 'detail' }, 'Aucune note.'),
      h('h3', {}, 'Alertes'), alertes.length ? h('div', { class: 'al-grille' }, ...alertes.map(alerte)) : h('p', { class: 'detail' }, 'Rien à signaler'),
      h('h3', {}, 'Faites, gardées 30 jours'), ...(faites.length ? faites.map((x) => rang(x.note, ecartee(x.date), 'Remettre', () => { void remettre(x.cle, dire); }, { 'data-remettre': x.note.id })) : [h('p', { class: 'detail' }, 'Aucune.')]),
    ], fermer);
  }

  return { bloc, fenetres: (alertes) => (saisie ? fenetreNote(saisie) : demain ? fenetreDemain(fermer) : tout ? fenetreTout(alertes) : null) };
}
