// Branchement de l'étape 4 sur le reste du site : réglages des matières et de Gemini (dans la base), clés Gemini (magasin
// « secrets », jamais sauvegardé), client Gemini, vérification du Drive et rangement, archive des cours, tâches du soir.
import { aChoisir, anneeRegardee, arrivees, construireCours, endormi, regarder, toutesLesFiches, trouverChapitre, type Arrivee, type AutreFiche, type Chapitre, type FichierSuivi } from '../domain/chapitres';
import { CONSIGNE_COUVERTURE, SCHEMA_COUVERTURE } from '../domain/consignes';
import { couvertureDepuisGemini, identifier, indicesDuNom, lireCouverture, type Couverture, type Identification } from '../domain/fiches';
import { analyserPages, lecture, type InfoPage } from '../domain/pages';
import { seuilReserve, type CoursDuJour, type UsageGemini } from '../domain/gemini';
import { avecPlafondTest, completer, lireReglagesGemini, nomModele, preselectionner, reglagesGeminiParDefaut, type ModeleDispo, type ReglagesGemini } from '../domain/modeles';
import { reglagesMatieresParDefaut, type ReglagesMatieres } from '../domain/rangement';
import type { IdMatiere } from '../domain/matieres';
import { avecLien, lienPour, lireLiens, numeroMontre, sansNumeros, type Lien } from '../domain/memeCours';
import type { Generation } from '../domain/flashcards';
import { annulerChoix, avecChoix, choixPour, ErreurChoix, lireChoix, occupationDe, type ChoixVersion, type Occupation } from '../domain/versions';
import { apresTache, delaiAvantSoir, soirDe, tachesAFaire } from '../domain/soir';
import type { Proprietes } from '../domain/sauvegarde';
import type { Op } from './base';
import { base, enregistrer, reglagesBase, relireBientot, sauvegarde, surRestauration } from './donnees';
import { dormirVraiment, ErreurGoogle } from './drive';
import { ClientDrive } from './driveSauvegarde';
import { EDITION } from './espace';
import { lireLeDrive } from './fichiers';
import { ClientGemini, enBase64, ErreurGemini } from './gemini';
import { depsDrive, getReglagesGoogle, jetonActuel, lireEtatGoogle, mettreEnFile, signalerSessionExpiree, surChangementGoogle } from './google';
import { consigner } from './journal';
import { lirePages, pageEnJpeg } from './pdf';
import { ouvrirPdf } from './pdfjs';
import { Rangement, type Resultat } from './rangement';

// ---- état en mémoire (chargé depuis la base au démarrage) ----------------------------------------------------------
let reglagesGemini: ReglagesGemini = reglagesGeminiParDefaut();
let reglagesMatieres: ReglagesMatieres = reglagesMatieresParDefaut();
let usage: UsageGemini | null = null;
let cles: { normale: string | null; secours: string | null } = { normale: null, secours: null };
let modelesDispo: ModeleDispo[] = [];
let fichiersSuivis: FichierSuivi[] = [];
let occupes: Occupation[] = []; // numéros de chapitre qui ont déjà des cartes (domain/versions.ts)
let choixVersions: ChoixVersion[] = []; // mes fiches principales, cours par cours (domain/versions.ts)
let liens: Lien[] = []; // « C'est le même cours », tels que je les ai dits (domain/memeCours.ts)
let derniereVerification: number | null = null;
let charge = false; // tant que c'est faux, les réglages ci-dessus ne sont PAS les vrais : rien ne doit les montrer ni les enregistrer
let erreurCharge = false;
let modelesPerdus = false; // aucun modèle au moment de la lecture (si je les retire moi-même ensuite, le site n'y touche pas)
let noteModeles = ''; // ce que le site a fait tout seul pour retrouver les modèles, dit dans la rubrique « Compte et Gemini »
const ecouteurs = new Set<() => void>();
const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementCours = (f: () => void): (() => void) => { ecouteurs.add(f); return () => ecouteurs.delete(f); };
export const etatCours = () => ({ reglagesGemini, reglagesMatieres, usage, aCle: !!cles.normale, aSecours: !!cles.secours, modelesDispo, fichiersSuivis, choixVersions, mesLiens: liens, get liens() { return liensVus(); }, derniereVerification, charge, erreurCharge, noteModeles, progres: rangement.progres, disparusEnMasse: rangement.disparusEnMasse.length, laisses: rangement.laisses, fileGemini: gemini.enAttente });

