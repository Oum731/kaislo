'use client';
// ------------------------------------------------------------
// SUIVI D'UNE COMMANDE PAR LE CLIENT (lot L1) : statut mis à jour toutes les 20 secondes, notification quand il change, contact avec la boutique.
// La clé de suivi vient de l'appareil du client ; aucune adresse de page ne la contient.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { chemin } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { etapesCommande } from '@/lib/commandes-client';
import { activerPushSuivi, etatPush, iosNonInstalle } from '@/lib/push-client';
import { tr, langueActive } from '@/lib/i18n';
import { ChoixEtoiles } from '@/components/site/NoteMoyenne';
import { ZoneMessage } from '@/components/ui';
import CarteSuivi from '@/components/site/CarteSuivi';

// Noter la boutique (et le livreur) une fois la commande livrée ou retirée : une note par commande, modifiable 48 heures
function Etoiles({ n }) {
  return <p style={{ fontSize: 22, color: 'var(--safran)' }} aria-label={n + ' / 5'}>{'★'.repeat(n)}<span className="muet">{'★'.repeat(5 - n)}</span></p>;
}

function BlocNote({ c, cle, surMaj }) {
  const ev = c.evaluation;
  const [note, setNote] = useState(ev?.boutique.note || 0);
  const [texte, setTexte] = useState(ev?.boutique.texte || '');
  const [noteLivreur, setNoteLivreur] = useState(ev?.livreur?.note || 0);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  const verrouille = ev && !ev.modifiable;
  const envoyer = async () => {
    setOccupe(true);
    setMessage('');
    try {
      const r = await appelApi('POST', '/public/commande-suivi/evaluer', { cle, boutique: { note, texte }, ...(c.aLivreur && noteLivreur ? { livreur: { note: noteLivreur } } : {}) });
      surMaj(r.evaluation);
      setMessage(tr('Merci pour votre note !'));
    } catch (e) { setMessage(e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message); }
    setOccupe(false);
  };
  return (
    <div className="carte pile">
      <b>{ev ? tr('Votre note') : tr('Comment s’est passée votre commande ?')}</b>
      <p className="petit muet">{tr('La boutique : {0}', [c.boutique])}</p>
      {verrouille ? <Etoiles n={note} /> : <ChoixEtoiles valeur={note} surChanger={setNote} libelle={tr('Note de la boutique')} />}
      {c.aLivreur && (
        <>
          <p className="petit muet">{tr('Le livreur : {0}', [c.livreur || ''])}</p>
          {verrouille ? <Etoiles n={noteLivreur} /> : <ChoixEtoiles valeur={noteLivreur} surChanger={setNoteLivreur} libelle={tr('Note du livreur')} />}
        </>
      )}
      {!verrouille && <ZoneMessage valeur={texte} surChanger={setTexte} placeholder={tr('Un commentaire pour la boutique (facultatif)')} maxLength={500} lignes={2} />}
      {!verrouille && <button className="btn" disabled={occupe || !note} onClick={envoyer}>{ev ? tr('Modifier ma note') : tr('Envoyer ma note')}</button>}
      {verrouille && <p className="tres-petit muet">{tr('Cette note ne peut plus être modifiée.')}</p>}
      {message && <p className="petit">{message}</p>}
      {!verrouille && <p className="tres-petit muet">{tr('Votre commentaire n’est lu que par la boutique. La moyenne des notes est visible de tous.')}</p>}
    </div>
  );
}

