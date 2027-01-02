// Branchement de la lecture des annales (services/annales.ts) sur le reste du site, et images des questions pour l'onglet QCM.
import type { Zone } from '../domain/annales';
import { chapitresDepuisGemini, CONSIGNE_CHAPITRES, demandeChapitres, SCHEMA_CHAPITRES, type ChapitreConnu } from '../domain/chapitreQuestion';
import { aLieu, vuDe } from '../domain/emploi';
import { matiere, type IdMatiere } from '../domain/matieres';
import { choixDuModele, CONSIGNE_ANNALES, CONSIGNE_SERIES, pageDepuisGemini, pageSerieDepuisGemini, SCHEMA_ANNALES, SCHEMA_SERIES } from '../domain/scanAnnales';
import { JOURS_A_VENIR, type FichierLu } from '../domain/questions';
import { CONSIGNE_NUMEROS, demandeNumeros, numerosDepuisGemini, sansDouble, SCHEMA_NUMEROS } from '../domain/numerosAnnales';
import { CONSIGNE_REPONSES, demandeReponses, reponsesDepuisGemini, SCHEMA_REPONSES } from '../domain/reponseCorrige';
import { Annales, type Obstacle } from './annales';
import { chapitres, etatCours, gemini, surChangementCours } from './cours';
import { base, enregistrer, relireBientot, sauvegarde, surRestauration } from './donnees';
import { EDITION } from './espace';
import { emploi, etatFlashcards, generateur, pretAGenerer, qcmRegles, redessinerPlan, revision, surChangementFlashcards, tableau } from './flashcards';
import { QcmDuJ } from './qcmDuJ';
import { Reponses } from './reponses';
import { ErreurBase, type Op } from './base';
import { enBase64, ErreurGemini } from './gemini';
import { petitPuisGros } from './petitPuisGros';
import { estLeger, nomModele } from '../domain/modeles';
import { jetonActuel, lireEtatGoogle, surChangementGoogle } from './google';
import { consigner } from './journal';
import { lecture } from './lectureCours';
import { ErreurLecture } from './lecturePdf';
import { dessinerZone, lirePageAnnale, pageEnJpeg, type CodesAnnales } from './pdf';
import { ouvrirPdf } from './pdfjs';
import { garderAllume } from './veille';

const ecouteurs = new Set<() => void>();
export const surChangementQcm = (f: () => void): (() => void) => { ecouteurs.add(f); return () => ecouteurs.delete(f); };
const attendre = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

