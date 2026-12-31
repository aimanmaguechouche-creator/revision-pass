// L'emploi du temps importé (étape 13 bis) : seul à écrire les lignes « edt:<lundi> » des réglages, donc dans la sauvegarde comme les autres. Une semaine
// = une ligne ; une importation de plusieurs semaines est un seul bloc : tout, ou rien. Dépendances passées : testé sans navigateur.
import { aLieu, blocDe, dateSemaine, estAnnule, fusionnerSemaine, idSemaine, lireSemaine, REGLAGE_UE, type Correction, type Cours, type Fusion, type Plusieurs } from '../domain/emploi';
import { cleUE, lireTableUE, lundiDe, matiereDe, type TableUE } from '../domain/emploiDuTemps';
import type { IdMatiere } from '../domain/matieres';
import type { Bloc } from '../domain/plages';
import { joursCouverts, PREFIXE_LIGNE, vientDe } from '../domain/prevus';
import { vacancesLe, type Plage } from '../domain/revision';
import type { Op } from './base';

export interface DepsEmploi {
  lire: (id: string) => Promise<unknown>; // la valeur d'une ligne des réglages
  ecrire: (ops: Op[]) => Promise<void>;
  enFile: <T>(f: () => Promise<T>) => Promise<T>;
  aujourdhui: () => number;
  minute?: () => number; // l'heure qu'il est
  vacances: () => Plage[];
  lignes: () => Iterable<string>; // identifiants des lignes de « Mes cours »
  peutEcrire: () => boolean;
  notifier: () => void;
}
export const CHANGE_EDT = 'Tes données ont changé entre-temps : rien n\'a été importé. Regarde l\'aperçu, puis recommence.';
export interface SemaineApercu extends Fusion { lundi: number; avant: Cours[] }
// Ce que j'ai décidé dans l'aperçu, par cours : coché ou non, et le chapitre corrigé.
export interface Choix { coche: boolean; corr?: Correction | null }

const propre = (l: Cours[]): Cours[] => lireSemaine({ cours: l }); // les champs toujours dans le même ordre : deux listes pareilles se comparent

export class Emploi {
  private semaines = new Map<number, Cours[]>(); // par lundi
  table: TableUE = {};
  version = 0; // change avec les semaines : les J prévus sont recalculés
  private couverts: { version: number; jours: Set<number> } | null = null;
  constructor(private d: DepsEmploi) {}

  charger(reglages: Record<string, unknown>[]): void {
    this.semaines = new Map(reglages.flatMap((r) => { const l = dateSemaine(String(r.id)); return l === null ? [] : [[l, lireSemaine(r.valeur)] as const]; }));
    this.version++;
    this.table = lireTableUE(reglages.find((r) => r.id === REGLAGE_UE)?.valeur);
  }

  // ---- lecture -----------------------------------------------------------------------------------------------------------------------------------
  tous = (): Cours[] => [...this.semaines.values()].flat();
  // La mineure n'a pas cours pendant les vacances : ses vendredis y sont ignorés, à chaque lecture.
  private compte = (c: Cours): boolean => !c.exclu && !(c.genre === 'mineure' && vacancesLe(c.jour, this.d.vacances()) !== null);
  // Les cours d'un jour à montrer : importés avant d'avoir lieu. « Pas de cours » y reste, pour pouvoir le remettre.
  du = (jour: number): Cours[] => (this.semaines.get(lundiDe(jour)) ?? []).filter((c) => c.jour === jour && !!c.ag && this.compte(c));
  // Ce qui bloque ce jour-là.
  blocs = (jour: number): Bloc[] => this.du(jour).filter(aLieu).map(blocDe);
  // Tout ce que Google Agenda doit montrer.
  pourAgenda = (): Cours[] => this.tous().filter((c) => !!c.ag && this.compte(c) && aLieu(c));
  // Tous les CM de ce jour-là sont importés, avec leur matière.
  couvert = (jour: number): boolean => { if (this.couverts?.version !== this.version) this.couverts = { version: this.version, jours: joursCouverts(this.tous()) }; return this.couverts.jours.has(jour); };
  cours = (id: string): Cours | undefined => this.tous().find((c) => c.id === id);
  get importe(): boolean { return this.semaines.size > 0; }
  // La ligne de « Mes cours » faite depuis ce cours, tant qu'elle existe. Rien de plus n'est écrit : son identifiant le dit.
  ligneDe(id: string): string | null { for (const l of this.d.lignes()) if (vientDe(l, id)) return l; return null; }
  nouvelleLigne = (id: string, hasard: string): string => `${PREFIXE_LIGNE}${id}-x${hasard}`;
  // Cours passés cochés à l'importation, pas encore ajoutés à Mes cours.
  aAjouter = (): Cours[] => this.tous().filter((c) => !!c.suivi && aLieu(c) && !this.ligneDe(c.id)).sort((a, b) => a.jour - b.jour || a.debut - b.debut);

