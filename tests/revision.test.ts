// Étape 10 : calculs des dates de la répétition espacée (sections 9.4 et 10.5 bis, décisions du 23/12/2026).
import { describe, expect, it } from 'vitest';
import {
  ajouterJours, intervalle, intervallesParDefaut, isoDe, jourDe, jourRevision, joursAvantRetour, joursEcoules, lireIntervalles, lireVacances, noter, plages, retour, texteRetour, vacancesLe, VACANCES_PAR_DEFAUT,
  type Entree, type Maitrise, type Regles,
} from '../src/domain/revision';

const j = (iso: string): number => jourDe(iso)!;
const r: Regles = { intervalles: intervallesParDefaut(), vacances: [] };
const noel: Regles = { ...r, vacances: plages(VACANCES_PAR_DEFAUT) };
// Réponses [date, niveau] l'une après l'autre.
const suite = (l: [string, Maitrise][], regles = r): Entree[] => l.reduce<Entree[]>((h, [d, n]) => noter(h, j(d), n, regles), []);
const revient = (l: [string, Maitrise][], regles = r): string => isoDe(retour(suite(l, regles), regles.vacances)!);

describe('le jour change à 4 h du matin, heure de Paris', () => {
  it.each([
    ['2027-01-12T02:59:00Z', '2027-01-11'], // 3 h 59 à Paris (hiver)
    ['2027-01-12T03:00:00Z', '2027-01-12'], // 4 h
    ['2027-01-11T23:30:00Z', '2027-01-11'], // 0 h 30
    ['2027-06-12T01:59:00Z', '2027-06-11'], // 3 h 59 (été)
    ['2027-06-12T02:00:00Z', '2027-06-12'],
    // Nuit du 28 mars 2027 : 2 h devient 3 h. Retirer 4 h de 24 h donnerait encore le 27 à 4 h pile.
    ['2027-03-28T00:30:00Z', '2027-03-27'], // 1 h 30
    ['2027-03-28T01:30:00Z', '2027-03-27'], // 3 h 30
    ['2027-03-28T02:00:00Z', '2027-03-28'], // 4 h
    // Nuit du 25 octobre 2026 : 3 h redevient 2 h.
    ['2026-10-25T02:30:00Z', '2026-10-24'], // 3 h 30, après le recul
    ['2026-10-25T03:00:00Z', '2026-10-25'],
    ['2027-01-01T02:00:00Z', '2026-12-31'],
  ])('%s → %s', (ms, jour) => expect(isoDe(jourRevision(Date.parse(ms)))).toBe(jour));

  it('dates en jours du calendrier : le changement d\'heure du 28 mars ne décale rien', () => {
    const [samedi, dimanche] = [jourRevision(Date.parse('2027-03-27T20:00:00Z')), jourRevision(Date.parse('2027-03-28T18:00:00Z'))]; // 22 h d'écart
    expect(dimanche - samedi).toBe(1);
    expect(isoDe(retour(noter([], samedi, 1, r), [])!)).toBe('2027-03-28');
    expect(isoDe(retour(noter([], samedi, 4, r), [])!)).toBe('2027-04-03');
  });
  it('date tapée : refusée si elle n\'existe pas', () => {
    expect([jourDe('2027-02-29'), jourDe('2027-13-01'), jourDe(''), jourDe('12/01/2027')]).toEqual([null, null, null, null]);
    expect(isoDe(jourDe('2028-02-29')!)).toBe('2028-02-29');
  });
});

