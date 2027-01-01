// L'onglet Agenda (étape 14), calcul pur de la semaine. Toutes les données sont inventées.
import { describe, expect, it } from 'vitest';
import { lireEvenement, parJour, type EvenementBrut } from '../src/domain/agenda';
import type { Cours } from '../src/domain/emploi';
import type { Entree, JourJ, Ligne } from '../src/domain/methodeJ';
import type { Place } from '../src/domain/placement';
import { jourDe, isoDe } from '../src/domain/revision';
import { disposer, HAUTEUR_MIN, heuresBloc, ouvertureGrille, sansAucunJour, sansJ, semaine, type BlocSemaine, type Semaine, type Sources } from '../src/domain/semaine';
import type { Tableau } from '../src/services/tableau';
import { semestre } from './aides/semestre';
import { lundiDe } from '../src/domain/emploiDuTemps';
import type { ListeJour } from '../src/services/tableau';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-03-08'), AUJ = LUNDI + 2;
const ligne = (id: string, x: Partial<Ligne> = {}): Ligne => ({ id, m: 'biophysique', c: null, titre: id, j0: LUNDI, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: false, cree: 0, ...x } as Ligne);
const entree = (id: string, date: number, x: Partial<Entree> = {}): Entree => ({ id: `${id}:3`, ligne: ligne(id), renfort: false, r: 3, regroupes: [], date, retard: 0, groupe: 1, score: null, contenu: 'normal', duree: 45, depart: 45, reel: false, commence: false, ouvert: null, soir: false, ...x } as Entree);
const place = (id: string, debut: number, genre: Place['genre'] = 'j'): Place => ({ id, genre, debut, fin: debut + 45 });
const vide = (x: Partial<ListeJour> = {}): ListeJour => ({ aujourdhui: [], prevus: [], prevusSansPlace: [], sansPlace: [], ailleurs: new Map(), repousses: [], notables: [], facultatif: [], vacances: false, repos: false, places: [], utile: 0, rattrapage: 0, retires: { cartes: 0, anatomie: 0, eclair: 0 }, limite: null, anatomie: null, ceSoir: {}, manque: { cartes: 0, eclair: false }, aRevoir: [], ...x } as ListeJour);
const sources = (x: Partial<Sources> = {}): Sources => ({
  auj: AUJ, liste: () => vide(), demain: () => vide(), aVenir: () => ({ places: [], autres: [], manque: { cartes: 0, eclair: false }, partis: [], reste: [], ailleurs: new Map() }),
  faits: () => [], eclairs: () => [], eclairM: () => null, cours: () => [], tutorat: () => [], google: () => [], occupes: () => [], repos: () => false, vacances: () => false, nom: (l) => l.titre, eclairPossible: () => false, cartesCommencees: () => [], jCommences: () => [], ...x,
});
const tous = (s: Semaine): BlocSemaine[] => s.jours.flatMap((c) => [...c.blocs, ...c.journee]);
const du = (s: Semaine, jour: number): BlocSemaine[] => tous(s).filter((b) => b.jour === jour);
const evenement = (id: string, x: EvenementBrut) => lireEvenement({ id, summary: id, ...x })!;
const google = (...l: ReturnType<typeof evenement>[]) => { const p = parJour(l, new Set(), LUNDI); return (jour: number) => p.get(jour) ?? []; };
const le = (jour: number, heure: string): { dateTime: string } => ({ dateTime: `${isoDe(jour)}T${heure}:00+01:00` });

