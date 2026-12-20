// Numéro et date de la version installée (valeurs fixées à la construction).
export const MODE = __PASS_MODE__;
export const EST_TEST = MODE === 'preview';
export const BUILD = __PASS_BUILD__;

export function formaterDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formaterHeure(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

// Unique à chaque publication : date, heure (Paris) et 7 premiers caractères du dernier commit.
export function texteVersion(version = __PASS_VERSION__, iso = __PASS_DATE__, test = EST_TEST, build = BUILD): string {
  const commit = build.slice(0, 7);
  return `Version ${version} du ${formaterDate(iso)} à ${formaterHeure(iso)} (${commit})${test ? ' (test)' : ''}`;
}
