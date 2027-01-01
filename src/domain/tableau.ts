// Tableau de suivi (étape 12) : ce qui s'écrit quand je supprime ou restaure une ligne, et les cartes en sommeil. Calculs purs ; un seul fichier écrit
// ces données, src/services/tableau.ts.
import type { Op } from '../services/base';
import type { Chapitre, FichierSuivi } from './chapitres';
import type { Carte } from './flashcards';
import { estMatiere, matiere, type IdMatiere } from './matieres';
import { DERNIER_TOUR, estRenfort, horairesParDefaut, lireHoraires, lireReglesJ, reglesJParDefaut, type Entree, type EtatLigne, type JourJ, type Ligne, type PagesLigne, type PeriodeHoraires, type ReglesJ } from './methodeJ';
import { lireVacances, type Periode } from './revision';
import { cartesDesLignes, suitePages, type VuePages } from './pagesLigne';

// ---- réglages -------------------------------------------------------------------------------------------------------------------------------
export interface ReglagesTableau { limite: number; pause: Periode[]; horaires: PeriodeHoraires[]; j: ReglesJ; anatomie: number; equilibre: boolean } // anatomie : minutes par jour, 0 : désactivé ; limite : minutes de rattrapage par jour ; pause : pause pédagogique, sans limite
export const ANATOMIE_MAX = 120;
export const reglagesTableauParDefaut = (): ReglagesTableau => ({ limite: 180, pause: [], horaires: horairesParDefaut(), j: reglesJParDefaut(), anatomie: 15, equilibre: false });
export function lireReglagesTableau(v: unknown): ReglagesTableau {
  const x = (v ?? {}) as Partial<ReglagesTableau>;
  const limite = typeof x.limite === 'number' && Number.isInteger(x.limite) && x.limite >= 0 && x.limite <= 600 ? x.limite : 180;
  const pause = Array.isArray(x.pause) ? lireVacances(x.pause) : [];
  return { limite, pause, horaires: x.horaires === undefined ? horairesParDefaut() : lireHoraires(x.horaires), j: lireReglesJ(x.j), anatomie: typeof x.anatomie === 'number' && Number.isInteger(x.anatomie) && x.anatomie >= 0 && x.anatomie <= ANATOMIE_MAX ? x.anatomie : 15, equilibre: x.equilibre === true };
}

const brut = (x: object): Record<string, unknown> => x as Record<string, unknown>;

// ---- textes de l'écran ----------------------------------------------------------------------------------------------------------------------
export const texteDuree = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);
export const texteRegroupes = (r: readonly number[]): string => (r.length ? `, regroupé avec ${r.length > 1 ? 'les' : 'le'} ${r.map((x) => `J${x}`).join(', ').replace(/, ([^,]*)$/, ' et $1')}` : '');
export const nomEntree = (e: Pick<Entree, 'renfort' | 'r' | 'regroupes'>): string => (e.renfort ? `Renfort du J${e.r}` : `J${e.r}${texteRegroupes(e.regroupes)}`);
// Quoi faire. Les questions n'existent pas encore dans le site : dites pour celles que je fais ailleurs.
export function texteContenu(e: Pick<Entree, 'renfort' | 'r' | 'contenu'>): string {
  if (e.renfort) return e.contenu === 'complet' ? 'relis les passages ratés, puis toutes les cartes' : e.contenu === 'normal' ? 'cartes de l\'essentiel et cartes pas encore maîtrisées' : 'cartes pas encore maîtrisées, puis cartes à étoiles';
  if (e.r === 0) return 'relis le cours, puis ses cartes';
  return e.contenu === 'complet' ? 'J complet : relis les pages, toutes les cartes, moitié plus de questions' : e.contenu === 'court' ? 'J court : toutes les cartes, moitié moins de questions' : 'J normal : toutes les cartes, questions prévues';
}
// Détail d'un cours : la date de chaque J, prévue ou faite, et celle de ses renforts, à leur place. `ecrire` : la date en toutes lettres. `reporte` : son retard vient seulement d'un jour de repos.
export function datesDesJ(e: EtatLigne, jours: JourJ[], auj: number, ecrire: (jour: number) => string, reporte = false): { nom: string; texte: string }[] {
  if (e.cases[0]?.etat === 'attend-fiche') return [{ nom: 'J0', texte: 'en attente de la fiche, les autres J partiront de lui' }];
  const prevu = (date: number): string => (date === auj ? `prévu aujourd'hui, le ${ecrire(date)}` : `prévu le ${ecrire(date)}`);
  return e.cases.flatMap(({ r, date, etat, jour }) => {
    const texte = etat === 'fait' ? `fait le ${ecrire(jour!.d)}` : etat === 'regroupe' && jour ? `regroupé avec le J${jour.avec}, le ${ecrire(jour.d)}` : etat === 'dernier-tour' ? `pas de J, dernier tour à partir du ${ecrire(DERNIER_TOUR)}`
      : `${prevu(date)}${etat === 'regroupe' || etat === 'rate' ? ', pas fait' : etat === 'attend-j0' ? ', après le J0' : etat === 'a-faire' && date < auj ? (reporte ? `, ${REPORTE}` : ', en retard') : ''}`;
    const fait = jours.find((j) => estRenfort(j) && j.r === r && j.etat === 'fait');
    const renfort = fait ? `fait le ${ecrire(fait.d)}` : e.renfort?.r === r ? prevu(e.renfort.date) : null;
    return [{ nom: `J${r}`, texte }, ...(renfort ? [{ nom: `Renfort du J${r}`, texte: renfort }] : [])];
  });
}
export const REPORTE = 'reporté (jour de repos)';
export const texteRetard = (n: number): string => (n > 0 ? `${n} jour${n > 1 ? 's' : ''} de retard` : '');