describe('les J', () => {
  it('aujourd\'hui, demain et après : chacun à son jour ; « vers » après aujourd\'hui ; en retard : marqué, sans mot', () => {
    const a = entree('a', AUJ), b = entree('b', AUJ - 3), c = entree('c', AUJ + 1), d = entree('d', AUJ + 4);
    const s = semaine(LUNDI, sources({
      liste: () => vide({ aujourdhui: [{ ...a, place: place(a.id, 870) }, { ...b, place: place(b.id, 930) }] }),
      demain: () => vide({ aujourdhui: [{ ...c, place: place(c.id, 780) }] }),
      aVenir: (j) => ({ places: j === AUJ + 4 ? [{ prevue: d, debut: 780, fin: 825 }] : [], autres: [], manque: { cartes: 0, eclair: false }, partis: [], reste: [], ailleurs: new Map() }),
    }));
    expect(du(s, AUJ).map((x) => [x.titre, heuresBloc(x), x.retard])).toEqual([['J3 · a', '14:30', false], ['J3 · b', '15:30', true]]);
    expect(du(s, AUJ + 1).map((x) => heuresBloc(x))).toEqual(['vers 13:00']);
    expect(du(s, AUJ + 4).map((x) => heuresBloc(x))).toEqual(['vers 13:00']);
    expect(du(s, AUJ - 1)).toEqual([]); // un J pas fait n'est jamais dans un jour passé
    expect(du(s, AUJ).some((x) => x.tutorat)).toBe(false);
  });
  it('fait : gris, le jour où il l\'a été ; avec son heure s\'il a été fait dans le site, sinon à la ligne « journée »', () => {
    const site = { id: 'a:1', ligne: 'a', r: 1, etat: 'fait', d: AUJ - 1, ms: 60_000 } as JourJ, papier = { id: 'b:R7', ligne: 'b', r: 7, etat: 'fait', d: AUJ } as JourJ;
    const s = semaine(LUNDI, sources({ faits: () => [{ ligne: ligne('a'), j: site, heures: { debut: 900, fin: 945 } }, { ligne: ligne('b'), j: papier, heures: null }] }));
    expect(du(s, AUJ - 1).map((x) => [x.titre, x.style, heuresBloc(x)])).toEqual([['J1 · a', 'fait', '15:00']]);
    expect(s.jours[2]!.journee.map((x) => [x.titre, x.style])).toEqual([['Fait : Renfort J7 · b', 'fait']]);
    expect(s.jours[2]!.blocs).toEqual([]);
  });
  it('J éclair fait : gris, au jour fait', () => {
    const s = semaine(LUNDI, sources({ eclairs: () => [{ jour: AUJ - 2, m: 'biophysique', heures: { debut: 1260, fin: 1280 } }] }));
    expect(du(s, AUJ - 2).map((x) => [x.titre, x.style, heuresBloc(x)])).toEqual([['J éclair · Biophysique', 'fait', '21:00']]);
  });
  it('prévu : pointillés, jamais « en retard », heure « vers » après aujourd\'hui', () => {
    const p = entree('p', AUJ - 1, { ligne: ligne('p', { prevu: true }) });
    const s = semaine(LUNDI, sources({ liste: () => vide({ prevus: [{ ...p, place: place(p.id, 780) }] }), demain: () => vide({ prevus: [{ ...p, id: 'q:0', place: place('q:0', 780) }] }) }));
    expect(tous(s).map((x) => [x.style, x.retard, x.vers])).toEqual([['prevu', false, false], ['prevu', false, true]]);
  });
  it('sans place aucun jour : dans « en attente », jamais dans un jour ; passé à un autre jour : pas dans la pastille', () => {
    const a = entree('a', AUJ), b = entree('b', AUJ), c = entree('c', AUJ);
    const x = vide({ sansPlace: [a, b], repousses: [c], ailleurs: new Map([[b.id, { jour: AUJ + 1, debut: 780, fin: 825 }]]) });
    const s = semaine(LUNDI, sources({ liste: () => x }));
    expect(s.attente.map((e) => e.id)).toEqual([a.id, c.id]);
    expect(tous(s)).toEqual([]);
    expect(semaine(LUNDI + 7, sources({ liste: () => x })).attente).toEqual([]); // la pastille est sur aujourd'hui seulement
    expect(sansAucunJour(vide({ sansPlace: [a], notables: [a] })).length).toBe(1);
  });
});

