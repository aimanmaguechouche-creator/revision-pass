// Quels fichiers sont lus (sections 6.1 et 6.2), et rangement complet avec un faux Drive et de faux PDF.
import { describe, expect, it } from 'vitest';
import { situer } from '../src/domain/matieres';
import { classer, reglagesMatieresParDefaut, type ReglagesMatieres } from '../src/domain/rangement';

const SUP = 'PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2';
const COUR = 'PREPA 2026-2027 / Supmed / S2';
const pdf = (nom: string, chemin: string) => ({ nom, chemin, mime: 'application/pdf' });

describe('dossiers suivis : année, source, dossier de matière', () => {
  it('situe un fichier', () => {
    expect(situer(['Drive PASS 2026/2027', 'PREPA AVANT 2026-2027', 'PREPA 2025-2026', 'Supmed', 'S2', 'Biologie cellulaire approfondie', 'Cours']))
      .toMatchObject({ annee: 'precedente', source: 'supmed', dossierMatiere: 'Biologie cellulaire approfondie', reste: ['Cours'] });
    expect(situer(['PREPA 2025-2026', 'Cappec 25-26', 'S2', 'Biologie moléculaire', 'ACC'])).toMatchObject({ source: 'cappec', cle: 'cappec:biologie moleculaire' });
    expect(situer(['PREPA 2026-2027', 'Supmed', 'S2', 'Anatomie par module', 'Thorax', 'Cours'])).toMatchObject({ dossierMatiere: 'Thorax', reste: ['Cours'] });
    expect(situer(['PREPA 2024-2025', 'S2']).ignore).toMatch(/2024-2025/);
    expect(situer(['PREPA 2026-2027', 'Galien', 'S2']).ignore).toMatch(/Galien/);
  });
});

describe('quels fichiers sont lus', () => {
  const r = reglagesMatieresParDefaut();
  const cls = (nom: string, chemin: string, rr: ReglagesMatieres = r) => classer(pdf(nom, chemin), 'Drive PASS 2026/2027', rr);
  it('les fiches « FC » directement dans « Cours » ; pas les sous-dossiers FC Anticipées ou BCCA', () => {
    expect(cls('FC actu 2 - Radioactivité 2sur4.pdf', `${COUR} / Biophysique appliquée/Physiologie / Cours`)).toMatchObject({ aLire: true, matiere: 'biophysique', genre: 'fiche' });
    expect(cls('FC actu 2.pdf', `${COUR} / Biologie cellulaire approfondie / Cours / FC Anticipées`)).toMatchObject({ aLire: false, raison: expect.stringMatching(/FC Anticipées/) });
    expect(cls('FC actu 2.pdf', `${COUR} / Biologie cellulaire approfondie / Cours / BCCA`).aLire).toBe(false);
    expect(cls('ACC sujet 2.pdf', `${COUR} / Biologie cellulaire approfondie / ACC`)).toMatchObject({ aLire: false, genre: 'annale' });
  });
  it('anatomie : jamais la fiche de l\'année précédente ; les fonds de schéma où qu\'ils soient', () => {
    expect(cls('FC2-Parois-du-thorax-Partie3.pdf', `${SUP} / Anatomie par module / Paroi du tronc / Cours`)).toMatchObject({ aLire: false, raison: expect.stringMatching(/jamais/) });
    expect(cls('FC2-Parois-du-thorax-Partie3.pdf', `${COUR} / Anatomie par module / Paroi du tronc / Cours`)).toMatchObject({ aLire: true, matiere: 'anat-tronc' });
    expect(cls('Fonds de schéma thorax.pdf', `${COUR} / Anatomie par module / Paroi du tronc / Schémas`)).toMatchObject({ aLire: true, genre: 'fond' });
  });
  it('année précédente : selon la case « importer de l\'année précédente : cours »', () => {
    const chemin = `${SUP} / Biostatistiques / Cours`;
    expect(cls('FC actu 1 - Tests.pdf', chemin).aLire).toBe(true);
    expect(cls('FC actu 1 - Tests.pdf', chemin, { ...r, imports: { biostat: { cours: false, qcm: true, annales: true } } }).aLire).toBe(false);
  });
  it('dossier de matière : mon association prime sur la proposition ; inconnu ou ignoré : pas lu', () => {
    const chemin = `${COUR} / Biostatistiques / Cours`;
    expect(cls('FC actu 1.pdf', chemin, { ...r, associations: { 'supmed:biostatistiques': null } })).toMatchObject({ aLire: false, raison: expect.stringMatching(/ignoré/) });
    expect(cls('FC actu 1.pdf', `${COUR} / Dossier inconnu / Cours`)).toMatchObject({ aLire: false, raison: expect.stringMatching(/pas encore associé/) });
    expect(cls('FC actu 1.pdf', `${COUR} / Module kiné / Cours`).raison).toMatch(/ignoré/);
    expect(cls('FC actu 1.pdf', `${COUR} / Dossier inconnu / Cours`, { ...r, associations: { 'supmed:dossier inconnu': 'bca' } }).aLire).toBe(true);
  });
  it('rien du semestre 1 ni hors des dossiers de matière', () => {
    expect(cls('FC actu 1.pdf', 'PREPA 2026-2027 / Supmed / Divers').aLire).toBe(false);
  });
});

// Retours de l'iPad du 20/12 : les dossiers suivis s'appellent tous « S2 » ; leur chemin complet vient de leurs dossiers parents.
describe('dossiers suivis nommés « S2 » : source et année lues dans le chemin du dossier suivi', () => {
  const r = reglagesMatieresParDefaut();
  const RACINE_CAPEC = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Cappec 25-26 / S2';
  const RACINE_SUP = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2';
  const RACINE_COUR = 'Drive PASS 2026/2027 / PREPA 2026-2027 / Supmed / S2';
  it('CAPEC reconnu, année reconnue', () => {
    expect(classer(pdf('ACC sujet 1.pdf', 'Biologie moléculaire / ACC'), RACINE_CAPEC, r)).toMatchObject({ cleDossier: 'cappec:biologie moleculaire', annee: 'precedente', matiere: 'biomarqueurs' });
    expect(classer(pdf('FC actu 1.pdf', 'Biophysique appliquée / Cours'), RACINE_CAPEC, r).cleDossier).toBe('cappec:biophysique appliquee');
    expect(classer(pdf('FC actu 1.pdf', 'Biostatistiques / Cours'), RACINE_COUR, r)).toMatchObject({ cleDossier: 'supmed:biostatistiques', annee: 'courante' });
  });
  it('CAPEC : aucun cours importé (seules ses annales servent) ; une association déjà faite avant la correction est gardée', () => {
    for (const nom of ['FC 3 Enzymologie 1.pdf', 'FC3 Enzymologie 3.pdf', 'FC 2 Acides nucléiques 1.pdf', 'FC 1 Introduction a la biologie moléculaire.pdf', 'FC 4 Génome 1.pdf']) {
      expect(classer(pdf(nom, 'Biologie moléculaire / Cours'), RACINE_CAPEC, r), nom).toMatchObject({ aLire: false, raison: expect.stringMatching(/CAPEC/) });
    }
    const ancienne = { ...r, associations: { 'supmed:sciences pharmaceutiques': 'biomarqueurs' as const } };
    expect(classer(pdf('ACC sujet 1.pdf', 'Sciences pharmaceutiques / ACC'), RACINE_CAPEC, ancienne)).toMatchObject({ cleDossier: 'cappec:sciences pharmaceutiques', matiere: 'biomarqueurs' });
  });
  it('SupMédical hors anatomie : seules les fiches « FC actu » (6.1) ; l\'anatomie garde ses « FC2-… »', () => {
    for (const nom of ['FC 3 Enzymologie 1.pdf', 'FC3 Enzymologie 3.pdf', 'FC 4 Génome 1.pdf']) {
      expect(classer(pdf(nom, 'Biomarqueurs & Génétique / Cours'), RACINE_SUP, r), nom).toMatchObject({ aLire: false, raison: expect.stringMatching(/FC actu/) });
    }
    expect(classer(pdf('FC actu 3 - Enzymologie 1sur2.pdf', 'Biomarqueurs & Génétique / Cours'), RACINE_SUP, r).aLire).toBe(true);
    // Un numéro entre « FC » et « actu » (demande du 31/12/2026).
    for (const nom of ['FC 4 actu - Chapitre fictif.pdf', 'FC4 actu Chapitre fictif 1sur2.pdf', 'FC-4 actu Chapitre fictif.pdf', 'fc 12 ACTU chapitre fictif.PDF', 'FC 4 - actu Chapitre fictif.pdf']) {
      expect(classer(pdf(nom, 'Biologie de la reproduction / Cours'), RACINE_SUP, r), nom).toMatchObject({ aLire: true, matiere: 'reproduction', genre: 'fiche' });
      expect(classer(pdf(nom, 'Biologie de la reproduction / Cours / Anciennes'), RACINE_SUP, r).aLire, nom).toBe(false);
      expect(classer(pdf(nom, 'Biologie de la reproduction / ACC'), RACINE_SUP, r).aLire, nom).toBe(false);
    }
    expect(classer(pdf('FC 4 actu - Chapitre fictif.pdf', 'Biologie moléculaire / Cours'), RACINE_CAPEC, r).aLire).toBe(false);
    expect(classer(pdf('FC2-Parois-du-thorax-Partie3.pdf', 'Anatomie par module / Paroi du tronc / Cours'), RACINE_COUR, r).aLire).toBe(true);
  });
});

// ---- rangement complet : faux Drive, vrais PDF fictifs lus par pdf.js -------------------------------------------
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { construireChapitres, type FichierSuivi } from '../src/domain/chapitres';
import type { FichierDrive } from '../src/domain/google';
import type { Couverture } from '../src/domain/fiches';
import type { Op } from '../src/services/base';
import { ErreurGoogle } from '../src/services/drive';
import { ErreurGemini } from '../src/services/gemini';
import { lirePages } from '../src/services/pdf';
import { REGLES, Rangement, type DepsRangement } from '../src/services/rangement';
import { creerPdf } from './aides/pdf';
import { couverture, fichier, tapee } from './aides/fiches';

