// Étape 6 : ce qui est écrit quand des annales arrivent ou sont rééditées, l'ordre de lecture, le lien avec mes fiches. Tout est inventé.
import { describe, expect, it } from 'vitest';
import type { PageAnnale } from '../src/domain/annales';
import { choisirModele, type ModeleClasse } from '../src/domain/gemini';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import { avisMontres, corrigeEnImage, grouper, itemsMontres, lienFiche, mentionGemini, ordonner, questionsDe, signalements, titreDuNom, type FichierAnnales, type Question, type Voulus } from '../src/domain/questions';
import { classer, RAISON_ANNALES, RAISON_SERIES, reglagesMatieresParDefaut } from '../src/domain/rangement';
import { choixDuModele, pageDepuisGemini, type PageGemini } from '../src/domain/scanAnnales';
import { controleIntegrite, texteComptes, compterParMagasin } from '../src/domain/sauvegarde';
import { Annales, REGLES_ANNALES } from '../src/services/annales';
import { ErreurGemini } from '../src/services/gemini';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, couverture, ENONCE, page, vraiFaux } from './aides/pagesAnnales';

type Q = { a: string; n: number; mot: string; rep: string; change?: string };
const suj = (titre: string, l: Q[]): PageAnnale[] => [couverture(`FC : ${titre}`, 'SUJET'), ...l.map((q) => page([q.a, `${q.n}. ${q.mot} inventé. ${ENONCE}`, ...cinq(q.mot).map((t, i) => (q.change && i === 1 ? `B. ${q.change}` : t))]))];
const cor = (titre: string, l: Q[]): PageAnnale[] => [couverture(`FC : ${titre}`, 'CORRIGE'), ...l.map((q) => page([q.a, `Question ${q.n}`, ...vraiFaux(q.rep)]))];
const scan = (): PageAnnale => page([], { nue: true, images: [{ px: '1700x2400', x0: 0, y0: 0, x1: 595, y1: 842 }] });

const v1: Q[] = [{ a: '2025', n: 5, mot: 'girafe', rep: 'AC' }, { a: '2024', n: 8, mot: 'tortue', rep: 'B' }];
const paire = (l: Q[], x: { s?: string; c?: string; titre?: string } = {}): Record<string, PageAnnale[]> => ({ [x.s ?? 's1']: suj(x.titre ?? 'Animaux', l), [x.c ?? 'c1']: cor(x.titre ?? 'Animaux', l) });
const deux = (x: Partial<FichierSuivi> = {}, s = 's1', c = 'c1', nom = 'Animaux'): FichierSuivi[] => [fichier(s, `ACC sujet ${nom}.pdf`, x), fichier(c, `ACC correc ${nom}.pdf`, x)];