const valeur = async (id: string): Promise<unknown> => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur;
const lireMatieres = (v: unknown): ReglagesMatieres => { const m = v as Partial<ReglagesMatieres> | undefined; return { associations: m?.associations ?? {}, imports: m?.imports ?? {} }; };
const recharger = (): Promise<void> => reglagesBase.enFile(async () => {
  try {
    reglagesGemini = lireReglagesGemini(await valeur('gemini'));
    modelesPerdus = !reglagesGemini.classement.length;
    reglagesMatieres = lireMatieres(await valeur('matieres'));
    choixVersions = lireChoix(await valeur('versions-cours'));
    liens = lireLiens(await valeur('memes-cours'));
    occupes = [];
    for (const g of await base.lireTout('generations')) noterOccupation(g as unknown as Generation);
    usage = ((await valeur('usage-gemini')) as UsageGemini | undefined) ?? null;
    cles = await lireCles();
    fichiersSuivis = (await base.lireTout('fichiers-drive')) as unknown as FichierSuivi[];
    derniereVerification = (await base.lireMeta()).derniereVerification;
    charge = true;
    erreurCharge = false;
  } catch (e) {
    erreurCharge = true;
    throw e;
  } finally {
    notifier();
  }
});
async function lireCles(): Promise<typeof cles> {
  const s = (await base.lire('secrets', 'gemini')) as { normale?: string | null; secours?: string | null } | undefined;
  return { normale: s?.normale ?? null, secours: s?.secours ?? null };
}
async function ecrire(ops: Op[]): Promise<void> {
  await enregistrer(ops);
  for (const o of ops) {
    if (!('put' in o) || o.store !== 'fichiers-drive') continue;
    const f = o.put as unknown as FichierSuivi;
    fichiersSuivis = [...fichiersSuivis.filter((x) => x.id !== f.id), f];
  }
  notifier();
}

// Confirmation, correction ou « ignorer » d'un fichier par moi (écrit en un bloc, sauvegardé).
// Ma décision s'ajoute à la fiche telle qu'elle est enregistrée à cet instant : l'écran peut dater d'avant la lecture d'une nouvelle version.
// `memeProposition` : je confirme ce que je vois ; si la proposition a changé depuis, rien n'est écrit.
export const modifierFichier = (f: FichierSuivi, patch: Partial<FichierSuivi>, memeProposition = false): Promise<void> => direArrivees(() => rangement.enFile(async () => {
  const actuel = ((await base.lire('fichiers-drive', f.id)) as FichierSuivi | undefined) ?? f;
  if (memeProposition && (actuel.md5 !== f.md5 || JSON.stringify(actuel.identification) !== JSON.stringify(f.identification))) throw new Error(`« ${f.nom} » vient d'être relu : regarde sa nouvelle proposition, puis confirme.`);
  await ecrire([{ store: 'fichiers-drive', put: { ...actuel, ...patch } as unknown as Record<string, unknown> }]);
}));

// ---- réglages ------------------------------------------------------------------------------------------------------
// Chaque changement part de ce qui est dans la base (services/reglages.ts) et n'est montré qu'une fois enregistré.
export const modifierReglagesGemini = (f: (r: ReglagesGemini) => void): Promise<boolean> =>
  reglagesBase.changer('gemini', lireReglagesGemini, f, (n) => {
    reglagesGemini = n;
    if (n.classement.length) modelesPerdus = false; // choisis ou retrouvés : si je les retire ensuite, le site ne les remet pas
    notifier();
  });
export const modifierReglagesMatieres = (f: (r: ReglagesMatieres) => void): Promise<boolean> =>
  reglagesBase.changer('matieres', lireMatieres, f, (n) => { reglagesMatieres = n; notifier(); });
