// Un doute à lever avec Gemini : le petit modèle d'abord ; un meilleur seulement pour ce que le petit n'a pas su dire (décision de l'utilisateur, 02/01/2027).
// `null` dans une réponse : « je ne sais pas ». Jamais la clé payante : c'est la priorité de la demande qui le garantit (services/qcm.ts).
import { ErreurGemini } from './gemini';

// Le petit a répondu, le gros n'est pas disponible : ce qui est trouvé est gardé (`undefined` : pas encore su), le reste est repris plus tard.
export class ReponsePartielle<T> extends Error { constructor(public resultats: (T | undefined)[], public suite: unknown) { super('réponse partielle'); } }
const inutilisable = (e: unknown): boolean => e instanceof ErreurGemini && ['invalide', 'tronquee'].includes(e.code);
// `demander(indices, fort)` : une réponse par question demandée, et si c'est un petit modèle qui a répondu (`leger`).
export async function petitPuisGros<T>(nb: number, demander: (indices: number[], fort: boolean) => Promise<{ r: (T | null)[]; leger: boolean }>): Promise<(T | null)[]> {
  const tous = Array.from({ length: nb }, (_, i) => i);
  const premier = await demander(tous, false).catch((e: unknown) => { if (inutilisable(e)) return { r: tous.map(() => null), leger: true }; throw e; });
  const reste = tous.filter((i) => premier.r[i] === null);
  if (!reste.length || !premier.leger) return premier.r;
  try {
    const { r } = await demander(reste, true);
    return tous.map((i) => (premier.r[i] !== null ? premier.r[i]! : r[reste.indexOf(i)] ?? null));
  } catch (e) {
    if (inutilisable(e)) return premier.r;
    throw reste.length === nb ? e : new ReponsePartielle(premier.r.map((x) => x ?? undefined), e);
  }
}
