// Étape 10 : contenu et ordre des séances, place, J éclair (sections 9.5, 9.7, 10.5 bis). Cartes fictives.
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import { jourDe, plages, VACANCES_PAR_DEFAUT, type Entree } from '../src/domain/revision';
import { apresReponse, aRefaire, contenuEclair, duChapitre, eclairDuJour, jourDeSeance, moderne, nbTours, paquetMatiere, partiesCommencees, place, restantes, terminee, tourSuivant, ECLAIR_MS, type Etat, type Seance } from '../src/domain/seance';
import { carteDe } from './aides/cartes';

const j = (iso: string): number => jourDe(iso)!;
const J = j('2027-01-12');
const etat = (cartes: Carte[], suivis: Record<string, Entree[]> = {}, plus: Partial<Etat> = {}): Etat => ({ cartes, suivis: new Map(Object.entries(suivis)), seances: [], visible: (c) => c.etat === 'active' && c.detail <= 2, vacances: [], ...plus });
const seance = (plus: Partial<Seance> = {}): Seance => ({ id: 's', g: 'chapitre', m: 'bca', c: 1, p: null, jour: J, debut: 0, dernier: 0, file: ['c1', 'c2', 'c3', 'c4', 'c5'], revoir: [], faits: 0, tour: 1, vus: 0, niv: [0, 0, 0, 0], ms: 0, fin: null, ...plus });
const ids = (l: Carte[]): string[] => l.map((c) => c.id);
const cinq = [1, 2, 3, 4, 5].map((n) => carteDe(`c${n}`));
const parId = (l: Carte[]): Map<string, Carte> => new Map(l.map((c) => [c.id, c]));

