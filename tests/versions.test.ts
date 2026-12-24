// Versions d'un cours de biostatistique (étape à part, 23/12/2026) : le dossier 2024-2025 accepté, deux fiches du même numéro jamais mélangées,
// le choix chapitre par chapitre, la mise en sommeil. Et la preuve que rien ne change pour les autres matières. Textes fictifs.
import { describe, expect, it } from 'vitest';
import { aChoisir, anneeRegardee, construireChapitres, construireCours, endormi, regarder, toutesLesFiches, trouverChapitre, type FichierSuivi } from '../src/domain/chapitres';
import { chapitresDe, fichiersDuChapitre, libelleEdition, ouvrirChapitre, pageDePartie, premierePage, videosDeMatiere } from '../src/domain/cours';
import { indicesDuNom, identifier, lireCouverture } from '../src/domain/fiches';
import { MATIERES, type Annee, type IdMatiere } from '../src/domain/matieres';
import { analyserPages } from '../src/domain/pages';
import { ancienneAcceptee, classer, etatAncienne, reglagesMatieresParDefaut } from '../src/domain/rangement';
import { analyserAncre, ancreCours, ancreSeance } from '../src/domain/routes';
import { annulerChoix, avecChoix, choixPour, enSommeil, lireChoix, lireNumero, memeTitre, nomChapitre, numeroVersion, titreIdentique, type ChoixVersion, type Occupation } from '../src/domain/versions';
import { comparerListes, type FichierListe } from '../src/domain/verification';
import { couverture, tapee } from './aides/fiches';

const EDITIONS: Record<Annee, string> = { courante: '2026-2027', precedente: '2025-2026', ancienne: '2024-2025' };
// Fiche fictive : une couverture et `nb` pages dont le contenu ne dépend que de l'année et du titre.
function suivi(id: string, annee: Annee, numero: number, titre: string, o: { matiere?: IdMatiere; partie?: string; nb?: number } = {}): FichierSuivi {
  const pages = [couverture({ numero, titre, edition: EDITIONS[annee], partie: o.partie }), ...Array.from({ length: o.nb ?? 3 }, (_, i) => tapee(i + 1, `${annee}${id}${i}`))];
  const { identification } = identifier(indicesDuNom(`FC actu ${numero}.pdf`), lireCouverture(pages[0]!.lignes), annee);
  return { id, drive: id, canCopy: true, nom: `FC actu ${numero}.pdf`, chemin: 'Cours', racine: 'R', md5: `md5-${id}`, modifie: '2026-12-01T00:00:00Z', taille: 1, genre: 'fiche', matiere: o.matiere ?? 'biostat', annee,
    statut: 'range', raison: null, identification, confirme: false, lecture: 'texte', modele: null, pages: analyserPages(pages), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 0 };
}
const choix = (version: string, numero: number, membres: number[], refus: string[] = []): ChoixVersion => ({ m: 'biostat', version, numero, membres, refus });
const resume = (l: ReturnType<typeof construireChapitres>) => l.map((c) => [c.numero, c.titre, c.document.fichier, c.version, c.choix?.versions.map((v) => v.version) ?? null]);

describe('même numéro, titre différent : deux chapitres, jamais un mélange', () => {
  it('biostatistique : la fiche 3 de 2024-2025 et celle de 2025-2026 restent séparées, chacune avec ses pages et son année', () => {
    const l = construireChapitres([suivi('p3', 'precedente', 3, 'Lois fictives'), suivi('a3', 'ancienne', 3, 'Tableaux fictifs', { partie: 'Partie 1' }), suivi('a3b', 'ancienne', 3, 'Tableaux fictifs', { partie: 'Partie 2' })]);
    expect(resume(l)).toEqual([[3, 'Lois fictives', 'p3', '2025-2026', null], [202403, 'Tableaux fictifs', 'a3b', '2024-2025', null]]);
    expect(l[0]!.parties.map((p) => p.fichier)).toEqual(['p3']);
    expect(l[1]!.parties.map((p) => p.fichier)).toEqual(['a3', 'a3b']);
    expect(l.map((c) => c.editions)).toEqual([['2025-2026'], ['2024-2025']]);
    expect(l.map((c) => nomChapitre(c.numero, c.titre))).toEqual(['3. Lois fictives', '3. Tableaux fictifs (2024-2025)']);
  });
  it('biostatistique, 2025-2026 et 2026-2027 : pareil ; mes cartes de 2025-2026 gardent leur numéro', () => {
    const l = construireChapitres([suivi('p3', 'precedente', 3, 'Lois fictives'), suivi('c3', 'courante', 3, 'Tableaux fictifs')]);
    expect(resume(l)).toEqual([[3, 'Lois fictives', 'p3', '2025-2026', null], [202603, 'Tableaux fictifs', 'c3', '2026-2027', null]]);
  });
  it('même titre : 2026-2027 actualise 2025-2026 partie par partie, comme avant (section 6.5 bis)', () => {
    const l = construireChapitres([suivi('p1', 'precedente', 3, 'Lois fictives', { partie: 'Partie 1' }), suivi('p2', 'precedente', 3, 'Lois fictives', { partie: 'Partie 2' }), suivi('c1', 'courante', 3, 'Loi fictive', { partie: 'Partie 1' })]);
    expect(l).toHaveLength(1);
    expect(l[0]!.parties.map((p) => [p.n, p.fichier])).toEqual([[1, 'c1'], [2, 'p2']]);
    expect(l[0]).toMatchObject({ numero: 3, version: '2026-2027', choix: { principale: '2026-2027', remplace: '2025-2026', choisie: null } });
  });
});

