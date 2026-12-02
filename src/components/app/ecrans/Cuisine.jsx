'use client';
// ------------------------------------------------------------
// ÉCRAN CUISINE (restaurant) : les plats envoyés par les serveurs, du plus ancien au plus récent.
// La cuisine touche « Prêt », le serveur touche « Servi ». Chaque billet est un élément synchronisé à part :
// la cuisine et les serveurs peuvent travailler en même temps sur plusieurs téléphones sans s'écraser.
// Fonctionne aussi sans internet sur un même appareil ; les billets de plus de 24 heures disparaissent.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { EnTete } from '../EnTete';
import { formatHeure } from '@/lib/utils/format';
import { tr } from '@/lib/i18n';

const RETARD_MINUTES = 15;

function Billet({ b, maintenant, surStatut }) {
  const minutes = Math.max(0, Math.floor((maintenant - new Date(b.le)) / 60000));
  const retard = b.statut === 'attente' && minutes >= RETARD_MINUTES;
  return (
    <div className={'carte pile billet-cuisine ' + (b.statut === 'pret' ? 'pret' : retard ? 'retard' : '')}>
      <div className="ligne espace">
        <b style={{ fontSize: 20 }}>{b.table}</b>
        <span className={'petit ' + (retard ? 'alerte-texte' : 'muet')}>{formatHeure(b.le)} · {minutes < 1 ? tr('maintenant') : minutes + ' min'}</span>
      </div>
      {b.vendeurNom && <p className="tres-petit muet">{tr('Serveur : {0}', [b.vendeurNom])}</p>}
      <ul className="billet-lignes">
        {b.lignes.map((l, i) => (
          <li key={i}><b>{l.quantite} × {l.nom}</b>{(l.details || []).map((d, j) => <span key={j} className="petit muet" style={{ display: 'block', paddingLeft: 14 }}>{d}</span>)}</li>
        ))}
      </ul>
      {b.statut === 'attente' && <button className="btn grand bloc" onClick={() => surStatut(b.id, 'pret')}>{tr('Prêt')}</button>}
      {b.statut === 'pret' && <button className="btn secondaire grand bloc" onClick={() => surStatut(b.id, 'servi')}>{tr('Servi')}</button>}
    </div>
  );
}

export default function Cuisine() {
  const s = useKaislo();
  const { d } = s;
  const [maintenant, setMaintenant] = useState(Date.now());
  const [filtre, setFiltre] = useState('tout'); // 'tout' | 'cuisine' | 'bar'
  const aDuBar = d.categories.some((c) => c.destination === 'bar');
  const son = s.prefs.sonCuisine !== false;
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const billets = (d.ticketsCuisine || []).filter((b) => b.statut !== 'servi' && maintenant - new Date(b.le) < 86400000 && (filtre === 'tout' || (b.destination || 'cuisine') === filtre));
  const aPreparer = billets.filter((b) => b.statut === 'attente').sort((x, y) => x.le.localeCompare(y.le));
  const prets = billets.filter((b) => b.statut === 'pret').sort((x, y) => (x.pretLe || x.le).localeCompare(y.pretLe || y.le));
  return (
    <>
      <EnTete surTitre={d.commerce.nom} titre={tr('Cuisine')} />
      <div className="contenu pile">
        {aDuBar && (
          <div className="vitrine-categories">
            {[['tout', tr('Tout')], ['cuisine', tr('La cuisine')], ['bar', tr('Le bar')]].map(([id, nom]) => <button key={id} className={'puce' + (filtre === id ? ' actif' : '')} onClick={() => setFiltre(id)}>{nom}</button>)}
          </div>
        )}
        <label className="case-accord"><input type="checkbox" checked={son} onChange={(e) => s.sauverPrefs({ sonCuisine: e.target.checked })} /><span>{tr('Son et vibration à l’arrivée d’un billet')}</span></label>
        <div className="legende-tables">
          <span><i className="pt occupee" />{tr('{0} à préparer', [aPreparer.length])}</span>
          <span><i className="pt" />{tr('{0} prêts à servir', [prets.length])}</span>
        </div>
        {!billets.length && <p className="astuce">{tr('Rien à préparer. Les plats envoyés en cuisine par les serveurs apparaissent ici.')}</p>}
        {aPreparer.length > 0 && <h3>{tr('À préparer')}</h3>}
        {aPreparer.map((b) => <Billet key={b.id} b={b} maintenant={maintenant} surStatut={s.changerStatutCuisine} />)}
        {prets.length > 0 && <h3>{tr('Prêts à servir')}</h3>}
        {prets.map((b) => <Billet key={b.id} b={b} maintenant={maintenant} surStatut={s.changerStatutCuisine} />)}
      </div>
    </>
  );
}
