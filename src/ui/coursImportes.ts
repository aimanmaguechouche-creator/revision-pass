// Mes cours importés dans « Ma journée » (étape 13 bis, aperçus 2 et 3) : leur bloc, « Changer ce cours », et les cours passés qui attendent d'aller dans
// « Mes cours ». Rien n'est calculé ici : services/emploi.ts écrit, domain/emploi.ts décide de ce qui est montré.
import { estAnnule, remplacement, vuDe, type Correction, type Cours } from '../domain/emploi';
import { CHOISIR_AU_CM } from '../domain/emploiDuTemps';
import { matiere } from '../domain/matieres';
import { texteHeure } from '../domain/plages';
import { dateLisible } from '../domain/revision';
import { base } from '../services/donnees';
import { telechargerFiches } from '../services/fichesCorrigees';
import { avance, emploi, etatFlashcards, tableau, validation } from '../services/flashcards';
import { bouton } from './bouton';
import { choixChapitre, choixDe, choixMatiere, remplacementDe, type ChoixCours } from './choixChapitre';
import { h } from './dom';
import { messageAnnulable } from './enregistre';
import { icone } from './icones';
import type { BlocJour } from './journee';
import { couleurDe, iconeDeMatiere } from './tuile';

const pretes = (c: Cours): HTMLElement | null => { const n = avance.pretes(etatFlashcards().cartes, c.id); return n ? h('p', { class: 'detail', 'data-cartes-pretes': String(n) }, `${n} flashcard${n > 1 ? 's' : ''} déjà prête${n > 1 ? 's' : ''} : montrée${n > 1 ? 's' : ''} dès que tu ajoutes ce cours.`) : null; };
type Quoi = 'chapitre' | 'matiere' | 'annule';
let change: { id: string; quoi: Quoi | null; o: ChoixCours } | null = null; // « Changer ce cours », gardé tant que l'app est ouverte
export const fermerChange = (): void => { change = null; };
export const ouvrirChange = (c: Cours, quoi: Quoi = 'matiere'): void => { const r = remplacement(c); change = { id: c.id, quoi, o: choixDe(quoi === 'chapitre' ? vuDe(c).m : null, r) }; };
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const heures = (c: Cours): string => `${texteHeure(c.debut)} – ${texteHeure(c.fin)}`;
const NOMS = { cours: 'Cours', stage: 'Stage', mineure: 'Mineure' } as const;

