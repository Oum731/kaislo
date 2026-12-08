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
import { ZoneMessage, Icone } from '@/components/ui';
import CarteSuivi from '@/components/site/CarteSuivi';
import ChatBoutique from '@/components/site/ChatBoutique';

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

// Notes des articles : ouvertes 24 heures après la livraison (le temps de les essayer), jusqu'à 30 jours ; une simple rangée d'étoiles par article, rien d'obligatoire
function BlocArticles({ c, cle }) {
  const n = c.notationArticles;
  const articles = [...new Map((c.lignes || []).filter((l) => l.produitId).map((l) => [l.produitId, l])).values()];
  const [notes, setNotes] = useState(() => Object.fromEntries(Object.entries(n?.notes || {}).map(([k, v]) => [k, v.note])));
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  if (!n || !articles.length) return null;
  if (n.ferme && !Object.keys(n.notes || {}).length) return null;
  if (!n.ouvert && !n.ferme) {
    const heures = Math.max(1, Math.ceil((new Date(n.ouvreLe).getTime() - Date.now()) / 3600000));
    return <div className="carte pile"><b>{tr('Vos articles')}</b><p className="petit muet">{tr('Vous pourrez les noter dans {0} h : le temps de les essayer.', [heures])}</p></div>;
  }
  const envoyer = async () => {
    setOccupe(true); setMessage('');
    try {
      await appelApi('POST', '/public/commande-suivi/evaluer-articles', { cle, articles: Object.entries(notes).filter(([, v]) => v).map(([produitId, note]) => ({ produitId, note })) });
      setMessage(tr('Merci pour vos notes !'));
    } catch (e) { setMessage(e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message); }
    setOccupe(false);
  };
  return (
    <div className="carte pile">
      <b>{tr('Que pensez-vous de vos articles ?')}</b>
      {articles.map((l) => (
        <div key={l.produitId} className="pile" style={{ gap: 4 }}>
          <span className="petit">{l.nom}</span>
          {n.ferme ? <Etoiles n={notes[l.produitId] || 0} /> : <ChoixEtoiles valeur={notes[l.produitId] || 0} surChanger={(v) => setNotes({ ...notes, [l.produitId]: v })} libelle={tr('Note de {0}', [l.nom])} />}
        </div>
      ))}
      {!n.ferme && <button className="btn" disabled={occupe || !Object.values(notes).some(Boolean)} onClick={envoyer}>{Object.keys(n.notes || {}).length ? tr('Modifier mes notes') : tr('Envoyer mes notes')}</button>}
      {message && <p className="petit">{message}</p>}
      <p className="tres-petit muet">{tr('La moyenne des notes de chaque article est visible de tous sur la boutique.')}</p>
    </div>
  );
}