describe('titres qui se correspondent', () => {
  it('casse, accents, pluriel, petits mots et mots en plus', () => {
    for (const [a, b] of [['Lois de probabilité', 'LOI DES PROBABILITES'], ['Épreuves fictives', 'Epreuve fictive – notions'], ['Mesures d\'accord', 'Mesure de l\'accord'], ['Estimation : intervalles', 'Estimation - Intervalle 2sur4']] as const) expect(memeTitre(a, b), `${a} / ${b}`).toBe(true);
  });
  it('pas la même chose : autre mot, négation, numéro, titre inconnu', () => {
    for (const [a, b] of [['Lois fictives', 'Tableaux fictifs'], ['Tests fictifs', 'Tests non fictifs'], ['Notions 1', 'Notions 2'], ['Notions', 'Notions II'], ['Fiche 3', 'Lois fictives'], ['', 'Lois fictives'], ['', '']] as const) expect(memeTitre(a, b), `${a} / ${b}`).toBe(false);
    expect(titreIdentique('Lois fictives', 'La loi fictive')).toBe(true);
    expect(titreIdentique('Lois fictives', 'Lois fictives avancées')).toBe(false);
  });
});

describe('les deux versions du même chapitre : un seul chapitre, un choix', () => {
  const p3 = suivi('p3', 'precedente', 3, 'Lois fictives'), a3 = suivi('a3', 'ancienne', 3, 'Loi fictive', { nb: 5 }), c3 = suivi('c3', 'courante', 3, 'Lois fictives');
  it('par défaut 2025-2026 ; rien n\'est noté comme choisi', () => {
    const [c, ...reste] = construireChapitres([p3, a3]);
    expect(reste).toEqual([]);
    expect(c).toMatchObject({ numero: 3, cle: 'biostat:3', version: '2025-2026', document: { fichier: 'p3' }, choix: { versions: [{ version: '2025-2026', numero: 3 }, { version: '2024-2025', numero: 202403 }], choisie: null, principale: null, absente: null } });
    expect(enSommeil([], 'biostat', 202403)).toBe(false);
  });
  it('2024-2025 choisie : fiche, parties, sommaire et numéro des cartes suivent ; 2025-2026 est en sommeil', () => {
    const l = [choix('2024-2025', 202403, [3, 202403])];
    const [c] = construireChapitres([p3, a3], l);
    expect(c).toMatchObject({ numero: 202403, cle: 'biostat:202403', version: '2024-2025', titre: 'Loi fictive', document: { fichier: 'a3', pages: 6 }, choix: { choisie: '2024-2025' } });
    expect(c!.parties.every((p) => p.document === 'a3')).toBe(true);
    expect(fichiersDuChapitre(c!, [p3, a3]).map((f) => f.id)).toEqual(['a3']);
    expect([3, 202403, 4].map((n) => enSommeil(l, 'biostat', n))).toEqual([true, false, false]);
    expect(enSommeil(l, 'bca', 3)).toBe(false);
    // Retour : la même chose que par défaut, et l'autre s'endort.
    const retour = avecChoix(l, choix('2025-2026', 3, [3, 202403]));
    expect(retour).toHaveLength(1);
    expect(construireChapitres([p3, a3], retour)[0]).toMatchObject({ numero: 3, document: { fichier: 'p3' } });
    expect([3, 202403].map((n) => enSommeil(retour, 'biostat', n))).toEqual([false, true]);
  });
  it('un chapitre avec un choix s\'ouvre sur sa page, pas directement dans le lecteur', () => {
    expect(ouvrirChapitre(construireChapitres([p3])[0]!).vue).toBe('lecteur');
    expect(ouvrirChapitre(construireChapitres([p3, a3])[0]!).vue).toBe('chapitre');
  });
  it('les deux adresses mènent au même chapitre, et une vidéo rattachée à l\'une des versions y reste', () => {
    const video = { ...p3, id: 'v', genre: 'video', identification: null, rattache: 3 } as FichierSuivi;
    for (const l of [[], [choix('2024-2025', 202403, [3, 202403])]]) {
      const ch = construireChapitres([p3, a3], l);
      expect([trouverChapitre(ch, 'biostat', 3), trouverChapitre(ch, 'biostat', 202403)]).toEqual([ch[0], ch[0]]);
      expect(trouverChapitre(ch, 'bca', 3)).toBeUndefined();
      expect(ch[0]!.commun).toBe(3);
      expect([...videosDeMatiere([video], 'biostat', ch).parChapitre.keys()]).toEqual([ch[0]!.numero]);
    }
  });
  it('« Fiches rangées » montre les deux versions', () => {
    expect(toutesLesFiches([p3, a3], []).map((c) => c.cle)).toEqual(['biostat:3', 'biostat:202403']);
  });
  it('numérotation décalée d\'une année à l\'autre : reliées par un titre identique ; sinon chacune reste seule', () => {
    const l = construireChapitres([p3, suivi('p5', 'precedente', 5, 'Tableaux fictifs'), suivi('a5', 'ancienne', 5, 'La loi fictive'), suivi('a7', 'ancienne', 7, 'Tableaux')]);
    expect(resume(l)).toEqual([[3, 'Lois fictives', 'p3', '2025-2026', ['2025-2026', '2024-2025']], [5, 'Tableaux fictifs', 'p5', '2025-2026', null], [202407, 'Tableaux', 'a7', '2024-2025', null]]);
  });
  it('un titre corrigé après mon choix ne défait pas la paire', () => {
    const l = construireChapitres([suivi('p3', 'precedente', 3, 'Autre titre fictif'), a3], [choix('2024-2025', 202403, [3, 202403])]);
    expect(resume(l)).toEqual([[202403, 'Loi fictive', 'a3', '2024-2025', ['2025-2026', '2024-2025']]]);
  });
  // Règle changée le 24/12/2026 (demande de l'utilisateur) : 2026-2027 n'est plus proposée, elle devient la fiche principale toute seule.
  it('2026-2027 arrive : à la place de la version choisie, avec ses cartes ; mon retour à l\'ancienne tient jusqu\'à un nouveau fichier', () => {
    for (const [version, numero, doc] of [['2025-2026', 3, 'p3'], ['2024-2025', 202403, 'a3']] as const) {
      const mien = choix(version, numero, [3, 202403]);
      expect(construireChapitres([p3, a3, c3], [mien])[0]).toMatchObject({ numero, version: '2026-2027', document: { fichier: 'c3' }, choix: { principale: '2026-2027', remplace: version, choisie: version, nouveaux: ['c3'], versions: [{ version: '2026-2027', numero }, { version: '2025-2026', numero: 3 }, { version: '2024-2025', numero: 202403 }] } });
      expect(construireChapitres([p3, a3, c3], [{ ...mien, refus: ['c3'] }])[0]).toMatchObject({ numero, version, document: { fichier: doc }, choix: { principale: version, remplace: null } });
      expect(construireChapitres([p3, a3, c3, suivi('c3b', 'courante', 3, 'Lois fictives', { partie: 'Partie 2' })], [{ ...mien, refus: ['c3'] }])[0]).toMatchObject({ numero, choix: { principale: '2026-2027' } });
    }
    // Acceptée : la partie de l'année remplace celle de 2025-2026, mêmes cartes, même progression (numéro 3).
    expect(construireChapitres([p3, a3, c3], [choix('2026-2027', 3, [3, 202403])])[0]).toMatchObject({ numero: 3, version: '2026-2027', document: { fichier: 'c3' }, choix: { choisie: '2026-2027', principale: '2026-2027' } });
    // Sans aucun choix de ma part : comme avant, l'actualisation de l'année est montrée.
    expect(construireChapitres([p3, a3, c3])[0]).toMatchObject({ numero: 3, version: '2026-2027', choix: { choisie: null, principale: '2026-2027', remplace: '2025-2026' } });
  });
  it('fiche de la version choisie introuvable : dit, l\'autre n\'est pas réveillée', () => {
    const l = [choix('2024-2025', 202403, [3, 202403])];
    expect(construireChapitres([p3], l)[0]).toMatchObject({ numero: 3, choix: { choisie: '2024-2025', absente: '2024-2025' } });
    expect(enSommeil(l, 'biostat', 3)).toBe(true);
  });
  it('chapitre 2024-2025 seul, choisi en le générant : une fiche 2026-2027 du même titre prend sa place, sous le numéro de mes cartes', () => {
    const c = construireChapitres([suivi('a7', 'ancienne', 7, 'Tableaux fictifs'), suivi('c7', 'courante', 7, 'Tableaux fictifs')], [choix('2024-2025', 202407, [202407])]);
    expect(resume(c)).toEqual([[202407, 'Tableaux fictifs', 'c7', '2026-2027', ['2026-2027', '2024-2025']]]);
    expect(c[0]!.choix).toMatchObject({ principale: '2026-2027', remplace: '2024-2025', choisie: '2024-2025' });
  });
  it('dossier sans année lisible : la première page dit 2024-2025, la fiche n\'est pas mélangée', () => {
    expect(construireChapitres([p3, { ...a3, annee: null }])[0]!.choix!.versions).toHaveLength(2);
  });
});

