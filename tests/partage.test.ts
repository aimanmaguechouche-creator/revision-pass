import { afterEach, describe, expect, it, vi } from 'vitest';
import { partager, preparerPdf } from '../src/ui/partage';

const pdf = new Uint8Array(Array.from({ length: 3000 }, (_, i) => (i * 7 + 3) % 256));
afterEach(() => vi.unstubAllGlobals());

describe('fichier partagé (« Télécharger »)', () => {
  it('contient exactement les octets du PDF d\'origine, avec le bon nom et le type PDF', async () => {
    const f = preparerPdf(pdf, 'FC actu 3 Cycle cell partie 3 FIN.pdf');
    expect(f.name).toBe('FC actu 3 Cycle cell partie 3 FIN.pdf');
    expect(f.type).toBe('application/pdf');
    expect(new Uint8Array(await f.arrayBuffer())).toEqual(pdf);
    // Un morceau d'un plus grand tampon : seuls ses octets sont partagés, pas tout le tampon.
    const grand = new Uint8Array(10_000).fill(9);
    grand.set(pdf, 500);
    expect(new Uint8Array(await preparerPdf(grand.subarray(500, 500 + pdf.length), 'a.pdf').arrayBuffer())).toEqual(pdf);
  });
  it('la feuille de partage ne reçoit que le fichier (ni titre ni texte, que Notes Plus prendrait pour le contenu)', async () => {
    const appels: Record<string, unknown>[] = [];
    vi.stubGlobal('navigator', { canShare: () => true, share: async (d: Record<string, unknown>) => { appels.push(d); } });
    const f = preparerPdf(pdf, 'a.pdf');
    expect(await partager(f)).toBe('partage');
    expect(appels).toHaveLength(1);
    expect(Object.keys(appels[0]!)).toEqual(['files']);
    expect(appels[0]!.files).toEqual([f]);
  });
  it('feuille refusée par l\'utilisateur : rien d\'autre n\'est fait', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: async () => { throw Object.assign(new Error('annulé'), { name: 'AbortError' }); } });
    expect(await partager(preparerPdf(pdf, 'a.pdf'))).toBe('annule');
  });
});
