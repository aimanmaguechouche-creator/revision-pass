// Vrais emplois du temps (dépôt privé) : ce que le site y lit, cours par cours. Résultats attendus : emploi-du-temps/attendus.json du dépôt privé.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { lireEmploi, matiereDe, nomLu, type Lu } from '../src/domain/emploiDuTemps';
import { texteHeure } from '../src/domain/plages';
import { isoDe } from '../src/domain/revision';
import { lirePositions } from '../src/services/pdf';

const DOSSIER = resolve(process.env.PASS_TESTS ?? resolve(__dirname, '../../revision-pass-tests'), 'emploi-du-temps');
const ATTENDUS = resolve(DOSSIER, 'attendus.json');
if (!existsSync(ATTENDUS)) throw new Error(`Résultats attendus introuvables (${ATTENDUS}) : mets à jour le dépôt privé revision-pass-tests.`);
interface Attendu { genre: string; semaine: string | null; jours: string[]; cours: string[]; signales: string[] }
const attendus = JSON.parse(readFileSync(ATTENDUS, 'utf8')) as Record<string, Attendu>;
const heures = (x: { debut: number | null; fin: number | null }): string => (x.debut === null ? '' : `${texteHeure(x.debut)} – ${texteHeure(x.fin!)}`);
const resume = (r: Lu): Attendu => ({
  genre: r.genre, semaine: r.semaine, jours: r.jours.map(isoDe),
  cours: r.cours.map((c) => [isoDe(c.jour), heures(c), c.genre, matiereDe(c) ?? '-', nomLu(c).titre + (c.genre === 'cours' && nomLu(c).aChoisir ? ' (à choisir)' : ''), c.sous || '-', c.prof || '-'].join(' | ')),
  signales: r.signales.map((s) => [s.jour === null ? '-' : isoDe(s.jour), heures(s), s.raison].join(' | ')),
});
describe('vrais emplois du temps', () => {
  it.each(Object.keys(attendus))('%s', async (nom) => {
    const doc = await getDocument({ data: new Uint8Array(readFileSync(resolve(DOSSIER, `${nom}.pdf`))), verbosity: 0 }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push(await lirePositions(doc, n));
    const lu = lireEmploi(pages), r = resume(lu);
    if (process.env.MONTRER) console.log(JSON.stringify({ [nom]: r }, null, 1));
    expect(r).toEqual(attendus[nom]);
    if (lu.genre === 'fac') expect(lu.numeros!.every(([l, n]) => n === Number(lu.semaine) && isoDe(l) <= attendus[nom]!.jours[0]!)).toBe(true); // le numéro écrit, sur chaque page
    if (lu.genre === 'fac') expect(lu.demis!.length).toBe(2 * lu.jours.length); // matin et après-midi de chaque jour, même sans cours : une réimportation sait ce qui a disparu
  });
});
