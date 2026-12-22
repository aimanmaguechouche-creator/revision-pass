// Règles de l'usage de Gemini (sections 2.2 et 2.4) : remise à zéro, seuil réservé, choix du modèle, erreur 429, préselection.
import { describe, expect, it } from 'vitest';
import { analyser429, appelsPourUnCours, choisirModele, estCleGemini, heureParis, jourQuota, prochaineRemiseAZero, seuilReserve, type DemandeModele } from '../src/domain/gemini';
import { deplacer, lireReglagesGemini, preselectionner, reglagesGeminiParDefaut } from '../src/domain/modeles';

describe('remise à zéro du quota : minuit heure du Pacifique', () => {
  const remise = (iso: string) => heureParis(prochaineRemiseAZero(Date.parse(iso)));
  it('9 h à Paris d\'ordinaire, 8 h quand les changements d\'heure sont décalés (15 au 27 mars 2027)', () => {
    expect(remise('2027-01-12T12:00:00Z')).toBe('09 h 00');
    expect(remise('2027-03-13T12:00:00Z')).toBe('09 h 00'); // remise du 14 mars : encore 9 h
    for (let j = 14; j <= 26; j++) expect(remise(`2027-03-${String(j).padStart(2, '0')}T12:00:00Z`), `remise du ${j + 1} mars`).toBe('08 h 00');
    expect(remise('2027-03-27T12:00:00Z')).toBe('09 h 00'); // remise du 28 mars : de nouveau 9 h
    expect(remise('2026-10-26T12:00:00Z')).toBe('08 h 00'); // fin octobre : décalage d'une semaine aussi
    expect(remise('2026-11-02T12:00:00Z')).toBe('09 h 00');
  });
  it('le jour du quota change à la remise à zéro', () => {
    expect(jourQuota(Date.parse('2027-01-12T07:59:00Z'))).toBe('2027-01-11');
    expect(jourQuota(Date.parse('2027-01-12T08:00:00Z'))).toBe('2027-01-12');
  });
});

describe('budget du jour (seuil réservé)', () => {
  const cours = (n: number) => Array.from({ length: n }, () => ({ pages: 10, cartesPretes: false }));
  const base = (reste: number, seuil: number): DemandeModele => ({
    classement: [{ id: 'h', niveau: 1 }, { id: 'y', niveau: 1 }, { id: 'f', niveau: 2 }, { id: 'l', niveau: 3 }],
    limites: { h: { parMinute: 5, jetonsMinute: null, parJour: 20 }, y: { parMinute: 5, jetonsMinute: null, parJour: 20 }, f: { parMinute: 5, jetonsMinute: null, parJour: 20 }, l: { parMinute: 15, jetonsMinute: null, parJour: 500 } },
    quota: { utilises: { h: 20, y: 20 - reste }, epuises: [] }, depart: 1, tache: 'carnet', cout: 1, seuil, priorite: 4,
  });
  it('4 cours aujourd\'hui sans cartes + 4 demain (podcast) + marge = 18', () => {
    expect(seuilReserve({ aujourdhui: cours(4), demainNonPrets: 4, podcast: true, marge: 2 }).seuil).toBe(18);
  });
  it('avec 19 appels restants une entrée du carnet reste au niveau 1 ; avec 18 elle passe au niveau 2', () => {
    expect(choisirModele(base(19, 18))).toMatchObject({ modele: 'y', niveau: 1 });
    expect(choisirModele(base(18, 18))).toMatchObject({ modele: 'f', niveau: 2 });
  });
  it('un jour à 1 cours (3 + 1 + 2 = 6) avec 20 appels restants : niveau 1', () => {
    const s = seuilReserve({ aujourdhui: cours(1), demainNonPrets: 1, podcast: true, marge: 2 }).seuil;
    expect(s).toBe(6);
    expect(choisirModele(base(20, s))).toMatchObject({ niveau: 1 });
  });
  it('emploi du temps absent ou tableau vide : 6 par défaut, et le site le dit ; fiche longue : une écriture par tranche de 20 pages, une relecture par tranche de 40, plus 1', () => {
    expect(seuilReserve({ aujourdhui: null, demainNonPrets: null, podcast: false, marge: 2 })).toEqual({ seuil: 6, parDefaut: true });
    expect(seuilReserve({ aujourdhui: [{ pages: 31, cartesPretes: false }, { pages: 8, cartesPretes: true }], demainNonPrets: 3, podcast: false, marge: 2 }).seuil).toBe(4 + 2);
    expect([4, 20, 21, 50].map(appelsPourUnCours)).toEqual([3, 3, 4, 6]);
  });
});

