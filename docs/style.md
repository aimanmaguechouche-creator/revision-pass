# Style du site

Décision de l'utilisateur, 26/12/2026. Ces valeurs sont validées : les réutiliser telles quelles, ne pas les « améliorer ». Elles sont dans `src/styles.css` (`:root` et classes `couleur-…`, `outil-…`) : toujours passer par la variable, jamais par une couleur écrite à la main.
Livraison 1 : couleurs et police partout, mise en page de la page d'un chapitre et de la séance de flashcards. Livraison 2 : mise en page des autres écrans.

## Principes
- Une chose principale par écran, presque pas de phrases. Les explications longues sont derrière « En savoir plus » ou « Options » ; ce qui attend une réponse de moi reste visible.
- Jamais de grande surface remplie de la couleur d'une matière : elle va sur l'icône, le nom de la matière et les petits numéros. Seule exception : les blocs de « Ma journée » (plus bas).
- Pas d'orange. Aucun nombre inventé.

## Couleurs
| Rôle | Valeurs |
|---|---|
| Page, barre du bas | #0b0f1c, #10162a |
| Grand bloc (`.grand-bloc`) | fond #141a2c, bord #242d48 |
| Bloc intérieur (`.bloc-interieur`), flashcard | fond #1b2740, bord #33446a |
| Petite fenêtre (`.fenetre`) | fond #1a2138, bord #3a4674, ombre 0 18px 50px #000000b3 |
| Titres, texte | #f5f7fd, #e8ebf5 |
| Secondaire | #9aa5c0 sur la page, #a9b3cc dans un grand bloc, #bcc5dd dans un bloc intérieur |
| Accent | #8fdcff, fond #1c3148, texte #c4edff |
| Juste | #3ddc84, fond #12372a, texte #a5f3c6 |
| Faux, suppression | #ff5c6c, fond #441824, texte #ffc0c7 |
| Étoiles du concours | #f2cb67 |

| Niveau | Bord | Fond | Texte |
|---|---|---|---|
| 1 | #cf8791 | #38253a | #f2ccd2 |
| 2 | #cba574 | #373239 | #efdcc0 |
| 3 | #9dbd84 | #273a38 | #d9e8cc |
| 4 | #64b994 | #173f3f | #c5e8d7 |

Score : #cf8791 sous 40, #cba574 sous 60, #9dbd84 sous 80, #64b994 à partir de 80 ; fond du rond #27314f.
Tableau de suivi, de récent à oublié : #1f9d57, #3ddc84, #b5f0a0, #ffb347, #ff5c6c.

| Matière | Contour | Fond | Texte secondaire | Icône |
|---|---|---|---|---|
| biomarqueurs | #46c7df | #004a5c | #bde7ef | Dna |
| biostat | #8fb3fe | #233b7a | #cfdefd | Sigma |
| biophysique | #b7a6f7 | #3e3375 | #ded9fa | Atom |
| reproduction | #f48ab2 | #6b274d | #f8d2df | Reproduction (dessin à part) |
| bca | #64cba2 | #084b3a | #c3e8d7 | Microscope |
| anat-abdomen | #d9ad58 | #453b30 | #eddcbd | Abdomen (dessin à part) |
| anat-tronc | #f49886 | #5c3135 | #fad4cc | Bone |
| anat-tete | #b4d67e | #385028 | #dcecc0 | Brain |

Gris #3a4460 #20273a #97a2bd : réservé à un J fait, jamais une matière.
Outils : fiche #8fdcff, cartes #ff9cc9, QCM #5fd6c4, annales #e9c06a, carnet #ff9f8c.

## Police et icônes
- Inter (`@fontsource/inter`, 400, 500, 600, 700, latin), servie par le site, avec `tabular-nums`.
- Lucide, trait 1.75 (`src/ui/icones.ts`). Tuile (`src/ui/tuile.ts`) : carré de 42, coins 11, icône ou chiffre de la couleur c, fond `color-mix(in srgb, c 28%, #1b2740)` ; 48 dans l'en-tête d'une séance, 58 dans celui d'un chapitre.

