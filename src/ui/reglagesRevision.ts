// Réglages de la révision (étape 10) : intervalles et plafond (rubrique « Flashcards »), vacances (rubrique « Planning et horaires »), et l'outil
// « Simuler une date » de la version de test, qui ne fait que lire.
import { MATIERES, matiere } from '../domain/matieres';
import { BORNES, dateLisible, intervallesParDefaut, isoDe, jourDe, MAITRISES, NOMS_MAITRISE, periodeValable, VACANCES_PAR_DEFAUT, type Intervalles, type Periode } from '../domain/revision';
import { DUREE_MAX, horaireValable, RANGS, reglesJParDefaut, TAILLES, type PeriodeHoraires, type ReglesJ, type Taille } from '../domain/methodeJ';
import { texteFraicheur } from '../domain/faireJ';
import { textePages } from '../domain/pagesLigne';
import { ANATOMIE_MAX, nomEntree, reglagesTableauParDefaut, texteDuree } from '../domain/tableau';
import { etatFlashcards, lesReglagesTableau, modifierIntervalles, modifierReglagesTableau, modifierVacances, revision, surChangementFlashcards, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { redessinPrudent } from './redessin';
import { ligneReglage } from './sauvegardes';

interface Bloc { element: HTMLElement; nettoyer: () => void }
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Une rubrique qui se relit : jamais redessinée pendant une frappe, jamais les valeurs par défaut à la place des vraies.
function bloc(nom: string, cle: () => unknown, contenu: () => HTMLElement[]): Bloc & { refaire: () => void } {
  const zone = h('div', { 'data-bloc': nom });
  let avant = '';
  const dessiner = (): void => {
    const k = etatFlashcards().charge ? JSON.stringify(cle()) : 'lecture';
    if (k === avant) return;
    avant = k;
    zone.replaceChildren(...(k === 'lecture' ? [h('p', { class: 'vide' }, 'Lecture de tes réglages…')] : contenu()));
  };
  dessiner();
  const prudent = redessinPrudent(zone, dessiner);
  const arret = surChangementFlashcards(prudent.redessiner);
  return { element: zone, nettoyer: () => { arret(); prudent.nettoyer(); }, refaire: () => { avant = ''; dessiner(); } };
}

// ---- intervalles -----------------------------------------------------------------------------------------------------------------
export function blocIntervalles(): Bloc {
  const champ = (nom: string, valeur: number, [min, max]: readonly [number, number], pas: string, poser: (r: Intervalles, n: number) => void): HTMLElement => {
    const x = h('input', { class: 'champ court', type: 'number', inputmode: pas === '1' ? 'numeric' : 'decimal', min: String(min), max: String(max), step: pas, value: String(valeur), 'aria-label': nom });
    const note = h('span', { class: 'message alerte-texte', role: 'status' });
    let garde = valeur; // dernière valeur enregistrée : un nombre refusé ne reste jamais affiché
    const lire = (): number | null => { const n = Number(x.value.replace(',', '.')); return x.value !== '' && n >= min && n <= max && (pas !== '1' || Number.isInteger(n)) ? n : null; };
    x.addEventListener('input', () => { // dès la frappe : fermer l'app sans quitter le champ ne perd rien
      const n = lire();
      note.textContent = n === null ? ` Entre ${min} et ${max}.` : '';
      if (n !== null && n !== garde) void enregistrement(modifierIntervalles((r) => poser(r, n))).then((ok) => { if (ok) garde = n; });
    });
    x.addEventListener('change', () => { if (lire() === null) { x.value = String(garde); note.textContent = ` Entre ${min} et ${max} : valeur précédente gardée.`; } });
    return h('span', {}, x, note);
  };
  const b = bloc('intervalles', () => etatFlashcards().intervalles, () => {
    const r = etatFlashcards().intervalles;
    const ligne = (nom: string, ...x: (Node | string)[]): HTMLElement => h('div', { class: 'reglage' }, h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, nom)), h('div', { class: 'reglage-valeur' }, ...x));
    return [
      ligneReglage('intervalles', ''),
      ...MAITRISES.map((n) => ligne(NOMS_MAITRISE[n],
        champ(`Jours, ${NOMS_MAITRISE[n]}`, r.jours[n], BORNES.jours, '1', (x, v) => { x.jours[n] = v; }), n > 2 ? ' jours au moins, ou ' : r.jours[n] > 1 ? ' jours' : ' jour',
        ...(n > 2 ? [champ(`Multiplicateur, ${NOMS_MAITRISE[n]}`, r.fois[n as 3 | 4], BORNES.fois, '0.1', (x, v) => { x.fois[n as 3 | 4] = v; }), ' fois l\'intervalle précédent'] : []))),
      ligneReglage('plafond-intervalle', h('span', {}, champ('Plafond en jours', r.plafond, BORNES.plafond, '1', (x, v) => { x.plafond = v; }), ' jours')),
    ];
  });
  return b;
}

