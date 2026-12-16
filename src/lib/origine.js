// ------------------------------------------------------------
// ORIGINE DE LA VISITE (publicité, réseau, recherche…) : gardée seulement pour la durée de l'onglet (sessionStorage, effacée à la fermeture),
// envoyée une fois à l'inscription d'un commerce pour savoir quelle publicité amène de vrais inscrits. Aucun identifiant, aucun cookie.
// ------------------------------------------------------------
const CLE = 'kaislo-origine';

/** Mémorise l'origine à l'arrivée sur le site (la première arrivée de l'onglet seulement). */
export function noterOrigine(origine) {
  try { if (!sessionStorage.getItem(CLE)) sessionStorage.setItem(CLE, JSON.stringify(origine)); } catch { /* stockage bloqué : l'origine restera inconnue */ }
}

/** Origine mémorisée dans cet onglet, ou null (application, accès direct à /app/). */
export function lireOrigine() {
  try { const v = JSON.parse(sessionStorage.getItem(CLE) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