describe('nouvelle édition (mêmes chapitres, questions 2026 en plus)', () => {
  it('ajoute le nouveau, met à jour les items modifiés, garde les identifiants et mes réponses ; rien en double', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => [q.id, q.rep]).sort()).toEqual([['bca:2024:8', 'B'], ['bca:2025:5', 'AC']]);
    await m.base.ecrire([{ store: 'reponses', put: { id: 'r1', question: 'bca:2024:8', juste: true } }]);
    // L'édition suivante, dans un autre dossier : une question de plus, un item réécrit, une question d'avant qui n'y est plus.
    m.e.fichiers = [...m.e.fichiers, ...deux({ annee: 'courante', racine: 'r2' }, 's2', 'c2', 'les animaux')];
    const edition = (p: PageAnnale[]): PageAnnale[] => p.map((x) => ({ ...x, textes: x.textes.map((t) => (t.t === '2025-2026' ? { ...t, t: '2026-2027' } : t)) }));
    const n: Q[] = [{ a: '2026', n: 3, mot: 'loutre', rep: 'E' }, { ...v1[0]!, change: 'Proposition B réécrite sur girafe', rep: 'ABC' }];
    Object.assign(m.e.pdf, Object.fromEntries(Object.entries(paire(n, { s: 's2', c: 'c2' })).map(([k, p]) => [k, edition(p)])));
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => [q.id, q.rep, q.ed]).sort()).toEqual([['bca:2024:8', 'B', '2025-2026'], ['bca:2025:5', 'ABC', '2026-2027'], ['bca:2026:3', 'E', '2026-2027']]);
    expect(m.annales.question('bca:2025:5')).toMatchObject({ mod: ['B', 'réponses'], items: expect.arrayContaining([expect.objectContaining({ l: 'B', t: 'Proposition B réécrite sur girafe', v: true })]) });
    expect(m.annales.chapitres()).toHaveLength(1);
    expect(m.annales.chapitres()[0]).toMatchObject({ ed: '2026-2027', sujet: { f: 's2' }, avant: [{ sujet: { f: 's1' } }] });
    const t = { questions: await m.base.lireTout('questions'), reponses: await m.base.lireTout('reponses') };
    expect(controleIntegrite(t, { locale: 1, envoyee: 1 })).toEqual([]);
    expect(texteComptes(compterParMagasin(t))).toMatch(/3 questions/);
  });
  it('rien de changé : rien n’est réécrit ; une édition d’avant lue après n’écrase rien', async () => {
    const m = await monde({ fichiers: deux({ annee: 'courante' }), pdf: paire(v1) });
    await m.annales.travailler();
    const avant = m.annales.question('bca:2025:5');
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' })); // redéposé à l'identique
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')).toBe(avant);
    const vieux = (p: PageAnnale[]): PageAnnale[] => p.map((x) => ({ ...x, textes: x.textes.map((t) => (t.t === '2025-2026' ? { ...t, t: '2024-2025' } : t)) }));
    m.e.fichiers = [...m.e.fichiers, ...deux({ racine: 'r0' }, 's0', 'c0')];
    Object.assign(m.e.pdf, Object.fromEntries(Object.entries(paire([{ ...v1[0]!, rep: 'DE' }, { a: '2023', n: 2, mot: 'zèbre', rep: 'A' }], { s: 's0', c: 'c0' })).map(([k, p]) => [k, vieux(p)])));
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')!.rep).toBe('AC');
    expect(m.annales.question('bca:2023:2')!.rep).toBe('A');
    expect(m.annales.chapitres()[0]!.sujet.f).toBe('s1');
    expect(m.annales.aLire()).toEqual([]);
  });
  it('titre du chapitre changé : reconnu à ses questions, toujours un seul chapitre', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    m.e.fichiers = deux({ annee: 'courante' }, 's2', 'c2', 'Bestiaire');
    Object.assign(m.e.pdf, paire([...v1, { a: '2023', n: 1, mot: 'lynx', rep: 'D' }], { s: 's2', c: 'c2', titre: 'Bestiaire' }));
    await m.annales.travailler();
    expect(m.annales.chapitres().map((c) => c.titre)).toEqual(['Bestiaire']);
    expect(m.annales.toutes()).toHaveLength(3);
  });
  it('même année et même numéro dans deux chapitres : même question reliée aux deux, question différente gardée à part, sans rien signaler', async () => {
    const m = await monde({ fichiers: [...deux(), ...deux({}, 's2', 'c2', 'Forêt')], pdf: { ...paire(v1), ...paire([{ ...v1[0]!, rep: 'AD' }, { a: '2024', n: 8, mot: 'champignon', rep: 'E' }], { s: 's2', c: 'c2', titre: 'Forêt' }) } });
    // « tortue » et « champignon » : les items, eux, se ressemblent trop dans ces textes inventés ; ils sont rendus vraiment différents.
    m.e.pdf.s2![2] = page(['2024', '8. Quelle couleur domine en automne ?', 'A. rouge orangé', 'B. jaune citron', 'C. violet foncé', 'D. turquoise pâle', 'E. marron glacé']);
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => q.id).sort()).toEqual(['bca:2024:8', 'bca:2024:8@chapitre:bca:foret', 'bca:2025:5']);
    const q = m.annales.question('bca:2025:5')!;
    expect(q.aussi).toHaveLength(1);
    expect(signalements(q)).toEqual([expect.stringMatching(/autre chapitre, avec une autre réponse : AD/)]);
    expect(m.annales.chapitres().find((c) => c.titre === 'Forêt')!.avis).toEqual([]);
    // Message enregistré par une version d'avant : plus jamais montré ; les autres avis le sont toujours.
    expect(avisMontres({ avis: ['2024, question 8 : « Animaux » a déjà une question différente avec cette année et ce numéro ; les deux sont gardées', '2024, question 9 : un autre chapitre a déjà une question différente avec cette année et ce numéro', 'page 3 illisible'] })).toEqual(['page 3 illisible']);
  });
});

describe('« Renvoyer ces pages à Gemini »', () => {
  it('le meilleur modèle ; son quota épuisé ou réservé, le modèle habituel ; jamais la clé payante', () => {
    const classement: ModeleClasse[] = [{ id: 'fort', niveau: 1 }, { id: 'rapide', niveau: 2 }, { id: 'leger', niveau: 3 }];
    const choix = (fort: boolean, utilises: number, seuil = 0) => { const { priorite, depart } = choixDuModele(true, fort); return choisirModele({ classement, limites: Object.fromEntries([['fort', 20], ['rapide', 100], ['leger', 100]].map(([m, parJour]) => [m, { parMinute: null, jetonsMinute: null, parJour: parJour as number }])), quota: { utilises: { fort: utilises }, epuises: [] }, depart: depart ?? 3, tache: 'lecture-page', cout: 1, seuil, priorite, pauses: [], secours: { disponible: true, resteBudget: true } }); };
    expect(choix(false, 0)).toMatchObject({ modele: 'leger' });
    expect(choix(true, 0)).toMatchObject({ modele: 'fort', cle: 'normale' });
    expect(choix(true, 20)).toMatchObject({ modele: 'rapide', cle: 'normale' });
    expect(choix(true, 5, 18)).toMatchObject({ modele: 'rapide', cle: 'normale' });
  });
});

