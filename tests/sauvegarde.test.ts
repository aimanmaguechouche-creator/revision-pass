// Tests obligatoires de la section 2.3 bis (point 10) : la sauvegarde elle-même, sur un faux Drive et de fausses bases.
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { agir, ids, jeu, Monde, nonGet } from './aides/monde';

const lireJson = (m: Monde, nom: string): { rev: number; tables: Record<string, { id: string }[]>; version: number } => {
  const f = m.drive.parNom(nom).find((x) => x.appProperties.ty === 'courant');
  return JSON.parse(gunzipSync(f!.contenu!).toString('utf8'));
};
const N = (f: string, ed = 'stable') => `Révision PASS — ${f} (${ed}).json.gz`;

describe('démarrage : verrou, première utilisation, restauration', () => {
  it('première utilisation : rien n\'est créé tant que je n\'ai pas répondu, puis les trois fichiers sont créés avec leurs propriétés', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await a.sauv.demarrer();
    expect(a.sauv.phase).toBe('question-premiere');
    expect(nonGet(m.drive)).toEqual([]); // la recherche n'a rien écrit
    expect(a.sauv.indicateur().etat).toBe('attente');
    await a.sauv.confirmerPremiereUtilisation();
    expect(a.sauv.phase).toBe('pret');
    const c = m.drive.courants();
    expect(c.map((f) => f.name).sort()).toEqual([N('contenu'), N('progression'), N('traits')].sort());
    for (const f of c) expect(f.appProperties).toMatchObject({ app: 'pass', ed: 'stable', ty: 'courant', rv: '0', fm: '1' });
    expect(m.drive.parNom('Révision PASS — Sauvegardes')).toHaveLength(1);
    expect(a.sauv.indicateur()).toEqual({ etat: 'ok', libelle: expect.stringContaining('Tout est sauvegardé') });
  });

  it('base locale vide + sauvegarde sur Drive : la restauration est proposée, RIEN n\'est écrasé, puis tout revient', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(4));
    await a.sauv.demarrer();
    expect(a.sauv.phase).toBe('pret');
    const avant = m.drive.courants().map((f) => Buffer.from(f.contenu!).toString('base64'));
    const nb = m.drive.journal.length;
    // l'iPad perd sa base (Safari) : base vide, sauvegarde toujours sur Drive
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('proposition');
    expect(b.sauv.proposition?.apercu.comptes).toMatchObject({ flashcards: 8, lignes: 4, reponses: 12 });
    expect(nonGet(m.drive, nb)).toEqual([]); // aucun envoi : la base vide n'a rien écrasé
    expect(m.drive.courants().map((f) => Buffer.from(f.contenu!).toString('base64'))).toEqual(avant);
    expect(b.sauv.indicateur().etat).toBe('attente');
    await b.sauv.restaurerProposition();
    expect(b.sauv.phase).toBe('pret');
    expect(await ids(b, 'flashcards')).toEqual(await ids(a, 'flashcards'));
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses'));
    expect(await ids(b, 'lignes')).toEqual(await ids(a, 'lignes'));
    expect(m.drive.courants().map((f) => Buffer.from(f.contenu!).toString('base64'))).toEqual(avant); // rien n'a été renvoyé non plus
    expect(b.sauv.indicateur().etat).toBe('ok');
    // la question « première utilisation » n'a jamais été posée
    expect((await b.base.lireMeta()).premiereConfirmee).toBe(true);
  });

  it('recherche en échec (réseau coupé, jeton expiré, mauvais compte) : aucune sauvegarde vide créée, le site attend', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const nb = m.drive.journal.length;

    // réseau coupé
    const r = m.contexte('reseau');
    m.drive.avant.push(() => 'reseau');
    await r.sauv.demarrer();
    expect(['recherche-echec', 'attente-connexion']).toContain(r.sauv.phase);
    expect(r.sauv.phase).not.toBe('pret');
    expect(r.sauv.phase).not.toBe('question-premiere'); // une erreur ne permet jamais de conclure qu'il n'y a pas de sauvegarde
    m.drive.avant.length = 0;
    // jeton expiré côté Google (401)
    const j = m.contexte('jeton');
    m.drive.jetonValide = false;
    await j.sauv.demarrer();
    expect(j.sauv.phase).not.toBe('pret');
    expect(j.sauv.phase).not.toBe('question-premiere');
    expect(j.etat.sessionsExpirees).toBe(1);
    m.drive.jetonValide = true;
    // mauvais compte
    const c = m.contexte('compte');
    c.etat.google = 'mauvais-compte';
    await c.sauv.demarrer();
    expect(c.sauv.blocage?.code).toBe('mauvais-compte');
    expect(c.sauv.blocage?.message).toBe('Mauvais compte Google. Reconnecte-toi avec moi@gmail.com.');
    expect(c.sauv.indicateur()).toEqual({ etat: 'bloquee', libelle: 'Sauvegarde bloquée — toucher pour voir' });
    // dans tous les cas : aucune écriture sur le Drive
    expect(nonGet(m.drive, nb)).toEqual([]);
    expect(await ids(r, 'lignes')).toEqual([]);
    // le réseau revient : la sauvegarde est retrouvée (et proposée)
    await r.sauv.reprendre();
    expect(r.sauv.phase).toBe('proposition');
  });

  it('sauvegardes trouvées seulement dans la corbeille de Drive : proposées, puis sorties de la corbeille, jamais la question « première utilisation »', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const dossier = m.drive.parNom('Révision PASS — Sauvegardes')[0]!;
    dossier.trashed = true; // le dossier est à la corbeille : ses fichiers aussi
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('proposition');
    expect(b.sauv.proposition?.apercu.corbeille).toBe(true);
    await b.sauv.restaurerProposition();
    expect(dossier.trashed).toBe(false);
    expect(b.sauv.phase).toBe('pret');
    expect(await ids(b, 'lignes')).toEqual(['l0', 'l1']);
  });

  it('dossier de sauvegardes mis à la corbeille alors que ce navigateur a des données : envoi bloqué, proposition de le sortir', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    m.drive.parNom('Révision PASS — Sauvegardes')[0]!.trashed = true;
    await agir(a, [{ store: 'reponses', put: { id: 'rx', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('dossier-corbeille');
    expect(a.sauv.blocage?.action).toBe('sortir-corbeille');
    await a.sauv.sortirDeLaCorbeille();
    expect(a.sauv.blocage).toBeNull();
    expect(m.drive.parNom('Révision PASS — Sauvegardes')[0]!.trashed).toBe(false);
    expect(lireJson(m, N('progression')).tables.reponses!.map((r) => r.id)).toContain('rx');
  });
});

describe('fichiers abîmés, format plus récent', () => {
  const abimer = (m: Monde, mode: 'bruit' | 'tronque' | 'pas-json' | 'forme') => {
    const f = m.drive.parNom(N('progression'))[0]!;
    const bon = Buffer.from(f.contenu!);
    f.contenu = new Uint8Array(mode === 'bruit' ? Buffer.from('ceci n\'est pas du gzip') : mode === 'tronque' ? bon.subarray(0, Math.floor(bon.length / 2)) : mode === 'pas-json' ? Buffer.from(require('node:zlib').gzipSync('pas du json')) : Buffer.from(require('node:zlib').gzipSync(JSON.stringify({ app: 'revision-pass', fichier: 'progression', format: 1, rev: 1, version: 1, ctx: 'x', tables: { lignes: 'x' } }))));
  };
  for (const mode of ['bruit', 'tronque', 'pas-json', 'forme'] as const) {
    it(`fichier ${mode} : refusé, les données locales restent intactes, rien n'est écrit`, async () => {
      const m = new Monde();
      const a = m.contexte('A');
      await agir(a, jeu(2));
      await a.sauv.demarrer();
      abimer(m, mode);
      const nb = m.drive.journal.length;
      const b = m.contexte('B');
      await b.sauv.demarrer();
      expect(b.sauv.phase).not.toBe('pret');
      expect(b.sauv.phase).not.toBe('proposition');
      expect(b.sauv.message).toMatch(/abîmé|incomplet|pas une sauvegarde|abîmée/);
      expect(b.sauv.message).toMatch(/rien n'a été changé/i);
      expect(await ids(b, 'lignes')).toEqual([]);
      expect(nonGet(m.drive, nb)).toEqual([]);
    });
  }
  it('fichier abîmé pendant une mise à jour : les données locales d\'un navigateur non vide restent intactes', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    // A avance, puis le fichier est abîmé : B ne doit rien perdre
    await agir(a, [{ store: 'reponses', put: { id: 'rZ', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    abimer(m, 'tronque');
    await b.sauv.envoyerMaintenant();
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses').then((l) => l.filter((x) => x !== 'rZ')));
  });
  it('une sauvegarde d\'un format plus récent n\'est pas lue : « Mets à jour le site », rien n\'est écrit', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const f = m.drive.parNom(N('contenu'))[0]!;
    const j = JSON.parse(gunzipSync(f.contenu!).toString('utf8'));
    j.format = 2;
    f.contenu = new Uint8Array(require('node:zlib').gzipSync(JSON.stringify(j)));
    const nb = m.drive.journal.length;
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.blocage?.code).toBe('format-recent');
    expect(b.sauv.blocage?.message).toContain('Mets à jour le site');
    expect(nonGet(m.drive, nb)).toEqual([]);
    expect(await ids(b, 'lignes')).toEqual([]);
  });
  it('une base du navigateur d\'un format plus récent : aucune écriture, message clair', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await a.base.ouvrir();
    await a.base.ecrireMeta({ formatDonnees: 99 });
    const b = m.recharger(a);
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('lecture-seule');
    expect(b.sauv.blocage?.code).toBe('format-recent');
    await expect(b.base.ecrire([{ store: 'reponses', put: { id: 'r' } }])).rejects.toThrow(/Mets à jour le site/);
    expect(nonGet(m.drive)).toEqual([]);
  });
});

const idsDrive = (m: Monde, f = 'progression', t = 'reponses') => (lireJson(m, N(f)).tables[t] ?? []).map((x) => x.id).sort();

describe('envois : coupure, vérification, un à la fois, modification pendant un envoi', () => {
  it('envoi coupé en plein milieu (contenu et traits envoyés, progression non) : rien d\'incohérent, données locales intactes, l\'envoi reprend sans doublon', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.confirmerPremiereUtilisation().catch(() => undefined);
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    const nbFichiers = m.drive.fichiers.size;
    await agir(a, [{ store: 'flashcards', put: { id: 'fNEW', r: 'x', v: 'y' } }, { store: 'reponses', put: { id: 'rNEW', question: 'q0' } }]);
    m.drive.avant.push((r) => (r.methode === 'PATCH' && r.url.pathname.includes(`/upload/drive/v3/files/${idProg}`) ? 'reseau' : undefined));
    await a.sauv.envoyerMaintenant();
    // contenu envoyé, progression pas encore : sans danger (les nouveaux éléments n'ont simplement pas de progression)
    expect(lireJson(m, N('contenu')).tables.flashcards!.map((f) => f.id)).toContain('fNEW');
    expect(idsDrive(m)).not.toContain('rNEW');
    expect(await ids(a, 'reponses')).toContain('rNEW'); // les données locales n'ont pas bougé
    expect(a.sauv.enAttente).toBeGreaterThan(0);
    expect(a.sauv.indicateur()).toEqual({ etat: 'hors-ligne', libelle: expect.stringMatching(/^Hors ligne : \d+ modifications? en attente$/) });
    m.drive.avant.length = 0;
    await a.sauv.reprendre(); // retour du réseau
    expect(idsDrive(m)).toContain('rNEW');
    expect(a.sauv.enAttente).toBe(0);
    expect(m.drive.fichiers.size).toBe(nbFichiers); // jamais de doublon : le même fichier est remplacé
    expect(m.drive.courants().map((f) => f.appProperties.rv)).toEqual(['0', '0', '0'].map(() => String(a.sauv.meta!.revisionEnvoyee)));
  });

  it('l\'indicateur dit « Sauvegarde en cours… » pendant un envoi et n\'y reste jamais bloqué après une coupure', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    let pendant = '';
    a.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET') pendant ||= a.sauv.indicateur().libelle; return suite(); };
    await agir(a, [{ store: 'reponses', put: { id: 'r9', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(pendant).toBe('Sauvegarde en cours…');
    a.fetchHook = null;
    await agir(a, [{ store: 'reponses', put: { id: 'r10', question: 'q0' } }]);
    m.drive.avant.push((r) => (r.methode !== 'GET' ? 'reseau' : undefined));
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.enEnvoi).toBe(false);
    expect(a.sauv.indicateur().etat).toBe('hors-ligne');
  });

  it('hors ligne : les modifications restent dans la file locale (compteur), puis partent au retour de la connexion', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    a.etat.enLigne = false;
    await agir(a, [{ store: 'reponses', put: { id: 'h1', question: 'q0' } }]);
    await agir(a, [{ store: 'reponses', put: { id: 'h2', question: 'q0' } }]);
    const nb = m.drive.journal.length;
    await a.sauv.envoyerMaintenant();
    expect(nonGet(m.drive, nb)).toEqual([]);
    expect(a.sauv.indicateur()).toEqual({ etat: 'hors-ligne', libelle: 'Hors ligne : 2 modifications en attente' });
    a.etat.enLigne = true;
    await a.sauv.reprendre();
    expect(idsDrive(m)).toEqual(expect.arrayContaining(['h1', 'h2']));
    expect(a.sauv.indicateur().etat).toBe('ok');
  });

  it('un navigateur déjà synchronisé s\'ouvre et travaille hors ligne, sans rien envoyer avant le retour du réseau', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.recharger(a);
    b.etat.enLigne = false;
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('pret');
    await agir(b, [{ store: 'reponses', put: { id: 'off', question: 'q0' } }]);
    expect(b.sauv.indicateur().libelle).toBe('Hors ligne : 1 modification en attente');
    b.etat.enLigne = true;
    await b.sauv.reprendre();
    expect(idsDrive(m)).toContain('off');
  });

  it('modification faite pendant un envoi : un nouvel envoi part juste après, et un seul envoi tourne à la fois', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'p1', question: 'q0' } }]);
    let enVol = 0, maxVol = 0, fait = false;
    a.fetchHook = async (_u, i, suite) => {
      const ecriture = !!i?.method && i.method !== 'GET';
      if (ecriture) { enVol++; maxVol = Math.max(maxVol, enVol); }
      if (ecriture && !fait) {
        fait = true;
        await agir(a, [{ store: 'reponses', put: { id: 'pendant', question: 'q0' } }]); // l'utilisateur agit pendant l'envoi
        void a.sauv.envoyer({}); // et une autre demande d'envoi arrive
      }
      try { return await suite(); } finally { if (ecriture) enVol--; }
    };
    await a.sauv.envoyerMaintenant();
    expect(maxVol).toBe(1);
    expect(idsDrive(m)).toEqual(expect.arrayContaining(['p1', 'pendant'])); // la modification faite pendant l'envoi est bien sauvegardée ensuite
    expect(a.sauv.enAttente).toBe(0);
  });

  it('vérification après l\'envoi : un fichier gardé différemment par Drive est renvoyé, puis l\'envoi est bloqué avec une alerte', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'v1', question: 'q0' } }]);
    m.drive.empreinteFausse = true;
    const nb = m.drive.journal.length;
    await a.sauv.envoyerMaintenant();
    expect(nonGet(m.drive, nb).filter((j) => /upload/.test(j.chemin)).length).toBeGreaterThanOrEqual(3); // renvoyé
    expect(a.sauv.blocage?.code).toBe('verification');
    expect(a.sauv.alertes().some((x) => /vérification/.test(x.texte))).toBe(true);
    expect(a.sauv.enAttente).toBeGreaterThan(0); // jamais marqué comme envoyé
    m.drive.empreinteFausse = false;
    await a.sauv.reessayer();
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.enAttente).toBe(0);
  });

  it('Drive ne renvoie pas SHA-256 : repli sur la petite fonction MD5 du projet', async () => {
    const m = new Monde();
    m.drive.sansEmpreinte = true;
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.indicateur().etat).toBe('ok');
    m.drive.empreinteFausse = true;
    await agir(a, [{ store: 'reponses', put: { id: 'v1', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('verification');
  });

  it('Drive plein : les données restent dans le navigateur, un message clair, l\'envoi repart une fois la place libérée', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'pl', question: 'q0' } }]);
    m.drive.avant.push((r) => (r.methode !== 'GET' ? new Response(JSON.stringify({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }), { status: 403 }) : undefined));
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('plein');
    expect(a.sauv.blocage?.message).toContain('Google Drive est plein');
    expect(await ids(a, 'reponses')).toContain('pl');
    m.drive.avant.length = 0;
    await a.sauv.reessayer();
    expect(idsDrive(m)).toContain('pl');
  });

  it('refus de Drive (403 autre que le quota) : message clair, rien n\'est perdu', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'rf', question: 'q0' } }]);
    m.drive.avant.push((r) => (r.methode !== 'GET' ? new Response('{}', { status: 403 }) : undefined));
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('refus');
    expect(a.sauv.indicateur().libelle).toBe('Sauvegarde bloquée — toucher pour voir');
    expect(await ids(a, 'reponses')).toContain('rf');
  });

  it('session Google expirée pendant un envoi : l\'envoi est mis en file, rien n\'est perdu, il repart à la reconnexion', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'ex', question: 'q0' } }]);
    m.drive.jetonValide = false;
    await a.sauv.envoyerMaintenant();
    expect(a.etat.sessionsExpirees).toBe(1);
    expect(a.etat.enFile).toContain('sauvegarde');
    m.drive.jetonValide = true;
    a.etat.jeton = true;
    await a.sauv.reprendre();
    expect(idsDrive(m)).toContain('ex');
  });
});