describe('les cours, le tutorat, Google, Occupé', () => {
  const cours: Cours = { id: `${isoDe(LUNDI)}T480`, genre: 'cours', jour: LUNDI, debut: 480, fin: 600, m: 'bca', titre: 'Cellules inventées', ag: true } as Cours;
  it('un cours importé et son événement Google ne font qu\'un bloc : le service écarte le double, la semaine ne le redessine pas', () => {
    const s = semaine(LUNDI, sources({ cours: (j) => (j === LUNDI ? [cours] : []), google: () => [] }));
    expect(du(s, LUNDI).map((x) => [x.titre, x.style, heuresBloc(x)])).toEqual([['CM · Cellules inventées', 'contour', '8:00 – 10:00']]);
  });
  it('un événement créé par le site (J, J éclair, bloc de « Révisions ») n\'est jamais dessiné ; refusé et lieu de travail non plus', () => {
    const etiquette = (type: string) => ({ extendedProperties: { private: { passVersion: 'test', passType: type, passObjet: 'x' } } });
    const s = semaine(LUNDI, sources({ google: google(
      ...['j', 'renfort', 'eclair', 'bloc'].map((t) => evenement(t, { start: le(LUNDI, '14:00'), end: le(LUNDI, '15:00'), ...etiquette(t) })),
      evenement('refuse', { start: le(LUNDI, '14:00'), end: le(LUNDI, '15:00'), attendees: [{ self: true, responseStatus: 'declined' }] }),
      evenement('lieu', { start: { date: isoDe(LUNDI) }, end: { date: isoDe(LUNDI + 1) }, eventType: 'workingLocation' }),
      evenement('dentiste', { start: le(LUNDI, '16:45'), end: le(LUNDI, '17:15') }),
    ) }));
    expect(du(s, LUNDI).map((x) => x.titre)).toEqual(['dentiste']);
  });
  it('journée entière et anniversaire à la ligne « journée » ; « disponible » en discret ; plusieurs jours : un morceau par jour', () => {
    const s = semaine(LUNDI, sources({ google: google(
      evenement('Anniversaire', { start: { date: isoDe(LUNDI + 4) }, end: { date: isoDe(LUNDI + 5) }, eventType: 'birthday' }),
      evenement('Stage', { start: { date: isoDe(LUNDI) }, end: { date: isoDe(LUNDI + 3) } }),
      evenement('Libre', { start: le(LUNDI + 1, '10:00'), end: le(LUNDI + 1, '11:00'), transparency: 'transparent' }),
    ) }));
    expect(s.jours.map((c) => c.journee.map((x) => x.titre))).toEqual([['Stage'], ['Stage'], ['Stage'], [], ['Anniversaire'], [], []]);
    expect(s.jours[1]!.blocs.map((x) => [x.titre, x.discret])).toEqual([['Libre', true]]);
  });
  it('journée entière « [Mineure]… » : pas montrée ; avec une heure, ou « [Mineure] » ailleurs qu\'au début : montrée', () => {
    const jours = (de: number, a: number) => ({ start: { date: isoDe(de) }, end: { date: isoDe(a) } });
    const s = semaine(LUNDI, sources({ google: google(
      evenement('[Mineure] Langue inventée', jours(LUNDI, LUNDI + 3)),
      evenement('Partiel de mineure', jours(LUNDI + 3, LUNDI + 4)),
      evenement('[Mineure] Oral inventé', { start: le(LUNDI + 4, '10:00'), end: le(LUNDI + 4, '11:00') }),
    ) }));
    expect(s.jours.map((c) => c.journee.map((x) => x.titre))).toEqual([[], [], [], ['Partiel de mineure'], [], [], []]);
    expect(du(s, LUNDI + 4).map((x) => x.titre)).toEqual(['[Mineure] Oral inventé']);
  });
  it('chevauchements : tout est là, dans l\'ordre des débuts ; tutorat avec son étiquette ; Occupé', () => {
    const s = semaine(LUNDI, sources({
      cours: (j) => (j === LUNDI ? [cours] : []), tutorat: (j) => (j === LUNDI ? [{ id: 't', genre: 'seance', m: 'biophysique', jour: LUNDI, debut: 540, duree: 90, chapitres: null }] : []),
      google: google(evenement('rdv', { start: le(LUNDI, '08:00'), end: le(LUNDI, '09:00') })), occupes: (j) => (j === LUNDI ? [{ id: 'o', debut: 480, fin: 600, type: 'autre' }] : []),
    }));
    expect(du(s, LUNDI).map((x) => [x.titre, x.tutorat])).toEqual([['rdv', false], ['CM · Cellules inventées', false], ['Occupé', false], ['Biophysique', true]]);
  });
  it('« pas de cours » : dit, sans être un cours à travailler', () => {
    const s = semaine(LUNDI, sources({ cours: () => [{ ...cours, corr: { annule: true } } as Cours] }));
    expect(du(s, LUNDI)[0]).toMatchObject({ titre: expect.stringContaining('Pas de cours'), discret: true });
  });
});

