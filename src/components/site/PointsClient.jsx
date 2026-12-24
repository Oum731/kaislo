'use client';
// ------------------------------------------------------------
// « Mes points » (compte client) : solde, lien d'invitation, conversion en bons (livraison offerte, réduction), historique.
// Règles et barème : api/lib/points.php. Les montants affichés viennent du serveur.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { pointsDuCompte, convertirPoints } from '@/lib/compte-client';
import { partagerTexte, adresseWhatsApp } from '@/lib/partage-produit';
import { POINTS_AMI_INSCRIT, POINTS_AMI_COMMANDE, POINTS_BIENVENUE, POINTS_COMMERCE, POINTS_COUT_LIVRAISON, POINTS_COUT_REDUCTION, REDUCTION_BON_POURCENT } from '@/lib/donnees/points';

export const messageInvitation = (p) => tr('Bonjour ! Sur Kaislo, je commande mes repas et mes courses près de chez moi. Avec mon lien, tu reçois {0} points de bienvenue dès ta première commande : {1}', [(p.bareme?.bienvenue ?? POINTS_BIENVENUE), p.lien]);

export const LIBELLES_BON = () => ({ livraison: tr('Livraison offerte'), reduction: tr('Réduction de {0} %', [REDUCTION_BON_POURCENT]) });

const MOTIFS = () => ({
  'ami-inscrit': tr('Un ami a créé son compte'),
  'ami-commande': tr('Un ami a passé sa première commande'),
  bienvenue: tr('Bienvenue : votre première commande'),
  'commerce-inscrit': tr('Un commerce invité s’est inscrit'),
  conversion: tr('Bon obtenu'),
});

/** Résumé pour le menu du compte : « 70 points ». */
export function usePoints() {
  const [p, setP] = useState(null);
  useEffect(() => { pointsDuCompte().then(setP).catch(() => {}); }, []);
  return [p, setP];
}

export default function PointsClient() {
  const [p, setP] = usePoints();
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);

  const convertir = async (type) => {
    setMessage(''); setOccupe(true);
    try { setP(await convertirPoints(type)); setMessage(tr('Bon ajouté : vous pourrez l’utiliser à votre prochaine commande.')); } catch (e) { setMessage(e.message || tr('Conversion impossible : réessayez.')); }
    setOccupe(false);
  };
  const copier = async () => { try { await navigator.clipboard.writeText(p.lien); setMessage(tr('Lien copié.')); } catch { setMessage(tr('Copie impossible : utilisez le bouton WhatsApp.')); } };

  if (!p) return <p className="petit muet" role="status">{tr('Chargement…')}</p>;
  const b = p.bareme;
  const manque = (cout) => Math.max(0, cout - p.solde);
  const bons = p.bons || [];

  return (
    <div className="pile">
      <div className="carte points-solde">
        <span className="tres-petit muet">{tr('Mes points')}</span>
        <b className="points-nombre">{p.solde}</b>
        <span className="tres-petit muet">{tr('Convertissez-les en livraison offerte ou en réduction.')}</span>
      </div>

      <div className="carte pile">
        <b>{tr('Inviter mes proches')}</b>
        <p className="petit muet">{tr('Votre code : {0}', [p.code])}</p>
        <div className="grille-2">
          <a className="btn" href={adresseWhatsApp(messageInvitation(p))} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> {tr('Envoyer sur WhatsApp')}</a>
          <button type="button" className="btn secondaire" onClick={copier}>{tr('Copier le lien')}</button>
        </div>
        <button type="button" className="lien petit" onClick={() => partagerTexte({ titre: 'Kaislo', texte: messageInvitation(p), lien: '' })}><Icone nom="partager" taille="sm" /> {tr('Partager avec une application')}</button>
        <p className="tres-petit muet">{tr('{0} ami(s) inscrit(s) · {1} ont commandé · {2} commerce(s) invité(s)', [p.amis.inscrits, p.amis.commandes, p.amis.commerces])}</p>
      </div>

      <div className="carte pile">
        <b>{tr('Utiliser mes points')}</b>
        {[['livraison', b.coutLivraison ?? POINTS_COUT_LIVRAISON], ['reduction', b.coutReduction ?? POINTS_COUT_REDUCTION]].map(([type, cout]) => (
          <div key={type} className="ligne espace points-offre">
            <span><b>{LIBELLES_BON()[type]}</b><br /><span className="tres-petit muet">{tr('{0} points', [cout])}{manque(cout) > 0 ? ' · ' + tr('il vous manque {0}', [manque(cout)]) : ''}</span></span>
            <button type="button" className="btn secondaire" disabled={occupe || manque(cout) > 0} onClick={() => convertir(type)}>{tr('Obtenir')}</button>
          </div>
        ))}
        {message && <p className="petit" role="status">{message}</p>}
      </div>

      {bons.length > 0 && (
        <div className="carte pile">
          <b>{tr('Mes bons')}</b>
          {bons.map((x) => (
            <div key={x.id} className="ligne espace petit">
              <span>{LIBELLES_BON()[x.type]}</span>
              <span className="tres-petit muet">{tr('jusqu’au {0}', [new Date(x.expire).toLocaleDateString()])}</span>
            </div>
          ))}
          <p className="tres-petit muet">{tr('Choisissez votre bon dans le panier, au moment de commander.')}</p>
        </div>
      )}

      <div className="carte pile">
        <b>{tr('Comment gagner des points')}</b>
        <ul className="tres-petit points-liste">
          <li>{tr('Un ami crée son compte avec votre lien : +{0} points', [b.amiInscrit ?? POINTS_AMI_INSCRIT])}</li>
          <li>{tr('Il passe sa première commande : +{0} points pour vous, +{1} pour lui', [b.amiCommande ?? POINTS_AMI_COMMANDE, b.bienvenue ?? POINTS_BIENVENUE])}</li>
          <li>{tr('Un commerce s’inscrit avec votre code : +{0} points', [b.commerce ?? POINTS_COMMERCE])}</li>
        </ul>
        <p className="tres-petit muet">{tr('Un bon dure {0} jours et sert pour une seule commande.', [b.bonJours ?? 60])}</p>
      </div>

      {p.historique.length > 0 && (
        <div className="carte pile">
          <b>{tr('Historique')}</b>
          {p.historique.map((h, i) => (
            <div key={i} className="ligne espace petit">
              <span>{MOTIFS()[h.motif] || h.motif}<br /><span className="tres-petit muet">{new Date(h.le).toLocaleDateString()}</span></span>
              <b style={{ color: h.points > 0 ? 'var(--vert)' : 'inherit' }}>{h.points > 0 ? '+' : ''}{h.points}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
