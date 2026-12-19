// Rubriques et réglages (section 13). Le contenu des rubriques arrive au fil des étapes : ici, seulement
// ce que l'étape 1 fait exister (version, journal d'erreurs).
export const RUBRIQUES = [
  { id: 'fonctions', titre: 'Fonctions par onglet', intro: 'Un interrupteur par petite fonction, rangé dans l\'onglet où elle apparaît.' },
  { id: 'planning', titre: 'Planning et horaires', intro: 'Horaires, jours de révision et temps disponible.' },
  { id: 'matieres', titre: 'Matières', intro: 'Les matières et leurs couleurs.' },
  { id: 'cours', titre: 'Mes cours et le Drive', intro: 'Le dossier du Drive et le suivi des fiches.' },
  { id: 'flashcards', titre: 'Flashcards', intro: 'Niveaux de détail et rythme des révisions.' },
  { id: 'qcm', titre: 'QCM et examens', intro: 'Barème, pénalités et examens blancs.' },
  { id: 'apparence', titre: 'Apparence et animations', intro: 'Affichage et animations.' },
  { id: 'audio', titre: 'Audio et voix', intro: 'Podcasts et voix.' },
  { id: 'tutorat', titre: 'Tutorat', intro: 'Séances et colles du tutorat.' },
  { id: 'compte', titre: 'Compte et Gemini', intro: 'Connexion Google, clé Gemini et quotas.' },
  { id: 'sauvegardes', titre: 'Sauvegardes et données', intro: 'Sauvegarde sur le Drive et export des données.' },
  { id: 'diagnostic', titre: 'Diagnostic et aide', intro: 'Version installée, journal d\'erreurs et aide.' },
] as const;

export type IdRubrique = (typeof RUBRIQUES)[number]['id'];
export const IDS_RUBRIQUES: readonly string[] = RUBRIQUES.map((r) => r.id);

// Un réglage affiche un nom court, une ligne d'explication, sa valeur, « Gemini » s'il consomme du quota.
export interface Reglage {
  id: string;
  rubrique: IdRubrique;
  nom: string;
  explication: string;
  gemini?: boolean;
  mots?: string[]; // mots que la recherche doit aussi reconnaître
  testSeulement?: boolean; // n'existe que dans la version de test
}

