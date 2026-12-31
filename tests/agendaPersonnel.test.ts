// Étape 13 bis : mes cours dans mon agenda PRINCIPAL (version stable). La preuve que le site n'y modifie et n'y supprime que ce qu'il a créé et marqué.
// Faux Google (tests/aides/fauxAgenda.ts) ; titres, dates et horaires inventés.
import { describe, expect, it } from 'vitest';
import { ETIQUETTE } from '../src/domain/agenda';
import type { Cours } from '../src/domain/emploi';
import { corps, estCalcule, idGoogle, lireEnvoye, pareil, type EvenementSite, type Voulu } from '../src/domain/envoiAgenda';
import { voulusCours } from '../src/domain/fixes';
import { jourDe } from '../src/domain/revision';
import { EnvoiAgenda, ID_ENVOI_PERSO, type DepsEnvoi } from '../src/services/envoiAgenda';
import { FauxAgenda, texte } from './aides/fauxAgenda';
import { hasard } from './aides/hasard';

const J = (iso: string): number => jourDe(iso)!;
const MARDI = J('2027-01-12');
const cours = (id: string, jour: number, debut: number, x: Partial<Cours> = {}): Cours => ({ id, jour, debut: debut * 60, fin: debut * 60 + 120, genre: 'cours', ue: 'Biophysique', sous: 'Sujet inventé', titre: `Chapitre ${id}`, prof: 'Pr Inventé', m: 'biophysique', ag: true, ...x });
const voulus = (...l: Cours[]): Voulu[] => voulusCours(l, 'stable');
// Des événements à moi, dont plusieurs pièges : étiquettes du site copiées, identifiant qui ressemble, étiquette de l'autre version.
const etiquette = (objet: string, type = 'cours', version = 'stable') => ({ private: { [ETIQUETTE.version]: version, [ETIQUETTE.type]: type, [ETIQUETTE.objet]: objet } });
const plage = { start: { dateTime: '2027-01-13T08:00:00' }, end: { dateTime: '2027-01-13T10:00:00' } };
const lesMiens = (): EvenementSite[] => [
  { id: 'dentiste0001', status: 'confirmed', summary: 'Dentiste', ...plage },
  { id: 'copie0001', status: 'confirmed', summary: 'Copie faite dans Google', ...plage, extendedProperties: etiquette('edt:a') }, // l'étiquette suit la copie, pas l'identifiant
  { id: idGoogle('stable', 'edt:sansmarque'), status: 'confirmed', summary: 'Identifiant du site, sans étiquette', ...plage },
  { id: idGoogle('stable', 'edt:autre'), status: 'confirmed', summary: 'Étiquette d\'un autre objet', ...plage, extendedProperties: etiquette('edt:a') },
  { id: idGoogle('test', 'edt:a'), status: 'confirmed', summary: 'Version de test', ...plage, extendedProperties: etiquette('edt:a', 'cours', 'test') },
  { id: idGoogle('stable', 'x:1'), status: 'confirmed', summary: 'Un J, pas un cours', ...plage, extendedProperties: etiquette('x:1', 'j') },
] as EvenementSite[];

function monde(miens = lesMiens()) {
  const faux = new FauxAgenda();
  faux.contenu.primary = structuredClone(miens);
  const e = { faux, t: Date.parse('2027-01-12T11:00:00Z'), voulus: [] as Voulu[], magasin: [] as Record<string, unknown>[] };
  const deps: DepsEnvoi = {
    google: { jeton: () => 'jeton', dormir: async (ms) => { e.t += ms; }, fetch: (async (url: string, o?: RequestInit) => { const r = faux.repondre(url, o?.method ?? 'GET', o?.body as string | undefined); if (!r) throw new TypeError('réseau'); return new Response(r.status === 204 ? null : r.body, { status: r.status }); }) as typeof fetch },
    personnel: true, version: 'stable', compte: () => 'P1', lire: async () => structuredClone(e.magasin), garder: (l) => { e.magasin = [structuredClone(l)]; },
    pret: () => true, arret: () => false, voulus: () => e.voulus, attendreSession: () => undefined, sessionExpiree: () => undefined, horloge: () => e.t, minuteur: () => () => undefined, journal: () => undefined,
  };
  const neuf = async (x: Partial<DepsEnvoi> = {}): Promise<EnvoiAgenda> => { const a = new EnvoiAgenda({ ...deps, ...x }); await a.charger(); return a; };
  const ids = new Set(miens.map((x) => x.id));
  return Object.assign(e, { deps, neuf, miens: () => faux.contenu.primary!.filter((x) => ids.has(x.id)), site: () => faux.visibles('primary').filter((x) => !ids.has(x.id)) });
}

