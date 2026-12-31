'use client';
// Double authentification du compte (api/lib/admin-2fa.php) : activer, désactiver, nouveaux codes de secours. Mon profil.
import { useState } from 'react';
import { qrDataUrl } from '@/lib/qr';

export function DoubleAuthentification({ ctx, admin }) {
  const [actif, setActif] = useState(!!admin.deuxFacteurs);
  const [etape, setEtape] = useState(null); // null | 'cle' (scanner puis taper le code) | 'codes' (codes de secours montrés une fois) | 'desactiver' | 'regenerer'
  const [cle, setCle] = useState(null); // { secret, uri }
  const [codes, setCodes] = useState([]);
  const [f, setF] = useState({ code: '', motDePasse: '' });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);

  const agir = async (fn) => {
    setOccupe(true); setErreur('');
    try { await fn(); } catch (e) { setErreur(e.message); }
    setOccupe(false);
  };
  const demarrer = () => agir(async () => { setCle(await ctx.api('POST', '/admin/2fa/preparer')); setF({ code: '', motDePasse: '' }); setEtape('cle'); });
  const activer = () => agir(async () => { const r = await ctx.api('POST', '/admin/2fa/activer', f); setCodes(r.codesSecours); setActif(true); setEtape('codes'); setCle(null); });
  const desactiver = () => agir(async () => { await ctx.api('POST', '/admin/2fa/desactiver', f); setActif(false); setEtape(null); setF({ code: '', motDePasse: '' }); });
  const regenerer = () => agir(async () => { const r = await ctx.api('POST', '/admin/2fa/codes', f); setCodes(r.codesSecours); setEtape('codes'); });
  const champs = (
    <>
      <label className="champ"><span>Mot de passe actuel</span><input type="password" autoComplete="current-password" value={f.motDePasse} onChange={(e) => setF({ ...f, motDePasse: e.target.value })} /></label>
      <label className="champ"><span>Code à 6 chiffres de l’application</span><input inputMode="numeric" autoComplete="one-time-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} maxLength={14} /></label>
    </>
  );
  return (
    <div className="carte pile">
      <h2>Double authentification {actif ? '· activée' : '· désactivée'}</h2>
      <p className="petit muet">Avec la double authentification, voler votre mot de passe ne suffit plus : il faut aussi le code à 6 chiffres de votre téléphone (Google Authenticator, Microsoft Authenticator, Aegis…).</p>
      {erreur && <p className="alerte">{erreur}</p>}

      {!actif && !etape && <button className="btn" onClick={demarrer} disabled={occupe}>Activer la double authentification</button>}

      {etape === 'cle' && cle && (
        <div className="pile">
          <p className="petit"><b>1.</b> Dans votre application d’authentification, ajoutez un compte et scannez ce code (ou saisissez la clé).</p>
          <img src={qrDataUrl(cle.uri)} alt="Code QR de la double authentification" style={{ width: 200, height: 200, background: '#fff', borderRadius: 8, alignSelf: 'center' }} />
          <p className="tres-petit">Clé à saisir à la main : <b style={{ letterSpacing: '.05em', wordBreak: 'break-all' }}>{cle.secret}</b></p>
          <a className="btn secondaire petit" href={cle.uri}>Ouvrir dans l’application (sur ce téléphone)</a>
          <p className="petit"><b>2.</b> Tapez le code à 6 chiffres affiché par l’application, avec votre mot de passe, pour confirmer.</p>
          {champs}
          <button className="btn" onClick={activer} disabled={occupe}>Confirmer et activer</button>
          <button className="btn fantome petit" onClick={() => { setEtape(null); setCle(null); }}>Annuler</button>
        </div>
      )}

      {etape === 'codes' && (
        <div className="pile">
          <p className="info-verte petit"><b>Notez ces codes de secours maintenant.</b> Ils ne seront plus jamais affichés. Chacun marche une seule fois, si vous perdez votre téléphone.</p>
          <pre style={{ fontSize: '1.1rem', lineHeight: 1.7, userSelect: 'all' }}>{codes.join('\n')}</pre>
          <p className="tres-petit muet">Gardez-les hors de votre téléphone (papier, gestionnaire de mots de passe). Vos autres appareils devront se reconnecter avec un code.</p>
          <button className="btn" onClick={() => { setEtape(null); setCodes([]); }}>J’ai noté les codes</button>
        </div>
      )}

      {actif && !etape && (
        <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn secondaire" onClick={() => { setF({ code: '', motDePasse: '' }); setEtape('regenerer'); }}>Nouveaux codes de secours</button>
          <button className="btn secondaire" onClick={() => { setF({ code: '', motDePasse: '' }); setEtape('desactiver'); }}>Désactiver</button>
        </div>
      )}
      {(etape === 'desactiver' || etape === 'regenerer') && (
        <div className="pile">
          <p className="petit">{etape === 'desactiver' ? 'Pour désactiver, confirmez avec votre mot de passe et un code.' : 'Les anciens codes de secours ne marcheront plus. Confirmez avec votre mot de passe et le code de l’application.'}</p>
          {champs}
          <button className="btn" onClick={etape === 'desactiver' ? desactiver : regenerer} disabled={occupe}>{etape === 'desactiver' ? 'Désactiver' : 'Générer de nouveaux codes'}</button>
          <button className="btn fantome petit" onClick={() => setEtape(null)}>Annuler</button>
        </div>
      )}
    </div>
  );
}
