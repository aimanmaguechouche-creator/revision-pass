// Flashcards (sections 9.1 et 9.2) : cartes, paquets par matière, niveau de détail affiché, pages à traiter (seules les pages
// nouvelles), contrôles par le code (doublons, versos, formules F, passages retirés, notions étoilées), réponses de Gemini vérifiées.
import type { Chapitre, FichierSuivi } from './chapitres';
import type { Niveau } from './gemini';
import { matiere, type IdMatiere } from './matieres';
import { partRetrouvee } from './pages';
import { cleTexte, mots, partDeLExtrait, type NotionEtoilee, type PagePreparee } from './texteFiche';

// ---- cartes --------------------------------------------------------------------------------------------------------------
export type Paquet = 'cours' | 'formules' | 'projections' | 'fonctions';
export const NOMS_PAQUETS: Record<Paquet, string> = { cours: 'Cours', formules: 'Formules', projections: 'Projections et insertions', fonctions: 'Fonctions' };
export type Detail = 1 | 2 | 3;
export const NOMS_DETAILS: Record<Detail, string> = { 1: 'L\'essentiel', 2: 'Intermédiaire', 3: 'Tout le cours' };
// Renvoi de page (section 6.6) : page, édition et court extrait du texte, pour retrouver la page dans une autre version de la fiche.
export interface SourceCarte { fichier: string; md5: string | null; page: number; edition: string; extrait: string }
export interface Carte {
  id: string;
  matiere: IdMatiere;
  chapitre: number;
  partie: number;
  etape: number | null;
  paquet: Paquet;
  recto: string;
  verso: string;
  detail: Detail;
  etoiles: number; // 0 à 3
  notions: string[]; // clés des notions étoilées que cette carte couvre
  source: SourceCarte;
  // En relecture : jamais montrée. Prête : relue, mais attend la fin de « Refaire les flashcards » pour remplacer les anciennes. Archivée : gardée, jamais effacée.
  etat: 'en-relecture' | 'prete' | 'preparee' | 'active' | 'archivee'; // preparee : écrite d'avance (étape 13 bis), invisible jusqu'au J0
  avance?: string; // le cours importé pour lequel elle a été préparée, tant qu'elle n'a jamais été active
  signe: 'douteuse' | 'a-verifier' | null; // passe en premier au J0
  raison: string | null;
  nouvelle: boolean; // pas encore vue en révision (étape 10)
  modele: string; // modèle Gemini qui l'a écrite
  niveauModele: Niveau;
  creee: number;
  modifiee: number | null; // modifiée (ou créée) par moi : jamais remplacée par « Refaire les flashcards »
}

// ---- profil et paquets (section 9.2) ---------------------------------------------------------------------------------------
export type Profil = 'cours' | 'methode' | 'anatomie';
export interface ReglagesFlashcards { detail: Detail; matieres: Partial<Record<IdMatiere, Detail>>; chapitres: Record<string, Detail>; profils: Record<string, 'cours' | 'methode'> }
export const reglagesFlashcardsParDefaut = (): ReglagesFlashcards => ({ detail: 2, matieres: {}, chapitres: {}, profils: {} });
const estDetail = (x: unknown): x is Detail => x === 1 || x === 2 || x === 3;
const garder = <T>(o: unknown, ok: (x: unknown) => x is T): Record<string, T> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter((e): e is [string, T] => ok(e[1])));
export function lireReglagesFlashcards(brut: unknown): ReglagesFlashcards {
  const r = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  return { detail: estDetail(r.detail) ? r.detail : 2, matieres: garder(r.matieres, estDetail), chapitres: garder(r.chapitres, estDetail), profils: garder(r.profils, (x): x is 'cours' | 'methode' => x === 'cours' || x === 'methode') };
}
export const cleChapitre = (m: IdMatiere, n: number): string => `${m}:${n}`;
export function profilDe(r: ReglagesFlashcards, m: IdMatiere, chapitre: number): Profil {
  if (matiere(m)?.anatomie) return 'anatomie';
  if (m === 'biostat') return 'methode';
  if (m === 'biophysique') return r.profils[cleChapitre(m, chapitre)] ?? 'methode'; // physiologie : réglé par chapitre (section 3)
  return 'cours';
}
export const paquetsDe = (p: Profil): Paquet[] => (p === 'methode' ? ['formules', 'cours'] : p === 'anatomie' ? ['projections', 'fonctions'] : ['cours']);
// Niveau de détail affiché : le réglage le plus précis l'emporte (chapitre, puis matière, puis général).
export const detailAffiche = (r: ReglagesFlashcards, m: IdMatiere, chapitre: number): Detail => r.chapitres[cleChapitre(m, chapitre)] ?? r.matieres[m] ?? r.detail;
// Cartes affichées dans les révisions : les notions à étoiles à tous les niveaux. Rien n'est supprimé quand le curseur baisse.
export const nbEtoilees = (l: Carte[]): number => l.filter((c) => c.etoiles > 0).length;
const auNiveau = (c: Carte, detail: Detail): boolean => c.etoiles > 0 || c.detail <= detail;
export const estVisible = (c: Carte, detail: Detail): boolean => c.etat === 'active' && auNiveau(c, detail);
export const compterParNiveau = (l: Carte[]): { essentiel: number; intermediaire: number; tout: number } => ({ essentiel: l.filter((c) => auNiveau(c, 1)).length, intermediaire: l.filter((c) => auNiveau(c, 2)).length, tout: l.length });
const urgence = (c: Carte): number => (c.signe === 'douteuse' ? 0 : c.signe === 'a-verifier' ? 1 : 2);
export const trierCartes = (l: Carte[]): Carte[] => [...l].sort((a, b) => urgence(a) - urgence(b) || a.partie - b.partie || (a.etape ?? 0) - (b.etape ?? 0) || a.source.page - b.source.page || a.creee - b.creee || a.id.localeCompare(b.id, 'fr', { numeric: true }));

