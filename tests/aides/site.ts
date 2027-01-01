// Le site sans écran, pour les tests d'arrivée d'une fiche : vraie base (fake-indexeddb), vrais chapitres, vrai générateur (Gemini simulé), vraie révision,
// branchés comme dans services/cours.ts et services/flashcards.ts. Textes fictifs.
import { IDBFactory } from 'fake-indexeddb';
import { attendMonAccord, construireCours, endormi, trouverChapitre, aChoisir, type Chapitre, type FichierSuivi } from '../../src/domain/chapitres';
import { paquetsDe, type Carte, type Generation } from '../../src/domain/flashcards';
import type { IdMatiere } from '../../src/domain/matieres';
import { cartesVues, generationsVues, numeroMontre, pourLaBase, type Lien } from '../../src/domain/memeCours';
import { intervallesParDefaut } from '../../src/domain/revision';
import type { PagesLigne } from '../../src/domain/methodeJ';
import type { PageElements } from '../../src/domain/texteFiche';
import { avecChoix, choixPour, lireChoix, occupationDe, type ChoixVersion } from '../../src/domain/versions';
import { BaseLocale, type Op } from '../../src/services/base';
import type { Demande } from '../../src/services/gemini';
import { Generateur } from '../../src/services/generation';
import { Revision } from '../../src/services/revision';
import { Tableau } from '../../src/services/tableau';
import { reglesJParDefaut } from '../../src/domain/methodeJ';
import type { PlanGarde } from '../../src/domain/placement';
import { journeeVide, plagesParDefaut, type Bloc, type Journee } from '../../src/domain/plages';
import { ouverture } from '../../src/domain/seance';
import { numeroPour } from '../../src/domain/memeCours';
import type { Plage } from '../../src/domain/revision';
import { lignesPrevues } from '../../src/domain/prevus';
import type { Emploi } from '../../src/services/emploi';
import { ChoixQcm } from '../../src/services/choixQcm';
import { QcmDuJ } from '../../src/services/qcmDuJ';
import { Reponses } from '../../src/services/reponses';
import type { ChapitreAnnales, Question } from '../../src/domain/questions';
import { idQcmDuJ } from '../../src/domain/reponses';
import { phrase } from './fiches';