const polices = new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname;
const CHEMIN_BCA = `${COUR} / Biologie cellulaire approfondie / Cours`;
function mondeDrive() {
  const fichiers = new Map<string, { f: FichierDrive; octets: Uint8Array }>();
  const store = new Map<string, FichierSuivi>();
  const m = {
    fichiers, store, telecharges: [] as string[], ecritures: 0, alertes: [] as string[], archives: [] as string[], gemini: [] as number[],
    listeEnPanne: null as null | Error,
    sondes: 0, sondeEnPanne: null as null | Error,
    geminiRepond: null as null | ((n: number) => Couverture),
    ajouter(id: string, nom: string, pages: { lignes: string[]; images: number }[], o: { chemin?: string; md5?: string; filigrane?: boolean; scan?: boolean } = {}) {
      const octets = creerPdf(pages.map((p, i) => ({ lignes: o.scan && i === 0 ? [] : p.lignes, image: o.filigrane || p.images > 1 || (o.scan && i === 0) })));
      fichiers.set(id, { octets, f: { id, nom, chemin: o.chemin ?? CHEMIN_BCA, mime: 'application/pdf', modifie: '2027-01-01T00:00:00Z', taille: octets.length, racine: 'R', md5: o.md5 ?? `md5-${id}`, canCopy: true } });
    },
  };
  const d: DepsRangement = {
    lister: async () => { if (m.listeEnPanne) throw m.listeEnPanne; return { fichiers: [...fichiers.values()].map((x) => x.f), noms: { R: 'Drive PASS 2026/2027' } }; },
    telecharger: async (id) => { m.telecharges.push(id); return fichiers.get(id)!.octets; },
    sonder: async () => { m.sondes++; if (m.sondeEnPanne) throw m.sondeEnPanne; },
    ouvrirPdf: async (octets) => {
      const tache = getDocument({ data: octets.slice(), standardFontDataUrl: polices });
      const doc = await tache.promise;
      return { pages: await lirePages(doc, OPS), jpeg: async () => new Uint8Array([1, 2, 3]), fermer: () => tache.destroy() };
    },
    lireCouvertureGemini: async (_j, n) => {
      m.gemini.push(n);
      if (!m.geminiRepond) throw new ErreurGemini('sans-cle', 'Aucune clé Gemini : saisis-la dans Réglages > Compte et Gemini.');
      return { couverture: m.geminiRepond(n), modele: 'rapide' };
    },
    lireTout: async () => [...store.values()].map((x) => structuredClone(x)),
    ecrire: async (ops: Op[]) => { m.ecritures++; for (const o of ops) if ('put' in o) store.set(String(o.put.id), structuredClone(o.put) as unknown as FichierSuivi); },
    reglages: () => reglagesMatieresParDefaut(),
    archiver: async (f) => { m.archives.push(f.id); return `archive-${f.id}`; },
    horloge: () => Date.parse('2027-01-12T18:00:00Z'),
    alerter: (id, t) => m.alertes.push(`${id}: ${t}`),
    retirerAlerte: (id) => { m.alertes = m.alertes.filter((a) => !a.startsWith(`${id}:`)); },
    sessionExpiree: () => undefined,
    journal: (s, e) => { throw new Error(`journal inattendu : ${s} ${String(e)}`); },
  };
  return { m, d, r: new Rangement(d) };
}