## Boutons et coins
- Principal (`.bouton.principal`), un seul par écran : dégradé `linear-gradient(100deg, #4fd0ff, #b79bff 50%, #ff7fc2)`, texte #0b0f1c en 700, lueur 0 0 26px #9a86ff66, sans bord. Seulement sur les écrans refaits.
- Important (`.bouton.accent`) : fond #1c3148, bord 1.5px #8fdcff, texte #c4edff.
- Simple (`.bouton`) : fond #1d2540, bord #2f3a5b ; dans un bloc intérieur, fond #24334f, bord #3b4d77 (automatique).
- 46 px de haut, coins 12, texte 15 px en 600. Grisé : fond #141a2c, bord #242d48, texte #8590ad.
- Coins : grand bloc 18, bloc intérieur 14, flashcard 24.
- Exceptions gardées (4.1) : import confirmé en vert, « tout effacer » en rouge foncé.

## Barre du bas
`calc(52px + marge du bas de l'iPad)`, soit 72 px environ au total sur l'iPad (`--hauteur-nav`, dont tout le reste dépend) ; onglet 104 × 46, icône 20 au-dessus du nom en 12 px, coins 14 ; choisi : fond #1c3148, texte #8fdcff. Onglets de 88 px sous 1130 px de large, sans noms sous 1000 px.

## Marges de l'iPad
Toujours `--marge-haut`, `--marge-bas`, `--marge-gauche`, `--marge-droite`, jamais `env(safe-area-inset-…)` directement : les tests leur donnent les valeurs d'un vrai iPad. Une hauteur qui doit remplir l'écran vient de la mise en page (flex), jamais d'un nombre retiré de `100dvh`.

