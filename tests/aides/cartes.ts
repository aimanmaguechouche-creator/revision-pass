// Cartes fictives pour les tests de la révision (étape 10).
import type { Carte } from '../../src/domain/flashcards';

export const carteDe = (id: string, plus: Partial<Carte> = {}): Carte => ({
  id, matiere: 'bca', chapitre: 1, partie: 1, etape: null, paquet: 'cours', recto: `Question fictive ${id} ?`, verso: `Réponse fictive ${id}`, detail: 1, etoiles: 0, notions: [],
  source: { fichier: 'f', md5: 'm', page: 2, edition: '2026-2027', extrait: '' }, etat: 'active', signe: null, raison: null, nouvelle: true, modele: 'm', niveauModele: 1, creee: Number(/\d+$/.exec(id)?.[0] ?? 0), modifiee: null, ...plus,
});