describe('signalements à l’écran', () => {
  it('grille contredite par le détail, enregistrée avant le 01/01/2027 : plus rien à l’écran ; les autres « À vérifier » restent', () => {
    const q = { par: 'texte', rep: 'AC', grille: 'AB', detail: 'AC', avis: ['La grille et le corrigé détaillé ne disent pas la même chose : AB dans la grille, AC dans le détail (le détail est gardé)', '4 items lus au lieu de 5'] } as unknown as Question;
    expect(signalements(q)).toEqual(['4 items lus au lieu de 5']);
    expect(signalements({ ...q, detail: '', rep: 'AB' })).toHaveLength(2);
  });
});
describe('examen lu par Gemini', () => {
  it('une seule mention pour le document ; le « ! » d’une question seulement pour une vraie anomalie', () => {
    const q = (x: Partial<Question> = {}): Question => ({ par: 'gemini', rep: 'A', detail: 'A', grille: null, avis: [], enonce: 'Un cas inventé', commun: null, items: [{ l: 'A', t: 'a' }], ...x }) as Question;
    const l = [q(), q(), q({ avis: ['4 items lus au lieu de 5'] }), q({ items: [{ l: 'A', t: 'Une [illisible] inventée' }] })];
    expect(l.map((x) => signalements(x).length)).toEqual([0, 0, 1, 1]);
    expect(mentionGemini(l)).toMatch(/^Ce document a été lu par Gemini/);
    expect(mentionGemini([...l, q({ par: 'texte' })])).toMatch(/^4 questions sur 5 ont été lues par Gemini/);
    expect(mentionGemini([q({ par: 'texte' })])).toBeNull();
  });
  it('pareil pour les annales, les QCM sup, les colles et les EBC', () => {
    for (const s of [undefined, 'qe', 'seance', 'colle', 'ebc'] as const) {
      const q = { par: 'gemini', rep: 'A', detail: 'A', grille: null, avis: [], enonce: 'Un cas inventé', commun: null, items: [{ l: 'A', t: 'a' }], ...(s ? { s } : {}) } as unknown as Question;
      expect([signalements(q), mentionGemini([q, q]), signalements({ ...q, avis: ['4 items lus au lieu de 5'] })], String(s)).toEqual([[], expect.stringMatching(/^Ce document a été lu par Gemini/), ['4 items lus au lieu de 5']]);
    }
  });
});
describe('propositions à l’écran', () => {
  const q = (x: Partial<Question>): Question => ({ image: true, type: 'unique', enonce: 'Quelle est la valeur ?', rep: 'C', items: [...'ABCDE'].map((l) => ({ l, t: l })), ...x }) as Question;
  const vu = (x: Partial<Question>): string => itemsMontres(q(x)).map((i) => `${i.l}${i.vrai === undefined ? '?' : i.vrai ? 'V' : 'F'}${i.juste ? '*' : ''}`).join(' ');
  const chiffres = (v?: string) => [...'12345'].map((l) => ({ l, t: l, ...(v === undefined ? {} : { v: v.includes(l) }) }));
  it('question en image : toujours cinq, même sans explication ou si elles sont mal lues', () => {
    expect(vu({})).toBe('AF BF CV* DF EF');
    expect(vu({ items: [{ l: 'B', t: 'b' }] })).toBe('AF BF CV* DF EF');
    expect(vu({ items: [], type: 'cause' })).toBe('A? B? C?* D? E?');
    expect(vu({ rep: null })).toBe('A? B? C? D? E?');
    expect(vu({ enonce: 'Parmi les propositions, laquelle est inexacte ?' })).toBe('AV BV CF* DV EV'); // la réponse à cocher est l'item FAUX
    expect(vu({ image: false, items: [] , type: 'cause' })).toBe('');
  });
  it('propositions 1 à 5 : vert sur les VRAI ; sans corrigé détaillé, d’après la lettre', () => {
    expect(vu({ type: 'patron', rep: 'B', items: chiffres('13') })).toBe('1V* 2F 3V* 4F 5F');
    expect(vu({ type: 'patron', rep: 'C', items: chiffres() })).toBe('1F 2V* 3F 4V* 5F');
    expect(vu({ type: 'patron', rep: 'C', items: chiffres('135'), enonce: 'Quelles sont les propositions inexactes ?' })).toBe('1V 2F* 3V 4F* 5V'); // à cocher : les FAUX
    expect(vu({ type: 'patron', rep: 'E', items: chiffres() })).toBe('1? 2? 3? 4? 5?'); // « autre combinaison » : laquelle n'est pas dite
    expect(vu({ type: 'patron', rep: 'D', items: chiffres().slice(0, 4) })).toBe('1F 2F 3F 4V*');
  });
});

describe('corrigé avec des formules', () => {
  const q = (j: string, m: Question['m'] = 'biostat', zones = 1) => ({ m, items: [{ l: 'A', t: 'a', v: true, j: 'Simple phrase' }, { l: 'B', t: 'b', v: false, j }], zonesCorrige: Array.from({ length: zones }, () => ({ p: 2, x0: 0, y0: 0, x1: 9, y1: 9 })) });
  it('fraction ou formule illisible dans le texte : l’image du corrigé à la place ; une phrase reste du texte ; sans page du corrigé, le texte', () => {
    for (const j of ['On applique : e−λλk P(X = k) = k !', 'ad 12 OR̂ = = bc 7', 'Rapport 1/2 inventé', '5 ! façons', 'Une moyenne \ue0f1 inventée']) expect(corrigeEnImage(q(j)), j).toBe(true);
    for (const j of ['Cette étude inventée est prospective', 'Suivi pendant 10 ans, 40% des sujets']) expect(corrigeEnImage(q(j)), j).toBe(false);
    expect(corrigeEnImage(q('P(X = 1) = 0,5', 'biostat', 0))).toBe(false);
    expect([corrigeEnImage(q('La fréquence vaut 1/40', 'bca')), corrigeEnImage(q('soit 𝑥 ∑ inventé', 'bca'))]).toEqual([false, true]);
  });
});
describe('règles de lecture améliorées (REGLES_ANNALES)', () => {
  // Comme si une version d'avant du site avait tout lu : anciennes règles, explications perdues.
  const vieillir = async (m: Awaited<ReturnType<typeof monde>>): Promise<Annales> => {
    for (const x of await m.base.lireTout('questions')) await m.base.ecrire([{ store: 'questions', put: (x.k === 'c' ? { ...x, regles: 1, ...(x.avant ? { avant: (x.avant as Record<string, unknown>[]).map(({ regles: _, ...p }) => p) } : {}) } : { ...x, rep: 'E' }) as Record<string, unknown> }]);
    m.e.ouverts = [];
    return m.rouvrir();
  };
  it('version de test : un chapitre déjà lu est relu tout seul, une fois ; un chapitre jamais ouvert ne l’est pas', async () => {
    const m = await monde({ auto: false, fichiers: [...deux(), ...deux({}, 's2', 'c2', 'Forêt')], pdf: { ...paire(v1), ...paire([{ a: '2023', n: 1, mot: 'chêne', rep: 'A' }], { s: 's2', c: 'c2', titre: 'Forêt' }) } });
    m.annales.ouvrir(m.annales.groupes().find((g) => g.cle === 's1')!);
    await m.annales.travailler();
    const a = await vieillir(m);
    m.e.relire = false; // pas de session Google : on attend
    await a.travailler();
    expect(m.e.ouverts).toEqual([]);
    m.e.relire = true;
    await a.travailler();
    expect(m.e.ouverts).toEqual(['s1', 'c1']);
    expect(a.toutes().map((q) => [q.id, q.rep, q.mod]).sort()).toEqual([['bca:2024:8', 'B', undefined], ['bca:2025:5', 'AC', undefined]]);
    expect(a.chapitres()[0]!.regles).toBe(REGLES_ANNALES);
    await a.travailler();
    expect(m.e.ouverts).toHaveLength(2);
  });
  it('édition d’avant : relue aussi, pour ses questions que la nouvelle n’a pas reprises', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    m.e.fichiers = [...m.e.fichiers, ...deux({ annee: 'courante', racine: 'r2' }, 's2', 'c2')];
    Object.assign(m.e.pdf, Object.fromEntries(Object.entries(paire([v1[0]!], { s: 's2', c: 'c2' })).map(([k, p]) => [k, p.map((x) => ({ ...x, textes: x.textes.map((t) => (t.t === '2025-2026' ? { ...t, t: '2026-2027' } : t)) }))])));
    await m.annales.travailler();
    const a = await vieillir(m);
    await a.travailler();
    expect(m.e.ouverts.sort()).toEqual(['c1', 'c2', 's1', 's2']);
    expect(a.toutes().map((q) => [q.id, q.rep, q.ed]).sort()).toEqual([['bca:2024:8', 'B', '2025-2026'], ['bca:2025:5', 'AC', '2026-2027']]);
    expect(a.aLire()).toEqual([]);
  });
});