## Plein écran d'une activité
`pleinEcran` (`src/ui/pleinEcran.ts`, mode d'emploi en tête du fichier) : séance de flashcards aujourd'hui, QCM plus tard.
- Une carte ou une fin de tour : la barre du bas et l'en-tête (tout ce qui porte `hors-plein-ecran`) s'en vont. Restent la carte, ses boutons et, tout en haut, la ligne de progression : 4 px (fond #222b47, avancée #8fdcff), précédée de « 12 / 45 », « Tour 2 · 3 / 4 » ou « 12 / 45 · 8 min » (12 px, #9aa5c0, chiffres alignés) ; elle ne prend aucun appui.
- Un écran dont les boutons de l'en-tête servent (relire, confirmer, modifier) : seule la barre du bas s'en va. Bilan, « J fait », écran quitté : tout revient.
- Un double appui dans le vide (deux appuis courts en moins de 350 ms, proches, ni sur la carte ni sur un bouton), Échap, ou le bouton de l'en-tête : tout revient, puis repart. Mon choix tient jusqu'à la fin de l'activité, rien n'est enregistré. Un appui commencé dans le vide n'actionne jamais un bouton voisin. Garder au moins 48 px de vide à gauche et à droite de la carte en paysage.
- Sauvegarde bloquée, erreur, lecture seule, « Remettre » : tout revient tout seul. Pendant 350 ms après un changement de forme, rien ne prend l'appui.
- VoiceOver : bouton « Afficher les boutons », invisible à l'écran.

## Parties d'un chapitre
Un bloc par partie : numéro, « Partie 1 », nombre de cartes, étiquette à droite (« 3 à revoir », sinon « 14 nouvelles », sinon « À jour »). Puis un bouton par morceau de pages (icône #8fdcff de 16 px, « p. 2 à 7 » en 14 px), tous de la même largeur : 1, 2 ou 3 sur une ligne, 4 en 2 × 2, à partir de 5 trois par ligne sans étirer le dernier ; deux par ligne dans un bloc étroit. Tout en bas « Réviser », « Reprendre » ou « Créer », seul sur sa ligne (icône #ff9cc9). Jamais de lettre (« 1a ») à l'écran.

## Zones de toucher
- L'élément qui porte le fond et le bord est celui qui reçoit l'appui. Jamais un grand bloc coloré avec un petit lien dedans, jamais un appui porté par une icône redessinée.
- Au moins 44 × 44, sauf un lien au milieu d'une phrase. Aucun décor, ombre, fenêtre fermée ou face cachée ne prend l'appui.
- Coins de 14 px ou plus : la zone touchée reste un rectangle entier (`::after` dans `src/styles.css`).
- Tout nouvel écran, dans chacun de ses états : `await verifierZones(page, 'nom de l\'état')` (`tests/aides/zones.ts`, exemples dans `e2e/zonesToucher.spec.ts`). `CAPTURES=<dossier>` garde une capture de chaque état, en paysage, en portrait, en fenêtre étroite et au format « vrai iPad » (1210 × 834, 24 px en haut, 20 px en bas, bande de test). Pendant une séance, en plein écran puis avec l'en-tête et la barre.
- Petite fenêtre : `fenetre` (`src/ui/fenetre.ts`), fermée par la croix ou un appui à côté (voile #060913c7) ; placée par le CSS seulement, jamais par un calcul en JavaScript : « Options » sous son bouton ; toutes les autres au milieu en hauteur, à droite de l'écran avec la marge de la page (28 px), car je touche de la main droite ; sous 700 px de large, au milieu (le panneau du nuage reste au-dessus de son nuage) ; « Télécharger » : 480 px de large, 60 % de la hauteur au plus ; titre et croix fixes, le contenu défile ; son contenu existe avant l'ouverture (un PDF à partager doit partir dans le geste).

## Livraison 2 (tous les écrans) : ce qui s'ajoute
- Fichiers : `src/ecrans.css` (tout le CSS de la livraison 2), `src/ui/{segments,blocMatiere,rond,boutonReglages,infosChapitre,fenetreEtat}.ts`. « Choix à segments » : `segments` ; « Puce de matière » : `pucesMatieres` ; « Bloc de matière » : `blocMatiere` ; « Numéro de chapitre » : `numeroChapitre`.
- Barre du bas : 8 onglets seulement. Nuage : à l'Accueil toujours (état en 1 ou 2 mots, `[data-fente-nuage]`) ; ailleurs seulement quand une chose attend (`indicateur.ts`, `rafraichir`). Réglages : bouton à curseurs (`boutonReglages`), 44 px à l'Accueil, 46 px dans l'en-tête d'un onglet.
- Petite fenêtre décidée par l'état d'un écran (formulaire, détail) : `fenetreEtat` ; une seule à la fois (le Planning ferme l'autre avant d'en ouvrir une) ; fermée par le bouton « Annuler » ou « Fermer » de son contenu.
- « Ma journée » (`src/ui/planning.ts`, `journee.ts`) : à gauche, la bande des 7 jours (`bande`, 62 px) puis une ligne par bloc ; à droite (364 px, écart 20), le détail du bloc choisi avec toutes ses actions, les cinq gestes du jour (dont « Importer », étape 13 bis ; le tutorat a son onglet), « À reprendre demain » (aujourd'hui seulement) et l'état de Google Agenda sur une ligne (une vraie erreur passe en haut, sur toute la largeur : `agendaEnErreur`). Sous 900 px : une colonne, le détail juste sous la ligne touchée.
  - Tout bloc est un `BlocJour` : `ligneBloc` dessine la ligne (heures 44 px, fil 2 px #27314d, pastille 12 px, un seul bouton de 60 à 92 px), `detail()` son contenu à droite. Jamais d'action sur une ligne. `cle` garde le bloc choisi d'un dessin à l'autre.
  - **Exception voulue à « jamais de grande surface colorée »** : ces blocs sont remplis de la couleur de la matière (fond et contour du tableau ci-dessus). « Occupé » et Google Agenda : bord seul. Fait : gris. En cours, sinon prochain à faire : fond #2b2458, bord de 2 px en dégradé. Touché : contour de 3 px #8fdcff.
  - Chaque jour est calculé une fois par dessin (`calculs`). Mesuré avec 110 cours : 22 ms à l'ouverture avant la bande, 29 ms avec.
- Corrections de l'audit du 27/12/2026 (tests : `e2e/corrections.spec.ts`), règles pour tout nouvel écran :
  - Tant que `etatCours().charge` ou `etatFlashcards().charge` est faux, un nombre, un score ou « Vu il y a… » est inconnu : « … », jamais « Tu es à jour », « Jamais vu » ni « Aucune fiche ». L'écran suit `surChangementCours`, `surChangementFlashcards` et une minuterie de 60 s (le jour change à 4 h), par `redessinPrudent`, seulement si sa signature a changé ; il garde la saisie, la fenêtre ouverte et le défilement. Le lecteur ouvert n'est jamais redessiné. Page d'un chapitre : seule l'étiquette du J change sur place (`majEtiquette`).
  - Page d'une matière : mêmes nombres que Flashcards (à revoir d'un côté, nouvelles à part). J prévu aujourd'hui et rien à revoir : « Aucune carte à revoir ».
  - Redessin et appui (`redessinPrudent`) : le dessin attend le clic, pas seulement le doigt levé (sur l'iPad, le clic arrive après ; 700 ms au plus). Après une action qui enregistre : `apresAction`, jamais `dessiner()` direct après un `await`. « Mes cours et le Drive » : `remplacerEnGardant` (`src/ui/garderBoutons.ts`) garde les boutons inchangés ; touché, un bouton gardé cède sa place au nouveau, qui reçoit le clic avec ses données à jour. Une liste redessinée est une nouvelle liste, jamais celle de l'écran vidée. Une vérification demandée avant que la sauvegarde soit lue attend, puis part (`verifierDesQuePret`). Tests : « vérification du Drive » (`e2e/cours.spec.ts`), toute nouvelle fenêtre de cette rubrique doit y être ajoutée.
  - Erreur d'une fenêtre du Planning : `erreursFenetre` (`src/ui/erreurFenetre.ts`), sous le bouton ou le champ touché ; la valeur du champ reste, avec « Réessayer ». Sans fenêtre ouverte : en haut de l'écran.
  - Échap : `fermerParEchap` (`src/ui/echap.ts`), où que soit le curseur, comme la croix. Double appui : le deuxième est ignoré par `fenetre` (350 ms, 30 px).
  - « à vérifier » dans l'onglet Cours : `etiquette` beige ; phrase en `texte-a-verifier`. Rouge : erreurs seulement.
  - Grand titre (`grandEtat`) : espace insécable avant « ? », « ! » et « : » (`insecable`), et toute la largeur.
  - Ligne de « Mes cours » : 5 colonnes, les J dessous sous 1100 px, trois étages sous 640 px, lisible à 320 px.
  - Ronds de score : `rondMini` et `rondScore`, un seul dessin (`src/ui/rond.ts`).
- Petites fenêtres du Planning : `toutFermer` remet tous les états à zéro avant d'en ouvrir une ; toute nouvelle fenêtre doit y être ajoutée.
- « Ajouter un cours » : `.form-bloc` (un nom, un champ), puces de matière 4 par ligne, champs de 52 px.
- Planning : « Ma journée » et « Mes cours » (colonnes à largeur fixe, détail dans une fenêtre) ; le choix tient tant que l'app est ouverte.
- Réglages, partie droite (modèle validé par l'utilisateur le 27/12/2026) : des panneaux et des cases, jamais de longue liste de lignes ni de trait de séparation. Chaque rubrique tient à peu près sur un écran à 1210 × 834.
  - Briques, à utiliser pour tout nouveau réglage (`src/ui/briques.ts`) : `panneau`, `paire` (2 colonnes, une seule sous 900 px), `caseBouton` (toute la case ouvre sa fenêtre), `caseCommande` (commande à droite), `casePas` (« − valeur + », toucher la valeur permet de la taper), `interrupteur` (dessin de 44 × 26, rond de 20, au milieu d'une zone de 44 × 44, partout dans le site), `grandEtat` (état réel et une seule action), `repli`, `corbeille`, `confirmation`, `boutonChoix` (allumé ou éteint, plusieurs sur une ligne). Sous le nom : une seule courte ligne, la valeur actuelle.
  - **Règle de toute liste dans une petite fenêtre** (décision de l'utilisateur, 27/12/2026) : une case = le nom, UNE courte ligne, au plus une étiquette ou un bouton à droite (`caseListe`). Jamais de paragraphe, de nom de fichier, de texte technique ni de rouge. Le reste s'ouvre dans la même fenêtre avec la flèche de retour : d'abord ce que je dois faire (`a-faire-texte`), puis `faits` (une information par ligne), les actions, et `detailsTechniques` (nom du fichier, raison, façon de lire). Exceptions : « Liste des fichiers » garde les noms, « Année précédente » a trois boutons.
  - Étiquette `etiquette` (classe `etiquette-avis`) : ce qui attend une réponse de moi, #efdcc0 sur #373239, 13 px. Rouge : erreurs et suppressions seulement.
  - Croix de fermeture, partout : l'icône seule, #a9b3cc, sans fond ni bord, zone de 44 × 44.
  - Suppression : `corbeille(nom, question, action)` demande toujours confirmation sous la ligne (`demander`).
  - Ce qui attend une réponse se lit sur la case, sans ouvrir sa fenêtre (« 1 matière à choisir », « 2 à vérifier », « génération en pause »). « Tout est à jour » seulement si la liste du Drive est lue et la dernière vérification allée au bout. Un nombre refusé par la base revient à la dernière valeur vraiment enregistrée.
  - Petite fenêtre d'un réglage : `fenetreReglage({ id, titre, contenu })`, ouverte par `montrerFenetre(id)` ; 620 px, au plus 80 % de la hauteur, titre et croix fixes ; une seule à la fois ; un détail s'ouvre dans la même fenêtre, avec `retour`. Son contenu reste dans la page, caché. En haut `explication(id, phrase?, …plus)` : une phrase, le reste derrière « En savoir plus » (`toutEnSavoirPlus` : tout en bas, sans phrase). Une case sans fenêtre : toucher son nom montre l'explication. Avertissements, erreurs et confirmations : toujours visibles.
  - Un nouveau réglage dans une fenêtre s'ajoute à `FENETRE_DE` (`src/ui/reglages.ts`), sinon la recherche ouvre seulement sa rubrique.
  - Un titre de fenêtre ne porte jamais le nom exact d'un champ. « Elle marche » (clé Gemini) seulement après un essai réussi. « Valeurs par défaut » : en haut de Planning, Flashcards et Fonctions ; dans la fenêtre « Limites » (Compte et Gemini) et « Année précédente » (Mes cours).
  - Liste de gauche : 316 px, ordre et couleurs de `AFFICHAGE` ; rubriques vides cachées.
  - Tests : `e2e/fenetresReglages.spec.ts` ouvre chaque fenêtre et chaque détail (toute nouvelle fenêtre doit y être ajoutée ; `CAPTURES=<dossier>` garde les images) ; `tests/aides/reglages.ts` : ouvrir et fermer une fenêtre dans un test.
- « Ma journée », aujourd'hui seulement : le détail du J éclair a « Commencer » ou « Reprendre » (même séance que l'onglet Flashcards), celui de « Cartes à revoir » a « Ouvrir Flashcards ». Puce de `bca` : « BioCell » (`NOM_PUCE`).
- Test des zones : le point d'essai d'un coin arrondi est rentré d'un tiers du rayon (au moins 4 px) ; `e2e/zones2a.spec.ts`, fin de `e2e/planning.spec.ts` et de `e2e/reglages.spec.ts`.
- Étape 13 bis (emploi du temps, tutorat, cartes d'avance) : mise en page des aperçus validés du dépôt privé (`apercu-13bis/`).
  - Aperçu d'un import (`src/ui/importer.ts`) : tout l'écran, sans la barre du bas, deux semaines côte à côte (une seule en écran étroit).
  - Choisir un chapitre (`choixChapitre`), partout le même : tous les chapitres de la matière, une liste qui défile dans l'écran, une recherche, « déjà vue », puis la partie. Le test des zones connaît ces listes : ce qui en dépasse est caché, pas en défaut.
  - Listes : colonne `flex`, pas `grid`. Après une rotation, Safari garde la hauteur des lignes d'une grille.
  - Tutorat (décision de l'utilisateur, 27/12/2026) : fond #161b2e, bord de 4 px de la couleur de la matière, étiquette claire « TUTORAT » avec `GraduationCap` ; jamais le fond coloré d'un J. « Mineure » et « Pas de cours » : gris. J prévu d'un cours importé : bord en pointillés, fond éteint, mention « prévu » (`CLASSE_PREVU`, `mentionPrevu`).
  - Fenêtre mesurée après avoir défilé : la remettre en haut avant `verifierZones`, sinon une case cachée sous l'en-tête compte comme un chevauchement.
