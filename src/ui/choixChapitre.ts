// Choisir la matière et le chapitre d'un cours (étape 13 bis) : « Changer ce cours » et l'aperçu d'un import. TOUS les chapitres de la matière, dans une liste
// qui défile, avec une recherche ; ceux déjà vus sont signalés, et la partie suivante est proposée. Un seul endroit, pour les deux écrans.
import { rangDe, trouverChapitre, type Chapitre } from '../domain/chapitres';
import type { Remplacement } from '../domain/emploi';
import type { IdMatiere } from '../domain/matieres';
import { sansAccents } from '../domain/reglages';
import { chapitreMontre, chapitres } from '../services/cours';
import { tableau } from '../services/flashcards';
import { h } from './dom';
import { icone } from './icones';
import { nomChap } from './nomChapitre';
import { pucesMatieres, segments } from './segments';
import { couleurDe } from './tuile';

const AUTRE = 'autre';
export interface ChoixCours { m: IdMatiere | null; cle: string; p: number | null; titre: string; cherche: string } // cle : celle d'un chapitre, ou « autre » (titre libre)
export const choixDe = (m: IdMatiere | null, r: Remplacement | null): ChoixCours => {
  const c = r?.m && r.c !== null ? trouverChapitre(chapitres(), r.m, chapitreMontre(r.m, r.c)) : undefined;
  return { m: r ? r.m : m, cle: c?.cle ?? (r ? AUTRE : ''), p: r?.p ?? null, titre: r && !c ? r.titre : '', cherche: '' };
};
const chapitreDe = (o: ChoixCours): Chapitre | undefined => chapitres().find((c) => c.cle === o.cle);
// Ce qui est choisi, ou `null` tant que ce n'est pas complet.
export function remplacementDe(o: ChoixCours): Remplacement | null {
  if (!o.m) return null;
  if (o.cle === AUTRE) return o.titre.trim() ? { m: o.m, c: null, p: null, titre: o.titre.trim() } : null;
  const c = chapitreDe(o);
  return c ? { m: o.m, c: c.numero, p: o.p, titre: `${c.titre}${o.p === null ? '' : ` (${o.p})`}` } : null;
}
export interface Vu { vu: boolean; parties: number[]; suivante: number | null } // `suivante` : la partie proposée ; null pour un chapitre d'une seule partie
export function dejaVu(c: Chapitre): Vu {
  const lignes = tableau.toutes().filter((l) => tableau.chapitreDe(l)?.cle === c.cle);
  if (c.parties.length < 2) return { vu: lignes.length > 0, parties: [], suivante: null };
  if (!lignes.length) return { vu: false, parties: [], suivante: c.parties[0]!.n };
  const { suite, situation: { pris, libres } } = tableau.proposer(c);
  const vues = new Set([...pris].map((k) => suite[k]!.morceau)), suivant = libres[0] ? suite[libres[0].de]!.morceau : c.parties.length - 1;
  return { vu: true, parties: c.parties.filter((_, i) => vues.has(i)).map((p) => p.n), suivante: c.parties[suivant]?.n ?? null };
}
const texteVu = (v: Vu): string | null => (!v.vu ? null : v.parties.length ? `partie${v.parties.length > 1 ? 's' : ''} ${v.parties.join(', ')} déjà vue${v.parties.length > 1 ? 's' : ''}` : 'déjà vu');

export const choixMatiere = (o: ChoixCours, redessine: () => void): HTMLElement => pucesMatieres(o.m, (m) => { Object.assign(o, { m, cle: '', p: null, titre: '', cherche: '' }); redessine(); });
export function choixChapitre(o: ChoixCours, redessine: () => void): HTMLElement {
  const liste = chapitres().filter((c) => c.matiere === o.m).sort((a, b) => rangDe(a) - rangDe(b)), choisi = chapitreDe(o);
  const rond = (oui: boolean): HTMLElement => h('span', { class: `rond-choix${oui ? ' oui' : ''}`, 'aria-hidden': 'true' }, icone('Check', 18));
  const rang = (cle: string, nom: string, sous: string | null, choisir: () => void): HTMLElement => {
    const b = h('button', { type: 'button', class: `choix-chapitre ${o.m ? couleurDe(o.m) : ''}`, role: 'radio', 'aria-checked': String(o.cle === cle), 'data-chapitre-choix': cle }, rond(o.cle === cle), h('span', { class: 'choix-textes' }, h('strong', {}, nom), sous ? h('span', { 'data-deja-vu': '' }, sous) : null));
    b.addEventListener('click', () => { choisir(); redessine(); });
    return h('li', { 'data-cherche': sansAccents(nom) }, b);
  };
  const lignes = [...liste.map((c) => { const v = dejaVu(c); return rang(c.cle, nomChap(c), texteVu(v), () => { if (o.cle !== c.cle) Object.assign(o, { cle: c.cle, p: v.suivante, titre: '' }); }); }),
    rang(AUTRE, 'Un autre titre', 'pas dans la liste : je l\'écris', () => { if (o.cle !== AUTRE) Object.assign(o, { cle: AUTRE, p: null }); })];
  const rien = h('p', { class: 'detail', hidden: true, 'data-aucun-chapitre': '' }, 'Aucun chapitre avec ce mot.');
  // Filtrée sur place, sans redessiner : le clavier reste ouvert. Le chapitre choisi et « Un autre titre » restent visibles.
  const filtrer = (): void => {
    const mots = sansAccents(o.cherche).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const l of lignes.slice(0, -1)) { const oui = mots.every((m) => l.dataset.cherche!.includes(m)); if (oui) n++; l.hidden = !oui && l.querySelector('[aria-checked="true"]') === null; }
    rien.hidden = n > 0 || !liste.length;
  };
  const cherche = h('input', { class: 'champ', type: 'search', value: o.cherche, placeholder: 'Chercher un chapitre', 'aria-label': 'Chercher un chapitre', autocomplete: 'off', 'data-cherche-chapitre': '' });
  cherche.addEventListener('input', () => { o.cherche = cherche.value; filtrer(); });
  filtrer();
  const titre = h('input', { class: 'champ', type: 'text', value: o.titre, placeholder: 'Titre du cours', 'aria-label': 'Titre du cours', maxlength: '120', autocomplete: 'off', 'data-titre-libre': '' });
  titre.addEventListener('input', () => { o.titre = titre.value; titre.dispatchEvent(new CustomEvent('choix', { bubbles: true })); });
  return h('div', { class: 'choix-cours' }, liste.length > 6 ? cherche : null, rien, h('ul', { class: 'liste-chapitres', role: 'radiogroup', 'aria-label': 'Chapitre', 'data-liste-chapitres': String(liste.length) }, ...lignes),
    choisi && choisi.parties.length > 1 ? h('div', { class: 'form-bloc' }, h('span', { class: 'champ-nom' }, 'Quelle partie ?'), segments(choisi.parties.map((p) => ({ valeur: String(p.n), texte: `Partie ${p.n}` })), String(o.p ?? ''), (v) => { o.p = Number(v); redessine(); }, 'Partie')) : null,
    o.cle === AUTRE ? titre : null);
}
