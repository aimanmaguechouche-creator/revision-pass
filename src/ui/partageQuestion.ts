// « Demander à Gemini ou Claude » (étape 7, cahier 2.4, « Approfondir ») : le texte de la question, et son image s'il y en a une, par le menu de partage de
// l'iPad. Aucun appel, aucune clé. Safari n'ouvre ce menu que dans le geste : tout est prêt avant le toucher, aucun `await` avant `share`.
export const fichierImage = (octets: Uint8Array, n: number): File => new File([octets as BlobPart], `question-${n}.png`, { type: 'image/png' });
export type RetourPartage = 'partage' | 'annule' | 'impossible';
export function partagerQuestion(texte: string, images: File[]): Promise<RetourPartage> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof nav.share !== 'function') return Promise.resolve('impossible');
  const avec: ShareData = { text: texte, files: images }, donnees: ShareData = images.length && nav.canShare?.(avec) ? avec : { text: texte };
  return nav.share(donnees).then(() => 'partage' as const, (e: unknown) => ((e as { name?: string } | null)?.name === 'AbortError' ? 'annule' as const : 'impossible' as const));
}
export const copierTexte = (texte: string): Promise<boolean> => (navigator.clipboard ? navigator.clipboard.writeText(texte).then(() => true, () => false) : Promise.resolve(false));
