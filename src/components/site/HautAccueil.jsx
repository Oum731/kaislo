'use client';
// ------------------------------------------------------------
// Milieu de l'en-tête de l'accueil client : recherche (avec le bouton des filtres), panier (pastille du nombre d'articles) et profil.
// Partage son état avec la liste des produits et des boutiques (lib/accueil-etat.js). Le panier et le profil n'apparaissent que si les comptes clients sont actifs.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { Icone } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useCompteClient } from '@/lib/compte-client';
import { livraisonActive } from '@/lib/livraison';
import { useTexteRecherche, demanderOuvertureCompte, useFiltres, nombreFiltres, usePaniers, demanderOuverturePanier } from '@/lib/accueil-etat';
import FiltresAccueil from '@/components/site/FiltresAccueil';
import { useNotifsClient, marquerNotificationsVues, texteNotification } from '@/lib/notifs-client';
import { useHistorique, retirerRecherche, viderHistorique } from '@/lib/historique-client';
import { demanderOuvertureSuivi } from '@/lib/accueil-etat';

export default function HautAccueil() {
  const [texte, fixer] = useTexteRecherche();
  const compte = useCompteClient();
  const filtres = useFiltres();
  const paniers = usePaniers();
  const [comptes, setComptes] = useState(false);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [cloche, setCloche] = useState(false);
  const [rechercheActive, setRechercheActive] = useState(false);
  const { recherches } = useHistorique();
  const { liste: notifs, nonLues } = useNotifsClient();
  const ouvrirCloche = () => { setCloche((o) => !o); marquerNotificationsVues(); };
  useEffect(() => { livraisonActive().then((a) => setComptes(!!a)); }, []);
  const nb = nombreFiltres(filtres);
  const versBoutiques = () => document.getElementById('acc-boutiques')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <>
      <div className="acc-haut">
        <label className="acc-recherche">
          <Icone nom="recherche" />
          <input type="search" value={texte} onFocus={() => setRechercheActive(true)} onBlur={() => setTimeout(() => setRechercheActive(false), 200)} onChange={(e) => fixer(e.target.value)} placeholder={tr('Rechercher')} aria-label={tr('Chercher un produit, une boutique, une ville…')} />
          <button type="button" className={'acc-filtre' + (nb ? ' actif' : '')} onClick={() => setFiltresOuverts(true)} aria-label={tr('Filtres')}><Icone nom="reglages" />{nb > 0 && <i className="acc-pastille">{nb}</i>}</button>
        </label>
        {comptes && (
          <button type="button" className="acc-rond" onClick={() => (paniers.slug ? demanderOuverturePanier(paniers.slug) : versBoutiques())} aria-label={tr('Mon panier')}>
            <Icone nom="caisse" />{paniers.n > 0 && <i className="acc-pastille">{paniers.n}</i>}
          </button>
        )}
        {comptes && (
          <button type="button" className="acc-rond" onClick={ouvrirCloche} aria-label={tr('Notifications')} aria-expanded={cloche}>
            <Icone nom="cloche" />{nonLues > 0 && !cloche && <i className="acc-pastille">{nonLues}</i>}
          </button>
        )}
        {comptes && (
          <button type="button" className="acc-compte" onClick={demanderOuvertureCompte} aria-label={tr('Mon compte')}>
            {compte ? <span>{(compte.client.nom || '?').trim().charAt(0).toUpperCase()}</span> : <Icone nom="utilisateur" />}
          </button>
        )}
      </div>
      {rechercheActive && !texte && recherches.length > 0 && (
        <div className="acc-notifs acc-recents" role="listbox" aria-label={tr('Recherches récentes')}>
          <div className="ligne espace"><b>{tr('Recherches récentes')}</b><button type="button" className="lien petit" onMouseDown={(e) => e.preventDefault()} onClick={() => viderHistorique('recherches')}>{tr('Effacer')}</button></div>
          {recherches.slice(0, 6).map((r) => (
            <div key={r.q} className="acc-recent">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => fixer(r.q)}><Icone nom="horloge" taille="sm" /> {r.q}</button>
              <button type="button" aria-label={tr('Retirer cette recherche')} onMouseDown={(e) => e.preventDefault()} onClick={() => retirerRecherche(r.q)}>×</button>
            </div>
          ))}
        </div>
      )}
      {cloche && (
        <>
          <div className="acc-voile-leger" onClick={() => setCloche(false)} aria-hidden="true" />
          <div className="acc-notifs" role="dialog" aria-label={tr('Notifications')}>
            <b>{tr('Notifications')}</b>
            {!notifs.length && <p className="tres-petit muet">{tr('Aucune notification pour le moment. Vous serez prévenu ici de l’avancement de vos commandes.')}</p>}
            {notifs.map((o) => (
              <button key={o.cle} type="button" className="acc-notif" onClick={() => { setCloche(false); demanderOuvertureSuivi(o.cle); }}>
                <span className="acc-commande-icone"><Icone nom="ventes" /></span>
                <span className="petit">{texteNotification(o)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {filtresOuverts && <FiltresAccueil surFermer={() => setFiltresOuverts(false)} />}
    </>
  );
}
