// Identification des fiches de cours (sections 6.3 et 6.5 bis) : le nom du fichier sert d'indice, la première page décide.
import { sansAccents } from './reglages';
import { ecartHabituel, normaliser, type InfoPage } from './pages';
import type { Annee } from './matieres';
import { devinerMatiere, EDITIONS, type IdMatiere } from './matieres';

export type Genre = 'fiche' | 'fond' | 'annale' | 'qcm' | 'ebc' | 'seance' | 'video' | 'autre';
export interface Partie { n: number | null; total: number | null; fin: boolean }
export interface Plage { n: number; debut: number; fin: number }
// Telle qu'annoncée sur la première page : « jusqu'à la page 4 » n'a pas de début, « de la page 5 jusqu'à la fin » pas de fin.
export interface PlageLue { n: number; debut: number | null; fin: number | null }
export interface IndicesNom { genre: Genre; numero: number | null; partie: Partie; titre: string | null; pages: { debut: number; fin: number } | null }

const sansExt = (nom: string): string => nom.replace(/\.pdf$/i, '');
const nettoyerTitre = (t: string): string | null => {
  const x = t.replace(/[_]+/g, ' ').replace(/\((?:f|\d+)\)/gi, ' ').replace(/\s*[-–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return x.length >= 2 ? x : null;
};

// Indices tirés du nom (« FC actu 2 - Radioactivité 2sur4 », « FC2-Parois-du-thorax-Partie3 », « … Pages 1 a 6 », « … FIN »).
export function indicesDuNom(nom: string): IndicesNom {
  const brut = sansExt(nom.normalize('NFC')).replace(/[_]+/g, ' ');
  const n = sansAccents(brut);
  let genre: Genre = 'autre';
  if (/fond/.test(n) && /schema|fond de|fonds/.test(n)) genre = 'fond';
  else if (/^\s*(fc|f\s*\d|fiche)/.test(n)) genre = 'fiche';
  else if (/^\s*acc\b/.test(n)) genre = 'annale';
  else if (/^\s*qe\b/.test(n)) genre = 'qcm';
  else if (/\bebc\s*\d/.test(n)) genre = 'ebc';
  else if (/seance/.test(n)) genre = 'seance';

  const partie: Partie = { n: null, total: null, fin: false };
  let reste = brut;
  const sur = /(?:\bpartie\s*-?\s*)?(\d+)\s*(?:sur|\/)\s*(\d+)/i.exec(reste);
  if (sur) { partie.n = Number(sur[1]); partie.total = Number(sur[2]); reste = reste.replace(sur[0], ' '); }
  const pages = /pages?\s*(\d+)\s*(?:a|à|-)\s*(\d+)/i.exec(sansAccents(reste));
  let plage: IndicesNom['pages'] = null;
  if (pages) { plage = { debut: Number(pages[1]), fin: Number(pages[2]) }; reste = reste.replace(/pages?\s*\d+\s*(?:a|à|-)\s*\d+/i, ' '); }
  if (/\bfin\b/i.test(reste)) { partie.fin = true; reste = reste.replace(/\bfin\b/i, ' '); }
  // « partie N » où qu'il soit : « FC actu 5 Communication partie 2 Pages 1 a 6 », « … partie 2 FIN » (section 6.5 bis)
  const pn = /(?:^|[\s_-])partie\s*-?\s*(\d+)/i.exec(reste);
  if (pn && partie.n === null) { partie.n = Number(pn[1]); reste = reste.replace(pn[0], ' '); }
  if (/\bcomplet\b/i.test(reste)) reste = reste.replace(/\bcomplet\b/i, ' ');

  let numero: number | null = null;
  // « FC actualisée - N°12 - Chapitre Titre » (noms de 2024-2025) comme « FC actu 12 - Titre ».
  const num = /^\s*(?:fc\s*actualis[ée]e?s?\s*[-–\s]*(?:n\s*[°º]\s*)?|(?:fc\s*actu|fc|fiche(?:\s+de\s+cours)?(?:\s*n\s*°)?|f)\s*[-\s]*)(\d{1,2})(?!\d)/i.exec(reste);
  if (num && (genre === 'fiche' || genre === 'fond')) { numero = Number(num[1]); reste = reste.slice(num.index + num[0].length); }
  else if (genre === 'fiche') reste = reste.replace(/^\s*(fc\s*actualis[ée]e?s?(?![\p{L}])|fc\s*actu\b|fc\b|fiche\b|f\b)/iu, ' ');
  if (/^\s*fc\s*actualis/.test(n)) reste = reste.replace(/^[\s–:-]*chapitre\b[\s–:-]*/i, ' ');
  const titre = genre === 'fiche' || genre === 'fond' ? nettoyerTitre(reste.replace(/^[\s–-]*actu(?:alis[ée]e?s?)?(?!\p{L})/iu, ' ')) : null;
  return { genre, numero, partie, titre, pages: plage };
}

export interface Couverture {
  reconnue: boolean; // la page ressemble à une couverture de fiche
  matiere: string | null; // intitulé lu sur la couverture (« Anatomie du thorax »)
  numero: number | null;
  titre: string | null;
  edition: string | null;
  partie: Partie;
  plages: PlageLue[]; // « Partie 1 pages 1 à 14 », « Partie 1 : jusqu'à la page 4 incluse »
  actualisation: boolean;
}

// Lecture de la première page d'une fiche tapée, ligne par ligne.
// Les exposants (« 1ère », « 2ème ») sortent souvent sur une ligne à part (« ère », « ème ème ») : ils ne sont jamais un titre.
const EXPOSANTS = /(?<![\p{L}])(?:i?[eè]re|[eè]me|eme|ere|er|nde?)(?![\p{L}])/giu;
const sansExposants = (x: string): string => x.replace(EXPOSANTS, ' ').replace(/\s+/g, ' ').trim();
// « Partie 1 pages 1 à 14 », « Partie 2 (pages 14 à 20 + 24 à 31) » : une partie peut tenir en plusieurs morceaux.
const PLAGE = /partie\s*(\d+)\s*[:(]?\s*pages?\s*(\d+\s*(?:à|a|-)\s*\d+(?:\s*(?:\+|et|,)\s*\d+\s*(?:à|a|-)\s*\d+)*)/i;
// « Partie 1 : jusqu'à la page 4 incluse », « Partie 2 : de la page 5 jusqu'à la fin » (test iPad du 24/12/2026), coupées ou non sur deux lignes.
const BORNE = String.raw`(?:la\s+)?page\s+(\d+)(?:\s+incluse?)?`;
const JUSQUA = String.raw`jusqu.{0,2}[àa]\s+`;
const ANNONCE = new RegExp(String.raw`\bpartie\s*[-–]?\s*(\d+)\s*[:(–-]*\s*(?:${JUSQUA}${BORNE}|(?:de|depuis|[àa]\s+partir\s+de)\s+${BORNE}(?:\s*,?\s*(?:${JUSQUA}|[àa]\s+)(?:${BORNE}|la\s+fin\b))?)`, 'gi');
const plusieurs = (l: readonly { n: number }[]): boolean => new Set(l.map((p) => p.n)).size > 1;
// Une seule partie annoncée, sans son début ou sans sa fin : rien à découper, toutes les pages du fichier sont à elle.
const utiles = (l: PlageLue[]): PlageLue[] => (plusieurs(l) ? l : l.filter((p) => p.debut !== null && p.fin !== null));
// Marque de partie : « Partie-2 : … », « PARTIE – 1 : … », « Partie 1/4 », « 2ème partie », « … – Partie 2/5 ».
const MARQUE_PARTIE = /(?:^|[\s–-])(?:partie\s*[-–]?\s*\d+|\d+\s*(?:i?[eè]re|[eè]me|eme|ere|er|e)?\s*partie\b)/iu;
// Ce qui n'est jamais un titre : parties, plages de pages, « Actualisation », « FIN », édition, marques de version.
const BRUIT: RegExp[] = [
  /\b\d+\s*(?:i?[eè]re|[eè]me|eme|ere|er|e)?\s*partie\b(?:\s*(?:\/|sur)\s*\d+)?/giu,
  /\bpartie\s*\d+(?:\s*(?:\/|sur)\s*\d+)?/gi,
  /\b\d+\s*(?:\/|sur)\s*\d+\b/gi,
  /\bpages?\s*\d+\s*(?:à|a|-)\s*\d+/gi,
  /\bactualisation\b/gi,
  /\bfin\b/gi,
  /(?:20\d\d)\s*[-–/]\s*(?:20\d\d)/g,
  /\((?:f|\d+)\)/gi,
];
export const sansBruit = (x: string): string => BRUIT.reduce((t, r) => t.replace(r, ' '), sansExposants(x)).replace(/\s+/g, ' ').trim();
const PAS_UN_TITRE = /supm[ée]dical|t[ée]l\s*:|fiche\s+de\s+cours|notion\s+tomb|^[µμ]/i;
// Légende de la première page (« Tombé une fois au concours », « Tombé deux fois au concours », précédée de carrés vides) :
// jamais dans un titre. Les carrés sortent selon la police : formes géométriques, cases à cocher, zone privée, caractère de remplacement.
const LEGENDE = /(?:notions?\s+)?tomb[ée]e?s?\s+(?:une|deux|trois|quatre|\d+)\s+fois(?:\s+au\s+concours)?/giu;
const CARRES = /[\u25A0-\u25FF\u2610-\u2612\u2750\u2751\uFFFD\uE000-\uF8FF]/gu;
// À l'écran des QCM : le nom du module, répété devant chaque chapitre des annales, ne sert à rien. Seulement à l'affichage : le titre enregistré, qui relie les
// questions à leur chapitre, ne change jamais.
const MODULE = /anatomie\s+sp[ée]cialis[ée]e?\s*[:,–-]*\s*abdomen\s*,?\s*petit[\s-]+bassin\s*,?\s*(?:et|&)\s*(?:les\s+)?organes\s+g[ée]nitaux\s*[:;,.·–-]*\s*/gi;
export const titreCourt = (t: string): string => { const r = t.normalize('NFC').replace(MODULE, '').trim(); return r && !/[·:]$/.test(r) ? r : t; }; // le module tout seul : gardé
export const sansLegende = (x: string): string => x.replace(LEGENDE, ' ').replace(CARRES, ' ').replace(/\s+/g, ' ').trim();
// Candidat au titre : sans bruit, avec au moins un mot de 4 lettres. « titre » finit par « : » quand c'est un intitulé à compléter.
function candidat(x: string): { titre: string; suite: boolean } | null {
  if (PAS_UN_TITRE.test(x)) return null;
  const t = sansBruit(x);
  if (!/\p{L}{4,}/u.test(t)) return null;
  const suite = /:\s*$/.test(t);
  const titre = t.replace(/^[\s:–\-,.;]+|[\s:–\-,.;]+$/g, '');
  return /\p{L}{4,}/u.test(titre) ? { titre, suite } : null;
}

export function lireCouverture(lignes: string[]): Couverture {
  const toutes = lignes.map(normaliser).filter(Boolean);
  const annonces = [...toutes.join('\n').matchAll(ANNONCE)].map((m): PlageLue => ({ n: Number(m[1]), debut: m[3] ? Number(m[3]) : null, fin: m[2] ? Number(m[2]) : m[4] ? Number(m[4]) : null }));
  // Chaque annonce devient une simple marque « Partie N » : « incluse » n'est pas un titre, « jusqu'à la fin » n'est pas « FIN ».
  const sansAnnonces = (marque: string): string[] => (annonces.length ? toutes.join('\n').replace(ANNONCE, marque).split('\n').map((x) => x.trim()).filter(Boolean) : toutes);
  const l = sansAnnonces('\nPartie $1\n');
  const c: Couverture = { reconnue: false, matiere: null, numero: null, titre: null, edition: null, partie: { n: null, total: null, fin: false }, plages: annonces, actualisation: false };
  const tout = l.join('\n');
  const ed = /(20\d\d)\s*[-–/]\s*(20\d\d)/.exec(tout);
  if (ed && Number(ed[2]) === Number(ed[1]) + 1) c.edition = `${ed[1]}-${ed[2]}`;
  const iFiche = l.findIndex((x) => /fiche\s+de\s+cours\s*n\s*[°o]?\s*\d+/i.test(x));
  if (iFiche >= 0) {
    c.numero = Number(/n\s*[°o]?\s*(\d+)/i.exec(l[iFiche]!.replace(/^.*fiche\s+de\s+cours/i, ''))![1]);
    // Titre : les lignes qui suivent (un titre tient souvent sur deux ou trois lignes), jusqu'à la marque de partie ou aux
    // mentions de bas de couverture. Les lignes « Pages 1 à 8 », « Partie 1 (pages …) » et « Actualisation » sont sautées.
    const apres = /fiche\s+de\s+cours\s*n\s*[°o]?\s*\d+(.*)$/i.exec(l[iFiche]!)?.[1] ?? '';
    const morceaux: string[] = [];
    for (const brute of [apres, ...l.slice(iFiche + 1)]) {
      const x = sansLegende(sansExposants(brute));
      const legendeSeule = x !== sansExposants(brute) && !/\p{L}{4,}/u.test(x);
      if (PLAGE.test(x) || /^pages?\s*\d/i.test(x)) continue;
      if (legendeSeule || PAS_UN_TITRE.test(x)) { if (morceaux.length) break; continue; }
      const marque = MARQUE_PARTIE.exec(x);
      const ligne = marque ? x.slice(0, marque.index) : x;
      const cand = candidat(ligne);
      if (cand) morceaux.push(cand.suite ? `${cand.titre} :` : cand.titre);
      if ((marque && morceaux.length) || morceaux.length >= 3) break;
    }
    if (morceaux.length) c.titre = morceaux.join(' ').replace(/\s*:\s*$/, '');
    const avant = l.slice(0, iFiche).reverse().find((x) => !/supm[ée]dical|t[ée]l\s*:|^(20\d\d)/i.test(x) && /\p{L}{4,}/u.test(sansExposants(x)));
    c.matiere = avant ?? null;
  }
  // Une liste de plusieurs parties ne dit pas laquelle est celle du fichier : à défaut de marque (« 2/4 ») ou de nom (`identifier`), la dernière.
  for (const brute of plusieurs(annonces) ? sansAnnonces('\n') : l) {
    const x = sansExposants(brute);
    const pl = PLAGE.exec(x);
    if (pl) {
      for (const m of pl[2]!.matchAll(/(\d+)\s*(?:à|a|-)\s*(\d+)/gi)) c.plages.push({ n: Number(pl[1]), debut: Number(m[1]), fin: Number(m[2]) });
      continue;
    }
    if (/^actualisation\b/i.test(x)) c.actualisation = true;
    if (/^fin$/i.test(x) || /partie\b.*\bfin\b/i.test(x)) c.partie.fin = true;
    const avantPartie = /(?:^|\s)(\d+)\s*partie\b/i.exec(x) ?? /\bpartie\s*[-–]?\s*(\d+)/i.exec(x);
    const sur = /(?:^|\s)(\d+)\s*(?:\/|sur)\s*(\d+)\s*$/i.exec(x);
    if (avantPartie) {
      c.partie.n = Number(avantPartie[1]);
      const total = /(?:\/|sur)\s*(\d+)/i.exec(x.slice(avantPartie.index + avantPartie[0].length));
      if (total) c.partie.total = Number(total[1]);
    } else if (sur && /^\s*\d+\s*(?:\/|sur)\s*\d+\s*$/i.test(x)) {
      c.partie.n = Number(sur[1]);
      c.partie.total = Number(sur[2]);
    }
  }
  c.plages = utiles(c.plages);
  if (c.plages.length && c.partie.n === null) c.partie.n = Math.max(...c.plages.map((p) => p.n));
  c.reconnue = c.numero !== null || (!!c.edition && !!c.titre && c.plages.length > 0);
  return c;
}

// Titres comparés souplement : casse, accents, mots collés, marques de version (« (F) », « (1) », « 2sur4 », « Pages 1 a 6 »,
// « FIN », « partie N ») ignorés ; même début (« EstimationsIC » / « Estimation – Intervalles… ») ou sigle (« RMN »).
export function titresEquivalents(a: string, b: string): boolean {
  const mots = (t: string) => sansAccents(sansBruit(t.replace(/[_]+/g, ' ')).replace(/\b\d+\s*sur\s*\d+\b/gi, ' ')).split(/[^a-z0-9]+/).filter(Boolean);
  const [ma, mb] = [mots(a), mots(b)];
  const [ca, cb] = [ma.join(''), mb.join('')];
  if (!ca || !cb) return true;
  if (ca.includes(cb) || cb.includes(ca)) return true;
  let k = 0;
  while (k < ca.length && ca[k] === cb[k]) k++;
  if (k >= 6) return true;
  const sigle = (m: string[]) => m.filter((x) => x.length >= 3).map((x) => x[0]).join('');
  return (ca.length >= 2 && ca === sigle(mb)) || (cb.length >= 2 && cb === sigle(ma));
}

export interface Identification {
  numero: number;
  titre: string;
  edition: string;
  partie: Partie;
  plages: Plage[];
}
// Débuts et fins absents complétés avec les pages du fichier (numéros imprimés, comme les autres). Une partie qui n'est pas dans ce fichier est
// laissée ; si c'est la partie du fichier lui-même, les pages annoncées ne sont pas les siennes : aucune plage, son contenu décide.
function fermerPlages(lues: PlageLue[], pages: InfoPage[], partie: number | null): Plage[] {
  if (lues.every((p) => p.debut !== null && p.fin !== null)) return lues as Plage[];
  const ecart = ecartHabituel(pages);
  const [premiere, derniere] = [2 - ecart, pages.length - ecart]; // la première après la couverture
  const l = [...lues].sort((a, b) => a.n - b.n);
  const r = l.map((p, k): Plage => {
    const [avant, apres] = [l[k - 1], l[k + 1]];
    const debut = avant && avant.n === p.n - 1 && avant.fin !== null ? avant.fin + 1 : p.debut ?? premiere; // jamais de page entre deux parties qui se suivent
    return { n: p.n, debut: Math.max(debut, premiere), fin: Math.min(p.fin ?? (apres?.debut ? apres.debut - 1 : derniere), derniere) };
  }).filter((p) => p.debut <= p.fin);
  return partie === null || r.some((p) => p.n === partie) ? r : [];
}
// La première page liste plusieurs parties, dont celle du nom : le nom dit laquelle est celle du fichier (test iPad du 24/12/2026).
const nomDansLaListe = (nom: IndicesNom, couv: Couverture): boolean => nom.partie.n !== null && plusieurs(couv.plages) && couv.plages.some((p) => p.n === nom.partie.n);
export const partieEnDesaccord = (nom: IndicesNom, couv: Couverture): boolean => couv.partie.n !== null && nom.partie.n !== null && couv.partie.n !== nom.partie.n && !nomDansLaListe(nom, couv);
export interface ResultatIdentification { identification: Identification | null; doutes: string[] }
// La première page fait foi (section 6.3) : quand elle donne la fiche et l'édition, la fiche est rangée sans me demander, même si
// le nom dit autre chose (en biophysique et en biostatistique, « FC actu 17 » est le numéro de l'actu, pas celui de la fiche ;
// les titres des noms sont abrégés ou collés). Restent des doutes (fichier à confirmer, jamais rangé de travers) : première page
// illisible, partie différente du nom, édition différente de l'année du dossier, autre matière que le dossier, numéro ou année introuvable.
export function identifier(nom: IndicesNom, couv: Couverture | null, annee: Annee | null, matiereDossier: IdMatiere | null = null, pages: InfoPage[] = []): ResultatIdentification {
  const doutes: string[] = [];
  const editionDossier = annee && EDITIONS[annee];
  if (!couv || !couv.reconnue) doutes.push('première page non reconnue : seul le nom du fichier a servi');
  const numero = couv?.numero ?? nom.numero;
  const titre = couv?.titre ?? nom.titre;
  const edition = couv?.edition ?? editionDossier;
  // Numéro et titre du nom : de simples indices, jamais une raison de douter (décision du 21/12/2026 : noms « FC actu N »
  // anarchiques, deux chapitres différents peuvent porter le même numéro ; la première page décide).
  if (couv?.edition && editionDossier && couv.edition !== editionDossier) doutes.push(`édition ${couv.edition} rangée dans le dossier de l'année ${editionDossier}`);
  const mCouv = couv?.matiere ? devinerMatiere(couv.matiere) : undefined;
  if (mCouv && matiereDossier && mCouv !== matiereDossier) doutes.push(`la première page indique une autre matière (« ${couv!.matiere} ») que le dossier`);
  const pc = couv?.partie ?? { n: null, total: null, fin: false };
  const partie: Partie = { n: couv && nomDansLaListe(nom, couv) ? nom.partie.n : pc.n ?? nom.partie.n, total: pc.total ?? nom.partie.total, fin: pc.fin || nom.partie.fin };
  if (couv && partieEnDesaccord(nom, couv)) doutes.push(`partie différente dans le nom (${nom.partie.n}) et sur la première page (${pc.n})`);
  if (partie.n !== null && partie.total !== null && partie.n > partie.total) doutes.push(`partie ${partie.n} sur ${partie.total} : incohérent`);
  if (numero === null) doutes.push('numéro de fiche introuvable');
  if (!edition) doutes.push('édition (année) introuvable');
  if (numero === null || !edition) return { identification: null, doutes };
  return { identification: { numero, titre: titre ?? `Fiche ${numero}`, edition, partie, plages: fermerPlages(couv?.plages ?? [], pages, partie.n) }, doutes };
}

// Réponse de Gemini pour une couverture scannée : vérifiée avant d'être enregistrée (schéma, valeurs plausibles, plages
// dans les limites du fichier). null : réponse refusée (une nouvelle tentative, puis le fichier est signalé).
export function couvertureDepuisGemini(o: unknown, nbPages: number): Couverture | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const ent = (v: unknown, max: number): number | null | undefined => (v === null ? null : Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max ? (v as number) : undefined);
  const txt = (v: unknown): string | null | undefined => (v === null ? null : typeof v === 'string' ? normaliser(v) || null : undefined);
  if (typeof r.couverture !== 'boolean' || typeof r.fin !== 'boolean' || !Array.isArray(r.plages)) return null;
  const numero = ent(r.numero, 99);
  const partie = ent(r.partie, 20);
  const total = ent(r.total, 20);
  const titreBrut = txt(r.titre);
  const titre = typeof titreBrut === 'string' ? sansLegende(titreBrut) || null : titreBrut;
  const matiere = txt(r.matiere ?? null);
  let edition = txt(r.edition);
  if ([numero, partie, total, titre, matiere, edition].includes(undefined)) return null;
  if (edition) {
    const m = /(20\d\d)\s*[-–/]\s*(20\d\d)/.exec(edition);
    edition = m && Number(m[2]) === Number(m[1]) + 1 ? `${m[1]}-${m[2]}` : null;
  }
  const plages: PlageLue[] = [];
  for (const p of r.plages as unknown[]) {
    const x = (p ?? {}) as Record<string, unknown>;
    const n = ent(x.partie, 20);
    // « jusqu'à la page 10 incluse » n'a pas de début : une borne absente ne fait plus refuser toute la réponse (test iPad du 24/12/2026).
    const ouverte = (x.debut ?? null) === null || (x.fin ?? null) === null;
    const d = ent(x.debut ?? null, ouverte ? 999 : nbPages);
    const f = ent(x.fin ?? null, ouverte ? 999 : nbPages);
    if (!n || d === undefined || f === undefined || (d !== null && f !== null && d > f)) return null; // plage hors du fichier : réponse refusée
    plages.push({ n, debut: d, fin: f });
  }
  const c: Couverture = { reconnue: false, matiere: matiere ?? null, numero: numero ?? null, titre: titre ?? null, edition: edition ?? null, partie: { n: partie ?? null, total: total ?? null, fin: r.fin as boolean }, plages: utiles(plages), actualisation: false };
  if (plages.length && c.partie.n === null) c.partie.n = Math.max(...plages.map((p) => p.n)); // avant tout tri : une plage sans intérêt dit quand même la partie
  // Une seule partie, depuis le début du fichier : la page de fin annoncée ne doit laisser aucune page de côté.
  if (!plusieurs(c.plages) && c.plages.every((p) => p.debut! <= 1)) c.plages = [];
  c.reconnue = (r.couverture as boolean) && c.numero !== null;
  return c;
}
