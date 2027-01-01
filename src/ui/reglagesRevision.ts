// Réglages de la révision (étape 10) : intervalles et plafond (rubrique « Flashcards »), vacances (rubrique « Planning et horaires »), et l'outil
// « Simuler une date » de la version de test, qui ne fait que lire.
import { MATIERES, matiere } from '../domain/matieres';
import { BORNES, COURTS_MAITRISE, dateLisible, intervallesParDefaut, isoDe, jourDe, MAITRISES, NOMS_MAITRISE, periodeValable, VACANCES_PAR_DEFAUT, type Intervalles, type Periode } from '../domain/revision';
import { DUREE_MAX, RANGS, reglesJParDefaut, TAILLES, type Entree, type Horaire, type ReglesJ, type Taille } from '../domain/methodeJ';
import { copieJour, jourValable, MINUIT, PLAGES_MAX, plagesParDefaut, retirer, texteHeure, type JourPlages, type PeriodePlages } from '../domain/plages';
import { texteFraicheur } from '../domain/faireJ';
import { textePages } from '../domain/pagesLigne';
import { ANATOMIE_MAX, nomEntree, reglagesTableauParDefaut, texteDuree } from '../domain/tableau';
import { cochesParDefaut } from '../domain/agenda';
import { agenda, etatFlashcards, lesPlages, lesReglagesAgenda, lesReglagesTableau, modifierReglagesAgenda, modifierIntervalles, modifierPlages, modifierReglagesTableau, modifierVacances, revision, surChangementFlashcards, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { champDate, champHeure } from './heure';
import { heures } from './journee';
import { redessinPrudent } from './redessin';
import { caseBouton, caseCommande, casePas, corbeille, demander, explication, fenetreReglage, groupe, interrupteur, montrerFenetre, paire, panneau, panneauExplique, pas, remplacer, rien } from './briques';
import { segments } from './segments';

export interface Bloc { element: HTMLElement; nettoyer: () => void }
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Une rubrique qui se relit : jamais redessinée pendant une frappe, jamais les valeurs par défaut à la place des vraies.
export function bloc(nom: string, cle: () => unknown, contenu: () => HTMLElement[]): Bloc & { refaire: () => void; redessiner: () => void } {
  const zone = h('div', { class: 'zone-cases', 'data-bloc': nom });
  let avant = '';
  const dessiner = (): void => {
    const k = etatFlashcards().charge ? JSON.stringify(cle()) : 'lecture';
    if (k === avant) return;
    avant = k;
    remplacer(zone, ...(k === 'lecture' ? [rien('Lecture de tes réglages…')] : contenu()));
  };
  dessiner();
  const prudent = redessinPrudent(zone, dessiner);
  const arret = surChangementFlashcards(prudent.redessiner);
  return { element: zone, nettoyer: () => { arret(); prudent.nettoyer(); }, refaire: () => { avant = ''; dessiner(); }, redessiner: prudent.redessiner };
}

// ---- Flashcards : rythme des révisions ---------------------------------------------------------------------------------------------------
const virgule = (n: number): string => String(n).replace('.', ',');
const poserIntervalle = (f: (r: Intervalles, n: number) => void) => (n: number | null): Promise<boolean> => (n === null ? Promise.resolve(false) : enregistrement(modifierIntervalles((r) => f(r, n))));
export function blocIntervalles(): Bloc {
  return bloc('intervalles', () => etatFlashcards().intervalles, () => {
    const r = etatFlashcards().intervalles;
    return [panneauExplique('intervalles', 'Une carte revient au bout de', h('div', { class: 'g4' }, ...MAITRISES.map((n) => {
      const x = pas({ nom: `Jours, ${NOMS_MAITRISE[n]}`, valeur: r.jours[n], min: BORNES.jours[0], max: BORNES.jours[1], pas: 1, texte: (v) => `${v} j`, unite: 'en jours', poser: poserIntervalle((y, v) => { y.jours[n] = v; }) });
      return h('div', { class: `niv niv-${n}` }, COURTS_MAITRISE[n], x.element, x.note);
    })))];
  });
}
export function blocPlafond(): Bloc {
  return bloc('plafond', () => etatFlashcards().intervalles.plafond, () => [casePas({ nom: 'Jamais plus tard que', icone: 'Clock', couleur: '#8fdcff', reglage: 'plafond-intervalle' },
    { nom: 'Plafond en jours', valeur: etatFlashcards().intervalles.plafond, min: BORNES.plafond[0], max: BORNES.plafond[1], pas: 5, texte: (n: number) => pluriel(n, 'jour'), unite: 'en jours', poser: poserIntervalle((r, n) => { r.plafond = n; }) })]);
}
export function blocReglageFin(): Bloc {
  return bloc('reglage-fin', () => etatFlashcards().intervalles.fois, () => {
    const { fois } = etatFlashcards().intervalles;
    return [caseBouton({ nom: 'Réglage fin', sous: `× ${virgule(fois[3])} et × ${virgule(fois[4])}`, icone: 'SlidersHorizontal', couleur: '#b7a6f7', ouvre: 'reglage-fin' }),
      fenetreReglage({ id: 'reglage-fin', titre: 'Réglage fin', contenu: [
        explication('intervalles', 'À chaque bonne réponse, l\'intervalle précédent est multiplié par ce nombre, avec toujours au moins le nombre de jours choisi pour ce niveau.'),
        ...([3, 4] as const).map((n) => casePas({ nom: COURTS_MAITRISE[n], sous: 'fois l\'intervalle précédent' }, { nom: `Multiplicateur, ${NOMS_MAITRISE[n]}`, valeur: fois[n], min: BORNES.fois[0], max: BORNES.fois[1], pas: 0.5, entier: false, texte: (v) => `× ${virgule(v)}`, poser: poserIntervalle((y, v) => { y.fois[n] = v; }) }))] })];
  });
}

// ---- vacances et pause : les deux dans la même fenêtre -----------------------------------------------------------------------------------
interface Periodes { nom: 'vacances' | 'pause'; titre: string; reglage: string; lire: () => Periode[]; modifier: (f: (l: Periode[]) => Periode[]) => Promise<boolean>; vide: string; textes: { debut: string; fin: string; debutNeuf: string; finNeuf: string; ajouter: string; supprimer: string } }
const PERIODES: Periodes[] = [{
  nom: 'vacances', titre: 'Vacances, sans J', reglage: 'vacances', lire: () => etatFlashcards().vacances, modifier: modifierVacances, vide: 'Aucune période de vacances.',
  textes: { debut: 'Premier jour, période', fin: 'Dernier jour, période', debutNeuf: 'Premier jour de la nouvelle période', finNeuf: 'Dernier jour de la nouvelle période', ajouter: 'Ajouter une période', supprimer: 'Supprimer la période' },
}, {
  nom: 'pause', titre: 'Pause pédagogique', reglage: 'pause-pedagogique', lire: () => lesReglagesTableau().pause, modifier: (f) => modifierReglagesTableau((r) => { r.pause = f(r.pause); }), vide: 'Aucune pause indiquée : le rattrapage est limité tous les jours.',
  textes: { debut: 'Début de la pause', fin: 'Fin de la pause', debutNeuf: 'Début d\'une nouvelle pause', finNeuf: 'Fin d\'une nouvelle pause', ajouter: 'Ajouter une pause', supprimer: 'Supprimer la pause' },
}];
const premier = (t: string): string => t.replace(/^1 /, '1er ');
const jourMois = (iso: string): string => premier(dateLisible(jourDe(iso)!, { day: 'numeric', month: 'long' }));
// « 20 au 28 février », « 17 décembre au 3 janvier », « 1er mars » pour un seul jour.
const textePeriode = (p: Periode): string => (p.debut === p.fin ? jourMois(p.debut) : p.debut.slice(0, 7) === p.fin.slice(0, 7) ? `${premier(`${Number(p.debut.slice(8))} `).trim()} au ${jourMois(p.fin)}` : `${jourMois(p.debut)} au ${jourMois(p.fin)}`);
const memes = (a: Periode, b: Periode): boolean => a.debut === b.debut && a.fin === b.fin;
const triees = (l: Periode[]): Periode[] => [...l].sort((a, b) => a.debut.localeCompare(b.debut));
const champDateDe = (nom: string, valeur: string, f: (v: string) => void): HTMLInputElement => {
  const x = champDate({ class: 'champ grand', value: valeur, 'aria-label': nom });
  x.addEventListener('input', () => f(x.value));
  return x;
};
const deuxDates = (a: HTMLElement, b: HTMLElement): HTMLElement => h('div', { class: 'deux-dates' }, a, h('span', {}, 'au'), b);
export function blocVacances(): Bloc {
  // La période dont les dates sont ouvertes, retrouvée par ses dates (son rang change si je l'avance) ; `vers` : celles que je viens de demander.
  let detail: { nom: string; de: Periode; vers: Periode } | null = null;
  let ajout: string | null = null; // le groupe où « Ajouter » est ouvert
  const neuves: Record<string, Periode> = { vacances: { debut: '', fin: '' }, pause: { debut: '', fin: '' } };
  const b = bloc('vacances', () => [PERIODES.map((o) => o.lire()), revision.aujourdhui()], () => {
    const jour = revision.aujourdhui();
    const venir = triees(PERIODES.flatMap((o) => o.lire())).find((p) => jourDe(p.fin)! >= jour);
    const ouvrir = (d: typeof detail): void => { detail = d; b.refaire(); };
    const datesDe = (o: Periodes, p: Periode, i: number): HTMLElement => {
      const note = h('p', { class: 'message alerte-texte', role: 'status' });
      let garde = { ...p };
      const saisie = { ...p };
      const poser = (): void => {
        if (!periodeValable(saisie)) { note.textContent = `Le dernier jour doit être le même ou après : ${jourMois(garde.debut)} au ${jourMois(garde.fin)} gardé.`; return; }
        note.textContent = '';
        const [de, vers] = [garde, { ...saisie }];
        if (detail) detail = { nom: o.nom, de, vers };
        void enregistrement(o.modifier((x) => triees(x.map((y) => (memes(y, de) ? vers : y))))).then((ok) => { if (ok) garde = vers; });
      };
      return h('div', { [o.nom === 'vacances' ? 'data-periode' : 'data-pause']: `${p.debut}/${p.fin}` },
        deuxDates(champDateDe(`${o.textes.debut} ${i + 1}`, p.debut, (v) => { saisie.debut = v; poser(); }), champDateDe(`${o.textes.fin} ${i + 1}`, p.fin, (v) => { saisie.fin = v; poser(); })), note);
    };
    const partie = (o: Periodes): HTMLElement => {
      const l = o.lire(), neuve = neuves[o.nom]!;
      const message = h('p', { class: 'message alerte-texte', role: 'status' });
      return groupe(o.titre, explication(o.reglage), ...(l.length ? l.map((p, i) => {
        const enCours = jourDe(p.debut)! <= jour && jour <= jourDe(p.fin)!;
        const nom = h('button', { type: 'button', class: 'case-texte', 'data-changer-periode': o.nom }, h('span', { class: 'case-nom' }, textePeriode(p)), h('small', {}, `${p.fin.slice(0, 4)}${enCours ? ', en cours' : ''}, toucher pour changer les dates`));
        nom.addEventListener('click', () => ouvrir({ nom: o.nom, de: p, vers: p }));
        return h('div', { class: 'case', [o.nom === 'vacances' ? 'data-periode' : 'data-pause']: `${p.debut}/${p.fin}` }, nom,
          corbeille(`${o.textes.supprimer} ${i + 1}`, `${o.textes.supprimer} : ${textePeriode(p)} ?`, () => enregistrement(o.modifier((x) => x.filter((y) => y.debut !== p.debut || y.fin !== p.fin)))));
      }) : [rien(o.vide)]),
      ajout === o.nom ? h('div', { [`data-nouvelle-${o.nom === 'vacances' ? 'periode' : 'pause'}`]: '' }, deuxDates(champDateDe(o.textes.debutNeuf, neuve.debut, (v) => { neuve.debut = v; }), champDateDe(o.textes.finNeuf, neuve.fin, (v) => { neuve.fin = v; })), message,
        bouton(o.textes.ajouter, async () => {
          if (!periodeValable(neuve)) { message.textContent = 'Choisis le premier et le dernier jour, dans l\'ordre.'; return; }
          const p = { ...neuve };
          if (await enregistrement(o.modifier((x) => triees([...x.filter((y) => y.debut !== p.debut || y.fin !== p.fin), p])))) { neuve.debut = neuve.fin = ''; ajout = null; b.refaire(); }
        }, 'large'))
        : bouton('+ Ajouter', () => { ajout = o.nom; b.refaire(); }, 'large', { 'data-ouvrir-ajout': o.nom, 'aria-label': `Ajouter : ${o.titre.toLowerCase()}` }));
    };
    const o = detail && PERIODES.find((x) => x.nom === detail!.nom), l = o ? o.lire() : [], p = l.find((x) => memes(x, detail!.vers)) ?? l.find((x) => memes(x, detail!.de));
    if (!p) detail = null; // supprimée ailleurs
    return [caseBouton({ nom: 'Vacances et pause', sous: venir ? textePeriode(venir) : 'aucune à venir', icone: 'Sun', couleur: '#e9c06a', ouvre: 'vacances' }),
      p ? fenetreReglage({ id: 'vacances', titre: textePeriode(p), retour: () => ouvrir(null), fermer: () => ouvrir(null), contenu: [h('div', { class: 'fen-explication' }, h('p', {}, 'Les deux jours sont compris. Chaque date est enregistrée dès qu\'elle est valable.')), datesDe(o!, p, l.indexOf(p))] })
        : fenetreReglage({ id: 'vacances', titre: 'Vacances et pause', fermer: () => { ajout = null; b.refaire(); }, contenu: PERIODES.map(partie) })];
  });
  return b;
}

// ---- plages de révision, jours de cours et rattrapage (étape 13) --------------------------------------------------------------------------------------
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const SEMAINE = [0, 1, 2, 3];
const SOIR: Horaire = { debut: 19 * 60 + 30, fin: 21 * 60 + 30 }; // proposé quand j'ajoute d'autres heures pour les jours d'anatomie
const textePlages = (l: Horaire[]): string => l.map((x) => `${texteHeure(x.debut)} à ${texteHeure(x.fin)}`).join(', ') || 'rien';
const texteJour = (j: JourPlages): string => `${textePlages(j.plages)}${j.anatomie ? ` ; jour d'anatomie : ${textePlages(j.anatomie.plages)}, puis J0 de ${textePlages([j.anatomie.soir])}` : ''}`;
const ABREGES = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const longue = (iso: string): string => premier(dateLisible(jourDe(iso)!, { day: 'numeric', month: 'long', year: 'numeric' }));
// « 19h30-21h » dans une barre trop courte pour « 19 h 30 à 21 h ».
const serree = (x: Horaire): string => `${texteHeure(x.debut).replace(/\s/g, '')}-${texteHeure(x.fin).replace(/\s/g, '')}`;
// La semaine en un coup d'œil : une ligne par jour, de 8 h à 22 h, plus large si une plage commence avant ou finit après. Les heures des jours d'anatomie sont dans la fenêtre.
function frise(p: PeriodePlages): HTMLElement[] {
  const toutes = p.jours.flatMap((j) => j.plages);
  const de = Math.min(8, ...toutes.map((x) => Math.floor(x.debut / 60))) * 60, a = Math.max(22, ...toutes.map((x) => Math.ceil(x.fin / 60))) * 60;
  const part = (m: number): string => `${((100 * m) / (a - de)).toFixed(3)}%`;
  const reperes: number[] = [];
  for (let m = de; m <= a; m += 120) reperes.push(m);
  if (reperes.at(-1) !== a) reperes[reperes.length - 1] = a; // jamais une échelle qui s'arrête avant la fin
  const barre = (x: Horaire): HTMLElement => {
    const minutes = x.fin - x.debut, large = (a - de) / 7;
    return h('i', { 'data-plage': `${x.debut}-${x.fin}`, style: `left: ${part(x.debut - de)}; width: ${part(minutes)}` }, minutes >= 1.6 * large ? `${texteHeure(x.debut)} à ${texteHeure(x.fin)}` : minutes >= 0.7 * large ? serree(x) : null);
  };
  return [h('div', { class: 'frise-heures', 'aria-hidden': 'true', 'data-frise': `${de / 60}-${a / 60}` }, ...reperes.map((m) => h('span', { style: `left: ${part(m - de)}` }, `${(m / 60) % 24} h`))),
    ...p.jours.map((j, k) => h('div', { class: 'frise-jour', role: 'img', 'aria-label': `${JOURS[k]} : ${textePlages(j.plages)}`, 'data-frise-jour': JOURS[k]! }, h('b', {}, ABREGES[k]!), h('div', { class: 'frise-piste' }, ...j.plages.map(barre))))];
}
const periodeEnCours = (l: PeriodePlages[]): PeriodePlages => { const auj = isoDe(revision.aujourdhui()); return l.filter((p) => p.des <= auj).at(-1) ?? l[0]!; };
export function blocHoraires(): Bloc {
  let des: string | null = null; // la période montrée dans la fenêtre ; aucune : celle d'aujourd'hui
  let k = 0; // le jour montré
  let nouvelle = '', message = '';
  const b = bloc('horaires', () => [lesPlages().periodes, revision.aujourdhui()], () => {
    const { periodes } = lesPlages();
    const actuelle = periodeEnCours(periodes);
    const p = periodes.find((x) => x.des === des) ?? actuelle;
    const relue = (): JourPlages => lesPlages().periodes.find((x) => x.des === p.des)?.jours[k] ?? p.jours[k]!;
    const poser = (ks: number[], j: JourPlages): Promise<boolean> => enregistrement(modifierPlages((x) => { const y = x.periodes.find((z) => z.des === p.des); if (y) for (const q of ks) y.jours[q] = copieJour(j); }));
    // Un seul jour à la fois. Les heures valables sont enregistrées dès la frappe ; les autres jamais.
    const jour = (): HTMLElement => {
      const nom = JOURS[k]!, saisie = copieJour(p.jours[k]!);
      const note = h('p', { class: 'message alerte-texte', role: 'status' });
      const essayer = (): void => {
        if (!(jourValable as (x: JourPlages) => boolean)(saisie)) { note.textContent = `Chaque plage doit finir après son début, et commencer après la précédente, entre 4 h et minuit${saisie.anatomie ? ' ; le soir du J0 d\'anatomie vient en dernier' : ''}. Gardé : ${texteJour(relue())}.`; return; }
        note.textContent = '';
        void poser([k], saisie);
      };
      const refaire = (f: (j: JourPlages) => void): Promise<void> => { const j = copieJour(relue()); f(j); return (jourValable(j) ? poser([k], j) : Promise.resolve(false)).then(() => b.refaire()); };
      const champ = (x: Horaire, quoi: string, c: 'debut' | 'fin'): HTMLElement => { const y = champHeure(`${nom}, ${quoi}, ${c === 'debut' ? 'début' : 'fin'}, à partir du ${p.des}`, x[c], (m) => { if (m !== null) { x[c] = c === 'fin' && m === 0 ? MINUIT : m; essayer(); } }); y.className = 'champ grand'; return y; };
      const ligne = (x: Horaire, quoi: string, retirer: HTMLElement | null): HTMLElement => h('div', { class: 'plage' }, champ(x, quoi, 'debut'), h('span', {}, 'à'), champ(x, quoi, 'fin'), retirer);
      const lignes = (l: Horaire[], avant: string, de: (j: JourPlages) => Horaire[]): HTMLElement[] => (l.length ? l.map((x, i) => ligne(x, `${avant}plage ${i + 1}`, corbeille(`Supprimer : ${nom}, ${avant}plage ${i + 1}, à partir du ${p.des}`, 'Supprimer cette plage ?', () => refaire((j) => { de(j).splice(i, 1); })))) : [rien('Pas de révision ce jour-là.')]);
      // La nouvelle plage se met après la dernière, une heure au plus ; il ne reste qu'à changer ses heures.
      const ajouter = (l: Horaire[], de: (j: JourPlages) => Horaire[], max: number, anatomie: boolean): HTMLElement | null => (l.length < PLAGES_MAX && (l.at(-1)?.fin ?? 0) + 30 < max
        ? bouton('+ Ajouter une plage', () => refaire((j) => { const y = de(j), debut = y.length ? y.at(-1)!.fin + 15 : 14 * 60; y.push({ debut, fin: Math.min(max, debut + 60) }); }), '', { 'aria-label': `Ajouter une plage : ${nom}${anatomie ? ', jour d\'anatomie' : ''}, à partir du ${p.des}` }) : null);
      const a = saisie.anatomie;
      let sansAnatomie: HTMLElement;
      return h('div', { 'data-jour-plages': nom }, ...lignes(saisie.plages, '', (j) => j.plages),
        paire({ class: 'gr fen-paire' }, ajouter(saisie.plages, (j) => j.plages, MINUIT, false), k > 3 ? null : bouton('Copier sur lun. à jeu.', async () => { await poser(SEMAINE, relue()); b.refaire(); }, '', { 'data-copier-semaine': '' })), note,
        k > 4 ? null : groupe('Les jours de J0 d\'anatomie (quand sa fiche arrive)', ...(a ? [...lignes(a.plages, 'jour d\'anatomie, ', (j) => j.anatomie!.plages), h('p', { class: 'plage-nom' }, 'Puis le soir, gardé pour le J0 d\'anatomie'), ligne(a.soir, 'soir du J0 d\'anatomie', null),
          paire({ class: 'gr fen-paire' }, ajouter(a.plages, (j) => j.anatomie!.plages, a.soir.debut, true), sansAnatomie = bouton('Retirer ces heures', () => demander(sansAnatomie.parentElement, 'Retirer les heures des jours de J0 d\'anatomie ?', 'Retirer', () => refaire((j) => { delete j.anatomie; })), '', { 'aria-label': `Retirer les heures d'anatomie : ${nom}, à partir du ${p.des}` }))]
          : [bouton('Mettre d\'autres heures ces jours-là', () => refaire((j) => { j.anatomie = { plages: retirer(j.plages, [{ debut: SOIR.debut - 30, fin: 2 * MINUIT }]), soir: { ...SOIR } }; }), 'large', { 'aria-label': `Autres heures les jours de J0 d'anatomie : ${nom}, à partir du ${p.des}` })])));
    };
    const montrer = (x: string): void => { des = x; b.refaire(); };
    const date = champDateDe('Date de début des nouvelles heures', nouvelle, (v) => { nouvelle = v; });
    const ajouterPeriode = async (): Promise<void> => {
      const d = nouvelle;
      message = jourDe(d) === null ? 'Choisis la date de début.' : lesPlages().periodes.some((x) => x.des === d) ? 'Des heures commencent déjà ce jour-là : choisis-les dans la liste.' : '';
      // Copiées de la période d'avant : il ne reste qu'à changer ce qui est différent.
      if (!message && await enregistrement(modifierPlages((x) => { const avant = x.periodes.filter((y) => y.des < d).at(-1) ?? x.periodes[0]!; x.periodes = [...x.periodes, { des: d, jours: avant.jours.map(copieJour) }].sort((m, n) => m.des.localeCompare(n.des)); }))) { nouvelle = ''; des = d; }
      b.refaire();
    };
    const autres = periodes.length > 1 ? periodes.map((x) => {
      const nom = h('button', { type: 'button', class: 'case-texte', 'data-montrer-horaires': x.des, 'aria-pressed': String(x === p) }, h('span', { class: 'case-nom' }, `À partir du ${longue(x.des)}`), h('small', {}, x === p ? 'affichée au-dessus' : x === actuelle ? 'en ce moment' : 'toucher pour la voir'));
      nom.addEventListener('click', () => montrer(x.des));
      return h('div', { class: `case${x === p ? ' choisie' : ''}`, 'data-horaires': x.des }, nom, corbeille(`Supprimer les heures à partir du ${x.des}`, `Supprimer les heures à partir du ${longue(x.des)} ?`, () => enregistrement(modifierPlages((y) => { y.periodes = y.periodes.filter((z) => z.des !== x.des); }))));
    }) : [];
    return [panneau('Mes heures de révision', bouton('Modifier', () => { des = null; message = ''; b.refaire(); montrerFenetre('horaires'); }, '', { 'data-modifier-horaires': actuelle.des, 'data-ouvre': 'horaires', 'aria-label': 'Modifier mes heures de révision' }), ...frise(actuelle)),
      fenetreReglage({ id: 'horaires', titre: 'Mes heures de révision', contenu: [explication('horaires'), periodes.length > 1 ? h('p', { class: 'plage-nom' }, `À partir du ${longue(p.des)}`) : null,
        segments(ABREGES.map((t, i) => ({ valeur: String(i), texte: t, attrs: { 'data-jour': String(i), 'aria-label': JOURS[i]! } })), String(k), (v) => { k = Number(v); b.refaire(); }, 'Jour', { class: 'segments plein serre' }), jour(),
        groupe('Autres périodes', ...autres, h('div', { class: 'plage-date', 'data-nouveaux-horaires': '' }, date, bouton('Ajouter ces heures', ajouterPeriode)), h('p', { class: 'message alerte-texte', role: 'status' }, message))] })];
  });
  return b;
}
const texteJours = (l: boolean[]): string => {
  const x = l.flatMap((oui, i) => (oui ? [i] : []));
  if (!x.length) return 'aucun jour';
  const suite = x.length > 2 && x.at(-1)! - x[0]! === x.length - 1;
  return suite ? `${JOURS[x[0]!]!.toLowerCase()} au ${JOURS[x.at(-1)!]!.toLowerCase()}` : x.map((i) => (x.length > 3 ? ABREGES[i]! : JOURS[i]!.toLowerCase())).join(', ');
};
export function blocJoursCM(): Bloc {
  return bloc('jours-cm', () => lesPlages().cours, () => {
    const { cours } = lesPlages();
    const jour = (nom: string, k: number): HTMLElement => {
      const b = h('button', { type: 'button', class: 'jour-cm', 'aria-pressed': String(!!cours[k]), 'aria-label': `J'ai cours le ${nom.toLowerCase()}` }, ABREGES[k]!);
      b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); void enregistrement(modifierPlages((y) => { y.cours[k] = v; })).then((ok) => { if (!ok) b.setAttribute('aria-pressed', String(!v)); }); });
      return b;
    };
    return [caseBouton({ nom: 'Jours de CM', sous: texteJours(cours), icone: 'BookOpen', couleur: '#e9c06a', ouvre: 'jours-cm' }),
      fenetreReglage({ id: 'jours-cm', titre: 'Jours de CM', contenu: [explication('jours-de-cours'), h('div', { class: 'jours-cm' }, ...JOURS.map(jour))] })];
  });
}
const minutesOu = (zero: string) => (n: number): string => (n === 0 ? zero : texteDuree(n));
const poserTableau = (cle: 'limite' | 'anatomie') => (n: number | null): Promise<boolean> => (n === null ? Promise.resolve(false) : enregistrement(modifierReglagesTableau((y) => { y[cle] = n; })));
export const blocRattrapage = (): Bloc => bloc('rattrapage', () => lesReglagesTableau().limite, () => [casePas({ nom: 'Rattrapage par jour', sous: 'au maximum', icone: 'Ban', couleur: '#ff9f8c', reglage: 'limite-rattrapage' },
  { nom: 'Rattrapage par jour, en minutes', valeur: lesReglagesTableau().limite, min: 0, max: 600, pas: 15, texte: minutesOu('aucun'), unite: 'en minutes', poser: poserTableau('limite') })]);
