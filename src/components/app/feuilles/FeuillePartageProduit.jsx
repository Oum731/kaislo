'use client';
// ------------------------------------------------------------
// « Partager ce produit » (vendeur ou gérant) : message WhatsApp avec le lien du produit (aperçu au nom, au prix et à la photo du produit),
// image pour le statut WhatsApp ou une autre application, ou lien à copier. Seulement pour un article vendu en ligne dans une boutique ouverte :
// le lien est celui de CETTE boutique.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Icone, useImage } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { lienProduit, messageProduit, adresseWhatsApp, partagerTexte, creerImageStatut, partagerImage } from '@/lib/partage-produit';

export function FeuillePartageProduit({ produit }) {
  const s = useKaislo();
  const [slug, setSlug] = useState(null); // null : chargement · '' : pas de boutique ouverte
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);
  const source = useImage(produit?.image);
  useEffect(() => {
    appelApi('GET', '/boutique', null, s.jetonServeur())
      .then((r) => setSlug(r.boutique?.actif && r.boutique?.slug ? r.boutique.slug : ''))
      .catch(() => setSlug(''));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!produit) return null;
  const prixVente = produit.promo != null && produit.promo < produit.prix ? produit.promo : produit.prix;
  const prix = s.prix(prixVente);
  const lien = slug ? lienProduit(slug, produit.id) : '';
  const texte = slug ? messageProduit({ nom: produit.nom, prix, boutique: s.d.commerce.nom, lien }, tr('{0} · {1} chez {2}. Commandez ici : {3}')) : '';
  const statut = async () => {
    setOccupe(true); setMessage('');
    const blob = await creerImageStatut({ nom: produit.nom, prix, boutique: s.d.commerce.nom, lien, source });
    if (!blob) { setOccupe(false); return setMessage(tr('L’image n’a pas pu être créée sur cet appareil.')); }
    const r = await partagerImage(blob, { texte, nomFichier: 'kaislo-' + (produit.nom || 'produit').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) + '.png' });
    setMessage(r === 'telecharge' ? tr('Image enregistrée sur votre téléphone : ajoutez-la à votre statut WhatsApp, puis collez le lien.') : '');
    setOccupe(false);
  };
  const copier = async () => {
    try { await navigator.clipboard.writeText(texte); setMessage(tr('Message copié.')); } catch { setMessage(tr('Copie impossible : utilisez le bouton WhatsApp.')); }
  };
  return (
    <Feuille titre={tr('Partager ce produit')} surFermer={s.fermer}>
      <div className="pile">
        <div className="liste-item carte" style={{ flexWrap: 'nowrap' }}>
          {source && <img src={source} alt="" className="mini-photo" />}
          <span className="texte-commerce"><b className="bloc-texte">{produit.nom}</b><span className="tres-petit muet bloc-texte">{prix}</span></span>
        </div>
        {slug === null && <p className="muet petit">{tr('Chargement…')}</p>}
        {slug === '' && (
          <div className="pile">
            <p className="alerte petit">{tr('Votre boutique en ligne n’est pas ouverte : activez-la pour pouvoir partager vos produits.')}</p>
            <button type="button" className="btn" onClick={() => s.ouvrir('boutique')}>{tr('Ouvrir ma boutique en ligne')}</button>
          </div>
        )}
        {slug && !produit.enLigne && <p className="alerte petit">{tr('Cet article n’est pas vendu en ligne : ouvrez sa fiche et cochez « Vendre en ligne » pour que le lien le montre.')}</p>}
        {slug && (
          <>
            <p className="tres-petit muet" style={{ wordBreak: 'break-all' }}>{lien}</p>
            <a className="btn grand" href={adresseWhatsApp(texte)} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> {tr('Envoyer sur WhatsApp')}</a>
            <button type="button" className="btn secondaire grand" disabled={occupe} onClick={statut}><Icone nom="partager" /> {tr('Statut WhatsApp ou autre application')}</button>
            <button type="button" className="btn secondaire" onClick={() => partagerTexte({ titre: produit.nom, texte, lien })}>{tr('Partager avec une application')}</button>
            <button type="button" className="btn secondaire" onClick={copier}>{tr('Copier le message')}</button>
            <p className="tres-petit muet">{tr('Le lien ouvre votre boutique sur ce produit, avec sa photo et son prix dans l’aperçu. Les commandes passées par ce lien sont comptées comme vos clients directs.')}</p>
          </>
        )}
        {message && <p className="petit" role="status">{message}</p>}
      </div>
    </Feuille>
  );
}
