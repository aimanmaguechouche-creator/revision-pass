// Mes notes du pense-bête (étape 15) : le seul à écrire leurs lignes, dans les réglages (donc dans la sauvegarde). « Fait » : à la corbeille, 30 jours.
import { couleurSuivante, idPostit, lireNote, ordreNotes, PREFIXE_POSTIT, rangEnTete, texteValable, valeurDeNote, type Note } from '../domain/postit';
import type { Op } from './base';

export interface DepsNotes {
  lire: (id: string) => Promise<unknown>; // la valeur d'une ligne des réglages
  ecrire: (ops: Op[]) => Promise<void>;
  enFile: <T>(f: () => Promise<T>) => Promise<T>;
  corbeille: () => Promise<Record<string, unknown>[]>;
  peutEcrire: () => boolean;
  horloge: () => number;
  identifiant: () => string;
  notifier: () => void;
}
export const CHANGE_NOTE = 'Cette note a changé ailleurs. Regarde-la de nouveau, puis réessaie.';
export interface NoteFaite { cle: string; note: Note; date: number }
const ligneDe = (n: Note): { id: string; valeur: unknown } => ({ id: idPostit(n.id), valeur: valeurDeNote(n) });

export class Notes {
  private l = new Map<string, Note>();
  constructor(private d: DepsNotes) {}
  charger(lignes: Record<string, unknown>[]): void { this.l = new Map(lignes.flatMap((x) => { const n = lireNote(x); return n ? [[n.id, n] as const] : []; })); }
  toutes = (): Note[] => [...this.l.values()].sort(ordreNotes);
  une = (id: string): Note | undefined => this.l.get(id);
  // La couleur que prendra la prochaine note (à l'écran seulement : celle écrite compte aussi les notes faites).
  couleurProchaine = (): number => couleurSuivante(this.toutes());

  // `null` : rien à écrire (texte vide, lecture seule).
  ajouter(texte: string, jour: number | null): Promise<Note | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire() || !texte.trim()) return null;
      this.refuserTropLong(texte);
      const actives = this.toutes(), toutes = [...actives, ...(await this.faites()).map((x) => x.note)];
      const n: Note = { id: this.d.identifiant(), texte: texte.trim(), jour, cree: this.d.horloge(), couleur: couleurSuivante(toutes), rang: rangEnTete(actives) };
      await this.d.ecrire([{ store: 'reglages', put: ligneDe(n) }]);
      this.l.set(n.id, n);
      this.d.notifier();
      return n;
    });
  }
  // Seulement si la note est encore celle que je regardais.
  modifier(avant: Note, texte: string, jour: number | null): Promise<Note | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire() || !texte.trim()) return null;
      this.refuserTropLong(texte);
      await this.inchangee(avant);
      const n: Note = { ...avant, texte: texte.trim(), jour };
      await this.d.ecrire([{ store: 'reglages', put: ligneDe(n) }]);
      this.l.set(n.id, n);
      this.d.notifier();
      return n;
    });
  }
  // Renvoie la clé de la corbeille, pour « Annuler ».
  faite(n: Note): Promise<string | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return null;
      await this.inchangee(n);
      await this.d.ecrire([{ vers: 'corbeille', magasin: 'reglages', id: idPostit(n.id), date: this.d.horloge() }]);
      this.l.delete(n.id);
      this.d.notifier();
      return `reglages:${idPostit(n.id)}`;
    });
  }
  async faites(): Promise<NoteFaite[]> {
    return (await this.d.corbeille()).flatMap((x) => {
      const note = x.magasin === 'reglages' && String(x.idOrigine).startsWith(PREFIXE_POSTIT) ? lireNote(x.enregistrement as { id: unknown }) : null;
      return note ? [{ cle: x.id as string, note, date: x.date as number }] : [];
    }).sort((a, b) => b.date - a.date);
  }
  // Remise en premier, en une seule écriture.
  remettre(cle: string): Promise<boolean> {
    return this.d.enFile(async () => {
      const x = this.d.peutEcrire() ? (await this.faites()).find((y) => y.cle === cle) : undefined;
      if (!x) return false;
      const n: Note = { ...x.note, rang: rangEnTete(this.toutes()) };
      await this.d.ecrire([{ store: 'reglages', put: ligneDe(n) }, { store: 'corbeille', supprimer: cle }]);
      this.l.set(n.id, n);
      this.d.notifier();
      return true;
    });
  }
  // Mon ordre à moi : le rang de chaque note déplacée, toutes en une seule écriture. Le texte est relu : un changement venu d'ailleurs reste.
  ordonner(ids: readonly string[]): Promise<boolean> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return false;
      const neuves: Note[] = [];
      for (const [rang, id] of ids.entries()) {
        const valeur = await this.d.lire(idPostit(id)), n = valeur === undefined ? null : lireNote({ id: idPostit(id), valeur });
        if (n && n.rang !== rang) neuves.push({ ...n, rang });
      }
      if (neuves.length) await this.d.ecrire(neuves.map((n) => ({ store: 'reglages', put: ligneDe(n) })));
      for (const n of neuves) this.l.set(n.id, n);
      this.d.notifier();
      return true;
    });
  }
  private refuserTropLong(texte: string): void { if (!texteValable(texte)) throw new Error('Une note fait 140 signes au plus.'); }
  private async inchangee(avant: Note): Promise<void> {
    const valeur = await this.d.lire(idPostit(avant.id)), la = valeur === undefined ? null : lireNote({ id: idPostit(avant.id), valeur });
    if (JSON.stringify(la) !== JSON.stringify(lireNote(ligneDe(avant)))) throw new Error(CHANGE_NOTE);
  }
}
