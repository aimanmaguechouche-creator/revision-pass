// Un semestre entier, jour par jour et minute par minute, avec le vrai tableau et le vrai plan : je fais tout ce qui a une place, à la durée prévue.
// Emploi du temps, horaires, colles et rendez-vous INVENTÉS. Tirages fixes : le même numéro donne toujours le même semestre.
import { plagesDuSite, verifierEnsemble } from './ensemble';
import { expect } from 'vitest';
import { construireCours, trouverChapitre, type FichierSuivi } from '../../src/domain/chapitres';
import type { Carte } from '../../src/domain/flashcards';
import { MATIERES, matiere, type IdMatiere } from '../../src/domain/matieres';
import { DERNIER_TOUR, dernierFait, estRenfort, jourSemaine, joursSansVacances, type Longueur } from '../../src/domain/methodeJ';
import type { Place } from '../../src/domain/placement';
import { journeeVide, type Journee, type ReglagesPlages, type TypeBloc } from '../../src/domain/plages';
import { intervallesParDefaut, jourDe, noter, retour, type Entree, type Maitrise, type Plage } from '../../src/domain/revision';
import { Tableau } from '../../src/services/tableau';
import { carteDe } from './cartes';
import { hasard } from './hasard';
import { fiche } from './suivis';

const J = (iso: string): number => jourDe(iso)!;
const p = (a: number, b: number) => ({ debut: Math.round(a * 60), fin: Math.round(b * 60) });
const PLAGES: ReglagesPlages = {
  cours: [true, true, true, true, false, false, false],
  periodes: [
    { des: '2026-12-14', jours: [...Array.from({ length: 4 }, () => ({ plages: [p(13.5, 21.25)], anatomie: { plages: [p(13.5, 19)], soir: p(19.25, 21.25) } })), { plages: [p(15, 21.25)] }, { plages: [p(9.5, 12.5), p(13.5, 17)] }, { plages: [p(8.75, 13)] }] },
    { des: '2027-02-01', jours: [...Array.from({ length: 4 }, () => ({ plages: [p(13.5, 19), p(19.75, 21.75)], anatomie: { plages: [p(13.5, 19)], soir: p(19.75, 21.75) } })), { plages: [p(15, 19), p(19.75, 21.75)] }, { plages: [p(9.5, 12.5), p(13.5, 17)] }, { plages: [p(8.75, 13)] }] },
  ],
};
// 9 cours par semaine : matière, durée, heure de fin s'il est l'après-midi. « reguliere » : bien répartis ; « chargee » : quatre le même jour, avec une colle.
type Cm = [IdMatiere, Longueur, number?];
const SEMAINES: Record<'reguliere' | 'chargee', Cm[][]> = {
  reguliere: [
    [['bca', 'moyenne'], ['biostat', 'courte']],
    [['bca', 'courte'], ['anat-tronc', 'moyenne', 15.5 * 60]],
    [['biophysique', 'moyenne'], ['bca', 'courte'], ['reproduction', 'moyenne']],
    [['anat-tete', 'moyenne'], ['biostat', 'courte']],
    [],
  ],
  chargee: [
    [['bca', 'moyenne'], ['biostat', 'courte'], ['bca', 'courte'], ['anat-tronc', 'moyenne', 15.5 * 60]],
    [],
    [['biophysique', 'moyenne'], ['bca', 'courte'], ['anat-tete', 'moyenne']],
    [['reproduction', 'moyenne'], ['biostat', 'courte']],
    [],
  ],
};
const MARS5: Cm[][] = [[['bca', 'moyenne']], [['bca', 'courte'], ['anat-tronc', 'moyenne', 15.5 * 60]], [['biophysique', 'moyenne']], [['biostat', 'courte']], []];
// Colles : jour de la semaine, début, fin en heures ; `deux` : une semaine sur deux.
export interface Colle { s: number; de: number; a: number; deux?: true }
const COLLES: Colle[] = [{ s: 0, de: 17.5, a: 19 }, { s: 3, de: 17.5, a: 19 }, { s: 4, de: 16, a: 17.5, deux: true }];
const ACTIFS = MATIERES.map((m) => m.id);
export interface Resultat { fevrier7: number; minutes7: number; repousses7: number; repousses: number; fin: number; ecart: number; duCours: string; cartesMax: number; cours: number; chevauchements: number; ecarts: number; ecartsSansSoir: number; ecartTotal: number; paires: number; avances: number; repoussesDemain: number; sansJour: number; lundis: string }

