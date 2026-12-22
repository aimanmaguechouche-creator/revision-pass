// Étoiles repérées par leur police, passages retirés (bleu barré), exposants, colonnes (sections 6.3 et 9.1). Textes fictifs.
import { describe, expect, it } from 'vitest';
import { estRetire, lireLegende, lisible, pageDepuisLecture, partDeLExtrait, preparerPages, type ElementTexte, type PageElements } from '../src/domain/texteFiche';

const el = (t: string, x: number, y: number, o: Partial<ElementTexte> = {}): ElementTexte => ({ t, x, y, l: t.length * 5, h: 11, police: 'BCDEEE+Calibri', ...o });
const W = { police: 'AAAAAM+Wingdings-Regular' };
const page = (elements: ElementTexte[], o: Partial<PageElements> = {}): PageElements => ({ elements: [el('Titre fictif', 50, 780), ...elements], traits: [], bleus: [], images: 0, ...o });
const LEGENDE = lireLegende(null);
const lire = (p: PageElements) => preparerPages([p], [1], LEGENDE)[0]!;

describe('étoiles', () => {
  it('le signe compte dans une police de symboles seulement : un « µ » de texte (µm) n\'est jamais une étoile', () => {
    const r = lire(page([el('taille de 5 µm', 50, 700), el('notion une', 50, 680), el('\uf0b5\uf0b5', 120, 680, W), el('notion deux', 50, 660), el('µ', 120, 660, W), el('µ', 200, 640)]));
    expect(r.notions.map((n) => [n.texte, n.etoiles])).toEqual([['notion une', 2], ['notion deux', 1]]);
    expect(r.lignes.join('\n')).toContain('notion une ⟦N1 ✪✪⟧');
  });
  it('étoiles écrites en plusieurs morceaux : une seule notion ; trois au plus', () => {
    expect(lire(page([el('notion', 50, 700), el('\uf0b5', 90, 700, W), el('\uf0b5', 98, 700, W), el('\uf0b5', 106, 700, W)])).notions).toMatchObject([{ etoiles: 3 }]);
  });
  it('plusieurs notions étoilées sur une ligne de tableau : chacune la sienne', () => {
    const r = lire(page([el('cellule a', 50, 700), el('\uf0b5', 100, 700, W), el('cellule b', 300, 700), el('\uf0b5\uf0b5', 350, 700, W)]));
    expect(r.notions.map((n) => [n.texte, n.etoiles])).toEqual([['cellule a', 1], ['cellule b', 2]]);
  });
  it('étoile seule sur sa ligne : elle porte sur le texte au-dessus', () => {
    expect(lire(page([el('fin de la phrase', 50, 700), el('\uf0b5', 60, 686, W)])).notions[0]!.texte).toBe('fin de la phrase');
  });
  it('étoile après un signe seul (formule en morceaux) : la notion prend le texte de la ligne, sinon celui du dessus', () => {
    const r = lire(page([el('vitesse v =', 50, 700), el('=', 200, 700), el('\uf0b5', 210, 700, W), el('nombre fictif', 50, 660), el('12, 2', 50, 640), el('\uf0b5', 80, 640, W)]));
    expect(r.notions.map((n) => n.texte)).toEqual(['vitesse v = | =', 'nombre fictif']);
  });
  it('même notion étoilée sur deux pages de même titre : deux clés, aucune des deux n\'est oubliée', () => {
    const p = (reste: string) => page([el('même', 50, 700), el('\uf0b5', 90, 700, W), el(reste, 50, 600)]);
    const r = preparerPages([p('contenu un'), p('contenu deux')], [1, 2], LEGENDE);
    expect(r.map((x) => x.notions.map((n) => n.texte))).toEqual([['même'], ['même']]); // ligne commune aux deux pages, mais étoilée : gardée
    expect(r[0]!.notions[0]!.cle).not.toBe(r[1]!.notions[0]!.cle);
    const lignes = (reste: string) => [{ texte: 'Titre', etoiles: 0, retire: false }, { texte: 'même', etoiles: 1, retire: false }, { texte: reste, etoiles: 0, retire: false }];
    expect(pageDepuisLecture(1, lignes('un'), 1).notions[0]!.cle).not.toBe(pageDepuisLecture(2, lignes('deux'), 2).notions[0]!.cle);
  });
  it('police Symbol (lettres grecques, « proportionnel à ») : jamais une étoile', () => {
    expect(lire(page([el('moyenne', 50, 700), el('\u03bc', 100, 700, { police: 'AAAAAB+SymbolMT' }), el('\uf0b5', 120, 700, { police: 'AAAAAB+SymbolMT' })])).notions).toEqual([]);
  });
  it('légende qui donne une écriture du signe : ses autres écritures connues comptent aussi', () => {
    const l = lireLegende([el('\u03bc', 50, 300, W), el('Notion tombée 1 fois au concours', 80, 300)]);
    expect(preparerPages([page([el('notion', 50, 700), el('\uf0b5', 90, 700, W)])], [1], l)[0]!.notions).toHaveLength(1);
  });
  it('deux notions au même texte sur une page gardent deux clés différentes', () => {
    const r = lire(page([el('même', 50, 700), el('\uf0b5', 90, 700, W), el('même', 50, 600), el('\uf0b5', 90, 600, W)]));
    expect(new Set(r.notions.map((n) => n.cle)).size).toBe(2);
  });
  it('légende de couverture : le signe donné fait foi ; légende sans signe lisible : à lire sur l\'image', () => {
    const l = lireLegende([el('\uf0ab', 50, 300, W), el('Notion tombée 1 fois au concours', 80, 300)]);
    expect([...l.signes]).toEqual(['\uf0ab']);
    expect(l.illisible).toBe(false);
    expect(lireLegende([el('Notion tombée 1 fois au concours', 80, 300)]).illisible).toBe(true);
    expect(lireLegende(null).illisible).toBe(false);
  });
});

