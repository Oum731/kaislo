'use client';
// ------------------------------------------------------------
// Milieu de l'en-tête de l'accueil client : la barre de recherche et l'icône de profil (ouvre le compte). Partage son état avec la liste
// des produits et des boutiques (lib/accueil-etat.js). L'icône n'apparaît que si les comptes clients sont actifs.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useCompteClient } from '@/lib/compte-client';
import { livraisonActive } from '@/lib/livraison';
import { useTexteRecherche, demanderOuvertureCompte } from '@/lib/accueil-etat';

export default function HautAccueil() {
  const [texte, fixer] = useTexteRecherche();
  const compte = useCompteClient();
  const [comptes, setComptes] = useState(false);
  useEffect(() => { livraisonActive().then((a) => setComptes(!!a)); }, []);
  return (
    <div className="acc-haut">
      <label className="acc-recherche">
        <Icone nom="recherche" />
        <input type="search" value={texte} onChange={(e) => fixer(e.target.value)} placeholder={tr('Produit, boutique, ville…')} aria-label={tr('Chercher un produit, une boutique, une ville…')} />
      </label>
      {comptes && (
        <button type="button" className="acc-compte" onClick={demanderOuvertureCompte} aria-label={tr('Mon compte')}>
          {compte ? <span>{(compte.client.nom || '?').trim().charAt(0).toUpperCase()}</span> : <Icone nom="utilisateur" />}
        </button>
      )}
    </div>
  );
}