// ---- chapitres et version du cours ---------------------------------------------------------------------------------------
let construits: { f: FichierSuivi[]; x: ChoixVersion[]; o: Occupation[]; r: Lien[]; l: Chapitre[]; liens: Lien[]; toutes?: Chapitre[]; vus?: Map<string, Chapitre> } | null = null;
// Une génération vient d'être écrite, telle qu'elle est dans la base : le numéro de son cours est retenu. Ne change rien aux chapitres affichés à cet instant.
export function noterOccupation(g: Generation): void {
  const o = occupationDe(g);
  const avant = occupes.find((x) => x.m === o.m && x.numero === o.numero);
  if (avant ? avant.fichiers.join() === o.fichiers.join() : !o.fichiers.length) return;
  occupes = [...occupes.filter((x) => x !== avant), ...(o.fichiers.length ? [o] : [])];
}
// Les chapitres tels que je les vois, avec mes choix de version. Recalculés seulement si les fiches ou les choix ont changé.
export function chapitres(): Chapitre[] {
  if (construits?.f !== fichiersSuivis || construits.x !== choixVersions || construits.o !== occupes || construits.r !== liens) {
    const n = construireCours(fichiersSuivis, choixVersions, occupes, liens);
    const deja = construits?.liens;
    construits = { f: fichiersSuivis, x: choixVersions, o: occupes, r: liens, l: n.chapitres, liens: deja && JSON.stringify(deja) === JSON.stringify(n.liens) ? deja : n.liens }; // le même objet tant que rien ne change
  }
  return construits.l;
}
// Les liens qui valent pour lire les cartes : les miens, et ceux d'une fiche 2026-2027 qui a repris un cours sous un autre numéro (calculés, jamais écrits).
const liensVus = (): Lien[] => { chapitres(); return construits!.liens; };
// Les deux versions de chaque cours, chacune sous son propre numéro (titres, « Fiches rangées »).
export function lesDeuxVersions(): Chapitre[] {
  chapitres();
  return construits!.toutes ??= toutesLesFiches(fichiersSuivis, choixVersions, occupes, liens);
}
const regardees = new Map<string, string>(); // la dernière année regardée de chaque cours : en mémoire seulement, jamais écrite
const cleCours = (c: Chapitre): string => `${c.matiere}:${c.commun ?? c.numero}`;
export const retenirAnnee = (c: Chapitre): void => { if (c.choix && c.version) regardees.set(cleCours(c), c.version); };
// Le chapitre d'une adresse. Sans fiche principale cochée, celui de l'année que je regarde : lire ne choisit rien et n'écrit rien.
export function chapitreRegarde(m: IdMatiere, n: number, version?: string): Chapitre | undefined {
  const c = trouverChapitre(chapitres(), m, n);
  if (!c) return undefined;
  // Adresse sans année (retour d'une séance, « Page du chapitre ») : la dernière que j'ai regardée, si c'est bien ce numéro.
  const derniere = version ?? c.choix?.versions.find((v) => v.numero === n && v.version === regardees.get(cleCours(c)))?.version;
  const annee = anneeRegardee(c, n, derniere);
  if (!annee || annee === c.version) return c;
  const vus = (construits!.vus ??= new Map());
  const cle = `${c.cle} ${annee}`;
  if (!vus.has(cle)) vus.set(cle, regarder(fichiersSuivis, choixVersions, occupes, liens, c, annee));
  return vus.get(cle);
}
export const dort = (m: IdMatiere, chapitre: number): boolean => endormi(chapitres(), choixVersions, m, chapitreMontre(m, chapitre));
export const versionAChoisir = (m: IdMatiere, chapitre: number): boolean => aChoisir(chapitres(), m, chapitreMontre(m, chapitre));
// La fiche principale d'un cours. Seul mon choix est écrit : aucune carte, aucun niveau, aucune date ne bouge. Renvoie de quoi l'annuler. `refus` : relu
// juste avant d'écrire, une phrase s'il faut attendre. À appeler par services/flashcards.ts (`cocherPrincipale`), qui connaît les générations.
export async function choisirVersion(c: Chapitre, version: string, refus: () => string | null = () => null): Promise<() => Promise<boolean>> {
  let fait: ChoixVersion;
  let avant: ChoixVersion[] = [];
  const montrer = (n: ChoixVersion[]): void => { choixVersions = n; notifier(); };
  await reglagesBase.changer('versions-cours', lireChoix, (l) => {
    const non = refus();
    if (non) throw new ErreurChoix(non);
    const n = choixPour(l, c, version);
    if (!n) throw new ErreurChoix('cette fiche n\'est plus dans le site.');
    fait = n;
    const suite = avecChoix(l, n);
    avant = l.filter((x) => !suite.includes(x));
    return suite;
  }, montrer);
  return () => reglagesBase.changer('versions-cours', lireChoix, (l) => {
    const non = refus();
    if (non) throw new ErreurChoix(non);
    const n = annulerChoix(l, fait, avant);
    if (!n) throw new ErreurChoix('la fiche principale a encore changé depuis.');
    return n;
  }, montrer);
}
// « C'est le même cours » (`avec` : l'autre fiche), ou son annulation (null) : seul ce choix est écrit (domain/memeCours.ts). `refus` : relu juste avant
// d'écrire, une phrase s'il faut attendre (génération en cours). À appeler par services/flashcards.ts, qui connaît les générations.
export const reunirCours = (c: Chapitre, avec: AutreFiche | null, refus: () => string | null): Promise<boolean> =>
  reglagesBase.changer('memes-cours', lireLiens, (l) => {
    const non = refus();
    if (non) throw new Error(non);
    if (!avec) return sansNumeros(l, c.matiere, c.memeCours?.numeros ?? []);
    const actuel = chapitres().find((x) => x.matiere === c.matiere && x.numero === c.numero);
    const autre = [actuel?.jumeau, actuel?.proche].find((x) => x?.numero === avec.numero);
    const x = actuel && autre && lienPour(actuel, autre);
    if (!x) throw new Error('ces deux fiches ne sont plus séparées.');
    return avecLien(l, x);
  }, (n) => { liens = n; notifier(); });
