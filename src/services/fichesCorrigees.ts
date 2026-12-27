// « Changer ce cours » (cahier, 10.6 bis-3) : la fiche du chapitre choisi est téléchargée tout de suite, ou dès le retour du réseau. Rien n'est noté : ce
// qu'il faut avoir se relit dans mes cours, et une fiche déjà gardée sur l'iPad n'est pas demandée de nouveau.
import { trouverChapitre } from '../domain/chapitres';
import { remplacement, type Cours } from '../domain/emploi';
import { chapitreMontre, chapitres, etatCours } from './cours';
import { emploi, tableau } from './flashcards';
import { jetonActuel, surChangementGoogle } from './google';
import { lecture } from './lectureCours';

const JOURS = 7;
const faites = new Set<string>();
let enCours = false;
async function telecharger(l: Cours[]): Promise<void> {
  if (enCours || !etatCours().charge || navigator.onLine === false || !jetonActuel()) return;
  enCours = true;
  try {
    for (const c of l) {
      const r = remplacement(c), chapitre = r?.m && r.c !== null ? trouverChapitre(chapitres(), r.m, chapitreMontre(r.m, r.c)) : undefined;
      const partie = chapitre?.parties.find((p) => p.n === r!.p) ?? chapitre?.parties[0];
      const f = partie && etatCours().fichiersSuivis.find((x) => x.id === partie.document);
      if (!f || faites.has(`${f.id}:${f.md5}`)) continue;
      try { await lecture.obtenir(f); faites.add(`${f.id}:${f.md5}`); } catch { return; } // réseau ou session : nouvel essai au prochain retour ; l'onglet Cours dit l'erreur s'il y en a une
    }
  } finally { enCours = false; }
}
const proches = (): Cours[] => { const auj = tableau.aujourdhui(); return emploi.tous().filter((c) => c.jour >= auj && c.jour < auj + JOURS && !!remplacement(c)).sort((a, b) => a.jour - b.jour || a.debut - b.debut); };
// Le cours que je viens de changer passe avant les autres.
export const telechargerFiches = (dAbord?: string): void => void telecharger([...proches()].sort((a, b) => Number(b.id === dAbord) - Number(a.id === dAbord)));
window.addEventListener('online', () => telechargerFiches());
surChangementGoogle(() => telechargerFiches());
