// ------------------------------------------------------------
// NUMÉROS DE SÉRIE ET IMEI (téléphones, électronique) : chaque appareil vendu garde son numéro sur la ligne de vente (ligne.series).
//   - une ligne = un appareil (pas de regroupement, quantité 1) ;
//   - à l'entrée en stock, on peut enregistrer les numéros reçus (mouvement.series) : à la vente on choisit dans la liste ;
//   - un numéro déjà vendu (ticket non annulé) est refusé ; un IMEI de 15 chiffres doit avoir une clé de contrôle (Luhn) correcte ;
//   - on retrouve une vente avec son IMEI (garantie, réparation, litige) dans l'historique des ventes.
// ------------------------------------------------------------

export const nettoyerSerie = (s) => String(s ?? '').replace(/[\s-]+/g, '').toUpperCase();

/** Clé de contrôle d'un IMEI (algorithme de Luhn, 15 chiffres). */
export function imeiValide(imei) {
  const c = nettoyerSerie(imei);
  if (!/^\d{15}$/.test(c)) return false;
  let somme = 0;
  for (let i = 0; i < 15; i++) {
    let n = Number(c[i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    somme += n;
  }
  return somme % 10 === 0;
}

/** Erreur à montrer pour un numéro saisi (ou null s'il est acceptable). */
export function erreurSerie(serie, ventes = [], idProduit = null) {
  const c = nettoyerSerie(serie);
  if (c.length < 4) return 'Indiquez le numéro de série ou l’IMEI de l’appareil';
  if (/^\d{15}$/.test(c) && !imeiValide(c)) return 'Cet IMEI n’est pas valide (clé de contrôle fausse) : vérifiez les chiffres';
  const vente = serieVendue(c, ventes, idProduit);
  if (vente) return 'Ce numéro a déjà été vendu (ticket n° ' + vente.numero + ')';
  return null;
}

/** Ticket (non annulé) où ce numéro a déjà été vendu, ou null. */
export function serieVendue(serie, ventes = [], idProduit = null) {
  const c = nettoyerSerie(serie);
  return ventes.find((v) => !v.annulee && !v.retourDe && (v.lignes || []).some((l) => (!idProduit || l.produitId === idProduit) && (l.series || []).some((x) => nettoyerSerie(x) === c))) || null;
}

/** Numéros reçus en stock (mouvements) et pas encore vendus, pour un article. */
export function seriesEnStock(produitId, mouvements = [], ventes = []) {
  const recus = [];
  for (const m of mouvements) if (m.produitId === produitId && m.series?.length) for (const s of m.series) recus.push(nettoyerSerie(s));
  return [...new Set(recus)].filter((s) => !serieVendue(s, ventes, produitId));
}

/** Cherche des numéros dans un texte (un par ligne, ou séparés par virgule / point-virgule). */
export function listeDeSeries(texte) {
  return [...new Set(String(texte ?? '').split(/[\n,;]+/).map(nettoyerSerie).filter((s) => s.length >= 4))];
}
