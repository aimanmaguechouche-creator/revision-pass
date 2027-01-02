# Accueil et pense-bête (étape 15)

## Ce que ça fait

- **Accueil** : la date et l'heure ; à gauche l'agenda d'un jour ; à droite « Ma journée » (le grand bloc, toujours sur aujourd'hui, et trois petits blocs) et le pense-bête.
- **Pense-bête** : mes notes (3 par ligne) et des alertes qui disparaissent seules. « + N autres » ou « Tout voir » ouvre la fenêtre complète, avec les notes faites des 30 derniers jours.
- Une séance lancée de l'accueil y ramène. Après 10 minutes ou plus sans voir le site, il rouvre sur l'accueil.
- « Cours de demain » à partir de 18 h, la pause après 1 h 30 de travail, le doigt qui change de jour, l'appui long qui change l'ordre des notes.

## Les fichiers

| Sujet | Calcul pur (`src/domain/`) | Écran (`src/ui/`) |
|---|---|---|
| Notes | `postit.ts` (écriture : `src/services/postit.ts`, le seul) | `penseBete.ts`, `deplacer.ts` (appui long) |
| Alertes | `alertes.ts` | `sourcesAlertes.ts` (ce qu'elles lisent) |
| Grand bloc, retour, 10 min, glisser | `accueil.ts` | `accueil.ts`, `reouverture.ts`, `retourLecture.ts` |
| Agenda du jour | `semaine.ts` (`unJour`, le même contenu que l'onglet Agenda) | `sourcesSemaine.ts` (partagé avec `agendaSemaine.ts`) |
| Cours de demain | | `coursDemain.ts` |
| Pause | `pause.ts` | `pause.ts` |

Style : `src/accueil.css` (la pause : fin de `src/styles.css`). Police des notes : `@fontsource/patrick-hand`, version exacte, servie par le site.

## Règles à ne pas casser

- Une note est une ligne `postit:<id>` du magasin `reglages` (texte de 140 signes au plus, `jour`, `cree`, `couleur` 0 à 3, `rang`). Une ligne illisible est ignorée, jamais effacée. « Fait » la met à la corbeille (30 jours). L'ordre s'enregistre en **une seule écriture**.
- Les alertes ne sont jamais enregistrées. Rouge : la sauvegarde bloquée seulement. Jour de repos : la sauvegarde et la colle seulement. « J commencé » : à partir de 20 h 30, et jamais un J pas commencé.
- L'accueil n'écrit rien d'autre : ni les dates, ni l'ordre, ni la place des J. `tableau.ensemble()` est appelé **une fois par dessin**.
- Le grand bloc ne prend jamais un J prévu (cours pas encore ajouté) ni « Relire le CM d'anatomie ». Un J éclair sans place dans la journée (facultatif) n'y entre que s'il est commencé.
- Réouverture : la page reste si une séance, une fiche dans le lecteur, une fenêtre ou un texte pas enregistré est là (`pageGardee`, `garder`), et au retour de la connexion Google.
- La pause n'est proposée qu'après une réponse enregistrée, jamais au milieu d'une question de QCM ni pendant une relecture. Le chrono des séances et des QCM s'arrête pendant la pause (événement `pass-pause`). Tout est calculé avec des heures, jamais un compteur.
- `pass.depart` et `pass.pause` (stockage local, classe « jamais ») : jamais dans une sauvegarde.

## Pièges

- Le contrôle toutes les 30 secondes (`reouverture.ts`) ne renvoie **jamais** sur l'accueil : seul un retour le fait (app rouverte ou ramenée à l'écran).
- Un test qui avance l'horloge puis rouvre l'app sur la même page appelle `sansRetourAccueil` (`tests/aides/reouverture.ts`) avant de recharger.
- L'en-tête de l'accueil n'est jamais refait : le nuage de sauvegarde vient s'y poser.
- Pendant qu'un doigt est posé sur une note, l'écran n'est pas redessiné (`enDeplacement`), sinon la note partirait sous le doigt.
- `touchend` n'est pas toujours annulable (un défilement qui finit) : tester `e.cancelable`.
- Le coin arrondi d'un post-it est dessiné par `::before` : un vrai `border-radius` rétrécit la zone touchée (test des zones).
- WebKit de bureau n'a pas `Touch` : les tests fabriquent les gestes. Avec de vrais doigts : `E2E_BROWSER=chromium npm run e2e -- e2e/accueil.spec.ts`.

## Tests

`tests/{postit,alertes,accueil,pause}.test.ts` (calculs), `e2e/accueil.spec.ts` (écran).

## Bugs rencontrés pendant l'étape

- Un geste juste après un défilement essayait d'annuler un `touchend` non annulable (erreur dans la console). Test : « agenda du jour : glisser change de jour » sous Chromium.
- Le pense-bête dépassait sous la barre du bas ; un post-it arrondi avait un coin qu'on ne pouvait pas toucher. Test : « zones de toucher ».
- Un redessin pendant l'appui long pouvait faire rater le geste. Corrigé par `enDeplacement` ; pas de test qui le reproduise à coup sûr (il faut un redessin pile dans les 0,4 s).
- Écran allumé, le contrôle toutes les 30 secondes pouvait renvoyer sur l'accueil après un saut d'heure. Test : « n° 1 : le jour change, écran allumé » (`e2e/corrections.spec.ts`).
- Trouvés à la relecture : « Fait » oubliait une correction pas encore enregistrée ; « Autre jour » sans date enregistrait sans date ; un « Annuler » refusé ne disait rien ; un second doigt abandonnait le glisser ; une pause prise hors séance gardait la page au retour. Tests « relecture : … » dans `e2e/accueil.spec.ts`.

## Défauts laissés exprès

- Une relecture de plus de 2 h 30 est tenue pour oubliée ouverte : elle ne compte pas dans le travail sans arrêt.
- La pause ne voit que le travail fait dans le site (cartes, J, relecture, QCM) : un J noté « Fait » à la main ne compte pas.
- Si l'heure passe à la minute suivante pendant qu'une note est tenue, l'écran se met à jour au geste suivant ou 5 secondes après.
- « Réviser » lance la première matière qui a des cartes à revoir, comme le Planning, même si une séance d'une autre matière est commencée (le grand bloc la propose en « Reprendre »).
- Pas encore faits (remis à plus tard) : le minuteur affiché pendant un J, la rubrique « Fonctions par onglet ».

## Données et retour en arrière

**Aucun changement de format** : pas de nouveau magasin, la base reste en version 5. Seules nouvelles lignes : `postit:<id>` dans les réglages. Revenir à la version d'avant est sans risque : elle ignore ces lignes, et les garde.