// ---- vacances --------------------------------------------------------------------------------------------------------------------
interface Periodes { nom: string; reglage: string; lire: () => Periode[]; modifier: (f: (l: Periode[]) => Periode[]) => Promise<boolean>; vide: string; textes: { debut: string; fin: string; debutNeuf: string; finNeuf: string; autre: string; ajouter: string; supprimer: string } }
export const blocVacances = (): Bloc => blocPeriodes({
  nom: 'vacances', reglage: 'vacances', lire: () => etatFlashcards().vacances, modifier: modifierVacances, vide: 'Aucune période de vacances.',
  textes: { debut: 'Premier jour, période', fin: 'Dernier jour, période', debutNeuf: 'Premier jour de la nouvelle période', finNeuf: 'Dernier jour de la nouvelle période', autre: 'Autre période : du', ajouter: 'Ajouter une période', supprimer: 'Supprimer la période' },
});
export const blocPause = (): Bloc => blocPeriodes({
  nom: 'pause', reglage: 'pause-pedagogique', lire: () => lesReglagesTableau().pause, modifier: (f) => modifierReglagesTableau((r) => { r.pause = f(r.pause); }), vide: 'Aucune pause indiquée : le rattrapage est limité tous les jours.',
  textes: { debut: 'Début de la pause', fin: 'Fin de la pause', debutNeuf: 'Début d\'une nouvelle pause', finNeuf: 'Fin d\'une nouvelle pause', autre: 'Pause : du', ajouter: 'Ajouter une pause', supprimer: 'Supprimer la pause' },
});
function blocPeriodes(o: Periodes): Bloc {
  const nouvelle: Periode = { debut: '', fin: '' };
  const champDate = (nom: string, valeur: string, f: (v: string) => void): HTMLInputElement => {
    const x = h('input', { class: 'champ petit', type: 'date', value: valeur, 'aria-label': nom });
    x.addEventListener('input', () => f(x.value));
    return x;
  };
  const triees = (l: Periode[]): Periode[] => [...l].sort((a, b) => a.debut.localeCompare(b.debut));
  const b = bloc(o.nom, () => [o.lire(), revision.aujourdhui()], () => {
    const l = o.lire();
    const ligne = (p: Periode, i: number): HTMLElement => {
      const note = h('span', { class: 'message alerte-texte', role: 'status' });
      let garde = { ...p };
      const saisie = { ...p };
      const poser = (): void => {
        if (!periodeValable(saisie)) { note.textContent = ` Le dernier jour doit être le même ou après : ${dateLisible(jourDe(garde.debut)!, { day: 'numeric', month: 'long' })} au ${dateLisible(jourDe(garde.fin)!, { day: 'numeric', month: 'long' })} gardé.`; return; }
        note.textContent = '';
        const [de, vers] = [garde, { ...saisie }];
        void enregistrement(o.modifier((x) => triees(x.map((y) => (y.debut === de.debut && y.fin === de.fin ? vers : y))))).then((ok) => { if (ok) garde = vers; });
      };
      const jour = revision.aujourdhui();
      const enCours = jourDe(p.debut)! <= jour && jour <= jourDe(p.fin)!;
      return h('div', { class: 'reglage', [o.nom === 'vacances' ? 'data-periode' : 'data-pause']: `${p.debut}/${p.fin}` },
        h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, `Du ${dateLisible(jourDe(p.debut)!)} au ${dateLisible(jourDe(p.fin)!)}`, enCours ? h('span', { class: 'mention' }, 'en cours') : null), note),
        h('div', { class: 'reglage-valeur' }, champDate(`${o.textes.debut} ${i + 1}`, p.debut, (v) => { saisie.debut = v; poser(); }), ' au ', champDate(`${o.textes.fin} ${i + 1}`, p.fin, (v) => { saisie.fin = v; poser(); }),
          bouton('Supprimer', () => enregistrement(o.modifier((x) => x.filter((y) => y.debut !== garde.debut || y.fin !== garde.fin))), 'petit', { 'aria-label': `${o.textes.supprimer} ${i + 1}` })));
    };
    const message = h('span', { class: 'message alerte-texte', role: 'status' });
    return [
      ligneReglage(o.reglage, ''),
      ...(l.length ? l.map(ligne) : [h('p', { class: 'vide' }, o.vide)]),
      h('div', { class: 'actions nouvelle-periode', [`data-nouvelle-${o.nom === 'vacances' ? 'periode' : 'pause'}`]: '' }, h('span', { class: 'detail' }, o.textes.autre), champDate(o.textes.debutNeuf, nouvelle.debut, (v) => { nouvelle.debut = v; }), h('span', { class: 'detail' }, 'au'), champDate(o.textes.finNeuf, nouvelle.fin, (v) => { nouvelle.fin = v; }),
        bouton(o.textes.ajouter, async () => {
          if (!periodeValable(nouvelle)) { message.textContent = 'Choisis le premier et le dernier jour, dans l\'ordre.'; return; }
          const p = { ...nouvelle };
          if (await enregistrement(o.modifier((x) => triees([...x.filter((y) => y.debut !== p.debut || y.fin !== p.fin), p])))) { nouvelle.debut = nouvelle.fin = ''; b.refaire(); }
        }, 'petit'), message),
    ];
  });
  return b;
}