// `qcm` : des questions inventées et leurs documents (étape 7) ; absent, les J se font sans questions.
export async function site(o: { qcm?: { questions: Question[]; documents: ChapitreAnnales[] }; tableau?: boolean; ecriture?: () => Promise<void> | void; fichiers: FichierSuivi[]; graines?: Record<string, string[]>; idb?: IDBFactory; base?: BaseLocale }) {
  const idb = o.idb ?? new IDBFactory();
  const base = o.base ?? new BaseLocale('b', idb); // `base` : celle d'un appareil du monde de test, avec sa vraie sauvegarde
  const e = { soir: false, t: Date.parse('2027-01-12T18:00:00Z'), choix: [] as ChoixVersion[], liens: [] as Lien[], vacances: [] as Plage[], pause: [] as Plage[], equilibre: false, limite: 180, plages: plagesParDefaut(), journees: new Map<number, Journee>(), agenda: new Map<number, Bloc[]>(), emploi: null as Emploi | null, garde: [] as PlanGarde[], anatomie: 15, eclair: false, regles: reglesJParDefaut(), panneJ: null as null | (() => void), n: 0, travaille: true };
  let cartes = new Map<string, Carte>();
  let generations = new Map<string, Generation>();
  let fichiers = o.fichiers;
  const cours = () => construireCours(fichiers, e.choix, [...generations.values()].map(occupationDe).filter((x) => x.fichiers.length), e.liens);
  const montre = (m: IdMatiere, n: number): number => numeroMontre(cours().liens, m, n);
  const vues = () => { const { liens } = cours(); return { cartes: cartesVues(liens, cartes), generations: generationsVues(liens, generations) }; };
  const chapitre = (m: IdMatiere, n: number): Chapitre | undefined => cours().chapitres.find((c) => c.matiere === m && c.numero === n);
  const dort = (m: IdMatiere, n: number): boolean => endormi(cours().chapitres, e.choix, m, montre(m, n));
  const attend = (g: Generation): boolean => attendMonAccord(chapitre(g.matiere, g.chapitre), g);
  const appels: { genre: 'cartes' | 'relecture'; texte: string; avance?: true }[] = [];
  const pagesLignes = new Map<string, PagesLigne[]>(); // étape 12 : pages de chaque ligne du tableau, telles que le tableau les donne au générateur
  const urgentes = new Set<string>(); // lignes du jour
  const s = {
    pagesLignes, urgentes, ecrire: (ops: Op[]): Promise<void> => ecrire(ops),
    tableauFichiers: () => fichiers,
    e, idb, base, appels, vues, chapitre, dort, attend, cours,
    pendant: null as null | ((genre: string) => void | Promise<void>), // pendant l'appel à Gemini
    arrivee: async (...l: FichierSuivi[]) => { await base.ecrire(l.map((f) => ({ store: 'fichiers-drive', put: f as unknown as Record<string, unknown> }))); fichiers = [...fichiers.filter((f) => !l.some((x) => x.id === f.id)), ...l]; },
    cocher: async (c: Chapitre, version: string) => { e.choix = avecChoix(e.choix, choixPour(e.choix, c, version)!); await base.ecrire([{ store: 'reglages', put: { id: 'versions-cours', valeur: e.choix } }]); },
    relire: async () => {
      cartes = new Map((await base.lireTout('flashcards')).map((c) => [c.id as string, c as unknown as Carte]));
      generations = new Map((await base.lireTout('generations')).map((g) => [g.id as string, g as unknown as Generation]));
      e.choix = lireChoix(((await base.lire('reglages', 'versions-cours')) as { valeur?: unknown } | undefined)?.valeur);
      const l = (await base.lireTout('fichiers-drive')) as unknown as FichierSuivi[];
      if (l.length) fichiers = l; else await s.arrivee(...fichiers);
      await reponses.recharger();
      await revision.recharger();
      if (tableau.charge || o.tableau) await tableau.recharger();
    },
    lignes: async () => ({ cartes: (await base.lireTout('flashcards')) as unknown as Carte[], generations: (await base.lireTout('generations')) as unknown as Generation[], niveaux: await base.lireTout('niveaux-cartes'), seances: await base.lireTout('seances'), reglages: await base.lireTout('reglages') }),
    attendre: async () => { for (let i = 0; i < 400; i++) await new Promise((ok) => setImmediate(ok)); if (generateur.enCours) throw new Error('génération sans fin'); },
    actives: () => [...vues().cartes.values()].filter((c) => c.etat === 'active'),
  };
  const ecrire = async (vuesOps: Op[]): Promise<void> => {
    const ops = pourLaBase(vuesOps, { liens: cours().liens, cartes, generations, fichiers });
    await o.ecriture?.(); // panne d'écriture simulée
    await base.ecrire(ops);
    e.n++;
    for (const x of structuredClone(ops)) if ('vers' in x) cartes.delete(x.id as string); else if ('put' in x) { if (x.store === 'flashcards') cartes.set(x.put.id as string, x.put as never); if (x.store === 'generations') generations.set(x.put.id as string, x.put as never); }
  };
  // Chaque page a deux notions à étoiles, propres à sa graine.
  const elements = (f: FichierSuivi): PageElements[] => Array.from({ length: f.pages!.length }, (_, i) => {
    const mots = phrase(`${o.graines?.[f.id]?.[i - 1] ?? `${f.id}n${i}`}`, 3);
    const el = (t: string, x: number, y: number, police = 'Calibri') => ({ t, x, y, l: t.length * 5, h: 11, police });
    return { images: 0, traits: [], bleus: [], elements: i ? [1, 2].flatMap((k) => [el(`${mots} notion ${'ab'[k - 1]}`, 50, 740 - 40 * k), el('\uf0b5', 300, 740 - 40 * k, 'AAAAAB+Wingdings-Regular')]) : [] };
  });
  const generateur = new Generateur({
    fichiers: () => fichiers, chapitre, numero: montre, dort: (m, n) => dort(m, n) || aChoisir(cours().chapitres, m, montre(m, n)), attend,
    ouvrir: async (f) => ({ elements: elements(f), jpeg: async () => new Uint8Array(1), fermer: async () => undefined }),
    generer: async <T,>(dem: Demande<T>) => {
      const texte = dem.parties.map((p) => ('text' in p ? p.text : '')).join('\n');
      const genre = texte.includes('=== CARTES À RELIRE') ? 'relecture' : 'cartes';
      appels.push({ genre, texte, ...(dem.avance ? { avance: true as const } : {}) });
      if (appels.length > 40) throw new Error('trop d\'appels');
      e.t += 1000;
      await s.pendant?.(genre);
      dem.surAppel?.(1, 'modele-1');
      let page = 0;
      const r = genre === 'relecture' ? { cartes: (JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as { id: string }[]).map((x) => ({ id: x.id, avis: 'bonne' })) }
        : { cartes: texte.split('=== CARTES DÉJÀ')[0]!.split('\n').flatMap((l) => { page = Number(/PAGE (\d+)/.exec(l)?.[1] ?? page); const n = /^(.*) ⟦N(\d+) /.exec(l); return n ? [{ paquet: 'cours', recto: `${n[1]} ?`, verso: `réponse ${n[1]}`, detail: 1, notions: [Number(n[2])], page, extrait: '' }] : []; }), dejaCouvertes: [] };
      const v = dem.verifier(r);
      if (v === null) throw new Error(`réponse inutilisable : ${JSON.stringify(r)}`);
      return { resultat: v, modele: 'modele-1', niveau: 1 as const };
    },
    cartes: () => [...vues().cartes.values()], generations: () => [...vues().generations.values()], ecrire,
    profil: () => 'cours', relecture: () => true, peutTravailler: () => e.travaille, avancePossible: () => e.soir, modelesChoisis: () => true, horloge: () => e.t, nouvelId: () => crypto.randomUUID(),
    pagesLignes: (ids) => (o.tableau ? tableau.pagesDesLignes(ids) : ids.flatMap((id) => pagesLignes.get(id) ?? [])), duJour: (ids) => (o.tableau ? tableau.duJour(ids) : ids.some((id) => urgentes.has(id))),
    revisee: (id) => revision.revisee(id), commencee: (m, n, p) => revision.commencee(m, n, p), journal: (_c, x) => { throw x; }, notifier: () => undefined,
  });
  const revision = new Revision({
    lire: (x) => base.lireTout(x), ecrire: async (ops) => { e.panneJ?.(); await base.ecrire(ops); }, cartes: () => vues().cartes, numero: montre, visible: (c) => c.etat === 'active' && !dort(c.matiere, c.chapitre) && !tableau.endormie(c), dort,
    activite: (id) => { const x = reponses.seance(idQcmDuJ(id)); return x && x.fin === null ? x : null; },
    ...(o.tableau ? { j: () => tableau.lien, ligneDe: (c: Carte) => tableau.ligneDe(c), lignesCommencees: () => tableau.commencees() } : {}),
    paquets: () => paquetsDe('cours'), intervalles: () => intervallesParDefaut(), vacances: () => e.vacances, eclair: () => true, peutEcrire: () => true, horloge: () => e.t, nouvelId: () => crypto.randomUUID(), notifier: () => undefined,
  });
  const memo = { cle: '', c: cours() };
  const coursVus = () => { const cle = `${e.n} ${fichiers.map((f) => `${f.id}${f.md5}${f.statut}`).join()} ${JSON.stringify([e.choix, e.liens])}`; if (memo.cle !== cle) { memo.cle = cle; memo.c = cours(); } return memo.c; };
  const q = { version: 0, questions: o.qcm?.questions ?? [], documents: o.qcm?.documents ?? [] }, laQuestion = (id: string): Question | undefined => q.questions.find((x) => x.id === id);
  const ecrireQcm = async (ops: Op[]): Promise<void> => { e.panneJ?.(); await base.ecrire(ops); };
  const reponses: Reponses = new Reponses({ lire: () => base.lireTout('reponses'), ecrire: ecrireQcm, question: laQuestion, horloge: () => e.t, notifier: () => undefined });
  const choix: ChoixQcm = new ChoixQcm({ tableau: () => tableau, reponses: () => reponses, version: () => q.version, questions: () => q.questions, documents: () => q.documents, chapitres: () => coursVus().chapitres, montre, fichiers: () => fichiers });
  const qcmDuJ = new QcmDuJ({ revision: () => revision, reponses: () => reponses, tableau: () => tableau, question: laQuestion, ecrire: ecrireQcm, horloge: () => e.t });
  const tableau = new Tableau({
    ...(o.qcm ? { questions: () => choix, questionsOuvertes: (id: string) => { const x = revision.seanceJ(id)?.seance; return x ? x.qs?.length ?? 0 : undefined; } } : {}),
    lire: async (m) => (m === 'placements' ? structuredClone(e.garde) as unknown as Record<string, unknown>[] : base.lireTout(m)), lireReglage: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur, ecrire, enFile: (f) => f(),
    fichiers: () => fichiers, chapitres: () => coursVus().chapitres, trouver: (m, n) => trouverChapitre(coursVus().chapitres, m, numeroMontre(coursVus().liens, m, n)),
    numeroPour: (m, n, ed) => numeroPour(coursVus().liens, m, n, ed), aChoisir: (c) => aChoisir(coursVus().chapitres, c.matiere, c.numero),
    cartes: () => vues().cartes, versionCartes: () => e.n, affichee: (c) => c.etat === 'active' && !dort(c.matiere, c.chapitre), historique: (id) => revision.historique(id),
    dues: (m, jour) => revision.matiere(m, jour).dues, anatomie: { minutes: () => e.anatomie, dues: (jour) => revision.duesAnatomie(jour), seance: () => revision.seanceAnatomie() }, eclair: () => e.eclair, suite: () => ({ ...revision.suite(), eclair: e.eclair }), equilibre: () => e.equilibre, ouverte: (id) => revision.ouverteJ(id), vacances: () => e.vacances, pause: () => e.pause, plages: () => e.plages, journee: (jour) => e.journees.get(jour) ?? journeeVide(), agenda: (jour) => [...(e.agenda.get(jour) ?? []), ...(e.emploi?.blocs(jour) ?? [])],
    prevus: { version: () => e.emploi?.version, lignes: (l, auj) => (e.emploi ? lignesPrevues(e.emploi.tous(), l, auj) : []), couvert: (jour) => !!e.emploi?.couvert(jour) }, garder: (p) => { e.garde = [structuredClone(p)]; }, limite: () => e.limite, regles: () => e.regles, commence: (id) => { const x = revision.seanceJ(id)?.seance; return x ? { ct: x.ct!, prev: x.prev!, ouvert: ouverture(revision.avecQcm(x), revision.aujourdhui()) } : null; },
    preparer: (c, id, p, d) => generateur.preparerLigne(c.matiere, c.numero, id, p, d), oublier: (c, id, p, g) => generateur.sansLigne(c.matiere, c.numero, id, p, g), pasEcrites: (c) => generateur.pasEcrites(c.matiere, c.numero), seulGeneration: (f) => generateur.seul(f), lancer: (c) => generateur.lancer(c.cle),
    peutEcrire: () => true, horloge: () => e.t, notifier: () => undefined,
  });
  await reponses.recharger();
  if (o.qcm) await base.ecrire([...q.questions, ...q.documents].map((put) => ({ store: 'questions', put: put as unknown as Record<string, unknown> })));
  await s.relire();
  return Object.assign(s, { generateur, revision, tableau, reponses, choix, qcmDuJ, q });
}
