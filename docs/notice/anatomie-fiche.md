# Anatomie : le J0 attend la fiche

Écrit le 1ᵉʳ janvier 2027. Branche `claude/sweet-keller-jr1hrw`. Règles d'origine : cahier, section 10.5.

## Ce que ça fait

En anatomie seulement, la fiche de l'année arrive 3 à 12 jours après le CM.

- **Sans fiche** : aucun J, aucun J prévu, aucun soir réservé. « Mes cours » dit « En attente de la fiche ».
- **La fiche arrive** : le J0 (2 h) se place ce jour-là, et J1, J3, J7… partent de ce jour. La date du CM ne change pas.
  - Le site est sûr : il la rattache tout seul.
  - Un doute : « Est-ce la fiche de ce cours ? » en haut du Planning, « Oui, c'est sa fiche » ou « Non ».
  - Une erreur : détail du cours, « Ce n'est pas sa fiche » (tant qu'aucun J n'est fait).
- **14 jours sans fiche** : détail du cours, « Faire quand même ». Le J0 part aujourd'hui.
- **Le jour du CM** : « Relire le CM d'anatomie », 15 min, facultatif, à la place des cartes d'anatomie.

## Format des données et retour en arrière

Un seul champ facultatif de plus sur une ligne d'anatomie : `dep`.

| `dep` | Sens |
|---|---|
| absent | les J partent du CM (`j0`) ; sans pages ni J fait : en attente |
| un nombre (jour) | les J partent de ce jour |
| une liste | en attente, avec les numéros des chapitres que j'ai refusés pour ce cours : plus jamais proposés ni rattachés |

Rien d'existant n'est réécrit. On peut revenir à la version d'avant sans perdre de données, mais elle ignore `dep` : elle recompterait les J depuis le CM, et donnerait un J0 aux cours en attente.

## Détail technique

| Sujet | Fichiers et fonctions |
|---|---|
| Qui attend, d'où partent les J | `src/domain/methodeJ.ts` : `attendFiche`, `departJ`, `avecDepart`, `peutQuandMeme` ; état de case `attend-fiche` |
| Écriture, fiche sûre, refus, « Faire quand même » | `src/services/tableau.ts` : `corriger` (option `dep`), `ficheSure`, `refuserFiche`, `faireQuandMeme` |
| Rattachement tout seul | `src/services/validation.ts` : `rattacher` (ouverture, changements, toutes les 30 s ; 3 essais au plus) |
| « Relire le CM d'anatomie » | `src/domain/placement.ts` : `placeRelire` ; `tableau.ts` : `cmAnatomie`, `relire` |
| Écrans | `src/ui/planning.ts` : `vueFicheArrivee`, `detail`, `puces` ; `src/ui/journee.ts` : `vueAutrePlace` ; `src/ui/agendaSemaine.ts` |

### Règles à ne pas casser

- `l.j0` est **la date du CM** (affichage, tri, comparaison avec l'emploi du temps). Le jour du J0 est toujours `departJ(l)`.
- Une ligne sans `dep` qui a ses pages, ou un J fait, garde ses J. Un J fait : `dep` ne bouge plus.
- Les autres matières n'ont jamais `dep`.
- Changer les pages ne change pas `dep`. Seul le passage « sans pages » à « avec pages » le pose.
- Au moindre doute, `ficheSure` rend `null`. Sûr : même titre (ou chapitre que j'ai choisi), un seul chapitre possible, un seul cours pour lui (CM importés à venir compris), fiche complète d'un seul morceau.
- « Relire » est placé **après tout le reste** et ne compte ni dans l'heure de fin, ni dans l'équilibrage, ni comme un J.

### Pièges

- Une fiche d'anatomie de l'année précédente est refusée par `src/domain/rangement.ts` : c'est ce qui permet de dire « des pages = la fiche de l'année ».
- « Relire » passé : noté `relu` dans le plan gardé de l'appareil (magasin `placements`), jamais dans la sauvegarde. Sur un autre appareil, ou si ce plan est perdu, il peut donc reparaître le même soir.
- Annuler un geste doit repasser `dep` exactement comme avant (`dep: { valeur: l.dep }`), sinon `corriger` le pose à aujourd'hui.

### Tests

`tests/ficheAnatomie.test.ts` (chaque règle, sauvegarde et réouverture), `e2e/ficheAnatomie.spec.ts` (écrans). Les anciens tests qui supposaient un J0 le jour du CM posent maintenant `dep` à ce jour ; leurs attentes sont les mêmes. Une seule attente a changé, avec la règle : `tests/prevus.test.ts`, « CM d'anatomie : aucun J prévu ».

## Bugs rencontrés pendant le code

| Défaut | Cause | Test |
|---|---|---|
| « Relire » nommait une autre anatomie que celle du cours | le bloc reprenait la première anatomie de la liste, comme les 15 min de cartes | `e2e/ficheAnatomie.spec.ts`, « Relire le CM d'anatomie » |
| Une fiche refusée revenait toute seule après « Faire quand même » | le jour de départ remplace la liste des refus | `ficheAnatomie.test.ts`, « fiche refusée, puis… » |
| Après un « Non », plus aucune fiche au titre proche n'était proposée | le refus valait pour toutes | « « Non », ou « Ce n'est pas sa fiche » » |
| Un ancien cours déjà commencé recevait ses pages sans question | seul le champ `dep` était regardé, pas les J faits | « ancien cours sans pages mais déjà commencé » |
| Le plan du soir se refaisait quand l'heure de « Relire » passait | le soir de « Relire » était dans la clé du plan | « l'heure de « Relire » passe » |
| « Ce n'est pas sa fiche » puis « Annuler » pouvait perdre des pages « à vérifier » | leur place exacte n'est pas connue dans cet état | bouton absent tant que les pages sont à vérifier |

## Défauts laissés exprès

- « Simuler une date » (réglages) ne connaît que les cours ajoutés, pas les CM importés à venir, comme pour les J prévus.
- Après « Faire quand même », ou si un J est déjà fait, la fiche n'est jamais rattachée toute seule : le site demande.
- Une fiche refusée par erreur n'est plus proposée : la choisir dans « Chapitre », détail du cours.
- « Anatomie par jour » à 0 coupe aussi « Relire le CM d'anatomie ».
- Le soir réservé n'existe que les jours où il est réglé (pas le week-end) : fiche arrivée un autre jour, le J0 va dans les plages.
