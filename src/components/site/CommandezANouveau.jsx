'use client';
// ------------------------------------------------------------
// « COMMANDEZ À NOUVEAU » (accueil client) : les dernières commandes livrées depuis cet appareil, aux prix et à la disponibilité d'aujourd'hui.
// Un geste remet les articles dans le panier de la boutique et l'ouvre. Rien n'est envoyé au commerçant avant la validation du panier.
// Les commandes viennent de la liste gardée dans l'appareil (lib/commandes-client.js) : aucune donnée de plus n'est conservée.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { formatPrix } from '@/lib/utils/format';
import { cleLignePanier } from '@/lib/donnees/boutique';
import { signalerPanier } from '@/lib/accueil-etat';
import { lireCommandesSuivies } from '@/lib/commandes-client';
import { tr } from '@/lib/i18n';
import { Icone } from '@/components/ui';

const MAX_CARTES = 3;

/** Met les lignes dans le panier de la boutique (elles remplacent l'ancien contenu : le client voit exactement ce qu'il recommande). */
export function remplirPanier(slug, lignes) {
  const panier = lignes.map((l) => ({ cle: cleLignePanier(l.produitId, l.optionIds), produitId: l.produitId, nom: l.nom, options: l.options, optionIds: l.optionIds, quantite: l.quantite, minimum: 1, prixUnitaire: l.prixUnitaire }));
  try { localStorage.setItem('kaislo-panier-' + slug, JSON.stringify(panier)); } catch { /* panier non gardé : la boutique s'ouvre vide */ }
  signalerPanier(slug);
}

export default function CommandezANouveau({ surOuvrir }) {
  const [cartes, setCartes] = useState([]);
  useEffect(() => {
    let actif = true;
    const commandes = lireCommandesSuivies().slice(0, 6);
    Promise.all(commandes.map((c) => appelApi('GET', '/public/commande-suivi/recommander?cle=' + encodeURIComponent(c.cle)).catch(() => null))).then((reponses) => {
      if (!actif) return;
      const vues = new Set();
      const liste = [];
      for (const r of reponses) {
        if (!r?.recommandable || vues.has(r.slug)) continue; // une carte par boutique : la plus récente
        vues.add(r.slug);
        liste.push(r);
        if (liste.length >= MAX_CARTES) break;
      }
      setCartes(liste);
    });
    return () => { actif = false; };
  }, []);
  if (!cartes.length) return null;
  return (
    <section className="acc-section" aria-labelledby="acc-rec-titre">
      <h2 id="acc-rec-titre">{tr('Commandez à nouveau')}</h2>
      <div className="acc-defile">
        {cartes.map((c) => {
          const total = c.lignes.reduce((n, l) => n + l.prixUnitaire * l.quantite, 0);
          return (
            <button key={c.slug} type="button" className="acc-recommander" onClick={() => { remplirPanier(c.slug, c.lignes); surOuvrir(c.slug); }}>
              <b className="tronque">{c.boutique}</b>
              <span className="tres-petit">{c.lignes.slice(0, 3).map((l) => l.quantite + ' × ' + l.nom).join(' · ')}{c.lignes.length > 3 ? ' …' : ''}</span>
              {c.indisponibles.length > 0 && <span className="tres-petit muet">{tr('{0} article(s) plus disponible(s)', [c.indisponibles.length])}</span>}
              <span className="acc-recommander-bas"><b>{formatPrix(total, c.devise)}</b><span className="acc-recommander-go">{tr('Recommander')} <Icone nom="droite" taille="sm" /></span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
