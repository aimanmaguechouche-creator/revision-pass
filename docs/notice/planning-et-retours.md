# Ma journée, retours depuis une fiche, champs date (demande de fusion n° 21)

Écrit le 1ᵉʳ janvier 2027. Branche `claude/nice-ride-84c9sg`.

## Ce que ça fait

1. **Cours, page d'une matière** : le grand bloc dit « J0 à faire » et « 11 cartes à revoir » (chacun s'il existe).
2. **Cartes lancées du Planning** : à la fin, « Ensuite : <matière>, N cartes » s'il en reste une autre, et « Retour au Planning ».
3. **« Lire le cours »** depuis le Planning, une séance ou Flashcards : le retour dit « ‹ Planning », « ‹ Séance » ou « ‹ Flashcards » et ramène au même endroit. Depuis une séance, la carte revient du côté où je l'ai quittée (réponse).
4. **Ma journée, bande des jours** : elle montre les 7 jours qui contiennent le jour choisi. Sur un autre jour qu'aujourd'hui : « Ces boutons concernent aujourd'hui ».
5. **Ma journée, page d'un autre jour** : un J dû aujourd'hui mais passé à ce jour-là a « Commencer » ou « Reprendre », « Lire le cours », « Déjà fait » (et « Placer ce soir » s'il y a lieu). Un J pas encore dû : « Lire le cours » seulement, s'il a une fiche.
6. La section « Passés à un autre jour » n'existe plus. **« Sans place »** ne liste que les J qui n'ont de place aucun jour. Si aujourd'hui n'a plus de J, une ligne dit où ils sont (« 2 J passés à demain. »).
7. **Champs date et heure** : plus de débordement sur iPad ; une date vide dit « Choisir une date ».
8. **Flashcards** : le bloc « J éclair » est aligné sur les blocs de matières, avec son titre au-dessus.

## Détail technique

Tout est dans `src/ui/` et deux feuilles de style. Rien dans `src/domain/` ni `src/services/`.

| Sujet | Fichiers et fonctions |
|---|---|
| Retour depuis une fiche | `retourLecture.ts` (`partirLire`, `retourLecture`) ; `ongletCours.ts` (`retourAilleurs`) ; appelants : `planning.ts` (`lireCours`), `seance.ts` (`partirVers`), `flashcards.ts` |
| Page d'un autre jour | `planning.ts` (`actionsAilleurs`, `actionsJ`) ; `journee.ts` (`vueSuite`, paramètre `dire.actions`) |
| « Sans place », ligne « J passés » | `planning.ts` (`sansJour`, `vueJour`) ; `journee.ts` (`phraseTousPartis`) |
| Bande des jours | `planning.ts` (`bande`, `vueJournee`) |
| « Ensuite » | `journee.ts` (`cartesParMatiere`, partagé avec les boutons du Planning) ; `seance.ts` (`vueFin`) |
| Champs date | `heure.ts` (`champDate`), utilisé par `planning.ts`, `journee.ts`, `repos.ts`, `reglagesRevision.ts` ; `styles.css` (`input[type='date']`, `[data-vide]`) |
| J éclair, grand bloc | `flashcards.ts` (`blocEclair`) ; `ecrans.css` (`.fc-eclair`, `.eclair-bloc`) ; `infosChapitre.ts` (`texteAFaire`) |

### Règles à ne pas casser

- **Aujourd'hui et un autre jour partagent les mêmes gestes** : un bouton de J s'ajoute dans `actionsJ`, jamais en double.
- **« Dû aujourd'hui »** (`actionsAilleurs`) : le J est dans la liste du jour (sans place, repoussé ou facultatif) avec une date passée ou du jour. Même identifiant, ou J d'aujourd'hui « regroupé avec » celui du bloc. **Jamais « un J du même cours »** : voir les bugs.
- « Sans place » = `ailleurs.get(id)` absent. Un J qui a un jour, même lointain, n'y va pas.
- Tout nouvel endroit qui ouvre une fiche hors de l'onglet Cours passe par `partirLire`.
- Tout nouveau champ date passe par `champDate`. Si le code écrit `x.value` lui-même, il retire ou remet aussi `data-vide` (voir le bouton « Demain » de « Simuler une date », `reglagesRevision.ts`).
- `tableau.ensemble()` est appelé une fois par dessin (règle déjà dans `CLAUDE.md`).

### Pièges

- `retourLecture`, `aRetrouver` (bloc et jour à rouvrir) et `dosARetrouver` (carte retournée) sont **en mémoire seulement**. Ils ne servent que si je touche le lien de retour de la fiche ; tout autre changement de page les oublie.
- `actionsJ` : « Déjà fait » ouvre la question du ressenti dans le bloc ouvert (`choisi = bloc`). Avec l'identifiant du J à la place de celui du bloc, la question disparaît quand les deux diffèrent.
- « Placer ce soir » depuis un autre jour remet la page sur aujourd'hui, sinon le J disparaît sous le doigt.
- Toucher deux fois le même bloc de « Ma journée » le désélectionne (utile à savoir dans les tests).
- Deux publications de la version de test peuvent se suivre de près : vérifier `preview/version.json`.

### Tests

- `e2e/planning.spec.ts` : « page d'un autre jour… », « un J sans place aucun jour… », « aujourd'hui sans aucun J… », « J0 sans place… », « Placer ce soir puis Pas ce soir… », « bande des 7 jours… », « cartes à revoir lancées du Planning… ».
- `e2e/revision.spec.ts` (retour à la séance côté réponse, bloc J éclair), `e2e/flashcards.spec.ts` (« ‹ Flashcards »), `e2e/reglages.spec.ts` (champs date et heure), `e2e/corrections.spec.ts` (« J7 à faire »).
- Commande : `npm run e2e -- e2e/planning.spec.ts`. Dans la session cloud, précéder de `GALLIUM_OVERRIDE_CPU_CAPS=sse4.1`.

## Bugs rencontrés et leur cause

| Bug | Cause | Test |
|---|---|---|
| « J0, 11 cartes » trompait | deux choses différentes écrites à la suite | « J0/J7 à faire » seulement |
| Retour d'une fiche vers l'onglet Cours au lieu de là d'où je venais | le lecteur ne savait pas d'où je venais | oui |
| Bande figée au-delà de 7 jours | elle partait toujours d'aujourd'hui | oui |
| Champs date et heure débordant sur iPad | largeur propre de Safari | en partie (voir plus bas) |
| Bloc J éclair pas aligné ; un long bouton le grandissait | bloc construit autrement que les matières ; bouton à côté du texte | oui |
| Pas d'espace insécable avant « : » | oubli | **non** |
| Carte côté question au retour de la fiche | le côté n'était pas retenu | oui |
| Pendant l'écriture : le J7 à venir proposait de faire le J0 du même cours | recherche par cours au lieu du J | oui |
| Tests devenus faux après la bande et la suppression de la section | ils lisaient l'ancien écran | réécrits |

**Corrigés sans test** : « 11 cartes à revoir » sur le grand bloc ; l'espace insécable ; le champ date de « Ajouter un cours » (seuls les Réglages sont testés). Le débordement réel d'un iPad ne se reproduit pas dans les tests : ils vérifient seulement que la largeur propre de Safari est retirée.

**Chemins sans test** (pas des bugs connus) : J regroupé dans un J d'un autre jour (« Aujourd'hui, c'est le … qui est à faire. ») ; ligne « J passés » avec plusieurs jours ou un J regroupé ; « Reprendre » depuis un autre jour.

## Défauts laissés exprès

- Un J **avancé** resté sans heure n'est plus listé : il n'est pas encore dû, et la section a été supprimée. Il se note dans « Saisie du soir ». Rare (équilibrage coupé par défaut ; veille d'un repos).
- Les mentions « reporté (jour de repos) » et « repoussé », avec leur explication, n'apparaissent pas sur la page d'un autre jour : seuls les gestes y ont été ajoutés. Le test qui lisait « repoussé » dans l'ancienne section vérifie maintenant les boutons du J sur la page de demain.
- Retour par un autre chemin que le lien (ou app rouverte) : ni bloc rouvert, ni carte retournée (rien n'est enregistré).
- La bande avance par tranches de 7 jours depuis aujourd'hui, pas par semaines du lundi.
- « Choisir une date » est une image de fond : VoiceOver lit le nom du champ, pas cette phrase.
- Un échec d'affichage vu une fois dans la suite complète (`e2e/app.spec.ts`, 1920 × 1080, page Cours), réussi 5 fois sur 5 ensuite et sur GitHub : cause inconnue.

## Données

**Le format des données n'a pas changé** : rien de nouveau dans la base, dans le Drive ni dans Google Agenda. « Déjà fait » depuis un autre jour écrit exactement ce que le même bouton écrit aujourd'hui.
**Revenir à la version d'avant est sans risque** (demande de fusion qui annule celle-ci).
