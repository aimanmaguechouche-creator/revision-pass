// TOUTES les consignes envoyées à Gemini, et les modèles préférés (section 2.4) : un seul fichier, facile à relire et à modifier.
// Aucun identifiant de modèle n'est écrit ailleurs dans le code.
import type { Limites, Niveau } from './gemini';

// ---- modèles préférés (relevé de la page « Rate limit » du 18 décembre 2026) -------------------------------------
// `noms` : nom affiché par Google ou identifiant ; le site les cherche dans la liste des modèles disponibles avec la clé.
export interface ModelePrefere { noms: string[]; niveau?: Niveau; limites: Limites }
export const TEXTE_PREFERES: ModelePrefere[] = [
  { noms: ['Gemini Helium', 'gemini-helium'], niveau: 1, limites: { parMinute: 5, jetonsMinute: 250_000, parJour: 20 } },
  { noms: ['Gemini 4 Hydrogen', 'gemini-4-hydrogen'], niveau: 1, limites: { parMinute: 5, jetonsMinute: 250_000, parJour: 20 } },
  { noms: ['Gemini 3.8 Flash', 'gemini-3.8-flash'], niveau: 2, limites: { parMinute: 5, jetonsMinute: 250_000, parJour: 20 } },
  { noms: ['Gemini 3.6 Flash', 'gemini-3.6-flash'], niveau: 2, limites: { parMinute: 5, jetonsMinute: 250_000, parJour: 20 } },
  { noms: ['Gemini 3 Flash', 'gemini-3-flash'], niveau: 2, limites: { parMinute: 5, jetonsMinute: 250_000, parJour: 20 } },
  { noms: ['Gemini 3.5 Flash-Lite', 'gemini-3.5-flash-lite'], niveau: 3, limites: { parMinute: 15, jetonsMinute: 250_000, parJour: 500 } },
  { noms: ['Gemini 3.1 Flash-Lite', 'gemini-3.1-flash-lite'], niveau: 3, limites: { parMinute: 15, jetonsMinute: 250_000, parJour: 500 } },
];
export const VOIX_PREFERES: ModelePrefere[] = [
  { noms: ['Gemini 3.8 Flash TTS', 'gemini-3.8-flash-tts'], limites: { parMinute: 3, jetonsMinute: 10_000, parJour: 10 } },
  { noms: ['Gemini 3.8 Flash-Lite TTS', 'gemini-3.8-flash-lite-tts'], limites: { parMinute: 3, jetonsMinute: 10_000, parJour: 10 } },
  { noms: ['Gemini 3.1 Flash TTS', 'gemini-3.1-flash-tts'], limites: { parMinute: 3, jetonsMinute: 10_000, parJour: 10 } },
  { noms: ['Gemini 2.5 Flash TTS', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-flash-tts'], limites: { parMinute: 3, jetonsMinute: 10_000, parJour: 10 } },
];
export const CONVERSATION_PREFERES: ModelePrefere[] = [
  { noms: ['Gemini 4 Live', 'gemini-4-live'], limites: { parMinute: null, jetonsMinute: 65_000, parJour: null } },
  { noms: ['Gemini 3.8 Live', 'gemini-3.8-live'], limites: { parMinute: null, jetonsMinute: 65_000, parJour: null } },
];
export const VERIFICATEUR_PREFERES: ModelePrefere[] = [
  { noms: ['Gemini Decision 2', 'gemini-decision-2'], limites: { parMinute: 200, jetonsMinute: 50_000, parJour: 10_000 } },
  { noms: ['Gemini Decision 1', 'gemini-decision-1'], limites: { parMinute: 200, jetonsMinute: 50_000, parJour: 10_000 } },
];
export const DICTEE_PREFERES: ModelePrefere[] = [
  { noms: ['Gemini Transcribe 1', 'gemini-transcribe-1'], limites: { parMinute: 30, jetonsMinute: 100_000, parJour: 300 } },
];

// ---- lecture de la première page d'une fiche scannée (tâche « lecture-page », niveau 3) ---------------------------
export const CONSIGNE_COUVERTURE = [
  'Tu lis la première page (couverture) d\'une fiche de cours de PASS, donnée en image.',
  'Recopie seulement ce qui est écrit, sans rien deviner. Si une information n\'est pas écrite ou est illisible, mets null.',
  '- edition : l\'année universitaire écrite (ex. « 2025-2026 »).',
  '- matiere : l\'intitulé de matière ou d\'UE écrit au-dessus du titre, tel quel.',
  '- numero : le numéro de la fiche (« Fiche de cours n°10 » → 10).',
  '- titre : le titre du chapitre.',
  '- partie et total : « 2/4 » ou « 2sur4 » → partie 2, total 4 ; « Partie 3 » seule → partie 3, total null. Si la page ne fait que lister plusieurs parties avec leurs pages, partie null et total null.',
  '- fin : vrai si la page indique « FIN » ou la dernière partie ; « jusqu\'à la fin » ne compte pas.',
  '- plages : chaque ligne qui donne les pages d\'une partie, avec partie, debut et fin : « Partie 1 pages 1 à 14 » → 1, 1, 14 ; « Partie 1 : jusqu\'à la page 4 incluse » → 1, null, 4 ; « Partie 2 : de la page 5 jusqu\'à la fin » → 2, 5, null. Mets null pour un début ou une fin qui n\'est pas écrit, sans le calculer. Aucune ligne de ce type : liste vide.',
  '- couverture : vrai si la page est bien une couverture de fiche de cours, faux sinon.',
].join('\n');
export const SCHEMA_COUVERTURE = {
  type: 'OBJECT',
  properties: {
    couverture: { type: 'BOOLEAN' },
    edition: { type: 'STRING', nullable: true },
    matiere: { type: 'STRING', nullable: true },
    numero: { type: 'INTEGER', nullable: true },
    titre: { type: 'STRING', nullable: true },
    partie: { type: 'INTEGER', nullable: true },
    total: { type: 'INTEGER', nullable: true },
    fin: { type: 'BOOLEAN' },
    plages: { type: 'ARRAY', items: { type: 'OBJECT', properties: { partie: { type: 'INTEGER' }, debut: { type: 'INTEGER', nullable: true }, fin: { type: 'INTEGER', nullable: true } }, required: ['partie', 'debut', 'fin'] } },
  },
  required: ['couverture', 'edition', 'numero', 'titre', 'partie', 'total', 'fin', 'plages'],
} as const;

// ---- lecture d'une page de fiche avant les flashcards (tâche « lecture-page ») --------------------------------------------
// Page scannée : tout le texte. Page de biostatistique ou de biophysique : seulement les formules (en morceaux dans le texte du PDF)
// et le repère F, qui est une image.
export const CONSIGNE_PAGE_SCANNEE = [
  'Tu recopies une page d\'une fiche de cours de PASS, donnée en image. Recopie seulement ce qui est écrit, sans rien deviner ni résumer.',
  '- lignes : chaque ligne de la page, dans l\'ordre de lecture ; pour un tableau, « titre de la ligne | contenu ». Ignore le logo, l\'en-tête, le pied de page et le filigrane.',
  '- Écris les formules en LaTeX entre $…$.',
  '- etoiles : nombre d\'étoiles (✪) placées à la fin de cette ligne, 0 s\'il n\'y en a pas.',
  '- retire : vrai si le passage est à la fois surligné en bleu ET barré ; si une ligne n\'est barrée qu\'en partie, fais deux lignes.',
  '- formules : chaque formule de la page, une seule fois (nom, latex sans $, etoiles). formulaire : vrai SEULEMENT si un repère F (lettre F blanche dans un rond noir) est placé à côté ; une lettre F dans une formule n\'est jamais un repère. Aucune formule : liste vide.',
].join('\n');
const LISTE_FORMULES = { type: 'ARRAY', items: { type: 'OBJECT', properties: { nom: { type: 'STRING' }, latex: { type: 'STRING' }, formulaire: { type: 'BOOLEAN' }, etoiles: { type: 'INTEGER' } }, required: ['nom', 'latex', 'formulaire', 'etoiles'] } } as const;
export const SCHEMA_PAGE_SCANNEE = {
  type: 'OBJECT',
  properties: { lignes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { texte: { type: 'STRING' }, etoiles: { type: 'INTEGER' }, retire: { type: 'BOOLEAN' } }, required: ['texte', 'etoiles', 'retire'] } }, formules: LISTE_FORMULES },
  required: ['lignes', 'formules'],
} as const;
export const CONSIGNE_FORMULES = [
  'Tu relèves les formules écrites sur une page d\'une fiche de cours de PASS (biostatistique ou biophysique), donnée en image. Recopie seulement ce qui est écrit, sans rien deviner.',
  '- formules : chaque formule, relation ou valeur de constante, une seule fois. Aucune formule sur la page : liste vide.',
  '- nom : ce que la formule donne, d\'après la page (« Énergie d\'un photon »).',
  '- latex : la formule complète en LaTeX, sans $.',
  '- formulaire : vrai SEULEMENT si un repère F (lettre F blanche dans un rond noir) est placé à côté de cette formule. Une lettre F qui fait partie d\'une formule (force, constante de Faraday) n\'est jamais un repère.',
  '- etoiles : nombre d\'étoiles (✪) placées à côté de la formule, 0 s\'il n\'y en a pas.',
  'Ignore ce qui est barré.',
].join('\n');
export const SCHEMA_FORMULES = {
  type: 'OBJECT',
  properties: { formules: LISTE_FORMULES },
  required: ['formules'],
} as const;

