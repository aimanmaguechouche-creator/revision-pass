# Annales, QCM sup, colles et EBC SupMédical, onglet QCM provisoire (étape 6)

**Depuis l'étape 7**, les écrans décrits ici sont derrière « Options » de l'onglet QCM (`#/qcm/options`) ; faire des QCM : [etape-7-qcm.md](etape-7-qcm.md).

Écrit le 1ᵉʳ janvier 2027 (livraison 1 : annales ; livraison 2 : QE, Séances, colles, EBC). Branche `claude/clever-rubin-c9ain8`. Cahier : sections 6.1 à 6.3, 8.2 à 8.4, 8.9 (la décision du 01/01/2027, en tête de 8.3 bis, l'emporte).

## Ce que ça fait

Le site lit quatre sortes de documents, montrés dans quatre listes : **Annales**, **QCM sup** (Séances et QE), **Colles**, **EBC**. Les annales d'abord ; les trois autres ont leur partie, « QE, Séances, colles, EBC », plus bas.

Le site lit les annales classées du dossier « ACC » de chaque matière (un sujet et un corrigé par chapitre) et en tire les questions : année, numéro, énoncé, cinq propositions, réponses, justifications, figures. L'onglet QCM les montre, sans permettre d'y répondre : c'est un écran de contrôle, que l'étape 7 remplacera.

- Rien avant 2021, sauf biostatistique et biophysique (jusqu'à 2011).
- Une page tapée n'est jamais envoyée à Gemini, sauf pour retrouver une réponse que le corrigé ne donne pas en clair (voir « D'où vient la réponse »). Une page scannée est lue par un modèle rapide, et le document le dit une seule fois, en haut (`mentionGemini`), pareil dans les quatre listes.
- Biostatistique et biophysique : la question est montrée en image, découpée dans le PDF. Ailleurs : du texte, avec la figure en image ; en cas de doute, toute la question en image.
- Version de test : seulement les chapitres que l'on ouvre. Version stable : tout, peu à peu, dans l'ordre chapitre ouvert, tableau de suivi, deux semaines à venir, le reste.
- Pas lu ici : CAPEC (étape 8).

## Format des données et retour en arrière

**Aucun changement de version de la base** : on peut revenir à la version d'avant sans risque (elle relirait simplement les chapitres avec ses propres règles). Le magasin « questions » existait déjà, vide. Il reçoit trois sortes de lignes, reconnues par `k` (`q`, `c`, `f`) :

| `k` | Identifiant | Contenu |
|---|---|---|
| `q` | `<matière>:<année>[-<variante>]:<numéro>` | une question |
| `c` | `chapitre:<matière>:<titre>` | un chapitre : fichiers et versions lus, avis, mon choix de fiche (`lien`) |
| `q` | `<matière>:<qe, seance, colle ou ebc>:<édition>:<nom>:<numéro>` | une question de série : `s` (la sorte), `chap` (son chapitre) en plus |
| `c` | `serie:<matière>:<sorte>:<édition>:<nom>` | un QE, une Séance, une colle ou un EBC : `s` en plus |
| `f` | `fichier:<id Drive>` | les réponses de Gemini pour les pages scannées, page par page |

Une version d'avant l'étape 6 les garde et les sauvegarde sans les lire. La livraison 1 seule montrerait les séries parmi les annales, sans rien abîmer. Les images sont dans `cache-images` (recréables, jamais sauvegardées).

## Détail technique

| Sujet | Fichier |
|---|---|
| Lire une page : lignes, bandeaux d'année, questions, grille, VRAI/FAUX, figures | `src/domain/annales.ts` (calculs purs, sur des textes placés) |
| Question enregistrée, réédition, lien avec les fiches, paires sujet/corrigé, ordre | `src/domain/questions.ts` |
| Numéros différents entre sujet et corrigé : ce qui est demandé à Gemini, mon accord | `src/domain/numerosAnnales.ts` |
| Petit modèle d'abord, meilleur modèle seulement pour ce qu'il n'a pas su | `src/services/petitPuisGros.ts` |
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
- Le détail (VRAI/FAUX) l'emporte sur la grille quand il est complet, sinon la grille (`assembler`). S'ils se contredisent : voir « Corrections du 02/01/2027, lecture », plus bas. Seule exception, encore signalée : détail complet où tout est FAUX, aucune réponse à en tirer, la grille est gardée.
- Les propositions à l'écran viennent de `itemsMontres` (`questions.ts`), calcul pur : question en image, toujours cinq ; fond vert sur les bonnes, jamais de rouge. Sans corrigé détaillé, VRAI et FAUX sont déduits de la réponse ; pour un patron (propositions 1 à 5), la lettre A à D dit lesquelles sont justes, « E » (autre combinaison) ne le dit pas : rien n'est alors affirmé.
- Le lien avec une fiche est calculé, jamais écrit : un seul titre identique, ou une fiche qui se détache nettement (`detachee`) ; seul mon choix l'est.
- Pour relire tous les chapitres après une amélioration : augmenter `REGLES_ANNALES` (8 depuis les corrections de lecture du 02/01/2027). Les chapitres déjà lus sont alors relus tout seuls, une fois, même en version de test (`relire`, avec une session Google), éditions d'avant comprises : chacune garde son propre numéro de règles (`PaireLue.regles`). `REGLES` (`src/services/rangement.ts`) ne sert qu'au classement des fichiers.
- Débuts reconnus dans un sujet et un corrigé (`src/domain/annales.ts`) : « 3. », « 3- », « 3/ », « 3°) », « Q3. », « Q3 », « QCM 3 », « N°3 », « Exercice 3 », « Correction question 3 » ; propositions « A. », « A) », « A- », « (A) », « [A] ». Pas reconnus : « a) » en minuscule. « 2023-2024 » seul n'est jamais une année de concours : dans un corrigé, c'est un examen LAS, écarté.
- Défaut du 02/01/2027 (1 question lue sur 20, « dans le corrigé, pas dans le sujet », « écrite deux fois ») : « Q3. » et « A- » n'étaient pas reconnus ; la question restait ouverte, les bandeaux des années suivantes passaient pour la suite de son énoncé, et tout tombait dans la première année. Une année seule au-dessus d'un début de question est maintenant toujours un bandeau. Tests : `tests/annales.test.ts`.
- `hors` (question) : lue autrefois sous une mauvaise année et jamais répondue ; gardée dans la base, plus montrée, sa place dans le cours est libre (`fusionner`). Une question que j'ai déjà répondue ou corrigée reste montrée : rien n'est perdu. La réponse du corrigé, elle, ne la retient plus (défaut du 02/01/2027 : elle bloquait le numéro d'un autre chapitre). Limite très rare : une réponse donnée à un texte venu d'une autre année reste sous cet identifiant.
- **D'où vient la réponse** (02/01/2027, `sourceReponse` de `questions.ts`), dans cet ordre : la mienne (`moi`), le corrigé détaillé (`detail`), le tableau (`grille`), Gemini (`rg`). `rep` est toujours recalculée par `avecAjouts` : ne jamais l'écrire seule. L'écran dit d'où elle vient, sauf pour le corrigé détaillé.
  - Gemini (`src/domain/reponseCorrige.ts`, `chercherReponses`) : les pages du corrigé en images (20 au plus, 20 questions au plus par appel), par un petit modèle d'abord (Flash-Lite), un meilleur pour ce qu'il n'a pas su, jamais la clé payante. Il rapporte ce que le corrigé indique, il ne corrige jamais : garder cette consigne mot pour mot (demande de l'utilisateur, testée). Une seule fois par version du corrigé, même s'il ne sait pas ou répond mal. Quota, réseau : réessayé après 1 h, puis 2, 4… 32 h ; rien n'est bloqué. Version de test : seulement un document que j'ouvre.
  - Ma réponse (`repondreMoi`) : aucune relecture, aucune édition, aucun appel ne la change. Les notes déjà obtenues sont recalculées.
