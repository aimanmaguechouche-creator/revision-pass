// Réglages des modèles Gemini (section 2.2 et 13.2 « Compte et Gemini ») : préselection d'après la liste des modèles
// disponibles avec la clé, classement modifiable, limites par modèle, niveau de départ des tâches.
import { CONVERSATION_PREFERES, DICTEE_PREFERES, TEXTE_PREFERES, VERIFICATEUR_PREFERES, VOIX_PREFERES, type ModelePrefere } from './consignes';
import { departParDefaut, type Limites, type ModeleClasse, type Niveau, type TypeTache } from './gemini';
import { sansAccents } from './reglages';

// Un modèle de la liste de Google (API de liste des modèles).
export interface ModeleDispo { id: string; nom: string; methodes: string[] }
export interface ReglagesGemini {
  classement: ModeleClasse[]; // modèles de texte, du meilleur au moins bon
  depart: Record<TypeTache, Niveau>;
  voix: string[];
  conversation: string[];
  verificateur: { actif: boolean; modeles: string[] }; // désactivé par défaut (conditions de données à vérifier, section 2.4)
  dictee: { actif: boolean; modele: string | null };
  limites: Record<string, Limites>;
  marge: number; // marge de sécurité du budget du jour
  plafondTest: number; // version de test : appels par jour et par modèle au plus (section 2.3 bis, point 9)
  plafondRegle: 2; // réglages écrits depuis que le plafond par défaut est de 20 (avant : 4, enregistré même sans l'avoir choisi)
  secours: { plafondMensuel: number; tarifs: Record<string, { entree: number; sortie: number }> }; // € par million de jetons
}
export const PLAFOND_TEST = 20; // choix de l'utilisateur, 22/12/2026
export const reglagesGeminiParDefaut = (): ReglagesGemini => ({
  classement: [], depart: departParDefaut(), voix: [], conversation: [], verificateur: { actif: false, modeles: [] }, dictee: { actif: false, modele: null },
  limites: {}, marge: 2, plafondTest: PLAFOND_TEST, plafondRegle: 2, secours: { plafondMensuel: 2, tarifs: {} },
});

// Modèles légers (« Flash-Lite ») : jamais pour écrire ou relire mes cartes (décision du 22/12/2026), seulement pour la lecture des pages.
export const estLeger = (id: string): boolean => /(^|[-_\s])lite\b/i.test(id);
// `principaux` : seulement les modèles du niveau de départ des flashcards (principal, sauf si je l'ai réglé plus bas). Les autres ne servent qu'avec mon accord.
export const modelesPourCartes = (r: ReglagesGemini, principaux = false): ModeleClasse[] => r.classement.filter((m) => !estLeger(m.id) && (!principaux || m.niveau <= r.depart.flashcards));

