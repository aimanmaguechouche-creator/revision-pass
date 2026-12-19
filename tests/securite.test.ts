import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADRESSES_SERVICES } from '../src/services/adresses';

const html = readFileSync('index.html', 'utf8');
const contenu = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
const directives = new Map(contenu.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
  const [nom, ...sources] = d.split(/\s+/);
  return [nom!, sources] as const;
}));

function autorise(directive: string, adresse: string): boolean {
  const sources = directives.get(directive) ?? directives.get('default-src') ?? [];
  const url = new URL(adresse);
  return sources.some((s) => {
    if (s.startsWith("'")) return false;
    if (s.endsWith(':')) return url.protocol === s;
    const src = new URL(s);
    if (src.protocol !== url.protocol || src.host !== url.host) return false;
    if (src.pathname === '/' && !s.endsWith('/')) return true; // « https://hote » : tout le site
    return s.endsWith('/') ? url.pathname.startsWith(src.pathname) : url.pathname === src.pathname;
  });
}

describe('politique de sécurité du contenu (index.html)', () => {
  it('existe, en balise meta', () => expect(contenu).not.toBe(''));
  it.each(ADRESSES_SERVICES)('autorise $service ($adresse)', ({ directive, adresse }) => {
    expect(autorise(directive, adresse)).toBe(true);
  });
  it('autorise le worker de pdf.js, les images et l\'audio créés par le site, les polices', () => {
    expect(directives.get('worker-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
    expect(directives.get('img-src')).toEqual(expect.arrayContaining(["'self'", 'blob:', 'data:']));
    expect(directives.get('media-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
    expect(directives.get('font-src')).toEqual(expect.arrayContaining(["'self'", 'data:']));
    expect(directives.get('script-src')).toContain("'wasm-unsafe-eval'");
  });
  it('refuse une adresse qui n\'est pas prévue', () => {
    expect(autorise('connect-src', 'https://exemple.com/api')).toBe(false);
    expect(autorise('script-src', 'https://exemple.com/x.js')).toBe(false);
    expect(autorise('script-src', 'https://accounts.google.com/autre.js')).toBe(false);
  });
  it('ne contient ni script en ligne autorisé ni eval', () => {
    expect(directives.get('script-src')).not.toContain("'unsafe-inline'");
    expect(directives.get('script-src')).not.toContain("'unsafe-eval'");
  });
  it('la page est prévue pour les marges de sécurité de l\'iPad', () => {
    expect(html).toContain('viewport-fit=cover');
  });
});
