// Appels à Gemini (sections 2.2 et 2.4) : une seule file d'attente par ordre de priorité, choix du modèle (le meilleur d'abord
// puis par ordre décroissant), débit par minute respecté, sortie structurée vérifiée avant d'être gardée. La clé va dans l'en-tête,
// jamais dans l'adresse. Pannes : quota du jour → modèle épuisé, la tâche descend tout de suite ; limite par minute, surcharge, délai
// dépassé ou réseau → quelques essais espacés, puis le modèle est mis de côté un moment et la tâche descend. Chaque appel envoyé est
// compté, chaque échec va au journal (jamais la clé, ni la demande, ni la réponse).
import {
  analyser429, appelsComptes, attenteAvantEssai, choisirModele, detailErreur, enPause, essaisPermis, etatQuota, jourQuota, leverPause, mettreEnPause, noterAppel, noterEchec, noterEpuise, noterJetons,
  pourAvance, pourEssaiEspace, prochaineRemiseAZero, RESERVE_ESSAIS, TEXTES_PANNE, usageDuJour, type DemandeModele, type Niveau, type Priorite, type RaisonPanne, type TypeTache, type UsageGemini,
} from '../domain/gemini';
import { modelesPourCartes, type ModeleDispo, type ReglagesGemini } from '../domain/modeles';

export const API_GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
// Avec certains VPN, Google répond 400 FAILED_PRECONDITION « User location is not supported for the API use. » : la clé n'y est pour rien.
// Reconnu à son texte : une vraie mauvaise clé répond 400 aussi.
const LIEU_REFUSE = /user location is not supported/i;
const CONNEXION_REFUSEE = 'Gemini refuse ta connexion. Si un VPN est allumé, coupe-le et réessaie. Ta clé n\'est pas en cause.';
export type CodeErreurGemini = 'sans-cle' | 'sans-modele' | 'attente' | 'refus' | 'invalide' | 'tronquee' | 'hors-ligne' | 'interrompue' | 'plafond' | 'sans-principal' | RaisonPanne;
export class ErreurGemini extends Error {
  inutilisables?: string[]; // demande `autreModele` : les modèles dont la réponse n'a pas servi, à redonner à la demande suivante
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
  surAppel?: (niveau: Niveau, modele: string) => void; // chaque appel envoyé, échecs et nouveaux essais compris (relevé du nombre réel d'appels)
  // Le dernier appel envoyé a raté. `compte` faux : app quittée ou réseau coupé, pas une panne de Google ; `commencee` : la réponse arrivait déjà.
  surEchec?: (compte: boolean, commencee?: boolean) => Promise<void> | void;
  apresCoupure?: boolean; // reprise automatique après une coupure du réseau : un seul envoi pour voir
  echecsPermis?: number; // appels ratés au plus pour cette demande, tous modèles confondus (hors coupures du réseau)
  essaiEspace?: boolean; // déjà trop d'appels ratés : un seul envoi, sauf s'il ne reste que la réserve (voir `pourEssaiEspace`)
  avance?: boolean; // cartes préparées d'avance : un modèle principal, au-dessus du seuil réservé, sinon rien
  principaux?: boolean; // seulement les meilleurs modèles : les autres attendent mon accord
  autreModele?: readonly string[]; // première page d'une fiche : réponse inutilisable, un seul autre essai, avec un autre modèle (ici : ceux déjà essayés pour elle)
  sansLeger?: boolean; // écriture et relecture des cartes : jamais un modèle Flash-Lite, mieux vaut attendre
  // Montré à l'écran : modèle utilisé (et pourquoi pas un meilleur), ou attente avant un nouvel essai ('' : elle est finie).
  surEtat?: (texte: string, modele: boolean, surcharge: boolean) => void;
  contexte?: string; // pour le journal : chapitre et morceau, jamais de texte du cours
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
  minuterie?: (ms: number, f: () => void) => () => void; // rend de quoi l'annuler
  enLigne?: () => boolean;
  derniereMiseEnVeille?: () => number | null; // dernier passage de l'app en arrière-plan : iPadOS coupe alors les demandes en cours
  cachee?: () => boolean; // app en arrière-plan en ce moment
  journal?: (message: string) => void;
  nom?: (modele: string) => string;
}

