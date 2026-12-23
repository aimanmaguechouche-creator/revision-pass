// Fichier « Exporter mes données » : prêt AVANT le toucher (Safari n'autorise le téléchargement que directement dans le geste), et refait
// dès que mes données changent, pour contenir toujours mes dernières modifications (audit du 22/12/2026, n° 4).
export interface FichierExport { url: string; nom: string }
interface Deps {
  version: () => Promise<string | null>; // change à chaque modification de mes données ; null : pas encore lisibles
  exporter: () => Promise<string>;
  pret: () => void; // un fichier (nouveau ou refait) est prêt, ou n'a pas pu l'être ; ou un toucher refusé peut être refait
  attente?: number; // plusieurs modifications de suite : un seul fichier refait
}
const GARDER_MS = 60_000; // un fichier remplacé reste lisible un moment : l'iPad est peut-être en train de l'enregistrer
export class ExportPret {
  fichier: FichierExport | null = null;
  erreur = '';
  private faite: string | null = null; // version des données dans `fichier`
  private aVerifier = false;
  private enCours = false;
  private arrete = false;
  private aDire = false;
  constructor(private d: Deps) {}

  // Vrai si le fichier contient mes dernières modifications.
  get aJour(): boolean {
    return !!this.fichier && !this.enCours && !this.aVerifier;
  }
  // Au toucher : faux si le fichier est en train d'être refait (`pret` dira quand toucher à nouveau).
  toucher(): boolean {
    if (!this.aJour) this.aDire = true;
    return this.aJour;
  }
  // À appeler à chaque changement : ne refait le fichier que si mes données ont vraiment changé.
  async verifier(): Promise<void> {
    this.aVerifier = true;
    if (this.enCours) return;
    this.enCours = true;
    try {
      while (this.aVerifier && !this.arrete) {
        this.aVerifier = false;
        const version = await this.d.version();
        if (version === null || version === this.faite) continue;
        if (this.fichier) {
          await new Promise((ok) => setTimeout(ok, this.d.attente ?? 500));
          if (this.aVerifier) continue;
        }
        const texte = await this.d.exporter();
        if (this.arrete) return;
        this.liberer();
        this.fichier = { url: URL.createObjectURL(new Blob([texte], { type: 'application/json' })), nom: `revision-pass-export-${new Date().toISOString().slice(0, 10)}.json` };
        this.faite = version; // lue avant les données : si elles ont changé entre-temps, le fichier sera refait
        this.erreur = '';
        this.aDire = true;
      }
    } catch (e) {
      this.erreur = e instanceof Error ? e.message : 'L\'export n\'a pas pu être préparé.';
      this.liberer(); // jamais un ancien fichier à la place du nouveau
      this.faite = null;
      this.aDire = true;
    } finally {
      this.enCours = false;
      if (this.aDire && !this.arrete) { this.aDire = false; this.d.pret(); }
    }
  }
  private liberer(): void {
    const url = this.fichier?.url;
    this.fichier = null;
    if (url) setTimeout(() => URL.revokeObjectURL(url), GARDER_MS);
  }
  arreter(): void {
    this.arrete = true;
    this.liberer();
  }
}