describe('vérification du Drive et rangement des fiches', () => {
  it('deux parties successives : rangées dans le bon chapitre, un seul document, la partie 2 ne compte que ses pages nouvelles', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'));
    expect(await r.verifier()).toBe('fait');
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', matiere: 'bca', lecture: 'texte', identification: { numero: 3, edition: '2026-2027', partie: { n: 1, total: 2 } }, archive: 'archive-p1' });
    m.ajouter('p2', 'FC actu 3 - Chapitre fictif 2sur2.pdf', fichier(3, 9, '2sur2'));
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['p2']); // seule la nouveauté est téléchargée
    const ch = construireChapitres([...m.store.values()]);
    expect(ch).toHaveLength(1);
    expect(ch[0]).toMatchObject({ matiere: 'bca', numero: 3, document: { fichier: 'p2', pages: 10 }, incomplete: false });
    expect(ch[0]!.parties.map((p) => [p.n, p.debut, p.fin, p.nouvelles])).toEqual([[1, 2, 6, 5], [2, 7, 10, 4]]);
  });
  it('rien de changé : rien n\'est téléchargé ni réécrit', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'));
    m.ajouter('qe', 'QE_3_sujet_Chapitre.pdf', fichier(3, 2), { chemin: `${COUR} / Biologie cellulaire approfondie / QE` });
    await r.verifier();
    const [t, e] = [m.telecharges.length, m.ecritures];
    await r.verifier();
    expect([m.telecharges.length, m.ecritures]).toEqual([t, e]);
    expect(m.store.get('qe')).toMatchObject({ statut: 'autre', genre: 'qcm' }); // enregistré, lu à l'étape 6
  });
  it('fiche tapée avec un filigrane en image sur chaque page : lue par le texte, sans Gemini', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('tc', 'FC actu 1 - Chapitre fictif.pdf', fichier(1, 8), { filigrane: true, chemin: `${COUR} / Anatomie par module / Tête et cou / Cours` });
    await r.verifier();
    expect(m.store.get('tc')).toMatchObject({ statut: 'range', matiere: 'anat-tete', lecture: 'texte' });
    expect(m.gemini).toEqual([]);
  });
  it('liste incomplète (panne) : jamais comparée, rien n\'est modifié, la vérification sera refaite', async () => {
    const { m, r, d } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'));
    await r.verifier();
    const avant = structuredClone([...m.store.values()]);
    m.listeEnPanne = new ErreurGoogle('passagere', 503, 'Google ne répond pas pour l\'instant.');
    d.journal = () => undefined;
    expect(await r.verifier()).toBe('passagere');
    expect([...m.store.values()]).toEqual(avant);
  });
  it('dossier suivi devenu inaccessible : alerte, rien n\'est modifié', async () => {
    const { m, r } = mondeDrive();
    m.listeEnPanne = new ErreurGoogle('definitive', 404, 'introuvable');
    expect(await r.verifier()).toBe('fait');
    expect(m.alertes.join()).toMatch(/inaccessible/);
  });
  it('dossier laissé de côté : ses fiches ne sont pas comptées comme disparues, l\'alerte le nomme, les autres fiches arrivent ; elle s\'en va à son retour', async () => {
    const { m, r, d } = mondeDrive();
    const LIEN = `${COUR} / Biologie cellulaire approfondie / Cours / Lien fictif`;
    m.ajouter('ici', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5));
    m.ajouter('parti', 'FC actu 9 - Chapitre fictif.pdf', fichier(9, 5));
    for (let i = 0; i < 12; i++) m.ajouter(`lien${i}`, `QE_${i}_sujet.pdf`, fichier(1, 1), { chemin: `${LIEN}${i % 2 ? ' / QE' : ''}` });
    for (let i = 0; i < 12; i++) { m.ajouter(`autre${i}`, `QE_${i}_sujet.pdf`, fichier(1, 1), { md5: `autre-${i}` }); m.fichiers.get(`autre${i}`)!.f.racine = 'R2'; }
    const tout = d.lister;
    const noms = { R: 'Mes cours', R2: 'Autre dossier' };
    d.lister = async () => ({ ...(await tout()), noms, illisibles: [] });
    await r.verifier();
    const avant = structuredClone(m.store);
    m.fichiers.delete('parti');
    m.ajouter('neuve', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 5));
    d.lister = async () => ({ fichiers: (await tout()).fichiers.filter((f) => f.racine === 'R' && !f.chemin.startsWith(LIEN)), noms: { R: noms.R },
      illisibles: [{ racine: 'R', chemin: LIEN, nom: `Mes cours / ${LIEN}` }, { racine: 'R2', chemin: '', nom: 'Autre dossier' }] });
    expect(await r.verifier()).toBe('fait');
    expect(r.disparusEnMasse).toEqual([]);
    expect(m.store.get('neuve')?.statut).toBe('range');
    expect([...m.store.values()].filter((f) => f.disparu !== null).map((f) => f.id)).toEqual(['parti']); // une vraie disparition est toujours vue
    for (const [id, f] of avant) if (id !== 'parti') expect(m.store.get(id)).toEqual(f);
    const alerte = m.alertes.find((x) => x.startsWith('dossier-inaccessible'))!;
    expect(alerte).toContain(`« Mes cours / ${LIEN} »`);
    expect(alerte).toContain('« Autre dossier »');
    d.lister = async () => ({ ...(await tout()), noms, illisibles: [] });
    await r.verifier();
    expect(m.alertes.join()).not.toMatch(/inaccessible/);
    expect([...m.store.values()].filter((f) => f.disparu !== null)).toHaveLength(1);
  });
  it('fichier disparu : marqué « disparu », rien d\'effacé ; redéposé ailleurs avec la même empreinte : rattaché sans rien relire', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'), { md5: 'M1' });
    await r.verifier();
    const x = m.fichiers.get('p1')!;
    m.fichiers.delete('p1');
    await r.verifier();
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', disparu: Date.parse('2027-01-12T18:00:00Z') });
    expect(m.alertes.join()).toMatch(/Un fichier a disparu/);
    m.fichiers.set('nouvel-id', { ...x, f: { ...x.f, id: 'nouvel-id', chemin: `${CHEMIN_BCA}` } });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual([]);
    expect(m.store.get('p1')).toMatchObject({ drive: 'nouvel-id', disparu: null, statut: 'range' });
    expect(m.store.size).toBe(1);
  });
  it('plus de 10 fichiers disparus d\'un coup : alerte, rien n\'est modifié', async () => {
    const { m, r } = mondeDrive();
    for (let i = 0; i < 11; i++) m.ajouter(`f${i}`, `QE_${i}_sujet.pdf`, fichier(1, 1), { chemin: `${COUR} / Biologie cellulaire approfondie / QE` });
    await r.verifier();
    const avant = structuredClone([...m.store.values()]);
    m.fichiers.clear();
    await r.verifier();
    expect(m.alertes.join()).toMatch(/11 fichiers du Drive suivi ont disparu/);
    expect([...m.store.values()]).toEqual(avant);
  });
  // Audit du 22/12/2026, n° 9 : l'arrêt ne dure que jusqu'à ma réponse.
  const QE = `${COUR} / Biologie cellulaire approfondie / QE`;
  const masse = async (n: number) => {
    const x = mondeDrive();
    for (let i = 0; i < n; i++) x.m.ajouter(`f${i}`, `QE_${i}_sujet.pdf`, fichier(1, 1), { chemin: QE });
    x.m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5));
    await x.r.verifier();
    return x;
  };
  it('plus de 10 fichiers disparus : « c\'est normal » les note disparus sans rien supprimer, et les nouvelles fiches arrivent', async () => {
    const { m, r } = await masse(12);
    const avant = structuredClone(m.store);
    for (let i = 0; i < 12; i++) m.fichiers.delete(`f${i}`);
    m.ajouter('p2', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 5));
    for (let k = 0; k < 2; k++) await r.verifier();
    expect(r.disparusEnMasse).toHaveLength(12);
    expect(m.store).toEqual(avant); // sans réponse : rien n'est modifié
    r.accepterDisparus();
    await r.verifier();
    expect(m.store.get('p2')?.statut).toBe('range');
    for (const [id, f] of avant) expect(m.store.get(id)).toEqual(id.startsWith('f') ? { ...f, disparu: expect.any(Number) } : f);
    expect(r.disparusEnMasse).toEqual([]);
    expect(m.alertes).toEqual([]); // ni l'alerte d'arrêt, ni une deuxième alerte pour ce que j'ai accepté
  });
  it('après « c\'est normal », une autre disparition en masse redemande', async () => {
    const { m, r } = await masse(24);
    for (let i = 0; i < 12; i++) m.fichiers.delete(`f${i}`);
    await r.verifier();
    r.accepterDisparus();
    for (let i = 12; i < 24; i++) m.fichiers.delete(`f${i}`); // le partage est retiré avant la vérification suivante
    await r.verifier();
    expect(r.disparusEnMasse).toHaveLength(24);
    expect([...m.store.values()].filter((f) => f.disparu !== null)).toEqual([]);
  });
  it('les fichiers reviennent tout seuls : l\'alerte s\'en va', async () => {
    const { m, r } = await masse(12);
    const tous = new Map(m.fichiers);
    m.fichiers.clear();
    await r.verifier();
    expect(m.alertes).toHaveLength(1);
    for (const [k, v] of tous) m.fichiers.set(k, v);
    await r.verifier();
    expect([m.alertes, r.disparusEnMasse]).toEqual([[], []]);
  });
  for (const n of [3, 12]) it(`dossier de ${n} fichiers que je ne suis plus : aucune alerte, rien n'est modifié, les autres dossiers continuent`, async () => {
    const { m, r, d } = await masse(n);
    for (let i = 0; i < n; i++) { m.fichiers.get(`f${i}`)!.f.racine = 'QE'; m.store.get(`f${i}`)!.racine = 'QE'; }
    const avant = structuredClone(m.store);
    d.lister = async () => ({ fichiers: [...m.fichiers.values()].map((x) => x.f).filter((f) => f.racine === 'R'), noms: { R: 'Drive PASS 2026/2027' } });
    m.ajouter('p2', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 5));
    await r.verifier();
    expect(m.alertes).toEqual([]);
    expect(m.store.get('p2')?.statut).toBe('range');
    for (const [id, f] of avant) expect(m.store.get(id)).toEqual(f);
  });
  it('nouvelle version d\'une fiche : relue et rangée, l\'ancienne version est gardée (rien n\'est effacé)', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'), { md5: 'M1' });
    await r.verifier();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 6, '1sur2'), { md5: 'M2' });
    await r.verifier();
    const s = m.store.get('p1')!;
    expect(s.md5).toBe('M2');
    expect(s.pages).toHaveLength(7);
    expect(s.anciennes).toHaveLength(1);
    expect(s.anciennes[0]).toMatchObject({ md5: 'M1', archive: 'archive-p1' });
    expect(m.archives).toEqual(['p1', 'p1']); // la nouvelle version a aussi sa copie d'archive
  });
  it('première page scannée : lue par Gemini ; sans clé, le fichier attend (jamais rangé de travers) puis repart', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('sc', 'FC actu 4 - Chapitre fictif 2sur3.pdf', [couverture({ numero: 4, titre: 'Chapitre fictif', partie: '2sur3' }), ...fichier(4, 6).slice(1)], { scan: true });
    await r.verifier();
    expect(m.store.get('sc')).toMatchObject({ statut: 'attente-gemini', raison: expect.stringMatching(/clé Gemini/) });
    m.geminiRepond = () => ({ reconnue: true, matiere: null, numero: 4, titre: 'Chapitre fictif', edition: '2026-2027', partie: { n: 2, total: 3, fin: false }, plages: [], actualisation: false });
    await r.verifier();
    expect(m.store.get('sc')).toMatchObject({ statut: 'range', modele: 'rapide', lecture: 'mixte', identification: { numero: 4, partie: { n: 2, total: 3 } } });
    expect(m.gemini).toEqual([7, 7]);
  });
  it('réponse de Gemini inutilisable : le fichier est signalé', async () => {
    const { m, r, d } = mondeDrive();
    m.ajouter('sc', 'FC actu 4.pdf', fichier(4, 3), { scan: true });
    d.lireCouvertureGemini = async () => { throw new ErreurGemini('invalide', 'x'); };
    await r.verifier();
    expect(m.store.get('sc')).toMatchObject({ statut: 'signale', raison: expect.stringMatching(/illisible/) });
  });
  it('nom et première page en vrai désaccord (partie) : à confirmer, jamais rangé de travers', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('x', 'FC actu 15 Radioactivite 3sur6.pdf', fichier(3, 3, 'partie 2/6'));
    await r.verifier();
    expect(m.store.get('x')).toMatchObject({ statut: 'a-confirmer', raison: expect.stringMatching(/partie différente/) });
    expect(construireChapitres([...m.store.values()])).toEqual([]);
  });
  it('décision du 20/12/2026 : seul le numéro du nom diffère (numéro d\'actu) : la première page fait foi, rangé', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('x', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 3));
    await r.verifier();
    expect(m.store.get('x')).toMatchObject({ statut: 'range', identification: { numero: 3 } });
  });
  it('fichier que j\'ai choisi d\'ignorer : jamais relu ; une nouvelle version, elle, est relue', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('x', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A' });
    await r.verifier();
    m.store.set('x', { ...m.store.get('x')!, statut: 'autre', confirme: true, raison: 'ignoré par moi' });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual([]);
    m.ajouter('x', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 4), { md5: 'B' });
    await r.verifier();
    expect(m.telecharges).toEqual(['x']);
  });
  it('archive en échec (hors ligne, pas encore de dossier) : refaite à la vérification suivante, sans relire ni reclasser la fiche', async () => {
    const { m, r, d } = mondeDrive();
    const archiver = d.archiver!;
    d.archiver = async () => null; // pas encore de dossier de sauvegardes
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'));
    await r.verifier();
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', archive: null });
    d.archiver = archiver;
    const e = m.ecritures;
    await r.verifier();
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', archive: 'archive-p1', identification: { numero: 3 } });
    expect(m.ecritures).toBe(e + 1);
    await r.verifier(); // déjà archivée : plus rien
    expect(m.archives).toEqual(['p1']);
  });
  it('fiche que j\'ai corrigée : sa nouvelle version garde ma correction (jamais rangée ailleurs en silence)', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('x', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A' });
    await r.verifier();
    const corrige = { numero: 9, titre: 'Chapitre corrigé', edition: '2026-2027', partie: { n: 1, total: 2, fin: false }, plages: [] };
    m.store.set('x', { ...m.store.get('x')!, statut: 'range', confirme: true, raison: null, identification: corrige });
    m.ajouter('x', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 4), { md5: 'B' });
    await r.verifier();
    const s = m.store.get('x')!;
    expect(s.identification).toEqual(corrige);
    expect(s.pages).toHaveLength(5);
    expect(s.statut).toBe('a-confirmer');
    expect(s.raison).toMatch(/correction/);
    expect(s.anciennes).toHaveLength(1);
  });
  it('fiche confirmée sans correction : la nouvelle version identique reste rangée et confirmée', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'), { md5: 'A' });
    await r.verifier();
    m.store.set('p1', { ...m.store.get('p1')!, confirme: true });
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 6, '1sur2'), { md5: 'B' });
    await r.verifier();
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', confirme: true, identification: { numero: 3, partie: { n: 1 } } });
  });
  // Audit du 22/12/2026, n° 1 : la nouvelle version ne peut pas être lue sur le moment.
  const corrige = { numero: 9, titre: 'Chapitre corrigé', edition: '2026-2027', partie: { n: 1, total: 2, fin: false }, plages: [] };
  const luParGemini = (): Couverture => ({ reconnue: true, matiere: null, numero: 3, titre: 'Lu par Gemini', edition: '2026-2027', partie: { n: null, total: null, fin: false }, plages: [], actualisation: false });
  const chapitres = (m: ReturnType<typeof mondeDrive>['m']): number[] => construireChapitres([...m.store.values()]).map((c) => c.numero);
  for (const cas of ['Gemini en panne', 'PDF abîmé', 'téléchargement refusé', 'téléchargement interrompu'] as const) for (const confirmee of [true, false]) {
    it(`nouvelle version pas encore lisible (${cas}), fiche ${confirmee ? 'corrigée par moi' : 'rangée toute seule'} : l'ancienne reste avec son rangement et une mention, puis la nouvelle est lue`, async () => {
      const { m, r, d } = mondeDrive();
      d.journal = () => undefined;
      const scan = cas === 'Gemini en panne';
      m.geminiRepond = luParGemini;
      m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A', scan });
      await r.verifier();
      if (confirmee) m.store.set('x', { ...m.store.get('x')!, confirme: true, identification: corrige });
      const avant = m.store.get('x')!;
      expect(chapitres(m)).toEqual([confirmee ? 9 : 3]);

      m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 4), { md5: 'B', scan });
      const [ouvrir, tel] = [d.ouvrirPdf, d.telecharger];
      if (scan) m.geminiRepond = null;
      if (cas === 'PDF abîmé') d.ouvrirPdf = async () => { throw new Error('abîmé'); };
      if (cas === 'téléchargement refusé') d.telecharger = async () => { throw new ErreurGoogle('definitive', 403, 'x'); };
      if (cas === 'téléchargement interrompu') d.telecharger = async () => { throw new ErreurGoogle('passagere', 0, 'x'); };
      for (let k = 0; k < 2; k++) await r.verifier();
      const pendant = m.store.get('x')!;
      expect(pendant).toEqual({ ...avant, raison: expect.stringMatching(/^nouvelle version pas encore lue \(déposée le 01\/01\/2027 01:00\) : ./) });
      expect(chapitres(m)).toEqual([confirmee ? 9 : 3]);
      const n = m.ecritures;
      await r.verifier();
      expect(m.ecritures).toBe(n); // rien de neuf : rien n'est réécrit

      m.geminiRepond = luParGemini; d.ouvrirPdf = ouvrir; d.telecharger = tel;
      await r.verifier();
      const apres = m.store.get('x')!;
      expect(apres).toMatchObject({ md5: 'B', confirme: false, statut: confirmee ? 'a-confirmer' : 'range', identification: { numero: confirmee ? 9 : 3 } });
      expect(apres.pages).toHaveLength(avant.pages!.length + 1);
      expect(apres.anciennes.map((v) => v.md5)).toEqual(['A']); // l'ancienne version, une seule fois
    });
  }
  // Audit du 22/12/2026, n° 2 : ce que je fais pendant une vérification n'est jamais écrasé par la copie lue à son début.
  describe('décision prise pendant une vérification', () => {
    const decider = (m: ReturnType<typeof mondeDrive>['m'], id: string, patch: Partial<FichierSuivi>): void => void m.store.set(id, { ...m.store.get(id)!, ...patch });
    const CORRECTION: Partial<FichierSuivi> = { statut: 'range', confirme: true, raison: null, identification: corrige };
    const IGNORE: Partial<FichierSuivi> = { statut: 'autre', confirme: true, raison: 'ignoré par moi' };
    // Une fiche rangée, puis sa nouvelle version ; `pendant` s'exécute une fois, au milieu de la lecture.
    async function nouvelle(quand: 'téléchargement' | 'archive', pendant: (m: ReturnType<typeof mondeDrive>['m']) => void) {
      const x = mondeDrive();
      x.m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5), { md5: 'A' });
      await x.r.verifier();
      x.m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 6), { md5: 'B' });
      let fait = false;
      const une = (): void => { if (!fait) { fait = true; pendant(x.m); } };
      const [tel, arch] = [x.d.telecharger, x.d.archiver!];
      if (quand === 'téléchargement') x.d.telecharger = async (id) => { une(); return tel(id); };
      else x.d.archiver = async (f, o, c) => { une(); return arch(f, o, c); };
      await x.r.verifier();
      expect(fait).toBe(true);
      return x;
    }
    for (const quand of ['téléchargement', 'archive'] as const) {
      it(`corrigée pendant l'étape « ${quand} » de sa nouvelle version : ma correction est gardée, et la nouvelle version est bien lue`, async () => {
        const { m } = await nouvelle(quand, (x) => decider(x, 'p1', CORRECTION));
        expect(m.store.get('p1')).toMatchObject({ md5: 'B', statut: 'a-confirmer', identification: { numero: 9 }, raison: 'nouvelle version : ta correction précédente est gardée, à confirmer' });
        expect(m.store.get('p1')!.anciennes.map((v) => v.md5)).toEqual(['A']);
      });
      it(`ignorée pendant l'étape « ${quand} » de sa nouvelle version : elle reste ignorée, aux vérifications suivantes aussi`, async () => {
        const { m, r } = await nouvelle(quand, (x) => decider(x, 'p1', IGNORE));
        await r.verifier();
        expect(m.store.get('p1')).toMatchObject({ md5: 'B', ...IGNORE });
        expect(m.store.get('p1')!.anciennes.map((v) => v.md5)).toEqual(['A']);
      });
    }
    it('corrigée pendant la copie d\'archive en attente : gardée, avec l\'archive', async () => {
      const { m, r, d } = mondeDrive();
      const arch = d.archiver!;
      d.archiver = async () => null;
      m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5));
      await r.verifier();
      d.archiver = async (f, o, c) => { decider(m, 'p1', CORRECTION); return arch(f, o, c); };
      await r.verifier();
      expect(m.store.get('p1')).toMatchObject({ ...CORRECTION, archive: 'archive-p1' });
    });
    it('corrigée pendant qu\'une autre fiche est lue avant elle : gardée, sans la relire', async () => {
      const { m, r, d } = mondeDrive();
      m.ajouter('a', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 3), { md5: 'A4' });
      m.ajouter('b', 'FC actu 3 partie 2 - Chapitre fictif.pdf', fichier(3, 5, '1sur2'));
      await r.verifier();
      expect(m.store.get('b')!.statut).toBe('a-confirmer');
      decider(m, 'b', { regles: 1 }); // à relire, comme après une correction des règles de lecture
      m.ajouter('a', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 4), { md5: 'A4bis' });
      const tel = d.telecharger;
      m.telecharges.length = 0;
      d.telecharger = async (id) => { if (id === 'a') decider(m, 'b', CORRECTION); return tel(id); };
      await r.verifier();
      expect(m.store.get('b')).toMatchObject(CORRECTION);
      expect(m.telecharges).toEqual(['a']);
    });
    it('nom lisible donné à un fond de schéma pendant sa relecture : gardé', async () => {
      const { m, r, d } = mondeDrive();
      const chemin = `${COUR} / Anatomie par module / Tête et cou / Schémas`;
      m.ajouter('s', 'Fonds de schéma crâne.pdf', [{ lignes: ['Fond fictif'], images: 2 }], { chemin, md5: 'A' });
      await r.verifier();
      m.ajouter('s', 'Fonds de schéma crâne.pdf', [{ lignes: ['Fond fictif bis'], images: 2 }], { chemin, md5: 'B' });
      const tel = d.telecharger;
      d.telecharger = async (id) => { decider(m, 's', { nomAffiche: 'Crâne' }); return tel(id); };
      await r.verifier();
      expect(m.store.get('s')).toMatchObject({ md5: 'B', nomAffiche: 'Crâne' });
    });
    it('écriture lente : ma décision et celle de la vérification passent l\'une après l\'autre', async () => {
      const { m, r, d } = mondeDrive();
      const ecrire = d.ecrire;
      d.ecrire = async (ops) => { await new Promise((f) => setTimeout(f, 5)); return ecrire(ops); }; // la base du navigateur prend du temps
      m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5), { md5: 'A' });
      await r.verifier();
      m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 6), { md5: 'B' });
      const arch = d.archiver!;
      let moi: Promise<void> | null = null;
      d.archiver = async (f, o, c) => { const a = await arch(f, o, c); moi ??= r.enFile(() => d.ecrire([{ store: 'fichiers-drive', put: { ...m.store.get('p1')!, ...CORRECTION } as unknown as Record<string, unknown> }])); return a; };
      await r.verifier();
      await moi;
      expect(m.store.get('p1')).toMatchObject({ md5: 'B', identification: { numero: 9 } });
    });
  });
  it('fiche dont la nouvelle version n\'est pas lue : elle disparaît du Drive, puis revient avec l\'ancien contenu : plus « disparue » du tout', async () => {
    const { m, r, d } = mondeDrive();
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5), { md5: 'A' });
    await r.verifier();
    const ancienne = m.fichiers.get('p1')!;
    const tel = d.telecharger;
    d.telecharger = async () => new Uint8Array([1, 2, 3]); // nouvelle version illisible
    d.journal = () => undefined; // l'échec de lecture est noté dans le journal
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 6), { md5: 'B' });
    await r.verifier();
    expect(m.store.get('p1')!.raison).toMatch(/^nouvelle version pas encore lue/);
    m.fichiers.delete('p1');
    await r.verifier();
    expect(m.store.get('p1')!.disparu).not.toBeNull();
    d.telecharger = tel;
    m.fichiers.set('p1', ancienne);
    await r.verifier();
    expect(m.store.get('p1')).toMatchObject({ md5: 'A', statut: 'range', disparu: null, raison: null });
  });
  it('nouvelle version dont Gemini a déjà dit que la première page est illisible : jamais redemandée, sauf si le fichier change encore', async () => {
    const { m, r, d } = mondeDrive();
    m.geminiRepond = luParGemini;
    m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A', scan: true });
    await r.verifier();
    m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 4), { md5: 'B', scan: true });
    const lire = d.lireCouvertureGemini;
    let appels = 0;
    d.lireCouvertureGemini = async () => { appels++; throw new ErreurGemini('invalide', 'x'); };
    for (let k = 0; k < 3; k++) await r.verifier();
    expect(appels).toBe(1);
    expect(chapitres(m)).toEqual([3]);
    m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 5), { md5: 'C', scan: true });
    m.fichiers.get('x')!.f.modifie = '2027-01-03T09:00:00Z';
    d.lireCouvertureGemini = lire;
    await r.verifier();
    expect(m.store.get('x')).toMatchObject({ md5: 'C', statut: 'range', raison: null });
  });
  it('l\'ancien fichier revient à la place de la nouvelle version : la mention disparaît', async () => {
    const { m, r, d } = mondeDrive();
    d.journal = () => undefined;
    m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A' });
    await r.verifier();
    const avant = m.store.get('x')!;
    const ancien = m.fichiers.get('x')!;
    m.ajouter('x', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 4), { md5: 'B' });
    const ouvrir = d.ouvrirPdf;
    d.ouvrirPdf = async () => { throw new Error('abîmé'); };
    await r.verifier();
    expect(m.store.get('x')!.raison).toMatch(/pas encore lue/);
    m.fichiers.set('x', ancien);
    d.ouvrirPdf = ouvrir;
    await r.verifier();
    expect(m.store.get('x')).toEqual(avant);
  });

  it('doublons (même contenu sous deux noms ou deux identifiants) : un seul fichier lu et rangé, l\'autre marqué « doublon »', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('t1', 'FC actu 4 transports membranaires pages 1 a 7.pdf', fichier(4, 7), { md5: 'MEME' });
    m.ajouter('t2', 'FC actu 4 transports membranaires pages 1 a 7.pdf', fichier(4, 7), { md5: 'MEME' });
    m.ajouter('r1', 'FC actu 2 - Radioactivite 1sur4 (F).pdf', fichier(2, 5, '1sur4'), { md5: 'R' });
    m.ajouter('r2', 'FC actu 2 - Radioactivite 1sur4 (F)(1).pdf', fichier(2, 5, '1sur4'), { md5: 'R' });
    await r.verifier();
    expect(m.telecharges.sort()).toEqual(['r1', 't1']);
    expect(m.store.get('t2')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/doublon/) });
    expect(m.store.get('r2')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/doublon de « FC actu 2 - Radioactivite 1sur4 \(F\)\.pdf »/) });
    expect(construireChapitres([...m.store.values()]).map((c) => c.numero).sort()).toEqual([2, 4]);
    m.telecharges.length = 0;
    await r.verifier(); // rien de changé : rien n'est relu
    expect(m.telecharges).toEqual([]);
  });
  it('doublon dont un exemplaire est dans un dossier ignoré : c\'est celui de « Cours » qui est lu et rangé', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('ign', 'FC actu 4 a.pdf', fichier(4, 4), { md5: 'D', chemin: `${CHEMIN_BCA} / FC Anticipées` });
    m.ajouter('cours', 'FC actu 4 - transports membranaires.pdf', fichier(4, 4), { md5: 'D' });
    await r.verifier();
    expect(m.store.get('cours')).toMatchObject({ statut: 'range' });
    expect(m.store.get('ign')!.raison).toMatch(/doublon|FC Anticipées/);
  });
  it('fichier lu par Gemini avant la correction, sans réponse exploitable : signalé, Gemini n\'est pas rappelé', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('g', 'FC actu 7 - Chapitre fictif.pdf', fichier(7, 3), { md5: 'G', scan: true });
    m.geminiRepond = () => ({ reconnue: true, matiere: null, numero: 7, titre: 'Chapitre fictif', edition: '2026-2027', partie: { n: null, total: null, fin: false }, plages: [], actualisation: false });
    await r.verifier();
    const s = m.store.get('g')!;
    delete (s as { regles?: number }).regles;
    delete (s as { couvGemini?: unknown }).couvGemini;
    m.store.set('g', { ...s, identification: null, statut: 'a-confirmer' });
    await r.verifier();
    expect(m.gemini).toHaveLength(1);
    expect(m.store.get('g')).toMatchObject({ statut: 'signale' });
  });
  it('règles de lecture corrigées : les fichiers déjà lus sont relus une fois, sans nouvel appel à Gemini ; une fiche confirmée l\'est pour ses pages seulement, mon rangement est gardé', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('a', 'FC actu 9 - Chapitre fictif.pdf', fichier(3, 3), { md5: 'A' });
    m.ajouter('g', 'FC actu 7 - Chapitre fictif.pdf', fichier(7, 3), { md5: 'G', scan: true });
    m.ajouter('c', 'FC actu 8 - Chapitre fictif.pdf', fichier(8, 3), { md5: 'C' });
    m.geminiRepond = (n) => ({ reconnue: true, matiere: null, numero: 7, titre: 'Chapitre fictif', edition: '2026-2027', partie: { n: null, total: null, fin: false }, plages: [], actualisation: false });
    await r.verifier();
    expect(m.gemini).toHaveLength(1);
    // État laissé par l'ancienne version des règles : à confirmer, sans numéro de règles.
    for (const id of ['a', 'g', 'c']) {
      const s = m.store.get(id)!;
      delete (s as { regles?: number }).regles;
      m.store.set(id, { ...s, statut: 'a-confirmer', raison: 'ancienne règle', confirme: id === 'c', ...(id === 'c' ? { statut: 'range', raison: null, identification: { ...s.identification!, numero: 18, titre: 'Ma correction' }, pages: s.pages!.map(({ sig: _, ...p }) => p) } : {}) });
    }
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges.sort()).toEqual(['a', 'c', 'g']);
    // Fiche confirmée : ma correction est gardée telle quelle, seules ses pages sont relues (empreinte du contenu).
    expect(m.store.get('c')).toMatchObject({ statut: 'range', confirme: true, identification: { numero: 18, titre: 'Ma correction' } });
    expect(m.store.get('c')!.pages!.slice(1).every((p) => p.type !== 'tapee' || !!p.sig)).toBe(true);
    expect(m.gemini).toHaveLength(1); // la première page lue par Gemini est reprise, pas relue
    expect(m.store.get('a')).toMatchObject({ statut: 'range', identification: { numero: 3 } });
    expect(m.store.get('g')).toMatchObject({ statut: 'range', identification: { numero: 7 }, modele: 'rapide' });
    expect(m.store.get('c')).toMatchObject({ statut: 'range', confirme: true });
    m.telecharges.length = 0;
    await r.verifier(); // une seule fois
    expect(m.telecharges).toEqual([]);
  });
  it('fiche confirmée relue pour les nouvelles règles : un PDF devenu illisible ne fait jamais perdre mon rangement', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('c', 'FC actu 8 - Chapitre fictif.pdf', fichier(8, 3), { md5: 'C' });
    await r.verifier();
    const s = m.store.get('c')!;
    delete (s as { regles?: number }).regles;
    m.store.set('c', { ...s, confirme: true, identification: { ...s.identification!, numero: 18 } });
    m.fichiers.get('c')!.octets = new TextEncoder().encode('pas un pdf');
    (r as unknown as { d: DepsRangement }).d.journal = () => undefined;
    await r.verifier();
    expect(m.store.get('c')).toMatchObject({ statut: 'range', confirme: true, identification: { numero: 18 }, regles: REGLES });
  });
  it('règles du 21/12 (le nom n\'est qu\'un indice) : seuls les fichiers « à confirmer » sont relus, pas les fiches déjà rangées', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('a', 'FC actu 9 - Autre titre.pdf', fichier(3, 3), { md5: 'A' });
    m.ajouter('b', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 3), { md5: 'B' });
    await r.verifier();
    // État laissé par la version précédente (règles 3) : « a » mis à confirmer pour numéro et titre différents.
    m.store.set('a', { ...m.store.get('a')!, statut: 'a-confirmer', raison: 'numéro et titre différents', regles: 3 });
    m.store.set('b', { ...m.store.get('b')!, regles: 3 });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['a']);
    expect(m.store.get('a')).toMatchObject({ statut: 'range', raison: null, identification: { numero: 3 } });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual([]);
  });
  it('règles 5 : une fiche rangée dont le titre enregistré contient la légende « Tombé une fois… » est relue une fois, les autres non', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('a', 'FC actu 4 - Chapitre fictif.pdf', fichier(4, 3), { md5: 'A' });
    m.ajouter('b', 'FC actu 5 - Chapitre fictif.pdf', fichier(5, 3), { md5: 'B' });
    await r.verifier();
    const titre = m.store.get('a')!.identification!.titre;
    m.store.set('a', { ...m.store.get('a')!, regles: 4, identification: { ...m.store.get('a')!.identification!, titre: `${titre} \u25A1 Tombé une fois au concours` } });
    m.store.set('b', { ...m.store.get('b')!, regles: 4 });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['a']);
    expect(m.store.get('a')).toMatchObject({ identification: { titre }, regles: REGLES });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual([]);
  });
  it('vidéos (6.7) : classées dans leur matière sans être lues ni téléchargées ; nom lisible et rattachement survivent à toute relecture', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('c', 'FC actu 3 - Chapitre fictif.pdf', fichier(3, 3));
    m.fichiers.set('v1', { octets: new Uint8Array(0), f: { id: 'v1', nom: 'VID_0042.mp4', chemin: `${COUR} / Biologie cellulaire approfondie / Vidéos`, mime: 'video/mp4', modifie: '2027-01-05T10:00:00Z', taille: 5000, racine: 'R', md5: 'mv1', canCopy: true } });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['c']);
    expect(m.store.get('v1')).toMatchObject({ genre: 'video', matiere: 'bca', statut: 'autre', raison: expect.stringMatching(/^vidéo/), regles: REGLES });
    // Je donne un nom lisible et je rattache la vidéo au chapitre 3.
    m.store.set('v1', { ...m.store.get('v1')!, nomAffiche: 'Cours de Mme X', rattache: 3 });
    // La vidéo est renommée sur le Drive (nouvelle date) : la relecture garde mes choix.
    const x = m.fichiers.get('v1')!;
    m.fichiers.set('v1', { ...x, f: { ...x.f, nom: 'VID_0043.mp4', modifie: '2027-01-06T10:00:00Z' } });
    await r.verifier();
    expect(m.store.get('v1')).toMatchObject({ nom: 'VID_0043.mp4', nomAffiche: 'Cours de Mme X', rattache: 3, genre: 'video' });
    expect(m.telecharges).toEqual(['c']); // jamais téléchargée
  });
  it('règles 5 : un fichier « pas un PDF » vu avant les vidéos est reclassé une fois, sans rien télécharger', async () => {
    const { m, r } = mondeDrive();
    m.fichiers.set('v1', { octets: new Uint8Array(0), f: { id: 'v1', nom: 'VID_1.mp4', chemin: `${COUR} / Biologie cellulaire approfondie / Vidéos`, mime: 'video/mp4', modifie: '2027-01-05T10:00:00Z', taille: 5000, racine: 'R', md5: 'mv1', canCopy: true } });
    await r.verifier();
    // État laissé par l'étape 4 : genre « autre », raison « pas un PDF », règles 4, avec un nom que j'ai déjà saisi (impossible alors, mais jamais perdu).
    m.store.set('v1', { ...m.store.get('v1')!, genre: 'autre', raison: 'pas un PDF', regles: 4 });
    const avant = m.ecritures;
    await r.verifier();
    expect(m.store.get('v1')).toMatchObject({ genre: 'video', regles: REGLES });
    expect(m.ecritures).toBe(avant + 1);
    await r.verifier();
    expect(m.ecritures).toBe(avant + 1); // une seule fois
    expect(m.telecharges).toEqual([]);
  });
  it('version de test : aucune copie d\'archive', async () => {
    const { m, d } = mondeDrive();
    d.archiver = null;
    m.ajouter('p1', 'FC actu 3 - Chapitre fictif 1sur2.pdf', fichier(3, 5, '1sur2'));
    await new Rangement(d).verifier();
    expect(m.store.get('p1')).toMatchObject({ statut: 'range', archive: null });
  });
  it('PDF abîmé : signalé, jamais intégré de travers', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('b', 'FC actu 3 - X.pdf', fichier(3, 2));
    m.fichiers.get('b')!.octets = new TextEncoder().encode('pas un pdf');
    const j: string[] = [];
    (r as unknown as { d: DepsRangement }).d.journal = (s) => j.push(s);
    await r.verifier();
    expect(m.store.get('b')).toMatchObject({ statut: 'signale', raison: 'PDF illisible' });
  });
});

