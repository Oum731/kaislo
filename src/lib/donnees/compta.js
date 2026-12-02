// ------------------------------------------------------------
// COMPTABILITÉ ET TVA : journal des ventes, des achats et des dépenses, récapitulatif de TVA, pour le comptable.
//
// Les prix de Kaislo sont des prix TTC (ce que le client paie). Si le commerçant active la TVA (commerce.tva = { actif, taux, numero }),
// chaque ligne a un taux : celui de l'article (produit.tva) ou, à défaut, le taux par défaut. On en déduit :
//     HT = TTC ÷ (1 + taux)        TVA = TTC − HT        (arrondis par taux et par ticket, jamais ligne par ligne)
// Une remise sur le ticket est répartie au prorata des lignes. Retours et remboursements (montants négatifs) sont comptés en négatif.
// Achats : le prix d'achat saisi est considéré TTC (facture du fournisseur) ; la TVA déductible se calcule avec le taux de l'article.
// Les dépenses sont listées sans TVA. Ce n'est PAS une déclaration fiscale : les chiffres sont à faire valider par un comptable.
// ------------------------------------------------------------
import { arrondir } from '../utils/format.js';

export const PERIODES_COMPTA = ['mois', 'trimestre', 'annee'];

export const reglageTva = (commerce) => ({ actif: !!commerce?.tva?.actif, taux: Number(commerce?.tva?.taux) || 0, numero: commerce?.tva?.numero || '' });

/** Taux (en %) d'un article : le sien, sinon le taux par défaut ; 0 si la TVA n'est pas activée. */
export function tauxDe(produit, commerce) {
  const r = reglageTva(commerce);
  if (!r.actif) return 0;
  const t = produit?.tva;
  return t !== undefined && t !== null && t !== '' && Number(t) >= 0 ? Number(t) : r.taux;
}

/** Début (inclus) et fin (exclue) de la période : mois, trimestre ou année civile qui contient `ref`. */
export function bornesCompta(type, ref = new Date()) {
  const debut = new Date(ref.getFullYear(), ref.getMonth(), 1);
  if (type === 'trimestre') debut.setMonth(Math.floor(ref.getMonth() / 3) * 3, 1);
  if (type === 'annee') debut.setMonth(0, 1);
  const fin = new Date(debut);
  fin.setMonth(fin.getMonth() + (type === 'annee' ? 12 : type === 'trimestre' ? 3 : 1));
  return { debut, fin };
}

/** Sépare un montant TTC en HT et TVA pour un taux (en %). */
export function sansTaxe(ttc, taux, devise) {
  const ht = arrondir(ttc / (1 + (Number(taux) || 0) / 100), devise);
  return { ht, tva: arrondir(ttc - ht, devise), ttc: arrondir(ttc, devise) };
}

/**
 * Répartition d'un ticket par taux : [{ taux, ttc, ht, tva }]. Le total TTC par taux est celui du ticket
 * (la remise est répartie au prorata, le dernier taux absorbe l'arrondi).
 */
export function ventilerVente(vente, produitsParId, commerce, devise) {
  const lignes = vente.lignes || [];
  const brut = lignes.reduce((n, l) => n + (Number(l.total) || 0), 0);
  const total = Number(vente.total) || 0;
  const parTaux = new Map();
  for (const l of lignes) {
    const t = tauxDe(produitsParId.get(l.produitId), commerce);
    parTaux.set(t, (parTaux.get(t) || 0) + (Number(l.total) || 0));
  }
  if (!parTaux.size) return [];
  const taux = [...parTaux.keys()].sort((a, b) => a - b);
  let reste = total;
  return taux.map((t, i) => {
    const part = i === taux.length - 1 ? reste : (brut ? arrondir(total * parTaux.get(t) / brut, devise) : 0);
    reste = arrondir(reste - part, devise);
    return { taux: t, ...sansTaxe(part, t, devise) };
  });
}

const somme = (liste, cle, devise) => arrondir(liste.reduce((n, x) => n + (Number(x[cle]) || 0), 0), devise);

/**
 * Construit la comptabilité d'une période. Renvoie { meta, tableaux } :
 *   tableaux : ventes (une ligne par ticket et par taux), achats, depenses, recap (par taux : collectée, déductible, à payer).
 */