describe('garde-fou, intégrité', () => {
  it('perte de plus de 20 % des éléments : envoi bloqué avec confirmation ; 15 % passe ; « Envoyer quand même » envoie', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, Array.from({ length: 20 }, (_, i) => ({ store: 'flashcards', put: { id: `f${i}`, r: 'x', v: 'y' } })));
    await a.sauv.demarrer();
    await agir(a, [0, 1, 2].map((i) => ({ store: 'flashcards', supprimer: `f${i}` }))); // 15 %
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(17);
    await agir(a, [3, 4, 5, 6, 7, 8].map((i) => ({ store: 'flashcards', supprimer: `f${i}` }))); // 17 → 11 : 35 % de perte
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('garde-fou');
    expect(a.sauv.blocage?.action).toBe('envoyer-quand-meme');
    expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(17); // Drive intact
    await a.sauv.envoyerQuandMeme();
    expect(a.sauv.blocage).toBeNull();
    expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(11);
  });

  // Audit du 22/12/2026, n° 11 : la corbeille vidée à 30 jours n'est pas une perte ; une vraie perte, elle, bloque toujours.
  describe('corbeille vidée à 30 jours', () => {
    const cartes = (n: number, p: string) => Array.from({ length: n }, (_, i) => ({ store: 'flashcards', put: { id: `${p}${i}`, r: 'x', v: 'y' } }));
    const enlever = (n: number, p: string) => Array.from({ length: n }, (_, i) => ({ store: 'flashcards', supprimer: `${p}${i}` }));
    // « Refaire les flashcards » : 60 anciennes cartes à la corbeille, 60 autres en place ; tout est envoyé, puis 31 jours passent.
    async function apres31Jours() {
      const m = new Monde();
      const a = m.contexte('A');
      await agir(a, [...cartes(60, 'ancienne'), ...cartes(60, 'carte')]);
      await a.sauv.demarrer();
      await agir(a, Array.from({ length: 60 }, (_, i) => ({ vers: 'corbeille' as const, magasin: 'flashcards', id: `ancienne${i}`, date: m.ms })));
      await a.sauv.envoyerMaintenant();
      expect(idsDrive(m, 'progression', 'corbeille').length + idsDrive(m, 'contenu', 'corbeille').length).toBe(60);
      m.avancer(31);
      const b = m.recharger(a);
      return { m, a: b };
    }
    it('pas de fausse alerte : l\'envoi suivant part, sans la corbeille', async () => {
      const { m, a } = await apres31Jours();
      await a.sauv.demarrer();
      expect(await a.base.lireTout('corbeille')).toHaveLength(0);
      await agir(a, cartes(1, 'nouvelle'));
      await a.sauv.envoyerMaintenant();
      expect(a.sauv.blocage).toBeNull();
      expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(61);
    });
    it('puis une vraie perte : 20 % des 60 cartes restantes passe, plus de 20 % bloque l\'envoi', async () => {
      for (const [perdues, code] of [[12, undefined], [13, 'garde-fou']] as const) {
        const { m, a } = await apres31Jours();
        await a.sauv.demarrer();
        await agir(a, enlever(perdues, 'carte'));
        await a.sauv.envoyerMaintenant();
        expect(a.sauv.blocage?.code).toBe(code);
        expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(code ? 60 : 48);
      }
    });
    it('vraie perte déjà là quand la corbeille doit être vidée : l\'envoi reste bloqué, et la corbeille attend', async () => {
      const { m, a } = await apres31Jours();
      await agir(a, enlever(40, 'carte')); // 40 cartes perdues sur 120 éléments envoyés
      await a.sauv.demarrer();
      await a.sauv.envoyerMaintenant();
      expect(a.sauv.blocage?.code).toBe('garde-fou');
      expect(await a.base.lireTout('corbeille')).toHaveLength(60); // des modifications ne sont pas envoyées : rien n'est effacé pour l'instant
      expect(idsDrive(m, 'contenu', 'flashcards')).toHaveLength(60);
      const b = m.recharger(a);
      await b.sauv.demarrer();
      await b.sauv.envoyerMaintenant();
      expect(b.sauv.blocage?.code).toBe('garde-fou'); // rouvrir l'app ne lève pas le blocage
    });
    it('jamais envoyées : la corbeille attend l\'envoi, puis se vide sans abaisser le garde-fou', async () => {
      const m = new Monde();
      const a = m.contexte('A');
      await agir(a, cartes(20, 'carte'));
      await a.sauv.demarrer();
      a.etat.enLigne = false;
      await agir(a, cartes(15, 'brouillon')); // créées puis supprimées hors ligne : le Drive ne les a jamais comptées
      await agir(a, Array.from({ length: 15 }, (_, i) => ({ vers: 'corbeille' as const, magasin: 'flashcards', id: `brouillon${i}`, date: m.ms })));
      m.avancer(31);
      const b = m.recharger(a);
      b.etat.enLigne = false;
      await b.sauv.demarrer();
      expect((await b.base.lireMeta()).comptesDernierDrive).toBe(20);
      b.etat.enLigne = true;
      await b.sauv.envoyerMaintenant();
      const c = m.recharger(b);
      await c.sauv.demarrer();
      expect([(await c.base.lireTout('corbeille')).length, (await c.base.lireMeta()).comptesDernierDrive]).toEqual([0, 20]);
      await agir(c, enlever(5, 'carte'));
      await c.sauv.envoyerMaintenant();
      expect(c.sauv.blocage?.code).toBe('garde-fou');
    });
  });

  it('des données locales vides ne sont jamais envoyées par-dessus une sauvegarde qui contenait des éléments', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(5));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', vider: true }, { store: 'flashcards', vider: true }, { store: 'lignes', vider: true }, { store: 'jours', vider: true }, { store: 'questions', vider: true }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('garde-fou');
    expect(a.sauv.blocage?.message).toContain('vides');
    expect(idsDrive(m)).toHaveLength(15);
  });

  it('contrôle d\'intégrité : une carte sans identifiant ou un J sans ligne bloque l\'envoi (journal + alerte), rien n\'est envoyé', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'jours', put: { id: 'jx', ligne: 'inexistante' } }]);
    const nb = m.drive.journal.length;
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('integrite');
    expect(a.sauv.alertes().some((x) => x.texte.includes('J est rattaché à une ligne inexistante'))).toBe(true);
    expect(a.erreurs.some((e) => e.source.includes('intégrité'))).toBe(true);
    expect(nonGet(m.drive, nb)).toEqual([]);
    expect(a.sauv.indicateur().libelle).toBe('Sauvegarde bloquée — toucher pour voir');
  });
});