// Le numéro sous lequel un chapitre est montré : le sien, sauf s'il a été réuni à un autre.
export const chapitreMontre = (m: IdMatiere, chapitre: number): number => numeroMontre(liensVus(), m, chapitre);
// Des fiches 2026-2027 viennent de remplacer une ancienne : dit une fois, sans rien demander (ui/versionCours.ts). Rien n'est enregistré.
const surArrivees = new Set<(l: Arrivee[]) => void>();
export const surArriveeFiche = (f: (l: Arrivee[]) => void): void => void surArrivees.add(f);
async function direArrivees<T>(f: () => Promise<T>): Promise<T> {
  const avant = fichiersSuivis;
  const r = await f();
  const l = fichiersSuivis === avant ? [] : arrivees(avant, chapitres());
  if (l.length) surArrivees.forEach((x) => x(l));
  return r;
}
// Clé Gemini (et clé de secours) : dans ce navigateur seulement (magasin « secrets », jamais sauvegardé ni exporté).
export const enregistrerCle = (genre: 'normale' | 'secours', cle: string | null): Promise<void> => reglagesBase.enFile(async () => {
  const n = { ...(await lireCles()), [genre]: cle?.trim() || null };
  await base.ecrire([{ store: 'secrets', put: { id: 'gemini', ...n } }]);
  cles = n;
  notifier();
});
// Liste des modèles disponibles avec la clé ; dès la saisie de la clé, les modèles par défaut sont préselectionnés.
let chargementModeles = false;
export async function chargerModeles(): Promise<void> {
  if (!cles.normale) throw new ErreurGemini('sans-cle', 'Saisis d\'abord ta clé Gemini.');
  chargementModeles = true;
  try { modelesDispo = await gemini.listerModeles(cles.normale); } finally { chargementModeles = false; }
  notifier();
  await modifierReglagesGemini((r) => void Object.assign(r, preselectionner(r, modelesDispo)));
}
// « Valeurs par défaut » : modèles présélectionnés à nouveau si leur liste est connue, sinon gardés (une liste vide bloquerait tout).
// Jamais touchés : les clés, la connexion Google, les dossiers suivis.
export async function remettreGeminiParDefaut(): Promise<boolean> {
  if (!modelesDispo.length && cles.normale) await chargerModeles().catch((e) => consigner('liste des modèles', e));
  return modifierReglagesGemini((r) => {
    const d = reglagesGeminiParDefaut();
    const p = preselectionner(d, modelesDispo);
    const l = p.classement.length ? p : r;
    Object.assign(r, { ...d, classement: l.classement, voix: l.voix, conversation: l.conversation, limites: l.limites, verificateur: { actif: false, modeles: l.verificateur.modeles }, dictee: { actif: false, modele: l.dictee.modele } });
  });
}
export const remettreMatieresParDefaut = (): Promise<boolean> => modifierReglagesMatieres((r) => void Object.assign(r, reglagesMatieresParDefaut()));

