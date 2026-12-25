// Lecture du Drive suivi (sections 2.4 « Google » et 6.1) : toutes les pages de résultats, sous-dossiers compris,
// dossiers déjà visités retenus. Un échec de lecture ne veut JAMAIS dire « vide » : on lève une erreur, jamais une liste partielle.
// Seule exception, dite clairement : un dossier que Google refuse d'ouvrir est laissé de côté et nommé (`illisibles`).
import { attenteAvantEssai, classerErreur, estDossierS1, MIME_DOSSIER, MIME_RACCOURCI, refusDe, type ClasseErreur, type CompteGoogle, type FichierDrive, type Refus } from '../domain/google';
import type { DossierIllisible } from '../domain/verification';

export class ErreurGoogle extends Error {
  constructor(public classe: ClasseErreur, public statut: number, message: string, public refus: Refus | null = null) {
    super(message);
  }
}

export interface DepsDrive {
  jeton: () => string | null; // null : pas de jeton utilisable (jamais d'appel dans ce cas)
  fetch: typeof fetch;
  dormir: (ms: number) => Promise<void>;
}
export const dormirVraiment = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const ESSAIS = 4;
const BASE = 'https://www.googleapis.com/drive/v3';

export async function lireJson<T>(url: string, d: DepsDrive): Promise<T> {
  for (let essai = 0; ; essai++) {
    const jeton = d.jeton();
    if (!jeton) throw new ErreurGoogle('session', 401, 'Pas de session Google utilisable.');
    let statut = 0;
    let raison = '';
    try {
      // La clé et les jetons vont dans l'en-tête, jamais dans l'adresse.
      const r = await d.fetch(url, { headers: { Authorization: `Bearer ${jeton}` } });
      if (r.ok) return (await r.json()) as T;
      statut = r.status;
      raison = await r.text().catch(() => '');
    } catch {
      statut = 0; // réseau coupé
    }
    const classe = classerErreur(statut, raison);
    if (classe === 'session') throw new ErreurGoogle('session', statut, 'Session Google expirée.');
    if (classe === 'definitive') throw new ErreurGoogle('definitive', statut, `Google a refusé la demande (code ${statut}).`, refusDe(statut, raison));
    if (essai + 1 >= ESSAIS) throw new ErreurGoogle('passagere', statut, 'Google ne répond pas pour l\'instant.');
    await d.dormir(attenteAvantEssai(essai));
  }
}

export async function lireCompte(d: DepsDrive): Promise<CompteGoogle> {
  const o = await lireJson<{ user?: { emailAddress?: string; permissionId?: string } }>(`${BASE}/about?fields=${encodeURIComponent('user(emailAddress,permissionId)')}`, d);
  const u = o.user;
  if (!u?.permissionId || !u.emailAddress) throw new ErreurGoogle('definitive', 200, 'Google n\'a pas donné l\'identité du compte.');
  return { email: u.emailAddress, permissionId: u.permissionId };
}

interface BrutFichier {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  md5Checksum?: string;
  trashed?: boolean;
  capabilities?: { canCopy?: boolean };
  shortcutDetails?: { targetId?: string; targetMimeType?: string };
}
const CHAMPS_FICHIER = 'id,name,mimeType,modifiedTime,size,md5Checksum,trashed,capabilities(canCopy),shortcutDetails(targetId,targetMimeType)';

