'use client';
// ------------------------------------------------------------
// BULLE « DISCUTER AVEC NOUS » (en bas de l'écran, sur le site et dans l'application)
//  - commerce inscrit en ligne : la messagerie avec l'équipe Kaislo (réponses dans l'application)
//  - visiteur du site ou de la démo : un petit formulaire (nom, WhatsApp ou e-mail, message),
//    l'équipe répond par WhatsApp ou par e-mail
//  - version sans serveur (GitHub Pages) : le message part sur WhatsApp
// ------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { API_ACTIVE, appelApi } from '@/lib/api';
import { CONTACT_EMAIL, CONTACT_WHATSAPP } from '@/config';
import { Icone, ZoneMessage } from '@/components/ui';
import { tr } from '@/lib/i18n';

/**
 * messagerie : contenu affiché à la place du formulaire (commerce connecté), sinon null
 * nonLus     : réponses de l'équipe pas encore lues (pastille)
 * position   : 'site' (site, connexion, espace commercial) ou 'app' (application connectée)
 */
export default function BulleChat({ messagerie = null, nonLus = 0, position = 'site' }) {
  const [ouvert, setOuvert] = useState(false);
  const classe = position === 'app' ? ' chat-dans-app' : '';
  // Le « ? » de l'en-tête de l'application ouvre la discussion (la bulle flottante est masquée sur téléphone)
  useEffect(() => {
    const ouvrir = () => setOuvert(true);
    window.addEventListener('kaislo-ouvrir-chat', ouvrir);
    return () => window.removeEventListener('kaislo-ouvrir-chat', ouvrir);
  }, []);
  // Échap ferme le panneau
  useEffect(() => {
    if (!ouvert) return;
    const touche = (e) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouvert]);

  return (
    <>
      {ouvert && (
        <div className={'chat-panneau' + classe} role="dialog" aria-label={tr('Discuter avec l’équipe Kaislo')}>
          <div className="chat-entete">
            <span className="chat-avatar"><Icone nom="whatsapp" taille="sm" /></span>
            <span className="grandit">
              <b className="bloc-texte">{tr('Équipe Kaislo')}</b>
              <span className="tres-petit bloc-texte" style={{ opacity: 0.8 }}>{tr('Réponse en général dans la journée')}</span>
            </span>
            <button className="icone-btn" onClick={() => setOuvert(false)} aria-label={tr('Fermer')}><Icone nom="fermer" taille="sm" /></button>
          </div>
          <div className="chat-corps">{messagerie || <FormulaireContact />}</div>
        </div>
      )}
      <button className={'chat-bouton' + classe + (ouvert ? ' ouvert' : '')} onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert} aria-label={tr('Discuter avec l’équipe Kaislo')} title={tr('Discuter avec nous')}>
        <Icone nom={ouvert ? 'fermer' : 'whatsapp'} />
        <span className="chat-libelle">{ouvert ? tr('Fermer') : tr('Discuter avec nous')}</span>
        {nonLus > 0 && !ouvert ? <span className="pastille-nb">{nonLus}</span> : null}
      </button>
    </>
  );
}

// Formulaire des visiteurs (pas de compte) : après le premier message, la discussion reste ouverte (fil + zone de réponse).
// L'assistant répond tout de suite ; l'équipe Kaislo reçoit chaque message et répond par WhatsApp ou e-mail.
const CLE_FIL = 'kaislo-chat-visiteur';
function lireFil() {
  try { const v = JSON.parse(sessionStorage.getItem(CLE_FIL) || 'null'); return v && Array.isArray(v.fil) ? v : null; } catch { return null; }
}

