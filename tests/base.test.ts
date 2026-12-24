import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { MAGASINS, NOMS_MAGASINS } from '../src/domain/classement';
import { BaseLocale, ErreurBase, VERSION_BASE } from '../src/services/base';
import { baseVersion4, donneesEtape12 } from './aides/base4';

const neuve = (nom = 'revision-pass', idb = new IDBFactory()) => ({ idb, base: new BaseLocale(nom, idb) });

describe('base du navigateur (IndexedDB)', () => {
  it('crée un magasin par type de donnée classé, et un seul', async () => {
    const { idb, base } = neuve();
    await base.ouvrir();
    const db = await new Promise<IDBDatabase>((ok) => { const r = idb.open('revision-pass'); r.onsuccess = () => ok(r.result); });
    expect([...db.objectStoreNames].sort()).toEqual([...NOMS_MAGASINS].sort());
  });

  it('base de l\'étape 3 (version 1) : les nouveaux magasins s\'ajoutent, rien de ce qui existait n\'est perdu', async () => {
    const idb = new IDBFactory();
    const anciens = NOMS_MAGASINS.filter((n) => n !== 'fichiers-drive' && n !== 'secrets');
    await new Promise<void>((ok) => {
      const r = idb.open('revision-pass', 1);
      r.onupgradeneeded = () => { for (const n of anciens) r.result.createObjectStore(n, { keyPath: 'id' }); };
      r.onsuccess = () => { const t = r.result.transaction(['flashcards'], 'readwrite'); t.objectStore('flashcards').put({ id: 'f1', r: 'Recto' }); t.oncomplete = () => { r.result.close(); ok(); }; };
    });
    const base = new BaseLocale('revision-pass', idb);
    expect(await base.lireTout('flashcards')).toEqual([{ id: 'f1', r: 'Recto' }]);
    await base.ecrire([{ store: 'fichiers-drive', put: { id: 'd1' } }, { store: 'secrets', put: { id: 'cle-ia', valeur: 'x' } }]);
    expect((await base.lireTout('fichiers-drive')).length).toBe(1);
    expect((await base.lireMeta()).revisionLocale).toBe(1); // « secrets » (jamais sauvegardé) ne compte pas comme une modification à envoyer
  });

  it('base de l\'étape 5 (version 2) : « generations » s\'ajoute ; ses lignes gardées dans « inconnus » y reviennent, le reste ne bouge pas', async () => {
    const idb = new IDBFactory();
    await new Promise<void>((ok) => {
      const r = idb.open('revision-pass', 2);
      r.onupgradeneeded = () => { for (const n of NOMS_MAGASINS.filter((x) => x !== 'generations')) r.result.createObjectStore(n, { keyPath: 'id' }); };
      r.onsuccess = () => {
        const t = r.result.transaction(['flashcards', 'inconnus'], 'readwrite');
        t.objectStore('flashcards').put({ id: 'f1', r: 'Recto' });
        t.objectStore('inconnus').put({ id: 'contenu:generations', fichier: 'contenu', nom: 'generations', lignes: [{ id: 'bca:1', faites: [] }] });
        t.objectStore('inconnus').put({ id: 'contenu:futur', fichier: 'contenu', nom: 'futur', lignes: [{ id: 'z' }] });
        t.oncomplete = () => { r.result.close(); ok(); };
      };
    });
    const base = new BaseLocale('revision-pass', idb);
    expect(await base.lireTout('generations')).toEqual([{ id: 'bca:1', faites: [] }]);
    expect((await base.lireTout('inconnus')).map((x) => x.id)).toEqual(['contenu:futur']);
    expect(await base.lireTout('flashcards')).toEqual([{ id: 'f1', r: 'Recto' }]);
  });

  it('base de l\'étape 9 (version 3) : « seances » s\'ajoute, les cartes et les réglages ne bougent pas', async () => {
    const idb = new IDBFactory();
    const avant = { flashcards: { id: 'f1', recto: 'Question fictive', etat: 'active' }, reglages: { id: 'flashcards', valeur: { detail: 3 } }, generations: { id: 'bca:1', faites: [1] } };
    await new Promise<void>((ok) => {
      const r = idb.open('revision-pass', 3);
      r.onupgradeneeded = () => { for (const n of NOMS_MAGASINS.filter((x) => x !== 'seances')) r.result.createObjectStore(n, { keyPath: 'id' }); };
      r.onsuccess = () => {
        const t = r.result.transaction(Object.keys(avant), 'readwrite');
        for (const [n, l] of Object.entries(avant)) t.objectStore(n).put(l);
        t.oncomplete = () => { r.result.close(); ok(); };
      };
    });
    const base = new BaseLocale('revision-pass', idb);
    expect(await base.lireTout('seances')).toEqual([]);
    for (const [n, l] of Object.entries(avant)) expect(await base.lireTout(n)).toEqual([l]);
    expect((await base.lireMeta()).revisionLocale).toBe(0); // rien à renvoyer : aucune donnée changée
  });

  it('base de l\'étape 12 (version 4), remplie : les deux magasins du placement s\'ajoutent, tout le reste est identique', async () => {
    const idb = new IDBFactory();
    const nouveaux = ['placements', 'agenda-lu'];
    const avant = donneesEtape12();
    await baseVersion4(idb, 'revision-pass', avant);
    const base = new BaseLocale('revision-pass', idb);
    for (const n of nouveaux) expect(await base.lireTout(n)).toEqual([]);
    for (const [n, l] of Object.entries(avant)) expect(await base.lireTout(n)).toEqual([...l].sort((a, b) => String(a.id).localeCompare(String(b.id))));
    expect((await base.lireMeta()).revisionLocale).toBe(0); // rien à renvoyer
    await base.ecrire([{ store: 'placements', put: { id: 'plan:1' } }]);
    expect((await base.lireMeta()).revisionLocale).toBe(0); // un plan ne compte jamais comme une modification à sauvegarder
    expect(Object.keys((await base.instantane()).tables).filter((n) => nouveaux.includes(n))).toEqual([]);
    // Une ancienne version du site ne peut plus ouvrir cette base en écriture : elle le dit (test « format plus récent » plus bas).
    await expect(new Promise((ok, ko) => { const r = idb.open('revision-pass', 4); r.onsuccess = ok; r.onerror = () => ko(r.error); })).rejects.toMatchObject({ name: 'VersionError' });
  });

  it('copie d\'une ligne sous un autre identifiant, lue dans la transaction ; sans ligne, rien', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'niveaux-cartes', put: { id: 'a', h: [[1, 4, 7]] } }]);
    await base.ecrire([{ store: 'niveaux-cartes', put: { id: 'a', h: [[1, 4, 7], [8, 4, 18]] } }, { store: 'niveaux-cartes', copier: 'a', sous: 'b' }, { store: 'niveaux-cartes', copier: 'absente', sous: 'c' }]);
    expect(await base.lireTout('niveaux-cartes')).toEqual([{ id: 'a', h: [[1, 4, 7], [8, 4, 18]] }, { id: 'b', h: [[1, 4, 7], [8, 4, 18]] }]);
  });

  it('vérification avant d\'écrire : si la ligne a changé entre-temps, rien n\'est écrit, pas même une autre ligne du bloc', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'seances', id: 's', attendu: null }, { store: 'seances', put: { id: 's', n: 1 } }]);
    await base.ecrire([{ store: 'seances', id: 's', attendu: { id: 's', n: 1 } }, { store: 'seances', put: { id: 's', n: 2 } }]);
    const e = await base.ecrire([{ store: 'reponses', put: { id: 'r' } }, { store: 'seances', id: 's', attendu: { id: 's', n: 1 } }]).catch((x: unknown) => x);
    expect((e as ErreurBase).code).toBe('modifie');
    expect(await base.lireTout('reponses')).toEqual([]);
    const { revisionLocale, versionContenu } = await base.lireMeta();
    await base.ecrire([{ store: 'flashcards', id: 'f', attendu: null }]); // vérifier n'est pas modifier
    expect(await base.lireMeta()).toMatchObject({ revisionLocale, versionContenu });
  });

  it('une action écrit tout ce qu\'elle modifie en UNE transaction : si une partie échoue, rien n\'est écrit', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'flashcards', put: { id: 'f1' } }]);
    await expect(base.ecrire([{ store: 'flashcards', put: { id: 'f2' } }, { store: 'reponses', put: { sansId: true } }])).rejects.toThrow();
    expect((await base.lireTout('flashcards')).map((x) => x.id)).toEqual(['f1']); // f2 n'a pas été écrit à moitié
  });

  it('chaque modification augmente le compteur de révision ; « contenu » et « traits » ont leur propre version', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'reponses', put: { id: 'r1' } }]);
    await base.ecrire([{ store: 'flashcards', put: { id: 'f1' } }, { store: 'reponses', put: { id: 'r2' } }]);
    await base.ecrire([{ store: 'traits', put: { id: 't1' } }]);
    const m = await base.lireMeta();
    expect(m.revisionLocale).toBe(3);
    expect(m.versionContenu).toBe(1);
    expect(m.versionTraits).toBe(1);
  });

  it('une écriture dans un magasin « jamais » ou « recréable » ne compte pas comme une modification à sauvegarder', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'cache-images', put: { id: 'c' } }, { store: 'avant-migration', put: { id: 'x' } }]);
    expect((await base.lireMeta()).revisionLocale).toBe(0);
  });

  it('connexion perdue pendant une écriture : la base est rouverte, l\'écriture refaite en entier, rien n\'est perdu ni écrit deux fois', async () => {
    const { idb, base } = neuve();
    await base.ecrire([{ store: 'reponses', put: { id: 'r0' } }]);
    // simule le bug de Safari : la connexion est perdue, la première transaction lève « Connection to Indexed Database server lost »
    const interne = base as unknown as { db: IDBDatabase };
    const vraie = interne.db.transaction.bind(interne.db);
    let echecs = 0;
    interne.db.transaction = ((...a: Parameters<IDBDatabase['transaction']>) => {
      if (echecs++ === 0) throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
      return vraie(...a);
    }) as IDBDatabase['transaction'];
    await base.ecrire([{ store: 'reponses', put: { id: 'r1' } }]);
    expect((await base.lireTout('reponses')).map((x) => x.id).sort()).toEqual(['r0', 'r1']);
    expect((await base.lireMeta()).revisionLocale).toBe(2); // comptée une seule fois
    void idb;
  });

  it('une action déjà appliquée avant la coupure n\'est pas appliquée deux fois (même identifiant d\'opération)', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'reponses', put: { id: 'r1' } }], 'op-1');
    await base.ecrire([{ store: 'reponses', put: { id: 'r1' } }], 'op-1');
    expect((await base.lireMeta()).revisionLocale).toBe(1);
  });

  it('la perte de connexion est aussi rattrapée pour une erreur InvalidStateError', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'reponses', put: { id: 'r0' } }]);
    const interne = base as unknown as { db: IDBDatabase };
    const vraie = interne.db.transaction.bind(interne.db);
    let n = 0;
    interne.db.transaction = ((...a: Parameters<IDBDatabase['transaction']>) => { if (n++ === 0) throw new DOMException('closing', 'InvalidStateError'); return vraie(...a); }) as IDBDatabase['transaction'];
    expect((await base.lireTout('reponses')).length).toBe(1);
  });

  it('une base d\'un format plus récent n\'est pas ouverte en écriture : message clair, jamais d\'écran blanc', async () => {
    const idb = new IDBFactory();
    await new Promise<void>((ok) => { const r = idb.open('revision-pass', VERSION_BASE + 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => { r.result.close(); ok(); }; });
    const base = new BaseLocale('revision-pass', idb);
    const e = await base.ouvrir().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurBase);
    expect((e as ErreurBase).code).toBe('base-trop-recente');
    expect(base.lectureSeule).toContain('Mets à jour le site');
    await expect(base.ecrire([{ store: 'reponses', put: { id: 'r' } }])).rejects.toThrow(/Mets à jour le site/);
  });

  it('versionchange : l\'ancienne version ferme sa connexion et prévient ; la base se rouvre ensuite', async () => {
    const { idb, base } = neuve();
    await base.ouvrir();
    const evts: string[] = [];
    base.surEvenement((e) => evts.push(e));
    await new Promise<void>((ok) => { const r = idb.open('revision-pass', VERSION_BASE + 1); r.onsuccess = () => { r.result.close(); ok(); }; });
    expect(evts).toContain('versionchange');
  });

  it('place insuffisante : on vide d\'abord ce qui est « recréable », jamais les données sauvegardées', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'cache-images', put: { id: 'img' } }, { store: 'cache-pdf', put: { id: 'pdf' } }, { store: 'index-drive', put: { id: 'i' } }]);
    await base.ecrire([{ store: 'reponses', put: { id: 'r0' } }]);
    const interne = base as unknown as { db: IDBDatabase };
    const vraie = interne.db.transaction.bind(interne.db);
    let n = 0;
    interne.db.transaction = ((...a: Parameters<IDBDatabase['transaction']>) => { const stores = a[0]; if (Array.isArray(stores) && stores.includes('reponses') && n++ === 0) throw new DOMException('quota', 'QuotaExceededError'); return vraie(...a); }) as IDBDatabase['transaction'];
    await base.ecrire([{ store: 'reponses', put: { id: 'r1' } }]);
    expect((await base.lireTout('reponses')).length).toBe(2);
    expect(await base.lireTout('cache-images')).toEqual([]);
    expect(await base.lireTout('cache-pdf')).toEqual([]);
    expect(await base.lireTout('index-drive')).toEqual([]);
  });

  it('suppression : l\'élément part dans la corbeille (en une transaction), se restaure, et n\'est effacé pour de bon qu\'après 30 jours', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'flashcards', put: { id: 'f1', r: 'recto' } }]);
    const t0 = Date.parse('2026-12-01T00:00:00Z');
    await base.ecrire([{ vers: 'corbeille', magasin: 'flashcards', id: 'f1', date: t0 }]);
    expect(await base.lireTout('flashcards')).toEqual([]);
    expect((await base.lireTout('corbeille'))[0]).toMatchObject({ id: 'flashcards:f1', magasin: 'flashcards', idOrigine: 'f1', enregistrement: { id: 'f1', r: 'recto' } });
    expect(await base.purgerCorbeille(t0 + 29 * 86_400_000)).toBe(0);
    expect(await base.restaurerDeCorbeille('flashcards:f1')).toBe(true);
    expect(await base.lireTout('corbeille')).toEqual([]);
    expect((await base.lireTout('flashcards'))[0]).toMatchObject({ id: 'f1', r: 'recto' });
    await base.ecrire([{ vers: 'corbeille', magasin: 'flashcards', id: 'f1', date: t0 }]);
    expect(await base.purgerCorbeille(t0 + 31 * 86_400_000)).toBe(1);
    expect(await base.lireTout('corbeille')).toEqual([]);
  });

  it('remplacer la sauvegarde en un bloc conserve les octets des images déjà présentes', async () => {
    const { base } = neuve();
    await base.ecrire([{ store: 'images-ajoutees', put: { id: 'abc', octets: new Uint8Array([1, 2, 3]).buffer } }, { store: 'flashcards', put: { id: 'vieille' } }]);
    await base.remplacerSauvegarde({ 'images-ajoutees': [{ id: 'abc' }], flashcards: [{ id: 'neuve' }] }, [], { revisionLocale: 9 });
    expect((await base.lireTout('flashcards')).map((x) => x.id)).toEqual(['neuve']);
    expect(new Uint8Array((await base.lireTout('images-ajoutees'))[0]!.octets as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect((await base.lireMeta()).revisionLocale).toBe(9);
  });

  it('classement : les magasins « sauvegarde » comptent, les autres non', () => {
    expect(MAGASINS.meta.classe).toBe('jamais');
  });
});