describe('texte de la page', () => {
  it('bleu ET barré : retiré ; bleu seul (ajout) ou souligné : gardé', () => {
    const e = el('passage', 50, 700, { l: 40 });
    const bleu = { x0: 48, y0: 697, x1: 92, y1: 710 };
    const barre = { x0: 50, y0: 703, x1: 90, y1: 703.7 };
    expect(estRetire(e, { bleus: [bleu], traits: [barre] })).toBe(true);
    expect(estRetire(e, { bleus: [bleu], traits: [] })).toBe(false);
    expect(estRetire(e, { bleus: [], traits: [barre] })).toBe(false);
    expect(estRetire(e, { bleus: [bleu], traits: [{ ...barre, y0: 698, y1: 698.6 }] })).toBe(false);
    const r = lire(page([e, el('gardé', 50, 650)], { bleus: [bleu], traits: [barre] }));
    expect(r.lignes.join(' ')).not.toContain('passage');
    expect(r.retires).toEqual(['passage']);
  });
  it('étoile d\'un passage retiré : aucune notion', () => {
    const r = lire(page([el('retiré', 50, 700), el('\uf0b5', 85, 700, { ...W, l: 8 })], { bleus: [{ x0: 45, y0: 695, x1: 100, y1: 712 }], traits: [{ x0: 45, y0: 703, x1: 100, y1: 703.5 }] }));
    expect(r.notions).toEqual([]);
  });
  it('une puce « o » est enlevée, jamais la première lettre d\'un mot', () => {
    const r = lire(page([el('o muscle fictif', 50, 700), el('\uf0b5', 140, 700, W), el('oblique fictif', 50, 680), el('\uf0b5', 140, 680, W), el('▪ § point', 50, 660), el('\uf0b5', 140, 660, W)]));
    expect(r.notions.map((n) => n.texte)).toEqual(['muscle fictif', 'oblique fictif', 'point']);
  });
  it('exposants recollés, lettres grecques de la police Symbol lisibles, colonnes séparées', () => {
    const r = lire(page([el('10', 50, 700, { l: 11 }), el('3', 61, 705, { h: 7, l: 4 }), el('autre colonne', 300, 700)]));
    expect(r.lignes.join('\n')).toContain('10^{3} | autre colonne');
    expect(lisible('\uf061\uf044', 'SymbolMT')).toBe('αΔ');
  });
  it('page lue par Gemini : même forme, passages retirés à part', () => {
    const r = pageDepuisLecture(4, [{ texte: 'Titre', etoiles: 0, retire: false }, { texte: 'a | notion ✪', etoiles: 1, retire: false }, { texte: 'barré', etoiles: 3, retire: true }], 7);
    expect(r).toMatchObject({ page: 4, lignes: ['Titre', 'a | notion ⟦N7 ✪⟧'], retires: ['barré'] });
    expect(r.notions).toMatchObject([{ texte: 'notion', etoiles: 1, page: 4 }]);
  });
  it('part d\'un extrait retrouvée dans un texte, sans tenir compte des accents ni de la ponctuation', () => {
    expect(partDeLExtrait('L\'éxtrait, cité', 'un extrait cite ici : l')).toBe(1);
    expect(partDeLExtrait('', 'x')).toBe(0);
  });
});