// ---- génération d'un chapitre --------------------------------------------------------------------------------------------------
// `ancienne` : page à refaire (« Refaire les flashcards ») ; gardée pour retrouver la source des cartes d'avant.
export interface PageFaite { partie: number; fichier: string; md5: string | null; page: number; sig: string | null; ancienne?: boolean }
export interface Lot { partie: number; etape: number | null; edition: string; fichier: string; md5: string | null; pages: number[] }
export interface Formule { nom: string; latex: string; formulaire: boolean; etoiles: number }
// Ce que Gemini a lu sur l'image d'une page, gardé pour ne jamais refaire l'appel.
export interface LecturePage { lignes: { texte: string; etoiles: number; retire: boolean }[] | null; formules: Formule[] | null }
export type Appels = Record<Niveau, number>; // envoyés, réussis ou non
export type ParModele = Record<string, { reussis: number; rates: number }>;
export interface Bilan { date: number; pages: number; cartes: number; appels: Appels; modeles?: ParModele; parties: number[]; remplacees?: number; progression?: [gardee: number, revisees: number] } // modeles : absent des bilans d'avant le 22/12/2026
export interface NotionManquante { cle: string; texte: string; etoiles: number; page: number; lot: Lot }
export type EtapeTravail = 'cartes' | 'ciblee' | 'relecture';
export interface Travail {
  lots: Lot[]; // à écrire ; le premier est en cours. Vide : tout est écrit, il reste la relecture
  ecrits?: Lot[]; // morceaux écrits et enregistrés, dont des cartes attendent la relecture (une seule, à la fin)
  total: number; // lots au départ (redécoupages compris)
  etape: EtapeTravail;
  essais: number; // générations ciblées déjà faites pour ce lot
  parRelecture?: number; // cartes relues par appel, après une réponse coupée ou trop lente
  moinsBon?: boolean; // « Continuer avec un modèle moins bon » : pour cette génération seulement
  appels: Appels;
  modeles?: ParModele;
  cartes: number;
  pages: number;
  parties: number[];
  debut: number;
  lignes?: string[]; // demandé par des lignes du tableau (étape 12) : seulement leurs pages. Absent : tout le chapitre, ou des parties entières
  avance?: string; // préparation d'avance : le cours importé (voir domain/avance.ts)
  anciennes?: string[]; // « Refaire les flashcards » : cartes à remplacer, gardées visibles jusqu'à la fin
  manquantesAvant?: NotionManquante[]; // rendues si la réécriture est abandonnée
  pagesAvant?: string[]; // pages déjà traitées au départ de la réécriture (fichier, version, page)
  echecs?: number; // arrêts de suite sans avancer : les reprises automatiques s'espacent
  coupures?: number; // demandes de suite coupées parce que l'app a été quittée
  reseau?: number; // arrêts de suite à cause du réseau de l'iPad
  erreur: { code: string; message: string; reprise: number | null } | null;
}
// Arrêt passager : la génération repart toute seule (à l'heure notée dans « reprise », sinon dès que possible).
export const estPassagere = (code: string): boolean => ['hors-ligne', 'session', 'incomplet', 'reseau', 'surcharge', 'delai', 'debit', 'interrompue', 'plafond'].includes(code);
// Les meilleurs modèles sont indisponibles : le choix « Attendre » ou « Continuer avec un modèle moins bon » a un sens (pas pour une panne de réseau).
export const modelesIndisponibles = (code: string): boolean => ['attente', 'surcharge', 'delai', 'debit', 'plafond', 'sans-principal'].includes(code);
// Appels ratés d'une génération pendant un jour de quota : au-delà, un seul essai par heure part tout seul.
export const RATES_PAR_JOUR = 6;
export const ratesDuJour = (g: Generation, jour: string): number => (g.rates?.jour === jour ? g.rates.n : 0);
// Nouvelle génération (« Refaire », nouvelle partie, notion oubliée) : la limite repart de zéro. Les coupures du réseau, elles, restent comptées
// pour la journée, et le compteur du quota n'est pas ici.
export const sansRates = (g: Generation): Generation => (g.rates ? { ...g, rates: { ...g.rates, n: 0 } } : g);
// Coupures du réseau de l'iPad : jamais dans les 6 (décision du 22/12/2026). Une demande jamais arrivée chez Google ne coûte rien. Une
// réponse coupée en route a pu entamer le quota : elle a sa propre limite, pour qu'un mauvais Wi-Fi ne le vide pas en boucle.
export const COUPEES_PAR_JOUR = 6;
export const coupeesDuJour = (g: Generation, jour: string): number => (g.rates?.jour === jour ? g.rates.coupees ?? 0 : 0);
export const noterRate = (g: Generation, jour: string, compte: boolean, coupee: boolean): Generation => (!compte && !coupee ? g
  : { ...g, rates: { jour, n: ratesDuJour(g, jour) + (compte ? 1 : 0), coupees: coupeesDuJour(g, jour) + (coupee ? 1 : 0) } });