export async function semestre(graine: number, o: { mars: 5 | 9; semaine: keyof typeof SEMAINES; vite?: number; plages?: ReglagesPlages; colles?: Colle[]; equilibre?: boolean; repos?: string[]; suivre?: string[]; observer?: (tableau: Tableau, t: number, eclair: boolean) => Promise<void> }): Promise<Resultat> {
  const tire = hasard(graine);
  const vacances: Plage[] = [[J('2026-12-17'), J('2027-01-03')]], pause: Plage[] = [[J('2027-03-01'), J('2027-03-07')]];
  let t = 0;
  const e = { eclair: true, anatomie: false };
  const fiches: FichierSuivi[] = [], cartes = new Map<string, Carte>(), h = new Map<string, Entree[]>(), quand = new Map<string, number>();
  const journees = new Map<number, Journee>();
  const occuper = (jour: number, a: number, b: number, type: TypeBloc): void => { const j = journees.get(jour) ?? journeeVide(); j.occupes.push({ id: `${jour}-${a}`, debut: Math.round(a * 60), fin: Math.round(b * 60), type }); journees.set(jour, j); };
  let version = 0;
  let memo = { n: -1, c: construireCours([], [], [], []) };
  const cours = () => { if (memo.n !== fiches.length) memo = { n: fiches.length, c: construireCours([...fiches], [], [], []) }; return memo.c; };
  let liste: FichierSuivi[] = [];
  const poser = (id: string, jour: number): void => { const x = tire(), n: Maitrise = x < 0.05 ? 1 : x < 0.2 ? 2 : x < 0.7 ? 3 : 4; const l = noter(h.get(id) ?? [], jour, n, { intervalles: intervallesParDefaut(), vacances }); h.set(id, l); quand.set(id, retour(l, vacances)!); };
  const dues = (m: IdMatiere, jour: number): Carte[] => [...cartes.values()].filter((c) => c.matiere === m && (quand.get(c.id) ?? Infinity) <= jour);
  const tableau = new Tableau({
    lire: async () => [], lireReglage: async () => undefined, ecrire: async () => undefined, enFile: (f) => f(),
    fichiers: () => liste, chapitres: () => cours().chapitres, trouver: (m, n) => trouverChapitre(cours().chapitres, m, n), numeroPour: (_m, n) => n, aChoisir: () => false,
    cartes: () => cartes, versionCartes: () => version, affichee: () => true,
    historique: (id) => [[0, Number(id.split('-')[1]) % 3 ? 3 : 2, 1]] as Entree[], // score normal, comme dans la préparation
    dues, anatomie: { minutes: () => 15, dues: (jour) => ACTIFS.filter((m) => matiere(m)!.anatomie).flatMap((m) => dues(m, jour)), seance: () => (e.anatomie ? { min: 15, etat: 'fait', cartes: [] } as never : null) },
    equilibre: () => o.equilibre ?? false, eclair: () => e.eclair, suite: () => ({ eclair: true, retours: [...quand].flatMap(([id, jour]) => { const c = cartes.get(id); return c ? [{ c, jour }] : []; }) }), vacances: () => vacances, pause: () => pause, plages: () => o.plages ?? PLAGES, journee: (jour) => journees.get(jour) ?? journeeVide(), limite: () => 180,
    preparer: () => null, oublier: () => null, pasEcrites: () => () => false, seulGeneration: (f) => f(), lancer: () => undefined, peutEcrire: () => true, horloge: () => t, notifier: () => undefined,
  });
  await tableau.recharger();
  const paris = (jour: number, minute: number): number => (jour * 1440 + minute - (jour >= J('2027-03-28') ? 120 : 60)) * 60_000;
  let n = 0;
  const parMatiere = new Map<IdMatiere, number>();
  const ajouter = async ([m, long, fin]: Cm, j0: number, reponses?: Record<number, 67>): Promise<void> => {
    const num = (parMatiere.get(m) ?? 0) + 1, id = `c${n++}`;
    parMatiere.set(m, num);
    fiches.push(fiche(`f${id}`, 'precedente', num, `Sujet inventé ${id.replace(/\d/g, (x) => 'abcdefghij'[Number(x)]!.repeat(4))}`, { matiere: m, partie: 'Partie 1', pages: [`${id}x`, `${id}y`] }));
    liste = [...fiches];
    const c = cours().chapitres.find((x) => x.matiere === m && x.numero === num)!;
    for (let k = 0; k < (long === 'courte' ? 18 : 30); k++) { const x = carteDe(`${id}-${k}`, { matiere: m, chapitre: num, paquet: 'cours' }); x.source = { ...x.source, fichier: `f${id}`, md5: fiches.at(-1)!.md5, page: 2 }; cartes.set(x.id, x); }
    version++;
    const libre = tableau.proposer(c).situation.libres[0]!;
    await tableau.ajouter({ id, m, chapitre: c, titre: '', j0, plage: [libre.de, libre.a], dif: 'moyen', long, ...(fin ? { fin } : {}), ...(reponses ? { reponses } : {}) });
    if (reponses) for (const x of cartes.values()) if (x.source.fichier === `f${id}`) poser(x.id, j0);
  };
  const r: Resultat = { fevrier7: 0, minutes7: 0, repousses7: 0, repousses: 0, fin: 0, ecart: 0, duCours: '', cartesMax: 0, cours: 0, chevauchements: 0, ecarts: 0, ecartsSansSoir: 0, ecartTotal: 0, paires: 0, avances: 0, repoussesDemain: 0, sansJour: 0, lundis: '' };
  const fins = new Map<number, number>(); // fin réelle de chaque journée
  const soirs = new Set<number>(); // jours finis par un J0 d'anatomie dans son soir réservé
  const debut = J('2027-01-04');
  const plagesDe = plagesDuSite({ e: { plages: o.plages ?? PLAGES, journees }, tableau });
  // Rendez-vous : trois après-midi tirés en janvier. TD et colles : toutes les semaines hors pause.
  for (let k = 0; k < 3; k++) { const jour = debut + 7 * Math.floor(tire() * 5) + Math.floor(tire() * 5), a = 14 + Math.floor(tire() * 4); occuper(jour, a, a + 100 / 60, 'autre'); }
  for (let jour = debut; jour < J('2027-04-10'); jour++) {
    if (pause.some(([a, b]) => jour >= a && jour <= b)) continue;
    const s = jourSemaine(jour), semaine = Math.floor((jour - debut) / 7);
    if (s === (o.semaine === 'reguliere' ? 0 : 3)) occuper(jour, 14.5, 16, 'cours');
    for (const c of o.colles ?? COLLES) if (s === c.s && (!c.deux || semaine % 2)) occuper(jour, c.de, c.a, 'colle');
  }
  for (const iso of o.repos ?? []) journees.set(J(iso), { ...(journees.get(J(iso)) ?? journeeVide()), repos: true });
  const suivis = new Set((o.suivre ?? []).map(J)); // lundis où l'on compte ce qui attend : le matin, puis le soir
  // Huit cours de décembre : J0 et J1 faits avant les vacances.
  t = paris(debut, 8 * 60);
  for (const [k, c] of ([['bca', 'moyenne'], ['biostat', 'courte'], ['anat-tronc', 'moyenne'], ['bca', 'courte'], ['biophysique', 'moyenne'], ['reproduction', 'moyenne'], ['bca', 'moyenne'], ['biostat', 'courte']] as Cm[]).entries()) await ajouter(c, J('2026-12-14') + (k >> 2), { 0: 67, 1: 67 });

  for (let jour = debut; jour < DERNIER_TOUR; jour++) {
    const s = jourSemaine(jour), enPause = pause.some(([a, b]) => jour >= a && jour <= b);
    e.eclair = true; e.anatomie = false;
    let minute = s < 5 ? 12 * 60 + 30 : 8 * 60;
    t = paris(jour, minute);
    if (jour < J('2027-04-03') && !enPause) for (const c of (jour >= J('2027-03-08') && o.mars === 5 ? MARS5 : SEMAINES[o.semaine])[s] ?? []) { await ajouter(c, jour); r.cours++; }
    let cartesDuJour = 0;
    if (suivis.has(jour)) r.lundis += ` ${tableau.enAttente().nombre}`;
    r.sansJour = Math.max(r.sansJour, verifierEnsemble(tableau, plagesDe, Infinity));
    await o.observer?.(tableau, t, e.eclair);
    for (let pas = 0; pas < 80; pas++) {
      const x = tableau.liste();
      for (const [i, a] of x.places.entries()) for (const b of x.places.slice(i + 1)) if (a.debut < b.fin && b.debut < a.fin) r.chevauchements++;
      const suivante: Place | undefined = x.places.filter((y) => y.genre !== 'reserve' && y.fin > minute).sort((a, b) => a.debut - b.debut)[0];
      if (!suivante) { if (minute < 900 && s < 4) { minute = 900; t = paris(jour, minute); continue; } break; }
      if (suivante.debut > minute) { minute = suivante.debut; t = paris(jour, minute); if (pas < 70) { const y = tableau.liste().places.filter((z) => z.genre !== 'reserve' && z.fin > minute).sort((a, b) => a.debut - b.debut)[0]; if (y?.id !== suivante.id || y.debut !== suivante.debut) continue; } }
      minute = suivante.debut + Math.max(1, Math.round((suivante.fin - suivante.debut) / (o.vite ?? 1)));
      t = paris(jour, minute);
      fins.set(jour, minute);
      if (suivante.genre === 'eclair') e.eclair = false;
      else if (suivante.genre === 'anatomie') { for (const id of x.anatomie!.cartes.slice(0, 15 * 6)) poser(id, jour); e.anatomie = true; version++; }
      else if (suivante.genre === 'cartes') {
        const min = suivante.fin - suivante.debut;
        cartesDuJour += min;
        const places = new Set(x.aujourdhui.map((y) => y.ligne.id)), garde = new Set(x.anatomie?.cartes);
        for (const c of ACTIFS.flatMap((m) => dues(m, jour)).filter((y) => !garde.has(y.id) && !places.has(tableau.ligneDe(y) ?? '')).slice(0, min * 6)) poser(c.id, jour);
        version++;
      } else {
        const y = x.aujourdhui.find((z) => z.id === suivante.id)!;
        if (y.avance) r.avances++;
        if (y.r === 0 && !y.renfort && y.ligne.j0 === jour && matiere(y.ligne.m)!.anatomie && suivante.debut >= 18 * 60) soirs.add(jour);
        if (y.r === 0 && !y.renfort && y.ligne.j0 < jour) { r.repousses++; if (jour <= J('2027-02-07')) r.repousses7++; }
        if (!(await (y.renfort ? tableau.renfortFait(y.ligne.id, y.r) : tableau.fait(y.ligne.id, y.r, 67)))) throw new Error(`J pas noté : ${y.id}`);
        for (const c of tableau.cartesDe(y.ligne)) poser(c.id, jour);
        version++;
      }
      await o.observer?.(tableau, t, e.eclair);
    }
    r.cartesMax = Math.max(r.cartesMax, cartesDuJour);
    r.repoussesDemain += tableau.liste().repousses.length;
    if (suivis.has(jour)) r.lundis += `→${tableau.enAttente().nombre}`;
    if (jour === J('2027-02-07')) { const a = tableau.enAttente(); r.fevrier7 = a.nombre; r.minutes7 = a.minutes; }
    if (jour === DERNIER_TOUR - 1) r.fin = tableau.enAttente().nombre;
  }
  // Deux jours de suite du lundi au vendredi, hors pause, avec plus de 2 h entre leurs fins.
  for (const [jour, a] of fins) {
    const b = fins.get(jour + 1);
    if (b === undefined || jourSemaine(jour) > 3 || pause.some(([x, y]) => jour + 1 >= x && jour <= y)) continue;
    r.paires++;
    r.ecartTotal += Math.abs(a - b);
    if (Math.abs(a - b) <= 120) continue;
    r.ecarts++;
    if (!soirs.has(jour) && !soirs.has(jour + 1)) r.ecartsSansSoir++;
  }
  // Plus long temps sans revoir un cours entre son J0 et son J30 (ou le 18 avril), jours de vacances retirés.
  for (const l of tableau.toutes()) {
    const jours = tableau.joursDe(l.id).filter((j) => j.etat === 'fait');
    const fini = dernierFait(jours)?.r === 30 ? jours.find((j) => j.r === 30 && !estRenfort(j))!.d : DERNIER_TOUR - 1;
    const dates = [...jours.map((j) => j.d).filter((d) => d <= fini), fini].sort((a, b) => a - b);
    for (const [i, d] of dates.slice(1).entries()) { const n = joursSansVacances(dates[i]!, d, vacances); if (n > r.ecart) { r.ecart = n; r.duCours = `${l.id} ${jours.map((j) => `${estRenfort(j) ? 'R' : 'J'}${j.r}@${j.d - debut}`).join(' ')}`; } }
  }
  return r;
}

// Les limites demandées, pour tout semestre ; `attendu` : les chiffres du compte rendu, toujours identiques.
const LIMITE = 40;
export async function verifier(graine: number, o: Parameters<typeof semestre>[1], attendu: Partial<Resultat>): Promise<void> {
  const r = await semestre(graine, o);
  expect(r.ecart, `${r.duCours}`).toBeLessThanOrEqual(LIMITE);
  expect([r.chevauchements, r.fin]).toEqual([0, attendu.fin ?? 0]); // jamais deux choses à la même heure ; plus rien en attente le 18 avril
  expect(r.cartesMax).toBeLessThan(attendu.cartesMax !== undefined ? attendu.cartesMax + 1 : o.repos ? 80 : 60); // après des jours sans cartes, le premier jour en a davantage
  expect(r).toMatchObject(attendu); // les chiffres du compte rendu : toujours identiques
}
