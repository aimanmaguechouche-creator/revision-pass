# Étape 12 : document de préparation

> Depuis le 01/01/2027, en anatomie, le J0 attend la fiche : voir le cahier, section 10.5. Cela remplace ici « anatomie sans fiche : J normaux » et « J0 le jour du CM ».

Version 3, du 24/12/2026. Elle remplace les précédentes. À donner au début de la session qui codera l'étape 12.

Nouveau dans cette version : la biostatistique est terminée, et la fiche de l'année remplace l'ancienne toute seule (point 3.11).

Deux points sont marqués **[proposé]** : ils corrigent une règle que la simulation montre mauvaise (point 8). Ils s'appliquent, sauf si je dis le contraire au début de la session.

**Avant de coder**
- C'est fait : l'étape 10 et l'étape biostatistique sont fusionnées dans `main` (`23595e7`). Ce document a été écrit sur le code de `a8a11e0` : relire dans `CLAUDE.md` et le cahier (6.1 ter, 6.5 bis) ce qui a changé depuis.
- Première tâche : reporter dans le cahier les décisions du point 1 et les changements du point 9.
- Aucun nom de fichier ni contenu de cours dans le dépôt public. Les exemples ci-dessous sont fictifs.

## 1. Mes décisions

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
7. **Anatomie** : J0 de 2 h, chez moi, en fin de journée (en janvier : BU jusqu'à 18 h 30, trajet, J0 de 19 h à 21 h, J éclair avant 18 h 30). Les autres jours : 15 min d'anatomie, n'importe où. Les autres J d'anatomie se placent comme les autres matières.
8. **Horaires** : fin vers 21 h en janvier, puis d'autres heures : réglages avec une date de début. Week-end plus léger, sans nouveau cours. 3 rendez-vous par semaine pendant 2 mois : 5 h de moins par semaine.
9. **Deuxième chapitre** commencé dans la même heure : je l'ajoute ou je l'ignore, toujours mon choix.
10. **Séances par tours** (étape 10) : une séance finit quand toutes les cartes sont réussies.
11. **Trois livraisons** (point 10).
12. **Pas de J raccourcis par principe.** Les durées du cahier servent au départ. Le site mesure mon temps réel, puis prévoit le vrai temps, par rang et par matière.
13. **Le contenu s'adapte au score dès l'étape 12**, sans déplacer aucune date : moins de 60, J complet ; 60 à 80, J normal ; 80 ou plus, J court. J0 et J1 ne sont jamais raccourcis.
14. **Rattrapage** : 3 h par jour au maximum, seulement dans le temps qui reste après les J du jour, jamais après mon heure de fin.

## 2. Étape 12 ou étape 13 ?

| Sujet | Étape 12 | Étape 13 |
|---|---|---|
| Lignes, pages, dates des J, regroupement | Tout | – |
| J de renfort | Date conseillée, taille, contenu, séance | Heure précise, choix du jour de week-end le moins chargé |
| Ordre des J | La liste du jour, dans l'ordre | Le même ordre sert à remplir la journée |
| Rattrapage limité par jour | Coupe la liste : « aujourd'hui » et « plus tard », selon le temps qui reste | Place les heures |
| Contenu selon le score | Tout | Utilise la durée qui en résulte |
| J0 d'anatomie | Durée de 2 h, affiché « ce soir, chez moi » | Créneau de 19 h à 21 h, trajet |
| 15 min d'anatomie | Une ligne dans la liste du jour, avec son bouton | Un créneau |
| J éclair avant 18 h 30 | – | Placement |
| Horaires avec date de début | Heure de début et de fin des révisions, par jour de la semaine | BU, trajet, soir d'anatomie, week-end léger |
| Cours et rendez-vous | – | Lus dans Google Agenda, retirés du temps qui reste |
| Durées des J | Durées de départ, mesure du temps réel, prévision | Placement avec la durée prévue |

## 3. Les règles exactes

### 3.1 La ligne et ses pages
- Une ligne garde : matière, chapitre, titre recopié, date du CM, fichier, version, première et dernière page.
- **Proposition des pages** : le prochain morceau de la fiche qui n'a pas encore de ligne. Les fiches sont déjà découpées ainsi : 8 vrais chapitres donnent 32 morceaux, de 1 à 18 pages, environ 7 en général.
- Je corrige la dernière page avec deux boutons, « − » et « + ». Le CM suivant propose la page d'après.
- Pas encore de fiche : la ligne est créée sans pages. Le site les propose quand la fiche arrive.
- Le chapitre se choisit dans une liste. Le texte libre reste possible, jamais obligatoire.
- Même chapitre ajouté deux fois le même jour : le site demande « Même CM » ou « Nouveau CM ».
- **Deuxième chapitre** : bouton « Ajouter un 2ᵉ chapitre », qui crée une autre ligne du même jour. Ignoré, il ne laisse rien : le CM suivant propose tout depuis le début.
- **Flashcards** : seulement les pages de la ligne, donc environ 2 appels à Gemini par CM. Des cartes déjà générées sur ces pages sont rattachées sans appel.

### 3.2 Les dates
- Date d'un J = jour du CM + 1, 3, 7, 14 ou 30 jours. Les jours de vacances ne comptent jamais.
- Tout se compte en jours de calendrier. Le jour change à 4 h, aussi pour la saisie du soir.
- Les dates sont recalculées, jamais enregistrées. Elles ne bougent pas quand un J est fait en retard.
- Ce qui tombe à partir du 19 avril, et ce qui n'est pas fait à cette date, va dans le « dernier tour » (étape 18). Le site le dit.

### 3.3 J en retard, J raté
- **En retard** : sa date est passée, et le J suivant de la ligne n'est pas encore arrivé. Il se fait normalement et ne laisse pas de renfort.
- **Raté** : le J suivant de la ligne est arrivé. Une seule séance, celle du J le plus avancé. Les autres sont notés « regroupé avec le J7 ».
- Le regroupement est noté seulement quand la séance est finie, dans le même bloc d'écriture. Avant, il est juste calculé.
- **Le J0 n'est jamais regroupé.** Tant qu'il n'est pas fait, aucun autre J de la ligne n'est proposé. Le J suivant vient au plus tôt le lendemain.
- Le J0 n'a pas de bouton pour le reporter, l'alléger ou le supprimer. Seules possibilités : corriger la date du CM, ou supprimer la ligne ajoutée par erreur.

### 3.4 Le J de renfort
- **Création** : quand une séance qui regroupe au moins un J raté est finie.
- **Date** : premier samedi ou dimanche, 2 jours plus tard au minimum, et avant le J suivant de la ligne. Sinon, 2 jours plus tard si c'est encore avant le J suivant. Sinon, pas de renfort : le J suivant est trop proche. Jamais pendant les vacances ni à partir du 19 avril.
- **Taille** : selon le score obtenu juste après la séance. Aucun score : 20 min.
- **Contenu sans QCM** :
  - 10 min : cartes de niveau 1 et 2, puis cartes jamais vues, puis cartes à étoiles, les plus étoilées d'abord ;
  - 20 min : cartes de niveau 1 et 2, puis cartes jamais vues, puis cartes de l'essentiel ;
  - 30 min : « Relire la fiche » sur les pages des cartes ratées, puis toutes les cartes.
- Les renforts de 10 et 20 min s'arrêtent au chronomètre, comme le J éclair, et comptent comme faits.
- **Pas fait** : il reste proposé jusqu'au J suivant de la ligne, puis disparaît dedans. Un renfort n'en crée jamais un autre.
- **Rang** : celui de 30 min est classé comme un J, avec son score. Ceux de 20 et 10 min passent après tout le reste, le moins maîtrisé d'abord.
- Un renfort ne passe jamais dans le groupe « plus de 10 jours de retard ».
- Après un renfort, la part des flashcards du score est recalculée. Le dernier ressenti est gardé et n'est pas redemandé.

### 3.5 L'ordre de la liste
1. J0, le plus ancien d'abord. Le J0 d'anatomie du jour est montré à la fin, « ce soir, chez moi ». En retard, il passe en premier comme les autres.
2. J1, en retard ou non.
3. J en retard de plus de 10 jours, le plus ancien d'abord. Le retard se compte depuis le premier J raté.
4. J du jour, et renforts de 30 min dont c'est le jour.
5. J en retard de 10 jours ou moins, et renforts de 30 min en retard.
6. Renforts de 20 et 10 min.

Dans les groupes 4, 5 et 6 : du score le plus bas au plus haut. Sans score : comme 50.

**Le rattrapage du jour** = groupes 3, 5 et 6. Il doit respecter deux limites :
- **3 h par jour au maximum** (réglable) ;
- **le temps qui reste**, après les J du jour et avant mon heure de fin.

**Le temps qui reste** : heure de fin moins l'heure actuelle (ou l'heure de début des révisions si elle n'est pas passée), multiplié par 0,87 pour les pauses. On retire ensuite les J du jour pas encore faits, les cartes à revoir (45 min au plus), les 15 min d'anatomie et le J éclair. Le 0,87 vient du cahier : 6 h 45 utiles entre 13 h et 20 h 45.

- Un J qui ne rentre pas est sauté, et le suivant est essayé. Les J sautés apparaissent sous « Plus tard », avec leur nombre.
- Le site ne propose pas un rattrapage qui finirait après l'heure de fin. Un J déjà commencé n'est jamais coupé.
- Les J en retard de plus de 10 jours passent avant les J du jour, mais comptent dans les 3 h. Pour eux seulement, le temps qui reste se calcule sans retirer les J du jour.
- J0 et J1 ne comptent pas dans les 3 h. Le J0 est toujours proposé, même s'il dépasse l'heure de fin.
- **[proposé] Pendant la pause pédagogique, la limite de 3 h ne s'applique pas.** L'heure de fin, elle, reste valable.

### 3.6 Un J est fini quand…
- toutes ses cartes sont réussies, après autant de tours qu'il faut ; ou
- j'appuie sur « Terminer » après avoir vu toutes les cartes au moins une fois, et je réponds « Oui » à « Compter ce J comme fait ? ».
- Arrêté avant : le J reste « commencé » et reprend où j'en étais.
- J fait hors du site : « Fait » et le ressenti. Les niveaux des cartes ne changent pas, et aucun temps n'est mesuré.

### 3.7 Score et couleurs
- Avec une note de QCM : 40 % flashcards, 40 % note, 20 % ressenti (0, 33, 67, 100). Sans note : 60 % et 40 %. Critère absent : au prorata.
- Part des flashcards = cartes affichées de niveau 3 ou 4. Une carte jamais vue compte comme non maîtrisée.
- **Les tours ne gonflent pas le score** : la moins bonne note du jour compte (vérifié par un essai).
- Erreurs de colle (étape 11) : −5 points chacune, 20 au plus, jamais sous 0.
- Score du chapitre = moyenne de ses lignes.
- Le score est affiché, classe la liste, choisit la taille du renfort et le contenu des J. Il ne déplace aucune date avant l'étape 14 bis.
- **Les seuils se comparent au score arrondi, celui affiché.** Un score de 59,8 s'affiche 60 : c'est un J normal.
- Couleur selon le dernier travail sur la ligne (un J, un renfort, ou au moins 10 cartes), hors vacances : 0 à 2 jours vert foncé, 3 à 5 vert, 6 à 10 vert clair, 11 à 20 orange, plus de 20 rouge. Ligne de moins de 10 cartes : toutes ses cartes.
- Texte à côté de la couleur : « travaillé aujourd'hui », « il y a N jours » ; 0 jour à cause des vacances : « travaillé juste avant ou pendant les vacances ».

### 3.8 Cas particuliers
- **Cours déjà passés** : pour chaque J passé, « fait » (avec ressenti) ou « pas fait ». Cartes déjà révisées depuis le CM : le J0 est proposé « fait ».
- **Biostatistique** : la ligne suit la **fiche principale** (cahier, 6.1 ter). Rien n'est coché : le site demande laquelle prendre avant toute génération, et ma réponse coche la case. Changer de fiche principale : point 3.11.
- **Anatomie sans fiche** : « En attente de la fiche », aucun J (01/01/2027, section 10.5). Après « Faire quand même » : J normaux, score sur le ressenti seul. Les cartes provisoires de ma fiche perso ne comptent pas dans le score.
- **Deux fiches d'anatomie le même jour** : un seul J0 le soir, l'autre selon les règles habituelles.
- **Ligne supprimée** : elle part à la corbeille avec ses J et ses renforts. Ses cartes sont mises en sommeil, jamais effacées, et se réveillent si je restaure ou rajoute le cours.
- **Ligne corrigée** : les J déjà faits sont gardés, les dates suivent la nouvelle date du CM.

### 3.9 Le contenu selon le score
Il dépend du dernier score de la ligne, au moment où je commence le J. Il est alors fixé, et ne change plus en cours de route.

| Score | Contenu | Durée de départ |
|---|---|---|
| Moins de 60 | **J complet** : relire les pages, toutes les cartes, moitié plus de questions | × 1,25 |
| 60 à 80, ou pas de score | **J normal** : toutes les cartes, questions prévues | × 1 |
| 80 ou plus | **J court** : **toutes les cartes [proposé]**, moitié moins de questions | × 0,75, plus le temps des cartes de niveau 4 |

- **J0 et J1 ont toujours leur contenu normal**, ni raccourci ni allongé. Les cartes viennent d'être découvertes : presque tous les J1 seraient sinon « complets ».
- Un J regroupé suit la même règle.
- Les × 1,25 et × 0,75 viennent du cahier (10.5).
- Pourquoi toutes les cartes dans un J court : 30 cartes prennent environ 7 min, tours compris, donc en sauter ne gagne que 2 ou 3 min. Sautées, les cartes de niveau 4 s'oublient, mais continuent de compter comme maîtrisées. Le vrai gain vient des questions.
- Tant que les QCM ne sont pas dans le site, un J court est donc presque un J normal.

### 3.10 Le temps réel
- **Ce qui est mesuré** : le temps de chaque J et de chaque renfort fait dans le site, tours compris.
  - Cartes et questions : le temps où l'app est à l'écran, déjà compté par les séances.
  - Relecture : de « Relire la fiche » à « Fait », même app quittée. Sinon, une relecture dans une autre app compterait zéro.
- L'écran du ressenti montre la durée mesurée, avec « − » et « + » pour la corriger.
- **Mesure = temps réel ÷ durée du cahier** pour ce J (durée du CM et contenu compris). Un cours long et un cours court se comparent donc.
- **Il faut 3 mesures.** La prévision prend la valeur du milieu (médiane) des 8 dernières :
  1. même rang et même matière, dès 3 mesures ;
  2. sinon, même rang, toutes matières, dès 3 mesures ;
  3. sinon, la durée du cahier.
- **Pourquoi 3** : avec 3, 5 ou 8 mesures, l'erreur de prévision est presque la même (4 points d'écart au plus). Mais avec 3, un tiers des J de janvier et les trois quarts de ceux de février ont déjà leur prévision par matière. Avec 5, c'est un sur dix et la moitié. La médiane supporte une mesure fausse sur trois, par exemple une app laissée ouverte.
- **Avec et sans questions sont séparés.** Le jour où les QCM arrivent, les J s'allongent : les anciennes mesures donneraient un temps bien trop court. Ces J repartent donc de la durée du cahier.
- Une mesure de moins d'une minute, ou de plus de 4 fois la durée du cahier, est ignorée.
- À l'écran : « environ 16 min (ton temps réel) » ou « 30 min (durée de départ) ».