// Les chapitres de mes fiches d'une matière ; en biostatistique, les versions d'un même cours ne comptent qu'une fois.
export function chapitresConnus(m: IdMatiere): ChapitreConnu[] {
  const r = new Map<number, ChapitreConnu>();
  for (const c of chapitres()) if (c.matiere === m && c.titre) { const n = c.commun ?? c.numero; if (!r.has(n)) r.set(n, { n, titre: c.titre }); }
  return [...r.values()];
}
// Partagé par la lecture des PDF et par « Tout placer dans le cours » (services/faireQcm.ts).
export const placementQcm = {
  auto: (): boolean => EDITION === 'stable' && !!jetonActuel() && navigator.onLine !== false && !generateur.enCours,
  limite: EDITION === 'stable' ? null : 2,
  obstacle: (): Obstacle | null => (navigator.onLine === false ? 'hors-ligne' : !jetonActuel() ? 'session' : generateur.enCours ? 'flashcards' : !pretAGenerer() ? 'sauvegarde' : null),
  attend: (e: unknown): boolean => e instanceof ErreurGemini && !['refus', 'invalide', 'tronquee'].includes(e.code),
  arret: (e: unknown): boolean => e instanceof ErreurLecture && e.code !== 'introuvable' && e.code !== 'incomplet',
  horloge: (): number => Date.now(),
  notifier: (): void => { garderAllume('annales', annales.etatTout()?.etat === 'lecture'); garderAllume('places', !!annales.placement?.enCours); ecouteurs.forEach((f) => f()); },
};
export const annales: Annales = new Annales({
  ...placementQcm,
  lire: () => base.lireTout('questions'),
  ecrire: enregistrer,
  fichiers: () => etatCours().fichiersSuivis,
  ouvrir: async (f) => {
    const { doc, ops, fermer } = await ouvrirPdf((await lecture.obtenir(f)).octets.slice());
    return { nb: doc.numPages, page: (n) => lirePageAnnale(doc, n, ops as CodesAnnales), jpeg: async (n) => new Uint8Array(await (await pageEnJpeg(doc, n)).arrayBuffer()), fermer };
  },
  gemini: async (jpeg, contexte, demande, serie, fort) => {
    const r = await gemini.generer({
      tache: 'lecture-page', ...choixDuModele(demande, !!fort), consigne: serie ? CONSIGNE_SERIES : CONSIGNE_ANNALES, schema: serie ? SCHEMA_SERIES : SCHEMA_ANNALES, extraction: true, contexte,
      parties: [{ inlineData: { mimeType: 'image/jpeg', data: enBase64(jpeg) } }], verifier: serie ? pageSerieDepuisGemini : pageDepuisGemini,
    });
    fort?.(nomModele(r.modele, etatCours().modelesDispo), r.niveau > 1);
    return r.resultat;
  },
  chapitres: chapitresConnus,
  ranger: async (m, connus, questions, demande) => (await gemini.generer({
    tache: 'rattachement', priorite: demande ? 1 : 4, consigne: CONSIGNE_CHAPITRES, schema: SCHEMA_CHAPITRES, extraction: true, contexte: `chapitre de ${questions.length} questions`,
    parties: [{ text: demandeChapitres(matiere(m)!.nom, connus, questions) }], verifier: (j) => chapitresDepuisGemini(j, connus, questions.length),
  })).resultat,
  // Le petit modèle d'abord, un meilleur pour ce qu'il n'a pas su (services/petitPuisGros.ts). Priorités 3 et 4 : jamais la clé payante.
  repondre: (pages, questions, demande) => petitPuisGros(questions.length, async (rangs, fort) => {
    const l = rangs.map((i) => questions[i]!), x = await gemini.generer({
      tache: 'corrige', priorite: demande ? 3 : 4, ...(fort ? { sansLeger: true } : { depart: 3 as const }), consigne: CONSIGNE_REPONSES, schema: SCHEMA_REPONSES, extraction: true, contexte: `réponses de ${l.length} questions dans un corrigé`,
      parties: [...pages.map((y) => ({ inlineData: { mimeType: 'image/jpeg', data: enBase64(y) } })), { text: demandeReponses(l) }], verifier: (j) => reponsesDepuisGemini(j, l),
    });
    return { r: x.resultat, leger: estLeger(x.modele) };
  }),
  associer: async (questions, corrections, demande) => sansDouble(await petitPuisGros(questions.length, async (rangs, fort) => {
    const l = rangs.map((i) => questions[i]!), x = await gemini.generer({
      tache: 'corrige', priorite: demande ? 3 : 4, ...(fort ? { sansLeger: true } : { depart: 3 as const }), consigne: CONSIGNE_NUMEROS, schema: SCHEMA_NUMEROS, extraction: true, contexte: `numéros de ${l.length} questions`,
      parties: [{ text: demandeNumeros(l, corrections) }], verifier: (j) => numerosDepuisGemini(j, l.length, corrections.length),
    });
    return { r: x.resultat, leger: estLeger(x.modele) };
  })),
  repondue: (id) => !reponses.charge || reponses.dernieres().has(id),
  inutile: (e) => e instanceof ErreurGemini && ['invalide', 'tronquee'].includes(e.code),
  voulus: () => {
    const auj = tableau.aujourdhui();
    return {
      suivi: tableau.toutes().map((l) => ({ m: l.m, titre: l.titre })),
      aVenir: emploi.tous().filter((c) => c.jour >= auj && c.jour <= auj + JOURS_A_VENIR && aLieu(c)).flatMap((c) => { const v = vuDe(c); return v.m && v.titre ? [{ m: v.m, titre: v.titre }] : []; }),
    };
  },
  relire: () => !!jetonActuel() && navigator.onLine !== false && !generateur.enCours,
  peutLire: () => pretAGenerer() && document.visibilityState === 'visible',
  pause: () => attendre(1500),
  journal: consigner,
});

// Mes réponses et mes séances de QCM (étape 7). Lues avant les annales : elles ne dépendent d'aucune lecture de PDF.
const ecrireReponses = async (ops: Op[]): Promise<void> => { if (base.lectureSeule) throw new ErreurBase('lecture-seule', base.lectureSeule); await enregistrer(ops); };
export const reponses: Reponses = new Reponses({
  lire: () => base.lireTout('reponses'),
  ecrire: ecrireReponses,
  question: (id) => annales.question(id),
  horloge: () => Date.now(),
  notifier: () => ecouteurs.forEach((f) => f()),
});

// Les QCM pendant un J.
export const qcmDuJ = new QcmDuJ({ revision: () => revision, reponses: () => reponses, tableau: () => tableau, question: (id) => annales.question(id), ecrire: ecrireReponses, horloge: () => Date.now() });

