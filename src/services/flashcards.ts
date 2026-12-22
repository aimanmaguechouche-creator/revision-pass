// Branchement des flashcards sur le site (étape 9) : cartes et générations relues depuis la base, réglages (niveau de détail,
// profil, relecture automatique), modifier / supprimer, reprise d'une génération interrompue, écran gardé allumé.
import { construireChapitres, type FichierSuivi } from '../domain/chapitres';
import { cleChapitre, detailAffiche, lireReglagesFlashcards, profilDe, reglagesFlashcardsParDefaut, texteReprise, type Carte, type Detail, type Generation, type ReglagesFlashcards } from '../domain/flashcards';
import { matiere, type IdMatiere } from '../domain/matieres';
import type { PageElements } from '../domain/texteFiche';
import type { Op } from './base';
import { etatCours, gemini, surChangementCours } from './cours';
import { base, enregistrer, sauvegarde, surRestauration } from './donnees';
import { Generateur, type DocumentOuvert } from './generation';
import { lireEtatGoogle, surChangementGoogle } from './google';
import { consigner } from './journal';
import { lecture } from './lectureCours';
import { ErreurLecture } from './lecturePdf';
import { lireElements, pageEnJpeg } from './pdf';
import { ouvrirPdf } from './pdfjs';

// ---- état en mémoire ---------------------------------------------------------------------------------------------------
let cartes = new Map<string, Carte>();
let generations = new Map<string, Generation>();
let reglages: ReglagesFlashcards = reglagesFlashcardsParDefaut();
let relecture = true;
let charge = false;
const ecouteurs = new Set<() => void>();
const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementFlashcards = (f: () => void): (() => void) => { ecouteurs.add(f); return () => ecouteurs.delete(f); };
export const etatFlashcards = () => ({ cartes: [...cartes.values()], generations, reglages, relecture, charge, enCours: generateur.enCours, detail: generateur.detail });
export const cartesDe = (m: IdMatiere, n: number): Carte[] => [...cartes.values()].filter((c) => c.matiere === m && c.chapitre === n);
export const generationDe = (m: IdMatiere, n: number): Generation | null => generations.get(cleChapitre(m, n)) ?? null;
export const pretAGenerer = (): boolean => charge && !base.lectureSeule && sauvegarde.phase === 'pret';

async function recharger(): Promise<void> {
  const valeur = async (id: string): Promise<unknown> => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur;
  cartes = new Map((await base.lireTout('flashcards')).map((c) => [c.id as string, c as unknown as Carte]));
  generations = new Map((await base.lireTout('generations')).map((g) => [g.id as string, g as unknown as Generation]));
  reglages = lireReglagesFlashcards(await valeur('flashcards'));
  relecture = ((await valeur('fonctions')) as { relectureCartes?: boolean } | undefined)?.relectureCartes !== false;
  charge = true;
  notifier();
}
async function ecrire(ops: Op[]): Promise<void> {
  await enregistrer(ops);
  for (const o of ops) {
    if ('vers' in o) { if (o.magasin === 'flashcards') cartes.delete(o.id as string); } else if ('put' in o) {
      if (o.store === 'flashcards') cartes.set(o.put.id as string, o.put as unknown as Carte);
      if (o.store === 'generations') generations.set(o.put.id as string, o.put as unknown as Generation);
    }
  }
  notifier();
}

// ---- cartes -----------------------------------------------------------------------------------------------------------------
// Modifier : ce que j'enregistre est tranché par moi, la carte n'est plus « douteuse » ni « à vérifier ».
export async function modifierCarte(id: string, recto: string, verso: string): Promise<void> {
  const c = cartes.get(id);
  if (!c) return;
  await ecrire([{ store: 'flashcards', put: { ...c, recto, verso, signe: null, raison: null, modifiee: Date.now() } }]);
}
export const supprimerCarte = (id: string): Promise<void> => ecrire([{ vers: 'corbeille', magasin: 'flashcards', id, date: Date.now() }]);
export interface CarteSupprimee { cle: string; carte: Carte; date: number }
export async function cartesSupprimees(): Promise<CarteSupprimee[]> {
  return (await base.lireTout('corbeille')).filter((c) => c.magasin === 'flashcards')
    .map((c) => ({ cle: c.id as string, carte: c.enregistrement as unknown as Carte, date: c.date as number })).sort((a, b) => b.date - a.date);
}
export async function restaurerCarte(cle: string): Promise<void> {
  const c = await base.lire('corbeille', cle);
  if (!c || !(await base.restaurerDeCorbeille(cle))) return;
  sauvegarde.apresModification();
  cartes.set(c.idOrigine as string, c.enregistrement as unknown as Carte);
  notifier();
}

