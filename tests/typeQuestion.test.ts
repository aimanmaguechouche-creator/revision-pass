// Une seule réponse, ou plusieurs ? D'après la formule de la question (retouche du 02/01/2027, point q). Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { ANNONCE_UNIQUE, assembler, auPluriel, lireCorrige, lireSujet, preparer, typeCorrige, type TypeQuestion } from '../src/domain/annales';
import { signalements } from '../src/domain/questions';
import { etatDocument, pointsDe, type Reponse } from '../src/domain/reponses';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, couverture, page } from './aides/pagesAnnales';
import { question } from './aides/qcm';

const DEBUT = 'Parmi les propositions suivantes relatives au renard inventé, ';
const PLURIELS = [
  'quelle est (quelles sont) celle(s) qui est (sont) exacte(s) ?', 'quelle(s) est (sont) celle(s) qui est (sont) exacte(s) ?', 'laquelle (lesquelles) est (sont) exacte(s) ?', 'laquelle(lesquelles) est(sont) exactes ?',
  'laquelle lesquelles) est (sont) exacte(s) ?', 'laquelle (lesquelles) peut (peuvent) correspondre au terrier ?', 'lequel (lesquels) peut (peuvent) être observé(s) ?', 'quel(s) type(s) de terrier conduit (ou conduisent) à ce trou ?',
  'quelle(s) est (sont) la (les) réponse(s) exacte(s) ?', 'sélectionnez la (les) proposition(s) exacte(s).', 'sélectionnez la ou les réponses exactes.', 'quelle est la ou quelles sont les propositions inexactes ?',
  'quelles sont celles qui sont exactes ?', 'quelles sont les propositions exactes ?', 'lesquelles sont vraies ?', 'quelle est (sont) la réponse juste ?', 'cochez les propositions exactes.', 'Quelle est (quelles sont)\ncelle(s) qui est\n(sont) exacte(s) ?',
];
const SINGULIERS = [
  'laquelle est exacte ?', 'laquelle est inexacte ?', 'quelle est celle qui est correcte ?', 'sélectionnez la proposition exacte.', 'laquelle est exacte (à 0,01 près) ?', 'quelle est la durée du saut (s) ?', 'quel est le temps de réponse (s) ?',
  'on suit 40 renards chez lesquels on pose une balise. Quelle est la valeur du rapport ?', 'on cherche quels sont les facteurs associés au terrier. Quelle est la valeur du rapport ?', 'quelle est la taille (les valeurs sont arrondies) ?',
];
const lire = (fin: string, o: { calcul?: boolean; unique?: boolean } = {}) => lireSujet(preparer([couverture('FC : Titre inventé', 'SUJET'), page(['2024', ...(o.unique ? ['Questions à réponse unique'] : []), `1. ${DEBUT}${fin}`, ...cinq('a')])]), { calcul: !!o.calcul });

describe('type d’une question', () => {
  it.each(PLURIELS)('plusieurs : %s', (f) => {
    expect(auPluriel(DEBUT + f)).toBe(true);
    for (const o of [{}, { calcul: true }, { unique: true }]) expect(lire(f.replace('\n', ' '), o).questions[0]!.type).toBe('multiple');
  });
  it.each(SINGULIERS)('une seule : %s', (f) => { expect(auPluriel(DEBUT + f)).toBe(false); expect(lire(f).questions[0]!.type).toBe('unique'); });
  it('une ou deux bonnes réponses : « plusieurs » dans les deux cas, rien à vérifier', () => {
    for (const rep of ['C', 'AC']) {
      const s = lire(PLURIELS[0]!), q = assembler(s, lireCorrige(preparer([couverture('FC : Titre inventé', 'CORRIGE'), page([['TABLEAU DE REPONSES', 220], ['2024', 200], [`Q1 : ${rep}`, 200]])]), s.questions), 2021).questions[0]!;
      expect(q).toMatchObject({ type: 'multiple', rep, avis: [] });
    }
  });
});

describe('questions déjà lues', () => {
  const q = (type: TypeQuestion, fin: string, rep: string, avis: string[] = []) => question({ type, enonce: DEBUT + fin, rep, avis });
  const r = (c: string): Reponse => ({ id: 'r', k: 'r', question: 'bca:2025:1', m: 'bca', se: 's', d: 1, c, h: '', rep: 'C' });
  it('type corrigé, message retiré, le reste gardé', () => {
    const avant = q('multiple', PLURIELS[0]!, 'AC', ['autre chose', ANNONCE_UNIQUE]);
    expect(signalements(typeCorrige(avant))).toEqual(['autre chose']);
    expect(typeCorrige(q('unique', PLURIELS[0]!, 'C'))).toEqual(q('multiple', PLURIELS[0]!, 'C'));
    expect(typeCorrige(q('multiple', SINGULIERS[8]!, 'C')).type).toBe('unique'); // « quels sont » n'était que dans l'histoire
  });
  it('rien d’autre ne change', () => {
    for (const x of [q('unique', SINGULIERS[0]!, 'C'), q('multiple', PLURIELS[2]!, 'AC'), q('patron', PLURIELS[0]!, 'C'), q('cause', PLURIELS[0]!, 'C'), q('multiple', SINGULIERS[0]!, 'AC', [ANNONCE_UNIQUE]), q('multiple', 'laquelle correspond au terrier ?', 'D')]) expect(typeCorrige(x)).toBe(x);
  });
  it('base déjà remplie : corrigée à l’ouverture, sans relecture, et mes notes suivent', async () => {
    const m = await monde({ fichiers: [fichier('s', 'inventé')], pdf: {} }), vieille = q('unique', PLURIELS[0]!, 'C');
    await m.base.ecrire([{ store: 'questions', put: vieille as never }]);
    await m.annales.recharger();
    const lue = m.annales.question(vieille.id)!, moi = r('BC');
    expect(lue).toEqual({ ...vieille, type: 'multiple' });
    expect([pointsDe(vieille, moi), pointsDe(lue, moi), pointsDe(lue, r('C'))]).toEqual([0, 4, 5]);
    expect(etatDocument([lue], new Map([[lue.id, [moi]]]), new Map([[lue.id, moi]]), 20).note).toBe(16);
    expect((await m.base.lireTout('questions'))[0]).toEqual(vieille); // rien de réécrit
  });
});
