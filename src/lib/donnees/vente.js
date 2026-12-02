// ------------------------------------------------------------
// Construction d'une ligne de vente et calcul des totaux.
// Utilisé par la caisse ET par le générateur de ventes de démo.
// ------------------------------------------------------------
import { arrondir } from '../utils/format.js';

// Prix de base d'un produit : le prix promo s'il existe, sinon le prix normal
export function prixDeBase(produit) {
  return produit.promo !== null && produit.promo !== undefined && produit.promo !== '' && produit.promo < produit.prix
    ? Number(produit.promo)
    : produit.prix;
}

/**
 * choix = { [groupeId]: [optionId, optionId, ...] }
 *
 * Règle d'affichage sur le ticket :
 *  - les options à choix UNIQUE complètent le nom : « Attiéké – Poisson grillé »
 *  - les options à choix MULTIPLE apparaissent en dessous : « + Alloco »
 *
 * La ligne garde une COPIE des noms et des prix au moment de la vente :
 * si le gérant change un prix demain, les anciennes ventes restent justes.
 * Elle garde aussi le prix d'achat (coutUnitaire) pour calculer la marge.
 */
export function creerLigne(produit, choix, quantite, devise, categorieNom = '') {
  const g = produit._gros || null; // vente au carton (voir gros.js)
  const morceauxNom = [produit.nom];
  const details = [];
  const optionsChoisies = [];
  const base = prixDeBase(produit);
  let prixUnitaire = base;
  let prixNormal = produit.prix;

  for (const groupe of produit.groupes || []) {
    const ids = choix[groupe.id] || [];
    for (const option of groupe.options) {
      if (!ids.includes(option.id)) continue;
      prixUnitaire += option.prix;
      prixNormal += option.prix;
      optionsChoisies.push({ groupe: groupe.nom, nom: option.nom, prix: option.prix, ...(groupe.stockParOption ? { optionId: option.id } : {}) }); // optionId : le stock de cette taille/couleur baisse (stock.js)
      if (groupe.type === 'unique') morceauxNom.push(option.nom);
      else details.push('+ ' + option.nom);
    }
  }

  prixUnitaire = arrondir(prixUnitaire, devise);
  return {
    produitId: produit.id,
    produitNom: produit.nom,
    categorieNom,
    // Au carton : « Coca 33 cl (carton de 24) » ; « contenance » dit au stock combien d'unités sortent par carton
    nom: morceauxNom.join(' – ') + (g ? ` (${g.unite} de ${String(g.contenance).replace('.', ',')})` : ''),
    ...(g ? { gros: true, contenance: g.contenance, uniteGros: g.unite, minimumGros: g.minimum, ...(g.demi ? { demi: true } : {}) } : {}),
    details,
    options: optionsChoisies,
    prixUnitaire,
    // prix sans la promo (pour afficher « au lieu de » sur le ticket)
    prixNormal: base < produit.prix ? arrondir(prixNormal, devise) : null,
    coutUnitaire: produit.prixAchat > 0 ? Number(produit.prixAchat) : null,
    quantite,
    total: arrondir(prixUnitaire * quantite, devise),
  };
}

// Vérifie que tous les groupes obligatoires ont une option choisie.
export function choixComplets(produit, choix) {
  return (produit.groupes || []).every(
    (g) => !g.obligatoire || (choix[g.id] && choix[g.id].length > 0)
  );
}

// Clé qui permet de regrouper deux fois le même article avec les mêmes options.
export function cleLigne(ligne) {
  return ligne.produitId + '|' + ligne.options.map((o) => o.groupe + ':' + o.nom).join(',') + (ligne.gros ? (ligne.demi ? '|demi' : '|gros') : '') + (ligne.poids ? '|poids' + ligne.poids : '') + (ligne.series?.length ? '|' + ligne.series.join('+') : '');
}

export function sousTotal(lignes, devise) {
  return arrondir(lignes.reduce((s, l) => s + l.total, 0), devise);
}

/**
 * Montant de la remise sur toute la vente.
 * remise = { type: 'pourcent' | 'montant', valeur } ou null
 */
export function montantRemise(remise, sousTot, devise) {
  if (!remise || !(remise.valeur > 0)) return 0;
  const m = remise.type === 'pourcent' ? (sousTot * Math.min(100, remise.valeur)) / 100 : remise.valeur;
  return arrondir(Math.min(m, sousTot), devise);
}

// Coût d'achat total d'une vente (null si aucun prix d'achat connu)
export function coutVente(vente) {
  let cout = 0, connu = false;
  for (const l of vente.lignes) {
    if (l.coutUnitaire !== null && l.coutUnitaire !== undefined) {
      cout += l.coutUnitaire * l.quantite;
      connu = true;
    }
  }
  return connu ? cout : null;
}

/**
 * Addition séparée : sépare les lignes d'une table selon ce qui est payé maintenant.
 * selection : { [indexDeLigne]: quantité à payer maintenant }. Renvoie { choisies, reste } (lignes recalculées, quantités non nulles).
 * Les quantités sont bornées à celles de la ligne ; ce qui n'est pas choisi reste sur la table.
 */
export function separerLignes(lignes, selection, devise) {
  const choisies = [];
  const reste = [];
  lignes.forEach((l, i) => {
    const q = Math.min(l.quantite, Math.max(0, Number(selection?.[i]) || 0));
    const refaire = (quantite) => ({ ...l, quantite, total: arrondir(l.prixUnitaire * quantite, devise) });
    if (q > 0) choisies.push(refaire(q));
    if (l.quantite - q > 0) reste.push(refaire(l.quantite - q));
  });
  return { choisies, reste };
}
