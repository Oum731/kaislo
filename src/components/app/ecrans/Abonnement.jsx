'use client';
// ------------------------------------------------------------
// ABONNEMENT DU COMMERCE (Réglages → Profil) : formule du métier, postes,
// prix au mois et à l'année (2 mois offerts), tarif fondateur.
// Commerce en ligne : tarif calculé par le serveur. Démo / sans serveur : grille par défaut.
// ------------------------------------------------------------
import { COMMISSION, tauxAccueil, tauxDirect } from '@/lib/donnees/commission';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { etatAbonnement, LIBELLES_STATUT, DUREE_ESSAI_JOURS } from '@/lib/donnees/abonnement';
import { FORMULES, formuleDuType, prixAbonnement, REGLES_TARIFS } from '@/lib/donnees/tarifs';
import { postesDe } from '@/lib/donnees/postes';
import { formatDate } from '@/lib/utils/format';
import { ListeFactures } from '../feuilles/FeuilleFactures';
import { estServeur } from '@/lib/donnees/synchro';
import { Icone } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { tr } from '@/lib/i18n';

// Tarif du commerce : { nom, postes, parMois, annuel, prixPoste, fondateur }
export function tarifDuCommerce(d) {
  if (d?.commerce?.tarif) return d.commerce.tarif;
  if (!d?.commerce) return null;
  const formule = FORMULES.find((f) => f.id === d.commerce.abonnement?.offre) || formuleDuType(d.commerce.type);
  const postes = postesDe(d).length;
  const devise = d.commerce.devise;
  const euro = devise !== 'EUR' && formule.prix.EUR > 0
    ? { parMois: prixAbonnement({ formule, devise: 'EUR', postes }).parMois, annuel: prixAbonnement({ formule, devise: 'EUR', postes, mois: 12 }).total }
    : null;
  return {
    nom: tr(formule.nom), postes, fondateur: false, devise,
    parMois: prixAbonnement({ formule, devise, postes }).parMois,
    annuel: prixAbonnement({ formule, devise, postes, mois: 12 }).total,
    prixPoste: formule.prixPoste[devise] ?? 0,
    ...(euro ? { euro } : {}),
  };
}

