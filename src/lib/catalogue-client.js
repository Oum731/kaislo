// ------------------------------------------------------------
// Catalogue qui s'enrichit (voir api/lib/catalogue.php) : types de commerce et villes saisis librement par d'autres commerçants,
// devenus des choix de la liste. Une requête par pays, gardée en mémoire ; sans serveur ou sans réseau, la liste prédéfinie suffit.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi, API_ACTIVE } from './api.js';

const VIDE = { types: [], villes: [], pays: [] };
const cache = new Map();

export function chargerCatalogueAjoute(pays = '') {
  if (!API_ACTIVE) return Promise.resolve(VIDE);
  if (!cache.has(pays)) {
    cache.set(pays, appelApi('GET', '/catalogue-ajoute' + (pays ? '?pays=' + encodeURIComponent(pays) : ''))
      .then((r) => ({ types: Array.isArray(r.types) ? r.types.map((t) => t.nom).filter(Boolean) : [], villes: Array.isArray(r.villes) ? r.villes : [], pays: Array.isArray(r.pays) ? r.pays : [] }))
      .catch(() => { cache.delete(pays); return VIDE; }));
  }
  return cache.get(pays);
}

/** { types: ['Boutique de jouets'…], villes: ['Bouskoura'…], pays: ['Pérou'…] } : les choix ajoutés par la communauté (vide tant que rien n'est chargé). */
export function useCatalogueAjoute(pays = '') {
  const [c, setC] = useState(VIDE);
  useEffect(() => {
    let actif = true;
    chargerCatalogueAjoute(pays).then((r) => { if (actif) setC(r); });
    return () => { actif = false; };
  }, [pays]);
  return c;
}
