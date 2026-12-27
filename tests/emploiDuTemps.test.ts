// Étape 13 bis : lire l'emploi du temps par la position du texte. Exemples inventés ; les vrais PDF sont testés par `npm run test:prives`.
import { describe, expect, it } from 'vitest';
import { cleUE, ErreurEmploi, lireDate, lireEmploi, lireHoraire, luDepuisGemini, matiereDe, nomLu, numeroSemaine, type PageTexte } from '../src/domain/emploiDuTemps';
import { isoDe, jourDe } from '../src/domain/revision';
import { centre, pageFac, pageMineure, TIRETS, X, type CaseFac } from './aides/emploi';

const L = '2027-03-01', H = ['08h00-09h00', '09h00-10h00', '10h00-11h00', '11h00-12h00'];
const vide = (h: string, med = '---'): CaseFac => ({ h, med, ue: TIRETS, sous: TIRETS, titre: TIRETS, prof: TIRETS });
const COURS: CaseFac = { h: H[0]!, ue: 'Biostatistiques', sous: 'Sujet A', titre: 'Chapitre inventé', prof: 'Pr Inventé' };
const grille = (f: (r: number, c: number) => CaseFac | null): (CaseFac | null)[][] => [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => f(r, c)));
const seul = (x: Partial<CaseFac>, o: Parameters<typeof pageFac>[2] = {}) => lireEmploi([pageFac(L, grille((r, c) => (r === 0 && c === 1 ? { ...COURS, ...x } : vide(H[r]!))), o)]);
const court = (l: ReturnType<typeof lireEmploi>) => l.cours.map((c) => `${isoDe(c.jour).slice(5)} ${c.debut}-${c.fin} ${c.ue}/${c.sous}/${c.titre}/${c.prof}`);

