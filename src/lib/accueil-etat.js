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
