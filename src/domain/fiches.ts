// Identification des fiches de cours (sections 6.3 et 6.5 bis) : le nom du fichier sert d'indice, la première page décide.
import { sansAccents } from './reglages';
import { normaliser } from './pages';
import type { Annee } from './matieres';
import { ANNEE_COURANTE, ANNEE_PRECEDENTE } from './matieres';

export type Genre = 'fiche' | 'fond' | 'annale' | 'qcm' | 'ebc' | 'seance' | 'autre';
export interface Partie { n: number | null; total: number | null; fin: boolean }
export interface Plage { n: number; debut: number; fin: number }
export interface IndicesNom { genre: Genre; numero: number | null; partie: Partie; titre: string | null; pages: { debut: number; fin: number } | null }

const sansExt = (nom: string): string => nom.replace(/\.pdf$/i, '');
const nettoyerTitre = (t: string): string | null => {
  const x = t.replace(/[_]+/g, ' ').replace(/\s*[-–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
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
  // « partie N » : un vrai numéro de partie seulement en fin de nom ; sinon (« Communication partie 2 Pages 1 a 6 ») il fait partie du titre
  const pn = /[\s-]partie\s*(\d+)\s*$/i.exec(reste.trim());
  if (pn && partie.n === null && !plage) { partie.n = Number(pn[1]); reste = reste.trim().slice(0, -pn[0].length); }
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
export function lireCouverture(lignes: string[]): Couverture {
  const l = lignes.map(normaliser).filter(Boolean);
  const c: Couverture = { reconnue: false, matiere: null, numero: null, titre: null, edition: null, partie: { n: null, total: null, fin: false }, plages: [], actualisation: false };
  const tout = l.join('\n');
  const ed = /(20\d\d)\s*[-–/]\s*(20\d\d)/.exec(tout);
  if (ed && Number(ed[2]) === Number(ed[1]) + 1) c.edition = `${ed[1]}-${ed[2]}`;
  const iFiche = l.findIndex((x) => /fiche\s+de\s+cours\s*n\s*[°o]?\s*\d+/i.test(x));
  if (iFiche >= 0) {
    c.numero = Number(/n\s*[°o]?\s*(\d+)/i.exec(l[iFiche]!.replace(/^.*fiche\s+de\s+cours/i, ''))![1]);
    const apres = /fiche\s+de\s+cours\s*n\s*[°o]?\s*\d+\s*[:–-]?\s*(.*)$/i.exec(l[iFiche]!)?.[1]?.trim();
    const suivante = l.slice(iFiche + 1).find((x) => !/^(actualisation|partie\b|\d+\s*(\/|sur)\s*\d+|fin$|µ|μ)/i.test(x));
    c.titre = apres || suivante || null;
    const avant = l.slice(0, iFiche).reverse().find((x) => !/supm[ée]dical|t[ée]l\s*:|^(20\d\d)/i.test(x));
    c.matiere = avant ?? null;
  }
  for (const x of l) {
    const pl = /partie\s*(\d+)\s*:?\s*pages?\s*(\d+)\s*(?:à|a|-)\s*(\d+)/i.exec(x);
    if (pl) c.plages.push({ n: Number(pl[1]), debut: Number(pl[2]), fin: Number(pl[3]) });
    if (/^actualisation\b/i.test(x)) c.actualisation = true;
    if (/^fin$/i.test(x)) c.partie.fin = true;
    const sur = /^(?:partie\s*)?(\d+)\s*(?:\/|sur)\s*(\d+)$/i.exec(x);
    if (sur) { c.partie.n = Number(sur[1]); c.partie.total = Number(sur[2]); }
  }
  if (c.plages.length && c.partie.n === null) c.partie.n = Math.max(...c.plages.map((p) => p.n));
  c.reconnue = c.numero !== null || (!!c.edition && !!c.titre && c.plages.length > 0);
  return c;
}

export interface Identification {
  numero: number;
  titre: string;
  edition: string;
  partie: Partie;
  plages: Plage[];
}
export interface ResultatIdentification { identification: Identification | null; doutes: string[] }
const memeTitre = (a: string, b: string): boolean => {
  const mots = (t: string) => new Set(sansAccents(t).split(/[^a-z0-9]+/).filter((m) => m.length > 2));
  const ma = mots(a);
  const mb = mots(b);
  return [...ma].some((m) => mb.has(m)) || !ma.size || !mb.size;
};

// Le nom sert d'indice, la première page décide. Tout désaccord est un doute : le fichier m'est montré, jamais rangé de travers.
export function identifier(nom: IndicesNom, couv: Couverture | null, annee: Annee | null): ResultatIdentification {
  const doutes: string[] = [];
  const editionDossier = annee === 'courante' ? ANNEE_COURANTE : annee === 'precedente' ? ANNEE_PRECEDENTE : null;
  if (!couv || !couv.reconnue) doutes.push('première page non reconnue : seul le nom du fichier a servi');
  const numero = couv?.numero ?? nom.numero;
  if (couv?.numero != null && nom.numero !== null && couv.numero !== nom.numero) doutes.push(`numéro de fiche différent dans le nom (${nom.numero}) et sur la première page (${couv.numero})`);
  const titre = couv?.titre ?? nom.titre;
  if (couv?.titre && nom.titre && !memeTitre(couv.titre, nom.titre)) doutes.push(`titre différent dans le nom (« ${nom.titre} ») et sur la première page (« ${couv.titre} »)`);
  const edition = couv?.edition ?? editionDossier;
  if (couv?.edition && editionDossier && couv.edition !== editionDossier) doutes.push(`édition ${couv.edition} rangée dans le dossier de l'année ${editionDossier}`);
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
  const titre = txt(r.titre);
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
