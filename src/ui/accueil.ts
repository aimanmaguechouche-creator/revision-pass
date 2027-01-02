// L'onglet Accueil (étape 15) : l'heure, l'agenda du jour, le grand bloc « Ma journée », trois petits blocs et le pense-bête. Rien n'est écrit d'ici
// (les notes : ui/penseBete.ts). Les blocs de l'agenda sont ceux de l'onglet Agenda (domain/semaine.ts), le plan n'est calculé qu'une fois par dessin.
import { alertes, type Alerte } from '../domain/alertes';
import { grandBloc, joursAvant, type Travail, sensGlisser } from '../domain/accueil';
import { idDe } from '../domain/faireJ';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import { minuteDuJour } from '../domain/methodeJ';
import { texteHeure } from '../domain/plages';
import { dateLisible, jourDe, vacancesLe } from '../domain/revision';
import type { RouteSeance } from '../domain/routes';
import { heure, unJour, type BlocSemaine, type Colonne } from '../domain/semaine';
import { texteDuree } from '../domain/tableau';
import { base, sauvegarde, surChangementBase } from '../services/donnees';
import { surChangementCours } from '../services/cours';
import { agenda, etatFlashcards, revision, surChangementFlashcards, tableau, tutorat } from '../services/flashcards';
import { boutonReglages } from './boutonReglages';
import { enDeplacement } from './deplacer';
import { h } from './dom';
import { icone } from './icones';
import { cartesParMatiere } from './journee';
import { penseBete } from './penseBete';
import { demanderAuPlanning } from './planning';
import { parImage, redessinPrudent } from './redessin';
import { partirDeAccueil } from './retourLecture';
import { lancerSeance } from './seance';
import { NOM_PUCE } from './segments';
import { commencesDuJour, sourcesAlertes } from './sourcesAlertes';
import { sourcesSemaine } from './sourcesSemaine';
import { couleurDe, iconeDeMatiere } from './tuile';

interface AFaire extends Travail { cle: string; m: IdMatiere | null; titre: string; sous: string; icone: string; couleur: string; route: RouteSeance; minutes?: number }
const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;
const majuscule = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const couleurBloc = (b: BlocSemaine): string => (b.style === 'fait' ? 'couleur-fait' : b.m ? couleurDe(b.m) : b.ref.t === 'place' ? (b.ref.place.genre === 'cartes' ? 'couleur-cartes' : b.ref.place.genre === 'eclair' ? 'couleur-eclair' : 'couleur-libre') : 'couleur-libre');
const iconeBloc = (b: BlocSemaine): string => (b.m ? iconeDeMatiere(b.m) : b.ref.t === 'occupe' ? 'Ban' : b.ref.t === 'place' ? ({ cartes: 'Layers', eclair: 'Zap', reserve: 'Lock', relire: 'BookOpen', anatomie: 'Bone', j: 'Calendar' } as const)[b.ref.place.genre] : b.ref.t === 'cours' ? 'GraduationCap' : 'Calendar');
// La clé du même bloc dans « Ma journée » ; `null` : il n'y a pas de bloc à ouvrir.
function clePlanning(b: BlocSemaine): string | null {
  const r = b.ref;
  if (r.t === 'j' || r.t === 'fait') return b.cle;
  if (r.t === 'cours') return `edt:${r.cours.id}`;
  if (r.t === 'tutorat') return `tut:${r.creneau.id}`;
  if (r.t === 'google') return `evt:${r.passage.id}`;
  if (r.t === 'occupe') return `bloc:${r.bloc.id}`;
  if (r.t !== 'place') return null;
  const [genre, , rang] = b.cle.split(':');
  return r.place.genre === 'anatomie' ? 'anatomie' : rang === undefined ? null : `${genre}:${rang}`;
}
function sousBloc(b: BlocSemaine): string {
  const r = b.ref, duree = b.debut !== null && b.fin !== null ? texteDuree(b.fin - b.debut) : '';
  if (b.style === 'fait') return ['Fait', b.m ? matiere(b.m)!.court : null].filter(Boolean).join(', ');
  if (r.t === 'j') return [matiere(r.e.ligne.m)!.court, texteDuree(r.e.duree), b.style === 'prevu' ? 'prévu' : null].filter(Boolean).join(', ');
  if (r.t === 'tutorat') return `Tutorat, ${duree}`;
  if (r.t === 'google') return ['Google Agenda', duree].filter(Boolean).join(', ');
  return duree;
}

