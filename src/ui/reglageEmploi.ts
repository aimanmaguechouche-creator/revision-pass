// Réglages > Planning > « Matières de l'emploi du temps » (étape 13 bis) : la matière de chaque UE lue dans mes PDF. Tout passe par `emploi.regler`.
import { MATIERES, type IdMatiere } from '../domain/matieres';
import { emploi } from '../services/flashcards';
import { caseBouton, explication, fenetreReglage, rien } from './briques';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { bloc, type Bloc } from './reglagesRevision';

export const blocMatieresUE = (): Bloc => bloc('matieres-ue', () => emploi.ues().map((u) => [u.cle, u.nom, u.m, u.choisie]), () => {
  const l = emploi.ues(), sans = l.filter((u) => !u.m).length;
  const ligne = (u: (typeof l)[number]): HTMLElement => {
    const s = h('select', { class: 'champ', 'aria-label': `Matière : ${u.nom}`, 'data-ue': u.cle }, u.m ? null : h('option', { value: '', selected: true }, 'Choisir…'), ...MATIERES.map((m) => h('option', { value: m.id, selected: m.id === u.m }, m.court)));
    s.addEventListener('change', () => { if (s.value) void enregistrement(emploi.regler(u.cours, s.value as IdMatiere)).then(() => s.blur()); });
    return h('label', { class: 'ue-matiere' }, h('span', {}, u.nom), s);
  };
  return [caseBouton({ nom: 'Matières des cours', sous: !l.length ? 'après ton premier import' : sans ? `${sans} à dire` : `${l.length} UE reconnue${l.length > 1 ? 's' : ''}`, icone: 'Calendar', couleur: '#8fdcff', ouvre: 'matieres-ue' }),
    fenetreReglage({ id: 'matieres-ue', titre: 'Matières des cours importés', contenu: [explication('matieres-ue'), l.length ? h('div', { class: 'ue-liste' }, ...l.map(ligne)) : rien('Aucun emploi du temps importé : Planning, « Importer ».')] })];
});
