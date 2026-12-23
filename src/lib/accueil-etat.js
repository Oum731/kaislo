// État partagé entre l'en-tête de l'accueil (barre de recherche, icône de profil) et la liste des produits et boutiques (Decouverte.jsx) :
// ce que le visiteur a tapé dans la recherche, et l'ouverture de son compte.
import { useEffect, useState } from 'react';

let texte = '';
const abonnes = new Set();
export const fixerTexteRecherche = (t) => { texte = t; abonnes.forEach((f) => f(t)); };

export function useTexteRecherche() {
  const [t, setT] = useState(texte);
  useEffect(() => { setT(texte); abonnes.add(setT); return () => { abonnes.delete(setT); }; }, []);
  return [t, fixerTexteRecherche];
}

const OUVRIR_COMPTE = 'kaislo:ouvrir-compte';
export const demanderOuvertureCompte = () => window.dispatchEvent(new Event(OUVRIR_COMPTE));
export function useOuvertureCompte(surOuverture) {
  useEffect(() => { window.addEventListener(OUVRIR_COMPTE, surOuverture); return () => window.removeEventListener(OUVRIR_COMPTE, surOuverture); }); // eslint-disable-line react-hooks/exhaustive-deps
}

// Logo Kaislo : ramène à l'accueil (ferme la boutique, le compte ou le suivi ouverts). Renvoie true si l'accueil a pris la main (pas de rechargement de page).
const RETOUR_ACCUEIL = 'kaislo:retour-accueil';
export function demanderRetourAccueil() {
  const e = new CustomEvent(RETOUR_ACCUEIL, { detail: { pris: false } });
  window.dispatchEvent(e);
  return e.detail.pris;
}
export function useRetourAccueil(surRetour) {
  useEffect(() => { const f = (e) => { e.detail.pris = true; surRetour(); }; window.addEventListener(RETOUR_ACCUEIL, f); return () => window.removeEventListener(RETOUR_ACCUEIL, f); }); // eslint-disable-line react-hooks/exhaustive-deps
}

const OUVRIR_SUIVI = 'kaislo:ouvrir-suivi';
export const demanderOuvertureSuivi = (cle) => window.dispatchEvent(new CustomEvent(OUVRIR_SUIVI, { detail: cle }));
export function useOuvertureSuivi(surOuverture) {
  useEffect(() => { const f = (e) => surOuverture(e.detail); window.addEventListener(OUVRIR_SUIVI, f); return () => window.removeEventListener(OUVRIR_SUIVI, f); }); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------- Filtres (bouton à côté de la recherche) ----------
const FILTRES_DEFAUT = { tri: 'proche', promo: false, note: false, ouvert: false, livraison: false, retrait: false };
let filtres = { ...FILTRES_DEFAUT };
const abonnesFiltres = new Set();
export const fixerFiltres = (f) => { filtres = { ...filtres, ...f }; abonnesFiltres.forEach((fn) => fn(filtres)); };
export const reinitialiserFiltres = () => fixerFiltres(FILTRES_DEFAUT);
export const nombreFiltres = (f) => (f.tri !== 'proche' ? 1 : 0) + (f.promo ? 1 : 0) + (f.note ? 1 : 0) + (f.ouvert ? 1 : 0) + (f.livraison ? 1 : 0) + (f.retrait ? 1 : 0);
export function useFiltres() {
  const [f, setF] = useState(filtres);
  useEffect(() => { setF(filtres); abonnesFiltres.add(setF); return () => { abonnesFiltres.delete(setF); }; }, []);
  return f;
}

// ---------- Panier (tous les paniers de cet appareil : un par boutique) ----------
const PREFIXE_PANIER = 'kaislo-panier-';
const DERNIER_PANIER = 'kaislo-dernier-panier';
const EVENEMENT_PANIER = 'kaislo:panier';
/** Les boutiques de cet appareil où le panier contient des articles : { n: nombre d'articles, slug: boutique à ouvrir (la dernière modifiée) }. */
export function lirePaniers() {
  let n = 0;
  const avec = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(PREFIXE_PANIER) || k.endsWith('-gros')) continue;
      const lignes = JSON.parse(localStorage.getItem(k)) || [];
      const q = lignes.reduce((t, l) => t + (Number(l.quantite) || 0), 0);
      if (q > 0) { n += q; avec.push(k.slice(PREFIXE_PANIER.length)); }
    }
    const dernier = localStorage.getItem(DERNIER_PANIER);
    return { n, slug: avec.includes(dernier) ? dernier : avec[0] || null };
  } catch { return { n: 0, slug: null }; }
}
export const signalerPanier = (slug) => { try { localStorage.setItem(DERNIER_PANIER, slug); } catch { /* stockage bloqué */ } window.dispatchEvent(new Event(EVENEMENT_PANIER)); };
export function usePaniers() {
  const [p, setP] = useState({ n: 0, slug: null });
  useEffect(() => {
    const maj = () => setP(lirePaniers());
    maj();
    window.addEventListener(EVENEMENT_PANIER, maj);
    window.addEventListener('storage', maj);
    return () => { window.removeEventListener(EVENEMENT_PANIER, maj); window.removeEventListener('storage', maj); };
  }, []);
  return p;
}
const OUVRIR_PANIER = 'kaislo:ouvrir-panier';
export const demanderOuverturePanier = (slug) => window.dispatchEvent(new CustomEvent(OUVRIR_PANIER, { detail: slug }));
export function useOuverturePanier(surOuverture) {
  useEffect(() => { const f = (e) => surOuverture(e.detail); window.addEventListener(OUVRIR_PANIER, f); return () => window.removeEventListener(OUVRIR_PANIER, f); });
}
