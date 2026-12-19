// ------------------------------------------------------------
// ANALYSE DES VENTES (écran « Rapports » du gérant) : les ventes d'une période par catégorie et par article, comparées à la période précédente,
// avec ce qu'il faut surveiller (articles qui chutent, stock bas). Les chiffres viennent de construireRapport() : les mêmes que le rapport
// détaillé, le tableau de bord et la fermeture de la journée (ventes valides seulement, montants avant les remises sur l'ensemble d'un ticket).
// ------------------------------------------------------------
import { construireRapport, bornesPeriode } from './rapport.js';
import { stockDe } from './stock.js';
import { tr } from '../i18n/index.js';

export function decalerPeriode(type, ref, n) {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12);
  if (type === 'jour') d.setDate(d.getDate() + n);
  else if (type === 'semaine') d.setDate(d.getDate() + 7 * n);
  else if (type === 'mois') { d.setDate(1); d.setMonth(d.getMonth() + n); }
  else { d.setDate(1); d.setFullYear(d.getFullYear() + n); }
  return d;
}

/** Évolution en % entre la période précédente et celle-ci ; null s'il n'y avait rien avant (pas de pourcentage qui ait un sens). */
export const evolution = (actuel, avant) => (avant > 0 ? Math.round(((actuel - avant) / avant) * 100) : null);

const lignesArticles = (rapport) => rapport.tableaux.find((t) => t.id === 'articles')?.lignes || [];

export function analyserVentes(d, type = 'semaine', ref = new Date(), maintenant = new Date()) {
  const rapport = construireRapport(d, type, ref);
  // Période en cours : on la compare au MÊME moment de la période précédente (sinon une semaine entamée paraîtrait toujours « en baisse »)
  const { debut, fin } = bornesPeriode(type, ref);
  const enCours = maintenant >= debut && maintenant < fin;
  const refAvant = decalerPeriode(type, ref, -1);
  let dAvant = d;
  if (enCours) {
    const limite = bornesPeriode(type, refAvant).debut.getTime() + (maintenant.getTime() - debut.getTime());
    dAvant = { ...d, ventes: (d.ventes || []).filter((v) => new Date(v.date).getTime() < limite) };
  }
  const avant = construireRapport(dAvant, type, refAvant);
  const articles = lignesArticles(rapport);
  const articlesAvant = new Map(lignesArticles(avant).map((a) => [a.nom, a]));
  const total = articles.reduce((s, a) => s + a.total, 0);
  const totalAvant = lignesArticles(avant).reduce((s, a) => s + a.total, 0);

  // Catégories : les articles regroupés, avec la part de chaque catégorie et son évolution
  const regrouper = (liste) => { const m = new Map(); for (const a of liste) m.set(a.categorie || '', (m.get(a.categorie || '') || 0) + a.total); return m; };
  const catAvant = regrouper(lignesArticles(avant));
  const categories = [...regrouper(articles).entries()]
    .map(([nom, t]) => ({ nom: nom || tr('Sans catégorie'), total: t, part: total ? Math.round((t / total) * 100) : 0, evolution: evolution(t, catAvant.get(nom) || 0) }))
    .sort((a, b) => b.total - a.total);

  const classement = articles.map((a) => {
    const prec = articlesAvant.get(a.nom);
    return { nom: a.nom, categorie: a.categorie, quantite: a.quantite, total: a.total, marge: a.marge, tauxMarge: a.marge !== null && a.total > 0 ? Math.round((a.marge / a.total) * 100) : null, evolution: evolution(a.total, prec?.total || 0) };
  });
  const meilleureMarge = classement.filter((a) => a.marge !== null && a.marge > 0 && a.quantite >= 5).sort((a, b) => b.marge - a.marge).slice(0, 3);

  // À surveiller : un article qui se vendait (au moins 5 fois la période d'avant) et dont les ventes ont baissé de 40 % ou plus (ou disparu) ; le stock bas
  const quantiteActuelle = new Map(articles.map((a) => [a.nom, a.quantite]));
  const enBaisse = [...articlesAvant.values()]
    .filter((a) => a.quantite >= 5 && (quantiteActuelle.get(a.nom) || 0) <= a.quantite * 0.6)
    .map((a) => ({ nom: a.nom, quantite: quantiteActuelle.get(a.nom) || 0, avant: a.quantite }))
    .sort((a, b) => b.avant - a.avant).slice(0, 3);
  const stockBas = (d.produits || []).filter((p) => p.actif && p.suiviStock && stockDe(p) <= (p.seuilAlerte ?? 5)).sort((a, b) => stockDe(a) - stockDe(b)).slice(0, 3).map((p) => ({ nom: p.nom, reste: stockDe(p) }));

  return { rapport, enCours, vide: !articles.length, total, evolutionTotal: evolution(total, totalAvant), categories, classement: classement.slice(0, 8), meilleureMarge, enBaisse, stockBas };
}