// Relecture du 24/12/2026 : le numéro d'un cours dépendait des fiches présentes à cet instant. Il est maintenant fixé par ses cartes.
describe('un cours qui a des cartes garde son numéro, quoi qu\'il arrive aux fiches', () => {
  const lois = (o = {}) => suivi('p3', 'precedente', 3, 'Lois fictives', o), tableaux = suivi('c3', 'courante', 3, 'Tableaux fictifs'), a3 = suivi('a3', 'ancienne', 3, 'Loi fictive');
  const occ = (numero: number, ...fichiers: string[]): Occupation => ({ m: 'biostat', numero, fichiers });
  const numeros = (l: FichierSuivi[], o: Occupation[], x: ChoixVersion[] = []) => construireChapitres(l, x, o).map((c) => [c.numero, c.titre]);
  it('cartes faites sur 2026-2027 seule, puis la fiche 2025-2026 d\'un autre titre arrive : elles restent sous le bon titre', () => {
    expect(numeros([tableaux], [occ(3, 'c3')])).toEqual([[3, 'Tableaux fictifs']]);
    expect(numeros([tableaux, lois()], [occ(3, 'c3')])).toEqual([[3, 'Tableaux fictifs'], [202503, 'Lois fictives']]);
    expect(construireChapitres([tableaux, lois()], [], [occ(3, 'c3')]).map((c) => c.version)).toEqual(['2026-2027', '2025-2026']);
    // Même titre : un seul cours, comme avant.
    expect(numeros([suivi('c3', 'courante', 3, 'Loi fictive'), lois()], [occ(3, 'c3')])).toEqual([[3, 'Loi fictive']]);
  });
  it('titre corrigé, ou fiche de l\'autre année retirée : un chapitre à part qui a des cartes ne disparaît pas', () => {
    const o = [occ(3, 'p3'), occ(202603, 'c3')];
    expect(numeros([lois(), tableaux], o)).toEqual([[3, 'Lois fictives'], [202603, 'Tableaux fictifs']]);
    // Titres identiques : un seul cours, les cartes de 2026-2027 sont montrées avec celles de l'ancienne fiche (règle du 24/12/2026), sans changer de numéro.
    const reuni = construireCours([lois(), suivi('c3', 'courante', 3, 'Lois fictives')], [], o);
    expect(reuni.chapitres.map((c) => [c.numero, c.titre, c.document.fichier])).toEqual([[3, 'Lois fictives', 'c3']]);
    expect(reuni.liens).toEqual([{ m: 'biostat', n: 3, neufs: 202603, avant: 3, montre: 3 }]);
    expect(numeros([tableaux], o)).toEqual([[202603, 'Tableaux fictifs']]);
    expect(numeros([tableaux, { ...lois(), statut: 'a-confirmer' }], [occ(3, 'p3')])).toEqual([[202603, 'Tableaux fictifs']]); // le numéro 3 est pris
  });
  it('cartes venues des deux éditions du même cours : un titre corrigé ne les sépare pas', () => {
    expect(numeros([lois(), tableaux], [occ(3, 'p3', 'c3')])).toHaveLength(1);
    expect(numeros([lois(), tableaux], [occ(3, 'p3')], [choix('2026-2027', 3, [3])])).toHaveLength(1);
  });
  it('mes cartes de 2025-2026 gardent leur numéro simple dans tous les cas', () => {
    for (const autres of [[], [tableaux], [a3], [tableaux, a3], [suivi('q3', 'precedente', 3, 'Autre titre')], [suivi('c3', 'courante', 3, 'Loi fictive')]]) {
      for (const titre of ['Lois fictives', 'Titre corrigé']) expect(construireChapitres([suivi('p3', 'precedente', 3, titre), ...autres], [], [occ(3, 'p3')]).some((c) => c.numero === 3 && c.parties.length > 0), titre).toBe(true);
    }
  });
  it('deux chapitres réunis par un titre corrigé, version déjà choisie : les cartes de l\'autre dorment', () => {
    const l = [choix('2024-2025', 202403, [202403])]; // choisie en générant, quand elle était seule
    const dort = (f: FichierSuivi[], n: number) => endormi(construireChapitres(f, l, [occ(3, 'p3'), occ(202403, 'a3')]), l, 'biostat', n);
    const avant = [suivi('p3', 'precedente', 3, 'Autre titre'), a3];
    expect([dort(avant, 3), dort(avant, 202403)]).toEqual([false, false]);
    expect([dort([lois(), a3], 3), dort([lois(), a3], 202403)]).toEqual([true, false]);
    expect(endormi(construireChapitres([lois(), a3], []), [], 'biostat', 202403)).toBe(false); // rien choisi : rien ne dort
    expect(endormi(construireChapitres([lois(), a3], l), l, 'bca', 3)).toBe(false);
  });
  it('version à choisir : les deux numéros du cours, jusqu\'à mon choix', () => {
    const x = (l: ChoixVersion[]) => { const c = construireChapitres([lois(), a3, tableaux], l); return [3, 202403, 202603, 5].map((n) => aChoisir(c, 'biostat', n)); };
    expect(x([])).toEqual([true, true, false, false]);
    expect(x([choix('2025-2026', 3, [3, 202403])])).toEqual([false, false, false, false]);
  });
  it('mon choix retient tous les numéros du cours, et mes refus de 2026-2027', () => {
    const c3 = suivi('c3', 'courante', 3, 'Lois fictives');
    const c = construireChapitres([lois(), a3, c3])[0]!;
    expect(choixPour([], c, '2025-2026')).toEqual(choix('2025-2026', 3, [3, 202403], ['c3']));
    expect(choixPour([], c, '2026-2027')).toEqual(choix('2025-2026', 3, [3, 202403])); // l'ancienne fiche qu'elle actualise, sans aucun refus
    expect(construireChapitres([lois(), a3, c3], [choixPour([], c, '2026-2027')!])[0]!.choix!.principale).toBe('2026-2027');
    expect(choixPour([choix('2025-2026', 3, [3, 202405])], c, '2024-2025')).toEqual(choix('2024-2025', 202403, [3, 202403, 202405], ['c3']));
    expect(choixPour([], c, '2023-2024')).toBeNull();
  });
});