export const blocAnatomieJour = (): Bloc => bloc('anatomie-jour', () => lesReglagesTableau().anatomie, () => [casePas({ nom: 'Anatomie par jour', sous: 'cartes à revoir', icone: 'Brain', couleur: '#5fd6c4', reglage: 'anatomie-jour' },
  { nom: 'Anatomie chaque jour, en minutes', valeur: lesReglagesTableau().anatomie, min: 0, max: ANATOMIE_MAX, pas: 5, texte: minutesOu('coupée'), unite: 'en minutes', poser: poserTableau('anatomie') })]);
export const blocEquilibre = (): Bloc => bloc('equilibre', () => lesReglagesTableau().equilibre, () => [caseCommande({ nom: 'Équilibrer mes soirées', icone: 'Scale', couleur: '#b7a6f7', reglage: 'equilibre-fins' },
  interrupteur('Équilibrer les fins de journée', lesReglagesTableau().equilibre, (v) => enregistrement(modifierReglagesTableau((y) => { y.equilibre = v; })), { 'data-equilibre': '' }))]);

// ---- durées, contenu et renforts des J (étape 12, livraison 2) ---------------------------------------------------------------------------------
let groupeJ = 'durees';
export function blocReglesJ(): Bloc {
  const b = bloc('regles-j', () => lesReglagesTableau().j, () => {
    const j = lesReglagesTableau().j;
    const lire = (): ReglesJ => lesReglagesTableau().j;
    const ligne = (titre: string, sous: string, nom: string, valeur: number, poser: (x: ReglesJ, n: number) => void, o: { max: number; min: number; texte: (n: number) => string; unite: string; refus?: (n: number) => string | null }): HTMLElement =>
      casePas({ nom: titre, sous }, { nom, valeur, pas: 5, ...o, poser: (n) => (n === null ? Promise.resolve(false) : enregistrement(modifierReglagesTableau((r) => poser(r.j, n)))) });
    const duree = { min: 1, max: DUREE_MAX, texte: texteDuree, unite: 'en minutes' };
    // Le premier seuil est toujours sous le second : sinon, aucun J « normal » ni renfort moyen.
    const seuil = (refus: (n: number) => string | null) => ({ min: 0, max: 100, texte: String, unite: 'un score', refus });
    const bas = (autre: (r: ReglesJ) => number) => seuil((n) => { const m = autre(lire()); return n < m ? null : `Entre 0 et ${m - 1}.`; });
    const haut = (autre: (r: ReglesJ) => number) => seuil((n) => { const m = autre(lire()); return n > m ? null : `Entre ${m + 1} et 100.`; });
    const NOMS: Record<Taille, string> = { 30: 'Renfort long', 20: 'Renfort moyen, ou sans score', 10: 'Renfort court' };
    const groupes: Record<string, HTMLElement[]> = {
      durees: [explication('durees-j'), ...RANGS.map((r) => ligne(`J${r}`, '', `Durée du J${r}`, j.durees[r], (x, n) => { x.durees[r] = n; }, duree)),
        ligne('J0 d\'anatomie', 'quelle que soit la durée du CM', 'Durée du J0 d\'anatomie', j.j0Anatomie, (x, n) => { x.j0Anatomie = n; }, duree)],
      contenu: [explication('seuils-contenu'), ligne('J complet', 'score sous ce nombre', 'Seuil du J complet', j.contenu.complet, (x, n) => { x.contenu.complet = n; }, bas((x) => x.contenu.court)),
        ligne('J court', 'score à partir de ce nombre', 'Seuil du J court', j.contenu.court, (x, n) => { x.contenu.court = n; }, haut((x) => x.contenu.complet))],
      renforts: [explication('renforts'), ligne('Renfort long', 'score sous ce nombre', 'Seuil du renfort long', j.renfort.long, (x, n) => { x.renfort.long = n; }, bas((x) => x.renfort.bref)),
        ligne('Renfort court', 'score à partir de ce nombre', 'Seuil du renfort court', j.renfort.bref, (x, n) => { x.renfort.bref = n; }, haut((x) => x.renfort.long)),
        ...[...TAILLES].reverse().map((t) => ligne(NOMS[t], 'durée', `Durée : ${NOMS[t]}`, j.renfort.durees[t], (x, n) => { x.renfort.durees[t] = n; }, duree))],
    };
    const zones = Object.entries(groupes).map(([id, l]) => h('div', { class: 'fen-liste', 'data-groupe-j': id, hidden: id !== groupeJ }, ...l));
    return [caseBouton({ nom: 'Durée et contenu des J', sous: `J0 : ${texteDuree(j.durees[0])}, J1 : ${texteDuree(j.durees[1])}`, icone: 'Clock', couleur: '#ff9cc9', ouvre: 'regles-j' }),
      fenetreReglage({ id: 'regles-j', titre: 'Durée et contenu des J', contenu: [
        segments([['durees', 'Durées'], ['contenu', 'Court ou complet'], ['renforts', 'Renforts']].map(([v, t]) => ({ valeur: v!, texte: t! })), groupeJ, (v) => { groupeJ = v; for (const z of zones) z.hidden = z.dataset.groupeJ !== v; }, 'Réglages des J', { class: 'segments plein' }), ...zones,
        bouton('Revenir aux valeurs de départ des J', async () => { if (await enregistrement(modifierReglagesTableau((r) => { r.j = reglesJParDefaut(); }))) b.refaire(); }, 'large', { 'data-j-depart': '' })] })];
  });
  return b;
}

