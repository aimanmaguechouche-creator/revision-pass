// Google Agenda à l'écran (étape 13, livraisons 2 et 3) : l'état de la lecture et de l'envoi, l'écran des 7 jours dans l'onglet Planning, les agendas cochés
// dans les réglages. Mes événements ne sont que lus : « Ne pas compter » est un choix gardé dans le site ; l'envoi n'écrit que dans l'agenda du site.
import { ancienJ, estIgnore, nomEvenement, TEXTES_RAISON, type Evenement, type Passage } from '../domain/agenda';
import { DERNIER_TOUR, minuteDuJour } from '../domain/methodeJ';
import { texteHeure } from '../domain/plages';
import { dateLisible, isoDe, jourRevision } from '../domain/revision';
import { base } from '../services/donnees';
import type { ErreurGoogle } from '../services/drive';
import { nomAgenda } from '../domain/envoiAgenda';
import { EDITION } from '../services/espace';
import { agenda, cocherAgenda, compterEvenements, emploi, envoi, envoiPerso, lesReglagesAgenda, modifierReglagesAgenda, tableau } from '../services/flashcards';
import { lireEtatGoogle } from '../services/google';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { icone } from './icones';
import { heuresPassage, neplusCompter } from './journee';
import { bloc, type Bloc } from './reglagesRevision';
import { caseBouton, caseCommande, explication, fenetreReglage, groupe, interrupteur, rien } from './briques';

const JOURS = 7;
const ACTIVER = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com';
let ouvert = false; // l'écran des 7 jours, rouvert par moi ; gardé tant que l'app est ouverte
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const majuscule = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