describe('deux contextes (onglet Safari et app installée) : révisions et conflits', () => {
  async function deux(m: Monde) {
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    return { a, b };
  }
  const octets = (m: Monde) => m.drive.courants().map((f) => Buffer.from(f.contenu!).toString('base64'));

  it('l\'autre contexte a avancé et ce contexte n\'a rien en attente : mise à jour depuis Drive, sans conflit', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'reponses', put: { id: 'deA', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    await b.sauv.reprendre(); // retour au premier plan
    expect(await ids(b, 'reponses')).toContain('deA');
    expect(b.sauv.phase).toBe('pret');
    expect(b.sauv.enAttente).toBe(0);
  });

  it('modifications de chaque côté : conflit détecté, copie de sécurité des deux versions, choix demandé, jamais de fusion silencieuse', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'reponses', put: { id: 'deA', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    await agir(b, [{ store: 'reponses', put: { id: 'deB', question: 'q0' } }]);
    const avant = octets(m);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.phase).toBe('conflit');
    expect(b.sauv.indicateur()).toEqual({ etat: 'bloquee', libelle: 'Sauvegarde bloquée — toucher pour voir' });
    expect(octets(m)).toEqual(avant); // les fichiers de Drive n'ont pas été écrasés
    const copies = await b.sauv.listerCopies();
    expect(copies.filter((c) => c.genre === 'securite')).toHaveLength(2); // Drive + cet appareil
    expect(b.sauv.conflit?.local.comptes.reponses).toBe(10);
    expect(b.sauv.conflit?.drive.comptes.reponses).toBe(10);
    expect(await ids(b, 'reponses')).toContain('deB');
    expect(await ids(b, 'reponses')).not.toContain('deA'); // pas de fusion
    await b.sauv.resoudreConflit('local');
    expect(b.sauv.phase).toBe('pret');
    expect(idsDrive(m)).toContain('deB');
    expect(idsDrive(m)).not.toContain('deA'); // la version de A reste dans sa copie de sécurité
    expect(b.sauv.enAttente).toBe(0);
    // A retrouve la version choisie
    await a.sauv.reprendre();
    expect(await ids(a, 'reponses')).toContain('deB');
  });

  it('conflit : choisir la version de Drive remplace les données locales (qui restent dans la copie de sécurité)', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'reponses', put: { id: 'deA', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    await agir(b, [{ store: 'reponses', put: { id: 'deB', question: 'q0' } }]);
    await b.sauv.envoyerMaintenant();
    await b.sauv.resoudreConflit('drive');
    expect(await ids(b, 'reponses')).toContain('deA');
    expect(await ids(b, 'reponses')).not.toContain('deB');
    const copieLocale = (await b.sauv.listerCopies()).find((c) => /cet appareil/.test(c.nom))!;
    const ap = await b.sauv.apercuCopie(copieLocale.id);
    expect(ap?.comptes.reponses).toBe(10);
  });

  it('deux contextes restés ouverts en même temps, sans réouverture : le second voit le conflit AVANT son envoi, rien n\'est écrasé', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    // les deux restent ouverts : chacun modifie de son côté
    await agir(a, [{ store: 'lignes', put: { id: 'lA' } }]);
    await agir(b, [{ store: 'lignes', put: { id: 'lB' } }]);
    await a.sauv.envoyerMaintenant();
    const apresA = octets(m);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.phase).toBe('conflit');
    expect(octets(m)).toEqual(apresA);
    expect(idsDrive(m, 'progression', 'lignes')).toContain('lA');
    expect(idsDrive(m, 'progression', 'lignes')).not.toContain('lB');
  });

  it('un envoi coupé du MÊME contexte n\'est pas pris pour un conflit', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'flashcards', put: { id: 'fz', r: 'x', v: 'y' } }]);
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    m.drive.avant.push((r) => (r.methode === 'PATCH' && r.url.pathname.includes(idProg) ? 'reseau' : undefined));
    await a.sauv.envoyerMaintenant();
    m.drive.avant.length = 0;
    await a.sauv.reprendre();
    expect(a.sauv.phase).toBe('pret');
    expect(a.sauv.conflit).toBeNull();
    expect(a.sauv.enAttente).toBe(0);
  });

  it('un contexte qui n\'a jamais lu Drive mais a des données (autre appareil) : conflit, jamais d\'envoi par-dessus', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const avant = octets(m);
    const c = m.contexte('C');
    await agir(c, jeu(1, 'z'));
    await c.sauv.demarrer();
    expect(c.sauv.phase).toBe('conflit');
    expect(octets(m)).toEqual(avant);
  });

  it('série incomplète écrite par un autre contexte : on attend, rien n\'est écrit', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'flashcards', put: { id: 'fq', r: 'x', v: 'y' } }]);
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    m.drive.avant.push((r) => (r.methode === 'PATCH' && r.url.pathname.includes(idProg) ? 'reseau' : undefined));
    await a.sauv.envoyerMaintenant(); // coupé après « contenu »
    m.drive.avant.length = 0;
    const nb = m.drive.journal.length;
    await agir(b, [{ store: 'lignes', put: { id: 'lb' } }]);
    await b.sauv.envoyerMaintenant();
    expect(nonGet(m.drive, nb)).toEqual([]);
    expect(b.sauv.enAttente).toBeGreaterThan(0);
    await a.sauv.reprendre(); // A termine sa série
    await b.sauv.reprendre(); // B voit ensuite le conflit (les deux ont avancé), jamais un écrasement
    expect(['conflit', 'pret']).toContain(b.sauv.phase);
  });
});