export const REGLAGES: Reglage[] = [
  {
    id: 'google-client',
    rubrique: 'compte',
    nom: 'Identifiant client Google',
    explication: 'L\'identifiant public créé dans Google Cloud (il se termine par « .apps.googleusercontent.com »). Ce n\'est pas un secret.',
    mots: ['oauth', 'google cloud', 'client'],
  },
  {
    id: 'google-compte',
    rubrique: 'compte',
    nom: 'Connexion Google (Drive, Agenda)',
    explication: 'Le compte lié, la connexion et le changement de compte. Le site refuse tout autre compte que le compte lié.',
    mots: ['drive', 'agenda', 'compte', 'connecter', 'connexion', 'se connecter'],
  },
  {
    id: 'google-methode',
    rubrique: 'compte',
    nom: 'Méthode de connexion',
    explication: 'Fenêtre de connexion (par défaut) ou, en secours si elle échoue dans l\'app installée, page Google puis retour sur le site.',
    mots: ['redirection', 'fenêtre', 'popup'],
  },
  {
    id: 'dossiers-suivis',
    rubrique: 'cours',
    nom: 'Dossiers suivis du Drive',
    explication: 'Colle le lien d\'un dossier du Drive à suivre. Tout le reste du Drive est ignoré, et le site ne modifie jamais tes fichiers.',
    mots: ['drive', 'dossier', 'lien', 'suivre'],
  },
  {
    id: 'liste-fichiers',
    rubrique: 'cours',
    nom: 'Fichiers des dossiers suivis',
    explication: 'Les fichiers trouvés dans tes dossiers suivis, sous-dossiers compris (le semestre 1 est ignoré).',
    mots: ['fichiers', 'drive', 'pdf'],
  },
  {
    id: 'sauvegarde-etat',
    rubrique: 'sauvegardes',
    nom: 'Sauvegarde sur le Drive',
    explication: 'État de la sauvegarde automatique et envoi immédiat. Ce que tu fais est enregistré tout de suite sur cet appareil, puis envoyé sur ton Drive.',
    mots: ['drive', 'sauvegarder', 'nuage', 'envoi'],
  },
  {
    id: 'copie-nommee',
    rubrique: 'sauvegardes',
    nom: 'Copie nommée',
    explication: 'Crée à tout moment une copie complète de tes données sur le Drive (« Avant import du semestre »). Elle n\'est jamais supprimée automatiquement.',
    mots: ['copie', 'nommer', 'sauvegarde'],
  },
  {
    id: 'restaurer',
    rubrique: 'sauvegardes',
    nom: 'Restaurer une sauvegarde',
    explication: 'Liste les copies par date, avec ce qu\'elles contiennent avant de restaurer. Une copie de l\'état actuel est faite juste avant.',
    mots: ['copie', 'ancienne', 'revenir', 'restauration'],
  },
  {
    id: 'exporter',
    rubrique: 'sauvegardes',
    nom: 'Exporter mes données',
    explication: 'Télécharge un fichier avec toutes tes données, images ajoutées comprises.',
    mots: ['export', 'télécharger', 'fichier', 'json'],
  },
  {
    id: 'importer',
    rubrique: 'sauvegardes',
    nom: 'Importer mes données',
    explication: 'Remplace tes données par celles d\'un fichier exporté, avec les mêmes règles qu\'une restauration (copie de sécurité d\'abord).',
    mots: ['import', 'fichier', 'restaurer'],
  },
  {
    id: 'copie-stable',
    rubrique: 'diagnostic',
    nom: 'Copier mes vraies données',
    explication: 'Version de test : copie ta sauvegarde de la version stable (lecture seule, rien n\'est écrit dans la version stable) pour tester avec ton vrai contenu.',
    mots: ['test', 'copier', 'données', 'stable'],
    testSeulement: true,
  },
  {
    id: 'effacer-local',
    rubrique: 'diagnostic',
    nom: 'Effacer les données locales de cette version',
    explication: 'Version de test : efface la base et les clés de la version de test seulement, pour vérifier que tout revient depuis le Drive. La version stable n\'est pas touchée.',
    mots: ['effacer', 'test', 'vider', 'locales'],
    testSeulement: true,
  },
  {
    id: 'version',
    rubrique: 'diagnostic',
    nom: 'Version installée',
    explication: 'Numéro et date de la version de l\'app. Un bandeau te prévient quand une nouvelle version est publiée.',
    mots: ['mise à jour', 'nouvelle version', 'build'],
  },
  {
    id: 'journal',
    rubrique: 'diagnostic',
    nom: 'Journal d\'erreurs',
    explication: 'Les erreurs rencontrées par le site, avec leur date. Les clés, jetons et textes de cours y sont masqués.',
    mots: ['erreur', 'bug', 'log'],
  },
  {
    id: 'signaler',
    rubrique: 'diagnostic',
    nom: 'Signaler un problème',
    explication: 'Copie le journal pour que tu le donnes à Claude Code.',
    mots: ['copier', 'problème', 'bug'],
  },
];

export const sansAccents = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface ResultatRecherche {
  rubrique: IdRubrique;
  reglage: Reglage | null; // null : c'est la rubrique elle-même qui correspond
}

// Recherche (« podcast », « pénalité ») dans le nom et l'explication des réglages, et dans le titre des rubriques.
export function chercherReglages(requete: string, reglages: readonly Reglage[] = REGLAGES, test = false): ResultatRecherche[] {
  const mots = sansAccents(requete).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  const correspond = (texte: string) => mots.every((m) => sansAccents(texte).includes(m));
  const trouves: ResultatRecherche[] = [];
  for (const r of RUBRIQUES) if (correspond(`${r.titre} ${r.intro}`)) trouves.push({ rubrique: r.id, reglage: null });
  for (const g of reglages) {
    if (g.testSeulement && !test) continue;
    if (correspond(`${g.nom} ${g.explication} ${(g.mots ?? []).join(' ')}`)) trouves.push({ rubrique: g.rubrique, reglage: g });
  }
  return trouves;
}
