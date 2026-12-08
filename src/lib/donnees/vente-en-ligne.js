// ------------------------------------------------------------
// COMMANDES EN LIGNE → VENTES : une commande de la boutique en ligne devenue « livrée » (ou « retirée ») est répertoriée comme une vente.
// Ainsi le tableau de bord, les rapports, le stock, l'historique des ventes et la clôture la comptent comme n'importe quelle vente.
// Identifiant fixe (« vo_ » + commande) : si deux appareils l'enregistrent en même temps, il n'y a qu'une vente.
// ------------------------------------------------------------
import { creerLigne } from './vente.js';
import { produitPourMode } from './gros.js';
import { choixDepuisCommande } from './boutique.js';
import { arrondir } from '../utils/format.js';

// Les commandes livrées depuis plus de 90 jours ne sont plus reprises (ancien historique). Une commande déjà encaissée à la caisse porte un lien (commandeEnLigne) : elle n'est jamais comptée deux fois.
export const FENETRE_ENREGISTREMENT_JOURS = 90;

export const PAIEMENT_EN_LIGNE = 'Paiement en ligne';
export const PAIEMENT_A_LA_LIVRAISON = 'À la livraison';

/** Les commandes livrées qui ne sont pas encore dans les ventes (ni encaissées à la caisse, ni déjà répertoriées). */
export function commandesARepertorier(d, commandes, maintenant = Date.now()) {
  return (commandes || []).filter((c) => c.statut === 'livree'
    && Date.parse(c.modifieLe || '') >= maintenant - FENETRE_ENREGISTREMENT_JOURS * 86400000
    && !(d.ventes || []).some((v) => v.id === 'vo_' + c.id || v.commandeEnLigne?.id === c.id));
}

/** La vente correspondant à une commande livrée. Le ticket porte sur les articles : la livraison (frais) n'en fait pas partie. */
export function venteDepuisCommande(d, c, numero, nomBoutique = 'Boutique en ligne') {
  const dev = d.commerce.devise;
  const lignes = (c.lignes || []).map((l) => {
    const pid = String(l.produitId).replace(/:demi$/, '');
    const produit = (d.produits || []).find((p) => p.id === pid);
    if (produit) {
      const vendu = produitPourMode(produit, !!c.gros, String(l.produitId).endsWith(':demi'));
      const cat = (d.categories || []).find((x) => x.id === produit.categorieId);
      const ligne = creerLigne(vendu, choixDepuisCommande(produit, l.optionIds || []), l.quantite, dev, cat?.nom);
      // Le prix est celui de la commande (le catalogue a pu changer depuis)
      return { ...ligne, prixUnitaire: l.prixUnitaire ?? ligne.prixUnitaire, total: l.total ?? arrondir(ligne.prixUnitaire * l.quantite, dev) };
    }
    return { produitId: pid, produitNom: l.nom, nom: l.nom, details: l.options || [], options: [], prixUnitaire: l.prixUnitaire, prixNormal: null, coutUnitaire: null, quantite: l.quantite, total: l.total };
  });
  const sousTotal = arrondir(lignes.reduce((s, l) => s + l.total, 0), dev);
  const total = arrondir(Math.max(0, Number(c.total) - Number(c.frais || 0)), dev);
  return {
    id: 'vo_' + c.id,
    numero,
    date: c.modifieLe || new Date().toISOString(),
    vendeurId: 'boutique-en-ligne',
    vendeurNom: nomBoutique,
    paiement: c.paiement?.mode === 'en_ligne' ? PAIEMENT_EN_LIGNE : PAIEMENT_A_LA_LIVRAISON,
    recu: 0,
    clientId: null,
    clientNom: c.client?.nom || null,
    table: null,
    aDistance: true,
    telephoneClient: c.client?.telephone || undefined,
    commandeEnLigne: { id: c.id, numero: c.numero },
    enLigne: true,
    lignes,
    ...(c.gros ? { gros: true } : {}),
    sousTotal,
    remise: Math.max(0, arrondir(sousTotal - total, dev)),
    remiseInfo: null,
    total,
  };
}