describe('séance par chapitre', () => {
  it('toutes les cartes visibles, dues ou non ; une seule partie si je la choisis', () => {
    const l = [...cinq, carteDe('c6', { partie: 2 }), carteDe('c7', { chapitre: 2 }), carteDe('c8', { detail: 3 }), carteDe('c9', { etat: 'archivee' }), carteDe('c10', { matiere: 'biostat' })];
    const e = etat(l, { c1: [[J, 4, 7]] });
    expect(ids(duChapitre(e, 'bca', 1)).sort()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    expect(ids(duChapitre(e, 'bca', 1, 2))).toEqual(['c6']);
  });
  it('jamais vues d\'abord (douteuses et « à vérifier » en tête), puis l\'ordre du cours ; formules avant le cours', () => {
    const l = [carteDe('c1'), carteDe('c2', { source: { ...carteDe('x').source, page: 5 }, signe: 'a-verifier' }), carteDe('c3', { signe: 'douteuse' }), carteDe('c4', { paquet: 'formules', source: { ...carteDe('x').source, page: 9 } }), carteDe('c5', { signe: 'douteuse' })];
    const e = etat(l, { c5: [[J - 1, 3, 4]] }, { paquets: () => ['formules', 'cours'] });
    expect(ids(duChapitre(e, 'bca', 1))).toEqual(['c3', 'c2', 'c4', 'c1', 'c5']); // c5, douteuse mais déjà vue, ne repasse pas en tête
  });
  it('chapitre en plusieurs parties : une partie après l\'autre, chacune avec ses douteuses puis ses formules en tête ; déjà vues à la fin', () => {
    const l = [carteDe('c1'), carteDe('c2', { partie: 2, signe: 'douteuse' }), carteDe('c3', { partie: 2, paquet: 'formules' }), carteDe('c4', { partie: 2 }), carteDe('c5', { paquet: 'formules' }), carteDe('c6', { signe: 'a-verifier' }), carteDe('c7')];
    const e = etat(l, { c7: [[J - 1, 3, 4]] }, { paquets: () => ['formules', 'cours'] });
    expect(ids(duChapitre(e, 'bca', 1))).toEqual(['c6', 'c5', 'c1', 'c2', 'c3', 'c4', 'c7']);
  });
  it('cartes déjà vues : ordre inchangé, toutes les formules du chapitre puis le cours', () => {
    const l = [carteDe('c1'), carteDe('c2', { paquet: 'formules' }), carteDe('c3', { partie: 2 }), carteDe('c4', { partie: 2, paquet: 'formules' })];
    const e = etat(l, Object.fromEntries(l.map((c) => [c.id, [[J, 3, 4]] as Entree[]])), { paquets: () => ['formules', 'cours'] });
    expect(ids(duChapitre(e, 'bca', 1))).toEqual(['c2', 'c4', 'c1', 'c3']);
  });
  it('douteuse déjà vue : à sa place dans l\'ordre du cours, plus en tête', () => {
    const e = etat([carteDe('c1'), carteDe('c2'), carteDe('c3', { signe: 'douteuse' })], { c1: [[J, 3, 4]], c2: [[J, 3, 4]], c3: [[J, 3, 4]] });
    expect(ids(duChapitre(e, 'bca', 1))).toEqual(['c1', 'c2', 'c3']);
  });
});

describe('les tours (décision du 23/12/2026) : une séance s\'arrête quand toutes les cartes sont réussies', () => {
  const lu = (s: Seance, l = cinq) => ({ reste: restantes(s, etat(l), parId(l)), revoir: aRefaire(s, etat(l), parId(l)) });
  const repondre = (s: Seance, n: 1 | 2 | 3 | 4, ms = 1000): Seance => apresReponse(s, lu(s), n, { maintenant: 1000, jour: J, ms: s.ms + ms });
  const refaire = (s: Seance, ms = s.ms): Seance => tourSuivant(s, lu(s).revoir, { maintenant: 2000, ms });
  const p = (s: Seance) => { const x = lu(s); return place(s, x.reste, x.revoir); };
  it('tour 1 : une carte notée 1 ou 2 ne revient pas 3 cartes plus tard, elle attend le tour suivant ; « 3 réussies, 2 à revoir »', () => {
    let s = seance();
    expect(p(s)).toEqual({ tour: 1, faits: 0, total: 5, numero: 1, reussies: 0, aRevoir: 0 });
    s = repondre(s, 1);
    expect(s).toMatchObject({ file: ['c2', 'c3', 'c4', 'c5'], revoir: ['c1'], fin: null });
    expect(p(s)).toEqual({ tour: 1, faits: 1, total: 5, numero: 2, reussies: 0, aRevoir: 1 });
    for (const n of [3, 2, 4, 3] as const) s = repondre(s, n);
    expect(s).toMatchObject({ file: [], revoir: ['c1', 'c3'], tour: 1, faits: 5, niv: [1, 1, 2, 1], fin: null }); // fin de tour : pas la fin de la séance
    expect(p(s)).toEqual({ tour: 1, faits: 5, total: 5, numero: 5, reussies: 3, aRevoir: 2 });
  });
  it('tours suivants : seulement les cartes dont la dernière note est 1 ou 2, jusqu\'à ce que toutes soient réussies ; le bilan garde les notes du tour 1', () => {
    let s = refaire(([1, 3, 2, 4, 3] as const).reduce((x, n) => repondre(x, n), seance()));
    expect(s).toMatchObject({ file: ['c1', 'c3'], revoir: [], tour: 2, vus: 0, fin: null });
    expect(p(s)).toEqual({ tour: 2, faits: 0, total: 2, numero: 1, reussies: 0, aRevoir: 0 });
    s = repondre(s, 4);
    expect(p(s)).toEqual({ tour: 2, faits: 1, total: 2, numero: 2, reussies: 1, aRevoir: 0 });
    s = repondre(s, 1); // « Partiellement » au tour 1, « Pas du tout » au tour 2
    expect(p(s)).toMatchObject({ tour: 2, reussies: 1, aRevoir: 1 });
    s = refaire(s);
    expect(s).toMatchObject({ file: ['c3'], tour: 3 });
    s = repondre(s, 3);
    expect(s).toMatchObject({ file: [], revoir: [], tour: 3, faits: 5, niv: [1, 1, 2, 1], fin: 1000, ms: 8000 });
    expect(nbTours(s)).toBe(3);
  });
  it('tout réussi au tour 1 : la séance est finie, un seul tour', () => {
    const s = ([3, 4, 3, 4, 3] as const).reduce((x, n) => repondre(x, n), seance());
    expect([s.fin, nbTours(s), s.niv]).toEqual([1000, 1, [0, 0, 3, 2]]);
  });
  it('« Terminer » : un tour commencé compte, un tour où je n\'ai rien répondu non', () => {
    const t2 = refaire(([1, 1, 3, 3, 3] as const).reduce((x, n) => repondre(x, n), seance()));
    expect(nbTours(terminee(t2, [], 5))).toBe(1);
    expect(nbTours(terminee(repondre(t2, 3), [], 5))).toBe(2);
  });
  it('carte ratée puis supprimée ou refaite entre deux tours : elle ne revient pas, et ne compte pas comme réussie', () => {
    const s = ([1, 2, 3, 3, 3] as const).reduce((x, n) => repondre(x, n), seance());
    const l = cinq.filter((c) => c.id !== 'c1');
    const x = lu(s, l);
    expect(place(s, x.reste, x.revoir)).toMatchObject({ reussies: 3, aRevoir: 1 });
    expect(tourSuivant(s, x.revoir, { maintenant: 1, ms: 0 }).file).toEqual(['c2']);
  });
  it('dernière carte réussie alors que la seule ratée a été supprimée : la séance est finie', () => {
    const l = cinq.filter((c) => c.id !== 'c1');
    const s = seance({ file: ['c5'], revoir: ['c1'], faits: 4, vus: 4 });
    expect(apresReponse(s, lu(s, l), 4, { maintenant: 7, jour: J, ms: 0 })).toMatchObject({ fin: 7, revoir: [] });
  });
  it('commencer un tour ne touche ni au jour ni à l\'heure de la dernière réponse : reprise un autre jour, elle compte pour ce jour-là', () => {
    const s = seance({ file: [], revoir: ['c1'], faits: 5, vus: 5, dernier: Date.parse('2027-01-12T18:00:00Z') });
    const t2 = tourSuivant(s, ['c1'], { maintenant: Date.parse('2027-01-13T18:00:00Z'), ms: 0 });
    expect(jourDeSeance(t2, Date.parse('2027-01-13T18:00:05Z'))).toBe(J + 1);
  });
  it('carte supprimée, refaite ou cachée par le niveau de détail : elle sort, le total baisse', () => {
    const l = cinq.map((c) => (c.id === 'c1' ? { ...c, etat: 'archivee' as const } : c.id === 'c3' ? { ...c, detail: 3 as const } : c)).filter((c) => c.id !== 'c4');
    const s = seance({ faits: 2, vus: 2, file: ['c1', 'c2', 'c3', 'c4', 'c5'] });
    const r = restantes(s, etat(l), parId(l));
    expect(r).toEqual(['c2', 'c5']);
    expect(place(s, r, [])).toMatchObject({ total: 4, numero: 3 });
  });
  it('paquet d\'une matière : une carte revue ailleurs le même jour en sort au tour 1 ; aux tours suivants, toutes ont été vues aujourd\'hui et restent', () => {
    const s = seance({ g: 'matiere', c: null, file: ['c1', 'c3'], revoir: ['c2'] });
    const e = etat(cinq, { c1: [[J, 3, 4]], c2: [[J, 1, 1]], c3: [[J - 3, 3, 4]] });
    expect([restantes(s, e, parId(cinq)), aRefaire(s, e, parId(cinq))]).toEqual([['c3'], ['c2']]);
    expect(restantes({ ...s, tour: 2, file: ['c1', 'c2'] }, e, parId(cinq))).toEqual(['c1', 'c2']);
    expect(restantes({ ...s, g: 'chapitre', c: 1 }, e, parId(cinq))).toEqual(['c1', 'c3']);
  });
});

// Version publiée le 23/12/2026 (809c3c9) : pas de tour, et une carte notée 1 restait dans la file, 3 cartes plus loin.
describe('séance commencée avec la version d\'avant les tours', () => {
  const ancienne = (plus: Partial<Seance>): Seance => { const { tour: _t, vus: _v, ...s } = seance({ debut: Date.parse('2027-01-12T17:00:00Z'), ...plus }); return s as Seance; };
  it('les réponses restent comptées ; ratées et « Partiellement » attendent la fin du tour 1', () => {
    const s = ancienne({ file: ['c4', 'c1', 'c5'], revoir: ['c1'], faits: 3, niv: [1, 1, 1, 0] });
    const e = etat(cinq, { c1: [[J, 1, 1]], c2: [[J, 2, 2]], c3: [[J, 3, 4]] });
    const m = moderne(s, e);
    expect(m).toEqual({ ...s, file: ['c4', 'c5'], revoir: ['c1', 'c2'], tour: 1, vus: 3 });
    expect(moderne(m, e)).toBe(m);
    expect(place(m, m.file, m.revoir)).toEqual({ tour: 1, faits: 3, total: 5, numero: 4, reussies: 1, aRevoir: 2 });
  });
  it('il ne restait que des ratées : elle s\'ouvre sur la fin du tour 1', () => {
    expect(moderne(ancienne({ file: ['c1'], revoir: ['c1'], faits: 5, niv: [1, 0, 4, 0] }), etat(cinq, { c1: [[J, 1, 1]] }))).toMatchObject({ file: [], revoir: ['c1'], tour: 1, vus: 5 });
  });
  it('« Partiellement » d\'un autre jour, d\'une autre partie ou jamais donné dans cette séance : pas repris', () => {
    const l = [...cinq, carteDe('d1', { partie: 2 })];
    const e = etat(l, { c1: [[J - 1, 2, 2]], c2: [[J, 2, 2]], d1: [[J, 2, 2]] });
    expect(moderne(ancienne({ p: 1, file: ['c3'], faits: 2, niv: [0, 1, 1, 0] }), e).revoir).toEqual(['c2']);
    expect(moderne(ancienne({ file: ['c3'], faits: 2, niv: [0, 0, 2, 0] }), e).revoir).toEqual([]);
  });
  it('déjà terminée : son bilan ne change pas, le nombre de tours reste inconnu', () => {
    const s = moderne(ancienne({ file: [], faits: 5, niv: [1, 0, 3, 1], fin: 9 }), etat(cinq));
    expect(s).toMatchObject({ fin: 9, faits: 5, niv: [1, 0, 3, 1], file: [], revoir: [] });
    expect(nbTours(s)).toBe(0);
  });
});

describe('jour d\'une séance', () => {
  const ms = (iso: string): number => Date.parse(iso);
  it('commencée à 3 h et finie à 5 h : elle compte en entier pour la veille', () => {
    let s = seance({ jour: J - 1, dernier: ms('2027-01-12T02:00:00Z') });
    for (const h of ['02:50', '03:10', '04:00', '05:30']) { expect(jourDeSeance(s, ms(`2027-01-12T${h}:00Z`)), h).toBe(J - 1); s = { ...s, dernier: ms(`2027-01-12T${h}:00Z`) }; }
  });
  it('reprise après une vraie pause : le jour où je réponds ; jamais un jour d\'avant', () => {
    const s = seance({ jour: J - 1, dernier: ms('2027-01-11T20:00:00Z') });
    expect(jourDeSeance(s, ms('2027-01-12T08:00:00Z'))).toBe(J);
    expect(jourDeSeance(s, ms('2027-01-11T23:00:00Z'))).toBe(J - 1); // même soir
    expect(jourDeSeance({ ...s, jour: J }, ms('2027-01-05T08:00:00Z'))).toBe(J); // horloge de l'iPad reculée
  });
});

describe('paquet du jour d\'une matière', () => {
  const l = [carteDe('c1'), carteDe('c2', { etoiles: 3 }), carteDe('c3'), carteDe('c4', { chapitre: 2 }), carteDe('c5', { chapitre: 3 }), carteDe('c6', { chapitre: 3 })];
  it('décision 1 : une carte jamais vue y entre seulement si son chapitre est commencé ; les autres sont comptées à part', () => {
    const e = etat(l, { c1: [[J - 1, 1, 1]] });
    const p = paquetMatiere(e, 'bca', J);
    expect([ids(p.dues), ids(p.nouvelles), p.aPart]).toEqual([['c1'], ['c2', 'c3'], 3]);
    expect(paquetMatiere(etat(l), 'bca', J)).toMatchObject({ dues: [], nouvelles: [], aPart: 6 });
  });
  it('chapitre commencé puis refait de zéro : il reste commencé (sa séance l\'a gardé)', () => {
    const e = etat(l, {}, { seances: [seance({ c: 3, faits: 4, fin: 5, file: [] })] });
    expect([...partiesCommencees(e)]).toEqual(['bca:3:1']);
    expect(ids(paquetMatiere(e, 'bca', J).nouvelles)).toEqual(['c5', 'c6']);
    expect(partiesCommencees(etat(l, {}, { seances: [seance({ c: 3, faits: 0 })] })).size).toBe(0); // séance ouverte sans répondre
  });
  // Décision du 23/12/2026 : « commencé » se compte par partie.
  describe('par partie', () => {
    const p2 = [carteDe('c1'), carteDe('c2'), carteDe('c3', { partie: 2 }), carteDe('c4', { partie: 2 }), carteDe('c5', { partie: 3 })];
    const paquet = (e: Etat) => { const p = paquetMatiere(e, 'bca', J); return [ids(p.dues), ids(p.nouvelles), p.aPart]; };
    it('les cartes neuves de la partie 2 n\'y entrent que si la partie 2 est commencée', () => {
      expect(paquet(etat(p2, { c1: [[J - 1, 1, 1]] }))).toEqual([['c1'], ['c2'], 3]);
      expect(paquet(etat(p2, { c3: [[J - 1, 1, 1]] }))).toEqual([['c3'], ['c4'], 3]);
      expect(paquet(etat(p2, { c1: [[J, 4, 7]], c3: [[J, 4, 7]] }))).toEqual([[], ['c2', 'c4'], 1]);
    });
    it('séance sur tout le chapitre arrêtée avant la partie 2 : la partie 2 n\'est pas commencée', () => {
      const s = [seance({ faits: 1, fin: 5, file: [] })];
      expect(paquet(etat(p2, { c1: [[J, 4, 7]] }, { seances: s }))).toEqual([[], ['c2'], 3]);
      expect(paquet(etat(p2, { c1: [[J, 4, 7]] }, { seances: [seance({ faits: 1, file: ['c2', 'c3', 'c4', 'c5'] })] }))).toEqual([[], ['c2'], 3]); // encore ouverte
    });
    it('partie refaite de zéro : sa propre séance, ou la ligne vide laissée par « Refaire », la garde commencée ; les autres ne le deviennent pas', () => {
      expect(paquet(etat(p2, {}, { seances: [seance({ p: 2, faits: 2, fin: 5, file: [] })] }))).toEqual([[], ['c3', 'c4'], 3]);
      expect(paquet(etat(p2, { c1: [], c2: [] }, { seances: [seance({ faits: 2, fin: 5, file: [] })] }))).toEqual([[], ['c1', 'c2'], 3]);
    });
    it('partie 2 ajoutée plus tard à un chapitre déjà commencé : à part tant que je ne l\'ai pas ouverte', () => {
      expect(paquet(etat(p2.slice(0, 2), { c1: [[J, 3, 4]] }, { seances: [seance({ faits: 2, fin: 5, file: [] })] }))).toEqual([[], ['c2'], 0]);
      expect(paquet(etat(p2, { c1: [[J, 3, 4]], c2: [[J, 3, 4]] }, { seances: [seance({ faits: 2, fin: 5, file: [] })] }))).toEqual([[], [], 3]);
    });
    it('ligne vide : une carte jamais vue comme les autres (ordre, retour, J éclair)', () => {
      const e = etat([carteDe('c1', { signe: 'douteuse' }), carteDe('c2')], { c1: [], c2: [[J, 1, 1]] });
      expect(ids(duChapitre(e, 'bca', 1))).toEqual(['c1', 'c2']);
      expect(paquetMatiere(e, 'bca', J + 1)).toMatchObject({ dues: [{ id: 'c2' }], nouvelles: [{ id: 'c1' }], aPart: 0 });
      expect(ids(contenuEclair(e, 'bca', J))).toEqual(['c2']);
    });
  });
  it('cartes dues : les plus en retard d\'abord, étoiles d\'abord à égalité ; celles qui reviennent plus tard n\'y sont pas', () => {
    const e = etat(l, { c1: [[J - 2, 2, 2]], c2: [[J - 2, 2, 2]], c3: [[J - 9, 4, 7]], c4: [[J - 1, 4, 7]], c5: [[J, 1, 1]] });
    expect(ids(paquetMatiere(e, 'bca', J).dues)).toEqual(['c3', 'c2', 'c1']);
    expect(ids(paquetMatiere(e, 'bca', J + 1).dues)).toEqual(['c3', 'c2', 'c1', 'c5']);
  });
  it('pendant les vacances : les cartes que j\'y ai révisées suivent la répétition normale, les jamais vues attendent la rentrée', () => {
    const e = etat(l, { c1: [[j('2026-12-24'), 1, 1]], c2: [[j('2026-12-15'), 1, 1]], c3: [[j('2026-12-15'), 3, 4]] }, { vacances: plages(VACANCES_PAR_DEFAUT) });
    expect(paquetMatiere(e, 'bca', j('2026-12-25'))).toMatchObject({ nouvelles: [], aPart: 3 });
    expect(ids(paquetMatiere(e, 'bca', j('2026-12-25')).dues)).toEqual(['c2', 'c1']); // c3 : sa date est décalée après les vacances
    expect(ids(paquetMatiere(e, 'bca', j('2027-01-04')).dues)).toEqual(['c2', 'c1']);
    expect(ids(paquetMatiere(e, 'bca', j('2027-01-06')).dues)).toEqual(['c2', 'c1', 'c3']);
    expect(paquetMatiere(etat(l, { c1: [[j('2026-12-24'), 1, 1]] }, { vacances: plages(VACANCES_PAR_DEFAUT) }), 'bca', j('2027-01-04'))).toMatchObject({ aPart: 3 });
  });
});

describe('J éclair (section 9.7)', () => {
  const b = (id: string, plus: Partial<Carte> = {}) => carteDe(id, { matiere: 'biostat', ...plus });
  const fini = (m: Seance['m'], jour: number, plus: Partial<Seance> = {}): Seance => seance({ id: `e${jour}${m}`, g: 'eclair', m, c: null, jour, debut: jour, fin: jour + 1, faits: 3, file: [], ...plus });
  const cartes = [carteDe('c1'), carteDe('c2', { etoiles: 2 }), carteDe('c3'), carteDe('c4'), b('b1'), b('b2')];
  const faibles: Record<string, Entree[]> = { c1: [[J - 1, 2, 2]], c2: [[J - 1, 1, 1]], c3: [[J - 1, 3, 4]], b1: [[J - 2, 1, 1]] };
  it('cartes notées 1 ou 2 depuis le dernier J éclair de la matière, étoilées d\'abord ; 14 jours au plus', () => {
    expect(ids(contenuEclair(etat(cartes, faibles), 'bca', J))).toEqual(['c2', 'c1']);
    expect(ids(contenuEclair(etat(cartes, { ...faibles, c4: [[J - 15, 1, 1]] }), 'bca', J))).toEqual(['c2', 'c1']);
    expect(ids(contenuEclair(etat(cartes, { ...faibles, c4: [[J - 14, 1, 1]] }), 'bca', J))).toEqual(['c2', 'c1', 'c4']);
    expect(ids(contenuEclair(etat(cartes, { ...faibles, c4: [[J - 8, 1, 1]] }, { seances: [fini('bca', J - 7)] }), 'bca', J))).toEqual(['c2', 'c1']); // revue avant ce J éclair
  });
  it('les cartes pas vues la dernière fois passent en tête, sauf si je les ai mieux réussies depuis', () => {
    const e = etat(cartes, { ...faibles, c4: [[J - 20, 1, 1]] }, { seances: [fini('bca', J - 16, { file: ['c4', 'c3', 'disparue'] })] });
    expect(ids(contenuEclair(e, 'bca', J))).toEqual(['c4', 'c2', 'c1']);
  });
  it('rotation : la matière qui suit la dernière terminée, dans l\'ordre des matières ; une matière vide est sautée', () => {
    expect(eclairDuJour(etat(cartes, faibles), J)).toMatchObject({ etat: 'pret', m: 'biostat' }); // biomarqueurs : rien
    expect(eclairDuJour(etat(cartes, faibles, { seances: [fini('biostat', J - 1)] }), J)).toMatchObject({ etat: 'pret', m: 'bca' });
    const deux = [fini('biostat', J - 2), fini('bca', J - 1)];
    expect(eclairDuJour(etat(cartes, faibles, { seances: deux }), J)).toMatchObject({ etat: 'pret', m: 'biostat' }); // b1, notée 1 pendant ce J éclair, y revient
    expect(eclairDuJour(etat(cartes, { ...faibles, b1: [[J - 3, 1, 1]] }, { seances: deux }), J)).toMatchObject({ etat: 'pret', m: 'bca' }); // biostat : rien depuis son dernier, on fait le tour
    expect(eclairDuJour(etat(cartes, {}), J)).toEqual({ etat: 'vide' });
  });
  it('décision 5 : un soir manqué, ou commencé sans être terminé, garde le tour de la matière', () => {
    const s = [fini('biomarqueurs', J - 3)];
    for (const jour of [J - 1, J, J + 3]) expect(eclairDuJour(etat(cartes, faibles, { seances: s }), jour)).toMatchObject({ m: 'biostat' });
    expect(eclairDuJour(etat(cartes, faibles, { seances: [...s, fini('biostat', J - 1, { ab: true })] }), J)).toMatchObject({ m: 'biostat' });
  });
  it('un seul par jour ; aucun pendant les vacances', () => {
    expect(eclairDuJour(etat(cartes, faibles, { seances: [fini('biostat', J)] }), J)).toEqual({ etat: 'fait', m: 'biostat' });
    expect(eclairDuJour(etat(cartes, faibles, { vacances: [[J - 1, J]] }), J)).toEqual({ etat: 'vacances' });
    expect(eclairDuJour(etat(cartes, faibles, { vacances: [[J - 1, J]] }), J + 1)).toMatchObject({ etat: 'pret' });
  });
  it('20 minutes : la séance s\'arrête à la fin de la carte en cours et garde les cartes pas vues', () => {
    const s = seance({ g: 'eclair', c: null, ms: ECLAIR_MS - 5000, file: ['c1', 'c2', 'c4'], revoir: ['c3'], faits: 7, vus: 7 });
    const lu = { reste: s.file, revoir: s.revoir };
    expect(apresReponse(s, lu, 3, { maintenant: 9, jour: J, ms: ECLAIR_MS - 1 }).fin).toBeNull();
    expect(apresReponse(s, lu, 1, { maintenant: 9, jour: J, ms: ECLAIR_MS + 1 })).toMatchObject({ fin: 9, file: ['c2', 'c4'], revoir: [], faits: 8 }); // c1 et c3 : déjà vues
    expect(apresReponse(seance({ ms: ECLAIR_MS }), { reste: ['c1', 'c2'], revoir: [] }, 3, { maintenant: 9, jour: J, ms: ECLAIR_MS * 2 }).fin).toBeNull(); // seulement le J éclair
    // Au milieu du tour 2 : il s'arrête aussi, et ces cartes ne sont pas des « non vues ». Le temps passé sur l'écran de fin de tour compte.
    const t2 = seance({ g: 'eclair', c: null, tour: 2, file: ['c1', 'c2'], faits: 7, vus: 1 });
    expect(apresReponse(t2, { reste: t2.file, revoir: [] }, 1, { maintenant: 9, jour: J, ms: ECLAIR_MS })).toMatchObject({ fin: 9, file: [], revoir: [], tour: 2 });
    expect(tourSuivant({ ...t2, file: [], revoir: ['c1'] }, ['c1'], { maintenant: 9, ms: ECLAIR_MS })).toMatchObject({ fin: 9, file: [], revoir: [], ms: ECLAIR_MS });
    expect(tourSuivant({ ...t2, g: 'chapitre', c: 1, file: [], revoir: ['c1'] }, ['c1'], { maintenant: 9, ms: ECLAIR_MS })).toMatchObject({ fin: null, tour: 3 });
    expect(terminee(seance(), ['c1'], 5)).toMatchObject({ file: [], fin: 5 });
  });
});

describe('J éclair, veille de colle (sections 9.7 et 10.6)', () => {
  const bio = (id: string, chapitre: number, plus: Partial<Carte> = {}) => carteDe(id, { matiere: 'biophysique', chapitre, ...plus });
  const l = [carteDe('c1'), carteDe('b1', { matiere: 'biostat' }), bio('p1', 1), bio('p2', 1, { etoiles: 2 }), bio('p3', 2), bio('p4', 3)];
  const suivis: Record<string, Entree[]> = { c1: [[J - 1, 1, 1]], b1: [[J - 1, 1, 1]], p1: [[J - 30, 4, 7]], p2: [[J - 30, 2, 2]], p3: [[J - 3, 1, 1]] };
  const colles = (chapitres: number[] | null) => (jour: number) => (jour === J + 1 ? [{ m: 'biophysique' as const, chapitres }] : []);
  const fini = (m: Seance['m'], jour: number, plus: Partial<Seance> = {}): Seance => seance({ id: `e${jour}${m}`, g: 'eclair', m, c: null, jour, debut: jour, fin: jour + 1, faits: 3, file: [], ...plus });
  it('tous les chapitres déjà vus : anciennes cartes comprises, les ratées d\'abord, jamais celles d\'un chapitre pas vu', () => {
    const x = eclairDuJour(etat(l, suivis, { colles: colles(null) }), J);
    expect(x).toMatchObject({ etat: 'pret', m: 'biophysique', veille: ['biophysique'] });
    expect(ids((x as { cartes: Carte[] }).cartes)).toEqual(['p2', 'p3', 'p1']);
  });
  it('mes chapitres seulement', () => { expect(ids((eclairDuJour(etat(l, suivis, { colles: colles([2]) }), J) as { cartes: Carte[] }).cartes)).toEqual(['p3']); });
  it('cours dont le J0 est fait : ses cartes jamais vues viennent en dernier', () => {
    const e = etat(l, suivis, { colles: colles(null), ligneDe: (c) => (c.id === 'p4' ? 'L' : null), lignesCommencees: new Set(['L']) } as Partial<Etat>);
    expect(ids((eclairDuJour(e, J) as { cartes: Carte[] }).cartes)).toEqual(['p2', 'p3', 'p1', 'p4']);
  });
  it('la rotation ne bouge pas : la matière sautée revient le lendemain', () => {
    const avant = [fini('bca', J - 1)], faite = fini('biophysique', J, { vc: true });
    expect(eclairDuJour(etat(l, suivis, { seances: avant }), J)).toMatchObject({ m: 'biostat' });
    expect(eclairDuJour(etat(l, suivis, { seances: [...avant, faite], colles: colles(null) }), J)).toEqual({ etat: 'fait', m: 'biophysique' });
    expect(eclairDuJour(etat(l, suivis, { seances: [...avant, faite], colles: colles(null) }), J + 1)).toMatchObject({ etat: 'pret', m: 'biostat' });
  });
  it('déjà fait avant d\'ajouter la colle : pas de deuxième ; colle sans carte vue ou vacances : comme d\'habitude', () => {
    expect(eclairDuJour(etat(l, suivis, { seances: [fini('bca', J)], colles: colles(null) }), J)).toEqual({ etat: 'fait', m: 'bca' });
    expect(eclairDuJour(etat(l, suivis, { colles: colles([3]) }), J)).toMatchObject({ m: 'biostat' });
    expect(eclairDuJour(etat(l, suivis, { colles: colles(null), vacances: [[J - 1, J + 1]] }), J)).toEqual({ etat: 'vacances' });
  });
});
