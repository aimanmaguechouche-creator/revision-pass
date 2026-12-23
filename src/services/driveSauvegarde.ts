// Écriture sur le Drive pour la sauvegarde (section 2.3) : recherche par propriétés et par nom (corbeille comprise),
// envoi d'un coup ou par morceaux (« resumable » au-delà de 4 Mo), téléchargement, copies côté Drive, corbeille.
// Chaque appel a un délai maximal : iPadOS peut couper un envoi quand l'app passe en arrière-plan. Une réponse n'est bonne qu'une fois
// lue en entier : coupée en route, elle est traitée comme une panne de réseau (audit du 22/12/2026).
import { attenteAvantEssai, classerErreur } from '../domain/google';
import { lireProprietes, versProprietes, type FichierTrouve, type Proprietes } from '../domain/sauvegarde';
import type { Edition } from '../domain/espace';
import { ErreurGoogle, type DepsDrive } from './drive';

const API = 'https://www.googleapis.com/drive/v3';
const TELEVERSEMENT = 'https://www.googleapis.com/upload/drive/v3';
export const SEUIL_MORCEAUX = 4 * 1024 * 1024; // en dessous : un seul envoi ; au-dessus : envoi par morceaux
export const TAILLE_MORCEAU = 8 * 1024 * 1024; // multiple de 256 Kio, exigé par Drive
const DELAI_PETIT_MS = 15_000;
const DELAI_MORCEAU_MS = 60_000;
// Envoi d'un seul coup : 15 s, plus 1 s par 32 Ko. Un Wi-Fi faible (à partir de 0,3 Mbit/s) a le temps de finir ; 4 Mo : moins de 3 minutes par essai.
const delaiEnvoi = (octets: number): number => DELAI_PETIT_MS + Math.ceil(octets / 32_768) * 1000;
const ESSAIS = 3;
const CHAMPS = 'id,name,mimeType,trashed,modifiedTime,size,parents,appProperties,sha256Checksum,md5Checksum';

export interface MetaDrive extends FichierTrouve {
  taille: number;
  sha256?: string;
  md5?: string;
}
interface BrutDrive {
  id: string; name: string; mimeType?: string; trashed?: boolean; modifiedTime?: string; size?: string; parents?: string[];
  appProperties?: Record<string, string>; sha256Checksum?: string; md5Checksum?: string;
}
const convertir = (b: BrutDrive): MetaDrive => ({
  id: b.id, nom: b.name, corbeille: !!b.trashed, modifie: b.modifiedTime ?? '', props: lireProprietes(b.appProperties), parents: b.parents,
  taille: Number(b.size ?? 0), sha256: b.sha256Checksum, md5: b.md5Checksum,
});
export const echapper = (t: string): string => t.replaceAll('\\', '\\\\').replaceAll('\'', '\\\'');
export const MIME_DOSSIER = 'application/vnd.google-apps.folder';

// La version de test ne modifie, ne remplace et ne supprime QUE des fichiers portant l'étiquette « test » (et la stable jamais ceux qui la portent) :
// l'isolation ne repose pas seulement sur les noms et les recherches (section 2.3 bis, points 5 et 9).
export class ErreurEdition extends Error {
  constructor(public id: string) {
    super('Un fichier du Drive n\'appartient pas à cette version du site : il n\'a pas été touché.');
  }
}

// Faux : trop tard, l'essai ne part pas (appareil endormi en plein envoi : un autre a pu écrire depuis, voir `envoyerSerie`).
export type ATemps = () => Promise<boolean>;
interface Recu { statut: number; entetes: Headers; octets: Uint8Array }
// Corps de la réponse, morceau par morceau ; `vivant` à chaque morceau reçu : un gros PDF en Wi-Fi lent n'est coupé que s'il n'avance plus.
async function lireCorps(r: Response, vivant: () => void): Promise<Uint8Array> {
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const morceaux: Uint8Array[] = [];
  const flux = r.body.getReader();
  for (;;) {
    const { done, value } = await flux.read();
    if (done) break;
    vivant();
    morceaux.push(value);
  }
  const tout = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let o = 0;
  for (const m of morceaux) { tout.set(m, o); o += m.length; }
  return tout;
}
function enJson<T>(r: Recu): T {
  try {
    return JSON.parse(new TextDecoder().decode(r.octets)) as T;
  } catch {
    throw new ErreurGoogle('passagere', 0, 'La réponse de Google est arrivée incomplète.');
  }
}

