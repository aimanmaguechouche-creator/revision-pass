// « Importer » (étape 13 bis, aperçu 1) : lire un ou plusieurs PDF d'emploi du temps, regarder deux semaines à la fois, décocher, corriger, puis importer.
// Rien n'est écrit avant « Importer les N semaines ». L'aperçu tient tant que l'app est ouverte ; les PDF ne sont ni gardés, ni envoyés.
import { numeroDeSemaine, remplacement, reunir, vuDe, type Correction, type Cours, type Plusieurs } from '../domain/emploi';
import { CHOISIR_AU_CM, type Signale } from '../domain/emploiDuTemps';
import { type IdMatiere } from '../domain/matieres';
import { texteHeure } from '../domain/plages';
import { dateLisible, isoDe } from '../domain/revision';
import { ANCRE_IMPORTER } from '../domain/routes';
import { texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import type { Choix, SemaineApercu } from '../services/emploi';
import { emploi, etatFlashcards, surChangementFlashcards, tableau } from '../services/flashcards';
import { telechargerFiches } from '../services/fichesCorrigees';
import { consigner } from '../services/journal';
import { lireAvecGemini, lireFichier, type Rate, type Resultat } from '../services/lireEmploi';
import { bouton } from './bouton';
import { choixChapitre, choixDe, choixMatiere, remplacementDe, type ChoixCours } from './choixChapitre';
import { h } from './dom';
import { messageAnnulable } from './enregistre';
import { fenetreEtat } from './fenetreEtat';
import { icone } from './icones';
import { redessinPrudent } from './redessin';
import { couleurDe, iconeDeMatiere } from './tuile';

interface Apercu { fichiers: File[]; lus: Extract<Resultat, { lu: unknown }>[]; rates: Rate[]; x: Plusieurs; semaines: SemaineApercu[]; passees: number; choix: Map<string, Choix>; de: number }
let apercu: Apercu | null = null;
let lecture: { fait: number; total: number } | null = null;
let aCorriger: { id: string; o: ChoixCours; ue: boolean } | null = null; // chapitre d'un cours passé, ou matière d'une UE inconnue (`ue`)
let erreur = '';
let numero = 0; // un nouveau choix de fichiers remplace le précédent, même encore en lecture

// ---- choisir et lire -------------------------------------------------------------------------------------------------------------------------------------
// Dans le geste : l'iPad n'ouvre ses fichiers que là. Fermé sans rien choisir : rien ne change.
export function choisirPdf(): void {
  const x = h('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, 'aria-label': 'Emploi du temps (PDF)', 'data-choix-pdf': '' });
  x.addEventListener('change', () => { const l = [...(x.files ?? [])]; x.remove(); if (l.length) void lire(l); });
  x.addEventListener('cancel', () => x.remove());
  document.querySelector('[data-choix-pdf]')?.remove();
  document.body.append(x); // Safari ne prévient pas toujours un champ qui n'est pas dans la page
  x.click();
}
const ecouteurs = new Set<() => void>();
const prevenir = (): void => ecouteurs.forEach((f) => f());
const oublier = (): void => { apercu = lecture = aCorriger = null; erreur = ''; numero++; };
async function lire(fichiers: File[]): Promise<void> {
  oublier();
  const n = numero;
  lecture = { fait: 0, total: fichiers.length };
  if (location.hash === ANCRE_IMPORTER) prevenir(); else location.hash = ANCRE_IMPORTER;
  const r: Resultat[] = [];
  for (const f of fichiers) { // l'un après l'autre : la mémoire de Safari est limitée
    r.push(await lireFichier(f));
    if (n !== numero) return;
    lecture.fait++;
    prevenir();
  }
  lecture = null;
  montrer(fichiers, r);
}
function montrer(fichiers: File[], r: Resultat[], choix = new Map<string, Choix>()): void {
  const lus = r.filter((x): x is Extract<Resultat, { lu: unknown }> => 'lu' in x), rates = r.filter((x): x is Rate => 'message' in x);
  apercu = { fichiers, lus, rates, x: reunir(lus.map((l) => l.lu)), semaines: [], passees: 0, choix, de: 0 };
  calculer(apercu);
  prevenir();
}
// Les cours tels que la base et les PDF les donnent maintenant. Une semaine où tout est passé et où rien ne peut aller dans Mes cours (mineure) n'est pas montrée.
function calculer(a: Apercu): void {
  const auj = tableau.aujourdhui(), toutes = emploi.apercu(a.x);
  a.semaines = toutes.filter((s) => s.lundi + 6 >= auj || s.cours.some((c) => c.genre === 'cours') || a.x.signales.some((y) => y.jour !== null && y.jour >= s.lundi && y.jour < s.lundi + 7));
  a.passees = toutes.length - a.semaines.length;
  a.de = Math.min(a.de, Math.max(0, a.semaines.length - 1));
  a.de -= a.de % 2;
}
const cochee = (a: Apercu, s: SemaineApercu, c: Cours): boolean => a.choix.get(c.id)?.coche ?? emploi.cocheAuDepart(c, s.neufs);
const corrige = (a: Apercu, c: Cours): Cours => { const x = a.choix.get(c.id)?.corr; if (x === undefined) return c; const { corr: _, ...reste } = c; return { ...reste, ...(x ? { corr: x } : {}) }; };
const poser = (a: Apercu, s: SemaineApercu, c: Cours, x: Partial<Choix>): void => { a.choix.set(c.id, { coche: cochee(a, s, c), ...a.choix.get(c.id), ...x }); };

async function importer(a: Apercu): Promise<void> {
  const choix = new Map(a.semaines.flatMap((s) => s.cours.filter((c) => a.choix.has(c.id) || emploi.cochable(c)).map((c): [string, Choix] => [c.id, { ...a.choix.get(c.id), coche: cochee(a, s, c) }])));
  try {
    const annuler = await emploi.importer(a.semaines, choix);
    if (!annuler) return;
    const n = a.semaines.length;
    oublier();
    telechargerFiches();
    location.hash = '#/planning';
    messageAnnulable(n > 1 ? `${n} semaines importées` : 'Semaine importée', () => annuler().catch((e) => { consigner('emploi du temps', e); alerter(e); }));
  } catch (e) {
    consigner('emploi du temps', e);
    if (apercu === a) { erreur = e instanceof Error ? e.message : 'Rien n\'a été importé.'; calculer(a); }
    prevenir();
  }
}
const alerter = (e: unknown): void => messageAnnulable(e instanceof Error ? e.message : 'Pas annulé.', async () => undefined);
async function avecGemini(a: Apercu, r: Rate): Promise<void> {
  const f = a.fichiers.find((x) => x.name === r.nom);
  if (!f) return;
  lecture = { fait: 0, total: 1 };
  prevenir();
  const n = numero, lu = await lireAvecGemini(f);
  if (n !== numero) return;
  lecture = null;
  montrer(a.fichiers, [...a.lus, ...a.rates.filter((x) => x !== r), lu], a.choix);
}

// ---- l'écran ----------------------------------------------------------------------------------------------------------------------------------------------
const heures = (c: { debut: number; fin: number }): string => `${texteHeure(c.debut)} – ${texteHeure(c.fin)}`;
const majuscule = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
const jourCourt = (jour: number): string => majuscule(dateLisible(jour, { weekday: 'long', day: 'numeric', month: 'short' }));
const RAISONS: Record<Signale['raison'], string> = { vide: 'case vide dans le PDF, rien n\'est créé', illisible: 'réponse MED illisible, pas importé', date: 'date illisible' };

export function ecranImporter(): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran importer', 'data-ecran': 'importer' }), coque = document.querySelector('.coque');
  coque?.classList.add('sans-barre'); // l'aperçu prend tout l'écran, comme une séance
  const quitter = (): void => { oublier(); location.hash = '#/planning'; };
  const annuler = (): HTMLElement => { const b = bouton('Annuler', quitter, '', { 'data-annuler-import': '' }); b.prepend(icone('X', 18)); return b; };
  const choisir = (texte: string): HTMLElement => bouton(texte, choisirPdf, 'principal grand', { 'data-choisir-pdf': '', disabled: base.lectureSeule !== null });
  const entete = (milieu: HTMLElement | null): HTMLElement => h('header', { class: 'importer-haut' }, h('h1', {}, 'Importer'), milieu, annuler());

  function rang(a: Apercu, s: SemaineApercu, brut: Cours): HTMLElement {
    const auj = tableau.aujourdhui(), c = corrige(a, brut), v = vuDe(c), passe = c.jour < auj, possible = emploi.cochable(c), oui = possible && cochee(a, s, brut);
    const annule = !!c.corr && 'annule' in c.corr, dans = passe && !!emploi.ligneDe(c.id), inconnue = c.genre === 'cours' && !v.m;
    const detail = [passe ? texteDuree(c.fin - c.debut) : heures(c), annule ? 'pas de cours' : null, dans ? 'déjà dans Mes cours' : null, inconnue ? 'matière à dire' : null, v.aChoisir ? CHOISIR_AU_CM : null, remplacement(c) ? 'corrigé par toi' : null].filter(Boolean).join(' · ');
    const b = h('button', { type: 'button', class: 'cours-coche', role: 'checkbox', 'aria-checked': String(oui), 'data-cours-import': c.id, disabled: !possible }, h('span', { class: `rond-choix${oui ? ' oui' : ''}`, 'aria-hidden': 'true' }, icone('Check', 18)),
      h('span', { class: 'choix-textes' }, h('strong', {}, v.titre || 'Cours'), h('span', {}, detail)));
    b.addEventListener('click', () => { poser(a, s, brut, { coche: !oui }); dessiner(); });
    const corriger = inconnue ? bouton('Matière', () => { aCorriger = { id: c.id, o: choixDe(null, null), ue: true }; dessiner(); }, 'petit', { 'data-dire-matiere': c.id, 'aria-label': `Choisir la matière : ${v.titre}` })
      : passe && possible && c.genre === 'cours' ? bouton('Chapitre', () => { aCorriger = { id: c.id, o: choixDe(v.m, remplacement(c)), ue: false }; dessiner(); }, 'petit', { 'data-corriger-chapitre': c.id, 'aria-label': `Corriger le chapitre : ${v.titre}` }) : null;
    corriger?.append(icone('ChevronDown', 16));
    return h('li', { class: `cours-import ${v.m ? couleurDe(v.m) : 'couleur-libre'}${oui ? '' : ' non'}` }, b, corriger, h('span', { class: 'cours-icone', 'aria-hidden': 'true' }, icone(v.m ? iconeDeMatiere(v.m) : c.genre === 'mineure' ? 'GraduationCap' : 'Calendar', 26)));
  }
  function semaine(a: Apercu, s: SemaineApercu): HTMLElement {
    const n = numeroDeSemaine(a.x.numeros, s.lundi), nom = n === null ? `Semaine du ${dateLisible(s.lundi, { day: 'numeric', month: 'long' })}` : `Semaine ${String(n).padStart(2, '0')}`;
    const auj = tableau.aujourdhui(), passee = s.lundi + 4 < auj, signales = a.x.signales.filter((x) => x.jour !== null && x.jour >= s.lundi && x.jour < s.lundi + 7);
    const montres = s.cours.filter((c) => c.jour >= auj || c.genre === 'cours');
    const jours = [...new Set([...montres.map((c) => c.jour), ...signales.map((x) => x.jour!)])].sort((x, y) => x - y);
    return h('section', { class: 'semaine-import', 'data-semaine': isoDe(s.lundi), 'aria-label': nom },
      h('div', { class: 'semaine-haut' }, h('h2', {}, `${nom} · ${passee ? 'passée' : s.lundi <= auj ? 'en cours' : 'à venir'}`), h('span', { class: 'pilule' }, passee ? 'coche = à réviser' : 'coche = dans l\'agenda')),
      ...jours.flatMap((jour) => [h('h3', { class: 'jour-import' }, jourCourt(jour), jour < auj && !passee ? h('span', { class: 'detail' }, ' · passé, coche = à réviser') : null),
        h('ul', { class: 'liste-import' }, ...montres.filter((c) => c.jour === jour).map((c) => rang(a, s, c)),
          ...signales.filter((x) => x.jour === jour).map((x) => h('li', { class: 'signale-import', 'data-signale': x.raison }, h('strong', {}, x.debut === null ? '' : heures({ debut: x.debut, fin: x.fin! })), ` : ${x.texte ? `« ${x.texte} », ` : ''}${RAISONS[x.raison]}.`)))]),
      s.pasRelus?.length ? h('p', { class: 'signale-import', 'data-pas-relus': String(s.pasRelus.length) }, `Le PDF ne montre pas toute la journée : ${s.pasRelus.length > 1 ? `${s.pasRelus.length} cours déjà importés sont gardés` : '1 cours déjà importé est gardé'} tels quels.`) : null,
      jours.length ? null : h('p', { class: 'vide' }, 'Aucun cours cette semaine.'));
  }
  function fenetreCorrection(a: Apercu): HTMLElement | null {
    const k = aCorriger, s = k && a.semaines.find((y) => y.cours.some((c) => c.id === k.id)), c = s?.cours.find((y) => y.id === k!.id);
    if (!k || !s || !c) return null;
    const fermer = (): void => { aCorriger = null; dessiner(); };
    if (k.ue) {
      const nom = c.ue || c.sous || 'cette UE';
      return fenetreEtat('Quelle matière ?', 'matiere-ue', [h('div', { class: 'changer form-bloc' }, h('p', {}, `Le site ne connaît pas « ${nom} ». Ton choix vaudra pour tous ses cours.`), choixMatiere(k.o, dessiner),
        h('div', { class: 'form-fin' }, bouton('Enregistrer', async () => { await emploi.regler(c, k.o.m as IdMatiere); aCorriger = null; calculer(a); dessiner(); }, 'principal grand', { 'data-enregistrer-matiere': '', disabled: !k.o.m })))], fermer);
    }
    const r = remplacementDe(k.o), finir = (corr: Correction | null): void => { poser(a, s, c, { corr, coche: true }); fermer(); };
    const b = bouton('Choisir ce chapitre', () => { const x = remplacementDe(k.o); if (x) finir(x); }, 'principal grand', { 'data-valider-chapitre': '', disabled: !r });
    const fen = fenetreEtat('Qu\'est-ce que le prof a fait ?', 'chapitre-import', [h('div', { class: 'changer form-bloc' }, h('p', { class: 'detail' }, `${jourCourt(c.jour)}, ${heures(c)}. Prévu : ${vuDe({ ...c, corr: undefined } as Cours).titre}.`), choixMatiere(k.o, dessiner), choixChapitre(k.o, dessiner),
      h('div', { class: 'form-fin' }, b, corrige(a, c).corr ? bouton('Revenir au cours prévu', () => finir(null), 'large', { 'data-revenir-prevu': '' }) : null))], fermer);
    fen.addEventListener('choix', () => { b.disabled = !remplacementDe(k.o); });
    return fen;
  }
  const dessiner = (): void => {
    const hauts = [...ecran.querySelectorAll<HTMLElement>('.semaine-import')].map((x) => [x.dataset.semaine, x.scrollTop] as const), liste = ecran.querySelector('.liste-chapitres')?.scrollTop ?? 0, corpsAvant = ecran.querySelector('.fenetre-corps')?.scrollTop ?? 0;
    const pret = etatFlashcards().charge && tableau.charge;
    if (lecture || !pret) { ecran.replaceChildren(entete(null), h('p', { class: 'importer-vide', role: 'status', 'data-lecture-pdf': '' }, !lecture ? 'Chargement…' : lecture.total > 1 ? `Lecture de tes PDF : ${lecture.fait} sur ${lecture.total}…` : 'Lecture de ton PDF…')); return; }
    const a = apercu;
    const rates = (a?.rates ?? []).map((r) => h('div', { class: 'message alerte-texte', role: 'alert', 'data-pdf-rate': '' }, h('span', {}, h('strong', {}, r.nom), ` : ${r.message}`), r.gemini ? bouton('Lire avec Gemini', () => avecGemini(a!, r), 'petit', { 'data-lire-gemini': '', disabled: base.lectureSeule !== null }) : null));
    const dates = a?.x.signales.filter((x) => x.jour === null) ?? [];
    const haut = [...rates, dates.length ? h('p', { class: 'message alerte-texte', 'data-dates-illisibles': '' }, `Une date du PDF ne va pas (${dates.map((x) => x.texte).filter(Boolean).join(', ') || 'illisible'}) : les cours de ce jour-là ne sont pas importés.`) : null, erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-import': '' }, erreur) : null,
      a?.passees ? h('p', { class: 'detail', 'data-semaines-passees': String(a.passees) }, `${a.passees > 1 ? `${a.passees} semaines déjà passées` : 'Une semaine déjà passée'}, sans rien à réviser : pas montrée${a.passees > 1 ? 's' : ''}.`) : null]
      .filter((x): x is HTMLDivElement | HTMLParagraphElement => x !== null);
    if (!a?.semaines.length) {
      ecran.replaceChildren(entete(null), h('div', { class: 'importer-vide' }, ...haut, a ? null : h('p', {}, 'Choisis le PDF de ton emploi du temps, de la fac ou de la mineure. Tu peux en choisir plusieurs à la fois.'), choisir(a ? 'Choisir d\'autres PDF' : 'Choisir mes PDF')));
      return;
    }
    const fen: HTMLElement | null = fenetreCorrection(a), n = a.semaines.length, deux = a.semaines.slice(a.de, a.de + 2), aller = (d: number): void => { a.de += d; dessiner(); };
    const fleche = (nom: string, signe: string, d: number, oui: boolean): HTMLElement => bouton(signe, () => aller(d), 'fleche-semaine', { 'aria-label': nom, disabled: !oui });
    ecran.replaceChildren(entete(h('div', { class: 'importer-semaines', role: 'group', 'aria-label': 'Semaines' }, fleche('Semaines précédentes', '‹', -2, a.de > 0), h('span', { role: 'status', 'data-quelles-semaines': '' }, n === 1 ? '1 semaine' : deux.length === 2 ? `Semaines ${a.de + 1} et ${a.de + 2} sur ${n}` : `Semaine ${a.de + 1} sur ${n}`), fleche('Semaines suivantes', '›', 2, a.de + 2 < n))),
      ...(haut.length ? [h('div', { class: 'importer-messages' }, ...haut)] : []),
      h('div', { class: `importer-panneaux${deux.length === 1 ? ' seule' : ''}` }, ...deux.map((s) => semaine(a, s))),
      h('div', { class: 'importer-bas' }, bouton(n > 1 ? `Importer les ${n} semaines` : 'Importer cette semaine', () => importer(a), 'principal grand', { 'data-importer': '', disabled: base.lectureSeule !== null })), ...(fen ? [fen] : []));
    for (const x of ecran.querySelectorAll<HTMLElement>('.semaine-import')) x.scrollTop = hauts.find(([iso]) => iso === x.dataset.semaine)?.[1] ?? 0;
    const [l, corps] = [ecran.querySelector('.liste-chapitres'), ecran.querySelector('.fenetre-corps')];
    if (l) l.scrollTop = liste;
    if (corps) corps.scrollTop = corpsAvant;
  };
  dessiner();
  const prudent = redessinPrudent(ecran, dessiner), suivre = (): void => { if (apercu && !lecture) calculer(apercu); prudent.redessiner(); };
  ecouteurs.add(dessiner);
  const arret = surChangementFlashcards(suivre);
  return { element: ecran, nettoyer: () => { ecouteurs.delete(dessiner); arret(); prudent.nettoyer(); aCorriger = null; coque?.classList.remove('sans-barre'); } };
}