// Clé présente mais aucun modèle choisi (réglages effacés par le défaut du 22/12/2026) : le site cherche mon ancien choix dans les
// copies de la sauvegarde ; s'il n'y est pas, il présélectionne les modèles par défaut, comme à la saisie de la clé.
let rechercheModeles = false;
let essaisModeles = 0;
let dernierEssai = 0;
async function retrouverModeles(): Promise<void> {
  if (!modelesPerdus || rechercheModeles || chargementModeles || !charge || !cles.normale || reglagesGemini.classement.length || base.lectureSeule || sauvegarde.phase !== 'pret' || !jetonActuel() || !navigator.onLine) return;
  if (essaisModeles >= 5 || Date.now() - dernierEssai < 30_000) return;
  rechercheModeles = true;
  essaisModeles++;
  dernierEssai = Date.now();
  try {
    const trouve = await sauvegarde.chercherReglage('gemini', (v) => lireReglagesGemini(v).classement.length > 0);
    if (trouve) {
      await modifierReglagesGemini((r) => void Object.assign(r, completer(r, lireReglagesGemini(trouve.valeur))));
      noteModeles = `Ton choix de modèles a été retrouvé dans ta sauvegarde du ${trouve.date.split('-').reverse().join('/')}.`;
    } else {
      await chargerModeles();
      if (reglagesGemini.classement.length) noteModeles = 'Aucun modèle n\'était choisi : les modèles par défaut ont été présélectionnés. Vérifie le classement ci-dessous.';
    }
  } catch (e) {
    consigner('modèles Gemini', e);
  } finally {
    rechercheModeles = false;
    notifier();
  }
}

// ---- Gemini ----------------------------------------------------------------------------------------------------------
// Budget du jour : tant que l'emploi du temps n'est pas importé et que le tableau de suivi est vide, 6 appels réservés.
let coursBudget: () => CoursDuJour[] | null = () => null; // donné par `flashcards.ts`, qui connaît le tableau et l'emploi du temps
export const brancherBudget = (f: () => CoursDuJour[] | null): void => { coursBudget = f; };
export const seuilDuJour = () => seuilReserve({ aujourdhui: coursBudget(), demainNonPrets: null, podcast: false, marge: reglagesGemini.marge });
let miseEnVeille: number | null = null;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') miseEnVeille = Date.now(); });
export const gemini = new ClientGemini({
  fetch: (...a) => fetch(...a),
  horloge: () => Date.now(),
  dormir: dormirVraiment,
  cles: async () => cles,
  reglages: () => (EDITION === 'test' ? avecPlafondTest(reglagesGemini) : reglagesGemini),
  lireUsage: async () => usage,
  ecrireUsage: async (u) => {
    usage = u;
    notifier();
    await enregistrer([{ store: 'reglages', put: { id: 'usage-gemini', valeur: u } }]).catch((e) => consigner('compteur Gemini', e));
  },
  seuil: () => seuilDuJour().seuil,
  enLigne: () => navigator.onLine !== false,
  derniereMiseEnVeille: () => (document.visibilityState === 'hidden' ? Date.now() : miseEnVeille),
  cachee: () => document.visibilityState === 'hidden',
  journal: (message) => consigner('Gemini', { message }),
  nom: (id) => nomModele(id, modelesDispo),
});
export async function lireCouvertureParGemini(jpeg: Uint8Array, nbPages: number, priorite: 1 | 4 = 4, dejaRates: readonly string[] = []) {
  const r = await gemini.generer({
    tache: 'lecture-page', priorite, consigne: CONSIGNE_COUVERTURE, schema: SCHEMA_COUVERTURE, extraction: true, autreModele: dejaRates,
    parties: [{ inlineData: { mimeType: 'image/jpeg', data: enBase64(jpeg) } }],
    verifier: (j) => couvertureDepuisGemini(j, nbPages),
  });
  return { couverture: r.resultat, modele: r.modele };
}