- Formes du corrigé lues sans Gemini (02/01/2027) : « soit la réponse C » puis « A, B, D, E : Faux » ; « C. Rep : … » à la place de « Faux » (seulement si le tableau ne dit pas le contraire, ou si la phrase nie) ; « A est fausse », « D. … : FAUX » ; « Réponse(s) : ABCD » puis « E : … » ; énoncé recopié « 3. Parmi… » comme titre. Une contradiction ou une lettre dont rien n'est dit : pas de réponse, jamais devinée (`completer`, `src/domain/annales.ts`). Tests : `tests/reponsesCorrige.test.ts`.
- Tableau mal numéroté pour une année (`decale`) : des numéros qui ne sont pas dans le sujet, alors que le corrigé détaillé, lui, concorde. Il ne sert à aucune question de cette année et ne fait signaler personne.
- Deux chapitres, même année et même numéro, questions différentes : les deux sont gardées, la seconde sous `<identifiant>@<chapitre>` (`idAPart`), et rien n'est signalé : ces doublons existent vraiment dans les annales (vérifié par l'utilisateur, 02/01/2027). L'ancien message, encore enregistré, est masqué par `avisMontres`.
- **Une seule réponse ou plusieurs** (`typeDe`, `auPluriel`, 02/01/2027) : une formule au pluriel ou avec (s), (sont), (les…) donne toujours « multiple », même sous un titre « à réponse unique » et même si une seule réponse est juste. « Patients chez lesquels » et « quels sont » dans l'histoire ne comptent pas. Questions déjà lues : `typeCorrige`, à la lecture de la base, sans relecture ni réécriture ; `REGLES_ANNALES` ne change pas.
- « … questions à vérifier en tout » (« Options ») : questions montrées qui ont au moins un signalement, une fois chacune, dans tout ce qui est déjà lu.
- Tout texte passe par `h()`, jamais en HTML.
- Énoncé qui demande l'inexacte ou la fausse (`chercheLeFaux`) : le vert montre les items à cocher, donc les FAUX du détail ; les mots VRAI et FAUX ne changent jamais. Une grille ou « Réponse : X » donne déjà la lettre à cocher : ne jamais l'inverser. Seul l'énoncé compte, jamais un item.
- Un numéro en double ou manquant ne fait jamais deviner un corrigé : deux réponses différentes sous le même numéro, aucune n'est prise. Question répétée à l'identique : gardée une fois, sans message.
- Consignes (`lignesDeConsignes`) et en-têtes (`sansEntete`, `preparer`) sont retirés avant de lire les questions, pages scannées comprises.
- Corrigé avec une formule (`corrigeEnImage`) : l'image remplace le texte des explications, à l'affichage seulement. Le texte reste enregistré.
- « Renvoyer ces pages à Gemini » : seul endroit qui prend le modèle le plus puissant (`choixDuModele(…, fort)`). Jamais la clé payante.
- Le « ! » d'une question veut dire : vraie anomalie. « Lue par Gemini » n'en est pas une.

