// « Version du cours » sur la page d'un chapitre (biostatistique, domain/versions.ts) : le prof reprend le cours de 2025-2026 ou celui de 2024-2025,
// je choisis ici, et tout suit (fiche, sommaire, parties, flashcards). Toucher un bouton n'écrit que ce choix.
import type { Chapitre } from '../domain/chapitres';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, ANNEE_PRECEDENTE } from '../domain/matieres';
import { choisirVersion } from '../services/cours';
import { generationDe } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';

export function blocVersion(c: Chapitre): HTMLElement | null {
  const x = c.choix;
  if (!x) return null;
  const choisir = (version: string) => () => enregistrement(choisirVersion(c, version), 'version du cours');
  const defaut = !x.choisie && !x.absente;
  const enSommeil = x.versions.filter((v) => v.numero !== c.numero).map((v) => v.version).join(' et '); // vide : 2025-2026 et 2026-2027 partagent leurs cartes
  const pauses = x.versions.filter((v) => v.numero !== c.numero && generationDe(c.matiere, v.numero)?.travail).map((v) => v.version);
  return h('section', { class: 'bloc-version', 'data-version-cours': c.version, 'data-version-choisie': x.choisie ?? '' },
    x.absente ? h('p', { class: 'message alerte-texte', 'data-version-absente': '' }, `La fiche ${x.absente}, que tu avais choisie, n'est plus dans le site. Ses cartes sont gardées. En attendant, tu vois la fiche ${c.version} : pour travailler avec elle, choisis-la ci-dessous.`) : null,
    h('div', { class: 'actions', role: 'group', 'aria-label': 'Version du cours' }, h('span', { class: 'version-titre' }, 'Version du cours :'),
      ...x.versions.map((v) => bouton(`${v.version}${defaut && v.version === c.version ? ' (par défaut)' : ''}`, choisir(v.version), 'version', { 'data-version': v.version, 'aria-pressed': String(!x.absente && v.version === c.version) }))),
    x.absente || (!defaut && !enSommeil) ? null : h('p', { class: 'detail' }, defaut
      ? 'Au début du CM, touche la version que le prof reprend. Chaque version a ses propres cartes et sa propre progression.'
      : `Les cartes de ${enSommeil} sont en sommeil : ni affichées, ni à réviser, jamais effacées. Elles reviennent avec leur niveau et leurs dates si tu changes.`),
    x.versions.some((v) => v.version === ANNEE_COURANTE) && x.versions.some((v) => v.version === ANNEE_PRECEDENTE)
      ? h('p', { class: 'detail', 'data-meme-cartes': '' }, `${ANNEE_COURANTE} est la mise à jour de ${ANNEE_PRECEDENTE} : ces deux-là partagent les mêmes cartes et la même progression.`) : null,
    ...pauses.map((v) => h('p', { class: 'detail', 'data-generation-en-pause': v }, `La génération des flashcards de ${v} est en pause : elle reprendra si tu reviens à cette version.`)),
    x.proposee && x.choisie ? h('div', { class: 'encadre', 'data-version-proposee': x.proposee },
      h('p', {}, h('strong', {}, `Une fiche ${x.proposee} est arrivée pour ce cours.`), ` Rien n'a changé : tu es toujours sur ${x.choisie}.`),
      x.choisie === ANNEE_ANCIENNE ? h('p', { class: 'detail' }, `Si tu passes à ${x.proposee}, tes cartes de ${ANNEE_ANCIENNE} se mettent en sommeil.`) : null,
      h('div', { class: 'actions' }, bouton(`Passer à ${x.proposee}`, choisir(x.proposee), 'petit', { 'data-passer-version': '' }), bouton(`Garder ${x.choisie}`, choisir(x.choisie), 'petit', { 'data-garder-version': '' }))) : null);
}