// Pannes de Google (pas du réseau de l'iPad) : les seules qui comptent dans la limite des ratés et dans les essais espacés.
export const estPanneGoogle = (code: string): boolean => ['surcharge', 'delai', 'debit', 'plafond'].includes(code);
// Arrêt noté avant le 23/12/2026, quand trop d'appels ratés faisaient attendre la remise à zéro : à la lecture de la base, il est repris tout de
// suite, avec la règle d'un essai par heure. Rien n'est réécrit.
const ANCIENNE_ATTENTE = /(?: Déjà \d+ appels ratés aujourd'hui pour ce chapitre| Plusieurs essais de suite ont échoué) : pour ne pas vider ton quota, le site attend la remise à zéro\.$/;
export function sansAncienneAttente(g: Generation): Generation {
  const e = g.travail?.erreur;
  return e && estPanneGoogle(e.code) && ANCIENNE_ATTENTE.test(e.message) ? { ...g, travail: { ...g.travail!, erreur: { ...e, message: e.message.replace(ANCIENNE_ATTENTE, ''), reprise: null } } } : g;
}
// Arrêt parce qu'aucun modèle n'était choisi (avant le 22/12/2026, noté à tort comme une attente de quota jusqu'au lendemain).
export const sansModele = (e: Travail['erreur'] | undefined): boolean => e?.code === 'sans-modele' || (e?.code === 'attente' && e.message.startsWith('Aucun modèle'));
export interface Generation { id: string; matiere: IdMatiere; chapitre: number; faites: PageFaite[]; lectures: Record<string, LecturePage>; bilans: Bilan[]; manquantes: NotionManquante[]; travail: Travail | null; rates?: { jour: string; n: number; coupees?: number } }
export const generationVide = (m: IdMatiere, n: number): Generation => ({ id: cleChapitre(m, n), matiere: m, chapitre: n, faites: [], lectures: {}, bilans: [], manquantes: [], travail: null });
export const cleLecture = (f: Pick<FichierSuivi, 'id' | 'md5'>, page: number): string => `${f.id}:${f.md5 ?? ''}:${page}`;

// Pages d'une partie pas encore traitées (section 6.5 bis : les pages déjà traitées ne sont jamais renvoyées à Gemini). Une page est
// reconnue par son contenu (fichiers cumulatifs) ; sans texte, par le même fichier, sinon par les pages qui l'entourent.
export const TAILLE_LOT = 20;
export function lotsAFaire(c: Chapitre, fichiers: FichierSuivi[], g: Generation | null, partie: number | null = null): Lot[] {
  const faites = (g?.faites ?? []).filter((x) => !x.ancienne).map((x) => ({ ...x, set: x.sig ? new Set(x.sig.split(' ')) : null }));
  const groupes = new Map<string, Omit<Lot, 'pages'> & { pages: number[] }>(); // étapes d'une même partie dans le même fichier : un seul lot (moins d'appels)
  for (const p of c.parties) {
    if (partie !== null && p.n !== partie) continue;
    const f = fichiers.find((x) => x.id === p.document);
    if (!f?.pages) continue;
    const toutes = [{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].flatMap((s) => Array.from({ length: s.fin - s.debut + 1 }, (_, i) => s.debut + i)).filter((n) => f.pages![n - 1] && f.pages![n - 1]!.type !== 'blanche');
    const etat = toutes.map((n): boolean | null => {
      if (faites.some((x) => x.fichier === f.id && x.md5 === f.md5 && x.page === n)) return true;
      const sig = f.pages![n - 1]!.sig;
      if (!sig) return null;
      const s = new Set(sig.split(' '));
      const union = (meme: boolean): Set<string> => new Set(faites.filter((x) => x.set && (x.partie === p.n) === meme).flatMap((x) => [...x.set!]));
      return partRetrouvee(s, union(true)) >= 0.4 || partRetrouvee(s, union(false)) >= 0.6;
    });
    const aFaire = toutes.filter((_, i) => {
      if (etat[i] !== null) return !etat[i];
      const avant = etat.slice(0, i).reverse().find((x) => x !== null);
      const apres = etat.slice(i + 1).find((x) => x !== null);
      return !(avant ?? apres ?? false) || !(apres ?? avant ?? false);
    });
    if (!aFaire.length) continue;
    const cle = `${p.n}|${f.id}|${p.edition}`;
    const deja = groupes.get(cle);
    if (deja) { deja.pages = [...new Set([...deja.pages, ...aFaire])].sort((a, b) => a - b); deja.etape = null; }
    else groupes.set(cle, { partie: p.n, etape: p.etape, edition: p.edition, fichier: f.id, md5: f.md5, pages: aFaire });
  }
  return [...groupes.values()].flatMap((g) => {
    const taille = Math.ceil(g.pages.length / Math.ceil(g.pages.length / TAILLE_LOT)); // tranches égales (22 pages : 11 + 11, pas 20 + 2)
    return Array.from({ length: Math.ceil(g.pages.length / taille) }, (_, i) => ({ ...g, pages: g.pages.slice(i * taille, (i + 1) * taille) }));
  });
}
// Réponse coupée : le lot est redécoupé en deux ; null pour une seule page (rien à redécouper).
export function couperLot(l: Lot): [Lot, Lot] | null {
  if (l.pages.length < 2) return null;
  const m = Math.ceil(l.pages.length / 2);
  return [{ ...l, pages: l.pages.slice(0, m) }, { ...l, pages: l.pages.slice(m) }];
}
// Relecture : une seule pour toutes les cartes écrites, en plusieurs fois au-delà d'environ 100 cartes.
const CARTES_PAR_RELECTURE = 100;
export const nbRelectures = (cartes: number): number => Math.max(1, Math.ceil(cartes / CARTES_PAR_RELECTURE));
export const totalAppels = (a: Appels): number => a[1] + a[2] + a[3];
export const texteAppels = (a: Appels): string => {
  const n = totalAppels(a);
  const d = ([[1, 'principal'], [2, 'intermédiaire'], [3, 'rapide']] as [Niveau, string][]).filter(([k]) => a[k]).map(([k, nom]) => `${a[k]} du modèle ${nom}`);
  return `${n} appel${n > 1 ? 's' : ''} à Gemini${d.length ? ` (${d.join(', ')})` : ''}`;
};

// Réussis et ratés séparés, avec le nom des modèles. Bilan d'avant : l'ancien texte ; génération commencée avant : le reste est dit à part.
export function texteAppelsBilan(b: Pick<Bilan, 'appels' | 'modeles'>, nom: (id: string) => string): string {
  if (!b.modeles) return texteAppels(b.appels);
  const l = Object.entries(b.modeles);
  const compte = (k: 'reussis' | 'rates'): { n: number; qui: string } => ({ n: l.reduce((s, [, m]) => s + m[k], 0), qui: l.filter(([, m]) => m[k]).map(([id, m]) => `${m[k]} ${nom(id)}`).join(', ') });
  const [ok, ko] = [compte('reussis'), compte('rates')];
  const pl = (n: number): string => (n > 1 ? 's' : '');
  const avant = totalAppels(b.appels) - ok.n - ko.n;
  return `${ok.n} appel${pl(ok.n)} à Gemini réussi${pl(ok.n)}${ok.n ? ` (${ok.qui})` : ''}${ko.n ? ` et ${ko.n} raté${pl(ko.n)} (${ko.qui})` : ', aucun raté'}${avant > 0 ? `, et ${avant} appel${pl(avant)} d'avant la mise à jour` : ''}`;
}

// ---- réponses de Gemini, vérifiées ------------------------------------------------------------------------------------------------
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const txt = (x: unknown): string => (typeof x === 'string' ? x.replace(/\s+\n/g, '\n').trim() : '');
const nbEtoiles = (x: unknown): number => (typeof x === 'number' ? Math.max(0, Math.min(3, Math.round(x))) : 0);

export function verifierLecture(json: unknown, mode: 'texte' | 'formules'): LecturePage | null {
  const o = obj(json);
  if (!o) return null;
  const formules = Array.isArray(o.formules) ? lireFormules(o.formules) : null;
  if (mode === 'texte') {
    if (!Array.isArray(o.lignes)) return null;
    return { formules: formules ?? [], lignes: o.lignes.map(obj).filter((l): l is Obj => !!l && !!txt(l.texte)).map((l) => ({ texte: txt(l.texte), etoiles: nbEtoiles(l.etoiles), retire: l.retire === true })) };
  }
  return formules && { lignes: null, formules };
}
function lireFormules(l: unknown[]): Formule[] {
  return l.map(obj).filter((f): f is Obj => !!f && !!txt(f.latex)).map((f) => ({ nom: txt(f.nom), latex: txt(f.latex).replace(/^\$+|\$+$/g, ''), formulaire: f.formulaire === true, etoiles: nbEtoiles(f.etoiles) }));
}

export interface CarteRecue { paquet: Paquet; recto: string; verso: string; detail: Detail; notions: number[]; page: number; extrait: string }
export interface CartesRecues { cartes: CarteRecue[]; dejaCouvertes: { notion: number; carte: string }[] }
// null (réponse refusée, nouvelle tentative) si elle est vide malgré des notions à étoiles, ou si plus d'une carte sur cinq est inutilisable.
export function verifierCartes(json: unknown, pages: number[], paquets: Paquet[], notions: ReadonlySet<number>, existantes: ReadonlySet<string>): CartesRecues | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.cartes)) return null;
  const numeros = (x: unknown): number[] => (Array.isArray(x) ? [...new Set(x.map((n) => (typeof n === 'number' ? n : Number(String(n).replace(/\D/g, '')))).filter((n) => notions.has(n)))] : []);
  const cartes = o.cartes.flatMap((brut): CarteRecue[] => {
    const c = obj(brut);
    const recto = txt(c?.recto);
    const verso = txt(c?.verso);
    if (!c || !recto || !verso) return [];
    const paquet = paquets.includes(c.paquet as Paquet) ? (c.paquet as Paquet) : paquets.length === 1 ? paquets[0]! : null;
    if (!paquet) return [];
    return [{ paquet, recto, verso, detail: estDetail(c.detail) ? c.detail : 3, notions: numeros(c.notions), page: pages.includes(c.page as number) ? (c.page as number) : 0, extrait: txt(c.extrait).slice(0, 200) }];
  });
  if (cartes.length < o.cartes.length * 0.8) return null;
  const dejaCouvertes = (Array.isArray(o.dejaCouvertes) ? o.dejaCouvertes : []).map(obj).flatMap((d) => {
    const [notion] = numeros([d?.notion]);
    return notion !== undefined && typeof d?.carte === 'string' && existantes.has(d.carte) ? [{ notion, carte: d.carte }] : [];
  });
  // Vide : normal s'il n'y a aucune notion à étoiles (page sans rien de nouveau), refusé sinon.
  return cartes.length || dejaCouvertes.length || !notions.size ? { cartes, dejaCouvertes } : null;
}

