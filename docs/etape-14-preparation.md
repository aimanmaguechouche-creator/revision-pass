# Étape 14 : préparation de l'onglet Agenda

Préparation écrite le 27/12/2026, à partir de la branche `claude/elegant-goldberg-p131ol` (étape 13 bis, pas encore fusionnée).
Rien n'est codé. Aucun fichier du site n'est modifié. Toutes les données citées en exemple sont inventées.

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
| C2 | 11.3 : cours et tutorat « contour seulement ». Dans « Ma journée », les cours importés sont **remplis** de la couleur de la matière, comme les J. | Dans la semaine, suivre 11.3 : J rempli, cours en contour. C'est là qu'il faut les distinguer d'un coup d'œil. Question Q2. |
| C3 | Le contour épais veut dire « en retard » (11.3, couleur d'accent) **et** « tutorat » (décision du 27/12, couleur de la matière). L'accent `#8fdcff` est en plus très proche de la biostatistique `#8fb3fe`. | Garder les deux contours, et toujours écrire le mot : « en retard » ou « TUTORAT ». Le mot décide, pas la couleur. |
| C4 | Les pointillés veulent dire « pause » (11.3) **et** « J prévu » (étape 13 bis). | Pointillés pour « prévu » seulement. La pause de midi : un texte discret entre deux blocs. Les pauses de 15 min : un espace vide, sans dessin. |
| C5 | 10.3 : contenu du J « fixé la première fois qu'il est placé ». Code : il est fixé quand je commence la séance. | Garder le code (rien à migrer). La fiche montre ce que le J contient aujourd'hui. |
| C6 | 10.3 : une coche et un bouton « Fait » par tâche. Code : un J se valide par sa séance (relecture puis cartes) ou par « Déjà fait » ; rien n'enregistre une tâche seule. | Étape 14 : pas de nouvelle donnée. La fiche montre l'état de la séance. Question Q4. |

**Trous (le cahier ne dit rien)**

| N° | Le trou | Ma proposition |
|---|---|---|
| T1 | Google Agenda n'est lu **qu'à partir d'aujourd'hui**. Les jours passés de la semaine seraient donc sans mes événements personnels. | Lire depuis le lundi de la semaine en cours. Question Q1. |
| T2 | Un J pas fait n'apparaît dans aucun jour passé : il passe à aujourd'hui, « en retard ». | Les jours passés montrent ce qui a eu lieu (J faits, cours, tutorat). Question Q8. |
| T3 | Au-delà de demain, les heures sont approximatives, et il n'y a ni cartes à revoir, ni J éclair, ni anatomie. | Écrire « vers 14 h » et le dire en une ligne sous la grille. |
| T4 | « Masquer les J » : dans le site seulement, ou aussi dans Google Agenda ? Gardé après réouverture ? | Site seulement, non gardé. Question Q5. |
| T5 | La fiche d'un J qui n'est pas à faire aujourd'hui (demain, plus tard, fait, prévu) n'est pas décrite. | Même panneau, sans « Commencer » : une phrase dit pourquoi. Tableau en 1.6. |
| T6 | La journée du site va de 4 h à 4 h : un événement à 1 h du matin appartient à la veille. Le cahier ne le dit pas pour l'agenda. | Garder la règle du site, en bas de la veille. |
| T7 | Plusieurs choses à la même heure (deux cours, un cours et un événement Google, un J « ce soir » et un événement). | Colonnes côte à côte dans le jour, jusqu'à 3 ; au-delà « +2 ». |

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
| Cours, stage, mineure, « Changer ce cours » | `emploi.du(jour)` | `src/services/emploi.ts`, `src/domain/emploi.ts`, `src/ui/coursImportes.ts` |
| Tutorat (colles, séances) | `tutorat.du(jour)` | `src/services/tutorat.ts`, `src/domain/tutorat.ts`, `src/ui/tutorat.ts` |
| Mes événements Google | `agenda.jour(jour)` (ou `bloque`) | `src/services/agenda.ts`, `src/domain/agenda.ts` |
| Mes blocs « Occupé » | `laJournee(jour).occupes` | `src/domain/plages.ts`, `src/ui/journee.ts` |
| Jours de repos, vacances, pause | `tableau.repos()`, réglages | `src/domain/repos.ts`, `src/ui/repos.ts` |
| Cartes à revoir, J éclair, anatomie, place gardée (aujourd'hui et demain) | `liste().places`, `demain().places` | `src/domain/placement.ts` |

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

### 2.4 Faire un J
- Séance de J : `lancerSeance({ g: 'j', j })` (`src/ui/seance.ts`), adresse `#/planning/j/<ligne>/<rang>`. Elle fait la relecture puis les cartes (`src/domain/faireJ.ts`).
- « Déjà fait », ressenti, « Annuler » : `tableau.fait`, `renfortFait`, `annuler`.
- Lire la bonne fiche : `ancreCours` avec la première page du cours (`lienCours`, `src/ui/planning.ts`).

### 2.5 Ce qui n'existe pas encore, et qui coûte le plus
1. La **vue semaine** elle-même (grille, heures, colonnes côte à côte).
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
| **Total de blocs** | **environ 70 à 80** | |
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
| Dessiner 200 blocs | environ 3 ms |

Attendu sur l'iPad : bien moins que la demi-seconde demandée (12 bis). **Non mesuré sur l'iPad** : à vérifier.

À surveiller au codage : la semaine en cours recalcule `liste()` et `demain()`. Il faut un seul calcul par dessin, comme dans « Ma journée ».

### 3.5 Place prise sur l'appareil
- **Aucune nouvelle donnée enregistrée** pour la vue semaine et la fiche : tout est recalculé. Rien de plus dans la sauvegarde.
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
| **Petits blocs impossibles à toucher** | Un J de 20 min fait 20 px de haut (il en faut 44) | Grille qui défile, 1 h = 64 px, hauteur minimale 44 px, blocs côte à côte si ça se chevauche. Test des zones (`verifierZones`) sur la semaine chargée. |
| **Deux appuis rapprochés** | Le 2ᵉ appui tombe sur « Commencer » dans la fiche qui vient de s'ouvrir sous le doigt | La fiche ignore les appuis pendant 350 ms (règle déjà utilisée pour les cartes). |
| **Croire qu'une semaine est libre** | Google pas lu, et la grille paraît vide | Dire l'heure de la lecture, ou « pas encore lu » ; jamais « rien » sans cette ligne. |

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
| **Chevauchements** | Colonnes côte à côte dans le jour, 3 au plus, puis « +2 » qui ouvre la liste. Un J ne tombe jamais sur un événement lu ; s'il est ajouté après la lecture, « Actualiser » le replace. |
| **J en retard sans place** | Une seule pastille « 12 en attente » en haut de la colonne d'aujourd'hui. |
| **Jour de repos, vacances, pause** | La colonne le dit (« Repos », « Vacances ») ; les événements restent. |
| **Avant le 1ᵉʳ J, après le 18 avril** | La grille vide dit pourquoi : « Depuis le 19 avril, plus aucun J. » |
| **Semaine passée** | Ce qui a eu lieu : J faits, cours, tutorat, Occupé. Les événements Google seulement si Q1 = oui, et pour la semaine en cours. |
| **Base en lecture seule** (version plus ancienne) | Tous les boutons d'action grisés ; la consultation marche. |
| **App ouverte : données pas encore lues** | « Chargement… », jamais une semaine vide. |
| **Réouverture de l'app** | L'onglet Agenda revient sur **la semaine du jour**, pas sur une semaine feuilletée il y a trois jours. La fiche ouverte n'est pas rouverte. Une séance de J interrompue propose « Reprendre ». |
| **Un J change pendant que la fiche est ouverte** (autre appareil, minuit, plan refait) | La fiche se redessine ; si le J n'existe plus, elle se ferme. Une action périmée affiche « Tes données ont changé entre-temps… » (déjà là). |
| **Écran étroit** (portrait, Split View) | La grille défile de côté, jamais de texte coupé sans fin. L'iPad est utilisé en paysage (section 1) : pas de mise en page spéciale à l'étape 14. |