describe('choix du modèle : le meilleur d\'abord, puis par ordre décroissant', () => {
  const d = (o: Partial<DemandeModele> = {}): DemandeModele => ({
    classement: [{ id: 'h', niveau: 1 }, { id: 'y', niveau: 1 }, { id: 'f', niveau: 2 }, { id: 'l1', niveau: 3 }, { id: 'l2', niveau: 3 }],
    limites: { h: { parMinute: 5, jetonsMinute: null, parJour: 20 }, y: { parMinute: 5, jetonsMinute: null, parJour: 20 }, f: { parMinute: 5, jetonsMinute: null, parJour: 20 }, l1: { parMinute: 15, jetonsMinute: null, parJour: 500 }, l2: { parMinute: 15, jetonsMinute: null, parJour: 500 } },
    quota: { utilises: {}, epuises: [] }, depart: 3, tache: 'lecture-page', cout: 1, seuil: 6, priorite: 4, ...o,
  });
  it('une lecture de page commence en bas (niveau 3) et descend le classement', () => {
    expect(choisirModele(d())).toMatchObject({ modele: 'l1' });
    expect(choisirModele(d({ quota: { utilises: { l1: 500 }, epuises: [] } }))).toMatchObject({ modele: 'l2' });
    expect(choisirModele(d({ quota: { utilises: {}, epuises: ['l1'] } }))).toMatchObject({ modele: 'l2' });
  });
  it('tout le bas épuisé : elle remonte vers un meilleur modèle qui a du quota (au-dessus du seuil pour le principal) ; sinon elle attend', () => {
    expect(choisirModele(d({ quota: { utilises: {}, epuises: ['l1', 'l2'] } }))).toMatchObject({ modele: 'f' });
    expect(choisirModele(d({ quota: { utilises: { f: 20 }, epuises: ['l1', 'l2'] } }))).toMatchObject({ modele: 'y', niveau: 1 });
    expect(choisirModele(d({ quota: { utilises: { f: 20, h: 20, y: 14 }, epuises: ['l1', 'l2'] } }))).toEqual({ attendre: true }); // 6 restants = seuil
  });
  it('les flashcards (réservées) partent du principal même sous le seuil, puis descendent', () => {
    expect(choisirModele(d({ tache: 'flashcards', depart: 1, quota: { utilises: { h: 20, y: 19 }, epuises: [] } }))).toMatchObject({ modele: 'y' });
    expect(choisirModele(d({ tache: 'flashcards', depart: 1, quota: { utilises: { h: 20, y: 20 }, epuises: [] } }))).toMatchObject({ modele: 'f', niveau: 2 });
  });
  it('clé de secours : priorités 1 et 2 qui partent du niveau 1, principal épuisé, avant de descendre, dans la limite du plafond', () => {
    const epuise = { utilises: { h: 20, y: 20 }, epuises: [] };
    expect(choisirModele(d({ tache: 'flashcards', depart: 1, priorite: 2, quota: epuise, secours: { disponible: true, resteBudget: true } }))).toEqual({ modele: 'h', cle: 'secours', niveau: 1 });
    expect(choisirModele(d({ tache: 'flashcards', depart: 1, priorite: 2, quota: epuise, secours: { disponible: true, resteBudget: false } }))).toMatchObject({ modele: 'f', cle: 'normale' });
    expect(choisirModele(d({ tache: 'flashcards', depart: 1, priorite: 4, quota: epuise, secours: { disponible: true, resteBudget: true } }))).toMatchObject({ cle: 'normale' });
    expect(choisirModele(d({ priorite: 1, quota: epuise, secours: { disponible: true, resteBudget: true } }))).toMatchObject({ cle: 'normale', modele: 'l1' }); // ne part pas du niveau 1
  });
  it('aucun modèle réglé : attendre', () => {
    expect(choisirModele(d({ classement: [] }))).toEqual({ attendre: true });
  });
});