describe('restauration d\'une ancienne copie (section 2.3)', () => {
  it('l\'ancienne copie restaurée reste après rechargement : numéro de révision au-dessus de tout, copie de sécurité faite, envoi immédiat', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('Version 1');
    await agir(a, [{ store: 'reponses', put: { id: 'tardive', question: 'q0' } }, { store: 'flashcards', put: { id: 'fTardive', r: 'x', v: 'y' } }]);
    await a.sauv.envoyerMaintenant();
    const revAvant = a.sauv.meta!.revisionLocale;
    const copie = (await a.sauv.listerCopies()).find((c) => c.nom.includes('Version 1'))!;
    await a.sauv.restaurerCopie(copie.id);
    expect(a.sauv.blocage).toBeNull();
    expect(await ids(a, 'reponses')).not.toContain('tardive');
    expect(await ids(a, 'flashcards')).not.toContain('fTardive');
    expect(a.sauv.meta!.revisionLocale).toBeGreaterThan(revAvant);
    expect(a.sauv.meta!.restaurationEnCours).toBeNull();
    expect(idsDrive(m)).not.toContain('tardive'); // la copie restaurée est devenue la référence sur Drive
    const securites = (await a.sauv.listerCopies()).filter((c) => c.genre === 'securite');
    expect(securites).toHaveLength(1);
    expect((await a.sauv.apercuCopie(securites[0]!.id))?.comptes.reponses).toBe(10); // l'état d'avant, avec « tardive »
    // rechargement de la page : la version restaurée n'est ni écrasée par Drive ni renvoyée à tort
    const a2 = m.recharger(a);
    await a2.sauv.demarrer();
    expect(a2.sauv.phase).toBe('pret');
    expect(await ids(a2, 'reponses')).not.toContain('tardive');
    expect(idsDrive(m)).not.toContain('tardive');
    // et un autre contexte resté ouvert avec l'ancien état la reçoit
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect(await ids(b, 'reponses')).not.toContain('tardive');
  });

  it('un autre contexte resté ouvert avec la version « boguée » se met à jour depuis la version restaurée (pas l\'inverse)', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await a.sauv.creerCopieNommee('Bonne');
    await agir(a, [{ store: 'reponses', put: { id: 'bug', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toContain('bug');
    const copie = (await a.sauv.listerCopies()).find((c) => c.nom.includes('Bonne'))!;
    await a.sauv.restaurerCopie(copie.id);
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).not.toContain('bug');
  });

  it('restauration coupée entre deux fichiers : les fichiers manquants repartent AVANT tout autre envoi, dans l\'ordre habituel ; rien n\'est nettoyé ni perdu', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('Ancienne');
    await agir(a, [{ store: 'flashcards', put: { id: 'fn', r: 'x', v: 'y' } }, { store: 'reponses', put: { id: 'rn', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    const copie = (await a.sauv.listerCopies()).find((c) => c.nom.includes('Ancienne'))!;
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    // la coupure tombe entre « traits » et « progression » de la restauration
    m.drive.avant.push((r) => (r.methode === 'PATCH' && r.url.pathname.includes(`/upload/drive/v3/files/${idProg}`) && a.sauv.meta?.restaurationEnCours ? 'reseau' : undefined));
    await a.sauv.restaurerCopie(copie.id);
    const r0 = a.sauv.meta!.restaurationEnCours!;
    expect(r0.restants).toEqual(['progression']);
    const contenu = m.drive.parNom(N('contenu'))[0]!, prog = m.drive.parNom(N('progression'))[0]!;
    expect(contenu.appProperties.rs).toBe(r0.id); // marqué du même identifiant de restauration
    expect(prog.appProperties.rs).toBeUndefined(); // la progression est encore l'ancienne
    expect(await ids(a, 'flashcards')).not.toContain('fn'); // localement la restauration est complète, rien n'est nettoyé
    // le contexte B voit une série incomplète d'un autre contexte : il n'écrit rien
    const b = m.contexte('B');
    const nb = m.drive.journal.length;
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('attente-serie');
    expect(nonGet(m.drive, nb)).toEqual([]);
    // retour au premier plan / du réseau : les fichiers manquants partent avant tout le reste
    m.drive.avant.length = 0;
    await agir(a, [{ store: 'reponses', put: { id: 'apres', question: 'q0' } }]); // une modification postérieure attend aussi
    const debut = m.drive.journal.length;
    await a.sauv.reprendre();
    const ecritures = nonGet(m.drive, debut).filter((j) => /upload/.test(j.chemin));
    expect(ecritures[0]?.chemin).toContain(prog.id); // d'abord la progression de la restauration
    expect(a.sauv.meta!.restaurationEnCours).toBeNull();
    expect(a.sauv.enAttente).toBe(0);
    expect(idsDrive(m)).toContain('apres'); // et seulement ensuite la modification postérieure
    expect(a.sauv.meta!.misDeCote).toEqual([]);
  });
});

describe('copies datées, hebdomadaires, nommées (horloge simulée)', () => {
  const copiesDe = async (c: ReturnType<Monde['contexte']>, genre?: string) => (await c.sauv.listerCopies()).filter((x) => !genre || x.genre === genre);
  it('une copie par jour seulement les jours où quelque chose a changé, faite côté Drive (copie de fichier : rien n\'est renvoyé)', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    expect(await copiesDe(a, 'jour')).toHaveLength(1);
    const dossierCopie = m.drive.parNom('Révision PASS — Sauvegardes')[0]!;
    const dossierJour = [...m.drive.fichiers.values()].find((f) => f.appProperties.ty === 'copie' && f.appProperties.ge === 'jour')!;
    const copie = [...m.drive.fichiers.values()].filter((f) => f.appProperties.ty === 'copie-fichier' && f.parents.includes(dossierJour.id));
    expect(copie).toHaveLength(3);
    expect(copie.every((f) => f.name.includes('[copie]'))).toBe(true);
    for (const f of copie) { // même contenu que les fichiers courants, sans envoi depuis l'iPad
      const courant = m.drive.courants().find((c) => c.appProperties.fi === f.appProperties.fi)!;
      expect(Buffer.from(f.contenu!).equals(Buffer.from(courant.contenu!))).toBe(true);
    }
    expect(dossierCopie).toBeTruthy();
    // même jour, nouvelle modification : pas de seconde copie
    await agir(a, [{ store: 'reponses', put: { id: 'x1', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(await copiesDe(a, 'jour')).toHaveLength(1);
    // lendemain : quelque chose a changé depuis la dernière copie (x1) : une copie
    m.avancer(1);
    await a.sauv.envoyerMaintenant();
    expect(await copiesDe(a, 'jour')).toHaveLength(2);
    // le surlendemain, rien n'a changé : jamais de copie identique
    m.avancer(1);
    await a.sauv.envoyerMaintenant();
    expect(await copiesDe(a, 'jour')).toHaveLength(2);
    // puis une modification : nouvelle copie
    await agir(a, [{ store: 'reponses', put: { id: 'x2', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(await copiesDe(a, 'jour')).toHaveLength(3);
  });

  it('si des modifications attendent leur envoi, la copie se fait juste après le prochain envoi réussi', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    m.avancer(1);
    await agir(a, [{ store: 'reponses', put: { id: 'y1', question: 'q0' } }]);
    let fait = false;
    a.fetchHook = async (_u, i, suite) => {
      if (!fait && i?.method && i.method !== 'GET') { fait = true; await agir(a, [{ store: 'reponses', put: { id: 'y2', question: 'q0' } }]); a.sauv.apresModification(); }
      return suite();
    };
    await a.sauv.envoyerMaintenant();
    const copies = await copiesDe(a, 'jour');
    expect(copies).toHaveLength(2); // la copie du jour 2 est faite après le second envoi, pas entre les deux
    const derniere = copies.find((c) => c.date !== '2026-12-19')!;
    expect((await a.sauv.apercuCopie(derniere.id))?.comptes.reponses).toBe(8); // elle contient y2
  });

  it('copie hebdomadaire le dimanche soir (ou à la première ouverture qui suit), et nettoyage : 30 jours pour les quotidiennes, jamais les nommées', async () => {
    const m = new Monde();
    m.ms = Date.parse('2026-12-20T17:30:00Z'); // dimanche 18 h 30 à Paris
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    expect(await copiesDe(a, 'semaine')).toHaveLength(1);
    await a.sauv.creerCopieNommee('Avant import du semestre');
    for (let j = 0; j < 40; j++) {
      m.avancer(1);
      await agir(a, [{ store: 'reponses', put: { id: `j${j}`, question: 'q0' } }]);
      await a.sauv.envoyerMaintenant();
    }
    const jours = await copiesDe(a, 'jour');
    const vivantes = jours.filter((c) => !c.corbeille);
    expect(vivantes.length).toBeLessThanOrEqual(31);
    expect(vivantes.length).toBeGreaterThanOrEqual(29);
    expect(jours.some((c) => c.corbeille)).toBe(false); // les copies élaguées ont quitté la liste (corbeille de Drive)
    const nommee = await copiesDe(a, 'nommee');
    expect(nommee).toHaveLength(1);
    expect(nommee[0]!.corbeille).toBeFalsy();
    expect(m.drive.fichiers.get(nommee[0]!.id)!.trashed).toBe(false);
    expect((await copiesDe(a, 'semaine')).length).toBeGreaterThanOrEqual(5); // une par dimanche
    // jamais une copie supprimée pour être remplacée par une copie vide : les quotidiennes élaguées sont seulement dans la corbeille de Drive
    const elaguees = [...m.drive.fichiers.values()].filter((f) => f.appProperties.ty === 'copie' && f.appProperties.ge === 'jour' && f.trashed);
    expect(elaguees.length).toBeGreaterThan(0);
  });

  it('une copie nommée vide de nom est refusée avec un message ; la copie de l\'état actuel est faite avant toute restauration', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('  ');
    expect(a.sauv.message).toContain('Donne un nom');
    expect(await copiesDe(a, 'nommee')).toHaveLength(0);
  });
});

describe('plusieurs fichiers du même nom, ancien projet Google', () => {
  it('trouvés par leur nom (propriétés invisibles) : la révision la plus élevée est choisie, rien n\'est effacé, les nouvelles écritures vont dans de nouveaux fichiers', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const clone = (rev: string) => [...m.drive.courants(), ...[...m.drive.fichiers.values()].filter((f) => f.name === 'Révision PASS — Sauvegardes')]
      .map((f) => m.drive.ajouter({ name: f.name, mimeType: f.mimeType, parents: f.parents, contenu: f.contenu, proprietaire: 'ancien', appProperties: { ...f.appProperties, rv: rev } }));
    // jeu 1 (ancien, rev 1) puis la sauvegarde avance (rev 2) et son clone devient le jeu 2
    const jeu1 = clone('1');
    await agir(a, [{ store: 'reponses', put: { id: 'recent', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    const jeu2 = clone('2');
    for (const f of [...m.drive.fichiers.values()]) if (f.proprietaire === 'site') m.drive.fichiers.delete(f.id); // le nouveau projet ne voit plus ses propriétés
    const avant = [...jeu1, ...jeu2].map((f) => Buffer.from(f.contenu ?? []).toString('base64'));
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('proposition');
    expect(b.sauv.doublons.length).toBeGreaterThan(0);
    expect(b.sauv.alertes().some((x) => x.id === 'doublons')).toBe(true);
    expect(b.sauv.proposition?.apercu.comptes.reponses).toBe(7); // le plus récent (celui qui contient « recent »)
    await b.sauv.restaurerProposition();
    expect(await ids(b, 'reponses')).toContain('recent');
    await agir(b, [{ store: 'reponses', put: { id: 'nouveau', question: 'q0' } }]);
    await b.sauv.envoyerMaintenant();
    // les anciens fichiers sont intacts et toujours là ; de nouveaux fichiers ont été créés à côté
    expect([...jeu1, ...jeu2].map((f) => Buffer.from(f.contenu ?? []).toString('base64'))).toEqual(avant);
    expect([...jeu1, ...jeu2].every((f) => m.drive.fichiers.has(f.id) && !f.trashed)).toBe(true);
    expect(m.drive.courants().some((f) => f.proprietaire === 'site')).toBe(true);
    expect(b.sauv.alertes().some((x) => x.id.startsWith('ecriture-'))).toBe(true);
  });
});

describe('images ajoutées et gros fichiers', () => {
  const sha = async (o: Uint8Array) => { const { sha256Hex } = await import('../src/domain/empreintes'); return sha256Hex(o); };
  it('chaque image part dans SON fichier, nommé d\'après son empreinte, envoyé une seule fois ; « contenu » n\'en garde que la référence ; la restauration les retrouve', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    const img = new Uint8Array(Array.from({ length: 5000 }, (_, i) => (i * 31) % 251));
    const h = await sha(img);
    await agir(a, [{ store: 'images-ajoutees', put: { id: h, mime: 'image/jpeg', octets: img.buffer } }, ...jeu(2)]);
    await a.sauv.demarrer();
    const fichiers = [...m.drive.fichiers.values()].filter((f) => f.appProperties.ty === 'image');
    expect(fichiers).toHaveLength(1);
    expect(fichiers[0]!.name).toBe(`Révision PASS — image ${h}.jpg`);
    expect(new Uint8Array(fichiers[0]!.contenu!)).toEqual(img);
    const contenu = lireJson(m, N('contenu'));
    expect(JSON.stringify(contenu)).not.toContain('octets');
    expect(contenu.tables['images-ajoutees']).toEqual([{ id: h, mime: 'image/jpeg' }]);
    // envoyée une seule fois, même après d'autres envois et d'autres copies
    for (let i = 0; i < 2; i++) { await agir(a, [{ store: 'reponses', put: { id: `i${i}`, question: 'q0' } }]); await a.sauv.envoyerMaintenant(); }
    await a.sauv.creerCopieNommee('Avec image');
    expect(m.drive.journal.filter((j) => j.methode === 'POST' && /upload/.test(j.chemin)).length).toBeGreaterThan(0);
    expect([...m.drive.fichiers.values()].filter((f) => f.appProperties.ty === 'image')).toHaveLength(1);
    // restauration sur une base vide : l'image revient, identique
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    const lignes = await b.base.lireTout('images-ajoutees');
    expect(lignes).toHaveLength(1);
    expect(new Uint8Array(lignes[0]!.octets as ArrayBuffer)).toEqual(img);
  });
  it('une image introuvable est signalée à la restauration, sans bloquer le reste', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    const img = new Uint8Array([1, 2, 3, 4, 5]);
    await agir(a, [{ store: 'images-ajoutees', put: { id: await sha(img), mime: 'image/jpeg', octets: img.buffer } }, ...jeu(2)]);
    await a.sauv.demarrer();
    for (const f of [...m.drive.fichiers.values()]) if (f.appProperties.ty === 'image') m.drive.fichiers.delete(f.id);
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect(await ids(b, 'lignes')).toHaveLength(2);
    expect(b.sauv.alertes().some((x) => x.texte.includes('image'))).toBe(true);
    expect(b.sauv.phase).toBe('pret');
  });

  it('fichier de plus de 5 Mo : envoi par morceaux (resumable), qui reprend où il s\'était arrêté après une coupure', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    // des traits peu compressibles : plusieurs Mo même après gzip
    const alea = new Uint8Array(13_000_000);
    for (let i = 0; i < alea.length; i += 65536) crypto.getRandomValues(alea.subarray(i, Math.min(i + 65536, alea.length)));
    const gros = Buffer.from(alea).toString('base64');
    await agir(a, [{ store: 'traits', put: { id: 't1', ann: 'a1', points: gros } }, ...jeu(2)]);
    // coupure : la réponse du 2e morceau est perdue après avoir été appliquée
    let morceaux = 0;
    m.drive.apres.push((r) => (r.methode === 'PUT' && r.url.pathname.startsWith('/upload/session/') && !r.entetes['content-range']?.startsWith('bytes */') && ++morceaux === 2 ? 'reseau' : undefined));
    await a.sauv.demarrer();
    const traits = m.drive.parNom(N('traits'))[0]!;
    expect(traits.contenu!.length).toBeGreaterThan(5 * 1024 * 1024);
    expect(m.drive.journal.some((j) => j.chemin.endsWith('?resumable'))).toBe(true);
    expect(morceaux).toBe(2); // le 2e morceau est arrivé mais sa réponse s'est perdue : Drive est interrogé, l'envoi reprend sans renvoyer le morceau
    expect(m.drive.journal.filter((j) => j.methode === 'PUT' && j.chemin.startsWith('/upload/session/')).length).toBeGreaterThanOrEqual(2);
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.indicateur().etat).toBe('ok');
    const lu = JSON.parse(gunzipSync(traits.contenu!).toString('utf8')) as { tables: { traits: { points: string }[] } };
    expect(lu.tables.traits[0]!.points).toBe(gros); // le fichier reçu est exactement celui qui est parti
    expect(m.drive.parNom(N('traits'))).toHaveLength(1); // jamais de doublon
  }, 60_000);
});

describe('version de test isolée (section 2.3 bis, point 9)', () => {
  it('la version de test n\'écrit jamais dans les fichiers de la version stable, et inversement', async () => {
    const m = new Monde();
    const s = m.contexte('stable');
    await agir(s, jeu(3));
    await s.sauv.demarrer();
    const idsStable = new Set(m.drive.fichiers.keys());
    const octetsStable = () => [...idsStable].map((i) => [i, Buffer.from(m.drive.fichiers.get(i)!.contenu ?? []).toString('base64'), JSON.stringify(m.drive.fichiers.get(i)!.appProperties)]);
    const avant = octetsStable();
    const nb = m.drive.journal.length;
    const t = m.contexte('test', { edition: 'test' });
    await t.sauv.demarrer();
    expect(t.sauv.phase).toBe('question-premiere'); // il ne voit pas les fichiers stables : propriétés et noms différents
    await t.sauv.confirmerPremiereUtilisation();
    await agir(t, jeu(1, 'T'));
    await t.sauv.envoyerMaintenant();
    const touches = m.drive.journal.slice(nb).filter((j) => j.methode !== 'GET').map((j) => j.chemin);
    for (const id of idsStable) expect(touches.some((c) => c.split('/').includes(id)), id).toBe(false);
    expect(octetsStable()).toEqual(avant);
    const nouveaux = [...m.drive.fichiers.values()].filter((f) => !idsStable.has(f.id));
    expect(nouveaux.length).toBeGreaterThan(0);
    expect(nouveaux.every((f) => f.appProperties.ed === 'test')).toBe(true); // chaque fichier de test porte l'étiquette « test »
    expect(nouveaux.find((f) => f.appProperties.ty === 'dossier')!.name).toBe('Révision PASS (TEST) — Sauvegardes');
    // et la stable continue sans voir la version de test
    await agir(s, [{ store: 'reponses', put: { id: 'rs', question: 'q0' } }]);
    await s.sauv.envoyerMaintenant();
    expect(s.sauv.phase).toBe('pret');
    expect(s.sauv.conflit).toBeNull();
    expect(nouveaux.every((f) => !f.contenu || !Buffer.from(gunzipSync(f.contenu)).toString().includes('"rs"'))).toBe(true);
  });

  it('« Copier mes vraies données » lit la sauvegarde stable sans jamais écrire dedans', async () => {
    const m = new Monde();
    const s = m.contexte('stable');
    await agir(s, jeu(4));
    await s.sauv.demarrer();
    const idsStable = new Set(m.drive.fichiers.keys());
    const nb = m.drive.journal.length;
    const t = m.contexte('test', { edition: 'test' });
    await t.sauv.demarrer();
    await t.sauv.confirmerPremiereUtilisation();
    await t.sauv.copierDonneesStables();
    expect(await ids(t, 'flashcards')).toEqual(await ids(s, 'flashcards'));
    expect(await ids(t, 'reponses')).toEqual(await ids(s, 'reponses'));
    const touches = m.drive.journal.slice(nb).filter((j) => j.methode !== 'GET').map((j) => j.chemin);
    for (const id of idsStable) expect(touches.some((c) => c.split('/').includes(id)), id).toBe(false);
    expect(t.sauv.blocage).toBeNull();
    // la version stable ne l'a pas remarqué : aucun conflit
    await s.sauv.reprendre();
    expect(s.sauv.phase).toBe('pret');
  });

  it('la version stable ne copie jamais depuis la version de test', async () => {
    const m = new Monde();
    const s = m.contexte('stable');
    await s.sauv.demarrer();
    const nb = m.drive.journal.length;
    await s.sauv.copierDonneesStables();
    expect(m.drive.journal.length).toBe(nb);
  });
});

describe('mise à jour du site : copie « Avant la version… » (section 2.3 bis, point 4)', () => {
  it('à la première ouverture après une mise à jour, une copie des données d\'avant est faite côté Drive, après le verrou et avant toute migration', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    expect((await a.sauv.listerCopies()).filter((c) => c.genre === 'version')).toHaveLength(0); // première ouverture de tous les temps : rien à protéger
    const avant = (await a.base.instantane()).tables;
    const b = m.recharger(a, 'v2'); // la nouvelle version est publiée, la page est rouverte
    await b.sauv.demarrer();
    const copies = (await b.sauv.listerCopies()).filter((c) => c.genre === 'version');
    expect(copies).toHaveLength(1);
    expect(copies[0]!.nom).toContain('Avant la version du 12/01');
    const ap = await b.sauv.apercuCopie(copies[0]!.id);
    expect(ap?.comptes.flashcards).toBe(avant.flashcards!.length);
    expect((await b.base.lireMeta()).derniereVersionVue).toBe('v2');
    // une seconde ouverture de la même version ne refait pas de copie
    const c = m.recharger(b, 'v2');
    await c.sauv.demarrer();
    expect((await c.sauv.listerCopies()).filter((x) => x.genre === 'version')).toHaveLength(1);
  });

  it('modifications locales pas encore envoyées : la copie part de ce que contient le navigateur, jamais d\'une base vide', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'reponses', put: { id: 'enAttente', question: 'q0' } }]);
    const b = m.recharger(a, 'v2');
    await b.sauv.demarrer();
    const copie = (await b.sauv.listerCopies()).find((c) => c.genre === 'version')!;
    expect((await b.sauv.apercuCopie(copie.id))?.comptes.reponses).toBe(7);
  });

  it('hors connexion : les données d\'avant sont gardées dans le navigateur, puis envoyées comme copie « Avant la version… » AVANT tout autre envoi', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.recharger(a, 'v2');
    b.etat.enLigne = false;
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('pret'); // le site reste utilisable
    const m2 = await b.base.lireMeta();
    expect(m2.copieVersionEnAttente?.libelle).toContain('Avant la version');
    expect((await b.base.lireTout('avant-migration')).length).toBe(1);
    await agir(b, [{ store: 'reponses', put: { id: 'neuve', question: 'q0' } }]);
    b.etat.enLigne = true;
    const debut = m.drive.journal.length;
    await b.sauv.reprendre();
    const ecritures = m.drive.journal.slice(debut).filter((j) => j.methode !== 'GET');
    const premierEnvoiCourant = m.drive.courants().map((f) => f.id);
    const iCopie = m.drive.journal.slice(debut).findIndex((j) => j.methode === 'POST' && !/upload\/drive\/v3\/files\/[^?]/.test(j.chemin));
    expect(iCopie).toBeGreaterThanOrEqual(0);
    const iCourant = m.drive.journal.slice(debut).findIndex((j) => j.methode === 'PATCH' && premierEnvoiCourant.some((i) => j.chemin.endsWith(i)));
    expect(iCopie).toBeLessThan(iCourant);
    expect(ecritures.length).toBeGreaterThan(0);
    const copie = (await b.sauv.listerCopies()).find((c) => c.genre === 'version')!;
    expect((await b.sauv.apercuCopie(copie.id))?.comptes.reponses).toBe(6); // sans « neuve » : l'état d'avant
    expect((await b.base.lireMeta()).copieVersionEnAttente).toBeNull();
    expect(await b.base.lireTout('avant-migration')).toEqual([]);
    expect(idsDrive(m)).toContain('neuve');
  });

  // Audit complémentaire, n° 15.
  it('deux versions installées de suite sans session : chacune garde sa copie, et les deux partent sur le Drive', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    let c = a;
    for (const version of ['v2', 'v3']) {
      c = m.recharger(c, version);
      c.etat.jeton = false;
      await c.sauv.demarrer();
      await agir(c, [{ store: 'reponses', put: { id: `apres-${version}`, question: 'q0' } }]);
    }
    const reponses = (await c.base.lireTout('avant-migration')).map((l) => (l.tables as Record<string, unknown[]>).reponses!.length);
    expect(reponses).toEqual([6, 7]); // l'état d'avant la v2 n'est pas écrasé par la v3
    c.etat.jeton = true;
    await c.sauv.reprendre();
    const copies = (await c.sauv.listerCopies()).filter((x) => x.genre === 'version');
    const comptes = await Promise.all(copies.map(async (x) => (await c.sauv.apercuCopie(x.id))?.comptes.reponses));
    expect(comptes.sort()).toEqual([6, 7]);
    expect(await c.base.lireTout('avant-migration')).toEqual([]);
    expect(c.sauv.enAttente).toBe(0);
  });
  it('mise à jour des données coupée puis reprise : la copie d\'avant n\'est pas remplacée par des données à moitié changées', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.recharger(a, 'v2');
    b.etat.enLigne = false;
    await b.sauv.demarrer();
    await agir(b, [{ store: 'reponses', put: { id: 'changee', question: 'q0' } }]);
    await b.base.ecrireMeta({ derniereVersionVue: 'v1' }); // l'app s'est arrêtée avant la fin
    const c = m.recharger(b, 'v2');
    c.etat.enLigne = false;
    await c.sauv.demarrer();
    expect((await c.base.lireTout('avant-migration')).map((l) => (l.tables as Record<string, unknown[]>).reponses!.length)).toEqual([6]);
  });
});

