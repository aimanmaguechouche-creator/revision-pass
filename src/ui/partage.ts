// « Télécharger » un PDF (sections 2.4 et 7.3 bis). Dans un site ajouté à l'écran d'accueil, un téléchargement classique ouvre souvent
// le PDF en plein écran, sans bouton retour : on ouvre donc d'abord la feuille de partage de l'iPad avec le fichier (elle propose
// directement Notes Plus). Safari n'ouvre cette feuille que si elle est demandée DANS le geste : `partager` est appelée tout de
// suite au toucher, avec un fichier déjà prêt en mémoire (aucun `await` avant). Le téléchargement classique ne sert que de secours.
export function preparerPdf(octets: Uint8Array, nom: string): File {
  return new File([octets as BlobPart], nom, { type: 'application/pdf' });
}

function telechargerClassique(fichier: File): void {
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url;
  a.download = fichier.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Renvoie le retour du partage (pour les tests) ; jamais d'exception.
export function partager(fichier: File): Promise<'partage' | 'annule' | 'telecharge'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [fichier] })) {
    // Seulement le fichier : avec un `title`, certaines applications (Notes Plus) reçoivent ce texte à la place du PDF.
    return nav.share({ files: [fichier] }).then(
      () => 'partage' as const,
      (e: unknown) => {
        if ((e as { name?: string } | null)?.name === 'AbortError') return 'annule' as const; // j'ai fermé la feuille moi-même
        telechargerClassique(fichier);
        return 'telecharge' as const;
      },
    );
  }
  telechargerClassique(fichier);
  return Promise.resolve('telecharge');
}
