// La fiche d'un J (étape 14) : son détail et ses boutons, les mêmes dans « Ma journée » et dans l'Agenda. Chaque écran dit ce qui lui est propre
// (redessiner, montrer une erreur, ouvrir le cours). Code sorti de ui/planning.ts sans changer ce qu'il fait.
import { matiere } from '../domain/matieres';
import { CIBLE_ANATOMIE } from '../domain/seance';
import { idDe } from '../domain/faireJ';
import { estRenfort, RESSENTIS, type Entree, type JourJ, type Ligne, type Ressenti } from '../domain/methodeJ';
import type { Place } from '../domain/placement';
import { texteHeure } from '../domain/plages';
import { textePages } from '../domain/pagesLigne';
import { dateLisible } from '../domain/revision';
import { ancreCours } from '../domain/routes';
import { nomEntree, REPORTE, texteContenu, texteDuree, texteRetard } from '../domain/tableau';
import { PREFIXE_PREVU } from '../domain/prevus';
import type { Cours } from '../domain/emploi';
import { base } from '../services/donnees';
import { emploi, modifierJournee, revision, tableau } from '../services/flashcards';
import type { EntreePlacee, ListeJour } from '../services/tableau';
import type { Anatomie } from '../services/revision';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, messageAnnulable } from './enregistre';
import { CLASSE_PREVU, mentionDeplace, mentionPrevu, phrasePrevu, parPoints, texteAilleurs, titreDetail, type BlocJour } from './journee';
import { lancerSeance } from './seance';
import { nbQuestions, tachesDuJ } from './tachesJ';
import { couleurDe, iconeDeMatiere } from './tuile';

export const court = (jour: number): string => dateLisible(jour, { weekday: 'short', day: 'numeric', month: 'short' });
const pluriel = (n: number, un: string): string => `${n} ${un}${n > 1 ? 's' : ''}`;
const titreDe = (l: Ligne): string => tableau.nomDe(l); // affichage seulement : avec la lettre de deux CM au même titre
export const lienCours = (l: Ligne): string | null => {
  const c = tableau.chapitreDe(l);
  if (!c) return null;
  const v = tableau.pages(l);
  const p = v.etat === 'ok' ? v.pages[0] : undefined;
  return ancreCours({ vue: p ? 'lecteur' : 'chapitre', matiere: c.matiere, chapitre: c.numero, fichier: p?.fichier ?? null, page: p?.de ?? 1 });
};
export const ATTENTE_FICHE = 'En attente de la fiche'; // anatomie : aucun J tant qu'elle n'est pas là
export const pagesTexte = (l: Ligne): string => { const p = tableau.pages(l); return p.pages.length ? `${textePages(p.pages)}${p.etat === 'a-verifier' ? ' (à vérifier)' : ''}` : 'fiche en attente'; };

export interface CtxFiche {
  listeDuJour: () => ListeJour;
  redessine: () => void;
  agir: (f: () => Promise<unknown>) => Promise<boolean>;
  lireCours: (href: string, classe: string, bloc?: string | null) => HTMLElement;
  aNoter: () => string | null; // J dont je suis en train de donner le ressenti : `<ligne> <rang>`
  noter: (cle: string | null, bloc?: string) => void; // `bloc` : celui qui reste ouvert pendant que je réponds
  apresSoir: (bloc: string) => void; // « Placer ce soir » : le J passe sur aujourd'hui
  ajouter: (c: Cours) => void;
}