describe('journal : une absence de session n\'est pas une erreur (retouche 3 de l\'étape 3)', () => {
  it('copie « Avant la version » sans session Google : gardée dans le navigateur, sans rien écrire dans le journal', async () => {
    const m = new Monde();
    const a = m.contexte('A', { build: 'v1' });
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const b = m.recharger(a, 'v2');
    b.etat.jeton = false; // jeton expiré à la réouverture de l'app
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('pret');
    expect((await b.base.lireMeta()).copieVersionEnAttente?.libelle).toContain('Avant la version');
    expect(b.erreurs).toEqual([]);
  });
});

describe('à la lecture, une progression qui pointe vers des éléments absents n\'est jamais nettoyée', () => {
  it('les éléments sont mis de côté (rien n\'est effacé), l\'envoi n\'est pas bloqué, une alerte propose la dernière copie cohérente', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    // coupure d'un envoi : la progression de Drive pointe vers une question qui n'est pas dans le contenu
    const f = m.drive.parNom(N('progression'))[0]!;
    const j = JSON.parse(gunzipSync(f.contenu!).toString('utf8')) as { tables: Record<string, unknown[]> };
    j.tables.reponses!.push({ id: 'orpheline', question: 'q-inconnue' });
    f.contenu = new Uint8Array(require('node:zlib').gzipSync(JSON.stringify(j)));
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect(await ids(b, 'reponses')).toContain('orpheline'); // jamais nettoyée
    expect(b.sauv.meta!.misDeCote).toContain('orpheline');
    expect(b.sauv.alertes().some((x) => x.id === 'mis-de-cote')).toBe(true);
    await agir(b, [{ store: 'reponses', put: { id: 'ok', question: 'q0' } }]);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.blocage).toBeNull(); // un élément mis de côté n'est pas une erreur d'intégrité
    expect(idsDrive(m)).toContain('orpheline');
  });
});