export interface GestesCours { redessine: () => void; avant: () => void; ajouter: (c: Cours) => void; voir: (ligne: string) => void; agir: (f: () => Promise<unknown>) => Promise<boolean>; fini: (id: string, c: Cours) => HTMLElement | null; mention: (id: string, c: Cours) => HTMLElement | null }
// Un cours, à sa place dans la journée, dans la couleur de sa matière.
export function vueCours(c: Cours, jour: number, g: GestesCours): BlocJour {
  const v = vuDe(c), annule = estAnnule(c), couleur = annule ? 'couleur-fait' : v.m ? couleurDe(v.m) : 'couleur-libre', nomIcone = v.m ? iconeDeMatiere(v.m) : c.genre === 'mineure' ? 'GraduationCap' : 'Calendar';
  const ligne = emploi.ligneDe(c.id), titre = v.titre || 'Cours', id = `edt:${c.id}`;
  const sous = c.genre !== 'cours' ? null : v.aChoisir ? CHOISIR_AU_CM : v.m ? matiere(v.m)!.court : 'matière à dire';
  return {
    cle: id, debut: c.debut, fin: c.fin, genre: annule ? 'fait' : 'libre', attrs: { 'data-cours-edt': c.id }, couleur, icone: annule ? 'Ban' : nomIcone, titre,
    sous: [annule ? 'Pas de cours' : NOMS[c.genre], sous, ligne ? 'dans Mes cours' : null, annule ? null : g.mention(id, c)], aFaire: false, actif: !annule, sansHeuresEnTete: true,
    detail: () => [
      h('div', { class: 'dj-cours' }, h('span', { class: `tuile t58 ${couleur}`, 'aria-hidden': 'true' }, icone(nomIcone, 32)), h('div', {}, h('p', { class: 'detail', 'data-detail-heures': '' }, `${NOMS[c.genre]} · ${heures(c)}`), h('h2', {}, titre))),
      h('p', { class: 'detail' }, [annule ? 'Pas de cours : le créneau est libre.' : null, v.aChoisir ? CHOISIR_AU_CM.replace(/^./, (x) => x.toUpperCase()) : null, sous && sous !== CHOISIR_AU_CM && c.genre === 'cours' ? sous : null, c.prof || null, remplacement(c) ? `prévu : ${vuDe({ ...c, corr: undefined }).titre}` : null].filter(Boolean).join(' · ') || (c.genre === 'stage' ? 'Ni cours, ni J : le créneau est seulement occupé.' : 'Aucun J n\'est placé à ces heures-là.')),
      annule ? null : g.mention(id, c),
      annule || ligne ? null : pretes(c),
      h('div', { class: 'dj-actions' },
        annule || c.genre !== 'cours' ? null : ligne ? bouton('Voir dans Mes cours', () => g.voir(ligne), 'large', { 'data-voir-cours': ligne })
          : jour > tableau.aujourdhui() ? null : (() => { const b = bouton('Ajouter à mes cours', () => g.ajouter(c), 'principal grand', { 'data-ajouter-depuis': c.id, ...verrou() }); b.prepend(icone('Plus', 20)); return b; })(),
        c.genre === 'mineure' && !annule ? null : bouton('Changer ce cours', () => { g.avant(); const r = remplacement(c); change = { id: c.id, quoi: annule ? 'annule' : r ? (r.m === c.m ? 'chapitre' : 'matiere') : null, o: choixDe(c.m, r) }; g.redessine(); }, 'large', { 'data-changer-cours': c.id, ...verrou() }),
        c.genre === 'mineure' && !annule ? bouton('Pas de cours', () => enregistrer(c, { annule: true }, g), 'large', { 'data-pas-de-mineure': c.id, ...verrou() }) : null,
        annule ? null : g.fini(id, c)),
    ],
  };
}
async function enregistrer(c: Cours, corr: Correction | null, g: GestesCours): Promise<void> {
  let annuler: (() => Promise<unknown>) | null = null;
  const ok = await g.agir(async () => { annuler = await validation.changer(c.id, corr); if (annuler) change = null; return annuler; });
  if (!ok) return;
  if (corr && 'titre' in corr) telechargerFiches(c.id);
  messageAnnulable(corr === null ? 'Le cours prévu est revenu' : 'annule' in corr ? 'Cours retiré, créneau libre' : `Cours remplacé : ${corr.titre}`, () => g.agir(async () => annuler!()));
}