export interface Morceau { recto: string; verso: string }
export interface Avis { id: string; avis: 'bonne' | 'a-corriger' | 'a-decouper' | 'douteuse' | 'inutile'; detail?: Detail | null; recto: string; verso: string; morceaux?: Morceau[]; raison: string; doublonDe: string | null }
export function verifierAvis(json: unknown, ids: string[]): Avis[] | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.cartes)) return null;
  const vus = new Map<string, Avis>();
  for (const brut of o.cartes) {
    const a = obj(brut);
    if (!a || typeof a.id !== 'string' || !ids.includes(a.id) || !['bonne', 'a-corriger', 'a-decouper', 'douteuse', 'inutile'].includes(a.avis as string)) continue;
    let [avis, recto, verso] = [a.avis as Avis['avis'], txt(a.recto), txt(a.verso)];
    const morceaux = avis === 'a-decouper' && Array.isArray(a.morceaux) ? a.morceaux.map(obj).map((m) => ({ recto: txt(m?.recto), verso: txt(m?.verso) })).filter((m) => m.recto && m.verso) : [];
    if (avis === 'a-decouper' && morceaux.length < 2) { // rien à découper : une correction, ou rien
      if (morceaux[0]) ({ recto, verso } = morceaux[0]);
      avis = recto && verso ? 'a-corriger' : 'bonne';
    }
    vus.set(a.id, { id: a.id, avis, detail: estDetail(a.detail) ? a.detail : null, recto, verso, ...(avis === 'a-decouper' ? { morceaux } : {}), raison: txt(a.raison).slice(0, 200), doublonDe: typeof a.doublonDe === 'string' && a.doublonDe !== a.id && a.doublonDe ? a.doublonDe : null });
  }
  return vus.size >= ids.length * 0.9 ? [...vus.values()] : null; // une relecture incomplète est redemandée
}

