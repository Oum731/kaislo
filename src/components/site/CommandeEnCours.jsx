'use client';
// ------------------------------------------------------------
// COMMANDE EN COURS (accueil client) : bandeau « Votre commande est en route, arrivée dans environ 12 min » pour les commandes passées depuis cet appareil
// qui ne sont pas terminées. Un toucher ouvre le suivi (étapes, et carte du livreur quand le serveur la propose). Mise à jour toutes les 30 secondes.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { lireCommandesSuivies, etapesCommande } from '@/lib/commandes-client';
import { tr } from '@/lib/i18n';
import { Icone } from '@/components/ui';

const MAX = 3;

export default function CommandeEnCours({ surOuvrir }) {
  const [liste, setListe] = useState([]);
  useEffect(() => {
    let actif = true;
    const charger = () => {
      const commandes = lireCommandesSuivies().slice(0, 5);
      Promise.all(commandes.map((c) => appelApi('GET', '/public/commande-suivi?cle=' + encodeURIComponent(c.cle)).then((r) => ({ cle: c.cle, ...r.commande })).catch(() => null))).then((rs) => {
        if (actif) setListe(rs.filter((r) => r && !['livree', 'annulee'].includes(r.statut)).slice(0, MAX));
      });
    };
    charger();
    const t = setInterval(() => { if (!document.hidden) charger(); }, 30000);
    return () => { actif = false; clearInterval(t); };
  }, []);
  if (!liste.length) return null;
  return (
    <section className="acc-en-cours" aria-label={tr('Commande en cours')}>
      {liste.map((c) => {
        const etape = etapesCommande(c.statut, c.mode).find((e) => e.etat === 'en-cours');
        const eta = c.statut === 'en_route' && c.position?.etaMin ? tr('Arrivée dans environ {0} min', [c.position.etaMin]) : '';
        return (
          <button key={c.cle} type="button" className="acc-en-cours-carte" onClick={() => surOuvrir(c.cle)}>
            <span className="acc-en-cours-icone"><Icone nom={c.statut === 'en_route' ? 'livraison' : 'ventes'} /></span>
            <span className="acc-en-cours-texte"><b>{etape?.libelle || tr('Commande en cours')}</b><span className="tres-petit">{[c.boutique, eta].filter(Boolean).join(' · ')}</span></span>
            <Icone nom="droite" taille="sm" />
          </button>
        );
      })}
    </section>
  );
}