describe('questions rangées dans une mauvaise année par d’anciennes règles', () => {
  const L: Q[] = [{ a: '2025', n: 5, mot: 'girafe', rep: 'AC' }, { a: '2024', n: 8, mot: 'tortue', rep: 'B' }];
  it('relues toutes seules : la fausse n’est plus montrée, rien n’est supprimé, mes réponses et mes places restent', async () => {
    const m = await monde({ auto: false, fichiers: deux(), pdf: paire(L) });
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    const page1 = { f: 'fiche', md5: null, p: 3 }, moi = { pl: { par: 'moi', page: page1, fin: page1 }, chap: { n: 2, par: 'moi' } };
    const [vraie, autre] = [m.annales.question('bca:2024:8')!, m.annales.question('bca:2025:5')!];
    // Ce qu'une lecture d'avant a pu laisser : « 2024, 8 » écrite aussi en « 2025, 8 », sans réponse.
    await m.base.ecrire([{ store: 'questions', put: { ...vraie, id: 'bca:2025:8', a: 2025, bandeau: '2025', rep: null, grille: null, detail: null } as never }, { store: 'questions', put: { ...autre, ...moi } as never },
      { store: 'questions', put: { ...m.annales.chapitres()[0]!, regles: 5 } as never }, { store: 'reponses', put: { id: 'r1', k: 'r', question: 'bca:2025:5', c: 'AC' } }]);
    const a = await m.rouvrir();
    await a.travailler();
    expect(questionsDe(a.toutes(), a.chapitres()[0]!.id).map((q) => [q.id, q.rep])).toEqual([['bca:2025:5', 'AC'], ['bca:2024:8', 'B']]);
    expect(a.question('bca:2025:8')).toMatchObject({ hors: true, enonce: vraie.enonce });
    expect(a.question('bca:2025:5')).toMatchObject(moi);
    expect(await m.base.lireTout('reponses')).toEqual([{ id: 'r1', k: 'r', question: 'bca:2025:5', c: 'AC' }]);
    expect(a.aLire()).toEqual([]);
  });
  it('sa place est rendue au chapitre qui a la vraie question, même lu avant', async () => {
    const B: Q[] = [{ a: '2025', n: 8, mot: 'chêne', rep: 'DE' }];
    const m = await monde({ fichiers: [...deux({}, 's0', 'c0', 'Arbres'), ...deux()], pdf: { ...paire(B, { s: 's0', c: 'c0', titre: 'Arbres' }), ...paire(L) } });
    await m.annales.travailler();
    const fausse = { ...m.annales.question('bca:2024:8')!, id: 'bca:2025:8', a: 2025, bandeau: '2025', rep: null, grille: null, detail: null };
    await m.base.ecrire([{ store: 'questions', put: fausse as never }, ...m.annales.chapitres().map((c) => ({ store: 'questions', put: { ...c, regles: 5 } as never }) as const)]);
    m.e.ouverts = [];
    const a = await m.rouvrir();
    await a.travailler();
    expect(a.question('bca:2025:8')).toMatchObject({ rep: 'DE', ch: 'chapitre:bca:arbres' });
    expect(a.question('bca:2025:8')!.hors).toBeUndefined();
    expect(a.chapitres().flatMap((c) => c.avis)).toEqual([]);
    expect(a.aLire()).toEqual([]);
    expect(m.e.ouverts.length).toBeLessThanOrEqual(6); // jamais en boucle
  });
});

