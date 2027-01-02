# Cahier des charges : site de révision PASS (S2, filière médecine)

Version 10, mise à jour le 18 décembre 2026.
Concours (BCC-2 et BCC-3) : du lundi 3 au mercredi 5 mai 2027.

---

## 0. Consignes pour Claude Code

- **Ordre des priorités**, pour chaque décision : 1) **la fiabilité** : mes données ne se perdent jamais et ce qui marche ne se casse pas ; 2) un site utilisable vite ; 3) l'économie de mon quota. Les règles d'économie de ce cahier ne s'appliquent **jamais** au détriment de la fiabilité : en cas de doute, lire la section en entier, relancer tous les tests, faire relire ou me poser la question. Mieux vaut une étape fiable livrée un jour plus tard qu'une étape rapide qui casse quelque chose.
- Travailler **étape par étape**, dans l'**ordre de réalisation** de la section 14 (les numéros d'étape restent de simples identifiants : l'étape 9 se fait avant l'étape 6). À la fin de chaque étape : résumer ce qui a été fait, avec les commandes de vérification lancées et leur résultat (une ligne chacune), donner le **nom de la branche de travail et le lien de la demande de fusion** (j'en ai besoin pour une éventuelle session de corrections, section 14), donner une **liste de vérifications concrètes** à faire sur iPad (« ouvre tel onglet, clique sur…, tu dois voir… »), puis **s'arrêter et attendre ma validation**. Ne jamais enchaîner deux étapes sans mon accord. Au début de chaque étape, vérifier que l'étape précédente dans l'ordre de réalisation est bien fusionnée dans `main` (par l'état de sa demande de fusion ou par le commit « Étape N » sur `main`, jamais par l'historique de la branche, qu'une fusion « Squash and merge » ne rattache pas à `main`) ; sinon, s'arrêter et me le dire.
- **Autonomie pendant une étape** : une fois l'étape lancée, la mener **seul jusqu'au bout**, aussi longtemps qu'il le faut (une demi-heure, deux ou trois heures). Je ne suis pas devant l'écran : je reviens vérifier à la fin. Donc :
  - **par défaut, Claude Code vérifie tout lui-même** : tests automatiques, navigateur au format iPad, lecture des PDF de test, contrôle des calculs, relecture de son propre code, débogage. Il ne fait pas appel à moi pour ce qu'il peut contrôler seul ;
  - il me sollicite **seulement pour ce qu'il ne peut pas faire lui-même** : ce qui ne se voit que sur mon iPad (connexion Google dans l'app installée, Apple Pencil, fluidité réelle, mémoire de Safari), ce qui demande mes comptes (Google, GitHub) ou mes fichiers, et mes choix personnels. Dans ces cas-là, il me demande sans hésiter ;
  - **ne jamais me demander de vérifier un morceau en cours d'étape**. Je ne vérifie qu'**une fois**, à la fin de l'étape, et la liste de vérifications ne contient **que** ce qu'il n'a pas pu vérifier lui-même (pas de vérification en double de ce que ses tests ont déjà prouvé) ;
  - ne pas me demander d'autorisation pour ce que ce document prévoit déjà : coder, tester, corriger, faire les commits, publier la version de test ;
  - une question ou un point bloquant (alerte de complexité, [À PRÉCISER], choix non prévu) ne fait pas arrêter l'étape : mettre ce point de côté, **continuer tout le reste**, et regrouper toutes les questions dans le compte rendu de fin d'étape. Une fois que j'ai répondu, finir ce point dans la même étape ;
  - **ne jamais avancer à l'aveugle** : ne coder que ce qui est clair. Tout ce qui dépend d'une question sans réponse attend ma réponse : pas de code « au cas où », pas de supposition, pas d'essais successifs de plusieurs pistes pour deviner ce que je veux. Mieux vaut une étape livrée à 80 % avec une question claire que des heures et des jetons perdus dans une mauvaise direction ;
  - s'arrêter plus tôt seulement si plus rien d'utile ne peut avancer sans ma réponse, ou avant une action irréversible ou payante ;
- Si une vérification échoue, corriger dans la même étape, puis me redemander de vérifier.
- **Bugs trouvés en cours de route** (même non prévus par ce document, même dans une étape déjà validée) : les **corriger directement**, avec d'abord un test qui reproduit le bug (section 12 bis), sans me demander, puis les lister dans le compte rendu de fin d'étape (ce qui n'allait pas, ce qui a été corrigé). Me demander seulement si la correction change un comportement décrit dans ce document, ou si elle touche à des données déjà enregistrées : dans ce cas, copie de sécurité d'abord (section 2.3 bis). Un oubli ou une contradiction **dans ce cahier** se signale avec une proposition, sans trancher seul.
- **Ce que je dois faire moi-même** (je n'ai pas d'ordinateur et je ne suis pas développeur) : me le demander **au début de l'étape**, en une seule liste, si le code en a besoin pour avancer (sinon, avec les vérifications de fin d'étape), et me guider pas à pas, depuis l'iPad, avec les liens et le texte exact des boutons. Une partie est faite une fois avant l'étape 1 (section 14, « Lancer une étape ») : vérifier ce qui existe déjà avant de me le redemander. Manipulations prévues :
  - créer le projet Google Cloud, activer les API Drive et Agenda, configurer l'écran de consentement en mode « Test », m'ajouter comme utilisateur de test et créer l'identifiant client OAuth ;
  - créer la clé Gemini sur Google AI Studio, la saisir dans les réglages du site et y recopier les limites quotidiennes qu'AI Studio affiche pour mes modèles (section 2.4) ;
  - activer GitHub Pages ;
  - créer le dépôt privé de test et y déposer mes PDF d'exemple (section 2.2 bis), puis donner à l'application GitHub de Claude l'accès aux deux dépôts ;
  - ajouter le site à l'écran d'accueil de l'iPad.
- **Mon niveau** : je n'ai **jamais codé**, ni un site ni autre chose. Je suis débrouillard, j'apprends vite et j'ai de bonnes bases en matériel informatique (PC, Windows, Mac) : si on m'explique bien, je peux faire beaucoup. Donc :
  - **guidé pas à pas, je peux faire beaucoup de choses**, même techniques : réglages GitHub ou Google Cloud, copier-coller une valeur à un endroit précis, vérifier un paramètre, refaire une manipulation, tester sur l'iPad. Ne pas hésiter à me confier ce genre de tâches quand c'est utile ;
  - en revanche, **ne jamais me demander de trouver ou corriger moi-même une erreur dans le code** (« regarde la ligne 42 et corrige… »). Le code et le débogage, c'est le travail de Claude Code. S'il faut vraiment que je modifie un fichier, me donner le contenu exact à coller et l'endroit exact, comme pour n'importe quelle autre manipulation ;
  - quand quelque chose ne marche pas sur l'iPad, me demander seulement ce que **je peux observer** : ce que je vois à l'écran, une capture d'écran, le message affiché, ou le journal d'erreurs copié avec le bouton « Signaler un problème » (section 12 bis). Prévoir ce bouton dès les premières étapes pour que je puisse l'utiliser ;
  - toutes les consignes en français simple, une action par ligne, avec le texte exact des boutons et l'endroit où cliquer (« en haut à droite », « dans l'onglet Réglages ») ;
  - expliquer en une phrase chaque mot technique la première fois qu'il apparaît (dépôt, commit, branche, jeton…) ;
  - si une manipulation de ma part rate, me dire précisément quoi refaire, sans supposer que je connais la raison.
- **Accès à mes données** : Claude Code n'a pas accès à mon Drive ni à mon agenda. C'est **le site**, ouvert dans Safari, qui me demande l'autorisation via la connexion Google au premier lancement. Avant cette étape, m'expliquer en une phrase ce que chaque autorisation permet.
- Rien à demander pour l'**heure** (le site lit l'horloge de l'iPad) ni pour le **réseau** (le site fonctionne en ligne et passe en mode hors ligne si le Wi-Fi coupe, section 2.6).
- Chaque étape validée arrive sur `main` (section 2.1) en **un seul commit** (fusion « Squash and merge », ou commits regroupés avant un envoi direct), avec un message clair, pour pouvoir revenir en arrière simplement. Les commits intermédiaires restent sur la branche de travail de Claude Code.
- Les points marqués **[À PRÉCISER]** ne s'inventent jamais : ce sont des questions, traitées comme indiqué dans « Autonomie pendant une étape ».
- Ce fichier est la référence. Si un choix technique contredit ce document, ne pas coder ce point : le signaler dans le compte rendu de fin d'étape et continuer le reste.
- **Alerte de complexité et de quota** : si un détail ou un cas particulier risque de dépasser la session, de consommer une grosse part de mon quota ou de bloquer la validation de l'étape (format de PDF atypique, cas limite d'algorithme, réglage fin), **ne jamais s'acharner ni simplifier en silence**. M'alerter en précisant : (1) ce qui bloque ou ce que ça coûte ; (2) une alternative plus simple ou un report, qui permet de livrer l'essentiel de l'étape sans rien retirer à la fiabilité ; (3) attendre ma décision avant de changer le comportement prévu.
  - Cette alerte concerne ce qui **change ce que décrit ce document** ou ce qui coûte cher. Les petits choix d'implémentation sans effet visible pour moi restent libres : ne pas m'interrompre pour eux.
  - En fin d'étape, dire honnêtement ce qui est **fait, partiel ou pas fait**. Ne jamais présenter comme terminée une fonction simplifiée ou incomplète.
- **Tout se teste sur iPad, sans ordinateur** (je n'ai que l'iPad et l'iPhone). Je dois pouvoir **tester une étape avant de la valider** sans casser la version qui marche. Solution retenue (gratuite) : une **version de test** publiée sous `/preview/` sur GitHub Pages, et la **version stable** à la racine, strictement isolées l'une de l'autre (section 2.1 pour la publication ; section 2.3 bis, point 9, pour les données et l'agenda).
- À l'étape 1, installer dans le dépôt (dossier `.claude/skills/`) trois skills **officielles d'Anthropic**, depuis le dépôt `anthropics/skills` uniquement :
  - `webapp-testing` : tests du site dans un vrai navigateur (Playwright), avec captures d'écran au format de mon iPad en paysage (section 1). Utiliser le moteur **WebKit** de Playwright (celui de Safari) plutôt que Chromium, avec l'émulation iPad. Même ainsi, il ne reproduit pas tout (fenêtres de connexion Google, mémoire, Apple Pencil, app installée) : ces points se vérifient **uniquement sur mon iPad**. Si le navigateur de test ne peut pas s'installer dans la session (accès réseau limité), le signaler une fois et continuer avec les tests automatiques : les tests WebKit tournent de toute façon dans GitHub Actions avant chaque publication (section 2.1) ;
  - `frontend-design` : qualité de l'interface ;
  - `pdf` : analyse des PDF d'exemple pendant le développement (structure, couche de texte, images, polices), pour régler les lecteurs de cours, d'annales et d'emploi du temps.
  Les utiliser quand elles servent. N'installer aucune autre skill ni aucun plugin sans mon accord.
  **Accès réseau limité** : l'environnement de Claude Code peut bloquer certains téléchargements (dépôt des skills, navigateur de Playwright). Faire **un seul essai**. En cas d'échec, ne pas réessayer ni chercher à contourner le blocage : continuer sans (vérification des types, construction et tests automatiques), le signaler dans le compte rendu, et ajouter à ma liste de fin d'étape les contrôles visuels à faire moi-même dans Safari sur l'iPad. Pour le navigateur WebKit, qui en vaut la peine (c'est le moteur de Safari : moins d'allers-retours de corrections sur l'iPad), proposer en plus une mise à jour de l'environnement cloud, sous forme de carte que j'accepte d'un toucher : le domaine de téléchargement à autoriser, et un script de configuration qui l'installe une fois pour toutes (l'environnement le garde en cache).
- **`CLAUDE.md`** : à l'étape 1, créer ce fichier à la racine du dépôt, à partir du modèle de l'**annexe B** (règles permanentes résumées, commandes exactes de vérification avec des sorties courtes par défaut, compte rendu de fin d'étape, état d'avancement). Il tient sur une page au plus ; ce document reste la seule référence détaillée.
- **Règle de lecture** : ne **jamais lire ce cahier en entier**. Le script `scripts/cahier.mjs` (annexe A) le lit à ta place et n'affiche que ce qu'il faut. À l'étape 1, le créer en premier. Ensuite, au début de chaque étape :
  1. lire `CLAUDE.md` ;
  2. lancer `node scripts/cahier.mjs etape <n>` : il affiche d'abord la ligne de l'étape (son contenu et son critère de validation), puis exactement ses sections (tableau « Sections à lire par étape », section 14), chacune précédée de sa **portée** pour cette étape, en ne gardant que les parties nommées quand le tableau en précise. La portée fait foi : ce qu'une section décrit au-delà arrive à une autre étape ;
  3. si une section lue renvoie à une autre (« voir section X ») utile à la tâche : `node scripts/cahier.mjs section "X"`.
  **S'il manque un détail** : `node scripts/cahier.mjs cherche <mot>`, puis la section trouvée. Relire le cahier en entier seulement en cas de doute sur une règle de confidentialité ou de sécurité. Ne jamais deviner un détail pour éviter une lecture.
- **Pas de copie du cahier** : ne pas le recopier ni le découper en d'autres fichiers, pour qu'il n'existe qu'une seule version. Si je modifie le cahier en cours de route, je le dirai : relire alors les sections modifiées.
- **Garde-fous automatiques** (annexe C, à installer à l'étape 1) : `.claude/settings.json` interdit de lire `node_modules/`, `dist/` et les PDF, installe les dépendances sans bruit au démarrage de la session, et bloque tout commit qui contiendrait un PDF, un fichier de test privé ou une clé Google ; un relecteur indépendant (`.claude/agents/relecteur.md`) et un lecteur économe pour les lectures volumineuses (`.claude/agents/lecteur.md`) ; des règles ciblées (`.claude/rules/`) pour les modules sensibles, dès qu'ils existent. Ces garde-fous s'appliquent tout seuls, même si une consigne est oubliée. Aucun autre réglage de ce genre sans mon accord.
- **Coder par petits morceaux** : à l'intérieur d'une étape, découper le travail en sous-tâches courtes (un écran, un module, un lecteur de PDF, un algorithme). Chacune est écrite, construite et testée **par Claude Code lui-même** avant de passer à la suivante, avec un commit intermédiaire sur sa branche de travail si c'est utile. Ce découpage sert à travailler proprement, pas à me faire valider chaque morceau. Ne jamais écrire toute l'étape d'un seul coup. Ne lire et ne modifier que les fichiers de code utiles à la sous-tâche en cours. Si la fin de la session ou la limite d'usage de mon abonnement approche, s'arrêter à la fin d'une sous-tâche terminée, noter dans `CLAUDE.md` où reprendre, et me dire que l'étape n'est pas finie. Ne jamais me pousser à acheter des crédits.
- **Emplacement** : ce cahier est rangé dans le dépôt sous `docs/cahier-des-charges.md`, et les captures de la maquette dans `docs/maquette/`. Je les y dépose avant l'étape 1, depuis l'interface web de GitHub (section 14, « Lancer une étape »).
- **Maquette de référence** : 14 écrans (Accueil, Cours, QCM, Flashcards, Planning, Saisie des J, Agenda, Carnet, Moyennes, Réglages avec les fonctions par onglet, Fiche de J, Cours du jour avec « Changer ce cours », Fonds de schéma, Correction du schéma d'un examen d'anatomie). Je fournirai des captures d'écran : s'en servir comme modèle visuel. En cas de différence, ce document fait foi. Les contenus affichés (chapitres, notes, dates, années d'annales, horaires, tâches des J) sont inventés et parfois incohérents avec ce cahier (par exemple des J le dimanche après-midi, des annales d'avant 2021, une fiche d'anatomie de l'année précédente, un Carnet sans ses deux parties) : n'en tirer **aucune règle** ; seuls la mise en page et le style comptent. Les écrans absents de la maquette (outil de dessin pendant l'examen, examen blanc en cours, Diagnostic, assistant de premier lancement) suivent le même style.
- **Économie d'usage** (j'utilise Claude Code avec un abonnement Pro, aux limites d'usage serrées : étapes courtes, ne pas réécrire ce qui marche déjà, ne relire que les fichiers utiles) :
  - une session par étape ; à la fin de chaque étape, avant la demande de fusion, résumer l'état du projet dans `CLAUDE.md` (5 à 10 lignes) pour que la session suivante reparte sans tout relire, avec les fichiers clés de l'étape pour une éventuelle session de corrections, et me rappeler d'ouvrir une **nouvelle session** pour l'étape suivante (repartir d'une conversation vide coûte beaucoup moins cher que de continuer une longue) ;
  - **un script plutôt qu'une lecture** : pour tout travail mécanique (analyser un PDF, compter, comparer des données, lire un journal), écrire et lancer un petit script qui n'affiche que le résultat, au lieu de faire entrer le fichier dans la conversation. Un PDF ne s'ouvre jamais avec l'outil de lecture (les garde-fous le bloquent) : `npm run pdf` en extrait le texte d'une page, ou l'image d'une seule page quand il faut voir la mise en page ;
  - **étape trop grosse pour une session** : la découper dès le début en sous-étapes (« 6a », « 6b »), chacune terminée par un commit et un point de reprise dans `CLAUDE.md`, plutôt que de laisser la conversation s'allonger jusqu'à être résumée automatiquement (le résumé perd des détails et coûte cher) ;
  - **pas de sorties géantes** : lors de l'analyse ou du débogage d'un PDF, d'un JSON ou d'une page, ne jamais afficher la sortie complète. N'inspecter que 1 ou 2 pages ciblées, tronquer les sorties, afficher des compteurs plutôt que des listes entières ;
  - **ne jamais lire** `node_modules/`, `dist/` ni les fichiers générés automatiquement (sauf un fichier de types `.d.ts` précis si c'est indispensable). Lancer la vérification des types, les tests et la construction en mode concis (par exemple un affichage des tests réduit à un point par test), pour n'afficher que les erreurs ;
  - **captures d'écran (Playwright)** : une seule passe de captures par écran nouveau ou modifié, plus une capture de contrôle après une correction. Corriger seulement ce qui gêne vraiment (texte coupé, chevauchement, défilement cassé, écart net avec la maquette), sans boucle de retouches au pixel près. Ne pas recapturer les écrans des étapes précédentes qui n'ont pas changé ;
  - **retouches ciblées** : modifier seulement les lignes concernées, ne jamais réécrire un fichier entier pour changer quelques lignes. Pour trouver un passage, chercher le mot-clé, puis lire seulement la plage utile : jamais un fichier de plus de 200 lignes en entier sans raison ;
  - **même erreur deux fois** : si une correction n'a pas réglé une erreur et qu'une deuxième non plus, arrêter les essais. Relire le message d'erreur en entier, changer d'approche, ou le noter comme blocage dans le compte rendu. Jamais de troisième essai à l'identique ;
  - **pas de sur-ingénierie** : coder ce que décrit ce document, sans plus. Pas de système générique « pour plus tard », pas d'options non demandées, pas de couche d'abstraction sans besoin réel. Pas de nouvelle bibliothèque si quelques lignes de code suffisent, et ne jamais en essayer plusieurs à la suite pour comparer ;
  - **tests ciblés pendant le travail** : pendant une sous-tâche, lancer seulement les tests qui la concernent ; la suite complète en fin d'étape (section 12 bis), puis de nouveau après chaque correction qui suit, relecture comprise. Le compte rendu ne cite que des résultats obtenus après la dernière modification ;
  - **Gemini pendant le développement** : la session Claude Code n'a pas ma clé et n'appelle jamais Gemini. Les tests automatiques utilisent des **réponses simulées** de Gemini, avec du contenu inventé (rien de tiré de mes cours dans le dépôt public, section 2.2 bis). Le vrai comportement de Gemini se vérifie à la fin de l'étape, par moi, sur la page Diagnostic : me dire exactement quoi y tester ;
  - **publication** : après un envoi, vérifier une seule fois que la publication GitHub a réussi, sans la surveiller en boucle. Si elle échoue, lire seulement la partie du journal qui contient l'erreur. S'il ne peut pas voir ce résultat depuis la session, me dire où le regarder (la coche verte ou la croix rouge de la demande de fusion) ;
  - **PDF de test** : ne copier dans le dossier de test que les fichiers utiles à la sous-tâche. Pour un PDF de 50 pages, analyser la première page, une page type et une page difficile, pas toutes ;
  - **lecteurs de PDF** : régler chaque lecteur sur **un ou deux fichiers représentatifs par format**, puis contrôler les autres. Si un fichier a une bizarrerie de mise en page qui demanderait une règle spéciale lourde, ne pas empiler les exceptions : le signaler dans le compte rendu de fin d'étape, comme cas particulier à traiter plus tard ou à passer en lecture par Gemini ;
  - **modèle et effort** : je les choisis au démarrage de chaque session, d'après le tableau « Réglages de session » (section 14). Ne jamais changer de modèle en cours de session : le cache est perdu et le tour suivant coûte beaucoup plus cher. Si le réglage d'une étape semble mal choisi, le dire dans le compte rendu pour la suite. **Jamais Fable ni le mode rapide (`/fast`)** : sur mon abonnement Pro, ils ne sont pas inclus et se paient en crédits. Si un modèle ou une option demande des crédits, ne pas l'utiliser et me le dire. Jamais l'effort « max » : sur des tâches ordinaires, il réfléchit longtemps pour rien ;
  - **sous-agents, dans deux cas seulement** : un sous-agent repart de zéro, donc il ne vaut le coup que s'il évite plus qu'il ne coûte. (1) Les **lectures volumineuses** (documentation en ligne, pages d'un PDF de test, recherche dans beaucoup de fichiers, sortie complète des tests) : le lecteur de l'annexe C, sur Haiku, bien moins cher, rapporte l'essentiel en quelques lignes, et la conversation principale reste légère. Pour ce qui touche à mes données, à la connexion Google ou à l'agenda, un résumé ne suffit pas : avant de coder, la session principale relit elle-même les lignes exactes que le lecteur cite. (2) La relecture de fin d'étape, ci-dessous. Jamais de sous-agent pour écrire le code : la qualité et la cohérence passent avant ;
  - **relecture indépendante à chaque étape** : à la fin de chaque étape, une fois tous les tests au vert, lancer le relecteur (annexe C) avant le compte rendu, corriger les écarts qu'il signale, puis relancer toute la suite de tests. Il ne rapporte que ce qui change le comportement ou met des données en danger, jamais le style. Ce regard neuf coûte peu et rattrape ce que l'auteur du code ne voit plus ;
- **Documentation à jour** : avant de coder une partie qui utilise une API ou une bibliothèque (Gemini, Google Drive, Google Agenda, Google Identity Services, pdf.js), consulter sa **documentation officielle en ligne**, car ces outils changent souvent et tes connaissances peuvent être dépassées. Une page ciblée à la fois, de préférence par le lecteur (annexe C), qui recopie mot pour mot les noms exacts avec l'adresse de la page, et noter en une ligne dans `CLAUDE.md` (« Pièges déjà rencontrés ») ce qui a été vérifié et qui servira encore (nom exact d'un modèle, limite d'une API), pour ne pas refaire la même recherche à chaque session.

---

## 1. Contexte et usage

- Site **personnel**, utilisé par une seule personne.
- Le site ne concerne que le **semestre 2** (le semestre 1 est déjà passé et n'est jamais pris en compte).
- Appareil : **iPad Pro M5 11 pouces (12 Go de mémoire), écran ProMotion 120 Hz, toujours en paysage**. Taille de référence : **1210 × 834** points en paysage (maquette, captures d'écran, tests). Aucune mise en page portrait à prévoir sur l'iPad (seul le compagnon iPhone, section 2.7, est en portrait).
- **Écran externe** (32 pouces, de temps en temps) : l'iPad, posé sur le Magic Keyboard, l'utilise comme **second écran indépendant** (pas en recopie) : je peux avoir le site sur le grand écran et une autre app sur l'iPad, ou l'inverse. Conséquences :
  - la mise en page suit la taille réelle de la fenêtre, jamais une taille écrite en dur (les fenêtres d'iPadOS sont aussi redimensionnables sur l'iPad lui-même). Au-delà de 1210 points de large, elle reste celle de l'iPad, centrée, sauf le lecteur de PDF et les zones de dessin, qui peuvent prendre toute la place ; en dessous, jusqu'à environ 800 points de large, tout reste utilisable, quitte à passer des colonnes l'une sous l'autre ;
  - ce qui dépend de la taille ou de la densité de l'écran (calques de dessin, rendu des pages de PDF, section 8.9 ter) est recalculé quand la fenêtre change de taille ou passe d'un écran à l'autre (`devicePixelRatio` différent) ;
  - sur le grand écran, il n'y a **ni tactile ni Apple Pencil** : tout se fait au trackpad et au clavier du Magic Keyboard (clic, défilement, pincement du trackpad pour zoomer, boutons de zoom). Toute action doit donc marcher au pointeur, sauf le dessin et l'annotation, qui restent réservés au stylet sur l'écran de l'iPad (le site le dit si j'essaie au trackpad) ;
  - à savoir seulement (rien à coder) : l'app n'est ouverte que sur un écran à la fois, et iPadOS la passe tout seul d'un écran à l'autre ;
  - les tests vérifient aussi les tailles 1920 × 1080, 2560 × 1440 et 800 × 834, et chaque écran au pointeur seul, par des contrôles automatiques sur la page elle-même (aucun débordement, aucun chevauchement entre les zones, tous les boutons visibles), **sans capture d'écran** ; les captures ne se font qu'au format de référence, et seulement pour les écrans nouveaux ou modifiés.
- Saisie surtout au **Magic Keyboard (trackpad)** et à l'**Apple Pencil**, rarement au doigt (sauf pour faire glisser les jours de l'agenda). Les éléments cliquables peuvent être petits, mais doivent rester lisibles. Prévoir un léger surlignage au survol du curseur.
- **Pas de raccourcis clavier.**
- Le site s'ajoute à l'écran d'accueil de l'iPad et s'utilise comme une application (PWA).

### Lexique
- **PASS** : première année d'accès aux études de santé (ici, Université de Lille, filière médecine).
- **Concours** : les épreuves de fin d'année (QCM), du 3 au 5 mai 2027.
- **J (J0, J1, J3, J7, J14, J30)** : séances de révision d'un chapitre, X jours après la première étude (J0). Voir section 10.3.
- **J éclair** : séance courte de 20 minutes en fin de journée de révision, sur les flashcards mal maîtrisées d'une matière.
- **Tâches du soir** : ce que le site fait une fois par jour à partir de 18 h (vérification du Drive, puis préparation du lendemain). Voir section 6.4.
- **Budget du jour** : le nombre d'appels du modèle principal que le site met de côté pour ce qui est certain (flashcards des cours du jour, podcasts du lendemain, une petite marge), calculé d'après mon planning (section 2.4). Ce qui reste est le quota utilisable pour le reste.
- **Cartes préparées d'avance** : flashcards générées avant le J0 pour une matière que je marque « stable » ; invisibles et hors score jusqu'au J0 (section 9.1).
- **Modèle principal, intermédiaire, rapide** : les trois niveaux (1, 2 et 3) du classement de qualité des modèles de texte (section 2.2). Le principal (Gemini Helium, puis Gemini 4 Hydrogen quand le quota de Helium est épuisé) écrit ce que j'apprends ; l'intermédiaire (Gemini 3.8 Flash) explique, vérifie et remplace le principal quand son quota est réservé ; le rapide (Flash-Lite) lit les pages et fait les extractions.
- **Classement de qualité** : la liste de tous les modèles de texte, du meilleur au moins bon (section 2.2). Une tâche part de son niveau de départ et **descend** au modèle suivant quand le quota du jour du précédent est épuisé.
- **Vérificateur** : modèle Gemini Decision, qui ne rédige rien mais donne une **probabilité** pour des questions oui/non posées sur un même contenu. Facultatif, utilisé seulement après un test d'acceptation (section 8.9 bis).
- **SupMédical** (dossier `Supmed` dans le Drive) : prépa privée qui fournit les fiches de cours (« FC »), les actualisations (« actu »), les annales classées par chapitre (dossier `ACC`), les QCM supplémentaires (dossier `QE`), les **Séances** et les **examens blancs** (« EBC »).
- **Fond de schéma** (anatomie) : dessin vierge à compléter et légender, comme à l'épreuve de schéma du concours.
- **CAPEC** (dossier `Cappec 25-26`) : autre prépa, dont on utilise uniquement les annales complètes (dossier `ACC`, qui chez CAPEC contient des sujets entiers et non des annales classées).
- **Actualisation (« actu »)** : nouvelle version d'une fiche de l'année précédente, publiée au fil de l'année.
- **Tutorat** : association étudiante qui organise des **séances** (cours, QCM) et des **colles** (petits examens).
- **Item** : une des 5 propositions A à E d'une question de QCM.
- **Carnet** : deux parties, le **carnet d'erreurs** (mes erreurs, section 12.1) et le **carnet de révision** (ce que les profs annoncent comme « tombe à l'examen », section 12.1 bis).
- **Pause pédagogique** : une ou deux semaines sans cours pendant le semestre (section 10.5 quinquies). **Période de révision finale** : les deux semaines sans cours avant le concours (section 10.8).
- **Marque** : zone d'une fiche entourée au marqueur, avec l'un de ses 4 usages : « À revoir en priorité », « À reformuler », « Tombe à l'examen », « Formule à retenir » (section 7.5).
- **Niveau d'une carte** : sans autre précision, c'est le **niveau de maîtrise** (1 à 4, section 9.4). À ne pas confondre avec le **niveau de détail** (1 à 3, section 9.1), qui dit seulement si une carte est affichée.
- **Attention au mot « séance »**, qui a trois sens dans ce document (la majuscule « Séances » désigne toujours les fichiers SupMédical) :
  - **séance du tutorat** : un événement de l'agenda (cours ou QCM organisé par le tutorat, souvent 1 h 30) ;
  - **Séances SupMédical** : des fichiers du dossier `Séances`, QCM mélangeant plusieurs chapitres, utilisés comme examens blancs ;
  - **séance de QCM** (ou de flashcards) : une session d'entraînement que je fais sur le site (de l'ouverture à la correction ou à la dernière carte).
- **✪, ✪✪, ✪✪✪** : notion tombée 1, 2, 3 fois ou plus au concours. **F** : notion présente dans le formulaire du concours.

---

## 2. Architecture technique

### 2.1 Hébergement
- Site statique (HTML, CSS, JavaScript), sans serveur, hébergé sur **GitHub Pages**.
- Le choix du framework est libre, à condition de rester simple à maintenir et de fonctionner hors ligne. Recommandé : **TypeScript en mode strict** (le projet compte 35 étapes avec un modèle de données dense : le typage évite les erreurs silencieuses), avec un outil de build léger (ex. Vite) et une publication automatique sur GitHub Pages.
- **Publication sans ordinateur** (je ne peux lancer aucune commande) : dès l'étape 1, un workflow **GitHub Actions** gratuit construit le site et le publie sur GitHub Pages à chaque envoi.
  - **Vérifications avant publication** : avant de publier, le workflow lance la vérification des types, tous les tests automatiques, les tests dans le moteur de Safari (WebKit, que GitHub Actions peut toujours installer) et la construction. Si une vérification échoue pour `main`, rien n'est publié : la version en ligne reste celle d'avant. Si elle échoue pour la branche de test, la nouvelle version de test n'est pas publiée, et la demande de fusion affiche une croix rouge au lieu de la coche verte. À l'étape 1, me guider aussi pour protéger `main` (GitHub refuse alors toute fusion tant que les vérifications ne sont pas vertes), si ce réglage ne bloque pas la publication par Claude Code.
  - **Contrainte de Claude Code sur le web** : par défaut, il ne peut envoyer son travail que sur **sa branche de travail** (en général `claude/…`), pas directement sur `main`. Organisation : la branche `main` donne la **version stable** (racine) ; la dernière branche de travail envoyée donne la **version de test** (`/preview/`), ou `main` elle-même si aucune branche de travail n'est plus récente que `main` (la version de test ne revient jamais à un code plus ancien que la version stable). Le workflow construit les deux et les assemble dans une seule publication, pour que publier la version de test n'écrase **jamais** la version stable.
  - **La racine vient toujours de `main`** : quelle que soit la branche qui déclenche la publication, la version stable est construite à partir du code de `main`, jamais de celui de la branche de test. Attention : pour l'envoi d'une branche de test, GitHub exécute le fichier du workflow **tel qu'il est dans cette branche**. Une erreur dans ce fichier pourrait donc publier du code de test à la racine, là où sont mes vraies données. Le fichier du workflow ne se modifie donc que si l'étape le demande, et toute modification de `.github/workflows/` est signalée en tête du compte rendu et vérifiée par le relecteur (annexe C).
  - **Valider une étape** : quand j'ai tout vérifié sur la version de test, j'écris « validé » dans la session. **C'est Claude Code qui publie alors la version stable lui-même**, de la façon qui marche dans son environnement : envoi direct sur `main` si l'option « Allow unrestricted branch pushes » est activée (c'est son nom exact dans les réglages de Claude Code sur le web ; sans elle, Claude Code ne peut envoyer que sur ses propres branches `claude/…` ; me guider pour l'activer à l'étape 1), ou fusion de sa propre demande de fusion (pull request) s'il en a le droit. Seulement si aucune des deux ne marche, il me donne le lien de la demande de fusion et je la fusionne en deux appuis, guidé.
  - **Validation économe** : si je reviens plus d'une heure après la fin de l'étape, je fusionne moi-même la demande de fusion (deux appuis), **seulement si elle affiche la coche verte des vérifications**, au lieu d'écrire « validé » : ça évite de réveiller une longue session dont le cache a expiré, un tour coûteux pour rien. Donc, à la fin de chaque étape, la demande de fusion vers `main` est toujours prête (créée par Claude Code, ou il me dit sur quel bouton appuyer), et `CLAUDE.md` est déjà à jour, avec l'étape « en attente de validation ». La session suivante constate la fusion et marque l'étape validée.
  - **Règle stricte** : Claude Code ne publie **jamais** sur `main` sans mon « validé » explicite pour cette étape, même si l'option l'y autorise techniquement.
  - **Si la version stable casse quelque chose** : la réparer en priorité, avant toute autre étape. Revenir à la version d'avant se fait par une nouvelle demande de fusion qui annule la précédente (« revert »), jamais en réécrivant l'historique de `main` ; ce retour à une version déjà validée peut se publier dès mon message d'urgence. Si la version cassée a changé le format de mes données, ne pas revenir en arrière, car l'ancienne version refuserait d'écrire (section 2.3 bis, point 4) : corriger en avant, en passant par la version de test et mon « validé », comme pour une étape.
  - **Réglages GitHub probables, à me guider à l'étape 1** : n'autoriser que la fusion « Squash and merge » dans les réglages du dépôt (une étape = un commit sur `main`) ; autoriser les branches `claude/*` à publier sur GitHub Pages (par défaut, seul `main` en a le droit : réglage de l'environnement « github-pages ») ; et si Claude Code n'a pas le droit d'envoyer le fichier du workflow lui-même, me donner son contenu exact pour que je le crée depuis l'interface web de GitHub ; vérifier aussi que la protection de GitHub contre l'envoi de secrets (« Secret scanning » et « Push protection », gratuite pour un dépôt public) est active, seconde barrière si une clé se glissait dans un envoi ;
  - tous les chemins sont relatifs (`base: './'` avec Vite), pour fonctionner à la racine comme sous `/preview/`. Navigation interne par ancre (`#/cours`) et non par chemin, pour éviter les pages introuvables au rechargement sur GitHub Pages. Le workflow doit fonctionner même au tout premier envoi (version stable encore vide), et deux envois rapprochés ne publient jamais en même temps (un seul déploiement à la fois). Me dire simplement, à chaque étape, quelle adresse ouvrir.
  - **Version de test isolée** (pour les données et l'agenda : section 2.3 bis, point 9) : bandeau « VERSION DE TEST » toujours visible ; adresse qui finit toujours par `/preview/`, avec la barre finale (sans elle, les chemins relatifs chargeraient la version stable) ; manifeste de l'app propre à chaque version, avec `id`, `start_url` et `scope` explicites (`/<dépôt>/` pour la version stable, `/<dépôt>/preview/` pour la version de test, et un nom distinct, ex. « Révision PASS (TEST) »), pour que les deux icônes de l'écran d'accueil ne se confondent jamais ; noms de cache propres à chaque version ; service worker de la version de test limité au périmètre `/<dépôt>/preview/`. Attention : un service worker enregistré à la racine contrôle aussi `/preview/` par défaut. Celui de la version stable **ignore** donc toute requête dont le chemin commence par `/<dépôt>/preview/` (première ligne de son gestionnaire `fetch`).
- **Organisation du code en trois couches** :
  - `domain/` : fonctions pures, sans interface ni API (barème, notes, pénalités, répétition espacée, score de maîtrise, placement des J, dates et fuseau Europe/Paris), toutes couvertes par des tests automatiques ;
  - `services/` : connecteurs isolés (stockage local, Drive, Agenda, Gemini, pdf.js) ;
  - `ui/` : écrans et composants, branchés sur les interrupteurs des fonctions facultatives (section 13.1).

### 2.2 Comptes et API
- **Google OAuth** (côté navigateur, Google Identity Services), avec ces autorisations :
  - Google Drive en **lecture seule**. Google ne permet pas de limiter cette autorisation à quelques dossiers : techniquement, elle donne accès en lecture à tout le Drive. Le site ne lit **que** les dossiers suivis ;
  - Google Drive en écriture **uniquement** pour les fichiers créés par le site (sauvegarde des données, dossier « Sauvegardes » et archive des cours, section 6.4) ;
  - Google Agenda : lecture de mes agendas, écriture dans l'agenda dédié « Révisions » (les J) et dans mon agenda Google personnel (séances du tutorat, colles, cours importés).
- **Gemini API**, modèles **Gemini Helium** (sorti le 18 décembre 2026, plus puissant et plus rapide qu'Hydrogen, mêmes limites gratuites d'après mon relevé ; identifiant à relever dans AI Studio) et **Gemini 4 Hydrogen** (identifiant `gemini-4-hydrogen`, sorti le 12 novembre 2026, disponible au niveau gratuit), avec une clé créée sur Google AI Studio. Revérifier l'identifiant dans la documentation officielle au moment de coder, et le rendre modifiable dans les réglages (pour passer à un modèle plus récent sans toucher au code). Les réglages proposent la **liste des modèles disponibles avec ma clé** (lue via l'API de liste des modèles de Gemini, en ne gardant que ceux qui savent générer du contenu), avec un champ libre en secours. Dès la saisie de la clé, le site **présélectionne** dans cette liste les modèles par défaut (classement de qualité des modèles de texte, listes des modèles voix et conversation, ci-dessous) ; aucun identifiant de modèle n'est écrit en dur dans le code des services (les noms préférés sont rangés avec les consignes données à Gemini, section 2.4).
  - **Modèle par usage** : trois niveaux pour le texte ; le tableau « Répartition des appels » (section 2.4) donne le niveau de départ de chaque tâche. **Modèle principal** (niveau 1) : ce que j'apprends ou lis comme du cours. **Modèle intermédiaire** (niveau 2) : les explications à la demande, et le relais du principal quand son quota est épuisé ou réservé. **Modèle rapide** (niveau 3) : la lecture mécanique des pages et les extractions. Par défaut, d'après la page « Rate limit » de mon projet au 18 décembre 2026 : principal = Gemini Helium, puis Gemini 4 Hydrogen quand le quota de Helium est épuisé (20 requêtes par jour chacun ; dans tout ce cahier, « le quota du modèle principal » est le total des deux, soit 40 par jour) ; intermédiaire = Gemini 3.8 Flash (20 par jour ; je l'ai essayé : un cran sous Hydrogen, mais très correct) ; rapide = Gemini 3.5 Flash-Lite (500 par jour). Ça garde le quota du niveau 1 pour ce qui compte.
  - **Règle : le meilleur d'abord, puis par ordre décroissant.** Chaque modèle a **son propre quota** (un compteur par modèle sur la page « Rate limit » ; à confirmer en regardant les compteurs bouger aux premiers appels, étape 4). Les modèles de texte forment donc **un seul classement de qualité**, du meilleur au moins bon : Gemini Helium puis Gemini 4 Hydrogen (niveau 1), puis Gemini 3.8 Flash, 3.6 Flash et 3 Flash (niveau 2), puis Gemini 3.5 Flash-Lite et 3.1 Flash-Lite (niveau 3). Je peux modifier ce classement dans les réglages (ordre, ajout, retrait), par exemple après un essai. Chaque tâche a un **niveau de départ** (tableau de la section 2.4) : les tâches les plus importantes commencent tout en haut ; quand le modèle d'un rang n'a plus de quota du jour (ou que son quota est réservé par le budget du jour), la tâche **descend** au suivant, toujours le meilleur qui reste. Elle ne remonte pas, sauf si tout le bas du classement est épuisé : elle peut alors prendre un meilleur modèle qui a du quota au-dessus du seuil réservé ; sinon elle attend le lendemain. Exception : l'écriture et la relecture des flashcards ne descendent sous le niveau principal qu'avec mon accord (section 2.4, « flashcards : modèles principaux »). Le modèle qui a répondu est enregistré avec le résultat, et affiché quand ce n'est pas celui du niveau de départ (« écrit par le modèle intermédiaire »). Une **flashcard** écrite par un modèle de niveau 2 ou 3 est marquée « à vérifier » (section 9.1). Un modèle qui **vérifie** une correction ou une question générée est toujours **un autre modèle** que celui qui a écrit (la relecture des flashcards de la section 9.1 fait exception : même modèle, avec une grille précise). Un modèle qui ne sait faire qu'une partie des tâches (le vérificateur Gemini Decision, section 8.9 bis) ne prend que celles-là, et s'il réussit son test d'acceptation (section 8.9 bis), il passe en premier pour ces tâches.
  - Un autre réglage, **« modèle voix »**, sert au podcast (section 7.6) et aux cartes audio (section 9.11) : une **liste ordonnée** de modèles Gemini de synthèse vocale, choisis dans la liste des modèles disponibles avec ma clé qui savent produire de l'audio. Par défaut, d'après mon relevé : Gemini 3.8 Flash TTS, puis 3.8 Flash-Lite TTS, puis 3.1 Flash TTS, puis 2.5 Flash TTS, soit **10 appels par jour et 3 par minute chacun, 40 par jour au total**. La voix (une voix française, le même nom de voix pour tous les modèles de la liste, à vérifier à l'étape 15 bis) est réglable.
  - Un dernier réglage, **« modèle conversation »**, sert à la conversation vocale « Explique-le » (section 7.7) : une liste ordonnée de modèles Gemini capables de conversation audio en direct (API Live). Par défaut : Gemini 4 Live, puis Gemini 3.8 Live. Mon relevé du 18 décembre 2026 n'indique **aucune limite de requêtes** pour eux (65 000 jetons par minute) : la conversation ne consomme donc pas de quota quotidien. Ces modèles ne gèrent pas la sortie structurée : le résumé de fin se fait par un appel normal (modèle intermédiaire).
  - Deux réglages **facultatifs**, **désactivés par défaut** tant que leurs conditions de données au niveau gratuit n'ont pas été vérifiées (section 2.4, « Mes contenus »). **« Vérificateur »** : Gemini Decision 2, puis Gemini Decision 1 (API Decisions : le modèle renvoie une probabilité pour chaque question oui/non posée sur un même contenu, sans écrire de texte ; 200 requêtes par minute, 10 000 par jour et 50 000 jetons par minute d'après mon relevé). Il est **désactivé tant que son test d'acceptation n'est pas réussi** (section 8.9 bis). **« Dictée »** : Gemini Transcribe 1 (30 requêtes par minute, 100 000 jetons par minute, 300 par jour) transforme en texte un enregistrement de ma voix quand la reconnaissance vocale de Safari ne marche pas dans l'app installée (sections 7.5 et 7.7).
  - **Compteur d'usage** dans les réglages : nombre d'appels et de jetons consommés par jour, par modèle et par usage, **ce qu'il reste du quota du jour pour chaque modèle** (d'après des limites par modèle réglables, préremplies avec mon relevé du 18 décembre 2026, section 2.4, que je recopie de nouveau depuis la page « Rate limit » d'AI Studio si Google les change), les erreurs de quota et le **seuil réservé** du jour (section 2.4, « Budget du jour »). Utile pour voir si le quota gratuit suffit, et pour estimer le coût si un jour j'utilise la clé de secours (ci-dessous).
  - **Clé de secours** (facultative, vide par défaut) : une seconde clé, créée dans **un autre projet Google** qui a la facturation (règles de la section 2.4, « Coût »). Un projet avec facturation passe au tarif payant : ma clé normale reste donc celle du projet gratuit. Le site ne l'utilise que pour les tâches de priorité 1 et 2 qui partent du niveau 1 (section 2.4), quand le quota gratuit du jour du modèle principal est épuisé, **avant** de les faire descendre le classement, et jamais au-delà du plafond mensuel que je règle dans le site (2 € par défaut ; dépense estimée à partir des jetons consommés et du tarif du modèle, que je recopie dans les réglages), en plus du plafond réglé chez Google. Je ne la crée que si je le décide : me guider ce jour-là.
  - La clé (et la clé de secours si elle existe) est saisie dans les réglages et stockée dans le navigateur. Elle ne doit **jamais** apparaître dans le code ni dans le dépôt GitHub. Elle est envoyée dans l'en-tête des requêtes, jamais dans l'adresse. Si Google le permet, me guider pour **restreindre la clé** à la seule API Gemini, pour qu'elle ne serve à rien d'autre si elle fuitait. Dans les tests, une fausse clé se construit à l'exécution (par exemple `'AIza' + 'x'.repeat(35)`), jamais écrite en entier dans un fichier : le garde-fou de l'annexe C bloquerait le commit.
  - Niveau de réflexion réglable par usage : **élevé** pour la génération et la relecture des flashcards et, quand le modèle utilisé le permet, pour les explications de biostatistique et de biophysique (la qualité passe avant la vitesse), plus bas pour les extractions simples (numéros, cadres, VRAI / FAUX).

### 2.2 bis Confidentialité du contenu
- Le dépôt GitHub (public avec GitHub Pages gratuit) contient **uniquement le code et sa documentation** (ce cahier, la maquette, `CLAUDE.md`).
- **Aucun contenu de cours** n'y est jamais enregistré : ni PDF, ni texte extrait, ni questions, ni flashcards, ni fichier de test tiré de mes documents. Le contenu reste dans mon Drive et dans le navigateur.
- **Fichiers de test** : un **second dépôt GitHub, privé** (gratuit), par exemple `revision-pass-tests`, contient mes PDF d'exemple (fiches, annales, QCM sup, emploi du temps) et les résultats attendus. Claude Code s'en sert pendant le développement pour tester les lecteurs de PDF. Rien de ce dépôt n'est jamais copié dans le dépôt public. Me guider pour le créer et y déposer les fichiers depuis l'iPad.
- **Accès au dépôt privé depuis la session Claude Code** : à vérifier dès l'étape 1. Solution préférée : donner à l'application GitHub de Claude l'accès aux deux dépôts, puis **ajouter le dépôt privé à la session au moment de la lancer** (une session cloud peut travailler sur plusieurs dépôts à la fois ; section 14, « Lancer une étape »). Le dépôt privé est alors cloné à côté du dépôt public (emplacement exact à vérifier à l'étape 1), jamais dedans, et `npm run test:prives` y lit les fichiers. Sinon, un jeton GitHub en **lecture seule, limité à ce seul dépôt**, que je fournis dans la session, **jamais écrit dans un fichier ni commité**, et révoqué une fois les tests de lecture terminés ; les fichiers sont alors copiés dans `.tmp-tests/`. Me guider pas à pas.
- Dès l'étape 1, le fichier `.gitignore` du dépôt public exclut le dossier local où sont copiés les fichiers de test (ex. `.tmp-tests/`), ainsi que tous les `*.pdf`, pour qu'aucun de mes documents ne puisse être publié par erreur.
- **Aucun autre site GitHub Pages sur ce compte GitHub** : tous les sites GitHub Pages d'un même compte ont la même origine (`<compte>.github.io`), donc le même stockage dans le navigateur. Un autre site publié un jour sur ce compte pourrait lire la clé Gemini, le jeton Google et mes données. Ne jamais en publier un autre (pour un autre projet, utiliser un autre compte GitHub), et me prévenir si une demande s'en approche.
- **Page « Diagnostic »** dans les réglages : je choisis un fichier de mon Drive, le site le lit (texte ou Gemini) et affiche le résultat (questions, réponses, légendes) pour que je vérifie. Elle sert aussi à tester les consignes données à Gemini directement depuis l'iPad, avec ma clé.

### 2.3 Données et sauvegarde
- Les données (progression, flashcards, historique des J, notes, carnet, réglages) sont stockées localement (IndexedDB) **et** sauvegardées automatiquement dans des fichiers JSON de mon Google Drive (trois fichiers, voir « Taille » ci-dessous).
- Raison : Safari sur iPad peut effacer les données d'un site. Le fichier Drive fait foi en cas de perte. Demander aussi au navigateur un **stockage persistant** (`navigator.storage.persist()`), qui réduit ce risque sans le supprimer.
- **Contenu de la sauvegarde** : **tout ce qui ne peut pas être retrouvé dans le Drive**. Liste de référence :
  - fichier « contenu » : questions lues, flashcards (y compris provisoires et archivées), corrigés des Séances, cadres et légendes des schémas, exercices de schéma générés, textes des podcasts et mini fiches, QCM générés et leurs vérifications, pièges classiques, tableaux de confusions, cartes mentales, cartes préparées d'avance (avec l'édition de la fiche utilisée, section 9.1), cadres et descriptions du paquet Images, texte des pages scannées obtenu pour la recherche, l'**état de traitement de chaque fichier du Drive** (lu par le texte ou par Gemini, signalé, à vérifier, disparu du Drive suivi, identifiant de sa copie d'archive, section 6.4), pour ne jamais refaire un appel à Gemini après une restauration, et les **images que j'ai ajoutées moi-même** (captures d'une question illisible, schémas capturés ou importés depuis Photos), compressées en JPEG (1 400 px de large au plus, qualité 0,75 à 0,8) : elles n'existent nulle part ailleurs. Chacune est rangée dans **son propre fichier** du dossier de sauvegardes, et le fichier « contenu » ne garde que sa référence (voir « Taille ») ;
  - fichier « progression » : tableau de suivi (chapitres, parties et leurs plages de pages, difficulté, durée du CM, J0, « fiche en attente »), historique complet des J, réponses aux QCM et examens (items hésitants, notes, temps, pauses, dépassements), niveaux et dates des flashcards, événements importés depuis les PDF d'emploi du temps (fac et mineure), tutorat et corrections « Changer ce cours », résultats de colle importés, bilans de colle, dessins (exercice ou examen, date, éléments cochés) et **annotations des fiches et marques** (version de la fiche sur laquelle elles ont été faites, usage des marques, réponses des reformulations), sans leurs traits (fichier « traits », ci-dessous), carnet d'erreurs et carnet de révision, types d'erreur et temps par question, temps disponibles déclarés, concours blancs planifiés, mes moyens mnémotechniques, dernier événement intégré de chaque journal de l'iPhone (section 2.7), post-it (actifs et « Faits »), état des alertes (fermées, ouvertes), J à venir avec le contenu fixé de leurs tâches, rapprochements et confirmations que j'ai faits (chapitre ↔ fiche, fiches à confirmer, fonds de schéma confirmés, associations de dossiers), vidéos et fonds de schéma renommés ou rattachés, corbeille (section 2.3 bis), réglages ;
  - fichier « traits » : les **traits** de mes annotations, de mes marques et de mes dessins (coordonnées en proportion de la page ou de l'image, couleur, épaisseur), rangés par page ou par dessin, chacun avec l'identifiant de l'annotation ou du dessin qu'il complète ;
  - **ma fiche perso d'anatomie** (PDF importé depuis l'iPad, section 6.2) : elle n'existe pas dans le Drive suivi, donc une copie est rangée dans le dossier de sauvegardes du Drive (fichier à part), et gardée même après l'arrivée de la fiche officielle (jamais supprimée automatiquement), car les flashcards provisoires archivées y renvoient. Les PDF d'emploi du temps et de résultats de colle, eux, ne sont pas gardés : seules les données que j'en ai validées le sont ;
  - **jamais dans la sauvegarde** : les PDF et les images découpées des PDF (retéléchargés depuis le Drive suivi, ou depuis l'archive des cours si le fichier en a disparu, section 6.4, et redécoupés à partir des cadres enregistrés), les fichiers audio des podcasts (refaits à partir de leur texte), le jeton de connexion Google et la **clé Gemini**, comme la clé de secours (elles restent dans le navigateur seulement : après un effacement, je les ressaisis).
- **Règles contre la perte et l'écrasement** :
  - **verrou au démarrage** : aucun envoi vers Drive tant que le site n'a pas retrouvé et lu les sauvegardes existantes. Une base locale vide (après un effacement par Safari) ne doit **jamais** écraser la sauvegarde Drive : elle est restaurée depuis Drive. « Aucune sauvegarde trouvée » n'est accepté qu'après une recherche **réussie** (par propriétés **et** par nom, section 2.3 bis, corbeille comprise) sur le **bon compte** : une erreur de recherche (réseau, jeton expiré, mauvais compte) ne permet **jamais** de conclure qu'il n'y en a pas. Au tout premier lancement, le site me fait confirmer : « Aucune sauvegarde trouvée sur adresse@gmail.com : c'est bien ta première utilisation ? » ;
  - **retrouver les sauvegardes sans identifiant local** : après un effacement, le site ne connaît plus les identifiants de ses fichiers. Il les retrouve par une recherche dans le Drive, sur des propriétés qu'il pose lui-même sur chaque fichier (application, version stable ou de test ; clés et valeurs courtes, car Drive limite chaque propriété à 124 octets, clé et valeur ensemble), dans son dossier de sauvegardes, **corbeille comprise** : des sauvegardes trouvées seulement dans la corbeille de Drive (que Google vide au bout de 30 jours) me sont proposées à la restauration, puis sorties de la corbeille, et la question « première utilisation » n'est alors jamais posée ;
  - **numéro de révision et conflits** : chaque modification locale augmente un compteur, et chaque sauvegarde Drive porte son numéro de révision dans ses propriétés. L'onglet Safari et l'app installée ont des stockages séparés (section 2.4, « iPad et Safari ») et peuvent rester ouverts tous les deux en arrière-plan : chaque contexte retient le numéro de la dernière sauvegarde Drive qu'il a lue ou écrite, et relit celui de Drive (simple lecture des propriétés des trois fichiers de sauvegarde, qui portent chacun le numéro de révision de la dernière série envoyée : un envoi coupé après « contenu » se voit donc aussi) **à l'ouverture, à chaque retour au premier plan et avant chaque envoi**. Si la sauvegarde Drive a avancé et que ce contexte n'a rien en attente, il se met d'abord à jour depuis Drive. Il y a **conflit** si la sauvegarde Drive a avancé **et** que ce contexte a des modifications pas encore envoyées : aucun envoi ; le site fait d'abord une copie de sécurité sur Drive, puis me montre les deux versions et me demande laquelle garder. Jamais de fusion automatique silencieuse ;
  - **garde-fou** : envoi automatique bloqué, avec demande de confirmation, si les données locales sont vides ou ont perdu brutalement plus de 20 % de leurs éléments (lignes du tableau, flashcards, réponses, traits) par rapport à la dernière sauvegarde Drive ;
  - **écriture locale en un bloc** : chaque action (correction d'un QCM, révision d'une carte, saisie d'un J, import) enregistre tout ce qu'elle modifie en une seule transaction IndexedDB, pour qu'une coupure ne laisse jamais des données à moitié écrites. Tout est préparé **avant** d'ouvrir la transaction : aucune attente étrangère à la base (réseau, Gemini, minuteur) à l'intérieur, sinon Safari la referme avant la fin ;
  - **un seul envoi à la fois** : les modifications sont regroupées quelques secondes après la dernière action ; si une modification arrive pendant un envoi, un nouvel envoi part juste après ;
  - **restauration sûre** : les fichiers sont téléchargés, décompressés et vérifiés (contenu valide, et contenu de la version demandée par la progression ou plus récent) **avant** de remplacer quoi que ce soit. Un téléchargement coupé ou un fichier abîmé ne touche jamais aux données locales ;
  - **restaurer une ancienne copie est définitif** : sinon, au rechargement suivant, la sauvegarde Drive (plus récente, mais boguée) serait vue comme « plus à jour » et écraserait la version restaurée. Donc, lors d'une restauration que j'ai confirmée : (1) copie de sécurité de l'état actuel ; (2) la version restaurée reçoit un numéro de révision **au-dessus** de tous les numéros existants, pas son ancien numéro ; (3) le garde-fou des 20 % ne s'applique pas à cet envoi, puisque j'ai déjà confirmé ; (4) envoi immédiat sur Drive, pour qu'elle devienne la référence partout (onglet Safari et app installée). Pendant cet envoi, le site retient dans le navigateur (pas seulement en mémoire) qu'une **restauration est en cours**, et marque tous les fichiers de sauvegarde du même identifiant de restauration : si la coupure tombe entre deux fichiers, le Drive contient un instant un contenu ou des traits restaurés face à l'ancienne progression. Le site renvoie alors les fichiers manquants **avant tout autre envoi**, dans l'ordre habituel (contenu, traits, puis progression), dès le retour au premier plan ou du réseau, et la restauration n'est terminée qu'une fois tous les fichiers envoyés ;
  - **à la lecture**, une progression qui pointe vers des cartes ou des questions absentes du contenu n'est **jamais nettoyée automatiquement** : ces éléments sont mis de côté, le site attend la fin d'un envoi en cours ou me propose la dernière copie cohérente ;
- **Taille** : avec toutes les flashcards, les questions et les dessins, la sauvegarde peut atteindre plusieurs Mo. Donc :
  - **trois fichiers** : « contenu » (questions lues, flashcards, corrigés, cadres : change rarement, envoyé seulement quand il change) ; « traits » (traits des annotations et des dessins : lourd, plusieurs Mo en fin d'année, envoyé seulement quand un trait a changé, au plus une fois par minute pendant que j'écris, dès que je quitte l'annotation ou le dessin, et toujours juste avant un envoi de la progression ; au passage en arrière-plan, les traits en attente partent sans attendre la minute) ; « progression » (réponses, niveaux des cartes, J, notes, carnet, post-it, réglages : change souvent, et doit rester petit). Avec le jeu de données de fin d'année (section 12 bis), un test mesure la taille compressée de chaque fichier et échoue si « progression » dépasse 2 Mo : ce fichier est écrit en format compact (identifiants courts, dates en nombres, aucun texte répété) ; si le test échoue quand même, le compte rendu propose de sortir l'historique ancien dans un fichier à part, rarement envoyé ;
  - ordre d'envoi : « contenu », puis « traits », puis « progression ». La progression indique la version du contenu et celle des traits qu'elle utilise, et ne part jamais avant les traits en attente : un envoi coupé laisse un contenu ou des traits plus récents que la progression, ce qui est sans danger (les nouveaux éléments n'ont simplement pas encore de progression). En dehors d'une restauration (voir « Règles contre la perte et l'écrasement »), l'inverse, une progression qui pointe vers des éléments absents, ne peut pas arriver ;
  - chaque fichier est **compressé en gzip** avant l'envoi (`CompressionStream`, natif dans Safari) et décompressé à la lecture. Ça divise la taille par 4 à 6 environ ;
  - **images à part** : une image que j'ai ajoutée n'est jamais dans « contenu » (elle le ferait grossir de plusieurs Mo à chaque envoi, et chaque copie datée la dupliquerait). Une image = un fichier, nommé d'après son empreinte (SHA-256), envoyé **une seule fois**, avant le « contenu » qui y renvoie, et partagé par toutes les copies. Ces fichiers ne sont jamais supprimés automatiquement avant fin juin 2027. À la restauration, une image introuvable est signalée, sans bloquer le reste ;
  - **gros fichiers** : l'API Drive réserve l'envoi en une fois aux fichiers de 5 Mo au plus. Tout fichier qui peut dépasser cette taille (« contenu », « traits », « progression » si elle grossit, audio, fiche perso) part en **envoi par morceaux** (« resumable »), qui reprend où il s'était arrêté après une coupure. Test automatique avec un fichier de plus de 5 Mo.
- **Indicateur de sauvegarde** (refonte du style, livraison 2) : à l'Accueil, en haut à droite (nuage et un ou deux mots, puis le bouton de réglages) ; ailleurs, le nuage n'apparaît à droite de la barre que lorsqu'une chose attend (sauvegarde bloquée, question du démarrage, conflit, restauration, alerte non vue) :
  - « Tout est sauvegardé » (avec l'heure de la dernière sauvegarde) ;
  - « Sauvegarde en cours… » ;
  - « Hors ligne : N modifications en attente » (couleur d'accent), envoyées dès le retour de la connexion.
  - « Sauvegarde bloquée — toucher pour voir » (rouge) : contrôle d'intégrité en échec, refus de Drive ou Drive plein, mauvais compte, conflit à régler (section 2.3 bis). Le toucher dit ce qui se passe et quoi faire. Cet état existe dès l'étape 3.
- Un clic sur l'icône : bouton **« Sauvegarder maintenant »**, qui force l'envoi immédiat sur Drive et confirme quand c'est fait.
- **Copies datées** : une copie complète (tous les fichiers de sauvegarde) par jour, seulement les jours où quelque chose a changé, dans un dossier « Sauvegardes » de mon Drive, en gardant celles des 30 derniers jours. Ne jamais supprimer une ancienne copie pour la remplacer par une copie vide ou identique. Une copie se fait **côté Drive**, en dupliquant les fichiers de sauvegarde déjà envoyés (copie de fichier de l'API Drive : rien à renvoyer depuis l'iPad, donc rapide et sans risque d'envoi coupé sur le Wi-Fi de la BU), dès que la sauvegarde Drive est à jour ; si des modifications attendent encore leur envoi, la copie se fait juste après le prochain envoi réussi. En plus, une **copie hebdomadaire** (chaque dimanche soir, ou à la première ouverture qui suit) gardée **jusqu'à fin juin 2027**, pour pouvoir revenir loin en arrière si un bug n'est remarqué que tard. Je peux aussi créer à tout moment une **copie nommée** (« Avant import du semestre »), jamais supprimée automatiquement. Dans les réglages, **« Restaurer une sauvegarde »** liste ces copies par date, avec un aperçu de ce qu'elles contiennent avant de restaurer. Une copie de l'état actuel est faite juste avant toute restauration.
- **Quand envoyer** : chaque modification est enregistrée **immédiatement** dans le navigateur, puis envoyée sur Drive dès que possible (regroupée, voir « un seul envoi à la fois »), ainsi qu'à l'ouverture du site et au moment où je quitte l'app ou la passe en arrière-plan. (Un avertissement à la fermeture n'est pas fiable sur iPad : ne pas compter dessus.)
- iPadOS peut **couper un envoi en cours** quand l'app passe en arrière-plan. Donc : chaque envoi vers Drive a un **délai maximal** adapté à sa taille (environ 15 s pour un petit fichier ; pour un fichier envoyé par morceaux, un délai par morceau ; puis abandon propre), l'indicateur ne reste jamais bloqué sur « Sauvegarde en cours… », les modifications en attente restent dans la file locale, et l'envoi est relancé automatiquement au retour au premier plan et au retour du réseau. L'envoi **remplace** toujours le même fichier Drive (mise à jour par son identifiant) : le relancer plusieurs fois ne crée jamais de doublon.

### 2.3 bis Sécurité des données (priorité absolue)
Ma progression (planning et tableau de suivi, agenda, flashcards, QCM et examens, carnet) est **ce qu'il y a de plus important dans le site**. Un bug d'affichage se corrige ; une progression perdue ne se rattrape pas. Toutes les règles ci-dessous s'ajoutent à celles de la section 2.3 et s'appliquent à **chaque étape**, pas seulement à l'étape 3.

**1. Rien n'est oublié dans la sauvegarde, même plus tard**
- Chaque type de donnée enregistrée dans le navigateur est classé dans **une seule** de ces trois listes, tenues dans un seul fichier du code : « sauvegardé » (contenu, traits ou progression), « recréable » (cache des images découpées, index du Drive, PDF), « jamais » (jeton Google, clé Gemini, et les informations de synchronisation propres à l'appareil : dernière révision lue, file d'envoi, restauration en cours, dernière version du site vue).
- Un **test automatique** fait échouer la construction si un type de donnée n'est dans aucune liste. Ainsi, une donnée ajoutée à l'étape 15 ne peut pas être oubliée par la sauvegarde.
- Règle simple pour classer : **tout ce que j'ai fait, saisi, corrigé ou confirmé moi-même** (réponses, niveaux des cartes, J faits, ressentis, modifications de cartes, caches corrigés, corrections de Séances, rapprochements confirmés, renommages, réglages…), et tout ce qui a coûté un appel à Gemini, est « sauvegardé ».

**2. Ce que j'ai fait est séparé de ce qui est calculé**
- La source de vérité est l'**historique** de ce que j'ai fait (J réalisés, réponses, révisions de cartes, notes). Les scores de maîtrise, moyennes, dates des J et placements dans l'agenda sont **recalculés** à partir de cet historique. Exception : les J à venir déjà placés et le contenu fixé de leurs tâches sont des données gardées (sections 10.3 et 10.5, « Stabilité ») ; après la correction d'un bug de calcul, un recalcul complet, avec aperçu, peut les replacer.
- Donc un bug dans un calcul ne détruit jamais rien : une fois le calcul corrigé, tout se recalcule juste. Un calcul ne modifie jamais l'historique.

**3. Les sessions en cours ne se perdent pas**
- Une séance de QCM, un examen blanc ou une séance de flashcards est enregistré **après chaque réponse** (réponses, items hésitants, temps écoulé, niveau donné à chaque carte). Si l'app est fermée, rechargée ou mise en arrière-plan, je reprends exactement où j'en étais, chronomètre compris (le temps d'absence compte comme une pause).

**4. Format des données et mises à jour du site**
- Chaque fichier de sauvegarde (et chaque journal de l'iPhone, section 2.7) porte un **numéro de format**. Quand une étape change la forme des données, elle ajoute une **migration** (ancien format → nouveau), avec un test automatique sur un exemple de l'ancien format.
- **À la première ouverture après chaque mise à jour du site** (nouvelle version publiée), une copie de sécurité est créée automatiquement sur Drive (« Avant la version du 12/01 »), comme une copie nommée, qu'il y ait une migration ou non. **Moment exact** : strictement **après** le verrou de démarrage (sauvegarde Drive retrouvée et lue, section 2.3), pour ne jamais copier une base vide, et strictement **avant** toute migration, pour copier les données dans leur format d'origine. Si la sauvegarde Drive vient d'être lue et que le navigateur n'a rien de plus récent, cette copie se fait côté Drive, comme les copies datées (section 2.3). Hors connexion à ce moment-là : ces données d'avant la migration sont d'abord gardées **dans le navigateur**, puis envoyées sur Drive comme copie « Avant la version… » dès le retour de la connexion, **avant tout autre envoi**. Le site reste utilisable entre-temps. Si la nouvelle version a un bug qui abîme mes données, je peux revenir à l'état juste d'avant.
- Une donnée inconnue du code n'est **jamais effacée** à l'enregistrement : elle est conservée telle quelle.
- **Base du navigateur mise à jour pendant qu'une ancienne version est ouverte** : la page de l'ancienne version ferme sa connexion à la base dès qu'une version plus récente demande à l'ouvrir (événement `versionchange` d'IndexedDB) et affiche « Nouvelle version : toucher pour recharger » ; tant qu'elle attend (événement `blocked`), la nouvelle version n'écrit rien et le dit.
- Une version du site plus ancienne (par exemple si on revient en arrière sur le code) **refuse d'écrire** par-dessus une sauvegarde d'un format plus récent qu'elle ne connaît pas, et le dit clairement. De même pour la base du navigateur : une version plus ancienne qui la trouve dans un format plus récent n'y écrit rien et affiche un message clair, jamais un écran blanc. En lecture aussi : une version qui lit un fichier ou un journal d'un format plus récent qu'elle ne connaît (par exemple le compagnon iPhone resté sur une ancienne version) n'en tire rien et affiche « Mets à jour le site », avec le bandeau de mise à jour (section 2.4).
- Les tests gardent un exemple fictif de sauvegarde de **chaque format déjà publié** : chaque migration est testée depuis tous les anciens formats, pas seulement le précédent, car mes vraies données existent dès le jalon A (section 14).

**5. Contrôles avant et après chaque envoi**
- **Avant l'envoi** : contrôle d'intégrité des données (pas de carte sans identifiant, pas de J rattaché à une ligne inexistante, pas de réponse rattachée à une question inconnue, numéros de révision cohérents). En cas d'échec : **aucun envoi**, alerte dans le pense-bête, détail dans le journal d'erreurs. Une référence vers un élément de la corbeille, ou mis de côté après une coupure, n'est pas une erreur.
- **Après l'envoi** : vérifier que le fichier reçu par Drive est bien celui envoyé (empreinte renvoyée par Drive comparée à celle calculée avant l'envoi). Sinon, nouvel envoi et alerte. Attention : le navigateur ne sait pas calculer une empreinte MD5, et Drive ne renvoie les empreintes que si on les demande dans la réponse de l'envoi. Demander l'empreinte SHA-256 du fichier (si la documentation de l'API Drive la propose) et la comparer avec celle que le navigateur calcule lui-même ; à défaut, une petite fonction MD5 intégrée au projet.
- **Alerte de sauvegarde en retard** : si aucune sauvegarde n'a réussi depuis plus de 24 h alors que je suis connecté, une alerte s'affiche dans le pense-bête (« Dernière sauvegarde il y a 2 jours »).
- **Drive plein ou refus de Drive** : les données restent en sécurité dans le navigateur, l'envoi est retenté plus tard, et un message clair me dit quoi faire.
- **Place insuffisante dans le navigateur** : vider d'abord ce qui est « recréable » (images découpées, PDF en cache), **jamais** les données « sauvegardées ».
- **Site ouvert deux fois dans le même contexte** (deux onglets Safari) : un seul écrit à la fois. Le second passe en lecture seule avec un message (« Le site est déjà ouvert dans un autre onglet »). Mécanisme : l'API Web Locks du navigateur (`navigator.locks`), qui libère le verrou toute seule si un onglet est fermé ou tué par iPadOS, jamais un simple drapeau dans le stockage, qui pourrait rester bloqué ; pour que deux copies ne s'écrasent jamais l'une l'autre.

**6. Retrouver les sauvegardes dans tous les cas**
- Les fichiers de sauvegarde portent des **propriétés** posées par le site (section 2.3), mais aussi un **nom reconnaissable** (ex. « Révision PASS — progression (stable).json.gz ») dans un dossier au nom reconnaissable. Si un jour le projet Google ou l'identifiant de connexion change, le site ne voit plus ses propriétés : il retrouve alors les sauvegardes **par leur nom**, grâce à la lecture du Drive. Cette recherche distingue toujours la version stable de la version de test (noms et sous-dossiers différents). Comme il ne peut pas modifier un fichier créé par l'ancien projet, il en crée un nouveau à côté : s'il trouve **plusieurs fichiers de sauvegarde** du même type, il prend celui qui a la **révision la plus élevée**, n'écrit que dans les siens, et me signale le doublon dans les réglages (sans jamais effacer l'ancien).
- Si le dossier de sauvegardes a été mis à la corbeille ou supprimé, le site le signale et propose de le sortir de la corbeille (Google l'y garde 30 jours) ; s'il a été supprimé pour de bon, il en recrée un, sans jamais repartir d'une base vide (verrou de démarrage, section 2.3).

**7. Google Agenda : jamais de doublon, jamais touche à mes autres événements**
- Chaque événement créé par le site (J, renfort, J éclair, bloc de révision, cours importés, mineure, tutorat, colle) porte une **étiquette privée** (version stable ou test, **type** de l'objet, identifiant de l'objet), invisible pour moi. Après une restauration, une perte des identifiants ou un bug, le site retrouve ses événements par cette étiquette : il ne crée **jamais de doublon**. Le type décide si l'événement bloque un créneau (section 10.5).
- Le site ne modifie ni ne supprime **jamais** un événement Google qu'il n'a pas créé lui-même (mes événements personnels sont intouchables).
- Si l'agenda « Révisions » a été supprimé (Google répond qu'il est introuvable ; une erreur de réseau ou de jeton ne compte jamais comme une suppression), le site le signale, en crée un nouveau et y replace les J futurs. Il ne se rabat jamais sur un autre agenda.
- Les données du site font foi : Google Agenda est un **affichage** du planning, pas sa sauvegarde. Un événement créé par le site et effacé à la main dans Google Agenda est recréé au **contrôle complet** suivant : à la première ouverture du jour et après une restauration, le site liste ses événements par leur étiquette privée, recrée ceux qui manquent et supprime ses événements **futurs** (son étiquette seulement) qui ne correspondent plus à aucun objet du site, par exemple après la restauration d'une ancienne copie ; le reste du temps, la synchronisation est différentielle (section 11.1). Pour annuler un cours, passer par « Changer ce cours » (section 10.6 bis-3).
- La version de test n'écrit que dans l'agenda « Révisions (TEST) » (point 9).

**8. Suppressions récupérables**
- Ce que je supprime à la main (flashcard, ligne du tableau de suivi, entrée du carnet, post-it, exercice, dessin) part dans une **corbeille** du site, restaurable pendant 30 jours, avant d'être vraiment effacé.
- Supprimer une ligne du tableau de suivi demande une confirmation qui dit ce qui part avec elle (« 6 J, dont 2 faits ») et ce qui est mis en sommeil (« 34 flashcards »). Ses cartes ne sont **jamais effacées** : elles se réveillent si je restaure ou rajoute le cours. La ligne et ses J partent, reviennent et sont effacés ensemble.

**9. Version de test isolée**
- La version de test (`/preview/`, section 2.1) et la version stable ont la **même origine** sur GitHub Pages, donc par défaut le même stockage local et les mêmes fichiers de sauvegarde : une version de test boguée pourrait abîmer mes vraies données. Donc, quand l'adresse est sous `/preview/` :
  - base IndexedDB séparée (ex. `revision-pass-preview`) et préfixe séparé pour tout autre stockage local ; le verrou « un seul onglet » (point 5) est propre à chaque version ;
  - **fichiers de sauvegarde Drive séparés** (ex. préfixe `preview-`, noms et sous-dossiers différents, point 6). Chaque fichier de sauvegarde porte une étiquette « stable » ou « test » dans ses propriétés Drive, vérifiée avant chaque envoi ;
  - **Google Agenda** : la version de test n'écrit que dans un agenda à part, « Révisions (TEST) », avec une étiquette privée différente (« test », avec le type d'objet, point 7), et **jamais** dans mon agenda personnel ni dans l'agenda « Révisions » : ce que la version stable écrirait dans mon agenda personnel (cours importés, tutorat, colles) va aussi dans « Révisions (TEST) » ;
  - la version de test ne pose **aucun rappel** dans Google Agenda (je les recevrais en double), et ses événements ne comptent jamais comme des événements fixes pour la version stable (section 10.5) ;
  - un bouton de la version de test **copie mes vraies données** (lecture seule de la sauvegarde stable, jamais d'écriture dedans), pour tester avec mon vrai contenu. Cette copie **efface aussitôt** les identifiants de tout ce que la version de test pourrait écrire ou supprimer : fichiers de sauvegarde, événements Google, dossier « Audio » (section 2.7), copie Drive de ma fiche perso. Elle garde ceux qu'elle ne fait que lire : archive des cours (section 6.4), images que j'ai ajoutées (section 2.3), journaux de l'iPhone. **Garde-fou** : avant toute modification ou suppression sur Drive, la version de test vérifie que le fichier concerné porte l'étiquette « test » ; une création reçoit cette étiquette dans la requête même et se fait dans un dossier étiqueté « test » (pour la copie d'essai de l'archive, section 6.4, c'est la copie créée qui est étiquetée, pas le fichier suivi). Sinon elle refuse et l'inscrit au journal d'erreurs ;
  - **quota Gemini partagé** : les deux versions utilisent la même clé, donc le même quota Google. Dans la version de test, il n'y a donc **aucun traitement Gemini automatique** (tâches du soir, imports détectés, corrigés, préparation à l'avance, voix) : seulement ce que je lance à la main pour tester, avec un plafond quotidien par modèle (20 appels par défaut, réglable ; décision du 22/12/2026, avant : 4), et un bouton de la page Diagnostic qui lance une fois, à la demande, les tâches du soir. Le budget du jour de la version stable ne voit pas ces appels : c'est pourquoi l'erreur de quota de Google fait foi pour les deux (section 2.4).

**10. Tests obligatoires**
Tests automatiques écrits à l'étape 3 pour la sauvegarde elle-même, puis **à l'étape qui code chaque fonction** (reprise d'une séance de QCM : étape 7 ; agenda sans doublon : étape 13…), et relancés à **chaque** étape :
- base vide au démarrage avec une sauvegarde sur Drive → restauration, et rien n'est écrasé ;
- recherche des sauvegardes en échec (réseau coupé, jeton expiré, mauvais compte) → le site ne crée **aucune** nouvelle sauvegarde vide et attend ;
- envoi coupé en plein milieu (contenu ou traits envoyés, progression non) → aucune donnée incohérente, l'envoi reprend ;
- fichier de sauvegarde abîmé ou incomplet → refusé, les données locales restent intactes ;
- deux contextes modifiés chacun de leur côté → conflit détecté, copie de sécurité, choix demandé ;
- deux contextes restés ouverts en même temps, sans réouverture, qui modifient chacun → le second voit le conflit avant son envoi, rien n'est écrasé ;
- un J de la version de test ne bloque jamais un créneau de la version stable, et inversement ;
- restauration d'une ancienne copie → elle reste après rechargement ;
- restauration coupée entre deux fichiers → les fichiers manquants sont renvoyés avant tout autre envoi, dans l'ordre habituel, rien n'est nettoyé ni perdu ;
- plusieurs fichiers de sauvegarde du même nom → la révision la plus élevée est choisie, rien n'est effacé ;
- perte de plus de 20 % des éléments → envoi bloqué ;
- migration depuis chacun des anciens formats publiés → aucune donnée perdue, copie « Avant la version… » créée ;
- base du navigateur d'un format plus récent ouverte par une version plus ancienne → rien n'est écrit, message clair ;
- version de test → n'écrit jamais dans les fichiers de la version stable, ni dans mon agenda personnel ou l'agenda « Révisions » ;
- après une restauration, la synchronisation de l'agenda ne crée aucun doublon et ne touche à aucun événement non créé par le site ;
- une séance de QCM interrompue reprend à la bonne question avec les bonnes réponses ;
- un type de donnée non classé (point 1) fait échouer la construction ;
- site ouvert dans deux onglets → le second ne peut pas écrire ;
- connexion à la base du navigateur perdue pendant une écriture → la base est rouverte, l'écriture refaite en entier, rien n'est perdu ni écrit deux fois (section 2.4) ;
- un fichier du Drive suivi disparaît → rien n'est supprimé dans le site et l'archive des cours prend le relais ; beaucoup de fichiers disparaissent d'un coup → rien n'est modifié, alerte (section 6.4, à l'étape 4).
Sur l'iPad, en fin d'étape 3 : effacer les données locales de la **version de test seulement**, avec le bouton « Effacer les données locales de cette version » de sa page Diagnostic (base et clés préfixées `preview-` seulement ; ce bouton n'existe pas dans la version stable), ou en supprimant son icône de l'écran d'accueil puis en la réinstallant. **Jamais** l'effacement des données de sites web dans les réglages de Safari : il viderait aussi la version stable (même origine). Puis rouvrir, vérifier que le site propose de restaurer la sauvegarde (preuve que la base était vide), puis que tout revient.

### 2.4 Contraintes techniques à respecter

**Coût : gratuit par défaut**
- Tout doit fonctionner avec des offres **gratuites** : GitHub (dépôt et Pages), projet Google Cloud gratuit (OAuth, API Drive, API Agenda), niveau gratuit de l'API Gemini.
- **Petites dépenses tolérées, seulement avec mon accord préalable** et si elles apportent un vrai bénéfice :
  - **ponctuel** : jusqu'à 2 € environ pour la conception ;
  - **récurrent** : jusqu'à 1 à 2 € par mois au maximum, Gemini compris.
- Avant toute dépense : m'expliquer ce que ça apporte, le coût estimé et l'alternative gratuite. Ne jamais activer la facturation à ma place.
- Si la facturation Google est activée un jour (par exemple pour la clé de secours de Gemini, section 2.2), le coût mensuel ne doit **pas pouvoir** dépasser 2 €, par trois barrières : facturation **prépayée, sans rechargement automatique** (le mode proposé par défaut aux nouveaux comptes dans AI Studio : une fois le crédit épuisé, les appels payants s'arrêtent ; à vérifier ce jour-là) ; **plafond mensuel du projet** réglé dans AI Studio (onglet « Spend », « Monthly spend cap »), un peu sous la limite car il peut réagir avec un léger retard ; et le plafond du site (section 2.2). Une simple alerte de budget ne suffit pas : elle prévient sans rien arrêter.
- **Interdit** sans mon accord explicite : serveur, base de données hébergée (Firebase, Supabase…), service payant, nom de domaine, abonnement, toute API autre que Google et Gemini.
- Bibliothèques : uniquement **open source et gratuites**, intégrées au projet (pas de dépendance à un service en ligne pour fonctionner).

**Intelligence artificielle : Gemini uniquement**
- Seule IA utilisée par le site : **Gemini** via l'API Gemini, avec ma clé Google AI Studio (modèles de la section 2.2). Aucun autre fournisseur d'IA n'est appelé par le site : le bouton « Approfondir dans Gemini ou Claude » (plus bas) ne fait qu'ouvrir une application que j'ai déjà, sans API ni clé.
- **Mes contenus** (vérifié en décembre 2026, conditions de l'API Gemini du 23 mars 2026) : pour un utilisateur en France (Espace économique européen), le quota gratuit suit les règles de données des services payants ; les contenus envoyés ne servent pas à améliorer les produits de Google. À relire seulement si les conditions changent. Cette règle est vérifiée pour l'API Gemini ; les conditions de données de l'API Decisions et des modèles de transcription au niveau gratuit sont **à vérifier avant** de leur envoyer du contenu de cours (étapes 8 et 28).
- **Quota gratuit** (relevé sur la page « Rate limit » de mon projet « Default Gemini Project », niveau gratuit, le 18 décembre 2026 ; à recopier de nouveau si Google les change) : **chaque modèle a ses propres limites** (tableau ci-dessous). Le quota compte les **requêtes**, pas leur taille (dans la limite des jetons par minute). Il repart à zéro à **minuit heure du Pacifique** : 9 h à Paris, mais 8 h quand les changements d'heure des deux pays sont décalés (remises à zéro du 15 au 27 mars 2027 inclus ; de même fin octobre). Le site calcule donc cette heure avec le fuseau `America/Los_Angeles`, jamais « 9 h » en dur, avec un test automatique sur ces dates et sur les 14 et 28 mars, où c'est encore 9 h. Mon abonnement Google AI Plus ne change rien à ces quotas : il ne s'applique pas à l'API. Le site est conçu pour tenir dans ce quota :
  - **ne jamais rappeler Gemini pour un contenu déjà traité** : les résultats sont gardés et sauvegardés (section 2.3) ;
  - **regrouper** ce qui peut l'être dans un même appel : toutes les entrées de carnet d'une séance ensemble, toutes les questions d'une Séance qui portent sur le même chapitre ensemble (avec la fiche de ce chapitre), une page entière par lecture de page ;
  - **n'envoyer que le nécessaire** : le chapitre concerné, pas tout le cours. Générer par chapitre, en un seul appel quand c'est possible. Les fiches vont de 4 à une cinquantaine de pages : l'écriture des flashcards est découpée d'avance par partie (jamais deux parties dans la même demande) et par morceaux de 20 pages au plus (en envoyant chaque fois seulement le recto des cartes déjà créées, contre les doublons), plutôt que d'attendre une réponse coupée. La relecture se fait en une seule fois à la fin, pour toutes les cartes écrites ; en plusieurs fois au-delà d'environ 100 cartes, ou si la réponse est coupée ou trop lente. Sans panne : 2 appels pour une partie de 20 pages au plus, 4 pour un chapitre de 3 parties, et 1 ou 2 de plus si une notion à étoiles est oubliée (décision du 22/12/2026) ;
  - **répartir** chaque tâche sur le bon modèle (tableau « Répartition des appels » ci-dessous) ;
  - **débit** : une seule file d'attente, dans l'ordre de priorité ci-dessous, qui n'envoie jamais plus de requêtes ni de jetons par minute que la limite du modèle ; les gros traitements (import initial, corrigé des Séances) y passent, espacés. Une erreur 429 précise dans son détail quelle limite est atteinte (format à vérifier dans la documentation) : limite **par minute** → nouvelle tentative après l'attente indiquée par Google dans l'erreur (`retryDelay`), sinon après une attente croissante ; limite **par jour** → ce modèle est marqué épuisé jusqu'à la prochaine remise à zéro et la tâche descend le classement (section 2.2). Le compteur du site n'est qu'une estimation : l'erreur de Google fait foi. Si la limite par minute persiste, si Google ne précise pas la limite, ou si le modèle est indisponible (surcharge, délai dépassé), il est mis de côté un moment après quelques essais espacés et la tâche descend aussi (décision du 22/12/2026). Chaque appel envoyé est compté, échecs compris, et chaque échec va au journal. Un modèle Flash-Lite n'écrit ni ne relit jamais les cartes : la génération attend un meilleur modèle (décision du 22/12/2026). Message clair (« Quota Gemini atteint, génération reprise plus tard ») ;
  - **flashcards : modèles principaux** (décision du 22/12/2026) : par défaut, seuls les modèles principaux (Gemini Helium, Gemini 4 Hydrogen) écrivent et relisent les cartes. S'ils sont indisponibles, la génération se met en pause avec deux choix : « Attendre » (par défaut, reprise automatique) ou « Continuer avec un modèle moins bon » (pour cette génération seulement, jamais Flash-Lite). Si les cartes sont écrites et que seule la relecture manque, un troisième choix, « Voir les cartes sans relecture », termine la génération : ces cartes sont marquées « À vérifier : pas relue ». **6 appels ratés au plus** par génération et par jour de quota, reprises automatiques comprises ; chaque nouvelle génération (« Refaire les cartes ») repart de zéro pour cette limite, jamais pour le compteur du quota (décision du 23/12/2026). Ensuite, le site n'attend plus le lendemain : il réessaie tout seul dans la journée, app ouverte, avec **un seul appel par heure au plus** (tous chapitres bloqués confondus), les meilleurs modèles à tour de rôle, jamais avec la clé de secours. Dès qu'un essai réussit, la génération continue ; un nouveau raté ramène à un essai par heure. Il s'arrête, jusqu'à la remise à zéro, quand il ne reste plus que **5 appels** du jour sur chaque modèle, ou quand le quota est épuisé (décision du 23/12/2026). Le message dit ce qui se passe et l'heure du prochain essai. « Réessayer » reste toujours possible (6 appels ratés de plus au plus). Une demande coupée parce que j'ai quitté l'app, ou à cause du réseau de l'iPad, est montrée comme ratée, mais ne compte pas dans ces 6. **Mauvais Wi-Fi** : les reprises automatiques s'espacent (tout de suite, puis 5, 15 et 30 min, ensuite une par demi-heure au plus), avec un seul envoi à chaque fois, même si le réseau va et vient. Une réponse coupée en route a pu entamer le quota : 6 au plus par chapitre et par jour, comptées à part, puis le site attend la remise à zéro ;
  - **ordre de priorité** dans la file d'attente : (1) ce que j'attends devant l'écran (« Expliquer », « À reformuler », entrée du carnet à valider, page Diagnostic) ; (2) les flashcards des cours du jour (génération, relecture, génération ciblée, flashcards provisoires d'anatomie) ; (3) la préparation du lendemain (texte des podcasts et mini fiches) ; (4) tout le reste, en arrière-plan ; (5) la préparation à l'avance (section 9.1), seulement avec le quota qui reste le soir ;
  - **budget du jour** : le « jour » du quota va d'une remise à zéro à la suivante (ci-dessus). À chaque ouverture et à chaque changement (génération terminée, cours ajouté, textes de podcast prêts, remise à zéro), le site recalcule, d'après le tableau de suivi, l'emploi du temps importé et le planning, combien d'appels du modèle principal il doit **réserver** pour ce qui est certain : (a) les cours du jour qui attendent leurs flashcards (environ 3 appels par cours ; pour une fiche de plus de 20 pages, 1 appel d'écriture par tranche de 20 pages, 1 de relecture par tranche de 40 pages, plus 1 ; aucun si leurs cartes ont déjà été préparées d'avance, section 9.1) ; (b) la préparation du lendemain (1 appel par cours dont le texte du podcast et la mini fiche ne sont pas encore prêts, section 7.6 ; seulement si la fonction Podcast existe et est activée, section 13.1) ; (c) une **marge de sécurité** de 2 appels (réglable) pour l'imprévu : cours ajouté au dernier moment, fiche plus longue que prévu, nouvelle tentative. Le total est le **seuil réservé**. Toute autre tâche du modèle principal (entrée du carnet, bilan de colle, carte mentale, tableau de confusions, exercice de schéma, corrigé de Séance…) ne s'en sert que si le quota restant, une fois son coût retranché, reste **au moins égal** au seuil (c'est le sens de « au-dessus du seuil réservé » dans tout ce cahier) ; sinon elle commence au niveau 2 (tableau ci-dessous). Tant que l'emploi du temps n'est pas importé ou que le tableau de suivi est vide, le site réserve 6 appels par défaut et le dit dans le compteur. Ce n'est qu'une prévision : si un cours s'ajoute en plus, l'ordre de priorité protège d'abord les flashcards du jour. Tests automatiques : 4 cours aujourd'hui sans cartes (12) + 4 cours demain (4, podcast activé) + marge (2) = seuil 18 ; avec 19 appels restants, une entrée du carnet (1 appel) reste au niveau 1 (il en reste 18) ; avec 18 restants, elle passe au niveau 2 ; un jour à 1 cours (3 + 1 + 2 = 6) avec 20 appels restants, elle reste au niveau 1 ;
  - **quota du soir** : ce qui n'est pas utilisé avant la remise à zéro est perdu. Quand les tâches du soir sont faites (section 6.4) et qu'il reste du quota **au-dessus du seuil réservé**, le site le met à profit pour la préparation à l'avance des matières stables (cartes, section 9.1, et textes de podcast, section 7.6). Comme tout le reste, elle n'avance que site ouvert, écran allumé ;
  - quand le quota du jour d'un modèle est épuisé, la tâche **descend le classement** (section 2.2) ; quand tout ce qu'elle peut utiliser est épuisé, elle **attend** le lendemain matin, sans erreur : la file d'attente est gardée et repart toute seule. Si des flashcards du jour attendent ainsi, une alerte d'information le dit dans le pense-bête (« Flashcards de Membranes : quota Gemini du jour atteint, reprise demain vers 9 h », avec l'heure calculée de la prochaine remise à zéro) ;
  - si la clé de secours existe (section 2.2) : quand le quota gratuit du modèle principal est épuisé, les tâches de priorité 1 et 2 qui partent du niveau 1 l'utilisent **avant** de descendre le classement, dans la limite de son plafond mensuel ; une fois le plafond atteint, elles descendent normalement.

Limites relevées le 18 décembre 2026 (par minute, jetons par minute, par jour) :

| Modèle | Par minute | Jetons par minute | Par jour | Rôle dans le site |
|---|---|---|---|---|
| Gemini Helium | 5 | 250 000 | 20 | principal (1er) |
| Gemini 4 Hydrogen | 5 | 250 000 | 20 | principal (2e) |
| Gemini 3.8 Flash | 5 | 250 000 | 20 | intermédiaire (1er) |
| Gemini 3.6 Flash | 5 | 250 000 | 20 | intermédiaire (2e) |
| Gemini 3 Flash | 5 | 250 000 | 20 | intermédiaire (3e) |
| Gemini 3.5 Flash-Lite | 15 | 250 000 | 500 | rapide (1er) |
| Gemini 3.1 Flash-Lite | 15 | 250 000 | 500 | rapide (2e) |
| Gemini 3.8 Flash TTS | 3 | 10 000 | 10 | voix (1er) |
| Gemini 3.8 Flash-Lite TTS | 3 | 10 000 | 10 | voix (2e) |
| Gemini 3.1 Flash TTS | 3 | 10 000 | 10 | voix (3e) |
| Gemini 2.5 Flash TTS | 3 | 10 000 | 10 | voix (4e) |
| Gemini 4 Live | illimité | 65 000 | illimité | conversation (1er) |
| Gemini 3.8 Live | illimité | 65 000 | illimité | conversation (2e) |
| Gemini Decision 2 | 200 | 50 000 | 10 000 | vérificateur (1er, à tester) |
| Gemini Decision 1 | 200 | 50 000 | 10 000 | vérificateur (2e, à tester) |
| Gemini Transcribe 1 | 30 | 100 000 | 300 | dictée |

Autres modèles du relevé, non utilisés : Gemini 2.5 Flash-Lite (20 par jour : trop peu), Gemma 4 (14 400 par jour mais 16 000 jetons par minute : trop peu pour lire une page), Gemini Embedding (1 000 par jour : piste pour une recherche plus intelligente à l'étape 27, non prévue), les autres modèles de transcription, Antigravity (outil de programmation de Google : la programmation du site reste faite par Claude Code seul, section 0). Non disponibles en gratuit : Gemini 4 Neon, Gemini 4 Carbon, Gemini 3.1 Pro, et l'ancrage Google Search pour les modèles 3 et suivants.

Répartition des appels :

| Tâche | Niveau de départ | Quand ce modèle n'a plus de quota |
|---|---|---|
| Flashcards (génération, relecture, génération ciblée, cartes préparées d'avance, flashcards provisoires de ma fiche perso), texte des podcasts et des mini fiches, exercices de schéma, pièges classiques, analyse des annales, cartes manquantes, reformulation des flashcards, surlignage d'une actualisation scannée | 1 | descend le classement, avec la mention « écrit par le modèle… » ; attend le lendemain seulement si tout est épuisé. Génération et relecture des flashcards : attendent, sauf si je touche « Continuer avec un modèle moins bon » (cartes alors marquées « à vérifier ») |
| Corrigé des Séances (première correction), écriture des QCM générés | 1 | idem |
| Deuxième correction des Séances, vérification des QCM générés | le vérificateur s'il a réussi son test (section 8.9 bis), sinon le meilleur modèle du classement **autre que l'auteur** | descend le classement, toujours un autre modèle que l'auteur ; attend |
| Entrées du carnet (section 12.1), bilan de colle (section 10.7), carte mentale (section 7.8), tableaux de confusions (section 9.10) | 1 si le quota du jour reste au-dessus du seuil réservé, sinon 2 | descend ; mention « rédigé par le modèle… » et bouton « Refaire avec le meilleur modèle » |
| « Expliquer », questions de suivi, « À reformuler », résumé de fin d'« Explique-le » | 2 | descend ; si tout est épuisé, message clair et bouton « Approfondir dans Gemini ou Claude » (ci-dessous) |
| Lecture d'une page scannée ou d'une image (bandeaux, numéros, questions, items, grilles, VRAI / FAUX, cadres, légendes des schémas), emploi du temps en secours | 3 ; la seconde tentative (« Fiabilité des réponses de Gemini » ci-dessous) se fait au niveau 1 | descend (3.1 Flash-Lite) ; attend |
| Rattachement d'une question à un chapitre (ou vérificateur, section 8.9 bis), page du cours d'un item raté, repérage des images et de leur description, raccourcissement de la fiche de dernière minute, texte des pages scannées pour la recherche | 3 | descend ; attend |

Les tâches de **volume** (lectures de pages, rattachements) commencent en bas pour ne pas user le haut du classement ; le niveau de départ de chaque type de tâche est réglable dans les réglages.

Le seuil réservé (« budget du jour », ci-dessus) vaut pour toutes les tâches de niveau 1 qui ne sont pas réservées : quand le niveau 1 descendrait sous ce seuil, elles commencent au niveau 2. Exception : la **préparation à l'avance** (cartes préparées d'avance et textes de podcast préparés plusieurs jours avant, sections 9.1 et 7.6) n'utilise que le modèle principal au-dessus du seuil ; sinon elle attend, sans descendre le classement.

Une tâche absente de ce tableau (par exemple ajoutée plus tard) y est ajoutée au moment de la coder, sur le même principe : niveau 1 pour ce que j'apprends ou lis comme du cours, niveau 2 pour ce que je demande sur le moment (explications), niveau 3 pour les extractions de volume.

- **Étape 7** : sur une question corrigée, ce bouton s'appelle **« Demander à Gemini ou Claude »** : texte (question, propositions, mes réponses, corrigé) et image s'il y en a une, par le menu de partage ; en secours, « Copier le texte ».
- **« Approfondir dans Gemini ou Claude »** (sans API, sans clé, sans quota) : sur chaque réponse de l'assistant (section 8.7) et sur « À reformuler » (section 7.5), un bouton prépare une demande que je lis dans l'application de mon choix, pour une explication plus solide ou quand le quota manque. Le site prépare un **texte** (la consigne « réponds uniquement à partir de ce passage, comme le ferait la fiche », puis la question ou le passage, et le corrigé) et, quand elle existe, une **image** de la zone ou de la question, rendue par le site à partir de la page du PDF (JPEG net, environ 1 600 px de large). Il ouvre le **menu de partage de l'iPad** avec le texte et l'image, où je choisis l'application Gemini ou Claude. En secours : « Copier le texte », « Enregistrer l'image dans Photos » (ou « Copier l'image ») et « Ouvrir Gemini » / « Ouvrir Claude » (lien web que iPadOS ouvre souvent dans l'application si elle est installée). Rien n'est enregistré par le site : la réponse se lit dans l'application, sur le moment. Le contenu ne quitte le site que quand j'appuie, et seulement vers l'application que je choisis.
  - **Contrainte Safari** : `navigator.share` avec un fichier n'accepte l'appel que **directement dans le geste** (appui), comme le renouvellement du jeton Google (partie « Google » ci-dessous). L'image est donc **préparée à l'ouverture du panneau** et gardée en mémoire ; l'appui appelle `navigator.share` tout de suite, sans attente. Tester `navigator.canShare` avec un fichier avant d'afficher le bouton ; sinon, n'afficher que les boutons de secours.
  - **À tester sur l'iPad à l'étape 11** (section 15) : si le menu de partage propose l'application Gemini et l'application Claude avec une image et du texte, et si le lien ouvre l'application plutôt que le site. Ne jamais inventer d'adresse spéciale d'application : n'utiliser que des liens web publics et le menu de partage. Si rien ne marche, me guider pour créer une fois un raccourci « Ouvrir Gemini » dans l'application Raccourcis.

- **Le site doit rester utilisable sans Gemini** (quota épuisé, pas de réseau) : seules les fonctions d'IA sont mises en attente.
- Toutes les consignes envoyées à Gemini (prompts) sont regroupées dans un seul fichier du code, faciles à relire et à modifier.
- **Fiabilité des réponses de Gemini** :
  - pour toute lecture de document (questions, grilles de réponses, légendes, emploi du temps) et pour la génération de flashcards, utiliser la **sortie structurée** de l'API Gemini (réponse en JSON imposée par un schéma), jamais du texte libre à découper ;
  - **vérifier chaque réponse** avant de l'enregistrer : schéma respecté, 5 items par question (sauf cause à effet et patron de réponses, section 8.4), lettres A à E seulement, nombre de questions cohérent avec la grille ou avec le corrigé, cadres d'image dans les limites de la page. En cas d'échec, une nouvelle tentative, puis signalement du fichier ;
  - réglages stables pour l'extraction (température basse), plus libres pour les explications et les reformulations ;
  - **réponses tronquées** : la réflexion de Gemini consomme une partie du plafond de sortie (`maxOutputTokens`). Une réponse JSON coupée est illisible. Donc : plafond de sortie élevé pour toutes les sorties structurées, réflexion faible ou désactivée pour les extractions simples (numéros, cadres, VRAI / FAUX), et si la réponse s'arrête sur la limite de longueur, **redécouper** la demande en plus petits morceaux (moins de questions ou de pages par appel) plutôt que de réessayer à l'identique ;
  - **images envoyées à Gemini** : une page (ou un cadre) par requête, jamais un PDF entier d'un coup. Chaque page est convertie en **JPEG (qualité 0,85 environ), environ 1 600 px de large**, ce qui reste lisible pour les formules, les petits indices et les légendes tout en restant léger sur le Wi-Fi de la BU. Si une page est mal lue (texte trop petit), une seconde tentative est faite en plus haute définition ;
  - un petit jeu de **tests de référence** (quelques pages de mes vrais PDF avec le résultat attendu, dans le dépôt privé de test) permet de vérifier, via la page Diagnostic, que les consignes données à Gemini marchent toujours après une modification.

**Google (Drive et Agenda)**
- Connexion côté navigateur avec Google Identity Services. L'identifiant client OAuth peut être public, mais aucun secret ne doit être dans le code. Le script de Google Identity Services vient des serveurs de Google : il est chargé en arrière-plan dès le démarrage (et de nouveau au retour du réseau), sans bloquer le site, et le client de jeton est créé aussitôt, pour être prêt avant tout appui (règle du geste ci-dessous). Hors ligne, son absence n'empêche jamais le site de démarrer ; la connexion attend le retour du réseau.
- Application Google en mode **« Test »**, avec mon compte comme seul utilisateur de test : pas de validation Google nécessaire. L'écran « application non vérifiée » est normal. Si Google redemande parfois mon accord en mode « Test », ce n'est pas un bug : la reconnexion passe par le bandeau habituel.
- **Autorisations minimales** : lecture seule sur Drive, écriture limitée aux fichiers de sauvegarde créés par le site, et sur Agenda le strict nécessaire pour lire mes événements et écrire les J, le tutorat et les cours importés. Me présenter la liste exacte des autorisations avant de configurer. Base vérifiée dans la documentation Google en décembre 2026 (la revérifier au moment de coder) : `drive.readonly`, `drive.file`, `calendar.events`, `calendar.calendarlist.readonly` (**lister mes agendas**) et `calendar.app.created` (**créer l'agenda « Révisions »** et gérer ses événements), plutôt que l'accès complet à l'agenda. Ne jamais demander plus que nécessaire.
- API Drive : prendre en charge les fichiers **partagés avec moi** (cas réel, section 6.1) et, par sécurité, les Drive partagés.
- **Jeton d'accès Google** : sans serveur, Google Identity Services ne donne pas de jeton de renouvellement. Le jeton d'accès dure **environ 1 heure**, et sur Safari iPad son renouvellement doit être déclenché par **un appui de ma part** (une fenêtre de connexion ouverte sans geste de l'utilisateur est bloquée). Donc :
  - pas de minuteur de renouvellement en arrière-plan ;
  - Safari n'ouvre une fenêtre de connexion que si elle est demandée **directement et sans attente** dans le geste (appui) : aucune opération asynchrone (lecture du stockage, `await`) avant l'appel de renouvellement. Garder donc l'expiration du jeton et l'adresse du compte lié **en mémoire**, les vérifier de façon synchrone au moment de l'appui (par exemple avec un écouteur global des clics, en phase de capture ; pas au simple contact du doigt ou du stylet, ni pendant un défilement), et appeler le renouvellement dans le même instant ;
  - le renouvellement n'a lieu **qu'une fois par heure au plus** : seulement quand il reste **moins de 10 minutes** au jeton (ou qu'il est expiré), au prochain appui que je fais dans le site (n'importe quel bouton), en profitant de ce geste, **sauf** un appui qui a lui-même besoin du geste (partager, copier, télécharger, lancer un son, « Approfondir dans Gemini ou Claude ») : la fenêtre de connexion lui volerait ce geste. On attend alors l'appui suivant. Les autres appuis ne déclenchent rien. **Jamais de renouvellement** pendant un trait d'Apple Pencil, pendant un examen blanc en cours, ni hors connexion : attendre l'appui suivant qui convient. Après un échec ou une fenêtre fermée, ne pas réessayer à chaque appui : afficher le bandeau « Session Google expirée — toucher pour reconnecter ». Puisque j'ai déjà donné mon accord, ce renouvellement doit passer sans me redemander de choisir mon compte ni de valider (option de Google Identity Services sans écran de consentement) ;
  - **plusieurs comptes Google** sont connectés dans Safari sur mon iPad. Sans précaution, Google affiche alors « Choisir un compte » à chaque renouvellement, et je risque de choisir un compte qui n'a pas accès au Drive PASS ni à l'agenda « Révisions ». Donc :
    - **première connexion** : le sélecteur de compte s'affiche normalement et je choisis mon compte. Dès le jeton reçu, le site récupère l'**adresse e-mail et l'identifiant** de ce compte avec l'API Drive (`about.get`, champ `user` : `emailAddress`, `permissionId`), ce qui **n'ajoute aucune autorisation** à celles déjà demandées. Il les enregistre et les affiche dans les réglages : « Compte lié : adresse@gmail.com », avec un bouton « Changer de compte » ;
    - **chaque renouvellement** : passer l'adresse enregistrée comme indice de compte (paramètre `login_hint` / `hint` de Google Identity Services, syntaxe exacte à vérifier dans la documentation officielle) avec l'option sans écran de consentement, pour que Google utilise directement ce compte sans afficher le sélecteur ;
    - **garde-fou** : après chaque nouveau jeton, revérifier l'identifiant du compte. S'il est identique, la file d'attente repart. S'il est différent, **aucune lecture ni écriture** sur Drive ou Agenda (pour ne jamais créer une sauvegarde vide ou des J dans le mauvais compte), et le message : « Mauvais compte Google. Reconnecte-toi avec adresse@gmail.com. » ;
  - à tester dès l'étape 2 dans l'app installée : ce que je vois au moment du renouvellement (rien, ou une fenêtre qui s'ouvre et se ferme). Si c'est gênant, me le dire et me proposer des solutions, sans en mettre une en place sans mon accord ;
  - si un appel Drive ou Agenda échoue malgré tout (erreur 401), l'opération est **mise en file d'attente** (rien n'est perdu) et un bandeau discret s'affiche : « Session Google expirée — toucher pour reconnecter ». Après reconnexion, la file repart toute seule ;
  - **erreurs passagères de Google** (403 « rate limit », 429, 500, 503, réseau coupé) : nouvelle tentative après une attente croissante, quelques fois, puis l'opération reste dans la file d'attente. Un échec de lecture ne veut **jamais** dire « absent » ou « vide » (sauvegardes : section 2.3 ; fichiers du Drive suivi : section 6.4) ;
  - tout ce qui ne demande pas Google (flashcards, QCM déjà importés, saisie) continue de marcher pendant ce temps.

**iPad et Safari**
- Cible unique : **Safari sur iPad, en paysage**, et le site ajouté à l'écran d'accueil. Éviter les fonctions web non prises en charge par Safari.
- **Risques connus à tester dès les premières étapes** :
  - la **connexion Google** depuis un site ajouté à l'écran d'accueil (mode « app ») peut mal fonctionner avec les fenêtres surgissantes sur iPad. Tester à l'étape 2. Le client de jeton de Google Identity Services ne fonctionne qu'en fenêtre surgissante : si elle échoue dans l'app installée, essayer une **connexion par redirection** (page de connexion Google puis retour sur le site), selon la méthode que la documentation Google recommande **à ce moment-là** pour une application web sans serveur (le flux par code + PKCE demande un secret client pour une application web chez Google : ne jamais mettre de secret dans le code. Le flux par redirection qui renvoie directement un jeton, `response_type=token`, est déconseillé par Google mais ne demande aucun secret : il est **acceptable en secours** s'il fonctionne encore. Ne pas passer plus d'une session à chercher mieux). Déclarer alors dans l'identifiant OAuth les deux adresses de retour autorisées (version stable et version de test, avec la barre finale). Avec l'indice de compte enregistré et un paramètre `state` aléatoire vérifié au retour. Google renvoie alors le jeton dans l'ancre de l'adresse (`#access_token=…`), au même endroit que la navigation interne (`#/cours`) : le lire, vérifier `state` et **nettoyer l'adresse avant** de démarrer la navigation du site. Vérifier aussi que le retour se fait bien **dans l'app installée** et pas dans un onglet Safari (stockages séparés). En dernier recours, utiliser le site dans un onglet Safari ;
  - iPadOS **met en pause** un site passé en arrière-plan : un import long (lecture par Gemini, génération de flashcards) s'arrête quand je quitte l'app. Il doit **reprendre là où il s'était arrêté** à la réouverture, sans rien perdre ni refaire ;
  - le site ouvert **dans un onglet Safari** et le site **ajouté à l'écran d'accueil** ont des stockages locaux **séparés** (deux bases différentes). Toujours tester dans le même contexte (l'icône de l'écran d'accueil, sauf si la connexion Google y échoue), et me le rappeler dans les vérifications des étapes 1 à 3. Si je change de contexte, mes données reviennent par la sauvegarde Drive ;
  - **mémoire des `<canvas>`** limitée sur Safari iPad, **même sur mon iPad à 12 Go** (la limite vient de Safari, pas de l'appareil) : rendre et découper beaucoup de pages d'un coup peut faire recharger la page brutalement. Découper les pages **une par une**, libérer chaque canvas juste après usage (`canvas.width = 0; canvas.height = 0`), chaque image intermédiaire (`ImageBitmap`, avec `close()`) et chaque page pdf.js (`page.cleanup()`), ne jamais garder en mémoire plus de quelques pages rendues ;
  - les **images découpées** (questions de biostatistique et de biophysique, schémas, corrigés) sont gardées dans un **cache local** dédié (IndexedDB) pour ne pas être redécoupées à chaque affichage. Ce cache n'est **jamais** envoyé dans la sauvegarde Drive (section 2.3) : s'il est perdu, les images sont redécoupées à partir des cadres enregistrés ;
  - **actions qui exigent un appui** : Safari n'autorise le menu de partage (`navigator.share`), l'écriture dans le presse-papiers (`navigator.clipboard.writeText` : « Copier », « Signaler un problème ») et le lancement d'un son que **directement dans le geste**, sans attente avant l'appel (lecture du stockage, `await`). Ce qu'il faut partager ou copier est donc préparé avant l'appui (même règle que le renouvellement du jeton Google, partie « Google ») ;
  - la **base du navigateur (IndexedDB)** a connu sur Safari un bug où sa connexion est perdue après un passage en arrière-plan (message du type « Connection to Indexed Database server lost »), et rien ne garantit qu'il a disparu. Parade, peu coûteuse : une opération sur la base qui échoue pour cette raison rouvre la base et refait l'opération **en entier** (une écriture en un bloc ne peut ni se perdre ni s'appliquer deux fois), avec un test automatique qui simule cette perte, dès l'étape 3.
- Lecteur PDF : **pdf.js** (Mozilla), intégré au projet.
- GitHub Pages sert le site depuis un sous-dossier (`/<nom-du-dépôt>/`) : utiliser uniquement des **chemins relatifs** (worker de pdf.js, dossiers `cmaps` et `standard_fonts`, police Inter, icônes). Le service worker met en cache, dès l'installation, tout ce qu'il faut pour ouvrir un PDF et afficher le site **hors ligne** (worker pdf.js, `cmaps`, `standard_fonts`, dossier `wasm` des versions récentes de pdf.js, utile à certains PDF scannés, polices). La mise en cache se fait par morceaux : d'abord le minimum pour ouvrir le site (code, worker pdf.js, police), puis le reste petit à petit, pour qu'une coupure du Wi-Fi n'empêche jamais toute l'installation. Il ne met **jamais** en cache les appels aux API de Google et de Gemini (toujours le réseau) : les PDF et les images découpées ont leurs propres caches (section 2.3 bis, point 1).
- **Mises à jour du site sur l'iPad** : une app installée peut continuer à afficher l'ancienne version gardée en cache. Donc, au lancement et au retour au premier plan, le site vérifie s'il existe une nouvelle version publiée, et affiche alors un petit bandeau « Nouvelle version disponible — toucher pour mettre à jour ». Il ne se recharge **jamais tout seul**, et jamais pendant un examen, un dessin ou une séance en cours. Le numéro et la date de la version installée sont visibles dans les réglages.
- Pas de notifications push : les alertes passent par le pense-bête.

**Langue et formats**
- Interface entièrement **en français**.
- Fuseau Europe/Paris, dates au format français (16/12/2026), heures sur 24 h, virgule décimale (14,5/20).
- **Heure d'été** (dimanche 28 mars 2027) : ne jamais écrire de décalage horaire en dur (`+01:00`). Pour Google Agenda, envoyer l'heure locale avec `"timeZone": "Europe/Paris"`. Tout horodatage enregistré est en temps universel (millisecondes) ; l'heure de Paris sert seulement à l'affichage et au découpage en jours. Les calculs de dates et de durées passent par le fuseau, dans un seul module de `domain/` (fonctions testées pour le jour à Paris et pour la prochaine remise à zéro du quota Gemini, section 2.4), avec un test automatique sur la semaine du changement d'heure ; ailleurs, aucune lecture directe de l'heure locale (`getHours()` et semblables).

**Fiabilité**
- **Ne jamais perdre de données** : sauvegarde Drive automatique (section 2.3), boutons « Exporter mes données » (fichier JSON, images comprises) et « Importer mes données » dans les réglages. Un import suit exactement les règles d'une restauration (copie de sécurité d'abord, vérifications, section 2.3).
- Les calculs sensibles (barème, notes sur 20, pénalités, score de maîtrise, intervalles, placement des J) sont écrits comme des fonctions isolées, avec des **tests automatiques** sur des données inventées.
- Une erreur de lecture d'un PDF n'arrête pas l'import des autres fichiers : le fichier est signalé et passé.

**Code**
- Code simple et lisible, commentaires en français.
- Pas de réécriture complète d'une partie qui marche sans me le demander.
- **Contenu venu d'ailleurs** : les PDF viennent d'un dossier partagé par un autre étudiant, et les réponses de Gemini ne sont pas maîtrisées. Un contenu piégé ne doit jamais pouvoir lire ma clé Gemini ni mon jeton Google. Donc :
  - tout texte venu d'un PDF, de Gemini, du Drive ou d'un fichier importé s'affiche **comme du texte** (`textContent`), jamais injecté comme du HTML (`innerHTML`) ; les formules passent par un moteur qui n'exécute rien (par exemple KaTeX, sans l'option `trust`) ; la mise en forme simple des réponses de Gemini (gras, listes) est rendue par un petit convertisseur qui crée les éléments un par un, sans jamais interpréter de HTML ;
  - pdf.js en version 4.2.67 ou plus récente (une faille de 2024, CVE-2024-4367, permettait à un PDF piégé d'exécuter du code), avec l'option `isEvalSupported: false` ;
  - une politique de sécurité du contenu, en balise `<meta http-equiv="Content-Security-Policy">` (GitHub Pages ne permet pas les en-têtes), qui n'autorise que les scripts du site et de Google Identity Services, et les connexions vers les API de Google (directive `connect-src`, avec l'adresse WebSocket `wss://generativelanguage.googleapis.com` de l'API Live, section 7.7, écrite explicitement). Prévoir aussi `'wasm-unsafe-eval'` dans `script-src` (décodeurs d'images de pdf.js pour certains PDF scannés), `worker-src 'self' blob:`, `img-src 'self' blob: data:`, `media-src 'self' blob:` et `font-src 'self' data:` (KaTeX, polices). Si elle bloque une fonction prévue, ouvrir la règle pour cette seule source, jamais supprimer la politique. Comme les tests simulent Google et Gemini, une source oubliée ne se verrait sinon que sur l'iPad : un **test automatique** lit la politique de `index.html` et vérifie que chaque adresse appelée par un service (Drive, Agenda, Gemini, y compris la connexion en direct d'« Explique-le », Google Identity Services) y est autorisée, ainsi que les images et l'audio créés par le site (`blob:`) et le worker de pdf.js. Toute nouvelle adresse ajoutée à un service doit faire passer ce test.

### 2.5 Modèle de données (indicatif)
Claude Code peut l'adapter, mais ces objets et leurs liens doivent exister :
- **Matière** : nom, coefficient, profil, couleur, dossiers Drive associés, règles d'import.
- **Chapitre** : matière, nom, profil (biophysique), parties.
- **Partie / fichier de cours** : chapitre, fichier Drive (id, empreinte), copie d'archive (section 6.4), édition, plage de pages ajoutée par la partie (fichiers cumulatifs, section 6.5 bis), passages ajoutés/retirés.
- **Renvoi de page** (partout où une page de fiche est citée : source d'une carte, page du cours d'un item, carnet, élément attendu ; les annotations et les marques suivent leurs propres règles, section 7.5) : fichier, édition, page et court extrait du texte de la page (section 6.6).
- **Question** : matière, chapitre, source (SupMédical, CAPEC, QCM sup, Séance SupMédical, examen blanc SupMédical), année et numéro d'origine, type (multiple, unique, cause à effet, patron de réponses), annulée oui/non, données communes éventuelles, image ou cadre découpé, mode de lecture (texte ou Gemini), **source de la correction** (officielle, CAPEC, générée par IA, saisie par moi), 5 **items** (texte, vrai/faux, explication, sûr / incertain).
- **Réponse** : question, date, items cochés, items « hésitant », note, séance d'appartenance.
- **Exercice de schéma** : fond de schéma, consigne, éléments attendus (avec page de la fiche), schéma modèle, date de génération.
- **Dessin** : fond de schéma, EBC ou exercice concerné, traits (coordonnées normalisées 0-1, couleur, épaisseur), date, éléments cochés justes à la correction.
- **Séance de QCM / examen** : type, matière, chapitres, durée, pauses, dépassement, note brute, note avec pénalité.
- **Flashcard** : chapitre et partie, paquet, recto, verso, source (page, étoiles, F), niveau de détail (1, 2 ou 3), statut (active, provisoire, préparée d'avance, archivée), édition de la fiche utilisée pour la génération, versions de formulation, niveau de maîtrise, prochaine date, historique.
- **Ligne du tableau de suivi** : chapitre, version du cours (biostatistique, section 6.1 ter), partie et plage de pages, difficulté, durée du CM, date du CM, statut (« En attente de la fiche » en anatomie, fiche perso importée).
- **J** : ligne, rang (J0…J30, rattrapage, éclair), date prévue (principal), date prévue (adaptatif), statut, ressenti, durée réelle.
- **Événement** : source (Google Agenda, emploi du temps importé, tutorat), matière, horaires, colle avec ses chapitres (ses résultats : voir « Colle »), identifiant de l'événement Google et étiquette privée (section 2.3 bis).
- **Entrée de carnet** : matière, chapitre, texte, source (item, flashcard, colle), date.
- **Alerte** : type (automatique / post-it), texte, date facultative, ordre, condition de disparition (automatique) ou date à laquelle je l'ai cochée (post-it).
- **Colle** : matière, numéro, date, événement d'agenda (facultatif : une colle peut exister sans), mes résultats, résultats complets par ID, statistiques de la promo, bilan.
- **Session en cours** : séance de QCM, examen ou séance de flashcards interrompue, pour la reprendre (section 2.3 bis).
- **Réglages**, **historique des sauvegardes** (avec le numéro de format) et **corbeille** (section 2.3 bis).

### 2.6 Hors ligne
- Les PDF déjà ouverts, les flashcards et les QCM déjà importés restent utilisables sans connexion (Wi-Fi de la BU instable).
- Les réponses faites hors ligne sont synchronisées au retour de la connexion.
- L'annotation et les marques marchent sans réseau (section 7.5) ; une demande « À reformuler » attend le retour de la connexion. Les podcasts déjà préparés s'écoutent sans réseau.
- La recherche, le calcul mental et les cartes audio déjà préparées marchent aussi sans réseau ; « Explique-le » et toute génération par Gemini demandent Internet.
- Les fonctions qui demandent Internet (Gemini, Drive, Agenda) affichent un message clair si la connexion manque.

### 2.7 iPhone : compagnon pour les flashcards et l'audio
- Le **même site**, ouvert sur mon iPhone (ajouté à l'écran d'accueil), passe en **mode compagnon** : un affichage **portrait** simple, limité à :
  - les **flashcards** : cartes dues par matière, et cartes de la tâche « Flashcards » des J du jour ;
  - l'**écoute** des podcasts (section 7.6) et de l'audio du trajet (section 9.11).
  Tout le reste (import, génération, QCM, planning, réglages, modification des cartes) se fait sur l'iPad. Pas de Gemini sur l'iPhone : la clé reste sur l'iPad.
- **Rôle choisi, jamais deviné** : au premier lancement sur l'iPhone, le site propose « Compagnon iPhone » (d'office sur un petit écran) et je confirme. En mode compagnon : ni assistant de premier lancement, ni import, ni écriture d'une sauvegarde. Même si aucune sauvegarde n'est trouvée, l'iPhone n'en crée jamais.
- **Connexion** : le même compte Google, avec le même garde-fou de compte (section 2.4). Base locale séparée de celle de l'iPad.
- **Synchronisation sans risque** (le point le plus important) :
  - l'iPhone **n'écrit jamais** dans les fichiers de sauvegarde de l'iPad : il les lit seulement, pour savoir quelles cartes sont dues. Il lit la progression puis le contenu, et vérifie que le contenu est au moins à la version qu'indique la progression et que les deux portent le même identifiant de restauration (section 2.3) ; sinon il relit les deux un peu plus tard, sans rien afficher d'incohérent ;
  - chaque révision faite sur l'iPhone est un **événement** (identifiant unique, carte, niveau donné, date et heure) ajouté au **journal de cette installation**, un fichier à part dans le dossier de sauvegardes du Drive (un journal par installation : si j'ouvre le compagnon à la fois dans Safari et dans l'app de l'iPhone, chacun a le sien, pour que deux écritures ne s'écrasent jamais). Il est envoyé après chaque carte quand il y a du réseau, sinon gardé sur l'iPhone et envoyé au retour de la connexion (métro). Un compteur « 12 révisions en attente d'envoi » reste visible tant que tout n'est pas parti ;
  - sur l'iPhone, l'état de chaque carte = la progression lue sur Drive, plus les événements de son propre journal que l'iPad n'a pas encore intégrés (postérieurs au « dernier événement intégré » de ce journal, enregistré dans la progression, section 2.3). Ainsi, une carte que je viens de réviser sur l'iPhone ne redevient pas due quand il relit la progression ;
  - l'iPad lit ces journaux à chaque ouverture et à chaque sauvegarde, puis **intègre** les événements : l'état de chaque carte est recalculé à partir de son historique complet, révisions de l'iPhone comprises, dans l'ordre chronologique (historique et valeurs calculées sont séparés, section 2.3 bis). Un événement déjà intégré est reconnu par son identifiant et n'est jamais appliqué deux fois ;
  - chaque journal garde les événements des **30 derniers jours**, même intégrés : après une restauration de l'iPad, ceux qui manquent sont réintégrés ;
  - une même carte révisée sur les deux appareils : les deux révisions comptent, dans l'ordre de leurs heures (enregistrées en temps universel, en millisecondes, jamais en heure locale : un changement d'heure ne doit jamais inverser l'ordre) ;
  - sur l'iPhone, un seul bouton en plus des niveaux : **« À corriger sur l'iPad »**, qui ajoute une alerte au pense-bête de l'iPad. Aucune modification de carte sur l'iPhone.
- **Images** : les cartes avec image (schémas, photos, section 9.2 bis) sont préparées sur l'iPhone à partir des PDF du Drive quand j'appuie sur « Préparer les images » : Safari ne sait pas si l'iPhone est en Wi-Fi ou en 4G, c'est donc moi qui choisis le moment (à la maison, par exemple). Une carte dont l'image n'est pas prête est gardée pour plus tard, jamais affichée sans son image.
- **Audio** : l'iPad dépose les fichiers audio du jour et du lendemain dans un dossier « Audio » du dossier de sauvegardes (créé par le site, jamais plus de 2 jours de fichiers), et l'iPhone les télécharge quand j'appuie sur « Télécharger l'audio » (même raison), pour les écouter sans réseau. Les images que j'ai ajoutées moi-même sont lues dans leurs fichiers de sauvegarde (section 2.3).
- Les flashcards d'un J faites sur l'iPhone cochent la tâche sur l'iPad à l'intégration, et le J est validé si toutes ses tâches sont faites (section 10.2).
- **Tests obligatoires**, en plus de ceux de la section 2.3 bis : révisions hors ligne puis envoi ; double intégration impossible ; même carte révisée sur les deux appareils ; restauration de l'iPad avec des événements en attente ; iPhone qui perd ses données avant l'envoi (le compteur l'avait signalé) ; deux installations du compagnon qui envoient en même temps ; aucune sauvegarde trouvée sur l'iPhone, et rien n'est créé ; une carte révisée sur l'iPhone ne redevient pas due quand il relit une progression qui ne l'a pas encore intégrée.

---

## 3. Matières du S2 (filière médecine)

Source : règlement des études PASS 2026-2027, Université de Lille.

| Matière (UE) | Épreuve réelle | Coef | Profil |
|---|---|---|---|
| Biomarqueurs et génétique moléculaire (UE 2.1) | 25 QCM, 1 h | 4 | Cours |
| Biostatistiques (UE 2.2) | 20 QCM, 1 h 15 | 4 | Méthode |
| Biophysique appliquée / physiologie (UE 2.3) | 20 QCM, 1 h | 4 | Par chapitre (voir ci-dessous) |
| Biologie de la reproduction – Embryologie (UE 2.4) | 20 QCM, 1 h | 4 | Cours |
| Biologie cellulaire approfondie (UE 2.5) | 20 QCM, 1 h | 4 | Cours |
| Anatomie abdomen, petit bassin et organes génitaux | 1 schéma + 10 QCM, 45 min | 10/3 | Anatomie |
| Anatomie paroi du tronc, membre scapulaire, membre pelvien | 1 schéma + 20 QCM, 1 h | 10/3 | Anatomie |
| Anatomie tête et cou | 1 schéma + 20 QCM, 1 h | 10/3 | Anatomie |

- Les 3 anatomies forment l'UE 3.1 « Sciences médicales » (coefficient 10). Sa note est la moyenne non pondérée des 3, d'où 10/3 chacune. Garder la valeur exacte 10/3 dans les calculs.
- **Note d'une matière d'anatomie = 70 % QCM + 30 % schéma.**
- Noms affichés courts : « Biostatistique », « Biophysique », etc.
- Biophysique appliquée / physiologie : le profil se règle **par chapitre** (Méthode pour la biophysique, Cours pour la physiologie).
- Hors du programme de révision : mineure « Sciences du médicament » (BCC-4, son examen est après le concours ; seuls ses cours du vendredi sont importés dans l'agenda, section 10.6 bis-2), UE 2.7 préparation à l'oral, UE médicaments.
- Dans l'onglet Cours, la matière 2.4 est séparée en **deux sections** (Biologie de la reproduction / Embryologie). Elle garde **une seule moyenne** et un seul coefficient.
- L'ordre des épreuves sur les 3 jours n'est pas pris en compte : il peut changer jusqu'à la veille. Un champ facultatif dans les réglages permet de l'indiquer s'il est connu.

### Durées pour les examens blancs
- Calcul au prorata du vrai examen.
  - Exemple, biostatistique : 1 h 15 pour 20 QCM, soit 3 min 45 par question.
- Anatomie : environ **1 min 30 par QCM** et **30 min pour le schéma**. C'est une estimation tirée des durées officielles (45 min pour 10 QCM, 1 h pour 20). [À PRÉCISER si besoin]

---

## 4. Interface globale

### 4.1 Style
- **Refonte du style** (décision de l'utilisateur, 26/12/2026) : elle remplace les couleurs et la police de la maquette. Le détail (niveaux, matières, icônes, boutons, coins, zones de toucher) est dans `docs/style.md`, qui fait foi pour l'aspect.
- **Thème sombre** : fond bleu nuit très foncé (pas de noir pur), texte clair (pas de blanc pur).
- Sobre et épuré : une chose principale par écran, presque pas de phrases.
- **Couleur d'accent : bleu clair**, réservée à ce qui demande mon attention (J à faire, J en retard, nouveauté) et à ce qui est choisi. **Plus d'orange.**
- **Vert et rouge** réservés aux corrections (juste / faux) et à la suppression, avec une seule exception : la couleur des lignes du tableau de suivi (section 10.1). Exceptions déjà décidées, gardées : le bouton vert qui confirme un import, le bouton rouge foncé qui efface tout.
- Valeurs de référence :

| Rôle | Couleur |
|---|---|
| Fond de page | #0B0F1C (barre du bas #10162A) |
| Grand bloc | #141A2C, bord #242D48 |
| Bloc intérieur et flashcard | #1B2740, bord #33446A |
| Petite fenêtre | #1A2138, bord #3A4674, ombre 0 18px 50px #000000B3 |
| Texte principal | #E8EBF5 (titres #F5F7FD) |
| Texte secondaire | #9AA5C0 sur la page, #A9B3CC dans un grand bloc, #BCC5DD dans un bloc intérieur |
| Accent | #8FDCFF (fond #1C3148, texte #C4EDFF) |
| Juste | #3DDC84 (fond #12372A, texte #A5F3C6) |
| Faux, suppression | #FF5C6C (fond #441824, texte #FFC0C7) |

- Police : **Inter** (licence libre, fichiers intégrés au projet pour le hors ligne, paquet `@fontsource/inter` ; seulement les graisses 400, 500, 600 et 700 et les caractères latins avec accents, pour rester léger).
- Coins arrondis : 12 px pour un bouton, 14 pour un bloc intérieur, 18 pour un grand bloc, 24 pour une flashcard. Pas d'emoji dans l'interface.
- **Dégradé et lueur** : permis pour le **seul bouton principal**, un par écran, et nulle part ailleurs.
- **Pas l'allure d'un site fait à la chaîne** : le site doit ressembler à un outil de travail personnel, pensé pour mes révisions, et non au gabarit qu'on retrouve sur la plupart des sites générés par IA. Concrètement :
  - **à éviter** : dégradés et lueurs (sauf le bouton principal), effet de verre flouté, ombres portées marquées (sauf la flashcard et la petite fenêtre), texte en dégradé, icône d'étincelles ou de baguette magique pour les fonctions d'IA (les boutons de Gemini disent ce qu'ils font, en mots : « Expliquer », « À reformuler »), grilles de cartes toutes identiques, cartes dans des cartes, badges en pilule partout, grands titres centrés façon page d'accueil, couleurs vives en dehors de l'accent, des icônes des outils et des matières, et du vert et du rouge des corrections ;
  - **à faire** : une mise en page dense et lisible, l'information d'abord, plus proche d'un agenda papier bien tenu que d'un tableau de bord commercial ; des séparations par filets fins plutôt que par des boîtes ; les couleurs des matières (section 11.3) comme principaux repères visuels ; des chiffres alignés (`font-variant-numeric: tabular-nums`) pour les notes, les scores et les minuteurs ; des icônes fines, peu nombreuses, toutes du même jeu (open source, intégré au projet) ;
  - **les textes** : courts, en français naturel, sans slogans (« Boostez vos révisions ! ») ni messages d'encouragement automatiques ;
  - `docs/style.md` donne la base. La compétence `frontend-design` sert à soigner les détails dans ce cadre, sans changer de style ;
  - **contrôle** : à l'étape 1, puis à l'étape 19, Claude Code compare ses captures d'écran à cette liste et corrige ce qui fait « gabarit ».

### 4.2 Animations
- Dans les réglages, un **niveau général** à 3 crans :
  - **Statiques** : tout apparaît immédiatement, sans transition ;
  - **Discrètes** : fondus courts, environ 150 ms ;
  - **Fluides** (par défaut) : glissements et transitions, environ 250 ms.
- En dessous, un **interrupteur par élément** : changement d'onglet, ouverture des panneaux, glissement des jours, correction des QCM.
- Un petit **aperçu** (bouton « Tester ») montre la transition choisie.
- **Exception : les flashcards sont toujours animées** (retournement de la carte), quel que soit le réglage. Ce n'est pas désactivable dans le site.
- Si l'option « Réduire les animations » de l'iPad est activée, le site passe en statique, sauf le retournement des flashcards, remplacé par un fondu rapide.

### 4.3 Navigation
- **Barre fine fixée en bas**, visible sur toutes les pages (sauf en mode concentration, section 10.6 quinquies), avec 8 boutons (petite icône + nom) :
  **Accueil · Planning · Agenda · Cours · Flashcards · QCM · Carnet · Moyennes**
- Dans une fenêtre de moins d'environ 1000 points de large, les noms des boutons disparaissent (icônes seules) pour que tout tienne sur une ligne.
- En mode app (écran d'accueil), la barre et les bords de l'écran tiennent compte des **marges de sécurité** de l'iPad (`viewport-fit=cover` et `env(safe-area-inset-bottom)`) : rien n'est caché sous la barre d'accueil du système.
- Le bouton de réglages (icône à curseurs) est en haut à droite de l'Accueil ; il donne accès aux **Réglages** (section 13). Dans l'en-tête de Cours, Flashcards et Planning, le même bouton ouvre la rubrique utile (Mes cours et le Drive, Flashcards, Planning et horaires). Les onglets encore vides n'en ont pas.

### 4.4 Recherche globale
- Une icône de loupe, à côté de l'engrenage, ouvre la recherche. Je tape « membrane basale » et le site trouve tout ce qui en parle, rangé par type : pages de fiches (avec un extrait), flashcards, questions (annales, QCM sup, Séances, QCM générés), carnet (erreurs et révision), mes moyens mnémotechniques.
- Un résultat s'ouvre à l'endroit exact : la fiche à la bonne page avec le mot surligné, la carte, la question.
- Recherche sans accents ni majuscules, tolérante au pluriel, avec des filtres par matière et par type.
- Index local (bibliothèque open source, par exemple MiniSearch), mis à jour à chaque import : la recherche marche **hors ligne** et répond tout de suite.
- Pages scannées : leur texte est obtenu une seule fois par Gemini (modèle rapide), quand le quota le permet, puis enregistré. En attendant, elles sont signalées « pas encore cherchables ».

---

## 5. Accueil

Écran découpé en 3 zones.

### 5.1 Moitié gauche : agenda du jour
- **Fait à l'étape 15** (02/01/2027, [notice](notice/etape-15-accueil.md), qui l'emporte sur les puces ci-dessous) : l'agenda montre le même contenu que l'onglet Agenda, jamais avant aujourd'hui ; toucher un bloc ouvre le Planning sur ce jour ; le doigt glissé change de jour (pas le trackpad ni le curseur).
- Vue « jour » façon Google Agenda : colonne d'heures, avec tous mes événements Google Agenda (CM, TD, tutorat, pauses) et les J placés sur des créneaux horaires. Même code couleur par matière que l'onglet Agenda (section 11.3).
- Flèches **‹ ›** autour de la date pour changer de jour, bouton **« Aujourd'hui »**.
- **Glisser pour changer de jour** : glissement horizontal au doigt ou à l'Apple Pencil, glissement à deux doigts sur le trackpad, ou cliquer-glisser avec le curseur. Le jour suit le mouvement, puis se cale sur le jour précédent ou suivant.
- Un clic sur un J ouvre sa **fiche de J** (section 10.3).
- L'agenda affiché est celui choisi dans le réglage « Agenda suivi » (section 11.2).

### 5.2 En haut à droite : bloc « Ma journée »
- **Fait à l'étape 15** : grand bloc (travail commencé, puis de maintenant, puis le prochain ; jamais un J prévu), trois petits blocs (Mes J, cartes à revoir, jours avant le 3 mai et une barre par matière). **Réouverture après 10 minutes ou plus** sans avoir vu le site : on arrive sur l'accueil (sauf séance, fiche, fenêtre ou texte pas enregistré).
- **Prochaine tâche**, en grand, avec un bouton « Commencer ».
  - Exemple : « 14 h 45 · J7 Cytosquelette · 1 h ».
  - Le bouton ouvre directement les bonnes flashcards ou le bon QCM.
- **Progression du jour** : barre « 3 J faits sur 5 », et temps de révision restant prévu.
- **Flashcards dues aujourd'hui** : nombre, et bouton qui lance le paquet par matière.
- **Compte à rebours** : « J-138 avant le 3 mai ».
- **Pastilles** : une rangée de 8 petits points discrets, un par matière, colorés selon le score de maîtrise moyen.
- Ce bloc reste toujours sur aujourd'hui, même si on change de jour à gauche.

### 5.3 En bas à droite : pense-bête
- **Fait à l'étape 15** : notes (140 signes, 3 par ligne), alertes dans cet ordre : sauvegarde, colle de demain, cours de demain (dès 18 h), niveau manquant, cours à compléter, J sans place, J commencé pas fini (dès 20 h 30) ; 3 sur l'accueil. **Pas de saisie des J à 20 h 30 sur l'accueil** (remplace la dernière puce). **Remis à plus tard** : le minuteur affiché pendant un J et la rubrique « Fonctions par onglet » (section 13.1).
- **Alertes automatiques**, qui disparaissent seules quand le problème est réglé :
  - J prévu non validé ;
  - flashcards en retard ;
  - actualisation de cours (avec résumé, voir section 6.6) ;
  - J impossible à placer dans la journée ;
  - bilan du dimanche (section 12.3) ;
  - cours du jour à ajouter au tableau de suivi (section 10.6 ter) ;
  - rapport « veille de colle » (section 10.6 quater) ;
  - et les autres alertes prévues ailleurs dans ce document (nouvel examen blanc, fiche à confirmer, emploi du temps réimporté, fiche d'anatomie arrivée…).
- **Post-it (alertes manuelles)** : bouton « + », texte libre (« Refaire le QCM membranes », « Demander la correction de la séance 5 »), **date facultative**.
  - Un post-it **ne disparaît jamais tout seul** : il reste jusqu'à ce que je le coche comme fait. Une date dépassée le passe en couleur d'accent, sans le retirer.
  - Je peux le modifier, et le glisser pour changer l'ordre.
  - Un post-it coché part dans une liste « Faits » (dans le panneau complet), d'où je peux le restaurer pendant 30 jours.
- **Affichage sur l'accueil** : le bloc reste compact.
  - **Mes post-it** en premier, **toujours tous visibles** (les alertes automatiques ne les cachent jamais). S'il y en a beaucoup, le bloc défile.
  - En dessous, seulement les **3 alertes automatiques les plus urgentes**, puis une ligne « + 4 autres ». Ordre d'urgence : (1) sauvegarde en échec, (2) cours du jour à ajouter (pendant sa fenêtre, section 10.6 ter), (3) J impossible à placer et J en retard, (4) flashcards en retard, (5) veille de colle, (6) bilan du dimanche, (7) actualisations et informations. Les alertes du même type sont regroupées (« 4 J en retard »).
- **Panneau complet** : un clic sur le pense-bête (ou sur « + 4 autres ») ouvre un panneau avec **toutes** les alertes automatiques, classées par type, mes post-it, et la liste « Faits ».
- Une alerte automatique d'information (bilan, rapport, fiche arrivée, nouvel examen blanc) disparaît dès que je l'ai ouverte, et sinon d'elle-même le lendemain. Les autres disparaissent quand le problème est réglé.
- **Pas d'alerte** pour l'arrivée d'une nouvelle vidéo.
- **À partir de 20 h 30** (heure de l'iPad), ce bloc affiche la **saisie des J du jour** (section 10.2), jusqu'à 4 h du matin, comme le reste du site. Un petit bouton permet de revenir aux notifications.

### 5.4 Échauffement à l'ouverture
- À la **première ouverture de la journée**, une carte due (de préférence ✪ ou « Tombe à l'examen ») s'affiche avant l'accueil, avec les boutons de niveau habituels. Une seule carte, environ 30 secondes, puis l'accueil.
- Jamais quand un examen ou une séance est à reprendre, ni pendant une période sans J.

---

## 6. Synchronisation avec Google Drive

### 6.1 Dossiers suivis
- Le Drive est un **dossier partagé avec moi** (onglet « Partagés » de Google Drive, propriétaire : un autre étudiant), et non un Drive partagé d'organisation. Il contient beaucoup de dossiers inutiles (anciennes années, autres prépas, mineures).
- Conséquence technique : les fichiers sont des fichiers « partagés avec moi ». Les lister par **identifiant de dossier parent**, sous-dossiers compris, en suivant **toutes les pages de résultats** de l'API (une liste s'arrête sinon à la première page), en retenant les dossiers déjà visités, pour qu'un raccourci vers un dossier parent ne fasse jamais tourner la lecture en boucle. La vérification quotidienne est décrite en section 6.4.
- Dans les réglages, je choisis les dossiers à suivre en **collant le lien** du dossier (le sélecteur visuel de Google Drive seulement s'il ne demande ni clé ni autorisation de plus). Tout le reste est ignoré.
- **Arborescence vérifiée** (enregistrement d'écran du 16/12/2026, noms exacts) :

| Usage | Chemin |
|---|---|
| **Actualisations** (année en cours, dossier S2 encore vide) | `Drive PASS 2026/2027 / PREPA 2026-2027 / … / S2 / [Matière]` |
| **Base de départ** (année précédente, SupMédical) | `Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Supmed / S2 / [Matière]` |
| **Annales complètes** (CAPEC) | `Drive PASS 2026/2027 / PREPA AVANT 2026-2027 / PREPA 2025-2026 / Cappec 25-26 / S2 / [Matière] / ACC` |

- **Seuls deux dossiers d'année sont utilisés** : `PREPA 2026-2027` (année en cours) et `PREPA 2025-2026` (année précédente), avec **une seule exception** : le dossier de biostatistique de 2024-2025 (section 6.1 ter). Tous les autres (le reste de `PREPA 2024-2025`, `PREPA 2023-2024`, `PREPA 2022-2023`, `PREPA 2021-2022`, `PREPA 2020-2021`) sont ignorés. Les annales des années 2021 à 2025 viennent quand même, puisqu'elles sont **contenues** dans les annales classées et les sujets CAPEC de ces deux dossiers.
- À ignorer aussi : `Galien` (autre prépa), `Ressources étudiants`, `Mineures`, `Correction S`, `Correction L`, `Annales CORPO`.
- **Dossiers de matières**, côté Supmed : `Médicaments et produits de santé`, `Biologie de la reproduction`, `Unité foeto-placentaire`, `Biologie cellulaire approfondie`, `Module kiné`, `Dents & milieu buccal`, `Anatomie par module`, `Biostatistiques`, `Biophysique appliquée/Physiologie`, `Biomarqueurs & Génétique`. Côté Cappec, les noms **diffèrent** : `Biophysique appliquée`, `Biologie moléculaire` (= Biomarqueurs et génétique moléculaire), et pas de dossier séparé pour l'unité foeto-placentaire.
- Dans les réglages, le site liste les dossiers de matières trouvés (Supmed et Cappec séparément), et j'associe chacun à l'une de mes 8 matières ou je l'ignore. Plusieurs dossiers peuvent aller vers la même matière. Ne me concernent pas : `Médicaments et produits de santé`, `Unité foeto-placentaire`, `Module kiné`, `Dents & milieu buccal`. `Anatomie par module` contient les 3 matières d'anatomie : l'association se fait sur ses sous-dossiers.
- **Contenu d'un dossier de matière Supmed** (vérifié sur biologie cellulaire approfondie 2025-2026) :
  - `Cours` : seules les fiches **`FC actu …`** sont importées toutes seules, avec ou sans numéro entre « FC » et « actu » (« FC 4 actu », « FC4 actu », « FC-4 actu » ; 31/12/2026). Les autres PDF : deuxième passage, section 6.3. Les sous-dossiers `FC Anticipées` et `BCCA` sont **ignorés** (et tout autre sous-dossier de `Cours`, sauf vidéos) ;
  - **exception, anatomie** : les **fonds de schéma** (dessins vierges à compléter, souvent présents dans les dossiers d'anatomie) sont aussi importés, où qu'ils soient dans le dossier de la matière. Repérage par le nom (« fond », « fonds de schéma »…) et par la première page (dessin sans légendes, peu de texte). En cas de doute, le fichier m'est montré et je confirme. Voir section 7.4 ;
  - `ACC` : annales classées par chapitre, PDF sujet et PDF corrigé (noms irréguliers : « ACC sujet … », « ACC Sujet … », « ACC correc … », « ACC corrige … ») ;
  - `QE` : QCM supplémentaires (QE), **Séances et colles**, tous dans ce même sous-dossier (vu sur le Drive le 01/01/2027) : on les distingue par leur **nom** (section 6.3) ;
  - **à la racine** de la matière : des **examens blancs SupMédical** (`EBC1 sujet en ligne.pdf`, `EBC1 correc.pdf`), voir section 8.9 ;
  - `Séances` ou `Colles` (si présents un jour) : lus comme `QE` ;
  - parfois un sous-dossier vidéos.
- Les noms de fichiers et de dossiers ne sont **jamais** fiables à 100 % : ils servent d'indice, l'identification se fait par la première page (section 6.3).
- **Semestre 2 uniquement** : le semestre 1 est terminé. Le site n'importe et n'affiche **rien du S1** (cours, annales, QCM, EBC), même si des dossiers S1 existent à côté des dossiers S2. Les exemples du S1 cités dans ce document servent seulement à vérifier des formats de fichiers.
- Le site ne modifie **jamais** les fichiers du Drive.

### 6.1 bis Annales complètes (CAPEC)
- **Lues à l'étape 8 seulement** (décision du 01/01/2027, section 8.3 bis).
- Source : sous-dossier `ACC` de chaque matière, dans le dossier CAPEC 25-26. Chez CAPEC, les ACC sont des **sujets entiers par matière et par année** (pas classés par chapitre), avec un PDF sujet et un PDF correction.
- Pas d'actualisation : on prend la version 2025-2026, avec toutes les années disponibles. CAPEC remonte jusqu'à **2020-2021**.
- **Couverture incomplète** (vérifiée sur le dossier `ACC` de biologie cellulaire approfondie) : 7 fichiers seulement, sujets de 2021-2022, 2022-2023, 2023-2024 et un sans année ; corrections de 2023-2024, 2024-2025 et une sans année. Donc certaines années ont **le sujet sans la correction** (2021-2022, 2022-2023), d'autres **la correction sans le sujet** (2024-2025, ce qui suffit, la correction contenant tout).
- Noms de fichiers irréguliers : `passs2biocell_approfondieannalescorrection24-25-181721.pdf`, `passs2annales21-22biocell_approfondiesujet-181801.pdf`, `passs2biocell_approfondieannalessujet-181811.pdf` (**sans année**, sans doute 2025-2026). L'année se lit **sur la couverture** (« Année 2025-2026 »), jamais dans le nom.
- Le dossier `Cours` de Cappec (livrets CAPEC) n'est pas utilisé.
- **Années utiles : examens de 2021 et après seulement** (l'année d'examen est la seconde de l'année universitaire : « 2020-2021 » = examen 2021 ; CAPEC 2020-2021 et suivantes, SupMédical « 2021 » et suivantes). Les cours changent souvent, les questions plus anciennes n'ont plus d'intérêt : elles ne sont **pas importées du tout**, même si elles figurent dans les annales SupMédical. **Exception (décision du 01/01/2027) : biostatistique et biophysique, jusqu'à 2011.** Ces deux seuils sont écrits dans le code (`src/domain/annales.ts`), ce n'est plus un réglage.
- Elles alimentent l'**examen blanc par matière** (section 8.9).
- Seul le sous-dossier `ACC` est utilisé dans le dossier CAPEC.
- **Format vérifié** sur des exemples du S1 (biologie cellulaire-histologie, 2023-2024 à 2025-2026) :
  - noms de fichiers : `pass-s1-[matière]-annales-sujet-[année]-[id].pdf` et `...-annales-correction-[année]-[id].pdf` (parfois sans le mot « sujet ») ;
  - couverture : matière, « SUJET D'EXAMEN » ou « CORRECTION DE SUJET D'EXAMEN », « Année 2025-2026 » ;
  - un sujet entier, sans classement par chapitre (30 questions sur les exemples) ;
  - le PDF **correction contient tout** : énoncé complet, 5 items, ligne `Réponse(s) : AE`, puis une justification pour chaque item **faux** seulement (« B. Faux. … »). Le PDF sujet n'est donc pas indispensable ;
  - mention en tête : « Toutes les Questions sont à Choix Multiples » ;
  - certaines questions comportent une **image** (« cliché ci-dessous », « image ci-dessous ») : découper la zone de l'image et l'afficher avec la question ;
  - une couche de texte existe, parfois issue d'une reconnaissance de caractères avec de petites fautes (« Qesquelles ») : sans conséquence sur les lettres de réponse, à vérifier sur la ligne `Réponse(s)`.
- À ignorer dans le texte : la ligne d'identification nominative en tête de page et le code `[MEP:…]`. Le PDF lui-même est affiché tel quel, sans modification.
- Ces sujets ne sont pas classés par chapitre. Pour les statistiques par chapitre et le score de maîtrise, Gemini propose un chapitre pour chaque question à partir des cours, une seule fois à l'import.

### 6.1 ter Biostatistique : choisir la version du cours, « Fiche principale » (décisions des 23 et 24/12/2026)
- **Besoin** : en biostatistique, le prof reprend parfois le cours de 2025-2026, parfois celui de 2024-2025. Tant qu'il n'y a pas de fiche 2026-2027, je le vois au début du CM et je coche alors la bonne fiche, chapitre par chapitre : c'est la **fiche principale**. La case n'existe qu'en biostatistique ; la fiche de l'année, elle, fait foi dans **toutes** les matières (section 6.5 bis, « La fiche de cette année fait foi »).
- **Dossier** : je colle dans les dossiers suivis le lien du dossier de biostatistique de `PREPA 2024-2025` lui-même (`… / Supmed / S2 / Biostatistiques`, ou son sous-dossier `Cours`). Un dossier plus large de 2024-2025, une autre matière ou CAPEC restent ignorés en entier. Seules les fiches `FC actu …` de `Cours` sont lues (ni vidéos, ni annales, ni QCM). Les réglages (« Fiches rangées ») disent combien de fiches sont lues, ou pourquoi le dossier est ignoré.
- **Même cours ou pas** : deux fiches de deux années vont ensemble si elles ont le même numéro **et** des titres qui se correspondent (casse, accents, pluriel, petits mots et mots en plus ignorés ; une négation ou un numéro différent les sépare), ou un titre identique sous deux numéros. Sinon : **deux chapitres séparés, avec leur année**, jamais un mélange. La même règle sépare une fiche 2026-2027 d'une ancienne fiche du même numéro et d'un autre titre (dans toutes les matières : section 6.5 bis).
- **Tant que rien n'est coché** : la page du chapitre me laisse passer d'une année à l'autre et lire toutes les fiches (la plus récente d'abord). Regarder une fiche n'enregistre rien et ne touche ni aux cartes, ni aux dates, ni aux séances. En sortant de la lecture, je retrouve l'année que je lisais.
- **La case « Fiche principale »**, sur la page du chapitre, vaut pour l'année affichée (décision du 24/12/2026, remplace « Version du cours : …, 2025-2026 par défaut »). Dès que je la coche, l'autre fiche disparaît de l'onglet Cours : plus de choix d'année, plus de lien vers elle ; il reste la fiche principale, avec son année en petit. Un court message « Fiche principale : 2025-2026 » propose « Annuler » quelques secondes, et tout redevient comme avant. La fiche, le sommaire, les parties, les fichiers d'origine et les flashcards suivent la fiche principale. Le choix est gardé chapitre par chapitre, et sauvegardé.
- **Revenir en arrière** : seulement dans Réglages > « Mes cours et le Drive », liste « Fiches principales », bouton « Changer » pour chaque chapitre. Si des cartes existent, une confirmation rappelle qu'elles sont mises en sommeil, jamais effacées. Il n'y a pas de retour à « rien de coché » (décision du 24/12/2026).
- **Fiche principale disparue du site** : la page le dit, ses cartes sont gardées, je peux lire les autres années et en cocher une. Rien ne se réveille tout seul.
- **Cartes et progression** : chaque fiche a les siennes. Celles de l'autre fiche sont **en sommeil** : invisibles, ni dues, ni dans le J éclair, jamais effacées. Au retour, elles reprennent leur niveau et leurs dates, et une séance commencée reprend à la même carte. Une génération en cours s'arrête sans rien perdre et reprend au retour. Le sommeil vient seulement de mon choix, jamais d'une fiche qui arrive ou disparaît.
- **Générer** : sans fiche principale, le site demande d'abord laquelle prendre, avant tout appel à Gemini, et ma réponse coche la case. Une génération commencée quand il n'y avait qu'une fiche se met en pause et pose la même question.
- **2026-2027** (décision du 24/12/2026, annule « proposée, jamais à la place de ma fiche ») : dès qu'une fiche 2026-2027 d'un cours est rangée, elle devient la fiche principale **toute seule**, sans question ni case à cocher, que j'aie coché 2025-2026, 2024-2025 ou rien. Elle actualise ma fiche principale, partie par partie, même si c'était 2024-2025 : mes cartes actives, leurs niveaux, leurs dates et mes séances continuent. Si je n'avais rien coché, elle complète l'ancienne fiche qui a déjà des cartes, sinon 2025-2026. Le reste de la règle, commun à toutes les matières : section 6.5 bis.
- **Donnée** : un chapitre porte `version` (l'année montrée) ; une fiche de 2024-2025 a son propre numéro de chapitre, année comprise (fiche 3 : 202403). Un numéro qui a déjà des cartes reste au même cours, même si une autre fiche arrive, disparaît ou change de titre. Chaque ligne du tableau de suivi (section 10.1) garde cette version et ce numéro.
- **À coder aux étapes 12 à 15** (décision du 24/12/2026) :
  - la fiche principale sert **partout** : flashcards, tableau de suivi, J, J éclair, accueil et agenda ;
  - un clic sur un J ouvre ses tâches (fiche de J, section 10.3), toujours avec la fiche principale ;
  - si je change de fiche principale alors que des J existent : une **confirmation** le dit, les **J déjà faits sont gardés** (avec la fiche sur laquelle ils ont été faits), les **J à venir** gardent leur date et prennent la nouvelle fiche, et il n'y a **aucun J en double**, ni dans le site, ni dans Google Agenda (même J, même événement) ;
  - l'arrivée d'une fiche 2026-2027 ne demande rien : mêmes règles, **sans confirmation** (J faits gardés, J à venir avec la nouvelle fiche, aucun doublon) ;
  - si la nouvelle fiche n'est pas découpée pareil : les pages de chaque ligne sont retrouvées par leur contenu (section 10.3 bis). Dans le doute, la ligne garde ses anciennes pages, porte « à vérifier », et le site propose les nouvelles ; il ne supprime aucune ligne.

### 6.2 Import initial
- Règle par défaut : cours, QCM supplémentaires et annales sont importés depuis **l'année précédente**, puis remplacés au fur et à mesure par les actualisations de l'année en cours.
- **Exception, les 3 matières d'anatomie** :
  - cours et QCM supplémentaires : **année en cours uniquement** (rien de l'année précédente, chapitre vide en attendant) ;
  - annales : année précédente d'abord, puis ajout de la nouvelle année.
  - **Conséquence pour un cours d'anatomie qui vient d'avoir lieu** (sa fiche de l'année n'est pas encore publiée) :
    - **jamais la fiche de l'année précédente** : le cours d'anatomie change trop d'une année à l'autre ;
    - le cours entre quand même dans le tableau de suivi le jour du CM, marqué « En attente de la fiche ». **Décision du 01/01/2027 : aucun J tant que la fiche n'est pas là** ; son J0 se place le jour où elle est rattachée, et les autres J partent de ce J0 (section 10.5, « J0 d'anatomie ») ;
    - **reporté en priorité 3** (décision du 24/12/2026) : « Importer ma fiche » et les flashcards provisoires, décrits ci-dessous, ne sont pas codés à l'étape 12. En attendant la vraie fiche, la ligne « En attente de la fiche » suffit ;
    - **fiche perso en attendant** : je fais d'habitude ma propre fiche de révision à partir de l'audio du cours. Sur la ligne « fiche en attente », un bouton **« Importer ma fiche »** (PDF depuis l'iPad) lance une génération de **flashcards provisoires**. **Format** : un PDF tapé, présenté en tableau classique, qui ressemble beaucoup aux fiches d'actualisation SupMédical, mais que j'ai généré moi-même : les informations peuvent contenir des erreurs ou des oublis. Lecture par la couche de texte (comme une fiche tapée, section 6.3 bis), Gemini sur l'image seulement si le texte est inutilisable. Pas d'étoiles ni de schémas à y chercher ;
    - ces flashcards provisoires restent **volontairement simples** : un seul appel à Gemini (modèle principal), contrôles par le code seulement (pas de relecture par Gemini), pas de niveaux de détail, un seul paquet « Fiche perso » (pas les 3 paquets d'anatomie), aucun schéma, aucun QCM. Elles passent en répétition espacée et dans les J du chapitre, avec un badge « Provisoire », mais **ne comptent pas** dans le score de maîtrise ni dans les statistiques ;
    - dès que la vérification quotidienne (section 6.4) trouve la fiche de l'année dans le Drive, le site la rattache à la ligne (confirmation d'un clic si le rapprochement est incertain), lance la **génération normale** (section 9.1 : 3 paquets, schémas, relecture), et me le signale dans le pense-bête (« Fiche d'anatomie arrivée : Parois du thorax, flashcards prêtes ») ;
    - à ce moment, les flashcards provisoires sont **archivées** (rien n'est supprimé, je peux les retrouver), et les nouvelles cartes passent en tête du J suivant du chapitre, marquées « nouvelles », pour que je les vérifie ;
    - « Cours de demain » et « Cours du jour » affichent « fiche pas encore publiée » au lieu du bouton « Télécharger ».
- **Examens blancs SupMédical (EBC) et Séances** : ceux des **deux années** sont importés et gardés (aucun remplacement), car chacun est un sujet différent. De même pour les **colles** (01/01/2027). Dans la liste, l'année est indiquée.
- **QE des deux années** (01/01/2027) : lus comme des documents séparés, rien n'est effacé. Quand ceux de l'année en cours sont lus pour un chapitre, ceux de l'année précédente passent dans une liste repliée.
- Dans les réglages : 3 cases par matière, « importer de l'année précédente : cours / QCM sup / annales », précochées selon ces règles.

### 6.3 Reconnaissance des fichiers
- Format habituel des noms de cours : `FC Actu [n° du chapitre] [nom du chapitre] [partie]` (ex. « FC actu 2 - Radioactivité 2sur4 »). Les variantes sont fréquentes (« F1 », « F », « complet »…) : le nom sert d'indice, mais l'identification fiable se fait par la **première page** (matière, numéro de fiche, partie « 2/4 », titre, édition « 2025-2026 »).
- **QE, Séances, colles et EBC : ce qui vaut pour tous** (décision du 01/01/2027, vu sur les vrais PDF) :
  - chaque sujet va avec le corrigé de **sa** série. « Séance N Sujet » et « Séance N Qsupp » (QCM supplémentaires de la séance) sont **deux documents différents**, jamais appariés ;
  - un corrigé sans son sujet est ignoré et signalé ; un sujet sans son corrigé n'est **pas lu**, il est signalé, puis lu quand le corrigé arrive ;
  - les bonnes réponses se déduisent des VRAI du corrigé (« A. VRAI », « C. Faux. », groupés « A, C. Faux », « B. Vrai / D. Faux »), sinon de « Réponse : D ». Le détail complet l'emporte toujours ;
  - formulaire, tables et constantes en images, pages blanches, listes de notes : pas des questions ;
  - page tapée : jamais envoyée à Gemini. Page en image : modèles rapides, questions « à vérifier ».
- **QE** : un fichier par chapitre ; couverture « QCM d'entraînement · **Fiche de cours n°10** : Balance bénéfice / risque · ENONCE / CORRIGE ». Noms irréguliers (« QE 6 », « QE FC3 », « QE n 6 », « correc » ou « corrige », « Parties 3 and 4 », plusieurs QE par chapitre) : relié à ma fiche par le **titre autant que par le numéro**, jamais par le numéro seul. Doute : le site me demande.
- **Séances** (« Séance n°5 » ; « Video » dans le nom : une Séance comme les autres, la vidéo n'est pas lue) et **colles** (« Colle n°4 »), tapées :
  - page 1 : matière, nom, « SUJET », puis l'encadré **« Consignes de réponses »** (réponse unique, choix multiples, cause à effet avec la signification des lettres A à E) : c'est cette page qu'affiche le bouton « Rappel des consignes » (section 8.4) ;
  - questions numérotées à partir de 1, sans année, sur plusieurs chapitres. Une question de cause à effet n'a **pas d'items écrits** (« énoncé CAR raison ») : elle se répond quand même par une lettre A à E. La grille d'une colle a plus de lignes que de questions ;
  - **chaque question est rangée seule** dans un chapitre de mes fiches, pour les Séances, les colles et les EBC, dans toutes les matières : un modèle rapide de Gemini choisit dans la liste des chapitres (25 questions au plus par appel) ; au moindre doute, « Sans chapitre ». Une question rangée n'est jamais redemandée ; les « Sans chapitre » sont reproposées quand un chapitre arrive. Je peux changer le chapitre, et mon choix est gardé.
- **Étoiles** : dans le texte extrait, les symboles ✪ peuvent sortir sous un autre caractère (ex. « µµµ » sur les fiches Parois du thorax et Tête et cou : police **Wingdings**). La couverture des fiches d'anatomie donne la légende (« µ Notion tombée 1 fois au concours », « µµ … 2 fois », « µµµ … 3 fois ou plus »). Les repérer par **leur police** (police de symboles) et non par le caractère, pour ne pas les confondre avec un vrai « µ » (micro, en biophysique). Le nom de police intégré a un préfixe aléatoire (ex. `AAAAAM+Wingdings-Regular`) : chercher « Wingdings » ou « Symbol » **dans** le nom, après le « + », et ne retenir que le ou les caractères d'étoile donnés par la légende de la couverture (la même police peut servir à d'autres symboles : puces, flèches). Attention, dans pdf.js, `item.fontName` du texte extrait est un identifiant interne (ex. `g_d0_f1`) : le vrai nom se lit sur l'objet police (`page.commonObjs.get(item.fontName).name`). Les polices ne sont chargées qu'après `page.getOperatorList()` : l'appeler **avant** de lire les noms, sinon pdf.js signale un objet pas encore résolu. À vérifier dans la documentation de la version utilisée. Sur une page scannée, ou si la police n'est pas identifiable, les étoiles sont relevées par Gemini sur l'image. Vérifier sur chaque matière au premier import.
- Retirer le filigrane « SupMédical Lille » du texte extrait.
- Un fichier qu'on n'arrive pas à lire correctement est **signalé**, jamais intégré de travers.
- **Noms de 2024-2025** (test du 24/12/2026) : « FC actualisée - N°[numéro] - Chapitre [titre] » et « FC actualisée - N°[numéro] - Partie [n] (sur [total]) - Chapitre [titre] ». Le numéro, la partie et le titre sont lus sans « actualisée », « N° » ni « Chapitre ».
- **Deuxième passage : fiches mal nommées** (demande du 31/12/2026). Après les fiches bien nommées, tout PDF d'un dossier `Cours` de SupMédical laissé dehors à cause de son seul nom est ouvert : sa première page est lue comme pour les autres (texte du PDF ; Gemini seulement si elle est scannée).
  - Elle ressemble à une fiche de cours de la matière : « Fichiers à confirmer », jamais rangée toute seule. J'accepte ou je refuse en un appui, et mon choix est retenu.
  - Sinon (autre document, QCM, fiche d'une autre matière) : laissé dehors avec sa raison. Un fichier déjà jugé n'est plus relu tant que son contenu et sa matière ne changent pas. Gemini pas disponible : l'essai est refait plus tard, sans rien me demander.
  - Jamais ouverts : cours du CAPEC, sous-dossiers, dossiers pas associés, anatomie de l'année précédente, cours de l'année précédente décochés.
  - **Réglages > Mes cours et le Drive > « Fiches par matière »** (lecture seule) : pour chaque matière, le nombre de fiches rangées et la liste des PDF des dossiers « Cours » (ou presque : « Cours 2026 ») qui ne le sont pas, avec la raison en une phrase.
- **Première page illisible par Gemini** (réponse inutilisable) : un deuxième essai automatique avec un **autre modèle**, jamais un troisième. Si cet autre modèle n'est pas libre, la fiche attend, sans rappeler le premier. Si ça rate encore : une proposition tirée du nom du fichier, **à confirmer**, jamais rangée toute seule, avec « Confirmer », « Réessayer », « Corriger » (numéro, titre, partie, année) et « Ignorer ce fichier ». Une plage de pages sans début ou sans fin ne fait plus refuser toute la réponse.

### 6.3 bis PDF tapés et PDF scannés
- Environ **la moitié des PDF sont tapés** (couche de texte) et **l'autre moitié scannés** (images), toutes matières et tous types confondus (cours, annales, QCM supplémentaires, corrigés). Un même couple sujet / corrigé peut mélanger les deux.
- À l'import, le site **détecte le cas pour chaque fichier, et même pour chaque page**, selon la règle de décision ci-dessous.
- **Piège vérifié** (annales classées de pharmacologie 2026-2027) : certains PDF scannés contiennent une **image pleine page avec une couche de texte cachée très incomplète** (quelques mots épars, ex. 18 mots sur une page de 3 questions). Ce texte est inutilisable. Ne jamais construire une question à partir de cette couche de texte partielle.
- **Piège inverse** (fiche d'anatomie Tête et cou 2026-2027, tapée sous Word) : **chaque page** contient aussi une image pleine page (le filigrane « Groupe Médisup »), alors que le texte est complet. La présence d'une image pleine page ne suffit donc pas.
- Règle de décision : une page est **tapée** si sa couche de texte est **riche et structurée** (pour un QCM : numéros de questions et items A à E complets ; pour un cours : texte continu en dehors de l'en-tête et du pied de page). Sinon elle est **scannée**. Une page dont le seul texte est l'en-tête et le pied de page est une **page image** (schéma ou page scannée). À régler et vérifier sur les exemples du dépôt de test.
- **Page tapée** : extraction du texte (fiable, sans Gemini).
- **Page scannée** : lecture par Gemini sur l'image de la page (questions, items, grille de réponses, légendes). Le résultat est enregistré pour ne jamais refaire l'appel.
- En biostatistique et en biophysique, les questions sont de toute façon affichées en images découpées (section 8.4) : seul le repérage des cadres dépend du type de page.
- **PDF très abîmés (cas très rare, prévu)** : jamais vu sur les fiches de cours du S1, et seulement 2 ou 3 fois sur toutes les annales du S1. Il s'agit de scans de très mauvaise qualité (traces de correcteur blanc sur des corrections faites à la main, ratures, texte recouvert). Ce n'est pas un bug du lecteur. Vu la rareté, **ne pas y passer de temps de développement ni de quota** : une solution simple suffit.
  1. **Annales** (quand CAPEC sera lu, étape 8 ; d'ici là, une page scannée SupMédical est lue par un modèle rapide et marquée « à vérifier ») : le contenu vient de toute façon de CAPEC (section 8.3 bis). Si la page SupMédical est illisible, la question CAPEC garde le chapitre proposé par Gemini, comme une question sans équivalent SupMédical.
  2. **Une seule nouvelle tentative** en plus haute définition, avec la consigne de répondre « illisible » plutôt que de deviner.
  3. **Si ça ne marche toujours pas : passer.** La question n'est pas importée (jamais de réponse inventée), et elle apparaît dans la liste des fichiers signalés des réglages (« QE 10, question 7 : illisible »).
  4. Sur une question passée (dans la liste des fichiers signalés), et **seulement là**, un bouton **« Ajouter une capture »** me permet d'envoyer une capture d'écran propre de la question (par exemple prise ailleurs) et de saisir ses bonnes réponses (« AE »). Elle devient alors une question normale, affichée en image. Le site ne me demande **jamais** de capture en dehors de ce cas.
- Chaque fichier indique dans les réglages s'il a été lu « par le texte » ou « par Gemini », et les fichiers lus par Gemini sont signalés pour vérification lors de leur première utilisation (les lettres de la grille de réponses avant tout).

### 6.4 Détection des changements
- **Tâches du soir** : une fois par jour, **à 18 h si le site est ouvert à ce moment-là**, sinon à la première ouverture du site ou au premier retour au premier plan après 18 h (les actualisations sont publiées en fin de journée), le site lance dans l'ordre : la vérification du Drive (ci-dessous), puis la préparation du lendemain (mise en cache des fiches, section 7.3 bis ; podcasts et mini fiches, section 7.6 ; cartes audio, section 9.11), puis le contrôle complet de Google Agenda (section 2.3 bis, point 7). Je reste souvent sur le site à la BU de 13 h à 20 h 45 : une règle qui attendrait seulement une « ouverture » ne se déclencherait jamais ces jours-là. Si je n'ouvre pas le site après 18 h, les tâches du soir ont lieu à la première ouverture suivante : faites le matin, elles préparent d'abord la journée qui commence. Chaque exécution appartient à un soir : après 18 h, c'est le soir même ; avant 18 h (rattrapage à la première ouverture), c'est le soir de la veille. Un soir n'est marqué fait que si toutes ses tâches ont réussi. Un repli prévu compte comme réussi (voix de l'iPad, cartes audio reportées, texte écrit par un autre modèle, tâche mise en file d'attente faute de quota) ; seule une erreur passagère (réseau, jeton expiré) laisse le soir ouvert : la tâche concernée est retentée à la prochaine occasion, sans refaire celles qui ont réussi. Un rattrapage le matin n'empêche donc jamais les tâches du soir même. Quand elles sont faites et qu'il reste du quota du modèle principal au-dessus du seuil réservé (section 2.4, « Budget du jour »), le site enchaîne la **préparation à l'avance** (section 9.1, matières stables seulement).
- Vérification du Drive :
  - **une fois par jour**, avec les tâches du soir ;
  - à la demande, avec le bouton « Actualiser ».
- La vérification liste le contenu des dossiers suivis, dossier par dossier (noms, dates de modification, empreintes, sans télécharger les fichiers ; ne pas compter sur la liste des changements de Drive), et le compare à la liste enregistrée. Elle est rapide, et rien n'est téléchargé si rien n'a changé. Une liste incomplète (erreur réseau, quota, jeton expiré, page de résultats manquante) n'est **jamais** comparée : la vérification s'arrête sans rien modifier et sera refaite.
- Site fermé : aucune vérification (pas de serveur). Les nouveautés sont détectées à la prochaine ouverture.
- Utiliser l'empreinte `md5Checksum` de l'API Drive : un fichier identique est ignoré. Certains éléments n'en ont pas (raccourcis Drive, fichiers Google Docs) : pour un raccourci, suivre le fichier cible ; sinon, comparer la date de modification.
- **Fichiers qui disparaissent** : le dossier suivi appartient à un autre étudiant, qui peut supprimer, déplacer ou redéposer un fichier, ou retirer le partage. Donc :
  - une disparition ne supprime **jamais** rien dans le site (questions, cartes, annotations, ma progression) : le fichier est marqué « disparu du Drive » dans les réglages, et le site utilise sa copie d'archive (ci-dessous), en me le signalant une fois ;
  - un fichier qui réapparaît ailleurs ou est redéposé (nouvel identifiant) avec la même empreinte `md5Checksum` est rattaché à l'existant : rien n'est réimporté ni dupliqué ;
  - si une vérification trouve d'un coup plus de 10 fichiers disparus, ou un dossier suivi devenu inaccessible, rien n'est modifié : alerte dans le pense-bête (« 37 fichiers du Drive suivi ont disparu : dossier déplacé ou partage retiré ? »), et le site continue avec ce qu'il a.
- **Archive des cours** : le site range une copie de chaque PDF importé (et de chaque nouvelle version) dans un dossier « Archive des cours » de son dossier de sauvegardes, sur mon Drive. La copie est faite **par Google** (copie de fichier de l'API Drive), sans rien envoyer depuis l'iPad (avant chaque copie, lire `capabilities.canCopy` du fichier : s'il est faux, le propriétaire a interdit la copie, et le site passe directement au repli par téléchargement puis envoi, décrit plus loin), et porte des propriétés qui permettent de la retrouver après un effacement, comme les sauvegardes (section 2.3). Elle n'est jamais modifiée, et sert seulement si l'original disparaît ou devient illisible, ou pour rouvrir l'ancienne version d'une fiche annotée (section 7.5). Sans elle, les questions découpées dans les PDF (biostatistique, biophysique), les fiches et les annotations affichées dessus seraient perdues avec l'original. À vérifier à l'étape 4 : que Google accepte cette copie avec les autorisations prévues (`drive.readonly` et `drive.file`), avec le bouton **« Tester la copie d'archive »** de la page Diagnostic de la version de test (qui ne crée sinon aucune copie d'archive) : copie d'un fichier suivi dans un dossier « Archive des cours (TEST) », vérification, puis suppression de cette copie. Sinon, ne demander aucune autorisation de plus : me le signaler ; l'archive se fait alors par téléchargement puis envoi, en arrière-plan et petit à petit, seulement pour les fichiers déjà importés. La version de test ne crée ni ne modifie aucune copie d'archive : elle lit celles de la version stable (leurs identifiants sont gardés quand j'y copie mes vraies données, section 2.3 bis, point 9). La place que l'archive occupe sur mon Drive est affichée dans les réglages (section 13.2, « Mes cours et le Drive »).

### 6.5 Ce qui est mis à jour
- **Cours** : à chaque actualisation (section 6.6).
- **QCM supplémentaires** : jamais, sauf en anatomie.
- **Annales** : chaque année, **ajout de la seule nouvelle année** (ex. 2026) à la suite des anciennes, sans réimport. Fait automatiquement, sans validation.
- Cas des questions **2026** (quand CAPEC sera lu, étape 8 ; d'ici là elles arrivent avec les annales SupMédical 2026-2027) : elles sont dans CAPEC 25-26 dès le départ, mais pas encore dans les annales classées SupMédical 2025-2026. En attendant, Gemini leur propose un chapitre (section 6.1 bis). Quand les annales classées SupMédical 2026-2027 arrivent, leur chapitre SupMédical **remplace** celui proposé par Gemini, sans toucher à ma progression sur ces questions.

### 6.5 bis Chapitres en plusieurs parties : fichiers cumulatifs
Une partie est un fichier de la fiche. Le tableau de suivi, lui, a **une ligne par CM**, même à l'intérieur d'une partie (section 10.3 bis).

- **Constat** : un chapitre traité en plusieurs CM est distribué en **plusieurs PDF successifs**, un par partie : « Radioactivité 1sur4 », « 2sur4 », « 3sur4 », et la dernière partie s'appelle parfois « FIN » au lieu de « 4sur4 ». Autre variante vue en biologie cellulaire 2025-2026 : `FC actu 5 Communication partie 2 Pages 1 a 6.pdf` (16 févr.), puis `… Pages 1 a 15.pdf` (4 mars), puis `… partie 2 FIN.pdf` (25 mars).
- **Ces fichiers sont cumulatifs** : chaque nouveau PDF **reprend tout le contenu des précédents** et ajoute les pages de la nouvelle partie. Exemple : la partie 1 fait 5 pages, le PDF de la partie 2 en fait 9 : ses 5 premières pages sont la partie 1 (déjà vue), seules les **4 dernières** sont nouvelles. Ce n'est ni un doublon ni une erreur : c'est le fonctionnement normal, à prévoir pour toutes les matières et pour les actualisations 2026-2027.
- **Repérer les pages nouvelles** : comparer le nouveau fichier au précédent du même chapitre, page par page, avec les **numéros de page imprimés** et, pour les pages tapées, le **texte** de chaque page, comparé **sans** l'en-tête, le pied de page ni le numéro de page (qui peuvent changer d'un fichier à l'autre), après normalisation (forme Unicode NFC, espaces regroupés, ligatures « ﬁ » et « ﬂ » dépliées) : une page dont le texte est identique est déjà connue. Le nom du fichier ne sert que d'indice. La page de couverture (qui change à chaque partie : « 2sur4 », « 3sur4 ») n'est jamais comptée comme une page nouvelle.
  - Une page déjà connue mais modifiée (surlignage bleu, bleu barré) suit les règles d'actualisation (section 6.6).
  - Cas rare : un fichier qui ne contient **que** les nouvelles pages (sans reprendre le début) est ajouté à la suite, dans l'ordre des numéros de page.
  - Numéros de page illisibles ou incohérents : la notification me demande de vérifier.
- **Deux éditions** (hors anatomie, où l'année précédente n'est jamais utilisée, section 6.2) : au départ, la fiche complète de l'année précédente sert de base, et ses propres fichiers successifs donnent les plages de pages de chaque partie. Les fichiers de l'année en cours arrivent ensuite partie par partie. La comparaison « pages nouvelles » se fait entre fichiers **de la même année** ; les différences entre l'ancienne et la nouvelle édition suivent les règles d'actualisation (surlignage bleu, section 6.6). Tant qu'une partie n'a pas sa version de l'année, c'est celle de l'ancienne fiche qui est affichée, et le sommaire indique l'édition de chaque partie. **Attention aux doublons** : le premier fichier de l'année d'une partie déjà étudiée sur l'ancienne édition ne régénère **pas** toutes ses cartes ; seuls ses passages en bleu en créent (section 6.6).
- **La fiche de cette année fait foi, dans toutes les matières** (décision du 24/12/2026) : dès qu'une fiche 2026-2027 d'un cours est rangée, elle remplace l'ancienne, sans question.
  - **Partie par partie** : si seule la partie 1 est arrivée, elle remplace la partie 1 ; les autres restent celles de l'ancienne fiche jusqu'à l'arrivée des nouvelles. Une fiche de l'année complète (dernière partie arrivée, « FIN », ou dite par moi) ne garde plus rien de l'ancienne. Si les découpages ne correspondent pas, les pages qui manquent à la nouvelle sont gardées et le chapitre porte « à vérifier ».
  - **Même cours** : titre identique (casse, accents, pluriel et petits mots ignorés), présent **une seule fois dans chaque année**, même si le numéro a changé (fiche 5 l'an dernier, fiche 4 cette année) ; ou même numéro et titres qui se correspondent. Le chapitre porte le numéro de cette année. Titre seulement proche sous un autre numéro : rien n'est mélangé, le site propose « C'est le même cours ». Même numéro et autre titre : toujours deux chapitres.
  - **Cartes** : aucune n'est endormie, déplacée ni réécrite, et le format des données ne change pas. Chaque carte garde son numéro de chapitre dans la base ; quand les numéros diffèrent, le lien entre les deux est recalculé à la lecture, jamais enregistré. « Voir dans le cours » ouvre la même page de la nouvelle fiche si elle s'y trouve, sinon l'ancienne page.
  - **Gemini** : une arrivée ne lance aucun appel. Une génération en cours continue avec la nouvelle fiche, ce qui est déjà écrit est gardé ; celle qui attendait ma réponse (« quelle fiche ? ») attend que je touche « Continuer ».
  - **Information** : un court message, sans rien à répondre (« Fiche 2026-2027 arrivée : elle remplace 2025-2026 »), puis la même phrase 7 jours dans « Options » de la page du chapitre (décision du 26/12/2026).
  - **Revenir à l'ancienne** : seulement dans Réglages > « Mes cours et le Drive » > « Fiches principales », pour toutes les matières, en cas d'erreur de rangement. Mon choix tient jusqu'à l'arrivée d'un **nouveau** fichier 2026-2027 de ce cours (une nouvelle version d'un fichier déjà là ne compte pas).
- **Même numéro, autre cours** (toutes les matières ; décision du 24/12/2026) : la règle « Deux éditions » ne vaut que si les titres se correspondent (casse, accents, pluriel, petits mots et mots en plus ignorés ; une négation ou un numéro différent les sépare ; une seule paire de titres suffit quand le chapitre a plusieurs fichiers).
  - Titres d'un autre cours, ou doute : **deux chapitres séparés, chacun avec son année**, jamais un mélange. Les cartes et la progression existantes restent au cours d'où elles viennent.
  - La page de chacun des deux chapitres nomme l'autre et propose le bouton « **C'est le même cours** » : la fiche de l'année actualise alors celle de l'année précédente, partie par partie, avec les mêmes cartes et la même progression. Mon choix est retenu, sauvegardé, et s'annule (« Annuler : ce n'est pas le même cours ») : chaque fiche retrouve alors les cartes faites sur ses pages, avec leur niveau et leurs dates. « Refaire les cartes » entre-temps remplace les cartes des deux fiches (l'écran le dit avant) : les anciennes restent 30 jours dans la corbeille, et la fiche qui n'a plus de carte peut être générée à nouveau.
  - Réunir ou annuler n'écrit que mon choix : aucune carte, aucun niveau, aucune séance n'est déplacé ni réécrit. Pendant une génération de l'une des deux fiches, le bouton attend la fin.
  - Choisir entre deux anciennes années reste réservé à la biostatistique.
- **Biostatistique** : les deux règles valent aussi, à la place de la fiche que j'avais cochée (section 6.1 ter).
- **Première page qui annonce plusieurs parties** (« Partie 1 : jusqu'à la page 4 incluse », « Partie 2 : de la page 5 jusqu'à la fin ») : si la partie du nom est dans la liste, c'est elle, sans désaccord. Quand le fichier contient aussi les pages des autres parties, chaque page n'est comptée qu'une fois ; pages scannées comprises (la première page dit alors à quelle partie elles sont ; sans numéro imprimé pour le prouver, le chapitre porte « à vérifier »).
- **Une seule partie** : le site ne le devine pas. Dans « Corriger » (fichier en attente ou fiche rangée), la case « **C'est la seule partie (ou la dernière)** » le dit : le chapitre n'est plus « incomplète » et toutes les pages du fichier comptent, même si la première page annonce « jusqu'à la page 10 incluse ». Mon choix est retenu, même si la fiche est relue ou remplacée ; si une partie suivante arrive quand même, elle passe avant.
- **Une partie = les pages qu'elle ajoute.** Le site enregistre, pour chaque partie, sa plage de pages dans la version la plus complète (ex. partie 2 = pages 6 à 9).
- **Dans l'onglet Cours**, le chapitre s'affiche comme **un seul document** : la version la plus récente et la plus complète, avec un petit sommaire des parties (« Partie 1 : p. 1-5 · Partie 2 : p. 6-9 ») et un indicateur « incomplète » tant que la dernière partie n'est pas arrivée. Choisir une partie ouvre le lecteur à sa première page. Les fichiers d'origine restent téléchargeables un par un.
- **Flashcards** : seules les **pages nouvelles** génèrent des cartes. Les pages déjà traitées ne sont jamais renvoyées à Gemini ni dupliquées.
- **Tableau de suivi et J** : chaque partie est un cours à part entière (son CM, son J0, sa suite de J). Le J0 d'une partie porte sur **ses pages nouvelles seulement**, et « Relire la fiche » ouvre le lecteur à sa première page.

### 6.6 Règles d'actualisation d'un cours
Chaque actualisation crée une **notification** dans le pense-bête, même sans modification. Je clique dessus pour vérifier. Pour ne pas encombrer le pense-bête, les actualisations arrivées le même jour sont **regroupées en une seule notification** (« 3 fiches actualisées »), qui détaille chaque fiche quand je l'ouvre. Le site applique ces règles :

| Repère dans le PDF | Action |
|---|---|
| Mention **« Pas de modification »** en couverture | Le PDF est remplacé, les flashcards restent identiques |
| Passage **surligné en bleu** | Partie ajoutée : nouvelles flashcards sur ce passage |
| Passage **surligné en bleu et barré** | Partie retirée : ignorée, flashcards correspondantes archivées |
| Aucun des deux | Cas imprévu : la notification me demande de vérifier |

- La progression des flashcards non concernées est conservée.
- Détection du surlignage et du barré : d'abord par l'analyse du PDF (rectangles de couleur, traits), qui marche sur les PDF tapés exportés de Word, et par Gemini sur l'image de la page si la page est scannée, si l'analyse échoue, ou si elle **ne trouve rien** alors que la couverture n'indique pas « Pas de modification » (une absence de résultat ne doit jamais être prise pour « rien n'a changé » sans cette seconde lecture).
- Exemple de résumé : « Membranes : 3 passages ajoutés, 1 retiré ».
- **Renvois de page** : tout ce qui renvoie à une page d'une fiche (source d'une carte, page du cours d'un item raté, entrée du carnet, élément attendu d'un exercice de schéma ; les annotations et les marques suivent leurs propres règles, section 7.5) garde la page, l'édition **et un court extrait du texte** de cette page (une dizaine de mots). Dans une nouvelle édition, le site retrouve la page par cet extrait ; s'il ne la trouve pas, le lien affiche « page à vérifier » au lieu d'ouvrir une mauvaise page. Pour une page scannée, l'extrait vient du texte obtenu pour la recherche ; à défaut, le renvoi reste sur l'ancienne édition (archive des cours, section 6.4), comme les annotations (section 7.5).
- **Ce que Gemini a produit à partir d'un passage modifié** : si une actualisation modifie ou retire le passage cité par un item d'un corrigé de Séance (section 8.9 bis), cet item repasse « Incertain » et sera recorrigé ; une question générée (section 8.10) dont le passage a changé est retirée (archivée, jamais effacée) et remplacée plus tard ; un exercice de schéma dont les pages ont changé est marqué « fiche modifiée », avec « Nouvel exercice » proposé.

### 6.7 Vidéos
- Les vidéos sont classées par matière, avec des noms illisibles. Le site ne stocke que le nom, la date et le lien vers Google Drive, jamais le fichier.

---

## 7. Onglet Cours

### 7.1 Navigation
1. **Liste des matières** (noms seuls).
2. **Page matière** : liste des chapitres, puis une section **« Vidéos »** avec les vidéos encore à classer.
3. **Page chapitre** (voir 7.3).

### 7.2 Vidéos dans la page matière
- Pour chaque vidéo : bouton pour lui donner un **nom lisible** (le changement ne vaut que dans le site), et menu pour la **rattacher à un chapitre**.
- Une vidéo rattachée **quitte** la liste de la matière et apparaît dans la page du chapitre.

### 7.3 Page chapitre
- **Chapitre en un seul PDF** : le PDF s'ouvre directement dans le lecteur.
- **Chapitre en plusieurs parties** (ex. radioactivité 1/4 à 4/4) : un seul document cumulatif, avec le sommaire des parties ; choisir une partie ouvre le lecteur à sa première page (section 6.5 bis).
- **Lecteur PDF intégré** (pdf.js) : défilement fluide, zoom, texte sélectionnable, bouton **« Télécharger »**. Les PDF de cours vont de 4 à une cinquantaine de pages. Le document est ouvert en entier (pour la recherche et le défilement), mais **seules les pages visibles et leurs voisines sont dessinées** ; les autres sont libérées en sortant de l'écran (limite de mémoire de Safari, section 2.4).
- **Vidéos rattachées**, avec lien qui ouvre Google Drive.
- **Raccourcis** (« S'entraîner ») : QCM · Annales · Carnet, et « Fonds de schéma » en anatomie. Chacun ouvre l'onglet concerné déjà filtré sur ce chapitre. Pas de raccourci « Flashcards » : l'onglet est juste en dessous (décision du 26/12/2026).
- Sous le titre de la matière et du chapitre, une ligne discrète : « Examens 14,2 · Entraînement 15,8 · Générale 15,1 », plus le score de maîtrise du chapitre. Un clic ouvre les statistiques (section 12.2).

### 7.3 bis Cours de demain (PDF prêts à annoter)
- Grâce à l'emploi du temps importé à l'avance, le site connaît mes cours des jours suivants et leur intitulé (ex. « Trafic intracellulaire 2 »).
- Pour chaque cours à venir, il **rapproche l'intitulé de la fiche de cours de l'année précédente** dans le Drive (même rapprochement que le tableau de suivi, section 10.1). Il ne cherche **pas** d'actualisation : elle n'existe jamais avant le cours. Les flashcards du J0 sont donc générées sur la fiche de l'année précédente. **Exception, anatomie** : aucune fiche de l'année précédente n'est utilisée, voir section 6.2.
- L'actualisation arrive plus tard, en fin de journée, et est détectée par la vérification quotidienne (section 6.4). Elle remplace alors la fiche et met à jour les flashcards selon les règles de la section 6.6 (passages ajoutés → nouvelles cartes, passages retirés → cartes archivées).
- **La veille au soir** (à partir de 18 h), un bloc **« Cours de demain »** (dans l'onglet Cours, et une ligne dans le pense-bête) liste les cours du lendemain avec leur fiche. **Le jour même**, jusqu'à la fin des cours, le même bloc s'appelle **« Cours du jour »** et montre les cours de la journée. Pour chaque cours :
  - une icône **« Annoter »**, qui ouvre la fiche dans le lecteur, prête à annoter (section 7.5), et le bouton de lecture du podcast (section 7.6) ;
  - une **icône « Télécharger »**. Attention : dans un site ajouté à l'écran d'accueil, un téléchargement classique (`<a download>`) ouvre souvent le PDF en plein écran, sans bouton retour ni « Ouvrir dans… ». Donc, derrière cette même icône, utiliser en priorité la **feuille de partage de l'iPad** avec le fichier (`navigator.share` avec un fichier PDF, si `navigator.canShare` l'accepte) : elle propose directement Notes Plus. Le téléchargement classique ne sert qu'en secours. Safari n'ouvre cette feuille que si elle est demandée **immédiatement** au moment de l'appui : le PDF doit donc être **déjà en mémoire** (d'où la mise en cache de la veille), sans téléchargement entre l'appui et l'ouverture. Même la lecture du cache local prend un instant : préparer les fichiers PDF des cours affichés **dès l'ouverture du bloc ou du lecteur**, pour qu'ils soient prêts au moment de l'appui. À vérifier sur iPad, dans l'app installée, à l'étape 5 ;
  - les PDF sont **déjà mis en cache** la veille, avec les tâches du soir (section 6.4), pour être disponibles en amphi même sans réseau.
- Si le rapprochement est incertain (intitulé ambigu, fiche introuvable), le cours est marqué « fiche à confirmer » et je choisis la fiche dans une liste. Si le prof traite finalement un autre chapitre, ou si un autre prof remplace le cours par une autre matière, je corrige sur le moment (section 10.6 bis-3).
- **Annotation** : j'annote la fiche directement dans le site (section 7.5), ou je la télécharge pour Notes Plus si je préfère. La même icône « Télécharger » est présente dans le lecteur PDF de chaque fiche (section 7.3).
- **Podcast** : chaque cours du bloc a son podcast de 3 minutes, à écouter la veille au soir ou sur le trajet (section 7.6).

### 7.4 Fonds de schéma (anatomie)
- Dans la page de chacune des 3 matières d'anatomie, un petit onglet **« Fonds de schéma »**, à côté de la liste des chapitres.
- Il liste tous les fonds de schéma de la matière, rangés par chapitre quand on peut le déterminer (sinon dans « Autres »), avec un aperçu miniature et un titre lisible (que je peux renommer, comme les vidéos).
- Un clic ouvre le PDF dans le lecteur, avec le bouton **« Télécharger »**, pour les retrouver vite et les imprimer ou les refaire.
- Bouton **« Dessiner dessus »** : ouvre le fond de schéma avec l'outil de dessin à l'Apple Pencil (section 8.9 ter). Mes dessins sont enregistrés par fond de schéma et je peux en recommencer un vierge.
- Bouton **« Générer un exercice »** : exercice de schéma type concours sur ce fond (section 8.9 quater).
- Raccourci « Fonds de schéma du chapitre » dans la page chapitre quand il y en a.
- Les fonds de schéma ne génèrent **aucune flashcard**.

### 7.5 Annoter une fiche à l'Apple Pencil
Une annotation simple, pour remplacer Notes Plus en cours. Rien de plus poussé.
- Bouton **« Annoter »** dans le lecteur PDF de chaque fiche (y compris « Cours de demain » et « Cours du jour »). Une barre d'outils compacte apparaît :
  - **stylo** : 5 couleurs (noir, bleu, rouge, vert, violet) et 2 épaisseurs ;
  - **surligneur** : 4 couleurs translucides (jaune, vert, rose, bleu). Quand je trace à peu près droit sur une ligne de texte, le trait se redresse tout seul en ligne droite (désactivable dans la barre) ;
  - **gomme** : elle efface **seulement ce qui passe sous elle**, comme une vraie gomme, jamais le trait entier. 3 tailles. Techniquement, les traits touchés sont découpés et seules les parties hors de la gomme sont gardées (toujours en proportion de la page), et « annuler » rétablit le trait d'origine ;
  - **annuler / rétablir** ;
  - **marqueur** (voir ci-dessous).
  Le dernier outil et la dernière couleur utilisés sont retenus.
- **Gestes** : les mêmes que pour le dessin (section 8.9 ter) : le stylet écrit, le doigt fait défiler et zoomer, la paume posée ne gêne jamais. Le **moteur de dessin** est créé à cette étape et réutilisé ensuite pour les schémas (section 8.9 ter). Safari ne donne pas accès au double-toucher ni à la pression du stylet sur le côté, ni au survol : on change d'outil uniquement avec la barre.
- **Enregistrement** : chaque trait est enregistré quand le stylet se lève, page par page, en proportion de la page (0 à 1), comme les dessins. Ça marche **sans réseau** (amphi) : tout est gardé sur l'iPad tout de suite, puis sauvegardé sur le Drive au retour de la connexion. Mes annotations sont mes données : elles font partie de la sauvegarde (section 2.3) et ne sont jamais effacées.
- **Nouvelle version de la fiche** (actualisation, fichier cumulatif, section 6.5 bis) : une annotation reste attachée à la version sur laquelle je l'ai faite.
  - Les pages **identiques** dans la nouvelle version (même texte hors en-tête et pied de page, comparaison de la section 6.5 bis ; pour une page scannée, même image) reçoivent automatiquement leurs annotations ;
  - **deux versions du cours** (biostatistique, section 6.1 ter) : une annotation ou une marque reste sur la version où je l'ai faite ; elle n'est jamais recopiée de 2024-2025 vers 2025-2026, ni l'inverse ;
  - sur une page **modifiée**, les annotations restent sur l'ancienne version : un petit bandeau « Tu as annoté l'ancienne version de cette page » avec un bouton « Voir » qui l'ouvre (depuis l'archive des cours si l'ancienne version a disparu du Drive, section 6.4). Rien n'est perdu.
- Les pages annotées ou marquées ont un petit repère dans le sommaire et les miniatures.
- Bouton **« Télécharger avec mes annotations »** : le PDF avec mes traits dessinés dessus (bibliothèque open source, par exemple pdf-lib), pour l'imprimer ou l'ouvrir ailleurs.
- **Marqueur** : je l'utilise pour **entourer une zone** (ou je touche la marge pour marquer la page entière). Un petit menu propose alors 4 usages, chacun avec son icône et sa couleur, distinctes des couleurs du stylo :
  1. **« À revoir en priorité »** : la page rejoint la liste **« Pages à revoir »** du chapitre. Au J0, « Relire la fiche » commence par ces pages (section 10.3), et je coche « Vu » pour chacune ;
  2. **« À reformuler »** : ce que j'ai mal compris. La zone (image, et texte si la page est tapée) est envoyée à Gemini (modèle intermédiaire, section 2.4), qui l'explique autrement **à partir de la fiche uniquement**, avec les règles de l'assistant (section 8.7). La réponse s'affiche dans le panneau de l'assistant, avec « Créer une flashcard », « Ajouter au carnet de révision » et « Approfondir dans Gemini ou Claude » (section 2.4), qui prépare la demande avec la capture de la zone. Elle reste attachée à la marque, pour la relire plus tard. Sans réseau, la demande attend le retour de la connexion, puis une alerte du pense-bête prévient : « 2 reformulations prêtes » ;
  3. **« Tombe à l'examen »** : quand le prof dit explicitement ce qui va tomber. Un champ facultatif permet d'ajouter quelques mots (au clavier, ou en dictée : reconnaissance vocale de Safari, ou à défaut le modèle « dictée » de la section 2.2). La zone devient une entrée du **carnet de révision** (section 12.1 bis), et elle est traitée comme une notion ✪✪✪ : elle a sa flashcard, sans exception (section 9.1) ;
  4. **« Formule à retenir »** (décision du 23/12/2026) : j'entoure une formule dans une fiche de biostatistique ou de biophysique, et elle a sa flashcard dans le paquet « Formules » (section 9.2), sans exception, même si elle porte le repère F.
  Une marque peut être modifiée, changée d'usage ou supprimée (corbeille de 30 jours).

### 7.6 Podcast du cours de demain
- Grâce à l'emploi du temps importé (section 10.6 bis), le site sait quels cours j'ai le lendemain et quelle fiche leur correspond (section 7.3 bis). Pour chacun, il prépare un **podcast audio d'environ 3 minutes** (environ 400 à 450 mots), à écouter la veille au soir ou sur le trajet.
- **Contenu**, dans cet ordre :
  1. les **grandes lignes** du cours ;
  2. les **points à surveiller** : les notions compliquées ;
  3. **ce qui tombe souvent** : les notions ✪, ✪✪ et ✪✪✪ de la fiche, et ce que les annales de ce chapitre interrogent le plus souvent (quand les annales sont importées) ;
  4. une phrase finale « à retenir ».
- **Sources** : uniquement la fiche (l'édition de l'année précédente, la seule disponible avant le cours) et les annales du chapitre. Gemini n'ajoute **rien** qui n'y soit pas. Un ton clair et naturel, comme un camarade qui explique, sans jargon inutile.
- **Anatomie** (pas de fiche de l'année précédente, section 6.2) : le podcast s'appuie seulement sur l'intitulé du cours et les annales du chapitre, et le dit en une phrase au début. S'il n'y a pas non plus d'annales, pas de podcast pour ce cours (« pas de podcast : aucune source »).
- **Préparation** : la veille, avec les tâches du soir (section 6.4), après la mise en cache des PDF (section 7.3 bis), via la file d'attente de Gemini. Deux appels par cours : le **texte** (niveau 1, réservé d'avance par le budget du jour, section 2.4 ; si le quota manque malgré tout, il descend le classement au lieu d'attendre, car j'écoute le podcast sur le trajet, avant la remise à zéro du quota, 9 h en général), puis la **voix** (modèle « voix », section 2.2). Si « Changer ce cours » modifie un cours (section 10.6 bis-3), son podcast est refait. Pour une matière stable, le texte et la mini fiche d'un cours peuvent être préparés jusqu'à 3 jours à l'avance, avec les cartes préparées d'avance (section 9.1) ; la **voix** n'est faite que la veille, son quota étant à part.
- **Écoute** : dans le bloc « Cours de demain » puis « Cours du jour », et sur la ligne du pense-bête : lecture et pause, recul et avance de 15 secondes, vitesse 1×, 1,25× ou 1,5×, et **« Tout écouter »** qui enchaîne les cours dans l'ordre de la journée. Bouton « Lire le texte » pour voir le texte du podcast.
- **Écran verrouillé** : la lecture passe par un vrai fichier audio (élément `<audio>`) et l'API Media Session (commandes sur l'écran verrouillé), pour continuer écran éteint. À **tester sur iPad** dans l'app installée. Si ça ne marche pas, ou pour écouter sur mon iPhone, un bouton **« Partager »** ouvre le menu de partage de l'iPad (AirDrop vers l'iPhone, enregistrement dans Fichiers). Pour enchaîner plusieurs fichiers (« Tout écouter », cartes audio), garder **un seul** élément `<audio>` et changer sa source à la fin de chaque fichier : iPadOS refuse souvent de lancer un nouvel élément audio sans appui. Le fichier suivant est préparé **avant** la fin du fichier en cours (source déjà lue dans la base et prête), jamais au moment du changement : écran verrouillé, Safari peut suspendre le site entre deux fichiers. Test sur l'iPad écran verrouillé à l'étape du podcast.
- **Format** : la voix de Gemini est convertie en fichier lisible par Safari (MP3 encodé sur l'iPad par une petite bibliothèque libre, par exemple lamejs : environ 1,5 Mo pour 3 minutes ; WAV, environ 9 Mo, seulement en dernier recours). Seuls les podcasts des 7 derniers jours sont gardés sur l'iPad. Le **texte** fait partie de la sauvegarde ; le fichier audio non, car il se refait à partir du texte.
- **Quota du modèle voix** (sections 2.2 et 2.4 : 40 appels par jour au total, 3 par minute et par modèle) : un seul appel « voix » par podcast, espacés d'au moins une minute (à vérifier à l'étape du podcast : si l'audio produit compte dans la limite de 10 000 jetons par minute d'un modèle vocal, un podcast de 3 minutes en fait déjà près de 6 000). Si le quota du jour ne suffit pas pour tous les podcasts du lendemain, ils sont faits dans l'ordre de la journée, et les autres se lisent avec la voix de l'iPad (repli ci-dessous) ; le site le dit.
- **Repli** : si le modèle « voix » n'est pas disponible (quota atteint, modèle retiré), le site lit le texte avec la **voix de l'iPad** (synthèse vocale de Safari). Dans ce cas, l'écran doit rester allumé pendant l'écoute, et le site le dit.
- **Mini fiche** : avec le texte du podcast (même appel à Gemini), une mini fiche de **5 à 8 lignes** : les grandes lignes et les 2 ou 3 points à surveiller, à lire en 30 secondes avant d'aller en cours. Affichée sous le cours dans le bloc « Cours de demain », puis « Cours du jour ». Mêmes sources et mêmes règles que le podcast.
- **Prétest** : bouton « Prétest » sur chaque cours du lendemain : **3 à 5 questions** du chapitre (annales, sinon QCM supplémentaires, sinon QCM générés, section 8.10), à faire avant d'avoir eu le cours. Se tromper avant le cours aide à mieux retenir pendant. La correction s'affiche après chaque question. Les questions sont marquées « vues en prétest ».
- Le podcast, la mini fiche et le prétest n'entrent dans aucun score, aucune moyenne ni aucune statistique.

### 7.7 « Explique-le » : conversation vocale avec Gemini
- Bouton **« Explique-le »** dans la page chapitre (et en tâche facultative dans les J à partir du J3) : une **conversation à voix haute** avec Gemini, comme un appel. Je parle, il répond à voix haute, je peux le couper.
- **Son rôle** : un camarade exigeant qui me fait réviser. Il me demande d'expliquer une notion du chapitre (je la choisis, ou il en propose une parmi les ✪✪✪, les « Tombe à l'examen » et les angles morts), m'écoute, me relance (« Pourquoi ? », « Et dans le cas inverse ? ») et corrige ce qui est faux ou oublié. Il s'appuie **uniquement sur la fiche du chapitre**, qu'il reçoit au début. Réponses courtes, en français, sans compliments automatiques.
- **À la fin** (bouton « Terminer ») : un résumé écrit (un appel normal au modèle intermédiaire, à partir de la transcription), avec ce que j'ai bien expliqué, mes oublis et mes erreurs, chacun avec la page de la fiche. Boutons « Ajouter au carnet » (erreurs) et « Créer des flashcards » (oublis qui n'ont pas de carte).
- **Technique** : API Live de Gemini (modèle « conversation », section 2.2), micro de l'iPad avec annulation d'écho, transcription activée pour le résumé. La clé n'est **jamais** dans l'adresse de la connexion : le site s'en sert, dans l'en-tête d'une requête, pour obtenir un **jeton éphémère** de courte durée, et c'est ce jeton qui ouvre la conversation. Durée limitée à 10 minutes par conversation (réglable), sous la durée maximale d'une session de l'API Live (à vérifier dans la documentation) et sous les 65 000 jetons par minute du modèle (section 2.4).
- **Repli** si l'API Live n'est pas disponible (quota, modèle retiré) : conversation **tour par tour**. Je parle (reconnaissance vocale de Safari si elle marche dans l'app installée, sinon l'enregistrement de ma voix transcrit par le modèle « dictée » de la section 2.2, sinon la dictée du clavier), Gemini répond par écrit, et sa réponse est lue à voix haute (modèle voix, ou voix de l'iPad).
- N'entre dans aucun score.

### 7.8 Carte mentale du chapitre
- Gemini construit une fois le **plan visuel** du chapitre à partir de la fiche : titre, parties, notions clés (✪ indiqués), chacune avec sa page. Il est mis à jour quand une nouvelle partie ou une actualisation arrive.
- Affichage en arbre (SVG), zoomable au doigt ; toucher une notion ouvre la fiche à sa page.
- Dans la page chapitre, et en tâche facultative « Vue d'ensemble » aux J7 et J14.

---

## 8. Onglet QCM

### 8.1 Trois modes
**Annales · QCM supplémentaires · Examen blanc**

### 8.2 Annales et QCM supplémentaires
- Même organisation : matière, puis chapitre, puis partie quand le QCM est découpé par partie (sinon, tout le chapitre).
- **Étape 7 (01/01/2027 ; l'emporte sur la suite de cette section)** : l'onglet a quatre listes (Annales, QCM sup, Colles, EBC) et un bloc par chapitre, ou par document pour les Séances, colles et EBC, avec « 8 sur 14 faites » et la dernière note. Toucher un bloc ouvre une petite fenêtre : jamais faites, à refaire ou toutes ; 5, 10, 20 ou tout ; correction à la fin (par défaut) ou après chaque question ; années derrière « Options » ; « Seulement ce que j'ai vu » pour un chapitre vu en partie. « À refaire » : sans tous les points, ou juste mais hésitante, la dernière fois, il y a 14 jours ou plus. Les annales sont mélangées, le reste suit l'ordre du PDF. Une question sans réponse connue n'est jamais proposée. **Réponse obligatoire (02/01/2027)** : sans case cochée, ni correction ni question suivante ; « Valider » remplace « Suivante », « Précédente » permet de changer, « Terminer » reste possible et une question sans case ne compte pas.
- **Annales** : choix d'un **intervalle d'années** (ex. 2022 à 2026), questions mélangées aléatoirement. Option « Toutes les années » (c'est-à-dire de 2021 à la plus récente, ou de 2011 en biostatistique et en biophysique, section 6.1 bis). S'il existe à la fois « 2021 PASS » et « 2021 PACES », seule la version PASS est gardée (c'est celle de CAPEC 2020-2021).
- **QCM supplémentaires** : pas de filtre par année. Ordre du PDF par défaut, case « Ordre aléatoire ».
- **Au-dessus de chaque question d'annale** : le libellé du bandeau de sa section, **recopié tel quel** (« 2025 », « 2021 PASS », « Année 2026 »…). C'est l'année de l'examen, pas l'année d'édition en haut de page.

### 8.3 Format des annales (à parser)
- Un PDF **sujet** et un PDF **corrigé** par chapitre (ex. « Annales classées corrigées – Le cytosquelette »).
- Sujet : sections par année (bandeau), questions numérotées, 5 items A à E.
- Corrigé : **deux formats** existent, le site doit gérer les deux.
  - **Ancien format** (ex. cytosquelette) : une **page de synthèse** avec la grille des bonnes réponses (ex. « 2025 Q14 : BCD »), puis, pour chaque item, **VRAI** ou **FAUX** avec une justification (mots-clés en gras).
  - **Format 2026-2027** (vérifié sur « Pharmacologie – Annales classées corrigées – Pharmacocinétique – CORRIGE ») : page 2 titrée « CORRECTION DETAILLEE D'ANNALES », **aucune grille de synthèse**. Pour chaque question, un cadre avec son numéro puis les 5 items : « A. VRAI », « B. FAUX : justification », parfois « D. VRAI : justification ». Les bonnes réponses se déduisent des VRAI, comme pour les QCM supplémentaires.
- **Bandeau d'année qui continue sur la page suivante** : une page peut commencer par des questions sans bandeau (ex. 2022 Q18 en haut de page 7). Elles appartiennent à la dernière année rencontrée.
- **Numéros d'origine non consécutifs** (ex. 2021 : Q19 à 24 puis Q29) : normal, ce sont les numéros de l'examen. Ne jamais renuméroter.
- Fautes de frappe à tolérer : « VRA » pour « VRAI », espaces manquants. Un item dont on ne trouve ni VRAI ni FAUX bloque la question, qui est signalée.
- **Contrôle de cohérence sujet / corrigé** : chaque question du sujet (année + numéro) doit avoir sa correction, avec exactement 5 items (sauf cause à effet et patron de réponses, section 8.4), et inversement. Toute différence est signalée.
- La clé d'une question d'annale est **matière + année d'examen normalisée, avec sa variante (ex. « 2021-PASS », distinct de « 2021-PACES », section 8.2) + numéro**. Le libellé brut du bandeau sert à l'affichage ; la correspondance des libellés entre SupMédical et CAPEC suit la section 8.3 bis.
- Deux écritures à normaliser : « A. FAUX : … » et « A : VRAI ».
- Certaines questions renvoient à une **image** (« cliché ci-contre ») : conserver l'image avec la question.
- Ignorer les annotations manuscrites présentes sur certains sujets.
- **Constat du 01/01/2027** : presque tous les PDF d'annales SupMédical sont tapés ; le scan reste possible. Il remplace le constat précédent, gardé pour mémoire : les annales classées SupMédical de l'année sont **scannées, sujet et corrigé**, même dans une matière sans calcul (vérifié sur deux fichiers de pharmacologie). C'est pourquoi le **contenu des questions vient en priorité de CAPEC** (tapé), et SupMédical sert surtout au classement par chapitre (section 8.3 bis).

### 8.3 bis Annales : contenu pris chez CAPEC, chapitre pris chez SupMédical
- **Décision du 01/01/2027, qui l'emporte sur toute cette section et sur la 6.1 bis** : à l'étape 6, CAPEC n'est pas lu (repoussé à l'étape 8). Le contenu, le chapitre et les réponses viennent tous de SupMédical (dossiers `ACC`), dont presque tous les PDF sont tapés.
  - Page tapée : lue par position du texte, jamais envoyée à Gemini. Page scannée : modèles rapides, question « à vérifier ».
  - Une question = matière + année (et variante) + numéro. Une réédition ajoute le nouveau et met à jour les items modifiés, sans doublon ni perte.
  - Grille et VRAI / FAUX détaillé contradictoires : le **détail** fait foi quand il est complet (chaque item a son VRAI ou son FAUX), sinon la grille. Détail complet contre grille : rien n'est signalé à l'écran, les deux valeurs restent enregistrées (01/01/2027). Un détail où tout est FAUX ne donne aucune réponse : la grille est gardée, et c'est signalé.
  - Question montrée en image : ses 5 propositions sont toujours listées dessous, même sans explication. Propositions 1 à 5 : fond vert sur les items VRAI, comme pour A à E ; jamais de rouge.
  - Chapitre relié à celui de mes fiches par le titre ; doute : le site me demande.
  - La suite de cette section ne vaut que pour le jour où CAPEC sera lu.
- **Principe** : les annales CAPEC sont **tapées** (texte fiable, à part de petites fautes de reconnaissance de caractères sur certaines pages, section 6.3 : un énoncé où une négation, un chiffre ou une lettre de réponse semble déformé est marqué « à vérifier »), alors que les annales classées SupMédical 2026-2027 sont **scannées**. Donc :
  - le **contenu** de chaque question (énoncé, 5 items, bonnes réponses, justifications) vient de **CAPEC** ;
  - les annales SupMédical servent à **savoir à quel chapitre appartient chaque question**, car elles sont classées par chapitre et gardent le **numéro d'origine** de chaque question dans son année (ex. « 2025, Q13 »).
- Le lien se fait par la clé **matière + année + numéro de question**.
- **Lecture allégée de SupMédical** : sur les pages scannées, Gemini ne relève que le **bandeau d'année**, le **numéro** et les **premiers mots de l'énoncé** de chaque question. C'est une tâche simple et fiable, bien moins risquée qu'une retranscription complète. Le chapitre est celui du fichier SupMédical (son titre).
- **Contrôles** :
  - la correspondance est confirmée en comparant les premiers mots de l'énoncé des deux côtés (ressemblance élevée exigée). **Si la clé exacte échoue** (numérotation différente, par exemple sur l'UE 2.4 où reproduction et embryologie forment une seule épreuve), un second passage cherche la question par ressemblance de l'énoncé parmi toutes les questions de la même année et de la même matière. Seulement ensuite, la question est signalée ;
  - la correspondance entre les libellés d'année (« 2025 » chez SupMédical, « Année 2024-2025 » chez CAPEC) est à vérifier sur la première matière importée avant de l'appliquer partout ;
  - quand le corrigé SupMédical est tapé (ancien format), comparer aussi les bonnes réponses : si elles diffèrent, afficher les deux corrections et signaler, sans choisir à ma place.
- Les mentions lues chez SupMédical (« Annulée », « 2nde édition ») restent attachées à la question, même quand son contenu vient de CAPEC.
- **Explications** : celles de CAPEC (qui ne justifie que les items faux) sont affichées en texte. Un bouton **« Correction SupMédical »** affiche en plus l'**image de la page du corrigé SupMédical** où se trouve la question (aucune retranscription, donc aucun risque d'erreur de lecture).
- **Année CAPEC avec le sujet mais sans la correction** : l'énoncé et les items viennent du sujet CAPEC (tapé), et seules les **bonnes réponses** sont prises dans le corrigé SupMédical. S'il est scanné, Gemini n'y relève que les VRAI / FAUX des 5 items de ces questions (tâche courte, contrôlée : exactement 5 items, un VRAI ou FAUX chacun). Ces questions gardent le signalement « à vérifier à la première utilisation ».
- **Questions sans équivalent** :
  - question CAPEC absente de SupMédical : utilisable telle quelle, avec un chapitre proposé par Gemini (section 6.1 bis) ;
  - question SupMédical de 2021 ou après mais absente de CAPEC (cas rare : la couverture est la même) : si la page est tapée, lecture normale du texte ; si elle est scannée, **retranscription complète par Gemini**, avec le signalement « à vérifier à la première utilisation » (section 6.3 bis) et un bouton pour voir l'image de la page d'origine. Un réglage permet de **masquer ces questions** si je préfère ne garder que les questions sûres.
- L'écran « Annales » de chaque matière affiche le bilan de l'import : nombre de questions venant de CAPEC, retranscrites par Gemini, signalées.

### 8.4 Biostatistique et biophysique
- Pour **tous** les QCM de ces deux matières (annales, QCM sup, Séances, EBC, annales complètes ; pour l'UE 2.3, physiologie comprise) : chaque question est affichée comme un **morceau découpé du PDF** (image), avec les cases A à E en dessous.
- Aucune retranscription des formules, pour éviter toute erreur.
- **Étape 6** : l'image est découpée dans le PDF SupMédical, d'après les positions du texte, sans le filigrane. Ce qui suit vaut quand CAPEC sera lu (étape 8).
- Pour les annales, découper de préférence l'image dans le **PDF CAPEC** (tapé : le cadre de la question se calcule à partir des positions du texte, sans Gemini). Le PDF SupMédical scanné ne sert au découpage que pour les questions absentes de CAPEC. Le découpage ne doit jamais inclure la ligne d'identification nominative en haut des pages CAPEC.
- **Étape 7** : sous l'image d'une question, seulement les lettres A à E ; les données communes restent toujours au-dessus ; à la correction, l'image du corrigé s'il contient des formules.
- Les autres matières affichent les questions en texte (extrait du PDF, ou retranscrit par Gemini pour une page scannée).
- **Format vérifié** (annales classées de biophysique, « Réactions d'oxydo-réduction 2/2 », 2026-2027) :
  - ce sujet-là est **entièrement scanné** (images, aucune couche de texte). Le découpage des questions se fait alors par **Gemini sur l'image de chaque page** : il renvoie le cadre de chaque question (numéro, année, position), une seule fois à l'import, enregistré ensuite. Si un découpage est douteux, la page entière s'affiche avec les cases de réponse à côté ;
  - les **bandeaux d'année** (« 2024 ») et les **numéros de questions** (« 25. ») sont visibles sur l'image ;
  - le **corrigé a une couche de texte** : page 2 « TABLEAU DE RÉPONSES » (grille année par année, ex. « Q25 : AE »), puis le corrigé détaillé, plein de calculs. Lire la grille par position, et afficher le **corrigé détaillé en image découpée**, comme les questions ;
  - mentions **« Annulée »** et **« 2nde édition »** dans la grille : une question annulée **reste dans les tirages et les examens blancs** (c'est une vraie question de profs), avec un badge « Annulée au concours ». Les questions annulées ont toujours une correction : elles sont notées normalement.
- **Types de questions** annoncés en début de sujet, à repérer pour le barème :
  - questions à choix multiples (une ou plusieurs réponses) ;
  - questions à réponse unique ;
  - **relations de cause à effet** (énoncé + raison, une seule lettre A à E) : réponse unique ;
  - **patron de réponses** (compléments 1 à 4 combinés, une seule lettre A à E) : réponse unique.
  Pour ces deux derniers types, la page qui explique les lettres A à E est affichée avec la question (bouton « Rappel des consignes »).
- **Formulaire et constantes (biophysique uniquement)** : le sujet contient la page officielle « Constantes physiques / Formulaire » (dans les annales comme dans les Séances, où c'est une image au milieu du fichier). Le site la récupère à l'import (image de la page) et l'affiche avec un bouton **« Formulaire »**, toujours visible pendant les QCM, les annales et les examens blancs de biophysique, comme au concours. Il s'ouvre dans un panneau à côté de la question, sans la cacher. On garde la version la plus récente.
- **Biostatistique : pas de formulaire** au concours, donc pas de bouton.
- **Données communes** (« Questions 22 à 24 : Données communes ») : l'énoncé partagé est affiché **en entier au-dessus de chaque question** concernée, à chaque fois, même dans un tirage aléatoire ou un examen blanc où ces questions ne se suivent pas.

### 8.5 Types de questions et barème
- **QCM à choix multiples** (la grande majorité) : 1 point au départ, **−0,2 par item mal traité** (item faux coché ou item vrai non coché), minimum 0. Une question où **aucune case n'est cochée** vaut 0. Calcul en nombres entiers, en cinquièmes de point (départ à 5, −1 par item mal traité), pour éviter les erreurs d'arrondi.
- **QCM à choix unique** : 1 si la réponse est bonne, 0 sinon.
- **Relations de cause à effet** et **patron de réponses** (section 8.4) : réponse unique, donc barème du choix unique. Ces types et les **données communes** peuvent apparaître dans **toutes les matières**, pas seulement en biophysique.
- Le type est repéré dans le sujet (consignes en début de sujet, ou en-tête de section), sinon fixé par matière dans les réglages.
- La comparaison se fait **toujours avec les lettres à cocher** du corrigé, jamais avec les mots VRAI et FAUX (questions « inexactes », étape 7).
- **Note sur 20** = total des points ÷ nombre de questions × 20.
  - Exemple : 24,6 points sur 30 questions donnent 16,4/20.

### 8.6 Correction (hors examen blanc)
- **« Correction à la fin »** par défaut, ou **« après chaque question »**, choisie dans la petite fenêtre avant de commencer (étape 7).
- Bouton **« Voir la réponse »** sur chaque question, pour forcer la correction d'une question (utile pour les longs exercices de calcul). Une fois la réponse vue (ou la question validée en correction immédiate), la question est verrouillée : je ne peux plus changer mes cases.
- Pour chaque item : vrai ou faux, et l'**explication du corrigé**.
- Trois aspects bien distincts : bonne réponse cochée (fond vert plein), bonne réponse oubliée (bord vert en pointillés, étiquette « Oubliée »), cochée à tort (rouge). Jamais de rouge ailleurs.
- **« Lire le cours »** (un bouton par question, étape 7) ouvre la fiche du chapitre à la page de la notion, sinon à la première page de sa partie, et le retour ramène exactement à la question.
- **Place d'une question dans la fiche** (étape 7) : calculée d'après sa partie (annales et QE), sinon cherchée une seule fois par un modèle rapide de Gemini, qui donne la page de la notion et la dernière page nécessaire pour répondre, ou « pas sûr ». Une page impossible fait refuser la réponse. Elle est gardée avec la question, retrouvée par le contenu si la fiche change, et je peux la corriger avec « − » et « + » : ma correction n'est jamais remplacée. Bouton « Tout placer dans le cours » dans les « Options » de l'onglet QCM ; interrupteur « Placer les questions dans le cours » dans les réglages, allumé au départ.
- **Indice de confiance, item par item** : chaque item est considéré comme **sûr par défaut**. Un petit bouton « Hésitant » sur **chaque item** (pas sur la question entière), à activer seulement en cas de doute. Un item juste donné en hésitant compte comme un point faible dans le score de maîtrise.
- **Type d'erreur** : sur chaque item raté, et seulement là, un bouton « ⋯ » ouvre une petite fenêtre facultative (étape 7) : « Pas appris », « Confusion », « Lu trop vite », « Calcul », « Inattention ». Les statistiques (section 12.2) montrent où je perds mes points, avec un conseil simple écrit dans le code, sans Gemini (beaucoup de « Lu trop vite » : « Lis l'énoncé jusqu'au bout, attention aux négations »). « Confusion » propose un tableau de confusions (section 9.10).

### 8.7 Assistant Gemini
- Sur chaque question corrigée, bouton **« Expliquer »** : un panneau s'ouvre à droite.
- Premier message : une explication automatique. Gemini reçoit la question, les 5 items, la bonne réponse, l'explication du corrigé et l'extrait du cours (l'image découpée pour la biostatistique et la biophysique).
- Je peux ensuite poser des **questions de suivi** dans le panneau.
- **Modèle** : niveau 2 (tableau de la section 2.4), pour garder le quota du niveau 1 ; quand son quota est épuisé, la demande descend le classement (section 2.2). Si tout est épuisé, le panneau le dit et ne propose que « Approfondir dans Gemini ou Claude ».
- Bouton **« Approfondir dans Gemini ou Claude »** (section 2.4) : il prépare la demande (question, items, corrigé, extrait du cours, image de la question) pour que je la lise dans l'application de mon choix.
- Règles données à Gemini :
  - **Le corrigé fait foi.** En cas de désaccord, il le signale au lieu de contredire la correction.
  - Les calculs sont expliqués **sans calculatrice** (calcul mental, approximations), comme au concours.
- Bouton **« Créer une flashcard »** dans le panneau (carte de niveau de détail 2, visible avec le réglage par défaut ; même chose pour une carte que je crée à la main).
- La conversation est effacée à la fermeture du panneau.
- Pendant un examen blanc, l'assistant n'est disponible **qu'à la fin**.

### 8.8 Fin de séance
- Bouton **« + Carnet » sur chaque item**, disponible pendant la correction, et liste récapitulative des items ratés en fin de séance. On ajoute au carnet un item précis, pas la question entière.

### 8.9 Examen blanc
- **Toujours sur une seule matière**, correction à la fin, chronométré.
- Choix :
  - **Par matière** : sujets complets des annales CAPEC (section 6.1 bis), un sujet par année, choisi dans une liste.
  - **Personnalisé** : je coche les chapitres, je choisis la source (annales ou QCM supplémentaires) et le nombre de questions dans un menu : **5, 10, 15, 20, 25, 30, 35**. Durée au prorata (section 3).
  - **Examens blancs SupMédical** (`EBC1 sujet en ligne.pdf` + `EBC1 correc.pdf`, `EBC2…`, à la racine du dossier de la matière, année précédente et année en cours) : de vrais sujets d'examen blanc avec leur correction, à intégrer comme les autres examens blancs. Ils apparaissent dans la même liste que les annales CAPEC, sous leur nom (« Examen blanc SupMédical n°1 »), avec la durée officielle de la matière (section 3) au prorata du nombre de questions. Mêmes règles que tout examen blanc : chronomètre, pause, dépassement, deux notes (seule la note brute compte dans « Examens » des Moyennes). Lecture comme les annales (texte ou Gemini selon les pages, parfois **toutes en images**), faite à l'étape 6 ; les passer chronométrés : étape 8. Les nouveaux EBC de l'année en cours sont détectés par la vérification quotidienne et signalés dans le pense-bête (« Nouvel examen blanc disponible : biologie cellulaire »).
    - **Format vérifié** (EBC 1 d'anatomie 2026-2027, `EBC-1-sujet-etudiant.pdf` et `EBC-1-corrige.pdf`, tapés sous Word ; les noms varient : « sujet en ligne », « sujet etudiant ») :
      - sujet, page 1 : « Épreuve blanche n°1 », matière, **composition** (« 20 QCM + 1 schéma »), nombre de pages, « Aucune calculatrice », consignes de la grille-réponse (à ignorer). La composition sert à fixer la durée (section 3) ;
      - pages blanches à ignorer ;
      - questions numérotées à partir de 1, 5 items A à E (« laquelle (lesquelles) est (sont) vraie(s) ? ») ;
      - corrigé : couverture « Anatomie · EBC 1 · Corrigé », puis pour chaque question « A. VRAI. » ou « C. FAUX. justification » (un **point** après FAUX, pas deux-points), parfois dans des cadres avec des mots soulignés. Les bonnes réponses se déduisent des VRAI ;
      - cet exemple vient du **semestre 1** (une seule matière d'anatomie), il sert uniquement à vérifier le format. Au semestre 2, il y a des EBC **distincts pour chacune des 3 matières d'anatomie** : chaque EBC est rangé dans sa matière, comme pour les autres matières. Gemini rattache seulement chaque question à son chapitre, à l'import, pour les statistiques ;
      - partie schéma : voir section 8.9 ter.
  - **Séances SupMédical** : « Séance 1, Séance 2… » de la matière. Ce sont des QCM qui mélangent plusieurs chapitres : la séance entière n'est rattachée à aucun chapitre, mais chacune de ses questions l'est (section 6.3). Elles ont le corrigé de SupMédical, lu à l'étape 6 (01/01/2027) : plus de corrigé généré par IA. De même pour les **colles**. Durée au prorata.
- Matières sans calcul : annales complètes converties en QCM interactifs. Biostatistique et biophysique : questions découpées (section 8.4).
- **Anatomie** : chaque examen comprend **1 schéma**, sauf les **Séances SupMédical**, qui ne contiennent que des QCM (leur note est celle des QCM). Pour les EBC, c'est le **schéma à dessiner** du sujet (section 8.9 ter). Pour les autres examens (par matière, personnalisés), c'est par défaut un **exercice généré** à partir d'un fond de schéma des chapitres choisis (section 8.9 quater) ; l'exercice est généré **avant** le départ du chronomètre ; si Gemini est indisponible (quota, pas de réseau), le site reprend un exercice déjà généré et pas encore fait. S'il n'y a ni fond de schéma pour ces chapitres ni exercice disponible, c'est un schéma à légendes masquées (section 9.3, paquet Schémas) : je révèle chaque cache et note moi-même si j'avais juste. Note schéma = légendes justes ÷ total × 20. **Note finale = 70 % QCM + 30 % schéma.**
- Rappel affiché au début : « Sans calculatrice ».
- **Chronomètre** :
  - **Jamais de blocage** : à la fin du temps, le chronomètre passe en couleur d'accent et compte le dépassement. Je peux toujours finir.
  - Bouton **Pause** : arrête le chronomètre et masque le sujet. Le temps de pause n'est pas compté.
- **Deux notes à la fin** :
  - **note brute**, sans tenir compte du temps ;
  - **note avec pénalité**, **à titre informatif seulement** (elle n'entre dans aucune moyenne) : par défaut **−0,5/20 par tranche de 10 minutes de dépassement commencée** (hors pauses), modifiable dans les réglages, sans jamais descendre sous 0/20. Le dépassement compte dès la première seconde.
- Récapitulatif : temps réel, dépassement, nombre de pauses.
- **Temps par question** : le site enregistre le temps passé sur chaque question (pauses exclues). À la correction et dans les statistiques : les questions qui ont pris plus de deux fois le temps prévu (section 3), et mon temps moyen par matière comparé au temps prévu.
- Bouton **« Je passe »** : la question part à la fin de l'examen, pour y revenir comme au concours. Avant de rendre, la liste des questions passées et sans réponse s'affiche.

### 8.9 bis Corrigé des Séances généré par Gemini
**Corrigé le 01/01/2027** : les corrigés des Séances existent, le site les lit (section 6.3). Un sujet sans corrigé n'est pas lu, il est signalé. Ce qui suit ne sert donc plus ; à l'étape 8, décider s'il faut le garder pour les sujets qui n'auraient vraiment jamais de corrigé.

Je n'ai pas accès aux corrigés des Séances SupMédical. Le site les génère, une seule fois à l'import, à partir de mes cours. Comme une erreur de correction me ferait apprendre une erreur, ce corrigé est encadré strictement :
- **Sources** : uniquement les fiches de cours des chapitres concernés (Gemini repère d'abord le chapitre de chaque question, puis reçoit les fiches correspondantes). Le niveau de réflexion le plus élevé est utilisé. Si la fiche du chapitre n'existe pas encore (fiche d'anatomie en attente, section 6.2), la question reste « correction en attente » et sera corrigée à l'arrivée de la fiche ; ma fiche perso ne sert jamais de source de correction.
- **Traitement par chapitre**, via la file d'attente (section 2.4) : un appel regroupe toutes les questions de la séance qui portent sur un même chapitre, avec la fiche de ce chapitre seulement (le quota gratuit compte les requêtes, pas leur taille). Une séance peut donc mettre un moment à être corrigée : elle reste jouable, avec le badge « Correction en cours » sur les questions pas encore traitées.
- **Pour chaque item** : vrai ou faux, une justification courte, et la **référence du passage du cours** qui le prouve (fiche + page), cliquable.
- **Deux corrections indépendantes** sont générées, **par deux modèles différents** (ils se trompent moins souvent de la même façon) : la première part du niveau 1, avec la règle du seuil et la descente du classement (section 2.4) ; la seconde est faite par le vérificateur s'il a réussi son test (ci-dessous), sinon par le meilleur modèle disponible autre que celui de la première. Un item est **« sûr »** seulement si les deux concordent **et** qu'un passage du cours le justifie. Sinon il est **« incertain »**.
- Questions de **calcul** (biophysique) : Gemini résout pas à pas, sans calculatrice, à partir de l'image de la question. Même règle des deux résolutions concordantes.
- **Affichage** : badge **« Corrigé généré par IA »** sur la séance, et sur chaque item incertain un badge **« Incertain »** avec le passage du cours le plus proche.
- **Notation** : une question avec au moins un item incertain est **corrigée mais pas notée** (exclue de la note sur 20, qui est calculée au prorata des questions notées). Le récapitulatif indique combien de questions ont été notées.
- **Moyennes** : les notes de Séances sont rangées dans « Examens » avec la mention « corrigé IA ».
- **Correction manuelle** : sur chaque item, je peux basculer vrai / faux au stylet. Ma correction **remplace** celle de Gemini, et l'item devient « sûr ».
- **Grille officielle** : si j'obtiens un jour les bonnes réponses (correction orale en séance, par exemple), un champ de saisie rapide (« 1 : AE, 2 : B… ») les enregistre. Elles remplacent tout le corrigé IA (qui reste gardé en archive, jamais effacé), et la séance perd son badge. Les notes déjà obtenues sont recalculées à partir de mes réponses, qui ne changent pas.
- **Vérificateur Gemini Decision (à tester à l'étape 8)** : Gemini Decision 2 ne rédige pas de texte, il renvoie une probabilité pour chaque question oui/non posée sur un même contenu, et le contenu partagé n'est compté qu'une fois par requête. Ici, le contenu est le passage de la fiche et les questions sont les 5 items (« d'après ce passage, cet item est-il vrai ? »).
  - **Test d'acceptation** : sur des questions d'annales dont la correction officielle est connue (au moins 100 items, chapitres variés), comparer l'accord avec la correction officielle de (a) la paire modèle principal + modèle intermédiaire et (b) la paire modèle principal + vérificateur. Si (b) fait au moins aussi bien, le vérificateur devient le deuxième correcteur ; sinon il reste désactivé, et le deuxième correcteur est le meilleur modèle disponible autre que celui de la première correction. Le seuil de probabilité qui rend un item « sûr » est fixé pendant ce test, jamais avant. Claude Code n'a pas ma clé : ce test se lance depuis la page Diagnostic (bouton « Tester le vérificateur »), étalé sur plusieurs jours avec un plafond d'appels par jour (réglable), et sans les questions de calcul (biophysique, biostatistique), pour lesquelles un oui ou non sur un extrait de cours ne convient pas.
  - **Avant tout envoi de contenu** : vérifier les conditions de données de l'API Decisions au niveau gratuit pour un utilisateur en France (section 2.4, « Mes contenus ») ; si elles ne conviennent pas, le vérificateur reste désactivé. Le modèle est sorti le 15 décembre 2026 : relire sa documentation avant de coder (format exact de la requête et de la réponse).
  - **Même test, mêmes règles** pour la vérification des QCM générés (section 8.10, étape 22) et pour le rattachement d'une question à un chapitre, où les chapitres SupMédical des annales servent de référence. Ce rattachement est codé à l'étape 6 avec le modèle rapide seulement ; le test du vérificateur sur le rattachement se fait ici, à l'étape 8, et s'il le réussit, le vérificateur sert aux imports suivants. Le compte rendu de l'étape donne le taux d'accord mesuré et la décision.

### 8.9 ter Schéma à dessiner (EBC d'anatomie)
- **Constat** : dans l'EBC d'anatomie, le schéma n'est pas un schéma à légender. C'est une **consigne** (« Complétez ce dessin en faisant figurer les segments fixes du tube digestif… Légendez… Donnez un titre et une orientation ») et un **fond de schéma** à compléter en dessinant. Le corrigé montre le **schéma complété** (dessin en couleur) avec ses **légendes en vrai texte** (« œsophage », « pylore », « T10 »…), un titre et l'orientation.
- Pendant l'examen : la consigne s'affiche au-dessus du fond de schéma, et je **dessine dessus à l'Apple Pencil** : crayon (2 ou 3 couleurs, 2 épaisseurs), gomme, annuler / rétablir, zoom à deux doigts. Le doigt sert uniquement à déplacer et zoomer, jamais à dessiner.
- **Moteur de dessin** (créé pour l'annotation des fiches, section 7.5, et réutilisé ici, sur les fonds de schéma de l'onglet Cours, section 7.4, pour les exercices générés, section 8.9 quater, et pour les caches des schémas, section 9.3) :
  - **aucun retard** entre la pointe et le trait (le stylet envoie beaucoup de points par seconde) : dessiner le trait en cours directement sur le canvas (avec les points intermédiaires du stylet, `getCoalescedEvents`, si Safari le propose), sans mettre à jour l'interface ni le stockage à chaque mouvement ; enregistrer le trait seulement quand le stylet se lève, simplifié à ce moment-là (points inutiles retirés, par exemple par l'algorithme de Ramer-Douglas-Peucker, coordonnées arrondies à 4 décimales) pour que le fichier « traits » reste léger ;
  - une petite marge (environ 24 px) autour de la zone de dessin, pour ne pas déclencher les gestes système des bords de l'écran ;
  - **main posée sur l'écran** : je dessine souvent la paume appuyée. Un seul contact du doigt ou de la paume ne doit **jamais** bloquer le stylet. Seul le début d'un vrai geste à **deux doigts** (déplacer, zoomer) annule le trait en cours, s'il a commencé il y a moins d'environ 150 ms ; au-delà, le trait est terminé et gardé, puis le geste s'applique ;
  - **netteté** : la résolution interne du calque de dessin suit la taille affichée × `devicePixelRatio`, pour des traits nets au zoom, mais elle est calculée pour la **zone visible**, jamais pour toute l'image agrandie (un calque de 200 % × 2 dépasserait la mémoire de Safari, section 2.4) : au zoom, redessiner les traits enregistrés à la nouvelle échelle ; sur le grand écran externe, plafonner la densité du calque (par exemple à 1,5) pour rester sous la limite de mémoire ;
  - la zone de dessin bloque les gestes natifs de Safari (`touch-action: none`) ; le tracé ne réagit qu'au stylet (Pointer Events, `pointerType === 'pen'`) ; le déplacement et le zoom à deux doigts (`pointerType === 'touch'`) sont gérés par le site lui-même, avec la même transformation pour le fond de schéma et le calque de dessin, pour qu'ils restent alignés ;
  - le dessin est fluide, sans décalage avec la pointe du stylet (même exigence que les caches, section 12 bis), et enregistré au fur et à mesure.
- À la correction : mon dessin et le schéma corrigé s'affichent **côte à côte** (ou en superposition, au choix). Le site liste les **éléments attendus** du corrigé : chaque légende (lue dans la couche de texte du corrigé, ou par Gemini si elle est en image), plus « Titre » et « Orientation ». Je coche moi-même chaque élément juste. Note schéma = éléments justes ÷ total × 20, puis **70 % QCM + 30 % schéma**.
- Mes dessins d'EBC sont conservés et consultables depuis l'historique des examens.
- **Gemini ne corrige jamais mes dessins** : juger si une structure est dessinée au bon endroit, avec le bon trajet, n'est pas assez fiable, et une fausse correction me ferait apprendre une erreur. La correction se fait toujours par moi, avec la liste des éléments attendus et le schéma modèle à côté.

### 8.9 quater Exercices de schéma générés à partir des fonds de schéma
- Bouton **« Générer un exercice »** sur chaque fond de schéma (onglet Cours, section 7.4), et dans l'examen blanc d'anatomie.
- Gemini rédige une **consigne dans le style du concours et des EBC** (« Complétez ce dessin en faisant figurer… Légendez… Donnez un titre et une orientation »), adaptée à ce fond de schéma : trajet d'un nerf ou d'un vaisseau, innervation ou vascularisation d'une région, insertions, projections vertébrales, éléments d'une vue donnée…
- **Ancrage obligatoire dans le cours** : Gemini reçoit le fond de schéma **et** les pages de la fiche du même chapitre qui contiennent le schéma complété correspondant (même vue) et le texte associé. L'exercice ne demande **que** ce qui figure dans la fiche. Si aucun schéma complété correspondant n'est trouvé dans mes fiches, l'exercice n'est pas généré et le site me le dit.
- Avec la consigne, Gemini produit la **liste des éléments attendus** (chaque structure à dessiner, chaque légende, plus « Titre » et « Orientation »), chacun avec la page de la fiche qui le justifie.
- Je dessine à l'Apple Pencil (section 8.9 ter). À la correction : mon dessin, le **schéma complété de la fiche** à côté (le modèle), et la liste des éléments attendus, que je coche moi-même. Note schéma = éléments justes ÷ total × 20.
- Chaque exercice est enregistré (consigne, liste, fond de schéma) et peut être refait. Bouton **« Nouvel exercice »** pour en générer un autre sur le même fond, sans répéter une consigne déjà faite.
- Les éléments ratés peuvent être ajoutés au carnet, comme un item de QCM.
- Un exercice fait **en dehors d'un examen blanc** (depuis l'onglet Cours) ne compte dans aucune moyenne : sa note apparaît seulement dans les statistiques de la matière (« Schémas : 12 exercices, 74 % d'éléments justes »).

### 8.10 QCM générés par IA (chapitres sans annales)
- Pour les chapitres qui ont **peu ou pas de questions** (cours nouveaux cette année, anatomie, moins de 20 questions disponibles) : bouton **« Générer des QCM »** dans la page chapitre. Les J qui manquent de questions utilisent aussi ces QCM (section 10.3).
- Gemini (niveau 1, réflexion élevée ; règle du seuil et descente du classement : section 2.4) écrit des questions **dans le style du concours et des annales du chapitre** (énoncé, 5 items A à E, vrais et faux mélangés, pièges habituels, section 8.11), **uniquement à partir de la fiche**. Pour chaque item : vrai ou faux, une justification courte, et la page de la fiche qui le prouve.
- **Vérification** : un second appel, indépendant et fait par **un autre modèle que celui qui a écrit les questions** (le vérificateur s'il a réussi son test, section 8.9 bis, sinon le meilleur modèle disponible du classement, section 2.4), répond aux questions à partir de la fiche sans voir les réponses. Si les deux ne sont pas d'accord sur un item, la **question est rejetée**, refaite une fois, puis abandonnée. Les contrôles par le code de la section 2.4 s'appliquent (5 items, lettres A à E). Une question générée n'est donc jamais affichée « incertaine ».
- Badge **« QCM généré par IA »**. Les notes comptent dans la moyenne « Entraînement » et dans le score de maîtrise, avec la mention « IA ». Bouton « Signaler une erreur » sur chaque question : elle est retirée et remplacée.
- Générés par lots de 10, enregistrés (sauvegarde « contenu »), jamais refaits pour rien. En anatomie, uniquement à partir de la fiche de l'année.

### 8.11 Pièges classiques
- Une fois par chapitre, à l'import des annales, Gemini relit les **items faux** des annales et leurs justifications, et regroupe les **pièges qui reviennent** : inversions, chiffres ou unités modifiés, « toujours » et « jamais », termes voisins confondus, cause et conséquence inversées… Chaque piège : une règle courte, et 1 ou 2 vrais items d'annales en exemple (année et numéro).
- Affichage : une section **« Pièges du chapitre »** dans la page chapitre, et un paquet **« Pièges »** (recto : l'item piège ; verso : « Faux », la correction et la règle) qui suit la répétition espacée.
- Repris dans le rapport veille de colle (section 10.6 quater) et dans le J éclair (un piège par soir).

### 8.12 Calcul mental (biostatistique et biophysique)
- Au concours, pas de calculatrice. Un bouton **« Calcul mental »** (onglet QCM) lance une série de **2 minutes** d'exercices **créés par le code**, avec des réponses exactes et sans Gemini : puissances de 10 et notation scientifique, logarithmes (log 2 ≈ 0,3 ; log 3 ≈ 0,48 ; ln 2 ≈ 0,69 ; ln 10 ≈ 2,3), racines, fractions et pourcentages, exponentielles et demi-vies (2⁻ⁿ), conversions d'unités utiles en biophysique.
- Réponse au clavier, tolérance réglable pour les approximations (± 5 % par défaut). Après une erreur, l'astuce de calcul correspondante (textes fixes, vérifiés par des tests).
- Score et meilleurs temps par thème. Facultatif au début des J de profil Méthode (2 minutes d'échauffement). Je pourrai ajouter mes propres thèmes.

### 8.13 Concours blanc complet
- **Deux ou trois fois avant la période de révision finale** (par exemple mi-février, mi-mars, et pendant la pause pédagogique) : les **8 matières** en conditions réelles, sur un week-end.
- Je choisis les dates ; le site place les épreuves dans l'agenda (aucun J pendant), dans l'ordre officiel s'il est connu (section 3), avec les durées officielles, sans calculatrice, schéma compris en anatomie. Chaque épreuve est un examen blanc par matière : un sujet CAPEC pas encore fait, sinon un examen personnalisé à partir d'annales que je n'ai pas vues récemment.
- **Bilan** : note par matière, moyenne générale pondérée par les coefficients, comparaison avec les concours blancs précédents, dépassements, temps par question. Les notes comptent dans la moyenne « Examens ».

### 8.14 Analyse des annales (ce qui retombe chaque année)
- **Constat** : les profs reposent souvent les mêmes questions. D'une année à l'autre, une grande partie des items porte sur les mêmes notions (parfois plus de 70 %). Certains sont repris presque mot pour mot, ou simplement inversés (« c'est une microvillosité » / « ce n'est pas une microvillosité »).
- Bouton **« Analyser les annales »** par matière, proposé aussi quand une nouvelle année d'annales arrive. Sur toutes les annales de la matière (2021 et après, CAPEC et SupMédical) :
  1. Gemini rattache chaque item à une **notion** (une idée précise du cours, avec sa page de fiche) ;
  2. le **code**, et non Gemini, compte pour chaque notion le nombre d'années où elle tombe et le nombre d'items ;
  3. Gemini repère les **items récurrents** : le même item, reformulé ou inversé, posé plusieurs années.
- **Résultat**, par matière puis par chapitre :
  - **« Ce qui tombe le plus »** : les notions classées par nombre d'années (« tombe 5 années sur 6, 14 items »), avec les items d'annales cités (année et numéro, cliquables), la page de la fiche et mes cartes sur cette notion. Les plus fréquentes sont marquées **« À maîtriser en priorité »** ;
  - **items récurrents** : regroupés, avec leurs versions vraies et fausses côte à côte. Ils forment un paquet **« Items récurrents »** (recto : l'item ; verso : vrai ou faux, avec la correction) ;
  - en **biostatistique et biophysique, « Calculs incontournables »** : les types de calcul qui tombent chaque année (par exemple intervalle de confiance, test du khi-deux, demi-vie, osmolarité), avec leur fréquence, la méthode **telle que les corrigés la donnent**, et un bouton « M'entraîner » qui lance toutes les questions d'annales de ce type. Un type de calcul est « maîtrisé » quand je réussis les 3 dernières questions de ce type.
- **Effets dans le reste du site** : les cartes des notions « À maîtriser en priorité » portent le badge « Tombe souvent » et sont traitées comme des ✪✪✪ (section 9.1). Elles passent en premier dans le J éclair, les angles morts, la fiche de dernière minute et le podcast (« ce qui tombe souvent »).
- **Contrôles** : chaque item cité doit exister (année et numéro vérifiés par le code) ; les chiffres sont toujours calculés par le code ; une notion sans page de fiche correspondante est signalée.
- Une seule analyse par matière, refaite seulement quand une nouvelle année d'annales arrive.

---

## 9. Onglet Flashcards

### 9.1 Génération par Gemini
- **Moment** : quand j'ajoute un cours dans le tableau de suivi (J0), pas avant. Je vérifie les cartes avec le cours encore frais en tête. **Exception, anatomie** : si la fiche de l'année n'est pas encore publiée, la génération normale attend son arrivée ; en attendant, seulement des flashcards provisoires tirées de ma fiche perso, si je l'importe (section 6.2). **Autre exception, les matières stables** : leurs cartes peuvent être préparées d'avance (point suivant), mais ne deviennent actives qu'au J0.
- **Cartes préparées d'avance** (matières « stables », réglages de la section 13.2, interrupteur de la section 13.1) : pour une matière que je marque « stable » (sa fiche change peu ou jamais), le site peut générer les flashcards d'un cours **avant le J0**, à partir de l'édition de la fiche disponible à ce moment (celle de l'année précédente, section 7.3 bis), avec la plage de pages de la partie (section 6.5 bis). Il le fait pour les cours de l'**emploi du temps importé** (section 10.6 bis) des **3 prochains jours** (réglable de 1 à 3), après les tâches du soir (section 6.4), seulement avec du quota du modèle principal au-dessus du seuil réservé (section 2.4), site ouvert, écran allumé (même contrainte que ci-dessous).
  - La génération, la relecture et les contrôles sont **exactement les mêmes** qu'au J0 (environ 3 appels par cours). Seul l'état change : les cartes sont **« préparées »**, invisibles dans les révisions, hors du score de maîtrise, des statistiques et du compteur de cartes dues. Rien n'apparaît dans le tableau de suivi tant que je n'ai pas ajouté le cours.
  - **Au J0** (quand j'ajoute le cours), elles passent à « actives » **sans nouvel appel**, avec le même premier passage de vérification, et l'écran « Préparation » affiche « déjà prêt ». Le site compare alors l'édition de la fiche avec celle qui a servi : identique, rien à refaire ; plus récente, les règles de la section 6.6 s'appliquent (passages ajoutés : génération ciblée ; passages retirés : cartes archivées ; « Pas de modification » : rien). Si le texte a changé sans qu'aucune actualisation ne soit reconnue (« cas imprévu » de la section 6.6), la notification me demande de vérifier, et les cartes préparées restent en attente.
  - Si le cours n'est jamais ajouté (supprimé de l'emploi du temps, ou remplacé par « Changer ce cours », section 10.6 bis-3), ses cartes préparées sont **archivées**, jamais effacées.
  - Pas pour l'anatomie (pas de fiche de l'année précédente, section 6.2), ni pour un cours dont la fiche n'est pas rapprochée avec certitude (« fiche à confirmer », section 7.3 bis).
  - Un lot interrompu (iPad verrouillé) reprend où il en était à la réouverture, sans rien refaire (section 2.4). Les cartes préparées font partie de la sauvegarde (fichier « contenu », section 2.3).
  - Tests automatiques : une carte préparée n'entre ni dans les cartes dues ni dans le score ; elle devient active au J0 sans appel ; avec une fiche actualisée, seules les cartes des passages modifiés sont refaites ; un cours supprimé de l'emploi du temps archive ses cartes préparées ; la préparation à l'avance ne fait jamais passer le quota sous le seuil réservé.
- **Génération du J0 lancée en fin de cours, sans attendre devant l'iPad** : mon usage prévu est de remplir le tableau de suivi à la fin de mon dernier cours de la matinée, pour que tout soit prêt à 13 h à la BU. Contraintes et règles :
  - iPadOS **met le site en pause** dès qu'il passe en arrière-plan ou que l'écran se verrouille : la génération n'avance que **site ouvert, écran allumé**. Pas de traitement possible site fermé sans serveur (interdit, section 2.4) ;
  - la génération démarre **immédiatement** à l'ajout de la ligne, et un écran « Préparation » affiche la progression par cours et le **temps restant estimé** (« Encore environ 3 min, garde le site ouvert ») ;
  - pendant la préparation, le site garde l'écran allumé (API Screen Wake Lock de Safari, si elle fonctionne dans l'app installée ; sinon me demander de ne pas verrouiller l'écran). iPadOS relâche ce verrou quand le site passe en arrière-plan : le redemander à chaque retour au premier plan ;
  - l'écran Préparation rappelle en petit, en permanence : « Garde l'écran allumé jusqu'à la fin. » (Pas de détection du mode économie d'énergie : inutile, puisque je lance la préparation en cours, iPad en main, et que tout reprend de toute façon à la réouverture.)
  - si je ferme ou verrouille quand même, la génération **reprend où elle en était** à la réouverture (section 2.4), sans rien refaire ;
  - quand tout est prêt, une coche verte sur le cours dans le tableau de suivi et dans « Ma journée » ;
  - le **J0 commence par la relecture active du cours** (section 10.3) : même si des cartes sont encore en préparation à mon arrivée, elles ont le temps de se terminer pendant cette relecture, site ouvert ;
  - **la qualité passe avant la vitesse** : aucun objectif de durée. Je lance la préparation pendant les 15 dernières minutes de mon dernier cours ; si ce n'est pas fini, elle reprend à la réouverture du site. Ne jamais raccourcir la génération ou la relecture pour aller plus vite ;
  - le bouton du rappel « cours du jour » (section 10.6 ter) permet d'ajouter tous les cours de la matinée d'un coup, pour lancer leur préparation ensemble.
- **Vérification sans étape en plus** : la vérification se fait **pendant le premier passage** des cartes au J0, avec les boutons « Modifier / Supprimer » sur chaque carte. Pas d'écran de validation séparé à parcourir avant de réviser.
- **Couverture** : ce qui vaut la peine d'être révisé plusieurs fois et peut servir à un QCM du concours (décision du 23/12/2026). Pas une carte par phrase, ni pour un détail secondaire ou déjà compris dans une autre carte.
- **Nombre de cartes** (décision du 23/12/2026, remplace « aucun nombre dans la consigne ») : la consigne donne à Gemini un ordre de grandeur, calculé par le code selon le nombre de pages envoyées. Par page : environ 2 cartes en essentiel (cartes à étoiles comprises), 3 à 3,5 en intermédiaire (essentiel compris), 5 en tout ; soit 18, 27 à 32 et 45 pour 9 pages. Ce n'est **ni une limite ni un objectif** : moins si la page est pauvre, plus si elle a beaucoup d'étoiles. Le code ne coupe jamais des cartes sur un nombre. Si le total dépasse nettement l'ordre de grandeur (plus d'un cinquième), le code le signale à la relecture, qui décide.
- **Une carte = une question** (décision du 23/12/2026, remplace « une carte = une idée ») : deux ou trois faits très liés peuvent tenir sur une carte, si une seule question les demande tous et si la réponse reste courte. Une vraie liste ou série qui s'apprend d'un bloc (les 6 phases de la phase M) tient aussi sur une seule carte. Des idées sans lien direct restent sur des cartes séparées.
- **Pas de carte superflue** : pas de carte évidente (réponse dans la question, connaissance de lycée) ; pas de cartes qui se recoupent.
- **Priorité absolue** : toutes les notions marquées d'étoiles (✪, ✪✪, ✪✪✪) sont couvertes par une carte, sans exception. Une même carte ne couvre plusieurs étoiles que si elles disent la même chose, forment une liste, ou sont deux ou trois faits très liés demandés par la même question.
- **Dit en cours** : chaque zone marquée « Tombe à l'examen » (section 7.5) est traitée comme une notion ✪✪✪. Gemini reçoit ces zones avec la fiche, chacune a sa carte, et ses cartes portent le badge « Dit en cours ». Une zone marquée après la génération déclenche une génération ciblée sur cette zone seulement.
- **Réponse** : simple, brève, **une seule réponse possible**. La question doit être assez précise pour exclure les autres réponses plausibles.
  - Mauvais : « Quel nerf a une fonction régulatrice sur le cœur ? »
  - Bon : « Quel nerf assure l'innervation parasympathique cardiomodératrice du cœur ? »
- **Longueur de la réponse** : le strict nécessaire, à l'écriture comme à la relecture : un mot, un chiffre, quelques mots, ou une liste courte. Une vraie liste s'écrit avec un élément par ligne, jamais à la suite avec des « ; ». Pas de phrase si quelques mots suffisent, pas d'explication ajoutée.
  - Mauvais : « C'est la myosine, une protéine motrice qui se déplace le long des filaments d'actine. »
  - Bon : « La myosine. »
  - Repères : environ 120 caractères pour une réponse simple, environ 60 par ligne pour une liste, formules exclues. Une carte au-delà est signalée à la relecture, qui la raccourcit ou la découpe ; les morceaux gardent la page, le paquet, les notions et les étoiles de la carte d'origine. Le contrôle compte aussi « ; » comme séparation entre deux éléments.
  - Message à l'écran « À vérifier : réponse longue » (jamais « Douteuse », jamais supprimée) : seulement si la réponse dépasse encore, après la relecture, environ 200 caractères pour une réponse simple, ou 100 par élément pour une liste.
- **La question demande tout ce que la réponse contient** : si la réponse donne les phases et leur durée, la question demande aussi « leur durée respective ». Quand la relecture réunit deux cartes, elle adapte la question ; sinon elle garde les deux.
- **Listes** : quand la réponse est une liste, elle tient sur **une seule carte**, complète (ex. « Phospholipides majoritaires du feuillet interne ? »).
- **Aucun doublon** : une notion, une carte. Gemini reçoit les cartes existantes du chapitre, puis le site vérifie les ressemblances.
- **Cartes manquantes** : à la fin d'une séance de QCM, si des items ratés portent sur une notion qui n'a **aucune carte** dans le chapitre, le site me propose la liste de ces cartes (un seul appel à Gemini pour toute la séance). Je coche celles à ajouter d'un appui, elles rejoignent le paquet du chapitre. Désactivable (section 13.1).
- **Relecture automatique** après chaque génération, avant que je voie les cartes :
  - **contrôles par le code** (sans IA) : chaque notion étoilée repérée dans la fiche (section 6.3) a au moins une carte ; pas de recto en double ; pas de verso vide ou trop long ; aucune carte sur un passage retiré ou sur une formule F ;
  - **relecture par Gemini**, dans un second appel séparé, une seule fois à la fin de l'écriture pour toutes les cartes (section 2.4), avec une grille précise : la réponse est-elle exacte par rapport au passage du cours cité ? une seule réponse possible ? recto assez précis ? carte qui vaut la peine d'être révisée (pas évidente, pas hors sujet, pas un détail secondaire) ? deux cartes qui disent la même chose, ou trop découpées ? Il renvoie pour chaque carte : « bonne », « à corriger » (avec la correction proposée, appliquée automatiquement), « à découper » (réponse trop longue ou idées sans lien, avec les morceaux), « inutile » ou « douteuse », et corrige au besoin son niveau de détail ;
  - elle **réunit les cartes trop découpées** (la carte gardée prend la question et la réponse réunies, les notions et les étoiles ; les autres sont archivées) et retire les redondantes, sans appel en plus. Si la carte gardée est douteuse ou si son texte réuni est refusé, les autres restent : aucune information ni étoile ne se perd ;
  - une carte **évidente ou peu utile** est retirée (archivée), pas marquée « douteuse », sauf si elle est la seule à couvrir une notion à étoiles ;
  - les cartes **douteuses** (réponse incertaine ou ambiguë, seulement) sont marquées d'un petit signe et passent en premier au J0, pour que je tranche ;
  - une carte montrée sans relecture, à ma demande, est marquée « à vérifier : pas relue » ;
  - une carte écrite par un modèle de niveau 2 (avec mon accord, section 2.4) est marquée « à vérifier » : elle passe en premier au J0, comme une carte douteuse ;
  - une notion étoilée sans carte relance une génération ciblée sur cette notion seulement.
- Cette relecture ajoute un appel à la génération (deux au-delà d'environ 100 cartes), et elle n'a lieu **qu'une fois par génération** : elle est comprise dans le budget du jour (section 2.4, environ 3 appels du modèle principal par cours), qu'elle ait lieu au J0 ou d'avance (cartes préparées d'avance, ci-dessus). Elle est désactivable (section 13.1).
- **Curseur de niveau de détail à 3 crans** :
  1. l'essentiel : les notions à étoiles, plus la charpente du chapitre seulement, sans laquelle il est incompréhensible (définitions centrales, mécanismes principaux, grandes classifications) ;
  2. intermédiaire : ce qui précise l'essentiel et qu'une question courante demande (acteurs, propriétés, conditions, différences) ;
  3. tout le cours : les détails sans lesquels le chapitre se comprend, mais qu'un QCM peut demander (valeurs, exceptions, cas particuliers, noms moins connus).

  Le tri doit être réel : les cartes sont comparées entre elles et, en cas de doute, le niveau le moins important est choisi.

  Les notions à étoiles sont incluses à tous les niveaux.
  - **Génération toujours au niveau de détail 3 (tout le cours)** au J0 : Gemini crée d'un coup toutes les cartes, chacune étiquetée avec son niveau de détail (1, 2 ou 3). Rien n'est à régénérer ensuite.
  - Le curseur ne fait que **choisir les cartes affichées** dans les révisions : cran 2 = cartes de niveau de détail 1 et 2, etc. Changer de cran est **immédiat** et ne supprime rien : la progression des cartes masquées est gardée.
  - **Niveau de détail affiché par défaut : 2 (intermédiaire)**, pour garder une charge de révision quotidienne raisonnable. Réglable à trois endroits, le plus précis l'emporte : **réglage général**, **par matière** (ex. 3 en anatomie où les détails tombent), **par chapitre** (curseur dans la page chapitre).
  - Les cartes masquées ne passent pas en révision et ne comptent pas dans le score de maîtrise. Quand je monte le curseur, les cartes qui apparaissent pour la première fois passent en tête du prochain passage, marquées « nouvelles », pour que je les vérifie.
  - La relecture automatique (ci-dessus) porte sur toutes les cartes, y compris celles du niveau de détail 3.
  - Coût : la génération au niveau 3 produit plus de cartes, donc un appel plus long, une seule fois par chapitre. C'est compatible avec la préparation pendant la fin du cours (qualité avant vitesse).
- **Chaque carte affiche sa source** : chapitre, partie, page, étoiles, édition (« Radioactivité 2/4, édition 2025-2026 »), avec un lien vers la page du PDF, et le modèle qui l'a écrite (« écrite par Gemini Helium »).
- **Dernière génération** (page chapitre) : cartes, pages, et appels réussis et ratés séparés, avec le nom des modèles.
- Bouton **« Refaire les cartes »** dans « Options » de la page chapitre, avec confirmation : Gemini réécrit toutes les cartes du chapitre. Les anciennes restent en place pendant ce temps et ne vont dans la corbeille (30 jours) qu'une fois toutes les nouvelles prêtes. Les cartes que j'ai créées ou modifiées sont gardées, et une ancienne carte reste si elle est la seule à couvrir une notion à étoiles. **Progression** (décision du 23/12/2026) : une carte réécrite dont la question **et** la réponse sont presque les mêmes garde son niveau et ses dates ; sinon elle repart de zéro. « Presque les mêmes » : quelques mots ajoutés ou retirés, jamais un mot remplacé par un autre ni un ordre différent (« A agit sur B » n'est pas « B agit sur A »), ni un nombre, un signe, une négation ou une formule différents. La confirmation me prévient, et le bilan dit pour combien de cartes la progression a été gardée.
- Bouton **« Modifier / Supprimer »** sur chaque carte, utilisable pendant les révisions (une carte supprimée reste récupérable 30 jours dans la corbeille, section 2.3 bis).
- Les passages retirés (bleu barré) ne génèrent aucune carte.

### 9.2 Paquets spécifiques
- **Biostatistique et chapitres de biophysique de profil Méthode** (pas ceux de physiologie) : deux paquets par chapitre.
  - **Formules** : recto = nom de la formule. Verso = la formule (LaTeX) + ses conditions d'application, avec un lien « Voir dans le cours ». **Les formules marquées F (présentes dans le formulaire du concours) ne génèrent aucune carte**, sauf une formule que j'ai entourée avec « Formule à retenir » (section 7.5). Le repère F n'est reconnu que lorsqu'il est présenté comme un repère (même style que les étoiles, ou légendé en couverture), **jamais** une lettre F à l'intérieur d'une formule (force, constante de Faraday…). Les cartes que je crée moi-même, ou depuis l'assistant, échappent à ces contrôles automatiques.
  - **Cours** : notions à connaître (ex. solution isotonique autour de 300 mOsm/L).
- **Anatomie** : trois paquets par chapitre.
  - **Projections et insertions** : projections des structures (ex. « Projection de l'arc aortique ? → T4 ») et insertions musculaires.
  - **Fonctions** : rôle des structures.
  - **Schémas** : voir 9.3.

### 9.2 bis Paquet « Images » (photos de microscope et clichés)
- Beaucoup de fiches (biologie cellulaire, histologie, embryologie, et toutes les matières) contiennent des **photos** : coupes au microscope, imagerie, photos d'organes. Le concours peut en montrer. Chacune devient une carte du paquet **« Images »** du chapitre.
- **Sources** : les photos des fiches de cours, et les images des questions d'annales (« cliché ci-dessous »). Les **schémas dessinés** d'anatomie restent dans le paquet Schémas (section 9.3), sans doublon.
- **Repérage** : à la génération du J0 (et à l'import des annales), le site repère les images de chaque page (positions des images dans le PDF pour une page tapée, cadres renvoyés par Gemini pour une page scannée). Il écarte le filigrane pleine page (section 6.3 bis), les logos et les décorations. Gemini confirme qu'il s'agit d'une image à apprendre.
- **Carte** : recto = l'image, avec « Que montre cette image ? » ; verso = **la description que le cours en donne**, courte (« Épithélium pavimenteux stratifié non kératinisé : plusieurs couches, cellules superficielles aplaties… »), avec la page. Pour une image d'annale : ce que le corrigé dit qu'elle montre, avec un lien vers la question.
- **Jamais de description inventée** : Gemini ne fait que relever le texte du cours (légende et paragraphe qui décrit l'image) ou du corrigé. Si le cours ne décrit pas l'image, pas de carte (ou la légende seule, si elle suffit).
- L'image est découpée dans le PDF selon le cadre enregistré (comme les questions de biostatistique, section 8.4). Niveau de détail 2 ; répétition espacée normale.

### 9.3 Schémas d'anatomie (légendes masquées)
- **Constat sur les fiches Parois du thorax et Tête et cou (2026-2027)** : les schémas sont des **images**, légendes comprises (aucune couche de texte). Les caches ne peuvent donc pas venir du texte du PDF.
- Un schéma occupe soit **une page entière**, soit **une partie de page sous un tableau de texte** (ex. « Crâne, vue antérieure » sous le tableau de la face antérieure du crâne). Gemini renvoie donc d'abord le **cadre de chaque schéma** sur la page, avec son titre (« Base du crâne – vue supérieure »), puis les légendes à l'intérieur. Un même schéma peut revenir plusieurs fois dans la fiche avec des légendes différentes (ex. base du crâne) : ce sont des schémas distincts.
- Certaines légendes sont **en couleur** (orange, rouge) et certaines zones sont colorées (artères en rouge, sinus en bleu) : les couleurs ne doivent pas gêner le repérage, et une légende colorée reste une légende.
- Méthode : à l'import d'une fiche d'anatomie, **Gemini repère sur l'image de chaque schéma** les légendes et leur position (cadre de chaque étiquette), une seule fois, enregistrées ensuite. Les **caches** sont placés sur ces cadres.
- **Vérification** : à la première ouverture d'un schéma, je vois les caches proposés et je peux en ajouter, en supprimer, en déplacer ou en **redimensionner** (poignées aux angles) à l'Apple Pencil. Gemini renvoie des cadres sur une échelle de 0 à 1000 : les convertir en proportions (0 à 1). Attention à l'ordre : Gemini donne `[ymin, xmin, ymax, xmax]` (le vertical d'abord), à confirmer dans sa documentation.
- Si une fiche a des légendes en vrai texte, utiliser directement leurs positions (plus fiable, sans Gemini).
- Le filigrane « Groupe Médisup » n'est jamais pris pour une légende.
- Chaque légende masquée est une carte (niveau de détail 2) qui suit la répétition espacée.
- Ces schémas servent **en secours** pour la partie schéma des examens blancs d'anatomie autres que les EBC, quand aucun exercice généré n'est disponible (section 8.9). Les EBC ont leur schéma à dessiner (section 8.9 ter).
- Exigences de précision : section 12 bis.

### 9.3 bis Mode « schéma libre » (anatomie)
- Dans le lecteur PDF d'un cours d'anatomie, bouton **« Capturer un schéma »** : je trace un cadre à l'Apple Pencil autour du schéma voulu, et le site en fait une image. Je peux aussi importer une capture d'écran depuis Photos.
- Les légendes sont repérées automatiquement (comme en 9.3), puis couvertes par des caches.
- **Un appui à l'Apple Pencil sur une légende la cache ou la découvre.** Je peux aussi tracer un cache moi-même sur une zone, ou en supprimer un.
- Boutons **« Tout cacher »**, **« Tout montrer »** et **« Mélanger »**, ce dernier découvrant les légendes une par une dans un ordre aléatoire.
- Les schémas capturés sont enregistrés par chapitre, dans une section « Mes schémas » de la page chapitre, avec le schéma d'origine.
- Option **« Ajouter à mes flashcards »** : le schéma rejoint le paquet Schémas (une carte par légende, en répétition espacée).

### 9.4 Répétition espacée
- 4 niveaux, communs à tout le site :
  1. Pas du tout maîtrisé
  2. Partiellement maîtrisé
  3. Maîtrisé
  4. Tout à fait maîtrisé

| Niveau | Retour de la carte |
|---|---|
| 1 | au tour suivant de la séance, puis le lendemain |
| 2 | au tour suivant de la séance, puis dans 2 jours |
| 3 | 4 jours au moins (voir le calcul) |
| 4 | 7 jours au moins (voir le calcul) |

- Calcul de l'intervalle suivant, selon le niveau donné :
  - **Niveau 1** : la carte revient au **tour suivant** de la séance (section 9.5), puis **1 jour**, même si je la réussis à un tour suivant ;
  - **Niveau 2** : au tour suivant aussi, puis **2 jours**, même si je la réussis ensuite ;
  - **Niveau 3** : le plus grand de **4 jours** et de **l'intervalle précédent × 2** ;
  - **Niveau 4** : le plus grand de **7 jours** et de **l'intervalle précédent × 2,5**.
- Intervalles arrondis au jour le plus proche (7 × 2,5 = 17,5, donc 18 jours). **Plafond de 30 jours.** Une nouvelle carte part d'un intervalle précédent de 0.
- Ces valeurs sont modifiables dans les réglages. Un intervalle modifié ne vaut que pour les **réponses suivantes** : les dates déjà fixées ne bougent pas.
- **Règles de calcul** (décisions du 23/12/2026) :
  - **Jour de révision** : il change à **4 h du matin, heure de Paris**. Une séance compte en entier pour le jour où elle a commencé. Reprise après une vraie pause (2 h ou plus) un autre jour, ses réponses comptent pour le jour de la reprise. Les dates se comptent en **jours du calendrier**, jamais en tranches de 24 h (changement d'heure du 28 mars).
  - **Carte révisée avant sa date** : « l'intervalle précédent » est le nombre de jours **vraiment écoulés** depuis la dernière réponse, pas celui qui était prévu. Un chapitre refait trois jours de suite et noté « Tout à fait maîtrisé » reste à 7 jours. Les jours de vacances ne comptent pas (section 10.5 bis). **Réussie en avance (niveaux 3 et 4), elle ne revient jamais plus tôt que prévu** : son retour est le plus tardif entre le nouveau calcul et la date déjà prévue. Exemple : notée 4 le 1er février avec un intervalle de 30 jours, elle est prévue le 3 mars ; revue le 4 février et notée 3 ou 4, elle revient toujours le 3 mars. Notée 1 ou 2, elle revient dans 1 ou 2 jours. Les quatre boutons annoncent cette date.
  - **Carte vue plusieurs fois le même jour**, dans plusieurs tours ou plusieurs séances : la **moins bonne** note du jour compte, et la date prévue à comparer est celle d'**avant cette journée**.
  - **Carte jamais vue** : elle entre dans le paquet du jour seulement si sa **partie** du chapitre est **commencée** (une de ses cartes déjà notée). Avant, elle est comptée à part (« 32 nouvelles »). Une séance sur tout le chapitre arrêtée avant la partie 2 ne commence pas la partie 2. Chapitre refait : une partie commencée le reste, une partie pas commencée ne le devient pas.
- **Historique** : une ligne par carte (un jour, un niveau et un intervalle par jour où elle a été vue), jamais une ligne par réponse, pour que le fichier « progression » reste sous 2 Mo. La date de retour n'est pas enregistrée : elle se recalcule.

### 9.5 Modes de séance
- **Par chapitre** : toutes les cartes du chapitre, quel que soit leur niveau. Utilisé pendant les J classiques. Pour un chapitre en plusieurs parties, le J d'une partie ne prend que les cartes de ses pages (section 6.5 bis).
- **Par matière** : uniquement les cartes **dues ce jour-là**, tous chapitres de la matière confondus, puis les cartes jamais vues des parties commencées (section 9.4).
- **J éclair** : voir 9.7.
- **Onglet Flashcards** (décision du 23/12/2026) : il sert à **lancer des séances**, pas à lire les cartes. Trois blocs, dans cet ordre :
  1. **« À réviser aujourd'hui »** : les séances en cours d'abord (« Reprendre (12 sur 34) »), puis une ligne par matière qui a des cartes aujourd'hui, avec le nombre et un bouton. Rien à faire : une seule phrase courte ;
  2. **« J éclair »** : celui du jour, avec son bouton ; pendant les vacances, une phrase (section 9.7) ;
  3. **« Tous les chapitres »**, rangés par matière : toucher un chapitre **lance sa séance, ou la reprend à la même carte**. En plusieurs parties : je peux en choisir une seule. Les cartes jamais vues comptées à part (section 9.4) sont indiquées sous le nom de la matière.
- **« Gérer les cartes »** (la liste d'un chapitre, avec « Modifier » et « Supprimer ») reste très discret : un petit lien tout en bas de l'onglet, où je choisis ensuite le chapitre, et un petit lien dans la page du chapitre. Aucun appui sur un chapitre n'ouvre cette liste.
- **Retour** : quitter ou terminer une séance ramène là d'où je l'ai lancée, l'onglet Flashcards ou la page du chapitre, même si l'app a été fermée entre-temps.
- **Cartes « Douteuses » ou « À vérifier »** : je les vérifie pendant la première séance, où elles passent en tête avec leur mention. Une fois la réponse affichée : **« Carte correcte »** (la mention s'en va, rien d'autre ne change), « Modifier » et « Supprimer ». Une carte validée ainsi compte comme tranchée par moi : « Refaire les cartes » la garde.
- **Les tours** (décision du 23/12/2026, remplace le retour « environ 3 cartes plus tard ») : une séance ne s'arrête que lorsque **toutes les cartes sont réussies**. Même règle pour un chapitre, une partie, le paquet par matière et le J éclair :
  1. **tour 1** : toutes les cartes. Une carte notée « Pas du tout » ou « Partiellement » attend le tour suivant ;
  2. **fin d'un tour** : un écran dit « 40 réussies, 10 à revoir », avec un gros bouton « Refaire les 10 cartes » et un bouton « Terminer » ;
  3. **tour suivant** : seulement les cartes dont la **dernière** note est « Pas du tout » ou « Partiellement », et ainsi de suite jusqu'à ce que toutes soient « Maîtrisé » ou « Tout à fait » ;
  4. pendant un tour : « Tour 2 · 3 sur 10 » ;
  5. **bilan final** : les notes du premier tour, le nombre de cartes réussies du premier coup et le nombre de tours ;
  6. les tours ne changent **aucune date** : la moins bonne note du jour compte (section 9.4). Les boutons annoncent la vraie date, et une phrase dit pourquoi quand la carte a déjà été notée ce jour-là ;
  7. app fermée au milieu d'un tour ou sur l'écran de fin de tour : je reprends au même endroit, aussi hors ligne. « Terminer » garde toutes les notes déjà données. « Annuler la dernière réponse » marche aussi à la fin d'un tour et sur la première carte du suivant.
- **Déroulement** (étape 10, décisions du 23/12/2026) :
  - page du chapitre : dès que les cartes sont prêtes, **« Réviser »** est le bouton principal. Séance en cours : « Reprendre (12 sur 34) », « (tour 2, 3 sur 10) » ou « (10 cartes à refaire) ». Chapitre en plusieurs parties : je peux n'en réviser qu'**une**. Séance sur tout le chapitre : les cartes jamais vues passent une partie après l'autre, chacune avec ses douteuses et ses formules en tête, puis viennent les cartes déjà vues ;
  - les quatre niveaux affichent le **prochain retour**, avec les couleurs de la maquette. Seule animation : la carte qui se retourne. Pas de raccourci clavier ;
  - chaque réponse est enregistrée **aussitôt** sur l'iPad, en un seul bloc avec la place dans la séance : app fermée, je reprends sur la même carte. Le second appui d'un double appui est ignoré ;
  - envoi sur le Drive : **une fois par minute au plus** pendant une séance, et tout de suite à la fin ou si je quitte l'app. Hors ligne, tout marche et l'envoi attend le réseau ;
  - **annulation** : la dernière réponse seulement, même après avoir fermé l'app ; elle remet ensemble le niveau, la date et la place. Commencer une autre séance fait disparaître l'annulation ;
  - « Modifier » et « Supprimer » marchent pendant la séance. Une carte supprimée ou refaite en sort ; restaurée, elle retrouve son niveau ; modifiée, elle le garde ;
  - je révise sur **un seul appareil à la fois** : réunir les réponses de deux appareils viendra à l'étape 25 ;
  - un paquet par matière ou un J éclair ne se reprend que le même jour, car son contenu change chaque jour.

### 9.6 Reformulation
- But : éviter de répondre par automatisme à une formulation connue.
- **Automatique** après le **3ᵉ J réalisé** du chapitre ou de la partie (J0 non compté), puis tous les 3 J. Les paquets **Formules** et **Schémas** ne sont jamais reformulés.
- **Manuelle** : bouton « Reformuler » sur un chapitre.
- **Retour à la version précédente** toujours possible.
- La progression de chaque carte (niveau, date de retour) est **conservée** : seul le texte change.

### 9.7 J éclair
- En fin de journée, **20 minutes maximum**, **une matière par jour, en rotation** (avec 8 matières, chacune revient environ tous les 8 jours). Pas de J éclair un « Jour de repos » (10.5), ni pendant la demi-journée de repos. Il vient juste après la dernière activité du jour, jamais plus tard pour remplir la plage (section 10.5) ; un jour de J0 d'anatomie, avant le soir réservé à ce J0. Il ne prend que la place qui reste après tous les J (section 10.5). La rotation suit l'ordre des matières de la section 3 ; une veille de colle remplace le tour du jour sans décaler la suite.
- Contenu, pour la matière du jour, **depuis son dernier J éclair** (14 jours au plus ; pour son premier J éclair, les 14 derniers jours) :
  1. flashcards de **maîtrise 1 et 2** vues sur cette période, étoilées en premier (environ 15 min) ;
  2. **relecture du carnet** : entrées de la matière ajoutées sur cette période, carnet d'erreurs et carnet de révision (environ 5 min).
- Chronomètre : la séance s'arrête à la fin de la carte en cours, même au milieu d'un tour (section 9.5). Les cartes non vues passent en tête du J éclair suivant ; celles d'un deuxième tour ont déjà été vues. Tant que le carnet n'existe pas (étape 11), les 20 minutes sont pour les cartes.
- **Tour** (décision du 23/12/2026) : un soir manqué, ou commencé sans être terminé, ne perd pas le tour : la même matière revient le lendemain. Une matière sans rien à revoir est sautée. Les jours de vacances ne comptent pas dans les 14 jours.
- Une carte revue dans le J éclair ne réapparaît pas le même jour dans le paquet par matière.
- La veille d'une **colle** du tutorat, le J éclair porte sur les **chapitres de la colle** (section 10.6) et inclut leur carnet.

### 9.8 Carnet
- Sur une carte ratée : case **« Ajouter au carnet »**.

### 9.9 Mes moyens mnémotechniques
- Sur n'importe quelle carte (et sur une entrée du carnet), je peux écrire **le mien** : phrase, sigle, image mentale. Il s'affiche au verso, avant la réponse. Tous sont listés par matière dans l'onglet Carnet (filtre « Mnémotechniques »).
- Le site ne propose **aucun** moyen mnémotechnique automatique et n'appelle pas Gemini pour ça : si je veux des idées, je les cherche dans l'application de mon choix, puis j'écris le mien.
- Mes moyens mnémotechniques font partie de la sauvegarde (progression, section 2.3).

### 9.10 Tableaux de confusions
- Quand une entrée du carnet est du type « deux notions confondues », ou qu'une erreur est classée « Confusion » (section 8.6), le site propose une **carte comparative** : Gemini construit, à partir de la fiche, un petit tableau « X ou Y » sur 3 à 5 critères.
- Recto : « X ou Y : quelles différences ? » ; verso : le tableau. La carte rejoint le paquet du chapitre (des deux chapitres si les notions viennent de chapitres différents).

### 9.11 Audio du trajet : cartes audio et carnet audio
- **Cartes audio** : chaque soir (avec les tâches du soir et les podcasts, sections 6.4 et 7.6), le site prépare un fichier audio d'environ **20 cartes** dues le lendemain : ✪ et « Tombe à l'examen » d'abord, puis maîtrise 1 et 2. Sans les cartes à image ni les formules, illisibles à l'oral. Format : « Question 1. … », un silence de 5 secondes pour répondre dans ma tête, puis « Réponse : … ». Les silences sont ajoutés par le site, pas générés. Les cartes d'un trajet sont assemblées en **un seul fichier audio** (avec l'instant de début de chaque carte), qui se lit d'une traite écran verrouillé.
- **Carnet audio** : chaque dimanche soir, avec le bilan du dimanche, un audio de 3 à 5 minutes avec les entrées de la semaine (erreurs et révision).
- **Mains libres** (trajet en voiture, ou dans le métro avec des écouteurs) : une fois lancé, **aucune action à l'écran** n'est nécessaire. Commandes depuis l'écran verrouillé, les écouteurs ou la voiture (lecture, pause, carte suivante ou précédente, via l'API Media Session). Le site ne demande jamais de toucher l'écran pendant l'écoute.
- Écouter une carte **ne change pas** son niveau ni sa date de retour (il n'y a pas de réponse notée) ; elle est seulement comptée « écoutée » dans les statistiques.
- Même technique que le podcast (section 7.6) : modèle « voix », repli sur la voix de l'iPad, bouton « Partager », fichiers gardés 7 jours. Avec la voix de l'iPad, l'écran doit rester allumé : ni écoute écran verrouillé ni mains libres dans ce cas, et le site le dit.
- **Quota voix des cartes audio** : l'audio de chaque question et de chaque réponse est gardé sur l'iPad (cache recréable, comme les images découpées) et réutilisé les jours suivants : seules les cartes nouvelles ou modifiées coûtent des appels. La question et la réponse d'une carte sont deux appels, et le quota est de 40 appels par jour avec la liste de la section 2.2 : après les podcasts du lendemain (un appel chacun), il reste de la place pour environ 18 cartes neuves par jour. Si le quota du jour ne suffit pas, les podcasts du lendemain passent d'abord, puis les cartes ✪ ; les autres attendent le lendemain, et le site le dit.

---

## 10. Onglet Planning

Deux pages : **Tableau de suivi** et **Saisie des J**, plus le formulaire **Semaine prochaine**.

### 10.1 Tableau de suivi
Une ligne par cours, avec ces colonnes. **Une ligne par CM**, même à l'intérieur d'une partie, et chaque ligne ne porte que sur les pages vues à ce CM (section 10.3 bis ; pages ajoutées par une partie : section 6.5 bis) :
- **Matière** : menu déroulant.
- **Chapitre** : choisi dans une liste ; le texte libre reste possible, jamais obligatoire. Ce lien rattache la ligne au PDF, aux flashcards et aux QCM. Le site **propose les pages vues** : le prochain morceau de la fiche qui n'a pas encore de ligne. Je corrige la dernière page avec « − » et « + ».
- **Version du cours** (biostatistique, section 6.1 ter) : celle de la fiche principale, gardée dans la ligne (`version` et numéro de chapitre). Si plusieurs années existent et que je n'ai rien coché, elle m'est demandée à l'ajout, avant la génération des flashcards, et ma réponse coche la fiche principale. Un cours n'a jamais deux séries de lignes, une par année : la ligne suit la fiche principale quand j'en change.
- **Difficulté** : facile, moyen, difficile. Dans l'agenda adaptatif, un cours **difficile** a des écarts entre J multipliés par **0,75** jusqu'à son premier score de maîtrise qui contient une note de QCM ou d'annales (le score calculé dès le J0, sans note, ne suffit pas ; facile et moyen : écarts normaux). L'agenda principal n'est pas modifié.
- **Durée du CM** : 1 h, 2 h, plus de 2 h (enregistrée sous ses anciens noms : `courte`, `moyenne`, `longue`). Elle sert à estimer la durée des J. Dans le détail d'un cours, la date de chaque J est écrite, prévue ou faite.
- **Couleur de la ligne** selon le temps écoulé depuis **le dernier travail sur la ligne** : un J, ou une séance sur ses flashcards ou ses questions (au moins 10 cartes ou 5 questions de la ligne). Ça vaut aussi en entretien et pendant la période de révision finale, où il n'y a plus de J : sans cette règle, tous les chapitres finis passeraient au rouge.

| Dernier travail | Couleur |
|---|---|
| 0 à 2 jours | vert foncé |
| 3 à 5 jours | vert |
| 6 à 10 jours | vert clair |
| 11 à 20 jours | orange |
| plus de 20 jours | rouge |

- Les jours des périodes sans J (vacances) ne comptent pas dans ce temps écoulé : une ligne ne vire pas au rouge pendant les vacances.
- L'ajout d'une ligne déclenche le J0 et la génération des flashcards. **Rien n'est généré à l'avance** pour les chapitres pas encore vus : ni à l'installation du site, ni à l'import du Drive (seule exception : les cartes préparées d'avance des matières stables, invisibles jusqu'au J0, section 9.1). Les cartes naissent le jour où j'ajoute le cours, en pratique le jour du CM (rappel « cours du jour », section 10.6 ter). En anatomie, le J0 et les cartes attendent la fiche de l'année (01/01/2027, section 10.5) ; les flashcards provisoires depuis ma fiche perso restent reportées (section 6.2).

### 10.1 bis Démarrage en cours de semestre (cours déjà passés)
- Objectif : un site utilisable pour la rentrée du lundi 4 janvier 2027 (section 14, « Ordre de réalisation » ; l'ajout rétroactif marche pour n'importe quel nombre de semaines passées). Une semaine de cours du S2 a déjà eu lieu (du lundi 14 au mercredi 16 décembre 2026, environ 16 h de cours), juste avant les vacances de Noël.
- **Cas prévu** : j'importe le PDF d'emploi du temps de cette semaine (section 10.6 bis). Pour 2 cours, le prof a traité un autre chapitre que celui écrit dans l'emploi du temps : je corrige le nom du chapitre dans l'aperçu avant de valider.
- **Ajout rétroactif** : dans le tableau de suivi, je peux ajouter une ligne avec une **date de J0 passée** (la date du CM). Pour aller plus vite, je peux importer les PDF d'emploi du temps des semaines passées (section 10.6 bis) : le site liste les cours qui ont eu lieu, et je coche ceux à ajouter, avec leur date. Les cours déjà passés ne sont **pas** écrits dans Google Agenda : ils servent seulement au tableau de suivi.
- Pour chaque cours ajouté rétroactivement, un écran rapide me demande, pour chaque J qui serait déjà passé : **fait** (avec ressenti) ou **pas fait**.
- Les J passés non faits ne sont **pas tous placés le premier jour** : les dates restent fixes, les J ratés d'une ligne sont regroupés, et le rattrapage suit l'ordre de la section 10.3 bis, avec 3 h par jour au plus, dans le temps qui reste après les J du jour. Si ça ne rentre pas, l'alerte de charge (section 10.5) me propose quoi alléger.
- Les flashcards de ces cours sont générées au moment de l'ajout rétroactif, et leur premier passage devient la première tâche du chapitre.

### 10.2 Saisie des J
- **Validation automatique** : un J lancé avec « Commencer » et mené au bout dans le site (flashcards et QCM du J terminés) est **marqué fait tout seul**. À la fin du J, un seul écran demande le **ressenti** (4 boutons, un appui), puis propose la tâche suivante.
- La saisie du soir ne montre donc que les J **pas encore traités** (pas commencés, ou faits hors du site, par exemple sur papier). Pour chacun : **fait / pas fait**, et si fait, le **ressenti** sur les 4 niveaux. Les J déjà validés y apparaissent cochés, modifiables.
- Objectif : **moins d'une minute** de saisie par soir.
- **Pas fait** : la date du J ne change pas. Il reste « en retard » jusqu'au J suivant de la ligne, puis il est **regroupé** avec lui et laisse un J de renfort (section 10.3 bis). Un J0 pas fait passe en premier le lendemain. Une alerte reste affichée tant qu'il n'est pas fait.
- Cette saisie apparaît aussi sur l'accueil à partir de 20 h 30.

### 10.3 Méthode des J
Suite commune : **J0, J1, J3, J7, J14, J30**. Le contenu dépend du profil.

**QCM d'un J (étape 7, 01/01/2027 ; l'emporte sur le tableau et sur la « Fiche de J » ci-dessous)** :
- J1 : QCM sup seulement. J3, J7, J14, J30 : annales et QCM sup, dans toutes les matières. J0 : 3 QCM sup en biostatistique et en biophysique, aucun ailleurs. Jamais dans un renfort. Aucune règle ne suppose que le J30 est le dernier.
- Nombre : durée prévue du J, moins 10 s par carte, moins 15 min s'il y a une relecture ; le reste divisé par le temps d'une question au concours plus 1 min de correction. De 5 à 20 (J1 : de 3 à 20). La durée du J n'augmente pas, sauf ci-après. **Une fois et demie plus (02/01/2027)** en BioCell, en reproduction, dans les trois anatomies et pour l'enzymologie (quelle que soit sa matière) : le nombre, calculé sur la durée réglée, est multiplié par 1,5 puis borné à 30 au lieu de 20, minimum inchangé ; J0 inchangé. La durée prévue de ces J devient : cartes + relecture + questions (rythme du concours et correction), à 5 min près, jamais sous la durée réglée ; elle sert partout (Planning, journée, agenda).
- Seulement des questions possibles : toutes les pages de leur place sont vues ; sans place connue, quand le chapitre est fini (dernière page vue, ou aucun nouveau CM depuis 14 jours ni prévu). « Pas encore vu » sort une question du J sans la compter.
- Ordre à partir du J3 : annales de 2021 et après jamais faites, partagées entre les J qui restent avant le 19 avril ; QCM sup jamais faits (en biostatistique et en biophysique, moitié QCM sup, moitié annales d'avant 2021) ; d'autres annales récentes ; les ratées ou hésitantes d'il y a 14 jours ou plus ; les réussies d'il y a 42 jours ou plus. Jamais les colles ni les EBC.
- Le site choisit, sans liste où piocher. Cartes d'abord, puis QCM, puis ressenti. « Terminer » les QCM finit le J ; une question sans case cochée ne compte pas et reviendra.

| J | Profil Cours | Profil Méthode | Profil Anatomie |
|---|---|---|---|
| J0 | Relecture active du cours + vérification et premier passage des flashcards | Relecture + vérification des formules + 2-3 exercices d'application (les premières questions pas encore faites des QCM supplémentaires du chapitre) | Relecture + vérification des 3 paquets |
| J1 | Flashcards du chapitre | Formules + QCM supplémentaires | Flashcards (3 paquets) |
| J3 | Flashcards + QCM supplémentaires | QCM sup + annales récentes | Flashcards + schémas |
| J7 | Flashcards + annales récentes (la moitié la plus récente du stock, qui commence en 2021) | Annales | Flashcards + QCM sup (seulement après l'actualisation) |
| J14 | Flashcards + annales plus anciennes (l'autre moitié) | Annales + formules | Flashcards + annales |
| J30 | Flashcards + examen blanc personnalisé du chapitre | Examen blanc chronométré | Flashcards + examen blanc avec schéma |

- À chaque J à partir du J1 : relecture des entrées du carnet du chapitre (2-3 min).
- Annales réparties sur plusieurs J pour ne pas épuiser le stock trop tôt. Les questions (QCM sup, annales) restent rattachées au chapitre : pour un chapitre en plusieurs parties, les J des parties y puisent sans reprendre une question déjà faite tant qu'il en reste de nouvelles, en privilégiant celles qui portent sur les pages de la partie quand on le sait (page trouvée en section 8.6).
- Après le J30, le chapitre est entretenu par le paquet par matière, les J éclair, les Séances SupMédical et les examens blancs.
- Quand un chapitre n'a pas assez de questions pour un J, les tâches de QCM utilisent les QCM générés (section 8.10). Tâches facultatives : « Explique-le » (section 7.7) à partir du J3, « Vue d'ensemble » (carte mentale, section 7.8) aux J7 et J14, calcul mental (section 8.12) au début des J de profil Méthode.
- **Fiche de J** : un clic sur un J, sur l'accueil ou dans l'agenda (principal ou adaptatif), ouvre un petit panneau (en biostatistique, toujours avec la fiche principale, section 6.1 ter) :
  - en titre : matière, chapitre, rang du J, horaire, durée prévue ;
  - la **liste des tâches** du J, chacune avec **son propre bouton** qui ouvre directement le bon contenu, déjà filtré et prêt : « Flashcards · Cytosquelette (34 cartes) », « QCM supplémentaires · partie 2 (12 questions) », « Annales 2023-2025 (8 questions) », « Carnet du chapitre (3 entrées) », « Relire la fiche » (lecteur PDF à la bonne fiche) ;
  - « Relire la fiche » commence par les **pages à revoir en priorité** marquées en cours (section 7.5), puis ouvre la fiche ;
  - une coche par tâche déjà faite. Les tâches de lecture (« Relire la fiche », « Carnet du chapitre ») ont un bouton **« Fait »**, puisque le site ne peut pas savoir seul que je les ai lues. Une tâche vide (aucune question, aucune entrée) n'apparaît pas ;
  - le bouton **« Commencer »**, qui enchaîne toutes les tâches dans l'ordre en mode concentration (section 10.6 quinquies). Après une tâche ouverte seule, un bouton « Retour au J » ramène au panneau ;
  - le J est validé automatiquement quand toutes ses tâches sont faites (section 10.2), qu'elles aient été lancées une par une ou avec « Commencer ».
- Le contenu exact de chaque tâche (quelles cartes, quelles questions, quelles années) est fixé **la première fois que le J est placé**, et refait seulement quand le J change de nature : score de maîtrise (renforcé ou allégé, section 10.4), allègement par le temps disponible (section 10.5 ter) ou par le contrôle de charge (section 10.5) ou changement de fiche principale en biostatistique (J à venir seulement, section 6.1 ter). Un simple déplacement ou recalcul de l'agenda ne le change pas. Exception : des cartes ou des questions **nouvelles** peuvent s'ajouter en tête d'un J déjà calculé (fiche d'anatomie arrivée, curseur de détail monté, nouvelle année d'annales).

### 10.3 bis Règles de la méthode des J (décisions du 24/12/2026)
Elles font foi pour toute la section 10. Les règles exactes, les données, les pièges et l'exemple complet : `docs/etape-12-preparation-v3.md` (les numéros de point ci-dessous sont les siens).

1. **Une ligne par CM**, dans toutes les matières, avec sa propre suite J0, J1, J3, J7, J14, J30. Trois CM du même chapitre ne sont jamais regroupés. Deux heures d'affilée du même cours = un seul CM.
2. **Le site propose les pages vues.** Je ne tape rien en amphi.
3. **Un J raté est regroupé** avec le J suivant de la même ligne. Il laisse un **J de renfort** quelques jours plus tard, de préférence le week-end, un seul à la fois par ligne.
4. **Renfort selon le score** (seuils et durées réglables) :
   - moins de 60 : 30 min, **classé avec les autres J**, le moins maîtrisé d'abord (relecture des passages ratés, toutes les cartes, QCM) ;
   - 60 à 80 : 20 min, en dernier (cartes de l'essentiel, notions ratées) ;
   - 80 ou plus : 10 min, en dernier (notions qui retombent le plus, notions ratées en QCM).
   - Sans QCM, il utilise ce qui existe.
5. **J0 non négociable** : jamais déplacé, regroupé ni supprimé, même par moi. Pas fait, il passe en premier le lendemain.
6. **Ordre** : J0, puis J1, puis les retards de plus de 10 jours, puis les J du jour, puis les autres retards. Dans chaque groupe, le moins maîtrisé d'abord.
7. **Anatomie** : J0 de 2 h le jour où la fiche est rattachée (01/01/2027, section 10.5), chez moi, en fin de journée (en janvier : BU jusqu'à 18 h 30, trajet, J0 de 19 h à 21 h, J éclair avant 18 h 30). Le jour d'un CM d'anatomie : « Relire le CM d'anatomie » à la place des cartes (section 10.5). Les autres jours : 15 min d'anatomie, n'importe où (durée réglable, 0 pour désactiver) : les cartes à revoir des 3 anatomies, mélangées, au chronomètre, une fois par jour, cartes des J3 et suivants en retard comprises ; ce n'est pas un J. Les autres J d'anatomie se placent comme les autres matières.
8. **Horaires** : fin vers 21 h en janvier, puis d'autres heures : réglages avec une date de début. Week-end plus léger, sans nouveau cours. 3 rendez-vous par semaine pendant 2 mois : 5 h de moins par semaine.
9. **Deuxième chapitre** commencé dans la même heure : je l'ajoute ou je l'ignore, toujours mon choix.
10. **Séances par tours** (étape 10) : une séance finit quand toutes les cartes sont réussies.
11. **Trois livraisons** (point 10 du document).
12. **Pas de J raccourcis par principe.** Les durées du cahier servent au départ. Le site mesure mon temps réel, puis prévoit le vrai temps, par rang et par matière.
13. **Le contenu s'adapte au score dès l'étape 12**, sans déplacer aucune date : moins de 60, J complet ; 60 à 80, J normal ; 80 ou plus, J court. J0 et J1 ne sont jamais raccourcis.
14. **Rattrapage** : 3 h par jour au maximum, seulement dans le temps qui reste après les J du jour, jamais après mon heure de fin.

**La fiche change après la création de la ligne** (point 3.11)

Cas normal, dans toutes les matières : la fiche 2026-2027 arrive souvent quelques jours après le CM et remplace l'ancienne toute seule. Même règle quand je change moi-même de fiche principale en biostatistique.
- La ligne, son J0, ses J faits, ses ressentis, ses scores et ses dates ne bougent pas. Aucune ligne ni aucun J en double.
- Les J à venir, et un J pas encore commencé, prennent la fiche principale. Un J commencé finit avec le contenu fixé à son départ.
- **Pages de la ligne** : retrouvées dans la nouvelle fiche par leur contenu. Si c'est sûr, elles sont mises à jour toutes seules. Sinon, la ligne garde ses anciennes pages, porte « à vérifier », et propose les nouvelles avec « − » et « + ». Jamais de ligne supprimée ni de page attribuée à deux CM sans me le dire.
- **Cartes** : quand la fiche de l'année arrive, mes cartes et leurs niveaux continuent. Aucun appel à Gemini lancé tout seul, et les pages au contenu identique ne sont jamais proposées à la génération. Le tri fin des passages ajoutés ou modifiés est à l'étape 16.
- Changement de fiche principale fait par moi alors que des J existent : confirmation d'abord.
- Le numéro d'un chapitre peut changer d'une année à l'autre : la ligne se rattache avec les fonctions existantes (`CLAUDE.md`, « La fiche de cette année fait foi »), jamais avec le numéro affiché.

### 10.4 Score de maîtrise et agenda adaptatif
Après chaque J, score du chapitre sur 100 :
- **40 %** : flashcards du chapitre (part des cartes affichées au niveau de maîtrise 3 ou 4) ;
- **40 %** : dernière note de QCM ou d'annales sur le chapitre (la dernière disponible si le J n'en contient pas). **Tant qu'aucune note n'existe** (J0, J1), ces 40 % sont répartis à parts égales sur les deux autres critères, soit **60 % flashcards et 40 % ressenti** ;
- **20 %** : ressenti au J (les 4 niveaux valent 0, 33, 67 et 100).
- **Note de QCM (étape 7)** : sur 100, à part de la note sur 20 : 10 points par question, moins 2 par item faux, moins 1 par item juste mais hésitant, minimum 0 (réponse unique : 10 ou 0, moins 1 si elle est juste et hésitante). Il faut au moins 5 questions faites. Une séance libre de 5 questions ou plus d'un même chapitre donne aussi une note à ce chapitre ; la plus récente des deux compte.

- **Autre critère absent** (aucune flashcard comptée, par exemple une fiche d'anatomie en attente, ou aucun ressenti) : le score se calcule sur les critères disponibles, au prorata de leurs poids. Le cas « aucune note » garde sa règle 60 / 40 ci-dessus. Jamais de division par zéro.
- **Chapitre vu en plusieurs CM** : chaque ligne du tableau de suivi a son propre score et sa propre suite de J. Le score du chapitre, affiché ailleurs (page chapitre, pastilles, classements), est la moyenne des scores de ses lignes.
- **Items « hésitant »** : pour le score de maîtrise seulement (pas pour la note affichée), un item juste donné en hésitant compte comme un demi-item faux (−0,1 au lieu de −0,2).
- **Erreurs de colle** : chaque erreur notée dans le bilan de colle (section 10.7) retire 5 points au score du chapitre, 20 points au plus, jusqu'au J suivant de ce chapitre.
- Ces deux valeurs (−0,1 et 5 points) sont modifiables dans les réglages.

| Score | Fréquence du prochain J | Contenu du J |
|---|---|---|
| < 40 | J de rattrapage **dès le lendemain**, puis la suite reprend (il remplace alors le renfort, jamais les deux sur une ligne) | Complet |
| 40 à 60 | Écart réduit de moitié | Complet : relire les pages, toutes les flashcards, moitié plus de questions |
| 60 à 80 | Écart normal | Normal |
| 80 à 90 | Écart × 1,5 | Court : toutes les cartes, moitié moins de questions |
| 90 ou plus, deux J de suite | J suivant **supprimé**, chapitre en entretien | — |

La colonne « Contenu du J » s'applique **dès l'étape 12**, sans toucher aux dates, avec le score arrondi, celui affiché ; le J0 et le J1 gardent toujours leur contenu normal. La colonne « Fréquence » arrive avec l'agenda adaptatif (étape 14 bis) : aucun J n'est supprimé ni déplacé par le score avant.

Bornes et cas particuliers :
- les tranches sont : moins de 40 ; de 40 (inclus) à 60 ; de 60 à 80 ; de 80 à 90 ; 90 et plus. Un seul score de 90 ou plus (pas deux de suite) compte comme « 80 à 90 » ;
- aucun critère disponible : pas de score (affiché « — ») ;
- la pénalité des erreurs de colle ne fait jamais descendre un score sous 0, et s'applique aux lignes concernées (toutes les lignes du chapitre si la colle porte sur le chapitre entier) ;
- les coefficients d'écart (× 0,75 d'un cours difficile, × 0,5 ou × 1,5 du score) se **multiplient** quand plusieurs s'appliquent (cours difficile avec un score de 40 à 60 : × 0,375), puis l'écart est arrondi une seule fois, à la fin, au jour le plus proche, 1 jour au minimum.

Garde-fous :
- le J0 et le J1 ne sont jamais supprimés ;
- aucun J ne tombe pendant la période de révision finale (à partir du 19 avril 2027, section 10.8) ;
- arbitrage entre les deux règles ci-dessus : un J1 qui tomberait dans la période de révision finale y est intégré (son contenu rejoint la séance « dernier tour » de son chapitre, section 10.8), sans alerte de suppression ; le J0 d'un CM d'avant le 19 avril reste un J0, en premier ;
- un chapitre en entretien qui retombe sous 60 récupère un J.

### 10.5 Placement des J dans la journée
Corrigé le 24/12/2026 (préparation de l'étape 13). Livraison 1 : placement dans le site ; livraison 2 : lecture de Google Agenda ; livraison 3 : écriture.
- Les horaires ci-dessous sont ceux de départ. Ce sont des réglages **avec une date de début** : chaque période vaut jusqu'à la suivante. **Un jour a une ou plusieurs plages** (par exemple 14 h-17 h puis 18 h-19 h 30), plus une variante facultative pour les jours de J0 d'anatomie (le jour où la fiche arrive, 01/01/2027) : ses plages, et un soir réservé au J0 d'anatomie du jour. La journée finit au plus tard à la fin de ma dernière plage.
- **Semaine** : cours 8 h-12 h, repas 12 h-13 h (jamais de J pendant le repas), révisions l'après-midi (par défaut une seule plage, réglable).
- **Samedi** : environ **6 h** de révision (par défaut 9 h-16 h 30 avec repas et pauses).
- **Dimanche** : environ **4 h** le matin (par défaut 9 h-13 h 15), **après-midi de repos : aucun J**. Jour et horaires de la demi-journée de repos réglables.
- **Mes heures sont strictes** (décision du 31/12/2026) : rien n'est placé hors de mes plages, ni J, ni renfort, ni J éclair, ni cartes. **Seule marge** : le dernier J de la journée peut finir jusqu'à 15 min après mon heure de fin, si cela évite de le changer de jour ; il commence toujours avant l'heure de fin. Un J venu d'un autre jour n'en profite pas.
- Un cours, un TD ou une colle retire son créneau. Avant la lecture de Google Agenda : bloc **« Occupé »** (jour, début, fin, type), et champ **« Mes cours du matin finissent à »** pour aujourd'hui ou demain (12 h par défaut, ou « Pas de cours » : matin libre dès 9 h). Fin plus tôt : révisions de 30 min après la fin des cours jusqu'à 12 h, le vendredi aussi.
- **« C'est fini »** arrête un bloc maintenant : le temps libéré est repris tout de suite. Après une colle ou une séance du tutorat : 15 min de pause.
- **Temps des cartes dues** : cartes à revoir × 10 secondes, 45 min au plus, gardé dans de vrais trous de la journée. Les cartes d'un cours dont le J a une place ce jour-là n'y comptent pas ; celles d'un cours dont le J n'a pas de place y comptent (placer, recompter, replacer une seule fois). Elles gardent au moins 15 min face à un J1 et ne cèdent plus que pour un J0. Ce temps est compté dans « Ma journée » et dans le contrôle de charge.
- **J éclair et cartes à revoir dans « Ma journée »** (31/12/2026) : montrés chaque jour travaillé, jours à venir compris, à leur heure et avec leur durée estimée. « Ta journée finit à… » les compte. Le jour même, « Commencer » lance la séance depuis le Planning (les cartes : une séance par matière, comme dans l'onglet Flashcards), et sa fin ramène au Planning. Pas de place dans mes plages : c'est dit, rien n'est placé en dehors. **J éclair sans place, aujourd'hui seulement** : un bouton « J éclair (facultatif) » sous la journée lance la même séance ; il n'a pas d'heure, n'est pas dans Google Agenda et n'est jamais en retard.
- **Aucun J pendant un événement** (cours, TD, séance du tutorat, colle), ni deux J en même temps. Un J, un renfort, un J éclair ou un bloc de révision créé par le site ne bloque jamais, quelle que soit la version. Un cours, une séance de mineure ou de tutorat, ou une colle bloque, même créé par le site. Les événements « toute la journée », annulés, refusés ou marqués « disponible » dans Google Agenda ne bloquent pas de créneau. Une lecture ratée ne veut jamais dire « agenda vide ».
- **Lecture de Google Agenda** (livraison 2, 25/12/2026) : lecture seule. Au départ, seul mon agenda principal est coché ; les autres se cochent dans Réglages > « Planning et horaires », ceux créés par le site ne sont pas proposés. Lu d'aujourd'hui au 18 avril, à l'ouverture, au retour dans l'app après 5 min et avec « Actualiser ». Lecture ratée ou hors connexion : la dernière bonne lecture sert encore, avec son heure à l'écran. La première fois, l'onglet Planning montre les événements des 7 prochains jours et dit lesquels bloquent ; ceux dont le titre commence par un rang de J sont groupés sous « Anciens J ? ». « Ne pas compter » met un événement, ou toute sa série, de côté dans le site, sans le modifier dans Google. Les événements lus restent sur l'appareil : ni sauvegarde, ni journal. Seuls mes choix sont sauvegardés (agendas cochés, événements à ne pas compter, « C'est fini »).
- **Écriture dans Google Agenda** (livraison 3, 25/12/2026) : seulement dans l'agenda du site, « Révisions » (« Révisions (TEST) » pour la version de test), reconnu par la marque de sa description, créé avec le premier J. Y sont : les J, les renforts et le J éclair d'aujourd'hui et de demain, jamais les cartes à revoir, l'anatomie (« Relire le CM d'anatomie » compris) ni les pauses. Un J = un seul événement, à l'identifiant calculé, qui se déplace. Tous les jours jusqu'au 18 avril : les heures du plan, à son nouveau jour s'il a changé de jour (31/12/2026). Jamais « toute la journée » pour un J à faire ; plus aucune place avant le 19 avril : seulement dans le site. Titre : « J1 · Titre du chapitre », sans les pages ; trop long, c'est le nom du chapitre qui est coupé. **Deux CM de même titre dans la même matière** (31/12/2026, remplace « partie 1 », « partie 2 ») : « Titre · A », « Titre · B », dans l'ordre des dates des CM, dans le Planning, Mes cours et Google Agenda, J prévus compris ; affichage seulement, un titre unique ne change pas. Regroupé : « J7 (+ J3) ». Fait (J, renfort ou J éclair) : « ✓ » et couleur Graphite, au jour où il a été fait ; annulé, il reprend la couleur de sa matière. Fait le jour où son événement était placé, avec une heure : il garde les dernières heures envoyées, à la main comme dans le site, sauf une séance finie avant cet horaire (heure réelle) ; pendant la séance, l'événement ne bouge pas. Fait un autre jour ou sans heure prévue : heure de la séance si elle était dans le site, sinon « toute la journée ». Aucun J les jours de repos ni pendant les vacances. Événements marqués « disponible », sans rappel ni lien.
  - Envoi une minute après le dernier changement (quelques secondes après l'ouverture ou un retour dans l'app), seulement les différences. Contrôle complet à la première ouverture du jour, après une restauration, et par le bouton « Tout vérifier » de l'onglet Planning. Un « ✓ » d'un jour passé que le site ne connaît plus (ancienne copie restaurée) n'est pas effacé.
  - « Masquer les J » et « Afficher les J » (section 11.1) viendront avec l'onglet Agenda.
- **Un seul plan, d'aujourd'hui au 18 avril** (décision du 31/12/2026 ; remplace « heures indicatives », « chaque jour se calcule seul » et « toute la journée ») : tous les écrans et Google Agenda lisent le même. **Chaque J a une heure de début et une heure de fin**, les jours à venir compris, J prévus compris (section 10.6 bis). Les heures ne changent que si mes cours, mes événements, mes horaires ou mes J changent. L'ordre de la section 10.3 bis décide **qui** a une place, l'heure décide de l'affichage. À chaque instant, le premier J de l'ordre qui tient avant la fin de la plage est placé. Quand un J0 ou un J1 ne tient pas, d'autres arrangements sont essayés avant de le changer de jour. Le J0 d'anatomie va de préférence en fin de journée, même sans soir réservé. Un J pas fait ne reste jamais dans un jour passé.
- **Le trop-plein change de jour** (31/12/2026), avec une vraie heure là-bas, sans prendre la place de ce qui y est prévu. Aucune date d'origine ne change ; un J déplacé se voit à son nouveau jour, avec la mention discrète du jour prévu, une seule fois.
  - **J3 et plus** : dans les 2 jours d'avant et les 3 jours d'après, le jour qui finit le plus tôt une fois le J ajouté ; sinon, le premier jour suivant qui a la place. Avancé : mêmes conditions que la veille d'un repos (jamais un cours qui a déjà un J ou un renfort ce jour-là, le J précédent déjà passé). **Renforts** : seulement après.
  - **J1** : jamais avancé. Si aucun arrangement ne le garde, il passe le lendemain, juste après les J0.
  - **J0** : le dernier à céder, jamais avant la fin de son CM. Impossible à placer : premier le lendemain, et son J1 au plus tôt le jour d'après.
  - Aucune place avant le J suivant du même cours : regroupé avec lui (section 10.3 bis, point 3). On enlève du travail, on n'allonge jamais mes journées.
  - En retard de plus de 10 jours : il passe avant les J de ce jour-là, comme dans la liste du jour (section 10.3 bis, point 6) ; celui qu'il remplace cherche un autre jour à son tour. Sans cela, des semaines trop pleines le repousseraient sans fin.
  - Le jour choisi est gardé avec le plan du jour (sur l'appareil, jamais sauvegardé) : même plan d'une ouverture à l'autre.
  - Un jour à venir compte aussi ses cartes à revoir, ses 15 min d'anatomie, son J éclair et la réserve pour les J0 inconnus : les heures ne bougent pas quand ce jour arrive.
- **Pauses** : 15 min après 1 h 30 de travail (un J qui vient d'être fini dans le site compte, moins le repos déjà pris), réduites à 5 min si c'est ce qui permet à un J0 ou un J1 mieux classé de rentrer, ou si rien d'autre ne tient. Un J n'est **jamais coupé**.
- **Les dates ne changent jamais** : seul le jour où le J est placé change. Un J pas fait est un retard, repris selon l'ordre de la section 10.3 bis, avec 3 h de rattrapage par jour au plus ; ce qui dépasse va aux jours suivants, avec une heure. Un J0 n'est jamais supprimé, regroupé, ni placé avant la fin de son CM (champ facultatif « fin du cours » pour un CM de l'après-midi).
- **La fin d'une plage est une limite, pas un objectif** (25/12/2026) : rien n'est étalé ni ajouté pour la remplir. **Le J éclair passe après tous les J** (décision du 31/12/2026, remplace la place qui lui était gardée avant les J3 et suivants) : il ne prend que la place qui reste une fois tout placé, J venus d'un autre jour compris, et n'en fait jamais changer un d'heure ni de jour. Il vient juste après la dernière activité (J, renfort, cartes, anatomie, réserve), ou au début du créneau libre suivant s'il n'y reste pas 20 min ; sinon dans le dernier trou de 20 min de la journée ; sinon il n'a pas de place. Un jour de J0 d'anatomie le soir, il reste avant ce soir. Quand tout est fait, l'écran dit que la journée est finie.
- **Fin de journée régulière** (25/12/2026) : le site équilibre aujourd'hui et demain, du lundi au vendredi, hors vacances et pause, si leurs fins ont plus de 45 min d'écart, et jamais tant qu'une réserve de J0 est dans le plan d'aujourd'hui. Interrupteur « Équilibrer les fins de journée », coupé au départ (décision du 25/12/2026) ; à remesurer après l'étape 13 bis.
  - Aujourd'hui finit plus tôt : un J3 ou plus de demain (ni retard, ni regroupement, le dernier de l'ordre d'abord) est **avancé d'un jour**, seulement si tout a une place aujourd'hui, si ce cours n'a rien d'autre à faire ni de fait aujourd'hui, si aujourd'hui ne finit pas plus de 15 min après demain et si demain finit vraiment plus tôt (15 min au moins). Fin de demain fixée par un J0 d'anatomie du soir : rien n'est avancé.
  - Aujourd'hui finit plus tard : un J3 ou plus, ou un renfort de 10 ou 20 min, dont la date est aujourd'hui, est **repoussé à demain**, une seule fois, seulement si tout a une place demain et si l'écart diminue vraiment. Le lendemain, c'est un retard comme un autre.
  - Jamais déplacés : J0, J1, J en retard, renfort de 30 min, J commencé.
  - Un J avancé est noté au jour où il est fait ; sa date prévue et celles des J suivants ne changent pas. Avec la veille d'un repos et le trop-plein d'un jour suivant, ce sont les seules exceptions à « jamais un J avant sa date ». Pas fait : il est à sa date le lendemain, sans retard.
- **Jour de repos** (25/12/2026) : de 1 à 7 jours de suite sans travailler, n'importe quels jours, d'aujourd'hui au 18 avril (journée trop chargée, lendemain d'examen blanc, maladie). Bouton « Jour de repos » de l'onglet Planning : « Premier jour » et « Dernier jour », au départ le prochain week-end. Avant de valider, le site dit combien de J et de renforts sont prévus ces jours-là, leur durée totale, et où ils passeront ; si un CM est possible ces jours-là, que les J0 passeront en premier le premier jour travaillé. Deux repos qui se touchent n'en font qu'un (7 jours en tout au plus). « Modifier » le raccourcit ou le prolonge ; « Annuler le repos » l'enlève en une fois : tout redevient comme avant ; un J déjà fait reste fait, un jour déjà passé reste un jour de repos. Enregistré avec la journée (`journee:<date>`), donc sauvegardé. Ce n'est pas une période de vacances (10.5 bis) : les écarts entre J comptent, aucune date de J ne change.
  - **Ce jour-là** : ni J, ni renfort, ni cartes, ni 15 min d'anatomie, ni J éclair, ni réserve, ni alerte. Ce qui attend est sous « Si tu veux avancer », facultatif ; un J commencé s'y reprend. Posé en pleine journée : ce qui est fait reste fait, le reste est reporté.
  - **La veille** (le dernier jour travaillé, s'il touche le repos) : elle prend des J des deux premiers jours du repos, dans l'ordre habituel, tant que tout le reste de la journée garde sa place, réserve comprise, et seulement dans mes plages : 1 ou 2 jours d'avance, jamais plus, même si le repos est plus long. Seulement un J3 ou plus, sans retard ni regroupement, d'un cours sans J ni renfort à faire ou fait ce jour-là : un J3 qui tombe deux jours après la veille a son J1 ce jour-là, il n'est donc jamais avancé. Cela marche avec l'équilibrage coupé, et sans ses limites d'heure de fin.
  - **CM un jour de repos** : le cours s'ajoute normalement. Son J0 passe en premier le premier jour travaillé, jamais supprimé ni regroupé ; un J0 d'anatomie reporté va dans la journée, le soir reste au J0 d'anatomie du jour même. Le J1 vient au plus tôt le lendemain du J0. Un J1 qui tombe un jour de repos passe après les J0.
  - **Après** : le reste passe au premier jour travaillé, dans l'ordre habituel et avec la limite de rattrapage habituelle. Il est dit « reporté (jour de repos) », et non « en retard », tant que son retard vient seulement du repos. Le premier jour travaillé garde sa réserve pour les J0 si c'est un jour de cours : les jours de repos ne comptent pas dans les 7 jours sans cours ajouté.
  - **Équilibrage** : rien n'est équilibré un jour de repos, ni les deux jours d'avant.
  - Un dimanche dont la semaine contient un jour de repos ne déclenche jamais l'alerte « deux dimanches de suite » ; il est sauté dans la comparaison.
- **Stabilité** : le plan du jour est gardé en entier tant qu'il reste juste (rien de nouveau, moins de 15 min d'écart) ; sinon il est refait en entier à partir de maintenant. Un J commencé ne bouge jamais. Les jours futurs ne changent que pour les raisons ci-dessus.
- **Réserve de 2 h 30 pour les J0** du jour et du lendemain, seulement un jour de cours (cases à cocher) : elle baisse à chaque J0 ajouté et disparaît à 15 h. Jamais pendant la pause pédagogique, les vacances, un jour férié ou avec « Pas de cours », ni si aucun cours n'a été ajouté depuis 7 jours. Ni un jour dont tous les CM sont importés (section 10.6 bis).
- **J0 sans place** : premier le lendemain, avec son heure. « Placer ce soir » (après la dernière plage, avant minuit) n'existe que si je le touche moi-même, dans le détail de ce J0.
- **Ce qui cède, du premier au dernier** : le J éclair ; l'heure des pauses ; l'heure d'un J pas commencé ; les renforts de 20 et 10 min ; les retards de 10 jours ou moins et les renforts de 30 min en retard ; les J du jour, les mieux maîtrisés d'abord ; les retards de plus de 10 jours ; les 15 min d'anatomie et les cartes ; les J1.
- **J0 d'anatomie : il attend la fiche** (décision du 01/01/2027 ; remplace « J0 le jour du CM », en anatomie seulement). La fiche de l'année arrive 3 à 12 jours après le CM.
  - Sans fiche : aucun J, aucun J prévu, aucun soir réservé. La ligne dit « En attente de la fiche ».
  - Fiche rattachée : le J0 (2 h) se place ce jour-là, et J1, J3, J7… partent de ce jour. La date du CM reste celle affichée et enregistrée. J0 fait plus tard : règles habituelles du retard.
  - Rattachée toute seule si le site est sûr : même titre, un seul chapitre possible, un seul cours pour cette fiche, fiche complète sans page à vérifier. Sinon « Est-ce la fiche de ce cours ? » en haut du Planning, un appui. « Ce n'est pas sa fiche », dans le détail du cours tant qu'aucun J n'est fait : il attend de nouveau.
  - 14 jours après le CM sans fiche : « Faire quand même », dans le détail du cours ; le J0 part aujourd'hui. Si la fiche arrive ensuite, le site demande ; ce J0 pas encore fait part alors du jour de la réponse.
  - Un cours d'anatomie qui avait déjà ses pages, ou un J fait, garde ses J.
- **« Relire le CM d'anatomie »** (01/01/2027) : 15 min, facultatif, le jour d'un CM d'anatomie dont le J0 n'est pas ce jour-là, à la place des cartes d'anatomie. Après le CM, à partir de 18 h de préférence. Un seul bloc par jour, même avec deux CM. Ce n'est pas un J : aucune note ; son heure passée, il disparaît et rien ne s'accumule. Il ne prend que ce qui reste : il ne déplace rien. Coupé si « Anatomie par jour » est à 0. Jamais dans Google Agenda.
- **Jour de J0 d'anatomie** : le soir est réservé au J0 d'anatomie du jour. Deux fiches le même jour : un seul J0 le soir, l'autre dans les plages, ce jour-là ou un autre. Soir déjà pris, ou J0 en retard : dans les plages, comme les autres.
- **Durées de départ** (réglables, section 13.2), ensuite ajustées selon le temps réellement passé (valeur du milieu des 8 dernières mesures, à partir de 3 ; document de l'étape 12, point 3.10) :

| J | Durée |
|---|---|
| J0 | 1 h 30 (selon la durée du CM : 54 min pour 1 h) ; 2 h fixes en anatomie |
| J1 | 30 min |
| J3 | 45 min |
| J7, J14 | 1 h |
| J30 | 1 h 15 |
| J de renfort | 30, 20 ou 10 min selon le score (section 10.3 bis) |
| J de rattrapage (étape 14 bis) | 45 min |
| Anatomie, les jours sans J0 d'anatomie : cartes, ou « Relire le CM d'anatomie » le jour d'un CM | 15 min |
| J éclair | 20 min |

- **Ajustement des durées** : CM de 1 h × 0,6 (× 0,8 en anatomie), de 2 h × 1, de plus de 2 h × 1,25 ; contenu court × 0,75, complet × 1,25 (jamais pour J0 et J1).
- **Journée trop chargée** : ce qui n'a pas de place change de jour, sans alerte par J. Le total des séances en attente reste visible.
- **Contrôle de charge** : chaque dimanche, le site compare le temps total des séances en attente à celui du dimanche précédent. Alerte seulement si ce retard monte **deux dimanches de suite** (une semaine avec un jour de repos est sautée). Aucune suppression de J n'est proposée avant l'étape 14 bis. Propositions prévues à partir de cette étape, chacune avec le temps qu'elle fait gagner :
  1. passer en entretien, après leur J14, les chapitres de score 85 ou plus ;
  2. utiliser une partie de la demi-journée de repos, ou rallonger le samedi.

  Alléger les J de score 80 ou plus et réduire les durées ne sont plus des propositions : c'est déjà fait par le contenu selon le score et par le temps réel mesuré. Les J de CM différents ne sont jamais regroupés.

  J'en choisis une ou plusieurs, avec un aperçu ; rien n'est appliqué sans mon accord, et un choix vaut jusqu'à ce que je le retire.

### 10.5 bis Périodes sans J (vacances)
- Dans les réglages, une liste de **périodes sans J** (date de début, date de fin). **Préremplie** avec les vacances de Noël : du **jeudi 17 décembre 2026 au dimanche 3 janvier 2027** inclus (reprise le lundi 4 janvier 2027). Les autres périodes, je les saisis moi-même : ne pas les deviner.
- Pendant une période sans J : **aucun J, aucun J éclair, aucune alerte de J ou de flashcards en retard**. Les jours de la période **ne comptent pas** dans les écarts entre J : l'horloge de la méthode des J est mise en pause. Exemple : un cours vu le mercredi 16 décembre, la veille des vacances, a son J1 le lundi 4 janvier (premier jour de la rentrée), son J3 le mercredi 6 janvier, etc.
- Même principe pour les flashcards **que je ne révise pas** : leurs dates de retour qui tombent pendant la période sont **décalées de la durée de la période**, sans changer leur ordre. Mais une carte que je révise pendant la période suit **normalement** la répétition espacée, même pendant la période (notée 1, elle revient le lendemain) : c'est ce qui permet de réviser pendant les vacances de Noël dès le jalon A (section 14). Si je ne la reprends pas avant la fin de la période, elle revient le premier jour qui suit, sans alerte de retard. Une carte créée pendant la période et jamais révisée (par exemple générée au jalon A) revient elle aussi le premier jour qui suit la période.
- À la rentrée, si plusieurs J tombent en même temps, ils sont étalés selon la règle du rattrapage (section 10.3 bis : 3 h par jour au plus, dans le temps qui reste, dans l'ordre fixé).
- Le site **reste utilisable** pendant une période sans J : si je fais des QCM, des annales ou des flashcards de mon côté (par exemple en biostatistique et en biophysique pendant les vacances), ils sont enregistrés normalement et comptent dans le score de maîtrise. L'agenda adaptatif en tient compte à la rentrée : un chapitre bien travaillé aura des J allégés ou espacés. Rien d'autre à déclarer.
- Si je n'utilise pas le site pendant la période, rien ne se passe : pas de retard accumulé.
- La pause pédagogique (section 10.5 quinquies), la période de révision finale et le concours (section 10.8) suivent leurs propres règles et ne sont pas des périodes sans J.

### 10.5 ter Temps disponible du jour (journée réduite)
- Certains jours, j'ai moins de temps (3 heures seulement un après-midi, par exemple). Bouton **« Temps disponible »** sur « Ma journée » et sur chaque jour de l'agenda : je choisis une durée (par pas de 30 minutes) ou un créneau, pour aujourd'hui ou pour un autre jour.
- Le site refait le plan de ce jour **dans ce temps-là** :
  1. il garde les J dans l'ordre de la section 10.3 bis : J0 (et la préparation de ses flashcards), J1, retards de plus de 10 jours, J du jour, autres retards ;
  2. si ça ne rentre pas, il **allège** les J gardés (contenu court, section 10.4) avant d'en enlever, jamais le J0 ;
  3. les autres J n'ont pas de place ce jour-là : ils passent aux jours suivants selon l'ordre de la section 10.3 bis et la règle du rattrapage (3 h par jour au plus, section 10.3 bis) ;
  4. pour les flashcards du jour, il garde les ✪, les « Tombe à l'examen » et les cartes de maîtrise 1 et 2 ; les autres glissent d'un jour, sans pénalité ;
  5. le J éclair est gardé s'il reste 20 minutes, sinon il saute ce soir-là.
- **Aperçu avant de valider** : « 2 J gardés (dont 1 allégé), 3 J sans place ce jour-là ».
- C'est le même mécanisme que la « journée trop chargée » (section 10.5), avec le temps que j'indique. Il s'applique à l'agenda suivi (section 11.2) ; les J décalés suivent la synchronisation différentielle avec Google Agenda.

### 10.5 quater Rattrapage prioritaire
- But : mettre le temps libre là où il rapporte le plus. Une heure sur une matière **en retard et peu entraînée** rapporte beaucoup ; une heure de plus sur une matière déjà bien travaillée (plusieurs J faits, des QCM faits, bonne maîtrise) rapporte peu.
- Pour chaque matière, le site combine le **retard** (J en retard ou reportés, cartes dues en retard) et le **manque d'entraînement** (peu de J faits ces 4 dernières semaines, peu de questions faites, pas d'examen blanc récent). Les coefficients n'interviennent pas.
- Affichage : dans le bilan du dimanche (« À rattraper cette semaine : biophysique, 4 J en retard, aucun QCM depuis 12 jours »), et dans « Ma journée » quand les J du jour sont finis (« Il te reste du temps : J7 Potentiel d'action, en retard »). Une matière déjà bien travaillée n'est jamais proposée en plus.

### 10.5 quinquies Pause pédagogique
- Une semaine (peut-être deux) **sans aucun cours** pendant le semestre, probablement mi-avril, peut-être début mars. Dates **à saisir dans les réglages** quand je les connais, jamais devinées. Si elles ne sont pas saisies au 1er mars, le pense-bête me le rappelle une fois.
- Ce n'est **pas** une période sans J : les J continuent normalement. La limite de 3 h de rattrapage par jour ne s'applique pas pendant la pause ; l'heure de fin, si.
- **Horaires** propres à la pause : de **10 h à 19 h 30** par défaut (réglables), avec repas et pauses, tous les jours sauf la demi-journée de repos.
- Le site propose un **programme** pour le temps libéré par l'absence de cours, dans cet ordre : J du jour, J en retard, rattrapage prioritaire (section 10.5 quater), angles morts (section 12.4), un examen blanc par jour sur la matière la plus faible. Il propose aussi d'y placer un concours blanc complet (section 8.13).
- Aperçu du programme jour par jour avant de valider ; je peux le modifier. Une fois validé, il est placé dans l'agenda du site.

### 10.6 Semaine prochaine (tutorat)
- Formulaire à remplir chaque fin de semaine : **séances** et **colles** du tutorat (jour, heure, durée, matière ; durée proposée par défaut : 1 h 30, réglable).
- **Jour et heure** (27/12/2026) : du lundi au jeudi seulement (la mineure du vendredi ne change pas) ; heure de 13 à 18 h, puis « pile », « 15 » ou « 30 ». Une séance déjà enregistrée à un autre jour ou une autre heure reste telle quelle.
- **Chapitres d'une colle** : par défaut, **tous les chapitres déjà vus** de la matière (J0 fait avant la date de la colle). Option pour **préciser exactement les chapitres** quand les tuteurs les annoncent.
- Le site les ajoute à Google Agenda avec un **rappel 1 jour avant**, et place une **pause de 15 min** après chacune.

### 10.6 bis Import de l'emploi du temps de la fac (PDF)
- Bouton **« Importer un emploi du temps »** (onglet Planning, page Semaine prochaine, et onglet Agenda) : je téléverse le PDF fourni par la fac depuis l'iPad (Fichiers, Drive ou téléchargements). Je peux **sélectionner plusieurs PDF d'un coup** (un par semaine, par exemple toutes les semaines jusqu'à fin février, puis jusqu'à la fin de l'année quand la fac les publie) : l'aperçu les regroupe semaine par semaine. Un PDF d'une semaine déjà importée est traité comme un réimport (voir plus bas).
- **Format vérifié** sur deux exemples (semaines 02 et 06, 2027) :
  - un PDF par semaine, en-tête « PASS · lundi … au jeudi … · SEMAINE 06 » ;
  - **page 1 = matin** (créneaux d'1 h de 8 h à 12 h), **page 2 = après-midi** (créneaux d'1 h de 13 h 30 à 17 h 30) ;
  - une colonne par jour, du lundi au jeudi. La colonne du vendredi ne contient que des indications sur l'UE d'ouverture : **l'ignorer** (les cours du vendredi viennent du PDF de la mineure, section 10.6 bis-2) ;
  - dans chaque créneau, de haut en bas : une ligne d'en-têtes **MED · MAIEU · DENT · PHARMA · KINE**, la ligne de valeurs correspondantes (**OUI / NON**, en majuscules ou minuscules, ou **----** si le créneau est vide), puis BCC (BCC2 / BCC3), UE (ex. « Biophysique appliquée »), sous-partie (ex. « Rayons X et gamma, rayonnements particulaires »), **intitulé du cours** (ex. « Analyse des gènes - Applications médicales (3) », « Trafic intracellulaire 2 »), enseignant. « ---- » signifie « non renseigné » ;
  - certains textes passent sur plusieurs lignes : lire par **position (coordonnées)** des blocs dans la grille, pas ligne par ligne.
- **Filtre spécialité** : seule compte la valeur sous **MED**, la première des cinq de chaque créneau :
  - **OUI** (ou « oui ») : le cours est importé ;
  - **NON** (ou « non ») ou **----** : le cours est ignoré.
- Les créneaux consécutifs identiques (même UE, même intitulé) sont **fusionnés** en un seul événement (ex. 13 h 30 – 15 h 30).
- Correspondance UE → matière : « Biophysique appliquée » → Biophysique, « Anatomie spécialisée » + sous-partie → l'anatomie concernée, etc. Table modifiable dans les réglages.
- Si la lecture par position échoue, lecture par Gemini sur l'image de la page.
- **Aperçu avant import** : liste des cours détectés, semaine par semaine, avec ceux qui seront importés et ceux ignorés (et pourquoi). Je valide d'un clic ou je corrige une ligne, **notamment le nom du chapitre** quand le prof a traité autre chose que ce qui était prévu : c'est le nom corrigé qui est utilisé pour l'agenda, le rappel « cours du jour » et le tableau de suivi.
- Les cours importés sont ajoutés à **mon agenda Google personnel** (pas à l'agenda « Révisions »), à la couleur de leur matière, avec un rappel 1 jour avant, et marqués comme créés par le site. **Attention** : Google Agenda n'accepte qu'une **liste fixe d'une dizaine de couleurs** d'événement, pas des couleurs libres. Dans Google Agenda, chaque matière prend la couleur de cette liste la plus proche de la sienne (table modifiable dans les réglages) ; les couleurs exactes de la section 11.3 ne s'appliquent que dans le site.
- **Chaque cours devient un événement précis** : horaires exacts, et titre lisible formé de la matière et de l'**intitulé du cours** tel qu'écrit dans le PDF (ex. « Biologie cellulaire · Trafic intracellulaire 2 », « Biophysique · Rayons X et gamma »). L'enseignant et la sous-partie sont mis dans la description.
- **Réimport** d'une nouvelle version du PDF (27/12/2026) : aucun doublon, mes corrections et mes cases décochées restent, les cours à venir qui n'y sont plus sont retirés du site et de Google Agenda. Pas de liste des différences (décision de l'utilisateur). Les J touchés sont replacés automatiquement.
- **Écrans validés** (27/12/2026, aperçus du dépôt privé, `apercu-13bis/`) :
  - Planning, à droite sous le détail : cinq boutons, dont « Importer ». Dans l'en-tête, trois onglets : « Ma journée », « Mes cours », « Tutorat ».
  - Aperçu avant import : deux semaines côte à côte, avec des flèches. Semaine à venir : coché = importé. Semaine passée : coché = à ajouter à Mes cours (section 10.1 bis), jamais dans Google Agenda.
  - « Ma journée » : les cours du jour, dans la couleur de leur matière, avec « Ajouter à mes cours » (prérempli) et « Changer ce cours » (prévu, puis à la place : un autre chapitre, une autre matière, pas de cours ; tous les chapitres de la matière, avec une recherche, ceux déjà vus signalés).
  - Une ligne « Pause du midi » entre les CM du matin et le travail de l'après-midi : affichage seulement, elle ne déplace aucun J.
  - Toucher une deuxième fois le bloc choisi le désélectionne : le détail revient à l'affichage automatique.
  - Tutorat : « Colle » ou « Séance », matière, jour (du lundi au jeudi), heure (13 à 18 h, puis « pile », « 15 » ou « 30 »), durée, chapitres « tous ceux déjà vus » ou au choix ; modifiable et supprimable (corbeille 30 jours).
  - **Numéro de semaine** : celui écrit dans le PDF, jamais recalculé ; semaine sans PDF de la fac : déduit de la semaine la plus proche de la même année.
- **J prévus** (27/12/2026) : dès l'import, sans rien faire de plus, chaque CM importé d'aujourd'hui ou à venir compte dans le plan comme un cours déjà ajouté.
  - Son J0 est prévu le jour même, après la fin du CM, placé avec les règles d'un vrai J0 (section 10.5), et son temps est réservé. J1, J3, J7, J14 et J30 suivent, pour toutes les semaines importées. Un jour de repos : comme un vrai cours, le J0 attend le premier jour travaillé.
  - Durée du CM d'après ses horaires, difficulté « moyen ». Matière inconnue : rien de prévu tant que je ne l'ai pas dite.
  - Repérables (« prévu », bord en pointillés). Ils ne se commencent pas, ne se notent pas, ne sont jamais « en retard », ne vont pas dans Google Agenda et ne créent aucune carte. Rien n'est enregistré : ils sont recalculés à chaque lecture.
  - Le cours vraiment ajouté remplace le prévu, sans doublon, même ajouté à la main, si c'est clairement le même (même jour, même matière, titre ressemblant). Dans le doute, ou si la ligne est la suite d'un CM qui a déjà la sienne, le CM reste prévu puis il est ajouté : un doublon visible vaut mieux qu'un CM perdu. « Changer ce cours » est suivi ; « Pas de cours » retire ses J.
  - Un jour dont tous les CM importés ont une matière n'a plus de réserve pour des J0 inconnus : leur place est déjà prise par les J0 prévus ou ajoutés.
- **CM ajouté tout seul** (31/12/2026) : à la fin d'un CM importé qui n'est marqué ni « Pas de cours » ni changé, le site l'ajoute lui-même à « Mes cours », à la date du CM. Mêmes J, mêmes cartes et même envoi à Google Agenda qu'un ajout à la main, sans doublon ; aucun J n'est marqué fait.
  - Pages : la suite de la fiche, ou la partie écrite dans l'intitulé. Si j'ai coupé une partie au milieu, sa fin passe d'abord : c'est mon découpage qui compte, pas celui du PDF. Difficulté « moyen », durée d'après les horaires.
  - « Ma journée » demande « Jusqu'à quelle page ? », sans rien bloquer, un cours à la fois. Je peux régler n'importe quelle page. Les J et les cartes suivent, et les CM suivants pas encore confirmés repartent de la page d'après.
  - Cartes : préparées dès que je confirme la page, sinon le soir à partir de 18 h (au moins 30 min après l'ajout), l'une après l'autre.
  - Chapitre inconnu, ou fiche principale pas choisie : les J sont créés sans cartes, et « Ma journée » demande le chapitre. Matière inconnue : elle est demandée d'abord, les J sont calculés ensuite (un J ne peut pas exister sans matière). Rien n'est supprimé en attendant.
  - « Changer ce cours » avant la fin : c'est le nouveau chapitre qui est ajouté ; après : la ligne suit. « Pas de cours » après coup retire le cours et ses J, si aucun n'est fait.
  - App fermée plusieurs jours : tous les CM passés sont ajoutés à la réouverture, une seule fois chacun. Un cours que je supprime de Mes cours ne revient pas.
  - Un cours déjà fini au moment de l'importation garde le fonctionnement « fait / pas fait ».

### 10.6 bis-2 Emploi du temps de la mineure (vendredi)
- J'ai cours le **vendredi** pour ma **mineure « Sciences du médicament »**, en général de 8 h à 12 h ou de 8 h à 14 h.
- La mineure est **hors du programme de révision** : je la révise de mon côté, et son examen a lieu après le concours. Donc : aucune ligne dans le tableau de suivi, aucun J, aucune flashcard, aucun QCM, aucun rappel « cours du jour », aucune moyenne.
- Mais ses cours **occupent mon temps** : ils sont importés dans l'agenda pour qu'aucun J ne tombe pendant, et le temps de révision du vendredi commence après eux.
- **Format vérifié** (exemple du S1, `proposition_EDT_UEO_S1_26_27_V31.pdf`, export Excel, 2 pages en paysage ; le S2 aura le même format) :
  - un **seul PDF pour tout le semestre** ; une **colonne par vendredi**, avec la date complète en en-tête (« Vendredi 04 Septembre 2026 ») ; la suite des vendredis continue en page 2 ;
  - chaque cours est une case colorée contenant **l'horaire et l'enseignant** (« 10h15-11h45 (CM. Nom) », « 8h30-10h00 » ou « 08h30-10h00 » : les deux écritures existent). Les cases grises sont vides ;
  - le **nom du module n'est pas écrit dans la case** : il est donné par la **couleur**, avec une légende sous le tableau (« Biomatériaux 4h », « Microbiologie 8h »…) ;
  - les horaires sont irréguliers (8 h 30, 10 h 15, 13 h 15…), **lire l'horaire écrit dans la case**, pas la position de la case dans la grille.
- **Lecture** : les dates d'en-tête et les horaires sont du vrai texte. Associer chaque horaire à son vendredi par sa **position horizontale** (colonne). Le nom du module s'obtient en comparant la couleur de la case à celles de la légende (couleurs de remplissage lues dans le PDF, ou Gemini sur l'image en secours) ; s'il est introuvable, le titre est simplement « Mineure ». Le module n'est qu'un **bonus d'affichage**, sans importance pour moi : seuls les horaires comptent. Ne pas y passer de temps ni de quota Gemini ; si la comparaison des couleurs ne marche pas simplement, garder « Mineure » partout. Bouton dédié **« Importer l'emploi du temps de la mineure »**, avec le même aperçu avant import (section 10.6 bis), la même gestion des réimports, et un import de toutes les semaines du semestre en une fois.
- Les cours de mineure sont ajoutés à mon agenda Google personnel avec une **couleur neutre** (gris), le titre « Mineure · [intitulé] », un rappel 1 jour avant, et sont marqués comme créés par le site. Ils ne sont jamais rattachés à une de mes 8 matières.
- Les vendredis des périodes sans J (vacances) sont ignorés.

### 10.6 bis-3 Modifier un cours sur le moment (« Changer ce cours »)
- Cas réels : le prof traite un autre chapitre que prévu, ou un prof absent est remplacé par un autre qui fait **une autre matière**, ou le cours est annulé.
- Sur chaque cours importé (agenda du jour de l'accueil, onglet Agenda, bloc « Cours de demain », rappel « cours du jour »), un bouton **« Changer ce cours »** ouvre un petit panneau, utilisable **en amphi en quelques secondes** :
  1. **Matière** : menu avec mes 8 matières, plus « Annulé » ;
  2. **Chapitre** : liste des fiches de cette matière (année précédente ; en anatomie, fiches de l'année déjà publiées et chapitres déjà présents dans le tableau de suivi, plus un nom libre), avec un **champ de recherche** qui filtre pendant que je tape (« trafic » → « Trafic intracellulaire ») ; les chapitres déjà vus sont signalés ;
  3. **Partie**, pour un chapitre en plusieurs parties : la suivante de ce chapitre est proposée d'office ;
  4. bouton « Valider ».
- La liste vient de l'index local du Drive (déjà en mémoire) : **aucune attente** pour choisir. Dès la validation, le site **télécharge la fiche** choisie (en priorité, avant tout autre téléchargement) et l'affiche dans « Cours du jour », prête à être téléchargée (section 7.3 bis).
- Effets de la modification :
  - le titre de l'événement est mis à jour dans Google Agenda (couleur de la nouvelle matière) ;
  - le rappel « cours du jour » et l'ajout au tableau de suivi utilisent la matière et le chapitre corrigés ;
  - « Annulé » retire le cours de l'agenda et libère le créneau pour les J ;
  - la correction **n'est pas écrasée** par un réimport de l'emploi du temps de la même semaine.
- Hors connexion, la modification est enregistrée et la fiche téléchargée au retour du réseau (sauf si elle était déjà en cache).

### 10.6 ter Rappel « cours du jour à ajouter »
- Le site connaît les CM de la journée grâce à l'emploi du temps importé (section 10.6 bis).
- **15 minutes avant la fin du dernier cours de la matinée** (heure lue dans l'emploi du temps ; « matinée » = cours qui finissent à 13 h au plus tard ; sans cours le matin, le dernier CM de la journée), pour chaque matière qui a eu un CM, une **alerte automatique** dans le pense-bête, juste après une éventuelle alerte de sauvegarde en échec, pour que je lance la préparation des flashcards avant d'aller manger (section 9.1). S'il y a plusieurs cours, un bouton « Tout ajouter » les ajoute ensemble. Alerte : « CM de biologie cellulaire aujourd'hui : l'ajouter au tableau de suivi ? », avec un bouton qui ouvre l'ajout d'un cours, **matière déjà remplie** et **nom du chapitre proposé** à partir de l'intitulé du cours dans l'emploi du temps (ex. « Trafic intracellulaire 2 »), rapproché du nom de la fiche correspondante dans le Drive.
- L'alerte **disparaît seule** si j'ai déjà ajouté un cours de cette matière ce jour-là dans le tableau de suivi (ligne de cette matière avec un J0 à la date du jour), ou si je la ferme.

### 10.6 quater Rapport « veille de colle »
- La veille d'une colle, une page de synthèse, lisible en 5 minutes, accessible depuis le pense-bête et l'agenda :
  - chapitres au programme (section 10.6) avec leur score de maîtrise, du plus faible au plus fort ;
  - entrées du carnet de ces chapitres ;
  - notions à étoiles dont les flashcards sont au niveau de maîtrise 1 ou 2 ;
  - ce que les profs ont annoncé comme « tombe à l'examen » dans ces chapitres (carnet de révision, section 12.1 bis) ;
  - les angles morts de ces chapitres (section 12.4) et leurs pièges classiques (section 8.11).
- Le J éclair de la veille porte sur ces mêmes chapitres (section 9.7).

### 10.6 quinquies Mode concentration
- **Plein écran (fait, 26/12/2026)** : dès qu'une séance s'ouvre (flashcards, J, J éclair, anatomie, renfort), la barre du bas et l'en-tête disparaissent, pendant une carte et à la fin d'un tour. Il reste la carte, « Voir la réponse » ou les 4 niveaux, et tout en haut une fine ligne de progression avec « 12 / 45 » (« Tour 2 · 3 / 4 » ensuite, « 12 / 45 · 8 min » au chronomètre).
- Un double appui en dehors de la carte et des boutons (ou Échap) fait revenir l'en-tête et la barre, puis les cache de nouveau, comme le bouton à côté de la flèche de retour. Ce choix tient jusqu'à la fin de la séance ; chaque nouvelle séance commence en plein écran. Quitter ou finir la séance remet toujours tout, quel que soit le chemin.
- Relire la fiche, confirmer un J, plus de carte, modifier une carte : l'en-tête reste, seule la barre du bas est cachée.
- Sauvegarde bloquée, message d'erreur, lecture seule, carte supprimée avec « Remettre » : tout revient tout seul.
- **La même chose pour les QCM** : réutiliser `src/ui/pleinEcran.ts`.
- À coder (étape 15) : quand je lance un J avec « Commencer », un **minuteur discret** s'affiche (temps écoulé, durée prévue du J).
- Après **1 h 30** de travail continu, un rappel discret propose la **pause de 15 minutes** (avec un minuteur de pause).
- Le temps réellement passé sert à ajuster l'estimation de durée des J (section 10.5).

### 10.7 Bilan de colle
- Après une colle, formulaire « Bilan de colle » : pour chaque erreur, le chapitre et ce que je me suis trompé, en quelques mots.
- Gemini (niveau de départ et repli : tableau de la section 2.4) en tire une entrée du carnet, selon les règles de la section 12.1, que je valide.
- Saisie facultative de la **note de colle** (comptée dans la moyenne Examens).
- **Classement du tutorat** : après chaque colle, le tutorat publie ses résultats, où chaque étudiant est repéré par un **identifiant (ID)** anonyme. Je ne connais que le mien, saisi une fois dans les réglages.
  - **Format vérifié** (« Biophysique - Colle n°4 », 3 PDF tapés, exports Excel, en-tête « Tutorat de PASS · [Matière] - Colle n°[N] ») :
    - **Statistiques** (1 page) : moyenne, médiane, mode, minimum et maximum sur 20 (avec beaucoup de décimales, à arrondir à l'affichage), et la **répartition des notes** par tranche d'un point ([0;1[ … [19;20]) avec l'effectif de chaque tranche et le **total** (163 dans l'exemple). Le graphique de la page est une image : l'ignorer, les chiffres sont dans le tableau ;
    - **Résultats par ID** (5 pages) : colonnes « ID », « Note sur 22 » (note brute ; le total, ici 22, peut changer d'une colle à l'autre : le lire dans l'en-tête de la colonne) et « Note sur 20 », triées par ID ;
    - **Classement** (5 pages) : colonnes « Rang » et « ID ». Il y a des **ex aequo** (deux « 7 », puis « 9 ») et parfois **« #N/A »** à la place d'un ID (étudiant sans identifiant) : ces lignes comptent dans l'effectif mais ne sont rattachées à personne, et ne sont jamais regroupées d'une colle à l'autre (ce n'est pas un même étudiant) : elles n'entrent dans aucun classement sur plusieurs colles.
  - Dans le bilan de colle, un bouton **« Importer les résultats »** : je sélectionne les 3 PDF d'un coup. Le site reconnaît chaque fichier par son titre (pas par son nom de fichier), et rattache les résultats à la colle de cette matière la plus récente qui n'en a pas encore (à confirmer d'un clic). Si cette colle n'existe pas dans l'agenda (formulaire tutorat pas encore rempli, ou pas encore codé), elle est créée dans l'historique des colles avec la matière et le numéro lus dans le titre.
  - Il en tire : ma **note sur 20** (et la note brute), mon **rang** et le nombre de classés (« 42ᵉ sur 163 »), mon **centile** (part des étudiants classés à mon rang ou derrière moi), ma position dans la répartition, et les statistiques de la promo. Ma note remplit automatiquement la note de colle. Je vérifie avant d'enregistrer.
  - Les IDs sont anonymes : le site peut garder **tous les résultats** de la colle (ID et notes), utiles pour situer ma note dans la répartition. Comme tout contenu lié à mes documents, ils ne vont jamais dans le dépôt public (section 2.2 bis).
  - Lecture par le texte, sans Gemini. Si un seul des 3 fichiers est fourni, le site calcule ce qu'il peut (le rang se déduit des notes, les statistiques aussi).
  - Si mon ID est introuvable, le site me le dit et me laisse saisir ma note et mon rang à la main.

### 10.8 Période de révision finale (19 avril – 2 mai 2027)
- Les **deux semaines** avant le concours, **plus aucun cours** : uniquement réviser et s'entraîner. Dates réglables, préremplies du lundi 19 avril au dimanche 2 mai 2027.
- **Horaires** : de **9 h à 20 h 30** par défaut (journées à la BU), réglables, avec repas et pauses ; la demi-journée de repos reste, réglable elle aussi.
- **Plus de J** pendant toute la période.
- Pendant les deux semaines :
  - Flashcards : chaque jour, les cartes de maîtrise 1 et 2 toutes matières confondues, étoilées d'abord, puis des cartes non revues depuis plus de 10 jours, réparties sur les jours de la période (les plus anciennes d'abord) pour que chacune passe au moins une fois si le temps le permet. **Plafond quotidien réglable** (1 h 30 de cartes par défaut, d'après le temps moyen mesuré par carte) : sans lui, le premier jour pourrait compter plus d'un millier de cartes.
  - Après chaque examen : correction, puis ajout des erreurs au carnet.
- **Première semaine (19 – 25 avril) : dernier tour des chapitres.** Chaque chapitre a une dernière séance : ses flashcards de maîtrise 1 à 3, ses questions ratées, son carnet. Les chapitres les plus faibles et les angles morts (section 12.4) passent en premier. Un examen blanc par jour, sur la matière la plus faible.
- **Deuxième semaine (26 avril – 2 mai) : semaine de révision maximale.**
  - Chaque jour : **examens blancs en conditions réelles** (durée officielle, sans calculatrice) sur 2 ou 3 matières, de préférence le matin. Les 8 matières passent au moins une fois. Les plus faibles en ont un deuxième. Choix du sujet, dans l'ordre : un EBC SupMédical pas encore fait, sinon le sujet CAPEC le plus récent pas encore fait, sinon un examen personnalisé de 20 questions sur toute la matière.
  - Relecture complète du carnet, une matière par créneau.
  - **Dimanche 2 mai** : pas d'examen. Carnet, cartes ✪✪✪, formules de biostatistique et de biophysique, repos.
- **Carnets à imprimer** (section 12.1 ter) : mis en avant dès le début de la période, avec un rappel « Imprime tes carnets » dans le pense-bête le 26 avril. Le jour du concours, ni iPad ni téléphone, mais les cahiers sont autorisés.
- **Pendant le concours** : le soir, relecture légère (carnet et ✪✪✪). Si l'ordre des épreuves est indiqué dans les réglages, seulement les matières du lendemain. Sinon, les matières pas encore passées.

### 10.8 bis Fiche de dernière minute
- Pour chaque matière, une fiche de **1 ou 2 pages**, à imprimer ou à lire à l'écran : notions ✪✪✪ (question et réponse courte), « Tombe à l'examen », principales entrées du carnet (les plus récentes et celles qui reviennent), formules (biostatistique et biophysique).
- Construite par le code à partir de mes données (Gemini seulement pour raccourcir si besoin). Texte de 10 pt au moins : si c'est trop long, le site coupe dans l'ordre de priorité (✪✪✪ et « Tombe à l'examen » gardés en premier), il ne réduit jamais la taille du texte.
- Disponible à tout moment, mise en avant pendant la période de révision finale et les soirs du concours.

---

## 11. Onglet Agenda

### 11.1 Deux agendas
Les deux placent les J **autour de mes événements fixes**.

- **Agenda principal** : J fixes, calculés uniquement à partir du tableau de suivi (suite J0 à J30).
- **Agenda adaptatif** : même base, J ajustés en fréquence et en longueur selon le score (section 10.4). Chaque J affiche son écart avec le principal (« +3 j », « allégé »).
- **Google Agenda** : seul l'**agenda suivi** (réglage de la section 11.2) y est envoyé, dans un agenda dédié « Révisions ». Google montre donc toujours les J que je fais vraiment ; l'autre agenda n'existe que dans le site.
  - Synchronisation **différentielle** : l'identifiant de l'événement Google d'un J est **calculé** à partir de la version (stable ou test) et du J, jamais enregistré dans les données sauvegardées. Heures du plan pour tous les jours (section 10.5). Après un recalcul ou un changement d'agenda suivi, seuls les J **futurs dont le créneau a changé** sont créés, modifiés ou supprimés dans Google Agenda ; on ne recrée jamais tout l'agenda (quotas de l'API, et pas de doublons). Même principe pour les cours importés et le tutorat. En plus, un contrôle complet à la première ouverture du jour recrée les événements effacés à la main (section 2.3 bis, point 7). Toute lecture d'agenda déplie les événements répétés (`singleEvents=true`) et suit toutes les pages de résultats.
  - Les écritures vers Google Agenda passent par une **file d'attente**, une à la fois, au plus environ 3 par seconde, avec nouvelle tentative espacée en cas d'erreur de limite (403 ou 429). Un gros recalcul, un changement d'agenda suivi ou l'import d'un semestre de mineure peut donc prendre un moment : une petite progression l'indique.
- Bouton « Masquer les J / Afficher les J » dans l'onglet Agenda.

### 11.2 Basculer sans délai d'adaptation
- Aucun agenda n'est figé : les deux sont **recalculés** à chaque ouverture à partir d'un **historique commun** des J réellement faits (lequel, quand, avec quels résultats). Les J portent les mêmes noms dans les deux. Un recalcul ne déplace pas un J déjà placé sans raison (section 10.5, « Stabilité »).
- **Principal** : le prochain J est le premier J de la série pas encore fait, à sa date fixe depuis le J0. En retard, il est placé au plus tôt.
- **Adaptatif** : le prochain J part du dernier J fait, avec l'écart ajusté.
- Réglage **« Agenda suivi »** (principal ou adaptatif, principal par défaut) : il alimente l'accueil, la saisie du soir et les alertes, et c'est lui qui est envoyé dans Google Agenda (section 11.1). Un J fait compte pour le chapitre, quel que soit l'agenda.
- **Aperçu avant de basculer** : « 2 J avancés, 1 J réapparaît (Membranes J14) ». Après la bascule, Google Agenda est mis à jour (seuls les J qui changent).
- Un J supprimé par l'adaptatif réapparaît si je repasse sur le principal.

### 11.3 Affichage
- **Vue semaine uniquement** (pas de vue mois), flèches ‹ › et bouton « Cette semaine ».
- **Une couleur par matière** (refonte du style, décision de l'utilisateur, 26/12/2026), pour repérer les matières d'un coup d'œil. Même code couleur partout dans le site :

| Matière | Fond (J) | Contour | Texte secondaire |
|---|---|---|---|
| Biomarqueurs et génétique | #004A5C (turquoise) | #46C7DF | #BDE7EF |
| Biostatistiques | #233B7A (bleu) | #8FB3FE | #CFDEFD |
| Biophysique | #3E3375 (violet) | #B7A6F7 | #DED9FA |
| Reproduction – Embryologie | #6B274D (rose) | #F48AB2 | #F8D2DF |
| Biologie cellulaire | #084B3A (vert) | #64CBA2 | #C3E8D7 |
| Anatomie abdomen | #453B30 (ocre) | #D9AD58 | #EDDCBD |
| Anatomie tronc et membres | #5C3135 (brique) | #F49886 | #FAD4CC |
| Anatomie tête et cou | #385028 (olive) | #B4D67E | #DCECC0 |

  - gris (contour #3A4460, fond #20273A, texte #97A2BD) : réservé à un J fait, jamais une matière ;
  - **J** : bloc rempli de la couleur de la matière ;
  - **cours, TD, séances du tutorat et colles** : même couleur, mais en contour seulement (fond transparent) ;
  - **J en retard ou reporté** : contour épais, dans la couleur d'accent ;
  - **pauses** : pointillés discrets ;
  - une **légende** sous l'en-tête de l'agenda ;
  - couleurs modifiables par matière dans les réglages ;
  - dans Google Agenda, la couleur la plus proche parmi celles qu'il accepte (section 10.6 bis).
- Un clic sur un J : sa fiche de J, avec un bouton par tâche et « Commencer » (section 10.3).
- Les événements J envoyés dans Google Agenda ne contiennent **pas de lien** vers le site : sur iPad, un lien ouvert depuis l'app Google Agenda s'ouvre dans Safari et non dans l'app installée, dont les données sont séparées (section 2.4). Les J se lancent depuis le site.
- **Aucun rappel sur les J** dans Google Agenda. Rappel 1 jour avant uniquement pour les séances du tutorat, les colles et les cours importés.

---

## 12. Onglets Carnet et Moyennes

### 12.1 Carnet d'erreurs
- Entrées ajoutées depuis : la fin d'une séance de QCM, une flashcard ratée, un bilan de colle, ou un élément raté d'un exercice de schéma.
- **Gemini rédige l'entrée** (niveau de départ et repli : tableau de la section 2.4), à partir de la question, du corrigé et du **passage de la fiche** concerné (jamais le cours entier). Je peux la modifier avant d'enregistrer. Si Gemini est indisponible, je peux écrire l'entrée moi-même.
  - **Deux notions confondues** : l'entrée **décrit les deux notions côte à côte**, chacune avec les critères qui servent à les distinguer, puis la différence en une phrase. Exemple : « Cellule transformée : a subi un rayonnement ; pousse en multicouche ; pas d'inhibition de contact… / Cellule immortalisée : pousse en monocouche… ». Les critères viennent du passage de la fiche, pas d'une définition générale.
  - **Notion mal apprise** : une ou deux phrases. Exemple : « L'ARN 5S est transcrit hors du nucléole. »
  - **Règles** : Gemini écrit à partir du passage fourni uniquement ; ce qui n'y figure pas est noté « non trouvé dans la fiche », jamais inventé ; chaque ligne garde son renvoi de page (section 6.6). Les entrées d'une même séance sont rédigées ensemble (section 2.4).
  - Si l'entrée est rédigée par un autre modèle que le principal (quota, section 2.4), elle porte la mention « rédigée par le modèle… » et un bouton « Refaire avec le meilleur modèle », utilisable dès que le quota le permet.
- Classement **par matière**, puis au choix : carnet entier de la matière, ou carnet d'un chapitre.
- Accessible depuis l'onglet Carnet et depuis le raccourci de chaque page chapitre.

### 12.1 bis Carnet de révision (« Tombe à l'examen »)
- L'onglet Carnet a deux parties : **« Erreurs »** (section 12.1) et **« Révision »**.
- Le carnet de révision rassemble ce que les profs ont annoncé comme **« tombe à l'examen »** (marqueur, section 7.5) et les reformulations que j'y ai ajoutées. Chaque entrée garde l'image de la zone (et son texte si la page est tapée), mes quelques mots, le chapitre, la page (un clic ouvre la fiche à cette page) et la date du cours.
- Classement par matière, puis par chapitre, comme le carnet d'erreurs.
- Ces entrées sont relues avec le carnet dans les J (section 10.3), le J éclair (section 9.7), le rapport veille de colle (section 10.6 quater) et la période de révision finale (section 10.8).
- Je peux modifier ou supprimer une entrée (corbeille de 30 jours).

### 12.1 ter Carnets à imprimer (PDF)
- Le jour du concours, ni iPad ni téléphone, mais les cahiers sont autorisés : je dois pouvoir **imprimer** mes carnets pour les relire juste avant les épreuves.
- Bouton **« Télécharger en PDF »** dans l'onglet Carnet : carnet d'erreurs, carnet de révision, ou les deux ; toutes les matières ou une seule ; avec ou sans mes moyens mnémotechniques.
- Mise en page pour l'impression : A4, police Inter intégrée au fichier (avec le module fontkit de pdf-lib, et une version de la police qui contient tous les caractères utilisés : accents, µ, →, ≤, ≥, lettres grecques ; le symbole ✪ est dessiné comme une petite forme, pas écrit comme un caractère), texte de 11 pt (jamais moins de 10 pt), une matière par partie, chapitres dans l'ordre du cours, pages numérotées, sommaire, date de création. Les images des zones « Tombe à l'examen » sont incluses et nettes à l'impression. Une entrée n'est pas coupée entre deux pages quand on peut l'éviter.
- Le fichier est créé sur l'iPad, sans réseau (bibliothèque open source, par exemple pdf-lib), puis le menu de partage permet de l'imprimer (AirPrint) ou de l'enregistrer.
- Disponible à tout moment, mis en avant pendant la période de révision finale (section 10.8).

### 12.2 Moyennes
- Trois moyennes, par matière et par chapitre :
  - **Examens** : examens blancs (sujets CAPEC, EBC SupMédical, personnalisés, Séances SupMédical) et notes de colles. Pour un examen blanc, c'est toujours la **note brute** qui compte ; la note avec pénalité est seulement **informative** (affichée dans le détail de l'examen, jamais utilisée dans une moyenne, un score de maîtrise ou une statistique) ;
  - **Entraînement** : QCM supplémentaires et annales par chapitre ;
  - **Générale** : tout confondu, chaque séance entrant par sa note sur 20, avec un poids égal à son nombre de questions (une colle : son nombre de points au barème, par exemple 22 ; un EBC d'anatomie : ses questions, plus le schéma compté pour 30 % de ce poids, comme dans sa note ; une Séance : seulement ses questions notées, et elle ne compte pas si aucune ne l'est).
- **Moyenne générale toutes matières** pondérée par les coefficients (4 et 10/3).
- **Bloc « Tutorat »** (les colles sont les seuls entraînements où je me compare à la promo). Calculé à partir des résultats importés (section 10.7), sans Gemini :
  - **ma moyenne du tutorat** : par matière (moyenne de mes notes de colle dans cette matière), puis toutes matières, pondérée par les coefficients ;
  - **mon rang par matière**, toutes colles de la matière confondues : le site calcule la même moyenne pour **chaque ID** présent dans les résultats, puis me classe ;
  - **mon rang général** : même calcul, toutes matières, pondéré par les coefficients ;
  - **absences** : un ID n'est classé que s'il a fait **au moins une colle dans chaque matière** comptée. Le site indique sur combien d'étudiants porte le classement (« 38ᵉ sur 121 étudiants ayant au moins une colle dans chaque matière »). Une matière où je n'ai encore aucune colle n'est pas comptée, pour personne. Ce seuil est réglable (par exemple « au moins 75 % des colles ») ;
  - le même ID d'une colle à l'autre désigne le même étudiant (identifiant du tutorat pour l'année) ;
  - affichage avec la mention « estimation » : ce n'est pas un classement officiel du tutorat, et il dépend des colles que j'ai importées. Une colle non importée manque pour tout le monde ;
  - courbe de mon rang général au fil des colles.
- Contenu de l'onglet :
  - tableau des 3 moyennes par matière et moyenne générale ;
  - **évolution** : courbe par matière (examens et entraînement), semaine par semaine ;
  - **chapitres** classés du plus faible au plus fort (score de maîtrise) ;
  - **points chauds** : notions souvent tombées (✪✪✪, récurrentes en annales) et mal maîtrisées ;
  - **flashcards** : taux de réussite par matière, répartition entre les 4 niveaux ;
  - **régularité** : temps de révision par semaine, J faits sur J prévus, J reportés, et un **calendrier de régularité** : une case par jour, d'autant plus foncée que j'ai révisé longtemps ce jour-là (périodes sans J en gris), pour voir d'un coup d'œil les semaines régulières et les trous ;
  - **examens** : dépassements de temps et pauses ;
  - **types d'erreur** (section 8.6) et **temps par question** (section 8.9) ;
  - **concours blancs complets** (section 8.13) : évolution de la moyenne pondérée ;
  - **items « hésitant »** : part des items justes donnés en hésitant ;
  - **annales par année** : réussite selon l'année du sujet ;
  - **colles du tutorat** : pour chaque colle, ma note, mon rang (« 42ᵉ sur 163 »), mon centile et la moyenne de la promo, avec la répartition des notes de la promo et ma position dedans ; courbe de mon rang et de mon écart à la moyenne de la promo au fil des colles, par matière (section 10.7) ;
  - **schémas** (anatomie) : exercices de schéma faits et part d'éléments justes, par matière (section 8.9 quater).

### 12.3 Bilan du dimanche
- Chaque dimanche à partir de 18 h, un résumé dans le pense-bête : temps révisé, J faits sur J prévus, matières en progrès ou en baisse, évolution des notes d'examen blanc, et la matière à rattraper en priorité (section 10.5 quater). Le carnet audio de la semaine est prêt au même moment (section 9.11).

### 12.4 Angles morts
- Ce que je risque d'oublier sans m'en rendre compte :
  - les **chapitres vus** (J0 fait) sur lesquels je n'ai fait **aucune question** (annales, QCM sup, QCM générés) ;
  - les **notions ✪✪✪ et « Tombe à l'examen »** dont les cartes sont au niveau de maîtrise 1 ou 2, ou pas revues depuis plus de 14 jours (périodes sans J non comptées).
- Affichés dans l'onglet Moyennes, dans le rapport veille de colle (chapitres de la colle) et en priorité pendant la période de révision finale. Bouton **« Réviser les angles morts »** : une séance avec ces cartes et quelques questions.

---

## 12 bis. Exigences de qualité

### Schémas et caches (anatomie)
- Les positions des caches sont enregistrées **en proportion de l'image** (de 0 à 1 en largeur et en hauteur), jamais en pixels d'écran. Les caches restent donc parfaitement alignés quel que soit le zoom, la taille de l'écran ou la rotation.
- Chaque cache couvre **toute l'étiquette avec une petite marge** (quelques pixels), sans déborder sur le dessin voisin.
- Après le repérage automatique, le site **compte les légendes** trouvées et les affiche toutes, pour que je repère d'un coup d'œil une légende oubliée. Une légende oubliée ou un cache mal placé se corrige à l'Apple Pencil, et la correction est enregistrée pour toujours.
- La zone d'appui d'un cache est un peu plus grande que le cache lui-même, pour qu'un appui à l'Apple Pencil ne tombe jamais à côté.
- **Tests obligatoires** avant de valider l'étape : sur au moins 3 schémas réels de ma fiche Parois du thorax et 2 de ma fiche Tête et cou (dont un schéma placé sous un tableau, et une base du crâne avec légendes colorées), toutes les légendes sont couvertes, aucun cache n'est décalé à 50 %, 100 % et 200 % de zoom, et un appui cache ou découvre toujours la bonne légende.

### Dessin à l'Apple Pencil
- Le trait suit la pointe sans retard visible et sans décalage, à tous les niveaux de zoom ; le doigt ne dessine jamais.
- Les traits sont enregistrés en proportion de l'image (0 à 1), comme les caches, pour rester alignés après un zoom ou une réouverture.
- Aucun trait perdu si l'app passe en arrière-plan pendant un examen.
- Mêmes exigences pour l'annotation des fiches (section 7.5), y compris en cours sans réseau.

### Fluidité
- Changement d'onglet et ouverture d'un écran : **moins d'une demi-seconde**.
- Ouverture d'un PDF de 50 pages : première page visible en **moins d'une seconde**, défilement sans saccade.
- Animations fluides : au moins 60 images par seconde, et jusqu'à 120 sur mon écran ProMotion quand Safari le permet (ne pas supposer une fréquence fixe : les animations sont calculées selon le temps écoulé, pas par image). Aucune animation ne bloque une action.
- Les traitements longs (import, lecture par Gemini, génération des flashcards) se font **en arrière-plan** avec une barre de progression : l'interface reste utilisable pendant ce temps.

### Fiabilité
- Chaque fonction a ses **critères de validation** (section 14) et des tests automatiques pour les calculs.
- Avant de me rendre une étape, Claude Code **teste lui-même** ce qu'il a fait (tests automatiques, et vérification de l'affichage dans un navigateur au format de mon iPad en paysage, section 1), puis me donne la liste de ce que je dois vérifier.
- Une étape validée n'est plus cassée par les suivantes : relancer tous les tests à chaque étape.
- **Chaque bug corrigé a son test** : trouvé par Claude Code ou signalé par moi, il est d'abord reproduit par un test automatique (qui échoue avant la correction et passe après). Un bug corrigé ne peut plus revenir sans que les tests le voient.
- **Un test ne s'affaiblit jamais** : un test qui échoue se règle en corrigeant le code, jamais en supprimant, désactivant ou assouplissant le test. Seule exception : le test contredit ce cahier ; le corriger alors, et le signaler dans le compte rendu.
- **Données d'une fin d'année** : un script crée un jeu de données fictives au volume d'avril (par exemple 6 000 cartes, 20 000 réponses de QCM, 800 J, 300 pages annotées), sans aucun contenu de cours. Créé à l'étape 3, complété à chaque étape qui ajoute un type de donnée, il sert à tester les migrations et la fluidité : avec ce volume, chaque écran respecte les délais de la partie « Fluidité ».
- **Bibliothèques figées** : versions exactes enregistrées dans `package-lock.json`, toujours envoyé dans le dépôt. Pas de mise à jour de bibliothèque sans raison précise (faille de sécurité, bug qui me gêne), et jamais au milieu d'une étape : c'est une demande à part, testée comme une étape.
- **Renvois de page** (page, édition et court extrait du texte, section 6.6) : à coder dès la première étape qui enregistre un tel renvoi.
- **Tests sur mes PDF privés** : ils forment une suite à part (`npm run test:prives`), lancée dans la session Claude Code, où le dépôt privé est disponible (cloné à côté du dépôt public, ou copié dans `.tmp-tests/`, section 2.2 bis), et jamais dans GitHub Actions (le dépôt public n'y a pas accès). Sans ces fichiers, cette suite s'arrête avec un message clair au lieu d'échouer : ce n'est pas un test affaibli. Tout ce qui se teste sans mes fichiers (PDF fictifs créés par un script, réponses de Gemini simulées) est dans la suite normale, qui tourne aussi dans GitHub Actions.
- Les erreurs sont enregistrées dans un **journal** consultable dans les réglages (« Signaler un problème » copie le journal pour que je le donne à Claude Code). Le journal copié ne contient **jamais** la clé Gemini, les jetons Google ni de texte de mes cours : ils sont masqués automatiquement (clés `AIza…` et `AQ.…`, jetons Google `ya29.…`, adresses e-mail, liens Drive, et tout texte envoyé à Gemini).
- **Tests qui dépendent de l'heure** (J, répétition espacée, tâches du soir, remise à zéro du quota, changements d'heure) : ils utilisent une horloge simulée, jamais l'heure réelle, pour donner le même résultat quel que soit le jour où ils tournent.
- **Alertes avant le pense-bête** : tant que le pense-bête n'existe pas (étape 15), toute alerte prévue pour lui (sauvegarde, fichiers disparus du Drive, contrôle de charge et ses propositions…) s'affiche dans une liste provisoire, ouverte depuis l'indicateur de sauvegarde (section 2.3), avec les mêmes textes, boutons et règles de disparition. Tant qu'une alerte de cette liste n'a pas été vue, un petit nombre orange s'affiche sur l'icône de nuage. L'étape 15 les reprend dans le pense-bête (la sauvegarde y figure en tête ; le panneau du nuage reste comme il est).
- Aucun message d'erreur technique incompréhensible : toujours une phrase en français qui dit ce qui s'est passé et quoi faire.

---

## 13. Réglages

**Organisation de la page**, pour s'y retrouver d'un coup d'œil malgré le nombre de réglages :
- **Deux colonnes**, comme l'app Réglages de l'iPad : à gauche la liste des rubriques, à droite le contenu de la rubrique choisie. Rubriques, dans cet ordre :
  1. **Fonctions par onglet** (section 13.1), en premier, car c'est ce que je changerai le plus souvent ;
  2. **Planning et horaires** ;
  3. **Matières** ;
  4. **Mes cours et le Drive** ;
  5. **Flashcards** ;
  6. **QCM et examens** ;
  7. **Apparence et animations** ;
  8. **Audio et voix** ;
  9. **Tutorat** ;
  10. **Compte et Gemini** ;
  11. **Sauvegardes et données** ;
  12. **Diagnostic et aide**.
  Le contenu de chaque rubrique est détaillé en section 13.2. Les réglages techniques (modèles Gemini, compteur d'usage, diagnostic) sont regroupés à la fin, pour ne pas encombrer le reste.
- **Recherche** en haut de la colonne de gauche : je tape « podcast » ou « pénalité », et le site affiche les réglages qui correspondent (nom et explication), quelle que soit leur rubrique.
- **Raccourci dans chaque onglet** : une petite icône de réglages dans l'en-tête de chaque onglet ouvre directement son groupe dans « Fonctions par onglet » (depuis l'onglet QCM, le groupe QCM).
- **Chaque réglage** affiche un nom court, une ligne d'explication en français simple et sa valeur actuelle, avec une petite mention « Gemini » quand la fonction consomme du quota, et « modifié » quand la valeur n'est plus celle par défaut. Un bouton « Valeurs par défaut » en bas de chaque rubrique, avec confirmation : il ne touche jamais à mes données.

### 13.1 Fonctions par onglet (fonctions facultatives)
Un interrupteur par petite fonction, pour alléger le site à ma guise, **rangé dans le groupe de l'onglet où la fonction apparaît**, dans l'ordre de la barre de navigation, puis un groupe « Général ». En tête de chaque groupe : un compteur (« 7 sur 9 activées ») et un bouton « Tout réactiver ». Les grandes fonctions (cours, QCM, examens blancs, flashcards, planning, agendas, carnet, moyennes, sauvegarde) ne sont pas désactivables. Toutes les fonctions facultatives sont activées par défaut.

**Accueil**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Pastilles des matières et compte à rebours | 5.2 | — | Éléments masqués |
| Saisie des J sur l'accueil à 20 h 30 | 5.3 | — | Le pense-bête reste affiché ; la saisie se fait depuis l'onglet Planning |
| Rappel « cours du jour à ajouter » | 10.6 ter | — | Plus d'alerte |
| Bilan du dimanche | 12.3 | — | Plus de bilan |
| Échauffement à l'ouverture | 5.4 | — | L'accueil s'ouvre directement |

**Planning et agenda**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Mode concentration | 10.6 quinquies | — | « Commencer » ouvre la tâche sans afficher le minuteur (le plein écran des séances reste) |
| Temps disponible du jour | 10.5 ter | — | Bouton masqué |
| Rattrapage prioritaire | 10.5 quater | — | Plus de suggestion |
| Relecture du carnet au début des J | 10.3 | — | Les J n'incluent plus cette relecture |
| Rapport « veille de colle » | 10.6 quater | — | Plus de rapport (le J éclair de la veille de colle suit la règle normale) |
| Contrôle de charge hebdomadaire | 10.5 | — | Plus d'alerte |
| Agenda adaptatif | 11.1 | — | Seul l'agenda principal existe (c'est lui qui est dans Google Agenda) ; le réglage « Agenda suivi » disparaît |

**Cours**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Bloc « Cours de demain » | 7.3 bis | — | Plus de bloc ni de mise en cache anticipée |
| Annotation des fiches | 7.5 | oui (« À reformuler ») | Bouton « Annoter » masqué ; les annotations déjà faites restent gardées |
| Podcast du cours de demain | 7.6 | oui | Plus de podcast préparé ni de lecteur |
| Mini fiche du cours de demain | 7.6 | oui | Plus de mini fiche |
| Prétest de la veille | 7.6 | — | Bouton « Prétest » masqué |
| Carte mentale du chapitre | 7.8 | oui | Plus de carte mentale ni de tâche « Vue d'ensemble » |
| « Explique-le » (conversation vocale) | 7.7 | oui | Bouton et tâche masqués |
| Mode « schéma libre » (anatomie) | 9.3 bis | oui | Bouton « Capturer un schéma » masqué |
| Exercices de schéma générés (anatomie) | 8.9 quater | oui | Bouton masqué ; les examens d'anatomie utilisent les légendes masquées |

**Flashcards**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| J éclair | 9.7 | — | Plus de J éclair placés ; les cartes restent dans le paquet par matière |
| Équilibrer les fins de journée (coupé au départ) | 10.5 | — | Chaque J reste à sa date, comme avant |
| Relecture automatique des cartes par Gemini | 9.1 | oui | Les cartes sont générées sans second appel ; les contrôles par le code restent |
| Reformulation automatique | 9.6 | oui | Plus de reformulation automatique (le bouton manuel reste) |
| Paquet « Images » | 9.2 bis | oui | Plus de repérage ; les cartes déjà créées ne passent plus en révision |
| Préparation à l'avance (cartes préparées d'avance) | 9.1 | oui | Plus de génération avant le J0 : les cartes se génèrent au J0, comme d'habitude ; celles déjà préparées servent quand même au J0 |
| Tableaux de confusions | 9.10 | oui | Plus de proposition |
| Cartes audio du trajet | 9.11 | oui (voix) | Plus de fichier préparé |

**QCM**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Correction immédiate (interrupteur dans les QCM) | 8.6 | — | Interrupteur masqué, correction toujours à la fin |
| Bouton « Hésitant » sur les items | 8.6 | — | Bouton masqué ; le score de maîtrise et les statistiques ignorent ce critère |
| Type d'erreur | 8.6 | — | Boutons masqués ; les statistiques ignorent ce critère |
| Bouton « Correction SupMédical » (image du corrigé) | 8.3 bis | — | Bouton masqué |
| Proposition de cartes manquantes après un QCM | 9.1 | oui | Plus de proposition en fin de séance |
| Analyse des annales | 8.14 | oui | Bouton masqué ; les badges « Tombe souvent » déjà posés restent |
| Pièges classiques | 8.11 | oui | Section et paquet « Pièges » masqués |
| QCM générés par IA | 8.10 | oui | Plus de génération ; les QCM déjà générés restent gardés mais ne sont plus proposés |
| Calcul mental | 8.12 | — | Bouton masqué |

**QCM : examens blancs**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Pénalité de dépassement | 8.9 | — | Seule la note brute est calculée et affichée |
| Temps par question et « Je passe » | 8.9 | — | Plus de suivi du temps par question ; bouton masqué |
| Concours blanc complet | 8.13 | — | Plus de planification de concours blanc |

**Carnet**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Carnets à imprimer | 12.1 ter | — | Bouton masqué |
| Fiche de dernière minute | 10.8 bis | oui (pour raccourcir) | Plus de fiche |
| Carnet audio | 9.11 | oui (voix) | Plus de fichier préparé |

**Moyennes**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Statistiques détaillées (points chauds, items hésitants, types d'erreur…) | 12.2 | — | L'onglet Moyennes n'affiche que le tableau des moyennes et les courbes |
| Calendrier de régularité | 12.2 | — | Grille masquée |
| Angles morts | 12.4 | — | Liste et bouton masqués |
| Moyenne et classement du tutorat | 12.2 | — | Bloc « Tutorat » masqué ; les notes de colle restent dans la moyenne Examens |

**Général**

| Fonction | Section | Gemini | Quand elle est désactivée |
|---|---|---|---|
| Recherche globale | 4.4 | oui (pages scannées) | Loupe masquée, plus d'index tenu à jour |
| Compagnon iPhone | 2.7 | — | L'iPhone affiche « Compagnon désactivé » ; les révisions déjà dans le journal sont quand même intégrées |

- **Désactiver ne supprime jamais de données** : ce qui a été enregistré (items hésitants, exercices, rapports, annotations) est conservé, et tout revient si je réactive.
- Quand une fonction entre dans un calcul, sa désactivation le **neutralise** proprement (ex. score de maîtrise sans le critère « hésitant ») au lieu de laisser une valeur bloquée.
- Une fonction désactivée ne fait **plus aucun calcul ni appel à Gemini** en arrière-plan : le site est réellement plus léger, pas seulement visuellement.
- Bouton « Tout réactiver » dans chaque groupe, et un en haut de la rubrique pour tout le site.
- **Pour Claude Code** : dès qu'une de ces fonctions est codée, la placer derrière son interrupteur (activé par défaut) et ajouter cet interrupteur à **son groupe** dans « Fonctions par onglet », rubrique créée à l'étape 15. Une nouvelle fonction ajoutée plus tard suit la même règle : elle va dans le groupe de l'onglet où elle apparaît. Ça évite de tout reprendre à la fin.

### 13.2 Autres réglages, par rubrique

**Planning et horaires**
- Horaires de révision, par jour de la semaine, **avec une date de début** : chaque période vaut jusqu'à la suivante. Limite de rattrapage par jour (3 h).
- Horaires du samedi et du dimanche, jour et horaires de la demi-journée de repos.
- Périodes sans J (vacances, section 10.5 bis), pause pédagogique (dates et horaires, section 10.5 quinquies), période de révision finale (dates et horaires, section 10.8).
- Date du concours, et ordre des épreuves (facultatif).
- Agenda suivi (principal ou adaptatif).
- Durées de départ des J (section 10.5) et plafond quotidien de cartes de la période de révision finale (section 10.8).
- Allègements choisis au contrôle de charge hebdomadaire (section 10.5), chacun retirable.
- Valeurs du score de maîtrise (−0,1 pour un item hésitant, 5 points par erreur de colle, section 10.4).

**Matières**
- Profil par matière, et par chapitre pour la biophysique.
- Type de QCM par matière (choix multiples ou unique), si le PDF ne le précise pas.
- Coefficients (préremplis).
- Durée et nombre de questions de chaque épreuve réelle (préremplis, section 3).
- Couleurs des matières, et leur correspondance avec les couleurs acceptées par Google Agenda (section 10.6 bis).

**Mes cours et le Drive**
- Dossiers suivis (année en cours `PREPA 2026-2027`, année précédente `PREPA 2025-2026`, CAPEC, et le dossier de biostatistique 2024-2025, section 6.1 ter).
- Association des dossiers du Drive à mes matières, et table « UE de l'emploi du temps → matière ».
- Cases d'import de l'année précédente, par matière.
- Fichiers en attente de confirmation (fonds de schéma douteux, fiches en plusieurs morceaux incohérentes, fichiers signalés), et fichiers disparus du Drive suivi avec leur copie d'archive (section 6.4).
- Place occupée sur mon Drive par l'archive des cours (section 6.4).

**Flashcards**
- Niveau de détail **affiché** : général (2 par défaut) et par matière (section 9.1). La génération se fait toujours au niveau de détail 3.
- Intervalles de la répétition espacée et plafond.

**QCM et examens**
- Barème de pénalité de retard (section 8.9).
- Année minimale des annales (2021 par défaut) et option « masquer les questions non vérifiées » (section 8.3 bis).
- Tolérance du calcul mental (± 5 % par défaut, section 8.12).

**Apparence et animations**
- Niveau général des animations, interrupteurs par élément et bouton « Tester » (section 4.2).

**Audio et voix**
- Voix et vitesse de lecture par défaut, pour le podcast, les cartes audio et le carnet audio.
- Durée maximale d'une conversation « Explique-le » (10 minutes par défaut, section 7.7).

**Tutorat**
- Identifiant (ID) du tutorat, pour retrouver mes résultats de colle (section 10.7), et seuil de participation pour le classement estimé (section 12.2).

**Compte et Gemini**
- Connexion Google (Drive, Agenda) : compte lié affiché, bouton « Changer de compte ».
- Clé Gemini.
- Modèles Gemini, choisis dans la liste des modèles disponibles : classement de qualité des modèles de texte (ordre, ajout, retrait, section 2.2) et niveau de départ de chaque type de tâche (tableau « Répartition des appels », section 2.4) ; listes ordonnées des modèles voix et conversation ; facultativement vérificateur et dictée. Limites de chaque modèle (recopiées depuis AI Studio), compteur d'usage, et clé de secours facultative avec son plafond mensuel et le tarif de ses modèles (sections 2.2 et 2.4).
- Préparation à l'avance : matières « stables » (une case par matière), nombre de jours d'avance (de 1 à 3, 3 par défaut) et marge de sécurité en appels (2 par défaut), pour le budget du jour (section 2.4) et les cartes préparées d'avance (section 9.1).

**Sauvegardes et données**
- « Sauvegarder maintenant », « Créer une copie nommée », « Restaurer une sauvegarde » (copies du jour, de la semaine, nommées et « Avant la version… »), « Exporter mes données », « Importer mes données ».
- Corbeille : ce que j'ai supprimé depuis moins de 30 jours, restaurable (section 2.3 bis).
- État du compagnon iPhone : dernière intégration, révisions en attente (section 2.7).

**Diagnostic et aide**
- Numéro et date de la version installée (section 2.4).
- Page **Diagnostic** et **journal d'erreurs** (« Signaler un problème »).

---

## 13 bis. Premier lancement
Assistant pas à pas, la première fois que j'ouvre le site :
1. Connexion à Google (avec l'explication de chaque autorisation).
1 bis. **Si une sauvegarde existe déjà sur mon Drive** (nouveau navigateur, données effacées par Safari) : le site me la propose aussitôt et la restaure (section 2.3). L'assistant passe alors directement à la clé Gemini, sans refaire l'import ni les réglages.
2. Saisie de la clé Gemini (avec le lien vers Google AI Studio) et des limites quotidiennes que la page « Rate limit » d'AI Studio affiche pour mes modèles.
3. Choix des dossiers suivis (actualisations, année précédente, CAPEC).
4. Association de chaque dossier de matière à l'une de mes 8 matières, en ignorant les autres.
5. Import initial, avec une barre de progression et la liste des fichiers signalés.
6. Import de l'emploi du temps (facultatif, faisable plus tard).
6 bis. Périodes sans J déjà connues (vacances) et ajout des cours déjà passés (sections 10.5 bis et 10.1 bis).
7. Vérification des réglages pré-remplis (profils, coefficients, couleurs, horaires).
Chaque étape peut être reprise plus tard depuis les réglages.

---

## 14. Étapes de développement

Chaque étape se termine par une démonstration sur iPad et ma validation.

- Un bouton qui dépend d'une étape pas encore faite (ex. « Expliquer » ou « + Carnet » avant l'étape 11) est **masqué** jusqu'à cette étape, jamais affiché sans rien faire.
- L'infrastructure Gemini (clé dans les réglages, classement de qualité et niveaux de départ des tâches, file d'attente, gestion du quota par modèle, sortie structurée, enregistrement des résultats, page Diagnostic de base) est mise en place **à l'étape 4**, première étape qui en a besoin (fiches scannées). Les étapes suivantes la réutilisent.

| # | Étape | Critère de validation |
|---|---|---|
| 1 | Projet, publication GitHub Pages (version stable et version de test), PWA avec bandeau « Nouvelle version disponible » et numéro de version (section 2.4), thème sombre, barre de navigation à 8 onglets vides, réglages, journal d'erreurs simple avec le bouton « Signaler un problème » | Le site s'ouvre sur l'iPad depuis l'écran d'accueil, en paysage, chaque bouton ouvre son onglet, et « Signaler un problème » copie le journal ; la version de test s'affiche sous `/preview/` avec son bandeau, et la version stable ne change qu'après mon « validé » ; un test volontairement faux (essai fait par Claude Code, puis retiré) bloque la publication |
| 2 | Connexion Google (compte lié, renouvellement, garde-fou multi-comptes), choix des dossiers suivis, liste des fichiers | Je vois la liste des fichiers de mes dossiers suivis, et seulement eux ; une heure plus tard, la connexion se renouvelle sans sélecteur de compte ; si je choisis volontairement un autre compte, le site refuse et me le dit |
| 3 | Stockage local + sauvegarde automatique sur Drive, règles contre la perte et l'écrasement, copies datées et bouton « Restaurer une sauvegarde » (section 2.3), sécurité des données et ses tests obligatoires (section 2.3 bis) | Après effacement des données locales du site (section 2.3 bis, fin du point 10), tout revient depuis le Drive, et la base vide n'a rien écrasé ; une modification faite pendant un envoi est bien sauvegardée ensuite ; une ancienne copie restaurée le reste après rechargement ; tous les tests de la section 2.3 bis passent |
| 4 | Identification des fiches de cours (première page, parties, édition), fichiers cumulatifs des chapitres en plusieurs parties (section 6.5 bis), détection pages tapées / scannées / images, tâches du soir (pour l'instant la seule vérification du Drive), bouton « Actualiser », fichiers qui disparaissent et archive des cours (section 6.4) : un nouveau fichier ou une nouvelle version est repéré et rangé, la fiche remplacée garde ses flashcards en attendant l'étape 16 | Chaque fiche de test est rangée dans la bonne matière, le bon chapitre et la bonne partie ; deux parties successives d'un même chapitre donnent un seul document, et la partie 2 ne compte que ses pages nouvelles ; la fiche Tête et cou est reconnue comme tapée malgré son filigrane en image |
| 5 | Onglet Cours : matières, chapitres, lecteur PDF, téléchargement, vidéos, onglet Fonds de schéma (les boutons « Dessiner dessus » et « Générer un exercice » arrivent à l'étape 10 ter) | J'ouvre un chapitre, le PDF défile, je télécharge, je renomme et je rattache une vidéo ; les fonds de schéma d'une matière d'anatomie sont listés et s'ouvrent |
| 5 bis | Annotation des fiches à l'Apple Pencil (section 7.5) : stylo, surligneur, gomme, annuler, « Télécharger avec mes annotations », report sur une nouvelle version (branché sur la détection des nouvelles versions des étapes 4 et 16), marqueur et ses 4 usages, branchés sur la génération des flashcards (« Dit en cours » et « Formule à retenir »), « Relire la fiche », le J éclair et le rapport veille de colle. Le moteur de dessin créé ici est réutilisé à l'étape 10 ter. « À reformuler » passe par l'assistant, et « Tombe à l'examen » remplit le carnet de révision, tous deux créés à l'étape 11 (avec le bouton « Approfondir dans Gemini ou Claude », qui capture la zone marquée) | En mode avion, j'annote une fiche et le trait suit la pointe sans retard ; une page marquée « À revoir » ouvre « Relire la fiche » ; une zone « Tombe à l'examen » a sa flashcard, une « Formule à retenir » aussi ; après effacement des données locales du site, mes annotations reviennent depuis le Drive |
| 6 | **Livraison 1** : annales classées SupMédical (dossiers `ACC`), onglet QCM provisoire en lecture seule. **Livraison 2** (01/01/2027) : QE, Séances, colles et EBC de SupMédical avec leur corrigé, chapitre de chaque question choisi par un modèle rapide, onglet en quatre listes (Annales, QCM sup, Colles, EBC). Les annales CAPEC et leur croisement passent à l'étape 8 (décision du 01/01/2027, section 8.3 bis). Pages tapées, scan possible. Découpage en images pour biostatistique et biophysique, données communes, types de questions | Sur les chapitres du dossier `Annales/` du dépôt privé, chaque question a l'année, le numéro et les réponses de la grille SupMédical ; aucune question d'avant 2021, sauf en biostatistique et en biophysique (jusqu'à 2011) |
| 7 | Onglet QCM : annales, QCM sup, barème, correction, lien vers le cours, indice de confiance, type d'erreur (section 8.6) | Une séance donne la bonne note sur 20 selon le barème |
| 8 | Examens blancs : chronomètre, pause, dépassement, pénalité, temps par question et « Je passe » (section 8.9), sujets CAPEC (leur lecture, prévue d'abord à l'étape 6, se fait ici), examens blancs SupMédical (EBC), Séances SupMédical avec corrigé généré par IA (section 8.9 bis), formulaire de biophysique, essai du vérificateur Gemini Decision (test d'acceptation de la section 8.9 bis). En anatomie, partie QCM seulement pour l'instant (la partie schéma arrive à l'étape 10 ter) | Un examen dépassé de 12 min donne une note brute et une note à −1/20 ; l'EBC d'exemple donne les mêmes réponses que son corrigé ; une question de Séance avec un item incertain n'est pas notée ; le test d'acceptation du vérificateur donne un taux d'accord chiffré avec les corrections officielles, et la décision (activer ou non) figure dans le compte rendu |
| 9 | Gemini : génération des flashcards au J0, relecture automatique, paquets spécifiques, anti-doublons, curseur. Le déclenchement automatique au J0 viendra avec le tableau de suivi (étape 12) : en attendant, un bouton « Créer les flashcards » dans la page chapitre lance la génération (gardé jusqu'à l'étape 12, qui rattache ces cartes aux lignes du tableau de suivi sans les refaire ni les dupliquer) | Sur une fiche, toutes les notions à étoiles ont une carte, sans doublon |
| 10 | Révision des flashcards : 4 niveaux, intervalles, modes, J éclair (la reformulation arrive à l'étape 26) | Une carte notée au niveau de maîtrise 1 revient le lendemain, une notée 4 dans 7 jours |
| 10 bis | Schémas d'anatomie : repérage des légendes, caches, paquet Schémas, mode « schéma libre » | Les tests de la section 12 bis passent sur 3 schémas de la fiche Parois du thorax et 2 de la fiche Tête et cou |
| 10 ter | Dessin à l'Apple Pencil (avec le moteur de dessin de l'étape 5 bis), schéma à dessiner des EBC d'anatomie, exercices générés à partir des fonds de schéma (sections 8.9 ter et quater), boutons « Dessiner dessus » et « Générer un exercice » de l'onglet Fonds de schéma, partie schéma des examens d'anatomie et note 70 % QCM + 30 % schéma | Je dessine sur un fond de schéma sans décalage (section 12 bis) ; un exercice généré ne demande que des éléments présents dans la fiche ; un examen d'anatomie donne la note 70/30 attendue |
| 11 | Assistant Gemini (modèle intermédiaire) avec le bouton « Approfondir dans Gemini ou Claude » (section 2.4), carnet d'erreurs (entrées comparatives pour deux notions confondues, section 12.1), carnet de révision (section 12.1 bis, rempli ensuite par le marqueur de l'étape 5 bis), bilan de colle avec import des résultats du tutorat, rapport veille de colle (section 10.6 quater) | Depuis une erreur, j'obtiens une explication, une entrée de carnet et une flashcard ; pour deux notions confondues (cellule transformée / cellule immortalisée), l'entrée décrit les deux côte à côte avec leur page ; « Approfondir » ouvre le menu de partage avec le texte et l'image de la question ; les 3 PDF de résultats d'exemple donnent ma note, mon rang et les statistiques de la promo |
| 12 | Planning : tableau de suivi, ajout rétroactif des cours déjà passés à la main (section 10.1 bis ; l'ajout rétroactif à partir des PDF d'emploi du temps arrive à l'étape 13 bis, avec leur import), 15 min d'anatomie par jour (section 10.3 bis), saisie des J, méthode des J par profil, score de maîtrise | Ajouter un cours crée ses J et ses flashcards, la couleur évolue avec le temps |
| 13 | Placement des J (section 10.5), périodes sans J (section 10.5 bis), lecture et écriture Google Agenda (agenda « Révisions », synchronisation différentielle, file d'attente) | Aucun J ne tombe pendant un événement, la journée reste dans mes plages, et après un recalcul seuls les J déplacés changent dans Google Agenda ; une simulation d'un semestre réaliste (8 à 10 CM par semaine pendant 15 semaines) donne la charge prévue de chaque semaine, cartes dues comprises, et le contrôle de charge alerte quand le retard monte deux dimanches de suite |
| 13 bis | Import du PDF d'emploi du temps (filtre Médecine, section 10.6 bis) et de celui de la mineure (section 10.6 bis-2), ajout rétroactif des cours passés à partir de ces PDF (section 10.1 bis), « Changer ce cours » (section 10.6 bis-3), formulaire tutorat (section 10.6), budget du jour (section 2.4) et cartes préparées d'avance des matières stables (section 9.1) | Seuls les cours « Médecine : oui » sont importés, la mineure occupe mes vendredis, et « Changer ce cours » corrige l'agenda en quelques secondes ; le compteur affiche le seuil réservé, et les cartes d'une matière stable sont préparées avant le J0, puis actives sans nouvel appel quand j'ajoute le cours |
| 14 | Onglet Agenda : vue semaine de l'agenda principal, couleurs et légende, fiche de J (l'agenda adaptatif arrive à l'étape 14 bis) | La semaine affiche mes cours et mes J aux bonnes couleurs, et un clic sur un J ouvre sa fiche |
| 14 bis | Agenda adaptatif et bascule avec aperçu (sections 11.1 et 11.2) | Je bascule d'un agenda à l'autre sans J incohérent, et Google Agenda montre ensuite l'agenda suivi, sans doublon |
| 15 | Accueil complet : agenda du jour, Ma journée, pense-bête (sans saisie à 20 h 30 ; réouverture sur l'accueil après 10 min ; remis à plus tard : minuteur affiché pendant un J, « Fonctions par onglet »), rappel « cours du jour », cours de demain (section 7.3 bis), mode concentration, organisation de la page Réglages (section 13) et rubrique « Fonctions par onglet » (section 13.1) avec les interrupteurs des fonctions déjà codées | Le bouton « Commencer » lance la bonne tâche en mode concentration |
| 15 bis | Podcast du cours de demain (section 7.6) : texte, voix, mini fiche, prétest, lecteur, écoute écran verrouillé, partage vers l'iPhone, repli sur la voix de l'iPad | La veille au soir, j'écoute écran verrouillé le podcast de 3 minutes d'un cours du lendemain ; il ne dit rien qui ne soit dans la fiche ou les annales, et cite les notions ✪✪✪ |
| 16 | Actualisations automatiques (pas de modification, bleu, bleu barré), notifications. Les actualisations reçues avant cette étape sont toutes traitées à ce moment-là | Sur la fiche Membranes, les passages ajoutés et retirés sont détectés |
| 17 | Moyennes et statistiques, points chauds, angles morts (section 12.4), rattrapage prioritaire (section 10.5 quater), calendrier de régularité, moyenne et classement du tutorat, bilan du dimanche | Les moyennes correspondent à un calcul fait à la main |
| 18 | Mode hors ligne, pause pédagogique (section 10.5 quinquies) et période de révision finale (section 10.8) | En mode avion, je révise des flashcards et elles se synchronisent ensuite ; une pause pédagogique saisie propose son programme avec ses horaires ; la période de révision finale enchaîne le dernier tour des chapitres puis les examens blancs |
| 19 | Finitions : assistant de premier lancement, réglages complets, vérification de la rubrique « Fonctions par onglet » (section 13.1), animations, page Diagnostic, journal d'erreurs complet | En repartant d'un navigateur vide, l'assistant me mène jusqu'à un site prêt à l'emploi |
| 20 | Temps disponible du jour (section 10.5 ter), échauffement à l'ouverture (section 5.4) | Je déclare 3 h pour cet après-midi : le site garde l'essentiel, allège un J, décale les autres, et me montre l'aperçu avant de valider |
| 21 | Paquet « Images » (section 9.2 bis) : photos des fiches et images d'annales | Sur une fiche avec des photos de microscope, chaque photo devient une carte avec la description du cours ; le filigrane n'est jamais pris pour une photo |
| 22 | QCM générés par IA (section 8.10), pièges classiques (section 8.11) | Sur un chapitre sans annales, 10 QCM générés passent la double vérification ; les pièges d'un chapitre citent de vrais items d'annales |
| 23 | Calcul mental (section 8.12), concours blanc complet (section 8.13) | Une série de calcul mental se corrige juste ; un concours blanc planifié bloque l'agenda et donne la moyenne pondérée |
| 24 | Cartes audio du trajet et carnet audio (section 9.11), aussi déposés dans le dossier « Audio » pour le compagnon iPhone (section 2.7) | J'écoute 20 cartes écran verrouillé, sans toucher l'écran, et je passe à la carte suivante avec les écouteurs ; le lendemain, je les écoute aussi sur l'iPhone |
| 25 | Compagnon iPhone (section 2.7), avec l'écoute des podcasts de l'étape 15 bis (les cartes audio s'y ajouteront à l'étape 24) | Je révise 10 cartes sur l'iPhone en mode avion ; le soir, l'iPad les intègre sans doublon ni perte, avec les bonnes dates de retour |
| 26 | Mes moyens mnémotechniques (section 9.9), tableaux de confusions (section 9.10), carte mentale (section 7.8), fiche de dernière minute (section 10.8 bis), carnets à imprimer (section 12.1 ter), reformulation des flashcards (section 9.6) | Ma propre phrase mnémotechnique s'affiche au verso, avant la réponse, et se retrouve dans le filtre « Mnémotechniques » du Carnet ; la fiche de dernière minute tient sans réduire le texte |
| 27 | Recherche globale (section 4.4) | « membrane basale » trouve les pages de fiche, les cartes, les questions et les entrées de carnet, même hors ligne |
| 28 | Conversation vocale « Explique-le » (section 7.7), modèle de dictée | J'explique une notion à voix haute ; Gemini me relance, corrige à partir de la fiche, et le résumé écrit liste mes oublis avec les pages |
| 29 | Analyse des annales par matière (section 8.14) : ce qui tombe le plus, items récurrents, calculs incontournables | En biologie cellulaire, les notions sont classées par nombre d'années, et chaque chiffre se vérifie en ouvrant les questions citées ; en biostatistique, chaque type de calcul liste ses questions d'annales et sa méthode tirée des corrigés |

### Ordre de réalisation

Objectif : une **version minimale mais fiable pour la rentrée du lundi 4 janvier 2027** (mes cours, mes flashcards, le tableau de suivi, mes J dans Google Agenda, les sauvegardes), puis le reste dans l'ordre ci-dessous. Si le temps manque, c'est toujours ce qui est le plus bas dans la liste qui attend. Les étapes se font dans cet ordre (numéros = identifiants du tableau ci-dessus) :

Ordre changé le 24/12/2026 (décision de l'utilisateur). Étapes 1, 2, 3, 4, 5, 9, 10 et 12 : terminées.

| Moment | Étapes, dans l'ordre | Ce que j'ai à la fin |
|---|---|---|
| Avant la rentrée du 4 janvier | 13, audit, refonte du style, 13 bis, 14, puis installation de la version stable | Mes J placés dans le site et dans Google Agenda, l'emploi du temps importé, l'onglet Agenda |
| Janvier | 6, 7, 16, 10 bis, 15, 20, 14 bis | Annales et QCM sup, assistant, actualisations traitées, schémas d'anatomie, accueil complet, temps disponible du jour, agenda adaptatif |
| Février | 18 (prête mi-février), 11, 5 bis, 8, 17 | Pause pédagogique et révision finale, carnets, annotation des fiches, examens blancs, statistiques |
| Mars à mi-avril | 10 ter, 23, 26 (avant le 19 avril), 29 (début avril au plus tard) | Dessin à l'Apple Pencil, calcul mental et concours blanc complet, carnets à imprimer, analyse des annales |
| S'il reste du temps | 22, 15 bis, 21, 25, 24, « Importer ma fiche » en anatomie (reportée de l'étape 12, section 6.2) | QCM générés et pièges, podcast, photos en flashcards, compagnon iPhone, audio du trajet, fiche perso d'anatomie |
| Après le concours | 27, 28, 19, partage du site | Recherche, conversation vocale, finitions |

À partir du 19 avril : seulement des corrections de bugs. Ailleurs dans ce document, « priorité 3 » veut dire « s'il reste du temps ».

- **Jalons utilisables** : chaque étape validée part tout de suite sur la version stable, et je m'en sers dès le lendemain, sans attendre la fin d'une priorité. Trois moments comptent :
  - **jalon A, après l'étape 10 : je révise.** Le site est installé, mes données sont sauvegardées, je lis mes fiches, je génère les flashcards d'un chapitre avec le bouton « Créer les flashcards » et je les révise en répétition espacée. Utile dès les vacances, pour les cours du S2 déjà vus ;
  - **jalon B, après l'étape 13 : la rentrée.** Tableau de suivi et J placés dans Google Agenda : je vois mes J dans mon agenda et dans l'onglet Planning. Les alertes passent par la liste provisoire de l'indicateur de sauvegarde (section 12 bis) ;
  - **jalon C, après l'étape 20, fin janvier : le quotidien complet.** Emploi du temps importé, onglet Agenda, accueil complet, temps disponible du jour.
- **Échéances** : l'étape 18 prête mi-février, avant la pause pédagogique ; l'étape 29 début avril au plus tard ; l'étape 26 (carnets à imprimer) avant le 19 avril.
- **Pas de précipitation** : la date du 4 janvier est un objectif, pas une raison de bâcler. Une étape n'est livrée que finie et testée (section 0).
- **Une fonction codée plus tard s'applique aussi à ce qui existe déjà** : quand une étape arrive, elle traite les fichiers déjà importés et les données déjà enregistrées (par exemple, l'étape 6 importe les annales déjà présentes dans le Drive ; l'étape 10 bis repère les schémas des fiches d'anatomie déjà importées ; l'étape 16 traite les actualisations reçues depuis l'étape 4), en file d'attente et sans refaire ce qui est déjà fait.
- **Tant qu'une fonction n'existe pas**, ce qui en dépend reste discret : une tâche de J sans contenu n'apparaît pas (section 10.3), un bouton pas encore utilisable est masqué, un score sans note de QCM suit la règle 60 / 40 (section 10.4).

### Après les étapes : évolutions

Le site continuera d'évoluer pendant l'année : corrections, ajustements, nouvelles idées. Chaque demande suit la **même méthode** que les étapes : je décris la demande (ou je mets à jour ce cahier), Claude Code travaille sur la version de test, je vérifie, puis j'écris « validé » ou je fusionne moi-même (section 2.1). Les mêmes règles s'appliquent, en particulier la sécurité des données (section 2.3 bis) : copie de sécurité avant chaque nouvelle version, migrations testées, rien d'effacé.

**Période calme avant le concours** : du 19 avril au 5 mai 2027, la version stable ne reçoit plus aucune nouvelle fonction ni aucun changement du format de mes données, seulement les corrections de bugs qui me gênent, chacune vérifiée d'abord sur la version de test. Une nouveauté attend la fin du concours.

### Réglages de session (modèle et effort)

Je les choisis au démarrage de chaque session (dans la session, avant le premier message : `/model …` puis `/effort …`, ou les menus de l'interface).

| Réglage | Étapes |
|---|---|
| Opus, effort élevé | 3, 13, 16, 25 (écritures difficiles à défaire : sauvegarde de mes données, mon agenda Google, actualisation des fiches avec leurs cartes et ma progression, fusion des révisions de l'iPhone) |
| Opus, effort moyen | 4, 5 bis, 6, 8, 9, 10 bis, 10 ter, 13 bis, 21, 22, 28, 29 |
| Sonnet, effort moyen | toutes les autres |
| Haiku, effort élevé | aucune étape entière ; seulement les **petites retouches** (voir ci-dessous) |

**Petites retouches sur Haiku** : Haiku coûte environ 20 fois moins cher que Sonnet, mais il code nettement moins bien sur les tâches longues. Il ne fait donc jamais une étape entière. Il sert pour une retouche courte et sans risque, une fois l'étape validée : un texte, une couleur, une taille, un libellé, l'ordre d'une liste, une valeur par défaut. Jamais pour ce qui touche aux données enregistrées, à Google (Drive, Agenda, connexion), à Gemini, aux calculs (notes, J, répétition espacée) ou à la sauvegarde. Même méthode que pour une étape : version de test, tous les tests, relecteur (qui reste sur Sonnet), puis mon « validé ». Si la retouche se révèle plus grosse que prévu, ou touche à l'un de ces domaines, Haiku s'arrête sans rien modifier et me dit de relancer en Sonnet. Si une correction échoue une fois sur Haiku, la suivante se fait en Sonnet, dans une nouvelle session.

En dehors de ces retouches, Claude Code se sert seul de Haiku pour ses sous-tâches de lecture (le lecteur de l'annexe C). Jamais Fable ni le mode rapide.

### Lancer une étape (pour moi)

**Une seule fois, avant l'étape 1** (guidé pas à pas) : créer le dépôt GitHub public et y déposer ce cahier (`docs/cahier-des-charges.md`) et les 14 captures de la maquette (`docs/maquette/`) depuis l'interface web de GitHub, créer le dépôt privé de test avec mes PDF d'exemple, donner à l'application GitHub de Claude l'accès aux deux dépôts, préparer le projet Google Cloud (API Drive et Agenda, écran de consentement en mode « Test », identifiant OAuth) et la clé Gemini (avec ses limites quotidiennes recopiées depuis AI Studio, section 2.4). Ce qui est prêt d'avance évite qu'une session attende ou me redemande.

**Pour chaque étape** :
1. Ouvrir une **nouvelle session** Claude Code sur le dépôt, branche `main`, en ajoutant aussi le dépôt privé `revision-pass-tests` (section 2.2 bis) ; jamais la suite d'une étape précédente.
2. Choisir le modèle et l'effort du tableau ci-dessus.
3. Envoyer ce message, en remplaçant N par le numéro de l'étape :
   « Étape N. Lis CLAUDE.md, puis lance `node scripts/cahier.mjs etape N` et lis ce qu'il affiche : la ligne de l'étape, son critère de validation, puis les sections, chacune avec sa portée. Fais toute l'étape, complète dans cette portée (cas limites, états vides, messages d'erreur), sans rien ajouter d'autre. Termine par le compte rendu prévu dans CLAUDE.md. »
   (Pour l'étape 1, le script n'existe pas encore : « Étape 1. Dans `docs/cahier-des-charges.md`, lis seulement l'annexe A, avec la commande `awk '/^## Annexe A\./{f=1} /^## Annexe B\./{f=0} f' docs/cahier-des-charges.md` (jamais tout le fichier), et crée ce script, puis lance `node scripts/cahier.mjs etape 1` et lis ce qu'il affiche. » et la suite du message.)
4. Laisser travailler sans intervenir, et revenir à la fin.
5. **Vérifier sur l'iPad dans l'heure si possible** : la session garde alors sa mémoire rapide (le cache dure environ une heure), et une correction coûte beaucoup moins cher. Si tout va bien : dans l'heure, écrire « validé » ; plus tard, fusionner moi-même la demande de fusion (deux appuis, section 2.1), seulement si elle affiche la coche verte, sans rien écrire dans la session. Croix rouge : ne pas fusionner, et ouvrir une session de corrections (point 6).
6. S'il faut corriger et que plus d'une heure a passé : ouvrir une **nouvelle session** avec les mêmes réglages, en choisissant au lancement **la branche de l'étape N** (son nom est dans le compte rendu de l'étape) au lieu de `main`, avec aussi le dépôt privé, et ce message : « Corrections de l'étape N. Tu es sur la branche de l'étape : lis CLAUDE.md (état d'avancement). Sur l'iPad, j'ai vu : 1) … 2) … Corrige, vérifie, et envoie sur cette même branche pour que la demande de fusion se mette à jour (si c'est impossible, ouvre une nouvelle demande de fusion et dis-moi laquelle fermer), puis fais le compte rendu. »
7. Si une même correction échoue deux fois, ne pas insister dans la même conversation : nouvelle session sur la branche de l'étape (comme au point 6), avec un message plus précis (ce que je vois, ce que j'attendais).
   **Petite retouche** (texte, couleur, libellé… voir « Petites retouches sur Haiku ») : nouvelle session sur la branche `main`, réglée sur Haiku avec un effort élevé, et ce message : « Retouche. Lis CLAUDE.md. Sur l'iPad, je voudrais : 1) … 2) … Vérifie d'abord que c'est bien une petite retouche au sens de la section 14 (`node scripts/cahier.mjs cherche Haiku`). »
8. Pour suivre ma consommation : `/usage` dans la session.
9. **Si la version stable casse quelque chose** après une fusion : nouvelle session sur la branche `main`, réglée sur Opus avec un effort élevé, avec ce message : « Urgence : depuis la dernière mise à jour, … (ce que je vois). Répare la version stable en priorité, sans perdre ce que j'ai fait depuis. » Mes données ne risquent rien : une copie « Avant la version du … » est faite sur Drive à chaque mise à jour (section 2.3 bis). Ne pas la restaurer moi-même sans que Claude Code me le dise : je perdrais ce que j'ai fait depuis la mise à jour.

### Sections à lire par étape

À lire en plus de `CLAUDE.md`, selon la « Règle de lecture » (section 0) : `node scripts/cahier.mjs etape <n>` affiche les sections de la ligne de l'étape, plus la section 12 bis (parties « Fluidité » et « Fiabilité »), qui vaut pour toutes les étapes. Le lexique (section 1) sert dès qu'un mot n'est pas clair. La section 13.1 (fonctions facultatives) se lit à chaque étape qui code l'une des fonctions de son tableau, pour la placer tout de suite derrière son interrupteur. **La section 2.3 bis (sécurité des données) se lit à chaque étape qui ajoute, modifie ou supprime des données enregistrées** (en pratique, presque toutes). Les sections 15 (points à préciser) et 16 (hors périmètre) servent en cas de doute sur ce qui est attendu.

| # | Sections |
|---|---|
| 1 | 0, 1, 2.1, 2.2 bis, 12 bis (« Fiabilité »), 2.4 (parties « Coût », « iPad et Safari », « Code »), 4.1, 4.3, 13 (« Organisation de la page »), 16, Annexe A, Annexe B, Annexe C |
| 2 | 2.2, 2.4 (parties « Google » et « iPad et Safari »), 6.1, 6.1 bis, 13.2 (compte lié) |
| 3 | 2.3, 2.3 bis, 2.4 (parties « iPad et Safari », « Fiabilité »), 2.5 |
| 4 | 2.2, 2.4 (parties « Intelligence artificielle », « Google » et « iPad et Safari »), 2.2 bis (page Diagnostic), 3, 6.1, 6.2, 6.3, 6.3 bis, 6.4, 6.5 bis, 13.2 (clé et modèles Gemini), 15 |
| 5 | 2.4 (partie « iPad et Safari »), 3, 6.5 bis, 6.7, 7.1, 7.2, 7.3, 7.3 bis (icône Télécharger seulement), 7.4 |
| 5 bis | 2.3 (contenu de la sauvegarde ; Taille : fichier traits, rythme et ordre d'envoi), 2.4 (parties « iPad et Safari » et « Intelligence artificielle »), 6.4 (archive des cours), 6.5 bis (comparaison des pages), 7.3, 7.5, 8.9 ter (gestes stylet et doigts), 9.1 (marque Dit en cours), 10.3 (fiche de J), 12 bis (« Dessin à l'Apple Pencil »), 8.7 (marqueur), 12.1 bis (marqueur) |
| 6 | 2.4 (parties « Intelligence artificielle » et « iPad et Safari »), 3, 6.1, 6.1 bis, 6.2 (import des QCM sup, annales, EBC et Séances), 6.3, 6.3 bis, 8.2, 8.3, 8.3 bis, 8.4, 8.5, 8.9 (EBC et Séances ; la partie schéma des EBC attend l'étape 10 ter), 6.4 (fichiers qui disparaissent, archive des cours), 6.5 (annales et QCM supplémentaires), 15 |
| 7 | 4.2, 6.3 bis (bouton Ajouter une capture), 8.1, 8.2, 8.4, 8.5, 8.6, 8.8, 10.1 (couleur selon le dernier travail), 10.3 (fiche de J : tâches QCM des J) |
| 8 | 2.4 (partie « Intelligence artificielle »), 3 (durées), 8.4 (formulaire), 8.5, 8.9, 8.9 bis, 10.3 (examen blanc du J30), 6.6 (corrigé des Séances dont le passage a changé) |
| 9 | 2.4 (partie « Intelligence artificielle »), 6.2, 6.3 (étoiles), 6.5 bis, 9.1, 9.2, 13.2 (niveau de détail) |
| 10 | 4.2, 9.1 (niveaux de détail, cartes provisoires), 9.4, 9.5, 9.7, 10.5 bis (flashcards pendant les vacances) |
| 10 bis | 2.4 (parties « iPad et Safari » et « Intelligence artificielle »), 8.9 ter (gestes stylet et doigts), 9.3, 9.3 bis, 10.3 (tâche schémas des J), 12 bis (« Schémas et caches ») |
| 10 ter | 2.4 (parties « iPad et Safari » et « Intelligence artificielle »), 3 (note d'anatomie), 7.4, 8.9, 8.9 ter, 8.9 quater, 12.2, 12 bis (« Dessin à l'Apple Pencil »), 6.6 (exercices de schéma dont les pages ont changé), 2.3 (Taille : fichier traits des dessins, rythme et ordre d'envoi) |
| 11 | 2.4 (partie « Intelligence artificielle »), 8.7, 8.8, 9.7 (veille de colle), 9.8, 10.3 (carnet dans les J), 10.6 quater, 10.7, 12.1, 12.1 bis, 13.2 (identifiant du tutorat) |
| 12 | 10.3 bis, 2.3 (copie de la fiche perso, envoi par morceaux), 2.4 (partie « Intelligence artificielle »), 3, 6.1 ter, 6.2, 6.5 bis, 9.1, 10.1, 10.1 bis, 10.2, 10.3, 10.4, 10.5 bis (horloge des J en pause pendant les vacances) |
| 13 | 2.3 bis (partie 7, Google Agenda), 2.4 (parties « Google », « Langue et formats »), 6.1 ter (fiche principale et J), 9.7 (placement du J éclair), 10.5, 10.5 bis, 11.1, 11.3 |
| 13 bis | 2.4 (parties « Google », « Langue et formats », « Intelligence artificielle »), 6.2, 6.4 (tâches du soir), 9.1 (cartes préparées d'avance), 7.3 bis (rapprochement des fiches), 10.1 bis, 10.6, 10.6 bis, 10.6 bis-2, 10.6 bis-3, 13.2 (matières stables) |
| 14 | 6.1 ter (fiche principale et J), 10.3 (fiche de J), 11.1, 11.3 |
| 14 bis | 2.3 bis (partie 7, Google Agenda), 10.4, 11.1, 11.2 |
| 15 | 5, 6.1 ter (fiche principale sur l'accueil), 6.2, 6.4 (tâches du soir), 7.3 bis, 10.2, 10.6 ter, 10.6 quinquies, 13 (« Organisation de la page »), 13.1 |
| 15 bis | 2.2 (modèle voix), 2.3 (contenu de la sauvegarde), 2.4 (parties « Intelligence artificielle » et « iPad et Safari »), 6.2, 6.4 (tâches du soir), 7.3 bis, 7.6, 10.6 bis-3 |
| 16 | 2.4 (partie « Intelligence artificielle »), 6.2, 6.4, 6.5, 6.5 bis, 6.6 |
| 17 | 10.4, 10.5 quater, 10.7 (résultats de colle), 12.2, 12.3, 12.4, 13.1 |
| 18 | 2.6, 10.4 (garde-fous), 10.5 quinquies, 10.8, 10.8 bis (mise en avant pendant la période), 12.1 ter (rappel d'impression) |
| 19 | 2.2 bis (page Diagnostic), 2.3, 4.1, 4.2, 13 (avec 13.1 et 13.2), 13 bis |
| 20 | 5, 5.4, 10.4 (contenu allégé), 10.5, 10.5 ter, 10.1 bis (rattrapage), 11.2 |
| 21 | 2.4 (partie « Intelligence artificielle »), 6.3 bis (filigrane), 8.3 (images d'annales), 8.4 (découpage), 9.1, 9.2 bis, 9.3 |
| 22 | 2.4 (partie « Intelligence artificielle »), 8.3 bis, 8.5, 8.9 bis (double correction), 8.10, 8.11, 10.3, 12.2, 6.6 (QCM générés dont le passage a changé) |
| 23 | 3 (durées et coefficients), 8.9, 8.12, 8.13, 10.3 (calcul mental au début des J Méthode), 10.5, 11.3 |
| 24 | 2.4 (partie « Intelligence artificielle »), 2.7 (dossier Audio du compagnon iPhone), 6.4 (tâches du soir), 7.6, 9.4, 9.11 |
| 25 | 2.3, 2.3 bis, 2.4 (parties « Google » et « iPad et Safari »), 2.7 (l'audio du trajet arrive à l'étape 24, qui l'ajoutera au dossier Audio), 7.6 (écoute et format des podcasts), 9.4, 9.5, 16 |
| 26 | 2.4 (partie « Intelligence artificielle »), 7.8, 9.6, 9.9, 9.10, 10.8 (pour savoir quand ces éléments servent ; leur mise en avant pendant la période arrive à l'étape 18), 10.8 bis, 10.3 (tâches de vue d'ensemble des J), 12.1, 12.1 bis, 12.1 ter |
| 27 | 2.4 (partie « Intelligence artificielle »), 4.4, 6.3 bis |
| 28 | 2.2 (modèles conversation et dictée), 2.4 (parties « Intelligence artificielle » et « iPad et Safari »), 7.7, 8.7, 10.3 (tâche facultative Explique-le des J), 7.5 (dictée des marques) |
| 29 | 2.4 (partie « Intelligence artificielle »), 6.1 bis, 8.3, 8.3 bis, 8.4, 8.14, 9.1, 12.2 (points chauds) |

---

## 15. Points à préciser

Aucun de ces points ne bloque le démarrage. Les vérifier ou me poser la question **au moment de l'étape concernée**, sans rien inventer d'ici là.

- Format des **fonds de schéma** d'anatomie (nom des fichiers, emplacement, un ou plusieurs dessins par PDF) : à vérifier sur le Drive au premier import.
- Durée de la partie schéma en anatomie (estimée à 30 min).
- Écoute du podcast écran verrouillé dans l'app installée : à tester sur iPad à l'étape 15 bis (repli prévu : partage du fichier audio, section 7.6).
- Modèles de synthèse vocale : quotas relevés (10 appels par jour chacun, section 2.4) ; reste à vérifier à l'étape 15 bis que le même nom de voix française existe sur tous les modèles de la liste, et la qualité de la voix.
- Quotas gratuits de l'API Gemini : relevés le 18 décembre 2026 sur ma page « Rate limit » (section 2.4), un compteur par modèle. À confirmer à l'étape 4 en regardant les compteurs bouger : que les quotas sont bien indépendants d'un modèle à l'autre (base du classement de qualité). Les chiffres sont à recopier de nouveau si Google les change.
- Nombre réel d'appels par cours (génération, relecture, génération ciblée) : à relever à l'étape 9, pour ajuster le budget du jour (section 2.4) si ce n'est pas environ 3.
- Détail d'une erreur 429 de Gemini (limite par minute ou par jour, section 2.4, « débit ») : à vérifier à l'étape 4 dans la documentation, puis sur une vraie erreur. Le 22/12/2026 : format confirmé dans la définition publique de Google (`google.rpc.QuotaFailure`, `google.rpc.RetryInfo`) et par des erreurs réelles publiées sur son forum ; certaines n'ont aucun détail. La documentation (aistudio.google.com/docs) confirme la remise à zéro à minuit heure du Pacifique et des limites par projet, mais ne décrit pas ce détail, et ne dit pas si un appel en échec compte. Relevé d'AI Studio du 22/12/2026 : les surcharges (503) semblent comptées (4 échecs et 1 réussite affichés 5). Reste à voir une vraie erreur de ce projet : le journal l'enregistre.
- « Approfondir dans Gemini ou Claude » (section 2.4) : menu de partage avec image et texte, et lien qui ouvre l'application plutôt que le site : à tester sur l'iPad à l'étape 11.
- Domaine de téléchargement du navigateur WebKit de Playwright à autoriser dans l'environnement cloud : à voir à l'étape 1 (section 0).
- API Live de Gemini (conversation vocale) : aucune limite de requêtes relevée (section 2.4) ; à vérifier à l'étape 28 : l'identifiant des modèles Live, la durée maximale d'une session, le micro dans l'app installée (repli tour par tour prévu, section 7.7).
- Gemini Helium : identifiant exact, quota gratuit séparé de celui d'Hydrogen (compteurs de la page « Rate limit » aux premiers appels), images et réponses structurées : à vérifier à l'étape 4.
- Gemini Decision (API Decisions) : format exact des requêtes, conditions de données du niveau gratuit en France, et test d'acceptation : à l'étape 8 (section 8.9 bis). Modèle « dictée » : à tester à l'étape 28 (enregistrement de la voix dans l'app installée, section 7.7).
- Compagnon iPhone : connexion Google et stockage dans l'app installée sur l'iPhone, à vérifier à l'étape 25.
- Dates de la pause pédagogique (une ou deux semaines, probablement mi-avril, peut-être début mars) : à saisir dans les réglages dès que je les connais.
- Dates exactes de la période de révision finale (préremplies du 19 avril au 2 mai 2027) : à confirmer.
- Copie de fichier par Google pour l'archive des cours (section 6.4) avec les seules autorisations prévues : à vérifier à l'étape 4 (bouton « Tester la copie d'archive » de la page Diagnostic).
- Emplacement du dépôt privé quand il est ajouté à la session (cloné à côté du dépôt public) : à vérifier à l'étape 1 (section 2.2 bis).
- Envoi sur la branche d'une étape pendant une session de corrections, pour mettre à jour la même demande de fusion : à vérifier à la première session de corrections (section 14, « Lancer une étape »).

---

## 16. Hors périmètre

- Affichage en portrait sur l'iPad (seul le compagnon iPhone est en portrait, section 2.7), raccourcis clavier.
- Vue mois dans l'agenda.
- Mineure d'ouverture (BCC-4), UE 2.7 préparation à l'oral, UE médicaments. Seule exception : les horaires de la mineure sont importés dans l'agenda (section 10.6 bis-2).
- Modification ou renommage des fichiers du Drive.
- Retranscription des formules dans les QCM de biostatistique et de biophysique.
- Utilisation par d'autres personnes.

---

## Annexe A. Script de lecture du cahier (`scripts/cahier.mjs`)

À créer **en premier** à l'étape 1, tel quel. Il lit ce cahier à la place de Claude Code et n'affiche que ce qui est demandé (règle de lecture, section 0). Un test automatique vérifie que, pour chaque étape du tableau « Sections à lire par étape », la sortie ne contient aucun message « introuvable » (motif `\[(section|étape) [0-9A-Z][^\]]* introuvable\]`) : si je modifie le cahier, une référence cassée se voit tout de suite.

```js
// Lecture ciblée du cahier des charges (jamais en entier).
//   node scripts/cahier.mjs etape <n>              sections à lire pour l'étape n (tableau de la section 14)
//   node scripts/cahier.mjs section <id[:partie]>  une ou plusieurs sections, ex. "8.9 bis" "2.4:iPad"
//   node scripts/cahier.mjs cherche <mot>          lignes qui contiennent le mot, avec leur section
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fichier = fileURLToPath(new URL('../docs/cahier-des-charges.md', import.meta.url));
const lignes = readFileSync(fichier, 'utf8').split('\n');
const ID = String.raw`\d+(?:\.\d+)?(?: (?:bis|ter|quater|quinquies)(?:-\d)?)?`;
const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const titres = [];
let dansCode = false; // les « # » des blocs de code ne sont pas des titres
lignes.forEach((l, i) => {
  if (l.startsWith('```')) dansCode = !dansCode;
  const m = !dansCode && l.match(new RegExp(`^(#{1,4}) (?:(${ID}|Annexe [A-Z])[ .])?(.*)`));
  if (m) titres.push({ i, niveau: m[1].length, id: m[2] ?? null, nom: sansAccents(m[3]) });
});

function bornes(k) {
  const fin = titres.slice(k + 1).find((t) => t.niveau <= titres[k].niveau);
  return [titres[k].i, fin ? fin.i : lignes.length];
}

// Une section entière, ou seulement ses sous-titres ou ses parties en gras (« **Libellé** ») nommés.
function section(id, noms = []) {
  const k = titres.findIndex((t) => t.id === id);
  if (k < 0) return `[section ${id} introuvable]`;
  const [debut, fin] = bornes(k);
  const voulus = noms.map(sansAccents);
  if (!voulus.length) return lignes.slice(debut, fin).join('\n');
  const morceaux = [];
  titres.forEach((t, j) => {
    if (t.i > debut && t.i < fin && voulus.some((v) => t.nom.startsWith(v))) {
      morceaux.push(lignes.slice(...bornes(j)).join('\n'));
    }
  });
  let dedans = false;
  const parties = [];
  for (const l of lignes.slice(debut + 1, fin)) {
    if (/^\*\*[^*]+\*\*/.test(l)) dedans = voulus.some((v) => sansAccents(l).startsWith('**' + v));
    else if (/^#/.test(l)) dedans = false;
    if (dedans) parties.push(l);
  }
  if (parties.length) morceaux.push(parties.join('\n'));
  if (!morceaux.length) return lignes.slice(debut, fin).join('\n'); // rien de nommé trouvé : tout
  return [lignes[debut], ...morceaux].join('\n');
}

function etape(n) {
  // La ligne de l'étape (contenu et critère de validation), puis ses sections, chacune avec sa portée.
  const lecture = lignes.findIndex((l) => l.startsWith('| # | Sections |'));
  const contenu = lignes.findIndex((l) => l.startsWith('| # | Étape |'));
  const ligne = lecture < 0 ? null : lignes.slice(lecture).find((l) => l.startsWith(`| ${n} |`));
  const quoi = contenu < 0 ? null : lignes.slice(contenu).find((l) => l.startsWith(`| ${n} |`));
  if (!ligne || !quoi) return `[étape ${n} introuvable]`;
  const [, , description, critere] = quoi.split('|').map((c) => c.trim());
  const cellule = ligne.split('|')[2].trim();
  const textes = [`ÉTAPE ${n} : ${description}\nCRITÈRE DE VALIDATION : ${critere}\nSECTIONS À LIRE : ${cellule}`];
  for (const [, id, note = ''] of cellule.matchAll(new RegExp(`(${ID}|Annexe [A-Z])(?:\\s*\\(([^)]*)\\))?`, 'g'))) {
    const texte = section(id, [...note.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]));
    textes.push(note ? `>>> Portée de la section ${id} pour cette étape : ${note}\n${texte}` : texte);
  }
  textes.push(section('12 bis', ['Fluidité', 'Fiabilité']));
  textes.push('Rappels : section 2.3 bis si l\'étape touche aux données enregistrées ; section 13.1 si elle code une fonction facultative.');
  return [...new Set(textes)].join('\n\n');
}

function cherche(mot) {
  const trouves = [];
  lignes.forEach((l, i) => {
    if (!sansAccents(l).includes(sansAccents(mot))) return;
    const t = [...titres].reverse().find((x) => x.i <= i && x.id);
    trouves.push(`[${t ? t.id : '-'}] ${l.slice(0, 160)}`);
  });
  return trouves.slice(0, 40).join('\n') || 'rien trouvé';
}

const [commande, ...args] = process.argv.slice(2);
if (commande === 'etape') console.log(etape(args.join(' ')));
else if (commande === 'section') console.log(args.map((a) => { const [id, p] = a.split(':'); return section(id, p ? p.split(',') : []); }).join('\n\n'));
else if (commande === 'cherche') console.log(cherche(args.join(' ')));
else console.log('usage : etape <n> | section <id[:partie]> ... | cherche <mot>');
```

## Annexe B. `CLAUDE.md` de départ

À créer à l'étape 1 à partir de ce modèle, puis à tenir à jour. Une page au plus : ce fichier est relu à chaque session. Les commandes apparaissent au fil des étapes (par exemple `npm run pdf` à l'étape 4) : n'y garder que celles qui existent déjà.

```markdown
# Site de révision PASS : consignes permanentes

Référence : `docs/cahier-des-charges.md`. Ne jamais le lire en entier.
- Une étape (sa ligne, son critère de validation, ses sections avec leur portée) : `node scripts/cahier.mjs etape <n>`
- Une section ou une partie : `node scripts/cahier.mjs section "8.9 bis"`, ou `"2.4:iPad"`
- Chercher un mot : `node scripts/cahier.mjs cherche <mot>`

## Commandes (sorties courtes par défaut)
- Types : `npm run types`
- Un fichier de test : `npx vitest run <fichier> --reporter=dot`
- Tous les tests, en fin d'étape puis après chaque correction : `npm test`
- Navigateur WebKit au format iPad : `npm run e2e -- <fichier>`
- Construction : `npm run build`
- Tests sur mes PDF privés (dans la session seulement, jamais dans GitHub Actions) : `npm run test:prives`
- Page d'un PDF (texte ou image) : `npm run pdf -- <fichier> <page>`

## Règles permanentes (détail : section 0 du cahier)
- Priorités : 1) fiabilité (mes données ne se perdent jamais, ce qui marche ne casse pas), 2) site utilisable vite, 3) économie de quota. Une économie ne passe jamais avant la fiabilité.
- Je suis débutant : je ne code pas et ne débogue pas. Me guider pas à pas, une action par ligne, avec le texte exact des boutons.
- Début d'étape : vérifier que l'étape précédente (ordre de réalisation, section 14) est fusionnée dans `main` ; sinon, s'arrêter et me le dire.
- Autonomie : finir l'étape seul, tout vérifier soi-même, regrouper les questions et les alertes de complexité ou de quota dans le compte rendu (jamais de simplification en silence), ne jamais coder à l'aveugle.
- Même erreur deux fois : changer d'approche ou noter le blocage, jamais de troisième essai identique.
- Confidentialité : aucun contenu de cours ni PDF dans ce dépôt public ; la clé Gemini n'est jamais dans le code ; aucun autre site GitHub Pages sur ce compte (même origine) (2.2 bis).
- Sécurité : tout texte venu d'un PDF, de Gemini ou du Drive s'affiche comme du texte, jamais comme du HTML ; pdf.js réglé avec `isEvalSupported: false` (2.4, partie « Code »).
- Coût : tout gratuit, aucune dépense sans mon accord (2.4). Jamais Fable ni `/fast`.
- Gemini : quota gratuit serré (environ 20 requêtes par jour pour le modèle principal) ; un quota par modèle, le meilleur modèle d'abord puis par ordre décroissant (2.2), répartition entre modèles, budget du jour, priorités et regroupement des appels : 2.4.
- Session sur Haiku : petites retouches seulement (section 14). Si la demande touche aux données, à Google, à Gemini ou aux calculs, s'arrêter et me dire de relancer en Sonnet.
- Données : sécurité absolue (2.3 bis), copie de sécurité avant toute migration, rien n'est effacé.
- Version de test isolée sous `/preview/` ; publication sur `main` seulement après mon « validé ». La racine se construit toujours depuis `main` ; toute modification de `.github/workflows/` est signalée en tête du compte rendu (2.1 ; données et agenda de la version de test : 2.3 bis, point 9).
- Fonctions facultatives derrière leur interrupteur, dans le groupe de leur onglet (13.1).
- Économie : petits morceaux, lectures ciblées, scripts plutôt que lectures, sorties courtes, pas de sur-ingénierie.
- Bug trouvé : d'abord un test qui le reproduit, puis la correction, et le lister. Ne jamais supprimer, désactiver ou assouplir un test pour qu'il passe. Contradiction du cahier : la signaler avec une proposition.
- Fin d'étape : tous les tests, relecteur (annexe C du cahier), corrections, puis tous les tests à nouveau.
- Version stable cassée : la réparer en priorité. Retour arrière par une demande de fusion qui annule, jamais en réécrivant l'historique, et jamais si le format des données a changé (corriger en avant).
- Du 19 avril au 5 mai 2027 : sur `main`, seulement des corrections de bugs, aucune nouvelle fonction ni changement de format.

## Compte rendu de fin d'étape
Nom de la branche et lien de la demande de fusion ; fait, partiel ou pas fait ; commandes de vérification lancées et leur résultat (une ligne chacune) ; vérifications à faire sur l'iPad (seulement ce que les tests n'ont pas pu prouver) ; questions ; ce que je dois faire.

## État d'avancement
- Étapes validées : …
- Étape en cours et point de reprise : …
- Pour une session de corrections : fichiers clés de la dernière étape …
- Pièges déjà rencontrés : …
```

## Annexe C. Garde-fous automatiques

À installer à l'étape 1. Ils s'appliquent tout seuls, même si une consigne est oubliée.

**`.claude/settings.json`** : lecture interdite de `node_modules/`, `dist/` et de tout PDF (un PDF se lit par un script, une page à la fois) ; installation muette des dépendances au démarrage de la session (délai porté à 5 minutes : une installation à froid peut dépasser la minute prévue par défaut) ; contrôle avant chaque commit.

```json
{
  "permissions": {
    "deny": ["Read(/node_modules/**)", "Read(/dist/**)", "Read(**/*.pdf)"]
  },
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume",
        "hooks": [{ "type": "command", "command": "bash \"$CLAUDE_PROJECT_DIR\"/scripts/installer.sh", "timeout": 300 }]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "if": "Bash(git commit *)", "command": "bash \"$CLAUDE_PROJECT_DIR\"/scripts/garde-commit.sh" }]
      }
    ]
  }
}
```

**`scripts/garde-commit.sh`** : bloque un commit qui contiendrait un PDF, un fichier de test privé ou une clé Google.

```bash
#!/bin/bash
# Avant chaque « git commit » : bloque un PDF, un fichier de test privé ou une clé Google.
# Regarde les fichiers indexés, modifiés et nouveaux (un « git add -A && git commit » n'a encore rien indexé).
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
nouveaux=$(git ls-files --others --exclude-standard 2>/dev/null)
noms=$( { git diff --cached --name-only; git diff --name-only; echo "$nouveaux"; } 2>/dev/null | sort -u )
if grep -qiE '(\.pdf$|^\.tmp-tests/)' <<<"$noms"; then
  echo "Commit bloqué : un PDF ou un fichier de test privé serait envoyé dans le dépôt public (section 2.2 bis). Retire-le du commit." >&2
  exit 2
fi
# Seules les lignes ajoutées comptent (retirer une clé déjà présente doit rester possible).
if { { git diff --cached -U0; git diff -U0; } | grep -aE '^\+'; [ -n "$nouveaux" ] && git ls-files --others --exclude-standard -z | xargs -0 -r cat; } 2>/dev/null \
   | grep -qaE '(AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-][0-9A-Za-z_.-]{29,}|GOCSPX-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)'; then
  echo "Commit bloqué : une clé ou un secret (clé Google AIza… ou AQ.…, secret OAuth, jeton GitHub, clé privée) apparaît dans les lignes ajoutées. Elle ne doit jamais être dans le code (section 2.2). Pour un test, construire la fausse clé à l'exécution, par exemple 'AIza' + 'x'.repeat(35) ou 'AQ.' + 'x'.repeat(40)." >&2
  exit 2
fi
exit 0
```

**`scripts/installer.sh`** : installe les dépendances seulement quand elles ont changé, sans rien afficher quand tout va bien (sa sortie entrerait dans le contexte de Claude Code).

```bash
#!/bin/bash
# Au démarrage d'une session cloud : installe les dépendances seulement si elles ont changé.
# Muet quand tout va bien (sa sortie serait ajoutée au contexte de Claude).
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f package.json ] || exit 0
empreinte=node_modules/.empreinte-installation
# Empreinte : ce script, package.json, package-lock.json s'il existe, et la version de Node.
calculer() { { cat scripts/installer.sh package.json package-lock.json 2>/dev/null; node -v 2>/dev/null; } | sha256sum; }
if [ "$(cat "$empreinte" 2>/dev/null)" != "$(calculer)" ]; then
  rm -f "$empreinte"
  # Versions figées : avec package-lock.json, seulement « npm ci », jamais de « npm install » de repli.
  if [ -f package-lock.json ]; then commande="npm ci"; else commande="npm install"; fi
  if $commande --no-audit --no-fund --loglevel=error >/tmp/installation.log 2>&1; then
    mkdir -p node_modules && calculer > "$empreinte"
  else
    echo "Installation des dépendances en échec : lire les 20 dernières lignes de /tmp/installation.log (si package-lock.json ne correspond plus à package.json, le mettre à jour avec npm install, puis le committer)."
  fi
fi
exit 0
```

**`.claude/agents/relecteur.md`** : relecteur indépendant, lancé à la fin de chaque étape (section 0, « relecture indépendante »).

```markdown
---
name: relecteur
description: Relit le code d'une étape terminée en le comparant aux sections du cahier de cette étape. À lancer à la fin de chaque étape, avant le compte rendu.
tools: Read, Grep, Glob, Bash
model: sonnet
---
Tu relis du code que tu n'as pas écrit. Lance `node scripts/cahier.mjs etape <n>` (n : le numéro d'étape qu'on te donne) pour lire la ligne et les sections de l'étape, puis `git diff --stat origin/main...HEAD` et seulement les fichiers utiles. Vérifie que chaque exigence est codée et que chaque cas limite décrit a un test. Regarde aussi les tests modifiés (`git diff origin/main...HEAD -- '*.test.*' '*.spec.*'`) : signale tout test supprimé, désactivé (`.skip`, `.only`, `.todo`) ou assoupli, et toute correction de bug (d'après les messages de commit) sans test qui la reproduit. Signale aussi toute modification de `.github/workflows/` (la version stable en dépend). Ne rapporte que les écarts qui changent le comportement ou mettent des données en danger, en 15 lignes au plus, chacun avec le fichier et la section du cahier. Ignore le style. Ne modifie rien.
```

**`.claude/agents/lecteur.md`** : lecteur sur Haiku pour les lectures volumineuses (section 0, « sous-agents »).

```markdown
---
name: lecteur
description: Lit et résume pour la session principale. Documentation en ligne, pages d'un PDF de test, recherche dans beaucoup de fichiers, sortie longue des tests. À utiliser pour toute lecture volumineuse. Ne modifie rien.
tools: Read, Grep, Glob, Bash, WebFetch
model: haiku
---
Tu lis pour quelqu'un d'autre et tu rapportes seulement l'essentiel, en 15 lignes au plus : les faits demandés, chacun avec le fichier et la ligne, ou l'adresse, d'où il vient. Recopie mot pour mot les noms exacts (paramètres, champs, modèles, messages d'erreur) au lieu de les reformuler. Pour un PDF, passe par `npm run pdf`, une page à la fois. Ne modifie aucun fichier. Si tu ne trouves pas, dis-le au lieu de deviner.
```

**Règles ciblées `.claude/rules/`** : dès qu'un module sensible existe, une règle de 2 à 4 lignes, chargée seulement quand Claude Code travaille dans ce module (en-tête `paths:` avec les vrais dossiers), qui rappelle quoi relire et quels tests relancer : sauvegarde et synchronisation (2.3, 2.3 bis, 2.7), Gemini (2.2, 2.4), Google Agenda (2.3 bis point 7, 11.1), Drive suivi et archive des cours (6.4), lecteurs de PDF (6.3 bis). Exemple :

```markdown
---
paths:
  - "src/services/sauvegarde/**"
---
- Avant toute modification ici : `node scripts/cahier.mjs section "2.3" "2.3 bis"`, puis relancer les tests obligatoires de la section 2.3 bis.
- Jamais de suppression sans copie de sécurité ; jamais d'écriture dans les fichiers de la version stable depuis `/preview/`.
```