const cle = (t: string): string => sansAccents(t).replace(/^models\//, '').replace(/[\s_]+/g, '-');
export const trouver = (p: ModelePrefere, dispo: ModeleDispo[]): ModeleDispo | undefined =>
  dispo.find((m) => p.noms.some((n) => cle(n) === cle(m.id) || cle(n) === cle(m.nom)));
// Nom affiché d'un modèle, même quand la liste de Google n'est pas encore chargée (carte écrite par un modèle retiré depuis : son identifiant).
export const nomModele = (id: string, dispo: ModeleDispo[]): string =>
  dispo.find((m) => m.id === id)?.nom ?? [...TEXTE_PREFERES, ...VOIX_PREFERES].find((p) => p.noms.some((n) => cle(n) === cle(id)))?.noms[0] ?? id;
// Ne garder que les modèles qui savent générer du contenu (ou converser en direct, pour la liste « conversation »).
export const genereDuContenu = (m: ModeleDispo): boolean => m.methodes.includes('generateContent');

// Dès la saisie de la clé : préselection des modèles par défaut trouvés dans la liste, et limites préremplies avec le relevé.
// Ce que j'ai déjà réglé n'est jamais écrasé : seuls les réglages encore vides sont remplis.
export function preselectionner(r: ReglagesGemini, dispo: ModeleDispo[]): ReglagesGemini {
  const n = structuredClone(r);
  const prendre = (prefs: ModelePrefere[]): string[] => prefs.flatMap((p) => {
    const m = trouver(p, dispo);
    if (m && !n.limites[m.id]) n.limites[m.id] = { ...p.limites };
    return m ? [m.id] : [];
  });
  const texte = TEXTE_PREFERES.flatMap((p) => { const m = trouver(p, dispo); return m ? [{ m, p }] : []; });
  for (const { m, p } of texte) if (!n.limites[m.id]) n.limites[m.id] = { ...p.limites };
  if (!n.classement.length) n.classement = texte.map(({ m, p }) => ({ id: m.id, niveau: p.niveau ?? 3 }));
  const voix = prendre(VOIX_PREFERES);
  if (!n.voix.length) n.voix = voix;
  const conv = prendre(CONVERSATION_PREFERES);
  if (!n.conversation.length) n.conversation = conv;
  const verif = prendre(VERIFICATEUR_PREFERES);
  if (!n.verificateur.modeles.length) n.verificateur.modeles = verif;
  const dictee = prendre(DICTEE_PREFERES);
  if (!n.dictee.modele) n.dictee.modele = dictee[0] ?? null;
  return n;
}

// Réglages perdus puis retrouvés dans une copie : seul ce qui est vide ou encore à sa valeur par défaut est repris, jamais ce que j'ai réglé depuis.
export function completer(r: ReglagesGemini, ancien: ReglagesGemini): ReglagesGemini {
  const d = reglagesGeminiParDefaut();
  const garder = <T>(actuel: T, defaut: T, vieux: T): T => (JSON.stringify(actuel) === JSON.stringify(defaut) ? vieux : actuel);
  return {
    classement: garder(r.classement, d.classement, ancien.classement), depart: garder(r.depart, d.depart, ancien.depart),
    voix: garder(r.voix, d.voix, ancien.voix), conversation: garder(r.conversation, d.conversation, ancien.conversation),
    verificateur: garder(r.verificateur, d.verificateur, ancien.verificateur), dictee: garder(r.dictee, d.dictee, ancien.dictee),
    limites: { ...ancien.limites, ...r.limites }, marge: garder(r.marge, d.marge, ancien.marge), plafondTest: garder(r.plafondTest, d.plafondTest, ancien.plafondTest), plafondRegle: 2,
    secours: garder(r.secours, d.secours, ancien.secours),
  };
}

// Lecture prudente d'un réglage enregistré (donnée d'une version plus ancienne ou abîmée : valeurs par défaut).
export function lireReglagesGemini(brut: unknown): ReglagesGemini {
  const d = reglagesGeminiParDefaut();
  if (!brut || typeof brut !== 'object') return d;
  const r = brut as Partial<ReglagesGemini>;
  return {
    classement: Array.isArray(r.classement) ? r.classement.filter((m) => m && typeof m.id === 'string' && [1, 2, 3].includes(m.niveau)) : d.classement,
    depart: { ...d.depart, ...(r.depart ?? {}) },
    voix: Array.isArray(r.voix) ? r.voix.filter((x) => typeof x === 'string') : d.voix,
    conversation: Array.isArray(r.conversation) ? r.conversation.filter((x) => typeof x === 'string') : d.conversation,
    verificateur: { actif: !!r.verificateur?.actif, modeles: Array.isArray(r.verificateur?.modeles) ? r.verificateur.modeles : [] },
    dictee: { actif: !!r.dictee?.actif, modele: typeof r.dictee?.modele === 'string' ? r.dictee.modele : null },
    limites: typeof r.limites === 'object' && r.limites ? r.limites : {},
    marge: typeof r.marge === 'number' && r.marge >= 0 ? r.marge : d.marge,
    plafondTest: typeof r.plafondTest === 'number' && r.plafondTest >= 0 && !(r.plafondTest === 4 && r.plafondRegle !== 2) ? r.plafondTest : d.plafondTest,
    plafondRegle: 2,
    secours: { plafondMensuel: typeof r.secours?.plafondMensuel === 'number' ? r.secours.plafondMensuel : 2, tarifs: r.secours?.tarifs ?? {} },
  };
}

// Déplacer un élément d'une liste ordonnée (classement, voix, conversation).
export function deplacer<T>(liste: T[], i: number, sens: -1 | 1): T[] {
  const j = i + sens;
  if (i < 0 || i >= liste.length || j < 0 || j >= liste.length) return liste;
  const n = [...liste];
  [n[i], n[j]] = [n[j]!, n[i]!];
  return n;
}

// Version de test : la clé et son quota sont partagés avec la version stable, donc un plafond par modèle s'ajoute aux limites de Google.
export const avecPlafondTest = (r: ReglagesGemini): ReglagesGemini => ({
  ...r, limites: Object.fromEntries([...new Set([...Object.keys(r.limites), ...r.classement.map((m) => m.id)])].map((id) => {
    const l = r.limites[id] ?? { parMinute: null, jetonsMinute: null, parJour: null };
    return [id, { ...l, parJour: Math.min(l.parJour ?? Infinity, r.plafondTest) }];
  })),
});
