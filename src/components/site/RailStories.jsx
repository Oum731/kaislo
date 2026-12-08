'use client';
// Rangée de stories sous la barre de recherche : un cercle par boutique qui a publié une vidéo dans les dernières 24 heures
// (les plus proches d'abord, l'ordre est celui de l'accueil). Un clic ouvre la visionneuse plein écran.
import { useState } from 'react';
import VisionneuseStories from './VisionneuseStories';
import { tr } from '@/lib/i18n';

export default function RailStories({ boutiques, logo, ouvrirBoutique }) {
  const [ouvert, setOuvert] = useState(null);
  const groupes = boutiques.filter((b) => b.stories?.length).map((b) => ({ slug: b.slug, nom: b.nom, logo: logo(b), stories: b.stories }));
  if (!groupes.length) return null;
  return (
    <>
      <section className="acc-section acc-stories" aria-label={tr('Stories')}>
        <div className="acc-defile">
          {groupes.map((g, k) => (
            <button key={g.slug} type="button" className="acc-story" onClick={() => setOuvert(k)} aria-label={tr('Stories de {0}', [g.nom])}>
              <span className="acc-story-anneau">{g.logo ? <img src={g.logo} alt="" width="56" height="56" loading="lazy" /> : <span className="acc-story-initiale">{(g.nom || '?').charAt(0).toUpperCase()}</span>}</span>
              <span className="tres-petit tronque">{g.nom}</span>
            </button>
          ))}
        </div>
      </section>
      {ouvert !== null && <VisionneuseStories groupes={groupes} depart={ouvert} surFermer={() => setOuvert(null)} surBoutique={ouvrirBoutique} />}
    </>
  );
}
