# Étape 14 : brouillon du message de codage

À copier dans une **nouvelle session** (modèle Sonnet), après avoir :

1. testé l'étape 13 bis sur l'iPad ;
2. fusionné l'étape 13 bis dans `main` ;
3. fait coder, tester et fusionner la **correction de la 13 bis** (cartes et J éclair tous les jours, CM à valider) ;
4. répondu aux questions de la partie 5 de `docs/etape-14-preparation.md`.

Écris tes réponses à la place indiquée. Sans réponse, les propositions s'appliquent.

---

## Message à copier

Code l'étape 14 (onglet Agenda), avec deux vues au choix : Liste et Grille.

Lis d'abord `docs/etape-14-preparation.md` (branche `claude/preparation-14`) et regarde les captures de `docs/apercu-14/`. Reprends ce document et ces captures dans ta branche. Vérifie que l'étape 13 bis et sa correction (cartes et J éclair tous les jours, CM à valider) sont dans `main` ; sinon, arrête-toi et dis-le-moi. Vérifie aussi que le document correspond encore au code.

Mes réponses : Q1 … · Q2 … · Q3 … · Q4 … · Q5 … · Q6 … · Q7 … · Q8 … · Q9 … · Q10 … · Q11 …
(sans réponse : la proposition du document)

### Règles

- Tu ne simplifies, ne repousses et ne retires **aucun point** sans me le demander. Si un point est trop compliqué ou coûte trop, continue les autres et pose la question dans le compte rendu.
- Chaque point a **sa preuve** : un test nommé qui passe, ou une capture que tu as regardée. Un point sans preuve est marqué « pas fait ».
- Je ne déplace jamais un J à la main : aucun glisser-déposer, aucune heure modifiable.
- L'onglet Agenda **n'écrit rien dans Google Agenda**. La seule donnée nouvelle est la vue choisie (clé locale « jamais » sauvegardée). Si tu penses devoir écrire ou enregistrer autre chose, arrête-toi et demande.
- L'agenda est fait pour un humain : mots simples, pas d'identifiant, pas de code d'erreur à l'écran.
- Dépôt public : données inventées seulement.
- Un commit par point (ou par petit groupe), poussé à chaque fois. Bug trouvé : d'abord le test qui le reproduit.

### À faire, avec la preuve attendue

1. **Calcul de la semaine** (`src/domain/semaine.ts`, sans écran) : les blocs de chaque jour, triés par heure de début.
   Preuve : `tests/semaine.test.ts`, chaque J d'une semaine apparaît exactement une fois, sur des semestres inventés au hasard.
2. **J faits** : au jour où ils ont été faits, en gris ; avec l'heure s'ils sont faits dans le site, sinon sur la ligne « journée ».
   Preuve : un test pour chacun des deux cas.
3. **J en retard** : avec une place, contour épais et les mots « en retard » ; sans place, une seule pastille « N en attente » aujourd'hui, qui ouvre leur liste.
   Preuve : test de calcul, puis test d'écran qui ouvre la liste et une fiche.
4. **J « prévus »** : pointillés et le mot « prévu » ; heures « vers » après aujourd'hui.
   Preuve : test d'écran.
5. **Rien en double** : un cours importé et son événement Google font un seul bloc ; les événements de « Révisions » du site ne sont jamais dessinés.
   Preuve : test avec le faux Google.
6. **La vue semaine, en deux présentations** : 7 jours du lundi au dimanche, ‹ ›, « Cette semaine », dates en français, légende, ligne « journée », couleurs des matières, J remplis et cours en contour, tutorat avec son étiquette, Repos et vacances. Un bouton « Liste / Grille » ; les deux vues viennent du même calcul (partie 1.7 du document).
   Preuve : `e2e/agenda.spec.ts` (mêmes blocs dans les deux vues) et des captures iPad en paysage des deux vues, comparées à `docs/apercu-14/`.
7. **Liste : trois bandes communes** à toute la semaine : matin (début avant 12 h), après-midi (12 h à 19 h), soir (à partir de 19 h). Chaque bande a la hauteur du jour le plus rempli. La durée est écrite sur chaque J.
   Preuve : test d'écran qui mesure les positions (aucun bloc du soir à la hauteur d'un bloc d'après-midi) et vérifie la durée sur chaque J ; capture d'une semaine chargée.
8. **Grille à l'échelle** : 1 h = 120 px, au moins 44 px par bloc, titres sur deux lignes, défilement, ouverture sur l'heure utile, deux choses à la même heure côte à côte (partie 1.7, point 3).
   Preuve : test des hauteurs (proportionnelles à partir de 22 min, jamais sous 44 px, aucun recouvrement), test de la position à l'ouverture, captures regardées.
