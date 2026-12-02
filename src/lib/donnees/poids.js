// ------------------------------------------------------------
// VENTE AU POIDS (et au litre, au mètre) avec ou sans balance.
//
// Un article « vendu au poids » a un prix PAR UNITÉ (kg, g, litre, mètre). À la caisse on saisit la quantité pesée (ou on la lit sur la balance,
// ou on scanne l'étiquette que la balance imprime) et la ligne de vente garde :
//     quantite = 1, poids = quantité pesée, prixUnitaire = prix × poids  (le ticket, les totaux et les retours marchent comme d'habitude)
// Le stock retire « quantite × poids » (voir stock.js).
// ------------------------------------------------------------
import { arrondir } from '../utils/format.js';
import { prixDeBase } from './vente.js';

export const UNITES_POIDS = ['kg', 'g', 'litre', 'mètre'];
export const peutEtreAuPoids = (p) => UNITES_POIDS.includes(p?.unite);

const texteQuantite = (q) => String(Math.round(q * 1000) / 1000).replace('.', ',');

/** Ligne de vente d'un article pesé. */
export function creerLignePoids(produit, poids, devise, categorieNom = '') {
  const q = Math.round(Number(poids) * 1000) / 1000;
  const base = prixDeBase(produit);
  const prixUnitaire = arrondir(base * q, devise);
  return {
    produitId: produit.id,
    produitNom: produit.nom,
    categorieNom,
    nom: produit.nom,
    details: [texteQuantite(q) + ' ' + produit.unite + ' × ' + texteQuantite(base) + ' / ' + produit.unite],
    options: [],
    poids: q,
    prixUnitaire,
    prixNormal: null,
    coutUnitaire: produit.prixAchat > 0 ? arrondir(Number(produit.prixAchat) * q, devise) : null,
    quantite: 1,
    total: prixUnitaire,
  };
}

/**
 * Lit ce qu'une balance envoie par son port série (ligne de texte) : « ST,GS,  1.250kg », « 0.350 kg », « W: 02.500 », « 750 g »…
 * Renvoie la quantité dans l'unité demandée (kg par défaut), ou null si la ligne ne contient pas un poids stable et lisible.
 */
export function lirePoidsBalance(ligne, unite = 'kg') {
  const t = String(ligne ?? '').trim();
  if (!t || /(^|,)\s*US\b/.test(t)) return null; // « US » = instable chez beaucoup de balances
  const m = t.match(/(-?\d+(?:[.,]\d+)?)\s*(kg|g|lb)?\b/gi);
  if (!m) return null;
  const dernier = m[m.length - 1].match(/(-?\d+(?:[.,]\d+)?)\s*(kg|g|lb)?/i);
  const valeur = Number(dernier[1].replace(',', '.'));
  if (!(valeur > 0)) return null;
  const u = (dernier[2] || 'kg').toLowerCase();
  if (u === 'lb') return null;
  const enKg = u === 'g' ? valeur / 1000 : valeur;
  if (unite === 'g') return Math.round(enKg * 1000 * 1000) / 1000;
  return Math.round(enKg * 1000) / 1000;
}

/**
 * Étiquette de balance EAN-13 : « 2 PPPPP VVVVV C » (préfixe 2, code article à 5 chiffres, 5 chiffres de poids en grammes, clé de contrôle).
 * Renvoie { plu, grammes } ou null (code qui n'est pas une étiquette de balance, ou clé de contrôle fausse).
 */
export function lireEtiquetteBalance(code) {
  const c = String(code ?? '').trim();
  if (!/^2\d{12}$/.test(c)) return null;
  let somme = 0;
  for (let i = 0; i < 12; i++) somme += Number(c[i]) * (i % 2 ? 3 : 1);
  if ((10 - (somme % 10)) % 10 !== Number(c[12])) return null;
  return { plu: c.slice(1, 6), grammes: Number(c.slice(6, 11)) };
}

/** Article et quantité d'une étiquette de balance scannée : l'article dont le « code balance » (plu) correspond. Poids en kg (ou en g si l'article est en g). */
export function produitDeEtiquette(code, produits) {
  const e = lireEtiquetteBalance(code);
  if (!e || e.grammes <= 0) return null;
  const p = produits.find((x) => x.actif && x.auPoids && x.plu && String(x.plu).padStart(5, '0') === e.plu);
  if (!p) return null;
  const quantite = p.unite === 'g' ? e.grammes : e.grammes / 1000;
  return { produit: p, quantite };
}