// ---- PDF ---------------------------------------------------------------------------------------------------------------
export const driveClient = new ClientDrive(depsDrive(), EDITION);
export async function ouvrirPdfPourLecture(octets: Uint8Array) {
  const { doc, ops, fermer } = await ouvrirPdf(octets);
  try {
    const pages = await lirePages(doc, ops);
    return { pages, jpeg: async (n: number) => new Uint8Array(await (await pageEnJpeg(doc, n)).arrayBuffer()), fermer };
  } catch (e) {
    await fermer().catch(() => undefined);
    throw e;
  }
}

// Page Diagnostic : lire un fichier choisi et montrer ce que le site en comprend (rien n'est écrit dans la base).
export interface Diagnostic {
  pages: InfoPage[]; lecture: 'texte' | 'gemini' | 'mixte'; couverture: Couverture | null; parGemini: string | null;
  identification: Identification | null; doutes: string[]; erreurGemini: string | null; premierePage: string[];
}
export async function diagnostiquer(f: FichierSuivi, avecGemini: boolean): Promise<Diagnostic> {
  const pdf = await ouvrirPdfPourLecture(await driveClient.telecharger(f.drive, 60_000));
  try {
    const pages = analyserPages(pdf.pages);
    let couv: Couverture | null = lireCouverture(pdf.pages[0]?.lignes ?? []);
    let parGemini: string | null = null;
    let erreurGemini: string | null = null;
    if (couv.reconnue && pages[0]) pages[0] = { ...pages[0], type: 'tapee' };
    else if (avecGemini) {
      try {
        const g = await lireCouvertureParGemini(await pdf.jpeg(1), pages.length, 1);
        couv = g.couverture;
        parGemini = g.modele;
      } catch (e) {
        erreurGemini = e instanceof Error ? e.message : 'lecture par Gemini impossible';
      }
    }
    const id = identifier(indicesDuNom(f.nom), couv?.reconnue ? couv : null, f.annee, f.matiere, pages);
    return { pages, lecture: lecture(pages), couverture: couv?.reconnue ? couv : null, parGemini, identification: id.identification, doutes: id.doutes, erreurGemini, premierePage: (pdf.pages[0]?.lignes ?? []).slice(0, 40) };
  } finally {
    await pdf.fermer().catch(() => undefined);
  }
}

