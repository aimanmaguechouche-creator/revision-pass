// Faux Google Agenda pour les tests dans le navigateur : lecture seulement, toute autre demande est notée dans `ecritures`. Titres et horaires inventés.
import type { AgendaBrut, EvenementBrut } from '../../src/domain/agenda';
export class FauxAgenda {
  agendas: AgendaBrut[] = [{ id: 'moi@exemple.fr', summary: 'moi@exemple.fr', primary: true }];
  contenu: Record<string, EvenementBrut[]> = { primary: [] };
  panne: number | null = null; // code répondu à tout ; 0 : réseau coupé
  corpsPanne = '';
  lectures = 0;
  ecritures: string[] = [];
  repondre(adresse: string, methode: string): { status: number; body: string } | null { // null : réseau coupé
    const u = new URL(adresse);
    if (methode !== 'GET') { this.ecritures.push(`${methode} ${u.pathname}`); return { status: 500, body: '' }; }
    if (this.panne !== null) return this.panne ? { status: this.panne, body: this.corpsPanne } : null;
    if (u.pathname.endsWith('/calendarList')) return { status: 200, body: JSON.stringify({ kind: 'calendar#calendarList', items: this.agendas }) };
    this.lectures++;
    return { status: 200, body: JSON.stringify({ kind: 'calendar#events', items: this.contenu[decodeURIComponent(/calendars\/([^/]+)\/events$/.exec(u.pathname)![1]!)] ?? [] }) };
  }
}