// ---- « Simuler une date » (version de test) ------------------------------------------------------------------------------------------
// Ce que l'onglet Flashcards montrerait ce jour-là, si je ne révise rien d'ici là. Aucune écriture : seulement des calculs sur ce qui est en mémoire.
export function blocSimuler(): Bloc {
  let iso = '';
  const resultat = h('div', { 'data-simulation': '' });
  const calculer = (): void => {
    const jour = iso ? jourDe(iso) : null;
    if (jour === null) { resultat.replaceChildren(); return; }
    if (!etatFlashcards().charge) { resultat.replaceChildren(h('p', { class: 'vide' }, 'Lecture de tes cartes…')); return; }
    const vacances = revision.enVacances(jour);
    const e = revision.eclair(jour);
    const eclair = 'm' in e ? `${matiere(e.m)!.court}, ${e.etat === 'fait' ? 'déjà fait' : e.etat === 'encours' ? 'séance commencée' : pluriel(e.cartes.length, 'carte')}`
      : { desactive: 'désactivé dans les réglages', vacances: 'aucun pendant les vacances', repos: 'aucun, jour de repos', vide: 'rien à revoir' }[e.etat];
    const lignes = MATIERES.filter((m) => etatFlashcards().cartes.some((c) => c.matiere === m.id && c.etat === 'active')).map((m) => ({ m, p: revision.matiere(m.id, jour) }));
    resultat.replaceChildren(
      h('p', {}, `${dateLisible(jour, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${vacances ? ' : vacances' : tableau.repos(jour) ? ' : jour de repos' : ''}, si tu ne révises rien d'ici là.`),
      h('p', { 'data-simulation-eclair': '' }, `J éclair : ${eclair}.`),
      lignes.length ? h('table', { class: 'tableau' }, h('thead', {}, h('tr', {}, ...['Matière', 'À revoir', 'Nouvelles', 'Nouvelles à part'].map((x) => h('th', {}, x)))),
        h('tbody', {}, ...lignes.map(({ m, p }) => h('tr', { 'data-simulation-matiere': m.id }, h('td', {}, m.court), h('td', {}, String(p.dues.length)), h('td', {}, String(p.nouvelles.length)), h('td', {}, String(p.aPart)))))) : h('p', { class: 'vide' }, 'Aucune carte.'),
      ...simulerJ(jour));
  };
  const x = champDate({ class: 'champ grand', 'aria-label': 'Date à simuler' });
  x.addEventListener('input', () => { iso = x.value; calculer(); });
  const demain = bouton('Demain', () => { iso = x.value = isoDe(revision.aujourdhui() + 1); x.removeAttribute('data-vide'); calculer(); });
  return { element: h('div', { class: 'zone-cases', 'data-bloc': 'simuler' }, caseBouton({ nom: 'Simuler une date', icone: 'Calendar', couleur: '#e9c06a', ouvre: 'simuler-date' }),
    fenetreReglage({ id: 'simuler-date', titre: 'Simuler une date', contenu: [explication('simuler-date'), h('div', { class: 'plage-date' }, x, demain), resultat] })), nettoyer: surChangementFlashcards(calculer) };
}

