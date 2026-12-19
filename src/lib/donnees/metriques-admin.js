// ------------------------------------------------------------
// INDICATEURS DE L'ÉQUIPE KAISLO (accueil admin) : revenu récurrent, départs, conversion des essais, activation, parcours d'un nouveau commerce,
// rétention des abonnés. Tout est calculé dans le navigateur à partir de la liste des commerces que l'administration reçoit déjà
// (dates d'inscription, paiements d'abonnement, ventes récentes), sans appel de plus.
//
// Règles :
//  - un commerce est « abonné » à une date T quand un de ses paiements couvre T (date du paiement → + le nombre de mois payés) ;
//  - revenu récurrent mensuel (MRR) = pour chaque abonné, le montant de son paiement ÷ ses mois payés ; ESTIMATION d'après ce qui a été payé, par devise ;
//  - départ du mois = abonné au début du mois et plus abonné maintenant (le taux d'un mois en cours est donc provisoire) ;
//  - conversion = commerces inscrits depuis 90 jours dont l'essai est fini et qui ont payé ; activation = inscrits depuis 90 jours (de plus de 3 jours)
//    dont la première vente est arrivée sur le serveur dans les 3 jours.
// ------------------------------------------------------------
const JOUR = 86400000;
export const DUREE_ESSAI = 15;

const paiementsDe = (c) => c.commerce?.abonnement?.paiements || [];
export const ajouterMois = (date, n) => { const d = new Date(date); d.setMonth(d.getMonth() + n); return d; };
const debutMois = (d, decalage = 0) => new Date(d.getFullYear(), d.getMonth() + decalage, 1);

/** Le paiement qui couvre la date T pour ce commerce (le plus récent), ou null. */
export function paiementCouvrant(c, T) {
  let meilleur = null;
  for (const p of paiementsDe(c)) {
    const debut = new Date(p.date);
    if (debut <= T && T < ajouterMois(debut, Math.max(1, p.mois || 1)) && (!meilleur || debut > new Date(meilleur.date))) meilleur = p;
  }
  return meilleur;
}

/** Les commerces abonnés à la date T : id → { mensuel, devise }. */
export function abonnesA(commerces, T) {
  const m = new Map();
  for (const c of commerces) {
    const p = paiementCouvrant(c, T);
    if (p) m.set(c.id, { mensuel: p.montant / Math.max(1, p.mois || 1), devise: p.devise });
  }
  return m;
}

/** Revenu récurrent mensuel à la date T, par devise : { XOF: 1840000 }. */
export function revenuRecurrent(commerces, T) {
  const total = {};
  for (const { mensuel, devise } of abonnesA(commerces, T).values()) total[devise] = (total[devise] || 0) + mensuel;
  for (const k of Object.keys(total)) total[k] = Math.round(total[k]);
  return total;
}

/** Revenu récurrent à la fin de chacun des n derniers mois (le dernier point : maintenant), dans une devise. */
export function serieRevenu(commerces, devise, maintenant = new Date(), n = 6) {
  return Array.from({ length: n }, (_, k) => {
    const T = k === n - 1 ? maintenant : new Date(debutMois(maintenant, -(n - 2 - k)).getTime() - 1);
    return { date: T, valeur: revenuRecurrent(commerces, T)[devise] || 0 };
  });
}

/** Évolution en % ; null s'il n'y avait rien avant. */
export const evolutionPct = (actuel, avant) => (avant > 0 ? Math.round(((actuel - avant) / avant) * 100) : null);

/** Abonnés perdus entre deux dates : ceux abonnés au début et qui ne le sont plus à la fin. */
export function departs(commerces, debut, fin) {
  const avant = abonnesA(commerces, debut);
  const apres = abonnesA(commerces, fin);
  const perdus = [...avant.keys()].filter((id) => !apres.has(id)).length;
  return { base: avant.size, perdus, taux: avant.size ? Math.round((perdus / avant.size) * 1000) / 10 : null };
}

const cree = (c) => new Date(c.commerce?.creeLe || 0);
const aPaye = (c) => paiementsDe(c).length > 0;
const sansEssai = (c) => c.commerce?.abonnement?.modele === 'commission'; // modèle « commission » : pas d'essai