describe('les limites de la semaine', () => {
  it('le changement d\'heure (mars et octobre) : les heures sont celles de Paris', () => {
    for (const [dimanche, hiver, ete] of [['2027-03-28', '+01:00', '+02:00'], ['2026-10-25', '+02:00', '+01:00']]) {
      const d = J(dimanche!), lundi = lundiDe(d);
      const a = evenement('avant', { start: { dateTime: `${isoDe(d - 1)}T09:00:00${hiver}` }, end: { dateTime: `${isoDe(d - 1)}T10:00:00${hiver}` } });
      const b = evenement('apres', { start: { dateTime: `${isoDe(d)}T09:00:00${ete}` }, end: { dateTime: `${isoDe(d)}T10:00:00${ete}` } });
      const p = parJour([a, b], new Set(), lundi);
      const s = semaine(lundi, sources({ auj: lundi, google: (j) => p.get(j) ?? [] }));
      expect(tous(s).map((x) => [x.jour - lundi, heuresBloc(x)])).toEqual([[5, '9:00 – 10:00'], [6, '9:00 – 10:00']]);
    }
  });
  it('après minuit : la journée finit à 4 h, l\'événement de 1 h reste à la veille', () => {
    const s = semaine(LUNDI, sources({ google: google(evenement('nuit', { start: le(LUNDI + 2, '01:00'), end: le(LUNDI + 2, '01:30') })) }));
    expect(tous(s).map((x) => [x.jour - LUNDI, heuresBloc(x)])).toEqual([[1, '1:00 – 1:30']]);
  });
  it('semaine passée : ce qui a eu lieu, le plan n\'est pas lu ; après le 18 avril : rien d\'inventé ; repos et vacances à leur colonne', () => {
    const jamais = (): never => { throw new Error('le plan ne doit pas être lu'); };
    const passe = semaine(LUNDI - 7, sources({ liste: jamais, demain: jamais, aVenir: jamais }));
    expect(tous(passe)).toEqual([]);
    expect(tous(semaine(J('2027-04-19'), sources()))).toEqual([]);
    const s = semaine(LUNDI, sources({ repos: (j) => j === LUNDI + 6, vacances: (j) => j === LUNDI + 5 }));
    expect([s.jours[6]!.repos, s.jours[5]!.vacances, s.jours[0]!.repos]).toEqual([true, true, false]);
  });
  it('les cartes, le J éclair et l\'anatomie : exactement ce que le service rend, chaque jour', () => {
    const places: Place[] = [place('cartes', 900, 'cartes'), place('eclair', 1260, 'eclair'), place('anatomie', 1150, 'anatomie')];
    const s = semaine(LUNDI, sources({
      liste: () => vide({ places }), demain: () => vide({ places }), eclairM: (j) => (j === AUJ ? 'biophysique' : null),
      aVenir: () => ({ places: [], autres: places, manque: { cartes: 0, eclair: false }, partis: [], reste: [], ailleurs: new Map() }),
    }));
    expect(s.jours.map((c) => c.blocs.length)).toEqual([0, 0, 3, 3, 3, 3, 3]);
    expect(du(s, AUJ).map((x) => x.titre)).toEqual(['Cartes à revoir', 'Anatomie', 'J éclair · Biophysique']);
    expect(du(s, AUJ + 1).map((x) => x.titre)).toEqual(['Cartes à revoir', 'Anatomie', 'J éclair']);
  });
  it('« Afficher les J » coupé : ni J ni J éclair, mais les cartes et les cours', () => {
    const a = entree('a', AUJ);
    const s = sansJ(semaine(LUNDI, sources({ liste: () => vide({ aujourdhui: [{ ...a, place: place(a.id, 870) }], sansPlace: [entree('b', AUJ)], places: [place('cartes', 900, 'cartes'), place('eclair', 1260, 'eclair')] }), cours: (j) => (j === AUJ ? [{ id: 'x', genre: 'cours', jour: AUJ, debut: 480, fin: 600, m: 'bca', titre: 'T', ag: true } as Cours] : []) })));
    expect(du(s, AUJ).map((x) => x.titre)).toEqual(['CM · T', 'Cartes à revoir']);
    expect(s.attente).toEqual([]);
  });
});