// Les J de ce jour-là : la même liste que l'onglet Planning, calculée sur ce qui est en mémoire.
function simulerJ(jour: number): HTMLElement[] {
  if (jour < tableau.aujourdhui()) return [h('p', { class: 'detail' }, 'J : seulement pour aujourd\'hui et les jours qui viennent.')];
  const x = tableau.liste(jour);
  const liste = (nom: string, l: (Entree & { place?: { debut: number; fin: number } })[], attr: string): HTMLElement[] => (l.length ? [h('p', {}, h('strong', {}, nom)), h('ol', { class: 'liste-simple', [attr]: String(l.length) }, ...l.map((e) => h('li', {}, `${e.place ? `${heures(e.place)} · ` : ''}${nomEntree(e)} : ${tableau.chapitreDe(e.ligne)?.titre ?? e.ligne.titre}, ${textePages(tableau.pages(e.ligne).pages) || 'fiche en attente'} (${matiere(e.ligne.m)!.court}), ${texteDuree(e.duree)}${e.renfort ? '' : `, J ${e.contenu}`}${e.retard ? `, prévu le ${dateLisible(e.date, { day: 'numeric', month: 'long' })}` : ''}`)))] : []);
  const l = [...liste('J de ce jour', x.aujourdhui, 'data-simulation-j'), ...liste('Pas de place ce jour-là', x.sansPlace, 'data-simulation-sans-place'), ...liste('Si tu veux avancer', x.facultatif, 'data-simulation-facultatif')];
  const cours = tableau.toutes();
  const a = x.anatomie;
  const anatomie = a ? [h('p', { 'data-simulation-anatomie': String(a.cartes.length) }, `${texteDuree(a.min)} d'anatomie${x.vacances || x.repos ? ', si tu veux avancer' : ''} : ${a.etat === 'fait' ? 'fait' : `${pluriel(a.cartes.length, 'carte')} ${a.etat === 'encours' ? 'à finir' : 'à revoir'}`}.`)] : [];
  // Couleur de chaque cours ce jour-là, si je ne travaille pas d'ici là. Aucun bouton : rien ne se commence ici.
  const couleurs = cours.length ? [h('p', {}, h('strong', {}, 'Couleur des cours')), h('ul', { class: 'liste-simple', 'data-simulation-couleurs': '' }, ...cours.map((c) => {
    const { fraicheur: f, etat: { score } } = tableau.vue(c, jour);
    return h('li', {}, h('span', { class: `fraicheur ${f?.couleur ?? 'jamais'}`, 'data-couleur': f?.couleur ?? '' }, texteFraicheur(f)), ` ${tableau.chapitreDe(c)?.titre ?? c.titre}, ${textePages(tableau.pages(c).pages) || 'fiche en attente'}${score === null ? '' : `, score ${score}`}`);
  }))] : [];
  return [...(l.length ? l : [h('p', { 'data-simulation-j': '0' }, 'Aucun J ce jour-là.')]), ...anatomie, ...couleurs];
}

