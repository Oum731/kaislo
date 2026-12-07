'use client';
// ------------------------------------------------------------
// Vérification du numéro par WhatsApp (comptes clients) : champ du code reçu, et « code oublié » complet.
// Le serveur n'exige la vérification que si WhatsApp Business est configuré (api/lib/verification-telephone.php).
// ------------------------------------------------------------
import { useState } from 'react';
import { tr } from '@/lib/i18n';
import { CONTACT_WHATSAPP } from '@/config';
import { demanderVerification, reinitialiserCode } from '@/lib/compte-client';

const texteErreur = (e) => (e?.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e?.message || tr('Une erreur est survenue : réessayez.'));

/** Champ du code à 6 chiffres reçu sur WhatsApp, avec « Renvoyer le code ». */
export function ChampCodeWhatsApp({ numero, valeur, surChanger, renvoyer, occupe }) {
  return (
    <label className="champ"><span>{tr('Code reçu sur WhatsApp')}</span>
      <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={valeur} onChange={(e) => surChanger(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
      <span className="tres-petit muet">{tr('Un code vient d’être envoyé par WhatsApp au {0}.', [numero || ''])} <button type="button" className="lien" disabled={occupe} onClick={renvoyer}>{tr('Renvoyer le code')}</button></span>
    </label>
  );
}

/** Code de compte oublié : 1) code reçu sur WhatsApp, 2) nouveau code de compte. surFini() est appelé une fois le client reconnecté. */
export function OubliCode({ telephone, pays, surFini, surRetour }) {
  const [etape, setEtape] = useState('demande');
  const [numero, setNumero] = useState('');
  const [codeVerif, setCodeVerif] = useState('');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [support, setSupport] = useState(false); // vérification par WhatsApp non disponible : l'équipe aide à la main
  const envoyer = async () => {
    setErreur(''); setOccupe(true);
    try {
      const v = await demanderVerification({ telephone, pays });
      if (!v.verification) setSupport(true);
      else { setNumero(v.numero); setEtape('code'); }
    } catch (e) { setErreur(texteErreur(e)); }
    setOccupe(false);
  };
  const changer = async (e) => {
    e.preventDefault();
    setErreur(''); setOccupe(true);
    try { await reinitialiserCode({ telephone, pays, codeVerif, code }); surFini(); } catch (x) { setErreur(texteErreur(x)); setOccupe(false); }
  };
  return (
    <form className="pile" onSubmit={changer}>
      <p className="petit muet">{tr('Nous envoyons un code sur WhatsApp au numéro de votre compte, puis vous choisissez un nouveau code à 6 chiffres.')}</p>
      {etape === 'code' && (
        <>
          <ChampCodeWhatsApp numero={numero} valeur={codeVerif} surChanger={setCodeVerif} renvoyer={envoyer} occupe={occupe} />
          <label className="champ"><span>{tr('Nouveau code à 6 chiffres')}</span>
            <input type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="new-password" />
          </label>
        </>
      )}
      {erreur && <p className="alerte">{erreur}</p>}
      {support && <p className="alerte">{tr('Code oublié ? Écrivez-nous sur WhatsApp : nous vous aiderons à retrouver votre compte.')} <a href={'https://wa.me/' + CONTACT_WHATSAPP} target="_blank" rel="noreferrer">WhatsApp</a></p>}
      {etape === 'demande'
        ? <button type="button" className="btn grand" disabled={occupe || !telephone} onClick={envoyer}>{occupe ? tr('Envoi…') : tr('Recevoir un code sur WhatsApp')}</button>
        : <button className="btn grand" disabled={occupe || codeVerif.length < 6 || code.length < 6}>{occupe ? tr('Enregistrement…') : tr('Changer mon code')}</button>}
      <button type="button" className="lien" onClick={surRetour}>{tr('← Retour à la connexion')}</button>
    </form>
  );
}
