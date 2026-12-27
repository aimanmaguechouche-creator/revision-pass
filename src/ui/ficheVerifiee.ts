// « C'est bon, j'ai vérifié » : l'avertissement « à vérifier » d'un chapitre disparaît partout, et lui seul (domain/chapitres.ts, `Verifie`). Il revient si un
// fichier du chapitre change ou si une raison différente apparaît. « Annuler » pendant quelques secondes.
import type { Chapitre } from '../domain/chapitres';
import { etatCours, modifierFichier } from '../services/cours';
import { bouton } from './bouton';
import { messageAnnulable } from './enregistre';

export function boutonVerifie(c: Chapitre, classe = ''): HTMLButtonElement | null {
  const f = etatCours().fichiersSuivis.find((x) => x.id === c.document.fichier);
  if (!c.avis || !f) return null;
  const { avis } = c;
  return bouton('C\'est bon, j\'ai vérifié', async () => {
    const avant = etatCours().fichiersSuivis.find((x) => x.id === f.id)?.verifie ?? null;
    await modifierFichier(f, { verifie: avis });
    messageAnnulable('Fiche vérifiée', () => modifierFichier(f, { verifie: avant }));
  }, classe, { 'data-verifie': '' });
}