// ---- lignes supprimées ------------------------------------------------------------------------------------------------------------------
// Une ligne supprimée et ses J ne font qu'UN élément de la corbeille : ils reviennent ensemble, et sont effacés ensemble 30 jours après. Rangés à part,
// les J restaient sans leur ligne et le contrôle d'intégrité bloquait la sauvegarde.
export interface LigneSupprimee { id: string; magasin: 'lignes'; idOrigine: string; enregistrement: Ligne; jours: JourJ[]; date: number }
// Ses cartes ne sont jamais effacées : elles dorment tant qu'aucune ligne n'a ces pages. Gardé dans les réglages, parce que la corbeille se vide.
export interface PagesEndormies { ligne: string; m: IdMatiere; c: number; pages: PagesLigne[] }
export const REGLAGE_ENDORMIES = 'lignes-supprimees';
export const lireEndormies = (v: unknown): PagesEndormies[] => (Array.isArray(v) ? (v as (Partial<PagesEndormies> | null)[]).filter((x): x is PagesEndormies => !!x && typeof x.ligne === 'string' && estMatiere(x.m) && typeof x.c === 'number' && Array.isArray(x.pages)) : []);
const poserEndormies = (l: PagesEndormies[]): Op => ({ store: 'reglages', put: { id: REGLAGE_ENDORMIES, valeur: l } });

// `dormir` : ses pages dont les cartes vont dormir. Celles qui n'ont pas encore de cartes n'y sont pas : demandées plus tard, elles seront éveillées.
export function opsSupprimerLigne(l: Ligne, jours: JourJ[], endormies: unknown, date: number, dormir: PagesLigne[] = l.pages): Op[] {
  const corbeille: LigneSupprimee = { id: `lignes:${l.id}`, magasin: 'lignes', idOrigine: l.id, enregistrement: l, jours, date };
  return [
    { store: 'lignes', id: l.id, attendu: brut(l) }, ...jours.map((j): Op => ({ store: 'jours', id: j.id, attendu: brut(j) })),
    { store: 'lignes', supprimer: l.id }, ...jours.map((j): Op => ({ store: 'jours', supprimer: j.id })), { store: 'corbeille', put: brut(corbeille) },
    ...(l.c !== null && dormir.length ? [poserEndormies([...lireEndormies(endormies).filter((x) => x.ligne !== l.id), { ligne: l.id, m: l.m, c: l.c, pages: dormir }])] : []),
  ];
}
export function opsRestaurerLigne(x: LigneSupprimee, endormies: unknown): Op[] {
  const l = lireEndormies(endormies);
  const reste = l.filter((y) => y.ligne !== x.idOrigine);
  return [
    { store: 'corbeille', id: x.id, attendu: brut(x) }, { store: 'lignes', id: x.idOrigine, attendu: null },
    { store: 'lignes', put: brut(x.enregistrement) }, ...x.jours.map((j): Op => ({ store: 'jours', put: brut(j) })), { store: 'corbeille', supprimer: x.id },
    ...(reste.length < l.length ? [poserEndormies(reste)] : []),
  ];
}
// Les cartes d'un chapitre qui viennent des pages d'une ligne supprimée et d'aucune ligne du tableau (`avecLigne`). Une carte dont les pages n'ont
// jamais eu de ligne reste éveillée.
export function cartesEndormies(cartes: Carte[], endormies: PagesEndormies[], avecLigne: ReadonlyMap<string, string>, c: Chapitre | undefined, fichiers: FichierSuivi[]): Set<string> {
  if (!endormies.length) return new Set();
  const pseudo = endormies.map((x) => ({ id: x.ligne, pages: x.pages }) as Ligne);
  const vues = new Map(pseudo.map((l): [string, VuePages] => [l.id, { etat: 'a-verifier', plage: null, pages: l.pages, proposition: null, exacte: false }]));
  return new Set([...cartesDesLignes(cartes.filter((x) => !avecLigne.has(x.id)), pseudo, vues, c ? suitePages(c, fichiers) : [], fichiers).keys()]);
}

// ---- deux CM au même titre --------------------------------------------------------------------------------------------------------------------------------
// « Titre · A », « Titre · B » : même matière et même titre à l'écran, dans l'ordre des CM (décision du 31/12/2026). Affichage seulement : jamais enregistré, jamais
// utilisé pour choisir une fiche. Titre unique : absent. Sans titre (le nom de la matière) : absent aussi, il ne nomme aucun cours.
export function lettresDesTitres(lignes: Ligne[], titre: (l: Ligne) => string): Map<string, string> {
  const memes = new Map<string, Ligne[]>(), simple = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase();
  for (const l of [...lignes].sort((a, b) => a.j0 - b.j0 || (a.fin ?? 0) - (b.fin ?? 0) || a.cree - b.cree || a.id.localeCompare(b.id))) {
    const t = simple(titre(l)), m = matiere(l.m);
    if (!t || (m && [m.court, m.nom].some((n) => simple(n) === t))) continue;
    const cle = `${l.m} ${t}`;
    memes.set(cle, [...(memes.get(cle) ?? []), l]);
  }
  return new Map([...memes.values()].filter((x) => x.length > 1).flatMap((x) => x.map((l, i): [string, string] => [l.id, i < 26 ? String.fromCharCode(65 + i) : String(i + 1)])));
}