describe('lecture interrompue', () => {
  it('app fermée pendant la lecture : au retour, seuls les chapitres pas finis sont lus', async () => {
    const l = ['Un', 'Deux', 'Trois'];
    const m = await monde({ fichiers: l.flatMap((t, i) => deux({}, `s${i}`, `c${i}`, t)), pdf: Object.assign({}, ...l.map((t, i) => paire([{ a: '2025', n: i + 1, mot: t, rep: 'A' }], { s: `s${i}`, c: `c${i}`, titre: t }))) as Record<string, PageAnnale[]> });
    m.e.avantPage = () => { if (m.e.ouverts.length === 3) { m.e.peut = false; throw new Error('app fermée'); } };
    await m.annales.travailler();
    const faits = m.annales.toutes().length;
    expect(faits).toBe(1);
    const lus = m.e.ouverts.slice(0, 2);
    m.e.ouverts = []; m.e.avantPage = null; m.e.peut = true;
    await (await m.rouvrir()).travailler();
    expect(m.annales.toutes()).toHaveLength(3);
    expect(m.e.ouverts).toHaveLength(4);
    expect(m.e.ouverts.some((x) => lus.includes(x))).toBe(false);
    m.e.ouverts = [];
    await (await m.rouvrir()).travailler();
    expect(m.e.ouverts).toEqual([]);
  });
  const g = (p: Partial<PageGemini>): PageGemini => ({ couverture: null, grille: [], questions: [], ...p });
  const qg = (annee: string | null, numero: number | null, lettres: string, v?: string): PageGemini['questions'][number] => ({ annee, numero, commun: null, enonce: numero ? ENONCE : '', items: [...lettres].map((l) => ({ l, t: `Proposition ${l}`, v: v === undefined ? null : v.includes(l), j: null })), figure: false, haut: 100, bas: 500 });
  it('pages scannées : gardées une par une, jamais redemandées ; rien d’envoyé avant la limite', async () => {
    const m = await monde({ fichiers: deux(), pdf: { s1: [scan(), scan(), scan(), scan(), scan()], c1: [scan(), scan()] } });
    const rep: Record<string, PageGemini> = {
      's1:1': g({ couverture: { titre: 'Animaux', partie: null, role: 'sujet', edition: '2025-2026' } }), 's1:2': g({ questions: [qg('2022', 4, 'ABC')] }), 's1:3': g({ questions: [qg(null, null, 'DE'), qg('2021', 6, 'ABCDE')] }), 's1:4': g({ questions: [qg('2020', 1, 'ABCDE')] }),
      'c1:1': g({ couverture: { titre: 'Animaux', partie: null, role: 'corrige', edition: null } }), 'c1:2': g({ grille: [{ annee: '2022', numero: 4, reponses: 'BD' }, { annee: '2021', numero: 6, reponses: 'A' }], questions: [qg('2022', 4, 'ABCDE', 'BD'), qg('2021', 6, 'ABCDE', 'AB')] }) };
    let n = 0;
    m.e.gemini = (id) => { if (++n === 4) throw new ErreurGemini('attente', 'Quota épuisé'); return rep[id]!; };
    await m.annales.travailler();
    expect(m.annales.erreurs.get('s1')!.message).toBe('Quota épuisé');
    expect(m.annales.chapitres()[0]!.attente).toBeGreaterThan(0);
    m.e.t += 2 * 3_600_000;
    await (await m.rouvrir()).travailler();
    expect(m.e.jpeg).toEqual(['s1:1', 's1:2', 's1:3', 's1:4', 'c1:1', 'c1:2', 's1:4']); // seule la page 4, qui avait échoué, est refaite ; la page 5 (après 2020) n'est jamais envoyée
    expect(m.annales.toutes().map((q) => [q.id, q.rep, q.par, q.items.length]).sort()).toEqual([['bca:2021:6', 'AB', 'gemini', 5], ['bca:2022:4', 'BD', 'gemini', 5]]);
    expect([signalements(m.annales.question('bca:2021:6')!), mentionGemini(m.annales.toutes())]).toEqual([[], expect.stringMatching(/par Gemini sur des pages scannées/)]);
    expect(m.annales.chapitres()[0]!.attente).toBe(0);
  });
  it('page tapée : jamais envoyée à Gemini ; une lecture par Gemini n’écrase pas une lecture du texte', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    expect(m.e.jpeg).toEqual([]);
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' }));
    m.e.pdf.s1 = [scan(), scan()];
    m.e.gemini = (id) => (id === 's1:1' ? g({ couverture: { titre: 'Animaux', partie: null, role: 'sujet', edition: '2025-2026' } }) : g({ questions: [qg('2025', 5, 'ABCDE')] }));
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')).toMatchObject({ par: 'texte', rep: 'AC' });
  });
  const edite = (p: PageAnnale[], ed: string): PageAnnale[] => p.map((x) => ({ ...x, textes: x.textes.map((t) => (t.t === '2025-2026' ? { ...t, t: ed } : t)) }));
  const couv = (role: 'sujet' | 'corrige', edition = '2025-2026'): PageGemini => g({ couverture: { titre: 'Animaux', partie: null, role, edition } });
  it('édition plus récente avec un corrigé scanné : la réponse changée est prise, et marquée à vérifier', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    m.e.fichiers = [...m.e.fichiers, ...deux({ annee: 'courante', racine: 'r2' }, 's2', 'c2')];
    Object.assign(m.e.pdf, { s2: edite(suj('Animaux', v1), '2026-2027'), c2: [scan(), scan()] });
    m.e.gemini = (id) => (id === 'c2:1' ? couv('corrige', '2026-2027') : g({ questions: [qg('2025', 5, 'ABCDE', 'CD'), qg('2024', 8, 'ABCDE', 'B')] }));
    await m.annales.travailler();
    const q = m.annales.question('bca:2025:5')!;
    expect(q).toMatchObject({ rep: 'CD', par: 'gemini', mod: expect.arrayContaining(['réponses']) });
    expect(mentionGemini([q])).toMatch(/^Ce document a été lu par Gemini/);
    expect(m.annales.question('bca:2024:8')).toMatchObject({ rep: 'B', par: 'texte' }); // rien de changé : la lecture du texte reste
  });
  it('corrigé scanné lu après le sujet tapé : les réponses arrivent, sans « changé dans la dernière édition »', async () => {
    const m = await monde({ fichiers: deux(), pdf: { s1: suj('Animaux', v1), c1: [scan(), scan()] } });
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')!.rep).toBeNull();
    m.e.t += 2 * 3_600_000;
    m.e.gemini = (id) => (id === 'c1:1' ? couv('corrige') : g({ questions: [qg('2025', 5, 'ABCDE', 'AC'), qg('2024', 8, 'ABCDE', 'B')] }));
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => [q.id, q.rep, q.mod]).sort()).toEqual([['bca:2024:8', 'B', undefined], ['bca:2025:5', 'AC', undefined]]);
  });
  it('même PDF remplacé : chaque image vient de la bonne place, ou n’est plus montrée', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    const neuve: Q = { a: '2026', n: 1, mot: 'loutre', rep: 'E' };
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' }));
    Object.assign(m.e.pdf, paire([neuve, v1[0]!])); // une page de plus avant, et la question de 2024 n'y est plus
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')!.zones.map((z) => z.p)).toEqual([3]);
    const partie = m.annales.question('bca:2024:8')!;
    expect(partie).toMatchObject({ rep: 'B', zones: [], figures: [], zonesCorrige: [], image: false });
    expect(signalements(partie)).toEqual([expect.stringMatching(/pas retrouvée dans la dernière version du PDF/)]);
    // Puis la même chose en scan : le texte déjà lu reste, la place est la nouvelle.
    m.e.fichiers = m.e.fichiers.map((f) => (f.id === 's1' ? { ...f, md5: 'v3' } : f));
    m.e.pdf.s1 = [scan(), scan()];
    m.e.gemini = (id) => (id === 's1:1' ? couv('sujet') : g({ questions: [qg('2025', 5, 'ABCDE')] }));
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')).toMatchObject({ par: 'texte', rep: 'AC', zones: [expect.objectContaining({ p: 2 })] });
  });
  it('page que Gemini n’arrive pas à lire : dite, plus jamais renvoyée toute seule, les suivantes sont lues ; je peux réessayer', async () => {
    const m = await monde({ fichiers: deux(), pdf: { s1: [scan(), scan(), scan()], c1: cor('Animaux', v1) } });
    let casse = true;
    m.e.gemini = (id) => { if (id === 's1:2' && casse) throw new ErreurGemini('invalide', 'Réponse inutilisable'); return id === 's1:1' ? couv('sujet') : id === 's1:2' ? g({ questions: [qg('2025', 5, 'ABCDE')] }) : g({ questions: [qg('2024', 8, 'ABCDE')] }); };
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => q.id)).toEqual(['bca:2024:8']);
    expect(m.annales.chapitres()[0]!.avis).toEqual(expect.arrayContaining([expect.stringMatching(/sujet, page 2 : Gemini n'a pas réussi à la lire/)]));
    m.e.t += 5 * 3_600_000;
    await (await m.rouvrir()).travailler();
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    expect(m.e.jpeg).toEqual(['s1:1', 's1:2', 's1:3']);
    casse = false;
    expect(m.annales.illisibles(m.annales.chapitres()[0]!)).toBe(1);
    await m.annales.reessayerPages(m.annales.chapitres()[0]!.id);
    await m.annales.travailler();
    expect(m.e.jpeg).toEqual(['s1:1', 's1:2', 's1:3', 's1:2']);
    expect(m.annales.toutes()).toHaveLength(2);
    expect(m.annales.illisibles(m.annales.chapitres()[0]!)).toBe(0);
    // Ce bouton seulement : la page renvoyée, et elle seule, demande le modèle le plus puissant.
    expect([m.e.forts, [...m.annales.relues]]).toEqual([['s1:2'], [['s1', { modele: 'Modèle puissant', habituel: false }]]]);
  });
  it('édition d’avant avec des pages scannées en attente : reprise plus tard, même après une réouverture', async () => {
    const m = await monde({ fichiers: deux({ annee: 'courante' }), pdf: paire(v1) });
    await m.annales.travailler();
    m.e.fichiers = [...m.e.fichiers, ...deux({ racine: 'r0' }, 's0', 'c0')];
    Object.assign(m.e.pdf, { s0: edite([...suj('Animaux', [v1[0]!]), scan()], '2024-2025'), c0: edite(cor('Animaux', [v1[0]!]), '2024-2025') });
    await m.annales.travailler();
    m.e.t += 2 * 3_600_000;
    m.e.gemini = () => g({ questions: [qg('2023', 2, 'ABCDE')] });
    await (await m.rouvrir()).travailler();
    expect(m.annales.question('bca:2023:2')).toBeDefined();
    expect(m.annales.aLire()).toEqual([]);
  });
  it('case « annulée » ou vide dans une grille scannée : la page est gardée', () => {
    const grille = (reponses: string) => pageDepuisGemini({ couverture: null, questions: [], grille: [{ annee: '2025', numero: 3, reponses }, { annee: '2025', numero: 4, reponses: 'B' }] })?.grille;
    expect(grille('Annulée')).toEqual([{ annee: '2025', numero: 3, reponses: '', annulee: true }, { annee: '2025', numero: 4, reponses: 'B' }]);
    expect(grille('-')).toEqual([{ annee: '2025', numero: 4, reponses: 'B' }]);
    expect(grille('AC (annulée)')![0]).toEqual({ annee: '2025', numero: 3, reponses: 'AC', annulee: true });
  });
  it('réponse de Gemini impossible : refusée en entier', () => {
    const bonne = { couverture: null, grille: [{ annee: '2025', numero: 3, reponses: 'A, C' }], questions: [{ annee: '2025', numero: 3, commun: null, enonce: 'x', items: [{ lettre: 'A.', texte: 't', vrai: true, justification: null }], figure: false, haut: 0, bas: 400 }] };
    expect(pageDepuisGemini(bonne)).toMatchObject({ grille: [{ reponses: 'AC' }], questions: [{ items: [{ l: 'A', v: true }] }] });
    expect(pageDepuisGemini({ ...bonne, grille: [{ annee: 'bientôt', numero: 3, reponses: 'A' }] })).toBeNull();
    expect(pageDepuisGemini({ ...bonne, grille: [{ annee: '2025', numero: 3, reponses: 'AF' }] })).toBeNull();
    expect(pageDepuisGemini({ ...bonne, questions: [{ ...bonne.questions[0], items: [{ lettre: 'Z', texte: 't' }] }] })).toBeNull();
    expect(pageDepuisGemini('texte')).toBeNull();
  });
});

