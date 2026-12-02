// ------------------------------------------------------------
// LANGUES de l'application (français, anglais)
//
// Le texte français sert de clé : tr('Fermer la journée') renvoie le texte tel quel en français,
// et sa traduction (dictionnaire en.js) en anglais. Un texte sans traduction reste en français
// (rien ne casse) ; `npm run i18n` liste ce qui manque.
//
// Valeurs : tr('Stock {0} · alerte à {1}', [12, 5]) ou tr('Bonjour {nom}', { nom: 'Awa' }).
// Ajouter une langue : un nouveau dictionnaire ici, et la liste LANGUES.
// ------------------------------------------------------------
export const LANGUES = [['fr', 'Français'], ['en', 'English']];
// Langues du parcours du client (site public) : l'arabe y est ajouté, de droite à gauche. L'application du commerçant reste en LANGUES.
export const LANGUES_SITE = [...LANGUES, ['ar', 'العربية']];
const DROITE_A_GAUCHE = new Set(['ar']);
export const sensLangue = (l) => (DROITE_A_GAUCHE.has(l) ? 'rtl' : 'ltr');
// Le dictionnaire anglais (lourd) n'est pas livré avec les pages françaises : il s'enregistre seulement
// sur les pages /en/ (charge-en.js) ou à la demande dans l'application (chargerLangue).
const DICTIONNAIRES = {};
const CODES = LANGUES_SITE.map(([c]) => c);
export const enregistrerDictionnaire = (l, d) => { DICTIONNAIRES[l] = d; };
export const langueAcharger = (l) => (l === 'en' || l === 'ar') && !DICTIONNAIRES[l];
export async function chargerLangue(l) {
  if (langueAcharger(l)) enregistrerDictionnaire(l, l === 'ar' ? (await import('./ar.js')).AR : (await import('./en.js')).EN);
}
const INTL = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-MA-u-nu-latn' };

let langue = 'fr';

export const langueActive = () => langue;
export const localeIntl = () => INTL[langue] || INTL.fr;

export function choisirLangue(l) {
  langue = CODES.includes(l) ? l : 'fr';
  if (typeof document !== 'undefined') { document.documentElement.lang = langue; document.documentElement.dir = sensLangue(langue); }
}

// Langue lue en dernier sur le site public (mémorisée dans l'appareil) : l'application s'ouvre dans la même
const CLE_SITE = 'kaislo-langue-site';
export function memoriserLangueSite(l) {
  try { localStorage.setItem(CLE_SITE, l); } catch { /* stockage bloqué */ }
}
export function langueDuSite() {
  try { const l = localStorage.getItem(CLE_SITE); return CODES.includes(l) ? l : null; } catch { return null; }
}

// Langue du navigateur parmi celles proposées (français si aucune ne correspond)
export function langueDuNavigateur(parmi = CODES) {
  const l = typeof navigator !== 'undefined' ? (navigator.language || 'fr').slice(0, 2).toLowerCase() : 'fr';
  return parmi.includes(l) ? l : 'fr';
}

// Langues de l'application du commerçant (français, anglais) : l'arabe du site public n'y est pas proposé pour l'instant
export const CODES_APP = LANGUES.map(([c]) => c);

export function tr(cle, valeurs) {
  let texte = (langue !== 'fr' && DICTIONNAIRES[langue]?.[cle]) || cle;
  if (valeurs !== undefined) texte = texte.replace(/\{(\w+)\}/g, (m, k) => (valeurs[k] === undefined ? m : String(valeurs[k])));
  return texte;
}

// Texte traduit seulement si la valeur est un de nos textes (ex : mode de paiement « Espèces »), sinon inchangé
export const tt = (valeur) => (typeof valeur === 'string' ? tr(valeur) : valeur);