export class ClientDrive {
  private sures = new Set<string>();
  constructor(private d: DepsDrive, private edition: Edition) {}
  private async verifier(id: string): Promise<void> {
    if (this.sures.has(id)) return;
    const ed = (await this.lireMeta(id)).props?.ed;
    if (this.edition === 'test' ? ed !== 'test' : ed === 'test') throw new ErreurEdition(id);
    this.sures.add(id);
  }

  // Un appel : réessais après une panne passagère, jamais après un refus. Le jeton va dans l'en-tête, jamais dans l'adresse.
  // `delai` : temps maximal sans rien recevoir, de l'envoi jusqu'à la fin de la lecture de la réponse.
  private async appel(url: string, init: RequestInit & { delai?: number; essais?: number; aTemps?: ATemps } = {}): Promise<Recu> {
    const { delai = DELAI_PETIT_MS, essais = ESSAIS, aTemps, ...reste } = init;
    for (let essai = 0; ; essai++) {
      if (aTemps && !(await aTemps())) throw new ErreurGoogle('passagere', 0, 'Envoi resté trop longtemps en route, ou Drive changé entre-temps : il sera refait après une nouvelle lecture du Drive.');
      const jeton = this.d.jeton();
      if (!jeton) throw new ErreurGoogle('session', 401, 'Pas de session Google utilisable.');
      const ctl = new AbortController();
      let minuteur = setTimeout(() => ctl.abort(), delai);
      const vivant = (): void => { clearTimeout(minuteur); minuteur = setTimeout(() => ctl.abort(), delai); };
      let statut = 0;
      let raison = '';
      try {
        const r = await this.d.fetch(url, { ...reste, signal: ctl.signal, headers: { ...(reste.headers as Record<string, string> | undefined), Authorization: `Bearer ${jeton}` } });
        if (r.ok || r.status === 308) return { statut: r.status, entetes: r.headers, octets: await lireCorps(r, vivant) };
        statut = r.status;
        raison = await r.text().catch(() => '');
      } catch {
        statut = 0; // réseau coupé ou délai dépassé, avant ou pendant la réponse
      } finally {
        clearTimeout(minuteur);
      }
      if (statut === 403 && /storageQuotaExceeded/i.test(raison)) throw Object.assign(new ErreurGoogle('definitive', 403, 'Ton Drive est plein : libère de la place dans Google Drive.'), { plein: true });
      const classe = classerErreur(statut, raison);
      if (classe === 'session') throw new ErreurGoogle('session', statut, 'Session Google expirée.');
      if (classe === 'definitive') throw Object.assign(new ErreurGoogle('definitive', statut, `Google a refusé la demande (code ${statut}).`), { introuvable: statut === 404 });
      if (essai + 1 >= essais) throw Object.assign(new ErreurGoogle('passagere', statut, 'Google ne répond pas pour l\'instant.'), { fichierSeul: /downloadQuotaExceeded/i.test(raison) }); // trop téléchargé : ce fichier seulement
      await this.d.dormir(attenteAvantEssai(essai));
    }
  }
  private async json<T>(url: string, init?: RequestInit & { delai?: number; essais?: number; aTemps?: ATemps }): Promise<T> {
    return enJson<T>(await this.appel(url, init));
  }

