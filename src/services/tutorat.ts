// Mes colles et mes séances de tutorat (étape 13 bis) : le seul à écrire leurs lignes, dans les réglages (donc dans la sauvegarde). Supprimé : à la corbeille, 30 jours.
import { blocTutorat, creneauValable, idTutorat, lireCreneau, ordreTutorat, PREFIXE_TUTORAT, valeurDe, type Creneau } from '../domain/tutorat';
import type { Bloc } from '../domain/plages';
import type { Op } from './base';

export interface DepsTutorat {
  lire: (id: string) => Promise<unknown>; // la valeur d'une ligne des réglages
  ecrire: (ops: Op[]) => Promise<void>;
  enFile: <T>(f: () => Promise<T>) => Promise<T>;
  corbeille: () => Promise<Record<string, unknown>[]>;
  restaurer: (cle: string) => Promise<boolean>;
  peutEcrire: () => boolean;
  horloge: () => number;
  notifier: () => void;
}
export const CHANGE_TUTORAT = 'Ce créneau a changé ailleurs. Regarde-le de nouveau, puis réessaie.';
export interface CreneauSupprime { cle: string; creneau: Creneau; date: number }
export class Tutorat {
  private l = new Map<string, Creneau>();
  constructor(private d: DepsTutorat) {}
  charger(lignes: Record<string, unknown>[]): void { this.l = new Map(lignes.flatMap((x) => { const c = lireCreneau(x); return c ? [[c.id, c] as const] : []; })); }
  tous = (): Creneau[] => [...this.l.values()].sort(ordreTutorat);
  un = (id: string): Creneau | undefined => this.l.get(id);
  du = (jour: number): Creneau[] => this.tous().filter((c) => c.jour === jour);
  blocs = (jour: number): Bloc[] => this.du(jour).map(blocTutorat);
  colles = (jour: number): Creneau[] => this.du(jour).filter((c) => c.genre === 'colle');

  // Ajoute (`avant` null) ou modifie, seulement si le créneau est encore celui que je regardais.
  poser(c: Creneau, avant: Creneau | null): Promise<Creneau | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return null;
      if (!creneauValable(c)) throw new Error('Le créneau doit commencer après 4 h et finir avant minuit.');
      await this.inchange(c.id, avant);
      await this.d.ecrire([{ store: 'reglages', put: { id: idTutorat(c.id), valeur: valeurDe(c) } }]);
      this.l.set(c.id, c);
      this.d.notifier();
      return c;
    });
  }
  supprimer(c: Creneau): Promise<true | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return null;
      await this.inchange(c.id, c);
      await this.d.ecrire([{ vers: 'corbeille', magasin: 'reglages', id: idTutorat(c.id), date: this.d.horloge() }]);
      this.l.delete(c.id);
      this.d.notifier();
      return true as const;
    });
  }
  private async inchange(id: string, avant: Creneau | null): Promise<void> {
    const valeur = await this.d.lire(idTutorat(id)), la = valeur === undefined ? null : lireCreneau({ id: idTutorat(id), valeur });
    if (JSON.stringify(la) !== JSON.stringify(avant && lireCreneau({ id: idTutorat(id), valeur: valeurDe(avant) }))) throw new Error(CHANGE_TUTORAT);
  }
  async supprimes(): Promise<CreneauSupprime[]> {
    return (await this.d.corbeille()).flatMap((x) => {
      const creneau = x.magasin === 'reglages' && String(x.idOrigine).startsWith(PREFIXE_TUTORAT) ? lireCreneau(x.enregistrement as { id: unknown }) : null;
      return creneau ? [{ cle: x.id as string, creneau, date: x.date as number }] : [];
    }).sort((a, b) => b.date - a.date);
  }
  restaurer(cle: string): Promise<boolean> {
    return this.d.enFile(async () => {
      const x = this.d.peutEcrire() ? (await this.supprimes()).find((y) => y.cle === cle) : undefined;
      if (!x || !(await this.d.restaurer(cle))) return false;
      this.l.set(x.creneau.id, x.creneau);
      this.d.notifier();
      return true;
    });
  }
}
