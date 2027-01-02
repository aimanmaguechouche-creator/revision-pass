# Faire des QCM, dans l'onglet et dans les J (étape 7)

Écrit le 1ᵉʳ janvier 2027. Branche `claude/wizardly-clarke-g76pjj`. La lecture des PDF est dans [etape-6-annales.md](etape-6-annales.md).

## Ce que ça fait

- **Onglet QCM** : un bloc par chapitre (ou par document), une petite fenêtre, une séance en plein écran, la note sur 20, la correction. Les écrans de l'étape 6 sont derrière « Options » (`#/qcm/options`).
- **Dans les J** : après les cartes, des QCM choisis par le site, puis le ressenti. Leur note entre dans le score du cours.
- **Place dans le cours** : Gemini dit à quelle page de la fiche se rapporte chaque question. Une question peut alors tomber dès que ses pages sont vues.

## Format des données et retour en arrière

**Rien d'existant n'a changé de format, et la version de la base est la même.** Ajouts seulement : le magasin `reponses` (vide avant), `qs` et `cf` dans une séance de J, `q: true` et `n` dans un J, `pl` dans une question, `placerQuestions` dans le réglage `fonctions`. On peut revenir à la version d'avant ; finir d'abord le J en cours, car l'ancienne version ne connaît pas ses QCM. Les réponses restent gardées, sans être montrées.

## Détail technique

| Sujet | Fichiers |
|---|---|
| Barème, notes, séances, « à refaire » (calculs) | `src/domain/reponses.ts` |
| Le seul qui écrit `reponses` (avec `qcmDuJ.ts`, dans le même bloc que le J) | `src/services/reponses.ts` |
| Onglet et fenêtre ; séance, correction, bilan ; images ; partage | `src/ui/{ongletQcm,seanceQcm,imagesQcm,partageQuestion}.ts` |
| Où est une question, est-elle possible (deux fonctions, pas une de plus) | `placeDe`, `estPossible` (`src/domain/placeQuestion.ts`) |
| Combien de questions dans un J, et lesquelles | `src/domain/choixJ.ts`, `src/services/choixQcm.ts` |
| Début, fin, « Pas encore vu », temps de correction des QCM d'un J | `src/services/qcmDuJ.ts`, `avecQcm` et `finirQcm` de `src/services/revision.ts` |
| Demande à Gemini, réponse refusée, page retrouvée (calculs) | `src/domain/placeCours.ts` |
| Quoi placer, dans quel ordre, arrêt et reprise | `src/services/placeur.ts`, appelé par `tourner` de `src/services/annales.ts` |

Règles à ne pas casser :
- **Note** : toujours d'après `rep` (les lettres à cocher), jamais d'après VRAI ou FAUX. Calcul en entiers. Recalculée si `rep` change : « Corriger la réponse » (`src/ui/reponseQuestion.ts`, dans la correction et dans « Options ») ou relecture du corrigé. Recalculée aussi si le type de la question change (`typeCorrige`). Le score écrit dans un J déjà fait, lui, n'est pas réécrit.
- **« Choisir mes questions »** (02/01/2027, `listeQuestions` de `src/ui/ongletQcm.ts`) : dans la fenêtre habituelle, qui s'ouvre toujours en premier. Questions par année, seulement celles qui ont une réponse ; la séance prend celles touchées, dans l'ordre de la liste. Les J n'en tiennent pas compte : le site choisit.
- **« Reprendre »** : montré seulement dans la matière de la séance ; à l'ouverture de l'app, l'onglet s'ouvre donc sur cette matière.
- **Écrire d'abord, montrer ensuite** : une case n'est affichée cochée qu'une fois enregistrée. Une réponse refaite s'ajoute, elle n'en efface aucune.
- **Réponse obligatoire** (02/01/2027) : sans case cochée, `valider` refuse, et « Voir la réponse » et « Valider » sont grisés. Une question sans case ne compte jamais (ni faite, ni 0). « Valider » passe à la suivante quand la correction est à la fin, et la montre quand elle est après chaque question. Plus de bouton « Passer ».
- **Titres** : `titreCourt` (`src/domain/fiches.ts`) retire le nom du module d'anatomie abdomen à l'affichage seulement. Le titre enregistré ne change jamais : il relie les questions à leur chapitre.
- **Taille** (`src/ui/ajusterQcm.ts`, bloc « .qcm » de `src/ecrans.css`) : question et correction tiennent sans défiler, le plus grand possible, en plein écran ou non. L'écran est mesuré après chaque dessin, l'arrivée d'une image et chaque changement de place. `--q` : textes et espaces (1 = la référence d'Aiman : plein écran, cinq propositions courtes ; ne pas l'agrandir). `--t` : images. Planchers : 14 px pour une proposition, 13 px pour une explication, 44 px pour une zone de toucher ; en dessous, l'écran défile, les boutons à la suite (fixés en bas, ils recouvraient la dernière proposition).
- **Image** : réduite pour tenir, agrandie au toucher (`agrandir`). Question en image : les cases A à E sont sur une ligne. Mesurer hors du rappel de `ResizeObserver` (image suivante), sinon le navigateur signale une boucle.
- Une séance de QCM n'est **jamais** dans le magasin `seances` : les flashcards le relisent en entier.