export function ficheJ(d: CtxFiche) {
  const { agir, lireCours, redessine } = d;
  // Le J0 d'un cours importé d'aujourd'hui, pas encore ajouté : son heure est réservée, il ne se commence pas. Le geste est d'ajouter le cours.
  function vuePrevu(e: EntreePlacee): BlocJour {
    const l = e.ligne, titre = `J${e.r} · ${titreDe(l)}`, c = emploi.cours(l.id.slice(PREFIXE_PREVU.length));
    return {
      cle: `j:${e.id}`, debut: e.place.debut, fin: e.place.fin, genre: 'travail', attrs: { 'data-j-prevu': e.id }, couleur: `${couleurDe(l.m)}${CLASSE_PREVU}`, icone: iconeDeMatiere(l.m), titre, sous: [mentionPrevu(), matiere(l.m)!.court, texteDuree(e.duree), mentionDeplace(e)], aFaire: true, actif: true,
      detail: () => [titreDetail(titre), h('p', {}, ...parPoints([matiere(l.m)!.court, texteDuree(e.duree)])), h('p', { class: 'detail', 'data-detail-prevu': '' }, phrasePrevu(l.j0)), h('div', { class: 'dj-actions' }, c ? bouton('Ajouter à mes cours', () => d.ajouter(c), 'principal grand', { 'data-ajouter-depuis': c.id, disabled: base.lectureSeule !== null }) : null)],
    };
  }
  // Fait aujourd'hui : en gris, à son heure quand il a été fait dans le site.
  function vueFait(l: Ligne, j: JourJ): BlocJour {
    const renfort = estRenfort(j), titre = `${renfort ? 'Renfort du ' : ''}J${j.r} · ${titreDe(l)}`, heures = j.ms === undefined ? null : revision.heuresDuJ(j.id, j.d), lien = lienCours(l);
    const ressenti = RESSENTIS.find((y) => y.valeur === j.s)?.nom ?? null, annulable = tableau.dernierTravail(l.id)?.id === j.id;
    return {
      cle: `fait:${j.id}`, debut: heures?.debut ?? null, fin: heures?.fin ?? null, genre: 'fait', attrs: { 'data-fait-jour': j.id }, couleur: 'couleur-fait', icone: 'Check', titre, sous: ['Fait', matiere(l.m)!.court], aFaire: false, actif: false,
      ...(heures ? {} : { sansHeures: 'Fait aujourd\'hui' }),
      detail: () => [titreDetail(titre), h('p', {}, ...parPoints(['Fait', matiere(l.m)!.court, ressenti])), h('p', { class: 'detail' }, ...parPoints([`cours du ${court(l.j0)}`, pagesTexte(l)])), h('div', { class: 'dj-actions' }, lien ? lireCours(lien, 'bouton', `fait:${j.id}`) : null,
        annulable ? bouton(`Annuler le ${renfort ? 'renfort du ' : ''}J${j.r}`, () => agir(() => tableau.annuler(l.id, j.id)).then(() => undefined), '', { 'data-annuler-fait': j.id, disabled: base.lectureSeule !== null }) : null)],
    };
  }
  const boutonJ = (j: string, nom: string, classe = 'accent petit'): HTMLElement => {
    const s = revision.seanceJ(j);
    return bouton(s ? 'Reprendre' : 'Commencer', () => lancerSeance({ g: 'j', j }), classe, { [s ? 'data-reprendre-j' : 'data-commencer-j']: j, 'aria-label': `${s ? 'Reprendre' : 'Commencer'} : ${nom}`, disabled: base.lectureSeule !== null });
  };
  // Les gestes d'un J à faire aujourd'hui, sur la page d'aujourd'hui comme sur celle du jour où il est passé. `bloc` : la clé du bloc ouvert.
  function actionsJ(e: Entree, x: ListeJour, place: Place | undefined, bloc: string): HTMLElement {
    const l = e.ligne, id = idDe(l.id, e.r, e.renfort), cle = `${l.id} ${e.renfort ? 'R' : ''}${e.r}`, lien = lienCours(l), ceSoir = x.ceSoir[id];
    const noter = (s: Ressenti | null): Promise<void> => finir(e, s);
    const soir = (oui: boolean): Promise<void> => enregistrement(modifierJournee(tableau.aujourdhui(), (j) => { j.soir = [...j.soir.filter((y) => y !== id), ...(oui ? [id] : [])]; }), 'planning').then(() => { if (oui) d.apresSoir(`j:${id}`); redessine(); }); // placé ce soir depuis un autre jour : il est à voir sur aujourd'hui
    return d.aNoter() === cle
      ? h('div', { class: 'dj-actions', role: 'group', 'aria-label': 'Ressenti', 'data-ressenti': '' }, h('span', { class: 'dj-question' }, 'Comment tu maîtrises ce cours ?'), ...RESSENTIS.map((y, i) => bouton(y.nom, () => noter(y.valeur), `ressenti-bouton niveau-${i + 1}`, { 'data-ressenti-valeur': String(y.valeur) })), bouton('Annuler', () => { d.noter(null); redessine(); }, 'large', { 'data-ressenti-annuler': '' }))
      : h('div', { class: 'dj-actions' },
        !place && ceSoir !== undefined ? bouton(`Placer ce soir, vers ${texteHeure(ceSoir)}`, () => soir(true), 'accent large', { 'data-placer-soir': id, 'aria-label': `Placer ce soir, vers ${texteHeure(ceSoir)} : ${titreDe(l)}`, disabled: base.lectureSeule !== null }) : null,
        place?.tard && !e.commence ? bouton('Pas ce soir', () => soir(false), 'large', { 'data-pas-ce-soir': id, disabled: base.lectureSeule !== null }) : null,
        boutonJ(id, `${nomEntree(e)}, ${titreDe(l)}`, 'principal grand'), lien ? lireCours(lien, 'bouton', bloc) : null,
        bouton('Déjà fait', async () => { if (e.renfort) await noter(null); else { d.noter(cle, bloc); redessine(); } }, '', { 'data-fait': '', 'aria-label': `${nomEntree(e)} fait, ${titreDe(l)}`, disabled: base.lectureSeule !== null }));
  }
  // Page d'un autre jour. Déjà dû aujourd'hui (seul, ou regroupé dans celui-ci) : les mêmes gestes qu'aujourd'hui. Pas encore dû : sa fiche seulement.
  function actionsAilleurs(e: Entree, bloc: string): (HTMLElement | null)[] {
    const x = d.listeDuJour(), auj = tableau.aujourdhui();
    const dus = [...x.sansPlace, ...x.repousses, ...x.facultatif].filter((y) => y.date <= auj && y.ligne.id === e.ligne.id);
    const du = dus.find((y) => y.id === e.id) ?? dus.find((y) => { const a = x.ailleurs.get(y.id); return a !== undefined && 'avec' in a && a.avec === e.id; });
    if (du) return [du.id === e.id ? null : h('p', { class: 'detail', 'data-du-aujourdhui': '' }, `Aujourd'hui, c'est le ${nomEntree(du)} qui est à faire.`), actionsJ(du, x, undefined, bloc)];
    const lien = lienCours(e.ligne);
    return [lien ? h('div', { class: 'dj-actions' }, lireCours(lien, 'bouton', bloc)) : null];
  }
  // Un J ou un renfort d'aujourd'hui. `place` : son heure dans le plan ; absente, il n'a pas de place (ou rien n'est obligatoire).
  function vueEntree(e: Entree, x: ListeJour, place?: Place): BlocJour {
    const l = e.ligne;
    const reporte = tableau.reporte(e), avance = e.date - tableau.aujourdhui(), ailleurs = texteAilleurs(x.ailleurs.get(e.id));
    const retard = !reporte && !e.deplace && (e.groupe === 3 || e.groupe === 5 || (e.retard > 0 && !e.renfort));
    const id = idDe(l.id, e.r, e.renfort);
    const [nom, groupe] = nomEntree(e).split(/, (.*)/s) as [string, string | undefined], titre = `${nom} · ${titreDe(l)}`;
    const [repousse, notable, facultatif] = [x.repousses.includes(e), x.notables.includes(e), x.facultatif.includes(e)];
    const mentions = (): HTMLElement[] => [
      groupe ? h('span', { class: 'mention' }, groupe) : null,
      retard ? h('span', { class: 'mention', 'data-retard': String(e.retard) }, e.groupe === 5 || e.groupe === 3 ? `à rattraper, ${texteRetard(e.retard)}` : texteRetard(e.retard)) : null,
      reporte ? h('span', { class: 'mention', 'data-reporte': '' }, REPORTE) : null, mentionDeplace(e), e.avance && !e.deplace ? h('span', { class: 'mention', 'data-avance': String(avance) }, avance > 1 ? `avancé de ${avance} jours` : 'avancé d\'un jour') : null, repousse ? h('span', { class: 'mention', 'data-repousse': '' }, 'repoussé') : null,
      e.commence ? h('span', { class: 'mention', 'data-commence': '' }, 'commencé') : null, place?.tard ? h('span', { class: 'mention' }, 'ce soir, après tes plages') : null,
    ].filter((y): y is HTMLElement => y !== null);
    const passe = /^(plus|regroupé)/.test(ailleurs) ? `${ailleurs.replace(/^./, (c) => c.toUpperCase())}.` : `Passé à ${ailleurs}.`;
    const pourquoi = place || facultatif ? null : notable ? `${passe} Si tu l'as déjà fait, note-le ici.` : `${repousse ? 'Pour finir moins tard aujourd\'hui.' : 'Pas de place aujourd\'hui.'} ${passe} Tu peux quand même le faire maintenant.`;
    return {
      cle: `j:${id}`, debut: place?.debut ?? null, fin: place?.fin ?? null, genre: 'travail', attrs: { 'data-entree': `${l.id}:${e.renfort ? 'R' : ''}${e.r}`, 'data-groupe': String(e.groupe) }, couleur: couleurDe(l.m), icone: iconeDeMatiere(l.m), titre,
      sous: [matiere(l.m)!.court, texteDuree(e.duree), nbQuestions(e), ...mentions()], aFaire: !!place, actif: true, ...(place ? {} : { sansHeures: facultatif ? 'Si tu veux avancer' : ailleurs.replace(/^./, (c) => c.toUpperCase()) }),
      detail: () => [titreDetail(titre, e.score),
        h('p', {}, ...parPoints([h('span', { 'data-duree': String(e.duree) }, e.reel ? `environ ${texteDuree(e.duree)} (ton temps réel)` : `${texteDuree(e.duree)} (${e.renfort && e.contenu !== 'complet' ? 'au chronomètre' : 'durée de départ'})`), texteContenu(e), nbQuestions(e)])),
        h('p', { class: 'detail' }, ...parPoints([matiere(l.m)!.court, `cours du ${court(l.j0)}`, pagesTexte(l)])),
        mentions().length ? h('p', { class: 'dj-mentions' }, ...mentions()) : null, pourquoi ? h('p', { class: 'detail' }, pourquoi) : null, tachesDuJ(e), actionsJ(e, x, place, `j:${id}`)],
    };
  }
  async function finir(e: Entree, s: Ressenti | null): Promise<void> {
    d.noter(null);
    const ok = await agir(() => (e.renfort ? tableau.renfortFait(e.ligne.id, e.r) : tableau.fait(e.ligne.id, e.r, s)));
    const der = tableau.dernierTravail(e.ligne.id);
    if (ok && der) messageAnnulable(`${e.renfort ? `Renfort du J${e.r}` : `J${e.r}`} fait`, () => agir(() => tableau.annuler(e.ligne.id, der.id)));
  }

  const texteAnatomie = (x: Anatomie): string => `${pluriel(x.cartes.length, 'carte')} ${x.etat === 'encours' ? (x.cartes.length > 1 ? 'restantes' : 'restante') : 'à revoir'}, au chronomètre`;
  const boutonAnatomie = (x: Anatomie, classe: string): HTMLElement => { const reprendre = x.etat === 'encours'; return bouton(reprendre ? 'Reprendre' : 'Commencer', () => lancerSeance({ g: 'anatomie' }), classe, { [reprendre ? 'data-reprendre-anatomie' : 'data-commencer-anatomie']: '', 'aria-label': `${reprendre ? 'Reprendre' : 'Commencer'} : ${texteDuree(x.min)} d'anatomie`, disabled: base.lectureSeule !== null }); };
  function vueAnatomie(x: Anatomie, place?: Place): BlocJour {
    const nom = `${texteDuree(x.min)} d'anatomie`, fait = x.etat === 'fait';
    return {
      cle: 'anatomie', debut: place?.debut ?? null, fin: place?.fin ?? null, genre: fait ? 'fait' : 'travail', attrs: { 'data-anatomie': x.etat }, couleur: couleurDe(CIBLE_ANATOMIE.m), icone: fait ? 'Check' : iconeDeMatiere(CIBLE_ANATOMIE.m),
      titre: nom, sous: [fait ? 'fait' : h('span', { 'data-anatomie-cartes': String(x.cartes.length) }, texteAnatomie(x))], aFaire: !fait && !!place, actif: !fait, ...(place ? {} : { sansHeures: fait ? 'Fait aujourd\'hui' : 'Sans heure aujourd\'hui' }),
      detail: () => [titreDetail(nom), h('p', {}, fait ? 'Fait pour aujourd\'hui.' : texteAnatomie(x)), h('p', { class: 'detail' }, 'Ce n\'est pas un J : elles ne cochent rien.'), fait ? null : h('div', { class: 'dj-actions' }, boutonAnatomie(x, 'principal grand'))],
    };
  }
  return { vueEntree, vueFait, vuePrevu, actionsJ, actionsAilleurs, boutonJ, vueAnatomie, boutonAnatomie, texteAnatomie };
}