// Modèle « commission » : le relevé du mois (à la place de l'abonnement)
function ReleveCommissions() {
  const s = useKaislo();
  const [mois, setMois] = useState(new Date().toISOString().slice(0, 7));
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    setErreur('');
    appelApi('GET', '/commissions?mois=' + mois, null, s.jetonServeur()).then(setR).catch((e) => setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message));
  }, [mois]); // eslint-disable-line react-hooks/exhaustive-deps
  const decaler = (n) => { const [a, m] = mois.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); setMois(d.toISOString().slice(0, 7)); };
  const releve = r?.releve;
  const prix = (x) => s.prix(x);
  return (
    <div className="pile">
      <div className="carte pile abo-etat">
        <p className="petit muet">{tr('Formule commission')}</p>
        <h3>{tr('Pas d’abonnement : vous payez seulement quand vous vendez')}</h3>
        <p className="petit">{r ? tr('Kaislo prélève {0} % sur les commandes trouvées grâce à Kaislo et {1} % sur celles de vos propres clients (lien direct), hors frais de livraison. La caisse et le stock restent sans frais.', [String(r.taux.accueil).replace('.', ','), String(r.taux.direct).replace('.', ',')]) : ''}</p>
      </div>
      <div className="carte pile">
        <div className="ligne espace">
          <button className="btn secondaire petit" onClick={() => decaler(-1)} aria-label={tr('Mois précédent')}>‹</button>
          <b>{mois}</b>
          <button className="btn secondaire petit" onClick={() => decaler(1)} aria-label={tr('Mois suivant')} disabled={mois >= new Date().toISOString().slice(0, 7)}>›</button>
        </div>
        {erreur && <p className="alerte">{erreur}</p>}
        {releve && (
          <>
            <div className="ligne espace"><span>{tr('Clients venus par Kaislo')}</span><b>{prix(releve.accueil)}</b></div>
            <div className="ligne espace"><span>{tr('Vos clients directs')}</span><b>{prix(releve.directApresPlafond)}</b></div>
            {releve.plafond !== null && releve.direct > releve.plafond && <p className="tres-petit muet">{tr('Plafond du mois atteint : {0} au lieu de {1}.', [prix(releve.plafond), prix(releve.direct)])}</p>}
            <div className="ligne espace"><b>{tr('Commission du mois')}</b><b>{prix(releve.total)}</b></div>
            {releve.pointsDeduits > 0 && (
              <>
                <div className="ligne espace"><span>{tr('Bons de points de vos clients, pris en charge par Kaislo')}</span><b>− {prix(releve.pointsDeduits)}</b></div>
                <div className="ligne espace"><b>{tr('À régler')}</b><b>{prix(Math.max(0, releve.net))}</b></div>
                {releve.net < 0 && <p className="tres-petit muet">{tr('Kaislo vous doit {0} : l’équipe vous écrit pour le régler.', [prix(-releve.net)])}</p>}
              </>
            )}
            <p className={releve.regleLe ? 'info-verte petit' : 'tres-petit muet'}>{releve.regleLe ? tr('Réglée le {0}. Merci !', [formatDate(releve.regleLe)]) : releve.net > 0 ? tr('À régler à Kaislo le mois suivant. L’équipe vous écrit pour le paiement.') : tr('Aucune commission ce mois-ci.')}</p>
            {releve.lignes.length > 0 && (
              <div className="pile">
                {releve.lignes.map((l) => (
                  <div key={l.numero} className="ligne espace petit">
                    <span>{tr('Commande n° {0}', [l.numero])} · {l.origine === 'direct' ? tr('direct') : tr('Kaislo')} · {String(l.taux).replace('.', ',')} %</span>
                    <span className={l.remboursee ? 'muet' : ''}>{l.remboursee ? tr('remboursée') : prix(l.commission)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <CommentCaSePasse />
      <p className="tres-petit muet">{tr('Une question sur la commission ? Bouton « Discuter avec nous » ou écran Aide.')}</p>
    </div>
  );
}

/** Un restaurant (café, bar, maquis) est à la commission : pas de prix d'abonnement, sauf s'il a déjà payé une période d'abonnement. */
export function sansAbonnement(commerce) {
  const ab = commerce?.abonnement;
  return TYPES_RESTAURATION.includes(commerce?.type) && !(ab?.statut === 'actif' && ab?.modele !== 'commission');
}

// Démo ou commerce pas encore relié au serveur : un restaurant voit la commission (jamais un prix d'abonnement)
function CommissionExplication() {
  return (
    <div className="pile">
      <div className="carte pile abo-etat">
        <p className="petit muet">{tr('Formule commission')}</p>
        <h3>{tr('Pas d’abonnement : vous payez seulement quand vous vendez')}</h3>
        <p className="petit">{tr('Kaislo prélève {0} % sur les commandes trouvées grâce à Kaislo et {1} % sur celles de vos propres clients (lien direct), hors frais de livraison. La caisse et le stock restent sans frais.', [tauxAccueil, tauxDirect])}</p>
      </div>
      <CommentCaSePasse />
    </div>
  );
}

function CommentCaSePasse() {
  return (
    <div className="carte pile">
      <b>{tr('Comment ça se passe')}</b>
      <p className="petit">{tr('1. Vos {0} premiers jours : aucune commission.', [COMMISSION.joursSansCommission])}</p>
      <p className="petit">{tr('2. Ensuite, chaque commande livrée ou retirée qui passe par Kaislo porte une commission : {0} % si le client vient de l’accueil de Kaislo, {1} % s’il vient de votre lien direct ou de votre code QR.', [tauxAccueil, tauxDirect])}</p>
      <p className="petit">{tr('3. Les frais de livraison ne portent pas de commission, et une commande remboursée n’en porte aucune.')}</p>
      <p className="petit">{tr('4. Chaque mois, le relevé ci-dessus liste la commission commande par commande. Vous la réglez à Kaislo le mois suivant : l’équipe vous écrit. Kaislo ne touche jamais l’argent de vos clients.')}</p>
    </div>
  );
}

export default function AbonnementCommerce() {
  const s = useKaislo();
  const ab = s.d.commerce.abonnement;
  const modele = ab?.modele;
  if (modele === 'commission' && estServeur(s.d) && !s.estDemoActuel()) return <ReleveCommissions />;
  // Un restaurant qui a déjà payé sa période d'abonnement la voit jusqu'au bout ; les autres ne voient que la commission
  if (sansAbonnement(s.d.commerce)) return <CommissionExplication />;
  return <AbonnementClassique />;
}

function AbonnementClassique() {
  const s = useKaislo();
  const [attente, setAttente] = useState(false);
  const ab = s.d.commerce.abonnement;
  const etat = etatAbonnement(ab);
  const tarif = tarifDuCommerce(s.d);
  const gerant = s.estGerant() && estServeur(s.d) && !s.estDemoActuel();
  const signale = !!ab?.paiementDeclareLe;
  const expire = etat.statut === 'expire';
  const provisoire = !!ab?.provisoire;
  const classe = { essai: 'safran', actif: '', expire: 'rouge', suspendu: 'rouge' }[etat.statut];
  // Une seule action principale, selon l'état : activer (essai ou terminé), payer (délai en cours ou dépassé), payer à l'avance (abonnement en cours)
  const peutActiver = etat.statut === 'essai' || (expire && !provisoire);
  const activer = async () => {
    if (etat.statut === 'essai') return s.ouvrir('virement'); // l'essai est encore en cours : on paie directement, sans délai provisoire
    setAttente(true);
    const err = await s.activerAbonnement();
    setAttente(false);
    if (err) s.message(err, 'erreur');
  };
  let action = null;
  if (gerant && !signale && etat.statut !== 'suspendu') {
    if (peutActiver) action = [tr('Activer mon abonnement'), activer, attente];
    else if (provisoire) action = [tr('Payer maintenant'), () => s.ouvrir('virement'), false];
  }
  const parcours = etat.statut === 'essai' && etat.joursRestants != null ? Math.max(0, Math.min(100, (etat.joursRestants / DUREE_ESSAI_JOURS) * 100)) : null;
  return (
    <div className="pile">
      <div className="carte pile abo-etat">
        <div className="ligne espace">
          <div>
            <p className="petit muet">{tarif?.nom || 'Kaislo'}</p>
            <h3 style={{ marginTop: 2 }}>
              {etat.statut === 'essai' && tr('Essai gratuit : encore {0} jour{1}', [etat.joursRestants, etat.joursRestants > 1 ? 's' : ''])}
              {etat.statut === 'actif' && !provisoire && tr('Abonnement en cours')}
              {etat.statut === 'actif' && provisoire && tr('Abonnement activé, à payer')}
              {expire && tr('Abonnement terminé')}
              {etat.statut === 'suspendu' && tr('Abonnement suspendu')}
            </h3>
            {etat.fin && (
              <p className="petit muet">
                {expire ? tr('Terminé le ') : etat.statut === 'essai' ? tr('Essai gratuit jusqu’au ') : provisoire ? tr('À payer avant le ') : tr('Prochaine échéance le ')}
                {formatDate(etat.fin)}{etat.joursRestants > 0 && etat.statut !== 'essai' ? ' (' + etat.joursRestants + ' j)' : ''}
              </p>
            )}
          </div>
          <span className={`badge ${classe}`}>{tr(LIBELLES_STATUT[etat.statut])}</span>
        </div>
        {parcours !== null && <div className="jauge" role="img" aria-label={tr('Jours d’essai restants')}><div style={{ width: parcours + '%' }} /></div>}
        {signale && <p className="astuce petit">{tr('Paiement signalé le {0} : l’équipe Kaislo le vérifie. Votre abonnement est prolongé dès sa réception.', [formatDate(ab.paiementDeclareLe)])}</p>}
        {!signale && provisoire && etat.statut !== 'suspendu' && (
          <p className={expire ? 'alerte petit' : 'astuce petit'}>
            {expire
              ? tr('Abonnement non payé : rapports, exports, nouveaux articles et vendeurs et validation des commandes sont suspendus jusqu’au paiement. La caisse reste utilisable.')
              : tr('Activation provisoire : payez avant le {0}, sinon certaines fonctions seront suspendues.', [formatDate(etat.fin)])}
          </p>
        )}
        {!signale && expire && !provisoire && <p className="alerte petit">{tr('Votre essai est terminé. Activez votre abonnement : vous avez quelques jours pour payer, la caisse reste utilisable.')}</p>}
        {action && <button className="btn grand bloc" disabled={action[2]} onClick={action[1]}>{action[0]}</button>}
        {gerant && !action && !signale && etat.statut === 'actif' && !provisoire && (
          <button className="btn secondaire bloc" onClick={() => s.ouvrir('virement')}><Icone nom="billet" /> {tr('Payer à l’avance')}</button>
        )}
      </div>

      {tarif && (
        <div className="carte pile abo-prix">
          <p className="petit muet">{tr('Votre prix')}</p>
          <div className="grille-2">
            <div>
              <b className="abo-montant">{s.prix(tarif.parMois)}</b>
              <p className="tres-petit muet">{tr('par mois')}</p>
              {tarif.euro && <p className="tres-petit muet">{tr('ou {0} € en euros (virement)', [Math.round(tarif.euro.parMois)])}</p>}
            </div>
            <div>
              <b className="abo-montant">{s.prix(tarif.annuel)}</b>
              <p className="tres-petit muet">{tr('par an, {0} mois offerts', [REGLES_TARIFS.moisOffertsAnnuel])}</p>
              {tarif.euro && <p className="tres-petit muet">{tr('ou {0} € en euros (virement)', [Math.round(tarif.euro.annuel)])}</p>}
            </div>
          </div>
          <p className="tres-petit muet">{tr('{0} poste{1}{2}', [tarif.postes, tarif.postes > 1 ? 's' : '', tarif.postes > 1 ? ' (1 inclus + ' + (tarif.postes - 1) + ' × ' + s.prix(tarif.prixPoste) + ')' : ' inclus, 5 vendeurs'])}</p>
          {tarif.parrain && tarif.parMoisCatalogue > tarif.parMois && (
            <p className="info-verte petit">{tr('Code parrain : remise de {0} % sur l’abonnement (prix catalogue : {1} par mois).', [Math.round((1 - tarif.parMois / tarif.parMoisCatalogue) * 100), s.prix(tarif.parMoisCatalogue)])}</p>
          )}
          {tarif.fondateur && <p className="info-verte petit">{tr('Tarif fondateur : remise à vie déjà appliquée. Merci de faire partie des premiers !')}</p>}
          <p className="tres-petit muet">{tr('Paiement par Orange Money, Wave, MTN MoMo (selon votre pays) ou virement. Un reçu et une facture sont envoyés à chaque paiement.')}</p>
        </div>
      )}

      {(estServeur(s.d) || s.estDemoActuel()) && s.estGerant() && (
        <button className="btn secondaire bloc" onClick={() => s.ouvrir('commerces')}>{(s.estDemoActuel() ? s.commercesDemo.length + 1 : s.commercesGerant().length) > 1 ? tr('Mes {0} commerces et le total à payer', [s.estDemoActuel() ? s.commercesDemo.length + 1 : s.commercesGerant().length]) : tr('Ajouter un autre commerce (autre activité)')}</button>
      )}
      <p className="tres-petit muet">{tr('Une question sur votre abonnement ? Bouton « Discuter avec nous » ou écran Aide.')}</p>
      {gerant && <MesFactures />}
    </div>
  );
}

// Factures d'abonnement émises par Kaislo (une par paiement), en PDF
function MesFactures() {
  return (
    <div className="carte pile">
      <b>{tr('Mes factures')}</b>
      <ListeFactures />
    </div>
  );
}
