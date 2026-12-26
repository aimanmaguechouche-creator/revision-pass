// Étape 13, livraison 3 : écrire dans l'agenda du site, et seulement là (services/envoiAgenda.ts), avec un faux Google. Titres, dates et horaires inventés.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ETIQUETTE, lireAgendas, marqueAgenda } from '../src/domain/agenda';
import { agendasDuSite, corps, COULEURS, differences, idEclair, idGoogle, lireEnvoye, pareil, titreEnvoi, type EvenementSite, type Voulu } from '../src/domain/envoiAgenda';
import { MATIERES } from '../src/domain/matieres';
import { jourDe } from '../src/domain/revision';
import { DELAI_MS, EnvoiAgenda, OUVERTURE_MS, type DepsEnvoi } from '../src/services/envoiAgenda';
import { FauxAgenda, objetDe, texte } from './aides/fauxAgenda';
import { hasard } from './aides/hasard';

const J = (iso: string): number => jourDe(iso)!;
const MARDI = J('2027-01-12');
const j = (objet: string, jour: number, debut: number | null, x: Partial<Voulu> = {}): Voulu => ({ objet, type: 'j', jour, heures: debut === null ? null : { debut: debut * 60, fin: debut * 60 + 45 }, titre: `J1 · Cours ${objet}`, couleur: '10', ...x });
const fait = (v: Voulu, x: Partial<Voulu> = {}): Voulu => ({ ...v, titre: `✓ ${v.titre}`, fait: true, ...x });
function monde(faux = new FauxAgenda(), version: 'stable' | 'test' = 'test') {
  const e = {
    faux, t: Date.parse('2027-01-12T11:00:00Z'), compte: 'P1' as string | null, jeton: 'jetonsecret' as string | null, voulus: [] as Voulu[], magasin: [] as Record<string, unknown>[], pret: true, arret: false,
    file: [] as (() => Promise<void>)[], journal: [] as unknown[], minuteurs: [] as { f: () => void; ms: number }[], attentes: [] as number[], entetes: [] as unknown[],
  };
  const fetch = (async (url: string, o?: RequestInit) => {
    e.entetes.push(o?.headers);
    const r = e.faux.repondre(url, o?.method ?? 'GET', o?.body as string | undefined);
    if (!r) throw new TypeError('réseau coupé');
    return new Response(r.status === 204 ? null : r.body, { status: r.status });
  }) as typeof globalThis.fetch;
  const deps: DepsEnvoi = {
    google: { jeton: () => e.jeton, fetch, dormir: async (ms) => { e.attentes.push(ms); e.t += ms; } }, version, compte: () => e.compte, lire: async () => structuredClone(e.magasin), garder: (l) => { e.magasin = [structuredClone(l)]; },
    pret: () => e.pret, arret: () => e.arret, voulus: () => e.voulus, attendreSession: (f) => { e.file.push(f); }, sessionExpiree: () => { e.jeton = null; }, horloge: () => e.t,
    minuteur: (f, ms) => { const x = { f, ms }; e.minuteurs.push(x); return () => { e.minuteurs = e.minuteurs.filter((y) => y !== x); }; }, journal: (q, x) => { e.journal.push([q, String(x)]); },
  };
  const neuf = async (): Promise<EnvoiAgenda> => { const a = new EnvoiAgenda(deps); await a.charger(); return a; };
  return Object.assign(e, { neuf, vus: () => e.faux.visibles().map(texte).sort(), ids: () => e.faux.visibles().map(objetDe).sort() });
}

