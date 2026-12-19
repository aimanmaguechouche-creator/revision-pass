// Un seul onglet écrit à la fois (section 2.3 bis, point 5) : l'API Web Locks libère le verrou toute seule quand l'onglet
// est fermé ou tué par iPadOS. Jamais un simple drapeau dans le stockage, qui pourrait rester bloqué.
export interface GestionnaireVerrous {
  request: (nom: string, options: { ifAvailable: boolean }, f: (verrou: unknown) => Promise<unknown>) => Promise<unknown>;
}
// Renvoie true si ce contexte a obtenu le verrou (et le garde jusqu'à sa fermeture), false si un autre onglet l'a.
export function prendreVerrou(nom: string, verrous: GestionnaireVerrous | undefined = (typeof navigator !== 'undefined' ? (navigator as unknown as { locks?: GestionnaireVerrous }).locks : undefined)): Promise<boolean> {
  if (!verrous) return Promise.resolve(true); // navigateur sans Web Locks : on ne bloque pas l'écriture
  return new Promise<boolean>((resoudre) => {
    void verrous.request(nom, { ifAvailable: true }, (v) => {
      if (!v) { resoudre(false); return Promise.resolve(); }
      resoudre(true);
      return new Promise<never>(() => undefined); // tenu tant que la page vit
    });
  });
}
export const MESSAGE_DEJA_OUVERT = 'Le site est déjà ouvert dans un autre onglet : celui-ci est en lecture seule pour ne rien écraser. Ferme l\'autre onglet, puis recharge.';
