// La préparation d'avance (étape 13 bis) : quels cours importés préparer, et le budget du jour d'après mes vrais cours. Ne fait aucun appel elle-même.
import { chapitreVise, coursDuBudget, partieSure, suiteAvance, type ReglagesAvance, type Vise } from '../domain/avance';
import type { Chapitre } from '../domain/chapitres';
import { aLieu, vuDe, type Cours } from '../domain/emploi';
import type { Carte } from '../domain/flashcards';
import type { CoursDuJour } from '../domain/gemini';
import { matiere, type IdMatiere } from '../domain/matieres';
import type { PagesLigne } from '../domain/methodeJ';

export interface DepsAvance {
  reglages: () => ReglagesAvance;
  actif: () => boolean;
  aujourdhui: () => number;
  du: (jour: number) => Cours[]; // cours importés de ce jour
  cours: (id: string) => Cours | undefined;
  importe: () => boolean;
  ajoute: (id: string) => boolean; // déjà dans le tableau de suivi
  chapitres: () => Chapitre[];
  trouver: (m: IdMatiere, n: number) => Chapitre | undefined;
  lignes: () => { id: string; j0: number }[];
  pagesLigne: (id: string) => { chapitre: Chapitre; pages: PagesLigne[] } | null;
  ligneDe: (c: Carte) => string | null;
  aFaire: (c: Chapitre, partie: number | null, pages: PagesLigne[] | null) => number; // pages encore sans carte, relecture comprise
  occupe: (c: Chapitre) => boolean; // une génération attend ou travaille dans ce chapitre
  preparer: (m: IdMatiere, n: number, partie: number, cours: string) => Promise<boolean>;
}
export type EtatPreparation = 'prete' | 'a-faire' | 'en-cours' | 'chapitre-inconnu';
export interface Preparation { cours: Cours; vise: Vise | null; partie: number | null; etat: EtatPreparation }
export class Avance {
  constructor(private d: DepsAvance) {}
  private vise = (c: Cours): Vise | null => chapitreVise(c, this.d.chapitres(), this.d.trouver);
  // Les cours des prochains jours, dans mes matières stables, pas encore ajoutés.
  liste(): Preparation[] {
    const r = this.d.reglages(), auj = this.d.aujourdhui();
    return Array.from({ length: r.jours }, (_, k) => auj + 1 + k).flatMap((j) => this.d.du(j)).filter((c) => c.genre === 'cours' && aLieu(c) && !this.d.ajoute(c.id)).flatMap((cours): Preparation[] => {
      const m = vuDe(cours).m;
      if (!m || !r.matieres.includes(m)) return [];
      const vise = this.vise(cours), partie = vise?.sur ? partieSure(vise) : null;
      if (!vise || partie === null) return [{ cours, vise, partie: null, etat: 'chapitre-inconnu' }];
      return [{ cours, vise, partie, etat: this.d.occupe(vise.chapitre) ? 'en-cours' : this.d.aFaire(vise.chapitre, partie, null) ? 'a-faire' : 'prete' }];
    });
  }
  // Demande tout ce qui manque. Rend le nombre de cours demandés.
  async demander(): Promise<number> {
    if (!this.d.actif()) return 0;
    let n = 0;
    for (const x of this.liste()) if (x.etat === 'a-faire' && await this.d.preparer(x.vise!.chapitre.matiere, x.vise!.chapitre.numero, x.partie!, x.cours.id)) n++;
    return n;
  }
  // Le cours attend-il encore cette carte ? Retiré, annulé, changé de chapitre ou déjà ajouté sans elle : non. Chapitre plus reconnu (fiche en panne) : on garde.
  attendu = (id: string): boolean => { const c = this.d.cours(id); return !!c && aLieu(c) && !this.d.ajoute(id); };
  suite = (c: Carte): Carte | null => suiteAvance(c, {
    dansUneLigne: (x) => this.d.ligneDe(x) !== null,
    attendue: (id, x) => { const cours = this.d.cours(id), v = cours && this.vise(cours); return this.attendu(id) && (!v || (v.chapitre.matiere === x.matiere && v.chapitre.numero === x.chapitre)); },
  });
  // Cartes déjà prêtes pour ce cours, pas encore montrées.
  pretes = (cartes: Carte[], id: string): number => cartes.filter((c) => c.avance === id && c.etat === 'preparee').length;
  // Budget du jour : les lignes d'aujourd'hui, puis les cours importés d'aujourd'hui pas encore ajoutés. Sans fiche, rien ne peut être demandé : pas compté.
  budget(): CoursDuJour[] | null {
    const auj = this.d.aujourdhui(), l = this.d.lignes();
    return coursDuBudget({
      importe: this.d.importe(), tableauVide: !l.length,
      pagesLignes: l.filter((x) => x.j0 === auj).map((x) => { const p = this.d.pagesLigne(x.id); return p && this.d.aFaire(p.chapitre, null, p.pages); }),
      pagesImportes: this.d.du(auj).filter((c) => c.genre === 'cours' && aLieu(c) && !this.d.ajoute(c.id)).map((c) => {
        const v = this.vise(c), m = vuDe(c).m;
        return v ? this.d.aFaire(v.chapitre, v.partie ?? partieSure(v), null) : m && matiere(m)!.anatomie ? null : 1; // chapitre pas encore connu : un cours ordinaire
      }),
    });
  }
}