// Les demandes longues (flashcards) sont lues au fur et à mesure, réflexion comprise : une demande restée muette une minute peut être
// coupée par Safari, et un lot de 15 pages avec réflexion élevée peut dépasser la minute. Limites larges : un silence, et une durée totale.
const SILENCE_MS = 180_000;
const DUREE_MS = 900_000;
const DUREE_COURTE_MS = 180_000;
const LONGUE_ATTENTE_MS = 45_000; // coupée après une si longue attente : délai dépassé, pas une panne de réseau
const APP_QUITTEE = 'Tu as quitté l\'app : la demande en cours a été coupée. Ce n\'est pas une panne de Gemini.';
const ATTENTE_MAX_MS = 90_000; // limite par minute : au-delà, le modèle suivant va plus vite

interface Candidat { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }
interface Corps { candidates?: Candidat[]; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }; error?: { code?: number } }
interface Lue { texte: string; fin: string; entree: number; sortie: number }
interface Panne { raison: RaisonPanne | 'jour' | 'refus' | 'hors-ligne' | 'interrompue'; http: number | null; corps: string; attenteMs: number | null; note: string }

// Réponse entière ou au fil de l'eau (« data: {…} » par morceau) : le texte, sans la réflexion. Une erreur peut arriver en cours de route.
function lireReponse(brut: string): Lue | { erreur: string } {
  const lignes = brut.trimStart().startsWith('data:') ? brut.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)) : [brut];
  const r: Lue = { texte: '', fin: '', entree: 0, sortie: 0 };
  for (const l of lignes) {
    let o: Corps;
    try { o = JSON.parse(l) as Corps; } catch { continue; } // dernier morceau coupé : vu plus bas, il n'y a pas de fin
    if (o.error) return { erreur: l };
    const c = o.candidates?.[0];
    r.texte += (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    r.fin = c?.finishReason ?? (o.promptFeedback?.blockReason ? `BLOQUEE_${o.promptFeedback.blockReason}` : r.fin);
    const u = o.usageMetadata;
    if (u) { r.entree = u.promptTokenCount ?? r.entree; r.sortie = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) || r.sortie; }
  }
  return r;
}

export class ClientGemini {
  private file: { priorite: Priorite; ordre: number; lancer: () => Promise<void> }[] = [];
  private occupe = false;
  private ordre = 0;
  private recents = new Map<string, number[]>(); // horaires des derniers appels, par modèle (débit par minute)
  private sansReflexion = new Set<string>(); // modèles sans réglage de réflexion : la question n'est posée qu'une fois
  private retires = new Set<string>(); // modèles que Google n'a plus (404) : plus rappelés avant « Réessayer » ou la réouverture de l'app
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
      if (r.status === 400 && LIEU_REFUSE.test(await r.text().catch(() => ''))) throw new ErreurGemini('refus', CONNEXION_REFUSEE);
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
  private async attendreDebit(modele: string, dem: Demande<unknown>): Promise<void> {
    const lim = this.d.reglages().limites[modele]?.parMinute ?? null;
    if (!lim) return;
    for (;;) {
      const t = this.d.horloge();
      const l = (this.recents.get(modele) ?? []).filter((x) => t - x < 60_000);
      this.recents.set(modele, l);
      if (l.length < lim) return;
      const attente = 60_000 - (t - l[0]!) + 50;
      dem.surEtat?.(`${this.nom(modele)} accepte ${lim} demande${lim > 1 ? 's' : ''} par minute : la suite part dans ${Math.ceil(attente / 1000)} s…`, false, false);
      await this.d.dormir(attente);
      dem.surEtat?.('', false, false);
    }
  }

  private nom(m: string): string { return this.d.nom?.(m) ?? m; }
  private async changerUsage(f: (u: UsageGemini) => UsageGemini): Promise<void> {
    await this.d.ecrireUsage(f(await this.usage()));
  }
  // « Réessayer » : les modèles mis de côté sont essayés de nouveau tout de suite, une seule fois chacun.
  async oublierPauses(): Promise<void> {
    this.retires.clear();
    const u = await this.usage();
    if (Object.keys(enPause(u, this.d.horloge())).length) await this.d.ecrireUsage({ ...u, pauses: Object.fromEntries(Object.entries(u.pauses!).map(([k, p]) => [k, { ...p, jusqua: 0 }])) });
  }

