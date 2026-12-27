// Rubrique « Compte et Gemini » (section 13.2, clé et modèles Gemini) : le panneau de la clé, les appels du jour, puis une petite fenêtre par sujet : clé, ordre des
// modèles (texte, voix, conversation, vérificateur et dictée désactivés par défaut), niveau de départ des tâches, limites par modèle, clé de secours.
import { appelsComptes, enPause, estCleGemini, heureParis, jourQuota, NOMS_NIVEAUX, prochaineRemiseAZero, TACHES, TEXTES_PANNE, usageDuJour, type Limites, type Niveau } from '../domain/gemini';
import { deplacer, genereDuContenu, nomModele, PLAFOND_TEST, type ModeleDispo } from '../domain/modeles';
import { chargerModeles, enregistrerCle, etatCours, modifierReglagesGemini, seuilDuJour, surChangementCours } from '../services/cours';
import { ErreurGemini } from '../services/gemini';
import { EST_TEST } from '../services/version';
import { bouton } from './bouton';
import { boutonFort, caseBouton, caseCommande, caseListe, casePas, corbeille, explication, faits, fenetreOuverte, fenetreReglage, groupe, interrupteur, montrerFenetre, panneau, remplacer, rien, surFenetre, tuile, valeursParDefaut } from './briques';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { icone } from './icones';
import { redessinPrudent } from './redessin';
import { enSavoirPlus, replierTexte } from './savoirPlus';

