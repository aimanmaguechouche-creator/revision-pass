// Les questions d'un J (étape 7, points 10 à 12) : combien, et lesquelles. Calculs purs : rien n'est lu ni écrit ici. Aucune règle ne suppose que le J30 est
// le dernier J : tout part de `RANGS` et de la date de chaque J.
import { matiere, type IdMatiere } from './matieres';
import { DERNIER_TOUR, RANGS, SECONDES_PAR_CARTE, type EtatLigne, type Rang } from './methodeJ';
import type { Question } from './questions';
import { douteuse, ilYa, JOURS_A_REFAIRE, JOURS_REUSSIES, melanger, type Reponse } from './reponses';

// Minutes d'une question au concours (cahier, section 3) : durée de l'épreuve sans le schéma, divisée par son nombre de QCM.
const AU_CONCOURS: Record<IdMatiere, number> = { biomarqueurs: 60 / 25, biostat: 75 / 20, biophysique: 60 / 20, reproduction: 60 / 20, bca: 60 / 20, 'anat-abdomen': 15 / 10, 'anat-tronc': 30 / 20, 'anat-tete': 30 / 20 };
export const CORRECTION_MIN = 1, RELECTURE_MIN = 15, QUESTIONS_J0 = 3, QUESTIONS_MAX = 20, QUESTIONS_MAX_PLUS = 30;
// Une fois et demie plus de questions (décision de l'utilisateur, 02/01/2027) : BioCell, anatomies, reproduction, et l'enzymologie dans n'importe quelle matière.
export const avecPlus = (m: IdMatiere, titre: string): boolean => m === 'bca' || m === 'reproduction' || !!matiere(m)?.anatomie || /enzymolog/i.test(titre);
export const aCalculs = (m: IdMatiere): boolean => m === 'biostat' || m === 'biophysique'; // des questions dès le J0, et des annales d'avant 2021
export const rangAvecQuestions = (m: IdMatiere, r: Rang): boolean => r > 0 || aCalculs(m);
export const PREMIER_ANNALES: Rang = 3; // les annales ne commencent qu'au J3
// `prev` : la durée réglée de ce J, jamais celle de `dureeAvecQcm` (le nombre et la durée tourneraient en rond) ; `relecture` : il y a aussi la fiche à relire.
export function combienDe(m: IdMatiere, r: Rang, x: { prev: number; cartes: number; relecture: boolean; titre: string }): number {
  if (!rangAvecQuestions(m, r)) return 0;
  if (r === 0) return QUESTIONS_J0;
  const reste = x.prev - (x.cartes * SECONDES_PAR_CARTE) / 60 - (x.relecture ? RELECTURE_MIN : 0);
  const n = Math.floor(reste / (AU_CONCOURS[m] + CORRECTION_MIN) + 1e-9), plus = avecPlus(m, x.titre);
  return Math.min(plus ? QUESTIONS_MAX_PLUS : QUESTIONS_MAX, Math.max(r === 1 ? 3 : 5, plus ? Math.round(1.5 * n) : n));
}
// La durée prévue d'un J qui a plus de questions : cartes, relecture, QCM au rythme du concours avec leur correction, à 5 minutes près ; jamais moins que
// la durée réglée. Les autres J, et tous les J0, gardent la durée réglée.
export function dureeAvecQcm(m: IdMatiere, r: Rang, x: { reglee: number; cartes: number; relecture: boolean; titre: string; questions: number }): number {
  if (r === 0 || !avecPlus(m, x.titre)) return x.reglee;
  const min = (x.cartes * SECONDES_PAR_CARTE) / 60 + (x.relecture ? RELECTURE_MIN : 0) + x.questions * (AU_CONCOURS[m] + CORRECTION_MIN);
  return Math.max(x.reglee, 5 * Math.round(min / 5));
}
// Les J à partir du J3 qu'il reste à faire à une ligne avant le 19 avril, celui du jour compris. Un J raté que le J du jour regroupe n'en est pas un ; une
// ligne d'anatomie sans sa fiche n'en a aucun.
export const joursRestants = (e: Pick<EtatLigne, 'cases'>): Rang[] => RANGS.filter((r) => r >= PREMIER_ANNALES && e.cases.some((c) => c.r === r && (c.etat === 'a-faire' || ((c.etat === 'a-venir' || c.etat === 'attend-j0') && c.date < DERNIER_TOUR))));

