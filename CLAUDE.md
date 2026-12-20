# Site de révision PASS : consignes permanentes

Référence : `docs/cahier-des-charges.md`. Ne jamais le lire en entier.
- Une étape (sa ligne, son critère de validation, ses sections avec leur portée) : `node scripts/cahier.mjs etape <n>`
- Une section ou une partie : `node scripts/cahier.mjs section "8.9 bis"`, ou `"2.4:iPad"`
- Chercher un mot : `node scripts/cahier.mjs cherche <mot>`

## Commandes (sorties courtes par défaut ; `test:prives` et `pdf` arrivent avec les étapes qui les créent)
- Types : `npm run types`
- Un fichier de test : `npx vitest run <fichier> --reporter=dot`
- Tous les tests, en fin d'étape puis après chaque correction : `npm test`
- Navigateur WebKit au format iPad : `npm run e2e -- <fichier>` (repli Chromium : `E2E_BROWSER=chromium`)
- Construction : `npm run build`

## Règles permanentes (détail : section 0 du cahier)
- Priorités : 1) fiabilité (mes données ne se perdent jamais, ce qui marche ne casse pas), 2) site utilisable vite, 3) économie de quota. Une économie ne passe jamais avant la fiabilité.
- Je suis débutant : je ne code pas et ne débogue pas. Me guider pas à pas, une action par ligne, avec le texte exact des boutons.
- Début d'étape : vérifier que l'étape précédente (ordre de réalisation, section 14) est fusionnée dans `main` ; sinon, s'arrêter et me le dire.
- Autonomie : finir l'étape seul, tout vérifier soi-même, regrouper les questions et les alertes de complexité ou de quota dans le compte rendu (jamais de simplification en silence), ne jamais coder à l'aveugle.
- Même erreur deux fois : changer d'approche ou noter le blocage, jamais de troisième essai identique.
- Confidentialité : aucun contenu de cours ni PDF dans ce dépôt public ; la clé Gemini n'est jamais dans le code ; aucun autre site GitHub Pages sur ce compte (même origine) (2.2 bis).
- Sécurité : tout texte venu d'un PDF, de Gemini ou du Drive s'affiche comme du texte, jamais comme du HTML ; pdf.js réglé avec `isEvalSupported: false` (2.4, partie « Code »).
- Décision de l'utilisateur (étape 3, 19/12/2026), exception à « le jeton Google reste en mémoire » (2.4) : le jeton d'accès Google (environ 1 h) est aussi gardé sur l'iPad, seulement pendant sa durée de vie, pour qu'une réouverture de l'app dans l'heure ne rouvre pas la fenêtre accounts.google.com. Conditions : même compte lié et même identifiant client, au moins 1 minute de validité restante, jamais dans une sauvegarde (clé `pass.google.jeton`, classée « jamais »), effacé dès qu'il expire, qu'une session est refusée (401), qu'un autre compte se connecte ou que l'identifiant client change. Un seul fichier l'écrit : `src/services/stockageJeton.ts`, et le test `tests/classement.test.ts` n'autorise que lui ; la clé Gemini n'est jamais écrite dans ce stockage (localStorage). Ne pas étendre à autre chose sans l'accord de l'utilisateur.
- Décision de l'utilisateur (étape 4, 20/12/2026) : la clé Gemini et la clé de secours sont gardées dans une boîte à part de la base de l'iPad (magasin IndexedDB `secrets`, classé « jamais »), jamais sauvegardées ni exportées, jamais dans localStorage. Deux formats acceptés : « AIza… » et « AQ.… » (clé d'authentification d'AI Studio), toujours envoyées dans l'en-tête `x-goog-api-key`.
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
- Étapes validées : 1, 2 (validée le 19/12/2026, fusionnée), 3 (validée le 19/12/2026 ; fusion dans `main` demandée avec ce « validé »).
- Étape 4 : terminée le 20/12/2026 (retouches du 20/12 : clés « AQ. », bouton hors de l'écran, message du bandeau de mise à jour ; puis, après le test sur l'iPad : chemin complet des dossiers suivis nommés « S2 », CAPEC sans cours, seules les « FC actu » hors anatomie, la première page fait foi (doute seulement pour un vrai conflit : partie, matière, année, ou numéro ET titre), étapes d'une même partie, doublons, pdf.js chargé à la demande, relecture unique quand `REGLES` augmente dans `src/services/rangement.ts` ; le 21/12 : plages des parties calculées par le contenu des pages, `sig` dans `src/domain/pages.ts`, car les fichiers sont cumulatifs dans une partie, séparés d'une partie à l'autre, ou un seul fichier dont la première page annonce les plages ; vrais chapitres : `tests-prives/chapitres.test.ts` et `revision-pass-tests/chapitres.json` ; décision de l'utilisateur du 21/12 : le numéro et le titre « FC actu » du nom ne sont que des indices, jamais une raison de douter ; pas d'alerte « peu de pages avec du texte » pour une fiche en un seul fichier ; deux fichiers aux mêmes pages sans page nouvelle (« 2sur2 » = « 1sur2 » actualisé) : le numéro le plus haut est gardé, l'autre « remplacé », ni « À vérifier » ni « incomplète » ; passages bleus : étape 16), en attente du « validé » de l'utilisateur (vrais fichiers : `npm run test:prives`, résultats attendus dans `revision-pass-tests/attendus.json` ; fichiers Tête et cou et deux parties successives : facultatifs, plus tard).
- Retouches demandées par l'utilisateur après la validation de l'étape 3, à faire plus tard (session de corrections ou début de l'étape 4) :
  1. et 2. Faits le 19/12/2026 (bouton « Effacer » rouge foncé un peu transparent, `.bouton.effacer-danger` ; vert de « Confirmer l'import » plus foncé, #43a06e) ; en attente du « validé » de l'utilisateur.
  3. Fait à l'étape 4 : une absence de session n'est plus journalisée comme une erreur ; une tâche de la file Google en échec ne fait plus perdre les suivantes (le rejet de promesse non rattrapé venait de là).
  4. « Sauvegarder maintenant » ne paraît pas grisé : sans doute parce que l'envoi est très court (le bouton n'est grisé que pendant l'envoi). À regarder, sans urgence.
- À reprendre plus tard : le refus « Mauvais compte Google » n'a pas pu être vu sur l'iPad (Google bloque l'autre compte avant le site) ; il n'est prouvé que par les tests automatiques.
- Pour une session de corrections (étape 2) : `src/domain/google.ts`, `src/services/{google,drive,fichiers,stockageGoogle}.ts`, `src/ui/google.ts`, `e2e/google.spec.ts`, `tests/{google,drive,googleService}.test.ts`. Pour l'étape 1 : `vite.config.ts` (manifeste, service worker, version.json), `src/sw.template.js`, `.github/workflows/publier.yml` et `scripts/ci/`, `src/services/{journal,miseAJour,version}.ts`, `src/domain/{masquage,routes,reglages}.ts`, `src/ui/`, `e2e/app.spec.ts`, `tests/`.
- Pièges déjà rencontrés : Vite 8 verrouille `vite preview` (option `--bypass-lock` pour deux serveurs) ; `@playwright/test` est figé à 1.63.0 pour correspondre au Chromium préinstallé de la session cloud ; WebKit dans une session cloud : autoriser `cdn.playwright.dev` et `playwright.download.prss.microsoft.com` (environnement « Révision PASS (WebKit pour les tests) »), puis `npx playwright install webkit` et `npx playwright install-deps webkit` ; sous WebKit, Playwright ne simule pas le hors ligne ni l'interception réseau d'une page contrôlée par un service worker ; une fausse clé dans un test se construit à l'exécution (`'AIza' + 'x'.repeat(35)` ou `'AQ.' + 'x'.repeat(40)`), sinon le garde-fou de commit bloque. Service worker : toujours mettre en cache avec `cache: 'reload'` (GitHub Pages envoie `max-age=600` ; une ancienne page d'accueil gardée par le navigateur a donné un écran noir dans l'app d'écran d'accueil le 21/12/2026) ; test : `tests/serviceWorker.test.ts`.