// ---- contrôles par le code (section 9.1, « Relecture automatique ») -----------------------------------------------------------------
// Réponse trop longue, formules exclues. Repères courts : signalée à la relecture, qui la raccourcit ou la découpe. Encore bien plus longue
// ensuite (repères de l'écran) : « à vérifier », jamais douteuse ni supprimée. Un élément de liste (une ligne, ou séparé par « ; ») n'est
// jamais plus long qu'une réponse simple (explication cachée).
interface Reperes { simple: number; parElement: number }
const REPERES_RELECTURE: Reperes = { simple: 120, parElement: 60 }; // les mêmes que dans la consigne
const REPERES_ECRAN: Reperes = { simple: 200, parElement: 100 };
export function versoLong(verso: string, r = REPERES_RELECTURE): boolean {
  const l = verso.replace(/\$\$?[^$]+\$\$?/g, '').split('\n').flatMap((ligne) => {
    const e = ligne.split(';').map((x) => x.trim().length).filter(Boolean);
    return e.length ? e : [0];
  });
  return l.some((n) => n > r.simple) || l.reduce((a, b) => a + b, 0) > Math.max(r.simple, r.parElement * l.length);
}
const LONGUE = 'réponse longue';
const longueAEcran = (verso: string): string | false => versoLong(verso, REPERES_ECRAN) && LONGUE;
// Carte signalée avant le 23/12/2026 pour cette seule raison, à tort : le message s'en va à la lecture de la base. Rien n'est réécrit (la même
// carte réécrite sur deux appareils ferait un faux conflit).
export const sansFausseLongueur = (c: Carte): Carte => (c.signe === 'a-verifier' && c.raison === LONGUE && !longueAEcran(c.verso) ? { ...c, signe: null, raison: null } : c);
const MOINS_PUISSANT = 'écrite par un modèle moins puissant';
const aVerifier = (raisons: (string | false)[]): Pick<Carte, 'signe' | 'raison'> => { const r = raisons.filter(Boolean).join(' ; '); return { signe: r ? 'a-verifier' : null, raison: r || null }; };
const formuleNue = (t: string): string => t.replace(/\\(left|right|mathrm|text|displaystyle|,|;|!|quad)|[\s${}\\]/g, '').toLowerCase();
const latexDe = (t: string): string[] => [...t.matchAll(/\$([^$]+)\$/g)].map((m) => formuleNue(m[1]!));
// La carte ne fait que redonner une formule du formulaire du concours (repère F).
export const estFormulaireF = (c: Pick<CarteRecue, 'paquet' | 'verso'>, formules: Formule[]): boolean => {
  if (c.paquet !== 'formules') return false;
  const f = new Set(formules.filter((x) => x.formulaire).map((x) => formuleNue(x.latex)));
  const l = latexDe(c.verso);
  return l.length > 0 && f.has(l[0]!);
};
const jaccard = (a: string, b: string): number => { const [x, y] = [new Set(mots(a)), new Set(mots(b))]; const i = [...x].filter((m) => y.has(m)).length; return x.size + y.size ? i / (x.size + y.size - i) : 0; };
export const memeRecto = (a: string, b: string): boolean => cleTexte(a) === cleTexte(b);
export const seRessemblent = (a: Pick<Carte, 'recto' | 'verso'>, b: Pick<Carte, 'recto' | 'verso'>): boolean =>
  jaccard(a.recto, b.recto) >= 0.7 && (cleTexte(a.verso) === cleTexte(b.verso) || jaccard(a.verso, b.verso) >= 0.7);

