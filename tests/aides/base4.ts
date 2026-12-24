// Une base telle que l'étape 12 l'a laissée (version 4 : ni « placements », ni « agenda-lu »), remplie : cours, J, renfort, cartes et niveaux, séance d'un J
// en cours, réglages, corbeille. Contenu fictif.
import { NOMS_MAGASINS } from '../../src/domain/classement';
import { horairesParDefaut, type JourJ, type Ligne } from '../../src/domain/methodeJ';
import { jourDe } from '../../src/domain/revision';

type Enregistrement = Record<string, unknown> & { id: string };
const J = (iso: string): number => jourDe(iso)!;
export function donneesEtape12(): Record<string, Enregistrement[]> {
  const ligne = (id: string, iso: string): Ligne => ({ id, m: 'bca', c: 3, titre: `Cours fictif ${id}`, j0: J(iso), pages: [{ fichier: 'f1', md5: 'x', ed: '2025-2026', de: 1, a: 4 }], ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: false, cree: 1_800_000_000_000 });
  const jours: JourJ[] = [
    { id: 'l1:0', ligne: 'l1', r: 0, etat: 'fait', d: J('2027-01-04'), s: 67, f: [3, 4], ct: 'normal', prev: 90, ms: 4_000_000, t: 2 },
    { id: 'l1:1', ligne: 'l1', r: 1, etat: 'regroupe', avec: 3, d: J('2027-01-07') }, { id: 'l1:3', ligne: 'l1', r: 3, etat: 'fait', d: J('2027-01-07'), s: 33, f: [1, 4] }, { id: 'l1:R3', ligne: 'l1', r: 3, etat: 'prevu', d: J('2027-01-07') },
  ];
  const carte = (i: number): Enregistrement => ({ id: `c${i}`, matiere: 'bca', chapitre: 3, recto: `Question fictive ${i}`, verso: `Réponse ${i}`, etat: 'active', niveau: 1, source: { fichier: 'f1', md5: 'x', page: i } });
  return {
    lignes: [ligne('l1', '2027-01-04'), ligne('l2', '2027-01-07')] as unknown as Enregistrement[],
    jours: jours as unknown as Enregistrement[],
    flashcards: [1, 2, 3, 4].map(carte),
    'niveaux-cartes': [{ id: 'c1', h: [[J('2027-01-04'), 3, 7]] }, { id: 'c2', h: [[J('2027-01-04'), 1, 1], [J('2027-01-07'), 2, 2]] }],
    seances: [{ id: 's1', g: 'j', m: 'bca', c: null, p: null, l: 'l2', j: 'l2:0', ct: 'normal', prev: 90, jour: J('2027-01-07'), debut: 1, dernier: 2, file: ['c3', 'c4'], revoir: ['c2'], faits: 1, tour: 1, vus: 1, niv: [0, 1, 0, 0], ms: 60_000, fin: null, tous: ['c2', 'c3', 'c4'], rl: { d: null, ms: 1000, f: true } }],
    reglages: [
      { id: 'tableau', valeur: { limite: 150, pause: [{ debut: '2027-03-01', fin: '2027-03-07' }], horaires: [{ ...horairesParDefaut()[0]!, jours: Array.from({ length: 7 }, () => ({ debut: 840, fin: 1140 })) }], anatomie: 20 } },
      { id: 'vacances', valeur: [{ debut: '2026-12-17', fin: '2027-01-03' }] }, { id: 'fonctions', valeur: { jEclair: false } }, { id: 'lignes-supprimees', valeur: [] },
    ],
    corbeille: [{ id: 'lignes:l0', magasin: 'lignes', idOrigine: 'l0', enregistrement: ligne('l0', '2027-01-05') as unknown as Record<string, unknown>, jours: [], date: 1_900_000_000_000 }],
  };
}
export async function baseVersion4(idb: IDBFactory, nom: string, tables: Record<string, Enregistrement[]>, meta?: object): Promise<void> {
  await new Promise<void>((ok, ko) => {
    const r = idb.open(nom, 4);
    r.onupgradeneeded = () => { for (const n of NOMS_MAGASINS.filter((x) => !['placements', 'agenda-lu'].includes(x))) r.result.createObjectStore(n, { keyPath: 'id' }); };
    r.onerror = () => ko(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction([...Object.keys(tables), 'meta'], 'readwrite');
      for (const [n, l] of Object.entries(tables)) for (const x of l) t.objectStore(n).put(x);
      for (const [id, valeur] of Object.entries(meta ?? {})) t.objectStore('meta').put({ id, valeur });
      t.oncomplete = () => { r.result.close(); ok(); };
    };
  });
}
