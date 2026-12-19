import { describe, expect, it } from 'vitest';
import {
  attenteAvantEssai, classerErreur, doitRenouveler, estDossierS1, idDossierDepuisLien, jetonUtilisable, lireRetourRedirection,
  jetonStockeValable, lireJetonStocke, memeCompte, renouvellerAuAppui, type ContexteAppui,
} from '../src/domain/google';

const MIN = 60_000;
const base: ContexteAppui = {
  etat: 'connecte', expirationMs: 1_000_000 + 5 * MIN, maintenantMs: 1_000_000, compteLie: true, clientPret: true, methode: 'fenetre',
  enLigne: true, activiteEnCours: false, echecRecent: false, boutonGeste: false,
};

describe('renouvellement du jeton', () => {
  it('seulement quand il reste moins de 10 minutes, ou sans jeton', () => {
    expect(doitRenouveler(null, 0)).toBe(true);
    expect(doitRenouveler(9 * MIN, 0)).toBe(true);
    expect(doitRenouveler(10 * MIN, 0)).toBe(false);
    expect(doitRenouveler(50 * MIN, 0)).toBe(false);
  });
  it('un appui ordinaire renouvelle quand il reste moins de 10 minutes', () => expect(renouvellerAuAppui(base)).toBe(true));
  it('pas de renouvellement : jeton frais', () => expect(renouvellerAuAppui({ ...base, expirationMs: base.maintenantMs + 50 * MIN })).toBe(false));
  it.each([
    ['bouton qui a besoin du geste', { boutonGeste: true }],
    ['examen ou trait d\'Apple Pencil en cours', { activiteEnCours: true }],
    ['hors connexion', { enLigne: false }],
    ['après un échec', { echecRecent: true }],
    ['aucun compte lié', { compteLie: false }],
    ['script Google pas prêt', { clientPret: false }],
    ['mauvais compte', { etat: 'mauvais-compte' as const }],
    ['méthode par redirection', { methode: 'redirection' as const }],
  ])('pas de renouvellement : %s', (_nom, ecart) => expect(renouvellerAuAppui({ ...base, ...ecart })).toBe(false));
  it('un jeton expiré ou d\'un mauvais compte n\'est jamais utilisable', () => {
    expect(jetonUtilisable('connecte', 10, 5)).toBe(true);
    expect(jetonUtilisable('connecte', 5, 5)).toBe(false);
    expect(jetonUtilisable('mauvais-compte', 10, 5)).toBe(false);
    expect(jetonUtilisable('expiree', 10, 5)).toBe(false);
    expect(jetonUtilisable('connecte', null, 5)).toBe(false);
  });
});

describe('compte lié', () => {
  it('se reconnaît à l\'identifiant, pas à l\'adresse', () => {
    expect(memeCompte({ email: 'a@x.fr', permissionId: '1' }, { email: 'autre@x.fr', permissionId: '1' })).toBe(true);
    expect(memeCompte({ email: 'a@x.fr', permissionId: '1' }, { email: 'a@x.fr', permissionId: '2' })).toBe(false);
  });
});

describe('erreurs de Google', () => {
  it('401 : session ; 429, 5xx, réseau, 403 de quota : passagère ; le reste : définitive', () => {
    expect(classerErreur(401)).toBe('session');
    for (const s of [0, 429, 500, 503]) expect(classerErreur(s)).toBe('passagere');
    expect(classerErreur(403, 'User Rate Limit Exceeded')).toBe('passagere');
    expect(classerErreur(403, 'insufficientPermissions')).toBe('definitive');
    expect(classerErreur(404)).toBe('definitive');
  });
  it('attente croissante', () => expect([0, 1, 2].map(attenteAvantEssai)).toEqual([1000, 2000, 4000]));
});

describe('lien de dossier', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUv';
  it.each([
    [`https://drive.google.com/drive/folders/${id}`],
    [`https://drive.google.com/drive/folders/${id}?usp=sharing`],
    [`https://drive.google.com/drive/u/1/folders/${id}`],
    [`https://drive.google.com/open?id=${id}`],
    [`  ${id}  `],
  ])('reconnaît %s', (lien) => expect(idDossierDepuisLien(lien)).toBe(id));
  it.each([[''], ['bonjour'], ['https://exemple.com/folders/' + id], [`https://drive.google.com/file/d/${id}/view`], ['https://drive.google.com/drive/folders/']])(
    'refuse %s', (lien) => expect(idDossierDepuisLien(lien)).toBeNull());
});

describe('retour de la connexion par redirection', () => {
  it('lit le jeton quand state correspond', () => {
    expect(lireRetourRedirection('#access_token=ya&expires_in=3599&state=s1&token_type=Bearer', 's1')).toEqual({ type: 'jeton', jeton: 'ya', dureeS: 3599 });
  });
  it('refuse un state différent ou absent', () => {
    expect(lireRetourRedirection('#access_token=ya&state=autre', 's1').type).toBe('refus');
    expect(lireRetourRedirection('#access_token=ya&state=s1', null).type).toBe('refus');
  });
  it('signale une erreur de Google, et ignore une ancre de navigation', () => {
    expect(lireRetourRedirection('#error=access_denied&state=s1', 's1').type).toBe('refus');
    expect(lireRetourRedirection('#/cours', 's1')).toEqual({ type: 'aucun' });
  });
});

describe('semestre 1', () => {
  it('ignore les dossiers S1', () => {
    expect(['S1', ' s1 ', 'Semestre 1'].every(estDossierS1)).toBe(true);
    expect(['S2', 'S10', 'Cours S1 actu'].some(estDossierS1)).toBe(false);
  });
});

describe('jeton gardé entre deux ouvertures (décision de l\'utilisateur : sa seule heure de vie)', () => {
  const t0 = 5_000_000;
  const stocke = { jeton: 'tok', expiration: t0 + 50 * MIN, permissionId: 'P1', clientId: 'C1' };
  const compte = { email: 'moi@gmail.com', permissionId: 'P1' };
  it('repris seulement pour le même compte et le même identifiant client, encore valable', () => {
    expect(jetonStockeValable(stocke, compte, 'C1', t0)).toBe(true);
    expect(jetonStockeValable(stocke, { ...compte, permissionId: 'P2' }, 'C1', t0)).toBe(false); // autre compte
    expect(jetonStockeValable(stocke, compte, 'C2', t0)).toBe(false); // autre identifiant client
    expect(jetonStockeValable(stocke, null, 'C1', t0)).toBe(false); // aucun compte lié
    expect(jetonStockeValable(null, compte, 'C1', t0)).toBe(false);
  });
  it('jamais repris quand il est expiré ou sur le point de l\'être', () => {
    expect(jetonStockeValable(stocke, compte, 'C1', t0 + 50 * MIN)).toBe(false);
    expect(jetonStockeValable(stocke, compte, 'C1', t0 + 49.5 * MIN)).toBe(false); // moins d'une minute
    expect(jetonStockeValable(stocke, compte, 'C1', t0 + 60 * MIN)).toBe(false);
  });
  it('un contenu abîmé ou incomplet est ignoré', () => {
    expect(lireJetonStocke(null)).toBeNull();
    expect(lireJetonStocke('pas du json')).toBeNull();
    expect(lireJetonStocke(JSON.stringify({ jeton: 'x' }))).toBeNull();
    expect(lireJetonStocke(JSON.stringify({ ...stocke, jeton: '' }))).toBeNull();
    expect(lireJetonStocke(JSON.stringify(stocke))).toEqual(stocke);
  });
});