export function construireCompta(d, type = 'mois', ref = new Date()) {
  const dev = d.commerce.devise;
  const tva = reglageTva(d.commerce);
  const { debut, fin } = bornesCompta(type, ref);
  const dans = (iso) => { const t = new Date(iso); return t >= debut && t < fin; };
  const parDate = (a, b) => String(a.date).localeCompare(String(b.date));
  const produits = new Map((d.produits || []).map((p) => [p.id, p]));

  const lignesVentes = [];
  for (const v of (d.ventes || []).filter((x) => !x.annulee && dans(x.date)).sort(parDate)) {
    for (const r of ventilerVente(v, produits, d.commerce, dev)) {
      lignesVentes.push({ date: new Date(v.date), numero: v.numero, client: v.clientNom || '', paiement: v.paiement || '', taux: r.taux, ht: r.ht, tva: r.tva, ttc: r.ttc });
    }
  }
  const lignesAchats = [];
  for (const a of (d.achats || []).filter((x) => dans(x.date)).sort(parDate)) {
    const parTaux = new Map();
    for (const l of a.lignes || []) { const t = tauxDe(produits.get(l.produitId), d.commerce); parTaux.set(t, (parTaux.get(t) || 0) + (Number(l.total) || 0)); }
    for (const [t, ttc] of [...parTaux].sort((x, y) => x[0] - y[0])) {
      const r = sansTaxe(ttc, t, dev);
      lignesAchats.push({ date: new Date(a.date), fournisseur: a.fournisseurNom || '', facture: a.numeroFacture || '', taux: t, ht: r.ht, tva: r.tva, ttc: r.ttc });
    }
  }
  const lignesDepenses = (d.depenses || []).filter((x) => dans(x.date)).sort(parDate)
    .map((x) => ({ date: new Date(x.date), categorie: x.categorie || '', note: x.note || '', montant: Number(x.montant) || 0 }));

  const tauxConnus = [...new Set([...lignesVentes, ...lignesAchats].map((l) => l.taux))].sort((a, b) => a - b);
  const recap = tauxConnus.map((t) => {
    const v = lignesVentes.filter((l) => l.taux === t), a = lignesAchats.filter((l) => l.taux === t);
    const collectee = somme(v, 'tva', dev), deductible = somme(a, 'tva', dev);
    return { taux: t, ventesHt: somme(v, 'ht', dev), collectee, achatsHt: somme(a, 'ht', dev), deductible, aPayer: arrondir(collectee - deductible, dev) };
  });
  const totalRecap = { taux: null, ventesHt: somme(recap, 'ventesHt', dev), collectee: somme(recap, 'collectee', dev), achatsHt: somme(recap, 'achatsHt', dev), deductible: somme(recap, 'deductible', dev), aPayer: somme(recap, 'aPayer', dev) };

  return {
    meta: { type, debut, fin, devise: dev, commerce: d.commerce, tvaActive: tva.actif, tauxDefaut: tva.taux, numeroTva: tva.numero, vide: !lignesVentes.length && !lignesAchats.length && !lignesDepenses.length },
    tableaux: [
      { id: 'recap', titre: 'Récapitulatif de TVA', colonnes: [
        { cle: 'taux', titre: 'Taux (%)', type: 'pourcent', largeur: 10 }, { cle: 'ventesHt', titre: 'Ventes HT', type: 'montant', largeur: 16 }, { cle: 'collectee', titre: 'TVA collectée', type: 'montant', largeur: 16 },
        { cle: 'achatsHt', titre: 'Achats HT', type: 'montant', largeur: 16 }, { cle: 'deductible', titre: 'TVA déductible', type: 'montant', largeur: 16 }, { cle: 'aPayer', titre: 'TVA à payer (+) ou crédit (−)', type: 'montant', largeur: 22 }], lignes: recap, total: totalRecap },
      { id: 'ventes', titre: 'Journal des ventes', colonnes: [
        { cle: 'date', titre: 'Date', type: 'datetime', largeur: 18 }, { cle: 'numero', titre: 'Ticket', type: 'entier', largeur: 9 }, { cle: 'client', titre: 'Client', type: 'texte', largeur: 20 }, { cle: 'paiement', titre: 'Paiement', type: 'texte', largeur: 14 },
        { cle: 'taux', titre: 'Taux (%)', type: 'pourcent', largeur: 10 }, { cle: 'ht', titre: 'HT', type: 'montant', largeur: 14 }, { cle: 'tva', titre: 'TVA', type: 'montant', largeur: 14 }, { cle: 'ttc', titre: 'TTC', type: 'montant', largeur: 14 }],
        lignes: lignesVentes, total: { ht: somme(lignesVentes, 'ht', dev), tva: somme(lignesVentes, 'tva', dev), ttc: somme(lignesVentes, 'ttc', dev) } },
      { id: 'achats', titre: 'Journal des achats', colonnes: [
        { cle: 'date', titre: 'Date', type: 'datetime', largeur: 18 }, { cle: 'fournisseur', titre: 'Fournisseur', type: 'texte', largeur: 24 }, { cle: 'facture', titre: 'N° de facture', type: 'texte', largeur: 16 },
        { cle: 'taux', titre: 'Taux (%)', type: 'pourcent', largeur: 10 }, { cle: 'ht', titre: 'HT', type: 'montant', largeur: 14 }, { cle: 'tva', titre: 'TVA', type: 'montant', largeur: 14 }, { cle: 'ttc', titre: 'TTC', type: 'montant', largeur: 14 }],
        lignes: lignesAchats, total: { ht: somme(lignesAchats, 'ht', dev), tva: somme(lignesAchats, 'tva', dev), ttc: somme(lignesAchats, 'ttc', dev) } },
      { id: 'depenses', titre: 'Dépenses', note: 'Montants payés, sans TVA.', colonnes: [
        { cle: 'date', titre: 'Date', type: 'datetime', largeur: 18 }, { cle: 'categorie', titre: 'Catégorie', type: 'texte', largeur: 20 }, { cle: 'note', titre: 'Libellé', type: 'texte', largeur: 34 }, { cle: 'montant', titre: 'Montant', type: 'montant', largeur: 16 }],
        lignes: lignesDepenses, total: { montant: somme(lignesDepenses, 'montant', dev) } },
    ],
  };
}

/** CSV (séparateur « ; », virgule décimale, BOM pour Excel) d'un tableau de construireCompta. */
export function tableauEnCsv(t, tr = (x) => x) {
  const cellule = (col, v) => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) { const p = (n) => String(n).padStart(2, '0'); return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())} ${p(v.getHours())}:${p(v.getMinutes())}`; }
    if (['montant', 'pourcent', 'entier', 'quantite'].includes(col.type)) return String(v).replace('.', ',');
    const s = String(v).replace(/"/g, '""');
    return /[;"\n]/.test(s) ? `"${s}"` : s.replace(/^[=+\-@]/, "'$&"); // pas de formule déguisée dans Excel
  };
  const lignes = [t.colonnes.map((c) => tr(c.titre)).join(';'), ...t.lignes.map((l) => t.colonnes.map((c) => cellule(c, l[c.cle])).join(';'))];
  return '﻿' + lignes.join('\r\n') + '\r\n';
}
