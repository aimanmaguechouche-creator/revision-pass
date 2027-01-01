// Écran gardé allumé pendant un travail long (Screen Wake Lock) : flashcards en cours d'écriture, « Tout lire maintenant ». Une seule demande pour toutes les
// raisons : la fin de l'un n'éteint pas l'écran de l'autre. iPadOS la relâche en arrière-plan : elle est redemandée au retour dans l'app.
interface Verrou { release: () => Promise<void>; released: boolean }
const raisons = new Set<string>();
let verrou: Verrou | null = null;
let demande = false;
async function accorder(): Promise<void> {
  if (!raisons.size) { const v = verrou; verrou = null; await v?.release().catch(() => undefined); return; }
  const w = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Verrou> } }).wakeLock;
  if (!w || demande || (verrou && !verrou.released) || document.visibilityState !== 'visible') return;
  demande = true;
  try { verrou = await w.request('screen'); } catch { /* refusé : le rappel « écran allumé » à l'écran suffit */ } finally { demande = false; }
  if (!raisons.size) void accorder(); // fini pendant la demande
}
export function garderAllume(raison: string, oui: boolean): void {
  if (oui) raisons.add(raison); else raisons.delete(raison);
  void accorder();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void accorder(); });