describe('export et import (section 2.4, « Fiabilité »)', () => {
  it('l\'export contient tout (images comprises) et l\'import suit les règles d\'une restauration', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    const img = new Uint8Array([9, 8, 7, 6]);
    const { sha256Hex } = await import('../src/domain/empreintes');
    await agir(a, [...jeu(3), { store: 'images-ajoutees', put: { id: await sha256Hex(img), mime: 'image/jpeg', octets: img.buffer } }]);
    await a.sauv.demarrer();
    const texte = await a.sauv.exporterDonnees();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, [{ store: 'reponses', put: { id: 'locale-b', question: 'q0' } }, { store: 'flashcards', put: { id: 'fb', r: 'x', v: 'y' } }]);
    await b.sauv.envoyerMaintenant();
    expect(await b.sauv.importerDonnees(texte)).toBe(true);
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses')); // les données de l'export ont remplacé les autres
    expect(new Uint8Array((await b.base.lireTout('images-ajoutees'))[0]!.octets as ArrayBuffer)).toEqual(img);
    expect((await b.sauv.listerCopies()).filter((c) => c.genre === 'securite')).toHaveLength(1); // copie de sécurité d'abord
    const securite = (await b.sauv.listerCopies()).find((c) => c.genre === 'securite')!;
    expect((await b.sauv.apercuCopie(securite.id))?.comptes.reponses).toBe(10);
    expect(securite.nom).toMatch(/— Avant import$/); // et non « Avant restauration »
    expect(b.sauv.meta!.revisionLocale).toBeGreaterThan(a.sauv.meta!.revisionLocale);
    expect(idsDrive(m)).not.toContain('locale-b'); // devenu la référence sur Drive
  });
  it('un fichier qui n\'est pas un export, abîmé ou d\'un format plus récent est refusé, rien n\'est changé', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const bon = JSON.parse(await a.sauv.exporterDonnees());
    const avant = await ids(a, 'reponses');
    const nb = m.drive.journal.length;
    for (const x of ['pas du json', '{"a":1}', JSON.stringify({ ...bon, fichiers: { ...bon.fichiers, contenu: { ...bon.fichiers.contenu, format: 9 } } }), JSON.stringify({ ...bon, fichiers: { ...bon.fichiers, traits: { ...bon.fichiers.traits, tables: { traits: 'x' } } } })]) {
      expect(await a.sauv.importerDonnees(x)).toBe(false);
      expect(a.sauv.message).toMatch(/rien n'a été changé/i);
      a.sauv.blocage = null;
    }
    expect(await ids(a, 'reponses')).toEqual(avant);
    expect(m.drive.journal.slice(nb).filter((j) => j.methode !== 'GET')).toEqual([]);
  });
});

