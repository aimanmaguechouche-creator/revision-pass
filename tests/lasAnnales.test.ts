// Corrections du 02/01/2027 : les questions LAS sont écartées, sans alerte, et leurs réponses ne vont jamais à une question PASS. Tout est inventé (dépôt public).
import { describe, expect, it } from 'vitest';
import { assembler, lireBandeau, lireCorrige, lireSujet, preparer, type PageAnnale } from '../src/domain/annales';
import { questionsDe } from '../src/domain/questions';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, couverture, ENONCE, page, vraiFaux } from './aides/pagesAnnales';

const lire = (sujet: PageAnnale[], corrige: PageAnnale[], min = 2021) => {
  const s = lireSujet(preparer([couverture('FC : Titre inventé', 'SUJET'), ...sujet]), { calcul: false });
  return assembler(s, lireCorrige(preparer([page([['LAS-2', 260], ['Matière inventée', 200], ['Annales Classées', 200], ['Titre inventé', 200], ['CORRIGE', 240]]), ...corrige]), s.questions, new Map(), min), min);
};
const q = (n: number, mot: string): string[] => [`${n}. ${ENONCE}`, ...cinq(mot)], c = (n: number, rep: string): string[] => [`${n}.`, ...vraiFaux(rep)];
const dit = (r: ReturnType<typeof lire>): string[] => r.questions.map((x) => `${x.b.libelle} Q${x.n} ${x.rep}`);

describe('LAS', () => {
  it.each(['2023 LAS', '2022 LAS-2', 'L.AS 2024', '2021 L.AS. 1', 'Juin 2024 (LAS)', '2023 LAS mineure santé'])('« %s » n’est pas 2023 tout court', (t) => { expect(lireBandeau(t)?.variante).toMatch(/^las/); });
  it.each(['2023 PASS', '2023 PASS / LAS', '2023'])('« %s » est gardé', (t) => { expect(lireBandeau(t)).toMatchObject({ variante: null }); });
  it('blocs LAS du sujet et du corrigé écartés, sans avis ; même numéro, réponses jamais mélangées', () => {
    const r = lire([page(['2023', ...q(4, 'le renard')]), page([['ACC SUPLEMENTAIRES', 230], '2023 LAS', ...q(4, 'le blaireau'), ...q(5, 'la loutre'), '2021 PACES', ...q(17, 'le castor')])],
      [page(['2023', ...c(4, 'AB')]), page([['ACC SUPPLEMENTAIRES', 230], '2023 LAS', ...c(4, 'CD'), ...c(5, 'E'), ...c(6, 'E'), '2021 PACES', ...c(17, 'BE')])]);
    expect([dit(r), r.avis, r.questions.flatMap((x) => x.avis), r.las.length]).toEqual([['2023 Q4 AB', '2021 PACES Q17 BE'], [], [], 2]);
  });
  it('une question PASS sans correction ne prend pas celle des LAS', () => {
    const r = lire([page(['2023', ...q(4, 'le renard')])], [page([['LAS', 240], '2023', ...c(4, 'CD')])]);
    expect(r.questions[0]!.rep).toBeNull();
  });
  it('« LAS-2 » en couverture n’écarte rien ; « 2024 - 2025 » seul avant « Supplémentaires » n’est à personne', () => {
    const r = lire([page(['2025', ...q(9, 'le renard')]), page(['2024', ...q(18, 'le castor')])], [page([null, null, ['2024 - 2025', 250], ...c(9, 'E'), null, ['2023-2024', 250], ...c(18, 'E')]), page([['ACC Supplémentaires', 230], '2025 PASS', ...c(9, 'AC'), '2024 PASS', ...c(18, 'BD')])]);
    expect([dit(r), r.avis]).toEqual([['2025 Q9 AC', '2024 Q18 BD'], []]);
    // Après une vraie année, elle la ferme : les questions d'après ne prennent pas cette année-là.
    const s = lire([page(['2025', ...q(9, 'le renard'), ...q(10, 'la loutre')])], [page(['2025 PASS', ...c(9, 'AC'), ['2023 - 2024', 250], ...c(10, 'E')])]);
    expect(dit(s)).toEqual(['2025 Q9 AC', '2025 Q10 null']);
  });
  it('tableau : la colonne LAS est ignorée', () => {
    const r = lire([page(['2023', ...q(4, 'le renard'), ...q(5, 'la loutre')])], [page([['TABLEAU DE REPONSES', 220], [['2023', 200], ['2023 LAS', 300]], [['Q4 : A', 197], ['Q4 : B', 305]], [['Q5 : C', 197], ['Q7 : B', 305]]])]);
    expect([dit(r), r.avis]).toEqual([['2023 Q4 A', '2023 Q5 C'], []]);
  });
});

