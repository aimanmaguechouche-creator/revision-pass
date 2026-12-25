// Étape 13, livraison 2 : ce que veut dire un événement de Google Agenda. Titres, dates et horaires inventés.
import { describe, expect, it } from 'vitest';
import { ancienJ, ETIQUETTE, lireAgendas, lireEvenement, lireReglagesAgenda, marqueAgenda, parJour, PRINCIPAL, type Evenement, type EvenementBrut } from '../src/domain/agenda';
import { classerErreur, refusDe } from '../src/domain/google';
import { DERNIER_TOUR } from '../src/domain/methodeJ';
import { occupation, texteHeure } from '../src/domain/plages';
import { isoDe, jourDe } from '../src/domain/revision';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-01-11');
const brut = (x: Partial<EvenementBrut> = {}): EvenementBrut => ({ id: 'e1', status: 'confirmed', summary: 'Rendez-vous fictif', start: { dateTime: '2027-01-12T14:00:00+01:00' }, end: { dateTime: '2027-01-12T16:00:00+01:00' }, ...x });
const lire = (x: Partial<EvenementBrut> = {}): Evenement => lireEvenement(brut(x))!;
const ranger = (l: Evenement[], ignores: string[] = [], auj = LUNDI): string[] => [...parJour(l, new Set(ignores), auj)].sort(([a], [b]) => a - b).flatMap(([jour, p]) => p.map((x) => `${isoDe(jour).slice(5)} ${texteHeure(x.debut)}-${texteHeure(x.fin)} ${x.etat}`));
const etiquette = (type: string, version = 'stable'): Partial<EvenementBrut> => ({ extendedProperties: { private: { [ETIQUETTE.version]: version, [ETIQUETTE.type]: type, [ETIQUETTE.objet]: 'x' } } });

describe('chaque sorte d\'événement', () => {
  it.each([
    ['avec une heure, sans rien de plus : occupé', {}, 'bloque'],
    ['marqué occupé', { transparency: 'opaque' }, 'bloque'],
    ['provisoire', { status: 'tentative' }, 'bloque'],
    ['invitation sans réponse', { attendees: [{ self: true, responseStatus: 'needsAction' }] }, 'bloque'],
    ['refusé par quelqu\'un d\'autre', { attendees: [{ responseStatus: 'declined' }] }, 'bloque'],
    ['absence, concentration, venu d\'un e-mail', { eventType: 'outOfOffice' }, 'bloque'],
    ['marqué disponible', { transparency: 'transparent' }, 'disponible'],
    ['refusé par moi', { attendees: [{ self: true, responseStatus: 'declined' }] }, 'refuse'],
    ['lieu de travail avec une heure', { eventType: 'workingLocation' }, 'lieu'],
    ['sans durée', { end: { dateTime: '2027-01-12T14:00:00+01:00' } }, 'vide'],
  ] as [string, Partial<EvenementBrut>, string][])('%s', (_nom, x, etat) => expect(ranger([lire(x)])[0]!.split(' ').at(-1)).toBe(etat));

  it('toute la journée : ne bloque jamais, même marqué occupé ; anniversaire ; le dernier jour de Google n\'est pas compris', () => {
    const journee = { start: { date: '2027-01-12' }, end: { date: '2027-01-14' } };
    expect(ranger([lire({ ...journee, transparency: 'opaque' })])).toEqual(['01-12 4 h-4 h journee', '01-13 4 h-4 h journee']);
    expect(ranger([lire({ ...journee, end: { date: '2027-01-13' }, eventType: 'birthday' })])).toEqual(['01-12 4 h-4 h anniversaire']);
  });
  it('annulé : il n\'existe plus, même sans dates', () => expect([lireEvenement(brut({ status: 'cancelled' })), lireEvenement({ id: 'x', status: 'cancelled' })]).toEqual([null, null]));
  it('illisible : une erreur, jamais un trou en silence', () => {
    for (const x of [{ start: undefined }, { start: { dateTime: 'n\'importe quoi' } }, { end: {} }, { id: undefined }]) expect(() => lireEvenement(brut(x))).toThrow('Événement illisible.');
  });
});

