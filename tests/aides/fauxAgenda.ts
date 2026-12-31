// Faux Google Agenda pour les tests (Vitest et navigateur). Écritures suivant la documentation de Google : identifiant refusé s'il existe déjà, même effacé (409),
// événement complet remplacé (PUT), effacé deux fois (410), agenda disparu (404). Titres et horaires inventés.
import { ETIQUETTE, type AgendaBrut } from '../../src/domain/agenda';
import type { EvenementSite } from '../../src/domain/envoiAgenda';
export interface Reponse { status: number; body: string }
type Agenda = AgendaBrut & { accessRole?: string; timeZone?: string };
const VALIDE = /^[a-v0-9]{5,1024}$/;
export class FauxAgenda {
  agendas: Agenda[] = [{ id: 'moi@exemple.fr', summary: 'moi@exemple.fr', primary: true, accessRole: 'owner' }];
  contenu: Record<string, EvenementSite[]> = { primary: [] };
  panne: number | null = null; // code répondu à tout ; 0 : réseau coupé
  corpsPanne = '';
  lectures = 0; // de mes agendas ; ceux créés par le site sont dans `controles`
  controles = 0;
  ecritures: string[] = [];
  parPage = 2500;
  remise: 'oui' | 'refus' | 'sans-effet' = 'oui'; // PUT sur un événement effacé : remis en service, refusé, ou accepté sans effet
  avant: ((methode: string, chemin: string, n: number) => Reponse | 'reseau' | undefined) | null = null; // la demande n'arrive pas
  apres: ((methode: string, chemin: string, n: number) => 'reseau' | undefined) | null = null; // la réponse se perd
  private n = 0;
  private crees = new Set<string>();
  private suite = 0;

  // ---- aides ----
  get site(): Agenda[] { return this.agendas.filter((a) => this.crees.has(a.id!)); }
  visibles(id = this.site[0]?.id): EvenementSite[] { return (this.contenu[id ?? ''] ?? []).filter((e) => e.status !== 'cancelled'); }
  supprimerAgenda(id: string): void { this.agendas = this.agendas.filter((a) => a.id !== id); delete this.contenu[id]; }

  repondre(adresse: string, methode: string, corps?: string | null): Reponse | null { // null : réseau coupé
    const u = new URL(adresse), n = ++this.n, chemin = u.pathname.replace('/calendar/v3/', '');
    const a = this.avant?.(methode, chemin, n);
    if (a === 'reseau') return null;
    if (a) return a;
    if (this.panne !== null) return this.panne ? { status: this.panne, body: this.corpsPanne } : null;
    const r = this.traiter(u, methode, chemin, corps ? JSON.parse(corps) as Record<string, unknown> : {});
    return this.apres?.(methode, chemin, n) === 'reseau' ? null : { status: r[0], body: r[1] === undefined ? '' : JSON.stringify(r[1]) };
  }
  private traiter(u: URL, methode: string, chemin: string, x: Record<string, unknown>): [number, unknown?] {
    if (methode !== 'GET') this.ecritures.push(`${methode} ${u.pathname}`);
    const page = <T>(kind: string, l: T[]): [number, unknown] => { const de = Number(u.searchParams.get('pageToken') ?? 0); return [200, { kind, items: l.slice(de, de + this.parPage), ...(de + this.parPage < l.length ? { nextPageToken: String(de + this.parPage) } : {}) }]; };
    if (chemin === 'users/me/calendarList') return page('calendar#calendarList', this.agendas);
    if (chemin === 'calendars' && methode === 'POST') {
      const id = `site${++this.suite}@group.calendar.google.com`;
      this.crees.add(id);
      this.agendas = [...this.agendas, { ...x, id, accessRole: 'owner' }];
      this.contenu[id] = [];
      return [200, { kind: 'calendar#calendar', id }];
    }
    const m = /^calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(chemin);
    if (!m) return [404];
    const agenda = decodeURIComponent(m[1]!), l = this.contenu[agenda];
    if (methode === 'GET') {
      if (this.crees.has(agenda)) this.controles++; else this.lectures++;
      if (!l) return this.agendas.some((y) => y.id === agenda) ? page('calendar#events', []) : [404];
      if (m[2]) { const e = l.find((x) => x.id === decodeURIComponent(m[2]!)); return e ? [200, { ...e, start: avecDecalage(e.start), end: avecDecalage(e.end) }] : [404]; }
      const p = u.searchParams.get('privateExtendedProperty')?.split('=');
      return page('calendar#events', l.filter((e) => e.status !== 'cancelled' && (!p || e.extendedProperties?.private?.[p[0]!] === p[1])).map((e) => ({ ...e, start: avecDecalage(e.start), end: avecDecalage(e.end) })));
    }
    if (!l) return [404];
    const k = l.findIndex((e) => e.id === (m[2] ? decodeURIComponent(m[2]) : x.id));
    if (methode === 'POST') {
      if (typeof x.id !== 'string' || !VALIDE.test(x.id)) return [400];
      if (k >= 0) return [409, { error: { code: 409, errors: [{ reason: 'duplicate' }] } }];
      l.push(x as EvenementSite);
      return [200, x];
    }
    if (k < 0) return [404];
    const la = l[k]!;
    if (methode === 'DELETE') { if (la.status === 'cancelled') return [410]; l[k] = { ...la, status: 'cancelled' }; return [204]; }
    if (la.status === 'cancelled' && this.remise !== 'oui') return this.remise === 'refus' ? [403, { error: { code: 403, errors: [{ reason: 'forbidden' }] } }] : [200, la];
    l[k] = { ...x, id: la.id! } as EvenementSite; // PUT : rien ne reste d'avant
    return [200, l[k]];
  }
}
// Google rend l'heure avec son décalage, même si elle a été donnée sans.
const avecDecalage = (x: EvenementSite['start']): EvenementSite['start'] => (x?.dateTime && !/(Z|[+-]\d\d:\d\d)$/.test(x.dateTime) ? { ...x, dateTime: `${x.dateTime}${x.dateTime >= '2027-03-28T02' ? '+02:00' : '+01:00'}` } : x);
// Le même événement, tel que je le lis dans Google : « 2027-01-12 14:00-15:00 J1 · Titre ».
export const texte = (e: EvenementSite): string => `${e.start?.date ? `${e.start.date} journée` : `${e.start!.dateTime!.slice(0, 10)} ${e.start!.dateTime!.slice(11, 16)}-${e.end!.dateTime!.slice(11, 16)}`} ${e.summary}`;
export const objetDe = (e: EvenementSite): string => e.extendedProperties!.private![ETIQUETTE.objet]!;
