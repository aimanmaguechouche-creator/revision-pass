// Rubrique « Compte et Gemini » (section 13.2, clé et modèles Gemini) : clé, liste des modèles disponibles avec la clé,
// classement de qualité, niveau de départ des tâches, voix, conversation, vérificateur et dictée (désactivés par défaut),
// limites par modèle, compteur d'usage, seuil réservé, clé de secours.
import { estCleGemini, heureParis, jourQuota, NOMS_NIVEAUX, prochaineRemiseAZero, TACHES, usageDuJour, type Limites, type Niveau } from '../domain/gemini';
import { deplacer, genereDuContenu, type ModeleDispo } from '../domain/modeles';
import { chargerModeles, enregistrerCle, etatCours, modifierReglagesGemini, seuilDuJour, surChangementCours } from '../services/cours';
import { ErreurGemini } from '../services/gemini';
import { consigner } from '../services/journal';
import { EST_TEST } from '../services/version';
import { h, vider } from './dom';
import { ligneReglage } from './sauvegardes';

const bouton = (texte: string, f: () => void | Promise<unknown>, accent = false, attrs: Record<string, string> = {}): HTMLButtonElement => {
  const b = h('button', { class: accent ? 'bouton accent' : 'bouton', type: 'button', ...attrs }, texte);
  b.addEventListener('click', () => { void f(); });
  return b;
};
const nomModele = (id: string, dispo: ModeleDispo[]): string => dispo.find((m) => m.id === id)?.nom ?? id;

// Liste ordonnée modifiable (classement, voix, conversation) : monter, descendre, retirer, ajouter depuis les modèles disponibles.
function listeOrdonnee(ids: string[], dispo: ModeleDispo[], changer: (n: string[]) => void, extra?: (id: string, i: number) => Node | null): HTMLElement {
  const ol = h('ol', { class: 'liste-modeles' }, ...ids.map((id, i) => h('li', { 'data-modele': id },
    h('span', {}, nomModele(id, dispo)), extra?.(id, i) ?? null,
    bouton('↑', () => changer(deplacer(ids, i, -1)), false, { 'aria-label': `Monter ${id}` }),
    bouton('↓', () => changer(deplacer(ids, i, 1)), false, { 'aria-label': `Descendre ${id}` }),
    bouton('Retirer', () => changer(ids.filter((x) => x !== id))))));
  const restants = dispo.filter((m) => !ids.includes(m.id));
  if (!restants.length) return ol;
  const choix = h('select', { class: 'champ', 'aria-label': 'Modèle à ajouter' }, ...restants.map((m) => h('option', { value: m.id }, m.nom)));
  return h('div', {}, ol, h('div', { class: 'actions' }, choix, bouton('Ajouter', () => changer([...ids, choix.value]))));
}
const nombre = (v: number | null, label: string, surChange: (n: number | null) => void, pas = '1'): HTMLInputElement => {
  const x = h('input', { class: 'champ court', type: 'number', min: '0', step: pas, value: v === null ? '' : String(v), 'aria-label': label, placeholder: 'illimité' });
  x.addEventListener('change', () => surChange(x.value === '' ? null : Math.max(0, Number(x.value))));
  return x;
};

