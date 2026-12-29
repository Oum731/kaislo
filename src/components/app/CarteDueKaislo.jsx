'use client';
// ------------------------------------------------------------
// CE QUE LE RESTAURANT DOIT À KAISLO (accueil du gérant, formule commission) : le montant à régler, le nombre de commandes du mois
// (trouvées grâce à Kaislo ou venues de son propre lien) et les mois terminés pas encore réglés. Se met à jour tout seul.
// Les montants viennent du serveur (GET /api/commissions) ; rien n'est calculé ici.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { appelApi } from '@/lib/api';
import { estServeur } from '@/lib/donnees/synchro';
import { useEnDirect } from '@/lib/rafraichir';
import { tr } from '@/lib/i18n';

export default function CarteDueKaislo() {
  const s = useKaislo();
  const [solde, setSolde] = useState(null);
  const actif = s.d.commerce.abonnement?.modele === 'commission' && estServeur(s.d) && !s.estDemoActuel() && s.estGerant();
  const charger = () => { if (actif) appelApi('GET', '/commissions', null, s.jetonServeur()).then((r) => setSolde(r.solde)).catch(() => {}); };
  useEffect(charger, [actif]); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(charger, 30000);
  if (!actif || !solde || !solde.moisCourant) return null;
  const m = solde.moisCourant;
  const anterieurs = solde.anterieursNonRegles;
  return (
    <div className="carte pile" style={{ maxWidth: 720 }}>
      <div className="ligne espace">
        <h3>{tr('Ce que vous devez à Kaislo')}</h3>
        <b style={{ fontSize: '1.3rem' }}>{s.prix(solde.du)}</b>
      </div>
      <p className="petit">
        {m.nbCommandes > 0
          ? tr('Ce mois-ci : {0} commande(s) · {1} trouvée(s) grâce à Kaislo, {2} de vos clients directs · {3}', [m.nbCommandes, m.nbAccueil, m.nbDirect, s.prix(m.net ?? m.total)])
          : tr('Aucune commande livrée ce mois-ci : vous ne devez rien pour le moment.')}
      </p>
      {anterieurs.map((a) => (
        <p key={a.mois} className="petit"><span className="badge safran">{tr('À régler')}</span> {a.mois} · {tr('{0} commande(s)', [a.nbCommandes])} · <b>{s.prix(a.total)}</b></p>
      ))}
      <p className="tres-petit muet">{tr('Le mois en cours se règle le mois suivant : l’équipe Kaislo vous écrit. Une commande remboursée ou annulée n’est jamais comptée.')}</p>
      <button className="btn secondaire petit" onClick={() => s.allerA('reglages')}>{tr('Voir le détail')}</button>
    </div>
  );
}