### 3.11 La fiche change après la création de la ligne
Cas normal, dans toutes les matières : la fiche 2026-2027 arrive souvent quelques jours après le CM et remplace l'ancienne toute seule. Même règle quand je change moi-même de fiche principale en biostatistique.
- La ligne, son J0, ses J faits, ses ressentis, ses scores et ses dates ne bougent pas. Aucune ligne ni aucun J en double.
- Les J à venir, et un J pas encore commencé, prennent la fiche principale. Un J commencé finit avec le contenu fixé à son départ.
- **Pages de la ligne** : retrouvées dans la nouvelle fiche par leur contenu. Si c'est sûr, elles sont mises à jour toutes seules. Sinon, la ligne garde ses anciennes pages, porte « à vérifier », et propose les nouvelles avec « − » et « + ». Jamais de ligne supprimée ni de page attribuée à deux CM sans me le dire.
- **Cartes** : quand la fiche de l'année arrive, mes cartes et leurs niveaux continuent. Aucun appel à Gemini lancé tout seul, et les pages au contenu identique ne sont jamais proposées à la génération. Le tri fin des passages ajoutés ou modifiés est à l'étape 16.
- Changement de fiche principale fait par moi alors que des J existent : confirmation d'abord.
- Le numéro d'un chapitre peut changer d'une année à l'autre : la ligne se rattache avec les fonctions existantes (`CLAUDE.md`, « La fiche de cette année fait foi »), jamais avec le numéro affiché.

