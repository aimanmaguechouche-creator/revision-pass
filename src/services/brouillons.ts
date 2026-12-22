// Texte tapé dans une carte et pas encore enregistré (audit du 22/12/2026, n° 14) : gardé sur cet appareil à chaque frappe, jusqu'à
// « Enregistrer » ou « Annuler ». Changer d'onglet, fermer l'app ou la mettre à jour ne le perd donc jamais.
import { cleLocale } from './espace';

// `de` : la carte telle qu'elle était quand j'ai commencé à taper, pour me prévenir si elle a changé ailleurs entre-temps.
export interface Brouillon { matiere: string; chapitre: number; recto: string; verso: string; de?: { recto: string; verso: string } }
const CLE = cleLocale('pass.brouillons');
let memoire: Record<string, Brouillon> = {}; // secours si le stockage est plein ou refusé

export function brouillons(): Record<string, Brouillon> {
  try {
    const lu: unknown = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    const bons = Object.entries((lu ?? {}) as Record<string, Partial<Brouillon> | null>).filter(([, b]) => typeof b?.recto === 'string' && typeof b.verso === 'string');
    return { ...memoire, ...(Object.fromEntries(bons) as Record<string, Brouillon>) };
  } catch {
    return { ...memoire };
  }
}
// `null` : enregistré ou abandonné.
export function garderBrouillon(id: string, b: Brouillon | null): void {
  const tous = brouillons();
  if (b) tous[id] = b;
  else delete tous[id];
  memoire = {};
  try {
    if (Object.keys(tous).length) localStorage.setItem(CLE, JSON.stringify(tous));
    else localStorage.removeItem(CLE);
  } catch {
    try { localStorage.removeItem(CLE); } catch { /* rien à faire */ }
    memoire = tous;
  }
}