### « Tout lire maintenant »

- C'est la lecture habituelle (`travailler`), avec une raison de plus de lire une série (`parTout`). Elle passe après ce que j'ouvre, et prend la priorité basse de Gemini : jamais la clé payante, et le quota réservé aux cours du jour est respecté.
- Rien de nouveau n'est enregistré : l'état (`tout`, `arrete`) est en mémoire. App fermée : toucher encore le bouton, seul ce qui manque est lu.
- « Arrêter » coupe aussi la lecture automatique de la version stable, sauf ce que j'ouvre, jusqu'au bouton ou à la prochaine ouverture de l'app.
- Ce qui bloque (`obstacle` : session Google, réseau, flashcards en cours, sauvegarde) met en pause ; la suite repart toute seule. Gemini indisponible (`attend`) : les séries tapées continuent, les autres attendent une heure.
- Version de test : deux séries par toucher (`limite`, `src/services/qcm.ts`). Une ancienne lecture à refaire ne compte pas.
- Écran allumé : `src/services/veille.ts`, partagé avec les flashcards. Une raison qui finit n'éteint pas l'écran de l'autre.

## QE, Séances, colles, EBC (livraison 2)

| Sujet | Fichier |
|---|---|
| Reconnaître une série à son nom ou à sa première page, son identifiant, quel corrigé avec quel sujet | `src/domain/series.ts` |
| Lire le sujet et le corrigé : mêmes fonctions que les annales, avec un bandeau imposé (`fixe`) à la place des années | `src/domain/annales.ts` |
| Le chapitre de chaque question : quoi demander à Gemini, quand ne rien demander | `src/domain/chapitreQuestion.ts` |
| Consigne des pages en image d'une série | `src/domain/scanAnnales.ts` (`CONSIGNE_SERIES`) |
| Lecture et écriture | `src/services/annales.ts` (`lireSerie`, `ranger`, `rangerMoi`) |
| Classement dans le Drive | `src/domain/rangement.ts` (`RAISON_SERIES`, `luParQcm`) |

