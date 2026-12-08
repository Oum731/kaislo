'use client';
// Barre de navigation du bas, visible sur tous les écrans de l'application client (accueil, boutique, compte, suivi) : Accueil, Boutiques, Commandes (au centre, en relief), Promos, Compte.
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function NavClient({ actif, comptes, nbCommandes = 0, surAccueil, surBoutiques, surCommandes, surPromos, surCompte }) {
  const onglet = (id, icone, libelle, action, extra = null) => (
    <button type="button" className={actif === id ? 'actif' : ''} aria-current={actif === id ? 'page' : undefined} onClick={action}><Icone nom={icone} />{extra}<span>{libelle}</span></button>
  );
  return (
    <nav className={'acc-nav' + (comptes ? '' : ' acc-nav-court')} aria-label={tr('Navigation')}>
      {onglet('accueil', 'maison', tr('Accueil'), surAccueil)}
      {onglet('boutiques', 'produits', tr('Boutiques'), surBoutiques)}
      {comptes && (
        <button type="button" className={'acc-nav-centre' + (actif === 'commandes' ? ' actif' : '')} aria-current={actif === 'commandes' ? 'page' : undefined} onClick={surCommandes}>
          <span className="acc-nav-bulle"><Icone nom="ventes" />{nbCommandes > 0 && <i className="acc-pastille">{nbCommandes}</i>}</span><span>{tr('Commandes')}</span>
        </button>
      )}
      {onglet('promos', 'remise', tr('Promos'), surPromos)}
      {comptes && onglet('compte', 'utilisateur', tr('Compte'), surCompte)}
    </nav>
  );
}
