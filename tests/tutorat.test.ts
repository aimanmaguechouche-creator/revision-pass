// Étape 13 bis, partie 2 : colles et séances (domain/tutorat.ts, services/tutorat.ts), et leurs événements Google. Créneaux inventés.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { corps, lireEnvoye, pareil, type EvenementSite } from '../src/domain/envoiAgenda';
import { occupation } from '../src/domain/plages';
import { jourDe } from '../src/domain/revision';
import { blocTutorat, DUREE_TUTORAT, lireCreneau, voulusTutorat, type Creneau } from '../src/domain/tutorat';
import { BaseLocale } from '../src/services/base';
import { CHANGE_TUTORAT, Tutorat } from '../src/services/tutorat';
import { agir, jeu, Monde } from './aides/monde';

const J = jourDe('2027-01-13')!;
const colle = (id: string, x: Partial<Creneau> = {}): Creneau => ({ id, genre: 'colle', m: 'biophysique', jour: J, debut: 17 * 60, duree: DUREE_TUTORAT, chapitres: null, ...x });
async function monde() {
  const base = new BaseLocale('t', new IDBFactory());
  await base.ouvrir();
  const e = { ecrit: true, file: Promise.resolve() as Promise<unknown> };
  const ouvrir = async (): Promise<Tutorat> => {
    const t = new Tutorat({ lire: async (id) => (await base.lire('reglages', id))?.valeur, ecrire: async (ops) => { await base.ecrire(ops); }, enFile: (f) => { const p = e.file.then(f, f); e.file = p.catch(() => undefined); return p; },
      corbeille: () => base.lireTout('corbeille'), restaurer: (cle) => base.restaurerDeCorbeille(cle), peutEcrire: () => e.ecrit, horloge: () => 1000, notifier: () => undefined });
    t.charger(await base.lireTout('reglages'));
    return t;
  };
  return Object.assign(e, { base, ouvrir });
}

describe('service', () => {
  it('ajouter, modifier, fermer et rouvrir l\'app : tout est là, dans l\'ordre', async () => {
    const e = await monde(), t = await e.ouvrir();
    await t.poser(colle('b', { jour: J + 1 }), null);
    await t.poser(colle('a', { chapitres: [3, 4] }), null);
    await t.poser(colle('a', { chapitres: [3, 4], duree: 120 }), colle('a', { chapitres: [3, 4] }));
    expect((await e.ouvrir()).tous()).toEqual([colle('a', { chapitres: [3, 4], duree: 120 }), colle('b', { jour: J + 1 })]);
  });
  it('supprimer : 30 jours à la corbeille, restauré à l\'identique', async () => {
    const e = await monde(), t = await e.ouvrir();
    await t.poser(colle('a'), null);
    expect(await t.supprimer(colle('a'))).toBe(true);
    expect([t.tous(), (await e.ouvrir()).tous()]).toEqual([[], []]);
    const [x] = await t.supprimes();
    expect(x!.creneau).toEqual(colle('a'));
    expect(await t.restaurer(x!.cle)).toBe(true);
    expect([(await e.ouvrir()).tous(), await t.supprimes()]).toEqual([[colle('a')], []]);
    expect(await t.restaurer(x!.cle)).toBe(false); // deux appuis : une seule fois
  });
  it('changé ailleurs, lecture seule, horaire impossible : rien n\'est écrit', async () => {
    const e = await monde(), t = await e.ouvrir(), autre = await e.ouvrir();
    await t.poser(colle('a'), null);
    await expect(autre.poser(colle('a', { duree: 30 }), null)).rejects.toThrow(CHANGE_TUTORAT);
    await expect(t.supprimer(colle('a', { duree: 60 }))).rejects.toThrow(CHANGE_TUTORAT);
    await expect(t.poser(colle('z', { debut: 23 * 60 }), null)).rejects.toThrow('minuit');
    e.ecrit = false;
    expect([await t.poser(colle('c'), null), await t.supprimer(colle('a'))]).toEqual([null, null]);
    expect((await e.ouvrir()).tous()).toEqual([colle('a')]);
  });
  it('ligne abîmée ou d\'une version plus récente : ignorée, jamais effacée', async () => {
    const e = await monde();
    await e.base.ecrire([{ store: 'reglages', put: { id: 'tutorat:x', valeur: { genre: 'oral', m: 'bca' } } }]);
    expect([(await e.ouvrir()).tous(), await e.base.lire('reglages', 'tutorat:x')]).toEqual([[], { id: 'tutorat:x', valeur: { genre: 'oral', m: 'bca' } }]);
    expect(lireCreneau({ id: 'edt:1', valeur: colle('a') })).toBeNull();
  });
  it('sauvegarde : créneau et corbeille reviennent sur un autre appareil', async () => {
    const m = new Monde(), a = m.contexte('A'), { id: _, ...valeur } = colle('a');
    await agir(a, [...jeu(2), { store: 'reglages', put: { id: 'tutorat:a', valeur } }, { store: 'reglages', put: { id: 'tutorat:b', valeur } }] as never);
    await agir(a, [{ vers: 'corbeille', magasin: 'reglages', id: 'tutorat:b', date: m.ms }] as never);
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect(await b.base.lire('reglages', 'tutorat:a')).toEqual({ id: 'tutorat:a', valeur });
    expect(await b.base.lire('corbeille', 'reglages:tutorat:b')).toMatchObject({ magasin: 'reglages', enregistrement: { valeur } });
  });
});
describe('journée et Google Agenda', () => {
  it('15 min de pause après une colle comme après une séance', () => { for (const genre of ['colle', 'seance'] as const) expect(occupation(blocTutorat(colle('a', { genre })))).toEqual({ debut: 1020, fin: 1020 + 90 + 15 }); });
  for (const version of ['test', 'stable'] as const) it(`${version} : rappel la veille, relu à l'identique ; rappel retiré à la main : à remettre`, () => {
    const [v] = voulusTutorat([colle('a')], version === 'stable', () => 'Tous les chapitres déjà vus'), ev = { id: 'x', ...corps(v!, version) } as unknown as EvenementSite;
    for (const k of ['start', 'end'] as const) ev[k] = { dateTime: `${ev[k]!.dateTime!}+01:00` }; // comme Google le rend
    expect(ev).toMatchObject({ summary: 'Colle · Biophysique', transparency: version === 'stable' ? 'opaque' : 'transparent', reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 1440 }] } });
    expect(pareil(lireEnvoye(ev, version)!, v!)).toBe(true);
    expect(pareil(lireEnvoye({ ...ev, reminders: { useDefault: false, overrides: [] } }, version)!, v!)).toBe(false);
  });
});