describe('indicateur et alertes', () => {
  it('« Dernière sauvegarde il y a 2 jours » quand aucune sauvegarde n\'a réussi depuis plus de 24 h alors que je suis connecté', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    expect(a.sauv.alertes().some((x) => x.id === 'retard')).toBe(false);
    m.avancer(2, 1);
    expect(a.sauv.alertes().find((x) => x.id === 'retard')?.texte).toBe('Dernière sauvegarde il y a 2 jours');
    expect(a.sauv.alertesNonVues()).toBe(1);
    await a.sauv.marquerAlertesVues();
    expect(a.sauv.alertesNonVues()).toBe(0);
    a.etat.jeton = false; // pas connecté : pas d'alerte
    expect(a.sauv.alertes().some((x) => x.id === 'retard')).toBe(false);
  });
  it('les quatre états : tout est sauvegardé (avec l\'heure), en cours, hors ligne (orange), bloquée (rouge)', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    expect(a.sauv.indicateur().libelle).toMatch(/^Tout est sauvegardé \(\d{2}:\d{2}\)$/);
    expect(a.sauv.indicateur().etat).toBe('ok');
    await agir(a, [{ store: 'reponses', put: { id: 'z', question: 'q0' } }]);
    expect(a.sauv.indicateur()).toEqual({ etat: 'encours', libelle: 'Sauvegarde en cours…' });
    a.etat.enLigne = false;
    expect(a.sauv.indicateur()).toEqual({ etat: 'hors-ligne', libelle: 'Hors ligne : 1 modification en attente' });
    a.sauv.blocage = { code: 'refus', message: 'x' };
    expect(a.sauv.indicateur()).toEqual({ etat: 'bloquee', libelle: 'Sauvegarde bloquée — toucher pour voir' });
  });
});

describe('jeu de données d\'avril (section 12 bis)', () => {
  it('au volume de fin d\'année, tout se sauvegarde, la progression compressée reste ≤ 2 Mo, et tout revient dans une base vide', async () => {
    const { creerJeu } = await import('../scripts/jeu-de-donnees');
    const tables = creerJeu();
    const m = new Monde();
    const a = m.contexte('A');
    for (const [store, lignes] of Object.entries(tables)) {
      if (store === 'reglages') continue;
      for (let i = 0; i < lignes.length; i += 2000) await agir(a, lignes.slice(i, i + 2000).map((put) => ({ store, put }) as never));
    }
    await a.sauv.demarrer();
    expect(a.sauv.blocage).toBeNull();
    const taille = (code: string) => m.drive.parNom(N(code))[0]!.contenu!.byteLength;
    const tailles = { contenu: taille('contenu'), traits: taille('traits'), progression: taille('progression') };
    expect(tailles.progression).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(tailles.contenu).toBeLessThan(5 * 1024 * 1024);
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    for (const s of ['questions', 'flashcards', 'reponses', 'niveaux-cartes', 'seances', 'jours', 'lignes', 'traits', 'fichiers-drive']) expect((await ids(b, s)).length, s).toBe(tables[s]!.length);
  }, 120_000);
});

