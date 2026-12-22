// Appels à Gemini (sections 2.2 et 2.4) : une seule file d'attente par ordre de priorité, choix du modèle (le meilleur d'abord
// puis par ordre décroissant), débit par minute respecté, erreurs 429 lues (par minute : attente ; par jour : le modèle est
// marqué épuisé et la tâche descend), sortie structurée vérifiée avant d'être gardée. La clé va dans l'en-tête, jamais dans l'adresse.
import {
  analyser429, attenteCroissante, choisirModele, etatQuota, jourQuota, noterAppel, noterEpuise, prochaineRemiseAZero, usageDuJour,
  type Niveau, type Priorite, type TypeTache, type UsageGemini,
} from '../domain/gemini';
import type { ModeleDispo, ReglagesGemini } from '../domain/modeles';

export const API_GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
export type CodeErreurGemini = 'sans-cle' | 'sans-modele' | 'attente' | 'refus' | 'invalide' | 'tronquee' | 'reseau';
export class ErreurGemini extends Error {
  constructor(public code: CodeErreurGemini, message: string, public reprise: number | null = null) {
    super(message);
  }
}
export type Partie = { text: string } | { inlineData: { mimeType: string; data: string } };
export interface Demande<T> {
  tache: TypeTache;
  priorite: Priorite;
  consigne: string;
  parties: Partie[];
  schema: object;
  verifier: (json: unknown) => T | null; // null : réponse refusée (une nouvelle tentative, puis erreur « invalide »)
  extraction?: boolean; // température basse et réflexion faible (lectures simples)
  approfondie?: boolean; // réflexion élevée et plafond de sortie plus haut (flashcards : la qualité passe avant la vitesse, section 2.2)
  depart?: Niveau; // niveau de départ imposé (seconde tentative d'une lecture de page, section 2.4)
  surAppel?: (niveau: Niveau) => void; // chaque réponse de Gemini, tentatives comprises (relevé du nombre réel d'appels)
}
export interface Reponse<T> { resultat: T; modele: string; niveau: Niveau }

export interface DepsGemini {
  fetch: typeof fetch;
  horloge: () => number;
  dormir: (ms: number) => Promise<void>;
  cles: () => Promise<{ normale: string | null; secours: string | null }>;
  reglages: () => ReglagesGemini;
  lireUsage: () => Promise<UsageGemini | null>;
  ecrireUsage: (u: UsageGemini) => Promise<void>;
  seuil: () => number;
}

const ESSAIS_PANNE = 3;
const ESSAIS_MINUTE = 5;

export class ClientGemini {
  private file: { priorite: Priorite; ordre: number; lancer: () => Promise<void> }[] = [];
  private occupe = false;
  private ordre = 0;
  private recents = new Map<string, number[]>(); // horaires des derniers appels, par modèle (débit par minute)
  constructor(private d: DepsGemini) {}