const texteHeures = (h: { debut: number; fin: number }): string => [h.debut, h.fin].map((x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`).join('-');

describe('calculs', () => {
  it('identifiant : toujours le même, accepté par Google, différent d\'un J, d\'un renfort et d\'une version à l\'autre', () => {
    const l = ['a:0', 'a:1', 'a:R1', 'b:0', idEclair(MARDI), idEclair(MARDI + 1), '0a2b-é:120'].flatMap((o) => [idGoogle('test', o), idGoogle('stable', o), idGoogle('test', o, 1)]);
    expect(new Set(l).size).toBe(l.length);
    for (const id of l) expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
    expect(idGoogle('test', 'a:1')).toBe(idGoogle('test', 'a:1'));
  });
  it('événement complet : heure de Paris sans décalage écrit, disponible, sans rappel ni lien ; relu tel quel, et jamais bloquant', () => {
    for (const v of [j('a:1', MARDI, 14), j('b:3', J('2027-03-27'), 18), j('b:7', J('2027-03-28'), 9), j('c:0', MARDI, null), j('d:0', MARDI, 23.5), j('e:0', MARDI, 25), fait(j('f:R7', MARDI, 14), { type: 'renfort' })]) {
      const c = corps(v, 'test') as EvenementSite & Record<string, unknown>;
      expect(Object.keys(c).sort()).toEqual(['colorId', 'end', 'extendedProperties', 'reminders', 'start', 'status', 'summary', 'transparency']);
      expect([c.transparency, c.reminders, JSON.stringify(c).includes('http')]).toEqual(['transparent', { useDefault: false, overrides: [] }, false]);
      const faux = new FauxAgenda();
      faux.contenu.x = [{ ...c, id: 'abcde' }];
      const lu = (JSON.parse(faux.repondre('https://www.googleapis.com/calendar/v3/calendars/x/events', 'GET')!.body) as { items: EvenementSite[] }).items[0]!;
      const e = lireEnvoye(lu, 'test')!;
      expect([e.abime, pareil(e, v), e.v.fait]).toEqual([undefined, true, v.fait]);
    }
    expect(corps(j('d:0', MARDI, 23.5), 'test')).toMatchObject({ start: { dateTime: '2027-01-12T23:30:00', timeZone: 'Europe/Paris' }, end: { dateTime: '2027-01-13T00:15:00' } });
    expect(corps(j('c:0', MARDI, null), 'test')).toMatchObject({ start: { date: '2027-01-12' }, end: { date: '2027-01-13' } });
  });
  it('titres et couleurs', () => {
    const t = (x: Partial<Parameters<typeof titreEnvoi>[0]>): string => titreEnvoi({ type: 'j', r: 7, nom: 'Sujet  fictif', fait: false, ...x });
    expect([t({}), t({ regroupes: [3] }), t({ type: 'renfort' }), t({ type: 'eclair', nom: 'Matière' }), t({ type: 'eclair', nom: null }), t({ fait: true })]).toEqual(['J7 · Sujet fictif', 'J7 (+ J3) · Sujet fictif', 'Renfort J7 · Sujet fictif', 'J éclair · Matière', 'J éclair', '✓ J7 · Sujet fictif']);
    expect(new Set(MATIERES.map((m) => COULEURS[m.id])).size).toBe(MATIERES.length);
  });
  it('« partie N » à la fin du titre ; trop long : le nom du chapitre est coupé, jamais « partie N »', () => {
    const t = (x: Partial<Parameters<typeof titreEnvoi>[0]>): string => titreEnvoi({ type: 'j', r: 1, nom: 'Sujet fictif', fait: false, partie: 1, ...x });
    expect([t({}), t({ partie: 2 }), t({ type: 'renfort', fait: true }), t({ regroupes: [0], partie: undefined })]).toEqual(['J1 · Sujet fictif, partie 1', 'J1 · Sujet fictif, partie 2', '✓ Renfort J1 · Sujet fictif, partie 1', 'J1 (+ J0) · Sujet fictif']);
    const long = t({ nom: 'mot '.repeat(90), fait: true, partie: 12 });
    expect(long).toMatch(/^✓ J1 · mot mot .*mot?, partie 12$/);
    expect(long.length).toBeLessThanOrEqual(200);
    expect(t({ nom: 'x'.repeat(300), partie: undefined })).toHaveLength(200);
  });
  it('l\'agenda du site : sa marque, sa version, à moi, jamais le principal ; deux agendas marqués : toujours le même', () => {
    const d = marqueAgenda('test'), a = (id: string, x = {}) => ({ id, description: d, accessRole: 'owner', ...x });
    expect(agendasDuSite([{ id: 'z', summary: 'Révisions (TEST)', accessRole: 'owner' }, a('p', { primary: true }), a('autre', { accessRole: 'writer' }), a('stable', { description: marqueAgenda('stable') }), a('parti', { deleted: true })], 'test')).toEqual([]);
    expect([agendasDuSite([a('n'), a('m')], 'test'), agendasDuSite([a('m'), a('n')], 'test')]).toEqual([['m', 'n'], ['m', 'n']]);
  });
  it('fait sans heure connue : celle d\'un événement déjà « ✓ » reste, celle d\'un J seulement prévu disparaît', () => {
    const v = fait(j('a:1', MARDI, null), { sansHeure: true });
    expect([pareil({ id: 'x', v: fait(j('a:1', MARDI, 14)) }, v), pareil({ id: 'x', v: j('a:1', MARDI, 14) }, v), pareil({ id: 'x', v: fait(j('a:1', MARDI - 1, 14)) }, v)]).toEqual([true, false, false]);
  });
  it('ordre : ce qui part, aujourd\'hui, la suite, puis le passé ; ce qui a été fait avant l\'agenda n\'y est pas ajouté', () => {
    const l = differences([j('d', MARDI + 9, 9), fait(j('p', MARDI - 1, 9)), fait(j('vieux', MARDI - 9, 9)), j('b', MARDI, 15), j('a', MARDI, 14)], new Map([['x', { id: 'ix', v: j('x', MARDI, 9) }]]), MARDI - 2, MARDI);
    expect(l.map((x) => (x.quoi === 'poser' ? x.v.objet : `-${x.objet}`))).toEqual(['-x', 'a', 'b', 'd', 'p']);
  });
});

describe('un J fait garde son horaire', () => {
  const reel = (debut: number, fin: number): Partial<Voulu> => ({ heures: { debut, fin } });
  const main = (v: Voulu): Voulu => fait({ ...v, heures: null }, { sansHeure: true });
  const TYPES: [string, Partial<Voulu>][] = [['a:1', {}], ['a:R1', { type: 'renfort' }], [idEclair(MARDI), { type: 'eclair' }]];
  it('à la main ou dans le site, aux dernières heures envoyées ; ensuite plus aucune écriture : « Tout vérifier », réouverture, contrôle du lendemain, autre appareil', async () => {
    for (const [objet, x] of TYPES) for (const f of [main(j(objet, MARDI, 14, x)), fait(j(objet, MARDI, 14, x), reel(845, 870)), fait(j(objet, MARDI, 14, x), reel(1100, 1130)), fait(j(objet, MARDI, 14, x), reel(800, 840))]) {
      const m = monde(), a = await m.neuf(), autre = monde(m.faux), b = await autre.neuf();
      m.voulus = autre.voulus = [j(objet, MARDI, 14, x), j('b:1', MARDI + 1, 9)];
      await a.envoyer();
      m.voulus = [j(objet, MARDI, 16, x), j('b:1', MARDI + 1, 9)];
      autre.t += 60_000;
      await b.envoyer(); // il a lu 14 h
      await a.envoyer(); // déplacé à 16 h : ce sont les dernières heures envoyées
      m.voulus = autre.voulus = [f, j('b:1', MARDI + 1, 9)];
      const garde = f.heures && f.heures.fin < 16 * 60 ? `2027-01-12 ${texteHeures(f.heures)} ${f.titre}` : `2027-01-12 16:00-16:45 ${f.titre}`;
      await a.envoyer();
      expect(m.vus()[0], `${objet} ${JSON.stringify(f.heures)}`).toBe(garde);
      const n = m.faux.ecritures.length;
      await a.envoyer();
      await a.toutVerifier();
      const rouvert = await m.neuf();
      await rouvert.envoyer();
      await rouvert.toutVerifier();
      await b.toutVerifier(); // l'autre appareil croyait l'événement à 14 h
      m.t += 24 * 3600_000;
      await rouvert.envoyer();
      expect([rouvert.etat, m.faux.ecritures.length - n, m.vus()[0]]).toEqual(['a-jour', 0, garde]);
    }
  });
  it('séance finie avant l\'horaire prévu : à l\'heure réelle, et elle y reste ; finie juste à cet horaire : rien ne bouge', async () => {
    for (const [fin, attendu] of [[839, '13:29-13:59'], [840, '14:00-14:45']] as const) {
      const m = monde(), a = await m.neuf();
      m.voulus = [j('a:1', MARDI, 14)];
      await a.envoyer();
      m.voulus = [fait(j('a:1', MARDI, 14), reel(fin - 30, fin))];
      await a.envoyer();
      const n = m.faux.ecritures.length;
      await a.toutVerifier();
      await (await m.neuf()).toutVerifier();
      expect([m.vus(), m.faux.ecritures.length - n]).toEqual([[`2027-01-12 ${attendu} ✓ J1 · Cours a:1`], 0]);
    }
  });
  it('fait un autre jour que prévu, ou sans heure prévue : comme avant', async () => {
    for (const prevu of [j('a:1', MARDI + 1, 14), j('a:1', MARDI, null)]) for (const [f, attendu] of [[main(j('a:1', MARDI, 14)), 'journée'], [fait(j('a:1', MARDI, 14), reel(1100, 1130)), '18:20-18:50']] as const) {
      const m = monde(), a = await m.neuf();
      m.voulus = [prevu];
      await a.envoyer();
      // « Toute la journée », puis mise à une heure à la main dans Google : ce n'est pas une heure prévue par le site.
      if (!prevu.heures) Object.assign(m.faux.visibles()[0]!, { start: { dateTime: '2027-01-12T09:00:00+01:00' }, end: { dateTime: '2027-01-12T10:00:00+01:00' } });
      await a.toutVerifier();
      m.voulus = [f];
      await a.toutVerifier();
      expect(m.vus()).toEqual([`2027-01-12 ${attendu} ✓ J1 · Cours a:1`]);
    }
  });
  it('annulé : il reprend sa couleur et suit de nouveau le plan ; refait : ses nouvelles heures', async () => {
    const m = monde(), a = await m.neuf(), gris = { couleur: '8' };
    const voir = (): string => `${m.faux.visibles()[0]!.colorId} ${m.vus()[0]}`;
    m.voulus = [j('a:1', MARDI, 14)];
    await a.envoyer();
    m.voulus = [{ ...main(j('a:1', MARDI, 14)), ...gris }];
    await a.envoyer();
    expect(voir()).toBe('8 2027-01-12 14:00-14:45 ✓ J1 · Cours a:1');
    m.voulus = [j('a:1', MARDI, 17)];
    await a.envoyer();
    expect(voir()).toBe('10 2027-01-12 17:00-17:45 J1 · Cours a:1');
    m.voulus = [{ ...main(j('a:1', MARDI, 14)), ...gris }];
    await a.envoyer();
    expect(voir()).toBe('8 2027-01-12 17:00-17:45 ✓ J1 · Cours a:1');
  });
  it('« ✓ » déplacé, effacé, ou agenda supprimé : remis à ses heures ; heures plus connues : « toute la journée »', async () => {
    const attendu = ['2027-01-12 14:00-14:45 ✓ J1 · Cours a:1'];
    for (const geste of ['deplace', 'efface', 'agenda', 'inconnu'] as const) for (const rouvrir of [false, true]) {
      const m = monde();
      let a = await m.neuf();
      m.voulus = [j('a:1', MARDI, 14)];
      await a.envoyer();
      m.voulus = [main(j('a:1', MARDI, 14))];
      await a.envoyer();
      const e = m.faux.visibles()[0]!;
      if (geste === 'deplace') Object.assign(e, { start: { dateTime: '2027-01-12T20:00:00+01:00' }, end: { dateTime: '2027-01-12T21:00:00+01:00' } });
      else if (geste === 'agenda') m.faux.supprimerAgenda(m.faux.site[0]!.id!);
      else e.status = 'cancelled';
      if (geste === 'inconnu') m.magasin = [];
      if (rouvrir || geste === 'inconnu') a = await m.neuf();
      await a.toutVerifier();
      expect(m.vus(), geste).toEqual(geste === 'inconnu' ? ['2027-01-12 journée ✓ J1 · Cours a:1'] : attendu);
    }
  });
  it('réponse perdue ou app fermée juste après un déplacement : Google est relu avant d\'écrire, les heures sont bien les dernières envoyées', async () => {
    for (const fermee of [false, true]) {
      const m = monde();
      let a = await m.neuf();
      m.voulus = [j('a:1', MARDI, 14)];
      await a.envoyer();
      m.voulus = [j('a:1', MARDI, 16)];
      const avant = structuredClone(m.magasin);
      m.faux.apres = (methode) => { if (methode !== 'PUT') return undefined; if (fermee) m.compte = null; return 'reseau'; }; // arrivé chez Google, réponse perdue
      await a.envoyer();
      m.faux.apres = null;
      m.compte = 'P1';
      expect([m.vus(), avant.length]).toEqual([['2027-01-12 16:00-16:45 J1 · Cours a:1'], 1]);
      if (fermee) a = await m.neuf();
      m.voulus = [main(j('a:1', MARDI, 14))];
      await a.envoyer();
      expect(m.vus()).toEqual(['2027-01-12 16:00-16:45 ✓ J1 · Cours a:1']);
    }
  });
  it('app fermée en plein envoi, avant d\'avoir rien noté : la ligne gardée demande déjà un contrôle', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14)];
    await a.envoyer();
    expect(m.magasin[0]).toMatchObject({ controle: MARDI });
    m.voulus = [j('a:1', MARDI, 16)];
    let pendant: unknown;
    m.faux.apres = (methode) => { if (methode === 'PUT') pendant = m.magasin[0]!.controle; return undefined; };
    await a.envoyer();
    expect([pendant, m.magasin[0]!.controle]).toEqual([null, MARDI]);
  });
  it('commencé : pendant sa séance, l\'événement garde son créneau, même si le plan déplace ce qui reste ; sans créneau ce jour-là, il suit le plan', async () => {
    const commence = (v: Voulu): Voulu => ({ ...v, commence: true });
    for (const [debut, fin, attendu] of [[1140, 1228, '19:00-19:45'], [600, 630, '10:00-10:30']] as const) { // séance trop longue ; séance faite bien avant
      const m = monde(), a = await m.neuf();
      m.voulus = [j('a:1', MARDI, 19)];
      await a.envoyer();
      for (const v of [j('a:1', MARDI, debut / 60), j('a:1', MARDI, 20.1), j('a:1', MARDI, null)]) { m.voulus = [commence(v)]; await a.envoyer(); await a.toutVerifier(); expect(m.vus()).toEqual(['2027-01-12 19:00-19:45 J1 · Cours a:1']); }
      m.voulus = [fait(j('a:1', MARDI, 14), reel(debut, fin))];
      await a.envoyer();
      expect(m.vus()).toEqual([`2027-01-12 ${attendu} ✓ J1 · Cours a:1`]);
    }
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI + 1, 19)];
    await a.envoyer();
    m.voulus = [commence(j('a:1', MARDI, 15))];
    await a.envoyer();
    expect(m.vus()).toEqual(['2027-01-12 15:00-15:45 J1 · Cours a:1']);
    // Plus de place dans le plan (`siDeja`) : l'événement d'aujourd'hui reste, mais il n'est jamais ajouté pour autant.
    m.voulus = ['a:1', 'b:1'].map((o) => ({ ...commence(j(o, MARDI, null)), siDeja: true }));
    await a.toutVerifier();
    expect(m.vus()).toEqual(['2027-01-12 15:00-15:45 J1 · Cours a:1']);
  });
  it('agenda remplacé par un autre : un « ✓ » passé qu\'il contient reste, même si le site ne le connaît plus', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 15)];
    await a.envoyer();
    const ancien = m.faux.site[0]!, garde = { ...structuredClone(m.faux.visibles()[0]!), summary: '✓ J1 · Cours a:1', start: { date: '2027-01-08' }, end: { date: '2027-01-09' } };
    m.faux.supprimerAgenda(ancien.id!);
    m.faux.agendas.push({ ...ancien, id: 'autre-appareil' });
    m.faux.contenu['autre-appareil'] = [garde];
    m.voulus = [j('b:1', MARDI, 15)];
    await a.toutVerifier();
    expect(m.faux.visibles('autre-appareil').map(texte).sort()).toEqual(['2027-01-08 journée ✓ J1 · Cours a:1', '2027-01-12 15:00-15:45 J1 · Cours b:1']);
  });
});

describe('envoi', () => {
  it('premier envoi : agenda créé, un événement par J ; ensuite rien, puis seulement les différences', async () => {
    const m = monde(), a = await m.neuf();
    await a.envoyer();
    expect([m.faux.ecritures, a.cree]).toEqual([[], false]); // aucun J : pas d'agenda vide
    m.voulus = [j('a:1', MARDI, 14), j('b:0', MARDI + 1, null)];
    await a.envoyer();
    expect(m.vus()).toEqual(['2027-01-12 14:00-14:45 J1 · Cours a:1', '2027-01-13 journée J1 · Cours b:0']);
    expect([m.faux.site.length, m.faux.site[0]!.summary, m.faux.site[0]!.description?.includes(marqueAgenda('test')), a.etat, a.cree, a.recree]).toEqual([1, 'Révisions (TEST)', true, 'a-jour', true, false]);
    expect(lireAgendas(m.faux.agendas).map((x) => x.id)).not.toContain(m.faux.site[0]!.id); // jamais lu comme un de mes agendas
    const n = m.faux.ecritures.length, demandes = m.entetes.length;
    await a.envoyer();
    expect([m.faux.ecritures.length, m.entetes.length]).toEqual([n, demandes]); // rien de changé : aucun appel
    m.voulus = [j('a:1', MARDI, 15), j('b:0', MARDI + 1, 10)]; // indicatif puis précis
    await a.envoyer();
    m.voulus = [fait(j('a:1', MARDI, 15)), j('b:0', MARDI + 1, 10)];
    await a.envoyer();
    expect(m.vus()).toEqual(['2027-01-12 15:00-15:45 ✓ J1 · Cours a:1', '2027-01-13 10:00-10:45 J1 · Cours b:0']);
    expect(m.faux.ecritures.slice(n).map((x) => x.split(' ')[0])).toEqual(['PUT', 'PUT', 'PUT']);
    m.voulus = [m.voulus[0]!]; // cours supprimé, ou J regroupé
    await a.envoyer();
    expect(m.ids()).toEqual(['a:1']);
    expect(m.attentes.filter((x) => x <= 350).length).toBeGreaterThan(3); // 3 demandes par seconde au plus
  });
  it('coupure avant ou après n\'importe quelle demande, app fermée puis rouverte : chaque J une seule fois, un seul agenda', async () => {
    const plans = [[j('a:1', MARDI, 14), j('b:0', MARDI, null), j('c:3', MARDI + 4, 16)], [fait(j('a:1', MARDI, 14)), j('b:0', MARDI, 18), j('d:R1', MARDI + 1, 9, { type: 'renfort' })]];
    for (const quand of ['avant', 'apres'] as const) for (let k = 1; k <= 22; k++) {
      const m = monde();
      let coupe = true;
      m.faux[quand] = (_m, _c, n) => (n >= k && coupe ? 'reseau' : undefined);
      for (const p of plans) {
        m.voulus = p;
        const a = await m.neuf();
        await a.envoyer();
        if (a.etat === 'echec') { coupe = false; m.t += 5 * 60_000; await (await m.neuf()).envoyer(); }
      }
      expect([m.faux.site.length, m.ids()], `${quand} ${k}`).toEqual([1, ['a:1', 'b:0', 'd:R1']]);
      expect(m.vus()[0]).toContain('14:00-14:45 ✓');
    }
  });
  it('réponse de la création perdue : cherché avant d\'être recréé, même si Google tarde à le montrer', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14)];
    m.faux.apres = (_x, c) => { if (c === 'calendars') return 'reseau'; return undefined; };
    await a.envoyer();
    const cache = m.faux.agendas;
    m.faux.agendas = cache.slice(0, 1); // pas encore dans la liste
    m.t += 30_000;
    await a.envoyer();
    expect(m.faux.ecritures.filter((x) => x.endsWith('/calendars'))).toHaveLength(1);
    m.faux.agendas = cache;
    m.t += 60_000;
    await a.envoyer();
    expect([m.faux.site.length, m.ids(), a.etat]).toEqual([1, ['a:1'], 'a-jour']);
  });
  it('contrôle du jour et « Tout vérifier » : effacé, déplacé, répété ou recopié à la main, tout est remis ; un événement à moi dans cet agenda reste', async () => {
    for (const remise of ['oui', 'refus', 'sans-effet'] as const) {
      const m = monde(), a = await m.neuf();
      m.faux.remise = remise;
      m.voulus = [j('a:1', MARDI, 14), j('b:0', MARDI, 16), j('c:0', MARDI, 18), j('d:0', MARDI, 20)];
      await a.envoyer();
      const l = m.faux.contenu[m.faux.site[0]!.id!]!, attendus = m.vus();
      l[0] = { ...l[0]!, status: 'cancelled' };
      l[1] = { ...l[1]!, start: { dateTime: '2027-01-15T10:00:00+01:00' }, end: { dateTime: '2027-01-15T11:00:00+01:00' } };
      l[2] = { ...l[2]!, recurrence: ['RRULE:FREQ=DAILY'] };
      l.push({ ...l[3]!, id: 'copie1' }, { id: 'perso', summary: 'Fictif à moi', start: { date: '2027-01-12' }, end: { date: '2027-01-13' } });
      await a.envoyer();
      expect(m.faux.contenu[m.faux.site[0]!.id!]![0]!.status).toBe('cancelled'); // pas relu à chaque envoi
      await a.toutVerifier();
      expect(m.faux.visibles().filter((e) => e.id !== 'perso').map(texte).sort(), remise).toEqual(attendus);
      expect(m.faux.visibles().find((e) => e.id === 'perso')).toBeDefined();
      expect(m.faux.visibles().some((e) => e.recurrence)).toBe(false);
      const n = m.faux.ecritures.length;
      await a.toutVerifier();
      expect(m.faux.ecritures.length).toBe(n); // déjà juste : rien n'est écrit
      m.t += 24 * 3600_000; // le lendemain, tout seul
      l.splice(0, l.length);
      await (await m.neuf()).envoyer();
      expect(m.vus()).toEqual(attendus);
    }
  });
  it('agenda supprimé : recréé avec aujourd\'hui et la suite, et dit ; mes autres agendas intacts. Une liste en panne ne veut jamais dire « supprimé »', async () => {
    const m = monde(), a = await m.neuf();
    m.faux.contenu.primary = [{ id: 'perso', summary: 'Fictif', start: { date: '2027-01-12' }, end: { date: '2027-01-13' } }];
    m.voulus = [fait(j('p:0', MARDI, 9)), j('a:1', MARDI + 1, 14)];
    await a.envoyer();
    m.t += 24 * 3600_000;
    m.faux.supprimerAgenda(m.faux.site[0]!.id!);
    m.faux.avant = (_x, c) => { if (c === 'users/me/calendarList') return { status: 500, body: '' }; return undefined; };
    m.voulus = [fait(j('p:0', MARDI, 9)), j('a:1', MARDI + 1, 15)];
    await a.envoyer();
    expect([a.etat, m.faux.site.length]).toEqual(['echec', 0]);
    m.faux.avant = null;
    await a.envoyer();
    expect([a.etat, a.recree, m.vus(), m.faux.contenu.primary.length]).toEqual(['a-jour', true, ['2027-01-13 15:00-15:45 J1 · Cours a:1'], 1]);
  });
  it('introuvable à l\'écriture alors que l\'agenda est toujours dans la liste : panne passagère, jamais un deuxième agenda', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14)];
    await a.envoyer();
    m.voulus = [j('a:1', MARDI, 15)];
    m.faux.avant = (_x, c) => { if (c.includes('/events')) return { status: 404, body: '' }; return undefined; };
    await a.envoyer();
    expect([a.etat, m.faux.site.length, m.minuteurs.length]).toEqual(['echec', 1, 1]);
    m.faux.avant = null;
    m.minuteurs[0]!.f();
    await expect.poll(() => a.etat).toBe('a-jour');
    expect(m.vus()).toEqual(['2027-01-12 15:00-15:45 J1 · Cours a:1']);
  });
  it('restauration : un « ✓ » passé inconnu reste, un J à venir inconnu part, aucun double', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [fait(j('p:0', MARDI, 9)), j('a:1', MARDI + 2, 14), j('x:1', MARDI + 3, 14)];
    await a.envoyer();
    m.t += 24 * 3600_000;
    m.voulus = [j('a:1', MARDI + 2, 14)]; // ancienne copie : ni p, ni x
    await a.charger(true);
    await a.envoyer();
    expect(m.ids()).toEqual(['a:1', 'p:0']);
    await a.envoyer();
    await a.toutVerifier();
    expect(m.ids()).toEqual(['a:1', 'p:0']);
  });
  it('un « ✓ » passé d\'un cours que je supprime dans le site part', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [fait(j('p:0', MARDI, 9)), j('a:1', MARDI + 2, 14)];
    await a.envoyer();
    m.t += 24 * 3600_000;
    m.voulus = [m.voulus[1]!];
    await (await m.neuf()).envoyer();
    expect(m.ids()).toEqual(['a:1']);
  });
  it('données remplacées pendant un envoi : il s\'arrête, puis repart avec la nouvelle liste', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = Array.from({ length: 6 }, (_, k) => j(`a:${k}`, MARDI + k, 14));
    let n = 0;
    m.faux.apres = (x, c) => { if (x === 'POST' && c.endsWith('/events') && ++n === 3) { m.voulus = [j('z:0', MARDI, 14)]; void a.charger(true); } return undefined; };
    await a.envoyer();
    expect([a.etat, m.minuteurs.map((x) => x.ms)]).toEqual(['attente', [OUVERTURE_MS]]);
    await a.envoyer();
    expect(m.ids()).toEqual(['z:0']);
  });
  it('deux appareils : le même agenda et les mêmes événements, sans double', async () => {
    const m = monde(), p = monde(m.faux);
    m.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 16)];
    p.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 17)];
    const [a, b] = [await m.neuf(), await p.neuf()];
    await Promise.all([a.envoyer(), b.envoyer()]);
    m.t += 24 * 3600_000; p.t = m.t; p.voulus = m.voulus;
    await a.toutVerifier();
    await b.toutVerifier();
    const l = m.faux.site.map((x) => x.id!).sort();
    expect(l.map((x) => m.faux.visibles(x).map(objetDe).sort())).toEqual([['a:1', 'b:1'], []]); // créé deux fois au même instant : les deux écrivent dans le même, l'autre est vidé
    expect([a.autres, b.autres]).toEqual([1, 1]);
  });
  it('version stable et version de test : deux agendas, aucune n\'écrit dans celui de l\'autre', async () => {
    const t = monde(), s = monde(t.faux, 'stable');
    t.voulus = [j('a:1', MARDI, 14)]; s.voulus = [j('a:1', MARDI, 15)];
    await (await t.neuf()).envoyer();
    await (await s.neuf()).envoyer();
    s.voulus = [];
    await (await s.neuf()).toutVerifier();
    expect(t.faux.site.map((x) => [x.summary, t.faux.visibles(x.id).length])).toEqual([['Révisions (TEST)', 1], ['Révisions', 0]]);
  });
});

describe('pannes et sécurité', () => {
  it('autre compte : rien de l\'ancien n\'y est cherché ; compte changé en plein envoi : plus rien n\'est écrit', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 16), j('c:1', MARDI, 18)];
    m.faux.apres = (x, c) => { if (x === 'POST' && c.endsWith('/events')) m.compte = 'P2'; return undefined; };
    await a.envoyer();
    expect(m.faux.visibles()).toHaveLength(1);
    m.faux.apres = null;
    m.faux = new FauxAgenda();
    await a.envoyer();
    expect([m.ids(), m.faux.site.length]).toEqual([['a:1', 'b:1', 'c:1'], 1]);
  });
  it('pas de compte, pas prêt ou lecture seule : aucun appel', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14)];
    m.pret = false;
    await a.envoyer(); await a.toutVerifier();
    expect([a.etat, a.manque]).toEqual(['attente', true]);
    m.pret = true; m.compte = null;
    await a.envoyer(); a.prevoir(true);
    expect([m.entetes.length, m.minuteurs.length]).toEqual([0, 0]);
  });
  it('session expirée en plein envoi : une seule attente en file, puis la suite', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 16)];
    m.faux.avant = (x, c) => { if (x === 'POST' && c.endsWith('/events') && m.faux.visibles().length) return { status: 401, body: '' }; return undefined; };
    await a.envoyer(); await a.envoyer(); a.prevoir();
    expect([a.etat, m.file.length, m.faux.visibles().length]).toEqual(['attente-session', 1, 1]);
    m.faux.avant = null; m.jeton = 'neuf';
    await m.file[0]!();
    expect([a.etat, m.ids()]).toEqual(['a-jour', ['a:1', 'b:1']]);
  });
  it('limite de Google : attente croissante ; refus à régler moi-même : dit, jamais réessayé tout seul', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14)];
    let n = 0;
    m.faux.avant = (x) => { if (x === 'POST' && ++n <= 3) return { status: 403, body: JSON.stringify({ error: { code: 403, errors: [{ reason: 'rateLimitExceeded' }] } }) }; return undefined; };
    await a.envoyer(); // création coupée : une seule demande à la fois
    m.t += 3 * 60_000;
    await a.envoyer();
    m.t += 3 * 60_000;
    await a.envoyer();
    m.t += 3 * 60_000;
    await a.envoyer();
    expect([a.etat, m.ids()]).toEqual(['a-jour', ['a:1']]);
    const longues = m.attentes.filter((x) => x > 350);
    expect(longues.length).toBe(0);
    m.voulus = [j('a:1', MARDI, 15)]; n = 0;
    m.faux.avant = (x) => { if (x === 'PUT' && ++n <= 3) return { status: 429, body: '' }; return undefined; };
    await a.envoyer();
    const l = m.attentes.filter((x) => x > 350);
    expect([a.etat, l.length, l[2]! > l[0]!]).toEqual(['a-jour', 3, true]);
    m.voulus = [j('a:1', MARDI, 16)];
    m.faux.avant = () => ({ status: 403, body: JSON.stringify({ error: { code: 403, errors: [{ reason: 'insufficientPermissions' }], details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } }) });
    await a.envoyer(); a.prevoir();
    expect([a.etat, a.erreur!.refus, m.minuteurs.length]).toEqual(['echec', 'autorisation', 0]);
  });
  it('un événement refusé n\'empêche pas les autres ; rien de mes cours, de mes agendas ni du jeton au journal ou dans la ligne gardée', async () => {
    const m = monde(), a = await m.neuf();
    m.voulus = [j('a:1', MARDI, 14), j('b:1', MARDI, 16), j('c:1', MARDI, 18)];
    let n = 0;
    m.faux.avant = (x, c) => { if (x === 'POST' && c.endsWith('/events') && ++n === 2) return { status: 400, body: '{"error":{"message":"Cours b:1"}}' }; return undefined; };
    await a.envoyer();
    expect([m.ids(), a.etat, m.journal.length]).toEqual([['a:1', 'c:1'], 'echec', 1]);
    expect(JSON.stringify(m.journal)).not.toMatch(/Cours [abc]|group\.calendar|jetonsecret/);
    expect(JSON.stringify(m.magasin)).not.toContain('jetonsecret');
    m.faux.avant = null;
    m.minuteurs.at(-1)!.f();
    await expect.poll(() => a.etat).toBe('a-jour');
    expect(m.ids()).toEqual(['a:1', 'b:1', 'c:1']);
  });
  it('une minute après le dernier changement, cinq au plus ; presque tout de suite au retour dans l\'app', async () => {
    const m = monde(), a = await m.neuf();
    a.prevoir();
    expect(m.minuteurs.map((x) => x.ms)).toEqual([DELAI_MS]);
    for (let k = 0; k < 9; k++) { m.t += 30_000; a.prevoir(); }
    expect(m.minuteurs.map((x) => x.ms)).toEqual([30_000]);
    a.prevoir(true);
    expect(m.minuteurs.map((x) => x.ms)).toEqual([OUVERTURE_MS]);
  });
  it('envoi raté, puis retour dans l\'app pendant que l\'agenda se lit encore : la suite part dès que tout est lu, rien n\'est oublié', async () => {
    for (const retour of [true, false]) { // par un retour dans l'app, ou par la reprise prévue
      const m = monde(), a = await m.neuf();
      m.voulus = [j('a:1', MARDI, 14)];
      m.faux.panne = 503;
      await a.envoyer();
      a.prevoir(); // un changement ne remplace pas la reprise prévue
      expect([a.etat, m.minuteurs.map((x) => x.ms)]).toEqual(['echec', [60_000]]);
      m.faux.panne = null;
      if (retour) a.prevoir(true);
      m.pret = false;
      const t = m.minuteurs.pop()!;
      m.t += t.ms;
      t.f();
      expect([a.manque, m.minuteurs.length]).toEqual([true, 0]);
      m.pret = true;
      a.prevoir(); // la lecture est finie
      expect(m.minuteurs).toHaveLength(1);
      m.minuteurs.pop()!.f();
      await expect.poll(() => a.etat).toBe('a-jour');
      expect([m.ids(), a.manque]).toEqual([['a:1'], false]);
    }
  });
  it('jamais un seul envoi hors de l\'agenda du site, quoi qu\'il arrive (parties au hasard)', async () => {
    const DEPART = Number(process.env.DEPART ?? 1), ENVOIS = Number(process.env.ENVOIS ?? 150);
    for (let graine = DEPART; graine < DEPART + ENVOIS; graine++) {
      const tire = hasard(graine), faux = new FauxAgenda(), l = [monde(faux), monde(faux)];
      faux.agendas.push({ id: 'autre@g', summary: 'Révisions (TEST)', accessRole: 'owner' });
      faux.contenu['autre@g'] = [{ id: 'fictif', summary: 'J1 · Cours a:1', start: { date: '2027-01-12' }, end: { date: '2027-01-13' } }];
      const avant = structuredClone([faux.contenu.primary, faux.contenu['autre@g']]);
      const envoyees = new Set<string>(), repondre = faux.repondre.bind(faux);
      faux.repondre = (u, methode, c) => {
        const x = c ? (JSON.parse(c) as EvenementSite) : null, p = x?.extendedProperties?.private;
        if (x?.start?.dateTime) { const [de, a] = [x.start.dateTime, x.end!.dateTime!].map((d) => Number(d.slice(11, 13)) * 60 + Number(d.slice(14, 16))); envoyees.add(`${p![ETIQUETTE.objet]} ${J(x.start.dateTime.slice(0, 10))} ${de}-${a}`); }
        return repondre(u, methode, c);
      };
      faux.remise = (['oui', 'refus', 'sans-effet'] as const)[Math.floor(tire() * 3)]!;
      let calme = false;
      faux.avant = () => { const x = tire(); if (!calme && x < 0.12) return x < 0.05 ? 'reseau' : { status: x < 0.08 ? 503 : x < 0.1 ? 429 : 404, body: '' }; return undefined; };
      faux.apres = () => { if (!calme && tire() < 0.08) return 'reseau'; return undefined; };
      let apps = await Promise.all(l.map((m) => m.neuf()));
      const plan = (jour: number): Voulu[] => Array.from({ length: 7 }, (_, k) => k).filter(() => tire() < 0.75).map((k) => { const v = j(`c${k}:1`, jour + Math.floor(tire() * 4), tire() < 0.3 ? null : 9 + Math.floor(tire() * 10)); return v.jour === jour && tire() < 0.4 ? fait(v, v.heures ? {} : { sansHeure: true }) : v.jour === jour && tire() < 0.2 ? { ...v, commence: true as const } : v; });
      let t = l[0]!.t;
      for (let pas = 0; pas < 12; pas++) {
        const k = tire() < 0.7 ? 0 : 1;
        t += tire() < 0.2 ? 24 * 3600_000 : 5 * 60_000;
        for (const m of l) m.t = t;
        const v = plan(Math.floor((t + 3600_000) / 86_400_000));
        for (const m of l) m.voulus = v;
        const site = faux.site[0];
        if (site && tire() < 0.05) faux.supprimerAgenda(site.id!);
        else if (site && tire() < 0.2) { const x = faux.contenu[site.id!]!, i = Math.floor(tire() * x.length); if (x[i]) x[i] = { ...x[i]!, status: 'cancelled' }; }
        if (tire() < 0.2) apps = await Promise.all(l.map((m) => m.neuf()));
        await apps[k]!.envoyer();
      }
      calme = true;
      for (const m of l) m.t = t + 3 * 24 * 3600_000 - 3600_000;
      const fin = plan(Math.floor((l[0]!.t + 3600_000) / 86_400_000));
      for (const m of l) m.voulus = fin;
      // Ce que Google montrait avant ces derniers envois : un J fait ce jour-là, à une heure, doit la garder.
      // Sauf s'il y est deux fois à cet instant (deux appareils) : le contrôle garde l'un des deux.
      const montres = faux.visibles([...faux.site.map((x) => x.id!)].sort()[0]);
      const prevues = new Map(montres.filter((e) => montres.filter((x) => objetDe(x) === objetDe(e)).length === 1).map((e) => [objetDe(e), e.extendedProperties!.private!.passHeures!]));
      for (const a of [...apps, ...apps]) await a.toutVerifier();
      const site = faux.site.map((x) => x.id!).sort(), voulus = new Set(fin.map((v) => v.objet));
      expect([faux.contenu.primary, faux.contenu['autre@g']], `partie ${graine}`).toEqual(avant);
      // Le premier contient chaque J une seule fois, comme il doit être (seuls des « ✓ » passés, oubliés par une fermeture, peuvent rester en plus).
      const dedans = faux.visibles(site[0]).map((e) => lireEnvoye(e.start?.dateTime && !/[+]/.test(e.start.dateTime) ? { ...e, start: { ...e.start, dateTime: `${e.start.dateTime}+01:00` }, end: { ...e.end, dateTime: `${e.end!.dateTime}+01:00` } } : e, 'test')!);
      for (const x of site.slice(1)) expect(faux.visibles(x), `partie ${graine}`).toEqual([]);
      expect(new Set(dedans.map((e) => e.v.objet)).size, `partie ${graine}`).toBe(dedans.length);
      for (const v of fin) if (!dedans.some((e) => e.v.objet === v.objet)) throw new Error(`partie ${graine} : ${v.objet} manque ; ${apps.map((a) => `${a.etat} ${a.erreur?.message}`)} ; ${faux.remise}`);
      // Un J fait est à son heure à lui, ou à des heures déjà envoyées pour lui ce jour-là, si sa séance n'était pas finie avant.
      for (const v of fin) {
        const e = dedans.find((x) => x.v.objet === v.objet)!, h = e.v.heures;
        const [, le, de] = /^(\S+) (\d+)-/.exec(prevues.get(v.objet) ?? '') ?? [];
        if ((v.fait || v.commence) && le && J(le) === v.jour && !(v.fait && v.heures && v.heures.fin < Number(de))) expect(h && `${le} ${h.debut}-${h.fin}`, `partie ${graine} ${v.objet}`).toBe(prevues.get(v.objet));
        const garde = (v.fait || v.commence) && h && envoyees.has(`${v.objet} ${v.jour} ${h.debut}-${h.fin}`) && !(v.fait && v.heures && v.heures.fin < h.debut);
        expect(pareil(e, garde ? { ...v, heures: h } : v), `partie ${graine} ${v.objet}`).toBe(true);
      }
      // Et plus rien ne bouge : contrôle, « Tout vérifier », app rouverte, sur les deux appareils.
      const ecrites = faux.ecritures.length;
      for (const a of [...apps, ...(await Promise.all(l.map((m) => m.neuf())))]) { await a.envoyer(); await a.toutVerifier(); }
      expect(faux.ecritures.length, `partie ${graine}`).toBe(ecrites);
      for (const e of dedans) if (!voulus.has(e.v.objet)) expect(e.v.fait && e.v.jour < Math.floor(l[0]!.t / 86_400_000) + 1, `partie ${graine} ${e.v.objet}`).toBe(true);
      expect(faux.ecritures.every((x) => /\/calendars$|\/calendars\/site\d/.test(x))).toBe(true);
    }
  }, 120_000);
  it('étiquette privée sur chaque événement, et une seule fonction qui appelle Google', () => {
    expect((corps(j('a:1', MARDI, 14), 'test').extendedProperties as { private: unknown }).private).toEqual({ [ETIQUETTE.version]: 'test', [ETIQUETTE.type]: 'j', [ETIQUETTE.objet]: 'a:1', passHeures: '2027-01-12 840-885' });
    expect((corps(j('a:1', MARDI, null), 'test').extendedProperties as { private: unknown }).private).toMatchObject({ passHeures: '2027-01-12 journee' });
    const source = readFileSync('src/services/envoiAgenda.ts', 'utf8');
    expect(source.match(/\.fetch\(/g)).toHaveLength(1);
    expect(source).not.toMatch(/PATCH|'DELETE', `?calendars[`']|calendars\/primary/);
  });
});