describe('corrections issues de la relecture de fin d\'étape', () => {
  async function deux(m: Monde) {
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    return { a, b };
  }

  it('une modification faite PENDANT la lecture de la sauvegarde Drive n\'est jamais effacée : la mise à jour est refusée et reprise', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'reponses', put: { id: 'deA', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    let fait = false;
    b.fetchHook = async (url, _i, suite) => {
      if (!fait && url.includes(idProg) && url.includes('alt=media')) { fait = true; await agir(b, [{ store: 'reponses', put: { id: 'pendantLaLecture', question: 'q0' } }]); }
      return suite();
    };
    await b.sauv.reprendre();
    b.fetchHook = null;
    expect(fait).toBe(true);
    expect(await ids(b, 'reponses')).toContain('pendantLaLecture'); // jamais effacée
    expect(await ids(b, 'reponses')).not.toContain('deA');
    await vi.waitFor(() => expect(b.sauv.phase).toBe('conflit')); // la décision est reprise avec la modification : un choix, pas un effacement
    expect(idsDrive(m)).not.toContain('pendantLaLecture');
  });

  it('une modification faite pendant que l\'écran « restaurer ma sauvegarde » est ouvert n\'est pas effacée par la restauration', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('proposition');
    await agir(b, [{ store: 'reponses', put: { id: 'tapee', question: 'q0' } }]);
    await b.sauv.restaurerProposition();
    expect(await ids(b, 'reponses')).toContain('tapee');
    await vi.waitFor(() => expect(b.sauv.phase).toBe('conflit'));
    expect(idsDrive(m)).not.toContain('tapee');
  });

  it('navigateur vide mais Drive plein : la restauration d\'une copie fait d\'abord une copie de sécurité de ce que le Drive contient', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('Ancienne');
    await agir(a, [{ store: 'reponses', put: { id: 'recente', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    const copie = (await a.sauv.listerCopies()).find((c) => c.nom.includes('Ancienne'))!;
    const b = m.contexte('B'); // base vide
    await b.sauv.demarrer();
    await b.sauv.restaurerCopie(copie.id);
    const secu = (await b.sauv.listerCopies()).filter((c) => c.genre === 'securite');
    expect(secu).toHaveLength(1);
    expect((await b.sauv.apercuCopie(secu[0]!.id))?.comptes.reponses).toBe(10); // l'état du Drive d'avant, avec « recente »
  });

  it('la version de test refuse de modifier un fichier du Drive qui ne porte pas l\'étiquette « test » (même avec son identifiant), et le journal le garde', async () => {
    const m = new Monde();
    const s = m.contexte('stable');
    await agir(s, jeu(3));
    await s.sauv.demarrer();
    const stables = m.drive.courants();
    const avant = stables.map((f) => [f.id, Buffer.from(f.contenu!).toString('base64'), JSON.stringify(f.appProperties), f.trashed]);
    const t = m.contexte('test', { edition: 'test' });
    await t.sauv.demarrer();
    await t.sauv.confirmerPremiereUtilisation();
    // un identifiant stable se glisse dans la mémoire de la version de test (bug ou base copiée)
    await t.base.ecrireMeta({ idsDrive: { contenu: stables.find((f) => f.appProperties.fi === 'contenu')!.id, traits: stables.find((f) => f.appProperties.fi === 'traits')!.id, progression: stables.find((f) => f.appProperties.fi === 'progression')!.id } });
    await t.sauv.rafraichirMeta();
    const nb = m.drive.journal.length;
    await agir(t, [{ store: 'flashcards', put: { id: 'ft', r: 'x', v: 'y' } }]);
    await t.sauv.envoyerMaintenant();
    expect(stables.map((f) => [f.id, Buffer.from(f.contenu!).toString('base64'), JSON.stringify(f.appProperties), f.trashed])).toEqual(avant);
    expect(nonGet(m.drive, nb).some((j) => stables.some((f) => j.chemin.split('/').includes(f.id)))).toBe(false);
    expect(t.sauv.blocage?.code).toBe('edition');
    expect(t.erreurs.some((e) => e.source.includes('autre version'))).toBe(true);
  });

  it('série incomplète d\'un contexte disparu : après dix minutes sans changement la sauvegarde est proposée, elle n\'attend pas pour toujours', async () => {
    const m = new Monde();
    const { a } = await deux(m);
    await agir(a, [{ store: 'flashcards', put: { id: 'fq', r: 'x', v: 'y' } }]);
    const idProg = m.drive.parNom(N('progression'))[0]!.id;
    m.drive.avant.push((r) => (r.methode === 'PATCH' && r.url.pathname.includes(idProg) ? 'reseau' : undefined));
    await a.sauv.envoyerMaintenant(); // coupé après « contenu » ; A est ensuite effacé par Safari
    m.drive.avant.length = 0;
    const c = m.contexte('C'); // un navigateur neuf
    const nb = m.drive.journal.length;
    await c.sauv.demarrer();
    expect(c.sauv.phase).toBe('attente-serie');
    for (let i = 0; i < 4 && c.sauv.phase === 'attente-serie'; i++) { m.ms += 5 * 60_000; await c.sauv.reprendre(); }
    expect(c.sauv.phase).toBe('proposition');
    expect(nonGet(m.drive, nb)).toEqual([]);
    await c.sauv.restaurerProposition();
    expect(await ids(c, 'flashcards')).toContain('fq'); // contenu plus récent que la progression : sans danger
  });

  it('« Garder cet appareil » : contenu et traits repartent en entier, le Drive ne mélange jamais deux contextes', async () => {
    const m = new Monde();
    const { a, b } = await deux(m);
    await agir(a, [{ store: 'flashcards', put: { id: 'carteDeA', r: 'x', v: 'y' } }]);
    await a.sauv.envoyerMaintenant();
    await agir(b, [{ store: 'reponses', put: { id: 'repDeB', question: 'q0' } }]);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.phase).toBe('conflit');
    await b.sauv.resoudreConflit('local');
    const lu = (code: string) => JSON.parse(gunzipSync(m.drive.parNom(N(code))[0]!.contenu!).toString('utf8')) as { ctx: string; tables: Record<string, { id: string }[]> };
    expect(lu('contenu').tables.flashcards!.map((x) => x.id)).not.toContain('carteDeA'); // le contenu de B, pas celui de A
    expect(new Set([lu('contenu').ctx, lu('traits').ctx, lu('progression').ctx]).size).toBe(1);
    expect(m.drive.courants().every((f) => f.appProperties.rv === m.drive.courants()[0]!.appProperties.rv)).toBe(true);
  });

  it('un blocage « intégrité » ou « place » propose « Réessayer » ; un export aux images abîmées est refusé sans rien bloquer', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await agir(a, [{ store: 'jours', put: { id: 'jx', ligne: 'inexistante' } }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('integrite');
    expect(a.sauv.blocage?.action).toBe('reessayer');
    const bon = JSON.parse(await a.sauv.exporterDonnees());
    a.sauv.blocage = null;
    expect(await a.sauv.importerDonnees(JSON.stringify({ ...bon, images: { x: '%%pas du base64%%' } }))).toBe(false);
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.message).toMatch(/rien n'a été changé/i);
  });

  it('dossier de sauvegardes supprimé pour de bon : tout est recréé depuis les données de cet appareil, sans blocage', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    m.drive.fichiers.clear(); // suppression définitive, corbeille vidée
    await agir(a, [{ store: 'reponses', put: { id: 'apres', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.phase).toBe('pret');
    expect(m.drive.courants()).toHaveLength(3);
    expect(idsDrive(m)).toContain('apres');
    expect(a.sauv.indicateur().etat).toBe('ok');
  });

  it('le passage en arrière-plan n\'envoie rien quand rien n\'a changé, et envoie tout ce qui attend', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    const nb = m.drive.journal.length;
    await a.sauv.envoyerSiEnAttente();
    expect(nonGet(m.drive, nb)).toEqual([]);
    await agir(a, [{ store: 'reponses', put: { id: 'z', question: 'q0' } }]);
    await a.sauv.envoyerSiEnAttente();
    expect(idsDrive(m)).toContain('z');
  });
});

describe('import entre versions (section 2.3 bis, point 9)', () => {
  it('la version stable refuse un export venant de la version de test, rien n\'est changé ni envoyé', async () => {
    const m = new Monde();
    const t = m.contexte('test', { edition: 'test' });
    await agir(t, jeu(2, 'T'));
    await t.sauv.demarrer();
    await t.sauv.confirmerPremiereUtilisation();
    const exportTest = await t.sauv.exporterDonnees();
    const s = m.contexte('stable');
    await agir(s, jeu(3));
    await s.sauv.demarrer();
    const avant = await ids(s, 'reponses');
    const nb = m.drive.journal.length;
    expect(await s.sauv.importerDonnees(exportTest)).toBe(false);
    expect(s.sauv.message).toMatch(/version de test.*refuse.*rien n'a été changé/i);
    expect(await ids(s, 'reponses')).toEqual(avant);
    expect(nonGet(m.drive, nb)).toEqual([]);
  });
  it('la version de test accepte un export de la version stable, avec copie de sécurité d\'abord', async () => {
    const m = new Monde();
    const s = m.contexte('stable');
    await agir(s, jeu(3));
    await s.sauv.demarrer();
    const exportStable = await s.sauv.exporterDonnees();
    const t = m.contexte('test', { edition: 'test' });
    await agir(t, jeu(2, 'T'));
    await t.sauv.demarrer();
    await t.sauv.confirmerPremiereUtilisation();
    expect(await t.sauv.importerDonnees(exportStable)).toBe(true);
    expect(await ids(t, 'reponses')).toEqual(await ids(s, 'reponses'));
    expect((await t.sauv.listerCopies()).filter((c) => c.genre === 'securite')).toHaveLength(1);
  });
});

describe('noms des copies', () => {
  it('l\'heure a toujours deux chiffres pour les minutes (« 11h00 », pas « 11h0 »)', async () => {
    const m = new Monde(); // 10:00 UTC = 11:00 à Paris
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    const noms = (await a.sauv.listerCopies()).map((c) => c.nom);
    expect(noms.length).toBeGreaterThan(0);
    for (const n of noms) expect(n).toMatch(/ \d{2}h\d{2} — /);
    expect(noms.some((n) => n.includes(' 11h00 — '))).toBe(true);
  });
  it('la copie faite avant une restauration s\'appelle « Avant restauration »', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('Ancienne');
    const copie = (await a.sauv.listerCopies()).find((c) => c.nom.includes('Ancienne'))!;
    await a.sauv.restaurerCopie(copie.id);
    expect((await a.sauv.listerCopies()).filter((c) => c.genre === 'securite').every((c) => /— Avant restauration$/.test(c.nom))).toBe(true);
  });
});

describe('indicateur : fin de série et attente de connexion', () => {
  it('les copies datées qui suivent un envoi ne comptent pas comme « Sauvegarde en cours… » : l\'indicateur passe à « Tout est sauvegardé » dès que les données sont envoyées', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    m.avancer(1); // le lendemain : une copie quotidienne est due après l'envoi
    await agir(a, [{ store: 'reponses', put: { id: 'z', question: 'q0' } }]);
    let pendantCopies = '';
    a.fetchHook = async (url, i, suite) => {
      if (!pendantCopies && (/\/copy/.test(url) || (i?.method === 'POST' && /\/files\?/.test(url)))) pendantCopies = a.sauv.indicateur().libelle;
      return suite();
    };
    await a.sauv.envoyerMaintenant();
    expect(pendantCopies).toMatch(/^Tout est sauvegardé/); // la copie est en train de se faire, et l'indicateur dit déjà que c'est fini
    expect(a.sauv.seriesReussies).toBeGreaterThan(0);
  });
  it('des modifications en attente alors que Google n\'est plus connecté : « en attente : reconnecte-toi à Google », pas « en cours »', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(2));
    await a.sauv.demarrer();
    a.etat.jeton = false;
    await agir(a, [{ store: 'reponses', put: { id: 'z', question: 'q0' } }]);
    expect(a.sauv.indicateur()).toEqual({ etat: 'attente', libelle: 'Sauvegarde en attente : reconnecte-toi à Google — toucher pour voir' });
  });
});