// Audit du 22/12/2026, n° 12 : un fichier que Google ne donne pas ne bloque plus les suivants ; une panne qui touche tout le monde arrête tout.
describe('un fichier en panne', () => {
  const PANNE = (statut = 500) => new ErreurGoogle('passagere', statut, 'x');
  const NOMS = ['a', 'b', 'c', 'd', 'e', 'f'];
  function monde(enPanne: Record<string, Error>, apres?: (id: string) => void) {
    const x = mondeDrive();
    NOMS.forEach((id, i) => x.m.ajouter(id, `FC actu ${i + 1} - Chapitre fictif.pdf`, fichier(i + 1, 2)));
    const donner = x.d.telecharger;
    x.d.journal = () => undefined;
    x.d.telecharger = async (id) => { const o = await donner(id); apres?.(id); if (enPanne[id]) throw enPanne[id]; return o; };
    return { ...x, enPanne, ranges: () => NOMS.filter((id) => x.m.store.get(id)?.statut === 'range') };
  }
  it('les suivants sont lus, il est repris à la fin, et l\'écran dit lequel reste', async () => {
    const { m, r, ranges, enPanne } = monde({ b: PANNE() });
    expect(await r.verifier()).toBe('passagere'); // la vérification sera refaite pour lui
    expect(ranges()).toEqual(['a', 'c', 'd', 'e', 'f']);
    expect(m.telecharges).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'b']);
    expect(r.laisses).toEqual(['FC actu 2 - Chapitre fictif.pdf']);
    // Vérification suivante : lui seul, jamais les autres.
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['b']);
    delete enPanne.b;
    expect(await r.verifier()).toBe('fait');
    expect([ranges(), r.laisses]).toEqual([NOMS, []]);
  });
  it('panne de courte durée : le fichier est lu dès la reprise, à la fin de la même vérification', async () => {
    const pannes: Record<string, Error> = { b: PANNE(0) };
    const { r, ranges } = monde(pannes, (id) => { if (id === 'f') delete pannes.b; });
    expect(await r.verifier()).toBe('fait');
    expect([ranges(), r.laisses]).toEqual([NOMS, []]);
  });
  for (const [nom, panne, sonde] of [
    ['réseau coupé', PANNE(0), PANNE(0)], ['Google en panne', PANNE(503), PANNE(503)],
    ['session expirée', new ErreurGoogle('session', 401, 'x'), null], ['limite de demandes (429)', PANNE(429), null], ['limite de demandes (403)', PANNE(403), null],
    ['session expirée pendant l\'essai', PANNE(0), new ErreurGoogle('session', 401, 'x')],
  ] as const) it(`${nom} : tout s'arrête au premier fichier`, async () => {
    const x = monde(Object.fromEntries(NOMS.slice(1).map((id) => [id, panne])));
    x.m.sondeEnPanne = sonde;
    let expirees = 0;
    x.d.sessionExpiree = () => { expirees++; };
    expect(await x.r.verifier()).toBe('passagere');
    expect(x.m.telecharges).toEqual(['a', 'b']);
    expect([x.ranges(), x.r.laisses, expirees]).toEqual([['a'], [], nom.startsWith('session') ? 1 : 0]);
  });
  it('fichier trop téléchargé (quota de ce fichier seul) : les suivants sont lus', async () => {
    const { r, ranges } = monde({ b: Object.assign(PANNE(403), { fichierSeul: true }) });
    await r.verifier();
    expect(ranges()).toEqual(['a', 'c', 'd', 'e', 'f']);
  });
  it('aucun téléchargement ne passe alors que Google répond : arrêt après trois, et ceux-là passent en dernier la fois suivante', async () => {
    const { m, r, ranges } = monde({ a: PANNE(), b: PANNE(), c: PANNE() });
    expect(await r.verifier()).toBe('passagere');
    expect(m.telecharges).toEqual(['a', 'b', 'c']);
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges.slice(0, 3)).toEqual(['d', 'e', 'f']);
    expect(ranges()).toEqual(['d', 'e', 'f']);
  });
  it('trois fichiers en panne, seuls à vérifier : ils sont nommés à l\'écran, et le reste de la vérification se fait', async () => {
    const { m, d, r, enPanne } = monde({});
    const archiver = d.archiver!;
    d.archiver = async (f, o, c) => { if (f.id === 'a') throw PANNE(); return archiver(f, o, c); };
    await r.verifier();
    d.archiver = archiver;
    for (const id of ['x', 'y', 'z']) { m.ajouter(id, `FC actu ${id}.pdf`, fichier(9, 2)); enPanne[id] = PANNE(); }
    expect(await r.verifier()).toBe('passagere');
    expect(r.laisses).toEqual(['FC actu x.pdf', 'FC actu y.pdf', 'FC actu z.pdf']);
    expect(m.archives).toContain('a');
  });
  it('copies d\'archive en attente : panne générale, arrêt à la première ; fichier seul en panne, les suivantes sont faites', async () => {
    const { m, d, r, enPanne } = monde({});
    const archiver = d.archiver!;
    d.archiver = async () => { throw PANNE(); };
    await r.verifier();
    d.archiver = archiver;
    Object.assign(enPanne, Object.fromEntries(NOMS.map((id) => [id, PANNE(0)])));
    m.sondeEnPanne = PANNE(0);
    m.telecharges.length = 0;
    expect(await r.verifier()).toBe('passagere');
    expect(m.telecharges).toEqual(['a']);
    for (const id of NOMS.slice(1)) delete enPanne[id];
    m.sondeEnPanne = null;
    await r.verifier();
    expect(m.archives).toEqual(['b', 'c', 'd', 'e', 'f']);
  });
});

