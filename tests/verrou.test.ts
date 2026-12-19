import { describe, expect, it } from 'vitest';
import { espaceDe } from '../src/domain/espace';
import { prendreVerrou, type GestionnaireVerrous } from '../src/services/verrou';

// Faux Web Locks : un verrou pris reste pris tant que sa promesse n'est pas résolue ; fermer l'onglet le libère.
function fauxVerrous() {
  const pris = new Set<string>();
  const g: GestionnaireVerrous & { fermer: (n: string) => void } = {
    request: async (nom, o, f) => {
      if (o.ifAvailable && pris.has(nom)) return f(null);
      pris.add(nom);
      return f({ name: nom });
    },
    fermer: (n) => void pris.delete(n),
  };
  return g;
}
describe('un seul onglet écrit à la fois (section 2.3 bis, point 5)', () => {
  it('le premier onglet écrit, le second passe en lecture seule', async () => {
    const g = fauxVerrous();
    expect(await prendreVerrou('v', g)).toBe(true);
    expect(await prendreVerrou('v', g)).toBe(false);
  });
  it('quand le premier onglet est fermé, le verrou se libère tout seul', async () => {
    const g = fauxVerrous();
    await prendreVerrou('v', g);
    g.fermer('v');
    expect(await prendreVerrou('v', g)).toBe(true);
  });
  it('la version de test et la version stable ont chacune leur verrou', async () => {
    const g = fauxVerrous();
    expect(await prendreVerrou(espaceDe('stable').nomVerrou, g)).toBe(true);
    expect(await prendreVerrou(espaceDe('test').nomVerrou, g)).toBe(true);
  });
  it('sans Web Locks (navigateur ancien), l\'écriture n\'est pas bloquée', async () => {
    expect(await prendreVerrou('v', undefined)).toBe(true);
  });
});

describe('espaces séparés (section 2.3 bis, point 9)', () => {
  const s = espaceDe('stable'), t = espaceDe('test');
  it('la version de test a sa base, son préfixe, son dossier et ses noms de fichiers', () => {
    expect(s.nomBase).not.toBe(t.nomBase);
    expect(t.nomBase).toBe('revision-pass-preview');
    expect(s.prefixe).toBe('');
    expect(t.prefixe).toBe('preview.');
    expect(s.dossier).not.toBe(t.dossier);
    for (const f of ['contenu', 'traits', 'progression'] as const) {
      expect(s.nomFichier(f)).not.toBe(t.nomFichier(f));
      expect(s.nomFichier(f)).toBe(`Révision PASS — ${f} (stable).json.gz`);
      expect(s.nomFichier(f)).not.toBe(s.nomCopie(f));
    }
  });
});
