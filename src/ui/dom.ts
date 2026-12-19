// Petits outils pour créer des éléments un par un : tout texte passe par textContent, jamais par innerHTML (section 2.4).
type Attrs = Record<string, string | boolean | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...enfants: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants) {
    if (e === null || e === undefined) continue;
    el.append(typeof e === 'string' ? document.createTextNode(e) : e);
  }
  return el;
}

export function vider(el: Element): void {
  el.replaceChildren();
}