// « Refaire les flashcards » : la progression d'une ancienne carte passe à la nouvelle seulement si la question ET la réponse sont presque les
// mêmes (décision du 23/12/2026). Mêmes nombres, signes, négations et formules ; un mot important peut être ajouté ou retiré, jamais remplacé
// par un autre (« augmente » n'est pas « diminue », « vitamine C » n'est pas « vitamine D »). Dans le doute : non, la carte repart de zéro.
const PETITS_MOTS = new Set('le la les un une des du de au aux ce cet cette ces est sont et qui que quel quelle quels quelles quoi comment donner donne citer cite nommer nomme definir definis son sa ses leur leurs il elle ils elles on'.split(' '));
const NEGATION = /^(?:non|pas|sans|jamais|aucune?|sauf|ni|hors|excepte|plus|moins)$/;
const SIGNE = /\d+(?:[.,]\d+)?|[+=<>≤≥≠→←↔↑↓±×÷%‰/*·^-]/gu;
interface Empreinte { mots: string[]; exact: string }
function empreinteTexte(t: string): Empreinte {
  const morceaux = morceauxLatex(t);
  const texte = morceaux.filter((m) => !m.formule).map((m) => m.t).join(' ').replace(/(^|[^\p{L}\p{N}])(?:[ldscnjmt]|qu)['’]/giu, '$1 ');
  // Un tiret est un signe (« Cl- »), sauf en tête de liste et dans un mot composé.
  const signes = texte.normalize('NFKC').replace(/[−–‐‑]/g, '-').replace(/^\s*-\s+/gm, '').replace(/(\p{L})-(?=\p{L})/gu, '$1 ').match(SIGNE) ?? [];
  const tous = mots(texte).filter((m) => !/^\d+$/.test(m));
  const formules = morceaux.filter((m) => m.formule).map((m) => m.t.replace(/\s+/g, ''));
  return {
    mots: tous.filter((m) => !PETITS_MOTS.has(m) && !NEGATION.test(m)).map((m) => (m.length > 3 ? m.replace(/(?:es|s|x|e)$/, '') : m)),
    exact: JSON.stringify([signes, tous.filter((m) => NEGATION.test(m)), formules]), // dans l'ordre : « 3 sortent, 2 entrent » n'est pas « 2 sortent, 3 entrent »
  };
}
// Le texte le plus court se retrouve en entier et dans l'ordre dans l'autre : « A agit sur B » n'est pas « B agit sur A ».
const presqueMeme = (x: Empreinte, y: Empreinte): number => {
  if (x.exact !== y.exact) return 0;
  const [court, long] = x.mots.length <= y.mots.length ? [x.mots, y.mots] : [y.mots, x.mots];
  if (!long.length) return 1; // seulement des nombres ou des formules, les mêmes
  let k = 0;
  for (const m of long) if (m === court[k]) k++;
  return k === court.length ? k / long.length : 0;
};
export function associer(anciennes: Carte[], nouvelles: Carte[]): Map<string, string> {
  const lire = (l: Carte[]) => l.map((c) => ({ id: c.id, r: empreinteTexte(c.recto), v: empreinteTexte(c.verso) }));
  const avant = lire(anciennes);
  const paires = lire(nouvelles).flatMap((n) => avant.map((a) => ({ n: n.id, a: a.id, r: presqueMeme(a.r, n.r), v: presqueMeme(a.v, n.v) })))
    .filter((p) => p.r >= 0.75 && p.v >= 0.75).sort((x, y) => y.r + y.v - x.r - x.v);
  const r = new Map<string, string>(); // nouvelle → ancienne ; une ancienne ne sert qu'à une nouvelle
  const prises = new Set<string>();
  for (const p of paires) if (!r.has(p.n) && !prises.has(p.a)) { r.set(p.n, p.a); prises.add(p.a); }
  return r;
}

export interface Contexte {
  matiere: IdMatiere; chapitre: number; lot: Lot; md5: string | null; pages: PagePreparee[]; formules: Formule[];
  notions: Map<number, NotionEtoilee>; // numéro donné à Gemini → notion
  modele: string; niveau: Niveau; maintenant: number; nouvelId: () => string;
}
export interface Controle { nouvelles: Carte[]; modifiees: Carte[]; refusees: number }
// Cartes reçues → cartes à enregistrer. Un recto déjà présent n'est jamais créé deux fois : la carte gardée prend ses notions.
export function controler(recues: CartesRecues, existantes: Carte[], x: Contexte): Controle {
  const nouvelles: Carte[] = [];
  const modifiees = new Map<string, Carte>();
  let refusees = 0;
  const donner = (c: Carte, notions: NotionEtoilee[]): Carte => ({ ...c, notions: [...new Set([...c.notions, ...notions.map((n) => n.cle)])], etoiles: Math.max(c.etoiles, 0, ...notions.map((n) => n.etoiles)) });
  const completer = (id: string, notions: NotionEtoilee[]): void => {
    if (!notions.length) return;
    const i = nouvelles.findIndex((c) => c.id === id);
    if (i >= 0) { nouvelles[i] = donner(nouvelles[i]!, notions); return; }
    const c = modifiees.get(id) ?? existantes.find((e) => e.id === id);
    if (c) modifiees.set(id, donner(c, notions));
  };
  const textes = x.pages.map((p) => ({ page: p.page, texte: p.lignes.join('\n') }));
  const retires = x.pages.flatMap((p) => p.retires).join(' ');
  for (const r of recues.cartes) {
    const notions = r.notions.map((n) => x.notions.get(n)!).filter(Boolean);
    // Une formule du formulaire ne fait pas de carte, sauf si elle porte aussi des étoiles (« leur carte, sans exception »).
    if (estFormulaireF(r, x.formules) && !notions.length) { refusees++; continue; }
    // Extrait qui ne se trouve que dans un passage retiré (bleu barré) : refusée.
    const dansPages = Math.max(0, ...textes.map((t) => partDeLExtrait(r.extrait, t.texte)));
    if (r.extrait && retires && partDeLExtrait(r.extrait, retires) > dansPages) { refusees++; continue; }
    const double = [...nouvelles, ...existantes.filter((e) => e.etat !== 'archivee')].find((e) => memeRecto(e.recto, r.recto));
    if (double) { completer(double.id, notions); refusees++; continue; }
    // Page de la source : celle annoncée si l'extrait s'y trouve, sinon la page du lot qui le contient le mieux.
    const parExtrait = [...textes].sort((a, b) => partDeLExtrait(r.extrait, b.texte) - partDeLExtrait(r.extrait, a.texte))[0];
    const annoncee = textes.find((t) => t.page === r.page);
    const page = annoncee && (!r.extrait || partDeLExtrait(r.extrait, annoncee.texte) >= 0.6) ? r.page : r.extrait && parExtrait ? parExtrait.page : notions[0]?.page ?? r.page ?? 0;
    const raisons = [
      r.extrait && dansPages < 0.6 ? 'passage du cours pas retrouvé dans la fiche' : null,
      nouvelles.some((n) => seRessemblent(n, r)) || existantes.some((e) => e.etat !== 'archivee' && seRessemblent(e, r)) ? 'ressemble à une autre carte' : null,
    ].filter(Boolean);
    nouvelles.push(donner({
      id: x.nouvelId(), matiere: x.matiere, chapitre: x.chapitre, partie: x.lot.partie, etape: x.lot.etape, paquet: r.paquet, recto: r.recto, verso: r.verso, detail: r.detail, etoiles: 0, notions: [],
      source: { fichier: x.lot.fichier, md5: x.md5, page: page || x.lot.pages[0]!, edition: x.lot.edition, extrait: r.extrait }, etat: 'en-relecture',
      ...(raisons.length ? { signe: 'douteuse' as const, raison: raisons.join(' ; ') } : aVerifier([x.niveau > 1 && MOINS_PUISSANT, longueAEcran(r.verso)])),
      nouvelle: true, modele: x.modele, niveauModele: x.niveau, creee: x.maintenant, modifiee: null,
    }, notions));
  }
  for (const d of recues.dejaCouvertes) completer(d.carte, [x.notions.get(d.notion)!]);
  return { nouvelles, modifiees: [...modifiees.values()], refusees };
}
// Chaque notion étoilée repérée dans la fiche a au moins une carte.
export function notionsSansCarte(notions: NotionEtoilee[], cartes: Carte[]): NotionEtoilee[] {
  const couvertes = new Set(cartes.filter((c) => c.etat !== 'archivee').flatMap((c) => c.notions));
  return notions.filter((n) => !couvertes.has(n.cle));
}

// Résultat de la relecture par Gemini, appliqué aux cartes du lot. Un doublon est archivé (jamais effacé) et la carte
// gardée prend ses notions. Une carte peu utile est archivée aussi, sauf si elle est la seule à couvrir une notion à étoiles. Une carte
// découpée garde son identifiant pour le premier morceau ; tous gardent sa page, son paquet, ses notions et ses étoiles.
export function appliquerAvis(cartes: Carte[], autres: Carte[], avis: Avis[], niveauRelecteur: Niveau, nouvelId: () => string = () => crypto.randomUUID()): Carte[] {
  const par = new Map(avis.map((a) => [a.id, a]));
  const absorbee = (id: string, par2: string): boolean => par.get(id)?.doublonDe === par2; // deux cartes réunies en une
  const r = new Map<string, Carte>();
  const morceaux: Carte[] = [];
  const sansReunion = new Set<string>(); // douteuse, ou texte réuni refusé : elle ne remplace aucune autre carte, dont l'information se perdrait
  // Question déjà posée par une autre carte (dans son dernier état), ou par un morceau.
  const posee = (id: string, recto: string): Carte | undefined => morceaux.find((m) => memeRecto(m.recto, recto))
    ?? [...cartes, ...autres].filter((o) => o.id !== id && !absorbee(o.id, id) && o.etat !== 'archivee').map((o) => r.get(o.id) ?? o).find((o) => memeRecto(o.recto, recto));
  for (const c of cartes) {
    const a = par.get(c.id);
    let n: Carte = { ...c, etat: 'active', detail: a?.detail ?? c.detail };
    if (!a) n = { ...n, signe: 'douteuse', raison: (c.signe === 'douteuse' && c.raison) || 'pas relue par Gemini' };
    else if (a.avis === 'douteuse') { n = { ...n, signe: 'douteuse', raison: a.raison || 'jugée douteuse à la relecture' }; sansReunion.add(c.id); }
    else {
      let corrigee = false;
      let douteuse = c.signe === 'douteuse' && /^passage du cours/.test(c.raison ?? '') ? c.raison : null; // un passage introuvable dans la fiche reste signalé
      // Morceau déjà présent (même question, même réponse) : inutile. Même question mais autre réponse : la carte reste entière, rien ne se perd.
      const decoupe: Morceau[] = [];
      let entiere = false;
      for (const m of a.avis === 'a-decouper' && !a.doublonDe ? a.morceaux ?? [] : []) {
        const deja = posee(c.id, m.recto) ?? decoupe.find((x) => memeRecto(x.recto, m.recto));
        if (!deja) decoupe.push(m);
        else if (cleTexte(deja.verso) !== cleTexte(m.verso)) entiere = true;
      }
      if (decoupe.length && !entiere) {
        n = { ...n, ...decoupe[0]! };
        corrigee = true;
      } else if (a.avis === 'a-corriger') {
        const [recto, verso] = [a.recto || c.recto, a.verso || c.verso];
        if (posee(c.id, recto)) { douteuse ??= 'correction identique à une autre carte'; sansReunion.add(c.id); }
        else { n = { ...n, recto, verso }; corrigee = true; }
      }
      // Un défaut trouvé par le code et levé par la relecture n'est plus signalé.
      const signer = (x: Carte): Carte => ({ ...x, ...(douteuse ? { signe: 'douteuse' as const, raison: douteuse }
        : aVerifier([c.niveauModele > 1 ? MOINS_PUISSANT : corrigee && niveauRelecteur > 1 && 'corrigée par un modèle moins puissant', longueAEcran(x.verso) || (entiere && 'plusieurs idées')])) });
      n = signer(n);
      if (!entiere) morceaux.push(...decoupe.slice(1).map((m) => signer({ ...n, ...m, id: nouvelId() })));
    }
    r.set(c.id, n);
  }
  const changees = new Map(r);
  const remplacee = new Map<string, string>();
  for (const a of avis) {
    const c = changees.get(a.id); // avec les notions déjà reçues d'un autre doublon
    if (!c || !r.has(a.id) || !a.doublonDe || sansReunion.has(a.doublonDe) || c.etat === 'archivee') continue;
    let vers = a.doublonDe;
    while (remplacee.has(vers)) vers = remplacee.get(vers)!; // doublons en chaîne : la carte finalement gardée
    const gardee = changees.get(vers) ?? autres.find((o) => o.id === vers);
    if (!gardee || gardee.id === a.id || gardee.etat === 'archivee' || sansReunion.has(gardee.id)) continue; // deux cartes doublons l'une de l'autre : une seule part
    remplacee.set(a.id, gardee.id);
    changees.set(a.id, { ...c, etat: 'archivee', raison: 'doublon' });
    changees.set(gardee.id, { ...gardee, notions: [...new Set([...gardee.notions, ...c.notions])], etoiles: Math.max(gardee.etoiles, c.etoiles), detail: Math.min(gardee.detail, c.detail) as Detail });
  }
  // Cartes peu utiles, une par une : la dernière qui couvre une notion à étoiles reste. Une carte qui en a absorbé une autre reste aussi.
  const reunies = new Set(remplacee.values());
  for (const a of avis) {
    const c = changees.get(a.id);
    if (a.avis !== 'inutile' || !c || c.etat === 'archivee' || reunies.has(c.id)) continue;
    const reste = [...changees.values(), ...autres.filter((o) => !changees.has(o.id))].filter((o) => o.id !== c.id && o.etat !== 'archivee');
    if (c.notions.every((n) => reste.some((o) => o.notions.includes(n)))) changees.set(c.id, { ...c, etat: 'archivee', signe: null, raison: 'peu utile' });
  }
  return [...changees.values(), ...morceaux];
}
// « Voir les cartes sans relecture » : montrées telles quelles, et dites pas relues.
export const montrerPasRelue = (c: Carte): Carte => ({ ...c, etat: 'active', ...(c.signe === 'douteuse' ? { raison: [c.raison, 'pas relue'].filter(Boolean).join(' ; ') } : aVerifier(['pas relue', c.raison ?? false])) });

// Texte d'une carte découpé en morceaux de texte et de formules LaTeX ($…$).
export function morceauxLatex(t: string): { formule: boolean; t: string }[] {
  return t.split(/(\$\$?[^$]+\$\$?)/g).filter(Boolean).map((m) => (/^\$\$?[^$]+\$\$?$/.test(m) ? { formule: true, t: m.replace(/^\$+|\$+$/g, '') } : { formule: false, t: m }));
}

// Page de la source dans la version actuelle de la fiche : même fichier inchangé, sinon la page au contenu le plus proche ; null : « page à vérifier ».
export function pageDeLaSource(s: SourceCarte, f: FichierSuivi | undefined, g: Generation | undefined): number | null {
  if (!f) return null;
  if (f.md5 === s.md5) return s.page;
  const sig = g?.faites.find((x) => x.fichier === s.fichier && x.md5 === s.md5 && x.page === s.page)?.sig;
  if (!sig) return null;
  const cherche = new Set(sig.split(' '));
  const mieux = (f.pages ?? []).map((p, i) => ({ page: i + 1, part: p.sig ? partRetrouvee(cherche, new Set(p.sig.split(' '))) : 0 })).sort((a, b) => b.part - a.part)[0];
  return mieux && mieux.part >= 0.6 ? mieux.page : null;
}
// « Voir dans le cours ». Fiche remplacée par celle de cette année : la même page dans la nouvelle, si elle y est ; sinon, la page d'où vient la carte.
export function lieuDeLaSource(s: SourceCarte, c: Chapitre | undefined, fichiers: FichierSuivi[], g: Generation | undefined): { fichier: string; page: number } | null {
  const f = fichiers.find((x) => x.id === s.fichier);
  const page = pageDeLaSource(s, f, g);
  if (page === null) return null;
  const sig = c?.choix?.remplace && f!.pages?.[page - 1]?.sig;
  if (!sig || c.choix!.nouveaux.includes(s.fichier)) return { fichier: s.fichier, page };
  const cherche = new Set(sig.split(' '));
  const montrees = c.parties.flatMap((p) => [{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].flatMap((x) => Array.from({ length: x.fin - x.debut + 1 }, (_, i) => ({ fichier: p.document, page: x.debut + i }))));
  if (montrees.some((x) => x.fichier === s.fichier && x.page === page)) return { fichier: s.fichier, page };
  const mieux = montrees.map((x) => { const t = fichiers.find((y) => y.id === x.fichier)?.pages?.[x.page - 1]?.sig; return { ...x, part: t ? partRetrouvee(cherche, new Set(t.split(' '))) : 0 }; }).sort((a, b) => b.part - a.part)[0];
  return mieux && mieux.part >= 0.6 ? { fichier: mieux.fichier, page: mieux.page } : { fichier: s.fichier, page };
}
// « Partie 1 : 12 pages à traiter » : état de chaque partie d'un chapitre.
export interface EtatPartie { n: number; aFaire: number; cartes: number }
export const etatParties = (c: Chapitre, fichiers: FichierSuivi[], g: Generation | null, cartes: Carte[]): EtatPartie[] =>
  [...new Set(c.parties.map((p) => p.n))].map((n) => ({
    n, aFaire: lotsAFaire(c, fichiers, g, n).reduce((s, l) => s + l.pages.length, 0), cartes: cartes.filter((x) => x.partie === n && x.etat === 'active').length,
  }));
// « demain vers 9 h » / « aujourd'hui vers 9 h » (heure de Paris).
export function texteReprise(reprise: number, maintenant: number): string {
  const jour = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(ms);
  const h = Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(reprise).replace(/\D/g, ''));
  return `${jour(reprise) === jour(maintenant) ? 'aujourd\'hui' : 'demain'} vers ${h} h`;
}