// ---- archive des cours (section 6.4) -------------------------------------------------------------------------------------
const requeteArchive = (parent: string, ed: 'stable' | 'test') => `'${parent}' in parents and trashed = false and appProperties has { key='ty' and value='dossier-archive' } and appProperties has { key='ed' and value='${ed}' }`;
async function dossierArchive(ed: 'stable' | 'test'): Promise<string | null> {
  const meta = await base.lireMeta();
  const parent = meta.idsDrive.dossier;
  if (!parent) return null; // pas encore de dossier de sauvegardes : l'archive attend la première sauvegarde
  if (ed === 'stable' && meta.idsDrive.archive) return meta.idsDrive.archive;
  const trouve = (await driveClient.chercher(requeteArchive(parent, ed)))[0];
  const id = trouve?.id ?? (await driveClient.creerDossier(ed === 'test' ? 'Archive des cours (TEST)' : 'Archive des cours', parent, { ed, type: 'dossier-archive' })).id;
  if (ed === 'stable') await base.ecrireMeta({ idsDrive: { ...meta.idsDrive, archive: id } });
  return id;
}
const nomArchive = (f: { nom: string; modifie: string }): string => `${f.nom.replace(/\.pdf$/i, '')} (${f.modifie.slice(0, 10)}).pdf`;
// Copie faite par Google (rien n'est envoyé depuis l'iPad) ; si le propriétaire interdit la copie : téléchargement puis envoi.
async function archiver(f: FichierSuivi, octets: Uint8Array, canCopy: boolean | null): Promise<string | null> {
  const dossier = await dossierArchive('stable');
  if (!dossier) return null;
  const props: Proprietes = { ed: 'stable', type: 'archive', source: f.drive, ...(f.md5 ? { md5: f.md5 } : {}) };
  const deja = f.md5 ? await driveClient.retrouver(nomArchive(f), dossier, props) : null; // copie faite, mais sa réponse avait été perdue
  if (deja) return deja.id;
  if (canCopy !== false) {
    try {
      return (await driveClient.copier(f.drive, nomArchive(f), dossier, props)).id;
    } catch (e) {
      if (!(e instanceof ErreurGoogle && e.classe === 'definitive')) throw e; // copie refusée : repli par envoi
    }
  }
  return (await driveClient.envoyer({ nom: nomArchive(f), parent: dossier, octets, props, mime: 'application/pdf' })).id;
}
// Bouton « Tester la copie d'archive » (version de test) : copie, vérification, puis suppression de cette copie.
export async function testerCopieArchive(idDrive: string, nom: string): Promise<string> {
  const dossier = await dossierArchive('test');
  if (!dossier) return 'Pas encore de dossier de sauvegardes pour la version de test : attends la première sauvegarde, puis réessaie.';
  const source = await driveClient.lireMeta(idDrive);
  let copie;
  try {
    copie = await driveClient.copier(idDrive, `${nom} (essai)`, dossier, { ed: 'test', type: 'archive', source: idDrive });
  } catch (e) {
    return `Google a refusé la copie (${e instanceof ErreurGoogle ? `code ${e.statut}` : 'erreur'}). L'archive se fera alors par téléchargement puis envoi, sans autre autorisation.`;
  }
  const lue = await driveClient.lireMeta(copie.id);
  const identique = source.md5 && lue.md5 ? source.md5 === lue.md5 : source.taille === lue.taille;
  await driveClient.mettreALaCorbeille(copie.id, true);
  return identique ? 'Copie acceptée par Google avec les autorisations actuelles, identique à l\'original, puis supprimée.' : 'Copie faite, mais elle ne correspond pas à l\'original : à signaler.';
}
export async function placeArchive(): Promise<{ fichiers: number; octets: number } | null> {
  const id = (await base.lireMeta()).idsDrive.archive;
  if (!id) return { fichiers: 0, octets: 0 };
  const l = await driveClient.chercher(`'${id}' in parents and trashed = false`);
  return { fichiers: l.length, octets: l.reduce((s, f) => s + f.taille, 0) };
}

// ---- vérification du Drive (bouton « Actualiser » et tâches du soir) --------------------------------------------------------
export const rangement = new Rangement({
  lister: lireLeDrive,
  telecharger: (id) => driveClient.telecharger(id, 60_000),
  sonder: (id) => driveClient.lireMeta(id),
  ouvrirPdf: ouvrirPdfPourLecture,
  lireCouvertureGemini: (j, n, rates) => lireCouvertureParGemini(j, n, 4, rates),
  lireTout: async () => fichiersSuivis.map((f) => structuredClone(f)),
  ecrire,
  reglages: () => reglagesMatieres,
  archiver: EDITION === 'stable' ? archiver : null, // la version de test ne crée ni ne modifie aucune copie d'archive
  horloge: () => Date.now(),
  alerter: (id, texte) => sauvegarde.alerterDepuisAilleurs(id, texte),
  retirerAlerte: (id) => sauvegarde.retirerAlerte(id),
  sessionExpiree: signalerSessionExpiree,
  journal: consigner,
}, notifier);

