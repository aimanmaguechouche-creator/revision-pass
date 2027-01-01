// À la fin d'un CM importé que je n'ai pas touché, le site l'ajoute lui-même à « Mes cours » (étape 13 bis, demande du 31/12/2026) : mêmes J, mêmes pages
// proposées que dans le formulaire. Une seule fois par CM (`valide`). Aucun J n'est noté fait. N'écrit que par `emploi` et `tableau`.
import { chapitreVise } from '../domain/avance';
import { fichePrincipale, type Chapitre } from '../domain/chapitres';
import { estAnnule, remplacement, vuDe, type Correction, type Cours } from '../domain/emploi';
import { matiere, type IdMatiere } from '../domain/matieres';
import { estAnatomie, type Confirmation, type Ligne } from '../domain/methodeJ';
import { morceauPropose, pagesDe, type Etendue } from '../domain/pagesLigne';
import { coursAValider, longueurDe, PREFIXE_LIGNE, vientDe } from '../domain/prevus';
import { jourRevision } from '../domain/revision';
import type { Emploi } from './emploi';
import type { Tableau } from './tableau';

export interface DepsValidation {
  emploi: Emploi;
  tableau: Tableau;
  chapitres: () => Chapitre[];
  trouver: (m: IdMatiere, n: number) => Chapitre | undefined;
  pret: () => boolean; // tout est lu, et je peux écrire
  minute: () => number;
  horloge: () => number;
  journal: (contexte: string, e: unknown) => void;
}
export interface Proposition { m: IdMatiere; chapitre: Chapitre | null; titre: string; plage: Etendue | null; conf: Confirmation | null }
const ESSAIS = 3; // un cours qui refuse de s'écrire n'est pas retenté sans fin
const DELAI_CARTES_MS = 30 * 60_000;
export const DEJA_FAIT = 'un J de ce cours est déjà fait, il reste donc dans Mes cours. Pour l\'enlever quand même : « Voir dans Mes cours », puis « Supprimer ce cours ».';

export class Validation {
  private enCours = false;
  private encore = false;
  private rates = new Map<string, number>();
  constructor(private d: DepsValidation) {}
  private titre = (l: Ligne): string => this.d.tableau.chapitreDe(l)?.titre ?? l.titre;
  private etat = (): ReturnType<typeof coursAValider> => coursAValider(this.d.emploi.tous(), this.d.tableau.toutes(), this.d.tableau.aujourdhui(), this.d.minute(), this.titre);
  // CM finis dont la matière est inconnue : c'est à moi de la dire.
  sansMatiere = (): Cours[] => this.etat().aDire;

  // Ce que le formulaire proposerait pour ce cours. `sauf` : sa ligne, si elle existe déjà. Rien n'est inventé : dans le doute, pas de chapitre.
  proposition(c: Cours, sauf?: string): Proposition | null {
    const { m, titre } = vuDe(c), r = remplacement(c);
    if (!m) return null;
    const vise = chapitreVise(c, this.d.chapitres(), this.d.trouver), nom = titre || matiere(m)!.court;
    if (!vise) return { m, chapitre: null, titre: nom, plage: null, conf: (r && r.c === null) || estAnatomie(m) ? null : 'chapitre' }; // anatomie : sa fiche n'est pas encore là, c'est normal ; titre que j'ai écrit moi-même : rien à demander
    if (!r && estAnatomie(m)) return { m, chapitre: null, titre: nom, plage: null, conf: null }; // la fiche est rattachée par `rattacher`, seulement sans aucun doute
    if (vise.chapitre.choix && !fichePrincipale(vise.chapitre)) return { m, chapitre: null, titre: vise.chapitre.titre, plage: null, conf: 'chapitre' }; // quelle fiche suit mon prof ?
    const { suite, situation } = this.d.tableau.proposer(vise.chapitre, sauf), x = morceauPropose(vise.chapitre, suite, situation, vise.partie);
    return { m, chapitre: vise.chapitre, titre: vise.chapitre.titre, plage: x && [x.de, x.a], conf: x ? 'page' : null };
  }
  private vues = (p: Proposition): object => (p.chapitre && p.plage ? { pagesVues: pagesDe(this.d.tableau.proposer(p.chapitre).suite, ...p.plage) } : {});