## 4. Les données

Les magasins `lignes` et `jours` existent déjà, vides. Pas besoin d'une nouvelle version de la base.

**`lignes`** : `id`, `m` (matière), `c` (chapitre ou `null`), `titre`, `j0` (jour du CM), `pages` (liste de `{fichier, md5, ed, de, a}`), `ed` (version), `dif`, `long`, `attente` (fiche en attente), `cree`. Étape 13 bis : `ev` (cours de l'emploi du temps).

**`jours`** : une ligne seulement pour ce qui a eu lieu.
- `id` = `<ligne>:<rang>` pour un J, `<ligne>:R<rang>` pour le renfort laissé par ce J. Un double appui ou deux appareils ne peuvent donc pas créer de doublon.
- `ligne` : ce nom exact, sinon le contrôle d'intégrité ne la vérifie pas (essai).
- `r` (rang), `etat` (`fait`, `regroupe`, `prevu` pour un renfort, `absorbe`), `avec` (rang qui l'a regroupé), `d` (jour), `s` (ressenti), `f` (`[maîtrisées, affichées]`, la photo), `n` (note), `ms` (temps réel), `t` (nombre de tours), `ct` (contenu : court, normal ou complet), `prev` (durée du cahier pour ce J, en minutes), `q` (avec questions ou non).
- Les prévisions de temps sont recalculées à partir de ces lignes, jamais enregistrées.
- Étape 13 (corrigé le 24/12/2026) : **aucune place ni identifiant Google dans `jours`** (essai fait : un J7 placé y passe pour « regroupé » et le site propose le J3). Le plan est recréable, dans son propre magasin `placements` ; l'identifiant de l'événement Google est calculé. Étape 14 bis : `adapte`.

**`seances`** : la cible reçoit `l` (ligne) et `j` (identifiant du J ou du renfort), comparés par `memeCible`, et le contenu fixé au départ. Nouveau genre pour les 15 min d'anatomie.

**Réglages de l'étape 12** : durées par J (avec 2 h pour le J0 d'anatomie, sans l'ajustement selon la durée du CM), seuils et durées du renfort, seuils du contenu, limite de rattrapage, et `horaires` : une liste de périodes `{des, jours}` avec le début et la fin des révisions pour chaque jour de la semaine. Chaque période vaut jusqu'à la suivante.

**Étape 13** : la même liste `horaires` reçoit en plus `bu`, `trajet` et `anatomieSoir`. Rien à convertir.

## 5. Ce qui existe, ce qui manque

**Existe** : magasins et sauvegarde, jour à 4 h, vacances, séances par tours, génération, corbeille, « Simuler une date » (flashcards et J éclair seulement, lecture seule), onglet Planning vide.

**Manque** : tout l'onglet Planning, le calcul des J, le regroupement, le renfort, le contenu selon le score, la mesure du temps, la saisie, le score, les couleurs, la fiche perso d'anatomie.

## 6. Les pièges

| Piège | Ce qui se passe aujourd'hui | Parade | Preuve |
|---|---|---|---|
| Ligne supprimée | 30 jours après, ses J n'ont plus de ligne et la sauvegarde se bloque | Effacer et restaurer ligne et J ensemble | Essai |
| Perte de toutes les lignes ou de tous les J | Aucune alerte : noyés dans 26 700 éléments | Garde-fou propre aux lignes et aux J | Essai |
| « Terminer » après le tour 1 | La séance gardée ne dit pas s'il restait des cartes ratées, ni combien il y en avait | Écrire le résultat du J dans le même bloc que la fin de la séance | Essai |
| Deux CM dans la même partie | Le 2ᵉ CM reprend la séance du 1ᵉʳ | Ajouter la ligne et le J à la cible | Essai |
| Partie « commencée » | Après le J0 du 1ᵉʳ CM, les cartes du 2ᵉ entrent dans le paquet du jour | « Commencé » se compte par ligne | Lu dans le code |
| Pages d'un CM | Les numéros repartent à 2 dans chaque fichier, et la carte ne garde pas son CM | La ligne garde fichier et pages | Essai |
| « Refaire les flashcards », niveau de détail changé | Un ancien score de 78 devient 53, ou 0 si toutes les cartes changent | La photo `f`, prise le jour du J | Essai |
| J court sans les cartes de niveau 4 | Elles s'oublient mais comptent toujours comme maîtrisées : le score reste haut tout seul | Toutes les cartes dans le J court | Simulation |
| Temps mesuré trop court | Le chronomètre s'arrête quand l'app est quittée : une relecture dans une autre app compterait zéro | Heure de début et de fin pour la relecture | Lu dans le code |
| Arrivée des QCM | Les temps mesurés sans questions deviennent faux | Mesures séparées, avec et sans questions | Raisonnement |
| Score juste sous un seuil | 59,8 s'affiche 60 : l'écran et la règle se contrediraient | Comparer le score arrondi | Calcul |
| Cours supprimé puis rajouté | Pages crues déjà traitées : aucune carte | Cartes en sommeil, réveillées | Essai |
| Vacances | Avec la règle des cartes, un J fait le 28/12 en place un autre le 29/12 | Fonction de dates propre aux J | Essai |
| 4 h et changement d'heure | En comptant en heures, un J tombe un jour trop tard fin mars | Compter en jours de calendrier | Essai |
| Fiche de l'année arrivée après le CM | La ligne garde le fichier et les pages de l'ancienne fiche : mauvaises pages, ou pages comptées pour deux CM | Point 3.11 | À tester |
| Quota Gemini | 8 cours passés ajoutés : celui du jour est préparé en dernier | Le cours du jour d'abord | Lu dans le code |
| App fermée, double appui | Ligne sans cartes, ou en double | Ligne et demande de génération en un seul bloc | À tester |
| J0 d'avant Noël pas faits | 8 J0 passent en premier le 4 janvier : 12 h | Les faire pendant les vacances, ils comptent | Calcul |
| Taille de la sauvegarde | 626 → 645 Ko pour 150 cours et 900 J (limite 2 Mo) : pas un problème | – | Essai |

## 7. Exemple complet, à transformer en test

Deux semaines, 8 CM chacune, du lundi au jeudi. Y et Z sont d'avant Noël. O est un 2ᵉ chapitre commencé pendant l'heure de N. **D, H, K et Q sont en anatomie** (J0 de 2 h).

| Cours | J0 | J1 | J3 | J7 | J14 | J30 |
|---|---|---|---|---|---|---|
| Y | 14/12 | 15/12 | 4/01 | 8/01 | 15/01 | 31/01 |
| Z | 16/12 | 4/01 | 6/01 | 10/01 | 17/01 | 2/02 |
| A, B | 4/01 | 5/01 | 7/01 | 11/01 | 18/01 | 3/02 |
| C, **D** | 5/01 | 6/01 | 8/01 | 12/01 | 19/01 | 4/02 |
| E, F | 6/01 | 7/01 | 9/01 | 13/01 | 20/01 | 5/02 |
| G, **H** | 7/01 | 8/01 | 10/01 | 14/01 | 21/01 | 6/02 |
| I, J | 11/01 | 12/01 | 14/01 | 18/01 | 25/01 | 10/02 |
| **K**, L | 12/01 | 13/01 | 15/01 | 19/01 | 26/01 | 11/02 |
| M, N, O | 13/01 | 14/01 | 16/01 | 20/01 | 27/01 | 12/02 |
| P, **Q** | 14/01 | 15/01 | 17/01 | 21/01 | 28/01 | 13/02 |

Minutes de J prévues, CM de 2 h, avant l'adaptation au score :

| | Lun | Mar | Mer | Jeu | Ven | Sam | Dim | Total |
|---|---|---|---|---|---|---|---|---|
| Semaine 1 | 255 | 270 | 285 | 360 | 210 | 90 | 150 | 27 h |
| Semaine 2 | 300 | 390 | 450 | 510 | 210 | 135 | 150 | 35 h 45 |

**Hypothèses** : tous les J non cités ci-dessous sont faits à leur date. Les scores non cités sont entre 60 et 80, donc J normaux. Aucun temps réel n'est encore appris. Aucune carte à revoir hors des J.

**Cours A : un J raté, regroupé, puis un renfort de 20 min**
1. Mardi 5, J1 : 12 cartes maîtrisées sur 40 (30 %), ressenti 33. Score : 0,6 × 30 + 0,4 × 33 = 31,2, soit **31**.
2. Jeudi 7, J3 pas fait : « À rattraper ».
3. Lundi 11, le J7 arrive. Dernier travail il y a 6 jours : vert clair. Une seule séance, « J7, regroupé avec le J3 ». Score 31 : **J complet**, 60 × 1,25 = 75 min.
4. Finie à 0 h 30 dans la nuit de lundi à mardi : elle compte pour lundi. 26 sur 40 (65 %), ressenti 67. Score : 39 + 26,8 = 65,8, soit **66**. Vert foncé.
5. Renfort : 66 est entre 60 et 80, donc **20 min, en dernier**. Premier week-end 2 jours plus tard au moins, et avant le J14 du 18 : **samedi 16**.
6. Samedi 16, renfort fait : 30 sur 40 (75 %), ressenti gardé à 67. Score : 45 + 26,8 = 71,8, soit **72**. Le J14 du lundi 18 sera un J normal, 60 min.

**Cours C : un cours mal su, renfort de 30 min**
1. Mercredi 6, J1 : 20 sur 40 (50 %), ressenti 67. Score : 30 + 26,8 = 56,8, soit **57**.
2. J3 du 8 raté, regroupé avec le J7 du mardi 12. Score 57 : J complet, 75 min. 20 sur 40, ressenti 33. Score : 30 + 13,2 = 43,2, soit **43**.
3. Renfort de **30 min**, samedi 16, **classé avec les J du jour** : 43 est le score le plus bas, il passe en premier.
4. Après le renfort : 24 sur 40 (60 %), ressenti gardé à 33. Score : 36 + 13,2 = 49,2, soit **49**. Le J14 du mardi 19 sera un J complet, 75 min.

**Cours Y : un cours bien su, renfort de 10 min, puis J court.** Score de 72 avant. J7 du 8 raté, regroupé avec le J14 du vendredi 15 (J normal, 60 min). 34 sur 40 (85 %), ressenti 100. Score : 51 + 40 = **91**. Renfort de **10 min**, dimanche 17. Le J30 du 31 sera un **J court** : 75 × 0,75 = 56 min, plus les cartes de niveau 4.

**Cours D : un CM d'anatomie.** Mardi 5, avant 18 h 30 : J1 de A et de B, J0 de C (2 h 30) et le J éclair. De 19 h à 21 h, J0 de D. La fiche n'est pas publiée : aucune carte, ressenti 67, donc score **67** sur le ressenti seul.

**Jeudi 14 : une journée trop pleine**
- Scores : G 45, I 55, J 70, H 82. Durées : J7 de G complet, 75 min ; J3 de I complet, 56 min ; J3 de J normal, 45 min ; J7 de H court, 45 min (temps des cartes de niveau 4 non compté ici).
- Temps utile de 13 h à 18 h 30 : 330 × 0,87 = 287 min, moins 20 min de J éclair = 267 min. Le soir est pris par le J0 de Q.
- J0 de P et J1 de M, N, O : 180 min. Il reste 87 min.
- Le J7 de G passe. Il reste 12 min : I, J et H ne rentrent pas.

**Les jours suivants**

| Jour | J du jour | Rattrapage et renforts | Total |
|---|---|---|---|
| Vendredi 15 (dès 14 h) : 345 min utiles | 210 min. Il reste 135 min | I (56), puis J (45). Il reste 34 min : H (45) attend | 311 min, soit 5 h 11 |
| Samedi 16 : 360 min utiles | Renfort de C (30), puis M, N et O (135) | H (45), puis renfort de A (20) : 65 min sur 180 | 230 min, soit 3 h 50 |
| Dimanche 17 : 240 min utiles | Z, P et Q (150) | Renfort de Y (10) | 160 min, soit 2 h 40 |

H est fait avec 2 jours de retard, avant son J14 : il n'est pas « raté », donc pas de renfort.

**Le temps réel appris** (J1, même matière, durée de départ 30 min)
- Mesures de 14, 18 et 12 min : dès la 3ᵉ, la prévision passe de 30 à **14 min**.
- Puis 16 min, et 40 min avec l'app oubliée ouverte. Valeur du milieu de 12, 14, 16, 18 et 40 : **16 min**.
- Pour un cours long (départ 37 min 30) : 37,5 × 16 ÷ 30 = **20 min**.

**Autres cas à tester**
- A avec une note de QCM de 70 : 26 + 28 + 13,4 = 67,4, soit 67. Avec deux erreurs de colle : 57.
- J1 de B raté, regroupé avec le J3 le jeudi 7 : renfort le samedi 9.
- J3 fait en retard le lundi 11 avec le J1, J7 le mercredi 13 : pas de renfort.
- Renfort de C pas fait le week-end : il disparaît dans le J14 du mardi 19, sans en créer un autre.
- Limite de 3 h : quatre rattrapages de 60, 60, 45 et 30 min, dans cet ordre, avec 4 h libres. Les trois premiers passent (165 min), le quatrième ferait 195 : il attend. En pause pédagogique, les quatre passent.
- J en retard de 11 jours et J du jour moins maîtrisé : le retard passe d'abord. En retard de 10 jours : le J du jour passe d'abord.
- Score de 59,8 : affiché 60, J normal.

## 8. La simulation du semestre

200 semestres simulés par cas, carte par carte, avec les vraies règles de dates du site.

**Hypothèses**
- La simulation précédente, relancée, redonne exactement les mêmes chiffres : les comparaisons sont valables.
- 9 CM par semaine en janvier et février, puis 5. Environ 110 cours et 610 J, plus 8 CM d'avant Noël (J0 supposés faits). Environ 30 cartes affichées par CM.
- Pause pédagogique début mars. Fin à 21 h en janvier, puis 20 h 45. Samedi 6 h, dimanche 4 h.
- Sont retirés : tutorat (4 h 25 par semaine), rendez-vous (5 h, en janvier et février, sur les jours les moins chargés), J éclair, 15 min d'anatomie, trajet, cours de l'après-midi.
- Il reste **environ 28 h par semaine en janvier et février**, contre 37 h dans ma première simulation. Les J en demandent environ 55.

**Résultats** (entre parenthèses, le nombre de cours concernés : avec le regroupement, un cours = une séance)

| Cas | En attente fin février | Après la pause | Jamais faits | Cartes sues au 18 avril |
|---|---|---|---|---|
| Sans renfort, rattrapage 2 h | 164 (66) | 96 (39) | 49 (24) | 86,8 % |
| Version précédente (renfort en dernier, 2 h) | 164 (66) | 96 (39) | 49 (24) | 88,3 % |
| Version précédente avec 3 h | 140 (62) | 80 (33) | 14 (11) | 88,3 % |
| Mes nouvelles règles, à la lettre | 125 (63) | 104 (44) | 5 (4) | 86,1 % |
| **Mes règles avec les 2 corrections [proposé]** | **129 (62)** | **64 (31)** | **8 (7)** | **89,1 %** |

Avec les corrections, si mon temps réel n'est pas celui du cahier (et que le site l'apprend) :

| Mon temps réel | En attente fin février | Après la pause | Jamais faits | Cartes sues |
|---|---|---|---|---|
| 25 % plus court | 91 | 21 | 1 | 90,5 % |
| 25 % plus long | 174 | 113 | 65 | 82,4 % |

Pour mémoire, l'ancien cas « J plus courts par principe » donnait 107, 40 et 2, avec 90,3 % de cartes sues. Il supposait des J vraiment plus courts : ce n'est plus une règle, seulement ce qui arrivera si mes mesures le montrent.

**Chaque règle, jugée séparément**

| Règle | Effet | Verdict |
|---|---|---|
| 1. Renfort de 30 min classé avec les J | Presque neutre en général. Avec une mémoire plus faible : 1,6 point de cartes sues en plus, contre 5 J jamais faits de plus | À garder |
| 2. Temps réel appris | Erreur de prévision divisée par presque deux si je vais 25 % plus vite (de 52 % à environ 30 %). Si je vais plus lentement : 22 J finissent après l'heure prévue, au lieu de 31 | À garder, avec 3 mesures |
| 3. Contenu selon le score | Fin février : 11 J de moins en attente. Après la pause : 17 de moins. Jamais faits : 5 de moins | À garder |
| 3. J court limité aux niveaux 1 à 3 | **2,4 points de cartes sues en moins**, et 4,5 avec une mémoire plus faible. Gain : seulement 4 J en attente de moins fin février | **À corriger : toutes les cartes, moitié moins de questions** |
| 4. Rattrapage de 3 h au lieu de 2 h | Fin février : environ 25 J de moins en attente. Jamais faits : 7 de moins. Sans aucune limite : 8 de moins fin février, mais 5 de plus jamais faits | À garder |
| 4. J du jour avant les retards récents | Aucune différence mesurable | À garder |
| 4. Limite de 3 h pendant la pause aussi | **Après la pause : 109 J en attente au lieu de 64.** Pause en avril : 20 au lieu de 1, et 7 jamais faits au lieu de 1 | **À corriger : pas de limite pendant la pause, sauf l'heure de fin** |

**D'autres situations, avec les corrections**

| Cas | En attente fin février | Après la pause | Jamais faits | Cartes sues |
|---|---|---|---|---|
| Pause à la mi-avril | 129 | 1 | 1 | 89,5 % |
| Week-end à 4 h + 3 h | 167 | 85 | 17 | 87,4 % |
| Sans les rendez-vous | 101 | 43 | 9 | 90,6 % |
| 9 CM par semaine jusqu'en avril | 129 | 65 | 124 | 74,7 % |

**À retenir**
- Le dernier cas est le vrai danger : si mars et avril restent à 9 CM par semaine, il faudra les allègements de l'étape 13.
- Les renforts coûtent environ 10 h sur le semestre. Environ 92 créés et 40 faits. Les autres disparaissent dans le J suivant ou restent en attente au 18 avril.
- Les tours ajoutent environ 19 % au temps passé sur les cartes : une ou deux minutes par J.
- Garder environ 45 min par jour pour les cartes à revoir hors des J. À 20 min, les cartes sues tombaient à 71 % (essai de la version précédente).
- **Les J0** : 12 jours sur le semestre, les J0 seuls dépassent le temps disponible, surtout les jours à 3 CM. Mettre les rendez-vous un autre jour.

**Limites**
- Ce sont des estimations. Les écarts entre cas sont plus sûrs que les nombres eux-mêmes. Marge sur un écart : environ 1 J, et 0,3 point de cartes sues.
- Le modèle ne suit que les cartes. Il ne voit ni le bénéfice des questions en plus d'un J complet, ni la perte due aux questions en moins d'un J court. Le J complet coûte environ 6 h de plus sur le semestre : je le garde, car c'est du temps mis sur les cours mal sus.
- Le temps réel est tiré au hasard autour du cahier, faute de vraies mesures.

## 9. Ce que mes décisions changent dans le cahier

| Section | Le cahier dit | Devient |
|---|---|---|
| 10.1, 6.5 bis | Une ligne par partie | Une ligne par CM, même à l'intérieur d'une partie |
| 10.1 | Chapitre en texte libre | Choix dans une liste, pages proposées |
| 10.5 (contrôle de charge, proposition 2), 10.3 | Regrouper les J de parties différentes d'un chapitre | Supprimé |
| 10.2, 10.1 bis | J pas fait reporté au prochain créneau, ou suite décalée | Dates fixes, regroupement, puis renfort |
| 10.1 bis, 10.5, 10.5 bis, 10.5 ter | Quatre ordres différents pour les retards | L'ordre du point 3.5 partout |
| 10.1 bis, 10.5 bis, 10.5 ter | Environ 2 h de rattrapage par jour | 3 h, dans le temps qui reste, sans limite pendant la pause |
| 10.4 | Contenu selon le score réservé à l'agenda adaptatif (étape 14 bis) | Dès l'étape 12, sans toucher aux dates |
| 10.4 | Renforcé sous 40 et de 40 à 60 ; allégé de 80 à 90 | Complet sous 60, court dès 80. Un J n'est jamais supprimé avant l'étape 14 bis |
| 10.4 | J allégé : cartes de niveau 1 à 3 | Toutes les cartes, moitié moins de questions [proposé] |
| 10.5 (contrôle de charge, propositions 1 et 5) | Alléger les J de score 80 ou plus ; réduire les durées de départ | Supprimées : déjà fait par le contenu et le temps réel. Sinon, le gain serait compté deux fois |
| 10.5 | Durées ajustées selon le temps passé, sans règle précise | La règle du point 3.10 |
| 10.5 | Tolérance d'un jour avant à deux jours après | Pas pour le J0 |
| 10.5 ter | Peut alléger tous les J gardés | Jamais le J0 |
| 10.4 | Un J0 en période de révision finale rejoint le « dernier tour » | Le J0 d'un CM d'avant le 19 avril reste un J0, en premier |
| 10.4, 10.5 | Sous 40 : J de rattrapage dès le lendemain (45 min) | À l'étape 14 bis, il remplace le renfort. Jamais les deux sur une ligne |
| 10.5 | J0 de 1 h 30, plus ou moins selon la longueur | 2 h fixes en anatomie. Ailleurs, selon la durée du CM : 1 h × 0,6 (J0 de 54 min), 2 h × 1, plus de 2 h × 1,25 (décision du 24/12/2026) |
| 10.5, 13.2 | Fin à 20 h 45, mêmes horaires toute l'année | Horaires avec une date de début |
| 9.7 | J éclair au dernier créneau | Avant 18 h 30 les jours de J0 d'anatomie |
| 5.3 | Saisie jusqu'à minuit | Jusqu'à 4 h, comme le reste du site |
| 2.3 bis, point 8 | Les cartes d'une ligne supprimée partent avec elle | Mises en sommeil, jamais effacées |
| 10.4 | Score du chapitre = moyenne des parties | Moyenne des lignes |
| Nouveau | – | J de renfort, 15 min d'anatomie |

## 10. Le plan de code

Même organisation que l'étape 10 : calculs purs dans `src/domain/`, un seul service qui écrit, écrans dans `src/ui/`. Chaque piège du point 6 a d'abord son test.

### Livraison 1 : le tableau (à viser avant le 4 janvier)
**Contenu**
- lignes, pages proposées, deuxième chapitre, cours passés, fiche principale en biostatistique ;
- fiche remplacée après la création de la ligne (point 3.11) ;
- dates des J, « fait » ou « pas fait », ressenti, photo `f` ;
- score calculé, sans écran dédié : l'ordre et la taille du renfort en ont besoin ;
- regroupement, renfort, ordre, « À rattraper » et « Plus tard », heures de début et de fin des révisions ;
- contenu de chaque J (court, normal, complet) affiché avec sa durée ;
- génération par pages, le cours du jour d'abord ;
- suppression et restauration, garde-fou des lignes et des J ;
- « Simuler une date » étendue aux J et aux renforts, toujours en lecture seule.

**Tests**
- l'exemple du point 7, date par date ;
- la règle de date du renfort (essai : 180 000 cas au hasard, aucun faux) ;
- le semestre entier (environ 110 cours, 610 J), avec la taille de la sauvegarde ;
- des scénarios au hasard : ajouts, corrections, suppressions, restaurations, fermetures, pannes d'écriture, deux appareils, vacances changées, fiche 2026-2027 arrivée après le CM (même découpage, autre découpage, partie 1 seule, numéro décalé), fiche principale changée.

À chaque pas d'un scénario : aucun J perdu ni en double ; J0 jamais regroupé ; un renfort au plus par ligne ; rien pendant les vacances ni à partir du 19 avril ; aucune sauvegarde bloquée ; mêmes résultats après une réouverture ; jamais plus de 3 h de rattrapage hors pause ; aucun rattrapage proposé au-delà de l'heure de fin ; J0 et J1 jamais raccourcis.

### Livraison 2 : saisie, score, couleurs
**Contenu**
- « Commencer » un J ou un renfort, avec ses tâches, ses tours et la validation automatique ;
- contenu du J appliqué aux cartes et aux questions, fixé au départ ;
- renforts de 10 et 20 min au chronomètre ;
- mesure du temps réel, correction par « − » et « + », prévision ;
- saisie du soir ;
- score affiché et couleurs ;
- réglages des durées et des seuils.

**Tests** : tous les cas du score, les limites des couleurs (2 et 3, 5 et 6, 10 et 11, 20 et 21 jours), « Terminer » à chaque moment, seuils du contenu (59,4 ; 59,5 ; 79,4 ; 79,5), score qui change pendant un J, prévision avec 2 puis 3 mesures, mesure fausse, arrivée des questions, relecture hors de l'app, app fermée entre la dernière carte et le ressenti, deux CM de la même partie le même jour.

### Livraison 3 : anatomie
**Contenu**
- **Réduite aux 15 min d'anatomie** (décision du 24/12/2026). « Importer ma fiche » et les cartes provisoires passent en priorité 3 : rien n'en est codé, la ligne « fiche en attente » suffit d'ici là ;
- 15 min d'anatomie : cartes à revoir des 3 anatomies, mélangées, au chronomètre, une fois par jour. Pas de ligne s'il n'y a rien à revoir, ni un jour où un J0 d'anatomie est à faire ou a été fait, ni le jour d'un CM d'anatomie (« Relire le CM d'anatomie », section 10.5). Les cartes d'un cours n'y sont pas si son J tombe aujourd'hui, si c'est un J1, ou si un J de ce cours a été fait aujourd'hui ; celles d'un J en retard (J3 ou plus) y sont, même s'il est dans « Plus tard ». Durée réglable, 0 pour désactiver.

**Tests** : 15 min absentes les jours de J0 d'anatomie, fin au chronomètre, reprise, séance de la veille, une fois par jour, temps qui reste sans double compte. Avec la priorité 3 : envoi coupé puis repris, un seul appel à Gemini, cartes provisoires archivées et jamais effacées.

La livraison 1 marche sans les deux autres : lignes « fiche en attente » et J0 de 2 h y sont déjà.

## 11. Ce que je vérifierai sur l'iPad

Les noms des boutons peuvent encore changer.

**Livraison 1**
1. Ajouter un cours du 14 et un du 16 décembre : comparer avec Y et Z.
2. Ajouter un CM : les pages sont déjà proposées, je n'ai rien tapé.
3. Ajouter le CM suivant du même chapitre : il propose les pages d'après, sur une autre ligne.
4. Ajouter un deuxième chapitre, puis l'ignorer sur un autre cours.
5. Ajouter un cours de biostatistique sans fiche principale : elle est demandée avant les flashcards.
6. Fermer l'app juste après un ajout, puis la rouvrir : un seul cours, la préparation reprend.
7. Avec « Simuler une date », aller au 7, au 11, au 14 puis au 16 janvier : retards, regroupement, ordre. C'est en lecture seule, donc sans risque.
8. Changer mon heure de fin pour qu'il reste peu de temps : les J en retard passent sous « Plus tard », les J du jour restent.
9. Supprimer un cours, le restaurer : J et cartes reviennent.

**Livraison 2**
1. Faire un J avec des cartes ratées : il ne se coche qu'à la fin des tours, puis demande le ressenti.
2. Rater un J, faire le suivant : le renfort apparaît avec sa date et sa durée.
3. Recalculer un score à la main.
4. Simuler 3, 6, 11 puis 21 jours plus tard : la couleur change à chaque fois.
5. Comparer un J d'un cours sous 60 et d'un cours à 80 ou plus : « complet » et « court », avec leur durée.
6. Après 3 J du même rang dans la même matière : la durée affichée devient « ton temps réel ».

**Livraison 3**
1. Un jour sans CM d'anatomie : la ligne de 15 min apparaît.

## 12. Ce qui reste ouvert

**Les deux corrections proposées**, appliquées sauf avis contraire :
1. J court : toutes les cartes et moitié moins de questions, au lieu des cartes de niveau 1 à 3 seulement.
2. Pause pédagogique : pas de limite de 3 h, seulement mon heure de fin.

Pour l'étape 13, il faudra :
- prévoir quoi alléger si mars et avril restent à 9 CM par semaine (124 J jamais faits dans la simulation) ;
- les dates de la pause pédagogique ;
- les horaires à partir de février, et ceux du week-end si 6 h + 4 h est trop ;
- les rendez-vous dans Google Agenda, trajet compris. Le site les évitera tout seul : ne pas retirer en plus 5 h par semaine, sinon ils compteraient deux fois.
