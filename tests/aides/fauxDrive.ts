// Faux Google Drive pour les tests : la partie de l'API Drive v3 utilisée par la sauvegarde, en mémoire.
// Sert dans les tests Vitest (via fetch) et dans les tests Playwright (via une route). Aucune vraie connexion.
import { createHash } from 'node:crypto';
import { FauxAgenda } from './fauxAgenda';

export interface FichierFaux {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  appProperties: Record<string, string>;
  trashed: boolean;
  modifiedTime: string;
  contenu: Uint8Array | null;
  proprietaire: 'site' | 'ancien'; // « ancien » : créé par un ancien projet Google (propriétés invisibles, modification refusée)
}
export interface Requete { methode: string; url: URL; corps: Uint8Array; entetes: Record<string, string> }
export type Intercepteur = (r: Requete) => 'reseau' | Response | void;

export class FauxDrive {
  agenda = new FauxAgenda(); // le même compte Google a aussi un agenda
  fichiers = new Map<string, FichierFaux>();
  compte = { emailAddress: 'moi@gmail.com', permissionId: 'P1' };
  journal: { methode: string; chemin: string; statut: number }[] = [];
  avant: Intercepteur[] = []; // avant d'appliquer la requête (la requête n'est pas arrivée)
  apres: Intercepteur[] = []; // après l'avoir appliquée (la réponse est perdue)
  sansEmpreinte = false; // Drive ne renvoie pas sha256Checksum
  empreinteFausse = false; // Drive garde un fichier différent de celui envoyé
  jetonValide = true;
  private n = 0;
  private sessions = new Map<string, { meta: Record<string, unknown>; id: string | null; morceaux: Uint8Array[]; total: number; fini?: string }>();
  horloge = () => new Date().toISOString();

  // ---- aides pour les tests ----------------------------------------------------------------------------------
  ajouter(f: Partial<FichierFaux> & { name: string }): FichierFaux {
    const id = f.id ?? `F${++this.n}`;
    const x: FichierFaux = { id, name: f.name, mimeType: f.mimeType ?? 'application/gzip', parents: f.parents ?? [], appProperties: f.appProperties ?? {}, trashed: f.trashed ?? false, modifiedTime: f.modifiedTime ?? this.horloge(), contenu: f.contenu ?? null, proprietaire: f.proprietaire ?? 'site' };
    this.fichiers.set(id, x);
    return x;
  }
  parNom(nom: string): FichierFaux[] {
    return [...this.fichiers.values()].filter((f) => f.name === nom);
  }
  courants(): FichierFaux[] {
    return [...this.fichiers.values()].filter((f) => f.appProperties.ty === 'courant');
  }
  envoisDe(chemin: RegExp): number {
    return this.journal.filter((j) => chemin.test(j.chemin) && j.methode !== 'GET').length;
  }

  private estTrashed(f: FichierFaux): boolean {
    if (f.trashed) return true;
    return f.parents.some((p) => { const x = this.fichiers.get(p); return !!x && this.estTrashed(x); });
  }
  private vue(f: FichierFaux): Record<string, unknown> {
    const o: Record<string, unknown> = { id: f.id, name: f.name, mimeType: f.mimeType, trashed: this.estTrashed(f), modifiedTime: f.modifiedTime, parents: f.parents };
    if (f.proprietaire === 'site') o.appProperties = f.appProperties;
    if (f.contenu) {
      o.size = String(f.contenu.length);
      const donnees = this.empreinteFausse ? new Uint8Array([...f.contenu, 0]) : f.contenu;
      if (this.sansEmpreinte) o.md5Checksum = createHash('md5').update(donnees).digest('hex');
      else o.sha256Checksum = createHash('sha256').update(donnees).digest('hex');
    }
    return o;
  }
  private json(corps: unknown, statut = 200, entetes: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json', ...entetes } });
  }
  private erreur(statut: number, raison = 'erreur'): Response {
    return new Response(JSON.stringify({ error: { code: statut, message: raison, errors: [{ reason: raison }] } }), { status: statut });
  }
  private verifierProprietes(p: Record<string, string> | undefined): boolean {
    return Object.entries(p ?? {}).every(([k, v]) => new TextEncoder().encode(k + v).length <= 124);
  }