// ---- heures de révision et rattrapage (étape 12) -------------------------------------------------------------------------------------------
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const heure = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const minutes = (x: string): number | null => { const m = /^(\d\d):(\d\d)/.exec(x); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export function blocHoraires(): Bloc {
  let nouvelle = '';
  const b = bloc('horaires', () => [lesReglagesTableau().horaires, lesReglagesTableau().limite, lesReglagesTableau().anatomie], () => {
    const r = lesReglagesTableau();
    const periode = (p: PeriodeHoraires): HTMLElement => h('div', { class: 'horaires', 'data-horaires': p.des },
      h('div', { class: 'actions' }, h('strong', {}, `À partir du ${dateLisible(jourDe(p.des)!, { day: 'numeric', month: 'long', year: 'numeric' })}`),
        r.horaires.length > 1 ? bouton('Supprimer', () => enregistrement(modifierReglagesTableau((x) => { x.horaires = x.horaires.filter((y) => y.des !== p.des); })), 'petit', { 'aria-label': `Supprimer les heures à partir du ${p.des}` }) : null),
      ...JOURS.map((nom, k) => {
        const saisie = { ...p.jours[k]! };
        let garde = { ...saisie };
        const note = h('span', { class: 'message alerte-texte', role: 'status' });
        const champ = (quoi: 'debut' | 'fin', texte: string): HTMLInputElement => {
          const x = h('input', { class: 'champ petit', type: 'time', value: heure(saisie[quoi]), 'aria-label': `${nom}, ${texte}, à partir du ${p.des}` });
          x.addEventListener('input', () => {
            const m = minutes(x.value);
            if (m !== null) saisie[quoi] = m;
            if (m === null || !horaireValable(saisie)) { note.textContent = ` La fin doit être après le début, entre 4 h et minuit : ${heure(garde.debut)} à ${heure(garde.fin)} gardé.`; return; }
            note.textContent = '';
            const voulu = { ...saisie };
            void enregistrement(modifierReglagesTableau((y) => { const q = y.horaires.find((z) => z.des === p.des); if (q) q.jours[k] = { ...q.jours[k]!, ...voulu }; })).then((ok) => { if (ok) garde = voulu; });
          });
          return x;
        };
        return h('div', { class: 'horaire-jour' }, h('span', {}, nom), champ('debut', 'début'), 'à', champ('fin', 'fin'), note);
      }));
    const date = h('input', { class: 'champ petit', type: 'date', value: nouvelle, 'aria-label': 'Date de début des nouvelles heures' });
    date.addEventListener('input', () => { nouvelle = date.value; });
    const message = h('span', { class: 'message alerte-texte', role: 'status' });
    // Un nombre de minutes, enregistré dès la frappe.
    const champMinutes = (nom: string, max: number, cle: 'limite' | 'anatomie'): HTMLElement => {
      const x = h('input', { class: 'champ court', type: 'number', inputmode: 'numeric', min: '0', max: String(max), step: '1', value: String(r[cle]), 'aria-label': nom });
      const note = h('span', { class: 'message alerte-texte', role: 'status' });
      let garde = r[cle];
      const lire = (): number | null => { const n = Number(x.value); return x.value !== '' && Number.isInteger(n) && n >= 0 && n <= max ? n : null; };
      x.addEventListener('input', () => { const n = lire(); note.textContent = n === null ? ` Entre 0 et ${max}.` : ''; if (n !== null && n !== garde) void enregistrement(modifierReglagesTableau((y) => { y[cle] = n; })).then((ok) => { if (ok) garde = n; }); });
      x.addEventListener('change', () => { if (lire() === null) { x.value = String(garde); note.textContent = ` Entre 0 et ${max} : valeur précédente gardée.`; } });
      return h('span', {}, x, ' minutes', note);
    };
    return [
      ligneReglage('horaires', ''), ...r.horaires.map(periode),
      h('div', { class: 'actions', 'data-nouveaux-horaires': '' }, h('span', { class: 'detail' }, 'Autres heures à partir du'), date, bouton('Ajouter ces heures', async () => {
        const des = nouvelle;
        if (jourDe(des) === null) { message.textContent = 'Choisis la date de début.'; return; }
        if (lesReglagesTableau().horaires.some((x) => x.des === des)) { message.textContent = 'Des heures commencent déjà ce jour-là : change-les plus haut.'; return; }
        // Copiées de la période d'avant : il ne reste qu'à changer ce qui est différent.
        if (await enregistrement(modifierReglagesTableau((x) => { const avant = x.horaires.filter((y) => y.des < des).at(-1) ?? x.horaires[0]!; x.horaires = [...x.horaires, { des, jours: avant.jours.map((y) => ({ ...y })) }].sort((m, n) => m.des.localeCompare(n.des)); }))) { nouvelle = ''; b.refaire(); }
      }, 'petit'), message),
      ligneReglage('limite-rattrapage', champMinutes('Rattrapage par jour, en minutes', 600, 'limite')),
      ligneReglage('anatomie-jour', champMinutes('Anatomie chaque jour, en minutes', ANATOMIE_MAX, 'anatomie')),
    ];
  });
  return b;
}

// ---- durées, contenu et renforts des J (étape 12, livraison 2) ---------------------------------------------------------------------------------
export function blocReglesJ(): Bloc {
  const b = bloc('regles-j', () => lesReglagesTableau().j, () => {
    const j = lesReglagesTableau().j;
    // `refus` : pourquoi cette valeur ne va pas (hors bornes, ou deux seuils à l'envers) ; null : enregistrée dès la frappe.
    const champ = (nom: string, lire: (x: ReglesJ) => number, poser: (x: ReglesJ, n: number) => void, refus: (n: number) => string | null = (n) => (n >= 1 && n <= DUREE_MAX ? null : ` Entre 1 et ${DUREE_MAX}.`)): HTMLElement => {
      const x = h('input', { class: 'champ court', type: 'number', inputmode: 'numeric', step: '1', value: String(lire(j)), 'aria-label': nom });
      const note = h('span', { class: 'message alerte-texte', role: 'status' });
      const probleme = (): string | null => { const n = Number(x.value); return x.value === '' || !Number.isInteger(n) ? ' Un nombre entier.' : refus(n); };
      x.addEventListener('input', () => { const p = probleme(); note.textContent = p ?? ''; const n = Number(x.value); if (p === null && n !== lire(lesReglagesTableau().j)) void enregistrement(modifierReglagesTableau((r) => poser(r.j, n))); });
      x.addEventListener('change', () => { const p = probleme(); if (p !== null) { x.value = String(lire(lesReglagesTableau().j)); note.textContent = `${p} Valeur précédente gardée.`; } });
      return h('span', {}, x, note);
    };
    const ligne = (nom: string, ...x: (Node | string)[]): HTMLElement => h('div', { class: 'reglage' }, h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, nom)), h('div', { class: 'reglage-valeur' }, ...x));
    // Le premier seuil est toujours sous le second : sinon, aucun J « normal » ni renfort moyen.
    const bas = (autre: (r: ReglesJ) => number) => (n: number): string | null => { const m = autre(lesReglagesTableau().j); return n >= 0 && n < m ? null : ` Entre 0 et ${m - 1}.`; };
    const haut = (autre: (r: ReglesJ) => number) => (n: number): string | null => { const m = autre(lesReglagesTableau().j); return n > m && n <= 100 ? null : ` Entre ${m + 1} et 100.`; };
    const NOMS: Record<Taille, string> = { 30: 'Renfort long', 20: 'Renfort moyen, ou sans score', 10: 'Renfort court' };
    return [
      ligneReglage('durees-j', ''),
      ...RANGS.map((r) => ligne(`J${r}`, champ(`Durée du J${r}`, (x) => x.durees[r], (x, n) => { x.durees[r] = n; }), ' minutes')),
      ligne('J0 d\'anatomie', champ('Durée du J0 d\'anatomie', (x) => x.j0Anatomie, (x, n) => { x.j0Anatomie = n; }), ' minutes, quelle que soit la durée du CM'),
      ligneReglage('seuils-contenu', ''),
      ligne('J complet', 'score sous ', champ('Seuil du J complet', (x) => x.contenu.complet, (x, n) => { x.contenu.complet = n; }, bas((x) => x.contenu.court))),
      ligne('J court', 'score à partir de ', champ('Seuil du J court', (x) => x.contenu.court, (x, n) => { x.contenu.court = n; }, haut((x) => x.contenu.complet))),
      ligneReglage('renforts', ''),
      ligne('Renfort long', 'score sous ', champ('Seuil du renfort long', (x) => x.renfort.long, (x, n) => { x.renfort.long = n; }, bas((x) => x.renfort.bref))),
      ligne('Renfort court', 'score à partir de ', champ('Seuil du renfort court', (x) => x.renfort.bref, (x, n) => { x.renfort.bref = n; }, haut((x) => x.renfort.long))),
      ...[...TAILLES].reverse().map((t) => ligne(NOMS[t], champ(`Durée : ${NOMS[t]}`, (x) => x.renfort.durees[t], (x, n) => { x.renfort.durees[t] = n; }), ' minutes')),
      h('div', { class: 'actions' }, bouton('Revenir aux valeurs de départ des J', async () => { if (await enregistrement(modifierReglagesTableau((r) => { r.j = reglesJParDefaut(); }))) b.refaire(); }, 'petit', { 'data-j-depart': '' })),
    ];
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
      : { desactive: 'désactivé dans les réglages', vacances: 'aucun pendant les vacances', vide: 'rien à revoir' }[e.etat];
    const lignes = MATIERES.filter((m) => etatFlashcards().cartes.some((c) => c.matiere === m.id && c.etat === 'active')).map((m) => ({ m, p: revision.matiere(m.id, jour) }));
    resultat.replaceChildren(
      h('p', {}, `${dateLisible(jour, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${vacances ? ' : vacances' : ''}, si tu ne révises rien d'ici là.`),
      h('p', { 'data-simulation-eclair': '' }, `J éclair : ${eclair}.`),
      lignes.length ? h('table', { class: 'tableau' }, h('thead', {}, h('tr', {}, ...['Matière', 'À revoir', 'Nouvelles', 'Nouvelles à part'].map((x) => h('th', {}, x)))),
        h('tbody', {}, ...lignes.map(({ m, p }) => h('tr', { 'data-simulation-matiere': m.id }, h('td', {}, m.court), h('td', {}, String(p.dues.length)), h('td', {}, String(p.nouvelles.length)), h('td', {}, String(p.aPart)))))) : h('p', { class: 'vide' }, 'Aucune carte.'),
      ...simulerJ(jour));
  };
  const x = h('input', { class: 'champ petit', type: 'date', 'aria-label': 'Date à simuler' });
  x.addEventListener('input', () => { iso = x.value; calculer(); });
  const demain = bouton('Demain', () => { iso = x.value = isoDe(revision.aujourdhui() + 1); calculer(); }, 'petit');
  return { element: h('div', { 'data-bloc': 'simuler' }, ligneReglage('simuler-date', x, demain), resultat), nettoyer: surChangementFlashcards(calculer) };
}

