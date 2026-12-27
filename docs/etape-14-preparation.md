# Étape 14 : préparation de l'onglet Agenda

Préparation écrite le 27/12/2026, à partir de la branche `claude/elegant-goldberg-p131ol` (étape 13 bis, pas encore fusionnée).
Rien n'est codé. Aucun fichier du site n'est modifié. Toutes les données citées en exemple sont inventées.
Mis à jour le 27/12/2026 avec tes cinq décisions (partie 1.7).

Sommaire : 1. Ce que demande le cahier · 2. Ce qui existe déjà · 3. Les calculs · 4. Cas limites et risques · 5. Questions · 6. Découpage · 7. Tests.

---

## 1. Ce que le cahier demande

### 1.1 La ligne de l'étape (section 14)
- « Onglet Agenda : vue semaine de l'agenda principal, couleurs et légende, fiche de J. » L'agenda adaptatif arrive à l'étape 14 bis.
- Validation : « La semaine affiche mes cours et mes J aux bonnes couleurs, et un clic sur un J ouvre sa fiche. »
- Sections à lire : 6.1 ter, 10.3, 11.1, 11.3.

### 1.2 La vue semaine
| Demande | Section |
|---|---|
| Vue semaine seulement (pas de vue mois), flèches ‹ ›, bouton « Cette semaine » | 11.3 |
| Une couleur par matière, la même partout dans le site (tableau des 8 couleurs) | 11.3, `docs/style.md` |
| J : bloc rempli de la couleur de la matière | 11.3 |
| Cours, TD, séances du tutorat, colles : même couleur, contour seulement | 11.3 |
| J fait : gris (jamais une matière) | 11.3 |
| J en retard ou reporté : contour épais, couleur d'accent | 11.3 |
| Pauses : pointillés discrets | 11.3 |
| Légende sous l'en-tête | 11.3 |
| Couleurs modifiables par matière dans les réglages | 11.3, 13.2 |
| Bouton « Masquer les J / Afficher les J » (reporté de l'étape 13) | 11.1, 10.5 |
| Bouton « Importer un emploi du temps » aussi dans l'onglet Agenda | 10.6 bis |
| « Changer ce cours » sur chaque cours importé, aussi dans l'onglet Agenda | 10.6 bis-3 |

### 1.3 La fiche de J (section 10.3)
- Un clic sur un J ouvre un petit panneau (accueil ou agenda : le même).
- Titre : matière, chapitre, rang du J, horaire, durée prévue.
- La liste des tâches, chacune avec son bouton (flashcards, QCM, annales, carnet, « Relire la fiche »).
- « Relire la fiche » commence par les pages marquées « à revoir en priorité » (section 7.5).
- Une coche par tâche faite ; bouton « Fait » pour les lectures ; une tâche vide n'apparaît pas.
- Bouton « Commencer » qui enchaîne les tâches ; après une tâche seule, « Retour au J ».
- Le J est validé tout seul quand toutes ses tâches sont faites (section 10.2).
- Le contenu de chaque tâche est fixé à la première mise en place du J.
- En biostatistique, toujours avec la fiche principale (section 6.1 ter).
- Changer de fiche principale alors que des J existent : une confirmation ; J faits gardés, J à venir avec la nouvelle fiche, aucun J en double, ni dans le site ni dans Google Agenda (6.1 ter).

### 1.4 Règles qui s'appliquent aussi (autres sections)
- Google Agenda : jamais de doublon, jamais touche à mes autres événements (2.3 bis, point 7). Seul l'agenda suivi va dans « Révisions » (11.1). Pas de lien ni de rappel sur les J (11.3).
- Heure de Paris, aucun décalage écrit en dur (2.4, « Langue et formats »).
- Un écran s'ouvre en moins d'une demi-seconde ; toute erreur est une phrase en français qui dit quoi faire (12 bis).
- Hors connexion : message clair (2.6).
- Aucune fonction de l'étape 14 n'a d'interrupteur (13.1) : la seule ligne liée est « Agenda adaptatif », étape 14 bis.

### 1.5 Contradictions, trous et points dépassés

**Contradictions**

| N° | Le problème | Ma proposition |
|---|---|---|
| C1 | « Agenda principal » a deux sens. Cahier 11.1 : la série fixe de tes J (l'autre sera l'adaptatif). Code (`PRINCIPAL`) : ton agenda Google principal. | À l'écran, ne jamais écrire « principal » à l'étape 14 (il n'y a pas encore de bascule). |
| C2 | 11.3 : cours et tutorat « contour seulement ». Dans « Ma journée », les cours importés sont **remplis** de la couleur de la matière, comme les J. | Dans la semaine, suivre 11.3 : J rempli, cours en contour. C'est là qu'il faut les distinguer d'un coup d'œil. Question Q3. |
| C3 | Le contour épais veut dire « en retard » (11.3, couleur d'accent) **et** « tutorat » (décision du 27/12, couleur de la matière). L'accent `#8fdcff` est en plus très proche de la biostatistique `#8fb3fe`. | Garder les deux contours, et toujours écrire le mot : « en retard » ou « TUTORAT ». Le mot décide, pas la couleur. |
| C4 | Les pointillés veulent dire « pause » (11.3) **et** « J prévu » (étape 13 bis). | Pointillés pour « prévu » seulement. En Liste, les pauses ne sont pas dessinées : les trois bandes (1.7) séparent la journée. En Grille, une pause est un espace vide. |
| C5 | 10.3 : contenu du J « fixé la première fois qu'il est placé ». Code : il est fixé quand je commence la séance. | Garder le code (rien à migrer). La fiche montre ce que le J contient aujourd'hui. |
| C7 | Le gris est réservé à un J fait (`src/styles.css`, `docs/style.md`), et tu veux les CM à valider « grisés ». | Gris plus foncé ou plus clair ne suffirait pas : ajouter un contour orange-jaune en tirets, ⚠ et les mots « à valider ». |
| C6 | 10.3 : une coche et un bouton « Fait » par tâche. Code : un J se valide par sa séance (relecture puis cartes) ou par « Déjà fait » ; rien n'enregistre une tâche seule. | Étape 14 : pas de nouvelle donnée. La fiche montre l'état de la séance. Question Q4. |

**Trous (le cahier ne dit rien)**

| N° | Le trou | Ma proposition |
|---|---|---|
| T1 | Google Agenda n'est lu **qu'à partir d'aujourd'hui**. Les jours passés de la semaine seraient donc sans mes événements personnels. | Lire depuis le lundi de la semaine en cours. Question Q1. |
| T2 | Un J pas fait n'apparaît dans aucun jour passé : il passe à aujourd'hui, « en retard ». | Les jours passés montrent ce qui a eu lieu (J faits, cours, tutorat) et les CM à valider (1.7, point 5). Question Q8. |
| T3 | Au-delà de demain, les heures sont approximatives, et il n'y a ni cartes à revoir, ni J éclair, ni anatomie. | Écrire « vers 14 h » et le dire en une ligne sous la semaine. Cartes et J éclair : décidé, sur tous les jours (1.7, point 4). |
| T4 | « Masquer les J » : dans le site seulement, ou aussi dans Google Agenda ? Gardé après réouverture ? | Site seulement, non gardé. Question Q5. |
| T5 | La fiche d'un J qui n'est pas à faire aujourd'hui (demain, plus tard, fait, prévu) n'est pas décrite. | Même panneau, sans « Commencer » : une phrase dit pourquoi. Tableau en 1.6. |
| T6 | La journée du site va de 4 h à 4 h : un événement à 1 h du matin appartient à la veille. Le cahier ne le dit pas pour l'agenda. | Garder la règle du site, en bas de la veille. |
| T7 | Plusieurs choses à la même heure (deux cours, un cours et un événement Google, un J « ce soir » et un événement). | En Liste, elles se suivent dans l'ordre de leur heure de début ; en Grille, côte à côte (1.7, point 3). Chacune avec ses heures : rien n'est caché. |

**Dépassé par des décisions récentes**

- La capture `docs/maquette/07-agenda-semaine.png` : orange (abandonné le 26/12), bascule « Principal / Adaptatif » (14 bis), « Examen blanc » (étape 8), « allégé · +2 j » (14 bis), J éclair à heure fixe (il vient maintenant après la dernière activité), cours sans titre (on a maintenant l'intitulé).
- La capture `11-fiche-de-j.png` : « agenda adaptatif », carnet (étape 11), QCM (étape 7), bouton orange.
- 11.3, « couleurs modifiables dans les réglages » : contredit `docs/style.md` (« valeurs validées, les réutiliser telles quelles »). Je propose de repousser.
- 10.6 bis, « bilan des heures » dans l'onglet Agenda : retiré du cahier le 27/12. Rien à faire.

### 1.6 La fiche selon le J touché (proposition pour T5)

| Le J | Ce que montre la fiche | Boutons |
|---|---|---|
| D'aujourd'hui, à faire (ou en retard) | heure, durée, cartes, pages | « Commencer » ou « Reprendre », « Lire le cours », « Déjà fait » |
| De demain ou plus tard | heure « vers », durée de départ | « Lire le cours » ; phrase « À faire à partir du … » |
| Fait | « Fait », ressenti, temps | « Lire le cours », « Annuler le J » (seulement le dernier travail du cours) |
| Prévu (cours importé pas encore ajouté) | « Prévu d'après ton emploi du temps » | « Ajouter à mes cours » (le jour du CM) |
| Sans place / « toute la journée » | « Pas de place » | comme « à faire », plus « Placer ce soir » s'il y a lieu |
| Renfort | « Renfort du J7 », au chronomètre | « Commencer », « Lire le cours » |
| CM à valider, ou un de ses J | « ⚠ À valider : tu ne l'as pas encore ajouté » | « Ajouter à mes cours », « Changer ce cours », « Pas de cours », « Laisser de côté », « Lire le cours » ; pas de « Commencer » |
| J éclair, cartes à revoir | durée estimée | « Commencer » le jour même ; sinon « À lancer jeudi 11 » |

### 1.7 Tes décisions du 27/12 pour l'onglet Agenda
Elles l'emportent sur le cahier et sur la maquette.

**1. Deux vues au choix**
- Un bouton « Liste / Grille » en haut de l'onglet. La vue touchée s'affiche tout de suite.
- Le choix est gardé à la réouverture de l'app. Il est propre à l'appareil : jamais dans la sauvegarde.
- Les deux vues montrent **les mêmes choses**, tirées du même calcul. Seule la disposition change.

**2. Liste : trois bandes communes à toute la semaine**

| Bande | Ce qui y va (d'après l'heure de début) |
|---|---|
| Matin | avant 12 h |
| Après-midi | de 12 h à 19 h |
| Soir | à partir de 19 h |

- Chaque bande est **une seule rangée pour les 7 jours** : elle a la hauteur du jour le plus rempli. Un bloc de 20 h 30 (soir) n'est donc jamais à la hauteur d'un bloc de 18 h (après-midi).
- Dans une bande, les blocs se suivent dans l'ordre de leur heure. Deux blocs de jours différents au même niveau n'ont pas forcément la même heure : l'heure est écrite sur chacun.
- Un jour sans rien dans une bande laisse la place vide.
- La durée est écrite sur chaque J : « 14:30 · 35 min ».
- Les bornes (12 h et 19 h) sont mon choix : dis-le-moi si tu en veux d'autres.

**3. Grille : à l'échelle des heures**
- **1 heure = 120 px.** La hauteur d'un bloc est sa durée : un J de 30 min fait 60 px, un J de 1 h 30 fait 180 px.
- **44 px au minimum** pour pouvoir toucher. Seuls les blocs de moins de 22 min dépassent leur vraie durée (15 min d'anatomie, J éclair de 20 min, renfort de 10 min, quelques cartes). La durée écrite reste la vraie. Les pauses de 15 min (30 px) absorbent ce supplément ; sinon le bloc suivant descend de quelques pixels.
- **Titres lisibles** : deux lignes dans le plus petit bloc, davantage dans les grands. Un titre très long finit par « … » ; il est entier dans la fiche.
- **Défilement accepté** : de 8 h à 23 h cela fait 1 800 px ; on en voit environ 4 h 20 à la fois. Les jours et la ligne « journée » restent en haut.
- **Ouverture sur l'heure utile** : sur la semaine en cours, 30 min avant maintenant ou avant la première chose pas encore faite d'aujourd'hui (la plus tôt des deux), jamais avant 8 h. Sur une autre semaine : 8 h. Un bloc à cheval sur ce point, commencé moins de 2 h avant, fait remonter à son début, pour que son titre se voie. Un événement avant 8 h fait commencer la grille plus tôt.
- **Deux choses à la même heure** (un cours et un rendez-vous, par exemple) : côte à côte, en deux moitiés ; à partir de trois, la troisième devient « +1 », qui ouvre la liste.

**4. J éclair et cartes à revoir : tous les jours**
- Sur chaque jour, **à venir compris**, avec une **durée estimée** (« ≈ 15 min ») et une heure indicative.
- **Lançables le jour même seulement.** Les autres jours, la fiche dit « À lancer jeudi 11 ».
- **Codé avant l'étape 14**, dans une correction de l'étape 13 bis. L'Agenda affiche ce que cette correction calcule : il ne refait aucun calcul de son côté.
- Aujourd'hui, le site ne les place que pour aujourd'hui et demain (`liste()`, `demain()`) ; `aVenir()` ne rend que les J et les renforts.

Ce que la correction doit fournir à l'Agenda, pour chaque jour : cartes et J éclair, avec heure indicative, durée estimée et « fait » ou non.
À ne pas changer sans te le demander : Google Agenda. Aujourd'hui, le J éclair n'y va que pour aujourd'hui et demain, les cartes jamais.
Les 15 min d'anatomie ne sont pas concernées.

**5. CM importé non validé : rien ne disparaît**
- Le CM et ses J **restent affichés, grisés, en mode « attention »**, y compris sur les jours passés de la semaine.
- **Un rappel** dans les deux vues, en haut de la colonne d'aujourd'hui : « ⚠ 1 CM à valider ». Il ouvre la liste, avec les boutons pour régler chaque cours.
- Aspect : fond gris, contour orange-jaune en tirets, signe ⚠ et les mots « à valider ». Il ne se confond ni avec « fait » (gris plein) ni avec « prévu » (tirets de la couleur de la matière).
- **Codé avant l'étape 14**, dans la même correction de la 13 bis. L'Agenda affiche, sans recalculer.

Ce que j'ai compris de « non validé » (question Q11) : un CM dont l'heure de fin est passée, et que tu n'as ni ajouté à « Mes cours », ni laissé de côté, ni marqué « Pas de cours ». Avant sa fin, il est « prévu », comme aujourd'hui. TD et tutorat ne sont pas concernés.

Ce qui existe aujourd'hui, à changer par la correction :
- Un CM non ajouté **disparaît du plan le lendemain**, avec ses J (`lignesPrevues`, `src/domain/prevus.ts`, ne garde que les cours d'aujourd'hui ou à venir).
- Le Planning a déjà un rappel « cours passés à ajouter à Mes cours », avec « Laisser de côté » (`vueAAjouter`, `src/ui/coursImportes.ts`), mais seulement pour les cours déjà passés au moment de l'importation.

Ce que la correction doit fournir à l'Agenda : la liste des CM à valider, et pour chacun ses J avec leur jour, leur heure et leur durée (sans heure, la Grille ne peut pas les dessiner).
À décider dans la correction : ces J prennent-ils du temps dans le plan du jour ? Leurs dates changent-elles si tu valides tard ? Dans tous les cas, ils ne vont pas dans Google Agenda.

---

## 2. Ce qui existe déjà et se réutilise

### 2.1 Les données (rien de nouveau à enregistrer pour la vue semaine)
| Ce que la semaine montre | D'où ça vient | Fichiers |
|---|---|---|
| J d'aujourd'hui, avec heures | `Tableau.liste()` | `src/services/tableau.ts`, `src/domain/placement.ts` |
| J de demain, avec heures | `Tableau.demain()` | idem |
| J des jours d'après, « vers 14 h » ou « toute la journée » | `Tableau.aVenir(jour)` | idem |
| J faits (jours passés et aujourd'hui), heure si fait dans le site | `tableau.joursDe()`, `revision.heuresDuJ()`, `revision.eclairsFaits()` | `src/services/revision.ts` |
| J prévus des cours importés (« prévu ») | `liste().prevus`, `demain().prevus`, `aVenir()` avec `ligne.prevu` | `src/domain/prevus.ts` |
| CM à valider et leurs J | **à créer par la correction de la 13 bis** (1.7, point 5) | `src/domain/prevus.ts`, `src/services/tableau.ts` |
| Cours, stage, mineure, « Changer ce cours » | `emploi.du(jour)` | `src/services/emploi.ts`, `src/domain/emploi.ts`, `src/ui/coursImportes.ts` |
| Tutorat (colles, séances) | `tutorat.du(jour)` | `src/services/tutorat.ts`, `src/domain/tutorat.ts`, `src/ui/tutorat.ts` |
| Mes événements Google | `agenda.jour(jour)` (ou `bloque`) | `src/services/agenda.ts`, `src/domain/agenda.ts` |
| Mes blocs « Occupé » | `laJournee(jour).occupes` | `src/domain/plages.ts`, `src/ui/journee.ts` |
| Jours de repos, vacances, pause | `tableau.repos()`, réglages | `src/domain/repos.ts`, `src/ui/repos.ts` |
| Cartes à revoir, J éclair, anatomie, place gardée (aujourd'hui et demain) | `liste().places`, `demain().places` | `src/domain/placement.ts` |
| Cartes et J éclair des jours d'après | **à créer par la correction de la 13 bis** (1.7, point 4) | `src/services/tableau.ts` |

### 2.2 Google Agenda
- **Lecture** : `LecteurAgenda` (`src/services/agenda.ts`), lecture seule, déjà protégée (une lecture ratée ne veut jamais dire « vide », toutes les pages, compte vérifié). La semaine ne lit rien de plus, sauf si on élargit la période (question Q1).
- **Écriture** : `EnvoiAgenda` (`src/services/envoiAgenda.ts`), `evenementsVoulus` (`src/services/planAgenda.ts`), `voulusCours` (`src/domain/fixes.ts`), `voulusTutorat`. **L'étape 14 ne doit rien y changer** : la vue semaine ne fait que lire le plan.
- État de l'envoi et messages d'erreur en français : `vueEnvoi`, `etatEnvoiCourt`, `agendaEnErreur` (`src/ui/agenda.ts`). Réutilisables tels quels en haut de l'onglet.
- Doublons entre Google et le site : le site sait déjà reconnaître les cours et le tutorat qu'il a mis lui-même dans ton agenda (`double`, `src/services/flashcards.ts`) et ne les compte pas deux fois. Les J du site portent une étiquette (`passType`) : la semaine les écarte des événements Google (ils viennent déjà du plan).

### 2.3 L'écran
- Couleurs : classes `couleur-<matière>`, `couleur-fait`, `couleur-libre` (`src/styles.css`, `src/ecrans.css`), `couleurDe` et `iconeDeMatiere` (`src/ui/tuile.ts`).
- Petites fenêtres : `fenetre`, `fenetreEtat` (`src/ui/fenetre.ts`, `fenetreEtat.ts`).
- Détail d'un bloc et actions : `BlocJour`, `vueSuite`, `vueCours`, `vueCreneau`, `vueEvenement`, `vueBloc` (`src/ui/journee.ts`, `coursImportes.ts`, `tutorat.ts`).
- Importer un PDF : `boutonImporter` / `ecranImporter` (`src/ui/planning.ts`, `importer.ts`).
- Route et barre : `agenda` est déjà un des 8 onglets (`src/domain/routes.ts`) ; l'écran est vide (`src/ui/ecrans.ts`).
- Dernière page rouverte : `src/main.ts` (`CLE_PAGE`) rouvre l'onglet tout seul.
- Vue choisie (Liste ou Grille) : une petite clé locale de plus, `cleLocale('pass.agenda.vue')`, déclarée « jamais » (jamais sauvegardée) dans `src/domain/classement.ts`, comme `pass.page`. Le test `tests/classement.test.ts` l'exige.

### 2.4 Faire un J
- Séance de J : `lancerSeance({ g: 'j', j })` (`src/ui/seance.ts`), adresse `#/planning/j/<ligne>/<rang>`. Elle fait la relecture puis les cartes (`src/domain/faireJ.ts`).
- « Déjà fait », ressenti, « Annuler » : `tableau.fait`, `renfortFait`, `annuler`.
- Lire la bonne fiche : `ancreCours` avec la première page du cours (`lienCours`, `src/ui/planning.ts`).

### 2.5 Ce qui n'existe pas encore, et qui coûte le plus
1. La **vue semaine** elle-même, en deux présentations (Liste et Grille) d'un même calcul.
2. La logique du détail d'un J est **enfermée dans `src/ui/planning.ts`** (fonction `vueEntree`, avec ses actions). Il faut la sortir dans un fichier commun (`src/ui/ficheJ.ts`) sans changer le comportement du Planning. C'est le point le plus risqué de l'étape ; les tests `e2e/planning.spec.ts` le protègent.
3. Le **retour à l'Agenda** après une séance ou après « Lire le cours » : aujourd'hui la séance ramène au Planning, le lecteur à l'onglet Cours.
4. La **période lue dans Google** : aujourd'hui seulement vers l'avant.

---

## 3. Les calculs

Mesuré le 27/12/2026 sur des données **inventées** : le semestre simulé des tests (`tests/aides/semestre.ts`, 14 semaines de cours, 8 à 9 cours par semaine, tout J qui a une place est fait). La machine est celle de la session, **pas ton iPad**.

### 3.1 Combien de choses dans une semaine
| Quoi | Semaine la plus chargée | Comment je le sais |
|---|---|---|
| J et renforts à dessiner (avec heure, ou « toute la journée » à leur date) | **46** (moyenne : 32 à 37) | mesuré |
| Cours de la fac importés | environ 9, plus 1 mineure | hypothèse |
| Tutorat (colles, séances) | 2 à 3 | hypothèse |
| Tes événements Google, « Occupé » | environ 10 | hypothèse |
| Cartes à revoir, J éclair, anatomie (aujourd'hui et demain seulement) | 11 au plus | mesuré |
| Cartes et J éclair des jours d'après (1.7, point 4) | 10 de plus au plus | calculé : 2 par jour, 5 jours |
| **Total de blocs** | **environ 80 à 90** | |
| J en retard **sans place** | jusqu'à **40**, moyenne 14 à 22 | mesuré |

Conséquence pour l'écran : les J en retard sans place ne se dessinent **pas** un par un. Une seule pastille « 40 en attente » ouvre leur liste. Sinon la semaine est illisible.

Ces retards viennent du scénario (tous les cours ajoutés le jour même, 3 h de rattrapage par jour au plus). Ce n'est pas une prévision de ta charge.

### 3.2 Sur un semestre
| Quoi | Nombre |
|---|---|
| Cours suivis | 100 à 116 |
| J faits | 500 à 545 |
| Renforts faits | 20 à 35 |
| Tout compris (cours, mineure, tutorat, J éclair) | environ 850 éléments |

L'écran ne montre qu'une semaine à la fois : le semestre ne pèse que sur le calcul, pas sur l'affichage.

### 3.3 Appels à Google
| Action | Appels |
|---|---|
| Ouvrir l'onglet Agenda, changer de semaine (en avant), toucher un J | **0** nouveau : tout vient de ce qui est déjà en mémoire |
| Lecture habituelle de Google (ouverture, retour après 5 min) | 1 liste d'agendas + 1 par agenda coché (par tranche de 2 500 événements) : inchangé |
| Lire depuis le lundi de la semaine en cours (question Q1) | le même nombre d'appels, quelques événements de plus |
| Lire une semaine plus ancienne en la feuilletant | 1 + 1 par agenda coché, à chaque semaine : **je ne le propose pas** |
| Écriture dans « Révisions » | inchangée (déjà mesurée à l'étape 13 : 33 écritures par jour en moyenne, 72 le pire jour) |

### 3.4 Temps d'affichage attendu
| Étape | Mesuré ici |
|---|---|
| Calculer la semaine en cours (aujourd'hui, demain, 5 jours), 100 à 116 cours suivis | 14 à 18 ms au pire |
| Calculer une semaine 6 semaines plus loin | 3 à 5 ms |
| Dessiner 80 blocs (essai à part, navigateur Chromium sans écran) | environ 1 ms |

(Mesures faites avant la correction de la 13 bis : à refaire au codage.)

| Dessiner 200 blocs | environ 3 ms |

Attendu sur l'iPad : bien moins que la demi-seconde demandée (12 bis). **Non mesuré sur l'iPad** : à vérifier.

À surveiller au codage : la semaine en cours recalcule `liste()` et `demain()`. Il faut un seul calcul par dessin, comme dans « Ma journée ».

### 3.5 Place prise sur l'appareil
- **Une seule nouvelle donnée** : la vue choisie (quelques octets, sur l'appareil). La semaine et la fiche sont recalculées. Rien de plus dans la sauvegarde.
- Événements Google gardés sur l'iPad (recréables) : environ 2 Ko pour 20 événements, 60 Ko pour 500 (mesuré sur des événements inventés).
- Code du site : environ +20 à 30 Ko avant compression (**estimation**, non mesurée), à côté des 743 Ko actuels.

---

## 4. Cas limites et risques

### 4.1 Les risques les plus sérieux

| Risque | Ce qui pourrait arriver | Protection prévue |
|---|---|---|
| **Toucher un événement personnel par erreur** | Un de tes rendez-vous changé ou effacé dans Google | La semaine **n'écrit rien** dans Google. Pas de glisser-déposer, pas de bouton « modifier » sur un événement. Seul « Ne pas compter » existe, et il n'agit que dans le site. Un test vérifie que l'onglet ne fait aucun appel d'écriture. |
| **Doublons à l'écran** | Un cours vu deux fois (importé + ton agenda Google), un J vu deux fois (plan + « Révisions ») | L'agenda « Révisions » n'est jamais lu ; les événements que le site reconnaît comme siens sont écartés (`double`) ; les copies de J portent l'étiquette du site et ne sont pas dessinées. |
| **Doublons dans Google** | Deux « Révisions », deux événements pour un J | Rien ne change à l'écriture (étape 13) : identifiant calculé, marque de l'agenda. |
| **Casser « Ma journée »** en sortant la fiche de J de `planning.ts` | Un bouton qui ne marche plus | Déplacer le code sans le réécrire, dans son propre commit ; tous les tests du Planning avant et après. |
| **Petits blocs impossibles à toucher** | Dans la Grille, un bloc de 10 min ferait 20 px de haut (il en faut 44) | 1 h = 120 px et 44 px au minimum (1.7). En Liste, chaque bloc fait au moins 44 px. Test des zones (`verifierZones`) sur les deux vues. |
| **Deux appuis rapprochés** | Le 2ᵉ appui tombe sur « Commencer » dans la fiche qui vient de s'ouvrir sous le doigt | La fiche ignore les appuis pendant 350 ms (règle déjà utilisée pour les cartes). |
| **Croire qu'une semaine est libre** | Google pas lu, et la semaine paraît vide | Dire l'heure de la lecture, ou « pas encore lu » ; jamais « rien » sans cette ligne. |

### 4.2 Les cas limites

| Cas | Ce que l'écran doit faire |
|---|---|
| **Changement d'heure** (dimanche 28 mars 2027, 2 h → 3 h) | Les heures sont lues à l'heure de Paris, jamais avec un décalage écrit. La nuit du changement est avant 4 h : elle appartient au samedi. Test sur la semaine du 22 au 28 mars, et sur celle du 25 au 31 octobre. |
| **Après minuit** | La journée va de 4 h à 4 h : à 1 h du matin, « aujourd'hui » est encore la veille. L'écran ouvert toute la nuit change de jour tout seul (minuteur d'une minute). |
| **Hors connexion** | La semaine s'affiche (tout est sur l'iPad) ; les événements Google viennent de la dernière lecture, avec son heure ; « Lire le cours » marche si la fiche est gardée. Aucun message d'erreur technique. |
| **Session Google expirée** (au bout d'1 h) | La semaine reste affichée ; le bandeau habituel « Session Google expirée — toucher pour reconnecter » ; rien n'est effacé ; la lecture reprend seule après. |
| **Mauvais compte Google** | Les événements d'un autre compte ne sont jamais montrés (déjà le cas). |
| **Google refuse (403, API coupée)** | Une phrase en français et quoi faire (déjà là dans `src/ui/agenda.ts`). |
| **Journée entière** | En haut de la colonne, sur une ligne « journée » : événements d'un jour entier, J « toute la journée ». Ils ne bloquent pas. Anniversaires et « disponible » : en plus discret. Invitations refusées : cachées. |
| **Événement sur plusieurs jours** | Un morceau dans chaque jour (déjà calculé par `parJour`). |
| **Chevauchements** | En Liste, les blocs se suivent dans l'ordre de leur heure de début ; en Grille, côte à côte. Un J ne tombe jamais sur un événement lu ; s'il est ajouté après la lecture, « Actualiser » le replace. |
| **J en retard sans place** | Une seule pastille « 12 en attente » en haut de la colonne d'aujourd'hui. |
| **Jour de repos, vacances, pause** | La colonne le dit (« Repos », « Vacances ») ; les événements restent. |
| **Avant le 1ᵉʳ J, après le 18 avril** | La semaine dit pourquoi elle est vide : « Depuis le 19 avril, plus aucun J. » |
| **Semaine passée** | Ce qui a eu lieu : J faits, cours, tutorat, Occupé. Et les CM à valider avec leurs J, grisés. Les événements Google seulement si Q1 = oui, et pour la semaine en cours. |
| **CM à valider d'une semaine plus ancienne** | Le rappel les compte tous, et sa liste les montre avec leur date. |
| **CM validé en retard** | Le mode « attention » disparaît, les J redeviennent ordinaires. |
| **Base en lecture seule** (version plus ancienne) | Tous les boutons d'action grisés ; la consultation marche. |
| **App ouverte : données pas encore lues** | « Chargement… », jamais une semaine vide. |
| **Réouverture de l'app** | L'onglet Agenda revient sur **la semaine du jour**, dans **la vue choisie**, pas sur une semaine feuilletée il y a trois jours. La fiche ouverte n'est pas rouverte. Une séance de J interrompue propose « Reprendre ». |
| **Un J change pendant que la fiche est ouverte** (autre appareil, minuit, plan refait) | La fiche se redessine ; si le J n'existe plus, elle se ferme. Une action périmée affiche « Tes données ont changé entre-temps… » (déjà là). |
| **Écran étroit** (portrait, Split View) | La semaine défile de côté, jamais de texte coupé sans fin. L'iPad est utilisé en paysage (section 1) : pas de mise en page spéciale à l'étape 14. |

---

## 5. Questions pour toi

Les plus utiles d'abord. Si tu ne réponds pas, je prendrai la proposition. Tu peux répondre juste par les numéros (« Q1 oui, Q2 B… »). Les captures sont dans `docs/apercu-14/`.

**Q1. Les jours déjà passés de la semaine doivent-ils montrer tes événements Google ?**
Proposition : **oui, pour la semaine en cours** : le site lirait Google à partir du lundi au lieu d'aujourd'hui.
Pourquoi : un mercredi, lundi et mardi vides donnent une fausse image. Cela ne coûte aucun appel de plus. Les semaines plus anciennes ne seraient pas lues.

**Q2. Liste ou Grille : décidé, les deux.** Reste une question : laquelle à la toute première ouverture ?
Proposition : **la Liste**. Pourquoi : une semaine chargée y tient presque en entier, sans défiler.

**Q3. Les cours : en contour (cahier) ou remplis comme dans « Ma journée » ?**
Proposition : **en contour**. Pourquoi : dans la semaine, il faut voir tout de suite ce qui est un cours et ce qui est à toi (un J).

**Q4. La fiche de J : une coche et un bouton « Fait » par tâche, ou la séance actuelle ?**
Proposition : **la séance actuelle** (« Commencer » fait la relecture puis les cartes). La fiche montre les deux tâches et où tu en es.
Pourquoi : une coche à part demanderait d'enregistrer une nouvelle donnée, pour deux tâches seulement. Les vraies listes de tâches viendront avec les QCM (étape 7) et le carnet (étape 11).

**Q5. « Masquer les J » : dans le site seulement, et remis à « Afficher » à la réouverture ?**
Proposition : **oui aux deux**. Pourquoi : retirer les J de Google Agenda ferait des centaines d'écritures, et une semaine sans J à la réouverture ferait croire que tu n'as rien à faire.
Le bouton cacherait les J et les J éclair ; les cartes à revoir resteraient.

**Q6. Depuis la fiche dans l'Agenda, peut-on tout faire (Commencer, Déjà fait, Annuler, Placer ce soir) ?**
Proposition : **oui, les mêmes boutons que dans « Ma journée »**. Pourquoi : une seule fiche, donc un seul comportement à retenir et à tester.

**Q7. Les J en retard sans place : une pastille « 12 en attente » ?**
Proposition : **oui**. Pourquoi : jusqu'à 40 blocs sinon (mesuré sur un semestre inventé).

**Q8. Un J raté hier (d'un cours que tu as ajouté) doit-il aussi apparaître dans la colonne d'hier ?**
Décidé pour les CM non validés : ils restent sur leur jour, grisés. Ma question ne porte plus que sur les cours ajoutés.
Proposition : **non**. Pourquoi : ce J n'a pas disparu, il est aujourd'hui, « en retard ». Le montrer deux fois ferait croire à deux J. L'aspect « attention » garde ainsi un seul sens : « à valider ».

**Q9. Un bouton « Occupé » dans l'onglet Agenda ?**
Proposition : **oui**, la même petite fenêtre que dans le Planning. Pourquoi : tu ne déplaces jamais un J à la main, tu ajoutes un événement et le site recalcule ; c'est ici que tu le verras.

**Q10. Changer les couleurs des matières dans les réglages (11.3) : plus tard ?**
Proposition : **plus tard**. Pourquoi : les couleurs ont été validées avec le style ; cela toucherait aussi les couleurs envoyées à Google.

**Q11. « Non validé », c'est bien un CM terminé que tu n'as ni ajouté, ni laissé de côté, ni marqué « Pas de cours » ?**
Proposition : **oui**, et les cours que tu avais décochés à l'importation ne comptent pas. Pourquoi : sinon tout le début du semestre apparaîtrait grisé dès la première importation. À trancher avant la correction de la 13 bis.

**À faire avant de coder** (ce n'est pas une question) : tester l'étape 13 bis sur l'iPad et la fusionner, puis faire coder, tester et fusionner la correction de la 13 bis (cartes et J éclair tous les jours, CM à valider). La règle du projet interdit de commencer une étape avant que la précédente soit dans `main`.

---

## 6. Découpage

### 6.0 Avant l'étape 14 : correction de la 13 bis
- Cartes à revoir et J éclair sur tous les jours, avec durée estimée (1.7, point 4).
- CM à valider et leurs J qui restent, avec le rappel (1.7, point 5).

### 6.1 Indispensable (étape 14)
Chaque lot a son commit et ses tests.

1. **La semaine, calcul pur** (`src/domain/semaine.ts`) : à partir du plan, des cours, du tutorat et des événements, la liste des blocs de chaque jour, triés par heure de début. Aucun écran.
2. **La vue semaine** (`src/ui/agendaSemaine.ts`) : en-tête (‹ › « Cette semaine », dates, bouton « Liste / Grille »), les 7 colonnes en Liste et en Grille, légende, ligne « journée », pastille « en attente », état de Google, chargement et vide.
3. **La fiche de J commune** : sortir le détail d'un J de `planning.ts` dans `src/ui/ficheJ.ts`, sans changer le Planning, puis l'ouvrir depuis la semaine.
4. **Retour à l'Agenda** après une séance ou « Lire le cours ».
5. **Détails des autres blocs** : cours (« Changer ce cours »), tutorat, événement Google (« Ne pas compter »), Occupé. Réutilise ce qui existe.
6. **« Masquer les J »**, « Occupé », « Importer ».
7. Lire Google depuis le lundi (si Q1 = oui) : seule modification d'un fichier Google, dans son propre commit.

### 6.2 Repoussé

| Quoi | Quand |
|---|---|
| Agenda adaptatif, bascule, écarts « +3 j » | 14 bis |
| Tâches QCM et annales dans la fiche | 7 |
| Tâche « Carnet du chapitre » | 11 |
| « Relire la fiche » par les pages à revoir en priorité | 5 bis |
| Fiche de J sur l'Accueil (composant prêt dès la 14) | 15 |
| Minuteur et mode concentration au « Commencer » | 15 |
| Changer les couleurs des matières (Q10) | plus tard |
| Glisser le doigt pour changer de semaine | non demandé pour l'Agenda |
| Vue mois | jamais (11.3) |
| Déplacer un J à la main | jamais (ta règle) |

---

## 7. Tests

### 7.1 Automatiques

**Calculs** (`tests/semaine.test.ts`, horloge simulée)
- Chaque J d'une semaine apparaît exactement une fois (parties au hasard sur le semestre inventé).
- Un J fait : au jour où il a été fait, en gris ; avec heure si fait dans le site, sinon ligne « journée ».
- Un J en retard sans place : dans « en attente », jamais dans la liste du jour.
- Un cours importé et son événement dans Google : un seul bloc.
- Un événement de « Révisions » (étiquette du site) n'est jamais dessiné.
- Chevauchements : les deux blocs sont là (l'un sous l'autre en Liste, côte à côte en Grille), aucun caché.
- Changement d'heure (mars et octobre), bascule à 4 h, événement sur deux jours, journée entière.
- Semaine passée, semaine après le 18 avril, semaine de vacances, jour de repos.
- La vue semaine n'écrit rien (magasins relus avant et après).

**Écran** (`e2e/agenda.spec.ts`, format iPad)
- Les blocs ont la couleur de leur matière ; les J remplis, les cours en contour ; la légende est là.
- ‹ ›, « Cette semaine », dates en français.
- « Liste / Grille » : mêmes blocs dans les deux vues ; le choix est gardé après rechargement de la page.
- Cartes et J éclair : chaque jour de la semaine montre exactement ce que rend le service (aucun calcul dans `semaine.ts`) ; « Commencer » seulement aujourd'hui.
- CM à valider : sur un jour passé, le CM et ses J sont là, grisés, avec ⚠ ; le rappel les compte ; après « Ajouter à mes cours », plus d'attention ; après « Pas de cours » ou « Laisser de côté », ils partent, avec « Annuler ».
- Grille : la hauteur de chaque bloc de 22 min et plus est proportionnelle à sa durée ; aucun bloc sous 44 px ; deux blocs qui ne se chevauchent pas en heures ne se recouvrent pas à l'écran ; titre visible sur deux lignes ; à l'ouverture, l'heure utile est à l'écran.
- Liste : dans toute la semaine, aucun bloc d'une bande n'est à la hauteur d'un bloc d'une autre bande (positions mesurées à l'écran) ; chaque J porte sa durée.
- Toucher un J ouvre sa fiche ; « Commencer » lance la séance ; le retour revient à l'Agenda, sur la même semaine.
- « Déjà fait » puis « Annuler » depuis la fiche : le Planning montre la même chose.
- Deux appuis rapprochés sur un bloc ne déclenchent aucune action.
- « Masquer les J » puis « Afficher les J ».
- **Réouverture** : recharger la page sur l'Agenda revient à la semaine du jour ; séance interrompue, « Reprendre ».
- **Erreurs** : hors connexion, session expirée, refus 403, base en lecture seule, Google pas encore lu : la bonne phrase, et aucune semaine « vide » à tort.
- Aucun appel d'écriture vers Google depuis l'onglet (faux Google).
- `verifierZones` : semaine chargée, semaine vide, fiche de J, chaque détail, paysage, portrait, « vrai iPad ».
- Vitesse : ouverture de la semaine avec le semestre inventé sous 500 ms.
- Tous les tests existants, en particulier `planning`, `envoiAgenda`, `emploi`, `tutorat`, `zonesToucher`.

### 7.2 Sur l'iPad (ce que les tests ne prouvent pas)
1. Ouvrir « Agenda » : la semaine est lisible sans zoomer, les couleurs se reconnaissent.
2. En Liste puis en Grille, toucher un petit bloc (20 min) du premier coup, au doigt et au Pencil.
2 bis. En Grille, défiler d'un doigt sans ouvrir de fiche par erreur.
3. Toucher un J : la fiche s'ouvre ; « Commencer » ; revenir à l'Agenda.
4. Comparer 3 événements avec l'app Google Agenda : mêmes heures, rien en double.
5. Ajouter un événement dans Google Agenda, revenir 5 minutes après (ou « Actualiser ») : il apparaît, les J se déplacent, ton événement est intact.
6. Mode avion : la semaine reste là, avec l'heure de la dernière lecture.
7. Choisir « Grille », fermer complètement l'app, la rouvrir : on est sur l'Agenda, semaine du jour, en Grille.
8. Après 1 h : le bandeau de session, puis tout revient après un appui.
9. Temps d'ouverture de l'onglet : à l'œil, sans attente.
10. Ne pas ajouter un CM : le lendemain, il est toujours là, grisé, avec ses J et le rappel.