// « Valeurs par défaut » : vrai si quelque chose a changé.
export async function remettreRevisionParDefaut(rubrique: string): Promise<boolean> {
  const e = etatFlashcards();
  if (rubrique === 'flashcards') {
    const d = intervallesParDefaut();
    if (JSON.stringify(e.intervalles) === JSON.stringify(d)) return false;
    await modifierIntervalles((r) => { Object.assign(r, d); });
    return true;
  }
  // Les anciennes heures (`horaires`, étape 12) ne sont plus affichées ni modifiées : elles restent telles quelles.
  const { horaires: _, ...d } = reglagesTableauParDefaut();
  const { horaires: __, ...actuels } = lesReglagesTableau();
  let suivi = JSON.stringify(actuels) !== JSON.stringify(d);
  if (suivi) await modifierReglagesTableau((r) => { Object.assign(r, d); });
  if (JSON.stringify(lesPlages()) !== JSON.stringify(plagesParDefaut())) { await modifierPlages(() => plagesParDefaut()); suivi = true; }
  // Mes événements à ne pas compter sont des données, pas un réglage : ils restent.
  if (JSON.stringify(lesReglagesAgenda().coches) !== JSON.stringify(cochesParDefaut())) { await modifierReglagesAgenda((r) => { r.coches = cochesParDefaut(); }); void agenda.actualiser(); suivi = true; }
  if (JSON.stringify(e.vacances) === JSON.stringify(VACANCES_PAR_DEFAUT)) return suivi;
  await modifierVacances(() => structuredClone(VACANCES_PAR_DEFAUT));
  return true;
}
