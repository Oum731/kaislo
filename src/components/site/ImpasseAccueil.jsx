'use client';
// ------------------------------------------------------------
// ACCUEIL SANS BOUTIQUE : au lieu d'une impasse, on propose
//   1. les pays où des boutiques existent déjà (un bouton pour les voir) ;
//   2. « Prévenez-moi » : le visiteur laisse sa ville et un moyen de le joindre (WhatsApp ou e-mail) ; le message part à l'équipe
//      Kaislo (écran Visiteurs), qui s'en sert pour savoir où ouvrir et lui répond à l'ouverture. Sans réponse automatique de l'assistant.
// ------------------------------------------------------------
import { useState } from 'react';
import Link from 'next/link';
import { Icone } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { PAYS } from '@/lib/donnees/modeles';
import { tr, tt } from '@/lib/i18n';

export default function ImpasseAccueil({ titre, paysActuel, disponibles = {}, surChoisirPays }) {
  const [f, setF] = useState({ ville: '', contact: '', siteWeb: '' });
  const [etat, setEtat] = useState({ envoi: false, ok: false, erreur: '' });
  const autres = Object.entries(disponibles)
    .filter(([id]) => id !== paysActuel?.id && id !== 'XX')
    .map(([id, n]) => ({ id, n, nom: PAYS.find((p) => p.id === id)?.nom }))
    .filter((p) => p.nom)
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  const pret = f.ville.trim().length >= 2 && f.contact.trim().length >= 5;

  const envoyer = async (e) => {
    e.preventDefault();
    if (!pret || etat.envoi) return;
    setEtat({ envoi: true, ok: false, erreur: '' });
    try {
      await appelApi('POST', '/contact', {
        nom: tr('Visiteur'), contact: f.contact.trim(), siteWeb: f.siteWeb, page: '/alerte-ville',
        texte: tr('Prévenez-moi quand une boutique ouvre à {0}{1}.', [f.ville.trim(), paysActuel && paysActuel.id !== 'XX' ? ' (' + tt(paysActuel.nom) + ')' : '']),
      });
      setEtat({ envoi: false, ok: true, erreur: '' });
    } catch (err) {
      setEtat({ envoi: false, ok: false, erreur: err.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : err.message });
    }
  };

  return (
    <div className="acc-vide">
      <span className="acc-vide-icone"><Icone nom="produits" /></span>
      <h2>{titre}</h2>
      <p className="petit muet">{tr('Kaislo arrive dans de nouvelles villes. Dites-nous où vous êtes : nous vous prévenons dès qu’une boutique ouvre près de chez vous.')}</p>

      {etat.ok ? (
        <p className="info-verte" role="status">{tr('Merci ! Nous vous écrivons dès qu’une boutique ouvre.')}</p>
      ) : (
        <form className="pile" style={{ width: '100%', maxWidth: 380, textAlign: 'left' }} onSubmit={envoyer}>
          <label className="champ"><span>{tr('Votre ville')}</span><input value={f.ville} maxLength={80} autoComplete="address-level2" onChange={(e) => setF({ ...f, ville: e.target.value })} /></label>
          <label className="champ"><span>{tr('Votre WhatsApp ou e-mail')}</span><input value={f.contact} maxLength={120} autoComplete="email" onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder={tr('+225 07 12 34 56 78 ou vous@exemple.com')} /></label>
          <input className="piege" tabIndex={-1} autoComplete="off" value={f.siteWeb} onChange={(e) => setF({ ...f, siteWeb: e.target.value })} aria-hidden="true" />
          {etat.erreur && <p className="alerte">{etat.erreur}</p>}
          <button className="btn bloc" disabled={!pret || etat.envoi}>{etat.envoi ? tr('Envoi…') : tr('Prévenez-moi')}</button>
        </form>
      )}

      {autres.length > 0 && (
        <div className="pile" style={{ width: '100%', maxWidth: 380, marginTop: 8 }}>
          <b className="petit">{tr('Des boutiques existent déjà ici :')}</b>
          <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
            {autres.map((p) => <button key={p.id} type="button" className="puce" onClick={() => surChoisirPays(p.id)}>{tt(p.nom)} · {p.n}</button>)}
          </div>
        </div>
      )}
      <Link prefetch={false} className="btn secondaire" href="/app/?inscription=1" style={{ marginTop: 8 }}>{tr('Vous êtes commerçant ? Ouvrez votre boutique')}</Link>
    </div>
  );
}