describe('sujet et corrigé', () => {
  it('noms différents : le corrigé est retrouvé par sa première page, une fois pour toutes', async () => {
    const m = await monde({ fichiers: [fichier('s1', 'ACC sujet Bêtes.pdf'), fichier('c1', 'Correction zoologie.pdf')], pdf: paire(v1) });
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')!.rep).toBe('AC');
    expect(m.annales.groupes()).toHaveLength(1);
    expect(m.annales.aLire()).toEqual([]);
  });
  it('corrigé d’un autre chapitre malgré un nom proche : pas utilisé, signalé, et pas relu en boucle', async () => {
    const m = await monde({ fichiers: deux(), pdf: { s1: suj('Animaux', v1), c1: cor('Minéraux', v1) } });
    await m.annales.travailler();
    expect(m.annales.question('bca:2025:5')!.rep).toBeNull();
    expect(m.annales.chapitres()[0]!.avis.join()).toMatch(/porte un autre titre que le sujet/);
    await (await m.rouvrir()).travailler();
    expect(m.e.ouverts).toHaveLength(2);
  });
  it('fichier illisible : les autres chapitres sont lus, et il est réessayé plus tard', async () => {
    const m = await monde({ fichiers: [...deux({}, 's0', 'c0', 'Abîmé'), ...deux()], pdf: paire(v1) });
    await m.annales.travailler();
    expect(m.annales.toutes()).toHaveLength(2);
    expect(m.annales.erreurs.get('s0')!.message).toBe('PDF illisible');
  });
  it('titre tiré du nom du fichier, parties gardées ensemble', () => {
    expect(['ACC sujet VariablesInventees.pdf', 'ACC Correc - Un titre 1sur2 (F).pdf', 'ACC corrigé Un_titre.pdf'].map(titreDuNom)).toEqual(['Variables Inventees', 'Un titre 1sur2', 'Un titre']);
    const f = (id: string, nom: string): FichierAnnales => ({ id, nom, m: 'bca', annee: null, version: 'v', dossier: 'd' });
    expect(grouper([f('1', 'ACC sujet Titre 1sur2.pdf'), f('2', 'ACC sujet Titre 2sur2.pdf'), f('3', 'ACC correc Titre 2sur2.pdf'), f('4', 'ACC correc Titre 1sur2.pdf'), f('5', 'ACC correc Autre.pdf')]).map((x) => [x.sujet?.id, x.corrige?.id])).toEqual([['1', '4'], ['2', '3'], [undefined, '5']]);
  });
});