export function blocGemini(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-gemini', 'data-bloc': 'gemini' });
  let message = '';
  let chargement = false;
  const enregistrerR = (f: Parameters<typeof modifierReglagesGemini>[0]) => { void modifierReglagesGemini(f).catch((e) => { consigner('réglages Gemini', e); message = 'Réglage non enregistré : réessaie.'; dessiner(); }); };

  const dessiner = (): void => {
    vider(zone);
    const c = etatCours();
    const r = c.reglagesGemini;
    const dispo = c.modelesDispo;
    const texte = dispo.filter(genereDuContenu);

    // Clé Gemini
    const champ = h('input', { class: 'champ', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: c.aCle ? 'Clé enregistrée sur cet appareil' : 'AQ.…', 'aria-label': 'Clé Gemini' });
    const lien = h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Créer ou copier ma clé dans Google AI Studio');
    zone.append(ligneReglage('cle-gemini', h('div', {}, champ, h('div', { class: 'detail' }, lien)),
      bouton('Enregistrer la clé', async () => {
        const v = champ.value.trim();
        if (!estCleGemini(v)) { message = 'Ce n\'est pas une clé Gemini : elle commence par « AQ. » (ou « AIza » pour une ancienne clé). Copie-la en entier dans Google AI Studio.'; return dessiner(); }
        try {
          await enregistrerCle('normale', v);
          message = 'Clé enregistrée sur cet appareil. Chargement des modèles disponibles…';
          dessiner();
          await chargerModeles();
          message = 'Clé enregistrée. Modèles par défaut préselectionnés : vérifie le classement ci-dessous.';
        } catch (e) {
          message = e instanceof ErreurGemini || e instanceof Error ? e.message : 'Enregistrement impossible.';
        }
        dessiner();
      }, true),
      c.aCle ? bouton('Effacer la clé', async () => { await enregistrerCle('normale', null); message = 'Clé effacée de cet appareil.'; dessiner(); }) : null));
    if (message) zone.append(h('p', { class: 'message', role: 'status' }, message));

    // Modèles
    const charger = bouton(chargement ? 'Chargement…' : 'Recharger la liste des modèles', async () => {
      chargement = true;
      dessiner();
      try { await chargerModeles(); message = `${etatCours().modelesDispo.length} modèles disponibles avec ta clé.`; } catch (e) { message = e instanceof Error ? e.message : 'Liste indisponible.'; }
      chargement = false;
      dessiner();
    });
    charger.disabled = !c.aCle || chargement;
    const niveauDe = (id: string, i: number) => {
      const s = h('select', { class: 'champ', 'aria-label': `Niveau de ${id}` }, ...([1, 2, 3] as Niveau[]).map((n) => h('option', { value: String(n), selected: r.classement[i]!.niveau === n }, NOMS_NIVEAUX[n])));
      s.addEventListener('change', () => enregistrerR((x) => { x.classement[i]!.niveau = Number(s.value) as Niveau; }));
      return s;
    };
    const classement = listeOrdonnee(r.classement.map((m) => m.id), texte, (ids) => enregistrerR((x) => {
      x.classement = ids.map((id) => x.classement.find((m) => m.id === id) ?? { id, niveau: 3 as Niveau });
    }), niveauDe);
    const caseOpt = (actif: boolean, label: string, f: (v: boolean) => void) => {
      const x = h('input', { type: 'checkbox', checked: actif, 'aria-label': label });
      x.addEventListener('change', () => f(x.checked));
      return h('label', {}, x, ` ${label}`);
    };
    zone.append(ligneReglage('modeles-gemini', h('div', { class: 'modeles' },
      dispo.length ? null : h('p', { class: 'vide' }, c.aCle ? 'Liste des modèles pas encore chargée sur cet appareil.' : 'Saisis d\'abord ta clé Gemini.'),
      h('h4', {}, 'Texte : du meilleur au moins bon'), classement,
      h('h4', {}, 'Voix (podcast, cartes audio)'), listeOrdonnee(r.voix, dispo.filter((m) => /tts/i.test(m.id + m.nom)), (ids) => enregistrerR((x) => { x.voix = ids; })),
      h('h4', {}, 'Conversation (« Explique-le »)'), listeOrdonnee(r.conversation, dispo.filter((m) => /live/i.test(m.id + m.nom) || m.methodes.includes('bidiGenerateContent')), (ids) => enregistrerR((x) => { x.conversation = ids; })),
      h('h4', {}, 'Facultatifs, désactivés tant que leurs conditions de données ne sont pas vérifiées'),
      caseOpt(r.verificateur.actif, `Vérificateur (${r.verificateur.modeles.map((m) => nomModele(m, dispo)).join(', ') || 'aucun modèle trouvé'})`, (v) => enregistrerR((x) => { x.verificateur.actif = v; })),
      caseOpt(r.dictee.actif, `Dictée (${r.dictee.modele ? nomModele(r.dictee.modele, dispo) : 'aucun modèle trouvé'})`, (v) => enregistrerR((x) => { x.dictee.actif = v; })),
    ), charger));

    // Niveau de départ des tâches
    zone.append(ligneReglage('niveaux-taches', h('table', { class: 'tableau' }, h('tbody', {}, ...TACHES.map((t) => {
      const s = h('select', { class: 'champ', 'aria-label': `Niveau de départ : ${t.nom}` }, ...([1, 2, 3] as Niveau[]).map((n) => h('option', { value: String(n), selected: r.depart[t.id] === n }, NOMS_NIVEAUX[n])));
      s.addEventListener('change', () => enregistrerR((x) => { x.depart[t.id] = Number(s.value) as Niveau; }));
      return h('tr', {}, h('td', {}, t.nom), h('td', {}, s));
    })))));

    // Limites et compteur d'usage
    const maintenant = Date.now();
    const u = usageDuJour(c.usage, jourQuota(maintenant));
    const seuil = seuilDuJour();
    const tousModeles = [...new Set([...r.classement.map((m) => m.id), ...r.voix, ...r.conversation])];
    const lim = (id: string): Limites => r.limites[id] ?? { parMinute: null, jetonsMinute: null, parJour: null };
    const marge = nombre(r.marge, 'Marge de sécurité', (n) => enregistrerR((x) => { x.marge = n ?? 0; }));
    zone.append(ligneReglage('limites-gemini', h('div', {},
      h('p', { class: 'detail' }, `Prochaine remise à zéro du quota : ${heureParis(prochaineRemiseAZero(maintenant))} (minuit heure du Pacifique). Seuil réservé aujourd'hui : ${seuil.seuil} appels du modèle principal${seuil.parDefaut ? ' (6 par défaut : emploi du temps pas encore importé)' : ''}.`),
      h('label', {}, 'Marge de sécurité (appels) ', marge),
      EST_TEST ? h('label', {}, ' Version de test : appels par jour et par modèle au plus ', nombre(r.plafondTest, 'Plafond de la version de test', (n) => enregistrerR((x) => { x.plafondTest = n ?? 4; }))) : null,
      tousModeles.length ? h('table', { class: 'tableau' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Modèle'), h('th', {}, 'Par minute'), h('th', {}, 'Jetons / min'), h('th', {}, 'Par jour'), h('th', {}, 'Aujourd\'hui'), h('th', {}, 'Reste'))),
        h('tbody', {}, ...tousModeles.map((id) => {
          const l = lim(id);
          const m = u.parModele[id];
          const epuise = u.epuises.includes(id);
          const reste = epuise ? 0 : l.parJour === null ? null : Math.max(0, l.parJour - (m?.appels ?? 0));
          const maj = (champ: keyof Limites) => (n: number | null) => enregistrerR((x) => { x.limites[id] = { ...lim(id), [champ]: n }; });
          return h('tr', { 'data-usage': id },
            h('td', {}, nomModele(id, dispo)),
            h('td', {}, nombre(l.parMinute, `Par minute ${id}`, maj('parMinute'))),
            h('td', {}, nombre(l.jetonsMinute, `Jetons par minute ${id}`, maj('jetonsMinute'))),
            h('td', {}, nombre(l.parJour, `Par jour ${id}`, maj('parJour'))),
            h('td', {}, `${m?.appels ?? 0} appel${(m?.appels ?? 0) > 1 ? 's' : ''} · ${(m?.entree ?? 0) + (m?.sortie ?? 0)} jetons${m?.erreursQuota ? ` · ${m.erreursQuota} erreur(s) de quota` : ''}`),
            h('td', {}, epuise ? 'épuisé jusqu\'à la remise à zéro' : reste === null ? '—' : String(reste)));
        }))) : h('p', { class: 'vide' }, 'Aucun modèle choisi.'),
      u.historique.length ? h('p', { class: 'detail' }, `Jours précédents : ${u.historique.slice(-7).map((j) => `${j.jour.slice(5)} : ${j.appels} appels`).join(' · ')}`) : null)));

    // Clé de secours
    const secours = h('input', { class: 'champ', type: 'password', autocomplete: 'off', placeholder: c.aSecours ? 'Clé de secours enregistrée' : 'vide (facultative)', 'aria-label': 'Clé de secours' });
    const plafond = nombre(r.secours.plafondMensuel, 'Plafond mensuel en euros', (n) => enregistrerR((x) => { x.secours.plafondMensuel = n ?? 0; }), '0.5');
    const principal = r.classement.filter((m) => m.niveau === 1).map((m) => m.id);
    zone.append(ligneReglage('cle-secours', h('div', {},
      secours,
      h('label', {}, 'Plafond mensuel (€) ', plafond),
      h('p', { class: 'detail' }, `Dépense estimée ce mois-ci : ${u.secours.depense.toFixed(2)} €.`),
      ...principal.map((id) => {
        const t = r.secours.tarifs[id] ?? { entree: 0, sortie: 0 };
        const maj = (champ: 'entree' | 'sortie') => (n: number | null) => enregistrerR((x) => { x.secours.tarifs[id] = { ...t, [champ]: n ?? 0 }; });
        return h('div', { class: 'actions' }, h('span', {}, `Tarif de ${nomModele(id, dispo)} (€ par million de jetons) :`), nombre(t.entree, `Tarif entrée ${id}`, maj('entree'), '0.01'), nombre(t.sortie, `Tarif sortie ${id}`, maj('sortie'), '0.01'));
      })),
      bouton('Enregistrer', async () => {
        const v = secours.value.trim();
        if (v && !estCleGemini(v)) { message = 'Ce n\'est pas une clé Gemini : elle commence par « AQ. » (ou « AIza » pour une ancienne clé).'; return dessiner(); }
        if (v) { await enregistrerCle('secours', v); message = 'Clé de secours enregistrée sur cet appareil.'; dessiner(); }
      }),
      c.aSecours ? bouton('Effacer', async () => { await enregistrerCle('secours', null); message = 'Clé de secours effacée.'; dessiner(); }) : null));
  };
  dessiner();
  const a = surChangementCours(() => {
    const actif = document.activeElement;
    if (!zone.isConnected || (actif && zone.contains(actif) && (actif.tagName === 'INPUT' || actif.tagName === 'SELECT'))) return;
    dessiner();
  });
  return { element: zone, nettoyer: a };
}
