'use client';
// ------------------------------------------------------------
// ÉCRAN « À LA UNE » (gérant) : une journée où le commerce passe en tête de sa ville sur l'accueil de kaislo.com (badge « À la une »).
// Récompense gratuite : 3 filleuls (parrainage) = 1 journée, 5 commandes livrées = 1 journée, ou cadeau de l'équipe. Voir api/lib/a-la-une.php.
// ------------------------------------------------------------
import { useCallback, useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { EnTete } from '../EnTete';
import { Icone } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { tr } from '@/lib/i18n';

const dateHeure = (iso) => { try { return new Date(iso).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };

export default function ALaUne() {
  const s = useKaislo();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const charger = useCallback(() => appelApi('GET', '/a-la-une', null, s.jetonServeur()).then((r) => { setD(r); setErreur(''); }).catch((e) => setErreur(e.message || tr('Chargement impossible'))), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { charger(); }, [charger]);
  const activer = async () => {
    setEnvoi(true);
    try { await appelApi('POST', '/a-la-une/activer', {}, s.jetonServeur()); await charger(); } catch (e) { setErreur(e.message || tr('Impossible pour le moment')); }
    setEnvoi(false);
  };
  return (
    <div className="pile">
      <EnTete surTitre={s.d.commerce.nom} titre={tr('À la une')} />
      <div className="contenu pile" style={{ maxWidth: 640 }}>
        <div className="carte pile">
          <b><Icone nom="etoile" taille="sm" /> {tr('Passez en tête de votre ville')}</b>
          <p className="petit">{tr('Pendant 24 heures, votre commerce apparaît en premier sur l’accueil de Kaislo, avec le badge « À la une ». C’est une récompense gratuite.')}</p>
        </div>
        {erreur && <p className="alerte petit">{erreur}</p>}
        {!d && !erreur && <p className="muet petit">{tr('Chargement…')}</p>}
        {d && (
          <>
            <div className="carte pile">
              {d.enCours ? (
                <p><b>{tr('Vous êtes à la une jusqu’à')} {dateHeure(d.enCours.fin)}</b></p>
              ) : (
                <>
                  <p><b>{d.credits}</b> {d.credits > 1 ? tr('journées disponibles') : tr('journée disponible')}</p>
                  {d.credits > 0 && !d.boutiqueActive && <p className="alerte petit">{tr('Ouvrez d’abord votre boutique en ligne : c’est elle que les clients voient.')}</p>}
                  {d.credits > 0 && d.villeComplete && <p className="petit muet">{tr('Trois commerces sont déjà à la une dans votre ville. Réessayez plus tard : votre journée est gardée.')}</p>}
                  <button type="button" className="btn" disabled={envoi || d.credits < 1 || !d.boutiqueActive || d.villeComplete} onClick={activer}>{tr('Passer à la une maintenant')}</button>
                </>
              )}
            </div>
            <div className="carte pile">
              <b>{tr('Comment gagner une journée')}</b>
              <p className="petit">{tr('Parrainage')} : {d.parrainage.versProchain} / {d.parrainage.parCredit} {tr('filleuls ayant payé leur abonnement')}</p>
              <p className="petit">{d.commandes.obtenu ? tr('Commandes : journée déjà gagnée ✓') : `${tr('Commandes livrées')} : ${Math.min(d.commandes.livrees, d.commandes.objectif)} / ${d.commandes.objectif}`}</p>
              <button type="button" className="btn secondaire" onClick={() => s.ouvrir('reglages')}>{tr('Voir mon code de parrainage')}</button>
            </div>
            {d.historique.length > 0 && (
              <div className="carte pile">
                <b>{tr('Historique')}</b>
                {d.historique.map((h) => <p key={h.debut} className="petit">{dateHeure(h.debut)} → {dateHeure(h.fin)}</p>)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
