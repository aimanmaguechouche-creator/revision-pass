// Ce que Google Agenda montre à heure fixe (étape 13 bis) : mes cours, le stage et la mineure. Calculs purs.
import { vuDe, type Cours } from './emploi';
import { CHOISIR_AU_CM } from './emploiDuTemps';
import { COULEURS, SANS_MATIERE, type Voulu } from './envoiAgenda';
import type { Edition } from './espace';
import { matiere } from './matieres';

const TITRE_MAX = 200;
export const objetCours = (id: string): string => `edt:${id}`;
export function titreCours(c: Cours): string {
  const v = vuDe(c), nom = v.m ? matiere(v.m)!.court : '';
  if (c.genre !== 'cours') return v.titre;
  return `${nom && v.titre !== nom ? `${nom} · ` : ''}${v.titre || 'Cours'}${v.aChoisir ? ` (${CHOISIR_AU_CM})` : ''}`.slice(0, TITRE_MAX);
}
// Version stable : dans mon agenda personnel, créneau occupé et rappel un jour avant. Version de test : dans son propre agenda, sans rappel.
export const voulusCours = (l: Cours[], version: Edition): Voulu[] => l.map((c) => {
  const v = vuDe(c), description = [c.prof, c.sous].filter(Boolean).join('\n');
  return { objet: objetCours(c.id), type: c.genre, jour: c.jour, heures: { debut: c.debut, fin: c.fin }, titre: titreCours(c), couleur: v.m ? COULEURS[v.m] : SANS_MATIERE, ...(description ? { description } : {}), ...(version === 'stable' ? { perso: true as const } : {}) };
});