export function ecranAccueil(): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-accueil', 'data-ecran': 'accueil' });
  let jourVu: number | null = null; // null : aujourd'hui
  let aCadrer = true; // l'agenda montre le bloc en cours à l'ouverture et à chaque changement de jour
  let dessinee = -1; // la minute du dernier dessin
  let calculs: ReturnType<typeof tableau.ensemble> | null = null;
  const ensemble = (): ReturnType<typeof tableau.ensemble> => (calculs ??= tableau.ensemble());

  const titreDate = h('h1', {}), titreHeure = h('span', { 'data-heure': '' });
  const corps = h('div', { class: 'acc-corps' }), fenetres = h('div', {});
  ecran.append(h('header', { class: 'acc-haut' }, h('div', { class: 'acc-date' }, titreDate, titreHeure),
    // L'état de la sauvegarde (le nuage) vient s'y poser : `marquerActif`, src/ui/coque.ts. Cet en-tête n'est jamais refait.
    h('div', { class: 'accueil-etat' }, h('span', { class: 'accueil-fente', 'data-fente-nuage': '' }), boutonReglages('#/reglages', 'Réglages', 44))), corps, fenetres);

  const aller = (a: Alerte): void => {
    const auj = tableau.aujourdhui();
    if (a.genre === 'sauvegarde') {
      redessine();
      const nuage = document.querySelector<HTMLElement>('[data-nuage]');
      if (nuage?.getAttribute('aria-expanded') === 'false') nuage.click();
      return;
    }
    const section = { ressenti: '[data-sans-ressenti]', completer: '[data-a-confirmer], [data-a-verifier]', 'sans-place': '[data-sans-jour]' } as const;
    const c = a.genre === 'colle' ? tutorat.colles(auj + 1)[0] : undefined, j = a.genre === 'commence' ? commencesDuJour()[0] : undefined;
    demanderAuPlanning({ journee: c ? { jour: auj + 1, bloc: `tut:${c.id}` } : j ? { bloc: `j:${j.j}` } : { section: section[a.genre as keyof typeof section] } });
  };
  const pense = penseBete({ redessine: () => redessine(), aller });

  // « Commencer » : la même porte que partout (`lancerSeance`) ; la séance ramène ici.
  async function lancer(r: RouteSeance, b: HTMLElement): Promise<void> {
    partirDeAccueil();
    try { await lancerSeance(r); } catch (e) { b.after(h('span', { class: 'message alerte-texte', role: 'alert' }, e instanceof Error ? e.message : 'Impossible.')); }
  }

  // ---- agenda du jour ------------------------------------------------------------------------------------------------------------
  // Glisser le doigt vers la gauche ou la droite change de jour, comme les flèches. Le défilement de haut en bas reste au navigateur (`touch-action`).
  let doigt: { x: number; y: number } | null = null;
  corps.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    doigt = e.touches.length === 1 && t && (e.target as Element).closest('.acc-agenda') ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  corps.addEventListener('touchcancel', () => { doigt = null; });
  corps.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], d0 = doigt;
    doigt = null;
    const sens = d0 && t ? sensGlisser(t.clientX - d0.x, t.clientY - d0.y) : 0;
    if (!sens) return;
    if (e.cancelable) e.preventDefault(); // le geste n'est pas un appui sur le bloc (non annulable pendant qu'un défilement finit)
    changerJour((jourVu ?? tableau.aujourdhui()) + sens);
  });
  function changerJour(j: number): void {
    const auj = tableau.aujourdhui();
    if (j < auj) return;
    jourVu = j === auj ? null : j;
    aCadrer = true;
    redessine();
  }
  function ligneAgenda(b: BlocSemaine, maintenant: number | null): HTMLElement {
    const enCours = maintenant !== null && b.style !== 'fait' && !b.discret && b.debut !== null && b.fin !== null && b.debut <= maintenant && maintenant < b.fin;
    const fait = b.style === 'fait';
    const x = h('button', { type: 'button', class: `ligne ${couleurBloc(b)}${fait ? ' fait' : ''}${enCours ? ' encours' : ''}`, 'data-bloc-acc': b.cle, ...(enCours ? { 'data-encours': '' } : {}) },
      h('span', { class: 'heure' }, ...(b.debut === null ? ['journée'] : b.vers ? ['vers', h('b', {}, heure(b.debut))] : [h('b', {}, heure(b.debut)), b.fin === null ? '' : heure(b.fin)])),
      h('span', { class: 'fil', 'aria-hidden': 'true' }),
      h('span', { class: `bloc s-${b.style}${b.retard ? ' retard' : ''}` }, h('span', { class: 'bloc-textes' }, h('strong', {}, b.titre),
        h('span', { class: 'bloc-sous' }, enCours ? h('span', { class: 'maintenant' }, 'Maintenant') : null, fait ? icone('Check', 14) : null, sousBloc(b))), icone(iconeBloc(b), enCours ? 30 : 24)));
    x.addEventListener('click', () => demanderAuPlanning({ journee: { jour: b.jour, ...(clePlanning(b) ? { bloc: clePlanning(b)! } : {}) } }));
    return x;
  }
  function vueAgenda(c: Colonne, auj: number): HTMLElement {
    const fleche = (nom: string, i: string, j: number, attrs: Record<string, string | boolean>): HTMLElement => {
      const b = h('button', { type: 'button', class: 'fleche', 'aria-label': nom, ...attrs }, icone(i, 20));
      b.addEventListener('click', () => changerJour(j));
      return b;
    };
    const retour = h('button', { type: 'button', class: 'retour-jour', 'data-jour-aujourdhui': '' }, 'Aujourd\'hui');
    retour.addEventListener('click', () => changerJour(auj));
    const blocs = [...c.journee, ...c.blocs], maintenant = c.jour === auj ? minuteDuJour(Date.now()) : null;
    return h('section', { class: 'grand acc-agenda', 'data-agenda-jour': String(c.jour - auj) },
      h('div', { class: 'haut' }, h('h2', {}, c.jour === auj ? 'Agenda du jour' : majuscule(dateLisible(c.jour, { weekday: 'long', day: 'numeric', month: 'short' }))),
        h('div', { class: 'acc-nav' }, fleche('Jour précédent', 'ChevronLeft', c.jour - 1, { 'data-jour-avant': '', disabled: c.jour <= auj }), retour, fleche('Jour suivant', 'ChevronRight', c.jour + 1, { 'data-jour-apres': '' }))),
      h('div', { class: 'acc-blocs', 'data-defile-acc': 'agenda' }, ...(blocs.length ? blocs.map((b) => ligneAgenda(b, maintenant))
        : [h('p', { class: 'vide', 'data-agenda-vide': '' }, c.repos ? 'Jour de repos' : c.vacances ? 'Vacances' : 'Rien de prévu')])));
  }

  // ---- le grand bloc et les trois petits -------------------------------------------------------------------------------------------
  function travaux(c: Colonne): AFaire[] {
    const liste = ensemble().liste, l: AFaire[] = [];
    const leJ = (cle: string, ligne: NonNullable<ReturnType<typeof tableau.ligne>>, j: string, titre: string, minutes: number | null, debut: number | null, fin: number | null, commence: boolean): void => {
      const s = revision.seanceJ(j), cartes = s?.seance.tous?.length ?? tableau.cartesDe(ligne).length;
      l.push({ cle, m: ligne.m, titre, sous: [matiere(ligne.m)!.court, cartes ? pluriel(cartes, 'carte') : null, minutes === null ? null : texteDuree(minutes)].filter(Boolean).join(', '), icone: iconeDeMatiere(ligne.m), couleur: couleurDe(ligne.m), debut, fin, commence: commence || !!s, route: { g: 'j', j }, ...(minutes === null ? {} : { minutes }) });
    };
    for (const b of [...c.journee, ...c.blocs]) {
      const r = b.ref, duree = b.debut !== null && b.fin !== null ? b.fin - b.debut : null;
      if (r.t === 'j' && !r.e.ligne.prevu) leJ(b.cle, r.e.ligne, idDe(r.e.ligne.id, r.e.r, r.e.renfort), b.titre, r.e.duree, b.debut, b.fin, !!r.e.commence);
      else if (r.t === 'j-commence') leJ(b.cle, r.ligne, r.j, b.titre.replace(/^Commencé hier : /, ''), null, null, null, true);
      else if (r.t === 'place' && r.place.genre === 'cartes') {
        const x = cartesParMatiere(b.m ? [b.m] : liste.aRevoir)[0];
        if (x) l.push({ cle: b.cle, m: x.m, titre: 'Cartes à revoir', sous: [matiere(x.m)!.court, x.compte, duree === null ? null : texteDuree(duree)].filter(Boolean).join(', '), icone: 'Layers', couleur: couleurDe(x.m), debut: b.debut, fin: b.fin, commence: x.commencee, route: { g: 'matiere', m: x.m, planning: true } });
      } else if (r.t === 'place' && r.place.genre === 'eclair') {
        const x = revision.eclair();
        // Sans place et pas commencé, il est facultatif : il n'empêche pas « C'est fait pour aujourd'hui ».
        if ((x.etat === 'pret' && b.debut !== null) || x.etat === 'encours') l.push({ cle: b.cle, m: x.m, titre: 'J éclair', sous: [matiere(x.m)!.court, duree === null ? null : texteDuree(duree)].filter(Boolean).join(', '), icone: 'Zap', couleur: couleurDe(x.m), debut: b.debut, fin: b.fin, commence: x.etat === 'encours', route: { g: 'eclair', planning: true } });
      } else if (r.t === 'place' && r.place.genre === 'anatomie') {
        const a = liste.anatomie;
        if (a && a.etat !== 'fait') l.push({ cle: b.cle, m: null, titre: `${texteDuree(a.min)} d'anatomie`, sous: pluriel(a.cartes.length, 'carte'), icone: 'Bone', couleur: 'couleur-anat-tronc', debut: b.debut, fin: b.fin, commence: a.etat === 'encours', route: { g: 'anatomie' } });
      }
    }
    // Un J commencé qu'aucun bloc ne montre (jour de repos, J passé à un autre jour).
    for (const { j, nom } of commencesDuJour()) {
      const s = revision.seanceJ(j), ligne = s && tableau.ligne(s.seance.l!);
      if (ligne && !l.some((x) => x.route.g === 'j' && x.route.j === j)) leJ(`j:${j}`, ligne, j, nom, null, null, null, true);
    }
    return l;
  }
  const jFaits = (auj: number): number => tableau.toutes().reduce((n, x) => n + tableau.joursDe(x.id).filter((j) => j.etat === 'fait' && j.d === auj).length, 0);

  function grand(l: AFaire[], auj: number, faits: number): HTMLElement {
    const x = grandBloc({ travaux: l, minute: minuteDuJour(Date.now()), repos: tableau.repos(auj), vacances: !!vacancesLe(auj, tableau.lesVacances()), faits });
    if (x.etat !== 'travail') {
      const [i, titre] = { fait: ['Check', 'C\'est fait pour aujourd\'hui'], rien: ['Calendar', 'Rien de prévu aujourd\'hui'], repos: ['Moon', 'Jour de repos'], vacances: ['Sun', 'C\'est les vacances, rien n\'est obligatoire'] }[x.etat] as [string, string];
      const cartes = revision.revuesLe(auj);
      return h('div', { class: `acc-grand calme ${x.etat}`, 'data-grand': x.etat }, h('span', { class: 'rond-icone', 'aria-hidden': 'true' }, icone(i, 32)),
        h('div', {}, h('p', { class: 'g-titre' }, titre), x.etat === 'fait' ? h('p', { class: 'g-sous' }, `${faits} J fait${faits > 1 ? 's' : ''}${cartes ? ` et ${pluriel(cartes, 'carte revue', 'cartes revues')}` : ''}`) : null));
    }
    const t = x.travail;
    const quand = x.quand === 'reprendre' ? 'Commencé, à reprendre' : t.debut === null ? 'À faire' : x.quand === 'prochain' ? `À faire à ${texteHeure(t.debut)}` : `À faire maintenant, ${texteHeure(t.debut)}`;
    const b = h('button', { type: 'button', class: 'g-commencer', 'data-commencer-accueil': '', ...verrou() }, icone('Play', 22), t.commence ? 'Reprendre' : 'Commencer');
    b.addEventListener('click', () => { void lancer(t.route, b); });
    return h('div', { class: `acc-grand travail ${t.couleur}`, 'data-grand': 'travail', 'data-quand': x.quand }, h('span', { class: 'g-filigrane', 'aria-hidden': 'true' }, icone(t.icone, 230)),
      h('div', { class: 'g-textes' }, h('p', { class: 'g-quand' }, quand), h('p', { class: 'g-titre' }, t.titre), h('p', { class: 'g-sous' }, t.sous)), b);
  }

  function carteJ(l: AFaire[], faits: number): HTMLElement {
    // Ce qui reste : les J de la liste du jour qui ne sont pas faits (jamais un J prévu).
    const reste = l.filter((x) => x.route.g === 'j'), total = faits + reste.length;
    const minutes = reste.reduce((n, x) => n + (x.minutes ?? 0), 0);
    const perimetre = 2 * Math.PI * 25, part = total ? (faits / total) * perimetre : 0;
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ width: '62', height: '62', viewBox: '0 0 62 62', role: 'img', 'aria-label': total ? `${faits} J fait${faits > 1 ? 's' : ''} sur ${total}` : 'Aucun J aujourd\'hui' })) svg.setAttribute(k, v);
    for (const [couleur, trait] of [['#2c3757', ''], ['#8fdcff', part ? `${part.toFixed(1)} ${perimetre.toFixed(1)}` : '']] as const) {
      if (couleur === '#8fdcff' && !trait) continue;
      const c = document.createElementNS(NS, 'circle');
      for (const [k, v] of Object.entries({ cx: '31', cy: '31', r: '25', fill: 'none', stroke: couleur, 'stroke-width': '8', ...(trait ? { 'stroke-linecap': 'round', 'stroke-dasharray': trait, transform: 'rotate(-90 31 31)' } : {}) })) c.setAttribute(k, v);
      svg.append(c);
    }
    return h('div', { class: 'carte acc-mes-j', 'data-mes-j': `${faits}/${total}` }, h('div', {}, 'Mes J', h('b', {}, total ? `${faits} sur ${total}` : 'Aucun'), h('span', { class: 'petit-texte' }, minutes ? `${texteDuree(minutes)} restantes` : total ? 'Tout est fait' : 'Aucun J aujourd\'hui')), svg as unknown as Node);
  }
  function carteCartes(): HTMLElement {
    const liste = ensemble().liste, commencees = revision.aReprendre().flatMap(({ seance: s }) => (s.g === 'matiere' ? [s.m] : []));
    const l = cartesParMatiere(MATIERES.map((m) => m.id).filter((m) => liste.aRevoir.includes(m) || commencees.includes(m)));
    const n = l.reduce((k, x) => k + Number(x.compte.split(' ')[0]), 0), premiere = cartesParMatiere(liste.aRevoir.length ? liste.aRevoir : commencees)[0];
    const b = h('button', { type: 'button', class: premiere ? 'reviser' : 'a-jour', 'data-reviser': '', disabled: !premiere || base.lectureSeule !== null }, premiere ? 'Réviser' : 'À jour');
    if (premiere) b.addEventListener('click', () => { void lancer({ g: 'matiere', m: premiere.m, planning: true }, b); });
    return h('div', { class: 'carte acc-cartes', 'data-cartes-revoir': String(n) }, h('span', {}, h('b', {}, String(n)), ` ${n > 1 ? 'cartes' : 'carte'} à revoir`), b);
  }
  function carteConcours(auj: number): HTMLElement {
    const reste = joursAvant(auj, jourDe('2027-05-03')!);
    return h('div', { class: 'carte acc-concours', 'data-concours': String(reste) }, h('b', {}, reste >= 0 ? `J-${reste}` : 'Concours'), h('span', { class: 'petit-texte' }, reste >= 0 ? ' avant le 3 mai' : ' passé'),
      h('div', { class: 'barres', role: 'img', 'aria-label': `Maîtrise des ${MATIERES.length} matières : ${MATIERES.map((m) => { const s = tableau.scoreDeLaMatiere(m.id); return `${NOM_PUCE[m.id]} ${s === null ? 'sans score' : `${s} sur 100`}`; }).join(', ')}` },
        ...MATIERES.map((m) => {
          const s = tableau.scoreDeLaMatiere(m.id), barre = h('span', { class: s === null ? 'sans-score' : couleurDe(m.id), 'data-barre': m.id, 'data-score': s === null ? '' : String(s) });
          if (s !== null) barre.style.height = `${Math.max(8, s)}%`;
          return barre;
        })));
  }

  // ---- le dessin -------------------------------------------------------------------------------------------------------------------
  const dessiner = (): void => {
    if (enDeplacement()) return; // une note est sous mon doigt : la redessiner me la ferait lâcher
    calculs = null;
    const maintenant = Date.now();
    dessinee = Math.floor(maintenant / 60_000);
    titreDate.textContent = majuscule(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(maintenant));
    titreHeure.textContent = texteHeure(minuteDuJour(maintenant) % (24 * 60));
    const defilements = new Map([...corps.querySelectorAll<HTMLElement>('[data-defile-acc]')].map((x) => [x.dataset.defileAcc!, x.scrollTop]));
    const fenetreAvant = fenetres.querySelector('.fenetre-corps')?.scrollTop ?? 0;
    if (!etatFlashcards().charge || !tableau.charge) { corps.replaceChildren(h('p', { class: 'vide', 'data-chargement': '' }, 'Chargement…')); fenetres.replaceChildren(); return; }
    const auj = tableau.aujourdhui();
    if (jourVu !== null && jourVu <= auj) jourVu = null;
    const sources = sourcesSemaine(ensemble), duJour = unJour(auj, sources), vu = jourVu === null ? duJour : unJour(jourVu, sources);
    const liste = travaux(duJour), faits = jFaits(auj), lesAlertes = alertes(sourcesAlertes(() => ensemble().liste, maintenant));
    corps.replaceChildren(vueAgenda(vu, auj), h('div', { class: 'acc-droite' },
      h('section', { class: 'grand acc-journee' }, h('h2', {}, 'Ma journée'), grand(liste, auj, faits),
        h('div', { class: 'acc-trois' }, carteJ(liste, faits), carteCartes(), carteConcours(auj))),
      pense.bloc(lesAlertes)));
    const f = pense.fenetres(lesAlertes);
    fenetres.replaceChildren(...(f ? [f] : []));
    for (const x of corps.querySelectorAll<HTMLElement>('[data-defile-acc]')) x.scrollTop = defilements.get(x.dataset.defileAcc!) ?? 0;
    const corpsFenetre = fenetres.querySelector('.fenetre-corps');
    if (corpsFenetre) corpsFenetre.scrollTop = fenetreAvant;
    if (aCadrer) requestAnimationFrame(cadrer);
  };
  // Le bloc en cours (sinon le prochain) est visible ; seule la colonne bouge.
  function cadrer(): void {
    const zone = corps.querySelector<HTMLElement>('[data-defile-acc="agenda"]');
    if (!zone || !zone.clientHeight) return; // pas encore à l'écran : au prochain dessin
    aCadrer = false;
    const m = minuteDuJour(Date.now()), blocs = [...zone.querySelectorAll<HTMLElement>('[data-bloc-acc]')];
    const cible = zone.querySelector<HTMLElement>('[data-encours]') ?? (jourVu === null ? blocs.find((x) => { const h0 = x.querySelector('.heure b')?.textContent?.split(':'); return !!h0 && Number(h0[0]) * 60 + Number(h0[1]) >= m; }) : null);
    zone.scrollTop = cible ? Math.max(0, cible.offsetTop - zone.offsetTop - 60) : 0;
  }

  const prudent = redessinPrudent(ecran, dessiner);
  const redessine = (): void => prudent.apresAction();
  const annonces = parImage(prudent.redessiner);
  const horloge = setInterval(() => { if (Math.floor(Date.now() / 60_000) !== dessinee) annonces.demander(); }, 5000);
  const arrets = [surChangementFlashcards(annonces.demander), agenda.surChangement(annonces.demander), surChangementCours(annonces.demander), sauvegarde.surChangement(annonces.demander), surChangementBase(annonces.demander), annonces.arreter, prudent.nettoyer, () => clearInterval(horloge)];
  dessiner();
  return { element: ecran, nettoyer: () => arrets.forEach((a) => a?.()) };
}