// Des semestres inventés : chaque J du plan, fait ou sans place, est dans la semaine une fois, et une seule.
describe('semestres au hasard', () => {
  const GRAINES = Number(process.env.SEMAINES_GRAINES ?? 2);
  it.each(Array.from({ length: GRAINES }, (_, i) => i + 1))('chaque J d\'une semaine apparaît exactement une fois (semestre %i)', async (graine) => {
    let dernier = 0, vues = 0, js = 0;
    await semestre(graine, { mars: 5, semaine: graine % 2 ? 'chargee' : 'reguliere', observer: async (tableau: Tableau) => {
      const auj = tableau.aujourdhui();
      if (auj - dernier < 3) return;
      dernier = auj;
      const e = tableau.ensemble();
      const plan = new Map<string, number>(); // le J et son jour, d'après le plan et mes J faits
      for (const x of [...e.liste.aujourdhui, ...e.liste.prevus]) plan.set(x.id, auj);
      for (const x of [...e.demain.aujourdhui, ...e.demain.prevus]) plan.set(x.id, auj + 1);
      const faits = tableau.toutes().flatMap((l) => tableau.joursDe(l.id).filter((j) => j.etat === 'fait').map((j) => ({ ligne: l, j, heures: null })));
      for (const lundi of [lundiDe(auj), lundiDe(auj) + 7]) {
        const s = semaine(lundi, sources({ auj, liste: () => e.liste, demain: () => e.demain, aVenir: e.aVenir, faits: () => faits }));
        const attendus = new Map<string, number>();
        for (let d = lundi; d < lundi + 7; d++) {
          if (d > auj + 1) for (const p of e.aVenir(d).places) attendus.set(p.prevue.id, d);
          for (const [id, jour] of plan) if (jour === d) attendus.set(id, d);
          for (const f of faits) if (f.j.d === d && d <= auj) attendus.set(f.j.id, d);
        }
        const montres = tous(s).flatMap((b) => (b.ref.t === 'j' ? [[b.ref.e.id, b.jour] as const] : b.ref.t === 'fait' ? [[b.ref.j.id, b.jour] as const] : []));
        expect(new Set(montres.map(([id]) => id)).size, `semaine ${isoDe(lundi)}, vue le ${isoDe(auj)}`).toBe(montres.length);
        expect(new Map(montres)).toEqual(attendus);
        for (const x of s.attente) expect(attendus.has(x.id), x.id).toBe(false);
        vues++;
        js += montres.length;
      }
    } });
    expect(vues).toBeGreaterThan(40);
    expect(js).toBeGreaterThan(500);
  }, 120_000);
});

