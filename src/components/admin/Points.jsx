'use client';
// Points d'invitation des clients : points en circulation et ce que Kaislo doit aux commerces pour les bons utilisés (api/lib/points.php).
import { useCallback, useEffect, useState } from 'react';

const prix = (x, d) => `${String(Math.round(x * 100) / 100).replace('.', ',')} ${d}`;

export function VuePoints({ ctx, EnTeteAdmin }) {
  const [d, setD] = useState(null);
  const [message, setMessage] = useState(null);
  const charger = useCallback(async () => setD(await ctx.api('GET', '/admin/points')), [ctx]);
  useEffect(() => { charger().catch((e) => setMessage(e.message)); }, [charger]);
  const regler = async (commerceId) => {
    try { await ctx.api('POST', '/admin/points/regler', { commerceId }); await charger(); setMessage(null); } catch (e) { setMessage(e.message); }
  };
  return (
    <>
      <EnTeteAdmin surTitre="Invitations des clients" titre="Points" />
      <div className="contenu pile" style={{ maxWidth: 760 }}>
        <p className="petit muet">Les bons (livraison offerte, réduction) sont pris en charge par Kaislo : le commerçant est payé comme d’habitude et Kaislo lui rembourse le montant (par exemple en le déduisant de sa commission). Réglez ici, commerce par commerce, une fois le remboursement fait.</p>
        {message && <p className="alerte">{message}</p>}
        {!d ? <p className="muet petit">Chargement…</p> : (
          <>
            <div className="grille-2">
              <div className="carte"><span className="tres-petit muet">Points en circulation</span><br /><b>{d.pointsEnCirculation}</b></div>
              <div className="carte"><span className="tres-petit muet">Bons en attente d’usage</span><br /><b>{d.bonsEnAttente}</b></div>
            </div>
            <p className="tres-petit muet">{d.pointsEmis} points donnés depuis le début. Barème : ami inscrit {d.bareme.amiInscrit} · 1re commande {d.bareme.amiCommande} (ami : {d.bareme.bienvenue}) · commerce {d.bareme.commerce} · livraison offerte {d.bareme.coutLivraison} points · réduction {d.bareme.reductionPourcent} % : {d.bareme.coutReduction} points.</p>
            <h2>À rembourser aux commerces</h2>
            {!d.aRegler.length ? <p className="muet petit">Rien à rembourser : aucun bon utilisé sur une commande livrée, ou tout est réglé.</p> : d.aRegler.map((c) => (
              <div key={c.commerceId} className="carte pile">
                <div className="ligne espace" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <b>{c.nom}</b>
                  <button className="btn petit" onClick={() => regler(c.commerceId)}>Marquer réglé</button>
                </div>
                <p className="petit">{c.commandes} commande(s) · réductions {prix(c.remises, c.devise)} · livraisons offertes {prix(c.fraisOfferts, c.devise)} · <b>total {prix(c.remises + c.fraisOfferts, c.devise)}</b></p>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}
