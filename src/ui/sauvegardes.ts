// Rubrique « Sauvegardes et données » : état, copie nommée, « Restaurer une sauvegarde », export et import.
import { libelleGenre, nomCopieAffiche, type InfoCopie } from '../domain/sauvegarde';
import { REGLAGES } from '../domain/reglages';
import { base, sauvegarde } from '../services/donnees';
import { h, vider } from './dom';
import { ExportPret } from './exportPret';
import { redessinPrudent } from './redessin';
import { dateLongue, phraseEnvoi, texteApercu } from './indicateur';

const par = (id: string) => REGLAGES.find((r) => r.id === id)!;
export function ligneReglage(id: string, valeur: Node | string, ...actions: (Node | null)[]): HTMLElement {
  const g = par(id);
  return h('div', { class: 'reglage', 'data-reglage': id },
    h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, g.nom), h('div', { class: 'reglage-explication' }, g.explication)),
    h('div', { class: 'reglage-valeur' }, valeur, ...actions));
}
const bouton = (texte: string, f: () => void | Promise<unknown>, accent = false, extra = ''): HTMLButtonElement => {
  const b = h('button', { class: `${accent ? 'bouton accent' : 'bouton'}${extra ? ' ' + extra : ''}`, type: 'button' }, texte);
  b.addEventListener('click', () => { void f(); });
  return b;
};

