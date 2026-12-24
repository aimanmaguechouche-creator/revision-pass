// iPadOS annule parfois une transaction de lui-même (app mise en arrière-plan) : l'événement « abort » arrive sans erreur (`t.error` vide). Simulé ici.
// `fin` : toutes les demandes ont réussi, l'annulation arrive au moment d'enregistrer ; `pendant` : des demandes attendent encore ; `place` : iPad plein.
import { IDBDatabase, IDBTransaction } from 'fake-indexeddb';

export type Genre = 'fin' | 'pendant' | 'place';
export const navigateur = { annuler: null as null | ((stores: string[], mode: string) => Genre | false), transactions: 0, annulees: 0 };
interface Interne { _state: string; _abort(nom: string | null): void; _execRequestAsync(o: unknown): globalThis.IDBRequest; plan?: Genre | false; attente?: number }
const ouvrir = IDBDatabase.prototype.transaction;
IDBDatabase.prototype.transaction = function (this: globalThis.IDBDatabase, ...a: Parameters<globalThis.IDBDatabase['transaction']>) {
  const t = (ouvrir as unknown as (...x: unknown[]) => unknown).apply(this, a) as Interne;
  navigateur.transactions++;
  t.plan = navigateur.annuler?.([a[0]].flat() as string[], a[1] ?? 'readonly') ?? false;
  t.attente = 0;
  return t;
} as never;
const proto = IDBTransaction.prototype as unknown as Interne;
const demander = proto._execRequestAsync;
proto._execRequestAsync = function (this: Interne, o: unknown) {
  const r = demander.call(this, o);
  if (this.plan) {
    this.attente!++;
    r.addEventListener('success', () => {
      this.attente!--;
      void (async () => {
        if (this.plan === 'pendant') await Promise.resolve(); else for (let i = 0; i < 20; i++) await Promise.resolve(); // la suite du code a posé sa demande suivante, s'il y en a une
        if (!this.plan || (this.plan !== 'pendant' && this.attente)) return;
        const nom = this.plan === 'place' ? 'QuotaExceededError' : null;
        if (this._state === 'finished') return;
        this.plan = false;
        navigateur.annulees++;
        this._abort(nom);
      })();
    });
  }
  return r;
};
export const remettre = (): void => { navigateur.annuler = null; navigateur.transactions = navigateur.annulees = 0; };
// Annule les `n` prochaines transactions (écritures seulement si `mode`).
export const prochaines = (n: number, genre: Genre = 'fin', mode?: string): void => { let k = 0; navigateur.annuler = (_s, m) => (mode && m !== mode ? false : k++ < n ? genre : false); };
