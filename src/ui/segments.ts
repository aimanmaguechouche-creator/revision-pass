// Choix à segments et puces de matière (docs/style.md). Un seul segment ou une seule puce est choisi ; le toucher appelle `choisir`.
import { MATIERES, type IdMatiere } from '../domain/matieres';
import { h } from './dom';
import { icone } from './icones';
import { couleurDe, iconeDeMatiere } from './tuile';

export interface Segment<T extends string> { valeur: T; texte: string; nombre?: number | string; attrs?: Record<string, string> }
export function segments<T extends string>(options: Segment<T>[], valeur: T, choisir: (v: T) => void, nom: string, attrs: Record<string, string> = {}): HTMLElement {
  const boites = options.map((o) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(o.valeur === valeur), 'data-segment': o.valeur, ...o.attrs }, o.texte, o.nombre !== undefined ? h('span', { class: 'nb' }, String(o.nombre)) : null);
    b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') === 'true') return; for (const x of boites) x.setAttribute('aria-pressed', String(x === b)); choisir(o.valeur); });
    return b;
  });
  return h('div', { class: 'segments', role: 'group', 'aria-label': nom, ...attrs }, ...boites);
}

export const NOM_PUCE: Record<IdMatiere, string> = { biomarqueurs: 'Biomarqueurs', biostat: 'Biostat', biophysique: 'Biophysique', reproduction: 'Reproduction', bca: 'BioCell', 'anat-abdomen': 'Abdomen', 'anat-tronc': 'Tronc', 'anat-tete': 'Tête et cou' };
// `nombres` : un petit nombre à côté du nom (cartes à revoir, cours). `avecToutes` : une puce « Toutes » en tête (valeur `null`).
export function pucesMatieres(choisie: IdMatiere | null, choisir: (m: IdMatiere | null) => void, o: { avecToutes?: boolean; nombres?: Partial<Record<IdMatiere, number>>; seulement?: IdMatiere[] } = {}): HTMLElement {
  const liste: (IdMatiere | null)[] = [...(o.avecToutes ? [null] : []), ...MATIERES.map((m) => m.id).filter((m) => !o.seulement || o.seulement.includes(m))];
  const boites = liste.map((m) => {
    const b = h('button', { type: 'button', class: `puce-matiere ${m ? couleurDe(m) : 'toutes'}`, 'aria-pressed': String(m === choisie), 'data-puce-matiere': m ?? 'toutes' }, m ? icone(iconeDeMatiere(m), 20) : null, m ? NOM_PUCE[m] : 'Toutes',
      m && o.nombres?.[m] !== undefined ? h('span', { class: 'nb' }, String(o.nombres[m])) : null);
    b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') === 'true') return; for (const x of boites) x.setAttribute('aria-pressed', String(x === b)); choisir(m); });
    return b;
  });
  return h('div', { class: 'puces-matieres', role: 'group', 'aria-label': 'Matière' }, ...boites);
}
