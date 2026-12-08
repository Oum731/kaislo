'use client';
// ------------------------------------------------------------
// Visionneuse de stories plein écran : toucher à droite = suivante, à gauche = précédente, barre de progression, bouton « Voir la boutique ».
// groupes : [{ slug, nom, logo, stories: [{ id, legende }] }]
// ------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { appelApi } from '@/lib/api';
import { urlStory } from '@/lib/stories';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function VisionneuseStories({ groupes, depart = 0, surFermer, surBoutique }) {
  const [g, setG] = useState(depart);
  const [i, setI] = useState(0);
  const [progres, setProgres] = useState(0);
  const [muet, setMuet] = useState(false);
  const video = useRef(null);
  const groupe = groupes[g];
  const story = groupe?.stories[i];

  const suivante = () => {
    if (i + 1 < groupe.stories.length) { setI(i + 1); return; }
    if (g + 1 < groupes.length) { setG(g + 1); setI(0); return; }
    surFermer();
  };
  const precedente = () => {
    if (i > 0) { setI(i - 1); return; }
    if (g > 0) { setG(g - 1); setI(0); }
  };

  useEffect(() => {
    if (!story) return;
    setProgres(0);
    appelApi('POST', '/public/story-vue', { id: story.id }).catch(() => {});
    const v = video.current;
    if (v) { v.muted = muet; v.currentTime = 0; v.play().catch(() => { v.muted = true; setMuet(true); v.play().catch(() => {}); }); }
  }, [story?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape') surFermer(); if (e.key === 'ArrowRight') suivante(); if (e.key === 'ArrowLeft') precedente(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); });
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, []);

  if (!story) return null;
  return (
    <div className="stories-voile" role="dialog" aria-label={tr('Stories de {0}', [groupe.nom])}>
      <div className="stories-cadre">
        <div className="stories-barres" aria-hidden="true">
          {groupe.stories.map((s, k) => <i key={s.id}><b style={{ width: (k < i ? 100 : k === i ? progres : 0) + '%' }} /></i>)}
        </div>
        <div className="stories-entete">
          <span className="stories-id">{groupe.logo ? <img src={groupe.logo} alt="" width="32" height="32" /> : <span className="stories-initiale">{(groupe.nom || '?').charAt(0).toUpperCase()}</span>}<b>{groupe.nom}</b></span>
          <span className="stories-actions">
            <button type="button" onClick={() => { const m = !muet; setMuet(m); if (video.current) video.current.muted = m; }} aria-label={muet ? tr('Activer le son') : tr('Couper le son')}>{muet ? '🔇' : '🔊'}</button>
            <button type="button" onClick={surFermer} aria-label={tr('Fermer')}><Icone nom="fermer" /></button>
          </span>
        </div>
        <video ref={video} key={story.id} src={urlStory(story.id)} playsInline autoPlay preload="auto"
          onTimeUpdate={(e) => setProgres(e.currentTarget.duration ? (e.currentTarget.currentTime / e.currentTarget.duration) * 100 : 0)}
          onEnded={suivante} onError={suivante} />
        <button type="button" className="stories-zone gauche" onClick={precedente} aria-label={tr('Précédente')} />
        <button type="button" className="stories-zone droite" onClick={suivante} aria-label={tr('Suivante')} />
        <div className="stories-bas">
          {story.legende && <p>{story.legende}</p>}
          <button type="button" className="stories-voir" onClick={() => { surFermer(); surBoutique(groupe.slug); }}>{tr('Voir la boutique')} →</button>
        </div>
      </div>
    </div>
  );
}
