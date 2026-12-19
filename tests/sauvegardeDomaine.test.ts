import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { md5Hex, sha256Hex, compresser, decompresser } from '../src/domain/empreintes';
import {
  FICHIERS, FORMAT_ACTUEL, MAX_PROPRIETE, choisirCourants, coherenceVersions, compter, controleIntegrite, copieDuJourDue, copieHebdomadaireDue, copiesAElaguer, dateParis,
  decider, dernierDimancheSoir, effacerIdentifiantsEcriture, estVide, etatSerie, gardeFou, lireProprietes, migrerEnveloppe, repartirTables, revisionApresRestauration,
  nomCopieAffiche, texteComptes, tablesPourFichier, validerEnveloppe, versProprietes, type Enveloppe, type EntreeDecision, type FichierTrouve, type InfoCopie, type Migrations,
} from '../src/domain/sauvegarde';

const env = (o: Partial<Enveloppe> = {}): Enveloppe => ({ app: 'revision-pass', fichier: 'progression', format: 1, ed: 'stable', rev: 1, ctx: 'c', date: '2026-12-19T00:00:00Z', version: 1, tables: {}, ...o });

describe('empreintes', () => {
  const t = (s: string) => new TextEncoder().encode(s);
  it('MD5 donne les valeurs de référence (RFC 1321), y compris au-delà d\'un bloc', () => {
    expect(md5Hex(t(''))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex(t('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex(t('12345678901234567890123456789012345678901234567890123456789012345678901234567890'))).toBe('57edf4a22be3c955ac49da2e2107b67a');
  });
  it('SHA-256 donne la valeur de référence', async () => {
    expect(await sha256Hex(t('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('la compression gzip fait un aller-retour exact', async () => {
    const x = t('é'.repeat(5000) + 'fin');
    expect(await decompresser(await compresser(x))).toEqual(x);
  });
});

describe('format des fichiers et migrations (section 2.3 bis, point 4)', () => {
  it('refuse ce qui n\'est pas une sauvegarde, un mauvais fichier, une table abîmée', () => {
    expect(validerEnveloppe(null, 'contenu').ok).toBe(false);
    expect(validerEnveloppe({ app: 'autre' }, 'contenu').ok).toBe(false);
    expect(validerEnveloppe(env({ fichier: 'traits' }), 'contenu').ok).toBe(false);
    expect(validerEnveloppe(env({ tables: { cartes: 'x' } as never }), 'progression').ok).toBe(false);
    expect(validerEnveloppe(env({ tables: { cartes: [1] } as never }), 'progression').ok).toBe(false);
    expect(validerEnveloppe(env({ rev: 'x' as never }), 'progression').ok).toBe(false);
  });
  it('un fichier d\'un format plus récent est refusé avec « Mets à jour le site »', () => {
    const v = validerEnveloppe(env({ format: FORMAT_ACTUEL + 1 }), 'progression');
    expect(v.ok).toBe(false);
    if (!v.ok) { expect(v.plusRecent).toBe(true); expect(v.raison).toContain('Mets à jour le site'); }
  });
  it('enchaîne les migrations depuis N\'IMPORTE quel ancien format, sans rien perdre', () => {
    const mig: Migrations = {
      1: (e) => ({ ...e, tables: { ...e.tables, a: [{ id: 'x', v1: true }] } }),
      2: (e) => ({ ...e, tables: { ...e.tables, a: e.tables.a!.map((l) => ({ ...l, v2: true })) } }),
    };
    const depuis1 = migrerEnveloppe(env({ format: 1 }), mig, 3);
    expect(depuis1.format).toBe(3);
    expect(depuis1.tables.a).toEqual([{ id: 'x', v1: true, v2: true }]);
    const depuis2 = migrerEnveloppe(env({ format: 2, tables: { a: [{ id: 'y' }] } }), mig, 3);
    expect(depuis2.tables.a).toEqual([{ id: 'y', v2: true }]);
    const original = env({ format: 1 });
    migrerEnveloppe(original, mig, 3);
    expect(original.format).toBe(1); // l'ancien exemple n'est pas modifié
    expect(() => migrerEnveloppe(env({ format: 1 }), {}, 2)).toThrow();
  });
  it('chaque format déjà publié a son exemple fictif, et se lit toujours', () => {
    const ex = JSON.parse(readFileSync('tests/formats/format-1.json', 'utf8')) as Record<string, unknown>;
    for (let f = 1; f <= FORMAT_ACTUEL; f++) {
      const e = JSON.parse(readFileSync(`tests/formats/format-${f}.json`, 'utf8')) as Record<string, unknown>;
      for (const nom of FICHIERS) {
        const v = validerEnveloppe(e[nom], nom);
        expect(v.ok, `format ${f}, ${nom}`).toBe(true);
        if (v.ok) expect(migrerEnveloppe(v.enveloppe).format).toBe(FORMAT_ACTUEL);
      }
    }
    expect(ex.contenu).toBeTruthy();
  });
  it('la progression exige un contenu et des traits de la version qu\'elle utilise ou plus récents', () => {
    const c = env({ fichier: 'contenu', version: 3 }), tr = env({ fichier: 'traits', version: 2 });
    expect(coherenceVersions(c, tr, env({ cv: 3, tv: 2 }))).toBeNull();
    expect(coherenceVersions(c, tr, env({ cv: 4, tv: 2 }))).toContain('contenu');
    expect(coherenceVersions(c, tr, env({ cv: 3, tv: 3 }))).toContain('traits');
    expect(coherenceVersions(env({ fichier: 'contenu', version: 9 }), tr, env({ cv: 3, tv: 2 }))).toBeNull(); // plus récent : sans danger
  });
  it('une donnée inconnue du code n\'est jamais effacée : gardée telle quelle, ressortie sous son nom d\'origine', () => {
    const e = env({ tables: { lignes: [{ id: 'l1', champInconnu: 42 }], magasinFutur: [{ id: 'z', x: 1 }] }, extras: { nouveauChamp: true } });
    const { connues, inconnues } = repartirTables(e);
    expect(connues.lignes).toEqual([{ id: 'l1', champInconnu: 42 }]);
    expect(connues.magasinFutur).toBeUndefined();
    expect(inconnues.length).toBe(2);
    const reparti = tablesPourFichier({ ...connues, inconnus: inconnues as never }, 'progression');
    expect(reparti.magasinFutur).toEqual([{ id: 'z', x: 1 }]);
  });
  it('les images ajoutées ne partent jamais dans « contenu » : seulement leur référence', () => {
    const t = tablesPourFichier({ 'images-ajoutees': [{ id: 'abc', mime: 'image/jpeg', octets: new ArrayBuffer(1000) }] }, 'contenu');
    expect(t['images-ajoutees']).toEqual([{ id: 'abc', mime: 'image/jpeg' }]);
  });
});

describe('garde-fou des 20 %', () => {
  it('ne bloque pas sans sauvegarde précédente, ni pour une petite perte ou un gain', () => {
    expect(gardeFou(0, null).bloque).toBe(false);
    expect(gardeFou(100, 100).bloque).toBe(false);
    expect(gardeFou(80, 100).bloque).toBe(false); // exactement 20 %
    expect(gardeFou(150, 100).bloque).toBe(false);
  });
  it('bloque des données vides et une perte de plus de 20 %', () => {
    expect(gardeFou(0, 500).bloque).toBe(true);
    expect(gardeFou(79, 100).bloque).toBe(true);
    expect(gardeFou(79, 100).raison).toContain('21 %');
  });
  it('compte les lignes, flashcards, réponses, traits et la corbeille (une suppression récupérable n\'est pas une perte)', () => {
    expect(compter({ lignes: [{ id: 1 }], flashcards: [{ id: 1 }, { id: 2 }], reponses: [{ id: 1 }], traits: [{ id: 1 }], corbeille: [{ id: 1 }], jours: [{ id: 1 }] })).toBe(6);
  });
  it('une base qui n\'a que ses réglages est vide', () => {
    expect(estVide({ reglages: [{ id: 'google' }] })).toBe(true);
    expect(estVide({ reglages: [{ id: 'google' }], reponses: [{ id: 'r' }] })).toBe(false);
  });
});

describe('contrôle d\'intégrité avant l\'envoi', () => {
  const rev = { locale: 5, envoyee: 4 };
  it('accepte des données cohérentes', () => {
    expect(controleIntegrite({ questions: [{ id: 'q1' }], reponses: [{ id: 'r', question: 'q1' }], lignes: [{ id: 'l' }], jours: [{ id: 'j', ligne: 'l' }], flashcards: [{ id: 'f' }], 'niveaux-cartes': [{ id: 'n', carte: 'f' }] }, rev)).toEqual([]);
  });
  it('refuse une carte sans identifiant, un J sans ligne, une réponse sans question, des révisions incohérentes', () => {
    expect(controleIntegrite({ flashcards: [{ r: 'x' }] }, rev)[0]?.message).toContain('flashcard');
    expect(controleIntegrite({ jours: [{ id: 'j', ligne: 'inexistante' }] }, rev)[0]?.message).toContain('J est rattaché');
    expect(controleIntegrite({ reponses: [{ id: 'r', question: 'inconnue' }] }, rev)[0]?.message).toContain('question inconnue');
    expect(controleIntegrite({}, { locale: 3, envoyee: 4 })[0]?.code).toBe('revisions');
  });
  it('une référence vers un élément de la corbeille ou mis de côté n\'est pas une erreur', () => {
    expect(controleIntegrite({ reponses: [{ id: 'r', question: 'supprimee' }], corbeille: [{ id: 'questions:supprimee', idOrigine: 'supprimee' }] }, rev)).toEqual([]);
    expect(controleIntegrite({ reponses: [{ id: 'r', question: 'absente' }] }, rev, new Set(['r']))).toEqual([]);
  });
});

describe('propriétés posées sur les fichiers Drive', () => {
  it('chaque propriété (clé et valeur) tient en 124 octets, même la plus longue', () => {
    const p = versProprietes({ ed: 'stable', type: 'courant', fichier: 'progression', rev: 123456, fmt: 1, ctx: 'abcd1234', rst: 'abcd1234', cv: 99999, tv: 99999, genre: 'securite', date: '2026-12-19', empreinte: 'a'.repeat(64) });
    for (const [k, v] of Object.entries(p)) expect(new TextEncoder().encode(k + v).length).toBeLessThanOrEqual(MAX_PROPRIETE);
    expect(() => versProprietes({ ed: 'stable', type: 'courant', ctx: 'x'.repeat(130) })).toThrow();
  });
  it('relit ce qu\'elle écrit, et ignore ce qui ne vient pas du site ou d\'une autre édition mal formée', () => {
    const p = { ed: 'test', type: 'courant', fichier: 'traits', rev: 12, fmt: 1, ctx: 'c1', rst: 'r1', cv: 3, tv: 4 } as const;
    expect(lireProprietes(versProprietes(p))).toEqual(p);
    expect(lireProprietes({ foo: 'bar' })).toBeNull();
    expect(lireProprietes(undefined)).toBeNull();
    expect(lireProprietes({ app: 'pass', ed: 'inconnue', ty: 'courant' })).toBeNull();
  });
});

const trouve = (id: string, rev: number | null, o: Partial<FichierTrouve> = {}): FichierTrouve => ({ id, nom: id, corbeille: false, modifie: '2026-12-19T10:00:00Z', props: rev === null ? null : { ed: 'stable', type: 'courant', fichier: 'progression', rev, ctx: 'c' }, ...o });
describe('plusieurs fichiers du même nom (section 2.3 bis, point 6)', () => {
  it('prend la révision la plus élevée, signale l\'autre, n\'efface rien', () => {
    const r = choisirCourants([{ f: 'progression', t: trouve('vieux', 3) }, { f: 'progression', t: trouve('neuf', 9) }, { f: 'contenu', t: trouve('c', 9) }]);
    expect(r.choisis.progression?.id).toBe('neuf');
    expect(r.doublons.map((d) => d.id)).toEqual(['vieux']);
    expect(r.choisis.contenu?.id).toBe('c');
  });
  it('à révision égale, préfère celui qui n\'est pas dans la corbeille, puis le plus récent', () => {
    expect(choisirCourants([{ f: 'progression', t: trouve('a', 5, { corbeille: true }) }, { f: 'progression', t: trouve('b', 5) }]).choisis.progression?.id).toBe('b');
    expect(choisirCourants([{ f: 'progression', t: trouve('a', 5, { modifie: '2026-12-18T00:00:00Z' }) }, { f: 'progression', t: trouve('b', 5) }]).choisis.progression?.id).toBe('b');
  });
  it('l\'état de la série dit si les trois fichiers sont à la même révision', () => {
    const f = (fi: 'contenu' | 'traits' | 'progression', rev: number, ctx = 'c') => trouve(fi, rev, { props: { ed: 'stable', type: 'courant', fichier: fi, rev, ctx } });
    expect(etatSerie({})).toMatchObject({ presents: 0, revMax: null, complete: false });
    expect(etatSerie({ contenu: f('contenu', 5), traits: f('traits', 5), progression: f('progression', 5) })).toMatchObject({ complete: true, revMax: 5 });
    expect(etatSerie({ contenu: f('contenu', 6, 'moi'), traits: f('traits', 5), progression: f('progression', 5) })).toMatchObject({ complete: false, revMax: 6, contexteDeLaRevMax: 'moi' });
    expect(etatSerie({ contenu: f('contenu', 5) })).toMatchObject({ complete: false, presents: 1 });
  });
});

describe('décision à l\'ouverture (verrou au démarrage, révisions, conflits)', () => {
  const base: EntreeDecision = { vide: false, jamaisSynchronise: false, enAttente: false, revDrive: 10, revEnvoyee: 10, driveEstNotre: false, serieIncomplete: false, premiereConfirmee: true };
  it('aucune sauvegarde trouvée : base vide → question « première utilisation » ; sinon on crée', () => {
    expect(decider({ ...base, revDrive: null, vide: true, premiereConfirmee: false })).toBe('question-premiere');
    expect(decider({ ...base, revDrive: null, vide: true, premiereConfirmee: true })).toBe('creer');
    expect(decider({ ...base, revDrive: null, vide: false, premiereConfirmee: false })).toBe('creer');
  });
  it('base vide + sauvegarde sur Drive → restauration proposée, jamais d\'envoi', () => {
    expect(decider({ ...base, vide: true, jamaisSynchronise: true, revEnvoyee: 0 })).toBe('proposer-restauration');
  });
  it('jamais synchronisé mais des données locales ET une sauvegarde Drive → conflit', () => {
    expect(decider({ ...base, vide: false, jamaisSynchronise: true, revEnvoyee: 0 })).toBe('conflit');
  });
  it('Drive a avancé : rien en attente → mise à jour ; modifications en attente → conflit', () => {
    expect(decider({ ...base, revDrive: 12 })).toBe('mettre-a-jour');
    expect(decider({ ...base, revDrive: 12, enAttente: true })).toBe('conflit');
  });
  it('un envoi coupé du MÊME contexte n\'est pas un conflit', () => {
    expect(decider({ ...base, revDrive: 12, enAttente: true, driveEstNotre: true, serieIncomplete: true })).toBe('rien');
  });
  it('une série incomplète écrite par un autre contexte : on attend', () => {
    expect(decider({ ...base, revDrive: 12, serieIncomplete: true })).toBe('attendre-serie');
  });
  it('rien de neuf : rien', () => {
    expect(decider(base)).toBe('rien');
    expect(decider({ ...base, enAttente: true })).toBe('rien');
  });
  it('la révision d\'une restauration est au-dessus de tous les numéros existants', () => {
    expect(revisionApresRestauration(10, 7, 12)).toBe(13);
    expect(revisionApresRestauration(null, undefined, 0)).toBe(1);
  });
});

describe('copies datées (horloge simulée, heure de Paris)', () => {
  const copie = (genre: InfoCopie['genre'], date: string, rev = 1): InfoCopie => ({ id: `${genre}${date}`, nom: date, genre, date, rev });
  const t = (iso: string): number => Date.parse(iso);
  it('le jour d\'une copie suit l\'heure de Paris, y compris près de minuit et au changement d\'heure', () => {
    expect(dateParis(t('2026-12-19T23:30:00Z'))).toBe('2026-12-20'); // 00 h 30 à Paris
    expect(dateParis(t('2027-03-28T00:30:00Z'))).toBe('2027-03-28');
    expect(dateParis(t('2027-07-01T21:59:00Z'))).toBe('2027-07-01');
  });
  it('une copie par jour, seulement si quelque chose a changé depuis la dernière copie', () => {
    const ms = t('2026-12-19T10:00:00Z');
    expect(copieDuJourDue([], ms, 3)).toBe(true);
    expect(copieDuJourDue([copie('jour', '2026-12-19', 3)], ms, 5)).toBe(false); // déjà une copie aujourd'hui
    expect(copieDuJourDue([copie('jour', '2026-12-18', 3)], ms, 3)).toBe(false); // rien n'a changé : jamais de copie identique
    expect(copieDuJourDue([copie('jour', '2026-12-18', 3)], ms, 4)).toBe(true);
    expect(copieDuJourDue([copie('nommee', '2026-12-18', 8)], ms, 8)).toBe(false); // identique à une copie nommée
  });
  it('copie hebdomadaire : chaque dimanche soir, ou à la première ouverture qui suit', () => {
    expect(dernierDimancheSoir(t('2026-12-20T16:00:00Z'))).toBe('2026-12-13'); // dimanche 17 h à Paris : pas encore le soir
    expect(dernierDimancheSoir(t('2026-12-20T17:30:00Z'))).toBe('2026-12-20'); // 18 h 30 à Paris
    expect(dernierDimancheSoir(t('2026-12-23T10:00:00Z'))).toBe('2026-12-20');
    expect(copieHebdomadaireDue([], t('2026-12-20T17:30:00Z'))).toBe(true);
    expect(copieHebdomadaireDue([copie('semaine', '2026-12-20')], t('2026-12-23T10:00:00Z'))).toBe(false);
    expect(copieHebdomadaireDue([copie('semaine', '2026-12-13')], t('2026-12-23T10:00:00Z'))).toBe(true); // dimanche manqué : première ouverture qui suit
  });
  it('on ne garde que 30 jours de copies quotidiennes ; hebdomadaires jusqu\'à fin juin 2027 ; nommées, « avant la version », sécurité : jamais ; la plus récente : jamais', () => {
    const ms = t('2027-02-01T10:00:00Z');
    const toutes = [copie('jour', '2026-12-01'), copie('jour', '2027-01-20'), copie('semaine', '2026-11-01'), copie('nommee', '2026-10-01'), copie('version', '2026-10-02'), copie('securite', '2026-10-03')];
    expect(copiesAElaguer(toutes, ms).map((c) => c.id)).toEqual(['jour2026-12-01']);
    expect(copiesAElaguer(toutes, t('2027-07-05T10:00:00Z')).map((c) => c.id).sort()).toEqual(['jour2026-12-01', 'semaine2026-11-01']); // la plus récente (jour 2027-01-20) reste
    expect(copiesAElaguer([copie('jour', '2026-01-01')], ms)).toEqual([]); // la plus récente (ici l'unique) n'est jamais supprimée
  });
});

describe('version de test : identifiants d\'écriture effacés à la copie des vraies données', () => {
  it('ne touche à rien tant qu\'aucun identifiant n\'est déclaré, et ne perd aucune ligne', () => {
    const t = { jours: [{ id: 'j', ligne: 'l', x: 1 }], flashcards: [{ id: 'f' }] };
    expect(effacerIdentifiantsEcriture(t)).toEqual(t);
  });
});

describe('textes affichés (accords, heures)', () => {
  it('« 1 réglage » au singulier, « 2 réglages » au pluriel, et 0 au singulier', () => {
    expect(texteComptes({ reglages: 1 })).toBe('1 réglage');
    expect(texteComptes({ reglages: 2, flashcards: 1, reponses: 0 })).toBe('2 réglages, 1 flashcard, 0 réponse');
    expect(texteComptes({ 'images-ajoutees': 1, lignes: 3, 'niveaux-cartes': 1, jours: 1 })).toBe('1 image ajoutée, 3 lignes du tableau de suivi, 1 niveau de carte, 1 J');
    expect(texteComptes({})).toBe('aucune donnée (seulement des réglages)');
  });
  it('« 22h0 » s\'écrit « 22h00 » dans la liste des copies, sans toucher aux autres heures', () => {
    expect(nomCopieAffiche('2026-12-19 22h0 — Copie quotidienne')).toBe('2026-12-19 22h00 — Copie quotidienne');
    expect(nomCopieAffiche('2026-12-19 08h5 — Copie')).toBe('2026-12-19 08h05 — Copie');
    expect(nomCopieAffiche('2026-12-19 22h30 — Copie')).toBe('2026-12-19 22h30 — Copie');
    expect(nomCopieAffiche('2026-12-19 22h00 — Copie')).toBe('2026-12-19 22h00 — Copie');
  });
});
