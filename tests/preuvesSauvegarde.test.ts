// Cahier, section 2.3 bis, point 10 : preuves qui manquaient (audit complémentaire). Le code était juste ; ces tests échouent si l'une de ces
// protections disparaît un jour.
import { describe, expect, it } from 'vitest';
import { metaParDefaut } from '../src/services/base';
import { IDBFactory } from 'fake-indexeddb';
import { decompresser } from '../src/domain/empreintes';
import { espaceDe } from '../src/domain/espace';
import { baseVersion4, donneesEtape12 } from './aides/base4';
import { agir, ids, jeu, Monde } from './aides/monde';

const reponse = (id: string) => ({ store: 'reponses', put: { id, question: 'q0' } });
const jour = 86_400_000;

describe('une recherche en échec n\'est jamais « rien trouvé »', () => {
  // Projet Google changé : les étiquettes sont invisibles, la sauvegarde ne se retrouve que par son nom.
  for (const quoi of ['du fichier « contenu »', 'de tous les fichiers', 'du dossier'] as const) it(`recherche par nom ${quoi} coupée : le site attend, il ne demande pas si c'est ma première utilisation et n'envoie rien`, async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const cible = { 'du fichier « contenu »': /contenu/, 'de tous les fichiers': /contenu|traits|progression/, 'du dossier': /Sauvegardes/ }[quoi];
    for (const f of m.drive.fichiers.values()) f.proprietaire = 'ancien';
    const b = m.contexte('B');
    let refus = 0;
    b.fetchHook = async (u, _i, suite) => {
      const q = new URL(u).searchParams.get('q') ?? '';
      if (/^name = /.test(q) && cible.test(q)) { refus++; throw new TypeError('coupé'); }
      return suite();
    };
    const debut = m.drive.journal.length;
    await b.sauv.demarrer();
    expect(refus).toBeGreaterThan(0);
    expect(b.sauv.phase).toBe('recherche-echec');
    expect(m.drive.journal.slice(debut).filter((j) => j.methode !== 'GET')).toEqual([]);
    b.fetchHook = null;
    await b.sauv.reprendre();
    expect(b.sauv.phase).toBe('proposition'); // réseau revenu : la sauvegarde est retrouvée et proposée
    expect(b.sauv.proposition?.apercu.comptes.reponses).toBe(6);
  });
});

describe('les trois fichiers de la sauvegarde doivent s\'accorder', () => {
  // Le fichier « contenu » du Drive est revenu à une ancienne version : la progression parle de cartes qu'il n'a plus.
  const desaccorder = async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const contenu = m.drive.courants().find((f) => f.appProperties.fi === 'contenu')!;
    const ancien = contenu.contenu!;
    return { m, a, revenir: () => { contenu.contenu = ancien; } };
  };
  it('appareil neuf : la sauvegarde désaccordée n\'est ni proposée ni restaurée, et rien n\'est envoyé par-dessus', async () => {
    const { m, a, revenir } = await desaccorder();
    await agir(a, [{ store: 'flashcards', put: { id: 'neuve', r: 'r', v: 'v' } }, reponse('sur-neuve')]);
    await a.sauv.envoyerMaintenant();
    revenir();
    const b = m.contexte('B');
    const debut = m.drive.journal.length;
    await b.sauv.demarrer();
    expect(b.sauv.message).toContain('« contenu » de la sauvegarde est plus ancien');
    expect(['pret', 'proposition']).not.toContain(b.sauv.phase);
    expect(b.sauv.proposition).toBeNull();
    expect(await ids(b, 'reponses')).toEqual([]);
    expect(m.drive.journal.slice(debut).filter((j) => j.methode !== 'GET')).toEqual([]);
  });
  it('mise à jour depuis l\'autre appareil : refusée, mes données restent telles quelles', async () => {
    const { m, a, revenir } = await desaccorder();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    const avant = await b.base.instantane();
    await agir(a, [{ store: 'flashcards', put: { id: 'neuve', r: 'r', v: 'v' } }, reponse('sur-neuve')]);
    await a.sauv.envoyerMaintenant();
    revenir();
    await b.sauv.reprendre();
    expect(b.sauv.message).toContain('« contenu » de la sauvegarde est plus ancien');
    expect((await b.base.instantane()).tables).toEqual(avant.tables);
  });
  it('copie de sécurité désaccordée : la restaurer est refusé, mes données restent telles quelles', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('premiere');
    m.ms += 60_000;
    await agir(a, [{ store: 'flashcards', put: { id: 'neuve', r: 'r', v: 'v' } }, reponse('sur-neuve')]);
    await a.sauv.envoyerMaintenant();
    await a.sauv.creerCopieNommee('deuxieme');
    const copies = (await a.sauv.listerCopies()).filter((c) => c.genre === 'nommee');
    expect(copies).toHaveLength(2);
    const [r1, r2] = copies.map((c) => [...m.drive.fichiers.values()].find((f) => f.parents.includes(c.id) && f.appProperties.fi === 'contenu')!).sort((x, y) => Number(x.appProperties.rv) - Number(y.appProperties.rv));
    r2!.contenu = r1!.contenu;
    const avant = await a.base.instantane();
    expect(await a.sauv.restaurerCopie(r2!.parents[0]!)).toBe(false);
    expect((await a.base.instantane()).tables).toEqual(avant.tables);
  });
});

