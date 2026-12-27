// Ce qui n'a pas pu être enregistré se dit dans la petite fenêtre ouverte, juste sous ce que j'ai touché : en haut de l'écran, la fenêtre le cacherait.
// Le message revient à sa place après chaque dessin. Un champ garde la valeur que j'ai choisie, avec « Réessayer » ; l'erreur d'un bouton s'en va dès que je
// touche ou tape autre chose. Fermer la fenêtre efface tout.
import { h } from './dom';

export interface Repere { fenetre: string; cle: string; valeur: string | null; element: HTMLElement }
const COMMANDES = 'button, select, input, textarea';
const fenetreDe = (zone: HTMLElement): HTMLElement | null => zone.querySelector<HTMLElement>('.fenetre-etat-racine .fenetre');
// Le même bouton ou le même champ après un nouveau dessin.
const cleDe = (e: HTMLElement): string => JSON.stringify([e.tagName, e.getAttribute('aria-label'), { ...e.dataset }, e.tagName === 'BUTTON' ? e.textContent : '']);
const estChamp = (e: HTMLElement): e is HTMLInputElement | HTMLSelectElement => e.tagName !== 'BUTTON';

export interface ErreursFenetre { reperer: () => Repere | null; montrer: (ou: Repere | null, texte: string) => boolean; poser: () => void; nettoyer: () => void }
export function erreursFenetre(zone: HTMLElement): ErreursFenetre {
  const erreurs = new Map<string, { ou: Repere; texte: string }>();
  let touche: Repere | null = null;
  const commande = (cle: string): HTMLElement | undefined => [...(fenetreDe(zone)?.querySelectorAll<HTMLElement>(COMMANDES) ?? [])].find((x) => cleDe(x) === cle);
  const poser = (): void => {
    for (const x of zone.querySelectorAll('[data-erreur-fenetre]')) x.remove();
    const id = fenetreDe(zone)?.dataset.fenetre;
    let dernier: HTMLElement | null = null;
    for (const [cle, { ou, texte }] of [...erreurs]) {
      const e = ou.fenetre === id ? commande(cle) : undefined;
      if (!e) { erreurs.delete(cle); continue; }
      const message = h('div', { class: 'message alerte-texte erreur-fenetre', role: 'alert', 'data-erreur-fenetre': '' }, `Pas enregistré : ${texte}`);
      if (estChamp(e) && ou.valeur !== null) {
        if (e !== ou.element) { e.value = ou.valeur; ou.element = e; } // redessiné entre-temps ; sinon, il a déjà ce que j'ai tapé
        const b = h('button', { class: 'bouton petit', type: 'button', 'data-reessayer-erreur': '' }, 'Réessayer');
        b.addEventListener('click', () => commande(cle)?.dispatchEvent(new Event('change', { bubbles: true })));
        message.append(' ', b);
      }
      (e.closest('.champ-ligne, .form-fin, .actions') ?? e).after(message);
      dernier = message;
    }
    dernier?.scrollIntoView({ block: 'nearest' });
  };
  const suivre = (ev: Event): void => {
    const e = (ev.target as Element).closest<HTMLElement>(COMMANDES);
    const f = e && fenetreDe(zone);
    if (!e || !f?.contains(e)) { if (ev.type !== 'input') touche = null; return; }
    if (e.matches('[data-reessayer-erreur]') || (ev.type === 'click' && estChamp(e))) return;
    const cle = cleDe(e);
    if (ev.type !== 'input') touche = { fenetre: f.dataset.fenetre ?? '', cle, valeur: estChamp(e) ? e.value : null, element: e };
    const avant = erreurs.size;
    for (const [k, x] of erreurs) if (x.ou.valeur === null || k === cle) erreurs.delete(k);
    if (erreurs.size !== avant) poser();
  };
  for (const type of ['click', 'change', 'input']) zone.addEventListener(type, suivre, true);
  return {
    reperer: () => touche,
    // Faux : ce n'était pas dans la fenêtre, ou elle est fermée depuis ; l'erreur se dit alors ailleurs.
    montrer: (ou, texte) => {
      if (!ou || fenetreDe(zone)?.dataset.fenetre !== ou.fenetre || !commande(ou.cle)) return false;
      erreurs.delete(ou.cle);
      erreurs.set(ou.cle, { ou, texte });
      poser();
      return true;
    },
    poser,
    nettoyer: () => { erreurs.clear(); touche = null; },
  };
}