export default function SuiviCommande({ cle, surFermer }) {
  const [c, setC] = useState(null);
  const [clePublique, setClePublique] = useState(null);
  const [erreur, setErreur] = useState('');
  const [push, setPush] = useState({ supporte: false, abonne: false, permission: 'default' });
  const [messagePush, setMessagePush] = useState('');
  const [discussion, setDiscussion] = useState(false);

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
  const retrait = c?.mode === 'retrait';
  const etapes = c ? etapesCommande(c.statut, c.mode) : [];
  const fait = etapes.filter((e) => e.etat === 'ok').length + (etapes.some((e) => e.etat === 'en-cours') ? 0.5 : 0);
  const pourcent = etapes.length ? Math.round((fait / etapes.length) * 100) : 0;
  // Ce que dit le gros titre selon le statut
  const HERO = {
    nouvelle: { titre: tr('Commande envoyée'), sous: tr('En attente de la boutique'), icone: 'horloge' },
    confirmee: { titre: tr('Acceptée'), sous: tr('La boutique prépare votre commande'), icone: 'ok' },
    prete: { titre: retrait ? tr('Prête à retirer') : tr('Prête'), sous: retrait ? tr('Vous pouvez passer la récupérer') : tr('Le livreur arrive la chercher'), icone: 'caisse' },
    en_route: { titre: tr('En route'), sous: c?.position?.etaMin ? tr('Arrivée dans environ {0} min', [c.position.etaMin]) : tr('Votre commande arrive'), icone: 'livraison' },
    livree: { titre: retrait ? tr('Retirée') : tr('Livrée'), sous: tr('Bon appétit, merci pour votre commande'), icone: 'ok' },
    annulee: { titre: tr('Annulée'), sous: tr('La boutique a annulé cette commande'), icone: 'fermer' },
  };
  const h = c ? HERO[c.statut] || HERO.nouvelle : null;
  return (
    <div className="decouverte-boutique" role="dialog" aria-modal="true" aria-label={tr('Suivi de commande')}>
      <div className="sv-barre">
        <button type="button" className="sv-retour" onClick={surFermer} aria-label={tr('Retour')}><Icone nom="gauche" /></button>
        <b>{c ? tr('Commande n° {0}', [c.numero]) : tr('Commande')}</b>
        <span className="sv-barre-vide" />
      </div>
      <div className="sv-page">
        {erreur && <p className="alerte">{erreur}</p>}
        {!c && !erreur && <div className="acc-squelette sv-squelette" aria-busy="true" />}
        {c && (
          <>
            <section className={'sv-hero ' + (c.statut === 'annulee' ? 'annulee' : c.statut === 'livree' ? 'livree' : '')}>
              <div className="sv-hero-haut">
                <span className="sv-puce">{retrait ? tr('Retrait en boutique') : tr('Livraison')}</span>
                <span className="sv-boutique">{c.boutique}</span>
              </div>
              <div className="sv-hero-corps">
                <span className={'sv-hero-icone' + (!fini ? ' pulse' : '')}><Icone nom={h.icone} /></span>
                <div><h1>{h.titre}</h1><p>{h.sous}</p></div>
              </div>
              {c.statut !== 'annulee' && <div className="sv-progression" role="progressbar" aria-valuenow={pourcent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: pourcent + '%' }} /></div>}
            </section>

            <section className="sv-carte">
              <ol className="sv-etapes">
                {etapes.map((e) => (
                  <li key={e.id} className={'sv-etape ' + e.etat}>
                    <span className="sv-point" aria-hidden="true">{e.etat === 'ok' ? <Icone nom="ok" taille="sm" /> : null}</span>
                    <span className="sv-etape-texte">{e.libelle}</span>
                  </li>
                ))}
              </ol>
            </section>

            {c.paiement?.mode === 'en_ligne' && (
              <section className="sv-carte">
                <div className="ligne espace"><b>{c.paiement.statut === 'paye' ? tr('Payée en ligne') : c.paiement.statut === 'rembourse' ? tr('Remboursée') : c.paiement.statut === 'a_rembourser' ? tr('Remboursement en cours') : tr('Paiement en attente')}</b></div>
                {['a_payer', 'echoue'].includes(c.paiement.statut) && c.statut !== 'annulee' && (
                  <>
                    {c.paiement.statut === 'echoue' && <p className="petit muet">{tr('Le paiement n’a pas abouti. Vous pouvez réessayer.')}</p>}
                    <button type="button" className="btn grand bloc" onClick={payerMaintenant}>{tr('Payer maintenant')}</button>
                  </>
                )}
              </section>
            )}

            {c.livreur && !fini && (
              <section className="sv-carte sv-livreur">
                <span className="acc-avatar" aria-hidden="true">{c.livreur.trim().charAt(0).toUpperCase()}</span>
                <div><b>{c.livreur}</b><p className="petit muet">{tr('Votre livreur')}</p></div>
              </section>
            )}

            {c.statut === 'en_route' && c.position && (
              <section className="sv-carte sv-carte-map">
                <CarteSuivi position={c.position} hauteur={220} />
                <p className="tres-petit muet">{c.position.distanceKm != null ? tr('À environ {0} km de chez vous', [c.position.distanceKm]) + ' · ' : ''}{c.position.ageSec < 90 ? tr('Position mise à jour à l’instant') : tr('Position mise à jour il y a {0} min', [Math.round(c.position.ageSec / 60)])}</p>
              </section>
            )}

            {c.code && (
              <section className="sv-carte sv-code">
                <b>{tr('Votre code de livraison')}</b>
                <div className="sv-chiffres" aria-label={c.code}>{String(c.code).split('').map((d, i) => <span key={i}>{d}</span>)}</div>
                <p className="tres-petit muet">{tr('Donnez ce code au livreur quand il vous remet la commande. Ne le donnez à personne d’autre.')}</p>
              </section>
            )}

            {peutPrevenir && !push.abonne && (
              <button type="button" className="sv-notif" onClick={prevenir}>
                <span className="sv-notif-icone"><Icone nom="cloche" /></span>
                <span className="sv-notif-texte"><b>{tr('Me prévenir quand le statut change')}</b>{iosNonInstalle() && <span className="tres-petit muet">{tr('Sur iPhone, ajoutez d’abord Kaislo à l’écran d’accueil pour recevoir les notifications.')}</span>}</span>
                <Icone nom="droite" className="muet" />
              </button>
            )}
            {messagePush && <p className="petit sv-message">{messagePush}</p>}

            <section className="sv-carte">
              <b className="sv-titre-carte">{tr('Récapitulatif')}</b>
              {c.lignes.map((l, i) => <div key={i} className="sv-ligne"><span className="sv-qte">{l.quantite}×</span><span>{l.nom}</span></div>)}
              {c.frais > 0 && <div className="sv-ligne sv-ligne-fin"><span className="muet">{tr('Livraison')}</span><span>{formatPrix(c.frais, c.devise)}</span></div>}
              <div className="sv-total"><b>{tr('Total :').replace(/\s*:$/, '')}</b><b>{formatPrix(c.total, c.devise)}</b></div>
              <p className="tres-petit muet">{tr('Vous payez {0} directement, à la {1} ou comme convenu avec le vendeur.', [c.boutique, retrait ? tr('remise') : tr('livraison')])}</p>
            </section>

            {c.statut === 'livree' && <BlocArticles c={c} cle={cle} />}
            {c.statut === 'livree' && <BlocNote c={c} cle={cle} surMaj={(evaluation) => setC((x) => ({ ...x, evaluation }))} />}
            {c.slug && <button type="button" className="sv-ecrire" onClick={() => setDiscussion(true)}><Icone nom="bulles" /> {tr('Écrire à la boutique')}</button>}
            {c.whatsapp && <a className="sv-ecrire" target="_blank" rel="noreferrer" href={'https://wa.me/' + c.whatsapp + '?text=' + encodeURIComponent(tr('Bonjour, à propos de ma commande n° {0}', [c.numero]))}><Icone nom="whatsapp" /> {tr('Écrire à la boutique sur WhatsApp')}</a>}
          </>
        )}
        {discussion && c?.slug && <ChatBoutique slug={c.slug} nomBoutique={c.boutique} ouvertDepart sansBulle surFermer={() => setDiscussion(false)} />}
      </div>
    </div>
  );
}