const estAnnale = (q: Question): boolean => !q.s;
export const estSup = (q: Question): boolean => q.s === 'seance' || q.s === 'qe';
export const estRecente = (q: Pick<Question, 'a' | 'v'>): boolean => q.a >= 2021 && !/paces/i.test(q.v ?? ''); // « 2021 PACES » : comme une annale d'avant 2021
export interface Candidate { q: Question; ici: boolean } // ici : sa place est dans les pages de cette ligne
export interface ChoixJ {
  m: IdMatiere; r: Rang; combien: number; auj: number;
  questions: readonly Candidate[]; // du chapitre, possibles, avec leurs lettres à cocher ; ni colle, ni EBC, ni QE remplacé
  dernieres: ReadonlyMap<string, Reponse>;
  jLigne: number; // J restants de cette ligne, et de toutes les lignes du chapitre
  jChapitre: number;
}
export function choisirPourJ(x: ChoixJ): Question[] {
  if (!rangAvecQuestions(x.m, x.r) || x.combien <= 0) return [];
  const pris = new Set<string>(), r: Question[] = [];
  const reste = (): number => x.combien - r.length;
  // D'abord celles des pages de cette ligne, puis celles des autres pages déjà vues.
  const prendre = (l: readonly Candidate[], n: number): void => { for (const c of [...l.filter((y) => y.ici), ...l.filter((y) => !y.ici)]) { if (n <= 0 || reste() <= 0) return; if (pris.has(c.q.id)) continue; pris.add(c.q.id); r.push(c.q); n--; } };
  const jamais = x.questions.filter((c) => !x.dernieres.has(c.q.id));
  const sup = jamais.filter((c) => estSup(c.q)).sort((a, b) => (b.q.ed ?? '').localeCompare(a.q.ed ?? '')); // puis l'ordre des documents et du PDF
  if (x.r < PREMIER_ANNALES) { prendre(sup, x.combien); return r; }
  const annales = jamais.filter((c) => estAnnale(c.q)).sort((a, b) => b.q.a - a.q.a), recentes = annales.filter((c) => estRecente(c.q));
  // a. Les annales récentes, réparties entre les J qui restent.
  const ici = recentes.filter((c) => c.ici), autres = recentes.filter((c) => !c.ici);
  prendre(ici, Math.ceil(ici.length / Math.max(1, x.jLigne)));
  prendre(autres, Math.ceil(autres.length / Math.max(1, x.jChapitre)));
  // b. Les QCM sup ; en biostatistique et en biophysique, moitié-moitié avec les annales d'avant 2021.
  const vieilles = aCalculs(x.m) ? annales.filter((c) => !estRecente(c.q)) : [];
  if (vieilles.length) {
    const places = reste(), nbVieilles = Math.min(vieilles.length, Math.max(Math.floor(places / 2), places - sup.length));
    prendre(sup, places - nbVieilles);
    prendre(vieilles, nbVieilles);
  } else prendre(sup, reste());
  prendre(recentes, reste()); // c.
  // d et e. Déjà faites : les ratées et les hésitantes, puis les réussies ; la plus ancienne d'abord.
  const permise = (q: Question): boolean => estSup(q) || estRecente(q) || aCalculs(x.m);
  const faites = x.questions.flatMap((c) => { const d = x.dernieres.get(c.q.id); return d && permise(c.q) ? [{ ...c, d }] : []; }).sort((a, b) => a.d.d - b.d.d);
  prendre(faites.filter((c) => douteuse(c.q, c.d) && ilYa(c.d, x.auj) >= JOURS_A_REFAIRE), reste());
  prendre(faites.filter((c) => !douteuse(c.q, c.d) && ilYa(c.d, x.auj) >= JOURS_REUSSIES), reste());
  return r;
}
// L'ordre de la séance : les annales mélangées, puis les QCM sup dans l'ordre choisi.
export const ordreJ = (l: readonly Question[], hasard: () => number): Question[] => [...melanger(l.filter(estAnnale), hasard), ...l.filter((q) => !estAnnale(q))];
export const texteJeu = (l: readonly Question[]): string => { const a = l.filter(estAnnale).length, s = l.length - a; return [a ? `${a} annale${a > 1 ? 's' : ''}` : '', s ? `${s} QCM sup` : ''].filter(Boolean).join(', '); };