  fetch = async (entree: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    if (String(entree).includes('/calendar/v3/')) {
      const r = this.agenda.repondre(String(entree), init.method ?? 'GET', init.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : init.body as string | undefined);
      if (!r) throw new TypeError('réseau coupé');
      return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: { 'content-type': 'application/json' } });
    }
    const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url);
    const entetes = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const corps = init.body ? (typeof init.body === 'string' ? new TextEncoder().encode(init.body) : new Uint8Array(init.body as ArrayBuffer | Uint8Array)) : new Uint8Array();
    const req: Requete = { methode: (init.method ?? 'GET').toUpperCase(), url, corps, entetes };
    if (init.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    for (const a of this.avant) { const r = a(req); if (r === 'reseau') throw new TypeError('réseau coupé'); if (r) return this.noter(req, r); }
    const rep = await this.traiter(req);
    for (const a of this.apres) { const r = a(req); if (r === 'reseau') throw new TypeError('réseau coupé'); if (r) return this.noter(req, r); }
    return this.noter(req, rep);
  };
  private noter(r: Requete, rep: Response): Response {
    this.journal.push({ methode: r.methode, chemin: r.url.pathname + (r.url.searchParams.get('uploadType') ? `?${r.url.searchParams.get('uploadType')}` : ''), statut: rep.status });
    return rep;
  }

  private async traiter(r: Requete): Promise<Response> {
    if (!this.jetonValide || !(r.entetes.authorization ?? '').startsWith('Bearer ')) return this.erreur(401, 'authError');
    const p = r.url.pathname;
    if (p === '/drive/v3/about') return this.json({ user: this.compte });
    if (p.startsWith('/upload/session/')) return this.session(r);
    if (p.startsWith('/upload/drive/v3/files')) return this.televerser(r);
    const m = /^\/drive\/v3\/files(?:\/([^/]+))?(\/copy)?$/.exec(p);
    if (!m) return this.erreur(404, 'notFound');
    const id = m[1] ? decodeURIComponent(m[1]) : null;
    if (!id) {
      if (r.methode === 'GET') return this.lister(r.url.searchParams.get('q') ?? '');
      if (r.methode === 'POST') {
        const meta = JSON.parse(new TextDecoder().decode(r.corps)) as Record<string, unknown>;
        if (!this.verifierProprietes(meta.appProperties as Record<string, string>)) return this.erreur(400, 'propriété trop longue');
        const f = this.ajouter({ name: String(meta.name), mimeType: String(meta.mimeType ?? 'application/octet-stream'), parents: (meta.parents as string[]) ?? [], appProperties: (meta.appProperties as Record<string, string>) ?? {} });
        return this.json(this.vue(f));
      }
    }
    const f = id ? this.fichiers.get(id) : undefined;
    if (!f) return this.erreur(404, 'notFound');
    if (m[2]) {
      const meta = JSON.parse(new TextDecoder().decode(r.corps)) as Record<string, unknown>;
      if (!this.verifierProprietes(meta.appProperties as Record<string, string>)) return this.erreur(400, 'propriété trop longue');
      const c = this.ajouter({ name: String(meta.name ?? f.name), mimeType: f.mimeType, parents: (meta.parents as string[]) ?? f.parents, appProperties: (meta.appProperties as Record<string, string>) ?? {}, contenu: f.contenu ? new Uint8Array(f.contenu) : null });
      return this.json(this.vue(c));
    }
    if (r.methode === 'GET') {
      if (r.url.searchParams.get('alt') === 'media') return f.contenu ? new Response(f.contenu as BodyInit, { status: 200 }) : this.erreur(404, 'notFound');
      return this.json(this.vue(f));
    }
    if (r.methode === 'PATCH') {
      if (f.proprietaire === 'ancien') return this.erreur(403, 'insufficientFilePermissions');
      const meta = JSON.parse(new TextDecoder().decode(r.corps)) as Record<string, unknown>;
      if (!this.verifierProprietes(meta.appProperties as Record<string, string>)) return this.erreur(400, 'propriété trop longue');
      if (typeof meta.trashed === 'boolean') f.trashed = meta.trashed;
      if (meta.appProperties) f.appProperties = { ...f.appProperties, ...(meta.appProperties as Record<string, string>) };
      if (typeof meta.name === 'string') f.name = meta.name;
      f.modifiedTime = this.horloge();
      return this.json(this.vue(f));
    }
    return this.erreur(405, 'method');
  }

  private lister(q: string): Response {
    const clauses = {
      parent: [...q.matchAll(/'((?:[^'\\]|\\.)+)' in parents/g)].map((x) => x[1]!),
      nom: [...q.matchAll(/name = '((?:[^'\\]|\\.)*)'/g)].map((x) => x[1]!.replaceAll("\\'", "'").replaceAll('\\\\', '\\')),
      props: [...q.matchAll(/appProperties has \{ key='([^']*)' and value='((?:[^'\\]|\\.)*)' \}/g)].map((x) => [x[1]!, x[2]!] as const),
      mime: [...q.matchAll(/mimeType = '([^']*)'/g)].map((x) => x[1]!),
      trashed: /trashed = false/.test(q) ? false : null,
    };
    const l = [...this.fichiers.values()].filter((f) =>
      clauses.parent.every((p) => f.parents.includes(p)) && clauses.nom.every((n) => f.name === n) && clauses.mime.every((x) => f.mimeType === x) &&
      clauses.props.every(([k, v]) => f.proprietaire === 'site' && f.appProperties[k] === v) && (clauses.trashed === null || this.estTrashed(f) === clauses.trashed));
    return this.json({ files: l.map((f) => this.vue(f)) });
  }

  private televerser(r: Requete): Response {
    const type = r.url.searchParams.get('uploadType');
    const m = /^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/.exec(r.url.pathname);
    const id = m?.[1] ? decodeURIComponent(m[1]) : null;
    if (id && !this.fichiers.has(id)) return this.erreur(404, 'notFound');
    if (id && this.fichiers.get(id)!.proprietaire === 'ancien') return this.erreur(403, 'insufficientFilePermissions');
    if (type === 'resumable') {
      const meta = JSON.parse(new TextDecoder().decode(r.corps)) as Record<string, unknown>;
      if (!this.verifierProprietes(meta.appProperties as Record<string, string>)) return this.erreur(400, 'propriété trop longue');
      const cle = `S${++this.n}`;
      this.sessions.set(cle, { meta, id, morceaux: [], total: Number(r.entetes['x-upload-content-length']) });
      return new Response('{}', { status: 200, headers: { Location: `https://www.googleapis.com/upload/session/${cle}` } });
    }
    // multipart : métadonnées JSON puis contenu binaire
    const limite = /boundary=(.+)$/.exec(r.entetes['content-type'] ?? '')?.[1];
    if (!limite) return this.erreur(400, 'boundary');
    const buf = Buffer.from(r.corps);
    const sep = Buffer.from(`--${limite}`);
    const a = buf.indexOf(sep);
    const debutMeta = buf.indexOf('\r\n\r\n', a) + 4;
    const finMeta = buf.indexOf(Buffer.from(`\r\n--${limite}`), debutMeta);
    const meta = JSON.parse(buf.subarray(debutMeta, finMeta).toString('utf8')) as Record<string, unknown>;
    const debutC = buf.indexOf('\r\n\r\n', finMeta) + 4;
    const finC = buf.lastIndexOf(Buffer.from(`\r\n--${limite}--`));
    return this.finir(meta, id, new Uint8Array(buf.subarray(debutC, finC)));
  }
  private finir(meta: Record<string, unknown>, id: string | null, contenu: Uint8Array): Response {
    if (!this.verifierProprietes(meta.appProperties as Record<string, string>)) return this.erreur(400, 'propriété trop longue');
    let f = id ? this.fichiers.get(id) : undefined;
    if (f) {
      f.contenu = contenu;
      if (meta.appProperties) f.appProperties = { ...f.appProperties, ...(meta.appProperties as Record<string, string>) };
      if (typeof meta.name === 'string') f.name = meta.name;
      f.modifiedTime = this.horloge();
    } else {
      f = this.ajouter({ name: String(meta.name), parents: (meta.parents as string[]) ?? [], appProperties: (meta.appProperties as Record<string, string>) ?? {}, contenu });
    }
    return this.json(this.vue(f));
  }
  private session(r: Requete): Response {
    const s = this.sessions.get(r.url.pathname.split('/').pop()!);
    if (!s) return this.erreur(404, 'notFound');
    const cr = /bytes (\d+)-(\d+)\/(\d+)|bytes \*\/(\d+)/.exec(r.entetes['content-range'] ?? '');
    const recu = s.morceaux.reduce((n, m) => n + m.length, 0);
    if (s.fini) return this.json(this.vue(this.fichiers.get(s.fini)!)); // envoi déjà terminé : Drive renvoie le fichier, il n'en crée pas un second
    if (cr?.[4]) {
      if (recu >= s.total) return this.finirSession(s);
      return new Response(null, { status: 308, headers: recu ? { Range: `bytes=0-${recu - 1}` } : {} });
    }
    if (!cr || Number(cr[1]) !== recu) return this.erreur(400, 'mauvais décalage');
    s.morceaux.push(r.corps);
    const total = recu + r.corps.length;
    if (total < s.total) return new Response(null, { status: 308, headers: { Range: `bytes=0-${total - 1}` } });
    return this.finirSession(s);
  }
  private finirSession(s: { meta: Record<string, unknown>; id: string | null; morceaux: Uint8Array[]; fini?: string }): Response {
    const tout = new Uint8Array(s.morceaux.reduce((n, m) => n + m.length, 0));
    let o = 0;
    for (const m of s.morceaux) { tout.set(m, o); o += m.length; }
    const avant = new Set(this.fichiers.keys());
    const rep = this.finir(s.meta, s.id, tout);
    s.fini = s.id ?? [...this.fichiers.keys()].find((k) => !avant.has(k));
    return rep;
  }
}
