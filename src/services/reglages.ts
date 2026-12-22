// Écriture des réglages (magasin « reglages »), la même pour toutes les rubriques. Un seul changement à la fois, appliqué sur ce
// qui est VRAIMENT dans la base, jamais sur la copie en mémoire : au démarrage cette copie contient encore les valeurs par défaut,
// et l'enregistrer effaçait les vrais réglages (test iPad du 22/12/2026).
export interface DepsReglages {
  pret: Promise<void>; // base ouverte, et on sait si ce site a le droit d'y écrire
  lire: (id: string) => Promise<unknown>;
  ecrire: (id: string, valeur: unknown) => Promise<void>;
}
export class MagasinReglages {
  private file: Promise<unknown> = Promise.resolve();
  constructor(private d: DepsReglages) {}
  // Lectures d'ensemble et changements passent dans la même file : une relecture ne remet jamais une valeur dépassée en mémoire.
  enFile<T>(f: () => Promise<T>): Promise<T> {
    const suite = this.file.then(() => this.d.pret).then(f);
    this.file = suite.catch(() => undefined);
    return suite;
  }
  // `apres` reçoit la valeur une fois qu'elle est dans la base (jamais avant). Renvoie true si quelque chose a changé.
  changer<T>(id: string, lecture: (brut: unknown) => T, f: (v: T) => T | void, apres: (v: T) => void): Promise<boolean> {
    return this.enFile(async () => {
      const avant = lecture(await this.d.lire(id));
      const copie = structuredClone(avant);
      const n = f(copie) ?? copie;
      const change = JSON.stringify(n) !== JSON.stringify(avant);
      if (change) await this.d.ecrire(id, n);
      apres(n);
      return change;
    });
  }
}