  // Création (`faire` : un seul envoi) : jamais refaite à l'aveugle. Réponse perdue : Google a peut-être déjà créé le fichier ou le dossier,
  // il est donc cherché d'abord. Si la recherche échoue aussi, rien n'est recréé.
  private async creer(nom: string, parent: string | null, props: Proprietes, faire: () => Promise<BrutDrive>, essais = ESSAIS): Promise<MetaDrive> {
    for (let essai = 0; ; essai++) {
      try {
        return convertir(await faire());
      } catch (e) {
        if (!(e instanceof ErreurGoogle) || e.classe !== 'passagere') throw e;
        await this.d.dormir(attenteAvantEssai(essai));
        const deja = await this.retrouver(nom, parent, props);
        if (deja) return deja;
        if (essai + 1 >= essais) throw e;
      }
    }
  }
  // Le fichier ou le dossier que cette création aurait fait : même nom, même endroit, mêmes étiquettes. Le dossier d'une copie doit être
  // encore vide : jamais deux copies mélangées.
  async retrouver(nom: string, parent: string | null, props: Proprietes): Promise<MetaDrive | null> {
    const voulu = versProprietes(props);
    const l = await this.chercher([...(parent ? [`'${echapper(parent)}' in parents`] : []), `name = '${echapper(nom)}'`, 'trashed = false',
      `appProperties has { key='ty' and value='${props.type}' }`, `appProperties has { key='ed' and value='${props.ed}' }`].join(' and '));
    for (const f of l) {
      const p = f.props ? versProprietes(f.props) : {};
      if (Object.entries(voulu).some(([k, v]) => p[k] !== v) || f.props?.rev !== props.rev) continue;
      if (props.type === 'copie' && (await this.chercher(`'${echapper(f.id)}' in parents and trashed = false`)).length) continue;
      return f;
    }
    return null;
  }

