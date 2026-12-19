// Lecture ciblée du cahier des charges (jamais en entier).
//   node scripts/cahier.mjs etape <n>              sections à lire pour l'étape n (tableau de la section 14)
//   node scripts/cahier.mjs section <id[:partie]>  une ou plusieurs sections, ex. "8.9 bis" "2.4:iPad"
//   node scripts/cahier.mjs cherche <mot>          lignes qui contiennent le mot, avec leur section
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fichier = fileURLToPath(new URL('../docs/cahier-des-charges.md', import.meta.url));
const lignes = readFileSync(fichier, 'utf8').split('\n');
const ID = String.raw`\d+(?:\.\d+)?(?: (?:bis|ter|quater|quinquies)(?:-\d)?)?`;
const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const titres = [];
let dansCode = false; // les « # » des blocs de code ne sont pas des titres
lignes.forEach((l, i) => {
  if (l.startsWith('```')) dansCode = !dansCode;
  const m = !dansCode && l.match(new RegExp(`^(#{1,4}) (?:(${ID}|Annexe [A-Z])[ .])?(.*)`));
  if (m) titres.push({ i, niveau: m[1].length, id: m[2] ?? null, nom: sansAccents(m[3]) });
});

function bornes(k) {
  const fin = titres.slice(k + 1).find((t) => t.niveau <= titres[k].niveau);
  return [titres[k].i, fin ? fin.i : lignes.length];
}

// Une section entière, ou seulement ses sous-titres ou ses parties en gras (« **Libellé** ») nommés.
function section(id, noms = []) {
  const k = titres.findIndex((t) => t.id === id);
  if (k < 0) return `[section ${id} introuvable]`;
  const [debut, fin] = bornes(k);
  const voulus = noms.map(sansAccents);
  if (!voulus.length) return lignes.slice(debut, fin).join('\n');
  const morceaux = [];
  titres.forEach((t, j) => {
    if (t.i > debut && t.i < fin && voulus.some((v) => t.nom.startsWith(v))) {
      morceaux.push(lignes.slice(...bornes(j)).join('\n'));
    }
  });
  let dedans = false;
  const parties = [];
  for (const l of lignes.slice(debut + 1, fin)) {
    if (/^\*\*[^*]+\*\*/.test(l)) dedans = voulus.some((v) => sansAccents(l).startsWith('**' + v));
    else if (/^#/.test(l)) dedans = false;
    if (dedans) parties.push(l);
  }
  if (parties.length) morceaux.push(parties.join('\n'));
  if (!morceaux.length) return lignes.slice(debut, fin).join('\n'); // rien de nommé trouvé : tout
  return [lignes[debut], ...morceaux].join('\n');
}

function etape(n) {
  // La ligne de l'étape (contenu et critère de validation), puis ses sections, chacune avec sa portée.
  const lecture = lignes.findIndex((l) => l.startsWith('| # | Sections |'));
  const contenu = lignes.findIndex((l) => l.startsWith('| # | Étape |'));
  const ligne = lecture < 0 ? null : lignes.slice(lecture).find((l) => l.startsWith(`| ${n} |`));
  const quoi = contenu < 0 ? null : lignes.slice(contenu).find((l) => l.startsWith(`| ${n} |`));
  if (!ligne || !quoi) return `[étape ${n} introuvable]`;
  const [, , description, critere] = quoi.split('|').map((c) => c.trim());
  const cellule = ligne.split('|')[2].trim();
  const textes = [`ÉTAPE ${n} : ${description}\nCRITÈRE DE VALIDATION : ${critere}\nSECTIONS À LIRE : ${cellule}`];
  for (const [, id, note = ''] of cellule.matchAll(new RegExp(`(${ID}|Annexe [A-Z])(?:\\s*\\(([^)]*)\\))?`, 'g'))) {
    const texte = section(id, [...note.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]));
    textes.push(note ? `>>> Portée de la section ${id} pour cette étape : ${note}\n${texte}` : texte);
  }
  textes.push(section('12 bis', ['Fluidité', 'Fiabilité']));
  textes.push('Rappels : section 2.3 bis si l\'étape touche aux données enregistrées ; section 13.1 si elle code une fonction facultative.');
  return [...new Set(textes)].join('\n\n');
}

function cherche(mot) {
  const trouves = [];
  lignes.forEach((l, i) => {
    if (!sansAccents(l).includes(sansAccents(mot))) return;
    const t = [...titres].reverse().find((x) => x.i <= i && x.id);
    trouves.push(`[${t ? t.id : '-'}] ${l.slice(0, 160)}`);
  });
  return trouves.slice(0, 40).join('\n') || 'rien trouvé';
}

const [commande, ...args] = process.argv.slice(2);
if (commande === 'etape') console.log(etape(args.join(' ')));
else if (commande === 'section') console.log(args.map((a) => { const [id, p] = a.split(':'); return section(id, p ? p.split(',') : []); }).join('\n\n'));
else if (commande === 'cherche') console.log(cherche(args.join(' ')));
else console.log('usage : etape <n> | section <id[:partie]> ... | cherche <mot>');
