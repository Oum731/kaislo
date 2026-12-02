// ------------------------------------------------------------
// ADRESSES LISIBLES des pages « Découvrir » (ville, produit, plat) : mêmes règles que slugSeo() de api/lib/decouvrir.php
// (tests/seo.test.mjs compare les deux sur les mêmes exemples).
// ------------------------------------------------------------
const ACCENTS = { à: 'a', á: 'a', â: 'a', ä: 'a', ã: 'a', å: 'a', ç: 'c', è: 'e', é: 'e', ê: 'e', ë: 'e', ì: 'i', í: 'i', î: 'i', ï: 'i', ñ: 'n', ò: 'o', ó: 'o', ô: 'o', ö: 'o', õ: 'o', ù: 'u', ú: 'u', û: 'u', ü: 'u', ý: 'y', ÿ: 'y', œ: 'oe', æ: 'ae' };

/** « Poulet braisé (x5) » → « poulet-braise » ; « Saint-Louis » → « saint-louis ». */
export function slugSeo(texte) {
  const t = Array.from(String(texte ?? '').toLowerCase()).map((c) => ACCENTS[c] ?? c).join('').replace(/\([^)]*\)/g, ' ');
  return t.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Adresse de la page Découvrir d'un pays, d'une ville ou d'un produit (segments facultatifs). */
export function adresseDecouvrir(pays, ville, produit) {
  return '/decouvrir/' + String(pays).toLowerCase() + '/' + (ville ? ville + '/' : '') + (ville && produit ? produit + '/' : '');
}

/** Lit /decouvrir/ma/casablanca/poulet-braise/ : { pays: 'MA', ville: 'casablanca', produit: 'poulet-braise' }, ou null. */
export function lireAdresseDecouvrir(chemin) {
  const m = String(chemin || '').match(/^\/decouvrir\/([a-z]{2})(?:\/([a-z0-9-]+))?(?:\/([a-z0-9-]+))?\/?$/);
  return m ? { pays: m[1].toUpperCase(), ville: m[2] || '', produit: m[3] || '' } : null;
}
