import { afterEach, describe, expect, it } from 'vitest';
import { declarerTexteSensible, masquer, oublierTextesSensibles } from '../src/domain/masquage';

// Fausses clés construites à l'exécution : le garde-fou de commit refuse une vraie forme de clé dans le code.
const cleGemini = 'AIza' + 'x'.repeat(35);
const cleAuth = 'AQ.' + 'Ab3_d-E'.repeat(7) + 'x';
const jetonGoogle = 'ya29.' + 'a0Ab-c_d'.repeat(5);

describe('masquage du journal', () => {
  afterEach(() => oublierTextesSensibles());

  it('masque la clé Gemini', () => {
    const s = masquer(`échec avec ${cleGemini} sur l'appel`);
    expect(s).not.toContain(cleGemini);
    expect(s).toContain('[clé masquée]');
  });
  it('masque la clé Gemini au nouveau format d\'AI Studio (AQ.…)', () => {
    const s = masquer(`échec avec ${cleAuth}, puis key=${cleAuth} et "${cleAuth}"`);
    expect(s).not.toContain(cleAuth.slice(3));
    expect(s).toContain('[clé masquée]');
    expect(masquer('Fiche AQ. 3 : rien à masquer')).toBe('Fiche AQ. 3 : rien à masquer');
  });
  it('masque les jetons Google, y compris dans une adresse', () => {
    expect(masquer(`Authorization: Bearer ${jetonGoogle}`)).not.toContain(jetonGoogle);
    expect(masquer(`https://x.test/#access_token=${jetonGoogle}&state=1`)).not.toContain(jetonGoogle);
    expect(masquer(`jeton ${jetonGoogle}`)).toContain('[jeton masqué]');
  });
  it('masque les adresses e-mail et les liens Drive', () => {
    const s = masquer('compte prenom.nom@exemple.fr, fichier https://drive.google.com/file/d/1AbC/view?usp=sharing fin');
    expect(s).not.toContain('@exemple.fr');
    expect(s).not.toContain('drive.google.com');
    expect(s).toContain('fin');
    expect(masquer('https://docs.google.com/document/d/XYZ/edit')).toBe('[lien Drive masqué]');
  });
  it('masque tout texte envoyé à Gemini, même s\'il revient dans un message d\'erreur', () => {
    const texte = 'La mitose comporte quatre phases successives.';
    declarerTexteSensible(texte);
    const s = masquer(`Erreur 400 : « ${texte} » est invalide`);
    expect(s).not.toContain('mitose');
    expect(s).toContain('[texte masqué]');
  });
  it('ignore les textes trop courts et laisse le reste intact', () => {
    declarerTexteSensible('ok');
    expect(masquer('ok, tout va bien')).toBe('ok, tout va bien');
    expect(masquer('')).toBe('');
  });
});
