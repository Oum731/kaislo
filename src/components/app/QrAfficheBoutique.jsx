'use client';
// ------------------------------------------------------------
// Code QR + affiche imprimable + messages WhatsApp prêts, dans l'écran « Boutique en ligne » du commerçant.
// Le QR est créé dans l'appareil (aucun service extérieur) ; l'affiche s'imprime depuis le navigateur ou l'application.
// ------------------------------------------------------------
import { useState } from 'react';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { qrDataUrl } from '@/lib/qr';
import { pageAffiche } from '@/lib/affiche-boutique';

/** Messages prêts à envoyer : [clé, titre, texte]. Le nom et le lien sont ceux de la boutique. */
export function messagesBoutique(nom, lien) {
  return [
    ['partage', tr('Présenter ma boutique'), tr('Bonjour ! {0} est maintenant sur Kaislo : vous pouvez voir notre carte et commander directement depuis votre téléphone, avec livraison ou retrait. Voici le lien : {1}', [nom, lien])],
    ['statut', tr('Statut WhatsApp / réseaux'), tr('📲 Commandez chez {0} en 2 minutes : choisissez, validez, suivez votre commande en direct. Le lien est ici : {1}', [nom, lien])],
    ['remerciement', tr('Remercier un client'), tr('Merci pour votre commande chez {0} ! La prochaine fois, commandez en ligne sans attendre : {1}', [nom, lien])],
    ['relance', tr('Relancer un ancien client'), tr('Bonjour, ça fait un moment ! {0} a une nouvelle carte en ligne. Commandez ici, c’est rapide : {1}', [nom, lien])],
  ];
}

export function QrAfficheBoutique({ nom, lien }) {
  const [copie, setCopie] = useState('');
  const [erreur, setErreur] = useState('');
  const qr = qrDataUrl(lien, { cellule: 6 });
  const imprimer = () => {
    setErreur('');
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0';
    document.body.appendChild(f);
    const retirer = () => setTimeout(() => f.remove(), 2000);
    try {
      f.srcdoc = pageAffiche({ nom, lien, textes: { sous: tr('Commandez en ligne, livraison ou retrait'), titre: tr('Scannez pour commander'), lien: lien.replace('https://', ''), pied: tr('Boutique en ligne propulsée par Kaislo') } });
      f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { setErreur(tr('Impression impossible ici : téléchargez le QR et imprimez-le depuis un ordinateur.')); } retirer(); };
    } catch { setErreur(tr('Impression impossible ici : téléchargez le QR et imprimez-le depuis un ordinateur.')); retirer(); }
  };
  const telecharger = () => {
    const a = document.createElement('a');
    a.href = qr;
    a.download = 'kaislo-qr-' + nom.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.svg';
    document.body.appendChild(a); a.click(); a.remove();
  };
  const copier = async (cle, texte) => {
    try { await navigator.clipboard.writeText(texte); setCopie(cle); setTimeout(() => setCopie(''), 2000); } catch { setErreur(tr('Copie impossible : utilisez le bouton WhatsApp.')); }
  };
  return (
    <div className="carte pile">
      <b>{tr('Code QR et affiche')}</b>
      <div style={{ display: 'flex', justifyContent: 'center' }}><img src={qr} alt={tr('Code QR de votre boutique')} width={180} height={180} style={{ background: '#fff', borderRadius: 8 }} /></div>
      <p className="tres-petit muet">{tr('Collez l’affiche en vitrine, sur les tables ou sur les sacs : vos clients scannent et commandent. Le code reste valable tant que l’adresse de votre boutique ne change pas.')}</p>
      <div className="grille-2">
        <button type="button" className="btn" onClick={imprimer}><Icone nom="ok" /> {tr('Imprimer l’affiche')}</button>
        <button type="button" className="btn secondaire" onClick={telecharger}>{tr('Télécharger le QR')}</button>
      </div>
      {erreur && <p className="alerte petit">{erreur}</p>}
      <b style={{ marginTop: 8 }}>{tr('Messages WhatsApp prêts')}</b>
      {messagesBoutique(nom, lien).map(([cle, titre, texte]) => (
        <div key={cle} className="pile" style={{ gap: 6 }}>
          <span className="petit"><b>{titre}</b></span>
          <p className="tres-petit muet" style={{ margin: 0 }}>{texte}</p>
          <div className="grille-2">
            <button type="button" className="btn secondaire petit" onClick={() => copier(cle, texte)}>{copie === cle ? tr('Message copié') : tr('Copier le message')}</button>
            <a className="btn petit" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(texte)}>{tr('Envoyer par WhatsApp')}</a>
          </div>
        </div>
      ))}
    </div>
  );
}
