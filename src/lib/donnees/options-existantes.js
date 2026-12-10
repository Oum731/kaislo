// ------------------------------------------------------------
// SUPPLÉMENTS ET OPTIONS DÉJÀ ENREGISTRÉS : quand un vendeur ou un gérant ajoute des suppléments à un plat ou à un article, on lui propose ceux
// que SON commerce a déjà créés (les groupes d'options des autres articles du même commerce). Les données d'un commerce ne contiennent jamais
// celles d'un autre : les propositions viennent uniquement des articles passés en paramètre (ceux du commerce ouvert).
// ------------------------------------------------------------
const cle = (s) => String(s || '').trim().toLowerCase();

/** Signature d'un groupe : même nom, même type, mêmes options (nom + supplément) = même groupe. */
function signature(g) {
  return [cle(g.nom), g.type, g.obligatoire ? 1 : 0, (g.options || []).map((o) => cle(o.nom) + ':' + Number(o.prix || 0)).sort().join('|')].join('#');
}

/**
 * Groupes déjà utilisés par les articles du commerce, du plus utilisé au moins utilisé, sans doublon.
 * `produits` : les articles du commerce ; `sauf` : l'article en cours de modification (ses propres groupes ne sont pas reproposés) ;
 * `deja` : groupes déjà présents sur l'article en cours (non reproposés).
 */
export function groupesExistants(produits = [], { sauf = null, deja = [] } = {}) {
  const exclus = new Set(deja.map(signature));
  const vus = new Map();
  for (const p of produits) {
    if (!p || (sauf && p.id === sauf)) continue;
    for (const g of p.groupes || []) {
      const options = (g.options || []).filter((o) => cle(o.nom));
      if (!cle(g.nom) || !options.length) continue;
      const propre = { nom: g.nom.trim(), type: g.type === 'unique' ? 'unique' : 'multiple', obligatoire: !!g.obligatoire, options: options.map((o) => ({ nom: o.nom.trim(), prix: Number(o.prix || 0) })) };
      const s = signature(propre);
      if (exclus.has(s)) continue;
      const v = vus.get(s);
      if (v) v.nb++; else vus.set(s, { ...propre, nb: 1 });
    }
  }
  return [...vus.values()].sort((a, b) => b.nb - a.nb || a.nom.localeCompare(b.nom));
}

/** Options (nom → supplément le plus courant) déjà créées par le commerce : pour compléter le nom et le prix pendant la saisie. */
export function optionsConnues(produits = []) {
  const parNom = new Map();
  for (const p of produits) for (const g of p?.groupes || []) for (const o of g.options || []) {
    const k = cle(o.nom);
    if (!k) continue;
    const prix = Number(o.prix || 0);
    const e = parNom.get(k) || { nom: o.nom.trim(), prix: new Map() };
    e.prix.set(prix, (e.prix.get(prix) || 0) + 1);
    parNom.set(k, e);
  }
  return [...parNom.values()].map((e) => ({ nom: e.nom, prix: [...e.prix.entries()].sort((a, b) => b[1] - a[1])[0][0] })).sort((a, b) => a.nom.localeCompare(b.nom));
}

/** Prix habituel d'une option déjà connue (insensible à la casse), ou null. */
export function prixHabituel(connues, nom) {
  const k = cle(nom);
  return connues.find((o) => cle(o.nom) === k)?.prix ?? null;
}