// ---- réglages -----------------------------------------------------------------------------------------------------------------
// Un réglage à la fois, relu dans la base juste avant d'écrire : deux changements rapprochés ne s'écrasent pas.
let file: Promise<unknown> = Promise.resolve();
function changerReglage(id: 'flashcards' | 'fonctions', f: (valeur: unknown) => unknown): Promise<void> {
  const suite = file.then(async () => {
    const valeur = f(((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur);
    await ecrire([{ store: 'reglages', put: { id, valeur } }]);
    if (id === 'flashcards') reglages = valeur as ReglagesFlashcards;
    else relecture = (valeur as { relectureCartes: boolean }).relectureCartes;
    notifier();
  });
  file = suite.catch(() => undefined);
  return suite;
}
export const modifierReglagesFlashcards = (f: (r: ReglagesFlashcards) => void): Promise<void> =>
  changerReglage('flashcards', (v) => { const n = structuredClone(lireReglagesFlashcards(v)); f(n); return n; });
export const reglerRelecture = (oui: boolean): Promise<void> => changerReglage('fonctions', (v) => ({ ...((v as object | undefined) ?? {}), relectureCartes: oui }));
export const detailDuChapitre = (m: IdMatiere, n: number): Detail => detailAffiche(reglages, m, n);

// ---- génération -----------------------------------------------------------------------------------------------------------------
async function ouvrir(f: FichierSuivi): Promise<DocumentOuvert> {
  const pdf = await lecture.obtenir(f);
  if (pdf.ancienne) throw new ErreurLecture('hors-ligne', 'Hors ligne : la dernière version de la fiche n\'est pas sur l\'iPad. La génération reprendra avec le réseau.');
  const { doc, ops, fermer } = await ouvrirPdf(pdf.octets.slice(), true);
  try {
    const elements: PageElements[] = [];
    for (let n = 1; n <= doc.numPages; n++) elements.push(await lireElements(doc, n, ops));
    return { elements, jpeg: async (n) => new Uint8Array(await (await pageEnJpeg(doc, n)).arrayBuffer()), fermer };
  } catch (e) {
    await fermer().catch(() => undefined);
    throw e;
  }
}
export const generateur = new Generateur({
  fichiers: () => etatCours().fichiersSuivis,
  chapitre: (m, n) => construireChapitres(etatCours().fichiersSuivis).find((c) => c.matiere === m && c.numero === n),
  ouvrir,
  generer: (d) => gemini.generer(d),
  cartes: () => [...cartes.values()],
  generations: () => [...generations.values()],
  ecrire,
  profil: (m, n) => profilDe(reglages, m, n),
  relecture: () => relecture,
  peutTravailler: pretAGenerer,
  horloge: () => Date.now(),
  nouvelId: () => crypto.randomUUID(),
  journal: consigner,
  notifier: () => { suivreTravail(); notifier(); },
});

// Écran gardé allumé pendant la génération (Screen Wake Lock) ; iPadOS le relâche en arrière-plan : redemandé au retour.
let veille: { release: () => Promise<void>; released: boolean } | null = null;
let demandeVeille = false;
async function garderAllume(): Promise<void> {
  const w = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void>; released: boolean }> } }).wakeLock;
  if (!w || demandeVeille || (veille && !veille.released) || document.visibilityState !== 'visible') return;
  demandeVeille = true;
  try { veille = await w.request('screen'); } catch { /* refusé : le rappel « Garde l'écran allumé » suffit */ } finally { demandeVeille = false; }
  if (!generateur.enCours) void relacher();
}
async function relacher(): Promise<void> {
  const v = veille;
  veille = null;
  await v?.release().catch(() => undefined);
}
let minuteur: ReturnType<typeof setTimeout> | null = null;
function suivreTravail(): void {
  if (generateur.enCours) void garderAllume();
  else void relacher();
  // Quota du jour atteint : alerte dans le nuage, et reprise toute seule à la remise à zéro.
  let prochaine = Infinity;
  for (const g of generations.values()) {
    const e = g.travail?.erreur;
    const id = `flashcards-${g.id}`;
    if (e?.code === 'attente' && e.reprise) {
      prochaine = Math.min(prochaine, e.reprise);
      if (generateur.enCours === g.id) continue;
      const c = construireChapitres(etatCours().fichiersSuivis).find((x) => x.matiere === g.matiere && x.numero === g.chapitre);
      sauvegarde.alerterDepuisAilleurs(id, `Flashcards de ${c?.titre ?? `${matiere(g.matiere)?.court}, chapitre ${g.chapitre}`} : quota Gemini du jour atteint, reprise ${texteReprise(e.reprise, Date.now())}`);
    } else sauvegarde.retirerAlerte(id);
  }
  if (minuteur) clearTimeout(minuteur);
  minuteur = prochaine < Infinity ? setTimeout(reprendre, Math.max(1000, prochaine - Date.now() + 5000)) : null;
}
const reprendre = (): void => { if (navigator.onLine !== false) void generateur.reprendre().catch((e) => consigner('génération des flashcards', e)); };

export async function demarrerFlashcards(): Promise<void> {
  try {
    await recharger();
  } catch (e) {
    consigner('démarrage des flashcards', e);
    return;
  }
  surRestauration(() => void recharger().then(() => { suivreTravail(); reprendre(); }).catch((e) => consigner('flashcards', e)));
  let pret = sauvegarde.phase === 'pret';
  sauvegarde.surChangement(() => {
    const p = sauvegarde.phase === 'pret';
    if (p === pret) return;
    pret = p;
    notifier(); // le bouton « Générer » dépend de cet état
    if (p) reprendre();
  });
  let cle = etatCours().aCle;
  surChangementCours(() => {
    const c = etatCours().aCle;
    if (c === cle) return;
    cle = c;
    notifier();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (generateur.enCours) void garderAllume(); reprendre(); } });
  window.addEventListener('online', reprendre);
  surChangementGoogle(() => { if (lireEtatGoogle().etat === 'connecte') reprendre(); });
  suivreTravail();
  reprendre();
}