describe('intervalles (section 9.4)', () => {
  it('critère de l\'étape : carte neuve notée 1 → demain, 2 → 2 jours, 3 → 4 jours, 4 → 7 jours', () => {
    expect(([1, 2, 3, 4] as Maitrise[]).map((n) => revient([['2027-01-12', n]]))).toEqual(['2027-01-13', '2027-01-14', '2027-01-16', '2027-01-19']);
    expect(([1, 2, 3, 4] as Maitrise[]).map((n) => texteRetour(joursAvantRetour([], j('2027-01-12'), n, r)))).toEqual(['demain', '2 j', '4 j', '7 j']);
  });
  it('à l\'heure : × 2 au niveau 3, × 2,5 au niveau 4, arrondi au plus proche, 30 jours au plus', () => {
    expect([intervalle(4, 7, r.intervalles), intervalle(3, 7, r.intervalles), intervalle(3, 1, r.intervalles), intervalle(4, 18, r.intervalles), intervalle(3, 18, r.intervalles)]).toEqual([18, 14, 4, 30, 30]);
    expect(suite([['2027-01-01', 4], ['2027-01-08', 4], ['2027-01-26', 4]]).map((e) => e[2])).toEqual([7, 18, 30]);
  });
  it('un niveau 1 ou 2 fait repartir de 1 ou 2 jours, puis l\'intervalle regrandit depuis là', () => {
    expect(suite([['2027-01-01', 4], ['2027-01-08', 1], ['2027-01-09', 3], ['2027-01-13', 3]]).map((e) => e[2])).toEqual([7, 1, 4, 8]);
  });
  it('révisée en retard : c\'est l\'intervalle prévu qui compte, pas le retard', () => {
    expect(suite([['2027-01-01', 4], ['2027-01-20', 4]]).at(-1)![2]).toBe(18);
  });
  it('révisée avant sa date : les jours vraiment écoulés ; trois jours de suite « Tout à fait maîtrisé » restent à 7 jours', () => {
    const h = suite([['2027-01-12', 4], ['2027-01-13', 4], ['2027-01-14', 4]]);
    expect(h.map((e) => e[2])).toEqual([7, 7, 7]);
    expect(isoDe(retour(h, [])!)).toBe('2027-01-21');
    expect(suite([['2027-01-01', 4], ['2027-01-05', 4]]).at(-1)![2]).toBe(10); // 4 jours × 2,5
  });
});

describe('plusieurs fois le même jour : la moins bonne note compte', () => {
  it('dans les deux sens, une seule entrée par jour', () => {
    expect(suite([['2027-01-12', 1], ['2027-01-12', 4]])).toEqual([[j('2027-01-12'), 1, 1]]);
    expect(suite([['2027-01-12', 4], ['2027-01-12', 2]])).toEqual([[j('2027-01-12'), 2, 2]]);
    expect(suite([['2027-01-12', 3], ['2027-01-12', 3]])).toEqual([[j('2027-01-12'), 3, 4]]);
  });
  it('l\'intervalle se recalcule depuis le jour d\'avant, jamais depuis la première note du jour', () => {
    expect(suite([['2027-01-01', 4], ['2027-01-08', 4], ['2027-01-08', 3]]).at(-1)).toEqual([j('2027-01-08'), 3, 14]);
  });
  it('les boutons l\'annoncent : déjà notée 1 aujourd\'hui, tout revient demain', () => {
    const h = suite([['2027-01-12', 1]]);
    expect(([1, 2, 3, 4] as Maitrise[]).map((n) => texteRetour(joursAvantRetour(h, j('2027-01-12'), n, r)))).toEqual(['demain', 'demain', 'demain', 'demain']);
  });
  it('une réponse datée d\'avant la dernière (horloge reculée) ne crée jamais une entrée dans le désordre', () => {
    const h = suite([['2027-01-12', 3], ['2027-01-10', 2]]);
    expect(h).toEqual([[j('2027-01-12'), 2, 2]]);
  });
});

describe('réglages des intervalles', () => {
  it('changés, ils valent pour les réponses suivantes seulement', () => {
    const h = suite([['2027-01-12', 4]]);
    const apres: Regles = { ...r, intervalles: { ...intervallesParDefaut(), jours: { 1: 1, 2: 3, 3: 5, 4: 10 } } };
    expect(isoDe(retour(h, apres.vacances)!)).toBe('2027-01-19'); // réponse déjà donnée : 7 jours
    expect(noter(h, j('2027-01-19'), 2, apres).at(-1)![2]).toBe(3);
    expect(noter([], j('2027-01-19'), 4, apres).at(-1)![2]).toBe(10);
  });
  it('valeur absurde ou abîmée : la valeur par défaut, une par une', () => {
    expect(lireIntervalles(undefined)).toEqual(intervallesParDefaut());
    expect(lireIntervalles({ jours: { 1: 0, 2: 3, 3: 1.5, 4: 'x' }, fois: { 3: 0.5, 4: 3 }, plafond: 9999 })).toEqual({ jours: { 1: 1, 2: 3, 3: 4, 4: 7 }, fois: { 3: 2, 4: 3 }, plafond: 30 });
  });
  it('plafond plus petit qu\'un intervalle : le plafond l\'emporte', () => {
    expect(intervalle(4, 0, { ...intervallesParDefaut(), plafond: 5 })).toBe(5);
  });
});