Règles à ne pas casser :

- « Séance N » et « Séance N Qsupp » : deux documents (`qs`), jamais appariés. Le nom apparie, puis les deux premières pages doivent dire la même chose (`desaccord`), sinon rien n'est lu et l'écran dit pourquoi.
- Sujet sans corrigé : pas ouvert, signalé. Corrigé sans sujet : pas ouvert, signalé. Exception : un QE sans corrigé quand des corrigés de QE restent seuls dans la matière ; leurs premières pages sont comparées, une fois par ouverture de l'app (`orphelins`, `cherches`).
- Identifiants : tirés du nom et de l'édition du dossier, jamais changés ensuite. Deux documents du même nom : le second ajoute le début de son identifiant Drive. Fichier supprimé puis remis : reconnu à ses questions (`memeSerie`).
- `a` d'une question de série est l'année de fin de l'édition, **pas** une année de concours : tout calcul « par année d'annales » (étape 7) doit écarter les questions qui ont `s`.
- Chapitre (`chap`) : `par: 'moi'` n'est jamais changé par le site. `par: 'gemini'` avec `n: null` : « Sans chapitre », redemandé seulement si un chapitre absent de `vus` arrive. Le choix est relu dans la base au moment d'écrire : un choix fait pendant l'appel l'emporte. À la relecture d'un PDF, `relue` garde `chap` ; celui de Gemini est oublié si la question est devenue une autre question.
- Un QE n'est jamais envoyé pour ses chapitres : il en a un seul, par `lienFiche` (titre, le numéro départage ; le numéro seul ne fait que proposer).
- QE de l'année précédente remplacés : calculé (`qeRemplaces`), rien n'est écrit ni effacé.
- EBC : le schéma à compléter n'est pas une question (étape 10 ter).

### Pièges

- `demarrerQcm` (`src/main.ts`) est lancé sans être attendu : la sauvegarde ne doit jamais attendre les annales. L'attendre retardait le premier appel au Drive et rendait un test de `e2e/planning.spec.ts` instable.
- Le filigrane est une image, parfois par-dessus une figure : reconnu parce qu'il revient à la même place d'une page à l'autre. Certains PDF posent sous lui un rectangle gris à moitié transparent, à retirer aussi.
- Une grille peut avoir deux années dans la même cellule : les morceaux gardent leur vraie place (`Cellule.m`).
- Une même année peut avoir plusieurs examens (mai et juin, seconde édition, annulée, PACES) : c'est la variante. « 2021 PACES » est lue et montrée à part.
- Avant 2020 environ, il n'y a pas de corrigé détaillé : la grille seule. Ce n'est pas un défaut.
- Une image est découpée dans la version du PDF qui a été lue ; sur une autre version, elle est refusée (`FichierChange`) jusqu'à la relecture.

### Tests

- `tests/annales.test.ts`, `tests/questions.test.ts` : pages inventées (`tests/aides/pagesAnnales.ts`).
- `tests/series.test.ts` (noms, paires, lecture), `tests/seriesService.test.ts` (points A, B et C avec une vraie base) ; monde commun : `tests/aides/mondeAnnales.ts`.
- `tests-prives/series.test.ts` : vrais QE, Séances, colles et EBC ; réponses attendues dans `series.json` du dépôt privé.
- `tests-prives/annales.test.ts` : vrais PDF ; réponses attendues dans `annales.json` du dépôt privé. Comprend la lecture coupée puis reprise et les découpes sans filigrane.
- `e2e/qcm.spec.ts` : l'écran, avec des annales inventées ; un appel à Gemini y fait échouer le test des annales. Un test à part pour les quatre listes, avec un Gemini simulé.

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

