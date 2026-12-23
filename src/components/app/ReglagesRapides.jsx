'use client';
// ------------------------------------------------------------
// RÉGLAGES RAPIDES de la boutique en ligne, sur l'accueil du gérant : délai de préparation, livraison / retrait (activer ou couper),
// et un rappel des horaires (leur modification ouvre la fiche complète). Le serveur remplace toute la fiche à chaque envoi :
// on renvoie donc l'ensemble des champs (donneesBoutique), seulement avec le changement demandé.
// Visible pour le gérant d'un commerce en ligne dont la boutique est active.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { appelApi } from '@/lib/api';
import { livraisonActive, paiementEnLigneActif } from '@/lib/livraison';
import { donneesBoutique } from './feuilles/FeuillesBoutique';
import { estServeur } from '@/lib/donnees/synchro';
import { localeIntl, tr } from '@/lib/i18n';
import { lignesHoraires } from '@/lib/horaires';

const DELAIS = [10, 20, 30, 45, 60];

export default function ReglagesRapides() {
  const s = useKaislo();
  const actif = s.estGerant() && estServeur(s.d) && !s.estDemoActuel();
  const [b, setB] = useState(null);
  const [flags, setFlags] = useState({ l1: false, pay: false });
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');

  const charger = () => appelApi('GET', '/boutique', null, s.jetonServeur()).then((r) => setB({ ...r.boutique, accord: !!r.boutique.conditionsAcceptees || !!r.boutique.accord })).catch(() => {});
  useEffect(() => {
    if (!actif) return undefined;
    charger();
    Promise.all([livraisonActive(), paiementEnLigneActif()]).then(([l1, pay]) => setFlags({ l1: !!l1, pay: !!pay }));
    window.addEventListener('kaislo-boutique-maj', charger); // la feuille des horaires vient d'enregistrer
    return () => window.removeEventListener('kaislo-boutique-maj', charger);
  }, [actif]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!actif || !b || !b.actif) return null;

  const envoyer = async (plus, enLocal) => {
    setOccupe(true);
    setMessage('');
    try {
      const nouveau = { ...b, ...enLocal };
      const r = await appelApi('POST', '/boutique', donneesBoutique(nouveau, s.d.commerce, flags, plus), s.jetonServeur());
      setB({ ...r.boutique, accord: b.accord });
      setMessage(tr('Enregistré.'));
    } catch (e) { setMessage(e.message || tr('Impossible d’enregistrer pour le moment.')); }
    setOccupe(false);
  };
  const delai = b.delai || null;
  const cmd = b.commande;
  const bascule = (cle) => {
    if (!cmd) return;
    const autre = cle === 'livre' ? 'retrait' : 'livre';
    if (cmd[cle] && !cmd[autre]) return setMessage(tr('Gardez au moins un mode (livraison ou retrait). Pour tout couper, désactivez la boutique dans Compte → Boutique en ligne.'));
    const commande = { ...cmd, [cle]: !cmd[cle] };
    envoyer({ [cle]: commande[cle] }, { commande });
  };
  const nomJour = (j) => new Date(2026, 11, 20 + j).toLocaleDateString(localeIntl(), { weekday: 'short' });
  const lignes = lignesHoraires(b.horaires, nomJour, tr('Tous les jours'));
  const horaires = lignes.length > 0;
  const enPause = !!b.pauseJusqua && new Date(b.pauseJusqua) > new Date();
  // Réouverture : demain 4 h du matin, heure de l'appareil du gérant (un service qui finit après minuit reste couvert)
  const demain4h = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(4, 0, 0, 0); return d; };
  const fermerAujourdhui = () => envoyer({ pauseJusqua: demain4h().toISOString() }, { pauseJusqua: demain4h().toISOString() });
  const rouvrir = () => envoyer({ pauseJusqua: null }, { pauseJusqua: null });

  return (
    <section className="carte pile reglages-rapides" aria-label={tr('Réglages rapides de la boutique en ligne')} style={{ maxWidth: 720 }}>
      <b>{tr('Boutique en ligne : réglages rapides')}</b>
      {enPause ? (
        <div className="alerte ligne espace" role="status">
          <span>{tr('Boutique fermée : plus de commande jusqu’à {0}.', [new Date(b.pauseJusqua).toLocaleString(localeIntl(), { weekday: 'long', hour: '2-digit', minute: '2-digit' })])}</span>
          <button type="button" className="btn petit" disabled={occupe} onClick={rouvrir}>{tr('Rouvrir maintenant')}</button>
        </div>
      ) : (
        <button type="button" className="btn secondaire bloc" disabled={occupe} onClick={() => { if (confirm(tr('Fermer la boutique pour aujourd’hui ? Les clients ne pourront plus commander jusqu’à demain matin (vous pouvez rouvrir à tout moment).'))) fermerAujourdhui(); }}>{tr('Fermer pour aujourd’hui')}</button>
      )}
      <div className="pile" style={{ gap: 6 }}>
        <span className="petit muet" id="rr-delai">{tr('Délai de préparation')}</span>
        <div className="acc-puces-rapides" role="group" aria-labelledby="rr-delai" style={{ margin: 0 }}>
          {DELAIS.map((m) => <button key={m} type="button" className={'acc-puce' + (delai === m ? ' actif' : '')} aria-pressed={delai === m} disabled={occupe} onClick={() => envoyer({ delai: m }, { delai: m })}>{m} min</button>)}
          <button type="button" className={'acc-puce' + (!delai ? ' actif' : '')} aria-pressed={!delai} disabled={occupe} onClick={() => envoyer({ delai: null }, { delai: null })}>{tr('Aucun')}</button>
        </div>
      </div>
      {cmd && flags.l1 && (
        <div className="pile" style={{ gap: 6 }}>
          <span className="petit muet" id="rr-modes">{tr('Prendre les commandes en')}</span>
          <div className="acc-puces-rapides" role="group" aria-labelledby="rr-modes" style={{ margin: 0 }}>
            <button type="button" className={'acc-puce' + (cmd.livre ? ' actif' : '')} aria-pressed={!!cmd.livre} disabled={occupe} onClick={() => bascule('livre')}>{tr('Livraison')}</button>
            <button type="button" className={'acc-puce' + (cmd.retrait ? ' actif' : '')} aria-pressed={!!cmd.retrait} disabled={occupe} onClick={() => bascule('retrait')}>{tr('Retrait')}</button>
          </div>
        </div>
      )}
      <div className="ligne espace" style={{ alignItems: 'flex-start' }}>
        <span className="petit">
          {horaires
            ? <><span className="muet">{tr('Horaires')} :</span>{lignes.map((l) => <span key={l} className="bloc-texte">{l}</span>)}</>
            : <span className="muet">{tr('Horaires non renseignés : votre boutique n’apparaît pas dans « Ouvert maintenant ».')}</span>}
        </span>
        <button type="button" className="lien" onClick={() => s.ouvrir('horaires')}>{horaires ? tr('Modifier') : tr('Renseigner')}</button>
      </div>
      {message && <p className="tres-petit muet" role="status">{message}</p>}
    </section>
  );
}
