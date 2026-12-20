// Masquage des secrets avant d'écrire ou de copier le journal (section 12 bis).
// Jamais dans le journal : clé Gemini, jetons Google, adresses e-mail, liens Drive, texte envoyé à Gemini.

const MOTIFS: [RegExp, string][] = [
  [/AIza[0-9A-Za-z_-]{20,}/g, '[clé masquée]'],
  [/(?<![0-9A-Za-z])AQ\.[0-9A-Za-z_-][0-9A-Za-z_.-]{19,}/g, '[clé masquée]'], // nouveau format d'AI Studio
  [/GOCSPX-[0-9A-Za-z_-]{10,}/g, '[secret masqué]'],
  [/ya29\.[0-9A-Za-z._-]+/g, '[jeton masqué]'],
  [/\b(access_token|refresh_token|id_token|api_key|key)=[^&\s"'#]+/gi, '$1=[masqué]'],
  [/\bBearer\s+[0-9A-Za-z._~+/=-]+/gi, 'Bearer [masqué]'],
  [/https?:\/\/(?:drive|docs)\.google\.com\/[^\s"'<>)]*/gi, '[lien Drive masqué]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail masqué]'],
];

// Textes envoyés à Gemini (ou tirés de mes cours) : tout passage identique est masqué, où qu'il réapparaisse.
const textesSensibles = new Set<string>();
const LONGUEUR_MIN = 8;
const MAX_TEXTES = 200;

export function declarerTexteSensible(texte: string): void {
  const t = texte.trim();
  if (t.length < LONGUEUR_MIN) return;
  textesSensibles.add(t);
  if (textesSensibles.size > MAX_TEXTES) textesSensibles.delete(textesSensibles.values().next().value as string);
}

export function oublierTextesSensibles(): void {
  textesSensibles.clear();
}

export function masquer(texte: string): string {
  let sortie = texte;
  // Les textes les plus longs d'abord, pour ne pas laisser un morceau d'un passage déjà masqué.
  for (const t of [...textesSensibles].sort((a, b) => b.length - a.length)) {
    if (sortie.includes(t)) sortie = sortie.split(t).join('[texte masqué]');
  }
  for (const [motif, remplacement] of MOTIFS) sortie = sortie.replace(motif, remplacement);
  return sortie;
}
