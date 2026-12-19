// Jeu de données fictives au volume d'avril (section 12 bis, « Données d'une fin d'année ») : sans aucun contenu de cours.
// Créé à l'étape 3, à compléter à chaque étape qui ajoute un type de donnée. Sert à tester les migrations, la taille des
// fichiers de sauvegarde (progression ≤ 2 Mo compressée) et la fluidité.
// Usage : npm run jeu-de-donnees -- sortie.json   (aucun import : tourne tel quel avec Node et dans les tests)
export interface VolumeJeu { cartes: number; reponses: number; jours: number; pagesAnnotees: number; lignes: number; questions: number; tracesParPage: number; pointsParTrace: number }
export const VOLUME_AVRIL: VolumeJeu = { cartes: 6000, reponses: 20_000, jours: 800, pagesAnnotees: 300, lignes: 400, questions: 3000, tracesParPage: 40, pointsParTrace: 30 };

function graine(n: number): () => number {
  let s = n >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
// Dates en nombres (jours depuis 2026-01-01) et identifiants courts : le fichier « progression » reste petit.
export function creerJeu(v: VolumeJeu = VOLUME_AVRIL, n = 1): Record<string, Record<string, unknown>[]> {
  const alea = graine(n);
  const tables: Record<string, Record<string, unknown>[]> = {
    questions: [], flashcards: [], lignes: [], jours: [], reponses: [], 'niveaux-cartes': [], traits: [], reglages: [{ id: 'google', valeur: { clientId: '', methode: 'fenetre', dossiers: [] } }],
  };
  for (let i = 0; i < v.questions; i++) tables.questions!.push({ id: `q${i}`, m: i % 9, c: i % 120, t: `Question fictive ${i}`, i: [0, 1, 2, 3, 4].map((k) => ({ t: `Item fictif ${i}.${k}`, v: (i + k) % 2 === 0 })) });
  for (let i = 0; i < v.cartes; i++) tables.flashcards!.push({ id: `f${i}`, c: i % 120, r: `Recto fictif ${i}`, v: `Verso fictif ${i}`, n: 1 + (i % 3), s: 'a' });
  for (let i = 0; i < v.lignes; i++) tables.lignes!.push({ id: `l${i}`, c: i % 120, p: [1, 1 + (i % 7)], d: 1 + (i % 3), j0: Math.floor(alea() * 200) });
  for (let i = 0; i < v.jours; i++) tables.jours!.push({ id: `j${i}`, ligne: `l${i % v.lignes}`, r: i % 31, d: Math.floor(alea() * 300), s: i % 4 });
  for (let i = 0; i < v.reponses; i++) tables.reponses!.push({ id: `r${i}`, question: `q${i % v.questions}`, d: Math.floor(alea() * 300), x: (i * 7) % 32, n: Math.round(alea() * 4) / 4 });
  for (let i = 0; i < v.cartes; i++) tables['niveaux-cartes']!.push({ id: `n${i}`, carte: `f${i}`, n: i % 6, p: Math.floor(alea() * 300) });
  for (let i = 0; i < v.pagesAnnotees; i++) {
    const traits = Array.from({ length: v.tracesParPage }, () => {
      let x = alea(), y = alea();
      return Array.from({ length: v.pointsParTrace }, () => [Math.round((x += (alea() - 0.5) * 0.02) * 1e4) / 1e4, Math.round((y += (alea() - 0.5) * 0.02) * 1e4) / 1e4]);
    });
    tables.traits!.push({ id: `t${i}`, ann: `a${i}`, p: i, traits });
  }
  return tables;
}

if (process.argv[1]?.endsWith('jeu-de-donnees.ts') && process.argv[2]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(process.argv[2], JSON.stringify(creerJeu()));
  console.log(`Jeu de données écrit dans ${process.argv[2]}`);
}