9. **J éclair et cartes à revoir sur tous les jours**, avec leur durée estimée (« ≈ 15 min »), lançables le jour même seulement. L'Agenda affiche ce que rend la correction de la 13 bis, **sans rien recalculer**. Google Agenda ne change pas.
   Preuve : test qui compare chaque jour de l'Agenda à ce que rend le service ; test « Commencer » aujourd'hui, « À lancer … » les autres jours ; tests de Google Agenda inchangés.
10. **CM à valider** : le CM et ses J restent, grisés avec contour en tirets, ⚠ et « à valider », jours passés compris ; rappel « ⚠ N CM à valider » dans les deux vues, qui ouvre la liste avec les boutons. L'Agenda affiche ce que rend la correction de la 13 bis, **sans rien recalculer**. Rien de cela ne va dans Google Agenda.
   Preuve : les tests « CM à valider » de la partie 7.1 du document ; une capture d'un jour passé avec un CM à valider.
11. **Fiche de J commune** : sors le détail d'un J de `src/ui/planning.ts` dans `src/ui/ficheJ.ts`, sans rien changer au Planning, dans son propre commit.
   Preuve : `e2e/planning.spec.ts` passe **sans être modifié**.
12. **Fiche dans l'Agenda** : toucher un J l'ouvre (aujourd'hui, à venir, prévu, fait, sans place, renfort), avec les boutons de la partie 1.6 du document.
   Preuve : un test par cas ; « Déjà fait » puis « Annuler » depuis l'Agenda, et le Planning montre la même chose.
13. **Retour à l'Agenda** après « Commencer » et après « Lire le cours », sur la même semaine.
   Preuve : test d'écran pour les deux.
14. **Autres blocs** : cours (« Changer ce cours »), tutorat, événement Google (« Ne pas compter »), Occupé.
    Preuve : un test par détail.
15. **Boutons « Occupé », « Importer », « Afficher les J »** (ce dernier cache les J et les J éclair, pas les cartes ni les CM ; il revient à « affiché » à la réouverture).
    Preuve : test d'écran ; avec les J masqués, aucune écriture et Google Agenda inchangé.
16. **Jours passés de la semaine en cours** avec mes événements Google (si Q1 = oui), dans un commit à part. Le plan des J ne lit toujours qu'à partir d'aujourd'hui.
    Preuve : test de lecture, et les tests du plan inchangés.
17. **Aucune écriture** depuis l'onglet.
    Preuve : le faux Google ne reçoit aucune demande d'écriture causée par l'onglet ; les magasins de la base sont identiques avant et après avoir navigué.
18. **Réouverture de l'app** :
    a. rouverte sur l'Agenda, elle montre la semaine **du jour**, pas celle que je regardais, sans fiche ouverte ;
    b. une séance de J interrompue propose « Reprendre » ;
    c. les J sont de nouveau affichés ;
    d. hors connexion, la semaine s'affiche avec l'heure de la dernière lecture ;
    e. la vue choisie (Liste ou Grille) est toujours là.
    Preuve : un test par cas, avec rechargement de la page.
19. **Messages d'erreur et d'attente**, une phrase simple chacun, et jamais une semaine « vide » à tort :
    a. données en cours de lecture (« Chargement… ») ;
    b. Google jamais lu ;
    c. hors connexion ;
    d. session Google expirée (bandeau à toucher) ;
    e. mauvais compte Google ;
    f. refus de Google (403, autorisation ou API) ;
    g. une lecture ratée : l'ancienne lecture reste, avec son heure ;
    h. base en lecture seule : les boutons qui écrivent sont grisés ;
    i. après le 18 avril : « Depuis le 19 avril, plus aucun J. »
    Preuve : un test par message.
20. **Cas limites** : changement d'heure (28 mars et fin octobre), travail après minuit (bascule à 4 h), événement sur plusieurs jours, journée entière, chevauchements (aucun bloc caché).
    Preuve : un test par cas.
21. **Au doigt** : zones d'au moins 44 × 44, deux appuis rapprochés ne déclenchent rien.
    Preuve : `verifierZones` sur la semaine chargée, la semaine vide, la fiche et chaque détail ; test du double appui.
22. **Vitesse** : ouvrir la semaine avec un semestre inventé prend moins de 500 ms.
    Preuve : la mesure, dite dans le compte rendu.

### Fin d'étape

Tous les tests (`npm run types`, `npm test`, `npm run e2e`), le relecteur, les corrections, puis tous les tests à nouveau. Version de test sous `/preview/`, rien sur `main` sans mon « validé ».

Compte rendu avec un tableau : les 22 points, « fait / partiel / pas fait », et la preuve de chacun. Puis les vérifications sur l'iPad (partie 7.2 du document), une action par ligne.