describe('ordre de lecture (D)', () => {
  const f = (id: string, nom: string, annee: FichierAnnales['annee'] = 'precedente'): FichierAnnales => ({ id, nom: `ACC sujet ${nom}.pdf`, m: 'bca', annee, version: 'v', dossier: id });
  it('ouvert, tableau de suivi, deux semaines à venir, le reste ; année récente d’abord', () => {
    const l = grouper([f('1', 'Volcans'), f('2', 'Rivières'), f('3', 'Rivières', 'courante'), f('4', 'Nuages'), f('5', 'Glaciers'), f('6', 'Déserts', 'courante')]);
    const v: Voulus = { ouverts: ['5'], suivi: [{ m: 'bca', titre: 'Les rivières' }], aVenir: [{ m: 'bca', titre: 'Nuages' }, { m: 'biostat', titre: 'Volcans' }] };
    expect(ordonner(l, v).map((g) => g.cle)).toEqual(['5', '3', '2', '4', '6', '1']);
  });
  const trois = () => monde({ auto: false, fichiers: [...deux({}, 's1', 'c1', 'Un'), ...deux({}, 's2', 'c2', 'Deux')], pdf: { ...paire([{ a: '2025', n: 1, mot: 'un', rep: 'A' }], { titre: 'Un' }), ...paire([{ a: '2025', n: 2, mot: 'deux', rep: 'B' }], { s: 's2', c: 'c2', titre: 'Deux' }) } });
  it('version de test : seulement les chapitres que j’ouvre', async () => {
    const m = await trois();
    await m.annales.travailler();
    expect(m.e.ouverts).toEqual([]);
    m.annales.ouvrir(m.annales.groupes().find((g) => g.nom === 'Deux')!);
    await m.annales.travailler();
    expect(m.e.ouverts).toEqual(['s2', 'c2']);
  });
  it('un chapitre ouvert pendant une lecture passe juste après', async () => {
    const m = await trois();
    m.e.auto = true;
    m.e.fichiers = [...m.e.fichiers, ...deux({}, 's3', 'c3', 'Trois')];
    Object.assign(m.e.pdf, paire([{ a: '2025', n: 3, mot: 'trois', rep: 'C' }], { s: 's3', c: 'c3', titre: 'Trois' }));
    m.e.avantPage = (id) => { if (id === m.e.ouverts[0]) { m.e.avantPage = null; m.annales.ouvrir(m.annales.groupes().find((g) => g.nom === 'Un')!); } };
    await m.annales.travailler();
    expect(m.e.ouverts.slice(2, 4)).toEqual(['s1', 'c1']);
  });
});

