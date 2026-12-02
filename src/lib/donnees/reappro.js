// ------------------------------------------------------------
// RÉAPPROVISIONNEMENT : Kaislo repère les articles dont le stock est bas, calcule quoi commander à quel fournisseur et prépare le bon de commande
// (message WhatsApp, e-mail ou texte à copier). Il se souvient de ce qui a été commandé : tant que la marchandise n'est pas arrivée, l'article n'est
// plus proposé (collection « commandesFournisseurs » : { id, date, fournisseurId, fournisseurNom, lignes: [{ produitId, produitNom, quantite }], statut: 'envoyee' | 'recue' }).
// Une commande est « reçue » toute seule dès qu'un achat est enregistré chez ce fournisseur après la commande.
//
// Réglages d'un article : fournisseurId (fournisseur habituel ; à défaut, celui du dernier achat), stockCible (quantité à retrouver ; à défaut, 3 fois le seuil d'alerte).
// Envoi : une touche (WhatsApp, e-mail) — l'envoi n'est jamais fait en cachette, le commerçant valide le bon.
// ------------------------------------------------------------
import { stockDe } from './stock.js';

export const SEUIL_DEFAUT = 5;
export const seuilDe = (p) => Number(p.seuilAlerte ?? SEUIL_DEFAUT);
export const cibleDe = (p) => (Number(p.stockCible) > 0 ? Number(p.stockCible) : Math.max(seuilDe(p) * 3, 1));

/** Fournisseur habituel d'un article : celui qu'on a choisi, sinon celui du dernier achat. */
export function fournisseurDe(p, d) {
  if (p.fournisseurId && (d.fournisseurs || []).some((f) => f.id === p.fournisseurId)) return p.fournisseurId;
  const achats = [...(d.achats || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return achats.find((a) => (a.lignes || []).some((l) => l.produitId === p.id))?.fournisseurId || null;
}

/** Commandes envoyées dont la marchandise est arrivée (un achat chez ce fournisseur est enregistré après la commande) sont « reçues ». */
export function commandesEnAttente(d) {
  return (d.commandesFournisseurs || []).filter((c) => c.statut === 'envoyee'
    && !(d.achats || []).some((a) => a.fournisseurId === c.fournisseurId && String(a.date) > String(c.date)));
}

/**
 * Quoi commander : [{ fournisseurId, fournisseurNom, telephone, lignes: [{ produitId, produitNom, unite, stock, quantite }] }] + « sansFournisseur » (articles bas sans fournisseur connu).
 * quantité = cible − stock − ce qui est déjà commandé et pas encore arrivé.
 */
export function aCommander(d) {
  const enAttente = new Map();
  for (const c of commandesEnAttente(d)) for (const l of c.lignes || []) enAttente.set(l.produitId, (enAttente.get(l.produitId) || 0) + (Number(l.quantite) || 0));
  const groupes = new Map();
  const sansFournisseur = [];
  for (const p of d.produits || []) {
    if (!p.actif || !p.suiviStock) continue;
    const stock = stockDe(p);
    if (stock > seuilDe(p)) continue;
    const quantite = Math.ceil((cibleDe(p) - stock - (enAttente.get(p.id) || 0)) * 1000) / 1000;
    if (!(quantite > 0)) continue;
    const ligne = { produitId: p.id, produitNom: p.nom, unite: p.unite || 'pièce', stock, quantite };
    const fid = fournisseurDe(p, d);
    if (!fid) { sansFournisseur.push(ligne); continue; }
    if (!groupes.has(fid)) { const f = d.fournisseurs.find((x) => x.id === fid); groupes.set(fid, { fournisseurId: fid, fournisseurNom: f.nom, telephone: f.telephone || '', lignes: [] }); }
    groupes.get(fid).lignes.push(ligne);
  }
  return { commandes: [...groupes.values()].sort((a, b) => a.fournisseurNom.localeCompare(b.fournisseurNom)), sansFournisseur };
}

/** Texte du bon de commande (WhatsApp, e-mail, copier). */
export function texteBonDeCommande(commerce, commande, tr = (x) => x) {
  const q = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  const lignes = commande.lignes.map((l) => `• ${l.produitNom} : ${q(l.quantite)}${l.unite && l.unite !== 'pièce' ? ' ' + l.unite : ''}`);
  return [tr('Bonjour, voici ma commande :'), ...lignes, '', tr('Merci de confirmer la disponibilité et la date de livraison.'), commerce.nom + (commerce.telephone ? ' · ' + commerce.telephone : '')].join('\n');
}
