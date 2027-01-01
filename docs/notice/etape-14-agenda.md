# Onglet Agenda (étape 14)

Écrit le 1ᵉʳ janvier 2027. Branche `claude/practical-planck-fdkz7x`. Demande d'origine : `../etape-14-message.md` ; choix expliqués : `../etape-14-preparation.md` ; maquettes : `../apercu-14/`.

## Ce que ça fait

Une semaine, du lundi au dimanche, en deux présentations des mêmes blocs :
- **Liste** : blocs serrés, une seule ligne « Midi » à la même hauteur sur les 7 jours.
- **Grille** : 1 h = 96 px, 44 px au minimum ; à la même heure, deux blocs côte à côte, au-delà « +N ».

On y voit les J (faits en gris, en retard avec un contour, prévus en pointillés), les cours importés, le tutorat (seul bloc avec une étiquette), les cartes à revoir, le J éclair, l'anatomie, mes rendez-vous Google et « Occupé ». La pastille « N en attente » (aujourd'hui) ne compte que les J qui n'ont de place aucun jour. Après aujourd'hui, les heures disent « vers ».

Toucher un bloc ouvre sa fiche, avec les mêmes boutons que dans « Ma journée ». En haut : ‹ ›, « Cette semaine », « Liste / Grille », « Occupé », « Importer », « Afficher les J ».

**Pas montrés** (demande du 1ᵉʳ janvier 2027, après les tests iPad) : les événements Google en **journée entière** dont le titre commence par « [Mineure] » (`src/domain/semaine.ts`, test « journée entière « [Mineure]… » »). Avec une heure, ils restent montrés et bloquent les J. C'est de l'affichage seulement : rien n'est changé dans Google Agenda ni dans les données. La liste « Mon agenda, les 7 prochains jours » du Planning les montre toujours.

## Format des données et retour en arrière

**Le format des données n'a pas changé** : on peut revenir à la version d'avant sans risque. La seule nouveauté est la vue choisie (`pass.agenda.vue`), gardée sur l'appareil seulement. L'onglet n'écrit rien dans la base ni dans Google Agenda ; seuls les boutons des fiches écrivent, par les mêmes chemins que « Ma journée ».

## Détail technique

| Sujet | Fichiers et fonctions |
|---|---|
| Quels blocs, à quel jour, dans quel état | `src/domain/semaine.ts` (`semaine`, `sansAucunJour`, `sansJ`, `heuresBloc`) : calculs purs, sources passées en fonctions |
| Places de la Grille, heure d'ouverture | `semaine.ts` (`bornes`, `disposer`, `ouvertureGrille`) |
| Écran, fiches, pied, messages | `src/ui/agendaSemaine.ts` ; CSS à la fin de `src/ecrans.css` (classes `ag-`) |
| Fiche d'un J (partagée avec le Planning) | `src/ui/ficheJ.ts` |
| Détails des cours, du tutorat, de Google, d'« Occupé » | `coursImportes.ts`, `tutorat.ts`, `journee.ts` (les mêmes que « Ma journée ») |
| « Ajouter à mes cours », « Voir dans Mes cours » | `planning.ts` (`demanderAuPlanning`) : le formulaire n'existe que dans le Planning |
| Retour à l'Agenda après une séance ou une fiche | `retourLecture.ts` (`partirDeAgenda`, `venuDeAgenda`), `seance.ts` (`quitter`), `aRetrouver` dans `agendaSemaine.ts` ; gardé en mémoire seulement |
| Google depuis le lundi | `src/services/agenda.ts` (`jour`, `bloque`) |

### Règles à ne pas casser

- L'écran ne recalcule jamais un J : il montre ce que rend `tableau.ensemble()`, appelé une fois par dessin.
- Une semaine passée n'appelle ni `liste`, ni `demain`, ni `aVenir`.
- `agenda.jour` montre les jours passés de la semaine ; `agenda.bloque` (le plan) ne lit que d'aujourd'hui.
- Le lancement d'une séance (J, cartes, J éclair, anatomie) n'est proposé que le jour même.
- Jamais « vide » à tort : « Chargement… » tant que les données ne sont pas lues ; le pied dit toujours ce que vaut la lecture de Google.
- Un texte venu de Google ou d'un PDF est affiché comme du texte (`h()`), jamais comme du HTML.

### Pièges

- Les appuis sur une fiche sont ignorés 350 ms après son ouverture (double appui), sauf sur la croix. Un test doit attendre.
- La Grille ne peut se placer sur son heure qu'une fois à l'écran (`aCadrer`).
- La semaine défile de haut en bas, et de côté sur un écran étroit : `tests/aides/zones.ts` en tient compte.
- Un cours importé n'est montré que s'il a `ag` (importé avant d'avoir lieu).

### Tests

- `tests/semaine.test.ts` : calculs, semestres au hasard (chaque J exactement une fois), Grille.
- `e2e/agenda.spec.ts` (données inventées : `tests/aides/agenda.ts`) ; mauvais compte Google : `e2e/google.spec.ts`.

## Bugs rencontrés pendant le code

| Défaut | Cause | Test |
|---|---|---|
| Après le 18 avril, « plus aucun J » à côté d'un J0 | un J0 d'un cours d'avant reste dû | « messages : … après le 18 avril » |
| La croix d'une fiche ignorait un appui rapide | la garde contre le double appui prenait tout | « Grille : … « +1 » à trois » |
| Mauvais compte Google : le pied disait « lu à » sans prévenir | l'état de la lecture ne change qu'à la lecture suivante | `google.spec.ts`, « onglet Agenda avec un autre compte » |
| « J éclair », anatomie ou cartes commencées sans place : rien dans l'Agenda | la semaine ne lisait que les blocs du plan | `semaine.test.ts` « ce qui se lance sans heure » ; « J éclair sans place aujourd'hui » |
| « +2 » au lieu de « +1 » en Grille | le nombre ne comptait pas plusieurs blocs dans une colonne | `semaine.test.ts` « « +N » de la Grille » |
| Après le 19 avril, le pied disait « lu à » alors que les rendez-vous ne sont pas montrés | Google n'est plus lu à partir de cette date | « après le 18 avril, un J0… » |

## Défauts laissés exprès

- Après le 18 avril, Google Agenda n'est plus lu (comme avant l'étape 14) ; le pied le dit.
- Vacances et jour de repos : les J « Si tu veux avancer » de « Ma journée » ne sont pas dans la semaine (ils sont facultatifs et sans heure).
- Les semaines passées n'ont pas les rendez-vous Google : ils ne sont pas gardés. La semaine en cours les a depuis le lundi.
- Un J fait sur papier (« Déjà fait ») n'a pas d'heure : il est sur la ligne « journée ».
- Une base venue d'une version plus récente du site laisse tous les écrans sur « Chargement… », Agenda compris (ancien).