describe('biostatistique 2024-2025 (dossier suivi à part)', () => {
  const PREC = 'PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2 / Biostatistiques / Cours';
  const ANC = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2024-2025 / Supmed / S2 / Biostatistiques';
  const pages = (edition: string, titre = 'Lois fictives', nb = 3) => [couverture({ numero: 3, titre, edition }), ...Array.from({ length: nb }, (_, i) => tapee(i + 1, `${edition}${titre}${i}`))];
  function monde(noms: Record<string, string> = { R: 'Drive PASS 2026/2027', A: ANC }) {
    const t = mondeDrive();
    t.d.lister = async () => ({ fichiers: [...t.m.fichiers.values()].map((x) => x.f), noms });
    t.m.ajouter('p3', 'FC actu 3 - Lois fictives.pdf', pages('2025-2026'), { chemin: PREC });
    t.m.ajouter('a3', 'FC actu 3 - Lois fictives (1).pdf', pages('2024-2025', 'Loi fictive', 5), { chemin: 'Cours' });
    t.m.fichiers.get('a3')!.f.racine = 'A';
    return t;
  }
  it('les deux fiches sont lues et rangées chacune dans son année ; un seul chapitre, avec le choix', async () => {
    const { m, r } = monde();
    expect(await r.verifier()).toBe('fait');
    expect(m.store.get('a3')).toMatchObject({ statut: 'range', matiere: 'biostat', annee: 'ancienne', identification: { numero: 3, edition: '2024-2025' } });
    expect(m.store.get('p3')).toMatchObject({ statut: 'range', annee: 'precedente' });
    expect(construireChapitres([...m.store.values()])).toMatchObject([{ numero: 3, version: '2025-2026', choix: { versions: [{ version: '2025-2026' }, { version: '2024-2025' }] } }]);
  });
  it('le même PDF dans les deux années : les deux sont gardés, aucun n\'est « doublon » ; dans une même année, si', async () => {
    const { m, r } = monde();
    const { octets } = m.fichiers.get('p3')!;
    m.fichiers.set('a3', { octets, f: { ...m.fichiers.get('a3')!.f, md5: 'md5-p3', taille: octets.length } });
    m.ajouter('p3b', 'FC actu 3 - Lois fictives (2).pdf', pages('2025-2026'), { chemin: PREC, md5: 'md5-p3' });
    await r.verifier();
    // La première page dit 2025-2026 dans le dossier 2024-2025 : ma confirmation est demandée, rien n'est rangé de travers.
    expect(m.store.get('a3')).toMatchObject({ statut: 'a-confirmer', annee: 'ancienne' });
    expect(m.store.get('p3')).toMatchObject({ statut: 'range' });
    expect(m.store.get('p3b')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/^doublon/) });
  });
  it('dossier ajouté après coup, déjà vu par un dossier plus large : les fiches ignorées sont lues à la vérification suivante', async () => {
    const noms: Record<string, string> = { R: 'Drive PASS 2026/2027' };
    const { m, r } = monde(noms);
    Object.assign(m.fichiers.get('a3')!.f, { racine: 'R', chemin: `${ANC.split(' / ').slice(1).join(' / ')} / Cours` });
    await r.verifier();
    expect(m.store.get('a3')).toMatchObject({ statut: 'autre', matiere: null, raison: 'année 2024-2025 non utilisée' });
    expect(m.telecharges).toEqual(['p3']);
    noms.A = ANC;
    await r.verifier();
    expect(m.store.get('a3')).toMatchObject({ statut: 'range', matiere: 'biostat', annee: 'ancienne' });
  });
  it('un dossier 2024-2025 entier, ou d\'une autre matière : rien n\'est téléchargé', async () => {
    for (const racine of [ANC.replace(' / Biostatistiques', ''), ANC.replace('Biostatistiques', 'Biologie cellulaire approfondie')]) {
      const { m, r } = monde({ R: 'Drive PASS 2026/2027', A: racine });
      m.fichiers.get('a3')!.f.chemin = racine.endsWith('S2') ? 'Biostatistiques / Cours' : 'Cours';
      await r.verifier();
      expect(m.telecharges).toEqual(['p3']);
      expect(m.store.get('a3')).toMatchObject({ statut: 'autre', matiere: null, raison: 'année 2024-2025 non utilisée' });
    }
  });
});