// Les J de ce jour-là : la même liste que l'onglet Planning, calculée sur ce qui est en mémoire.
function simulerJ(jour: number): HTMLElement[] {
  if (jour < tableau.aujourdhui()) return [h('p', { class: 'detail' }, 'J : seulement pour aujourd\'hui et les jours qui viennent.')];
  const x = tableau.liste(jour);
  const liste = (nom: string, l: typeof x.aujourdhui, attr: string): HTMLElement[] => (l.length ? [h('p', {}, h('strong', {}, nom)), h('ol', { class: 'liste-simple', [attr]: String(l.length) }, ...l.map((e) => h('li', {}, `${nomEntree(e)} : ${tableau.chapitreDe(e.ligne)?.titre ?? e.ligne.titre}, ${textePages(tableau.pages(e.ligne).pages) || 'fiche en attente'} (${matiere(e.ligne.m)!.court}), ${texteDuree(e.duree)}${e.renfort ? '' : `, J ${e.contenu}`}${e.retard ? `, prévu le ${dateLisible(e.date, { day: 'numeric', month: 'long' })}` : ''}`)))] : []);
  const l = [...liste('J de ce jour', x.aujourdhui, 'data-simulation-j'), ...liste('Plus tard', x.plusTard, 'data-simulation-plus-tard'), ...liste('Si tu veux avancer', x.facultatif, 'data-simulation-facultatif')];
  const cours = tableau.toutes();
  const a = x.anatomie;
  const anatomie = a ? [h('p', { 'data-simulation-anatomie': String(a.cartes.length) }, `${texteDuree(a.min)} d'anatomie${x.vacances ? ', si tu veux avancer' : ''} : ${a.etat === 'fait' ? 'fait' : `${pluriel(a.cartes.length, 'carte')} ${a.etat === 'encours' ? 'à finir' : 'à revoir'}`}.`)] : [];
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
  const d = reglagesTableauParDefaut();
  const suivi = JSON.stringify(lesReglagesTableau()) !== JSON.stringify(d);
  if (suivi) await modifierReglagesTableau((r) => { Object.assign(r, d); });
  if (JSON.stringify(e.vacances) === JSON.stringify(VACANCES_PAR_DEFAUT)) return suivi;
  await modifierVacances(() => structuredClone(VACANCES_PAR_DEFAUT));
  return true;
}
