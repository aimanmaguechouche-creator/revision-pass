# Style du site

Décision de l'utilisateur, 26/12/2026. Ces valeurs sont validées : les réutiliser telles quelles, ne pas les « améliorer ». Elles sont dans `src/styles.css` (`:root` et classes `couleur-…`, `outil-…`) : toujours passer par la variable, jamais par une couleur écrite à la main.
Livraison 1 : couleurs et police partout, mise en page de la page d'un chapitre et de la séance de flashcards. Livraison 2 : mise en page des autres écrans.

## Principes
- Une chose principale par écran, presque pas de phrases. Les explications longues sont derrière « En savoir plus » ou « Options » ; ce qui attend une réponse de moi reste visible.
- Jamais de grande surface remplie de la couleur d'une matière : elle va sur l'icône, le nom de la matière et les petits numéros.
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
`pleinEcran` (`src/ui/pleinEcran.ts`, mode d'emploi en tête du fichier) : séance de flashcards aujourd'hui, QCM plus tard. La barre du bas disparaît dès l'ouverture ; à côté de la flèche de retour, un bouton (Maximize, Minimize) la fait revenir ou repartir ; sauvegarde bloquée : un petit nuage rouge à côté. Rien n'est retenu, et quitter remet toujours la barre.

## Parties d'un chapitre
Un bloc par partie : numéro, « Partie 1 », nombre de cartes, étiquette à droite (« 3 à revoir », sinon « 14 nouvelles », sinon « À jour »). Puis un bouton par morceau de pages (icône #8fdcff, « p. 2 à 7 »), et tout en bas « Réviser », « Reprendre » ou « Créer », seul sur sa ligne (icône #ff9cc9). Jamais de lettre (« 1a ») à l'écran.

## Zones de toucher
- L'élément qui porte le fond et le bord est celui qui reçoit l'appui. Jamais un grand bloc coloré avec un petit lien dedans, jamais un appui porté par une icône redessinée.
- Au moins 44 × 44, sauf un lien au milieu d'une phrase. Aucun décor, ombre, fenêtre fermée ou face cachée ne prend l'appui.
- Coins de 14 px ou plus : la zone touchée reste un rectangle entier (`::after` dans `src/styles.css`).
- Tout nouvel écran, dans chacun de ses états : `await verifierZones(page, 'nom de l\'état')` (`tests/aides/zones.ts`, exemples dans `e2e/zonesToucher.spec.ts`). `CAPTURES=<dossier>` garde une capture de chaque état, en paysage, en portrait, en fenêtre étroite et au format « vrai iPad » (1210 × 834, 24 px en haut, 20 px en bas, bande de test). Pendant une séance, barre cachée puis visible.
- Petite fenêtre : `fenetre` (`src/ui/fenetre.ts`), fermée par la croix ou un appui à côté (voile #060913c7) ; placée par le CSS seulement, jamais par un calcul en JavaScript : « Options » sous son bouton, les autres au milieu ; titre et croix fixes, le contenu défile ; son contenu existe avant l'ouverture (un PDF à partager doit partir dans le geste).