describe('test iPad du 24/12/2026 : première page illisible, parties annoncées, partie unique', () => {
  const ANC = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2024-2025 / Supmed / S2 / Biostatistiques';
  const L = ['Partie 1 : jusqu\'à la page 4 incluse', 'Partie 2 : de la page 5 jusqu\'à la fin'];
  const NOM2 = 'FC actualisée - N°3 - Partie 2 sur 2 - Chapitre Titre fictif.pdf';
  const NOM1 = 'FC actualisée - N°3 - Partie 1 - Chapitre Titre fictif.pdf';
  const pages = (nb: number, ...l: string[]) => { const p = fichier(3, nb); p[0] = couverture({ numero: 3, titre: 'Titre lu', edition: '2024-2025' }); p[0].lignes.push(...l); return p; };
  const lue = (o: Partial<Couverture> = {}): Couverture => ({ reconnue: true, matiere: null, numero: 3, titre: 'Titre lu', edition: '2024-2025', partie: { n: 1, total: null, fin: false }, plages: [], actualisation: false, ...o });
  const invalide = async (): Promise<never> => { throw new ErreurGemini('invalide', 'x'); };
  function monde() {
    const t = mondeDrive();
    t.d.lister = async () => ({ fichiers: [...t.m.fichiers.values()].map((x) => ({ ...x.f, racine: 'A' })), noms: { A: ANC } });
    const lire = t.d.lireCouvertureGemini;
    return { ...t, lire, ajouter: (id: string, nom: string, p: ReturnType<typeof pages>, scan = false) => t.m.ajouter(id, nom, p, { chemin: 'Cours', scan }), f: (id: string) => t.m.store.get(id)! };
  }
  // Ce qu'a laissé la version ae1c69f.
  const avant = (w: ReturnType<typeof monde>, id: string, o: Partial<FichierSuivi>): void => { w.m.store.set(id, { ...w.f(id), regles: 5, ...o }); };
  const parties = (w: ReturnType<typeof monde>) => construireChapitres([...w.m.store.values()]).map((c) => c.parties.map((p) => [p.n, p.fichier, p.debut, p.fin]));

  it('« Partie 2 sur 2 », deux parties annoncées : rangé sans question, chaque page une seule fois, avec ou sans le fichier de la partie 1', async () => {
    const w = monde();
    w.ajouter('b', NOM2, pages(8, ...L));
    await w.r.verifier();
    expect(w.f('b')).toMatchObject({ statut: 'range', raison: null, identification: { numero: 3, partie: { n: 2, total: 2 } } });
    expect(parties(w)).toEqual([[[1, 'b', 2, 5], [2, 'b', 6, 9]]]);
    w.ajouter('a', 'FC actualisée - N°3 - Partie 1 sur 2 - Chapitre Titre fictif.pdf', pages(4, L[0]!));
    await w.r.verifier();
    expect(parties(w)).toEqual([[[1, 'a', 2, 5], [2, 'b', 6, 9]]]);
  });
  it('fichier resté « à confirmer » pour sa partie : relu une fois ; la réponse déjà donnée par Gemini ressert si elle suffit, sinon une seule demande', async () => {
    for (const suffit of [true, false]) {
      const w = monde();
      const plages = suffit ? [{ n: 1, debut: 1, fin: 4 }, { n: 2, debut: 5, fin: 8 }] : [];
      w.m.geminiRepond = () => lue({ plages });
      w.ajouter('b', NOM2, pages(8), true);
      await w.r.verifier();
      const raison = 'partie différente dans le nom (2) et sur la première page (1)';
      avant(w, 'b', { statut: 'a-confirmer', raison, couvGemini: lue({ plages }), identification: { numero: 3, titre: 'Titre lu', edition: '2024-2025', partie: { n: 1, total: 2, fin: false }, plages } });
      w.m.gemini.length = 0;
      if (!suffit) {
        // Gemini en panne : la proposition et ses boutons restent, la demande est refaite plus tard.
        w.m.geminiRepond = null;
        await w.r.verifier();
        expect(w.f('b')).toMatchObject({ statut: 'a-confirmer', raison, regles: 5 });
        w.m.gemini.length = 0;
      }
      w.m.geminiRepond = () => lue({ partie: { n: null, total: null, fin: false }, plages: [{ n: 1, debut: null, fin: 4 }, { n: 2, debut: 5, fin: null }] });
      for (let k = 0; k < 3; k++) await w.r.verifier();
      expect(w.m.gemini, String(suffit)).toHaveLength(suffit ? 0 : 1);
      expect(w.f('b')).toMatchObject({ statut: 'range', raison: null, identification: { partie: { n: 2, total: 2 } } });
      expect(construireChapitres([...w.m.store.values()])[0]!.parties.map((p) => p.n)).toEqual([1, 2]);
    }
  });
  it('la nouvelle demande est inutilisable : l\'ancienne proposition reste, à confirmer, sans autre appel', async () => {
    const w = monde();
    w.m.geminiRepond = () => lue();
    w.ajouter('b', NOM2, pages(8), true);
    await w.r.verifier();
    avant(w, 'b', {});
    let n = 0;
    w.d.lireCouvertureGemini = async () => { n++; return invalide(); };
    for (let k = 0; k < 3; k++) await w.r.verifier();
    expect(n).toBe(1);
    expect(w.f('b')).toMatchObject({ statut: 'a-confirmer', raison: expect.stringMatching(/partie différente/), identification: { titre: 'Titre lu', partie: { n: 1 } } });
  });
  it('première page illisible : une proposition tirée du nom, jamais rangée toute seule ni redemandée', async () => {
    const w = monde();
    let n = 0;
    w.d.lireCouvertureGemini = async () => { n++; return invalide(); };
    w.ajouter('a', NOM1, pages(6), true);
    for (let k = 0; k < 3; k++) await w.r.verifier();
    expect(n).toBe(1);
    expect(w.f('a')).toMatchObject({ statut: 'signale', confirme: false, raison: expect.stringMatching(/illisible.*nom du fichier/), matiere: 'biostat',
      identification: { numero: 3, titre: 'Titre fictif', edition: '2024-2025', partie: { n: 1, total: null, fin: false } } });
    expect(w.f('a').pages).toHaveLength(7);
    expect(construireChapitres([...w.m.store.values()])).toEqual([]);
  });
  it('fichiers signalés par la version d\'avant : relus à la prochaine vérification, une seule fois', async () => {
    for (const raison of ['première page illisible par Gemini', 'première page déjà lue par Gemini sans résultat utilisable : à vérifier (Gemini n\'est pas rappelé)']) for (const lisible of [true, false]) {
      const w = monde();
      w.d.lireCouvertureGemini = invalide;
      w.ajouter('a', NOM1, pages(6), true);
      await w.r.verifier();
      avant(w, 'a', { statut: 'signale', raison, identification: null });
      let n = 0;
      w.d.lireCouvertureGemini = async () => { n++; return lisible ? { couverture: lue(), modele: 'autre' } : invalide(); };
      for (let k = 0; k < 3; k++) await w.r.verifier();
      expect(n, raison).toBe(1);
      expect(w.f('a')).toMatchObject(lisible ? { statut: 'range', raison: null, identification: { titre: 'Titre lu', partie: { n: 1 } } } : { statut: 'signale', identification: { titre: 'Titre fictif' } });
    }
  });
  it('premier modèle inutilisable, deuxième en panne ou app quittée : le fichier attend, avec une proposition, et le premier modèle n\'est pas redemandé', async () => {
    const essais: string[][] = [];
    const panne = (): never => { throw Object.assign(new ErreurGemini('interrompue', 'Tu as quitté l\'app.'), { inutilisables: ['A'] }); };
    let repondre: () => { couverture: Couverture; modele: string } = panne;
    const lire = async (_j: Uint8Array, _n: number, rates: readonly string[]) => { essais.push([...rates]); return repondre(); };
    // Nouveau fichier.
    const w = monde();
    w.d.lireCouvertureGemini = lire;
    w.ajouter('a', NOM1, pages(6), true);
    for (let k = 0; k < 2; k++) await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'attente-gemini', raison: 'Tu as quitté l\'app.', identification: { titre: 'Titre fictif' } });
    repondre = () => ({ couverture: lue(), modele: 'B' });
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'range', identification: { titre: 'Titre lu' } });
    expect(w.f('a').modelesRates).toBeUndefined();
    expect(essais.splice(0)).toEqual([[], ['A'], ['A']]);
    // Nouvelle version d'une fiche rangée : pareil ; une autre version repart de zéro.
    Object.assign(w.m.fichiers.get('a')!.f, { md5: 'neuf' });
    repondre = panne;
    for (let k = 0; k < 2; k++) await w.r.verifier();
    Object.assign(w.m.fichiers.get('a')!.f, { md5: 'encore' });
    await w.r.verifier();
    expect(essais.splice(0)).toEqual([[], ['A'], []]);
    expect(w.f('a')).toMatchObject({ statut: 'range', md5: 'md5-a' });
    // Le deuxième répond mal aussi : c'est fini, et « Réessayer » repart avec deux essais.
    repondre = () => { throw new ErreurGemini('invalide', 'x'); };
    for (let k = 0; k < 2; k++) await w.r.verifier();
    w.r.redemander('a');
    await w.r.verifier();
    expect(essais.splice(0)).toEqual([['A'], []]);
    repondre = panne;
    // Signalé avant, ou à confirmer pour sa partie.
    for (const patch of [{ statut: 'signale', raison: 'première page illisible par Gemini' }, { statut: 'a-confirmer', raison: 'partie différente dans le nom (2) et sur la première page (1)', modele: 'A', couvGemini: lue() }] as const) {
      const v = monde();
      v.m.geminiRepond = () => lue();
      v.ajouter('b', NOM2, pages(8), true);
      await v.r.verifier();
      avant(v, 'b', patch);
      if (patch.statut === 'signale') { v.m.store.set('b', { ...v.f('b'), modele: null, couvGemini: null }); }
      v.d.lireCouvertureGemini = lire;
      for (let k = 0; k < 3; k++) await v.r.verifier();
      expect(essais.splice(0), patch.statut).toEqual([[], ['A'], ['A']]);
      expect(v.f('b').statut).toBe(patch.statut);
    }
  });
  it('« Réessayer » : une nouvelle demande, tout de suite ; Gemini en panne, le fichier garde sa proposition et dit pourquoi', async () => {
    const w = monde();
    w.d.lireCouvertureGemini = invalide;
    w.ajouter('a', NOM1, pages(6), true);
    await w.r.verifier();
    w.d.lireCouvertureGemini = async () => { throw new ErreurGemini('surcharge', 'Google est surchargé.'); };
    w.r.redemander('a');
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'signale', raison: expect.stringMatching(/illisible.*Google est surchargé/), identification: { titre: 'Titre fictif' } });
    w.d.lireCouvertureGemini = w.lire;
    w.m.geminiRepond = () => lue();
    await w.r.verifier();
    expect(w.m.gemini).toEqual([]); // rien tant que je ne touche pas le bouton
    w.r.redemander('a');
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'range', raison: null, identification: { titre: 'Titre lu' } });
    await w.r.verifier();
    expect(w.m.gemini).toHaveLength(1);
  });
  it('« Réessayer » sur un PDF illisible ou refusé : il est téléchargé de nouveau', async () => {
    const w = monde();
    w.d.journal = () => undefined;
    w.ajouter('a', NOM1, pages(6, L[0]!));
    const bon = w.m.fichiers.get('a')!.octets;
    w.m.fichiers.get('a')!.octets = new TextEncoder().encode('pas un pdf');
    await w.r.verifier();
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'signale', raison: 'PDF illisible' });
    expect(w.m.telecharges).toHaveLength(1);
    w.m.fichiers.get('a')!.octets = bon;
    w.r.redemander('a');
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'range' });
    // Lu cette fois, mais première page scannée et Gemini en panne : il attend, comme un nouveau fichier.
    w.m.store.set('a', { ...w.f('a'), statut: 'signale', raison: 'PDF illisible', pages: null, identification: null });
    w.ajouter('a', NOM1, pages(6), true);
    w.r.redemander('a');
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'attente-gemini', raison: expect.stringMatching(/clé Gemini/) });
  });
  it('nouvelle version illisible d\'une fiche rangée : redemandée une fois avec la nouvelle lecture, puis par « Réessayer » seulement', async () => {
    const w = monde();
    w.ajouter('a', NOM1, pages(6, L[0]!));
    await w.r.verifier();
    w.ajouter('a', NOM1, pages(7), true);
    Object.assign(w.m.fichiers.get('a')!.f, { md5: 'neuf', modifie: '2027-01-05T10:00:00Z' });
    w.d.lireCouvertureGemini = invalide;
    await w.r.verifier();
    const s = w.f('a');
    expect(s).toMatchObject({ statut: 'range', raison: expect.stringMatching(/illisible/) });
    w.m.store.set('a', { ...s, raison: s.raison!.replace(/illisible par Gemini.*$/, 'illisible par Gemini') }); // la mention d'avant
    let n = 0;
    w.d.lireCouvertureGemini = async () => { n++; return invalide(); };
    for (let k = 0; k < 3; k++) await w.r.verifier();
    expect(n).toBe(1);
    w.d.lireCouvertureGemini = async () => ({ couverture: lue(), modele: 'autre' });
    w.r.redemander('a');
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ statut: 'range', raison: null, md5: 'neuf' });
  });
  it('« C\'est la seule partie » : retenu quand la fiche est relue, remplacée, ou choisi pendant sa lecture', async () => {
    const w = monde();
    w.ajouter('a', NOM1, pages(12, 'Partie 1 : jusqu\'à la page 10 incluse'));
    await w.r.verifier();
    expect(parties(w)).toEqual([[[1, 'a', 2, 13]]]); // toutes les pages, même après la page 10
    w.m.store.set('a', { ...w.f('a'), dernierePartie: 1, regles: 2 });
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ dernierePartie: 1, regles: REGLES });
    w.m.fichiers.get('a')!.f.md5 = 'neuf';
    const ouvrir = w.d.ouvrirPdf;
    w.d.ouvrirPdf = async (o) => { w.m.store.set('a', { ...w.f('a'), dernierePartie: 1 }); return ouvrir(o); };
    w.m.store.set('a', { ...w.f('a'), dernierePartie: null });
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ md5: 'neuf', dernierePartie: 1 });
    expect(construireChapitres([...w.m.store.values()])[0]!.incomplete).toBe(false);
  });
  it('« C\'est bon, j\'ai vérifié » : gardé quand le Drive est relu, et choisi pendant une lecture', async () => {
    const w = monde();
    const verifie = { raisons: ['raison fictive'], fichiers: ['a:x'] };
    w.ajouter('a', NOM1, pages(12, 'Partie 1 : jusqu\'à la page 10 incluse'));
    await w.r.verifier();
    w.m.store.set('a', { ...w.f('a'), verifie, regles: 2 });
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ verifie, regles: REGLES });
    await w.r.verifier();
    expect(w.f('a').verifie).toEqual(verifie);
    w.m.fichiers.get('a')!.f.md5 = 'neuf';
    w.m.store.set('a', { ...w.f('a'), verifie: null });
    const ouvrir = w.d.ouvrirPdf;
    w.d.ouvrirPdf = async (o) => { w.m.store.set('a', { ...w.f('a'), verifie }); return ouvrir(o); };
    await w.r.verifier();
    expect(w.f('a')).toMatchObject({ md5: 'neuf', verifie });
  });
  it('rien d\'autre n\'est relu : fiches rangées, confirmées, correction gardée « à confirmer », autres doutes', async () => {
    const w = monde();
    for (const id of ['range', 'confirme', 'corrige', 'edition']) w.ajouter(id, `FC actualisée - N°3 - Chapitre ${id}.pdf`, pages(3, id));
    await w.r.verifier();
    avant(w, 'range', {});
    avant(w, 'confirme', { confirme: true });
    avant(w, 'corrige', { statut: 'a-confirmer', raison: 'nouvelle version : ta correction précédente est gardée, à confirmer', identification: { ...w.f('corrige').identification!, titre: 'Ma correction' } });
    avant(w, 'edition', { statut: 'a-confirmer', raison: 'édition 2025-2026 rangée dans le dossier de l\'année 2024-2025' });
    const photo = JSON.stringify([...w.m.store.entries()]);
    w.m.telecharges.length = 0;
    await w.r.verifier();
    expect(w.m.telecharges).toEqual([]);
    expect(JSON.stringify([...w.m.store.entries()])).toBe(photo);
  });
});