const EXPORT_REFAIT = 'Tes données viennent de changer : le fichier se refait avec tes dernières modifications, encore un instant…';
export function blocSauvegardes(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-sauvegardes', 'data-bloc': 'sauvegardes' });
  let message = '';
  let nomCopie = ''; // nom tapé, gardé quand la rubrique se redessine (fin d'une sauvegarde)
  let copies: InfoCopie[] | null = null;
  let chargement = false;
  let apercus = new Map<string, string>();
  let aRestaurer: string | null = null;
  let importEnAttente: { nom: string; texte: string } | null = null;
  const exportPret = new ExportPret({
    version: async () => {
      if (sauvegarde.phase === 'lecture-seule' || !sauvegarde.meta) return null; // la base n'est pas encore lue
      const m = await base.lireMeta();
      return JSON.stringify([m.revisionLocale, m.versionContenu, m.versionTraits, sauvegarde.phase === 'conflit']); // conflit tranché : autres données, parfois sous le même numéro
    },
    exporter: () => sauvegarde.exporterDonnees(),
    pret: () => {
      if (message === EXPORT_REFAIT && exportPret.fichier) message = 'Le fichier est prêt, avec tes dernières modifications : touche « Télécharger le fichier ».';
      majLien();
      prudent.redessiner();
    },
  });
  // Lien déjà affiché (rubrique pas redessinée : j'écris dans un champ) : il mène quand même au nouveau fichier.
  const majLien = (): void => {
    const a = zone.querySelector<HTMLAnchorElement>('a[download]');
    if (a && exportPret.fichier) Object.assign(a, { href: exportPret.fichier.url, download: exportPret.fichier.nom });
  };
  const lienExport = (f: { url: string; nom: string }): HTMLElement => {
    const a = h('a', { class: 'bouton accent', href: f.url, download: f.nom }, 'Télécharger le fichier');
    a.addEventListener('click', (e) => {
      if (exportPret.toucher()) return; // le téléchargement part directement du toucher
      e.preventDefault();
      message = EXPORT_REFAIT;
      dessiner();
    });
    return a;
  };

  const chargerCopies = async (): Promise<void> => {
    chargement = true;
    message = '';
    dessiner();
    try {
      copies = await sauvegarde.listerCopies();
    } catch (e) {
      message = 'La liste des copies n\'a pas pu être lue (Google ne répond pas ou la session est expirée). Réessaie dans un instant.';
      void e;
    }
    chargement = false;
    dessiner();
  };

  const dessiner = (): void => {
    vider(zone);
    const ind = sauvegarde.indicateur();
    const pret = sauvegarde.phase === 'pret';
    zone.append(ligneReglage('sauvegarde-etat', h('span', { class: `etat-sauvegarde etat-${ind.etat}`, role: 'status' }, ind.libelle),
      pret ? bouton('Sauvegarder maintenant', async () => { message = phraseEnvoi(await sauvegarde.envoyerMaintenant()); dessiner(); }, true) : null));
    if (!pret) zone.append(h('p', { class: 'message' }, 'La sauvegarde n\'est pas encore prête. Ouvre l\'icône de nuage à droite de la barre du bas pour voir ce qui est attendu.'));

    const nom = h('input', { class: 'champ', type: 'text', placeholder: 'Avant import du semestre', 'aria-label': 'Nom de la copie', maxlength: '80', autocomplete: 'off' });
    nom.value = nomCopie;
    nom.addEventListener('input', () => { nomCopie = nom.value; });
    zone.append(ligneReglage('copie-nommee', nom, bouton('Créer la copie', async () => { const n = nomCopie; nomCopie = ''; await sauvegarde.creerCopieNommee(n); message = sauvegarde.message; copies = null; dessiner(); }, true)));

    // Restaurer une sauvegarde
    zone.append(ligneReglage('restaurer', h('span', {}, copies ? `${copies.length} copie${copies.length > 1 ? 's' : ''}` : ''), bouton(chargement ? 'Lecture…' : 'Afficher mes copies', chargerCopies)));
    if (copies) {
      if (!copies.length) zone.append(h('p', { class: 'vide' }, 'Aucune copie pour l\'instant. La première copie quotidienne se fait après une journée où quelque chose a changé.'));
      else {
        zone.append(h('ul', { class: 'copies' }, ...copies.map((c) => {
          const ap = apercus.get(c.id);
          return h('li', { 'data-copie': c.id },
            h('div', { class: 'copie-titre' }, h('strong', {}, nomCopieAffiche(c.nom)), h('span', { class: 'mention' }, libelleGenre(c.genre)), c.corbeille ? h('span', { class: 'mention' }, 'corbeille') : null),
            ap ? h('div', { class: 'message' }, ap) : null,
            aRestaurer === c.id
              ? h('div', { class: 'confirmation', role: 'alertdialog' },
                  h('p', {}, 'Restaurer cette copie est définitif : une copie de sécurité de l\'état actuel est faite d\'abord, puis cette version devient la référence partout (onglet Safari et app installée). Continuer ?'),
                  bouton('Restaurer cette copie', async () => { aRestaurer = null; message = 'Restauration en cours…'; dessiner(); await sauvegarde.restaurerCopie(c.id); message = sauvegarde.message; dessiner(); }, true),
                  bouton('Annuler', () => { aRestaurer = null; dessiner(); }))
              : h('div', { class: 'actions' },
                  bouton('Voir le contenu', async () => { const a = await sauvegarde.apercuCopie(c.id); apercus.set(c.id, a ? `Contient : ${texteApercu(a)} (${dateLongue(a.date)}).` : sauvegarde.message || 'Contenu illisible.'); dessiner(); }),
                  bouton('Restaurer', () => { aRestaurer = c.id; dessiner(); })));
        })));
      }
    }

    // Export / import
    zone.append(ligneReglage('exporter', exportPret.fichier ? lienExport(exportPret.fichier)
      : h('span', { class: 'vide' }, sauvegarde.phase === 'lecture-seule' ? 'Indisponible' : exportPret.erreur || 'Préparation du fichier…')));
    const fichier = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Fichier à importer', hidden: true });
    fichier.addEventListener('change', async () => {
      const f = fichier.files?.[0];
      if (!f) return;
      importEnAttente = { nom: f.name, texte: await f.text() };
      dessiner();
    });
    zone.append(ligneReglage('importer', bouton('Choisir un fichier…', () => fichier.click()), fichier));
    if (importEnAttente) {
      const imp = importEnAttente;
      zone.append(h('div', { class: 'confirmation', role: 'alertdialog' },
        h('p', {}, `Importer « ${imp.nom} » remplace tes données actuelles, comme une restauration : une copie de sécurité de l'état actuel est faite d'abord. Continuer ?`),
        bouton('Confirmer l\'import', async () => { importEnAttente = null; message = 'Import en cours…'; dessiner(); await sauvegarde.importerDonnees(imp.texte); message = sauvegarde.message; dessiner(); }, true, 'confirmer-import'),
        bouton('Annuler', () => { importEnAttente = null; dessiner(); })));
    }
    if (message || sauvegarde.message) zone.append(h('p', { class: 'message', role: 'status', 'data-message-sauvegardes': '' }, message || sauvegarde.message));
    if (sauvegarde.doublons.length) zone.append(h('p', { class: 'message alerte' }, `Doublon : ${sauvegarde.doublons.length} autre(s) fichier(s) de sauvegarde portent le même nom. Le site utilise celui de la révision la plus élevée et n'efface rien.`));
  };
  dessiner();
  const prudent = redessinPrudent(zone, dessiner);
  void exportPret.verifier();
  const arret = sauvegarde.surChangement(() => { void exportPret.verifier(); prudent.redessiner(); });
  return { element: zone, nettoyer: () => { arret(); prudent.nettoyer(); exportPret.arreter(); } };
}