async function enfants(idDossier: string, d: DepsDrive): Promise<BrutFichier[]> {
  const tous: BrutFichier[] = [];
  let page: string | undefined;
  do {
    const p = new URLSearchParams({
      q: `'${idDossier}' in parents and trashed = false`,
      fields: `nextPageToken,files(${CHAMPS_FICHIER})`,
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (page) p.set('pageToken', page);
    const o = await lireJson<{ files?: BrutFichier[]; nextPageToken?: string }>(`${BASE}/files?${p}`, d);
    tous.push(...(o.files ?? []));
    page = o.nextPageToken;
  } while (page);
  return tous;
}

// Refus de Google pour cet élément (supprimé ou plus partagé), et non une panne de réseau, de session ou de limite.
const estRefuse = (e: unknown): boolean => e instanceof ErreurGoogle && e.classe === 'definitive' && (e.statut === 404 || e.statut === 403);
const A_LA_CORBEILLE = (): ErreurGoogle => new ErreurGoogle('definitive', 404, 'Ce dossier est à la corbeille.');

async function lireFichier(id: string, d: DepsDrive): Promise<BrutFichier> {
  return lireJson<BrutFichier>(`${BASE}/files/${encodeURIComponent(id)}?${new URLSearchParams({ fields: CHAMPS_FICHIER, supportsAllDrives: 'true' })}`, d);
}

// Nom complet d'un dossier suivi : ses dossiers parents puis lui (« PREPA 2025-2026 / Cappec 25-26 / S2 »). Les dossiers suivis
// s'appellent souvent tous « S2 » : seuls leurs parents disent la source (SupMédical ou CAPEC) et l'année (section 6.1).
// Un parent illisible (pas partagé avec moi) arrête la remontée, sans erreur.
export async function cheminDuDossier(id: string, d: DepsDrive): Promise<string> {
  const p = new URLSearchParams({ fields: 'name,mimeType,trashed,parents', supportsAllDrives: 'true' });
  const lire = (x: string) => lireJson<{ name?: string; mimeType?: string; trashed?: boolean; parents?: string[] }>(`${BASE}/files/${encodeURIComponent(x)}?${p}`, d);
  const o = await lire(id);
  if (o.mimeType !== MIME_DOSSIER) throw new ErreurGoogle('definitive', 200, 'Ce lien n\'est pas celui d\'un dossier.');
  if (o.trashed) throw A_LA_CORBEILLE(); // il paraîtrait vide
  const noms = [o.name ?? id];
  let parent = o.parents?.[0];
  for (let i = 0; parent && i < 8; i++) {
    let x;
    try {
      x = await lire(parent);
    } catch (e) {
      if (e instanceof ErreurGoogle && e.classe === 'definitive') break;
      throw e;
    }
    if (!x.name) break;
    noms.unshift(x.name);
    parent = x.parents?.[0];
  }
  return noms.join(' / ');
}

export async function nomDuDossier(id: string, d: DepsDrive): Promise<string> {
  const p = new URLSearchParams({ fields: 'name,mimeType,trashed', supportsAllDrives: 'true' });
  const o = await lireJson<{ name?: string; mimeType?: string; trashed?: boolean }>(`${BASE}/files/${encodeURIComponent(id)}?${p}`, d);
  if (o.mimeType !== MIME_DOSSIER) throw new ErreurGoogle('definitive', 200, 'Ce lien n\'est pas celui d\'un dossier.');
  return o.name ?? id;
}

export interface ResultatLecture {
  fichiers: FichierDrive[];
  noms: Record<string, string>; // identifiant du dossier suivi → son nom
  dossiersLus: number;
  illisibles: DossierIllisible[]; // dossiers laissés de côté : leurs fichiers ne sont ni lus ni comptés comme disparus
}

export async function listerFichiers(racines: { id: string; nom?: string | null }[], d: DepsDrive, surProgres?: (dossiersLus: number) => void): Promise<ResultatLecture> {
  const fichiers: FichierDrive[] = [];
  const noms: Record<string, string> = {};
  const illisibles: DossierIllisible[] = [];
  const vus = new Set<string>(); // un raccourci vers un dossier parent ne fait jamais tourner la lecture en boucle
  const dejaListes = new Set<string>();
  let lus = 0;
  for (const racine of racines) {
    try {
      noms[racine.id] = await cheminDuDossier(racine.id, d);
    } catch (e) {
      if (!estRefuse(e)) throw e;
      illisibles.push({ racine: racine.id, chemin: '', nom: racine.nom ?? 'dossier ajouté par un lien, nom jamais lu' });
      continue;
    }
    const file: { id: string; chemin: string; raccourci?: boolean }[] = [{ id: racine.id, chemin: '' }];
    vus.add(racine.id);
    while (file.length) {
      const { id, chemin, raccourci } = file.shift()!;
      let contenu: BrutFichier[];
      try {
        contenu = await enfants(id, d);
        if (raccourci && !contenu.length && (await lireFichier(id, d)).trashed) throw A_LA_CORBEILLE(); // vide seulement en apparence
      } catch (e) {
        if (!estRefuse(e)) throw e;
        illisibles.push({ racine: racine.id, chemin, nom: [noms[racine.id], chemin].filter(Boolean).join(' / ') });
        continue;
      }
      for (const f of contenu) {
        let cibleId = f.id;
        let mime = f.mimeType;
        if (mime === MIME_RACCOURCI && f.shortcutDetails?.targetId) {
          cibleId = f.shortcutDetails.targetId;
          mime = f.shortcutDetails.targetMimeType ?? mime;
        }
        if (mime === MIME_DOSSIER) {
          if (estDossierS1(f.name) || vus.has(cibleId)) continue;
          vus.add(cibleId);
          file.push({ id: cibleId, chemin: chemin ? `${chemin} / ${f.name}` : f.name, raccourci: cibleId !== f.id });
        } else if (mime !== MIME_RACCOURCI && !dejaListes.has(cibleId)) {
          dejaListes.add(cibleId); // un même fichier atteint par deux dossiers n'apparaît qu'une fois
          // pour un raccourci : le fichier visé (identifiant, empreinte, date), seul lisible plus tard
          let c: BrutFichier = f;
          if (cibleId !== f.id) {
            try {
              c = await lireFichier(cibleId, d);
            } catch (e) {
              // fichier visé supprimé ou plus partagé : ce raccourci seul est ignoré (il disparaît de la liste), le reste est lu
              if (estRefuse(e)) { dejaListes.delete(cibleId); continue; }
              throw e;
            }
          }
          fichiers.push({ id: cibleId, nom: f.name, chemin: chemin, mime, modifie: c.modifiedTime ?? '', taille: c.size ? Number(c.size) : null, racine: racine.id,
            md5: c.md5Checksum ?? null, canCopy: c.capabilities?.canCopy ?? null });
        }
      }
      surProgres?.(++lus);
    }
  }
  return { fichiers, noms, dossiersLus: lus, illisibles };
}
