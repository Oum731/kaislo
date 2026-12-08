'use client';
// Feuille des filtres de l'accueil : tri (plus proches, mieux notées), promotions seulement, note de 4 et plus. Les choix s'appliquent tout de suite.
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useFiltres, fixerFiltres, reinitialiserFiltres, nombreFiltres } from '@/lib/accueil-etat';

export default function FiltresAccueil({ surFermer }) {
  const f = useFiltres();
  return (
    <div className="acc-voile" role="dialog" aria-modal="true" aria-label={tr('Filtres')} onClick={surFermer}>
      <div className="acc-feuille" onClick={(e) => e.stopPropagation()}>
        <div className="ligne espace"><h2 style={{ margin: 0, fontSize: 20 }}>{tr('Filtres')}</h2><button type="button" className="icone-btn" onClick={surFermer} aria-label={tr('Fermer')}><Icone nom="fermer" /></button></div>
        <div className="acc-puces" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className={'acc-puce' + (f.tri === 'proche' ? ' actif' : '')} aria-pressed={f.tri === 'proche'} onClick={() => fixerFiltres({ tri: 'proche' })}><Icone nom="pin" taille="sm" /> {tr('Plus proches')}</button>
          <button type="button" className={'acc-puce' + (f.tri === 'note' ? ' actif' : '')} aria-pressed={f.tri === 'note'} onClick={() => fixerFiltres({ tri: 'note' })}><Icone nom="etoile" taille="sm" /> {tr('Mieux notées')}</button>
        </div>
        <div className="acc-puces" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className={'acc-puce' + (f.promo ? ' actif' : '')} aria-pressed={f.promo} onClick={() => fixerFiltres({ promo: !f.promo })}><Icone nom="remise" taille="sm" /> {tr('Promos')}</button>
          <button type="button" className={'acc-puce' + (f.note ? ' actif' : '')} aria-pressed={f.note} onClick={() => fixerFiltres({ note: !f.note })}>★ 4+</button>
        </div>
        <div className="grille-2">
          <button type="button" className="btn secondaire" onClick={reinitialiserFiltres} disabled={!nombreFiltres(f)}>{tr('Réinitialiser')}</button>
          <button type="button" className="btn" onClick={surFermer}>{tr('Voir les résultats')}</button>
        </div>
      </div>
    </div>
  );
}