// ---- génération des flashcards (tâche « flashcards », sections 9.1 et 9.2) ---------------------------------------------------
// Dites pareil à l'écriture et à la relecture. Longueurs : mêmes repères que `versoLong` (flashcards.ts).
const REGLE_VERSO = [
  'Verso : le strict nécessaire pour répondre à la question. Un mot, un chiffre, quelques mots, ou une liste courte. Une vraie liste s\'écrit avec un élément par ligne, jamais à la suite avec des « ; ». Pas de phrase si quelques mots suffisent ; aucune explication, justification ni précision que la question ne demande pas. Repères : environ 120 caractères au plus pour une réponse simple, environ 60 par ligne pour une liste (formules exclues), et le plus souvent bien moins.',
  'Exemple, à la question « Quelle protéine motrice s\'associe aux filaments d\'actine ? ». Mauvais : « Il s\'agit de la myosine, une protéine motrice qui se fixe sur les filaments d\'actine et les fait glisser en utilisant l\'énergie de l\'ATP. » Bon : « La myosine. »',
].join('\n');
const REGLE_QUESTION = 'La question demande TOUT ce que la réponse contient : si la réponse donne des phases et leur durée, la question demande les phases « et leur durée respective ».';
// Une carte sur 17 contenait la démonstration (iPad, 23/12/2026) : dit aussi à la relecture.
const REGLE_FORMULE = 'Une carte de formule donne la formule finale, ses conditions d\'application et le sens de ses symboles, JAMAIS les étapes de sa démonstration ni du calcul qui y mène, même si la page les détaille.';
const PAQUETS_CONSIGNE = {
  cours: 'Un seul paquet : « cours ».',
  methode: [
    'Deux paquets :',
    '- « formules » : recto = le nom de la formule ; verso = la formule finale en LaTeX entre $…$, puis, une par ligne et en quelques mots, ses conditions d\'application et le sens des symboles. Prends les formules dans la liste « FORMULES LUES » (dans le texte, elles sortent en morceaux).',
    REGLE_FORMULE,
    '- « cours » : les notions à connaître (définitions, valeurs, ordres de grandeur, propriétés).',
    'Une formule marquée [FORMULAIRE] est donnée le jour du concours : ne fais AUCUNE carte sur elle, sauf si elle porte aussi une étoile.',
  ].join('\n'),
  anatomie: [
    'Deux paquets :',
    '- « projections » : projections des structures (« Projection de l\'arc aortique ? » → « T4 »), insertions musculaires, situation, limites, rapports, composition.',
    '- « fonctions » : rôle des structures (actions, innervation, mouvements).',
  ].join('\n'),
} as const;
// Nombre de cartes pour autant de pages (décision de l'utilisateur, 23/12/2026) : donné à Gemini comme repère, ni limite ni objectif. Le code ne
// coupe jamais. Une carte à étoiles est montrée à tous les niveaux : elle compte dans l'essentiel.
export interface NombreCartes { essentiel: number; intermediaire: [number, number]; tout: number }
export const ordreDeGrandeur = (pages: number): NombreCartes => ({ essentiel: 2 * pages, intermediaire: [3 * pages, Math.round(3.5 * pages)], tout: 5 * pages });
const consigneNombre = (pages: number): string => {
  const o = ordreDeGrandeur(pages);
  return `Ordre de grandeur pour ${pages > 1 ? `ces ${pages} pages` : 'cette page'}, cartes à étoiles comprises : environ ${o.essentiel} cartes en essentiel (les cartes à étoiles et le niveau 1), ${o.intermediaire.join(' à ')} en intermédiaire (essentiel compris), ${o.tout} en tout. Ce n'est ni une limite ni un objectif : moins si les pages sont pauvres, plus si elles ont beaucoup d'étoiles. N'ajoute jamais une carte pour atteindre un nombre. Si tu es nettement au-dessus, tu découpes sans doute trop, ou tu gardes des cartes qui ne le méritent pas.`;
};
// Bien plus de cartes que l'ordre de grandeur (un cinquième de plus) : dit à la relecture, qui décide. Null : rien à signaler.
export function signalNombre(pages: number, n: { essentiel: number; intermediaire: number; tout: number }): string | null {
  const o = ordreDeGrandeur(pages);
  if (!pages || n.tout <= o.tout * 1.2) return null;
  return `Nombre de cartes : ${pages > 1 ? `ces ${pages} pages en ont` : 'cette page en a'} ${n.tout} (${n.essentiel} en essentiel, ${n.intermediaire} en intermédiaire), pour un ordre de grandeur d'environ ${o.tout} (${o.essentiel} et ${o.intermediaire.join(' à ')}). Elles sont sans doute trop découpées : cherche les cartes à réunir, les redondantes et les détails secondaires, et vérifie les niveaux. C'est toi qui décides : ce n'est ni une limite ni un objectif, garde toutes celles qui méritent d'être révisées, et ne laisse jamais une notion à étoiles sans carte.`;
}
// `pages` : nombre de pages envoyées qui ont du texte ; null pour les notions oubliées (une carte pour chacune, rien d'autre).
export const consigneCartes = (profil: keyof typeof PAQUETS_CONSIGNE, pages: number | null): string => [
  'Tu écris des flashcards de révision à partir d\'une fiche de cours de PASS. Utilise UNIQUEMENT ce qui est écrit dans les pages données : n\'ajoute aucune connaissance extérieure.',
  '',
  'Quelles cartes : seulement ce qui vaut la peine d\'être révisé plusieurs fois et peut servir à répondre à un QCM du concours. Pas une carte par phrase : ne fais rien d\'un détail secondaire, ni de ce qui est déjà compris dans une autre carte.',
  ...(pages ? [consigneNombre(pages)] : []),
  '',
  'Une carte = une question, à laquelle on répond d\'un coup.',
  '- Deux ou trois faits très liés tiennent sur UNE seule carte, si une seule question les demande tous et si la réponse reste courte (par exemple une phase et sa durée). Des idées sans lien direct = des cartes séparées, même si elles se suivent dans la fiche.',
  '- Une vraie liste ou une vraie série, courte, qui s\'apprend d\'un bloc (par exemple les 6 phases de la phase M) tient en entier sur UNE seule carte, un élément par ligne. La question annonce ce qui est attendu (« Quelles sont, dans l\'ordre, les 6 phases de… ? »).',
  'Mais aucune carte superflue :',
  '- Pas de carte évidente : réponse contenue dans la question, connaissance de lycée, phrase d\'introduction ou de plan.',
  '- Pas de cartes qui se recoupent : ni la même question posée à l\'envers, ni une carte dont la réponse est déjà dans une autre.',
  '',
  'Niveau de détail (« detail ») de chaque carte :',
  '- 1, l\'essentiel : la charpente du chapitre et rien d\'autre, ce sans quoi il est incompréhensible (définitions centrales, mécanismes principaux, grandes classifications). Test : la notion figurerait dans un résumé d\'une demi-page. Une carte à étoiles est toujours montrée avec l\'essentiel : une étoile ne suffit donc pas pour le niveau 1, donne-lui son vrai niveau.',
  '- 2, intermédiaire : ce qui précise l\'essentiel et qu\'une question de concours courante demande (acteurs, propriétés, conditions, différences entre deux notions).',
  '- 3, détail : le chapitre se comprend sans, mais un QCM du concours peut le demander (valeurs, exceptions, cas particuliers, noms moins connus).',
  'Trie pour de bon, en comparant les cartes entre elles : si tu hésites entre deux niveaux, prends le moins important (le chiffre le plus grand). Si presque toutes les cartes ont le même niveau, le tri est raté : refais-le.',
  '',
  'Étoiles : une marque « ⟦N12 ✪✪⟧ » suit une notion déjà tombée au concours. CHAQUE marque est couverte par une carte, sans aucune exception, et la carte porte sur ce qui précède la marque (aide-toi du titre du tableau et de la ligne). Mets le numéro (12) dans « notions » de la carte qui la couvre. Une carte ne couvre plusieurs marques que si elles disent la même chose, sont les éléments d\'une même liste, ou sont deux ou trois faits très liés demandés par la même question : mets alors tous leurs numéros. Sinon, une carte par marque.',
  '',
  'Recto : une question assez précise pour qu\'une seule réponse soit possible, compréhensible sans voir la fiche (nomme la structure ou le sujet). Mauvais : « Quel nerf a une fonction régulatrice sur le cœur ? ». Bon : « Quel nerf assure l\'innervation parasympathique cardiomodératrice du cœur ? ».',
  REGLE_QUESTION,
  REGLE_VERSO,
  'Aucun doublon : une notion, une carte. La liste « CARTES DÉJÀ CRÉÉES » donne les questions qui existent : ne les refais pas. Si une marque est déjà couverte par l\'une d\'elles, mets-la dans « dejaCouvertes » avec l\'identifiant de cette carte.',
  '',
  PAQUETS_CONSIGNE[profil],
  '',
  'Le texte vient d\'un tableau : « | » sépare deux colonnes, et le titre d\'une ligne peut être au milieu de ses contenus. « ^{…} » est un exposant, « _{…} » un indice. Si une page dit qu\'elle remplace un tableau ou une page, ne garde que la nouvelle version quand les deux se contredisent.',
  'Écris les formules et symboles mathématiques en LaTeX entre $…$ ; aucun autre code ni mise en forme. Jamais de marque « ⟦…⟧ » ni d\'étoile dans recto et verso.',
  'page : le numéro écrit dans « === PAGE n === ». extrait : 8 à 12 mots recopiés tels quels de la page, là où se trouve la réponse.',
].join('\n');
export const CONSIGNE_CIBLEE = 'ATTENTION : cette demande porte SEULEMENT sur les marques suivantes, qui n\'ont pas encore de carte. Écris une carte pour chacune, et rien d\'autre : ';
export const schemaCartes = (paquets: string[]) => ({
  type: 'OBJECT',
  properties: {
    cartes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          paquet: { type: 'STRING', enum: paquets }, recto: { type: 'STRING' }, verso: { type: 'STRING' }, detail: { type: 'INTEGER' },
          notions: { type: 'ARRAY', items: { type: 'INTEGER' } }, page: { type: 'INTEGER' }, extrait: { type: 'STRING' },
        },
        required: ['paquet', 'recto', 'verso', 'detail', 'notions', 'page', 'extrait'],
      },
    },
    dejaCouvertes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { notion: { type: 'INTEGER' }, carte: { type: 'STRING' } }, required: ['notion', 'carte'] } },
  },
  required: ['cartes', 'dejaCouvertes'],
});

