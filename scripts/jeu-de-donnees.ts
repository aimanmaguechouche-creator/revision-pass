// Jeu de données fictives au volume d'avril (section 12 bis, « Données d'une fin d'année ») : sans aucun contenu de cours.
// Créé à l'étape 3, à compléter à chaque étape qui ajoute un type de donnée. Sert à tester les migrations, la taille des
// fichiers de sauvegarde (progression ≤ 2 Mo compressée) et la fluidité.
// Usage : npm run jeu-de-donnees -- sortie.json   (aucun import : tourne tel quel avec Node et dans les tests)
export interface VolumeJeu { cartes: number; reponses: number; jours: number; pagesAnnotees: number; lignes: number; questions: number; tracesParPage: number; pointsParTrace: number; fichiers: number; pagesParFichier: number }
export const VOLUME_AVRIL: VolumeJeu = { cartes: 6000, reponses: 20_000, jours: 800, pagesAnnotees: 300, lignes: 400, questions: 3000, tracesParPage: 40, pointsParTrace: 30, fichiers: 400, pagesParFichier: 30 };

function graine(n: number): () => number {
  let s = n >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
// Dates en nombres (jours depuis 2026-01-01) et identifiants courts : le fichier « progression » reste petit.
export function creerJeu(v: VolumeJeu = VOLUME_AVRIL, n = 1): Record<string, Record<string, unknown>[]> {
  const alea = graine(n);
  // Identifiants de cartes et de séances comme dans l'app (crypto.randomUUID) : ils se compressent mal, la taille mesurée est donc honnête.
  const uuid = (): string => { const h = Array.from({ length: 4 }, () => Math.floor(alea() * 2 ** 32).toString(16).padStart(8, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`; };
  const cartes = Array.from({ length: v.cartes }, uuid);
  const carte = (i: number): string => cartes[i]!;
  const tables: Record<string, Record<string, unknown>[]> = {
    questions: [], flashcards: [], generations: [], lignes: [], jours: [], reponses: [], 'niveaux-cartes': [], seances: [], traits: [], 'fichiers-drive': [], reglages: [{ id: 'google', valeur: { clientId: '', methode: 'fenetre', dossiers: [] } }],
  };
  for (let i = 0; i < v.questions; i++) tables.questions!.push({ id: `q${i}`, m: i % 9, c: i % 120, t: `Question fictive ${i}`, i: [0, 1, 2, 3, 4].map((k) => ({ t: `Item fictif ${i}.${k}`, v: (i + k) % 2 === 0 })) });
  for (let i = 0; i < v.cartes; i++) tables.flashcards!.push({
    id: carte(i), matiere: 'bca', chapitre: 1 + (i % 120), partie: 1 + (i % 4), etape: null, paquet: 'cours', recto: `Recto fictif de la carte numéro ${i}, assez précis ?`, verso: `Verso fictif ${i}`, detail: 1 + (i % 3), etoiles: i % 4, notions: i % 4 ? [`${(i * 131).toString(16)}-60`] : [],
    source: { fichier: `d${i % 400}`, md5: (i * 7919).toString(16), page: 2 + (i % 20), edition: '2026-2027', extrait: `extrait fictif de la page pour la carte ${i}` }, etat: 'active', signe: null, raison: null, nouvelle: false, modele: 'modele-fictif', niveauModele: 1, creee: 1_790_000_000_000, modifiee: null,
  });
  // Génération de chaque chapitre (étape 9) : pages traitées, avec leur empreinte.
  for (let i = 0; i < 120; i++) tables.generations!.push({
    id: `bca:${1 + i}`, matiere: 'bca', chapitre: 1 + i, lectures: {}, manquantes: [], travail: null, bilans: [{ date: 1_790_000_000_000, pages: 20, cartes: 50, appels: { 1: 3, 2: 0, 3: 0 }, parties: [1] }],
    faites: Array.from({ length: 20 }, (_, p) => ({ partie: 1, fichier: `d${i}`, md5: (i * 7919).toString(16), page: p + 2, sig: Array.from({ length: 24 }, () => Math.floor(alea() * 2 ** 32).toString(36)).join(' ') })),
  });
  for (let i = 0; i < v.lignes; i++) {
    const pages = Array.from({ length: 1 + (i % 2) }, (_, k) => ({ fichier: `d${i + k}`, md5: (i * 7919).toString(16), ed: '2026-2027', de: 2, a: 11 }));
    tables.lignes!.push({ id: uuid(), m: 'bca', c: 1 + (i % 120), titre: `Chapitre fictif ${i % 120}`, j0: 20_822 + Math.floor(alea() * 100), pages, ed: '2026-2027', dif: 'moyen', long: 'moyenne', attente: false, cree: 1_798_000_000_000 + i });
  }
  for (let i = 0; i < v.jours; i++) {
    const ligne = tables.lignes![i % v.lignes]!.id as string, r = [0, 1, 3, 7, 14, 30][Math.floor(i / v.lignes) % 6]!;
    tables.jours!.push({ id: `${ligne}:${r}`, ligne, r, etat: 'fait', d: 20_822 + Math.floor(alea() * 100), s: [0, 33, 67, 100][i % 4], f: [i % 40, 40], ct: 'normal', prev: 60 });
  }
  for (let i = 0; i < v.reponses; i++) tables.reponses!.push({ id: `r${i}`, question: `q${i % v.questions}`, d: Math.floor(alea() * 300), x: (i * 7) % 32, n: Math.round(alea() * 4) / 4 });
  // Révision des flashcards (étape 10) : tout l'historique de chaque carte sur sa ligne, puis les séances (deux en cours, et de quoi annuler).
  for (let i = 0; i < v.cartes; i++) {
    let jour = 20_820 + Math.floor(alea() * 60);
    tables['niveaux-cartes']!.push({ id: carte(i), h: Array.from({ length: 6 + Math.floor(alea() * 13) }, () => { const p = 1 + Math.floor(alea() * 30); const e = [jour, 1 + Math.floor(alea() * 4), p]; jour += 1 + Math.floor(alea() * 12); return e; }) });
  }
  for (let i = 0; i < 1200; i++) tables.seances!.push({ id: uuid(), g: ['chapitre', 'matiere', 'eclair'][i % 3], m: 'bca', c: i % 3 ? null : 1 + (i % 120), p: null, jour: 20_820 + Math.floor(i / 9), debut: 1_798_000_000_000 + i * 9_000_000, dernier: 1_798_001_000_000 + i * 9_000_000, faits: 30, tour: 3, vus: 2, niv: [4, 6, 12, 8], ms: Math.floor(alea() * 1_500_000), fin: 1_798_001_000_000 + i * 9_000_000, file: i % 3 === 2 ? Array.from({ length: 5 }, (_, k) => carte((i + k) % v.cartes)) : [], revoir: [] });
  for (let i = 0; i < 2; i++) tables.seances!.push({ id: uuid(), g: 'chapitre', m: 'bca', c: 1 + i, p: null, jour: 20_940, debut: 1_799_000_000_000, dernier: 1_799_000_000_000, faits: 3, tour: 1, vus: 3, niv: [1, 1, 1, 0], ms: 90_000, fin: null, file: Array.from({ length: 170 }, (_, k) => carte((i * 170 + k) % v.cartes)), revoir: [] });
  for (let i = 0; i < v.pagesAnnotees; i++) {
    const traits = Array.from({ length: v.tracesParPage }, () => {
      let x = alea(), y = alea();
      return Array.from({ length: v.pointsParTrace }, () => [Math.round((x += (alea() - 0.5) * 0.02) * 1e4) / 1e4, Math.round((y += (alea() - 0.5) * 0.02) * 1e4) / 1e4]);
    });
    tables.traits!.push({ id: `t${i}`, ann: `a${i}`, p: i, traits });
  }
  // Fichiers du Drive suivi (étape 4) : chaque fiche garde le type, le numéro imprimé et l'empreinte de chaque page, et une version remplacée sur cinq.
  const MATIERES = ['biomarqueurs', 'biostat', 'biophysique', 'reproduction', 'bca', 'anat-abdomen', 'anat-tronc', 'anat-tete'];
  const pages = (k: number) => Array.from({ length: v.pagesParFichier }, (_, p) => ({ type: p % 5 === 4 ? 'image' : 'tapee', numero: p ? p : null, empreinte: p % 5 === 4 ? null : `${(k * 131 + p).toString(16)}:${400 + p}`, mots: p % 5 === 4 ? 0 : 300 }));
  for (let i = 0; i < v.fichiers; i++) {
    const numero = 1 + (i % 12);
    tables['fichiers-drive']!.push({
      id: `d${i}`, drive: `d${i}`, canCopy: true, nom: `FC${numero} - Chapitre fictif ${i} ${1 + (i % 3)}sur3.pdf`, chemin: `Matière fictive ${i % 8}/Cours`, racine: 'r0',
      md5: (i * 2654435761 >>> 0).toString(16), modifie: '2026-10-01T08:00:00.000Z', taille: 2_000_000, genre: 'fiche', matiere: MATIERES[i % 8], annee: null,
      statut: 'range', raison: null, identification: { numero, titre: `Chapitre fictif ${i}`, edition: '2026-2027', partie: { n: 1 + (i % 3), total: 3, fin: false }, plages: [] },
      confirme: false, lecture: 'texte', modele: null, pages: pages(i), couverture: true, disparu: null, archive: `a${i}`,
      anciennes: i % 5 ? [] : [{ md5: 'ancien', modifie: '2026-09-01T08:00:00.000Z', pages: pages(i + 100_000), archive: `b${i}`, remplaceeLe: 1_790_000_000_000 }],
      ajoute: 1_790_000_000_000,
    });
  }
  return tables;
}

if (process.argv[1]?.endsWith('jeu-de-donnees.ts') && process.argv[2]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(process.argv[2], JSON.stringify(creerJeu()));
  console.log(`Jeu de données écrit dans ${process.argv[2]}`);
}