// « C'est normal : continuer sans ces fichiers », après plus de 10 disparitions d'un coup.
export function accepterDisparus(): Promise<Resultat> {
  rangement.accepterDisparus();
  return verifierMaintenant();
}
// « Réessayer » : ce fichier est relu, première page redemandée à Gemini comprise.
export function reessayerFichier(f: FichierSuivi): Promise<Resultat> {
  rangement.redemander(f.id);
  return verifierMaintenant();
}
export async function verifierMaintenant(): Promise<Resultat> {
  if (!charge || base.lectureSeule) return 'passagere';
  // Verrou de démarrage (section 2.3) : rien n'est écrit tant que la sauvegarde Drive n'a pas été retrouvée et lue.
  if (sauvegarde.phase !== 'pret') { attendPret = true; return 'passagere'; }
  if (!getReglagesGoogle().dossiers.length) return 'fait'; // aucun dossier suivi : rien à vérifier
  if (!jetonActuel()) {
    mettreEnFile('verification', async () => { await verifierMaintenant(); });
    return 'passagere';
  }
  const r = await direArrivees(() => rangement.verifier());
  if (r === 'fait') {
    derniereVerification = Date.now();
    await base.ecrireMeta({ derniereVerification }).catch((e) => consigner('vérification du Drive', e));
    notifier();
  }
  return r;
}

// ---- tâches du soir (section 6.4) -----------------------------------------------------------------------------------------
let soirEnCours = false;
let soirFait: string | null = null; // le soir dont toutes les tâches ont réussi (la préparation d'avance passe après)
export const soirTermine = (): boolean => !soirEnCours && soirFait === soirDe(Date.now());
let attendPret = false; // une vérification attend que la sauvegarde soit prête
export async function tachesDuSoir(): Promise<void> {
  if (soirEnCours || !charge || base.lectureSeule) return;
  soirEnCours = true;
  try {
    const meta = await base.lireMeta();
    const { soir, taches } = tachesAFaire(meta.soirs, Date.now());
    let suivi = meta.soirs;
    for (const t of taches) {
      // pour l'instant, une seule tâche : la vérification du Drive
      const reussie = t === 'drive' ? (await verifierMaintenant()) === 'fait' : true;
      suivi = apresTache(suivi, soir, t, reussie);
      if (!reussie) break; // erreur passagère : retentée à la prochaine occasion, sans refaire ce qui a réussi
    }
    await base.ecrireMeta({ soirs: suivi });
    soirFait = tachesAFaire(suivi, Date.now()).taches.length ? null : soir;
  } catch (e) {
    consigner('tâches du soir', e);
  } finally {
    soirEnCours = false;
    if (soirTermine()) notifier();
  }
}
let minuteurSoir: ReturnType<typeof setTimeout> | null = null;
function programmerSoir(): void {
  if (minuteurSoir) clearTimeout(minuteurSoir);
  minuteurSoir = setTimeout(() => { void tachesDuSoir(); programmerSoir(); }, Math.min(delaiAvantSoir(Date.now()), 2 ** 31 - 1));
}

export async function demarrerCours(): Promise<void> {
  const relire = async (): Promise<void> => {
    await recharger().catch((e) => { consigner('lecture des cours et des réglages', e); relireBientot(e, () => { if (!charge) void relire(); }); });
    if (attendPret && sauvegarde.phase === 'pret') { attendPret = false; void tachesDuSoir(); }
    void retrouverModeles();
  };
  // Après une restauration ou un import de données : tout se relit depuis la base (et rien ne se fait avec les anciennes données).
  surRestauration(() => { charge = false; void relire(); });
  sauvegarde.surChangement(() => {
    if (attendPret && charge && sauvegarde.phase === 'pret') { attendPret = false; void tachesDuSoir(); }
    void retrouverModeles();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (charge) void tachesDuSoir(); else void relire();
    void retrouverModeles();
    programmerSoir();
  });
  window.addEventListener('online', () => { void tachesDuSoir(); void retrouverModeles(); });
  surChangementGoogle(() => { if (lireEtatGoogle().etat === 'connecte') { void tachesDuSoir(); void retrouverModeles(); } });
  await relire();
  programmerSoir();
  void tachesDuSoir();
}
