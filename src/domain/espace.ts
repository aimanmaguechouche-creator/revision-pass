// Tout ce qui sépare la version stable de la version de test (section 2.3 bis, point 9) : base du navigateur, clés du
// stockage local, verrou « un seul onglet », noms, dossiers et étiquettes des fichiers de sauvegarde sur le Drive.
export type Edition = 'stable' | 'test';
export interface Espace {
  edition: Edition;
  prefixe: string; // préfixe de toute clé du stockage local
  nomBase: string; // base IndexedDB
  nomVerrou: string;
  dossier: string; // dossier des sauvegardes sur le Drive
  nomFichier: (f: 'contenu' | 'traits' | 'progression') => string;
  nomCopie: (f: 'contenu' | 'traits' | 'progression') => string;
}
export function espaceDe(edition: Edition): Espace {
  const test = edition === 'test';
  const sauf = (t: string): string => `Révision PASS${test ? ' (TEST)' : ''} — ${t}`;
  return {
    edition,
    prefixe: test ? 'preview.' : '',
    nomBase: test ? 'revision-pass-preview' : 'revision-pass',
    nomVerrou: `revision-pass-ecriture-${edition}`,
    dossier: sauf('Sauvegardes'),
    nomFichier: (f) => `Révision PASS — ${f} (${edition}).json.gz`,
    nomCopie: (f) => `Révision PASS — ${f} (${edition}) [copie].json.gz`,
  };
}
