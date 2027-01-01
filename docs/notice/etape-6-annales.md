# Annales SupMédical et onglet QCM provisoire (étape 6, livraison 1)

Écrit le 1ᵉʳ janvier 2027. Branche `claude/clever-rubin-c9ain8`. Cahier : sections 6.1 bis, 8.2 à 8.4 (la décision du 01/01/2027, en tête de 8.3 bis, l'emporte).

## Ce que ça fait

Le site lit les annales classées du dossier « ACC » de chaque matière (un sujet et un corrigé par chapitre) et en tire les questions : année, numéro, énoncé, cinq propositions, réponses, justifications, figures. L'onglet QCM les montre, sans permettre d'y répondre : c'est un écran de contrôle, que l'étape 7 remplacera.

- Rien avant 2021, sauf biostatistique et biophysique (jusqu'à 2011).
- Une page tapée n'est jamais envoyée à Gemini. Une page scannée est lue par un modèle rapide, et ses questions sont « à vérifier ».
- Biostatistique et biophysique : la question est montrée en image, découpée dans le PDF. Ailleurs : du texte, avec la figure en image ; en cas de doute, toute la question en image.
- Version de test : seulement les chapitres que l'on ouvre. Version stable : tout, peu à peu, dans l'ordre chapitre ouvert, tableau de suivi, deux semaines à venir, le reste.
- Pas lus ici : CAPEC (étape 8), QCM sup, Séances, examens blancs (EBC).

## Format des données et retour en arrière

**Aucun changement de version de la base** : on peut revenir à la version d'avant sans risque (elle relirait simplement les chapitres avec ses propres règles). Le magasin « questions » existait déjà, vide. Il reçoit trois sortes de lignes, reconnues par `k` :

| `k` | Identifiant | Contenu |
|---|---|---|
| `q` | `<matière>:<année>[-<variante>]:<numéro>` | une question |
| `c` | `chapitre:<matière>:<titre>` | un chapitre : fichiers et versions lus, avis, mon choix de fiche (`lien`) |
| `f` | `fichier:<id Drive>` | les réponses de Gemini pour les pages scannées, page par page |

Une version d'avant les garde et les sauvegarde sans les lire. Les images sont dans `cache-images` (recréables, jamais sauvegardées).

## Détail technique

| Sujet | Fichier |
|---|---|
| Lire une page : lignes, bandeaux d'année, questions, grille, VRAI/FAUX, figures | `src/domain/annales.ts` (calculs purs, sur des textes placés) |
| Question enregistrée, réédition, lien avec les fiches, paires sujet/corrigé, ordre | `src/domain/questions.ts` |
| Pages scannées : consigne, réponse vérifiée | `src/domain/scanAnnales.ts` |
| Quoi lire et quand ; **seul à écrire « questions »** | `src/services/annales.ts` |
| Branchement au site, images | `src/services/qcm.ts` |
| Textes et images d'une page, découpe sans filigrane | `src/services/pdf.ts` (`lirePageAnnale`, `dessinerZone`, `sansImages`) |
| Reconnaître le dossier « ACC » | `src/domain/rangement.ts` (`annale`, `RAISON_ANNALES`) |
| Écran | `src/ui/qcm.ts` ; CSS à la fin de `src/ecrans.css` (classes `qcm-`) |

### Règles à ne pas casser

- L'identifiant d'une question ne change jamais : l'étape 7 y accrochera mes réponses. Une question n'est jamais supprimée, même si une réédition ne l'a plus.
- Une édition plus ancienne ou une lecture plus pauvre n'écrase jamais mieux. Un scan ne remplace une lecture du texte que s'il apporte des réponses qui manquaient, ou si c'est une édition plus récente qui dit autre chose : la question est alors « à vérifier » (`relue`, `questions.ts`).
- Les places des images viennent toujours de la dernière lecture du même fichier (`placesDe`). Question absente d'un PDF remplacé : texte et réponses gardés, images retirées, signalée (`DISPARUE`).
- Page que Gemini lit mal deux fois : laissée (`illisible`), dite à l'écran, renvoyée seulement par « Renvoyer ces pages à Gemini ».
- Un chapitre est écrit en un seul bloc, à la fin. App fermée avant : il est relu en entier ; après : jamais.
- Une réponse de Gemini est enregistrée dès qu'elle arrive : une page n'est jamais payée deux fois.
- Le détail (VRAI/FAUX) l'emporte sur la grille quand il est complet, sinon la grille ; s'ils se contredisent, la question est signalée, jamais corrigée en silence (`assembler`, décision du 01/01/2027, à l'inverse de la première version). Détail complet où tout est FAUX : aucune réponse à en tirer, la grille est gardée, signalé aussi.
- Les propositions à l'écran viennent de `itemsMontres` (`questions.ts`), calcul pur : question en image, toujours cinq ; fond vert sur les bonnes, jamais de rouge. Sans corrigé détaillé, VRAI et FAUX sont déduits de la réponse ; pour un patron (propositions 1 à 5), la lettre A à D dit lesquelles sont justes, « E » (autre combinaison) ne le dit pas : rien n'est alors affirmé.
- Le lien avec une fiche est calculé (un seul titre identique), jamais écrit ; seul mon choix l'est.
- Pour relire tous les chapitres après une amélioration : augmenter `REGLES_ANNALES` (2 depuis les corrections du 01/01/2027). Les chapitres déjà lus sont alors relus tout seuls, une fois, même en version de test (`relire`, avec une session Google), éditions d'avant comprises : chacune garde son propre numéro de règles (`PaireLue.regles`). `REGLES` (`src/services/rangement.ts`) ne sert qu'au classement des fichiers.
- Tout texte passe par `h()`, jamais en HTML.

### Pièges

- `demarrerQcm` (`src/main.ts`) est lancé sans être attendu : la sauvegarde ne doit jamais attendre les annales. L'attendre retardait le premier appel au Drive et rendait un test de `e2e/planning.spec.ts` instable.
- Le filigrane est une image, parfois par-dessus une figure : reconnu parce qu'il revient à la même place d'une page à l'autre. Certains PDF posent sous lui un rectangle gris à moitié transparent, à retirer aussi.
- Une grille peut avoir deux années dans la même cellule : les morceaux gardent leur vraie place (`Cellule.m`).
- Une même année peut avoir plusieurs examens (mai et juin, seconde édition, annulée, PACES) : c'est la variante. « 2021 PACES » est lue et montrée à part.
- Avant 2020 environ, il n'y a pas de corrigé détaillé : la grille seule. Ce n'est pas un défaut.
- Une image est découpée dans la version du PDF qui a été lue ; sur une autre version, elle est refusée (`FichierChange`) jusqu'à la relecture.

### Tests

- `tests/annales.test.ts`, `tests/questions.test.ts` : pages inventées (`tests/aides/pagesAnnales.ts`).
- `tests-prives/annales.test.ts` : vrais PDF ; réponses attendues dans `annales.json` du dépôt privé. Comprend la lecture coupée puis reprise et les découpes sans filigrane.
- `e2e/qcm.spec.ts` : l'écran, avec des annales inventées ; un appel à Gemini y fait échouer le test.

## Bugs rencontrés pendant le code

| Défaut | Cause | Test |
|---|---|---|
| Grille de biostatistique décalée | deux années dans la même cellule | « grille aux colonnes serrées » |
| Les VRAI/FAUX d'une question écrasaient ceux d'avant | question du corrigé absente du sujet | « question du corrigé absente du sujet » |
| Corrigé coupé au milieu d'un calcul | un nombre seul, en bas d'une fraction, pris pour un titre | « nombre seul dans une formule du corrigé » |
| Fond gris sur toutes les images de biophysique | rectangle transparent resté sans l'image du filigrane | « voile gris posé sous le filigrane » |
| Chapitre relu sans fin | corrigé refusé (autre titre) pas retenu | « corrigé d’un autre chapitre malgré un nom proche » |
| Nouvelle édition scannée ignorée : l'ancienne réponse restait, sans rien dire | un scan n'écrasait jamais une lecture du texte | « édition plus récente avec un corrigé scanné » |
| Réponses jamais ajoutées quand le corrigé scanné est lu après le sujet | même règle trop large | « corrigé scanné lu après le sujet tapé » |
| Image d'une autre question après le remplacement d'un PDF | place relevée dans l'ancienne version gardée | « même PDF remplacé » |
| Une page scannée illisible renvoyée à Gemini chaque heure, et les suivantes jamais lues | échec gardé en mémoire seulement | « page que Gemini n'arrive pas à lire » |
| Grille scannée refusée en entier pour une question annulée | seules des lettres étaient acceptées | « case « annulée » ou vide » |
| Pages en attente d'une édition d'avant jamais reprises | attente notée seulement pour la dernière édition | « édition d'avant avec des pages scannées en attente » |

### Après les tests sur l'iPad (01/01/2027)

| Défaut | Cause | Test |
|---|---|---|
| Ligne « B. VRAI, A. FAUX et E. FAUX : … » : explication coupée pour tous sauf le dernier | chaque item avait sa copie de la première ligne, la suite n'allait qu'au dernier | « ligne qui groupe des items » ; vrai PDF : `partages` dans `annales.json` |
| Réponse de la grille gardée alors que le détail, complet, dit autre chose | règle d'origine, changée | « le détail complet fait foi », « détail incomplet » |
| Question en image sans ses propositions | montrées seulement s'il y avait une explication | « question en image : toujours cinq » |
| Pas de fond vert pour les propositions 1 à 5 | la réponse est une lettre, comparée aux chiffres | « propositions 1 à 5 : vert sur les VRAI » |
| Une édition d'avant n'aurait pas été relue après la nouvelle | un seul numéro de règles pour tout le chapitre | « édition d'avant : relue aussi » |

## Laissé exprès

- **Scan jamais essayé avec le vrai Gemini** : aucun des fichiers fournis n'est scanné. Prouvé seulement avec des réponses simulées.
- **Écran provisoire** : chapitre et question ouverts ne sont pas dans l'adresse, donc oubliés quand l'app est fermée. Refait à l'étape 7.
- **Consignes et formulaire** du sujet : leur page est notée (`consignes`, `formulaire`), pas encore montrée. Utile à l'étape 7.
- **Ordre de lecture d'un chapitre jamais ouvert** : d'après le nom de son fichier, le vrai titre n'étant connu qu'après lecture.
- **Un scan qui contient une petite faute de recopie**, dans une édition plus récente, remplace le texte d'avant ; c'est pourquoi la question est dite « à vérifier ».
