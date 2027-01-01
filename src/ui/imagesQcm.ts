// Les images d'une question (énoncé, données communes, figure, corrigé), découpées dans le PDF : partagées par les QCM et par la page « Options ».
import type { Zone } from '../domain/annales';
import type { FichierLu } from '../domain/questions';
import { consigner } from '../services/journal';
import { FichierChange, imagesDe } from '../services/qcm';
import { bouton } from './bouton';
import { h } from './dom';

// Un lot d'images gardé tant que la question reste la même : un redessin ne les fait pas clignoter. `octets` : leurs fichiers, pour le partage.
export interface LotImages { urls: string[]; octets: Uint8Array[]; vivant: () => boolean }
export const lotImages = (vivant: () => boolean): LotImages => ({ urls: [], octets: [], vivant });
export const oublierLot = (l: LotImages | null | undefined): void => l?.urls.forEach((u) => URL.revokeObjectURL(u));
// `partager` : ces images font partie de la question, elles partent avec « Demander à Gemini ou Claude ».
export function zonesEnImages(lot: LotImages, source: FichierLu | undefined, zones: readonly Zone[], quoi: string, o: { petit?: boolean; partager?: boolean } = {}): { element: HTMLElement; pret: Promise<void> } {
  const boite = h('div', { class: `qcm-images${o.petit ? ' figure' : ''}`, 'data-images': quoi }, h('p', { class: 'detail' }, 'Image…'));
  if (!source) { boite.replaceChildren(h('p', { class: 'detail' }, 'Ce PDF n\'est plus suivi.')); return { element: boite, pret: Promise.resolve() }; }
  const charger = (): Promise<void> => imagesDe(source, zones).then((l) => {
    if (!lot.vivant()) return;
    if (o.partager) lot.octets.push(...l);
    boite.replaceChildren(...l.map((octets, i) => {
      const url = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
      lot.urls.push(url);
      return h('img', { src: url, alt: quoi, ...(o.petit ? { style: `max-width: min(100%, ${Math.round((zones[i]!.x1 - zones[i]!.x0) * 1.6)}px)` } : {}) });
    }));
  }).catch((e) => {
    if (!(e instanceof FichierChange)) consigner('image d\'une question', e);
    if (lot.vivant()) boite.replaceChildren(h('p', { class: 'message alerte-texte' }, e instanceof Error && e.message ? e.message : 'Image impossible à afficher.'), bouton('Réessayer', () => void charger(), 'petit'));
  });
  return { element: boite, pret: charger() };
}
