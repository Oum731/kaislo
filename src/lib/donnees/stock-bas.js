// Alerte « stock bas » : quels articles viennent de passer sous leur seuil à cause de la modification qu'on vient de faire ?
// Un article n'est signalé qu'au moment où il franchit le seuil (stock qui baisse), pas à chaque vente ensuite.
import { stockDe } from './stock.js';

export const SEUIL_DEFAUT = 5;

/** Articles dont le stock vient de passer au niveau du seuil ou sous le seuil. Renvoie [{ id, nom, stock, seuil, unite }]. */
export function passagesStockBas(avant, apres) {
  if (!avant?.produits || !apres?.produits) return [];
  const anciens = new Map(avant.produits.map((p) => [p.id, p]));
  const sortie = [];
  for (const p of apres.produits) {
    const a = anciens.get(p.id);
    if (!a || !p.suiviStock || p.actif === false || !a.suiviStock) continue;
    const seuil = Number(p.seuilAlerte ?? SEUIL_DEFAUT);
    const avantStock = stockDe(a);
    const apresStock = stockDe(p);
    if (apresStock < avantStock && avantStock > seuil && apresStock <= seuil) sortie.push({ id: p.id, nom: p.nom || '', stock: apresStock, seuil, unite: p.unite || '' });
  }
  return sortie.sort((x, y) => x.stock - y.stock);
}
