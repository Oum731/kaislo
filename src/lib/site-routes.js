// ------------------------------------------------------------
// ADRESSES DU SITE PUBLIC EN FRANÇAIS ET EN ANGLAIS
// Une page = une paire [français, anglais]. Les pages sans version anglaise (pour l'instant les pages
// légales, les pages par pays et par activité) gardent leur adresse française dans les deux langues.
// ------------------------------------------------------------
import { SITE_URL } from '@/config';
import { langueActive } from '@/lib/i18n';
// Adresses seules des guides (pas leur texte : près de 300 Ko inutiles sur chaque page). Fichier généré : npm run guides-slugs
import GUIDES_ADRESSES from '@/lib/guides-slugs.json';

export const PAGES = [
  ['/', '/en/'],
  ['/vendeurs/', '/en/sellers/'],
  ['/livreurs/', '/en/couriers/'],
  ['/tarifs/', '/en/pricing/'],
  ['/gestion-restaurant/', '/en/restaurant-management/'],
  ['/gestion-epicerie/', '/en/grocery-store-management/'],
  ['/gestion-stock/', '/en/stock-management/'],
  ['/tutoriels/', '/en/tutorials/'],
  ['/logiciel-de-caisse/', '/en/pos-software/'],
  ['/gestion-boutique/', '/en/boutique-management/'],
  ['/gestion-quincaillerie/', '/en/hardware-store-management/'],
  ['/gestion-boulangerie/', '/en/bakery-management/'],
  ['/gestion-bar/', '/en/bar-management/'],
  ['/logiciel-grossiste/', '/en/wholesale-management/'],
  ['/guides/', '/en/guides/'],
  ...GUIDES_ADRESSES.map(([fr, en]) => [`/guides/${fr}/`, `/en/guides/${en}/`]),
];

// Pages du parcours du client aussi en arabe (de droite à gauche) : accueil et livreurs. Les autres pages restent en français et en anglais.
export const PAGES_AR = [['/', '/ar/'], ['/livreurs/', '/ar/couriers/']];
const VERS_AR = new Map(PAGES_AR);
const VERS_FR_DEPUIS_AR = new Map(PAGES_AR.map(([fr, ar]) => [ar, fr]));
const VERS_EN = new Map(PAGES);
const VERS_FR = new Map(PAGES.map(([fr, en]) => [en, fr]));

// Adresse d'une page dans la langue en cours (garde l'ancre : '/#fonctions' → '/en/#fonctions')
export function lien(adresseFr) {
  const l = langueActive();
  if (l !== 'en' && l !== 'ar') return adresseFr;
  const [chemin, ancre] = adresseFr.split('#');
  const en = (l === 'ar' ? VERS_AR : VERS_EN).get(chemin);
  return en ? en + (ancre ? '#' + ancre : '') : adresseFr;
}

// Page équivalente dans l'autre langue, à partir de l'adresse en cours (pathname) ; null si elle n'existe pas
export function autreLangue(pathname) {
  const p = pathname.endsWith('/') ? pathname : pathname + '/';
  if (VERS_FR.has(p)) return { langue: 'fr', adresse: VERS_FR.get(p) };
  if (VERS_EN.has(p)) return { langue: 'en', adresse: VERS_EN.get(p) };
  return null;
}

// Toutes les autres langues disponibles pour la page en cours : [{ langue, adresse }]
export function languesDe(pathname) {
  const p = pathname.endsWith('/') ? pathname : pathname + '/';
  const fr = VERS_FR.get(p) || VERS_FR_DEPUIS_AR.get(p) || (VERS_EN.has(p) || VERS_AR.has(p) ? p : null);
  if (!fr) return [];
  const toutes = [{ langue: 'fr', adresse: fr }, ...(VERS_EN.has(fr) ? [{ langue: 'en', adresse: VERS_EN.get(fr) }] : []), ...(VERS_AR.has(fr) ? [{ langue: 'ar', adresse: VERS_AR.get(fr) }] : [])];
  return toutes.filter((x) => x.adresse !== p);
}

// Balises « alternates » d'une page : adresse canonique + équivalents (hreflang) pour Google
export function alternates(adresseFr, langue) {
  const en = VERS_EN.get(adresseFr);
  const ar = VERS_AR.get(adresseFr);
  const canonical = langue === 'en' ? en : langue === 'ar' ? ar : adresseFr;
  return en ? { canonical, languages: { fr: adresseFr, en, ...(ar ? { ar } : {}), 'x-default': adresseFr } } : { canonical };
}