describe('la Grille', () => {
  const b = (cle: string, debut: number, fin: number): BlocSemaine => ({ cle, jour: LUNDI, debut, fin, titre: cle, m: null, style: 'libre', retard: false, vers: false, tutorat: false, discret: false, ref: { t: 'occupe', bloc: { id: cle, debut, fin, type: 'autre' } } });
  const posees = (l: BlocSemaine[]) => disposer(l, 480).posees.map((x) => [x.b.cle, x.haut, x.hauteur, x.col, x.cols]);
  it('1 h = 96 px, 44 px au minimum, jamais l\'un sur l\'autre : le suivant descend', () => {
    expect(posees([b('a', 480, 540), b('b', 540, 550), b('c', 550, 610), b('d', 720, 750)])).toEqual([['a', 0, 96, 0, 1], ['b', 96, 44, 0, 1], ['c', 140, 96, 0, 1], ['d', 384, 48, 0, 1]]);
  });
  it('deux à la fois : côte à côte ; à partir de trois : « +N » les montre tous, aucun n\'est perdu', () => {
    expect(posees([b('a', 600, 660), b('b', 630, 690)])).toEqual([['a', 192, 96, 0, 2], ['b', 240, 96, 1, 2]]);
    const d = disposer([b('a', 600, 660), b('b', 600, 660), b('c', 600, 660), b('e', 720, 750)], 480);
    expect(d.posees.map((x) => [x.b.cle, x.cols])).toEqual([['a', 2], ['b', 2], ['e', 1]]);
    expect(d.plus.map((x) => x.blocs.map((y) => y.cle))).toEqual([['a', 'b', 'c']]);
  });
  it('au hasard : hauteurs proportionnelles à partir de 28 min, jamais sous 44, aucun recouvrement dans une colonne, aucun bloc perdu', () => {
    let x = 7;
    const tire = (n: number): number => (x = (x * 16807) % 2147483647) % n;
    for (let essai = 0; essai < 300; essai++) {
      const l = Array.from({ length: 2 + tire(9) }, (_, i) => { const debut = 480 + tire(700); return b(`x${i}`, debut, debut + 5 + tire(150)); });
      const d = disposer(l, 480);
      const montres = new Set([...d.posees.map((p) => p.b.cle), ...d.plus.flatMap((p) => p.blocs.map((y) => y.cle))]);
      expect(montres.size).toBe(l.length);
      for (const p of d.posees) { expect(p.hauteur).toBeGreaterThanOrEqual(HAUTEUR_MIN); if (p.b.fin! - p.b.debut! >= 28) expect(p.hauteur).toBeCloseTo(((p.b.fin! - p.b.debut!) * 96) / 60); }
      for (const p of d.posees) for (const q of d.posees) if (p !== q && (p.col === q.col || p.cols === 1 || q.cols === 1) && p.haut <= q.haut) expect(p.haut + p.hauteur, `${p.b.cle}/${q.b.cle} essai ${essai}`).toBeLessThanOrEqual(q.haut + 0.001);
    }
  });
  it('à l\'ouverture : l\'heure utile', () => {
    const jour = [b('cm', 480, 600), b('j', 870, 915)];
    expect(ouvertureGrille(jour, null)).toBe(480);
    expect(ouvertureGrille(jour, 14 * 60 + 10)).toBe(12 * 60); // entre 12 h et 15 h : « Midi » en haut
    expect(ouvertureGrille(jour, 17 * 60)).toBe(16 * 60 + 30);
    expect(ouvertureGrille(jour, 7 * 60)).toBe(390);
    expect(ouvertureGrille([b('long', 900, 1100)], 960)).toBe(870); // commencé, pas fini : 30 min avant son début
    expect(ouvertureGrille([{ ...b('fait', 840, 950), style: 'fait' }], 990)).toBe(960);
    expect(ouvertureGrille([{ ...b('fait', 900, 980), style: 'fait' }], 990)).toBe(900); // à cheval sur le haut : son début
  });
});

describe('ce qui se lance sans heure, aujourd\'hui', () => {
  const x = () => vide({ anatomie: { etat: 'a-faire', min: 15, cartes: [] }, manque: { cartes: 0, eclair: true } });
  const lire = (plus: Partial<Sources>): BlocSemaine[] => du(semaine(LUNDI, sources({ liste: x, ...plus })), AUJ);
  it('anatomie, J éclair facultatif et cartes commencées sans place : sur la ligne « journée », jamais perdus', () => {
    const l = lire({ eclairPossible: () => true, cartesCommencees: () => ['bca'] });
    expect(l.map((b) => [b.cle, b.debut])).toEqual(expect.arrayContaining([['anatomie-sans-heure', null], ['eclair-sans-heure', null], ['cartes-commencee:bca', null]]));
    expect(l).toHaveLength(3);
    expect(sansJ(semaine(LUNDI, sources({ liste: x, eclairPossible: () => true }))).jours.flatMap((c) => c.journee).map((b) => b.cle)).toEqual(['anatomie-sans-heure']);
  });
  it('rien à y réviser : pas de J éclair', () => { expect(lire({}).map((b) => b.cle)).toEqual(['anatomie-sans-heure']); });
});
describe('« +N » de la Grille', () => {
  it('compte les blocs vraiment cachés, même si une colonne en porte plusieurs', () => {
    const b = (cle: string, debut: number, fin: number): BlocSemaine => ({ cle, jour: LUNDI, debut, fin, titre: cle, m: null, style: 'libre', retard: false, vers: false, tutorat: false, discret: false, ref: { t: 'occupe', bloc: { id: cle, debut, fin, type: 'autre' } } });
    const d = disposer([b('a', 600, 720), b('b', 600, 660), b('c', 600, 660), b('d', 660, 720)], 480);
    expect(d.posees.map((p) => p.b.cle).sort()).toEqual(['b', 'c', 'd']); // « a », le plus long, est en 3ᵉ colonne : lui seul est caché
    expect(d.plus.map((p) => p.caches)).toEqual([1]);
  });
});