  // Un appel : la réponse lue en entier, ou la panne. Rien n'est décidé ici.
  private async envoyer(url: string, cle: string, corps: string, longue: boolean): Promise<Lue | { panne: Panne }> {
    const debut = this.d.horloge();
    const arret = new AbortController();
    const minuterie = this.d.minuterie ?? ((ms: number, f: () => void) => { const x = setTimeout(f, ms); return () => clearTimeout(x); });
    let trop = '';
    const couper = (raison: string) => (): void => { trop = raison; arret.abort(); };
    const finTotale = minuterie(longue ? DUREE_MS : DUREE_COURTE_MS, couper('durée totale'));
    const surveiller = (): (() => void) => minuterie(SILENCE_MS, couper('silence'));
    let finSilence = surveiller();
    let http: number | null = null;
    let nouvelles = debut; // dernier signe de vie : une coupure en pleine réponse vient du réseau, même après plusieurs minutes
    let brut = '';
    const panne = (raison: Panne['raison'], note = '', attenteMs: number | null = null): { panne: Panne } => ({ panne: { raison, http, corps: brut, attenteMs, note } });
    try {
      const rep = await this.d.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle }, body: corps, signal: arret.signal });
      http = rep.status;
      const lecteur = rep.body?.getReader();
      const decodeur = new TextDecoder();
      for (;;) {
        const m = await lecteur?.read();
        finSilence();
        nouvelles = this.d.horloge();
        if (!m || m.done) break;
        finSilence = surveiller();
        brut += decodeur.decode(m.value, { stream: true });
      }
      brut += decodeur.decode();
    } catch (e) {
      const nom = e instanceof Error ? e.name : 'inconnue';
      const veille = this.d.derniereMiseEnVeille?.() ?? null;
      if (veille !== null && veille >= debut) return panne('interrompue', 'app passée en arrière-plan, pas une panne du modèle'); // avant les minuteries : elles tirent en retard au retour
      if (trop) return panne('delai', `coupée par le site (${trop})`);
      if (this.d.enLigne?.() === false) return panne('hors-ligne');
      return panne(this.d.horloge() - nouvelles >= LONGUE_ATTENTE_MS ? 'delai' : 'reseau', `coupée par le navigateur (${nom})${http ? ' pendant la réponse' : ''}`);
    } finally {
      finSilence();
      finTotale();
    }
    const l = http >= 200 && http < 300 ? lireReponse(brut) : null;
    if (l && !('erreur' in l)) {
      let entiere = !!l.fin;
      if (!entiere) try { JSON.parse(l.texte); entiere = true; } catch { /* coupée en route */ }
      return entiere ? l : panne('reseau', 'réponse incomplète');
    }
    if (l) brut = l.erreur;
    const code = l ? detailErreur(brut, http).code ?? 500 : http;
    http = code;
    if (code === 429) { const e = analyser429(brut); return panne(e.limite === 'jour' ? 'jour' : 'debit', '', e.attenteMs); }
    if (code === 504 || code === 408) return panne('delai');
    return panne(code >= 500 ? 'surcharge' : 'refus');
  }

  // Une ligne au journal par échec : elle doit suffire à trouver la cause.
  private consigner(dem: Demande<unknown>, modele: string, cle: 'normale' | 'secours', p: { raison: string; http: number | null; corps: string; attenteMs: number | null; note: string }, essai: number, octets: number, dureeMs: number): void {
    const d = detailErreur(p.corps, p.http ?? 0);
    const limite = p.raison === 'jour' ? 'limite par jour' : p.raison === 'debit' ? (d.quotas.length ? 'limite par minute' : 'limite non précisée par Google') : p.raison === 'delai' ? 'délai dépassé' : p.raison === 'interrompue' ? 'demande interrompue' : p.raison;
    this.d.journal?.([
      `${modele}${cle === 'secours' ? ' (clé de secours)' : ''} : ${p.http !== null ? `code ${p.http}${d.statut ? ` ${d.statut}` : ''}` : 'aucune réponse'}, ${limite}`,
      ...(d.quotas.length ? [`quota ${d.quotas.join(', ')}`] : []),
      ...(p.attenteMs !== null ? [`attente demandée par Google : ${Math.round(p.attenteMs / 1000)} s`] : []),
      ...(p.note ? [p.note] : []),
      `essai ${essai}`, `après ${Math.round(dureeMs / 1000)} s`, `demande de ${Math.max(1, Math.round(octets / 1024))} Ko`, `tâche ${dem.tache}`, ...(dem.contexte ? [dem.contexte] : []),
      ...(d.message ? [`« ${d.message} »`] : []), // en dernier : le journal coupe les lignes trop longues
    ].join(' · '));
  }

  // Pourquoi ces modèles ne servent pas en ce moment. Une surcharge vient de Google : le dire, et ne pas la confondre avec le quota.
  private raisons(r: ReglagesGemini, u: UsageGemini, ids: string[]): { texte: string; surcharge: boolean; quota: boolean } {
    const pauses = enPause(u, this.d.horloge());
    const lim = (id: string): number => r.limites[id]?.parJour ?? Infinity;
    const autres: string[] = [];
    const charges: string[] = [];
    let quota = false;
    for (const id of ids) {
      const jour = u.epuises.includes(id) || appelsComptes(u.parModele[id]) >= lim(id);
      if (jour) { quota = true; autres.push(`${this.nom(id)} : ${u.epuises.includes(id) ? TEXTES_PANNE.jour : 'limite du jour atteinte d\'après le compteur du site'}`); }
      else if (pauses[id]?.raison === 'surcharge') charges.push(this.nom(id));
      else if (pauses[id]) autres.push(`${this.nom(id)} : ${TEXTES_PANNE[pauses[id].raison]}`);
    }
    const l = autres.map((x) => `${x}.`);
    if (charges.length) l.push(quota ? `Google est surchargé sur ${charges.join(' et ')} (ce n'est pas ton quota).` : `Google est surchargé, ton quota n'est pas épuisé (${charges.join(', ')}).`);
    return { texte: l.join(' '), surcharge: charges.length > 0, quota };
  }

  // Plus aucun modèle libre : la vraie raison, et l'heure du prochain essai.
  private aucunModele(r: ReglagesGemini, u: UsageGemini, principauxSeuls: boolean): ErreurGemini {
    if (!r.classement.length) return new ErreurGemini('sans-modele', 'Aucun modèle Gemini choisi.'); // attendre demain n'y changerait rien
    const pauses = enPause(u, this.d.horloge());
    const l = r.classement.filter((m) => pauses[m.id] && !u.epuises.includes(m.id)).sort((a, b) => pauses[a.id]!.jusqua - pauses[b.id]!.jusqua);
    if (!l.length) return new ErreurGemini('attente', 'Quota Gemini atteint, reprise après la remise à zéro du quota.', prochaineRemiseAZero(this.d.horloge()));
    const p = pauses[l[0]!.id]!;
    return new ErreurGemini(p.raison, `${this.raisons(r, u, r.classement.map((m) => m.id)).texte} ${principauxSeuls ? 'Aucun de tes meilleurs modèles' : 'Aucun modèle'} n'est libre pour l'instant.`, p.jusqua);
  }

  // Trop d'appels ratés, et plus aucun modèle au-dessus de la réserve : plus rien ne part tout seul avant la remise à zéro.
  private reserveAtteinte(r: ReglagesGemini, u: UsageGemini): ErreurGemini {
    const reste = r.classement.some((m) => !u.epuises.includes(m.id) && appelsComptes(u.parModele[m.id]) < (r.limites[m.id]?.parJour ?? Infinity));
    return new ErreurGemini('attente', reste ? `Trop d'appels ratés, et il ne reste aujourd'hui que ${RESERVE_ESSAIS} appels ou moins par modèle : le site te les garde et n'essaie plus tout seul.`
      : 'Quota Gemini atteint, reprise après la remise à zéro du quota.', prochaineRemiseAZero(this.d.horloge()));
  }

  private async executer<T>(dem: Demande<T>): Promise<Reponse<T>> {
    const inutilisables = [...(dem.autreModele ?? [])];
    try {
      return await this.essayer(dem, inutilisables);
    } catch (e) {
      // Deuxième essai impossible pour l'instant (panne, app quittée, quota) : la vraie raison, et le modèle à ne plus rappeler pour cette page.
      if (dem.autreModele && e instanceof ErreurGemini) e.inutilisables = inutilisables;
      throw e;
    }
  }
  private async essayer<T>(dem: Demande<T>, inutilisables: string[]): Promise<Reponse<T>> {
    const cles = await this.d.cles();
    if (!cles.normale) throw new ErreurGemini('sans-cle', 'Aucune clé Gemini : saisis-la dans Réglages > Compte et Gemini.');
    let invalides = dem.autreModele?.length ?? 0;
    let injoignables = 0; // modèles abandonnés à cause du réseau
    let nouvelEssai = null as { modele: string; texte: string } | null; // après une surcharge : dit jusqu'à la réponse
    let lents = 0; // modèles abandonnés parce que trop longs à répondre
    const secoursEpuise = new Set<string>();
    const essais = new Map<string, number>();
    let rates = 0;
    let derniere: RaisonPanne | 'plafond' = 'plafond';
    const rater = async (): Promise<void> => { rates++; await dem.surEchec?.(true, true); };
    const tropDeRates = (): boolean => rates >= (dem.echecsPermis ?? Infinity);
    for (;;) {
      // Un modèle retiré par Google sort du classement. Plus aucun modèle permis pour cette demande : le message qui le dit, sans aucun appel.
      const complet = this.d.reglages();
      const choisis = { ...complet, classement: complet.classement.filter((m) => !this.retires.has(m.id)) };
      const permis = (x: ReglagesGemini): ReglagesGemini['classement'] => (dem.sansLeger ? modelesPourCartes(x, dem.principaux) : x.classement);
      const voulus = permis(complet);
      if (voulus.length && !permis(choisis).length) throw this.retire(voulus.at(-1)!.id);
      const autres = dem.autreModele ? choisis.classement.filter((m) => !inutilisables.includes(m.id)) : [];
      const tous = autres.length ? { ...choisis, classement: autres } : choisis;
      const r = dem.sansLeger ? { ...tous, classement: modelesPourCartes(tous, dem.principaux) } : tous;
      if (dem.principaux && !r.classement.length && modelesPourCartes(tous).length) throw new ErreurGemini('sans-principal', 'Aucun des meilleurs modèles (niveau « principal ») n\'est choisi dans Réglages > Compte et Gemini.');
      const u = await this.usage();
      const options: DemandeModele = {
        classement: r.classement, limites: r.limites, quota: etatQuota(u), depart: dem.depart ?? r.depart[dem.tache], tache: dem.tache, cout: 1, seuil: this.d.seuil(), priorite: dem.priorite,
        pauses: Object.keys(enPause(u, this.d.horloge())),
        secours: { disponible: !!cles.secours && !secoursEpuise.size, resteBudget: u.secours.depense < r.secours.plafondMensuel },
      };
      const espace = pourEssaiEspace(options, u);
      if (tropDeRates() && r.classement.length && 'attendre' in choisirModele(espace)) throw this.reserveAtteinte(r, u); // la suite serait un essai espacé : impossible aujourd'hui
      if (tropDeRates()) throw new ErreurGemini(derniere, this.raisons(r, u, r.classement.map((m) => m.id)).texte || 'Gemini n\'a pas répondu.');
      if (dem.avance && 'attendre' in choisirModele(pourAvance(options))) throw new ErreurGemini('attente', 'Le quota restant est réservé à tes cours du jour : la préparation d\'avance attend.', prochaineRemiseAZero(this.d.horloge()));
      const choix = choisirModele(dem.avance ? pourAvance(options) : dem.essaiEspace ? espace : options);
      if ('attendre' in choix) throw dem.essaiEspace && r.classement.length ? this.reserveAtteinte(r, u) : this.aucunModele(r, u, !!dem.principaux && modelesPourCartes(tous).length > r.classement.length);
      const { modele } = choix;
      const rang = r.classement.findIndex((m) => m.id === modele);
      const pourquoi = this.raisons(r, u, r.classement.slice(0, rang).map((m) => m.id));
      const partis = voulus.slice(0, voulus.findIndex((m) => m.id === modele)).filter((m) => this.retires.has(m.id)).map((m) => this.nom(m.id));
      const avant = [partis.length ? `${partis.join(' et ')} ${partis.length > 1 ? 'n\'existent' : 'n\'existe'} plus chez Google.` : '', pourquoi.texte].filter(Boolean).join(' ');
      if (nouvelEssai?.modele === modele) dem.surEtat?.(nouvelEssai.texte, true, true);
      else dem.surEtat?.(avant ? `${avant} ${this.nom(modele)} prend le relais.` : `Modèle utilisé : ${this.nom(modele)}.`, true, pourquoi.surcharge);
      await this.attendreDebit(modele, dem);
      this.recents.set(modele, [...(this.recents.get(modele) ?? []), this.d.horloge()]);
      const reflexion = (dem.extraction || dem.approfondie) && !this.sansReflexion.has(modele);
      const corps = JSON.stringify({
        systemInstruction: { parts: [{ text: dem.consigne }] },
        contents: [{ role: 'user', parts: dem.parties }],
        generationConfig: {
          temperature: dem.extraction ? 0.1 : dem.approfondie ? 0.3 : 0.7,
          responseMimeType: 'application/json',
          responseSchema: dem.schema,
          maxOutputTokens: dem.approfondie ? 65_536 : 16_384, // plafond élevé : la réflexion en consomme une partie (section 2.4, « réponses tronquées »)
          ...(reflexion ? { thinkingConfig: dem.approfondie ? { thinkingLevel: 'high', includeThoughts: true } : { thinkingLevel: 'low' } } : {}), // includeThoughts : des nouvelles pendant la réflexion (jamais gardées)
        },
      });
      if ((dem.approfondie || dem.contexte) && this.d.cachee?.()) throw new ErreurGemini('interrompue', APP_QUITTEE); // elle serait coupée : ni envoyée ni comptée
      const essai: number = (essais.get(modele) ?? 0) + 1;
      essais.set(modele, essai);
      const horsLigne = this.d.enLigne?.() === false; // rien ne partira : pas compté
      if (!horsLigne) {
        await this.changerUsage((x) => noterAppel(x, modele, dem.tache));
        dem.surAppel?.(choix.niveau, modele);
      }
      const debut = this.d.horloge();
      const lue = await this.envoyer(`${API_GEMINI}/models/${encodeURIComponent(modele)}:${dem.approfondie ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, choix.cle === 'secours' ? cles.secours! : cles.normale, corps, !!dem.approfondie);
      const noter = (p: Parameters<ClientGemini['consigner']>[3]): void => this.consigner(dem, modele, choix.cle, p, essai, corps.length, this.d.horloge() - debut);

      if ('panne' in lue) {
        const p = lue.panne;
        const { raison } = p;
        if ((raison === 'hors-ligne' && !horsLigne) || raison === 'interrompue') await dem.surEchec?.(false, raison === 'hors-ligne' && p.http !== null);
        if (raison === 'hors-ligne') throw new ErreurGemini('hors-ligne', 'Pas de réseau sur l\'iPad.');
        noter(p);
        if (raison === 'interrompue') throw new ErreurGemini('interrompue', APP_QUITTEE); // pas un échec du modèle
        await this.changerUsage((x) => noterEchec(x, modele, p.http === 429, raison === 'reseau' && p.http === null));
        if (raison === 'reseau') await dem.surEchec?.(false, p.http !== null); else await rater();
        if (raison !== 'refus' && raison !== 'jour') derniere = raison;
        if (raison === 'refus') {
          if (p.http === 400 && /thinking/i.test(p.corps) && reflexion) { this.sansReflexion.add(modele); continue; } // modèle sans réglage de réflexion
          if (choix.cle === 'secours') { secoursEpuise.add(modele); continue; } // clé de secours refusée : les modèles gratuits restent possibles
          if (p.http === 404) { this.retires.add(modele); continue; } // le suivant du classement, jamais le même deux fois
          throw this.refus(modele, p);
        }
        if (raison === 'jour') { // le compteur n'est qu'une estimation : l'erreur de Google fait foi
          if (choix.cle === 'secours') secoursEpuise.add(modele);
          else await this.changerUsage((x) => noterEpuise(x, modele));
          continue; // la tâche descend le classement
        }
        // Panne passagère : quelques essais de plus en plus espacés, puis le modèle suivant.
        const max = essaisPermis(await this.usage(), modele, raison, this.d.horloge());
        const attente = p.attenteMs ?? attenteAvantEssai(raison, essai);
        if (raison === 'reseau' && (injoignables || dem.apresCoupure)) {
          // Deux modèles injoignables de suite, ou encore une coupure à la reprise : c'est la connexion, pas le modèle.
          await this.changerUsage((x) => Object.entries(x.pauses ?? {}).filter(([, y]) => y.raison === 'reseau').reduce((y, [k]) => leverPause(y, k), x));
          throw new ErreurGemini('reseau', 'Gemini est injoignable : la connexion est coupée ou trop faible.');
        }
        if (essai < max && !tropDeRates() && !(raison === 'delai' && lents) && attente <= ATTENTE_MAX_MS) {
          const suite = `ouvel essai dans ${Math.ceil(attente / 1000)} s (${essai + 1} sur ${max})…`;
          const charge = raison === 'surcharge';
          const debutTexte = `Google est surchargé, ${this.raisons(r, u, r.classement.map((m) => m.id)).quota ? 'ce n\'est pas ton quota' : 'ton quota n\'est pas épuisé'}.`;
          nouvelEssai = charge ? { modele, texte: `${debutTexte} Modèle utilisé : ${this.nom(modele)} (essai ${essai + 1} sur ${max}).` } : null;
          dem.surEtat?.(charge ? `${debutTexte} ${this.nom(modele)} : n${suite}` : `${this.nom(modele)} : ${TEXTES_PANNE[raison]}. N${suite}`, false, charge);
          await this.d.dormir(attente);
          dem.surEtat?.('', false, charge);
          continue;
        }
        if (raison === 'reseau') injoignables++;
        await this.changerUsage((x) => mettreEnPause(x, modele, raison, this.d.horloge(), p.attenteMs));
        // Deux modèles trop lents de suite : c'est la demande qui est trop grosse. Elle est rendue, pour être redécoupée.
        if (raison === 'delai' && ++lents >= 2) throw new ErreurGemini('delai', 'Gemini met trop de temps à répondre : la suite sera demandée en plus petits morceaux.');
        continue;
      }

      const tarif = choix.cle === 'secours' ? r.secours.tarifs[modele] : undefined;
      const cout = tarif ? (lue.entree * tarif.entree + lue.sortie * tarif.sortie) / 1e6 : 0;
      await this.changerUsage((x) => leverPause(noterJetons(x, modele, lue.entree, lue.sortie, cout), modele));
      const echec = (raison: string): void => {
        noter({ raison, http: 200, corps: '', attenteMs: null, note: `fin donnée par Google : ${lue.fin || 'aucune'}, ${lue.sortie} jetons écrits` });
      };
      if (lue.fin === 'MAX_TOKENS' || lue.fin === 'CONTINUATION') {
        echec('réponse coupée (trop longue)');
        await rater();
        inutilisables.push(modele);
        if (dem.autreModele && ++invalides < 2) continue;
        throw new ErreurGemini('tronquee', 'Réponse de Gemini coupée (trop longue) : la demande doit être redécoupée.');
      }
      let json: unknown = null;
      try { json = JSON.parse(lue.texte); } catch { json = null; }
      const resultat = json === null ? null : dem.verifier(json);
      if (resultat !== null) return { resultat, modele, niveau: choix.niveau };
      echec('réponse inutilisable');
      await rater();
      inutilisables.push(modele);
      if (++invalides >= 2) throw new ErreurGemini('invalide', 'Gemini a répondu deux fois de façon inutilisable : le fichier est signalé.');
      if (tropDeRates()) throw new ErreurGemini('plafond', 'La réponse de Gemini était inutilisable.'); // un seul essai : pas une raison de renoncer
    }
  }
  private retire(modele: string): ErreurGemini {
    return new ErreurGemini('refus', `Le modèle « ${this.nom(modele)} » n'existe plus chez Google : choisis-en un autre dans Réglages > Compte et Gemini.`);
  }
  private refus(modele: string, p: Panne): ErreurGemini {
    if (p.http === 400 && LIEU_REFUSE.test(p.corps)) return new ErreurGemini('refus', CONNEXION_REFUSEE);
    if ((p.http === 400 && /api key|api_key/i.test(p.corps)) || p.http === 401 || p.http === 403) return new ErreurGemini('refus', 'Clé Gemini refusée par Google : vérifie-la dans Réglages > Compte et Gemini.');
    return new ErreurGemini('refus', `Gemini a refusé la demande (code ${p.http}).`);
  }
}

// Octets → base64 (images envoyées à Gemini), par morceaux pour ne pas saturer la pile.
export function enBase64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