describe('page de la fac', () => {
  it('chaque case : son jour, SON horaire, l\'UE, la sous-partie, l\'intitulé et l\'enseignant', () => {
    const r = lireEmploi([pageFac(L, grille((l, c) => (l < 2 ? { ...COURS, h: H[l]!, titre: `Titre ${l}${c}` } : vide(H[l]!))), { semaine: '09' })]);
    expect([r.genre, r.semaine, r.jours.map(isoDe), r.cours.length]).toEqual(['fac', '09', ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04'], 8]);
    expect(court(r)[0]).toBe('03-01 480-540 Biostatistiques/Sujet A/Titre 00/Pr Inventé');
    expect(isoDe(r.edite!)).toBe('2026-12-01');
  });
  it('horaires différents d\'un jour à l\'autre sur la même rangée : celui de la case', () => {
    const r = lireEmploi([pageFac(L, [[{ ...COURS, h: '13h30-15h00' }, { ...COURS, h: '13h30-14h30' }, { ...COURS, h: '14h-15h30' }, null], [{ ...COURS, h: '15h15-16h45', titre: 'Autre' }, vide('14h30-15h30'), vide('15h30-16h30'), null]])]);
    expect(r.cours.map((c) => [c.debut, c.fin])).toEqual([[810, 900], [915, 1005], [810, 870], [840, 930]]);
  });
  it.each(['OUI', 'oui', 'Oui'])('MED « %s » : importé', (med) => expect(seul({ med }).cours).toHaveLength(1));
  it.each(['NON', 'non', '---', '----'])('MED « %s » : ignoré, même si les autres filières ont cours', (med) => expect(seul({ med }).cours).toHaveLength(0));
  it('créneaux consécutifs identiques réunis ; un intitulé différent, un trou ou un numéro différent les sépare', () => {
    const col = (titres: (string | null)[]) => lireEmploi([pageFac(L, titres.map((t, r) => [t === null ? vide(H[r]!) : { ...COURS, h: H[r]!, titre: t }, null, null, null]))]).cours.map((c) => `${c.debut}-${c.fin} ${c.titre}`);
    expect(col(['A', 'A', 'A', 'B'])).toEqual(['480-660 A', '660-720 B']);
    expect(col(['A', null, 'A', 'A'])).toEqual(['480-540 A', '600-720 A']);
    expect(col(['Cellule (1)', 'Cellule (2)', TIRETS, TIRETS])).toEqual(['480-540 Cellule (1)', '540-600 Cellule (2)', '600-720 ']);
  });
  it('intitulé « ---- » : la sous-partie, sinon l\'UE, et « chapitre à choisir »', () => {
    const a = seul({ titre: TIRETS }).cours[0]!, b = seul({ titre: TIRETS, sous: TIRETS }).cours[0]!;
    expect([nomLu(a), nomLu(b)]).toEqual([{ titre: 'Sujet A', aChoisir: true }, { titre: 'Biostatistiques', aChoisir: true }]);
  });
  it('sous-partie « ---- », ou pas écrite du tout : matière trouvée par l\'UE, l\'intitulé reste l\'intitulé', () => {
    for (const sous of [TIRETS, undefined]) { const c = seul({ sous }).cours[0]!; expect([c.sous, c.titre, matiereDe(c)]).toEqual(['', 'Chapitre inventé', 'biostat']); }
  });
  it('intitulé de 4 lignes qui remplit aussi la place de la sous-partie ; sous-partie de 2 lignes : rien ne se mélange', () => {
    const p = pageFac(L, [[{ h: H[0]!, ue: 'Biostatistiques', prof: 'Pr Inventé' }, { ...COURS, sous: ['Une sous-partie très', 'longue'] }, null, null]]);
    ['un', 'deux', 'trois', 'quatre'].forEach((t, i) => p.textes.push(centre(t, X[0]!, 2042 - 251 - 35 * i, 26)));
    expect(court(lireEmploi([p]))).toEqual(['03-01 480-540 Biostatistiques//un deux trois quatre/Pr Inventé', '03-02 480-540 Biostatistiques/Une sous-partie très longue/Chapitre inventé/Pr Inventé']);
  });
  it('MED « OUI » et case entièrement vide : rien créé, signalé', () => {
    const r = lireEmploi([pageFac(L, [[vide(H[0]!, 'OUI'), COURS, null, null]])]);
    expect(r.cours).toHaveLength(1);
    expect(r.signales).toEqual([{ jour: jourDe(L), debut: 480, fin: 540, raison: 'vide', texte: '' }]);
  });
  it('réponse MED illisible sur une case remplie : signalée, jamais importée en silence', () => { const r = seul({ med: '?' }); expect([r.cours, r.signales.map((s) => s.raison)]).toEqual([[], ['illisible']]); });
  it('« STAGE PASS » : occupe le créneau, sans matière ni enseignant', () => {
    const r = seul({ ue: 'STAGE PASS', sous: 'informations', titre: 'STAGE PASS', bcc: TIRETS });
    expect(r.cours).toMatchObject([{ genre: 'stage', titre: 'Stage PASS', prof: '' }]);
    expect(matiereDe(r.cours[0]!)).toBeNull();
  });
  it('la typographie change : même résultat avec des lettres plus petites ou plus grandes', () => {
    const attendu = court(seul({}));
    for (const taille of [24, 27, 33]) expect(court(seul({}, { taille }))).toEqual(attendu);
  });
  it('colonne du vendredi ignorée, même avec un horaire et un OUI', () => {
    const p = pageFac(L, [[COURS, null, null, null]]);
    p.textes.push(centre('08h00-09h00', X[4]!, 2042, 35), centre('MED', X[4]! - 234, 1998, 20), centre('OUI', X[4]! - 234, 1954, 20), centre('Biostatistiques', X[4]!, 1846));
    expect(lireEmploi([p]).cours.map((c) => isoDe(c.jour))).toEqual([L]);
  });
  it('une ligne coupée en plusieurs textes par le PDF est recollée', () => {
    const p = pageFac(L, [[COURS, null, null, null]]), i = p.textes.findIndex((t) => t.t === 'Chapitre inventé'), t = p.textes[i]!;
    p.textes.splice(i, 1, { ...t, t: 'inventé', x: t.x + t.l * 0.56, l: t.l * 0.44 }, { ...t, t: 'Chapitre', l: t.l * 0.52 });
    expect(lireEmploi([p]).cours[0]!.titre).toBe('Chapitre inventé');
  });
  it('matin et après-midi : deux pages, une seule semaine ; créneau de 12 h réuni d\'une page à l\'autre', () => {
    const r = lireEmploi([pageFac(L, [[{ ...COURS, h: '11h00-12h00' }, null, null, null]]), pageFac(L, [[{ ...COURS, h: '12h00-13h00' }, null, null, null]])]);
    expect(r.cours.map((c) => [c.debut, c.fin])).toEqual([[660, 780]]);
  });
  it('date qui ne va pas avec son jour : rien n\'est placé ce jour-là, et c\'est signalé', () => {
    const p = pageFac(L, [[COURS, COURS, null, null]]), t = p.textes.find((x) => x.t === 'lundi 1 mars 2027' && x.y === 2115)!;
    t.t = 'lundi 2 mars 2027';
    const r = lireEmploi([p]);
    expect([r.cours.map((c) => isoDe(c.jour)), r.signales.map((s) => s.raison)]).toEqual([['2027-03-02'], ['date']]);
  });
});
describe('matière', () => {
  const m = (ue: string, sous = '', titre = '') => matiereDe({ genre: 'cours', ue, sous, titre });
  it('par l\'UE, et par la sous-partie en anatomie', () => {
    expect([m('Biophysique appliquée'), m('Biologie cellulaire approfondie'), m('Biomarqueurs et génétique moléculaire'), m('Biologie de la reproduction'), m('Anatomie spécialisée', 'Tête et cou'), m('Anatomie spécialisée', 'Abdomen et petit bassin'), m('Anatomie spécialisée', 'Paroi du tronc, membres')]).toEqual(['biophysique', 'bca', 'biomarqueurs', 'reproduction', 'anat-tete', 'anat-abdomen', 'anat-tronc']);
    expect([m('Anatomie spécialisée', 'Autre chose'), m('UE inconnue')]).toEqual([null, null]);
  });
  it('nom d\'une anatomie écrit à la place de l\'intitulé : c\'est la sous-partie', () => expect(seul({ ue: 'Anatomie spécialisée', sous: undefined, titre: 'Tête et cou' }).cours).toMatchObject([{ sous: 'Tête et cou', titre: '' }]));
  it('ma table l\'emporte', () => { const c = { genre: 'cours' as const, ue: 'UE Inconnue', sous: '', titre: '' }; expect(matiereDe(c, { [cleUE(c)]: 'bca' })).toBe('bca'); });
});
describe('mineure', () => {
  it('une colonne par vendredi, l\'horaire écrit dans la case, créneaux qui se suivent réunis, titre « Mineure »', () => {
    const r = lireEmploi([pageMineure([{ date: '2027-03-05', cases: ['8h30-10h00 (A. Inventé)', '10h15-11h45 (B. Autre)', '11h45-12h45 (C. Encore)'] }, { date: '2027-03-12', cases: ['9h00-10h00 Présentation (D. Nom)'] }])]);
    expect(r.genre).toBe('mineure');
    expect(r.cours.map((c) => [isoDe(c.jour), c.debut, c.fin, c.titre, c.prof])).toEqual([['2027-03-05', 510, 600, 'Mineure', ''], ['2027-03-05', 615, 765, 'Mineure', ''], ['2027-03-12', 540, 600, 'Mineure', '']]);
  });
});
describe('mauvais fichier', () => {
  const page = (...t: string[]): PageTexte => ({ largeur: 600, textes: t.map((x, i) => centre(x, 300, 700 - 20 * i, 11)) });
  it('sans texte, ou un autre document : un message clair', () => {
    expect(() => lireEmploi([{ largeur: 600, textes: [] }])).toThrow('n\'a pas de texte lisible');
    expect(() => lireEmploi([page('Une fiche de cours', '8h00-9h00')])).toThrow(ErreurEmploi);
    expect(() => lireEmploi([page('Vendredi 5 mars 2027', 'une page de texte')])).toThrow('n\'est pas un emploi du temps');
  });
});
it('dates et horaires écrits de plusieurs façons', () => {
  expect(['Vendredi 05 Mars 2027', 'vendredi  5 mars 2027'].map((t) => lireDate(t)?.jour)).toEqual([jourDe('2027-03-05'), jourDe('2027-03-05')]);
  expect([lireDate('31 mars'), lireDate('lundi 31 février 2027')?.jour]).toEqual([null, null]);
  expect(['8h30-10h', '08h30 - 10h00', '8 h 30 – 10 h 00', '08:30-10:00'].map(lireHoraire)).toEqual(Array(4).fill({ debut: 510, fin: 600 }));
  expect([lireHoraire('10h-9h'), lireHoraire('Rien')]).toEqual([null, null]);
  expect([numeroSemaine(jourDe('2027-01-04')!), numeroSemaine(jourDe('2026-12-28')!)]).toEqual([1, 53]);
});
describe('lecture par Gemini', () => {
  const c = { date: L, debut: '08:00', fin: '09:00', med: 'oui', ue: 'Biostatistiques', sousPartie: '----', intitule: 'Chapitre inventé', enseignant: 'Pr Inventé' };
  it('mêmes règles que par position', () => {
    const r = luDepuisGemini({ genre: 'fac', cases: [c, { ...c, debut: '09:00', fin: '10:00' }, { ...c, date: '2027-03-05' }, { ...c, date: '2027-03-02', med: 'non' }, { ...c, date: '2027-03-03', ue: '', intitule: '', sousPartie: '' }] })!;
    expect(r.cours).toMatchObject([{ debut: 480, fin: 600, sous: '' }]);
    expect(r.signales).toMatchObject([{ raison: 'vide' }]);
  });
  it('réponse mal formée : refusée ; autre document : aucun jour', () => {
    expect([luDepuisGemini(null), luDepuisGemini({ genre: 'fac', cases: [{ ...c, date: 'lundi' }] })]).toEqual([null, null]);
    expect(luDepuisGemini({ genre: 'autre', cases: [] })!.jours).toEqual([]);
  });
});