### Dans les J
- Le jeu (`qs`) est fixé au départ. « Terminer » les QCM écrit la séance, les réponses et le J **dans un seul bloc**. Sans question possible, ou pour un J commencé avant l'étape 7 : la dernière carte finit le J, comme avant.
- Nombre (`combienDe`) : une fois et demie en BioCell, en reproduction, dans les trois anatomies et pour tout chapitre dont le titre contient « enzymolog » (`avecPlus`), arrondi au plus proche, puis borné à 30 au lieu de 20. Il est toujours calculé sur la durée réglée (`dureeDe`), jamais sur la durée prévue : sinon les deux tourneraient en rond.
- Durée prévue de ces J (`dureeAvecQcm`, 02/01/2027) : cartes, relecture, questions vraiment disponibles au rythme du concours avec 1 min de correction, à 5 min près, jamais sous la durée réglée. J0, renforts et autres matières : durée réglée. Une seule porte, `dureeDuJ` (`src/services/tableau.ts`), pour la liste du jour, le plan jusqu'en avril, l'agenda, les jours de repos et ce qui attend ; toute nouvelle durée de J doit y passer.
- Cette durée est fixée au départ de la séance et écrite dans `prev` du J (même champ, même format). Un J dont aucune question n'a été faite écrit la durée d'un J sans questions. Après 3 J mesurés, mes temps réels la corrigent comme avant : ils peuvent alors passer sous la durée réglée.
- Limites : un J lointain compte les questions jamais faites aujourd'hui, donc sa durée peut baisser en approchant ; un J prévu depuis l'emploi du temps garde la durée réglée tant que le cours n'est pas ajouté ; l'alerte de retard du dimanche compare des durées réglées.
- Le choix des questions ne change ni les dates ni l'ordre des J. Dans les matières ci-dessus, leur nombre change la durée, donc les heures, et un J peut passer à un autre jour faute de place ; ailleurs, le plan ne dépend pas des questions. Le score, lui, décide depuis l'étape 12 du contenu des J et de la taille des renforts : la note des QCM y compte donc.
- « J restants » : toujours par l'état de la ligne, jamais « J30 est le dernier ». Une ligne d'anatomie sans fiche n'en a aucun.
- `ChoixQcm` garde ses calculs en mémoire ; ce qui dépend des J faits est à part (`selon`), car le plan suppose des J « faits » pour calculer demain.

### Place dans le cours
- `pl` : `par` (`gemini` ou `moi`), `page`, `fin`. `page: null` : Gemini n'était pas sûr ; redemandé seulement si la fiche a de nouvelles pages lisibles (`vus`).
- Seul `src/services/annales.ts` écrit `pl`. `relue` (`src/domain/questions.ts`) le garde à la relecture du PDF.
- Un envoi : 25 questions au plus, du même chapitre et de la même partie, avec les seules pages de cette partie, numérotées par leur rang dans le chapitre.
- Même boucle que la lecture des PDF, qui passe d'abord : les deux ne tournent jamais ensemble. Modèle rapide, priorité 4, jamais la clé payante.
- Quota épuisé : tout s'arrête une heure. Réponse refusée : ce lot attend 1 h, puis 2 h, jusqu'à 32 h.