// ---- relecture des flashcards ----------------------------------------------------------------------------------------------------
export const CONSIGNE_RELECTURE = [
  'Tu relis des flashcards écrites à partir d\'une fiche de cours de PASS. Compare CHAQUE carte aux pages données, qui seules font foi.',
  'Pour chaque carte, vérifie : 1) la réponse est exacte par rapport au passage du cours ; 2) une seule réponse est possible ; 3) le recto est assez précis et se comprend sans la fiche ; 4) la carte vaut la peine d\'être révisée plusieurs fois et peut servir à un QCM du concours (ni évidente, ni hors sujet, ni simple détail secondaire) ; 5) aucune autre carte ne dit la même chose, ne contient déjà sa réponse ni ne gagnerait à être réunie avec elle ; 6) le verso se limite au strict nécessaire (une vraie liste reste complète) ; 7) la carte ne mélange pas des idées sans lien direct ; 8) la question demande tout ce que la réponse contient ; 9) son niveau de détail est juste.',
  'Les pages viennent parfois de plusieurs PDF, dont les numéros se répètent : « page » donne la partie et la page de chaque carte, écrites de la même façon que dans le texte.',
  '',
  REGLE_VERSO,
  REGLE_QUESTION,
  `${REGLE_FORMULE} Si une carte les contient, retire-les (avis « a-corriger »).`,
  '',
  'Réponds pour TOUTES les cartes, avec leur id :',
  '- avis « bonne » : rien à changer.',
  '- avis « a-corriger » : donne recto et verso corrigés, en restant dans le cours. Sert aussi à raccourcir un verso qui dépasse le strict nécessaire et à compléter une question qui ne demande pas tout. Formules en LaTeX entre $…$.',
  '- avis « a-decouper » : la carte mélange des idées sans lien direct, ou sa réponse reste trop longue même raccourcie. Donne dans morceaux les cartes qui la remplacent (recto et verso de chacune), sans perdre d\'information utile. Jamais pour une vraie liste ou série qui s\'apprend d\'un bloc, ni pour deux ou trois faits très liés à la réponse courte. Chaque recto se comprend seul.',
  '- avis « inutile » : la carte est évidente (réponse contenue dans la question, connaissance de lycée), hors sujet, ou porte sur un détail secondaire qu\'aucun QCM du concours ne demanderait. Elle sera retirée ; un détail qui peut tomber reste, au niveau 3. Une carte étoilée n\'est jamais inutile, sauf si une autre carte couvre la même notion.',
  '- avis « douteuse » : SEULEMENT si la réponse est incertaine ou ambiguë et que tu ne peux pas la corriger avec les pages ; explique en une phrase courte dans raison. Jamais pour une carte peu utile.',
  '- doublonDe : si la carte dit la même chose qu\'une autre, ou si sa réponse est déjà dans une autre (de la liste ou des cartes déjà créées), l\'id de celle à garder ; sinon chaîne vide. Ne réunis deux cartes que si rien d\'utile ne se perd. Si la carte gardée doit prendre une information de l\'autre, donne-lui l\'avis « a-corriger » et adapte AUSSI sa question pour qu\'elle demande cette information. Sinon, garde les deux cartes (chaîne vide).',
  '- Cartes trop découpées : réunis deux ou trois cartes sur des faits très liés, si une seule question les demande tous et si la réponse reste courte. Garde l\'une d\'elles, prise dans « CARTES À RELIRE » : avis « a-corriger », avec la question et la réponse réunies. Pour les autres, mets son id dans doublonDe.',
  '- detail : le niveau juste. 1 = la charpente du chapitre et rien d\'autre, ce sans quoi il est incompréhensible (une étoile ne suffit pas : ces cartes sont montrées à tous les niveaux) ; 2 = ce qui la précise et qu\'une question courante demande ; 3 = détail qu\'un QCM peut demander (valeur, exception, cas particulier, nom moins connu). Compare les cartes entre elles ; si tu hésites, prends le chiffre le plus grand.',
].join('\n');
export const SCHEMA_RELECTURE = {
  type: 'OBJECT',
  properties: { cartes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { id: { type: 'STRING' }, avis: { type: 'STRING', enum: ['bonne', 'a-corriger', 'a-decouper', 'douteuse', 'inutile'] }, detail: { type: 'INTEGER' }, recto: { type: 'STRING' }, verso: { type: 'STRING' }, morceaux: { type: 'ARRAY', items: { type: 'OBJECT', properties: { recto: { type: 'STRING' }, verso: { type: 'STRING' } }, required: ['recto', 'verso'] } }, raison: { type: 'STRING' }, doublonDe: { type: 'STRING' } }, required: ['id', 'avis', 'detail'] } } },
  required: ['cartes'],
} as const;