describe('mon agenda principal, version stable', () => {
  it('la version de test ne peut pas y écrire : refus avant tout appel', () => {
    const e = monde();
    expect(() => new EnvoiAgenda({ ...e.deps, version: 'test' })).toThrow('n\'écrit jamais dans l\'agenda personnel');
    expect(e.faux.ecritures).toEqual([]);
  });
  it('un cours : créneau occupé, rappel un jour avant, couleur de la matière, enseignant et sous-partie ; mineure en gris', async () => {
    const e = monde([]), a = await e.neuf();
    e.voulus = voulus(cours('a', MARDI + 1, 8), cours('m', MARDI + 3, 9, { genre: 'mineure', m: null, titre: 'Mineure', ue: '', sous: '', prof: '' }));
    await a.toutVerifier();
    expect(e.site().map(texte)).toEqual(['2027-01-13 08:00-10:00 Biophysique · Chapitre a', '2027-01-15 09:00-11:00 Mineure']);
    expect(e.site()[0]).toMatchObject({ colorId: '3', transparency: 'opaque', description: 'Pr Inventé\nSujet inventé', reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 1440 }] } });
    expect(e.site()[1]).toMatchObject({ colorId: '8' });
    expect(e.faux.agendas).toHaveLength(1); // aucun agenda créé
  });
  it('version de test : même cours sans rappel, créneau disponible', () => {
    const [v] = voulusCours([cours('a', MARDI, 8)], 'test');
    expect(corps(v!, 'test')).toMatchObject({ transparency: 'transparent', reminders: { useDefault: false, overrides: [] } });
  });
  it('ajouter, déplacer, changer, retirer : mes six événements ne bougent jamais, pas même un appel d\'écriture vers eux', async () => {
    const e = monde(), a = await e.neuf(), avant = structuredClone(e.miens());
    for (const l of [voulus(cours('a', MARDI + 1, 8), cours('autre', MARDI + 1, 10), cours('sansmarque', MARDI + 2, 8)), voulus(cours('a', MARDI + 2, 14), cours('autre', MARDI + 1, 10, { titre: 'Nouveau' })), voulus()]) {
      e.voulus = l;
      await a.toutVerifier();
      expect(a.etat).toBe('a-jour');
      expect(e.site().map((x) => x.summary).sort()).toEqual(l.map((v) => v.titre).sort());
      expect(e.miens()).toEqual(avant);
    }
    const touches = e.faux.ecritures.filter((x) => avant.some((m) => x.endsWith(`/${m.id}`)));
    expect(touches).toEqual([]);
    // Toujours l'agenda principal, jamais un autre chemin ni une création ou suppression d'agenda.
    expect(e.faux.ecritures.every((x) => /\/calendars\/primary\/events(\/|$)/.test(x))).toBe(true);
  });
  it('le site a noté un identifiant devenu à moi (étiquette retirée) : ni modifié ni supprimé', async () => {
    const e = monde([]), a = await e.neuf();
    e.voulus = voulus(cours('a', MARDI + 1, 8));
    await a.toutVerifier();
    const [x] = e.faux.contenu.primary!;
    delete x!.extendedProperties;
    x!.summary = 'Repris à mon compte';
    const mien = structuredClone(x);
    e.voulus = [];
    const b = await e.neuf(); // la note dit encore « envoyé », le contrôle du jour est fait
    await b.envoyer();
    expect(e.faux.contenu.primary![0]).toEqual(mien);
    e.voulus = voulus(cours('a', MARDI + 1, 14));
    await b.toutVerifier();
    expect(e.faux.contenu.primary![0]).toEqual(mien);
    expect(e.faux.visibles('primary')).toHaveLength(2);
  });
  it('les cours passés restent dans mon agenda : ni refaits, ni retirés', async () => {
    const e = monde([]), a = await e.neuf();
    e.voulus = voulus(cours('a', MARDI, 8), cours('b', MARDI + 1, 8));
    await a.toutVerifier();
    e.t += 2 * 86_400_000;
    e.voulus = [];
    await a.toutVerifier();
    expect(e.site().map((x) => x.summary)).toEqual(['Biophysique · Chapitre a', 'Biophysique · Chapitre b']);
  });
  it('rien d\'importé : aucune demande à Google', async () => {
    const e = monde(), a = await e.neuf();
    await a.envoyer();
    expect([e.faux.lectures, e.faux.ecritures]).toEqual([0, []]);
  });
  it('réponse perdue puis app fermée : pas de double ; rien ne change : rien n\'est réécrit', async () => {
    const e = monde(), a = await e.neuf();
    e.voulus = voulus(cours('a', MARDI + 1, 8), cours('b', MARDI + 2, 8));
    let coupe = true;
    e.faux.apres = (m) => (m === 'POST' && coupe ? 'reseau' : undefined);
    await a.envoyer();
    coupe = false;
    const b = await e.neuf();
    await b.toutVerifier();
    expect(e.site()).toHaveLength(2);
    const n = e.faux.ecritures.length;
    await (await e.neuf()).toutVerifier();
    expect(e.faux.ecritures).toHaveLength(n);
  });
  it('sa ligne de notes est à part de celle des J', async () => {
    const e = monde([]), a = await e.neuf();
    e.voulus = voulus(cours('a', MARDI + 1, 8));
    await a.envoyer();
    expect(e.magasin.map((l) => l.id)).toEqual([ID_ENVOI_PERSO]);
  });
  it('au hasard : 150 changements, pannes comprises, mes événements restent identiques à l\'octet près', async () => {
    const r = hasard(4), e = monde(), avant = JSON.stringify(e.miens());
    let a = await e.neuf();
    e.faux.avant = () => (r() < 0.06 ? (r() < 0.5 ? 'reseau' : { status: 503, body: '' }) : undefined);
    e.faux.apres = () => (r() < 0.04 ? 'reseau' : undefined);
    for (let k = 0; k < 150; k++) {
      e.voulus = voulus(...['a', 'autre', 'sansmarque', 'c', 'd'].filter(() => r() < 0.6).map((id, i) => cours(id, MARDI + Math.floor(r() * 4), 8 + i * 2)));
      if (r() < 0.2) a = await e.neuf();
      await (r() < 0.5 ? a.envoyer() : a.toutVerifier());
      if (r() < 0.1) e.t += 86_400_000 / 4;
      expect(JSON.stringify(e.miens())).toBe(avant);
    }
    e.faux.avant = e.faux.apres = null;
    await a.toutVerifier();
    const auj = Math.floor(e.t / 86_400_000), futurs = e.voulus.filter((v) => v.jour > auj).map((v) => v.titre).sort();
    expect(e.site().filter((x) => Date.parse(x.start!.dateTime!.slice(0, 10)) / 86_400_000 > auj).map((x) => x.summary).sort()).toEqual(futurs);
  });
});
it('identifiant : reconnu pour son objet et ses numéros suivants, jamais pour un autre', () => {
  for (const o of ['edt:2027-01-13T480', 'tutorat:0a2b-é']) for (const n of [0, 1, 20600]) {
    expect(estCalcule(idGoogle('stable', o, n), 'stable', o)).toBe(true);
    expect([estCalcule(idGoogle('test', o, n), 'stable', o), estCalcule(idGoogle('stable', `${o}0`, n), 'stable', o), estCalcule('abc123', 'stable', o)]).toEqual([false, false, false]);
  }
});
it('envoyé puis relu : identique ; description ou rappel changé à la main : à remettre', () => {
  const [v] = voulus(cours('a', MARDI, 8)), brut = { id: idGoogle('stable', v!.objet), ...corps(v!, 'stable') } as EvenementSite;
  for (const k of ['start', 'end'] as const) brut[k] = { dateTime: `${brut[k]!.dateTime!}+01:00` }; // comme Google le rend
  expect(pareil(lireEnvoye(brut, 'stable')!, v!)).toBe(true);
  expect(pareil(lireEnvoye({ ...brut, description: 'autre' }, 'stable')!, v!)).toBe(false);
  expect(pareil(lireEnvoye({ ...brut, reminders: { useDefault: true } }, 'stable')!, v!)).toBe(false);
});
