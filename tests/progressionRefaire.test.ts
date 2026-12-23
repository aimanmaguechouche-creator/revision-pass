// « Refaire les flashcards » (décision du 23/12/2026) : la progression suit la carte seulement si la question et la réponse sont presque les
// mêmes ; dans le doute, elle repart de zéro. Textes fictifs.
import { describe, expect, it } from 'vitest';
import { associer, type Carte } from '../src/domain/flashcards';

const c = (id: string, recto: string, verso: string): Carte => ({ id, recto, verso }) as Carte;
const suit = (a: [string, string], n: [string, string]): boolean => associer([c('a', ...a)], [c('n', ...n)]).has('n');

describe('presque la même question et la même réponse', () => {
  it.each<[string, [string, string], [string, string]]>([
    ['identiques', ['Où se fait la synthèse de la zétaprotéine ?', 'Dans le noyau'], ['Où se fait la synthèse de la zétaprotéine ?', 'Dans le noyau']],
    ['majuscules, accents, ponctuation, pluriel', ['Où se fait la synthèse des zétaprotéines ?', 'Dans les noyaux.'], ['Ou se fait la synthèse de la Zétaprotéine', '- dans le noyau']],
    ['petits mots et tournure de la question', ['Quel est le rôle principal de l\'enzyme zêta ?', 'Couper la liaison alpha'], ['Donner le rôle principal de l’enzyme zêta', 'Elle coupe la liaison alpha'.replace('coupe', 'couper')]],
    ['un mot ajouté', ['Rôle de l\'enzyme zêta ?', 'Coupe la liaison alpha du substrat'], ['Rôle de l\'enzyme zêta ?', 'Coupe la liaison alpha du substrat membranaire']],
    ['tirets de liste et traits d\'union', ['Étapes de la zêta-réaction ?', '- phase demi-alpha\n- phase bêta'], ['Étapes de la zêta réaction ?', '• phase demi-alpha\n• phase bêta']],
    ['même formule, espaces à part', ['Formule de la zêta ?', '$Z = \\frac{a}{b}$, si b non nul'], ['Formule de la zêta ?', '$Z=\\frac{a}{b}$ si b non nul']],
  ])('%s : la progression suit', (_n, a, n) => expect(suit(a, n)).toBe(true));

  it.each<[string, [string, string], [string, string]]>([
    ['un seul mot remplacé par un autre dans une longue réponse', ['Effet de zêta ?', 'augmente la pression, la fréquence, le débit, la résistance, le volume et la température'], ['Effet de zêta ?', 'diminue la pression, la fréquence, le débit, la résistance, le volume et la température']],
    ['une lettre', ['Carence en vitamine C : quel signe ?', 'Signe fictif du genou'], ['Carence en vitamine D : quel signe ?', 'Signe fictif du genou']],
    ['une lettre qui ressemble à un petit mot', ['Récepteur de type A : quel effet ?', 'Effet fictif'], ['Récepteur de type B : quel effet ?', 'Effet fictif']],
    ['un nombre', ['Combien de zêtas ?', '12 paires'], ['Combien de zêtas ?', '13 paires']],
    ['un exposant', ['Quel ion ?', 'Ca²⁺'], ['Quel ion ?', 'Ca³⁺']],
    ['un signe', ['Effet sur Na ?', 'Entrée de Na+ dans la cellule'], ['Effet sur Na ?', 'Entrée de Na dans la cellule']],
    ['une flèche', ['Effet de zêta ?', '↑ débit'], ['Effet de zêta ?', '↓ débit']],
    ['une négation', ['La zêta traverse-t-elle la membrane ?', 'Elle traverse la membrane basale'], ['La zêta traverse-t-elle la membrane ?', 'Elle ne traverse pas la membrane basale']],
    ['un sens', ['Où il y a le plus de zêta ?', 'Plus dans le noyau'], ['Où il y a le plus de zêta ?', 'Moins dans le noyau']],
    ['une formule', ['Formule de la zêta ?', '$Z = \\frac{a}{b}$'], ['Formule de la zêta ?', '$Z = \\frac{b}{a}$']],
    // Trouvés par le relecteur le 23/12/2026 : l'ordre des mots et certains signes n'étaient pas comparés.
    ['question inversée', ['Que fait la zêta kinase sur la protéine alpha ?', 'La zêta kinase phosphoryle la protéine alpha'], ['Que fait la protéine alpha sur la zêta kinase ?', 'La zêta kinase phosphoryle la protéine alpha']],
    ['réponse inversée', ['Quelle action fictive ?', 'La zêta phosphoryle alpha'], ['Quelle action fictive ?', 'Alpha phosphoryle la zêta']],
    ['nombres échangés', ['Combien de zêtas et d\'alphas ?', '3 zêtas sortent, 2 alphas entrent'], ['Combien de zêtas et d\'alphas ?', '2 zêtas sortent, 3 alphas entrent']],
    ['une division devenue une multiplication', ['Formule de la zêta ?', 'z = a/b'], ['Formule de la zêta ?', 'z = a*b']],
    ['une charge négative au clavier', ['Effet sur l\'ion zêta ?', 'Entrée de Zt- dans la cellule'], ['Effet sur l\'ion zêta ?', 'Entrée de Zt dans la cellule']],
    ['un lieu', ['Où est la zêta ?', 'Sur la face interne de la membrane basale'], ['Où est la zêta ?', 'Sous la face interne de la membrane basale']],
    ['même question, réponse bien plus complète', ['Rôle de zêta ?', 'Coupe alpha'], ['Rôle de zêta ?', 'Coupe alpha, allonge bêta, transporte gamma']],
    ['même réponse, autre question', ['Origine du tissu alpha ?', 'Feuillet fictif'], ['Origine du tissu bêta ?', 'Feuillet fictif']],
  ])('%s : elle repart de zéro', (_n, a, n) => expect(suit(a, n)).toBe(false));

  it('une ancienne carte ne donne sa progression qu\'à une seule nouvelle, la plus proche', () => {
    const r = associer([c('a1', 'Rôle de l\'enzyme zêta ?', 'Coupe la liaison alpha du substrat')], [c('n1', 'Rôle de l\'enzyme zêta ?', 'Coupe la liaison alpha du substrat membranaire'), c('n2', 'Rôle de l\'enzyme zêta ?', 'Coupe la liaison alpha du substrat')]);
    expect([...r]).toEqual([['n2', 'a1']]);
  });
});