describe('copie « Avant la version » : toujours faite AVANT le changement de format', () => {
  for (const enLigne of [true, false]) it(enLigne ? 'sur le Drive' : 'hors connexion, gardée dans l\'iPad', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await a.base.ecrireMeta({ formatDonnees: 0 }); // données d'un ancien format
    const b = m.recharger(a, 'v2');
    b.etat.enLigne = enLigne;
    const etapes: string[] = [];
    const [ecrire, ecrireMeta] = [b.base.ecrire.bind(b.base), b.base.ecrireMeta.bind(b.base)];
    b.base.ecrire = async (ops, ...r) => { if (ops.some((o) => 'store' in o && o.store === 'avant-migration')) etapes.push('copie'); return ecrire(ops, ...r); };
    b.base.ecrireMeta = async (p) => { if (p.formatDonnees !== undefined) etapes.push('migration'); return ecrireMeta(p); };
    b.fetchHook = async (_u, i, suite) => { if (i?.method === 'POST') etapes.push('copie'); return suite(); };
    await b.sauv.demarrer();
    expect(etapes.filter((e, i) => e !== etapes[i - 1])).toEqual(['copie', 'migration']);
    expect((await b.base.lireMeta()).formatDonnees).toBeGreaterThan(0);
  });
});

describe('base de l\'étape 12 (version 4) ouverte par l\'étape 13', () => {
  for (const enLigne of [true, false]) it(enLigne ? 'copie sur le Drive' : 'hors connexion, copie dans l\'iPad', async () => {
    const m = new Monde();
    const idb = new IDBFactory();
    const avant = donneesEtape12();
    await baseVersion4(idb, espaceDe('stable').nomBase, avant, { ...metaParDefaut(), derniereVersionVue: 'etape12', premiereConfirmee: true, revisionLocale: 7, ...(enLigne ? {} : { revisionEnvoyee: 6 }) }); // hors ligne : ce navigateur a déjà envoyé sa sauvegarde
    const c = m.contexte('A', { idb, build: 'etape13' });
    c.etat.enLigne = enLigne;
    const etapes: string[] = [];
    const ecrire = c.base.ecrire.bind(c.base);
    c.base.ecrire = async (ops, ...r) => { for (const o of ops) if ('store' in o) etapes.push(o.store); return ecrire(ops, ...r); };
    await c.sauv.demarrer();
    const tables = enLigne
      ? Object.assign({}, ...await Promise.all((await c.sauv.listerCopies()).filter((x) => x.nom.includes('Avant la version')).flatMap((x) => [...m.drive.fichiers.values()].filter((f) => f.parents.includes(x.id) && f.appProperties.fi)
        .map(async (f) => (JSON.parse(new TextDecoder().decode(await decompresser(f.contenu!))) as { tables: Record<string, unknown[]> }).tables)))) as Record<string, unknown[]>
      : (await c.base.lireTout('avant-migration'))[0]!.tables as Record<string, unknown[]>;
    const range = (l: unknown[]): unknown[] => [...(l as { id: string }[])].sort((a, b) => a.id.localeCompare(b.id));
    for (const [n, l] of Object.entries(avant)) expect(range(tables[n]!), n).toEqual(range(l)); // la copie a tout
    for (const [n, l] of Object.entries(avant)) expect(range(await c.base.lireTout(n)), n).toEqual(range(l)); // et rien n'a changé
    expect(etapes.filter((s) => s in avant)).toEqual([]); // aucune donnée réécrite en ouvrant
  });
});

