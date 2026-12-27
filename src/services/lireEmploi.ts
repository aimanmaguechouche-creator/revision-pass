// Lire un PDF d'emploi du temps choisi sur l'iPad (étape 13 bis). Rien n'est envoyé ni gardé : seuls les cours lus vont dans la base, après l'aperçu.
import { CONSIGNE_EMPLOI, ErreurEmploi, lireEmploi, luDepuisGemini, lusEnsemble, SCHEMA_EMPLOI, type Lu, type PageTexte } from '../domain/emploiDuTemps';
import { gemini } from './cours';
import { enBase64 } from './gemini';
import { consigner } from './journal';
import { lirePositions, pageEnJpeg } from './pdf';
import { ouvrirPdf } from './pdfjs';

const TAILLE_MAX = 30 * 1024 * 1024, PAGES_MAX = 12; // un emploi du temps a deux pages : au-delà, c'est un autre document
export type Rate = { nom: string; message: string; gemini: boolean }; // gemini : la lecture par Gemini peut être essayée
export type Resultat = { nom: string; lu: Lu } | Rate;

async function avecPdf<T>(f: File, faire: (doc: Awaited<ReturnType<typeof ouvrirPdf>>['doc']) => Promise<T>): Promise<T> {
  if (f.size > TAILLE_MAX) throw new ErreurEmploi('Ce fichier est trop gros pour un emploi du temps.');
  const octets = new Uint8Array(await f.arrayBuffer());
  if (!new TextDecoder('latin1').decode(octets.subarray(0, 1024)).includes('%PDF-')) throw new ErreurEmploi('Ce fichier n\'est pas un PDF.');
  const { doc, fermer } = await ouvrirPdf(octets);
  try {
    if (doc.numPages > PAGES_MAX) throw new ErreurEmploi('Ce PDF a trop de pages : ce n\'est pas un emploi du temps.');
    return await faire(doc);
  } finally { await fermer().catch(() => undefined); }
}
export async function lireFichier(f: File): Promise<Resultat> {
  let ouvert = false;
  try {
    const lu = await avecPdf(f, async (doc) => {
      ouvert = true;
      const pages: PageTexte[] = [];
      for (let n = 1; n <= doc.numPages; n++) pages.push(await lirePositions(doc, n));
      return lireEmploi(pages);
    });
    return { nom: f.name, lu };
  } catch (e) {
    if (e instanceof ErreurEmploi) return { nom: f.name, message: e.message, gemini: ouvert };
    consigner('emploi du temps', new Error('PDF impossible à ouvrir')); // jamais le nom du fichier
    return { nom: f.name, message: /password/i.test(e instanceof Error ? `${e.name} ${e.message}` : '') ? 'Ce PDF est protégé par un mot de passe.' : navigator.onLine === false ? 'Le lecteur de PDF n\'est pas encore sur l\'iPad : réessaie avec le réseau.' : 'Ce PDF est abîmé ou illisible : télécharge-le de nouveau.', gemini: false };
  }
}
export async function lireAvecGemini(f: File): Promise<Resultat> {
  try {
    const lu = await avecPdf(f, async (doc) => {
      const l: Lu[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const jpeg = new Uint8Array(await (await pageEnJpeg(doc, n, 2200)).arrayBuffer());
        l.push((await gemini.generer<Lu>({ tache: 'lecture-page', priorite: 1, consigne: CONSIGNE_EMPLOI, parties: [{ inlineData: { mimeType: 'image/jpeg', data: enBase64(jpeg) } }], schema: SCHEMA_EMPLOI, verifier: luDepuisGemini, extraction: true, contexte: 'emploi du temps' })).resultat);
      }
      return lusEnsemble(l);
    });
    return { nom: f.name, lu };
  } catch (e) {
    return { nom: f.name, message: e instanceof Error ? e.message : 'Gemini n\'a pas pu lire ce PDF.', gemini: true };
  }
}