### Livraison 2

| Défaut | Cause | Test |
|---|---|---|
| Question perdue quand « Q5 » ou « 7. » est tout en haut d'une page du corrigé | pris pour un en-tête répété et retiré | « titres en haut de chaque page du corrigé » (`tests/series.test.ts`) |
| « D. VRAI » seul, ou « A, C. Faux » : réponse pas trouvée | seul « une ligne par proposition » était lu | « corrigé qui ne donne que la bonne réponse », « corrigé groupé » (`tests/series.test.ts`) |
| La même Séance de deux années mélangée | l'édition était prise sur la première page, qui peut être restée à l'année d'avant ; c'est le dossier qui compte | « Séance et Qsupp : deux documents » (`tests/seriesService.test.ts`) |
| QE qui prend le corrigé du chapitre voisin | la moitié du titre en commun suffisait, même avec un autre numéro | « deux chapitres voisins » |
| QE relié par sa première page jamais relu, corrigé montré comme seul | le lien déjà trouvé était écarté à cause des noms | « QE reconnus par leur première page » |
| Dernières questions d'un sujet, en images, perdues sans rien dire | une image n'était lue que si une question tapée la suivait ; maintenant aussi si le corrigé va plus loin (`max`) | « dernières questions du sujet en images » |
| Quota épuisé pendant la recherche du corrigé d'un QE : plus d'essai | l'échec de la première page n'était pas regardé | « QE scanné, quota épuisé » |
| Une demande de chapitres refusée repartait toutes les heures sans fin | attente fixe ; maintenant doublée à chaque échec, 32 h au plus | « essais de plus en plus espacés » |
| Chapitre choisi à la main effacé, s'il était choisi à l'instant où une relecture s'enregistre | question calculée juste avant mon choix | « mon choix fait juste avant » |

### Corrections de la livraison 2, après l'iPad (01/01/2027)

Le format des données n'a pas changé : on peut revenir à la version d'avant. Elle garderait ce qui est lu, mais remontrerait ces défauts.

| Défaut | Cause | Test |
|---|---|---|
| Question « inexacte » : vert sur les mauvais items | le détail donnait toujours les VRAI comme réponses | « tournures « inexacte » » et « inexactes » avec le détail seul » (`tests/annales.test.ts`) ; vrais corrigés : `inexactes` dans `series.json` |
| Question 1 devenue 25, avec le corrigé de la 25 | la page de consignes était lue comme le début de la question 1, et un nombre de cette page comme son numéro | « page de consignes » et la suite (`tests/series.test.ts`) |
| « Nom », « Prénom », titre de l'examen ou numéro de page dans un énoncé | un en-tête n'était retiré que s'il revenait exactement à la même place ; rien ne l'était dans une page lue par Gemini | « en-têtes et pieds de page », « en-têtes dans une réponse de Gemini » (`tests/series.test.ts`) |
| Page mal lue, renvoyée au même modèle rapide | le bouton ne demandait pas un meilleur modèle | « page que Gemini n’arrive pas à lire » (`tests/questions.test.ts`) |
| Explication illisible avec une fraction | un PDF range une fraction en morceaux, sans dire qu'ils vont ensemble | « corrigé avec des formules » (`tests/questions.test.ts`), `e2e/qcm.spec.ts` |
| Un « ! » sur chaque question d'un examen scanné | « lue par Gemini » comptait comme une anomalie | « examen lu par Gemini » (`tests/questions.test.ts`) |
| Questions d'une page scannée au milieu d'un sujet tapé : plus de réponse | placées après toutes les autres, elles passaient pour mal numérotées | « page scannée au milieu de pages tapées » (`tests/series.test.ts`) |
| « Nom, Prénom » collé au dernier item de la première page | la première page était laissée telle quelle, à cause de la couverture | « pied de la première page » |
| Deux réponses différentes au même numéro du corrigé : l'ancienne restait, sans message | l'absence de réponse était prise pour une lecture ratée | « deux réponses différentes sous le même numéro » |
| « Probabilité de cocher une réponse fausse » prise pour une question « inexacte » | le mot « fausse » suffisait après « réponse » | « tournures « inexacte » » |

