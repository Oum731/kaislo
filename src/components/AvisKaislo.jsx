'use client';
// ------------------------------------------------------------
// AVIS SUR KAISLO ET SES SERVICES (tout compte : client, gérant, vendeur, livreur, commercial).
//  - NoterKaislo : étoiles par service, commentaire facultatif ; chaque note s'enregistre à l'envoi et peut être changée.
//  - InviteAvisKaislo : une petite carte discrète, une seule fois (« Plus tard » la repousse de 30 jours, « Non merci » pour toujours).
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { ChoixEtoiles } from '@/components/site/NoteMoyenne';
import { ZoneMessage } from '@/components/ui';
import { tr } from '@/lib/i18n';

const LIBELLES = () => ({ kaislo: tr('L’application Kaislo'), commandes: tr('Les commandes en ligne'), livraison: tr('La livraison'), support: tr('L’aide et le support') });

export function NoterKaislo({ jeton, services = ['kaislo', 'commandes', 'livraison', 'support'], surEnvoye }) {
  const [mes, setMes] = useState(null);
  const [notes, setNotes] = useState({});
  const [texte, setTexte] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    appelApi('GET', '/avis-kaislo', null, jeton).then((r) => { setMes(r.mes); setNotes(Object.fromEntries(Object.entries(r.mes).map(([k, v]) => [k, v.note]))); setTexte(r.mes.kaislo?.texte || ''); }).catch(() => setMes({}));
  }, [jeton]);
  const envoyer = async () => {
    setOccupe(true); setMessage('');
    try {
      for (const [service, note] of Object.entries(notes)) if (note && services.includes(service)) await appelApi('POST', '/avis-kaislo', { service, note, ...(service === 'kaislo' ? { texte } : {}) }, jeton);
      setMessage(tr('Merci pour votre avis !'));
      surEnvoye?.();
    } catch (e) { setMessage(e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message); }
    setOccupe(false);
  };
  if (mes === null) return <p className="muet petit">{tr('Chargement…')}</p>;
  return (
    <div className="pile">
      <p className="petit muet">{tr('Votre avis nous aide à améliorer Kaislo. Notez seulement ce que vous avez utilisé.')}</p>
      {services.map((s) => (
        <div key={s} className="pile" style={{ gap: 4 }}>
          <b className="petit">{LIBELLES()[s]}</b>
          <ChoixEtoiles valeur={notes[s] || 0} surChanger={(v) => setNotes({ ...notes, [s]: v })} libelle={LIBELLES()[s]} />
        </div>
      ))}
      <ZoneMessage valeur={texte} surChanger={setTexte} placeholder={tr('Un commentaire pour l’équipe Kaislo (facultatif)')} maxLength={500} lignes={2} />
      <button type="button" className="btn" disabled={occupe || !Object.values(notes).some(Boolean)} onClick={envoyer}>{mes.kaislo || Object.keys(mes).length ? tr('Modifier mon avis') : tr('Envoyer mon avis')}</button>
      {message && <p className="petit">{message}</p>}
    </div>
  );
}

const CLE_INVITE = 'kaislo-invite-avis'; // { jusque: timestamp } ou { jamais: true }
const lireInvite = () => { try { return JSON.parse(localStorage.getItem(CLE_INVITE)) || {}; } catch { return {}; } };
const ecrireInvite = (v) => { try { localStorage.setItem(CLE_INVITE, JSON.stringify(v)); } catch { /* stockage bloqué */ } };

export function InviteAvisKaislo({ jeton, surOuvrir, actif = true }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!actif || !jeton) return;
    const i = lireInvite();
    if (i.jamais || (i.jusque && i.jusque > Date.now())) return;
    appelApi('GET', '/avis-kaislo', null, jeton).then((r) => { if (!r.mes.kaislo) setVisible(true); }).catch(() => {});
  }, [jeton, actif]);
  if (!visible) return null;
  return (
    <div className="invite-avis" role="note">
      <span className="grandit petit"><b>{tr('Votre avis sur Kaislo ?')}</b> {tr('Deux étoiles et c’est fait.')}</span>
      <button type="button" className="btn petit" onClick={() => { setVisible(false); surOuvrir(); }}>{tr('Noter')}</button>
      <button type="button" className="lien petit" onClick={() => { ecrireInvite({ jusque: Date.now() + 30 * 86400000 }); setVisible(false); }}>{tr('Plus tard')}</button>
      <button type="button" className="lien petit" onClick={() => { ecrireInvite({ jamais: true }); setVisible(false); }}>{tr('Non merci')}</button>
    </div>
  );
}