describe('une question LAS déjà dans le site', () => {
  const sujet = [couverture('FC : Terrier', 'SUJET'), page(['2023', ...q(4, 'le renard')]), page(['2023 LAS', ...q(5, 'la loutre')])], corrige = [couverture('FC : Terrier', 'CORRIGE'), page(['2023', ...c(4, 'AB')]), page(['2023 LAS', ...c(5, 'E')])];
  const depart = async () => {
    const m = await monde({ fichiers: [fichier('s', 'ACC sujet - Terrier.pdf'), fichier('c', 'ACC correc - Terrier.pdf')], pdf: { s: sujet, c: corrige } });
    await m.annales.travailler();
    return m;
  };
  it('n’est plus montrée après la relecture, même si j’y ai répondu ; rien n’est effacé', async () => {
    const m = await depart(), bonne = m.annales.question('bca:2023:4')!, l = m.annales.chapitres()[0]!;
    const las = { ...bonne, id: 'bca:2023:5', n: 5, enonce: ENONCE, items: bonne.items.map((i) => ({ l: i.l, t: `Proposition ${i.l} inventée sur la loutre` })), rep: 'E', detail: 'E', moi: { rep: 'D', d: 1 } };
    await m.base.ecrire([{ store: 'questions', put: las as never }, { store: 'questions', put: { ...l, regles: 7 } as never }]);
    m.e.repondues.add(las.id);
    await m.rouvrir(); await m.annales.travailler();
    expect(questionsDe(m.annales.toutes(), l.id).map((x) => x.id)).toEqual(['bca:2023:4']);
    expect(m.annales.question(las.id)).toMatchObject({ hors: true, moi: { rep: 'D' } });
  });
  it('elle avait pris le numéro d’une question PASS : mes réponses restent à elle, la vraie question a sa place à elle', async () => {
    const m = await depart(), bonne = m.annales.question('bca:2023:4')!, l = m.annales.chapitres()[0]!;
    await m.base.ecrire([{ store: 'questions', put: { ...bonne, items: bonne.items.map((i) => ({ l: i.l, t: `Proposition ${i.l} inventée sur la loutre` })), rep: 'E', detail: 'E', moi: { rep: 'D', d: 1 } } as never }, { store: 'questions', put: { ...l, regles: 7 } as never }]);
    m.e.repondues.add('bca:2023:4');
    await m.rouvrir(); await m.annales.travailler();
    const vues = (): unknown[] => questionsDe(m.annales.toutes(), l.id).map((x) => [x.id, x.rep, x.moi, x.items[0]!.t]);
    expect(vues()).toEqual([[`bca:2023:4@${l.id}`, 'AB', undefined, 'Proposition A inventée sur le renard']]);
    expect(m.annales.question('bca:2023:4')).toMatchObject({ hors: true, moi: { rep: 'D' } });
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' })); // relue encore : rien ne bouge
    await m.annales.travailler();
    expect(vues()).toHaveLength(1);
    expect(m.annales.toutes()).toHaveLength(2);
  });
});
