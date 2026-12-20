// Lecture des fiches de l'onglet Cours : le PDF (cache « recréable » de l'iPad, puis Drive, puis copie d'archive) et l'aperçu
// d'un fond de schéma (cache des images, lui aussi jamais sauvegardé). Les vraies dépendances de `LecturePdf`.
import type { FichierSuivi } from '../domain/chapitres';
import { driveClient } from './cours';
import { base } from './donnees';
import { consigner } from './journal';
import { LecturePdf, type EntreeCachePdf } from './lecturePdf';
import { pageEnJpeg } from './pdf';
import { ouvrirPdf } from './pdfjs';

export const lecture = new LecturePdf({
  lireCache: async (id) => (await base.lire('cache-pdf', id)) as unknown as EntreeCachePdf | undefined,
  ecrireCache: async (e) => {
    if (base.lectureSeule) return; // base en lecture seule : la fiche s'ouvre, sans être gardée
    await base.ecrire([{ store: 'cache-pdf', put: e as unknown as Record<string, unknown> }]);
  },
  telecharger: (id) => driveClient.telecharger(id, 60_000),
  enLigne: () => navigator.onLine !== false,
  horloge: () => Date.now(),
  journal: consigner,
});

// ---- aperçu d'un fond de schéma -----------------------------------------------------------------------------------------------
const LARGEUR_APERCU = 360;
interface EntreeApercu { id: string; cle: string; octets: Uint8Array }
const cleApercu = (f: FichierSuivi): string => `${f.md5 ?? f.modifie}:${LARGEUR_APERCU}`;
let file: Promise<unknown> = Promise.resolve(); // un aperçu à la fois : la mémoire des canvas de Safari est limitée (section 2.4)

// Aperçu JPEG de la première page, gardé dans le cache des images. null : impossible pour l'instant (aucun message, l'icône reste).
export function apercuDuFond(f: FichierSuivi): Promise<Uint8Array | null> {
  const tache = file.then(async (): Promise<Uint8Array | null> => {
    try {
      const id = `apercu:${f.id}`;
      const deja = (await base.lire('cache-images', id)) as unknown as EntreeApercu | undefined;
      if (deja && deja.cle === cleApercu(f) && deja.octets?.length) return deja.octets;
      const pdf = await lecture.obtenir(f);
      const { doc, fermer } = await ouvrirPdf(pdf.octets.slice());
      let octets: Uint8Array;
      try {
        octets = new Uint8Array(await (await pageEnJpeg(doc, 1, LARGEUR_APERCU, 0.8)).arrayBuffer());
      } finally {
        await fermer().catch(() => undefined);
      }
      if (!base.lectureSeule) await base.ecrire([{ store: 'cache-images', put: { id, cle: cleApercu(f), octets } satisfies EntreeApercu as unknown as Record<string, unknown> }]).catch((e) => consigner('aperçu d\'un fond de schéma', e));
      return octets;
    } catch (e) {
      consigner('aperçu d\'un fond de schéma', e);
      return null;
    }
  });
  file = tache;
  return tache;
}
