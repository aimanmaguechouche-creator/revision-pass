// Vrais fichiers successifs d'un même chapitre (dépôt privé) : identification de chaque fichier par sa première page,
// puis plages de pages de chaque partie (section 6.5 bis). Résultats attendus : chapitres.json du dépôt privé.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { analyserPages } from '../src/domain/pages';
import { identifier, indicesDuNom, lireCouverture } from '../src/domain/fiches';
import { construireChapitres, nombreDeFichiers, sommaire, type FichierSuivi } from '../src/domain/chapitres';
import type { IdMatiere } from '../src/domain/matieres';
import { lirePages } from '../src/services/pdf';

interface Attendu {
  matiere: IdMatiere;
  fichiers: string[]; // dans l'ordre d'arrivée sur le Drive
  parties: [number, number | null, number | null][]; // pour chaque fichier : fiche, partie, nombre de parties
  titre: string;
  sommaire: string;
  documents: number;
  incomplete: boolean | null;
}
const DOSSIER = resolve(process.env.PASS_TESTS ?? resolve(__dirname, '../../revision-pass-tests'));
const ATTENDUS = resolve(DOSSIER, 'chapitres.json');
if (!existsSync(ATTENDUS)) throw new Error(`Résultats attendus introuvables (${ATTENDUS}) : mets à jour le dépôt privé revision-pass-tests.`);
const attendus = JSON.parse(readFileSync(ATTENDUS, 'utf8')) as Attendu[];
const surDisque = new Map(readdirSync(DOSSIER).map((n) => [n.normalize('NFC'), n]));
const polices = resolve(__dirname, '../node_modules/pdfjs-dist/standard_fonts/') + '/';

async function lire(nom: string, rang: number, matiere: IdMatiere): Promise<FichierSuivi> {
  const vrai = surDisque.get(nom.normalize('NFC'));
  if (!vrai) throw new Error(`fichier absent : ${nom}`);
  const tache = getDocument({ data: new Uint8Array(readFileSync(resolve(DOSSIER, vrai))), standardFontDataUrl: polices });
  try {
    const pages = await lirePages(await tache.promise, OPS);
    const couv = lireCouverture(pages[0]?.lignes ?? []);
    const id = identifier(indicesDuNom(vrai), couv.reconnue ? couv : null, 'precedente', matiere, pages[0]?.lignes ?? []);
    expect(id.doutes, nom).toEqual([]);
    return { id: `f${rang}`, drive: `f${rang}`, canCopy: true, nom, chemin: 'S2', racine: 'R', md5: `m${rang}`, modifie: `2026-01-${String(rang + 1).padStart(2, '0')}T00:00:00Z`, taille: 1,
      genre: 'fiche', matiere, annee: 'precedente', statut: 'range', raison: null, identification: id.identification, confirme: false, lecture: 'texte', modele: null,
      pages: analyserPages(pages), couverture: couv.reconnue, disparu: null, archive: null, anciennes: [], ajoute: 0 };
  } finally {
    await tache.destroy();
  }
}

describe('vrais chapitres en plusieurs fichiers (section 6.5 bis)', () => {
  for (const a of attendus) {
    it(`${a.titre} (${a.fichiers.length} fichier${a.fichiers.length > 1 ? 's' : ''})`, async () => {
      const fichiers: FichierSuivi[] = [];
      for (const [i, n] of a.fichiers.entries()) fichiers.push(await lire(n, i, a.matiere));
      expect(fichiers.map((f) => [f.identification?.numero ?? null, f.identification?.partie.n ?? null, f.identification?.partie.total ?? null])).toEqual(a.parties);
      // L'ordre d'arrivée ne doit rien changer : les fichiers sont donnés à l'envers.
      const ch = construireChapitres([...fichiers].reverse());
      expect(ch).toHaveLength(1);
      expect(ch[0]!.titre).toBe(a.titre);
      expect(sommaire(ch[0]!)).toBe(a.sommaire);
      expect(ch[0]!.aVerifier).toEqual([]);
      expect(nombreDeFichiers(ch[0]!)).toBe(a.documents);
      expect(ch[0]!.incomplete).toBe(a.incomplete);
    });
  }
});