  async chercher(q: string): Promise<MetaDrive[]> {
    const tous: MetaDrive[] = [];
    let page: string | undefined;
    do {
      const p = new URLSearchParams({ q, fields: `nextPageToken,files(${CHAMPS})`, pageSize: '1000', spaces: 'drive', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
      if (page) p.set('pageToken', page);
      const o = await this.json<{ files?: BrutDrive[]; nextPageToken?: string }>(`${API}/files?${p}`);
      tous.push(...(o.files ?? []).map(convertir));
      page = o.nextPageToken;
    } while (page);
    return tous;
  }
  async lireMeta(id: string): Promise<MetaDrive> {
    return convertir(await this.json<BrutDrive>(`${API}/files/${encodeURIComponent(id)}?${new URLSearchParams({ fields: CHAMPS, supportsAllDrives: 'true' })}`));
  }
  async creerDossier(nom: string, parent: string | null, props: Proprietes): Promise<MetaDrive> {
    const corps = { name: nom, mimeType: MIME_DOSSIER, appProperties: versProprietes(props), ...(parent ? { parents: [parent] } : {}) };
    return this.creer(nom, parent, props, () => this.json<BrutDrive>(`${API}/files?${new URLSearchParams({ fields: CHAMPS, supportsAllDrives: 'true' })}`, { method: 'POST', essais: 1, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }));
  }
  async majProprietes(id: string, props: Proprietes, aTemps?: ATemps): Promise<MetaDrive> {
    await this.verifier(id);
    const corps = { appProperties: versProprietes(props) };
    return convertir(await this.json<BrutDrive>(`${API}/files/${encodeURIComponent(id)}?${new URLSearchParams({ fields: CHAMPS, supportsAllDrives: 'true' })}`, { method: 'PATCH', aTemps, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }));
  }
  async mettreALaCorbeille(id: string, corbeille: boolean): Promise<void> {
    await this.verifier(id);
    await this.appel(`${API}/files/${encodeURIComponent(id)}?${new URLSearchParams({ fields: 'id', supportsAllDrives: 'true' })}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: corbeille }) });
  }
  async copier(id: string, nom: string, parent: string, props: Proprietes): Promise<MetaDrive> {
    const corps = { name: nom, parents: [parent], appProperties: versProprietes(props) };
    return this.creer(nom, parent, props, () => this.json<BrutDrive>(`${API}/files/${encodeURIComponent(id)}/copy?${new URLSearchParams({ fields: CHAMPS, supportsAllDrives: 'true' })}`, { method: 'POST', essais: 1, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }));
  }
  async telecharger(id: string, delai = 30_000): Promise<Uint8Array> {
    return (await this.appel(`${API}/files/${encodeURIComponent(id)}?${new URLSearchParams({ alt: 'media', supportsAllDrives: 'true' })}`, { delai })).octets;
  }

  // Envoi : crée le fichier (id absent) ou REMPLACE le même fichier par son identifiant (jamais de doublon).
  async envoyer(o: { id?: string | null; nom: string; parent: string | null; octets: Uint8Array; props: Proprietes; mime?: string; aTemps?: ATemps }): Promise<MetaDrive> {
    const mime = o.mime ?? 'application/gzip';
    if (o.id) await this.verifier(o.id);
    const meta = { name: o.nom, appProperties: versProprietes(o.props), ...(!o.id && o.parent ? { parents: [o.parent] } : {}) };
    const champs = new URLSearchParams({ fields: CHAMPS, supportsAllDrives: 'true' });
    const methode = o.id ? 'PATCH' : 'POST';
    const chemin = o.id ? `${TELEVERSEMENT}/files/${encodeURIComponent(o.id)}` : `${TELEVERSEMENT}/files`;
    if (o.octets.length <= SEUIL_MORCEAUX) {
      const limite = `pass${crypto.randomUUID().replaceAll('-', '')}`;
      const debut = new TextEncoder().encode(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${limite}\r\nContent-Type: ${mime}\r\n\r\n`);
      const fin = new TextEncoder().encode(`\r\n--${limite}--`);
      const corps = new Uint8Array(debut.length + o.octets.length + fin.length);
      corps.set(debut); corps.set(o.octets, debut.length); corps.set(fin, debut.length + o.octets.length);
      const envoi = (essais: number): Promise<BrutDrive> => this.json<BrutDrive>(`${chemin}?${new URLSearchParams({ uploadType: 'multipart' })}&${champs}`, { method: methode, delai: delaiEnvoi(corps.length), essais, aTemps: o.aTemps, headers: { 'Content-Type': `multipart/related; boundary=${limite}` }, body: corps as BodyInit });
      return o.id ? convertir(await envoi(ESSAIS)) : this.creer(o.nom, o.parent, o.props, () => envoi(1));
    }
    const envoi = (): Promise<BrutDrive> => this.envoyerParMorceaux(chemin, methode, champs, meta, o.octets, mime, o.aTemps);
    return o.id ? convertir(await envoi()) : this.creer(o.nom, o.parent, o.props, envoi, 1); // il reprend déjà lui-même où il s'était arrêté
  }

  // Envoi par morceaux : reprend où il s'était arrêté après une coupure (Drive dit combien d'octets il a reçus).
  private async envoyerParMorceaux(chemin: string, methode: string, champs: URLSearchParams, meta: object, octets: Uint8Array, mime: string, aTemps?: ATemps): Promise<BrutDrive> {
    const debut = await this.appel(`${chemin}?${new URLSearchParams({ uploadType: 'resumable' })}&${champs}`, {
      method: methode, aTemps, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(octets.length) }, body: JSON.stringify(meta),
    });
    const session = debut.entetes.get('Location');
    if (!session) throw new ErreurGoogle('definitive', 200, 'Google n\'a pas ouvert l\'envoi par morceaux.');
    let envoye = 0;
    let pannes = 0;
    while (envoye < octets.length) {
      const fin = Math.min(envoye + TAILLE_MORCEAU, octets.length);
      try {
        const r = await this.appel(session, { method: 'PUT', delai: DELAI_MORCEAU_MS, essais: 1, aTemps, // jamais deux fois le même morceau à l'aveugle : après une coupure on demande à Drive où il en est
           headers: { 'Content-Range': `bytes ${envoye}-${fin - 1}/${octets.length}`, 'Content-Type': mime }, body: octets.slice(envoye, fin) as BodyInit });
        if (r.statut === 308) { envoye = fin; continue; }
        return enJson<BrutDrive>(r);
      } catch (e) {
        if (!(e instanceof ErreurGoogle) || e.classe !== 'passagere' || ++pannes > 3) throw e;
        // coupure : on demande à Drive où il en est, puis on reprend à cet endroit
        const etat = await this.appel(session, { method: 'PUT', delai: DELAI_PETIT_MS, headers: { 'Content-Range': `bytes */${octets.length}` } });
        if (etat.statut !== 308) return enJson<BrutDrive>(etat); // l'envoi était en fait terminé
        const plage = /bytes=0-(\d+)/.exec(etat.entetes.get('Range') ?? '');
        envoye = plage ? Number(plage[1]) + 1 : 0;
      }
    }
    throw new ErreurGoogle('definitive', 200, 'L\'envoi par morceaux s\'est terminé sans réponse de Google.');
  }
}