describe('erreur 429 de Gemini', () => {
  it('limite par jour ou par minute, et attente indiquée par Google', () => {
    const corps = (quotaId: string, retry?: string) => JSON.stringify({ error: { code: 429, details: [
      { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
      ...(retry ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: retry }] : []),
    ] } });
    expect(analyser429(corps('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '20s'))).toEqual({ limite: 'jour', attenteMs: 20_000 });
    expect(analyser429(corps('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '37.5s'))).toEqual({ limite: 'minute', attenteMs: 37_500 });
    expect(analyser429('pas du json')).toEqual({ limite: 'minute', attenteMs: null });
  });
});

describe('réglages des modèles', () => {
  const dispo = [
    { id: 'gemini-4-hydrogen', nom: 'Gemini 4 Hydrogen', methodes: ['generateContent'] },
    { id: 'gemini-helium-001', nom: 'Gemini Helium', methodes: ['generateContent'] },
    { id: 'gemini-3.5-flash-lite', nom: 'Gemini 3.5 Flash-Lite', methodes: ['generateContent'] },
    { id: 'gemini-3.8-flash-tts', nom: 'Gemini 3.8 Flash TTS', methodes: ['generateContent'] },
  ];
  it('préselection dans l\'ordre du classement de qualité, limites préremplies ; un réglage déjà fait n\'est jamais écrasé', () => {
    const r = preselectionner(reglagesGeminiParDefaut(), dispo);
    expect(r.classement).toEqual([{ id: 'gemini-helium-001', niveau: 1 }, { id: 'gemini-4-hydrogen', niveau: 1 }, { id: 'gemini-3.5-flash-lite', niveau: 3 }]);
    expect(r.limites['gemini-3.5-flash-lite']?.parJour).toBe(500);
    expect(r.voix).toEqual(['gemini-3.8-flash-tts']);
    expect(r.verificateur.actif).toBe(false);
    const perso = { ...r, classement: [{ id: 'gemini-4-hydrogen', niveau: 1 as const }] };
    expect(preselectionner(perso, dispo).classement).toEqual(perso.classement);
  });
  it('lecture prudente d\'un réglage abîmé, et déplacement dans une liste', () => {
    expect(lireReglagesGemini(null)).toEqual(reglagesGeminiParDefaut());
    expect(lireReglagesGemini({ classement: [{ id: 'x', niveau: 9 }], marge: -1 }).classement).toEqual([]);
    expect(deplacer(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(deplacer(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});

describe('format de la clé Gemini', () => {
  // Fausses clés construites à l'exécution : jamais une forme de clé entière dans un fichier.
  const standard = 'AIza' + 'x'.repeat(35);
  const auth = 'AQ.' + 'Ab3_d-E'.repeat(7) + 'x';
  it('accepte l\'ancien format (AIza…) et le nouveau format d\'AI Studio (AQ.…), espaces autour ignorés', () => {
    expect(estCleGemini(standard)).toBe(true);
    expect(estCleGemini(auth)).toBe(true);
    expect(estCleGemini(`  ${auth}\n`)).toBe(true);
  });
  it('refuse ce qui n\'est pas une clé', () => {
    for (const v of ['', 'AIza', 'AQ.', 'AQ.court', 'aq.' + 'x'.repeat(40), 'AQ ' + 'x'.repeat(40), 'ya29.' + 'x'.repeat(40), standard + ' ' + standard, 'AQ.' + 'x'.repeat(40) + '<']) expect(estCleGemini(v), v).toBe(false);
  });
});