// ---- « Changer ce cours » : prévu, à la place, et trois réponses ---------------------------------------------------------------------------------------------
const CHOIX: [Quoi, string][] = [['chapitre', 'Un autre chapitre'], ['matiere', 'Une autre matière'], ['annule', 'Pas de cours']];
export function vueChange(g: GestesCours): HTMLElement | null {
  const k = change, c = k ? emploi.cours(k.id) : undefined;
  if (!k || !c) return null;
  const { o } = k, prevu = vuDe({ ...c, corr: undefined }), quoi: Quoi | null = c.genre === 'cours' ? k.quoi : 'annule', r = quoi === 'annule' ? null : quoi && remplacementDe(o);
  const nomM = (m: Cours['m']): string => (m ? matiere(m)!.court : c.genre === 'cours' ? 'matière à dire' : NOMS[c.genre]);
  const place = quoi === 'annule' ? { classe: 'couleur-fait', haut: 'créneau libre', titre: 'Pas de cours' } : { classe: o.m && quoi ? couleurDe(o.m) : 'couleur-libre', haut: `${heures(c)} · ${quoi ? nomM(o.m) : '…'}`, titre: r ? r.titre : '…' };
  const choisir = (q: Quoi): void => { if (k.quoi === q) return; k.quoi = q; if (q === 'chapitre' && c.m && o.m !== c.m) k.o = choixDe(c.m, null); if (q === 'matiere' && o.m === c.m) k.o = choixDe(null, null); g.redessine(); };
  const valider = bouton(quoi === 'annule' ? 'Retirer ce cours' : 'Remplacer', () => { const x: Correction | null = quoi === 'annule' ? { annule: true } : remplacementDe(k.o); return x ? enregistrer(c, x, g) : undefined; }, 'principal grand', { 'data-valider-change': '', disabled: !quoi || (quoi !== 'annule' && !r) || base.lectureSeule !== null });
  const aLaPlace = h('strong', {}, place.titre);
  const fen = h('section', { class: 'changer', 'data-changer': c.id },
    h('div', { class: 'prevu-place' },
      h('div', {}, h('p', { class: 'mini-titre' }, 'Prévu par la fac'), h('div', { class: 'boite-cours prevue' }, h('span', {}, `${heures(c)} · ${nomM(c.m)}`), h('strong', {}, prevu.titre))),
      h('span', { class: 'fleche-place', 'aria-hidden': 'true' }, icone('ArrowRight', 26)),
      h('div', {}, h('p', { class: 'mini-titre' }, 'À la place'), h('div', { class: `boite-cours ${place.classe}`, 'data-a-la-place': '' }, h('span', {}, place.haut), aLaPlace))),
    c.genre === 'cours' ? h('p', { class: 'question' }, 'Qu\'est-ce que le prof a fait ?') : null,
    c.genre === 'cours' ? h('div', { class: 'trois-choix', role: 'group', 'aria-label': 'Qu\'est-ce que le prof a fait ?' }, ...CHOIX.map(([q, texte]) => { const b = h('button', { type: 'button', 'aria-pressed': String(k.quoi === q), 'data-quoi': q }, texte); b.addEventListener('click', () => choisir(q)); return b; })) : null,
    quoi === 'matiere' || (quoi === 'chapitre' && !c.m) ? h('div', { class: 'form-bloc' }, h('p', { class: 'question' }, 'Quelle matière ?'), choixMatiere(o, g.redessine)) : null,
    (quoi === 'chapitre' || quoi === 'matiere') && o.m ? h('div', {}, h('p', { class: 'question' }, 'Quel chapitre a-t-il fait ?'), choixChapitre(o, g.redessine)) : null,
    h('div', { class: 'form-fin' }, valider, c.corr ? bouton('Revenir au cours prévu', () => enregistrer(c, null, g), 'large', { 'data-revenir-prevu': '', ...verrou() }) : null));
  fen.addEventListener('choix', () => { const x = remplacementDe(k.o); valider.disabled = !x || base.lectureSeule !== null; aLaPlace.textContent = x?.titre ?? '…'; }); // titre libre : sans redessiner pendant que j'écris
  return fen;
}

// ---- cours passés cochés dans l'aperçu : l'écran « Ajouter un cours » s'ouvre pour chacun, avec « fait / pas fait » --------------------------------------------------
export function vueAAjouter(continuer: (c: Cours) => void, g: Pick<GestesCours, 'agir'>): HTMLElement | null {
  const l = emploi.aAjouter(), c = l[0];
  if (!c) return null;
  const nom = vuDe(c).titre;
  return h('div', { class: 'message-court', 'data-cours-a-ajouter': String(l.length) }, icone('BookOpen', 18), h('span', {}, h('strong', {}, l.length > 1 ? `${l.length} cours passés à ajouter à Mes cours` : 'Un cours passé à ajouter à Mes cours'), ` : ${l.length > 1 ? 'd\'abord ' : ''}${nom}, ${dateLisible(c.jour)}.`),
    h('div', { class: 'actions' }, bouton('Continuer', () => continuer(c), 'accent petit', { 'data-continuer-ajout': '', ...verrou() }),
      bouton('Laisser de côté', async () => { if (await g.agir(() => emploi.oublier(l.map((x) => x.id)))) messageAnnulable(l.length > 1 ? `${l.length} cours laissés de côté` : 'Cours laissé de côté', () => g.agir(() => emploi.attendre(l.map((x) => x.id)))); }, 'petit', { 'data-laisser-cote': '', ...verrou() })));
}