« Tout lire maintenant » : fin de `tests/seriesService.test.ts` et de `e2e/qcm.spec.ts`.

## Corrections du 02/01/2027, lecture

Branche `claude/affectionate-bell-w44chv`. Relevé fait sur tous les documents du dépôt privé, avant et après.

**Format des données** : seulement des champs facultatifs en plus (question : `justes`, `vide` ; chapitre : `sous`, `theme`, `ecarts`). La version de la base ne change pas : on peut revenir en arrière. La version d'avant garderait tout ce qui est lu, sans montrer ces champs, et pourrait remontrer les défauts ci-dessous.

### Règles à ne pas casser

- **Doute réel** : seulement une case illisible, le tableau et le détail en désaccord, une réponse introuvable ou des numéros incohérents. Gemini est alors appelé, petit modèle d'abord (`petitPuisGros`). Le doute reste : alerte sur la question. Jamais de réponse inventée.
- **Tableau** : une ligne faite seulement de « (1,3,5) » continue la case du dessus. « E (1,3,5) » : réponse E, propositions justes 1, 3, 5 (`justes`), montrées s'il n'y a pas de corrigé détaillé.
- **Case « - »** (`vide`) : « Pas de réponse dans le corrigé ». Ni alerte, ni Gemini, ni note, ni proposée dans les QCM. Ma réponse à moi la rend utilisable.
- **LAS** : jamais lues, dans aucune matière, et leurs réponses ne vont jamais à une question PASS. « LAS-2 » en couverture n'écarte pas le document. Une question LAS déjà dans le site n'est pas effacée, seulement cachée (`hors`), même si j'y avais répondu.
- **Numéros différents** (`numerosDouteux`, `ecarts`) : il manque un numéro dans le corrigé et il y en a un en trop. Les numéros communs placés entre les deux ne sont pas sûrs non plus, sauf si les mots des explications les confirment (le tableau ne prouve rien : il a les numéros du même corrigé). Rien n'est donné, et une question de cet écart n'est jamais cherchée seule dans le corrigé. Gemini reçoit les textes (jamais les numéros) et propose ; `accorder` applique mon choix. Document relu avec les mêmes numéros : mon choix est gardé, sans nouvel appel.
- **Désaccord tableau et détail** (`enDesaccord`) : le détail sert en attendant, avec une note grise. Gemini regarde le corrigé une fois par version. Sa réponse n'est prise que si c'est celle du tableau ou celle du détail, et s'il a vu les deux dire la même chose (`retenir`). Sinon : « À vérifier », avec les deux réponses. Cela remplace la règle du 01/01/2027 (« rien n'est montré »).
- **Réponse unique annoncée, plusieurs bonnes réponses** : note grise (`notes`), pas comptée dans « à vérifier », si le détail est complet et si le tableau ne dit pas autre chose. Sinon, alerte. Toujours notée en choix multiple.
- **PDF en double** (`sansCopies`) : même contenu, même matière, même dossier, même rôle. Un seul sert : celui déjà utilisé, sinon le nom le plus court.
- **Nom de la partie** (`sous`) et thème (`theme`) : lus sur la première page, jamais mis dans le titre, car le titre sert à l'identifiant.
- **Fiche reliée toute seule** (`detachee`) : tous les mots de l'un sont dans l'autre, répétitions comptées (« observé vs observé »), au moins trois mots communs si les titres ne sont pas les mêmes, et aucune autre fiche proche. Un mot en trop de chaque côté : autre cours, le site demande.

### Bugs et cause