// ---- état de la lecture ------------------------------------------------------------------------------------------------------------------------------
export function quandLu(ms: number): string {
  const jour = jourRevision(ms), heure = texteHeure(minuteDuJour(ms));
  return jour === jourRevision(Date.now()) ? `à ${heure}` : `le ${dateLisible(jour)} à ${heure}`;
}
function cause(e: ErreurGoogle | null, droit = 'lire ton agenda', toucher = 'Actualiser'): string {
  if (e?.refus === 'api') return `L'API Google Agenda n'est pas activée dans ton projet Google : ouvre la page ci-dessous, touche « Activer », attends quelques minutes, puis touche « ${toucher} ».`;
  if (e?.refus === 'autorisation') return `Google n'a pas donné au site le droit de ${droit} : dans les réglages, rubrique « Compte et Gemini », touche « Changer de compte », choisis le même compte et coche toutes les cases.`;
  return e?.message ?? 'La lecture a échoué.';
}
// Ce que je dois savoir, sans jamais laisser croire que l'agenda est vide quand il n'a pas été lu.
export function etatLecture(): { texte: string; alerte: string[]; activer: boolean } {
  const { etat, erreur, lu, manquants } = agenda, google = lireEtatGoogle();
  const coches = lesReglagesAgenda().coches;
  if (!coches.length) return { texte: 'Google Agenda : aucun agenda coché, tes événements ne sont pas pris en compte.', alerte: [], activer: false };
  const texte = lu === null ? (etat === 'lecture' ? 'Lecture de ton agenda Google…' : 'Ton agenda Google n\'a pas encore été lu : tes événements ne sont pas pris en compte.') : `Agenda Google lu ${quandLu(lu)}.${etat === 'lecture' ? ' Nouvelle lecture…' : ''}`;
  const alerte = [
    etat === 'echec' ? `${cause(erreur)}${lu !== null ? ' La dernière lecture reste utilisée.' : ''}` : '',
    etat === 'attente-session' ? (google.etat === 'mauvais-compte' ? google.message : `Il sera lu dès que tu seras reconnecté à Google.`) : '',
    lu !== null && manquants.length && etat !== 'lecture' ? `Pas encore lu, donc pas pris en compte : ${manquants.join(', ')}.` : '',
    ...agenda.retires.filter((a) => coches.includes(a.id)).map((a) => `« ${a.nom} » n'est plus dans ton compte Google : ses événements ne comptent plus.`),
  ].filter(Boolean);
  return { texte, alerte, activer: etat === 'echec' && erreur?.refus === 'api' };
}
const actualiser = (): HTMLElement => bouton('Actualiser', () => { void agenda.actualiser(); }, 'petit', { 'data-actualiser-agenda': '', disabled: agenda.etat === 'lecture' });
const vueEtat = (...boutons: (Node | null)[]): HTMLElement => {
  const { texte, alerte, activer } = etatLecture();
  return h('div', { 'data-etat-agenda': agenda.etat }, h('div', { class: 'actions' }, h('span', { class: 'detail', 'data-agenda-lu': agenda.lu === null ? 'non' : 'oui' }, texte), ...boutons),
    ...alerte.map((t) => h('p', { class: 'message alerte-texte', role: 'status', 'data-agenda-alerte': '' }, t)), activer ? h('p', { class: 'detail' }, h('a', { href: ACTIVER, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir la page Google Agenda API')) : null);
};

// ---- l'envoi dans l'agenda du site -----------------------------------------------------------------------------------------------------------------------
function etatEnvoi(): { texte: string; alerte: string[] } {
  const { etat, erreur, fini } = envoi, nom = `« ${nomAgenda(EDITION)} »`, google = lireEtatGoogle();
  const texte = etat === 'controle' ? `Vérification de l'agenda ${nom}…`
    : etat === 'envoi' ? `Envoi de tes J dans ${nom}${envoi.total ? ` : ${envoi.fait} sur ${envoi.total}` : ''}…`
    : etat === 'echec' ? `Tes J ne sont pas à jour dans ${nom}.`
    : etat === 'attente-session' ? `Tes J seront mis à jour dans ${nom} dès que tu seras reconnecté à Google.`
    : etat === 'attente' ? `Tes J seront mis à jour dans ${nom} une fois ta sauvegarde et ton agenda lus.`
    : envoi.cree ? `Tes J sont dans l'agenda ${nom}${fini === null ? '' : `, mis à jour ${quandLu(fini)}`}. Un changement y arrive environ une minute après.`
    : `L'agenda ${nom} sera créé dans ton compte Google avec ton premier J.`;
  return { texte, alerte: [
    etat === 'echec' ? `${cause(erreur, 'remplir son agenda', 'Tout vérifier')}${erreur?.refus ? '' : ' Le site réessaiera tout seul.'}` : '',
    etat === 'attente-session' && google.etat === 'mauvais-compte' ? google.message : '',
    envoi.recree ? `L'agenda ${nom} n'était plus dans ton compte Google : le site l'a recréé, avec tes J à partir d'aujourd'hui.` : '',
    envoi.autres ? `Il y a un agenda ${nom} en trop dans ton compte Google : le site l'a vidé, tu peux supprimer celui qui est vide.` : '',
  ].filter(Boolean) };
}
// Version stable : mes cours importés vont dans mon agenda personnel. Rien d'importé, rien d'écrit : rien à dire.
function etatPerso(): { texte: string; alerte: string[] } | null {
  if (!envoiPerso || (!emploi.importe && envoiPerso.etat !== 'echec')) return null;
  const { etat, erreur, fini, total, fait } = envoiPerso;
  return { texte: etat === 'controle' ? 'Vérification de tes cours dans ton agenda personnel…' : etat === 'envoi' ? `Envoi de tes cours dans ton agenda personnel${total ? ` : ${fait} sur ${total}` : ''}…`
    : etat === 'echec' ? 'Tes cours ne sont pas à jour dans ton agenda personnel.' : etat === 'attente-session' ? 'Tes cours iront dans ton agenda personnel dès que tu seras reconnecté à Google.'
    : etat === 'attente' ? 'Tes cours iront dans ton agenda personnel une fois ta sauvegarde et ton agenda lus.' : `Tes cours importés sont dans ton agenda personnel${fini === null ? '' : `, mis à jour ${quandLu(fini)}`}.`,
  alerte: etat === 'echec' ? [`${cause(erreur, 'écrire tes cours', 'Tout vérifier')}${erreur?.refus ? '' : ' Le site réessaiera tout seul.'}`] : [] };
}
const enTravail = (e: string | undefined): boolean => e === 'controle' || e === 'envoi';
export function vueEnvoi(): HTMLElement {
  const { texte, alerte } = etatEnvoi(), perso = etatPerso(), occupe = enTravail(envoi.etat) || enTravail(envoiPerso?.etat);
  return h('div', { 'data-envoi': envoi.etat }, perso ? h('p', { class: 'detail', role: 'status', 'data-envoi-personnel': envoiPerso!.etat }, perso.texte) : null, ...(perso?.alerte ?? []).map((t) => h('p', { class: 'message alerte-texte', 'data-envoi-alerte': '' }, t)), h('div', { class: 'actions' }, h('span', { class: 'detail', role: 'status' }, texte),
    bouton('Tout vérifier', () => { void envoi.toutVerifier(); void envoiPerso?.toutVerifier(); }, 'petit', { 'data-tout-verifier': '', disabled: occupe || base.lectureSeule !== null })),
  ...alerte.map((t) => h('p', { class: 'message alerte-texte', 'data-envoi-alerte': '' }, t)));
}
// Onglet Planning : une seule ligne discrète ; la toucher montre tout le reste. Une alerte montre toujours tout, avec ses boutons.
let deplie = false;
const enAlerte = (): boolean => etatLecture().alerte.length + (lireEtatGoogle().compte ? etatEnvoi().alerte.length + (etatPerso()?.alerte.length ?? 0) : 0) > 0;
// Une vraie erreur est en haut de l'onglet, sur toute la largeur ; attendre la session Google n'en est pas une (elle revient toute seule à chaque ouverture).
export const agendaEnErreur = (): boolean => enAlerte() && !(agenda.etat === 'attente-session' && lireEtatGoogle().etat !== 'mauvais-compte' && etatLecture().alerte.length === 1 && !etatEnvoi().alerte.length && !etatPerso()?.alerte.length);
function resumeAgenda(): string {
  const lecture = !lesReglagesAgenda().coches.length ? 'aucun agenda coché, tes événements ne comptent pas' : agenda.etat === 'lecture' ? 'lecture…' : agenda.lu === null ? 'pas encore lu, tes événements ne comptent pas' : `lu ${quandLu(agenda.lu)}`;
  const e = envoi.etat, ecriture = e === 'controle' ? 'vérification…' : e === 'envoi' ? `envoi${envoi.total ? ` ${envoi.fait} sur ${envoi.total}` : ''}…` : e === 'echec' ? 'J pas à jour' : e === 'attente' || e === 'attente-session' ? 'J en attente' : envoi.cree ? 'J à jour' : null;
  return ['Google Agenda', lecture, lireEtatGoogle().compte ? ecriture : null].filter(Boolean).join(' · ');
}
// La progression ne redessine que ces lignes, jamais tout l'onglet, ni le bouton que je suis en train de toucher.
export const suivreEnvoi = (ecran: HTMLElement): (() => void) => { const f = suivi(ecran), arrets = [envoi.surChangement(f), envoiPerso?.surChangement(f)]; return () => arrets.forEach((a) => a?.()); };
const suivi = (ecran: HTMLElement) => (): void => {
  ecran.querySelector('[data-envoi]')?.replaceWith(vueEnvoi());
  const texte = ecran.querySelector('[data-agenda-resume]'), corps = ecran.querySelector<HTMLElement>('[data-agenda-corps]');
  if (texte) texte.textContent = resumeAgenda();
  const ligne = ecran.querySelector<HTMLButtonElement>('[data-agenda-ligne]');
  if (corps && ligne) { corps.hidden = !deplie && !enAlerte(); ligne.setAttribute('aria-expanded', String(!corps.hidden)); ligne.disabled = enAlerte(); }
  if (agendaEnErreur()) { const etat = ecran.querySelector('.planning-droite [data-agenda]'); if (etat) ecran.querySelector('.planning-colonnes')!.before(etat); }
};

// ---- l'écran des 7 jours --------------------------------------------------------------------------------------------------------------------------------------
const boutonsCompte = (e: Evenement, quand: string, redessine: () => void): HTMLElement[] => {
  const nom = `${nomEvenement(e)}, ${quand}`, { ignores } = lesReglagesAgenda();
  if (estIgnore(e, new Set(ignores))) {
    const serie = e.serie !== undefined && ignores.includes(e.serie);
    return [bouton(serie ? 'Compter la série' : 'Compter', () => enregistrement(compterEvenements(serie ? [e.id, e.serie!] : [e.id], true), 'agenda').then(redessine), 'petit', { 'data-compter': '', 'aria-label': `Compter : ${nom}`, ...verrou() })];
  }
  return [bouton('Ne pas compter', () => neplusCompter([e.id], 'Événement non compté', redessine), 'petit', { 'data-ne-pas-compter': '', 'aria-label': `Ne pas compter : ${nom}`, ...verrou() }),
    ...(e.serie ? [bouton('Ne pas compter la série', () => neplusCompter([e.serie!], 'Série non comptée', redessine), 'petit', { 'data-ne-pas-compter-serie': '', 'aria-label': `Ne pas compter la série : ${nom}`, ...verrou() })] : [])];
};
function ligne(p: Passage, redessine: () => void, avecDate = false): HTMLElement {
  const quand = `${avecDate ? `${dateLisible(p.jour)}, ` : ''}${heuresPassage(p)}`;
  const etat = p.etat === 'bloque' ? 'bloque' : p.etat === 'ignore' ? 'non compté' : `ne bloque pas : ${TEXTES_RAISON[p.etat]}`;
  return h('li', { class: 'entree-j fixe', 'data-passage': p.etat }, h('div', { class: 'entree-texte' }, h('span', { class: 'entree-quoi' }, h('strong', { class: 'heures' }, quand), h('span', {}, nomEvenement(p.evenement)), h('span', { class: p.etat === 'bloque' ? 'puce a-faire' : 'puce' }, etat))),
    h('div', { class: 'entree-actions' }, ...(p.etat === 'bloque' || p.etat === 'ignore' ? boutonsCompte(p.evenement, quand, redessine) : [])));
}
function vueSemaine(redessine: () => void): HTMLElement {
  const auj = tableau.aujourdhui(), { vu } = lesReglagesAgenda();
  const jours = Array.from({ length: JOURS }, (_, k) => auj + k);
  // Ceux de mon ancien système se cherchent jusqu'au 18 avril : un seul bouton les met tous de côté.
  const vieux = new Map<string, Passage>();
  for (let jour = auj; jour < DERNIER_TOUR; jour++) for (const p of agenda.bloque(jour)) if (ancienJ(p.evenement) && !vieux.has(p.evenement.id)) vieux.set(p.evenement.id, p);
  const ids = [...vieux.keys()], proches = [...vieux.values()].filter((p) => p.jour < auj + JOURS);
  const l = jours.map((jour) => ({ jour, passages: agenda.jour(jour).filter((p) => p.etat !== 'site' && !vieux.has(p.evenement.id)) })).filter((x) => x.passages.length);
  const fermer = async (): Promise<void> => { if (!vu && !(await enregistrement(modifierReglagesAgenda((r) => { r.vu = true; }), 'agenda'))) return; ouvert = false; redessine(); };
  return h('section', { class: 'encadre', 'data-agenda-7-jours': '', 'aria-label': 'Mon agenda, 7 jours' }, h('h3', { class: 'sous-groupe' }, 'Mon agenda, les 7 prochains jours'),
    h('p', { class: 'detail' }, `${vu ? '' : 'Vérifie ce que le site a lu. '}Tes J évitent ce qui est marqué « bloque ». Le site ne modifie jamais tes événements : il n'écrit que ${envoiPerso ? `les siens, dans « ${nomAgenda(EDITION)} » et, pour tes cours importés, dans ton agenda personnel` : `dans son propre agenda, « ${nomAgenda(EDITION)} »`}.`),
    ids.length ? h('div', { 'data-anciens-j': String(ids.length) }, h('h4', {}, 'Anciens J ?'),
      h('p', { class: 'detail' }, `${ids.length > 1 ? `${ids.length} événements commencent` : '1 événement commence'} par « J » et un nombre, d'ici au 18 avril${proches.length < ids.length ? ` (${proches.length ? `${proches.length} ces 7 jours` : 'aucun ces 7 jours'})` : ''}. S'ils viennent de ton ancien système, mets-les de côté : sinon, tes J les évitent.`),
      h('div', { class: 'actions' }, bouton(ids.length > 1 ? `Ne pas compter ces ${ids.length} événements` : 'Ne pas compter cet événement', () => neplusCompter(ids, `${pluriel(ids.length, 'événement')} non compté${ids.length > 1 ? 's' : ''}`, redessine), 'accent petit', { 'data-ecarter-anciens': '', ...verrou() })),
      proches.length ? h('ol', { class: 'liste-j' }, ...proches.map((p) => ligne(p, redessine, true))) : null) : null,
    ...l.map(({ jour, passages }) => h('div', { 'data-jour-agenda': isoDe(jour) }, h('h4', {}, jour === auj ? `Aujourd'hui, ${dateLisible(jour)}` : majuscule(dateLisible(jour))), h('ol', { class: 'liste-j' }, ...passages.map((p) => ligne(p, redessine))))),
    l.length < JOURS ? h('p', { class: 'vide', 'data-agenda-rien': '' }, l.length ? 'Rien les autres jours.' : ids.length ? 'Rien d\'autre ces 7 jours.' : 'Aucun événement ces 7 jours.') : null,
    h('div', { class: 'actions' }, bouton(vu ? 'Fermer' : 'C\'est bon', fermer, vu ? '' : 'accent', { 'data-agenda-vu': '', disabled: !vu && base.lectureSeule !== null })));
}
// Onglet Planning. Rien tant qu'aucun compte Google n'est lié. La première fois, l'écran des 7 jours s'ouvre tout seul et reste jusqu'à « C'est bon ».
export function vueAgenda(redessine: () => void): { etat: HTMLElement | null; semaine: HTMLElement | null } {
  if (!lireEtatGoogle().compte && agenda.lu === null) return { etat: null, semaine: null };
  const lu = agenda.lu !== null, semaine = lu && (ouvert || !lesReglagesAgenda().vu), visible = deplie || enAlerte();
  const corps = h('div', { class: 'agenda-corps', 'data-agenda-corps': '', hidden: !visible }, vueEtat(actualiser(), lu && !semaine ? bouton('Voir les 7 jours', () => { ouvert = true; redessine(); }, 'petit', { 'data-voir-agenda': '' }) : null), lireEtatGoogle().compte ? vueEnvoi() : null);
  const ligne = h('button', { class: 'agenda-ligne', type: 'button', 'data-agenda-ligne': '', 'aria-expanded': String(visible), disabled: enAlerte() }, h('span', { 'data-agenda-resume': '' }, resumeAgenda()), icone('ChevronDown', 18));
  ligne.addEventListener('click', () => { deplie = !!corps.hidden; redessine(); });
  return { etat: h('div', { class: 'agenda-etat', 'data-agenda': '' }, ligne, corps), semaine: semaine ? vueSemaine(redessine) : null };
}

// ---- réglages : agendas cochés, événements à ne pas compter ----------------------------------------------------------------------------------------------------
// La ligne de la case : ce qui est vrai maintenant, en quelques mots.
function resumeReglage(): string {
  const { coches } = lesReglagesAgenda();
  if (!lireEtatGoogle().compte) return 'connecte-toi à Google';
  if (!coches.length) return 'aucun agenda choisi';
  return agenda.etat === 'lecture' && agenda.lu === null ? 'lecture…' : agenda.lu === null ? 'pas encore lu' : `${pluriel(coches.length, 'agenda')} lu${coches.length > 1 ? 's' : ''}`;
}
export function blocAgenda(): Bloc {
  const b = bloc('agenda', () => [lesReglagesAgenda(), agenda.agendas, agenda.retires, etatLecture(), agenda.etat, lireEtatGoogle().compte !== null], () => {
    const { coches, ignores } = lesReglagesAgenda();
    const partis = agenda.retires.filter((a) => coches.includes(a.id));
    const cases = [...agenda.agendas, ...partis].map((a) => caseCommande({ nom: a.nom, sous: partis.includes(a) ? 'n\'est plus dans ton compte Google' : coches.includes(a.id) ? 'ses événements bloquent tes heures' : 'pas pris en compte' },
      interrupteur(`Agenda : ${a.nom}`, coches.includes(a.id), (v) => enregistrement(cocherAgenda(a.id, v)), verrou())));
    const deCote = new Map<string, Evenement>();
    for (const e of agenda.evenements()) if (estIgnore(e, new Set(ignores))) { const cle = e.serie !== undefined && ignores.includes(e.serie) ? e.serie : e.id; if (!deCote.has(cle)) deCote.set(cle, e); }
    const quand = (e: Evenement, cle: string): string => (cle === e.serie ? 'toute la série' : `le ${dateLisible(e.jours ? e.jours[0] : jourRevision(e.debut))}`);
    return [
      caseBouton({ nom: 'Google Agenda', sous: resumeReglage(), etiquette: etatLecture().alerte.length ? 'à vérifier' : null, icone: 'Calendar', couleur: '#8fdcff', ouvre: 'agenda' }),
      fenetreReglage({ id: 'agenda', titre: 'Google Agenda', contenu: [explication('agenda-google'),
        cases.length ? h('div', { class: 'fen-liste', 'data-agendas': String(cases.length) }, ...cases) : rien(lireEtatGoogle().compte ? 'La liste de tes agendas s\'affichera après la première lecture.' : 'Connecte-toi d\'abord à Google, rubrique « Compte et Gemini ».'),
        lireEtatGoogle().compte ? vueEtat(actualiser()) : null,
        groupe('À ne pas compter', explication('agenda-ignores'), deCote.size ? h('div', { class: 'fen-liste', 'data-ignores': String(deCote.size) }, ...[...deCote].map(([cle, e]) => caseCommande({ nom: nomEvenement(e), sous: quand(e, cle) },
          bouton('Compter de nouveau', () => enregistrement(compterEvenements([cle], true)), '', { 'aria-label': `Compter : ${nomEvenement(e)}, ${quand(e, cle)}`, ...verrou() })))) : rien('Aucun événement mis de côté.'))] }),
    ];
  });
  const arret = agenda.surChangement(b.redessiner);
  return { element: b.element, nettoyer: () => { arret(); b.nettoyer(); } };
}