describe('choix enregistré', () => {
  it('relu sans jamais planter ; un nouveau choix remplace celui des mêmes chapitres seulement', () => {
    expect(lireChoix(undefined)).toEqual([]);
    expect(lireChoix({ x: 1 })).toEqual([]);
    const bon = choix('2024-2025', 202403, [3, 202403]);
    expect(lireChoix([bon, null, { ...bon, numero: 'x' }, { ...bon, membres: 'x' }, { ...bon, m: 'inconnue' }])).toEqual([bon]);
    const autre = choix('2024-2025', 202405, [5, 202405]);
    expect(avecChoix([bon, autre], choix('2025-2026', 3, [3, 202403]))).toEqual([autre, choix('2025-2026', 3, [3, 202403])]);
  });
  it('numéros : aller et retour, adresses acceptées', () => {
    expect([numeroVersion('2024-2025', 3), lireNumero(202403), lireNumero(3)]).toEqual([202403, { fiche: 3, annee: '2024-2025' }, { fiche: 3, annee: null }]);
    expect(nomChapitre(202403)).toBe('Chapitre 3 (2024-2025)');
    expect(nomChapitre(3)).toBe('Chapitre 3');
    const ancre = ancreCours({ vue: 'lecteur', matiere: 'biostat', chapitre: 202403, fichier: 'a3', page: 2 });
    expect(analyserAncre(ancre, [])).toEqual({ page: 'cours', cours: { vue: 'lecteur', matiere: 'biostat', chapitre: 202403, fichier: 'a3', page: 2 } });
    expect(analyserAncre(ancreSeance({ g: 'chapitre', m: 'biostat', c: 202403, p: 1 }), [])).toEqual({ page: 'flashcards', seance: { g: 'chapitre', m: 'biostat', c: 202403, p: 1 } });
    expect(analyserAncre('#/flashcards/biostat/202403', [])).toEqual({ page: 'flashcards', filtre: { matiere: 'biostat', chapitre: 202403 } });
    for (const n of ['1000', '202400', '0', '300003', '-3', '3.5']) expect(analyserAncre(`#/flashcards/biostat/${n}`, []), n).toEqual({ page: 'flashcards' });
  });
});