describe('étiquette du site', () => {
  it.each(['stable', 'test'])('J, renfort, J éclair et bloc de révision ne bloquent jamais ; le reste bloque, même un type inconnu (%s)', (version) => {
    for (const t of ['j', 'renfort', 'eclair', 'bloc']) expect(lire(etiquette(t, version)).raison, t).toBe('site');
    for (const t of ['cours', 'mineure', 'tutorat', 'colle', 'type-inconnu']) expect(lire(etiquette(t, version)).raison, t).toBeUndefined();
    expect(lire({ extendedProperties: { private: { [ETIQUETTE.version]: version } } }).raison).toBeUndefined(); // sans type
  });
  it('une étiquette d\'une autre application ne compte pas', () => expect(lire({ extendedProperties: { private: { type: 'j' } } }).etiquette).toBeUndefined());
  it('un J du site, même appelé « J7 », n\'est jamais un « ancien J »', () => expect(ancienJ(lire({ summary: 'J7 Lois fictives', ...etiquette('j') }))).toBe(false));
});

describe('titres', () => {
  it('anciens J : un titre qui commence par un rang', () => {
    for (const t of ['J7 Lois fictives', 'j0 : cours', 'J 14', '[J3] Cours', '🔁 J30 – Cours', 'J+1 cours', 'J1/J3']) expect(ancienJ(lire({ summary: t })), t).toBe(true);
    for (const t of ['Lois fictives J7', 'Jeudi', 'J-3 avant le partiel', 'Judo', 'J2025', 'J7a', '', 'TD 7']) expect(ancienJ(lire({ summary: t })), t).toBe(false);
  });
  it('colle ou tutorat : 15 min de pause après, d\'après le titre ou l\'étiquette', () => {
    const fin = (x: Partial<EvenementBrut>): number => { const p = parJour([lire(x)], new Set(), LUNDI).get(LUNDI + 1)![0]!; return occupation(p).fin - p.fin; };
    for (const t of ['Colle fictive', 'KHÔLLE', 'Séance du Tutorat', 'tutorat']) expect(fin({ summary: t }), t).toBe(15);
    for (const t of ['Protocole', 'TD', 'Collecte']) expect(fin({ summary: t }), t).toBe(0);
    expect([fin(etiquette('colle')), fin(etiquette('tutorat')), fin(etiquette('cours'))]).toEqual([15, 15, 0]);
  });
});

describe('jour par jour', () => {
  it('la nuit, sur plusieurs jours, et fini à 4 h pile', () => {
    expect(ranger([lire({ start: { dateTime: '2027-01-12T23:00:00+01:00' }, end: { dateTime: '2027-01-13T01:30:00+01:00' } })])).toEqual(['01-12 23 h-1 h 30 bloque']);
    expect(ranger([lire({ start: { dateTime: '2027-01-12T22:00:00+01:00' }, end: { dateTime: '2027-01-14T12:00:00+01:00' } })])).toEqual(['01-12 22 h-4 h bloque', '01-13 4 h-4 h bloque', '01-14 4 h-12 h bloque']);
    expect(ranger([lire({ start: { dateTime: '2027-01-12T22:00:00+01:00' }, end: { dateTime: '2027-01-13T04:00:00+01:00' } })])).toEqual(['01-12 22 h-4 h bloque']);
  });
  it('semaine du 28 mars : 14 h à Paris reste 14 h, même donné dans un autre fuseau', () => {
    const l = [lire({ id: 'a', start: { dateTime: '2027-03-27T14:00:00+01:00' }, end: { dateTime: '2027-03-27T15:00:00+01:00' } }), lire({ id: 'b', start: { dateTime: '2027-03-28T14:00:00+02:00' }, end: { dateTime: '2027-03-28T15:00:00+02:00' } }),
      lire({ id: 'c', start: { dateTime: '2027-03-29T12:00:00Z' }, end: { dateTime: '2027-03-29T13:00:00Z' } }), lire({ id: 'n', start: { dateTime: '2027-03-28T01:30:00+01:00' }, end: { dateTime: '2027-03-28T03:30:00+02:00' } })];
    expect(ranger(l, [], J('2027-03-25'))).toEqual(['03-27 14 h-15 h bloque', '03-27 1 h 30-3 h 30 bloque', '03-28 14 h-15 h bloque', '03-29 14 h-15 h bloque']);
  });
  it('d\'aujourd\'hui au 18 avril, rien avant ni après', () => {
    const long = lire({ start: { date: '2020-01-01' }, end: { date: '2030-01-01' } });
    const jours = [...parJour([long], new Set(), LUNDI).keys()].sort((a, b) => a - b);
    expect([jours[0], jours.at(-1), jours.length]).toEqual([LUNDI, DERNIER_TOUR - 1, DERNIER_TOUR - LUNDI]);
  });
  it('« Ne pas compter » : une date, ou toute la série ; jamais un autre événement', () => {
    const l = ['12', '19'].map((d) => lire({ id: `s_${d}`, recurringEventId: 's', start: { dateTime: `2027-01-${d}T14:00:00+01:00` }, end: { dateTime: `2027-01-${d}T15:00:00+01:00` } }));
    expect(ranger(l, ['s_12'])).toEqual(['01-12 14 h-15 h ignore', '01-19 14 h-15 h bloque']);
    expect(ranger([...l, lire({ id: 'autre' })], ['s'])).toEqual(['01-12 14 h-15 h ignore', '01-12 14 h-16 h bloque', '01-19 14 h-15 h ignore']);
  });
  it('le même événement dans deux agendas : montré une fois, il bloque si l\'un des deux bloque', () => {
    for (const l of [[lire({ transparency: 'transparent' }), lire()], [lire(), lire({ transparency: 'transparent' })]]) expect(ranger(l)).toEqual(['01-12 14 h-16 h bloque']);
  });
  it('déplacé après « C\'est fini » : l\'ancien « C\'est fini » ne vaut plus', () => {
    const id = (e: Evenement): string => parJour([e], new Set(), LUNDI).get(LUNDI + 1)![0]!.id;
    expect(id(lire({ start: { dateTime: '2027-01-12T15:00:00+01:00' } }))).not.toBe(id(lire()));
    expect(id(lire({ end: { dateTime: '2027-01-12T17:00:00+01:00' } }))).toBe(id(lire())); // seulement prolongé
  });
});