  // Appelée souvent (ouverture, chaque minute, chaque changement) : ne fait rien s'il n'y a rien à faire.
  async suivre(): Promise<void> {
    if (this.enCours) { this.encore = true; return; }
    this.enCours = true;
    try {
      do { this.encore = false; if (this.d.pret()) await this.passer(); } while (this.encore);
    } catch (e) { this.d.journal('cours ajouté tout seul', e); } finally { this.enCours = false; }
  }
  private async passer(): Promise<void> {
    const { emploi, tableau } = this.d, { faits, aCreer } = this.etat();
    if (faits.length) await emploi.valider(faits.map((c) => c.id));
    for (const [i, c] of aCreer.entries()) {
      const n = this.rates.get(c.id) ?? 0, p = this.proposition(c);
      if (!p || n >= ESSAIS) continue;
      try {
        const l = await tableau.ajouter({
          id: `${PREFIXE_LIGNE}${c.id}-xauto`, m: p.m, chapitre: p.chapitre, titre: p.titre, j0: c.jour, plage: p.plage, ...this.vues(p), dif: 'moyen', long: longueurDe(c), cree: this.d.horloge() + i,
          ...(c.jour === tableau.aujourdhui() ? { fin: c.fin } : {}), ...(p.conf ? { conf: p.conf } : {}),
        });
        if (!l) return; // une autre action s'écrit : repris au prochain passage
        await emploi.valider([c.id]);
      } catch (e) { this.rates.set(c.id, n + 1); this.d.journal('cours ajouté tout seul', e); }
    }
    await this.rattacher();
    // Page pas confirmée : ses cartes se préparent le soir (18 h), jamais dans la demi-heure qui suit l'ajout, pour me laisser répondre.
    const t = this.d.horloge();
    for (const l of tableau.aConfirmer()) if (l.conf === 'page' && this.leSoir(l, t)) await tableau.generer(l.id);
  }
  // La fiche d'un cours d'anatomie est arrivée, et le site en est sûr : ses pages lui sont données, ses J partent d'aujourd'hui.
  private async rattacher(): Promise<void> {
    const { tableau } = this.d;
    for (const l of tableau.toutes()) {
      const x = tableau.ficheSure(l), cle = `fiche:${l.id}`, n = this.rates.get(cle) ?? 0;
      if (!x || n >= ESSAIS) continue;
      try { if (!(await tableau.corriger(l.id, x))) return; } catch (e) { this.rates.set(cle, n + 1); this.d.journal('fiche d\'anatomie rattachée', e); }
    }
  }
  private leSoir = (l: Ligne, t: number): boolean => t - l.cree >= DELAI_CARTES_MS && (jourRevision(t) > jourRevision(l.cree) || this.d.minute() >= 18 * 60);

  // « Changer ce cours », même après coup : sa ligne suit. Rend de quoi annuler ; `null` : rien n'a été fait.
  async changer(id: string, corr: Correction | null): Promise<(() => Promise<boolean>) | null> {
    const { emploi, tableau } = this.d, c = emploi.cours(id), lid = emploi.ligneDe(id), avant = lid ? tableau.ligne(lid) : undefined;
    if (!c) return null;
    const retirer = !!corr && 'annule' in corr;
    if (avant && retirer) {
      if (tableau.joursDe(avant.id).some((j) => j.etat === 'fait')) throw new Error(DEJA_FAIT);
      if (!(await tableau.supprimer(avant.id))) return null;
    }
    const pages = avant && tableau.pages(avant), chapitre = avant && tableau.chapitreDe(avant);
    const r = await emploi.changer(id, corr);
    if (!r) return null;
    if (avant && !retirer) await this.accorder(avant, emploi.cours(id)!);
    else if (!avant && !retirer && estAnnule(c)) await this.remettre(id);
    return async () => {
      if (!(await emploi.changer(id, r.avant))) return false;
      if (avant && retirer) return (await tableau.restaurer(`lignes:${avant.id}`)) !== null;
      if (avant) return (await tableau.corriger(avant.id, { m: avant.m, chapitre: chapitre ?? null, titre: avant.titre, plage: pages?.plage ?? null, conf: avant.conf ?? null, dep: { valeur: avant.dep } })) !== null;
      const l = emploi.ligneDe(id);
      return !(estAnnule(c) && l) || !!(await tableau.supprimer(l));
    };
  }
  // La ligne prend le nouveau chapitre, avec les pages que le formulaire proposerait. Même chapitre et même partie : elle ne bouge pas.
  private async accorder(l: Ligne, c: Cours): Promise<void> {
    const p = this.proposition(c, l.id), { tableau } = this.d;
    const vise = estAnatomie(l.m) && vuDe(c).m === l.m ? chapitreVise(c, this.d.chapitres(), this.d.trouver) : null;
    if (vise && !remplacement(c) && tableau.chapitreDe(l)?.cle === vise.chapitre.cle) return; // « Revenir au cours prévu » : c'est déjà sa fiche
    if (!p || (p.m === l.m && p.chapitre && tableau.chapitreDe(l)?.cle === p.chapitre.cle && (remplacement(c)?.p ?? null) === null)) return;
    await tableau.corriger(l.id, { m: p.m, chapitre: p.chapitre, titre: p.titre, plage: p.plage, ...this.vues(p), conf: p.conf });
  }
  // « Pas de cours » annulé : sa ligne revient de la corbeille ; elle n'y est plus, le CM est validé de nouveau.
  private async remettre(id: string): Promise<void> {
    const { emploi, tableau } = this.d, c = emploi.cours(id), x = (await tableau.supprimees()).find((y) => vientDe(String(y.idOrigine), id));
    if (x) { const l = await tableau.restaurer(x.id); if (l && c) await this.accorder(l, c); } else if (c?.valide) await emploi.devalider([id]);
  }
}
