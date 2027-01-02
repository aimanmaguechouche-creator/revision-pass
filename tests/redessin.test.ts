// Un seul dessin par image, quel que soit le nombre d'annonces (src/ui/redessin.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parImage } from '../src/ui/redessin';

describe('un dessin par image', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('cinq annonces : un dessin ; une annonce après : un autre ; écran quitté : aucun', () => {
    const file = new Map<number, () => void>();
    let n = 0, dessins = 0;
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => { file.set(++n, f); return n; });
    vi.stubGlobal('cancelAnimationFrame', (i: number) => file.delete(i));
    const image = (): void => { const l = [...file.values()]; file.clear(); l.forEach((f) => f()); };
    const d = parImage(() => { dessins++; });
    for (let i = 0; i < 5; i++) d.demander();
    expect(dessins).toBe(0);
    image();
    expect(dessins).toBe(1);
    d.demander(); image();
    expect(dessins).toBe(2);
    d.demander(); d.arreter(); image();
    expect(dessins).toBe(2);
  });
});
