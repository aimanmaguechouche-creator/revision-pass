// Ce que l'agenda « Révisions » doit montrer (étape 13, livraison 3), lu dans le même plan que l'écran : ce qui est fait à son jour, le plan d'aujourd'hui et
// de demain, puis les heures indicatives, sans les J prévus des cours importés (`ligne.prevu`). Rien n'est écrit ici. Un J n'y est jamais deux fois : fait, sinon aujourd'hui, sinon demain, sinon plus tard.
import type { IdMatiere } from '../domain/matieres';
import { DERNIER_TOUR, estRenfort, idJ, idRenfort, type Entree, type JourJ, type Ligne, type Rang } from '../domain/methodeJ';
import { COULEURS, FAIT_GRIS, idEclair, SANS_MATIERE, titreEnvoi, type Voulu } from '../domain/envoiAgenda';
import type { Heures } from '../domain/seance';
import type { Tableau } from './tableau';

export interface SourcesPlan {
  tableau: Pick<Tableau, 'aujourdhui' | 'toutes' | 'joursDe' | 'chapitreDe' | 'pages' | 'liste' | 'demain' | 'aVenir'>;
  heuresDuJ: (id: string, jour: number) => Heures | null; // séance faite dans le site
  eclairsFaits: () => { jour: number; m: IdMatiere; heures: Heures | null }[];
  eclair: (jour: number) => IdMatiere | null; // la matière du J éclair de ce jour-là
  veille?: (jour: number) => boolean; // veille de colle : sa matière ne dépend pas du J éclair d'aujourd'hui
  enSeance?: (objet: string) => boolean; // une séance de ce J, de ce renfort ou de ce J éclair est en cours
  nomMatiere: (m: IdMatiere) => string;
}
type Commence = Pick<Voulu, 'commence' | 'siDeja'>;
// « partie N » : entre les lignes d'un même chapitre (sans chapitre dans le site : même matière et même titre), dans l'ordre de leurs pages dans la fiche ;
// pages inconnues pour l'une d'elles, ou identiques : ordre des J0. Une seule ligne : rien. Calculé à chaque fois, donc renuméroté tout seul.
function numerosDesParties(tableau: SourcesPlan['tableau']): Map<string, number> {
  const chapitres = new Map<string, Ligne[]>();
  for (const l of tableau.toutes()) { // déjà dans l'ordre des J0
    const c = tableau.chapitreDe(l), cle = `${l.m} ${c ? `chapitre ${c.cle}` : l.c === null ? `titre ${l.titre.trim().toLowerCase()}` : `numéro ${l.c}`}`;
    chapitres.set(cle, [...(chapitres.get(cle) ?? []), l]);
  }
  return new Map([...chapitres.values()].filter((x) => x.length > 1).flatMap((lignes) => {
    const debuts = new Map(lignes.map((l) => [l.id, tableau.pages(l).plage?.[0]]));
    const ordre = [...debuts.values()].includes(undefined) ? lignes : [...lignes].sort((a, b) => debuts.get(a.id)! - debuts.get(b.id)!);
    return ordre.map((l, i): [string, number] => [l.id, i + 1]);
  }));
}
export function evenementsVoulus({ tableau, heuresDuJ, eclairsFaits, eclair, veille, enSeance, nomMatiere }: SourcesPlan): Voulu[] {
  const auj = tableau.aujourdhui(), r = new Map<string, Voulu>();
  const poser = (v: Voulu): void => { if (!r.has(v.objet)) r.set(v.objet, v); };
  const nom = (l: Ligne): string => tableau.chapitreDe(l)?.titre ?? l.titre, parties = numerosDesParties(tableau);
  const seance = (l: Ligne, rang: Rang, renfort: boolean, regroupes: readonly Rang[], jour: number, heures: Heures | null, fait?: { sansHeure: boolean } | null, commence?: Commence): void => poser({
    objet: renfort ? idRenfort(l.id, rang) : idJ(l.id, rang), type: renfort ? 'renfort' : 'j', jour, heures, couleur: fait ? FAIT_GRIS : COULEURS[l.m],
    titre: titreEnvoi({ type: renfort ? 'renfort' : 'j', r: rang, regroupes, nom: nom(l), partie: parties.get(l.id), fait: !!fait }), ...(fait ? { fait: true as const, ...(fait.sansHeure ? { sansHeure: true as const } : {}) } : {}), ...commence,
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
  for (const { jour, m, heures } of eclairsFaits()) poser({ objet: idEclair(jour), type: 'eclair', jour, heures, couleur: FAIT_GRIS, titre: titreEnvoi({ type: 'eclair', nom: nomMatiere(m), fait: true }), fait: true, ...(heures ? {} : { sansHeure: true as const }) });
  // Aujourd'hui et demain : les heures du plan. Un jour de repos ou de vacances, il est vide.
  const x = tableau.liste(), y = tableau.demain();
  for (const [k, plan] of [x, y].entries()) {
    for (const e of plan.aujourdhui) seance(e.ligne, e.r, e.renfort, e.regroupes, auj + k, { debut: e.place.debut, fin: e.place.fin }, null, encours(e.id));
    const p = plan.places.find((z) => z.genre === 'eclair'), ouvert = k ? {} : encours(idEclair(auj), !p);
    const m = (p || ouvert.commence) && (k && !veille?.(auj + 1) && x.places.some((z) => z.genre === 'eclair') ? null : eclair(auj + k)); // celui de demain passe à la matière suivante une fois celui d'aujourd'hui fait
    if (p || ouvert.commence) poser({ objet: idEclair(auj + k), type: 'eclair', jour: auj + k, heures: p ? { debut: p.debut, fin: p.fin } : null, ...ouvert, couleur: m ? COULEURS[m] : SANS_MATIERE, titre: titreEnvoi({ type: 'eclair', nom: m ? nomMatiere(m) : null, fait: false }) });
  }
  // Sans place : « toute la journée » seulement à sa date. En retard et sans place : seulement dans le site, sauf pendant sa séance, s'il avait un créneau aujourd'hui.
  const sansPlace = (l: Entree[], jour: number): void => { for (const e of l) { const c = jour === auj ? encours(e.id, e.date !== jour) : {}; if (e.date === jour || c.commence) seance(e.ligne, e.r, e.renfort, e.regroupes, jour, null, null, c); } };
  sansPlace([...x.sansPlace, ...x.repousses], auj);
  sansPlace([...y.sansPlace, ...y.repousses], auj + 1);
  for (let jour = auj + 2; jour < DERNIER_TOUR; jour++) {
    const { places, journee } = tableau.aVenir(jour);
    for (const { prevue: p, debut } of places) if (!p.ligne.prevu) seance(p.ligne, p.r, p.renfort, [], jour, { debut, fin: debut + p.duree });
    for (const p of journee) if (!p.ligne.prevu) seance(p.ligne, p.r, p.renfort, [], jour, null);
  }
  return [...r.values()];
}
const regroupesPar = (jours: JourJ[], r: Rang): Rang[] => jours.filter((j) => j.etat === 'regroupe' && j.avec === r).map((j) => j.r).sort((a, b) => a - b);
