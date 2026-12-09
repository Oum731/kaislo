'use client';
// ------------------------------------------------------------
// Habillage « application native » des espaces à une seule page (commercial, livreur) :
//  - EnTeteEspace : bandeau vert arrondi avec la marque, le rôle, le nom et des boutons ronds ;
//  - NavEspace : barre flottante en bas (même style que les autres espaces) dont chaque bouton fait défiler vers une section (ancre par id),
//    la section visible est mise en avant.
// ------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import Marque from '@/components/Marque';
import { Icone } from '@/components/ui';

export function EnTeteEspace({ role, nom, actions = [] }) {
  const initiales = String(nom || '?').split(/\s+/).map((m) => m[0]).slice(0, 2).join('').toUpperCase();
  return (
    <header className="entete-espace">
      <div className="entete-espace-ligne">
        <span className="entete-espace-marque"><Marque /></span>
        <div className="entete-espace-titres"><span>{role}</span><h1>{nom}</h1></div>
        <span className="entete-espace-avatar" aria-hidden="true">{initiales}</span>
      </div>
      {actions.length > 0 && (
        <div className="entete-espace-actions">
          {actions.map(({ libelle, icone, surClic, href, surLien, desactive }) => (href
            ? <a key={libelle} className="entete-espace-bouton" href={href} onClick={surLien}><Icone nom={icone} taille="sm" />{libelle}</a>
            : <button key={libelle} type="button" className="entete-espace-bouton" onClick={surClic} disabled={desactive}><Icone nom={icone} taille="sm" />{libelle}</button>))}
        </div>
      )}
    </header>
  );
}

/** liens : [[idSection, libellé, icône]]. Les sections portent id="…" dans la page. */
export function NavEspace({ liens }) {
  const [actif, setActif] = useState(liens[0]?.[0]);
  const verrou = useRef(0); // après un toucher, le défilement automatique ne change pas la section choisie pendant un instant
  useEffect(() => {
    const els = liens.map(([id]) => document.getElementById(id)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const vus = new Map();
    const obs = new IntersectionObserver((entrees) => {
      for (const e of entrees) vus.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
      if (Date.now() < verrou.current) return;
      const premier = els.find((el) => (vus.get(el.id) || 0) > 0);
      if (premier) setActif(premier.id);
    }, { rootMargin: '-15% 0px -55% 0px', threshold: [0, 0.1, 0.5] });
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [liens.map(([id]) => id).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const aller = (id) => { verrou.current = Date.now() + 900; setActif(id); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <nav className="nav-espace" aria-label="Sections">
      {liens.map(([id, libelle, icone]) => (
        <button key={id} type="button" className={'menu-lien' + (actif === id ? ' actif' : '')} onClick={() => aller(id)} aria-current={actif === id ? 'true' : undefined}>
          <Icone nom={icone} /><span>{libelle}</span>
        </button>
      ))}
    </nav>
  );
}
