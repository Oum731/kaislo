'use client';
// Bannières de l'accueil : un carrousel (défilement au doigt, défilement automatique, points). Chaque bannière ouvre la boutique ; pas de prix, comme sur une affiche.
import { useEffect, useRef, useState } from 'react';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function CarrouselAccueil({ diapos, surOuvrir }) {
  const piste = useRef(null);
  const [actif, setActif] = useState(0);
  const pause = useRef(false);
  useEffect(() => {
    if (diapos.length < 2) return undefined;
    const t = setInterval(() => {
      const el = piste.current;
      if (!el || pause.current || document.visibilityState !== 'visible') return;
      const suivant = (Math.round(el.scrollLeft / el.clientWidth) + 1) % diapos.length;
      el.scrollTo({ left: suivant * el.clientWidth, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(t);
  }, [diapos.length]);
  const surDefilement = () => { const el = piste.current; if (el) setActif(Math.round(el.scrollLeft / el.clientWidth)); };
  if (!diapos.length) return null;
  return (
    <div className="acc-carrousel">
      <div className="acc-piste" ref={piste} onScroll={surDefilement} onTouchStart={() => { pause.current = true; }} onTouchEnd={() => { setTimeout(() => { pause.current = false; }, 4000); }}>
        {diapos.map((d) => (
          <button key={d.cle} type="button" className="acc-banniere acc-banniere-bouton" onClick={() => surOuvrir(d.slug)} aria-label={d.titre}>
            <div className="acc-banniere-texte">
              {d.etiquette && <span className="acc-banniere-badge">{d.etiquette}</span>}
              <b>{d.titre}</b>
              {d.sous && <span className="acc-banniere-prix">{d.sous}</span>}
              <span className="acc-banniere-go">{tr('Commander')} <Icone nom="droite" taille="sm" /></span>
            </div>
            <div className="acc-banniere-photo">{d.photo ? <img src={d.photo} alt="" loading="lazy" /> : <span aria-hidden="true">{d.emoji}</span>}</div>
          </button>
        ))}
      </div>
      {diapos.length > 1 && (
        <div className="acc-points" aria-hidden="true">{diapos.map((d, i) => <i key={d.cle} className={i === actif ? 'actif' : ''} />)}</div>
      )}
    </div>
  );
}