describe('dossier 2024-2025 : une seule exception', () => {
  const r = reglagesMatieresParDefaut();
  const S2 = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2024-2025 / Supmed / S2';
  const BIO = `${S2} / Biostatistiques`;
  const cls = (chemin: string, racine: string, o: { nom?: string; mime?: string; suivis?: string[] } = {}) => classer({ nom: o.nom ?? 'FC actu 3 - Titre fictif.pdf', chemin, mime: o.mime ?? 'application/pdf' }, racine, r, o.suivis);
  it('le dossier de biostatistique que je suis lui-même est lu, comme son sous-dossier « Cours »', () => {
    expect(cls('Cours', BIO)).toMatchObject({ aLire: true, matiere: 'biostat', annee: 'ancienne', genre: 'fiche' });
    expect(cls('', `${BIO} / Cours`)).toMatchObject({ aLire: true, annee: 'ancienne' });
    expect(cls('Cours', 'PREPA 2024-2025 / Biostatistiques')).toMatchObject({ aLire: true, annee: 'ancienne' }); // sans « S2 » dans le chemin
    expect([ancienneAcceptee(BIO, r), ancienneAcceptee(S2, r), ancienneAcceptee('PREPA 2025-2026 / Supmed / S2 / Biostatistiques', r)]).toEqual([true, false, false]);
  });
  it('déjà lu par un dossier plus large que je suis aussi : reconnu quand même', () => {
    const large = 'Drive PASS 2026/2027 / PREPA AVANT 2026-2027';
    const chemin = 'PREPA 2024-2025 / Supmed / S2 / Biostatistiques / Cours';
    expect(cls(chemin, large, { suivis: [large, BIO] })).toMatchObject({ aLire: true, annee: 'ancienne' });
    expect(cls(chemin, large, { suivis: [large] })).toMatchObject({ aLire: false, annee: null, raison: 'année 2024-2025 non utilisée' });
    expect(cls('PREPA 2024-2025 / Supmed / S2 / Biologie cellulaire approfondie / Cours', large, { suivis: [large, BIO] })).toMatchObject({ aLire: false, raison: 'année 2024-2025 non utilisée' });
  });
  it('tout le reste reste ignoré : autres matières, autres années, S2 entier, CAPEC, Galien', () => {
    for (const m of ['Biologie cellulaire approfondie', 'Biophysique appliquée', 'Biomarqueurs & Génétique', 'Biologie de la reproduction', 'Anatomie par module / Thorax']) expect(cls('Cours', `${S2} / ${m}`), m).toMatchObject({ aLire: false, annee: null, matiere: null, cleDossier: null, raison: 'année 2024-2025 non utilisée' });
    for (const a of ['2023-2024', '2022-2023', '2021-2022', '2020-2021']) expect(cls('Cours', BIO.replace('2024-2025', a)), a).toMatchObject({ aLire: false, raison: `année ${a} non utilisée` });
    expect(cls('Biostatistiques / Cours', S2)).toMatchObject({ aLire: false, raison: 'année 2024-2025 non utilisée' });
    for (const x of [BIO.replace('Supmed', 'Cappec 24-25'), BIO.replace('Supmed', 'Galien'), BIO.replace('S2', 'S1')]) expect(cls('Cours', x).aLire, x).toBe(false);
  });
  it('seulement les fiches de cours : ni vidéos, ni annales, ni QCM, ni sous-dossiers, ni fiches sans « FC actu »', () => {
    expect(cls('ACC', BIO, { nom: 'ACC sujet 2.pdf' })).toMatchObject({ aLire: false });
    expect(cls('Cours', BIO, { nom: 'cours.mp4', mime: 'video/mp4' })).toMatchObject({ aLire: false, genre: 'autre', raison: expect.stringMatching(/2024-2025/) });
    expect(cls('Cours / FC Anticipées', BIO).aLire).toBe(false);
    expect(cls('Cours', BIO, { nom: 'FC 3 Titre.pdf' })).toMatchObject({ aLire: false, raison: expect.stringMatching(/FC actu/) });
  });
  it('réglages : dit ce que devient chaque dossier 2024-2025 que je suis', () => {
    const f = [suivi('a1', 'ancienne', 1, 'Un'), suivi('a2', 'ancienne', 2, 'Deux'), { ...suivi('a3', 'ancienne', 3, 'Trois'), statut: 'a-confirmer' as const }, { ...suivi('x', 'ancienne', 4, 'Quatre'), annee: null, racine: 'A', statut: 'autre' as const }, suivi('p1', 'precedente', 1, 'Un')];
    expect(etatAncienne([{ id: 'A', nom: BIO }], f, r)).toEqual(['Biostatistique 2024-2025 : 2 fiches rangées, 1 fichier à confirmer, 1 fichier laissé de côté (seules les fiches « FC actu » du dossier « Cours » servent).']);
    expect(etatAncienne([{ id: 'A', nom: BIO }], [], r)).toEqual(['Biostatistique 2024-2025 : aucune fiche rangée pour l\'instant.']);
    expect(etatAncienne([{ id: 'B', nom: S2 }], f, r)).toEqual([`« ${S2} » est ignoré : pour 2024-2025, seul le dossier de biostatistique est lu. Suis ce dossier-là, pas un dossier plus large.`]);
    expect(etatAncienne([{ id: 'C', nom: 'PREPA 2025-2026 / Supmed / S2' }, { id: 'D', nom: null }], f, r)).toEqual([]);
  });
  it('dossier de biostatistique ignoré par moi : celui de 2024-2025 aussi', () => {
    expect(classer({ nom: 'FC actu 3.pdf', chemin: 'Cours', mime: 'application/pdf' }, BIO, { ...r, associations: { 'supmed:biostatistiques': null } }).aLire).toBe(false);
  });
  it('édition attendue : 2024-2025 sur la première page range la fiche ; une autre année demande ma confirmation', () => {
    const lire = (edition: string) => identifier(indicesDuNom('FC actu 3.pdf'), lireCouverture(couverture({ numero: 3, titre: 'Lois fictives', edition }).lignes), 'ancienne');
    expect(lire('2024-2025')).toMatchObject({ doutes: [], identification: { edition: '2024-2025' } });
    expect(lire('2025-2026').doutes).toHaveLength(1);
  });
  it('même PDF absent en 2025-2026 et présent en 2024-2025 : jamais pris pour la fiche déplacée', () => {
    const l: FichierListe = { id: 'neuf', nom: 'FC actu 3.pdf', chemin: 'Cours', racine: 'A', mime: 'application/pdf', modifie: 'd', taille: 1, md5: 'md5-p3', canCopy: true };
    const stocke = [suivi('p3', 'precedente', 3, 'Lois fictives')];
    expect(comparerListes(stocke, [l], undefined, [], () => true)).toMatchObject({ rattaches: [], nouveaux: [{ id: 'neuf' }], disparus: ['p3'] });
    expect(comparerListes(stocke, [l])).toMatchObject({ rattaches: [{ ancien: 'p3' }], nouveaux: [], disparus: [] }); // comme avant
    expect(comparerListes([suivi('p3', 'ancienne', 3, 'x')], [l], undefined, [], () => true).rattaches).toHaveLength(1);
  });
});

