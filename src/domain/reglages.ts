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
    id: 'relecture-cartes',
    rubrique: 'fonctions',
    nom: 'Relecture automatique des cartes',
    explication: 'Après chaque génération, Gemini relit les cartes et corrige ou signale les douteuses avant que tu les voies. Double à peu près le nombre d\'appels.',
    gemini: true,
    mots: ['flashcards', 'relire', 'vérifier', 'douteuse'],
  },
  {
    id: 'detail-general',
    rubrique: 'flashcards',
    nom: 'Niveau de détail affiché',
    explication: 'Choisit les cartes affichées dans toutes les matières. Toutes les cartes sont créées de toute façon, et les notions à étoiles sont toujours affichées.',
    mots: ['curseur', 'cran', 'essentiel', 'intermédiaire', 'tout le cours'],
  },
  {
    id: 'detail-matieres',
    rubrique: 'flashcards',
    nom: 'Niveau de détail par matière',
    explication: 'Remplace le réglage général pour une matière. Le niveau choisi dans « Options », sur la page d\'un chapitre, l\'emporte sur les deux.',
    mots: ['curseur', 'cran', 'matière', 'anatomie'],
  },
  {
    id: 'intervalles',
    rubrique: 'flashcards',
    nom: 'Intervalles de révision',
    explication: 'Dans combien de jours une carte revient, selon ta réponse. Un changement vaut pour tes prochaines réponses : les cartes déjà révisées gardent leur date.',
    mots: ['répétition espacée', 'jours', 'maîtrise', 'multiplicateur', 'retour'],
  },
  {
    id: 'plafond-intervalle',
    rubrique: 'flashcards',
    nom: 'Plafond',
    explication: 'Aucune carte ne revient plus tard que ce nombre de jours.',
    mots: ['maximum', 'répétition espacée', 'intervalle'],
  },
  {
    id: 'cartes-avance',
    rubrique: 'fonctions',
    nom: 'Préparation à l\'avance',
    explication: 'Le soir, à partir de 18 h et app ouverte, Gemini prépare les flashcards de tes prochains cours, dans les matières que tu coches. Elles restent cachées jusqu\'à ce que tu ajoutes le cours, puis arrivent sans attendre. Rien n\'est coché au départ. Désactivée : celles déjà prêtes servent quand même.',
    gemini: true,
    mots: ['flashcards', 'avance', 'préparer', 'stable', 'demain', 'cours', 'matières', 'jours'],
  },
  {
    id: 'placer-questions',
    rubrique: 'fonctions',
    nom: 'Placer les questions dans le cours',
    explication: 'Gemini cherche la page de ta fiche qui correspond à chaque question de QCM. Une question peut alors tomber dans un J dès que ses pages sont vues, sans attendre la fin du chapitre. Éteint : aucune demande à Gemini, et les places déjà trouvées sont gardées mais ne servent plus.',
    gemini: true,
    mots: ['qcm', 'annales', 'page', 'fiche', 'placer', 'gemini'],
  },
  {
    id: 'matieres-stables',
    rubrique: 'flashcards',
    nom: 'Matières stables et jours d\'avance',
    explication: 'Coche une matière si ses cours suivent d\'habitude ta fiche. Les cartes des cours importés des prochains jours y sont préparées le soir, avec le quota qui reste une fois tes cours du jour servis (marge : Compte et Gemini, « Limites »). Un cours dont le chapitre n\'est pas sûr attend que tu le corriges avec « Changer ce cours ». L\'anatomie n\'est jamais préparée d\'avance.',
    gemini: true,
    mots: ['avance', 'préparer', 'stable', 'demain', 'jours', 'matières', 'marge', 'quota'],
  },
  {
    id: 'j-eclair',
    rubrique: 'fonctions',
    nom: 'J éclair',
    explication: 'Chaque jour, les cartes mal maîtrisées d\'une matière, 20 minutes au plus. Désactivé, ces cartes restent dans le paquet de leur matière.',
    mots: ['flashcards', 'éclair', 'mal maîtrisées', 'soir'],
  },
  {
    id: 'agenda-google',
    rubrique: 'planning',
    nom: 'Google Agenda',
    explication: 'Les événements des agendas cochés bloquent tes heures : aucun J dessus. Seulement ceux qui ont une heure et qui sont marqués « occupé ». Le site lit, il ne modifie jamais ton agenda.',
    mots: ['agenda', 'calendrier', 'événements', 'TD', 'colle', 'tutorat', 'occupé', 'actualiser', 'planning'],
  },
  {
    id: 'agenda-ignores',
    rubrique: 'planning',
    nom: 'Événements à ne pas compter',
    explication: 'Ceux de ton agenda Google que tu as mis de côté : les J peuvent être placés dessus.',
    mots: ['agenda', 'calendrier', 'ne pas compter', 'anciens J', 'planning'],
  },
  {
    id: 'vacances',
    rubrique: 'planning',
    nom: 'Vacances (périodes sans J)',
    explication: 'Aucune carte ne devient à revoir pendant ces jours, qui ne comptent pas dans les intervalles, et il n\'y a pas de J éclair. Les deux dates sont comprises. Une carte que tu révises quand même pendant les vacances suit la répétition normale.',
    mots: ['noël', 'pause', 'période', 'congés', 'dates'],
  },
  {
    id: 'horaires',
    rubrique: 'planning',
    nom: 'Heures de révision',
    explication: 'Tes plages de révision, pour chaque jour de la semaine : le site place tes J dedans, jamais ailleurs sans ton accord. Laisse un trou pour les repas. Chaque période vaut à partir de sa date, jusqu\'à la suivante. Les jours de J0 d\'anatomie (quand la fiche arrive) peuvent avoir d\'autres heures, avec le soir gardé pour lui.',
    mots: ['horaires', 'plages', 'début', 'fin', 'soir', 'semaine', 'week-end', 'temps', 'repas', 'anatomie'],
  },
  {
    id: 'jours-de-cours',
    rubrique: 'planning',
    nom: 'Jours où tu as cours',
    explication: 'Ces jours-là, jusqu\'à 15 h, le site garde 2 h 30 pour les J0 des cours que tu n\'as pas encore ajoutés. Jamais pendant la pause, les vacances ou un jour férié.',
    mots: ['cours', 'lundi', 'réserve', 'place', 'J0', 'planning'],
  },
  {
    id: 'matieres-ue',
    rubrique: 'planning',
    nom: 'Matières de l\'emploi du temps',
    explication: 'La matière de chaque UE écrite dans les PDF de la fac. Le site reconnaît les plus courantes ; si un nom change, corrige ici : tous ses cours suivent, déjà importés ou à venir.',
    mots: ['UE', 'emploi du temps', 'import', 'PDF', 'fac', 'matière', 'couleur', 'cours'],
  },
  {
    id: 'limite-rattrapage',
    rubrique: 'planning',
    nom: 'Rattrapage par jour',
    explication: 'Le temps de J en retard et de renforts proposé chaque jour, au maximum. Le reste n\'a pas de place ce jour-là et revient le lendemain. Ne s\'applique pas pendant la pause pédagogique.',
    mots: ['retard', 'limite', 'renfort', 'trois heures', 'planning'],
  },
  {
    id: 'equilibre-fins',
    rubrique: 'planning',
    nom: 'Équilibrer les fins de journée',
    explication: 'En semaine, si aujourd\'hui finit bien plus tôt que demain, un J de demain est avancé d\'un jour ; s\'il finit bien plus tard, un J est repoussé à demain. Jamais un J0, un J1, un J en retard ou un J commencé. Les dates des J ne changent pas. Coupé au départ.',
    mots: ['fin de journée', 'soir', 'avancé', 'repoussé', 'demain', 'régulière', 'planning'],
  },
  {
    id: 'anatomie-jour',
    rubrique: 'planning',
    nom: 'Anatomie chaque jour',
    explication: 'Une séance au chronomètre avec les cartes à revoir des 3 anatomies, une fois par jour, sauf les jours d\'un J0 d\'anatomie. 0 pour la désactiver.',
    mots: ['15 min', 'chronomètre', 'minutes', 'cartes à revoir', 'planning'],
  },
  {
    id: 'pause-pedagogique',
    rubrique: 'planning',
    nom: 'Pause pédagogique',
    explication: 'Pendant ces jours, le rattrapage n\'est plus limité : seules tes plages comptent. Les J continuent, ce ne sont pas des vacances.',
    mots: ['rattrapage', 'semaine', 'mars', 'période', 'dates'],
  },
  {
    id: 'durees-j',
    rubrique: 'planning',
    nom: 'Durées des J',
    explication: 'La durée de départ de chaque J, en minutes, pour un CM de 2 h. Dès que tu as fait 3 J du même rang dans le site, c\'est ton temps réel qui est affiché. Un J déjà commencé ne change pas.',
    mots: ['temps', 'minutes', 'planning', 'méthode des j', 'durée'],
  },
  {
    id: 'seuils-contenu',
    rubrique: 'planning',
    nom: 'J court, normal ou complet',
    explication: 'Le contenu d\'un J dépend du dernier score du cours. J0 et J1 sont toujours normaux.',
    mots: ['score', 'seuil', 'contenu', 'complet', 'court'],
  },
  {
    id: 'renforts',
    rubrique: 'planning',
    nom: 'Renforts',
    explication: 'Après un J qui en regroupe un raté : le score choisit un renfort long (comme un J complet), moyen ou court (ces deux-là s\'arrêtent au chronomètre).',
    mots: ['score', 'seuil', 'chronomètre', 'raté', 'rattrapage'],
  },
  {
    id: 'corbeille-tutorat',
    rubrique: 'sauvegardes',
    nom: 'Colles et séances supprimées',
    explication: 'Une colle ou une séance du tutorat supprimée reste ici 30 jours. Restaurée, elle revient à son heure, aussi dans Google Agenda.',
    mots: ['restaurer', 'supprimer', 'tutorat', 'colle', 'séance', 'corbeille'],
  },
  {
    id: 'corbeille-tableau',
    rubrique: 'sauvegardes',
    nom: 'Cours supprimés du tableau',
    explication: 'Un cours supprimé reste ici 30 jours, avec tous ses J. Restauré, il reprend exactement où il en était et ses cartes se réveillent.',
    mots: ['restaurer', 'supprimer', 'ligne', 'planning', 'corbeille'],
  },
  {
    id: 'corbeille',
    rubrique: 'sauvegardes',
    nom: 'Corbeille',
    explication: 'Les cartes supprimées depuis moins de 30 jours. « Restaurer » les remet dans leur chapitre.',
    mots: ['supprimé', 'récupérer', 'restaurer', 'carte'],
  },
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
    id: 'actualiser',
    rubrique: 'cours',
    nom: 'Vérifier le Drive',
    explication: 'Compare tes dossiers suivis avec ce que le site connaît : les nouvelles fiches et les nouvelles versions sont repérées et rangées. Faite aussi chaque soir à 18 h (ou à la première ouverture qui suit).',
    mots: ['actualiser', 'nouveautés', 'vérification', 'soir', 'mise à jour'],
  },
  {
    id: 'association-matieres',
    rubrique: 'cours',
    nom: 'Dossiers de matières',
    explication: 'Associe chaque dossier de matière trouvé (SupMédical et CAPEC séparément) à l\'une de tes 8 matières, ou ignore-le. Plusieurs dossiers peuvent aller vers la même matière.',
    mots: ['matière', 'dossier', 'association', 'supmed', 'cappec', 'capec', 'ignorer'],
  },
  {
    id: 'import-precedente',
    rubrique: 'cours',
    nom: 'Importer de l\'année précédente',
    explication: 'Par matière : cours, QCM sup, annales de l\'année précédente, remplacés au fur et à mesure par les actualisations. En anatomie, jamais les cours de l\'année précédente.',
    mots: ['année précédente', '2025-2026', 'import', 'cours', 'annales', 'qcm sup'],
  },
  {
    id: 'fiches-principales',
    rubrique: 'cours',
    nom: 'Fiches principales',
    explication: 'Quand un cours existe pour plusieurs années : la fiche 2026-2027 dès qu\'elle est là ; sinon, en biostatistique, celle que tu as cochée sur la page du chapitre. Tout suit cette fiche ; c\'est ici, et seulement ici, que tu en changes.',
    mots: ['fiche principale', 'biostatistique', 'version', 'année', '2024-2025', '2025-2026', 'changer'],
  },
  {
    id: 'fiches-rangees',
    rubrique: 'cours',
    nom: 'Fiches rangées',
    explication: 'Chaque chapitre est un seul document, avec ses parties et leurs pages. « Lu par le texte » ou « par Gemini ».',
    mots: ['fiches', 'chapitres', 'parties', 'cours', 'édition'],
  },
  {
    id: 'bilan-cours',
    rubrique: 'cours',
    nom: 'Fiches par matière',
    explication: 'Pour chaque matière : combien de fiches sont rangées, et pourquoi les autres PDF d\'un dossier « Cours » ne le sont pas. Rien ne se change ici ; c\'est l\'état de la dernière vérification du Drive.',
    mots: ['fiches', 'matière', 'manque', 'refusé', 'pas rangé', 'raison', 'page vide', 'actualiser'],
  },
  {
    id: 'fichiers-a-confirmer',
    rubrique: 'cours',
    nom: 'Fichiers en attente',
    explication: 'Fiches à confirmer (nom et première page en désaccord, fiche mal nommée, fond de schéma douteux), fichiers signalés et fichiers en attente de Gemini. Rien n\'est rangé de travers.',
    mots: ['confirmer', 'signalés', 'doute', 'attente', 'gemini', 'illisible'],
  },
  {
    id: 'fichiers-disparus',
    rubrique: 'cours',
    nom: 'Fichiers disparus du Drive suivi',
    explication: 'Fichiers supprimés ou déplacés par leur propriétaire. Rien n\'est supprimé dans le site : la copie d\'archive sert à leur place.',
    mots: ['disparu', 'supprimé', 'archive'],
  },
  {
    id: 'place-archive',
    rubrique: 'cours',
    nom: 'Archive des cours',
    explication: 'Une copie de chaque fiche importée est rangée sur ton Drive, dans le dossier des sauvegardes. Place occupée par cette archive.',
    mots: ['archive', 'place', 'drive', 'copie'],
  },
  {
    id: 'cle-gemini',
    rubrique: 'compte',
    nom: 'Clé Gemini',
    explication: 'Ta clé Google AI Studio. Elle reste dans ce navigateur seulement (jamais dans une sauvegarde) : après un effacement, il faut la ressaisir.',
    mots: ['gemini', 'clé', 'api', 'ai studio'],
  },
  {
    id: 'modeles-gemini',
    rubrique: 'compte',
    nom: 'Modèles Gemini',
    explication: 'Classement de qualité des modèles de texte (le meilleur d\'abord : une tâche descend au suivant quand le quota du jour est épuisé), modèles voix et conversation, vérificateur et dictée.',
    mots: ['modèle', 'classement', 'helium', 'hydrogen', 'flash', 'voix', 'conversation', 'vérificateur', 'dictée'],
  },
  {
    id: 'niveaux-taches',
    rubrique: 'compte',
    nom: 'Niveau de départ des tâches',
    explication: 'Le niveau du classement où chaque type de tâche commence : principal, intermédiaire ou rapide.',
    mots: ['niveau', 'tâche', 'principal', 'intermédiaire', 'rapide'],
  },
  {
    id: 'limites-gemini',
    rubrique: 'compte',
    nom: 'Limites et compteur d\'usage',
    explication: 'Limites de chaque modèle (recopiées depuis la page « Rate limit » d\'AI Studio), appels du jour, ce qu\'il reste, seuil réservé et prochaine remise à zéro du quota.',
    mots: ['quota', 'limite', 'compteur', 'usage', 'rate limit', 'seuil', 'budget', 'marge'],
  },
  {
    id: 'cle-secours',
    rubrique: 'compte',
    nom: 'Clé de secours (facultative)',
    explication: 'Une seconde clé, d\'un autre projet Google avec facturation, utilisée seulement quand le quota gratuit du modèle principal est épuisé, dans la limite d\'un plafond mensuel. Vide par défaut.',
    mots: ['secours', 'facturation', 'plafond', 'payant', 'tarif'],
  },
  {
    id: 'diagnostic-lecture',
    rubrique: 'diagnostic',
    nom: 'Page Diagnostic : lire un fichier',
    explication: 'Choisis un fichier de ton Drive suivi : le site le lit (texte ou Gemini) et affiche ce qu\'il a compris, pour que tu vérifies. Sert aussi à tester les consignes données à Gemini.',
    gemini: true,
    mots: ['diagnostic', 'lire', 'tester', 'gemini', 'consignes', 'fichier'],
  },
  {
    id: 'tester-archive',
    rubrique: 'diagnostic',
    nom: 'Tester la copie d\'archive',
    explication: 'Version de test : vérifie que Google accepte la copie d\'un fichier suivi avec les autorisations actuelles (copie, vérification, puis suppression de la copie).',
    mots: ['archive', 'copie', 'test', 'autorisation'],
    testSeulement: true,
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
    id: 'simuler-date',
    rubrique: 'diagnostic',
    nom: 'Simuler une date',
    explication: 'Version de test : montre les cartes à revoir, le J éclair et les J d\'un autre jour. N\'enregistre rien et ne change pas la date de l\'app.',
    mots: ['test', 'date', 'demain', 'révision'],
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