describe('version stable et version de test sur le même Drive : chacune ne voit que ses fichiers', () => {
  it('dossier, fichiers courants et copies restent séparés, dans les deux sens', async () => {
    const m = new Monde();
    const de = (ed: string) => [...m.drive.fichiers.values()].filter((f) => f.appProperties.ed === ed);
    const stable = m.contexte('S', { edition: 'stable' });
    await agir(stable, jeu(2));
    await stable.sauv.demarrer();
    await stable.sauv.creerCopieNommee('stable');
    const avant = structuredClone(de('stable'));
    const test = m.contexte('T', { edition: 'test' });
    await agir(test, jeu(3, 't'));
    await test.sauv.demarrer();
    expect(test.sauv.phase).toBe('pret'); // la sauvegarde de la version stable ne lui est pas proposée
    const idsStables = new Set(avant.map((f) => f.id));
    expect((await test.sauv.listerCopies()).filter((c) => idsStables.has(c.id))).toEqual([]);
    await test.sauv.creerCopieNommee('test');
    for (let k = 0; k < 40; k++) { m.ms += jour; await agir(test, [reponse(`t${k}`)]); await test.sauv.envoyerMaintenant(); } // assez de jours pour que ses copies les plus anciennes partent
    expect(de('stable')).toEqual(avant); // rien de la version stable n'a changé, ni ses copies
    expect([...m.drive.fichiers.values()].filter((f) => f.appProperties.ed !== 'stable' && f.parents.some((p) => idsStables.has(p)))).toEqual([]);
    expect((await stable.sauv.listerCopies()).filter((c) => c.genre === 'nommee')).toHaveLength(1);
    const copiesTest = new Set((await test.sauv.listerCopies()).map((c) => c.id));
    expect((await stable.sauv.listerCopies()).some((c) => copiesTest.has(c.id))).toBe(false);
  });
});

describe('magasin « meta » : suivi technique de cet appareil, jamais sauvegardé', () => {
  // Une donnée à moi (réglage, note, résultat…) rangée ici serait perdue au premier changement d'appareil. Toute nouvelle clé fait échouer ce
  // test : la ranger dans un magasin sauvegardé (src/domain/classement.ts), ou l'ajouter ici si elle ne sert vraiment qu'à cet appareil.
  const TECHNIQUES = [
    'revisionLocale', 'revisionEnvoyee', 'versionContenu', 'versionTraits', 'contenuEnvoye', 'traitsEnvoyes', 'formatDonnees', 'ctx', // numéros de version
    'derniereVersionVue', 'premiereConfirmee', 'restaurationEnCours', 'copieVersionEnAttente', 'dernierOp', 'serieVue', // où en est la sauvegarde
    'comptesDernierDrive', 'suiviDernierDrive', 'idsDrive', 'derniereSauvegarde', 'dernierEnvoiTraits', 'imagesEnvoyees', 'misDeCote', 'alertesVues', // état du Drive vu d'ici
    'soirs', 'derniereVerification', // tâches du soir de cet appareil
  ];
  it('aucune clé qui ne soit connue et technique', () => {
    expect(Object.keys(metaParDefaut()).sort()).toEqual([...TECHNIQUES].sort());
  });
});
