# L'icône de l'app

## D'où vient-elle
- Version stable (« PASS ») : un dessin de cœur, image fournie par Aiman le 02/01/2027. Source : `scripts/icone-stable.png` (1024 × 1024).
- Version de test (« PASS TEST ») : un « T » dessiné par `scripts/icones.mjs`, pour ne jamais confondre les deux.

## La changer
1. Remplacer `scripts/icone-stable.png` par une image **carrée**, sans transparence, de 1024 × 1024 (l'iPad arrondit les coins : rien d'important au bord).
2. Lancer `node scripts/icones.mjs` : il refait `public/icones/stable-180`, `-192` et `-512.png`, sans recadrer (et redessine `preview-*`, à ne pas enregistrer s'ils n'ont pas à changer).
3. Regarder les trois images, puis `npx vitest run tests/publication.test.ts --reporter=dot`.

La nouvelle icône n'arrive sur la version stable qu'après la fusion dans `main`.

## Sur l'iPad
Une app déjà ajoutée à l'écran d'accueil peut garder son ancienne icône.
**Ne pas la supprimer pour autant sans précaution : la supprimer efface ses données sur l'iPad.** Avant : « Sauvegarder maintenant » et attendre que la
sauvegarde soit faite (exporter aussi un fichier), et avoir la clé Gemini sous la main (elle n'est jamais sauvegardée). L'ancienne icône ne gêne rien.