describe('les autres matières : rien ne change', () => {
  const autres = MATIERES.map((m) => m.id).filter((m) => m !== 'biostat');
  it.each(autres)('%s : titres qui se correspondent, regroupées par numéro comme avant ; un choix de biostatistique n\'y change rien', (matiere) => {
    const f = [suivi('p3', 'precedente', 3, 'Lois fictives', { matiere }), suivi('c3', 'courante', 3, 'Les lois fictives', { matiere }), suivi('c4', 'courante', 4, 'Notions', { matiere })];
    const l = construireChapitres(f);
    expect(l.map((c) => [c.cle, c.titre, c.document.fichier, c.editions])).toEqual([[`${matiere}:3`, 'Les lois fictives', 'c3', ['2026-2027', '2025-2026']], [`${matiere}:4`, 'Notions', 'c4', ['2026-2027']]]);
    const champs = ['aVerifier', 'cle', 'document', 'editions', 'incomplete', 'matiere', 'numero', 'parties', 'remplaces', 'titre'];
    expect(l.map((c) => Object.keys(c).sort())).toEqual([[...champs, 'choix', 'version'].sort(), champs]); // deux années : l'ancienne reste accessible dans les réglages (24/12/2026)
    expect(l[0]!.choix).toMatchObject({ principale: '2026-2027', remplace: '2025-2026', choisie: null });
    const mien = [choix('2024-2025', 202403, [3, 202403])];
    expect(construireChapitres(f, mien)).toEqual(l);
    expect(toutesLesFiches(f, mien)).toEqual(l);
    expect([3, 4, 202403].map((n) => enSommeil(mien, matiere, n))).toEqual([false, false, false]);
    expect(ouvrirChapitre(l[1]!)).toMatchObject({ vue: 'lecteur', chapitre: 4 });
  });
  it('ordre des chapitres : par numéro de fiche, l\'année ancienne juste après la même fiche', () => {
    const l = construireChapitres([suivi('a3', 'ancienne', 3, 'Tableaux'), suivi('p10', 'precedente', 10, 'Dix'), suivi('p4', 'precedente', 4, 'Quatre'), suivi('p3', 'precedente', 3, 'Lois')]);
    expect(l.map((c) => c.numero)).toEqual([3, 202403, 4, 10]);
    expect(chapitresDe(l, 'biostat').map((c) => c.numero)).toEqual([3, 202403, 4, 10]);
  });
});