describe('chapitre de mes fiches', () => {
  const c = (numero: number, titre: string): Chapitre => ({ matiere: 'bca', numero, titre, cle: `bca:${numero}` }) as unknown as Chapitre;
  const l = [c(1, 'Les volcans'), c(2, 'Volcans et séismes'), c(3, 'Nuages')];
  it('même titre : relié ; titre seulement proche : proposé, jamais relié tout seul', () => {
    expect(lienFiche({ m: 'bca', titre: 'Volcans' }, l)).toMatchObject({ numero: 1, choisi: false });
    expect(lienFiche({ m: 'bca', titre: 'Séismes et volcans récents' }, l)).toMatchObject({ numero: null, choisi: false, propositions: [{ numero: 1 }, { numero: 2 }] });
    expect(lienFiche({ m: 'bca', titre: 'Volcans' }, [...l, c(4, 'Volcan')]).numero).toBeNull();
    expect(lienFiche({ m: 'biostat', titre: 'Volcans' }, l).numero).toBeNull();
  });
  it('mon choix est gardé, même après une nouvelle édition', async () => {
    const m = await monde({ fichiers: deux(), pdf: paire(v1) });
    await m.annales.travailler();
    await m.annales.lier(m.annales.chapitres()[0]!.id, 3);
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' }));
    m.e.pdf.s1 = suj('Animaux', [{ a: '2026', n: 1, mot: 'puma', rep: 'A' }, ...v1]);
    await (await m.rouvrir()).travailler();
    expect(m.annales.chapitres()[0]!.lien).toBe(3);
    expect(m.annales.toutes()).toHaveLength(3);
    expect(lienFiche(m.annales.chapitres()[0]!, l)).toMatchObject({ numero: 3, choisi: true });
  });
});

describe('quels fichiers', () => {
  const r = reglagesMatieresParDefaut();
  const cls = (nom: string, chemin: string, rr = r) => classer({ nom, chemin, mime: 'application/pdf' }, 'Drive', rr);
  const SUP = 'PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2 / Biostatistiques';
  it('dossier ACC de SupMédical seulement', () => {
    expect(cls('ACC sujet X.pdf', `${SUP} / ACC`)).toMatchObject({ annale: true, aLire: false, genre: 'annale', raison: RAISON_ANNALES });
    expect(cls('Corrigé X.pdf', `${SUP} / ACC`).annale).toBe(true);
    expect(cls('ACC sujet X.pdf', `${SUP.replace('Supmed', 'Cappec 25-26')} / ACC`)).toMatchObject({ raison: expect.stringMatching(/CAPEC.*étape 8/) });
    expect(cls('ACC sujet X.pdf', `${SUP} / QE`).annale).toBeUndefined();
    expect(cls('ACC sujet X.pdf', `${SUP} / ACC`, { ...r, imports: { biostat: { cours: true, qcm: true, annales: false } } }).annale).toBeUndefined();
  });
  it('QE, Séances et colles du dossier « QE », EBC à la racine ; les deux années, sauf les QE décochés', () => {
    const ANAT = SUP.replace('Biostatistiques', 'Anatomie par module / Anatomie du thorax'), AN = SUP.replace('PREPA AVANT 2026-2027 / PREPA 2025-2026', 'PREPA 2026-2027');
    for (const [n, d] of [['QE FC3 sujet X.pdf', ' / QE'], ['FC3 QE correc X.pdf', ' / QE'], ['Seance 45 Qsupp correc (F).pdf', ' / QE'], ['Colle 54 sujet.pdf', ' / QE / Colles'], ['Seance 42 Video sujet.pdf', ' / Séances'], ['EBC91 sujet version fictive.pdf', '']] as const)
      expect(cls(n, `${SUP}${d}`), n).toMatchObject({ annale: true, aLire: false, raison: RAISON_SERIES, matiere: 'biostat' });
    for (const [n, d] of [['Colle 54 Classement.pdf', ' / QE'], ['Consignes.pdf', ' / QE'], ['Seance 45 sujet.pdf', ''], ['QE 3 sujet X.pdf', ' / Cours']] as const) expect(cls(n, `${SUP}${d}`).annale, n).toBeUndefined();
    expect(cls('FC actu 3 X.pdf', `${SUP} / Cours`)).toMatchObject({ aLire: true });
    expect([cls('QE 3 sujet X.pdf', `${ANAT} / QE`), cls('Seance 43 sujet.pdf', `${ANAT} / QE`), cls('EBC 91 sujet.pdf', ANAT), cls('QE 3 sujet X.pdf', `${ANAT.replace('PREPA AVANT 2026-2027 / PREPA 2025-2026', 'PREPA 2026-2027')} / QE`), cls('QE 3 sujet X.pdf', `${AN} / QE`)].map((x) => !!x.annale)).toEqual([false, true, true, true, true]);
    expect(cls('EBC 91 sujet.pdf', SUP.replace('Supmed', 'Cappec 25-26'))).toMatchObject({ raison: expect.stringMatching(/CAPEC.*étape 8/) });
  });
});
