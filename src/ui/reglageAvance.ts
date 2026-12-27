// Réglages > Flashcards et Fonctions : les cartes préparées d'avance (étape 13 bis). Tout passe par `modifierAvance` et `reglerAvance`.
import { vuDe } from '../domain/emploi';
import { MATIERES, matiere } from '../domain/matieres';
import { dateLisible } from '../domain/revision';
import type { EtatPreparation, Preparation } from '../services/avance';
import { etatCours } from '../services/cours';
import { base } from '../services/donnees';
import { avance, etatFlashcards, modifierAvance, preparerMaintenant, pretAGenerer, reglerAvance } from '../services/flashcards';
import { EDITION } from '../services/espace';
import { bouton } from './bouton';
import { caseBouton, caseCommande, explication, fenetreReglage, groupe, interrupteur, rien } from './briques';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { bloc, type Bloc } from './reglagesRevision';
import { segments } from './segments';

export const blocAvanceFonction = (): Bloc => bloc('cartes-avance', () => etatFlashcards().cartesAvance, () => [caseCommande({ nom: 'Préparation à l\'avance', sous: 'cartes des prochains cours', icone: 'Moon', couleur: '#b7a6f7', reglage: 'cartes-avance' },
  interrupteur('Préparation des cartes à l\'avance', etatFlashcards().cartesAvance, (v) => enregistrement(reglerAvance(v)), { 'data-cartes-avance': '' }))]);

const ETATS: Record<EtatPreparation, string> = { prete: 'prêtes', 'a-faire': 'pas encore préparées', 'en-cours': 'commencées', 'chapitre-inconnu': 'chapitre ou partie à dire avec « Changer ce cours »' };
export const blocAvance = (): Bloc => {
  let message = '';
  const etat = () => { const e = etatFlashcards(); return e.cartesAvance ? avance.liste() : []; };
  const b = bloc('matieres-stables', () => { const e = etatFlashcards(); return [e.reglagesAvance, e.cartesAvance, e.enCours, message, pretAGenerer(), etat().map((x) => [x.cours.id, x.etat, vuDe(x.cours).titre]), [...e.generations.values()].filter((g) => g.travail?.avance).map((g) => g.travail!.erreur?.message)]; }, () => {
    const { reglagesAvance: r, cartesAvance, generations } = etatFlashcards(), l = etat();
    const erreur = [...generations.values()].find((g) => g.travail?.avance && g.travail.erreur)?.travail!.erreur?.message;
    const ligne = (x: Preparation): HTMLElement => h('li', { 'data-preparation': x.etat }, h('strong', {}, vuDe(x.cours).titre || 'Cours'), h('span', { class: 'detail' }, `${dateLisible(x.cours.jour, { weekday: 'long', day: 'numeric', month: 'long' })} · ${ETATS[x.etat]}`));
    return [caseBouton({ nom: 'Matières stables', sous: !cartesAvance ? 'fonction désactivée' : r.matieres.length ? r.matieres.map((m) => matiere(m)!.court).join(', ') : 'aucune cochée', icone: 'Moon', couleur: '#b7a6f7', ouvre: 'matieres-stables' }),
      fenetreReglage({ id: 'matieres-stables', titre: 'Cartes préparées d\'avance', contenu: [explication('matieres-stables'),
        cartesAvance ? null : rien('Désactivée dans Réglages > Fonctions : rien n\'est préparé.'),
        h('div', { class: 'fen-liste' }, ...MATIERES.filter((m) => !m.anatomie).map((m) => caseCommande({ nom: m.court },
          interrupteur(`Préparer d'avance : ${m.court}`, r.matieres.includes(m.id), (v) => enregistrement(modifierAvance((x) => { x.matieres = v ? [...x.matieres.filter((y) => y !== m.id), m.id] : x.matieres.filter((y) => y !== m.id); })), { 'data-stable': m.id })))),
        groupe('Jours d\'avance', segments([1, 2, 3].map((n) => ({ valeur: String(n), texte: n === 1 ? '1 jour' : `${n} jours` })), String(r.jours), (v) => { void enregistrement(modifierAvance((x) => { x.jours = Number(v) as 1 | 2 | 3; })).then((ok) => { if (!ok) b.refaire(); }); }, 'Nombre de jours d\'avance', { class: 'segments plein' })),
        groupe('Prochains cours', l.length ? h('ul', { class: 'liste-avance' }, ...l.map(ligne)) : rien(r.matieres.length ? 'Aucun cours importé ces jours-là dans ces matières.' : 'Coche d\'abord une matière.'),
          erreur ? h('p', { class: 'message', role: 'status', 'data-avance-erreur': '' }, erreur) : null,
          EDITION === 'stable' ? null : h('p', { class: 'detail' }, 'Version de test : rien ne part tout seul, seulement avec ce bouton (environ 2 à 4 appels par cours).'),
          EDITION === 'stable' ? null : bouton('Préparer maintenant', async () => { const n = await preparerMaintenant(); message = n ? '' : 'Rien à préparer.'; b.refaire(); }, 'large', { 'data-preparer': '', disabled: !cartesAvance || !pretAGenerer() || !etatCours().aCle || base.lectureSeule !== null }),
          message ? h('p', { class: 'message', role: 'status' }, message) : null)] })];
  });
  return b;
};