// Retouche du 24/12/2026 : « Fiche principale ». Tant que rien n'est coché, je lis les deux années ; ensuite, l'autre n'est plus nulle part dans l'onglet Cours.
describe('fiche principale', () => {
  const p1 = suivi('p1', 'precedente', 3, 'Lois fictives', { partie: 'Partie 1' }), p2 = suivi('p2', 'precedente', 3, 'Lois fictives', { partie: 'Partie 2', nb: 5 });
  const a3 = suivi('a3', 'ancienne', 3, 'Loi fictive', { nb: 7 }), c1 = suivi('c1', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', nb: 4 });
  const fiches = [p1, p2, a3]; // rien de coché n'a de sens que sans fiche 2026-2027 (règle du 24/12/2026)
  const vue = (l: FichierSuivi[], version: string, x: ChoixVersion[] = []) => regarder(l, x, [], [], construireChapitres(l, x)[0]!, version);

  it('rien coché : chaque année se regarde, exactement comme si je l\'avais choisie, mais elle n\'est pas choisie', () => {
    for (const version of ['2025-2026', '2024-2025']) {
      const c = construireChapitres(fiches)[0]!;
      const { choix: vu, ...reste } = vue(fiches, version);
      const { choix: _, ...choisie } = construireChapitres(fiches, [choixPour([], c, version)!])[0]!;
      expect(reste, version).toEqual(choisie);
      expect(vu, version).toEqual(c.choix); // toujours « rien de coché »
      expect(reste.version).toBe(version);
    }
    expect(vue(fiches, '2025-2026').parties.map((p) => p.fichier)).toEqual(['p1', 'p2']);
    // Avec une fiche 2026-2027 : elle est la fiche principale, aucune autre année ne se regarde dans l'onglet Cours.
    for (const v of ['2026-2027', '2025-2026', '2024-2025']) expect(vue([...fiches, c1], v).parties.map((p) => p.fichier)).toEqual(['c1', 'p2']);
    expect(vue(fiches, '2024-2025')).toMatchObject({ numero: 202403, document: { fichier: 'a3' } });
  });
  it('une fiche cochée : plus jamais une autre année ; année inconnue ou autre matière : le chapitre tel quel', () => {
    const l = [choix('2025-2026', 3, [3, 202403])];
    const c = construireChapitres(fiches, l)[0]!;
    for (const v of ['2026-2027', '2024-2025']) expect(vue(fiches, v, l)).toEqual(c);
    expect([anneeRegardee(c, 202403), anneeRegardee(c, 3, '2024-2025')]).toEqual(['2025-2026', '2025-2026']);
    expect(vue(fiches, '2023-2024')).toEqual(construireChapitres(fiches)[0]);
    const autre = construireChapitres([suivi('x', 'courante', 3, 'Membranes fictives', { matiere: 'bca' })])[0]!;
    expect(regarder([], [], [], [], autre, '2024-2025')).toBe(autre);
  });
  it('fiche principale disparue du site : les autres années se regardent à nouveau, sans rien choisir', () => {
    const l = [choix('2024-2025', 202403, [3, 202403])], reste = [p1, p2];
    expect(vue(reste, '2025-2026', l)).toMatchObject({ version: '2025-2026', choix: { choisie: '2024-2025', absente: '2024-2025' } });
    expect(ancreCours(premierePage(vue(reste, '2025-2026', l)))).toBe('#/cours/biostat/3/2025-2026/lire/p2');
  });
  it('fiche principale disparue : aucun appel à Gemini avant ma réponse ; le numéro de mes cartes est connu ; 2026-2027, si elle est là, prend sa place', () => {
    const l = [choix('2025-2026', 3, [3, 202403])];
    const c = construireChapitres([a3], l);
    expect(c[0]!.choix).toMatchObject({ absente: '2025-2026', numeroChoisi: 3, principale: null });
    expect(aChoisir(c, 'biostat', 202403)).toBe(true);
    const avecNeuve = construireChapitres([c1, a3], l);
    expect(avecNeuve[0]).toMatchObject({ numero: 3, choix: { absente: null, principale: '2026-2027', choisie: '2025-2026' } });
    expect([3, 202403].map((n) => aChoisir(avecNeuve, 'biostat', n))).toEqual([false, false]);
    expect([3, 202403].map((n) => endormi(avecNeuve, l, 'biostat', n))).toEqual([false, true]); // mes cartes restent éveillées, celles que j'avais mises en sommeil y restent
    expect(construireChapitres([p1, p2], [choix('2024-2025', 202403, [3, 202403])])[0]!.choix).toMatchObject({ absente: '2024-2025', numeroChoisi: 202403 });
    expect(construireChapitres(fiches)[0]!.choix!.numeroChoisi).toBeNull();
  });
  it('l\'année d\'une adresse : celle écrite, sinon celle du numéro, sinon celle par défaut', () => {
    const c = construireChapitres(fiches)[0]!;
    expect([anneeRegardee(c, 3), anneeRegardee(c, 202403), anneeRegardee(c, 3, '2025-2026'), anneeRegardee(c, 202403, '2023-2024')]).toEqual(['2025-2026', '2024-2025', '2025-2026', '2024-2025']);
  });
  it('adresses : l\'année regardée y est tant que rien n\'est coché, jusque dans la lecture ; les anciennes adresses restent bonnes', () => {
    const v = vue(fiches, '2025-2026');
    for (const r of [ouvrirChapitre(v), premierePage(v), pageDePartie(v, 2)]) {
      expect(r).toMatchObject({ chapitre: 3, version: '2025-2026' });
      expect(analyserAncre(ancreCours(r), [])).toEqual({ page: 'cours', cours: r });
    }
    expect(ancreCours(premierePage(v))).toBe('#/cours/biostat/3/2025-2026/lire/p2');
    const c = construireChapitres(fiches, [choix('2025-2026', 3, [3, 202403])])[0]!;
    expect([ancreCours(ouvrirChapitre(c)), ancreCours(premierePage(c))]).toEqual(['#/cours/biostat/3', '#/cours/biostat/3/lire/p2']);
    expect(analyserAncre('#/cours/biostat/3/2025', [])).toEqual({ page: 'cours', cours: { vue: 'chapitre', matiere: 'biostat', chapitre: 3, fichier: null, page: 1 } });
  });
  it('l\'année est toujours écrite, même 2026-2027 ; sans rien à choisir, comme avant', () => {
    expect(['2025-2026', '2024-2025'].map((v) => libelleEdition(vue(fiches, v)))).toEqual(['édition 2025-2026', 'édition 2024-2025']);
    expect(libelleEdition(construireChapitres([...fiches, c1], [choix('2026-2027', 3, [3, 202403])])[0]!)).toBe('édition 2026-2027');
    expect(libelleEdition(construireChapitres([c1])[0]!)).toBeNull();
  });
  it('« Annuler » : exactement l\'état d\'avant, y compris un ancien choix ; refusé si j\'ai choisi autre chose entre-temps', () => {
    const autre = choix('2024-2025', 202405, [5, 202405]), vieux = choix('2025-2026', 3, [3, 202403], ['c1']), neuf = choix('2024-2025', 202403, [3, 202403]);
    expect(annulerChoix(avecChoix([autre], neuf), neuf, [])).toEqual([autre]);
    expect(annulerChoix(avecChoix([vieux, autre], neuf), neuf, [vieux])).toEqual([autre, vieux]);
    expect(annulerChoix([autre, vieux], neuf, [])).toBeNull();
  });
  it('mes choix déjà faits comptent comme fiches principales, sans être réécrits', () => {
    const deja = [{ m: 'biostat', version: '2024-2025', numero: 202403, membres: [3, 202403], refus: [] }];
    expect(lireChoix(deja)).toEqual(deja);
    expect(construireChapitres(fiches, lireChoix(deja))[0]).toMatchObject({ version: '2024-2025', choix: { choisie: '2024-2025', principale: '2024-2025' } });
    expect(construireChapitres([...fiches, c1], lireChoix(deja))[0]).toMatchObject({ numero: 202403, version: '2026-2027', choix: { choisie: '2024-2025', principale: '2026-2027' } });
  });
});
