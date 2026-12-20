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
  '- partie et total : « 2/4 » ou « 2sur4 » → partie 2, total 4 ; « Partie 3 » seule → partie 3, total null.',
  '- fin : vrai si la page indique « FIN » ou la dernière partie.',
  '- plages : chaque ligne du type « Partie 1 pages 1 à 14 », avec partie, debut et fin.',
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
    plages: { type: 'ARRAY', items: { type: 'OBJECT', properties: { partie: { type: 'INTEGER' }, debut: { type: 'INTEGER' }, fin: { type: 'INTEGER' } }, required: ['partie', 'debut', 'fin'] } },
  },
  required: ['couverture', 'edition', 'numero', 'titre', 'partie', 'total', 'fin', 'plages'],
} as const;