export default function SuiviCommande({ cle, surFermer }) {
  const [c, setC] = useState(null);
  const [clePublique, setClePublique] = useState(null);
  const [erreur, setErreur] = useState('');
  const [push, setPush] = useState({ supporte: false, abonne: false, permission: 'default' });
  const [messagePush, setMessagePush] = useState('');

  useEffect(() => {
    let actif = true;
    const charger = () => appelApi('GET', '/public/commande-suivi?cle=' + encodeURIComponent(cle))
      .then((r) => { if (actif) { setC(r.commande); setClePublique(r.clePublique || null); setErreur(''); } })
      .catch((e) => { if (actif) setErreur(e.statut === 404 ? tr('Cette commande est introuvable.') : e.horsLigne ? tr('Pas de connexion internet : le statut se mettra à jour dès que le réseau revient.') : e.message); });
    charger();
    const t = setInterval(() => { if (document.visibilityState === 'visible') charger(); }, 8000);
    window.addEventListener('kaislo:rafraichir', charger);
    etatPush().then((e) => { if (actif) setPush(e); });
    return () => { actif = false; clearInterval(t); window.removeEventListener('kaislo:rafraichir', charger); };
  }, [cle]);

  const payerMaintenant = async () => {
    setMessagePush('');
    try { window.location.href = (await appelApi('POST', '/public/commande-suivi/payer', { cle })).url; } catch (e) { setMessagePush(e.horsLigne ? tr('Pas de connexion internet : le statut se mettra à jour dès que le réseau revient.') : e.message); }
  };
  const prevenir = async () => {
    setMessagePush('');
    try {
      await activerPushSuivi(clePublique, cle, langueActive(), async () => { await navigator.serviceWorker.register(chemin('/sw.js')); });
      setPush((p) => ({ ...p, abonne: true, permission: 'granted' }));
      setMessagePush(tr('C’est noté : vous serez prévenu à chaque étape.'));
    } catch (e) {
      setMessagePush(e.code === 'refuse' ? tr('Notifications refusées : autorisez-les dans les réglages du navigateur pour être prévenu.') : tr('Les notifications ne sont pas disponibles sur cet appareil.'));
    }
  };

  const fini = c && (c.statut === 'livree' || c.statut === 'annulee');
  const peutPrevenir = c && !fini && clePublique && push.supporte && push.permission !== 'denied';
  return (
    <div className="decouverte-boutique" role="dialog" aria-modal="true" aria-label={tr('Suivi de commande')}>
      <div className="decouverte-boutique-barre"><button type="button" className="btn secondaire petit" onClick={surFermer}>← {tr('Retour aux boutiques')}</button></div>
      <div className="vitrine-centre">
        {erreur && <p className="alerte">{erreur}</p>}
        {!c && !erreur && <p className="muet">{tr('Chargement…')}</p>}
        {c && (
          <>
            <h1>{tr('Commande n° {0}', [c.numero])}</h1>
            <p className="muet">{c.boutique} · {c.mode === 'retrait' ? tr('Retrait en boutique') : tr('Livraison')}</p>
            {c.statut === 'annulee' && <p className="alerte">{tr('La boutique a annulé cette commande. Écrivez-lui pour en savoir plus.')}</p>}
            <ol className="suivi-etapes">
              {etapesCommande(c.statut, c.mode).map((e) => <li key={e.id} className={'suivi-' + e.etat}><span aria-hidden="true">{e.etat === 'ok' ? '✓' : e.etat === 'en-cours' ? '●' : '○'}</span> {e.libelle}</li>)}
            </ol>
            {c.paiement?.mode === 'en_ligne' && (
              <div className="carte pile">
                <b>{c.paiement.statut === 'paye' ? tr('Payée en ligne') : c.paiement.statut === 'rembourse' ? tr('Remboursée') : c.paiement.statut === 'a_rembourser' ? tr('Remboursement en cours') : tr('Paiement en attente')}</b>
                {['a_payer', 'echoue'].includes(c.paiement.statut) && c.statut !== 'annulee' && (
                  <>
                    <p className="petit muet">{c.paiement.statut === 'echoue' ? tr('Le paiement n’a pas abouti. Vous pouvez réessayer.') : tr('La boutique recevra votre commande dès que le paiement est confirmé.')}</p>
                    <button type="button" className="btn grand" onClick={payerMaintenant}>{tr('Payer maintenant')}</button>
                  </>
                )}
              </div>
            )}
            {c.livreur && !fini && <p className="petit">{tr('Livreur : {0}', [c.livreur])}</p>}
            {c.statut === 'en_route' && (
              c.position ? (
                <div className="carte pile">
                  <b>{c.position.etaMin ? tr('Arrivée dans environ {0} min', [c.position.etaMin]) : tr('Position du livreur')}</b>
                  <CarteSuivi position={c.position} />
                  {c.position.distanceKm != null && <p className="petit muet">{tr('À environ {0} km de chez vous', [c.position.distanceKm])}</p>}
                  <p className="tres-petit muet">{c.position.ageSec < 90 ? tr('Position mise à jour à l’instant') : tr('Position mise à jour il y a {0} min', [Math.round(c.position.ageSec / 60)])}</p>
                </div>
              ) : c.livreur ? <p className="tres-petit muet">{tr('La position du livreur n’est pas disponible pour le moment.')}</p> : null
            )}
            {c.code && (
              <div className="carte pile">
                <b>{tr('Votre code de livraison')}</b>
                <p style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: 6 }}>{c.code}</p>
                <p className="petit muet">{tr('Donnez ce code au livreur quand il vous remet la commande. Ne le donnez à personne d’autre.')}</p>
              </div>
            )}
            {peutPrevenir && !push.abonne && (
              <button type="button" className="btn grand" onClick={prevenir}>{tr('Me prévenir quand le statut change')}</button>
            )}
            {peutPrevenir && iosNonInstalle() && <p className="tres-petit muet">{tr('Sur iPhone, ajoutez d’abord Kaislo à l’écran d’accueil pour recevoir les notifications.')}</p>}
            {messagePush && <p className="petit">{messagePush}</p>}
            <div className="carte pile">
              {c.lignes.map((l, i) => <div key={i} className="ligne" style={{ justifyContent: 'space-between' }}><span>{l.quantite} × {l.nom}</span></div>)}
              {c.frais > 0 && <div className="ligne" style={{ justifyContent: 'space-between' }}><span className="muet">{tr('Livraison')}</span><span>{formatPrix(c.frais, c.devise)}</span></div>}
              <div className="ligne" style={{ justifyContent: 'space-between' }}><b>{tr('Total :').replace(/\s*:$/, '')}</b><b>{formatPrix(c.total, c.devise)}</b></div>
              <p className="petit muet">{tr('Vous payez {0} directement, à la {1} ou comme convenu avec le vendeur.', [c.boutique, c.mode === 'retrait' ? tr('remise') : tr('livraison')])}</p>
            </div>
            {c.statut === 'livree' && <BlocNote c={c} cle={cle} surMaj={(evaluation) => setC((x) => ({ ...x, evaluation }))} />}
            {c.whatsapp && <a className="btn secondaire bloc" target="_blank" rel="noreferrer" href={'https://wa.me/' + c.whatsapp + '?text=' + encodeURIComponent(tr('Bonjour, à propos de ma commande n° {0}', [c.numero]))}>{tr('Écrire à la boutique sur WhatsApp')}</a>}
            {!fini && <p className="tres-petit muet">{tr('Cette page se met à jour toute seule.')}</p>}
          </>
        )}
      </div>
    </div>
  );
}
