// Ce que l'agenda « Révisions » doit montrer (étape 13, livraison 3), lu dans le même plan que l'écran : ce qui est fait à son jour, le plan d'aujourd'hui et
// de demain, puis les jours suivants, sans les J prévus des cours importés (`ligne.prevu`). Rien n'est écrit ici. Un J n'y est jamais deux fois : fait, sinon aujourd'hui, sinon demain, sinon plus tard.
import type { IdMatiere } from '../domain/matieres';
import { DERNIER_TOUR, estRenfort, idJ, idRenfort, type JourJ, type Ligne, type Rang } from '../domain/methodeJ';
import { COULEURS, FAIT_GRIS, idEclair, SANS_MATIERE, titreEnvoi, type Voulu } from '../domain/envoiAgenda';
import type { Heures } from '../domain/seance';
import type { Tableau } from './tableau';

export interface SourcesPlan {
  tableau: Pick<Tableau, 'aujourdhui' | 'toutes' | 'joursDe' | 'titreDe' | 'lettreDe' | 'ensemble'>;
  heuresDuJ: (id: string, jour: number) => Heures | null; // séance faite dans le site
  eclairsFaits: () => { jour: number; m: IdMatiere; heures: Heures | null }[];
  eclair: (jour: number) => IdMatiere | null; // la matière du J éclair de ce jour-là
  veille?: (jour: number) => boolean; // veille de colle : sa matière ne dépend pas du J éclair d'aujourd'hui
  enSeance?: (objet: string) => boolean; // une séance de ce J, de ce renfort ou de ce J éclair est en cours
  nomMatiere: (m: IdMatiere) => string;
}
type Commence = Pick<Voulu, 'commence' | 'siDeja'>;
export function evenementsVoulus({ tableau, heuresDuJ, eclairsFaits, eclair, veille, enSeance, nomMatiere }: SourcesPlan): Voulu[] {
  const auj = tableau.aujourdhui(), r = new Map<string, Voulu>();
  const poser = (v: Voulu): void => { if (!r.has(v.objet)) r.set(v.objet, v); };
  const seance = (l: Ligne, rang: Rang, renfort: boolean, regroupes: readonly Rang[], jour: number, heures: Heures | null, fait?: { sansHeure: boolean } | null, commence?: Commence): void => poser({
    objet: renfort ? idRenfort(l.id, rang) : idJ(l.id, rang), type: renfort ? 'renfort' : 'j', jour, heures, couleur: fait ? FAIT_GRIS : COULEURS[l.m],
    titre: titreEnvoi({ type: renfort ? 'renfort' : 'j', r: rang, regroupes, nom: tableau.titreDe(l), lettre: tableau.lettreDe(l), fait: !!fait }), ...(fait ? { fait: true as const, ...(fait.sansHeure ? { sansHeure: true as const } : {}) } : {}), ...commence,
  });
  const encours = (objet: string, siDeja = false): Commence => (enSeance?.(objet) ? { commence: true, ...(siDeja ? { siDeja: true } : {}) } : {});
  // Ce qui est fait : au jour où je l'ai fait, avec l'heure si la séance était dans le site.
  for (const l of tableau.toutes()) {
    const jours = tableau.joursDe(l.id);
    for (const j of jours) if (j.etat === 'fait') {
      const heures = j.ms === undefined ? null : heuresDuJ(j.id, j.d);
      seance(l, j.r, estRenfort(j), estRenfort(j) ? [] : regroupesPar(jours, j.r), j.d, heures, { sansHeure: heures === null });
    }
  }
  // Fait sans avoir eu de place (« facultatif ») : pas dans l'agenda (`siDeja`).
  for (const { jour, m, heures } of eclairsFaits()) poser({ objet: idEclair(jour), type: 'eclair', jour, heures, couleur: FAIT_GRIS, titre: titreEnvoi({ type: 'eclair', nom: nomMatiere(m), fait: true }), fait: true, ...(heures ? { siDeja: true as const } : { sansHeure: true as const }) });
  // Aujourd'hui et demain : les heures du plan. Un jour de repos ou de vacances, il est vide.
  const { liste: x, demain: y, aVenir } = tableau.ensemble();
  for (const [k, plan] of [x, y].entries()) {
    for (const e of plan.aujourdhui) seance(e.ligne, e.r, e.renfort, e.regroupes, auj + k, { debut: e.place.debut, fin: e.place.fin }, null, encours(e.id));
    const p = plan.places.find((z) => z.genre === 'eclair'), ouvert = k ? {} : encours(idEclair(auj), !p);
    const m = (p || ouvert.commence) && (k && !veille?.(auj + 1) && x.places.some((z) => z.genre === 'eclair') ? null : eclair(auj + k)); // celui de demain passe à la matière suivante une fois celui d'aujourd'hui fait
    if (p || ouvert.commence) poser({ objet: idEclair(auj + k), type: 'eclair', jour: auj + k, heures: p ? { debut: p.debut, fin: p.fin } : null, ...ouvert, couleur: m ? COULEURS[m] : SANS_MATIERE, titre: titreEnvoi({ type: 'eclair', nom: m ? nomMatiere(m) : null, fait: false }) });
  }
  for (let jour = auj + 2; jour < DERNIER_TOUR; jour++) for (const { prevue: p, debut, fin } of aVenir(jour).places) if (!p.ligne.prevu) seance(p.ligne, p.r, p.renfort, p.regroupes, jour, { debut, fin }, null, encours(p.id));
  // Sans place aujourd'hui : il est à son nouveau jour, avec son heure. Pendant sa séance, `garderHeures` lui laisse le créneau qu'il avait aujourd'hui.
  return [...r.values()];
}
const regroupesPar = (jours: JourJ[], r: Rang): Rang[] => jours.filter((j) => j.etat === 'regroupe' && j.avec === r).map((j) => j.r).sort((a, b) => a - b);