export async function demarrerQcm(): Promise<void> {
  const relireReponses = (): Promise<void> => reponses.recharger().catch((e) => { consigner('réponses aux QCM', e); relireBientot(e, () => void relireReponses()); });
  surRestauration(() => void relireReponses());
  await relireReponses();
  // Les QCM d'un J qui n'est plus à faire se finissent seuls. Et les J attendent que les questions soient lues (ou qu'elles ne puissent pas l'être).
  const rangerJ = (): void => { if (etatFlashcards().charge && annales.charge && !base.lectureSeule) void qcmDuJ.ranger().catch((e) => consigner('QCM d\'un J', e)); };
  surChangementFlashcards(rangerJ);
  setTimeout(qcmRegles, 15_000); // au plus tard : rien ne doit retenir le plan
  const relire = (): Promise<void> => annales.recharger().then(() => void annales.travailler()).catch((e) => { consigner('lecture des annales', e); relireBientot(e, () => void relire()); });
  const reprendre = (): void => { if (annales.charge) void annales.travailler(); };
  surRestauration(() => void relire());
  sauvegarde.surChangement(() => { if (sauvegarde.phase === 'pret' && !annales.enCours) reprendre(); });
  let fichiers = etatCours().fichiersSuivis;
  surChangementCours(() => { if (etatCours().fichiersSuivis !== fichiers) { fichiers = etatCours().fichiersSuivis; reprendre(); ecouteurs.forEach((f) => f()); } });
  surChangementFlashcards(() => { if (!generateur.enCours) reprendre(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (annales.charge) reprendre(); else void relire(); } });
  window.addEventListener('online', reprendre);
  surChangementGoogle(() => { if (lireEtatGoogle().etat === 'connecte') reprendre(); if (annales.etatTout()) ecouteurs.forEach((f) => f()); });
  window.addEventListener('offline', () => ecouteurs.forEach((f) => f()));
  setInterval(reprendre, 15 * 60_000); // pages scannées en attente d'un quota, fichier en échec : domain/questions.ts dit si c'est l'heure
  await relire();
  qcmRegles();
  rangerJ();
  // Une question lue, une réponse donnée : le nombre de questions des J et les scores sont à revoir.
  const etat = (): string => `${annales.charge} ${annales.version} ${reponses.charge} ${reponses.toutes().length} ${reponses.finies().length}`; // pas à chaque case cochée
  let vues = etat();
  surChangementQcm(() => { const n = etat(); if (n !== vues) { vues = n; redessinerPlan(); } });
}

// ---- une zone de page en image (sujet ou corrigé), sans filigrane, gardée dans le cache des images (recréable, jamais sauvegardé) ---------------------------
const LARGEUR = 1400; // deux fois la largeur d'affichage : net sur l'écran de l'iPad
interface ImageZone { id: string; cle: string; octets: Uint8Array }
const cleZone = (f: FichierLu, z: Zone): string => `${f.v}:${z.p}:${[z.x0, z.y0, z.x1, z.y1].map((n) => Math.round(n)).join(',')}:${LARGEUR}`;
let file: Promise<unknown> = Promise.resolve(); // un dessin à la fois : la mémoire des canvas de Safari est limitée (section 2.4)
export class FichierChange extends Error {}
export function imagesDe(f: FichierLu, zones: readonly Zone[]): Promise<Uint8Array[]> {
  const tache = file.catch(() => undefined).then(async () => {
    const r: (Uint8Array | null)[] = [];
    for (const z of zones) { const cle = cleZone(f, z), e = (await base.lire('cache-images', `annales:${f.f}:${cle}`).catch(() => undefined)) as unknown as ImageZone | undefined; r.push(e?.cle === cle && e.octets?.length ? e.octets : null); }
    if (r.every((x) => x)) return r as Uint8Array[];
    const suivi = etatCours().fichiersSuivis.find((x) => x.id === f.f);
    if (!suivi) throw new Error('Ce PDF n\'est plus dans la liste du Drive.');
    // Les places ont été relevées dans une version précise du PDF : sur une autre, l'image montrerait autre chose.
    if ((suivi.md5 ?? suivi.modifie) !== f.v) throw new FichierChange('Ce PDF vient d\'être remplacé sur le Drive : il sera relu, puis l\'image reviendra.');
    const pdf = await lecture.obtenir(suivi);
    if (pdf.ancienne) throw new FichierChange('La bonne version de ce PDF n\'est pas sur l\'iPad. Réessaie avec du réseau.');
    const { doc, ops, fermer } = await ouvrirPdf(pdf.octets.slice());
    try {
      for (const [i, z] of zones.entries()) {
        if (r[i]) continue;
        const canvas = await dessinerZone(doc, z, f.sans, ops as CodesAnnales, LARGEUR);
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
        canvas.width = 0; canvas.height = 0; // rend tout de suite la mémoire à Safari
        if (!blob) throw new Error('Image impossible à dessiner.');
        r[i] = new Uint8Array(await blob.arrayBuffer());
        const cle = cleZone(f, z);
        if (!base.lectureSeule) await base.ecrire([{ store: 'cache-images', put: { id: `annales:${f.f}:${cle}`, cle, octets: r[i]! } satisfies ImageZone as unknown as Record<string, unknown> }]).catch((e) => consigner('image d\'une question', e));
      }
    } finally {
      await fermer().catch(() => undefined);
    }
    return r as Uint8Array[];
  });
  file = tache.catch(() => undefined);
  return tache;
}
