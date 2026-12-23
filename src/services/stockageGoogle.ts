// Réglages Google gardés dans le navigateur : identifiant client (public), compte lié, dossiers suivis.
// Le jeton d'accès n'est JAMAIS enregistré : il reste en mémoire (section 2.4).
import type { CompteGoogle } from '../domain/google';
import { cleLocale } from './espace';
import { consigner } from './journal';

export interface DossierSuivi {
  id: string;
  nom: string | null; // lu sur le Drive à la première lecture
}
export interface ReglagesGoogle {
  clientId: string;
  methode: 'fenetre' | 'redirection';
  compte: CompteGoogle | null;
  dossiers: DossierSuivi[];
}
const CLE = cleLocale('pass.google'); // la version de test a ses propres clés (préfixe « preview. »)
const VIDE: ReglagesGoogle = { clientId: '', methode: 'fenetre', compte: null, dossiers: [] };

export function lireReglagesGoogle(): ReglagesGoogle {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return { ...VIDE, dossiers: [] };
    const o = JSON.parse(brut) as Partial<ReglagesGoogle>;
    const c = o.compte;
    return {
      clientId: typeof o.clientId === 'string' ? o.clientId : '',
      methode: o.methode === 'redirection' ? 'redirection' : 'fenetre',
      compte: c && typeof c.email === 'string' && typeof c.permissionId === 'string' ? { email: c.email, permissionId: c.permissionId } : null,
      dossiers: Array.isArray(o.dossiers)
        ? o.dossiers.filter((d) => d && typeof d.id === 'string').map((d) => ({ id: d.id, nom: typeof d.nom === 'string' ? d.nom : null }))
        : [],
    };
  } catch (e) {
    consigner('réglages Google', e);
    return { ...VIDE, dossiers: [] };
  }
}
// Renvoie false si le navigateur a refusé l'écriture : l'écran ne dit alors jamais « Enregistré ».
export function ecrireReglagesGoogle(r: ReglagesGoogle): boolean {
  try {
    localStorage.setItem(CLE, JSON.stringify(r));
    return true;
  } catch (e) {
    consigner('réglages Google', e);
    return false;
  }
}