function FormulaireContact() {
  const page = usePathname();
  const [f, setF] = useState(() => { const v = lireFil(); return { nom: v?.nom || '', contact: v?.contact || '', texte: '', siteWeb: '' }; });
  const [fil, setFil] = useState(() => lireFil()?.fil || []); // [{ auteur: 'moi' | 'assistant' | 'note', texte }]
  const [etat, setEtat] = useState({ envoi: false, erreur: '' });
  const maj = (c) => (e) => setF({ ...f, [c]: e.target.value });
  const commence = fil.length > 0;
  const pret = f.nom.trim() && f.contact.trim() && f.texte.trim();
  const bas = useRef(null);
  useEffect(() => { try { sessionStorage.setItem(CLE_FIL, JSON.stringify({ nom: f.nom, contact: f.contact, fil: fil.slice(-30) })); } catch { /* navigation privée : la discussion reste seulement dans cette page */ } }, [fil, f.nom, f.contact]);
  useEffect(() => { bas.current?.scrollIntoView?.({ block: 'end' }); }, [fil, etat.envoi]);
  // Les 4 derniers échanges (question + réponse de l'assistant), renvoyés pour qu'il garde le fil de la conversation
  const echanges = () => {
    const sortie = [];
    fil.forEach((m, i) => { if (m.auteur === 'assistant' && fil[i - 1]?.auteur === 'moi') sortie.push({ texte: fil[i - 1].texte, reponse: m.texte }); });
    return sortie.slice(-4);
  };
  const note = (humain) => tr('L’équipe Kaislo vous répond {0}, en général dans la journée.', [f.contact.includes('@') ? tr('par e-mail') : tr('sur WhatsApp')]);

  const envoyer = async (e) => {
    e.preventDefault();
    if (!pret || etat.envoi) return;
    const texte = f.texte.trim();
    // Version sans serveur : le message part directement sur WhatsApp
    if (!API_ACTIVE) {
      const t = `Bonjour, je suis ${f.nom.trim()} (${f.contact.trim()}).\n\n${texte}`;
      window.open('https://wa.me/' + CONTACT_WHATSAPP + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
      setFil((x) => [...x, { auteur: 'moi', texte }, { auteur: 'note', texte: note() }]);
      return setF({ ...f, texte: '' });
    }
    setEtat({ envoi: true, erreur: '' });
    try {
      const rep = await appelApi('POST', '/contact', { ...f, texte, page, echanges: echanges() });
      setFil((x) => [...x, { auteur: 'moi', texte }, ...(rep?.reponse ? [{ auteur: 'assistant', texte: rep.reponse }] : []), ...(!rep?.reponse || rep.humain ? [{ auteur: 'note', texte: note() }] : [])]);
      setF({ ...f, texte: '' });
      setEtat({ envoi: false, erreur: '' });
    } catch (err) {
      setEtat({ envoi: false, erreur: err.horsLigne ? tr('Pas de connexion internet : réessayez, ou écrivez-nous sur WhatsApp.') : err.message });
    }
  };

  if (commence) {
    return (
      <form className="pile" style={{ padding: 14 }} onSubmit={envoyer}>
        {fil.map((m, i) => m.auteur === 'note'
          ? <p key={i} className="tres-petit muet centre">{m.texte}</p>
          : (
            <div key={i} className="pile" style={{ gap: 2 }}>
              <p className={'bulle ' + (m.auteur === 'moi' ? 'moi' : 'equipe')} style={{ maxWidth: '90%', whiteSpace: 'pre-wrap' }}><span style={{ color: 'inherit', marginTop: 0 }}>{m.texte}</span></p>
              {m.auteur === 'assistant' && <span className="tres-petit muet">{tr('Réponse automatique de l’assistant Kaislo.')}</span>}
            </div>
          ))}
        {etat.envoi && <p className="tres-petit muet">{tr('L’assistant écrit…')}</p>}
        <label className="champ"><span>{tr('Votre message')}</span><ZoneMessage valeur={f.texte} surChanger={(v) => setF((x) => ({ ...x, texte: v }))} /></label>
        {etat.erreur && <p className="alerte">{etat.erreur}</p>}
        <button className="btn bloc" disabled={!f.texte.trim() || etat.envoi}>{etat.envoi ? tr('Envoi…') : tr('Envoyer')}</button>
        <span ref={bas} />
      </form>
    );
  }
  return (
    <form className="pile" style={{ padding: 14 }} onSubmit={envoyer}>
      <p className="bulle equipe" style={{ maxWidth: '100%' }}>
        <span style={{ color: 'inherit', marginTop: 0 }}>{tr('Bonjour 👋 Une question sur Kaislo, les tarifs ou l’installation ? Laissez-nous un message.')}</span>
      </p>
      <label className="champ"><span>{tr('Votre nom')}</span><input value={f.nom} onChange={maj('nom')} maxLength={80} autoComplete="name" /></label>
      <label className="champ"><span>{tr('Votre WhatsApp ou e-mail')}</span><input value={f.contact} onChange={maj('contact')} maxLength={120} placeholder={tr('+225 07 12 34 56 78 ou vous@exemple.com')} /></label>
      <label className="champ"><span>{tr('Votre message')}</span><ZoneMessage valeur={f.texte} surChanger={(v) => setF((x) => ({ ...x, texte: v }))} /></label>
      {/* Piège à robots : invisible pour les humains */}
      <input className="piege" tabIndex={-1} autoComplete="off" value={f.siteWeb} onChange={maj('siteWeb')} aria-hidden="true" />
      {etat.erreur && <p className="alerte">{etat.erreur}</p>}
      <button className="btn bloc" disabled={!pret || etat.envoi}>{etat.envoi ? tr('Envoi…') : tr('Envoyer')}</button>
      <p className="tres-petit muet centre">{tr('Ou directement :')} <a className="lien" href={'https://wa.me/' + CONTACT_WHATSAPP} target="_blank" rel="noreferrer">{tr('WhatsApp')}</a> · <a className="lien" href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
      </p>
    </form>
  );
}
