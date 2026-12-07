// Mises à jour « en direct » : un seul signal (kaislo:rafraichir) que les écrans écoutent pour se recharger tout de suite.
// Émis quand une notification arrive pendant que l'application est ouverte, quand on revient dans l'application (Android),
// et quand le réseau revient. Chaque écran garde en plus son actualisation régulière (de 8 à 10 secondes tant qu'il est visible).
import { useEffect, useRef } from 'react';

const SIGNAL = 'kaislo:rafraichir';

export function demanderRafraichissement() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SIGNAL));
}

/** Appelle `charger` tout de suite à chaque signal, et toutes les `ms` millisecondes tant que l'écran est visible. */
export function useEnDirect(charger, ms = 10000) {
  const derniere = useRef(charger);
  derniere.current = charger; // toujours la version à jour de l'écran (état et valeurs récentes)
  useEffect(() => {
    const charger = () => derniere.current();
    const fois = () => { if (document.visibilityState === 'visible') charger(); };
    const t = ms ? setInterval(fois, ms) : null;
    window.addEventListener(SIGNAL, charger);
    window.addEventListener('online', charger);
    document.addEventListener('visibilitychange', fois);
    return () => { if (t) clearInterval(t); window.removeEventListener(SIGNAL, charger); window.removeEventListener('online', charger); document.removeEventListener('visibilitychange', fois); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