| Défaut | Cause | Test (échoue sans la correction) |
|---|---|---|
| Réponses perdues dans toute une partie du tableau (optique, radioactivité) | « (2) » pris pour une ligne d'en-têtes : les années étaient vidées | `tests/grilleAnnales.test.ts` |
| Alerte et appel à Gemini pour « - » | case vide prise pour une case illisible | `tests/grilleAnnales.test.ts` |
| Questions LAS lues, ou mélangées aux PASS | le mot « LAS » était ignoré dans les bandeaux | `tests/lasAnnales.test.ts` |
| Correction donnée à la mauvaise question quand les numéros sont décalés | le numéro suffisait | `tests/numerosAnnales.test.ts` |
| « 19. » du corrigé collé à la question d'avant | numéro absent du sujet, pas pris pour un titre | `tests/numerosAnnales.test.ts` |
| Question 16 « pas dans le sujet » | les données communes finissent une ligne par « 80. » : une question 80 s'ouvrait et avalait la 16 | `tests/titresAnnales.test.ts` |
| Fausse question 45 | « 45° » écrit sur une figure | `tests/titresAnnales.test.ts` |
| « Aucun item lu » sur une question en image | une figure à côté mélange les lettres ; l'image les montre | `tests/titresAnnales.test.ts` |
| Plantage « undefined is not an object (evaluating 'e.p') » | question sans énoncé (« 12. » puis « A. ») avec une figure : la première ligne de l'énoncé n'existe pas (`figureDe`) | `tests/titresAnnales.test.ts` |
| Corrigé « (1) » montré comme un document seul | copie identique comptée comme un autre document | `tests/titresAnnales.test.ts` |

### Pièges

- Une même question peut être dans deux documents (optique 1/5 et 3/5) : elle n'est gardée qu'une fois, sous le premier. Ce n'est pas un manque.
- Une page de test sans couverture passe pour un scan : toujours mettre `couverture(...)` devant.
- Deux documents « Partie 1/6 » peuvent être eux-mêmes coupés (« Partie 1/2 ») : deux chapitres (`memeSousPartie`).

### Tests

Ceux du tableau, et `tests-prives/annales.test.ts` : 12 vrais chapitres, réponses vérifiées à l'œil (`annales.json` du dépôt privé ; `association` : réponses attendues après mon accord). Écran : `e2e/qcm.spec.ts`, « numéros différents ».

### Laissé exprès

- **Vrai Gemini jamais essayé ici** pour les numéros et les désaccords : réponses simulées seulement.
- **Gemini ne sait pas associer les numéros** : pas redemandé ; je mets la réponse moi-même.
- **Document relu après une nouvelle édition aux numéros différents** : l'association est redemandée.
- **Annales CAPEC du dépôt privé** : leurs sujets restent sans réponse dans le relevé, c'est l'étape 8 qui les reliera à leurs corrigés.

## Laissé exprès

- **Annales CAPEC** : pas lues avant l'étape 8, donc leurs questions « inexactes » non plus.
- **Pages renvoyées à Gemini, app fermée avant leur tour** : elles sont relues par le modèle habituel.
- **Formule reconnue à ses signes** (=, ×, fraction, factorielle…) : en biostatistique et en biophysique, une explication simple qui contient un calcul est donc aussi montrée en image. Ailleurs, seulement les signes d'un éditeur de formules.

- **Pages en images et choix du chapitre jamais essayés avec le vrai Gemini** ici (pas de clé) : prouvés seulement avec des réponses simulées. À voir sur l'iPad.
- **« Video » dans le nom d'un seul des deux fichiers** : lus ensemble, avec un avis « À vérifier » (le corrigé peut être celui de l'autre Séance du même numéro).
- **Schéma des EBC d'anatomie** : ignoré (étape 10 ter).
- **Sujet sans corrigé** : pas lu (demande de l'utilisateur), même si ses questions seraient lisibles.
- **QE sans corrigé, corrigés seuls à côté** : la comparaison des premières pages est refaite à chaque ouverture de l'app, sans appel à Gemini si les pages sont tapées.
- **Écran provisoire** : chapitre et question ouverts ne sont pas dans l'adresse, donc oubliés quand l'app est fermée. Refait à l'étape 7.
- **Consignes et formulaire** du sujet : leur page est notée (`consignes`, `formulaire`), pas encore montrée. Utile à l'étape 7.
- **Ordre de lecture d'un chapitre jamais ouvert** : d'après le nom de son fichier, le vrai titre n'étant connu qu'après lecture.
- **Un scan qui contient une petite faute de recopie**, dans une édition plus récente, remplace le texte d'avant ; c'est pourquoi la question est dite « à vérifier ».