  // Liste des modèles disponibles avec la clé (toutes les pages de résultats).
  async listerModeles(cle: string): Promise<ModeleDispo[]> {
    const tous: ModeleDispo[] = [];
    let page = '';
    do {
      const p = new URLSearchParams({ pageSize: '1000' });
      if (page) p.set('pageToken', page);
      let r: Response;
      try {
        r = await this.d.fetch(`${API_GEMINI}/models?${p}`, { headers: { 'x-goog-api-key': cle } });
      } catch {
        throw new ErreurGemini('reseau', 'Gemini ne répond pas (réseau ?). Réessaie dans un instant.');
      }
      if (!r.ok) throw new ErreurGemini(r.status === 400 || r.status === 401 || r.status === 403 ? 'refus' : 'reseau', r.status === 400 || r.status === 401 || r.status === 403 ? 'Clé Gemini refusée par Google : vérifie-la (elle commence par « AIza »).' : `Gemini ne répond pas pour l'instant (code ${r.status}).`);
      const o = (await r.json()) as { models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string };
      for (const m of o.models ?? []) tous.push({ id: m.name.replace(/^models\//, ''), nom: m.displayName ?? m.name, methodes: m.supportedGenerationMethods ?? [] });
      page = o.nextPageToken ?? '';
    } while (page);
    return tous;
  }

  // Une demande passe dans la file : la plus prioritaire d'abord, une à la fois.
  generer<T>(dem: Demande<T>): Promise<Reponse<T>> {
    return new Promise((ok, ko) => {
      this.file.push({ priorite: dem.priorite, ordre: this.ordre++, lancer: () => this.executer(dem).then(ok, ko) });
      this.file.sort((a, b) => a.priorite - b.priorite || a.ordre - b.ordre);
      void this.suivante();
    });
  }
  get enAttente(): number {
    return this.file.length + (this.occupe ? 1 : 0);
  }
  private async suivante(): Promise<void> {
    if (this.occupe) return;
    const t = this.file.shift();
    if (!t) return;
    this.occupe = true;
    try {
      await t.lancer();
    } finally {
      this.occupe = false;
      void this.suivante();
    }
  }

  private async usage(): Promise<UsageGemini> {
    return usageDuJour(await this.d.lireUsage(), jourQuota(this.d.horloge()));
  }
  // Débit : jamais plus d'appels par minute que la limite du modèle.
  private async attendreDebit(modele: string): Promise<void> {
    const lim = this.d.reglages().limites[modele]?.parMinute ?? null;
    if (!lim) return;
    for (;;) {
      const t = this.d.horloge();
      const l = (this.recents.get(modele) ?? []).filter((x) => t - x < 60_000);
      this.recents.set(modele, l);
      if (l.length < lim) return;
      await this.d.dormir(60_000 - (t - l[0]!) + 50);
    }
  }

  private async executer<T>(dem: Demande<T>): Promise<Reponse<T>> {
    const cles = await this.d.cles();
    if (!cles.normale) throw new ErreurGemini('sans-cle', 'Aucune clé Gemini : saisis-la dans Réglages > Compte et Gemini.');
    let invalides = 0;
    let minutes = 0;
    let pannes = 0;
    let sansReflexion = false;
    for (;;) {
      const r = this.d.reglages();
      let u = await this.usage();
      const plafond = r.secours.plafondMensuel;
      const choix = choisirModele({
        classement: r.classement, limites: r.limites, quota: etatQuota(u), depart: dem.depart ?? r.depart[dem.tache], tache: dem.tache, cout: 1, seuil: this.d.seuil(), priorite: dem.priorite,
        secours: { disponible: !!cles.secours, resteBudget: u.secours.depense < plafond },
      });
      if ('attendre' in choix) {
        if (!r.classement.length) throw new ErreurGemini('sans-modele', 'Aucun modèle Gemini choisi.'); // attendre demain n'y changerait rien
        throw new ErreurGemini('attente', 'Quota Gemini atteint, reprise après la remise à zéro du quota.', prochaineRemiseAZero(this.d.horloge()));
      }
      const cle = choix.cle === 'secours' ? cles.secours! : cles.normale;
      await this.attendreDebit(choix.modele);
      this.recents.set(choix.modele, [...(this.recents.get(choix.modele) ?? []), this.d.horloge()]);
      const corps = {
        systemInstruction: { parts: [{ text: dem.consigne }] },
        contents: [{ role: 'user', parts: dem.parties }],
        generationConfig: {
          temperature: dem.extraction ? 0.1 : dem.approfondie ? 0.3 : 0.7,
          responseMimeType: 'application/json',
          responseSchema: dem.schema,
          maxOutputTokens: dem.approfondie ? 65_536 : 16_384, // plafond élevé : la réflexion en consomme une partie (section 2.4, « réponses tronquées »)
          ...((dem.extraction || dem.approfondie) && !sansReflexion ? { thinkingConfig: { thinkingLevel: dem.approfondie ? 'high' : 'low' } } : {}),
        },
      };
      let rep: Response;
      try {
        rep = await this.d.fetch(`${API_GEMINI}/models/${encodeURIComponent(choix.modele)}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle }, body: JSON.stringify(corps),
        });
      } catch {
        if (++pannes >= ESSAIS_PANNE) throw new ErreurGemini('reseau', 'Gemini ne répond pas (réseau ?) : la lecture sera refaite plus tard.');
        await this.d.dormir(attenteCroissante(pannes));
        continue;
      }
      if (rep.status === 429) {
        const e = analyser429(await rep.text().catch(() => ''));
        if (e.limite === 'jour') {
          u = noterEpuise(await this.usage(), choix.modele); // le compteur n'est qu'une estimation : l'erreur de Google fait foi
          await this.d.ecrireUsage(u);
          continue; // la tâche descend le classement
        }
        if (++minutes > ESSAIS_MINUTE) throw new ErreurGemini('reseau', 'Quota Gemini atteint, génération reprise plus tard.');
        await this.d.dormir(e.attenteMs ?? attenteCroissante(minutes));
        continue;
      }
      if (rep.status >= 500) {
        if (++pannes >= ESSAIS_PANNE) throw new ErreurGemini('reseau', `Gemini ne répond pas pour l'instant (code ${rep.status}) : la lecture sera refaite plus tard.`);
        await this.d.dormir(attenteCroissante(pannes));
        continue;
      }
      if (!rep.ok) {
        const texte = await rep.text().catch(() => '');
        if (rep.status === 400 && /thinking/i.test(texte) && !sansReflexion) { sansReflexion = true; continue; } // modèle sans réglage de réflexion
        if (rep.status === 404) throw new ErreurGemini('refus', `Le modèle « ${choix.modele} » n'existe plus chez Google : choisis-en un autre dans Réglages > Compte et Gemini.`);
        if (rep.status === 400 && /api key|api_key/i.test(texte) || rep.status === 401 || rep.status === 403) throw new ErreurGemini('refus', 'Clé Gemini refusée par Google : vérifie-la dans Réglages > Compte et Gemini.');
        throw new ErreurGemini('refus', `Gemini a refusé la demande (code ${rep.status}).`);
      }
      const o = (await rep.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } };
      const entree = o.usageMetadata?.promptTokenCount ?? 0;
      const sortie = (o.usageMetadata?.candidatesTokenCount ?? 0) + (o.usageMetadata?.thoughtsTokenCount ?? 0);
      const tarif = choix.cle === 'secours' ? r.secours.tarifs[choix.modele] : undefined;
      const cout = tarif ? (entree * tarif.entree + sortie * tarif.sortie) / 1e6 : 0;
      await this.d.ecrireUsage(noterAppel(await this.usage(), choix.modele, dem.tache, entree, sortie, cout));
      dem.surAppel?.(choix.niveau);
      const c = o.candidates?.[0];
      if (c?.finishReason === 'MAX_TOKENS') throw new ErreurGemini('tronquee', 'Réponse de Gemini coupée (trop longue) : la demande doit être redécoupée.');
      const texte = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
      let json: unknown = null;
      try { json = JSON.parse(texte); } catch { json = null; }
      const resultat = json === null ? null : dem.verifier(json);
      if (resultat !== null) return { resultat, modele: choix.modele, niveau: choix.niveau };
      if (++invalides >= 2) throw new ErreurGemini('invalide', 'Gemini a répondu deux fois de façon inutilisable : le fichier est signalé.');
    }
  }
}

// Octets → base64 (images envoyées à Gemini), par morceaux pour ne pas saturer la pile.
export function enBase64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