/** Part des commerces inscrits entre il y a `de` et `a` jours dont l'essai est fini et qui ont payé. */
export function conversionEssais(commerces, maintenant, de, a) {
  const cohorte = commerces.filter((c) => { const t = maintenant - cree(c); return !sansEssai(c) && t >= Math.max(a, DUREE_ESSAI) * JOUR && t < de * JOUR; });
  const payes = cohorte.filter(aPaye).length;
  return { total: cohorte.length, payes, taux: cohorte.length ? Math.round((payes / cohorte.length) * 100) : null };
}

/** Part des commerces inscrits entre il y a `de` et `a` jours dont la première vente est arrivée dans les 3 jours. */
export function activation(commerces, maintenant, de, a = 3) {
  const cohorte = commerces.filter((c) => { const t = maintenant - cree(c); return t >= a * JOUR && t < de * JOUR; });
  const actifs = cohorte.filter((c) => c.premiereVente && new Date(c.premiereVente) - cree(c) <= 3 * JOUR).length;
  return { total: cohorte.length, actifs, taux: cohorte.length ? Math.round((actifs / cohorte.length) * 100) : null };
}

/** Parcours des commerces inscrits ces 90 derniers jours : inscrits → ont créé un article → première vente en 3 jours → abonnés. */
export function parcours(commerces, maintenant) {
  const cohorte = commerces.filter((c) => maintenant - cree(c) < 90 * JOUR);
  const n = cohorte.length;
  const pct = (x) => (n ? Math.round((x / n) * 100) : 0);
  const article = cohorte.filter((c) => (c.nbProduits || 0) > 0).length;
  const vente = cohorte.filter((c) => c.premiereVente && new Date(c.premiereVente) - cree(c) <= 3 * JOUR).length;
  const abonnes = cohorte.filter(aPaye).length;
  return { n, etapes: [{ cle: 'inscrits', pct: n ? 100 : 0 }, { cle: 'article', pct: pct(article) }, { cle: 'vente', pct: pct(vente) }, { cle: 'abonnes', pct: pct(abonnes) }] };
}

/** Inscriptions et nouveaux abonnés (premier paiement) des n derniers mois. */
export function inscriptionsEtAbonnes(commerces, maintenant, n = 6) {
  return Array.from({ length: n }, (_, k) => {
    const d = debutMois(maintenant, -(n - 1 - k));
    const cle = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const premier = (c) => { const ds = paiementsDe(c).map((p) => new Date(p.date)).sort((a, b) => a - b); return ds[0]; };
    return {
      cle, debut: d,
      inscrits: commerces.filter((c) => (c.commerce?.creeLe || '').slice(0, 7) === cle).length,
      abonnes: commerces.filter((c) => { const p = premier(c); return p && p.getFullYear() === d.getFullYear() && p.getMonth() === d.getMonth(); }).length,
    };
  });
}

/** Rétention des abonnés par mois de premier paiement : part encore abonnée au début du mois M+1, M+2… (jusqu'à 4 mois, seulement ceux déjà arrivés). */
export function retention(commerces, maintenant, n = 4) {
  const lignes = [];
  for (let k = n - 1; k >= 0; k--) {
    const debut = debutMois(maintenant, -k);
    const cohorte = commerces.filter((c) => { const ds = paiementsDe(c).map((p) => new Date(p.date)).sort((a, b) => a - b); const p = ds[0]; return p && p.getFullYear() === debut.getFullYear() && p.getMonth() === debut.getMonth(); });
    const cases = [];
    for (let j = 1; j <= n; j++) {
      const T = debutMois(debut, j);
      cases.push(T > maintenant || !cohorte.length ? null : Math.round((cohorte.filter((c) => paiementCouvrant(c, T)).length / cohorte.length) * 100));
    }
    lignes.push({ debut, taille: cohorte.length, cases });
  }
  return lignes;
}

/** Abonnés à contacter : aucune vente depuis 30 jours, ou abonnement qui finit dans 7 jours ou moins. */
export function abonnesARisque(commerces, maintenant, max = 5) {
  const liste = [];
  for (const c of commerces) {
    if (c.etat?.statut !== 'actif' || c.etat.joursRestants === null || c.etat.joursRestants === undefined) continue;
    if (c.tickets30 === 0) liste.push({ c, raison: 'sansVente', poids: 0 });
    else if (c.etat.joursRestants <= 7) liste.push({ c, raison: 'expire', jours: c.etat.joursRestants, poids: 1 });
  }
  return liste.sort((a, b) => a.poids - b.poids || (a.jours ?? 0) - (b.jours ?? 0)).slice(0, max);
}