Tests : `tests/{reponses,seanceQcm,choixJ,qcmDuJ,placeQcm}.test.ts`, `e2e/{repondreQcm,qcmDuJ,placeQcm,qcm,tailleQcm}.spec.ts`. Aides : `tests/aides/{qcm,qcmPage,site}.ts`.

## Bugs rencontrés et leur cause

| Bug | Cause | Test |
|---|---|---|
| Question classée dans deux chapitres : proposée dans un seul | `aussi` n'était pas lu par `ChoixQcm` | `tests/placeQcm.test.ts` |
| Version de test : deux chapitres en échec revenaient à chaque toucher | ils passaient toujours devant ; maintenant après les autres (`apres`) | `tests/placeQcm.test.ts` |
| QCM d'un J fermés tout seuls, questions perdues pour ce J | démarrage coupé par iPadOS : les séances pas encore lues semblaient ne plus exister ; `ranger` attend tout | `tests/qcmDuJ.test.ts` |
| Séance de QCM écrasée par une neuve | « Commencer » avant que les réponses soient lues ; refusé et dit à l'écran (`PAS_LUES`) | `tests/seanceQcm.test.ts` |
| Temps d'une séance compté dans la suivante | réserve commune à toutes ; `entrer` la vide en changeant de séance | `tests/seanceQcm.test.ts` |
| Ma page corrigée perdue si une relecture de PDF finissait au même instant | `enregistrer` ne reprenait que mon chapitre | `tests/placeQcm.test.ts` |
| Onglet Agenda trois fois plus lent juste après l'ouverture | le plan n'est pas gardé tant que les questions ne sont pas lues, donc refait à chaque dessin ; `provisoire` (`src/services/tableau.ts`) le garde en mémoire, sans rien écrire | `tests/journees.test.ts`, `e2e/agenda.spec.ts` |
| Vérification GitHub en échec le 02/01 : ouverture de l'Agenda en 517 ms (limite 500) | défaut ancien (375 à 454 ms les fois d'avant) : la semaine était calculée 4 fois à l'ouverture, dont une pour placer la Grille, et le Planning se redessinait à chaque annonce du démarrage. Un seul dessin par image (`parImage`, `src/ui/redessin.ts`), la Grille se place sans recalcul, cours triés et temps réels lus une seule fois par changement (`src/services/tableau.ts`) | `tests/redessin.test.ts`, `e2e/agenda.spec.ts` |
| Question trop grande : il fallait défiler jusqu'à « Valider » (iPad, 02/01) | tailles fixes, et cinq lignes toutes aussi hautes que la plus longue (`1fr`) ; la taille est maintenant calculée | `e2e/tailleQcm.spec.ts` |
| Test `e2e/qcm.spec.ts` parfois en échec, machine chargée | le panneau de sauvegarde se redessine pendant le toucher sur « Fermer » ; l'aide de test touche encore | le même |

## Laissé exprès

- **« Ajouter une capture »** et **« + Carnet »** : pas dans l'étape (étapes suivantes).
- **Correction après chaque question** : pas proposée dans un J ; « Voir la réponse » l'est, question par question.
- **Partie d'annale absente de ma fiche** : question possible seulement quand le chapitre n'a plus de CM depuis 14 jours.
- **« Pas encore vu »** : la question revient au prochain CM commencé de ce chapitre, ou 14 jours après le dernier.
- **Ma page choisie, disparue de la fiche** : jamais redemandée à Gemini ; l'écran le dit, « Choisir la page » la remet.
- **Question entièrement en image, sans texte lu** : jamais envoyée à Gemini, donc sans place.
- **Le contenu n'est pas vérifié** : le site refuse une page impossible, pas une page plausible mais fausse ; d'où « − » et « + ».
