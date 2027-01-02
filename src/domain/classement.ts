// Classement de CHAQUE donnée enregistrée dans le navigateur (section 2.3 bis, point 1).
// Une seule liste par donnée : « sauvegardé » (dans l'un des trois fichiers Drive), « recréable » (cache), « jamais »
// (secrets et informations propres à l'appareil). Ajouter un magasin IndexedDB ou une clé du stockage local sans
// l'écrire ici fait échouer la vérification des types (build) et le test « classement » (tests/classement.test.ts).
export type FichierSauvegarde = 'contenu' | 'traits' | 'progression';
export type Classe = 'sauvegarde' | 'recreable' | 'jamais';
export interface DefinitionMagasin {
  classe: Classe;
  fichier?: FichierSauvegarde; // obligatoire pour « sauvegarde » (vérifié par le test)
  comptage?: boolean; // compte dans le garde-fou des 20 % (lignes du tableau, flashcards, réponses, traits)
}

const S = (fichier: FichierSauvegarde, comptage = false): DefinitionMagasin => ({ classe: 'sauvegarde', fichier, ...(comptage ? { comptage } : {}) });
const R: DefinitionMagasin = { classe: 'recreable' };
const J: DefinitionMagasin = { classe: 'jamais' };

// Tous les enregistrements ont un champ `id` (clé du magasin).
export const MAGASINS = {
  // fichier « contenu »
  questions: S('contenu'),
  flashcards: S('contenu', true),
  generations: S('contenu'), // génération des flashcards par chapitre (étape 9) : pages déjà traitées, pages lues par Gemini, travail en cours, appels
  'images-ajoutees': S('contenu'),
  'fichiers-drive': S('contenu'), // état de traitement de chaque fichier du Drive suivi (identification, pages, archive, disparition) // images que j'ai ajoutées : seule la référence va dans « contenu », les octets dans leur propre fichier
  // fichier « traits »
  traits: S('traits', true),
  // fichier « progression »
  lignes: S('progression', true),
  jours: S('progression'),
  reponses: S('progression', true),
  'niveaux-cartes': S('progression'), // une ligne par carte révisée (son `id`), avec tout son historique : src/domain/revision.ts
  seances: S('progression'), // séances de flashcards : en cours (place exacte), terminées (temps, notes), et de quoi annuler la dernière réponse (étape 10)
  reglages: S('progression'),
  corbeille: S('progression', true),
  inconnus: S('progression'), // données d'un magasin que cette version du code ne connaît pas : conservées telles quelles
  // « recréable » : retéléchargé ou redécoupé quand il manque
  'cache-images': R,
  'cache-pdf': R,
  'index-drive': R,
  placements: R, // plan du jour et ce qui a été envoyé à Google Agenda (étape 13) : toujours recalculable, jamais sauvegardé ; domain/placement.ts, services/envoiAgenda.ts
  'agenda-lu': R, // événements lus dans Google Agenda (étape 13, livraison 2) : ni sauvegardés, ni dans le journal
  // « jamais » : informations de synchronisation propres à l'appareil
  meta: J, // dernière révision lue, restauration en cours, contexte, dernière version vue…
  'avant-migration': J,
  secrets: J, // clé Gemini et clé de secours : restent dans ce navigateur seulement, jamais dans une sauvegarde (section 2.3) // copie gardée dans le navigateur quand Drive n'est pas joignable (section 2.3 bis, point 4)
} as const satisfies Record<string, DefinitionMagasin>;
export type NomMagasin = keyof typeof MAGASINS;
export const NOMS_MAGASINS = Object.keys(MAGASINS) as NomMagasin[];
export const definition = (nom: string): DefinitionMagasin | undefined => (MAGASINS as Record<string, DefinitionMagasin>)[nom];
export const magasinsSauvegardes = (fichier?: FichierSauvegarde): NomMagasin[] =>
  NOMS_MAGASINS.filter((n) => MAGASINS[n].classe === 'sauvegarde' && (!fichier || (MAGASINS[n] as DefinitionMagasin).fichier === fichier));
export const magasinsRecreables = (): NomMagasin[] => NOMS_MAGASINS.filter((n) => MAGASINS[n].classe === 'recreable');
export const magasinsComptes = (): NomMagasin[] => NOMS_MAGASINS.filter((n) => (MAGASINS[n] as DefinitionMagasin).comptage);

// Clés du stockage local du navigateur (localStorage). La clé Gemini n'y est jamais écrite ; le jeton Google l'est, sa seule heure de vie (clé « jamais » ci-dessous).
export const CLES_LOCALES: Record<string, DefinitionMagasin & { pourquoi: string }> = {
  'pass.google': { classe: 'jamais', pourquoi: 'copie locale rapide des réglages Google ; la partie à sauvegarder (identifiant client, méthode, dossiers suivis) est recopiée dans le magasin « reglages » ; le compte lié est propre à l\'appareil' },
  'pass.google.state': { classe: 'jamais', pourquoi: 'paramètre state de la connexion par redirection' },
  'pass.google.retour': { classe: 'jamais', pourquoi: 'mode de retour de la connexion par redirection' },
  'pass.page': { classe: 'jamais', pourquoi: 'dernière page ouverte, pour rouvrir l\'app là où elle était (réouverture, retour de la connexion Google) ; propre à l\'appareil' },
  'pass.google.jeton': { classe: 'jamais', pourquoi: 'jeton d\'accès Google (environ 1 h) gardé entre deux ouvertures pour ne pas rouvrir la fenêtre de connexion à chaque fois ; secret, jamais dans une sauvegarde, effacé dès qu\'il expire' },
  'pass.agenda.vue': { classe: 'jamais', pourquoi: 'la présentation choisie dans l\'onglet Agenda (Liste ou Grille) ; propre à l\'appareil, jamais dans une sauvegarde' },
  'pass.depart': { classe: 'jamais', pourquoi: 'l\'heure à laquelle j\'ai vu le site pour la dernière fois, pour rouvrir sur l\'accueil après 10 minutes ; propre à l\'appareil' },
  'pass.pause': { classe: 'jamais', pourquoi: 'les heures du travail sans arrêt et de la pause en cours ; propres à l\'appareil' },
  'pass.brouillons': { classe: 'jamais', pourquoi: 'texte tapé dans une carte et pas encore enregistré ; propre à l\'appareil, effacé dès « Enregistrer » ou « Annuler »' },
  'pass.journal': { classe: 'jamais', pourquoi: 'journal d\'erreurs de l\'appareil (diagnostic)' },
};
