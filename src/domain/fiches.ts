// Identification des fiches de cours (sections 6.3 et 6.5 bis) : le nom du fichier sert d'indice, la première page décide.
import { sansAccents } from './reglages';
import { normaliser } from './pages';
import type { Annee } from './matieres';
import { ANNEE_COURANTE, ANNEE_PRECEDENTE, devinerMatiere, type IdMatiere } from './matieres';

export type Genre = 'fiche' | 'fond' | 'annale' | 'qcm' | 'ebc' | 'seance' | 'video' | 'autre';
export interface Partie { n: number | null; total: number | null; fin: boolean }
export interface Plage { n: number; debut: number; fin: number }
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
  const sur = /(\d+)\s*(?:sur|\/)\s*(\d+)/i.exec(reste);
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
  const num = /^\s*(?:fc\s*actu|fc|fiche(?:\s+de\s+cours)?(?:\s*n\s*°)?|f)\s*[-\s]*(\d{1,2})(?!\d)/i.exec(reste);
  if (num && (genre === 'fiche' || genre === 'fond')) { numero = Number(num[1]); reste = reste.slice(num.index + num[0].length); }
  else if (genre === 'fiche') reste = reste.replace(/^\s*(fc\s*actu|fc|fiche|f)\b/i, ' ');
  const titre = genre === 'fiche' || genre === 'fond' ? nettoyerTitre(reste.replace(/^\s*actu\b/i, ' ')) : null;
  return { genre, numero, partie, titre, pages: plage };
}

export interface Couverture {
  reconnue: boolean; // la page ressemble à une couverture de fiche
  matiere: string | null; // intitulé lu sur la couverture (« Anatomie du thorax »)
  numero: number | null;
  titre: string | null;
  edition: string | null;
  partie: Partie;
  plages: Plage[]; // « Partie 1 pages 1 à 14 »
  actualisation: boolean;
}

// Lecture de la première page d'une fiche tapée, ligne par ligne.
// Les exposants (« 1ère », « 2ème ») sortent souvent sur une ligne à part (« ère », « ème ème ») : ils ne sont jamais un titre.
const EXPOSANTS = /(?<![\p{L}])(?:i?[eè]re|[eè]me|eme|ere|er|nde?)(?![\p{L}])/giu;
const sansExposants = (x: string): string => x.replace(EXPOSANTS, ' ').replace(/\s+/g, ' ').trim();
// « Partie 1 pages 1 à 14 », « Partie 2 (pages 14 à 20 + 24 à 31) » : une partie peut tenir en plusieurs morceaux.
const PLAGE = /partie\s*(\d+)\s*[:(]?\s*pages?\s*(\d+\s*(?:à|a|-)\s*\d+(?:\s*(?:\+|et|,)\s*\d+\s*(?:à|a|-)\s*\d+)*)/i;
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
const sansBruit = (x: string): string => BRUIT.reduce((t, r) => t.replace(r, ' '), sansExposants(x)).replace(/\s+/g, ' ').trim();
const PAS_UN_TITRE = /supm[ée]dical|t[ée]l\s*:|fiche\s+de\s+cours|notion\s+tomb|^[µμ]/i;
// Légende de la première page (« Tombé une fois au concours », « Tombé deux fois au concours », précédée de carrés vides) :
// jamais dans un titre. Les carrés sortent selon la police : formes géométriques, cases à cocher, zone privée, caractère de remplacement.
const LEGENDE = /(?:notions?\s+)?tomb[ée]e?s?\s+(?:une|deux|trois|quatre|\d+)\s+fois(?:\s+au\s+concours)?/giu;
const CARRES = /[\u25A0-\u25FF\u2610-\u2612\u2750\u2751\uFFFD\uE000-\uF8FF]/gu;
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
  const l = lignes.map(normaliser).filter(Boolean);
  const c: Couverture = { reconnue: false, matiere: null, numero: null, titre: null, edition: null, partie: { n: null, total: null, fin: false }, plages: [], actualisation: false };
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
  for (const brute of l) {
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
export interface ResultatIdentification { identification: Identification | null; doutes: string[] }
// La première page fait foi (section 6.3) : quand elle donne la fiche et l'édition, la fiche est rangée sans me demander, même si
// le nom dit autre chose (en biophysique et en biostatistique, « FC actu 17 » est le numéro de l'actu, pas celui de la fiche ;
// les titres des noms sont abrégés ou collés). Restent des doutes (fichier à confirmer, jamais rangé de travers) : première page
// illisible, partie différente du nom, édition différente de l'année du dossier, autre matière que le dossier, numéro ou année introuvable.
export function identifier(nom: IndicesNom, couv: Couverture | null, annee: Annee | null, matiereDossier: IdMatiere | null = null): ResultatIdentification {
  const doutes: string[] = [];
  const editionDossier = annee === 'courante' ? ANNEE_COURANTE : annee === 'precedente' ? ANNEE_PRECEDENTE : null;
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
  const partie: Partie = { n: pc.n ?? nom.partie.n, total: pc.total ?? nom.partie.total, fin: pc.fin || nom.partie.fin };
  if (pc.n !== null && nom.partie.n !== null && pc.n !== nom.partie.n) doutes.push(`partie différente dans le nom (${nom.partie.n}) et sur la première page (${pc.n})`);
  if (partie.n !== null && partie.total !== null && partie.n > partie.total) doutes.push(`partie ${partie.n} sur ${partie.total} : incohérent`);
  if (numero === null) doutes.push('numéro de fiche introuvable');
  if (!edition) doutes.push('édition (année) introuvable');
  if (numero === null || !edition) return { identification: null, doutes };
  return { identification: { numero, titre: titre ?? `Fiche ${numero}`, edition, partie, plages: couv?.plages ?? [] }, doutes };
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
  const plages: Plage[] = [];
  for (const p of r.plages as unknown[]) {
    const x = p as Record<string, unknown>;
    const n = ent(x.partie, 20);
    const d = ent(x.debut, nbPages);
    const f = ent(x.fin, nbPages);
    if (!n || !d || !f || d > f) return null; // plage hors du fichier : réponse refusée
    plages.push({ n, debut: d, fin: f });
  }
  const c: Couverture = { reconnue: false, matiere: matiere ?? null, numero: numero ?? null, titre: titre ?? null, edition: edition ?? null, partie: { n: partie ?? null, total: total ?? null, fin: r.fin as boolean }, plages, actualisation: false };
  if (c.plages.length && c.partie.n === null) c.partie.n = Math.max(...c.plages.map((p) => p.n));
  c.reconnue = (r.couverture as boolean) && c.numero !== null;
  return c;
}