describe('« FC 4 actu » et fiches mal nommées (31/12/2026)', () => {
  const REPRO = `${SUP} / Biologie de la reproduction / Cours`;
  const cours = (n: number, o: { titre?: string; edition?: string; nb?: number; graine?: string } = {}) =>
    [couverture({ numero: n, titre: o.titre ?? `Chapitre inventé ${n}`, edition: o.edition ?? '2025-2026' }), ...Array.from({ length: o.nb ?? 3 }, (_, i) => tapee(i + 1, `${o.graine ?? 'g'}${n}-${i}`))];
  const autrePdf = () => [tapee(1, 'annonce inventée'), tapee(2, 'suite inventée')];
  const statuts = (m: ReturnType<typeof mondeDrive>['m']) => Object.fromEntries([...m.store.values()].map((f) => [f.id, f.statut]));

  it('fiches refusées par la version d\'avant : reclassées à la vérification suivante, sans rien faire', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('f4', 'FC 4 actu - Chapitre inventé.pdf', cours(4), { chemin: REPRO });
    await r.verifier();
    const s = m.store.get('f4')!;
    expect(s).toMatchObject({ statut: 'range', matiere: 'reproduction', identification: { numero: 4 } });
    // L'état laissé sur l'iPad par la version d'avant.
    m.store.set('f4', { ...s, statut: 'autre', raison: 'fiche sans « FC actu » dans son nom : seules les « FC actu » sont importées (section 6.1)', identification: null, pages: null, lecture: null, couverture: false, archive: null });
    m.telecharges.length = 0;
    await r.verifier();
    expect(m.telecharges).toEqual(['f4']);
    expect(m.store.get('f4')).toMatchObject({ statut: 'range', matiere: 'reproduction', identification: { numero: 4 } });
  });
  it('chaque PDF en double : contenu identique, un seul ; contenu différent, un seul chapitre', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('a', 'FC 4 actu - Chapitre inventé.pdf', cours(4), { chemin: REPRO, md5: 'MEME' });
    m.ajouter('b', 'FC 4 actu - Chapitre inventé (1).pdf', cours(4), { chemin: REPRO, md5: 'MEME' });
    m.ajouter('c', 'FC 5 actu - Autre inventé.pdf', cours(5), { chemin: REPRO });
    m.ajouter('d', 'FC 5 actu - Autre inventé (1).pdf', cours(5, { nb: 4 }), { chemin: REPRO });
    m.ajouter('e', 'FC 6 actu - Encore inventé.pdf', cours(6, { graine: 'x' }), { chemin: REPRO });
    m.ajouter('f', 'FC 6 actu - Encore inventé (1).pdf', cours(6, { graine: 'y' }), { chemin: REPRO });
    await r.verifier();
    expect(m.telecharges).not.toContain('b');
    expect(m.store.get('b')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/^doublon/) });
    expect(construireChapitres([...m.store.values()]).map((c) => c.numero).sort()).toEqual([4, 5, 6]);
  });
  it('mal nommée mais c\'est une fiche : à confirmer, jamais rangée toute seule ; accepter ou refuser est retenu', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('ok', 'Cours du mardi.pdf', cours(7), { chemin: REPRO });
    m.ajouter('non', 'FC 8 inventé.pdf', cours(8), { chemin: REPRO });
    await r.verifier();
    expect(m.store.get('ok')).toMatchObject({ statut: 'a-confirmer', genre: 'fiche', matiere: 'reproduction', raison: expect.stringMatching(/son nom ne dit pas/), identification: { numero: 7, titre: 'Chapitre inventé 7' } });
    expect(construireChapitres([...m.store.values()])).toEqual([]);
    m.telecharges.length = 0;
    await r.verifier();
    expect([m.telecharges, m.gemini]).toEqual([[], []]);
    m.store.set('ok', { ...m.store.get('ok')!, statut: 'range', confirme: true, raison: null });
    m.store.set('non', { ...m.store.get('non')!, statut: 'autre', confirme: true, raison: 'ignoré par moi' });
    // Le même contenu revient sous un autre nom : le choix vaut pour lui aussi.
    m.ajouter('non2', 'A.pdf', cours(8), { chemin: REPRO, md5: 'md5-non' });
    m.fichiers.get('non2')!.f.taille = m.fichiers.get('non')!.f.taille;
    await r.verifier();
    expect(statuts(m)).toEqual({ ok: 'range', non: 'autre', non2: 'autre' });
    expect(m.telecharges).toEqual([]);
    expect(construireChapitres([...m.store.values()]).map((c) => c.numero)).toEqual([7]);
    // Nouvelle version de celle que j'ai acceptée : elle reste rangée.
    m.ajouter('ok', 'Cours du mardi.pdf', cours(7, { nb: 5 }), { chemin: REPRO, md5: 'V2' });
    await r.verifier();
    expect(m.store.get('ok')).toMatchObject({ statut: 'range', confirme: true, md5: 'V2' });
    expect(m.store.get('ok')!.pages).toHaveLength(6);
  });
  it('mal nommée et pas une fiche, ou d\'une autre matière : laissée dehors avec sa raison, plus jamais relue tant qu\'elle ne change pas', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('x', 'Planning inventé.pdf', autrePdf(), { chemin: REPRO });
    const p = cours(3);
    p[0]!.lignes[2] = 'Biostatistiques';
    m.ajouter('y', 'Fichier inventé.pdf', p, { chemin: REPRO });
    const q = cours(2); // couverture d'un QCM supplémentaire : elle porte aussi « Fiche de cours n° »
    q[0]!.lignes.unshift('QCM d\'entraînement');
    m.ajouter('q', 'Entraînement inventé.pdf', q, { chemin: REPRO });
    await r.verifier();
    expect(m.store.get('q')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/pas celle d'une fiche/) });
    expect(m.store.get('x')).toMatchObject({ statut: 'autre', pages: null, raison: expect.stringMatching(/pas celle d'une fiche/) });
    expect(m.store.get('y')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/autre matière/) });
    expect(m.gemini).toEqual([]);
    Object.assign(m, { ecritures: 0 });
    m.telecharges.length = 0;
    await r.verifier();
    expect([m.telecharges, m.ecritures]).toEqual([[], 0]);
    m.ajouter('x', 'Planning inventé.pdf', cours(9), { chemin: REPRO, md5: 'V2' });
    await r.verifier();
    expect(m.store.get('x')).toMatchObject({ statut: 'a-confirmer', identification: { numero: 9 } });
  });
  it('première page scannée : une seule question à Gemini ; pas de clé, l\'essai attend sans rien me demander', async () => {
    const { m, r } = mondeDrive();
    m.ajouter('s1', 'Scan inventé 1.pdf', cours(4), { chemin: REPRO, scan: true });
    await r.verifier();
    expect(m.store.get('s1')).toMatchObject({ statut: 'autre', raison: expect.stringMatching(/pas encore lue/) });
    Object.assign(m, { ecritures: 0 });
    await r.verifier();
    expect(m.ecritures).toBe(0);
    m.gemini.length = 0;
    m.geminiRepond = () => ({ reconnue: true, matiere: null, numero: 4, titre: 'Lu par Gemini', edition: '2025-2026', partie: { n: null, total: null, fin: false }, plages: [], actualisation: false });
    await r.verifier();
    expect(m.store.get('s1')).toMatchObject({ statut: 'a-confirmer', identification: { titre: 'Lu par Gemini' } });
    m.ajouter('s2', 'Scan inventé 2.pdf', autrePdf(), { chemin: REPRO, scan: true });
    m.geminiRepond = () => ({ reconnue: false, matiere: null, numero: null, titre: null, edition: null, partie: { n: null, total: null, fin: false }, plages: [], actualisation: false });
    await r.verifier();
    await r.verifier();
    expect(m.store.get('s2')).toMatchObject({ statut: 'autre' });
    expect(m.gemini).toHaveLength(2);
  });
  it('jamais ouverts : CAPEC, sous-dossier, autre dossier, matière pas associée, anatomie de l\'année précédente, cours décochés', async () => {
    const { m, r, d } = mondeDrive();
    d.reglages = () => ({ ...reglagesMatieresParDefaut(), imports: { biostat: { cours: false, qcm: true, annales: true } } });
    const chemins = ['PREPA AVANT 2026-2027 / PREPA 2025-2026 / Cappec 25-26 / S2 / Biologie de la reproduction / Cours', `${REPRO} / Anciennes`, `${SUP} / Biologie de la reproduction / ACC`,
      `${SUP} / Dossier inconnu / Cours`, `${SUP} / Anatomie par module / Thorax / Cours`, `${SUP} / Biostatistiques / Cours`];
    chemins.forEach((chemin, i) => m.ajouter(`n${i}`, `Sans nom clair ${i}.pdf`, cours(i + 1), { chemin }));
    await r.verifier();
    expect(m.telecharges).toEqual([]);
    expect(new Set(Object.values(statuts(m)))).toEqual(new Set(['autre']));
  });
});
