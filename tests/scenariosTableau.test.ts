// Étape 12, point 10 du document : parties au hasard sur le tableau de suivi. Un modèle simple, écrit à part et sans rien reprendre du code testé, dit à
// chaque pas quels J existent, à quelle date, et ce qui doit être proposé. SCENARIOS=n : n parties au lieu des quelques-unes gardées ici.
import { MARGE_FIN } from '../src/domain/placement';
import { verifierEnsemble } from './aides/ensemble';
import { expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import { jourPlagesLe } from '../src/domain/plages';
import { DERNIER_TOUR, minuteDuJour, type JourJ, type Ligne, type Rang, type Ressenti } from '../src/domain/methodeJ';
import { jourRevision } from '../src/domain/revision';
import { controleIntegrite, type Tables } from '../src/domain/sauvegarde';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const R = [0, 1, 3, 7, 14, 30];
const graine = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Modele { j0: number; faits: { r: number; d: number; s: number; g: boolean }[]; renforts: { r: number; d: number }[] }
type V = [number, number][];
// Jour par jour, à la main : on avance d'un jour, on ne compte pas les vacances.
const enVacances = (j: number, v: V): boolean => v.some(([a, b]) => j >= a && j <= b);
function dateDe(j0: number, r: number, v: V): number { let j = j0; for (let n = 0; n < r;) { j++; if (!enVacances(j, v)) n++; } return j; }
// Ce qui est à faire ce jour-là pour une ligne : le J le plus avancé dont la date est arrivée, jamais sans le J0.
function attendu(m: Modele, auj: number, v: V): number | null {
  const j0 = m.faits.find((f) => f.r === 0);
  if (!j0) return m.j0 <= auj && m.j0 < DERNIER_TOUR ? 0 : null;
  if (auj >= DERNIER_TOUR) return null;
  const der = Math.max(...m.faits.map((f) => f.r));
  return R.filter((r) => r > der && dateDe(m.j0, r, v) <= auj && dateDe(m.j0, r, v) < DERNIER_TOUR && auj > j0.d).at(-1) ?? null;
}

// Le renfort, jour par jour : le premier samedi ou dimanche à partir du 2e jour, avant le J suivant ; sinon 2 jours plus tard ; sinon rien.
function dateRenfort(m: Modele, r: number, d: number, v: V): number | null {
  const n = R.find((x) => x > r), butoir = Math.min(DERNIER_TOUR, n === undefined ? DERNIER_TOUR : dateDe(m.j0, n, v));
  for (let j = d + 2; j < butoir; j++) if ([0, 6].includes(new Date(j * 86_400_000).getUTCDay()) && !enVacances(j, v)) return j;
  const j = dateDe(d, 2, v);
  return j < butoir ? j : null;
}
// Un J qui en regroupe un autre laisse un renfort, si sa date existe ce jour-là.
function faire(m: Modele, r: number, d: number, s: number, v: V): void {
  const der = Math.max(-1, ...m.faits.map((x) => x.r));
  m.faits.push({ r, d, s, g: R.some((x) => x > der && x < r) && dateRenfort(m, r, d, v) !== null });
}
function renfortAttendu(m: Modele, jour: number, v: V): string[] {
  const der = [...m.faits].sort((a, b) => b.r - a.r)[0];
  if (!der?.g || jour >= DERNIER_TOUR || attendu(m, jour, v) !== null || m.renforts.some((x) => x.r === der.r)) return [];
  const d = dateRenfort(m, der.r, der.d, v);
  return d === null || d > jour ? [] : [`R${der.r} ${d}`];
}

const lettres = (x: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${x}${i}`);
const G: Record<string, string[]> = { a1: lettres('a', 8), a2: lettres('b', 7), b1: lettres('c', 9), n1: lettres('a', 8), n2: lettres('b', 7), nTout: [...lettres('a', 8), ...lettres('b', 7)], nPlus: ['zz', ...lettres('a', 5), 'zy', 'a5', 'a6', 'a7'], nNeuf: [...lettres('y', 5), 'a5', 'a6', 'a7'], m1: lettres('c', 9), v1: ['zz', ...lettres('a', 6), ...lettres('w', 3)], v2: lettres('x', 5) };
const fiches = (matiere: 'bca' | 'biostat') => {
const f = (id: string, annee: 'courante' | 'precedente' | 'ancienne', n: number, titre: string, partie: string): FichierSuivi => fiche(id, annee, n, titre, { matiere, partie, pages: G[id]! });
const anciennes = [f('a1', 'precedente', 3, 'Lois fictives', 'Partie 1'), f('a2', 'precedente', 3, 'Lois fictives', 'Partie 2'), f('b1', 'precedente', 4, 'Autre sujet', 'Partie 1'), ...(matiere === 'biostat' ? [f('v1', 'ancienne', 3, 'Lois fictives', 'Partie 1'), f('v2', 'ancienne', 3, 'Lois fictives', 'Partie 2')] : [])];
const arrivees: FichierSuivi[][] = [
  [f('n1', 'courante', 3, 'Lois fictives', 'Partie 1'), f('n2', 'courante', 3, 'Lois fictives', 'Partie 2')], // même découpage
  [f('n1', 'courante', 3, 'Lois fictives', 'Partie 1')], // partie 1 seule
  [f('nTout', 'courante', 3, 'Lois fictives', 'Partie 1')], // autre découpage
  [f('nPlus', 'courante', 3, 'Lois fictives', 'Partie 1')], // pages ajoutées
  [f('nNeuf', 'courante', 3, 'Lois fictives', 'Partie 1')], // réécrite
  [f('n1', 'courante', 6, 'Lois fictives', 'Partie 1'), f('n2', 'courante', 6, 'Lois fictives', 'Partie 2')], // numéro décalé
  [f('m1', 'courante', 4, 'Autre sujet', 'Partie 1')],
];
return { anciennes, arrivees };
};

async function partie(n: number, stats: Record<string, number>): Promise<void> {
  const h = graine(n * 7919 + 13);
  const matiere = n % 3 === 2 ? 'biostat' as const : 'bca' as const; // une partie sur trois : deux années de la même fiche, et ma fiche principale qui change
  const { anciennes, arrivees } = fiches(matiere);
  const de = <T,>(l: readonly T[]): T => l[Math.floor(h() * l.length)]!;
  let panne = false;
  const ouvrir = (idb?: IDBFactory) => site({ fichiers: anciennes, graines: G, tableau: true, ...(idb ? { idb: idb as never } : {}), ecriture: () => { if (panne) { panne = false; stats.pannes = (stats.pannes ?? 0) + 1; throw new Error('panne'); } } });
  let s = await ouvrir();
  const cocher = async (v?: string): Promise<void> => { const c = s.cours().chapitres.find((x) => x.choix); if (c) await s.cocher(c, v ?? de(['2025-2026', '2024-2025'])); };
  await cocher('2025-2026');
  s.e.t = Date.parse('2027-01-04T17:00:00Z') + Math.floor(h() * 85) * 86_400_000;
  s.e.vacances = h() < 0.5 ? [] : [[jourRevision(s.e.t) + 5, jourRevision(s.e.t) + 12]];
  const modele = new Map<string, Modele>();
  const poubelle = new Map<string, Modele>();
  let nb = 0;
  const compter = (x: string): void => { stats[x] = (stats[x] ?? 0) + 1; };
  const trace: string[] = [];
  // Une action peut échouer (panne) : alors rien n'a changé, ni dans la base, ni dans le modèle.
  const tenter = async (nom: string, x: () => Promise<unknown>, siOk: () => void): Promise<void> => {
    trace.push(nom);
    try { if (await x()) { siOk(); compter(nom); } else compter('ignorées'); } catch (e) { if (!/panne|appartient déjà|est déjà dans le tableau/.test(String(e))) throw e; }
  };
  const verifier = async (): Promise<void> => {
    const auj = jourRevision(s.e.t), v = s.e.vacances;
    const lignes = (await s.base.lireTout('lignes')) as unknown as Ligne[], jours = (await s.base.lireTout('jours')) as unknown as JourJ[];
    expect(lignes.map((l) => [l.id, l.j0]).sort()).toEqual([...modele].map(([id, m]) => [id, m.j0]).sort());
    // Aucun J perdu, en double ou au mauvais jour.
    const faits = (l: JourJ[], renfort: boolean) => l.filter((j) => j.etat === 'fait' && j.id.includes(':R') === renfort).map((j) => `${j.ligne} ${j.r} ${j.d}`).sort();
    expect(faits(jours, false)).toEqual([...modele].flatMap(([id, m]) => m.faits.map((x) => `${id} ${x.r} ${x.d}`)).sort());
    expect(faits(jours, true)).toEqual([...modele].flatMap(([id, m]) => m.renforts.map((x) => `${id} ${x.r} ${x.d}`)).sort());
    expect(jours.every((j) => modele.has(j.ligne) && j.id === `${j.ligne}:${j.id.includes(':R') ? 'R' : ''}${j.r}`)).toBe(true);
    expect(jours.filter((j) => j.etat === 'regroupe' && (j.r === 0 || !(j.avec! > j.r)))).toEqual([]);
    for (const [id, m] of modele) { // sauté = regroupé avec le J fait juste après
      const ordre = m.faits.map((x) => x.r).sort((a, b) => a - b);
      const sautes = R.filter((r) => r > 0 && r < (ordre.at(-1) ?? 0) && !ordre.includes(r)).map((r) => `${r}>${ordre.find((x) => x > r)}`);
      expect(jours.filter((j) => j.ligne === id && j.etat === 'regroupe').map((j) => `${j.r}>${j.avec}`).sort()).toEqual(sautes.sort());
      expect(jours.filter((j) => j.ligne === id && j.id.includes(':R') && j.etat === 'prevu' && j.r > (ordre.at(-1) ?? 0))).toEqual([]);
    }
    // Aujourd'hui et quelques jours plus tard : chaque J dû une seule fois, le bon, à la bonne date.
    for (const jour of [auj, auj + 1 + Math.floor(h() * 20)]) {
      const x = s.tableau.liste(jour);
      const toutes = [...x.aujourdhui, ...x.sansPlace, ...x.facultatif];
      expect(new Set(toutes.map((e) => e.ligne.id)).size).toBe(toutes.length); // une seule séance par ligne, renfort compris
      const dus = [...modele].flatMap(([id, m]) => { const r = attendu(m, jour, v); return r === null ? [] : [`${id} J${r} ${dateDe(m.j0, r, v)}`]; }).sort();
      expect(toutes.filter((e) => !e.renfort).map((e) => `${e.ligne.id} J${e.r} ${e.date}`).sort()).toEqual(dus);
      expect(toutes.filter((e) => e.renfort).map((e) => `${e.ligne.id} R${e.r} ${e.date}`).sort()).toEqual([...modele].flatMap(([id, m]) => renfortAttendu(m, jour, v).map((y) => `${id} ${y}`)).sort());
      compter(`liste ${toutes.some((e) => e.renfort) ? 'avec' : 'sans'} renfort`);
      if (enVacances(jour, v)) expect([x.aujourdhui.length, x.sansPlace.length]).toEqual([0, 0]); else expect(x.facultatif).toEqual([]);
      for (const e of toutes) {
        if (e.r <= 1 && !e.renfort) expect(e.contenu).toBe('normal');
        if (e.renfort) compter('renforts vus');
      }
      // Rattrapage : la limite, sauf pendant la pause ; et rien au-delà de l'heure de fin.
      const rattrapage = x.aujourdhui.filter((e) => [3, 5, 6].includes(e.groupe)).reduce((t, e) => t + e.duree, 0);
      const pause = enVacances(jour, s.e.pause as V);
      if (rattrapage && !pause) expect(rattrapage).toBeLessThanOrEqual(180);
      // Le plan : la liste et les heures sont la même chose ; rien à la même heure, rien hors de mes plages.
      const de = jourPlagesLe(s.e.plages.periodes, jour), places = [...x.places].sort((a, b) => a.debut - b.debut);
      expect(places.filter((p) => p.genre === 'j').map((p) => p.id)).toEqual(x.aujourdhui.map((e) => e.id));
      expect(x.aujourdhui.every((e) => e.place.id === e.id && e.place.fin - e.place.debut === e.duree)).toBe(true);
      for (const [i, p] of places.entries()) {
        if (i) expect(p.debut).toBeGreaterThanOrEqual(places[i - 1]!.fin);
        expect(de.plages.some((q) => p.debut >= q.debut && p.debut < q.fin && p.fin <= q.fin + (p.genre === 'j' && q === de.plages.at(-1) ? MARGE_FIN : 0)), JSON.stringify(p)).toBe(true);
        if (jour === auj) expect(p.fin).toBeGreaterThan(minuteDuJour(s.e.t));
      }
      if (rattrapage > 120) compter('gros rattrapages');
      expect(x.utile).toBeLessThanOrEqual(de.plages.reduce((t, p) => t + p.fin - p.debut, 0));
    }
    verifierEnsemble(s.tableau, (d) => jourPlagesLe(s.e.plages.periodes, d).plages, Infinity);
    // Pages : jamais données à deux cours ; cartes : aucune perdue, celles d'un cours suivi ne dorment pas.
    for (const c of s.cours().chapitres) {
      const vues = [...s.tableau.vueChapitre(c).situation.vues.values()].flatMap((y) => (y.plage ? Array.from({ length: y.plage[1] - y.plage[0] + 1 }, (_, i) => y.plage![0] + i) : []));
      expect(new Set(vues).size).toBe(vues.length);
    }
    for (const c of s.actives()) if (s.tableau.ligneDe(c)) expect(s.tableau.endormie(c)).toBe(false);
    const tables = Object.fromEntries(await Promise.all(['lignes', 'jours', 'corbeille', 'flashcards', 'niveaux-cartes', 'questions', 'reglages', 'generations', 'seances', 'reponses', 'traits'].map(async (m) => [m, await s.base.lireTout(m)] as const))) as Tables;
    expect(controleIntegrite(tables, { locale: 1, envoyee: 0 }, new Set())).toEqual([]);
  };
  for (let pas = 0; pas < 45; pas++) {
    const auj = jourRevision(s.e.t);
    s.appels.length = 0;
    s.e.travaille = h() < 0.15;
    panne = h() < 0.08;
    const x = h();
    const ids = [...modele.keys()];
    if (x < 0.22 || !ids.length) {
      const c = de(s.cours().chapitres), id = `l${nb}`;
      const libre = s.tableau.proposer(c).situation.libres[0];
      const j0 = auj - (h() < 0.5 ? 0 : Math.floor(h() * 20));
      if (j0 >= DERNIER_TOUR) continue;
      const plage = libre && h() < 0.9 ? [libre.de, libre.de + Math.floor(h() * (libre.a - libre.de + 1))] as const : null;
      const rep: Partial<Record<Rang, Ressenti | null>> = {};
      const m: Modele = { j0, faits: [], renforts: [] };
      for (const r of R) { const d = dateDe(j0, r, s.e.vacances); if (d < auj && d < DERNIER_TOUR && h() < 0.6) { const v = de([0, 33, 67, 100] as const); rep[r as Rang] = v; if (r === 0 || (m.faits.length && m.faits[0]!.d < d && attendu(m, d, s.e.vacances) === r)) faire(m, r, d, v, s.e.vacances); } }
      const y = { id, m: matiere, chapitre: c, titre: '', j0, plage, dif: 'moyen' as const, long: de(['courte', 'moyenne', 'longue'] as const), reponses: rep };
      await tenter('ajouts', async () => (await Promise.all([s.tableau.ajouter(y), h() < 0.3 ? s.tableau.ajouter(y) : null]))[0], () => { modele.set(id, m); nb++; });
    } else if (x < 0.55) {
      const id = de(ids), m = modele.get(id)!, r = attendu(m, auj, s.e.vacances);
      const v = s.tableau.vue(s.tableau.ligne(id)!).etat;
      if (r !== null) { const st = de([0, 33, 67, 100] as const); await tenter('faits', async () => (await Promise.all([s.tableau.fait(id, r as Rang, st), s.tableau.fait(id, r as Rang, st)]))[0], () => { faire(m, r, auj, st, s.e.vacances); }); }
      else if (v.renfort) await tenter('renforts faits', () => s.tableau.renfortFait(id, v.renfort!.r), () => { m.renforts.push({ r: v.renfort!.r, d: auj }); });
      else await tenter('J pas encore dus', () => s.tableau.fait(id, de(R) as Rang, 67), () => { throw new Error('un J pas dû a été noté'); });
    } else if (x < 0.61) {
      const id = de(ids), m = modele.get(id)!, der = s.tableau.dernierTravail(id);
      if (der) await tenter('annulations', () => s.tableau.annuler(id, der.id), () => { if (der.id.includes(':R')) m.renforts = m.renforts.filter((y) => y.r !== der.r); else m.faits = m.faits.filter((y) => y.r !== der.r); });
    } else if (x < 0.66) {
      const id = de(ids), m = modele.get(id)!, j0 = Math.min(auj, m.j0 + Math.floor(h() * 7) - 3);
      await tenter('corrections', () => s.tableau.corriger(id, { j0, long: de(['courte', 'longue'] as const) }), () => { m.j0 = j0; });
    } else if (x < 0.71) {
      const id = de(ids);
      await tenter('suppressions', () => s.tableau.supprimer(id), () => { poubelle.set(id, modele.get(id)!); modele.delete(id); });
    } else if (x < 0.76 && poubelle.size) {
      const id = de([...poubelle.keys()]);
      await tenter('restaurations', () => s.tableau.restaurer(`lignes:${id}`), () => { modele.set(id, poubelle.get(id)!); poubelle.delete(id); });
    } else if (x < 0.80) {
      panne = false;
      if (matiere === 'biostat' && h() < 0.6) { await cocher(); compter('fiche principale changée'); trace.push('cocher'); } else { await s.arrivee(...de(arrivees)); compter('fiches arrivées'); trace.push('arrivée'); }
    } else if (x < 0.83) {
      const d = auj + Math.floor(h() * 20) - 5;
      s.e.vacances = h() < 0.3 ? [] : [[d, d + 3 + Math.floor(h() * 12)]]; compter('vacances changées');
    } else if (x < 0.85) s.e.pause = [[auj, auj + 6]];
    else if (x < 0.90) { // app fermée et rouverte : mêmes données, même liste
      const avant = JSON.stringify([s.tableau.liste(), s.tableau.toutes()]);
      const e = s.e;
      await s.attendre();
      panne = false;
      s = await ouvrir(s.idb as never);
      Object.assign(s.e, { t: e.t, vacances: e.vacances, pause: e.pause, garde: structuredClone(e.garde) });
      await s.tableau.recharger(); // le plan gardé sur l'iPad est relu, comme à une vraie réouverture
      if (!e.travaille) expect(JSON.stringify([s.tableau.liste(), s.tableau.toutes()])).toBe(avant);
      compter('fermetures');
    } else s.e.t += Math.ceil(h() * 6) * 86_400_000;
    panne = false;
    if (s.e.travaille) { await s.generateur.reprendre(); await s.attendre(); }
    try { await verifier(); } catch (e) { throw new Error(`partie ${n}, pas ${pas} (${trace.slice(-6).join(', ')}) : ${e instanceof Error ? e.message : String(e)}`); }
    compter('pas');
  }
}
const NB = Number(process.env.SCENARIOS ?? 12), DEPART = Number(process.env.DEPART ?? 0);
it(`${NB} parties au hasard : aucun J perdu, en double ou à la mauvaise date`, async () => {
  const stats: Record<string, number> = {};
  for (let n = DEPART; n < DEPART + NB; n++) await partie(n, stats);
  if (process.env.SCENARIOS) console.log(JSON.stringify(stats));
  for (const k of ['ajouts', 'faits', 'renforts faits', 'annulations', 'corrections', 'suppressions', 'restaurations', 'fiches arrivées', 'fermetures', 'pannes', 'renforts vus', 'fiche principale changée']) expect(stats[k] ?? 0, k).toBeGreaterThan(0);
}, 600_000);
