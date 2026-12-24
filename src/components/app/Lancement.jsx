'use client';
// ------------------------------------------------------------
// Petite animation au lancement de l'application : le K du logo apparaît, les lettres de « Kaislo » suivent, puis l'écran s'efface.
// Une seule fois par session (pas à chaque retour dans l'application), jamais pour les personnes qui ont demandé moins d'animations,
// ni dans les navigateurs automatisés (tests, captures). Elle ne bloque jamais les clics (pointer-events: none) et dure moins de 2,5 secondes.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import Marque from '@/components/Marque';
import { tr } from '@/lib/i18n';

const CLE = 'kaislo-lancement';
const DUREE = 1900; // début de la sortie (ms)
const SORTIE = 450;

function doitJouer() {
  try {
    if (navigator.webdriver) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (sessionStorage.getItem(CLE)) return false;
    sessionStorage.setItem(CLE, '1');
    return true;
  } catch { return false; }
}

export default function Lancement() {
  const [etat, setEtat] = useState('attente'); // attente → jeu → sortie → fini
  useEffect(() => {
    if (!doitJouer()) { setEtat('fini'); return undefined; }
    setEtat('jeu');
    const a = setTimeout(() => setEtat('sortie'), DUREE);
    const b = setTimeout(() => setEtat('fini'), DUREE + SORTIE);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  if (etat === 'fini' || etat === 'attente') return null;
  return (
    <div className={'lancement' + (etat === 'sortie' ? ' sortie' : '')} aria-hidden="true">
      <div className="lancement-centre">
        <span className="lancement-onde" /><span className="lancement-onde deux" />
        <Marque className="lancement-tuile" taille={104} />
      </div>
      <p className="lancement-nom">{'Kaislo'.split('').map((l, i) => <span key={i} style={{ animationDelay: 520 + i * 70 + 'ms' }}>{l}</span>)}</p>
      <p className="lancement-slogan">{tr('Vos ventes, votre stock, vos clients.')}</p>
    </div>
  );
}