const LIMITE_MAX = 100_000_000;
const euros = (n: number): string => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const nomCourt = (nom: string): string => nom.split(/,| \(/)[0]!; // le début du nom d'une tâche ; le reste est derrière « Ce que contient chaque ligne »
const milliers = (n: number): string => n.toLocaleString('fr-FR');
// « Elle marche » n'est dit qu'après une vraie réponse de Google avec cette clé, depuis l'ouverture de l'app.
let verifiee: boolean | null = null;

// `changer` reçoit une fonction appliquée à la liste ENREGISTRÉE, jamais à celle affichée (qui peut être en retard d'un changement).
// Liste ordonnée modifiable (classement, voix, conversation) : une case par modèle, qui ouvre son détail (`vueModele`), et l'ajout depuis les modèles disponibles.
function listeOrdonnee(ids: string[], dispo: ModeleDispo[], changer: (f: (l: string[]) => string[]) => void, sous: (i: number) => string, ouvrir: (id: string) => void): HTMLElement {
  const lignes = ids.map((id, i) => caseListe({ nom: nomModele(id, dispo), sous: sous(i), attrs: { 'data-modele': id } }, () => ouvrir(id)));
  const restants = dispo.filter((m) => !ids.includes(m.id));
  const choix = h('select', { class: 'champ grand', 'aria-label': 'Modèle à ajouter' }, ...restants.map((m) => h('option', { value: m.id }, m.nom)));
  return h('div', { class: 'fen-liste' }, ...(lignes.length ? lignes : [rien('Aucun modèle.')]), restants.length ? h('div', { class: 'plage-date' }, choix, bouton('Ajouter', () => changer((l) => (l.includes(choix.value) ? l : [...l, choix.value])))) : null);
}

// Le détail d'un modèle : son niveau (textes seulement), sa place dans la liste, et « Retirer ».
function vueModele(id: string, ids: string[], dispo: ModeleDispo[], changer: (f: (l: string[]) => string[]) => void, niveau: Node | null): HTMLElement {
  const i = ids.indexOf(id);
  const aller = (nom: string, sens: 1 | -1, non: boolean): HTMLButtonElement => { const b = bouton('', () => changer((l) => deplacer(l, l.indexOf(id), sens)), 'icone', { 'aria-label': `${nom} ${id}`, disabled: non }); const x = icone('ChevronDown', 20); if (sens < 0) x.style.transform = 'rotate(180deg)'; b.append(x); return b; };
  return h('div', { class: 'fen-liste', 'data-detail-modele': id }, niveau ? caseCommande({ nom: 'Niveau', sous: 'quelles tâches commencent par lui' }, niveau) : null,
    caseCommande({ nom: 'Place dans la liste', sous: `${i + 1} sur ${ids.length}`, classe: 'modele' }, aller('Monter', -1, i === 0), aller('Descendre', 1, i === ids.length - 1)),
    caseCommande({ nom: 'Retirer de la liste', sous: 'tu pourras l\'ajouter de nouveau' }, corbeille(`Retirer ${id}`, `Retirer ${nomModele(id, dispo)} de la liste ? Tu pourras l'ajouter de nouveau.`, () => changer((l) => l.filter((x) => x !== id)), 'Retirer')));
}

export function blocGemini(remettre: () => Promise<boolean>): { element: HTMLElement; usage: HTMLElement; cases: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'zone-cases bloc-gemini', 'data-bloc': 'gemini' });
  const usage = h('div', { class: 'zone-cases', 'data-bloc': 'gemini-usage' });
  const cases = h('div', { class: 'zone-cases', 'data-bloc': 'gemini-cases' });
  let message = '';
  let chargement = false;
  let detail: string | null = null; // le modèle ouvert dans « Ordre des modèles » (« texte:… ») ou dans « Limites »
  const ouvrir = (cle: string | null): void => { detail = cle; dessiner(); };
  const plusTaches = { ouvert: false }, plusFacultatifs = { ouvert: false };
  const saisie = { cle: '', secours: '' }; // clés tapées mais pas encore enregistrées : gardées si la rubrique se redessine
  const etatDefaut = h('p', { class: 'message', role: 'status', 'data-etat-defaut': '' });
  const enregistrerR = (f: Parameters<typeof modifierReglagesGemini>[0]): Promise<boolean> => enregistrement(modifierReglagesGemini(f), 'réglages Gemini').then((ok) => { if (!ok) dessiner(); return ok; });
  const essayer = async (): Promise<string> => {
    chargement = true;
    dessiner();
    try { await chargerModeles(); verifiee = true; return ''; } catch (e) { verifiee = false; return e instanceof ErreurGemini || e instanceof Error ? e.message : 'Liste indisponible.'; } finally { chargement = false; }
  };
  const recharger = async (): Promise<void> => { message = ''; message = await essayer() || `${etatCours().modelesDispo.length} modèles disponibles avec ta clé.`; dessiner(); };

  const dessiner = (): void => {
    const c = etatCours();
    // Tant que les vrais réglages ne sont pas lus, rien n'est montré : des valeurs par défaut ici passeraient pour les miennes.
    if (!c.charge) {
      remplacer(usage); remplacer(cases);
      return remplacer(zone, h('p', { class: c.erreurCharge ? 'message alerte-texte' : 'vide', 'data-reglages-non-lus': '' }, c.erreurCharge ? 'Tes réglages n\'ont pas pu être lus sur cet appareil. Ferme puis rouvre l\'app ; rien n\'a été effacé.' : 'Lecture de tes réglages…'));
    }
    const r = c.reglagesGemini;
    const dispo = c.modelesDispo;
    const ouverte = fenetreOuverte();
    // Le message est là où je regarde : dans la fenêtre ouverte, sinon dans la page.
    const dire = (id: string | null): HTMLElement | null => (message && ouverte === id ? h('p', { class: 'message', role: 'status' }, message) : null);
    const charger = (texte: string, classe: string): HTMLButtonElement => { const b = bouton(chargement ? 'Chargement…' : texte, recharger, classe); b.disabled = !c.aCle || chargement; return b; };

    // Clé Gemini
    const champ = h('input', { class: 'champ grand', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: c.aCle ? 'Clé enregistrée sur cet appareil' : 'AQ.…', 'aria-label': 'Clé Gemini' });
    champ.value = saisie.cle;
    champ.addEventListener('input', () => { saisie.cle = champ.value; });
    const enregistrer = async (): Promise<void> => {
      const v = champ.value.trim();
      if (!estCleGemini(v)) { message = 'Ce n\'est pas une clé Gemini : elle commence par « AQ. » (ou « AIza » pour une ancienne clé). Copie-la en entier dans Google AI Studio.'; return dessiner(); }
      try { await enregistrerCle('normale', v); } catch (e) { message = e instanceof Error ? e.message : 'Enregistrement impossible.'; return dessiner(); }
      saisie.cle = '';
      verifiee = null;
      message = 'Clé enregistrée sur cet appareil. Chargement des modèles disponibles…';
      montrerFenetre(null);
      message = await essayer() || 'Clé enregistrée. Modèles par défaut préselectionnés : vérifie « Ordre des modèles ».';
      dessiner();
    };
    const [statut, bien] = !c.aCle ? ['Pas encore ajoutée', false] : chargement ? ['Essai en cours…', false] : verifiee === true ? ['Elle marche', true] : verifiee === false ? ['Le dernier essai a échoué', false] : ['Enregistrée sur cet iPad', false];
    remplacer(zone, h('section', { class: 'pan compte' }, tuile('Key', '#e9c06a'), h('h3', {}, 'Clé Gemini'), h('p', { class: `compte-statut${bien ? ' bien' : ''}`, 'data-etat-cle': c.aCle ? String(verifiee) : 'absente' }, statut),
      dire(null), c.noteModeles ? h('p', { class: 'message', role: 'status', 'data-note-modeles': '' }, c.noteModeles)
        : c.aCle && !r.classement.length ? h('p', { class: 'message alerte-texte', 'data-sans-modele': '' }, 'Aucun modèle choisi : Gemini ne peut rien faire. Connecté à Google, le site retrouve ton choix dans ta sauvegarde ; sinon, touche « Tester » pour présélectionner les modèles par défaut.') : null,
      h('div', { class: 'compte-actions' }, ...(c.aCle ? [charger('Tester', ''), bouton('Remplacer', () => montrerFenetre('cle-gemini'), '', { 'data-ouvre': 'cle-gemini' })] : [bouton('Ajouter ma clé', () => montrerFenetre('cle-gemini'), 'accent', { 'data-ouvre': 'cle-gemini' })]))),
    fenetreReglage({ id: 'cle-gemini', titre: 'Ma clé Gemini', contenu: [explication('cle-gemini'), champ, h('a', { class: 'lien-ligne', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Créer ou copier ma clé dans Google AI Studio'), dire('cle-gemini'),
      boutonFort('Enregistrer la clé', enregistrer), c.aCle ? bouton('Effacer la clé', async () => { await enregistrerCle('normale', null); verifiee = null; message = 'Clé effacée de cet appareil.'; montrerFenetre(null); dessiner(); }, 'large rouge') : null] }));

    // Appels du jour : une barre par modèle, remplie selon sa limite du jour.
    const maintenant = Date.now();
    const u = usageDuJour(c.usage, jourQuota(maintenant));
    const pauses = enPause(u, maintenant);
    const tousModeles = [...new Set([...r.classement.map((m) => m.id), ...r.voix, ...r.conversation, ...Object.keys(u.parModele)])]; // un modèle déjà utilisé aujourd'hui garde son compteur
    const lim = (id: string): Limites => r.limites[id] ?? { parMinute: null, jetonsMinute: null, parJour: null };
    const reste = (id: string): number | null => (u.epuises.includes(id) ? 0 : lim(id).parJour === null ? null : Math.max(0, lim(id).parJour! - appelsComptes(u.parModele[id])));
    const etatModele = (id: string): string => (u.epuises.includes(id) ? 'épuisé jusqu\'à la remise à zéro' : pauses[id] ? `mis de côté jusqu'à ${heureParis(pauses[id].jusqua)} (${TEXTES_PANNE[pauses[id].raison]})` : '');
    const barre = (id: string): HTMLElement => {
      const n = u.parModele[id]?.appels ?? 0, max = lim(id).parJour, part = u.epuises.includes(id) ? 100 : max ? Math.min(100, (100 * appelsComptes(u.parModele[id])) / max) : 0;
      const rates = u.parModele[id]?.echecs ?? 0, etat = etatModele(id);
      return h('div', { class: 'usage', 'data-usage': id }, h('span', {}, nomModele(id, dispo)), h('div', { 'aria-hidden': 'true' }, h('i', { style: `width: ${part.toFixed(1)}%` })), h('b', {}, `${n} appel${n > 1 ? 's' : ''}`), rates || etat ? h('small', {}, rates ? h('span', { class: 'alerte-texte' }, ` dont ${rates} en échec`) : null, etat ? h('span', { class: 'avis-texte' }, `${rates ? ',' : ''} ${etat}`) : null) : null);
    };
    const montres = tousModeles.filter((id) => r.classement.some((m) => m.id === id) || u.parModele[id]);
    remplacer(usage, panneau('Gemini aujourd\'hui', null, ...(montres.length ? montres.map(barre) : [rien(c.aCle ? 'Aucun modèle choisi.' : 'Ajoute d\'abord ta clé Gemini.')])));

    // Ordre des modèles
    const texte = dispo.filter(genereDuContenu);
    const niveauDe = (id: string, i: number): HTMLElement => {
      const s = h('select', { class: 'champ grand', 'aria-label': `Niveau de ${id}` }, ...([1, 2, 3] as Niveau[]).map((n) => h('option', { value: String(n), selected: r.classement[i]!.niveau === n }, NOMS_NIVEAUX[n])));
      s.addEventListener('change', () => { void enregistrerR((x) => { const m = x.classement.find((y) => y.id === id); if (m) m.niveau = Number(s.value) as Niveau; }); });
      return s;
    };
    const facultatif = (nom: string, noms: string[], actif: boolean, f: (v: boolean) => Promise<boolean>): HTMLElement => caseCommande({ nom, sous: noms.length ? `${noms[0]}${noms.length > 1 ? ` et ${pluriel(noms.length - 1, 'autre')}` : ''}` : 'aucun modèle trouvé' }, interrupteur(`${nom} (${noms.join(', ') || 'aucun modèle trouvé'})`, actif, f));
    const verificateurs = r.verificateur.modeles.map((m) => nomModele(m, dispo));
    // Les trois listes : ce qu'elles proposent, et comment les changer.
    const listes: { cle: string; titre: string; ids: string[]; dispo: ModeleDispo[]; changer: (f: (l: string[]) => string[]) => void; sous: (i: number) => string }[] = [
      { cle: 'texte', titre: 'Texte : du meilleur au moins bon', ids: r.classement.map((m) => m.id), dispo: texte, sous: (i) => NOMS_NIVEAUX[r.classement[i]!.niveau], changer: (f) => { void enregistrerR((x) => {
        x.classement = f(x.classement.map((m) => m.id)).map((id) => x.classement.find((m) => m.id === id) ?? { id, niveau: 3 as Niveau });
      }); } },
      { cle: 'voix', titre: 'Voix (podcast, cartes audio)', ids: r.voix, dispo: dispo.filter((m) => /tts/i.test(m.id + m.nom)), sous: (i) => (i ? 'ensuite' : 'le premier essayé'), changer: (f) => { void enregistrerR((x) => { x.voix = f(x.voix); }); } },
      { cle: 'conversation', titre: 'Conversation (« Explique-le »)', ids: r.conversation, dispo: dispo.filter((m) => /live/i.test(m.id + m.nom) || m.methodes.includes('bidiGenerateContent')), sous: (i) => (i ? 'ensuite' : 'le premier essayé'), changer: (f) => { void enregistrerR((x) => { x.conversation = f(x.conversation); }); } },
    ];
    const retour = { retour: () => ouvrir(null), fermer: () => ouvrir(null) };
    const choisie = ouverte === 'modeles-gemini' && detail ? listes.find((l) => detail!.startsWith(`${l.cle}:`) && l.ids.includes(detail!.slice(l.cle.length + 1))) : undefined;
    const idChoisi = choisie ? detail!.slice(choisie.cle.length + 1) : '';
    const ordre = choisie ? fenetreReglage({ id: 'modeles-gemini', titre: nomModele(idChoisi, dispo), ...retour, contenu: [dire('modeles-gemini'), vueModele(idChoisi, choisie.ids, dispo, choisie.changer, choisie.cle === 'texte' ? niveauDe(idChoisi, choisie.ids.indexOf(idChoisi)) : null)] })
      : fenetreReglage({ id: 'modeles-gemini', titre: 'Ordre des modèles', contenu: [explication('modeles-gemini', 'Le site essaie le premier, puis descend dans la liste.'), dire('modeles-gemini'),
        dispo.length ? null : rien(c.aCle ? 'Liste des modèles pas encore chargée sur cet appareil.' : 'Saisis d\'abord ta clé Gemini.'),
        ...listes.map((l) => groupe(l.titre, listeOrdonnee(l.ids, l.dispo, l.changer, l.sous, (id) => ouvrir(`${l.cle}:${id}`)))),
        groupe('Facultatifs', h('p', { class: 'detail' }, 'Désactivés tant que leurs conditions de données ne sont pas vérifiées.'), h('div', { class: 'fen-liste' },
          facultatif('Vérificateur', verificateurs, r.verificateur.actif, (v) => enregistrerR((x) => { x.verificateur.actif = v; })),
          facultatif('Dictée', r.dictee.modele ? [nomModele(r.dictee.modele, dispo)] : [], r.dictee.actif, (v) => enregistrerR((x) => { x.dictee.actif = v; }))),
          verificateurs.length > 1 ? enSavoirPlus(plusFacultatifs, `Vérificateur, dans l'ordre : ${verificateurs.join(', ')}.`) : null),
        charger('Recharger la liste des modèles', 'large')] });

    // Niveau de départ des tâches
    const niveaux = fenetreReglage({ id: 'niveaux-taches', titre: 'Niveaux par tâche', contenu: [explication('niveaux-taches'), h('div', { class: 'fen-liste' }, ...TACHES.map((t) => {
      const s = h('select', { class: 'champ grand', 'aria-label': `Niveau de départ : ${t.nom}` }, ...([1, 2, 3] as Niveau[]).map((n) => h('option', { value: String(n), selected: r.depart[t.id] === n }, NOMS_NIVEAUX[n])));
      s.addEventListener('change', () => { void enregistrerR((x) => { x.depart[t.id] = Number(s.value) as Niveau; }); });
      return caseCommande({ nom: nomCourt(t.nom), attrs: { 'data-tache': t.id } }, s);
    })), replierTexte('Ce que contient chaque ligne', plusTaches, faits(TACHES.filter((t) => t.nom !== nomCourt(t.nom)).map((t) => [nomCourt(t.nom), t.nom])))] });

    // Limites et compteurs
    const seuil = seuilDuJour();
    const limite = (id: string, titre: string, nom: string, champL: keyof Limites, cran: number): HTMLElement => casePas({ nom: titre }, { nom: `${nom} ${id}`, valeur: lim(id)[champL], min: 0, max: LIMITE_MAX, pas: cran, texte: milliers, vide: 'illimité', large: champL === 'jetonsMinute',
      poser: (n) => enregistrerR((x) => { x.limites[id] = { parMinute: null, jetonsMinute: null, parJour: null, ...x.limites[id], [champL]: n }; }) });
    const enPhrase = (t: string): string => `${t[0]!.toUpperCase()}${t.slice(1)}.`;
    const appels = (id: string): string => pluriel(u.parModele[id]?.appels ?? 0, 'appel');
    const limiteOuverte = ouverte === 'limites-gemini' && detail && tousModeles.includes(detail) ? detail : null;
    const detailLimites = (id: string): HTMLElement => {
      const m = u.parModele[id], n = reste(id);
      return h('div', { class: 'fen-liste', 'data-detail-limites': id }, etatModele(id) ? h('p', { class: 'a-faire-texte' }, enPhrase(etatModele(id))) : null,
        limite(id, 'Par jour', 'Par jour', 'parJour', 1), limite(id, 'Par minute', 'Par minute', 'parMinute', 1), limite(id, 'Jetons par minute', 'Jetons par minute', 'jetonsMinute', 10_000),
        groupe('Aujourd\'hui', faits([['Appels', `${m?.appels ?? 0}${m?.echecs ? `, dont ${m.echecs} en échec` : ''}`], ['Reste', n === null ? 'pas de limite par jour' : String(n)], ['Jetons', milliers((m?.entree ?? 0) + (m?.sortie ?? 0))], ...(m?.erreursQuota ? [['Erreurs de quota', String(m.erreursQuota)] as [string, string]] : [])])));
    };
    const limites = limiteOuverte ? fenetreReglage({ id: 'limites-gemini', titre: nomModele(limiteOuverte, dispo), ...retour, contenu: [detailLimites(limiteOuverte)] })
      : fenetreReglage({ id: 'limites-gemini', titre: 'Limites', contenu: [explication('limites-gemini', `Tes appels reviennent à zéro à ${heureParis(prochaineRemiseAZero(maintenant))}.`,
        `Prochaine remise à zéro : minuit, heure du Pacifique. Seuil réservé aujourd'hui : ${seuil.seuil} appels du modèle principal${seuil.parDefaut ? ' (6 par défaut : emploi du temps pas encore importé, ou aucun cours dans ton tableau)' : ''}.`,
        ...(u.historique.length ? [`Jours précédents : ${u.historique.slice(-7).map((j) => `${j.jour.slice(5)} : ${j.appels} appels`).join(' · ')}`] : [])),
      h('div', { class: 'fen-liste' }, casePas({ nom: 'Marge de sécurité', sous: 'appels gardés de côté' }, { nom: 'Marge de sécurité', valeur: r.marge, min: 0, max: LIMITE_MAX, pas: 1, texte: String, poser: (n) => enregistrerR((x) => { x.marge = n ?? 0; }) }),
        EST_TEST ? casePas({ nom: 'Version de test', sous: 'appels par jour et par modèle au plus' }, { nom: 'Plafond de la version de test', valeur: r.plafondTest, min: 0, max: LIMITE_MAX, pas: 1, texte: String, poser: (n) => enregistrerR((x) => { x.plafondTest = n ?? PLAFOND_TEST; }) }) : null),
      groupe('Par modèle', tousModeles.length ? h('div', { class: 'fen-liste' }, ...tousModeles.map((id) => caseListe({ nom: nomModele(id, dispo), sous: `${appels(id)}, ${reste(id) === null ? 'sans limite par jour' : `reste ${reste(id)}`}`,
        etiquette: u.epuises.includes(id) ? 'épuisé' : pauses[id] ? 'mis de côté' : null, attrs: { 'data-limites': id } }, () => ouvrir(id)))) : rien('Aucun modèle choisi.')),
      groupe('Tous les réglages Gemini', valeursParDefaut(remettre, etatDefaut), etatDefaut)] });

    // Clé de secours
    const secours = h('input', { class: 'champ grand', type: 'password', autocomplete: 'off', placeholder: c.aSecours ? 'Clé de secours enregistrée' : 'vide (facultative)', 'aria-label': 'Clé de secours, à coller' });
    secours.value = saisie.secours;
    secours.addEventListener('input', () => { saisie.secours = secours.value; });
    const principal = r.classement.filter((m) => m.niveau === 1).map((m) => m.id);
    const tarif = (id: string, titre: string, nom: string, champT: 'entree' | 'sortie'): HTMLElement => casePas({ nom: titre, sous: 'euros par million de jetons' }, { nom: `${nom} ${id}`, valeur: (r.secours.tarifs[id] ?? { entree: 0, sortie: 0 })[champT], min: 0, max: LIMITE_MAX, pas: 0.1, entier: false, texte: euros,
      poser: (n) => enregistrerR((x) => { x.secours.tarifs[id] = { entree: 0, sortie: 0, ...x.secours.tarifs[id], [champT]: n ?? 0 }; }) });
    const fenSecours = fenetreReglage({ id: 'cle-secours', titre: 'Clé de secours', contenu: [explication('cle-secours'), secours, dire('cle-secours'),
      casePas({ nom: 'Plafond mensuel', sous: 'jamais dépassé' }, { nom: 'Plafond mensuel en euros', valeur: r.secours.plafondMensuel, min: 0, max: LIMITE_MAX, pas: 0.5, entier: false, texte: euros, poser: (n) => enregistrerR((x) => { x.secours.plafondMensuel = n ?? 0; }) }),
      h('p', { class: 'fen-phrase' }, `Dépense estimée ce mois-ci : ${u.secours.depense.toFixed(2).replace('.', ',')} €.`),
      ...principal.map((id) => groupe(`Tarif de ${nomModele(id, dispo)}`, h('div', { class: 'fen-liste' }, tarif(id, 'Entrée', 'Tarif entrée', 'entree'), tarif(id, 'Sortie', 'Tarif sortie', 'sortie')))),
      boutonFort('Enregistrer', async () => {
        const v = secours.value.trim();
        if (!v) { message = 'Colle d\'abord ta clé de secours. Le plafond et les tarifs sont déjà enregistrés.'; return dessiner(); }
        if (!estCleGemini(v)) { message = 'Ce n\'est pas une clé Gemini : elle commence par « AQ. » (ou « AIza » pour une ancienne clé).'; return dessiner(); }
        await enregistrerCle('secours', v); saisie.secours = ''; message = 'Clé de secours enregistrée sur cet appareil.'; dessiner();
      }), c.aSecours ? bouton('Effacer', async () => { await enregistrerCle('secours', null); message = 'Clé de secours effacée.'; dessiner(); }, 'large rouge') : null] });

    remplacer(cases, caseBouton({ nom: 'Ordre des modèles', icone: 'Scale', couleur: '#5fd6c4', ouvre: 'modeles-gemini' }), ordre, caseBouton({ nom: 'Niveaux par tâche', icone: 'Layers', couleur: '#8fdcff', ouvre: 'niveaux-taches' }), niveaux,
      caseBouton({ nom: 'Limites', icone: 'Gauge', couleur: '#e9c06a', ouvre: 'limites-gemini' }), limites, caseBouton({ nom: 'Clé de secours', sous: c.aSecours ? 'enregistrée' : 'aucune', icone: 'Key', couleur: '#ff9f8c', ouvre: 'cle-secours' }), fenSecours);
  };
  dessiner();
  const r = redessinPrudent(zone, dessiner, [usage, cases]);
  const arrets = [surChangementCours(r.redessiner), surFenetre((avant) => { detail = null; if (avant === null) message = ''; dessiner(); })];
  return { element: zone, usage, cases, nettoyer: () => { arrets.forEach((f) => f()); r.nettoyer(); } };
}