  // Coché d'avance dans l'aperçu : un cours à venir, sauf décoché avant ; un cours passé seulement s'il est nouveau ou s'il attend encore d'aller dans Mes cours.
  cochable = (c: Cours): boolean => c.jour >= this.d.aujourdhui() || (c.genre === 'cours' && !this.ligneDe(c.id) && !estAnnule(c));
  cocheAuDepart = (c: Cours, neufs: readonly string[]): boolean => !c.exclu && this.cochable(c) && (c.jour >= this.d.aujourdhui() || !!c.suivi || neufs.includes(c.id));

  // ---- importer ------------------------------------------------------------------------------------------------------------------------------------
  // Rien n'est écrit : ce que donneraient ces PDF, semaine par semaine.
  apercu(x: Plusieurs): SemaineApercu[] {
    const jours = [...x.fac.keys(), ...x.mineure.keys()];
    const lundis = new Set(jours.map(lundiDe));
    for (const l of this.semaines.keys()) if (x.mineure.size && l + 4 >= Math.min(...x.mineure.keys()) && l + 4 <= Math.max(...x.mineure.keys())) lundis.add(l);
    return [...lundis].sort((a, b) => a - b).map((lundi) => { const avant = this.semaines.get(lundi) ?? []; return { lundi, avant, ...fusionnerSemaine(avant, x, lundi, this.d.aujourdhui(), this.table) }; });
  }
  // `choix` : par identifiant. Un cours à venir coché va dans l'agenda ; un cours passé coché attend d'aller dans Mes cours. Renvoie de quoi tout annuler.
  importer(semaines: SemaineApercu[], choix: ReadonlyMap<string, Choix>): Promise<(() => Promise<void>) | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return null;
      const auj = this.d.aujourdhui();
      const neuves = semaines.map((s) => ({ lundi: s.lundi, avant: s.avant, apres: s.cours.map((c): Cours => {
        const x = choix.get(c.id);
        if (!x) return c;
        const { exclu: _, suivi: __, corr, ...reste } = c, nouvelle = x.corr === undefined ? corr : x.corr, commun = { ...reste, ...(nouvelle ? { corr: nouvelle } : {}) };
        // Importé après sa fin, le jour même : comme un cours passé, « fait / pas fait » (`suivi`). Il reste dans mon agenda.
        const tard = c.jour === auj && c.fin <= (this.d.minute?.() ?? 0) && c.genre === 'cours' && !c.valide && !s.avant.some((y) => y.id === c.id && y.ag) && !this.ligneDe(c.id);
        if (c.jour >= auj) return { ...commun, ag: true, ...(x.coche ? (tard || (c.suivi && c.jour === auj) ? { suivi: true as const } : {}) : { exclu: true as const }) };
        if (c.genre !== 'cours') return c; // mineure ou stage passés : rien à réviser
        if (c.exclu) { const { ag: ___, ...sans } = commun; return { ...sans, ...(x.coche ? { suivi: true as const } : { exclu: true as const }) }; } // décoché avant : jamais dans l'agenda, même maintenant
        return { ...commun, ...(x.coche ? { suivi: true as const } : c.ag ? {} : { exclu: true as const }) }; // déjà dans mon agenda : il y reste, décoché ou non
      }) }));
      await this.poser(neuves, CHANGE_EDT);
      return async () => { await this.d.enFile(() => this.poser(neuves.map((s) => ({ lundi: s.lundi, avant: s.apres, apres: s.avant })), 'Un cours a changé depuis : l\'importation n\'est pas annulée.')); };
    });
  }
  private async poser(l: { lundi: number; avant: Cours[]; apres: Cours[] }[], refus: string): Promise<void> {
    const ops: Op[] = [];
    for (const { lundi, avant, apres } of l) {
      if (JSON.stringify(lireSemaine(await this.d.lire(idSemaine(lundi)))) !== JSON.stringify(propre(avant))) throw new Error(refus);
      ops.push(apres.length || avant.length ? { store: 'reglages', put: { id: idSemaine(lundi), valeur: { cours: propre(apres) } } } : { store: 'reglages', supprimer: idSemaine(lundi) });
    }
    if (ops.length) await this.d.ecrire(ops);
    for (const { lundi, apres } of l) this.semaines.set(lundi, propre(apres));
    this.version++;
    this.d.notifier();
  }

  // ---- un cours ---------------------------------------------------------------------------------------------------------------------------------------
  // Un ou plusieurs cours, en un seul bloc. Renvoie ce qu'ils étaient avant ; `null` : rien n'a été fait.
  private modifier(ids: string[], f: (c: Cours) => Cours): Promise<Cours[] | null> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return null;
      const lundis = new Set(ids.flatMap((id) => { const c = this.cours(id); return c ? [lundiDe(c.jour)] : []; })), avant: Cours[] = [], ops: Op[] = [], neuves: [number, Cours[]][] = [];
      for (const lundi of lundis) {
        const l = lireSemaine(await this.d.lire(idSemaine(lundi))), apres = propre(l.map((x) => { if (!ids.includes(x.id)) return x; avant.push(x); return f(x); }));
        ops.push({ store: 'reglages', put: { id: idSemaine(lundi), valeur: { cours: apres } } });
        neuves.push([lundi, apres]);
      }
      if (!avant.length) return null;
      await this.d.ecrire(ops);
      for (const [lundi, l] of neuves) this.semaines.set(lundi, l);
      this.version++;
      this.d.notifier();
      return avant;
    });
  }
  // « Changer ce cours ». `null` : le cours prévu revient. Renvoie la correction d'avant, pour annuler.
  async changer(id: string, corr: Correction | null): Promise<{ avant: Correction | null } | null> {
    const c = (await this.modifier([id], ({ corr: _, ...x }) => ({ ...x, ...(corr ? { corr } : {}) })))?.[0];
    return !c ? null : { avant: c.corr ?? null };
  }
  // Ces cours passés n'attendent plus : laissés de côté. `attendre` : le contraire.
  oublier = (ids: string[]): Promise<Cours[] | null> => this.modifier(ids, ({ suivi: _, ...x }) => x);
  attendre = (ids: string[]): Promise<Cours[] | null> => this.modifier(ids, (x) => ({ ...x, suivi: true as const }));

  // Leur ligne est dans Mes cours : plus jamais ajoutés tout seuls. `devalider` : de nouveau.
  valider = (ids: string[]): Promise<Cours[] | null> => this.modifier(ids, (x) => ({ ...x, valide: true as const }));
  devalider = (ids: string[]): Promise<Cours[] | null> => this.modifier(ids, ({ valide: _, ...x }) => x);

  // La matière d'une UE, pour tous ses cours, déjà importés ou à venir. `null` : comme au départ.
  regler(c: Pick<Cours, 'ue' | 'sous'>, m: IdMatiere | null): Promise<void> {
    return this.d.enFile(async () => {
      if (!this.d.peutEcrire()) return;
      const cle = cleUE(c), table = lireTableUE(await this.d.lire(REGLAGE_UE));
      if (m) table[cle] = m; else delete table[cle];
      const ops: Op[] = [{ store: 'reglages', put: { id: REGLAGE_UE, valeur: table } }], neuves: [number, Cours[]][] = [];
      for (const [lundi, l] of this.semaines) {
        const n = l.map((x) => (x.genre === 'cours' && cleUE(x) === cle ? { ...x, m: matiereDe(x, table) } : x));
        if (JSON.stringify(n) !== JSON.stringify(l)) { ops.push({ store: 'reglages', put: { id: idSemaine(lundi), valeur: { cours: n } } }); neuves.push([lundi, n]); }
      }
      await this.d.ecrire(ops);
      this.table = table;
      for (const [lundi, n] of neuves) this.semaines.set(lundi, n);
      this.version++;
      this.d.notifier();
    });
  }
  // Les UE vues dans mes PDF, pour la rubrique des réglages.
  ues(): { cle: string; nom: string; cours: Cours; m: IdMatiere | null; choisie: boolean }[] {
    const r = new Map<string, { cle: string; nom: string; cours: Cours; m: IdMatiere | null; choisie: boolean }>();
    for (const c of this.tous()) if (c.genre === 'cours') { const cle = cleUE(c); if (cle && !r.has(cle)) r.set(cle, { cle, nom: /anatomie/i.test(c.ue) || !c.ue ? [c.ue, c.sous].filter(Boolean).join(' : ') : c.ue, cours: c, m: matiereDe(c, this.table), choisie: cle in this.table }); }
    return [...r.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }
}