describe('agendas et réglage', () => {
  it('le principal d\'abord, sans son adresse e-mail ; ceux du site reconnus par leur marque, pas par leur nom', () => {
    expect(lireAgendas([
      { id: 'z@group.calendar.google.com', summary: 'Révisions' }, { id: 'moi@exemple.fr', summary: 'moi@exemple.fr', primary: true }, { id: 's', summary: 'Autre nom', description: `Créé par le site ${marqueAgenda('stable')}` },
      { id: 't', summary: 'Révisions (TEST)', description: marqueAgenda('test') }, { id: 'b', summary: 'Brut', summaryOverride: 'Mon nom' }, { id: 'x', summary: 'Effacé', deleted: true },
    ])).toEqual([{ id: PRINCIPAL, nom: 'Agenda principal' }, { id: 'b', nom: 'Mon nom' }, { id: 'z@group.calendar.google.com', nom: 'Révisions' }]);
  });
  it('au départ, l\'agenda principal seul ; tout décoché reste décoché ; valeurs abîmées ignorées', () => {
    expect(lireReglagesAgenda(undefined)).toEqual({ coches: [PRINCIPAL], ignores: [], vu: false });
    expect(lireReglagesAgenda({ coches: [], ignores: ['a', 'a', 3, ''], vu: 'oui' })).toEqual({ coches: [], ignores: ['a'], vu: false });
    expect(lireReglagesAgenda({ coches: 'x', ignores: null, vu: true })).toEqual({ coches: [PRINCIPAL], ignores: [], vu: true });
  });
  it('API pas activée ou autorisation manquante : un refus clair, pas une panne passagère ; une vraie limite se réessaie', () => {
    const api = '{"error":{"errors":[{"domain":"usageLimits","reason":"accessNotConfigured"}],"code":403}}', droit = '{"error":{"errors":[{"domain":"global","reason":"insufficientPermissions"}]}}';
    expect([refusDe(403, api), classerErreur(403, api)]).toEqual(['api', 'definitive']);
    expect([refusDe(403, droit), classerErreur(403, droit)]).toEqual(['autorisation', 'definitive']);
    const limite = '{"error":{"errors":[{"domain":"usageLimits","reason":"rateLimitExceeded"}],"code":403}}';
    expect([refusDe(403, limite), classerErreur(403, limite), refusDe(500, api)]).toEqual([null, 'passagere', null]);
  });
});