describe('vacances (section 10.5 bis)', () => {
  it('par défaut Noël ; une liste vidée par moi reste vide ; une période abîmée est ignorée', () => {
    expect(lireVacances(undefined)).toEqual([{ debut: '2026-12-17', fin: '2027-01-03' }]);
    expect(lireVacances([])).toEqual([]);
    expect(lireVacances([{ debut: '2027-02-10', fin: '2027-02-01' }, { debut: 'x', fin: 'y' }, null, { debut: '2027-02-01', fin: '2027-02-07' }])).toEqual([{ debut: '2027-02-01', fin: '2027-02-07' }]);
  });
  it('carte révisée avant : les jours de vacances ne comptent pas, et l\'ordre des retours est gardé', () => {
    expect(revient([['2026-12-16', 1]], noel)).toBe('2027-01-04'); // la veille des vacances : premier jour de la rentrée
    expect(revient([['2026-12-16', 2]], noel)).toBe('2027-01-05');
    expect(revient([['2026-12-14', 4]], noel)).toBe('2027-01-08'); // 2 jours comptés avant, 5 après
    expect(revient([['2026-12-10', 3]], noel)).toBe('2026-12-14'); // revient avant : rien ne change
  });
  it('carte révisée pendant : répétition normale, pendant et après', () => {
    expect(revient([['2026-12-24', 1]], noel)).toBe('2026-12-25');
    expect(revient([['2026-12-31', 4]], noel)).toBe('2027-01-07');
    expect(revient([['2027-01-03', 1]], noel)).toBe('2027-01-04');
  });
  it('révisée pendant des vacances, les vacances SUIVANTES ne comptent pas', () => {
    const deux: Regles = { ...r, vacances: plages([...VACANCES_PAR_DEFAUT, { debut: '2027-01-05', fin: '2027-01-10' }]) };
    expect(revient([['2027-01-03', 2]], deux)).toBe('2027-01-11');
  });
  it('le temps écoulé suit le même compte : révisée avant les vacances, reprise pendant, les jours de vacances ne comptent pas', () => {
    expect(joursEcoules(j('2026-12-10'), j('2026-12-28'), noel.vacances)).toBe(6);
    expect(suite([['2026-12-10', 4], ['2026-12-28', 4]], noel).at(-1)![2]).toBe(15); // 6 × 2,5
    expect(suite([['2026-12-10', 4], ['2027-01-04', 4]], noel).at(-1)![2]).toBe(18); // à l'heure
  });
  it('périodes qui se touchent ou se recouvrent : une seule', () => {
    expect(plages([{ debut: '2027-02-08', fin: '2027-02-10' }, { debut: '2027-02-01', fin: '2027-02-07' }, { debut: '2027-02-05', fin: '2027-02-06' }])).toEqual([[j('2027-02-01'), j('2027-02-10')]]);
    expect(vacancesLe(j('2027-01-03'), noel.vacances)).not.toBeNull();
    expect(vacancesLe(j('2027-01-04'), noel.vacances)).toBeNull();
  });
  it('sur toutes les dates : à l\'échéance, le temps écoulé vaut exactement l\'intervalle, et jamais un jour de vacances d\'une autre période', () => {
    const v = plages([...VACANCES_PAR_DEFAUT, { debut: '2027-02-15', fin: '2027-02-21' }]);
    for (let d = j('2026-12-01'); d <= j('2027-03-31'); d++) for (const n of [1, 2, 4, 7, 18, 30]) {
      const e = ajouterJours(d, n, v);
      expect(joursEcoules(d, e, v)).toBe(n);
      expect(joursEcoules(d, e - 1, v)).toBe(n - 1);
      if (vacancesLe(e, v)) expect(vacancesLe(e, v)).toBe(vacancesLe(d, v));
    }
  });
});
