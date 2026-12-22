// Rubrique « Sauvegardes et données » : état, copie nommée, « Restaurer une sauvegarde », export et import.
import { libelleGenre, nomCopieAffiche, type InfoCopie } from '../domain/sauvegarde';
import { REGLAGES } from '../domain/reglages';
import { sauvegarde } from '../services/donnees';
import { h, vider } from './dom';
import { redessinPrudent } from './redessin';
import { dateLongue, texteApercu } from './indicateur';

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

export function blocSauvegardes(): { element: HTMLElement; nettoyer: () => void } {
  const zone = h('div', { class: 'bloc-sauvegardes', 'data-bloc': 'sauvegardes' });
  let message = '';
  let nomCopie = ''; // nom tapé, gardé quand la rubrique se redessine (fin d'une sauvegarde)
  let copies: InfoCopie[] | null = null;
  let chargement = false;
  let apercus = new Map<string, string>();
  let aRestaurer: string | null = null;
  let importEnAttente: { nom: string; texte: string } | null = null;
  let lienExport: { url: string; nom: string } | null = null;
  let exportEnPreparation = false;

  const preparerExport = async (): Promise<void> => {
    if (exportEnPreparation || sauvegarde.phase === 'lecture-seule' || !sauvegarde.meta) return;
    exportEnPreparation = true;
    try {
      // Le fichier est prêt AVANT l'appui : Safari n'autorise le téléchargement que directement dans le geste.
      const texte = await sauvegarde.exporterDonnees();
      if (lienExport) URL.revokeObjectURL(lienExport.url);
      lienExport = { url: URL.createObjectURL(new Blob([texte], { type: 'application/json' })), nom: `revision-pass-export-${new Date().toISOString().slice(0, 10)}.json` };
      prudent.redessiner();
    } catch (e) {
      message = e instanceof Error ? e.message : 'L\'export n\'a pas pu être préparé.';
    } finally {
      exportEnPreparation = false;
    }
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
      pret ? bouton('Sauvegarder maintenant', async () => { await sauvegarde.envoyerMaintenant(); message = sauvegarde.indicateur().etat === 'ok' ? 'C\'est fait : ta sauvegarde est à jour sur le Drive.' : ''; dessiner(); }, true) : null));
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
                  bouton('Restaurer cette copie', async () => { aRestaurer = null; message = 'Restauration en cours…'; dessiner(); await sauvegarde.restaurerCopie(c.id); message = sauvegarde.message || (sauvegarde.blocage ? '' : 'Copie restaurée.'); dessiner(); }, true),
                  bouton('Annuler', () => { aRestaurer = null; dessiner(); }))
              : h('div', { class: 'actions' },
                  bouton('Voir le contenu', async () => { const a = await sauvegarde.apercuCopie(c.id); apercus.set(c.id, a ? `Contient : ${texteApercu(a)} (${dateLongue(a.date)}).` : sauvegarde.message || 'Contenu illisible.'); dessiner(); }),
                  bouton('Restaurer', () => { aRestaurer = c.id; dessiner(); })));
        })));
      }
    }

    // Export / import
    zone.append(ligneReglage('exporter', lienExport
      ? h('a', { class: 'bouton accent', href: lienExport.url, download: lienExport.nom }, 'Télécharger le fichier')
      : h('span', { class: 'vide' }, sauvegarde.phase === 'lecture-seule' ? 'Indisponible' : 'Préparation du fichier…')));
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
        bouton('Confirmer l\'import', async () => { importEnAttente = null; message = 'Import en cours…'; dessiner(); const ok = await sauvegarde.importerDonnees(imp.texte); message = ok ? 'Import terminé : tes données ont été remplacées.' : sauvegarde.message || ''; dessiner(); }, true, 'confirmer-import'),
        bouton('Annuler', () => { importEnAttente = null; dessiner(); })));
    }
    if (message || sauvegarde.message) zone.append(h('p', { class: 'message', role: 'status', 'data-message-sauvegardes': '' }, message || sauvegarde.message));
    if (sauvegarde.doublons.length) zone.append(h('p', { class: 'message alerte' }, `Doublon : ${sauvegarde.doublons.length} autre(s) fichier(s) de sauvegarde portent le même nom. Le site utilise celui de la révision la plus élevée et n'efface rien.`));
  };
  dessiner();
  const prudent = redessinPrudent(zone, dessiner);
  void preparerExport();
  const arret = sauvegarde.surChangement(prudent.redessiner);
  return { element: zone, nettoyer: () => { arret(); prudent.nettoyer(); if (lienExport) URL.revokeObjectURL(lienExport.url); } };
}
