// « Exporter mes données » : le fichier proposé contient toujours mes dernières modifications (audit du 22/12/2026, n° 4).
import { describe, expect, it, vi } from 'vitest';
import { ExportPret } from '../src/ui/exportPret';

function monde() {
  const m = { version: 1 as number | null, donnees: 'v1', exports: 0, prets: 0, panne: false, pendant: null as null | (() => void) };
  const e: ExportPret = new ExportPret({
    version: async () => (m.version === null ? null : String(m.version)),
    exporter: async () => { m.exports++; if (m.panne) throw new Error('panne'); const t = m.donnees; await Promise.resolve(); m.pendant?.(); return t; },
    pret: () => { m.prets++; },
    attente: 5,
  });
  const changer = (n: number): void => { m.version = n; m.donnees = `v${n}`; };
  const contenu = async (): Promise<string> => (await fetch(e.fichier!.url)).text();
  return { m, e, changer, contenu };
}

describe('fichier d\'export toujours à jour', () => {
  it('app qui s\'ouvre : données pas encore lisibles, puis le fichier est préparé dès qu\'elles le sont', async () => {
    const { m, e, contenu, changer } = monde();
    m.version = null;
    await e.verifier();
    expect([e.fichier, e.aJour, m.exports]).toEqual([null, false, 0]);
    changer(1);
    await e.verifier();
    expect([await contenu(), e.aJour]).toEqual(['v1', true]);
  });
  it('mes données changent : l\'ancien fichier n\'est plus « à jour » dès cet instant, puis il est refait ; rien n\'a changé : pas refait', async () => {
    const { m, e, contenu, changer } = monde();
    await e.verifier();
    const p = e.verifier();
    await p;
    expect(m.exports).toBe(1);
    changer(2);
    const q = e.verifier();
    expect(e.toucher()).toBe(false);
    await q;
    expect([await contenu(), e.toucher(), m.exports, m.prets]).toEqual(['v2', true, 2, 2]);
  });
  it('toucher refusé pendant une simple vérification, sans changement : l\'écran est prévenu que le fichier est bon', async () => {
    const { m, e } = monde();
    await e.verifier();
    const q = e.verifier();
    expect(e.toucher()).toBe(false);
    await q;
    expect([e.toucher(), m.exports, m.prets]).toEqual([true, 1, 2]);
  });
  it('changement pendant la préparation : refait tout de suite après ; dix changements de suite : une seule fois', async () => {
    const { m, e, contenu, changer } = monde();
    m.pendant = () => { m.pendant = null; changer(2); void e.verifier(); };
    await e.verifier();
    expect([await contenu(), e.aJour, m.exports]).toEqual(['v2', true, 2]);
    const tous = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => { changer(n); return e.verifier(); });
    await Promise.all(tous);
    expect([await contenu(), m.exports]).toEqual(['v12', 3]);
  });
  it('préparation impossible : jamais l\'ancien fichier à la place, un message, puis nouvel essai au changement suivant', async () => {
    const { m, e, contenu, changer } = monde();
    await e.verifier();
    m.panne = true;
    changer(2);
    await e.verifier();
    expect([e.fichier, e.erreur, e.aJour]).toEqual([null, 'panne', false]);
    m.panne = false;
    await e.verifier();
    expect([await contenu(), e.erreur]).toEqual(['v2', '']);
  });
  it('fichier remplacé pendant que l\'iPad l\'enregistre : il reste lisible un moment', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { e, changer, contenu } = monde();
    await e.verifier();
    const ancien = e.fichier!.url;
    changer(2);
    const p = e.verifier();
    await vi.advanceTimersByTimeAsync(10);
    await p;
    expect(await (await fetch(ancien)).text()).toBe('v1');
    expect(await contenu()).toBe('v2');
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(fetch(ancien)).rejects.toThrow();
    vi.useRealTimers();
  });
});
