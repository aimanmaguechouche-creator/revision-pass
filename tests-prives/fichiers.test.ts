// Vrais fichiers de test (dépôt privé) : type de chaque page, numéros imprimés, couverture, identification.
// Les résultats attendus sont dans le dépôt privé (attendus.json) : aucun contenu de cours dans ce dépôt public.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { analyserPages, lecture } from '../src/domain/pages';
import { identifier, indicesDuNom, lireCouverture } from '../src/domain/fiches';
import { lirePages } from '../src/services/pdf';

interface Attendu {
  fichier: string;
  genre: string;
  lecture: 'texte' | 'gemini' | 'mixte';
  types: string; // une lettre par page : t tapée, s scannée, i image, b blanche
  numeros?: (number | null)[];
  identification: { numero: number; titre: string; edition: string; partie: number | null; plages: [number, number][] } | null;
}

const DOSSIER = resolve(process.env.PASS_TESTS ?? resolve(__dirname, '../../revision-pass-tests'));
const ATTENDUS = resolve(DOSSIER, 'attendus.json');
if (!existsSync(ATTENDUS)) {
  throw new Error(`Dépôt privé des fichiers de test introuvable (${ATTENDUS}). Clone revision-pass-tests à côté de ce dépôt, ou donne son chemin dans PASS_TESTS.`);
}
const attendus = JSON.parse(readFileSync(ATTENDUS, 'utf8')) as Attendu[];
// Les accents d'un nom de fichier peuvent être écrits de deux façons (Unicode NFC ou NFD) selon l'appareil qui l'a créé.
const surDisque = new Map(readdirSync(DOSSIER).map((n) => [n.normalize('NFC'), n]));
const polices = resolve(__dirname, '../node_modules/pdfjs-dist/standard_fonts/') + '/';

describe('vrais fichiers de test', () => {
  for (const a of attendus) {
    it(a.fichier, async () => {
      const vrai = surDisque.get(a.fichier.normalize('NFC'));
      expect(vrai, `fichier absent : ${a.fichier}`).toBeDefined();
      const chemin = resolve(DOSSIER, vrai!);
      const tache = getDocument({ data: new Uint8Array(readFileSync(chemin)), standardFontDataUrl: polices });
      try {
        const pages = await lirePages(await tache.promise, OPS);
        const info = analyserPages(pages);
        const couv = lireCouverture(pages[0]?.lignes ?? []);
        if (couv.reconnue && info[0]) info[0] = { ...info[0], type: 'tapee' }; // comme le rangement : couverture lue par son texte
        const nom = indicesDuNom(vrai!);
        expect(nom.genre).toBe(a.genre);
        expect(info.map((p) => p.type[0]).join('')).toBe(a.types);
        expect(lecture(info)).toBe(a.lecture);
        if (a.numeros) expect(info.map((p) => p.numero)).toEqual(a.numeros);
        const id = identifier(nom, couv.reconnue ? couv : null, null).identification;
        expect(id && { numero: id.numero, titre: id.titre, edition: id.edition, partie: id.partie.n, plages: id.plages.map((p) => [p.debut, p.fin]) }).toEqual(a.identification);
      } finally {
        await tache.destroy();
      }
    });
  }
});
