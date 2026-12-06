'use client';
// ------------------------------------------------------------
// ACCUEIL PAR PROXIMITÉ : les produits et les boutiques autour du client, de la plus proche à la plus lointaine.
// Aucune boutique n'a d'adresse propre à partager : un clic ouvre la boutique dans cette page.
// La position (demandée à l'arrivée) sert seulement à classer : elle est arrondie (≈ 100 m), gardée dans l'appareil du visiteur
// et envoyée au serveur dans le corps de la demande, sans être conservée.
// ------------------------------------------------------------
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { appelApi } from '@/lib/api';
import { Icone } from '@/components/ui';
import { chemin } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { PAYS } from '@/lib/donnees/modeles';
import { NoteMoyenne } from '@/components/site/NoteMoyenne';
import { trouverPays, choisirPays, lirePaysChoisi, paysDePosition } from '@/lib/pays-visiteur';
import { CATEGORIES_ANNUAIRE, categorieAnnuaire } from '@/lib/donnees/boutique';
import { tr, tt, localeIntl } from '@/lib/i18n';
import Boutique from '@/components/site/Boutique';
import CompteClient from '@/components/site/CompteClient';
import { useCompteClient, actualiserCompte, lireCompte as lireCompteLocal } from '@/lib/compte-client';
import { slugSeo, adresseDecouvrir, lireAdresseDecouvrir } from '@/lib/donnees/seo';
import SuiviCommande from '@/components/site/SuiviCommande';
import { livraisonActive } from '@/lib/livraison';
import { lireCommandesSuivies, oublierCommande } from '@/lib/commandes-client';

const CLE_POSITION = 'kaislo-position';
const arrondi = (n) => Math.round(n * 1000) / 1000;
const lirePosition = () => {
  try {
    const p = JSON.parse(localStorage.getItem(CLE_POSITION));
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null;
  } catch { return null; }
};
const garderPosition = (p) => { try { if (p) localStorage.setItem(CLE_POSITION, JSON.stringify(p)); else localStorage.removeItem(CLE_POSITION); } catch { /* stockage bloqué */ } };

const distance = (km) => (km === null || km === undefined ? '' : km < 0.1 ? tr('à moins de 100 m') : tr('à {0} km', [km.toLocaleString(localeIntl(), { maximumFractionDigits: 1 })]));
const logo = (b) => (b.logo ? chemin(b.logo.startsWith('/') ? b.logo : '/api/public/boutique-image?b=' + encodeURIComponent(b.slug) + '&i=' + encodeURIComponent(b.logo)) : null);
const photo = (b, e) => (e.image ? chemin('/api/public/boutique-image?b=' + encodeURIComponent(b.slug) + '&i=' + encodeURIComponent(e.image)) : null);
const initiale = (t) => (t || '?').trim().charAt(0).toUpperCase();

function Vignette({ b, e }) {
  return (
    <div className="annuaire-vignette">
      {photo(b, e) ? <img src={photo(b, e)} alt={e.nom} loading="lazy" /> : <span aria-hidden="true">{e.emoji || initiale(e.nom)}</span>}
    </div>
  );
}

function CarteBoutique({ b, ouvrir }) {
  const lieu = [b.quartier, b.ville].filter(Boolean).join(', ');
  return (
    <button type="button" className="annuaire-carte decouverte-carte" onClick={() => ouvrir(b.slug)}>
      <div className="annuaire-entete">
        {logo(b) ? <img className="annuaire-logo" src={logo(b)} alt="" width="44" height="44" loading="lazy" /> : <span className="annuaire-logo annuaire-initiale" aria-hidden="true">{initiale(b.nom)}</span>}
        <div className="annuaire-identite">
          <b>{b.nom}</b>
          <span className="petit muet">{[distance(b.distanceKm), lieu].filter(Boolean).join(' · ')}</span>
          {b.note && <NoteMoyenne note={b.note} />}
        </div>
      </div>
      <div className="annuaire-exemples">
        {b.exemples.map((e, i) => (
          <div key={i} className="annuaire-exemple">
            <Vignette b={b} e={e} />
            <span className="tres-petit annuaire-nom">{e.nom}</span>
            <b className="tres-petit">{formatPrix(e.promo ?? e.prix, b.devise)}</b>
          </div>
        ))}
      </div>
      <span className="guide-lire">{tr('{0} article(s)', [b.nbArticles])} · {tr('Voir la boutique →')}</span>
    </button>
  );
}

// Pays du visiteur : détecté tout seul (position, adresse IP, fuseau), affiché en petit ; « Changer » ouvre la liste
function LieuVisiteur({ pays, disponibles, changer, ouvertDebut = false }) {
  const [ouvert, setOuvert] = useState(ouvertDebut);
  const actuel = PAYS.find((p) => p.id === pays);
  const connu = actuel && actuel.id !== 'XX';
  return (
    <p className="decouverte-lieu petit muet">
      {connu ? <><Icone nom="pin" taille="sm" style={{ verticalAlign: '-3px' }} /> {tt(actuel.nom)}{' · '}</> : <>{tr('Pays non détecté')}{' · '}</>}
      {ouvert ? (
        <select className="decouverte-lieu-liste" autoFocus value={connu ? pays : ''} aria-label={tr('Changer de pays')} onChange={(e) => { if (e.target.value) { changer(e.target.value); setOuvert(false); } }} onBlur={() => connu && setOuvert(false)}>
          <option value="">—</option>
          {PAYS.filter((p) => p.id !== 'XX').map((p) => <option key={p.id} value={p.id}>{tt(p.nom)}{disponibles.includes(p.id) ? ' ●' : ''}</option>)}
        </select>
      ) : <button type="button" className="lien" onClick={() => setOuvert(true)}>{connu ? tr('Changer') : tr('Choisir mon pays')}</button>}
    </p>
  );
}

export default function Decouverte() {
  const [pays, setPays] = useState(null); // pays du visiteur : choisi, sinon déduit (fuseau, puis adresse IP), 'XX' si inconnu
  const [position, setPosition] = useState(null);
  const [message, setMessage] = useState('');
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useState('');
  const [rayon, setRayon] = useState('');
  const [ouverte, setOuverte] = useState('');
  const [origine, setOrigine] = useState('accueil'); // 'direct' : le client est venu par le lien direct d'un commerçant (kaislo.com/?b=nom)
  const [commandes, setCommandes] = useState([]); // commandes passées depuis cet appareil (commande dans Kaislo, quand le chantier est activé)
  const [suivie, setSuivie] = useState('');
  const [compteOuvert, setCompteOuvert] = useState(false);
  const [comptes, setComptes] = useState(false); // comptes clients disponibles (même interrupteur que la commande dans Kaislo)
  const compte = useCompteClient();
  useEffect(() => { livraisonActive().then((a) => { setComptes(!!a); if (a && lireCompteLocal()) actualiserCompte().catch(() => {}); }); }, []);
  // Ouvre une boutique depuis l'accueil (client venu par Kaislo) ; le lien direct d'un commerçant est traité à part
  const ouvrirBoutique = (slug) => { setOrigine('accueil'); setCompteOuvert(false); setOuverte(slug); };
  useEffect(() => { livraisonActive().then((a) => { if (a) setCommandes(lireCommandesSuivies()); }); }, []);

  // Page « Découvrir » (kaislo.com/decouvrir/ma/casablanca/poulet-braise/) : le pays, la ville et le produit demandés filtrent l'accueil ; ?q=… remplit la recherche
  const [cible, setCible] = useState(null); // { pays, ville, produit } (adresses lisibles)
  useEffect(() => {
    const c = lireAdresseDecouvrir(window.location.pathname);
    const q = (new URLSearchParams(window.location.search).get('q') || '').slice(0, 80);
    document.getElementById('seo-decouvrir')?.remove(); // contenu en HTML simple ajouté par le serveur pour Google : l'accueil prend le relais
    if (q) setTexte(q);
    if (c) { setCible(c); choisirPays(c.pays); setPays(c.pays); } else trouverPays(setPays);
    setPosition(lirePosition());
  }, []);

  const localiser = (silencieux = false) => {
    if (!navigator.geolocation) return silencieux ? undefined : setMessage(tr('La localisation n’est pas disponible sur cet appareil.'));
    if (!silencieux) setMessage(tr('Recherche de votre position…'));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: arrondi(p.coords.latitude), lng: arrondi(p.coords.longitude) };
        garderPosition(pos);
        setPosition(pos);
        setMessage('');
      },
      () => setMessage(silencieux ? '' : tr('Position refusée ou introuvable : autorisez la localisation, ou choisissez votre pays.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };
  // Position autorisée : elle donne le pays le plus sûr (sauf si le visiteur en a choisi un lui-même)
  useEffect(() => {
    if (!position || lirePaysChoisi() || cible) return;
    paysDePosition(position.lat, position.lng).then((p) => { if (p && p !== 'XX') setPays(p); });
  }, [position]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lien direct d'un commerçant (kaislo.com/?b=nom-du-commerce) : la boutique s'ouvre tout de suite ; la commande est comptée « client direct »
  useEffect(() => {
    const b = (new URLSearchParams(window.location.search).get('b') || '').toLowerCase();
    if (/^[a-z0-9-]{3,60}$/.test(b)) { setOrigine('direct'); setOuverte(b); }
  }, []);
  // Position demandée à l'arrivée (une seule fois) ; refusée, le pays déduit suffit et les boutiques restent affichées sans distance
  useEffect(() => { if (!lirePosition()) localiser(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pays) return undefined;
    let actif = true;
    setErreur('');
    // 'ZZ' : pays inconnu (aucune boutique, seulement la liste des pays disponibles)
    appelApi('POST', '/public/boutiques', { pays: pays === 'XX' ? 'ZZ' : pays, ...(position || {}) })
      .then((r) => { if (actif) { setDonnees(r); setRayon(''); } })
      .catch((e) => actif && setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : tr('Les boutiques n’ont pas pu se charger : réessayez dans un instant.')));
    return () => { actif = false; };
  }, [pays, position]);

  // Boutique ouverte dans la page : le bouton Retour du téléphone la ferme
  useEffect(() => {
    if (!ouverte) return undefined;
    window.history.pushState({ boutique: true }, '');
    const fermer = () => setOuverte('');
    window.addEventListener('popstate', fermer);
    return () => window.removeEventListener('popstate', fermer);
  }, [ouverte]);
  const fermer = () => { if (window.history.state?.boutique) window.history.back(); else setOuverte(''); };

  const boutiques = donnees?.boutiques || [];
  const normalise = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const filtrees = useMemo(() => {
    const q = normalise(texte).trim();
    return boutiques.filter((b) => {
      if (cible?.ville && slugSeo(b.ville) !== cible.ville) return false;
      if (cible?.produit && !(b.slugsArticles || []).includes(cible.produit)) return false;
      if (rayon && categorieAnnuaire(b.type).id !== rayon) return false;
      return !q || [b.nom, b.ville, b.quartier, b.description, ...b.exemples.map((e) => e.nom)].some((t) => normalise(t).includes(q));
    });
  }, [boutiques, texte, rayon, cible]);
  const rayonsPresents = CATEGORIES_ANNUAIRE.filter((c) => boutiques.some((b) => categorieAnnuaire(b.type).id === c.id));
  // Produits : les articles en exemple des boutiques, dans l'ordre de proximité
  const produits = useMemo(() => filtrees.slice(0, 8).flatMap((b) => b.exemples.slice(0, 2).map((e) => ({ b, e }))).slice(0, 12), [filtrees]);
  const paysActuel = PAYS.find((p) => p.id === pays);
  // Liens vers les pages de chaque ville (utiles aux visiteurs et à Google) : les villes qui ont des boutiques
  const villesAvecBoutiques = (() => {
    const villes = new Map();
    for (const b of boutiques) { const s = slugSeo(b.ville); if (s && !villes.has(s)) villes.set(s, b.ville); }
    if (!villes.size || !pays || pays === 'XX') return null;
    return (
      <nav className="annuaire-villes petit" aria-label={tr('Boutiques par ville')}>
        <b>{tr('Boutiques par ville')} : </b>
        {[...villes].map(([s, nom], i) => <span key={s}>{i ? ' · ' : ''}<a href={adresseDecouvrir(pays, s)}>{nom}</a></span>)}
      </nav>
    );
  })();
  const disponibles = Object.keys(donnees?.paysDisponibles || {});
  const changerPays = (id) => { choisirPays(id); setPays(id); };

  const barre = message ? <p className="petit muet" role="status">{message}</p> : null;

  if (compteOuvert) return <CompteClient pays={pays} boutiques={boutiques} surFermer={() => setCompteOuvert(false)} ouvrirBoutique={ouvrirBoutique} ouvrirSuivi={(cle) => { setCompteOuvert(false); setSuivie(cle); }} />;

  if (suivie) return <SuiviCommande cle={suivie} surFermer={() => { setSuivie(''); livraisonActive().then((a) => a && setCommandes(lireCommandesSuivies())); }} />;

  if (ouverte) {
    return (
      <div className="decouverte-boutique" role="dialog" aria-modal="true">
        <div className="decouverte-boutique-barre"><button type="button" className="btn secondaire petit" onClick={fermer}>← {tr('Retour aux boutiques')}</button></div>
        <Boutique slugFixe={ouverte} origine={origine} />
      </div>
    );
  }

  const boutonCompte = comptes && (
    <p className="decouverte-compte">
      <button type="button" className="btn secondaire petit" onClick={() => setCompteOuvert(true)}>{compte ? <><Icone nom="utilisateur" taille="sm" /> {compte.client.nom.split(' ')[0]}</> : tr('Mon compte')}</button>
    </p>
  );
  const favorites = compte ? boutiques.filter((b) => compte.client.favoris.includes(b.slug)) : [];
  const mesFavoris = favorites.length > 0 && (
    <section className="annuaire-rayon">
      <h2>{tr('Mes boutiques favorites')}</h2>
      <div className="annuaire-grille">{favorites.slice(0, 4).map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} />)}</div>
    </section>
  );
  const mesCommandes = commandes.length > 0 && (
    <section className="annuaire-rayon">
      <h2>{tr('Mes commandes')}</h2>
      {commandes.slice(0, 3).map((c) => (
        <button key={c.cle} type="button" className="annuaire-carte decouverte-carte" onClick={() => setSuivie(c.cle)}>
          <b>{tr('Commande n° {0}', [c.numero])} · {c.boutique}</b>
          <span className="guide-lire">{tr('Suivre ma commande')} →</span>
        </button>
      ))}
    </section>
  );

  if (erreur) return <>{barre}{boutonCompte}{mesCommandes}<p className="alerte">{erreur}</p></>;
  if (!pays || !donnees) return <>{barre}{boutonCompte}<p className="muet">{tr('Chargement des boutiques…')}</p></>;
  if (!boutiques.length) {
    const autres = disponibles.map((id) => PAYS.find((p) => p.id === id)).filter(Boolean);
    return (
      <div className="annuaire">
        {barre}
        {boutonCompte}
        {mesCommandes}
        <LieuVisiteur pays={pays} disponibles={disponibles} changer={changerPays} ouvertDebut={!paysActuel || paysActuel.id === 'XX'} />
        <div className="annuaire-vide">
          <h2>{paysActuel && paysActuel.id !== 'XX' ? tr('Pas encore de boutique ici ({0})', [tt(paysActuel.nom)]) : tr('Pas encore de boutique près de vous')}</h2>
          <p className="muet">{tr('Les commerçants qui utilisent Kaislo ouvrent leur boutique : elles apparaîtront ici dès qu’elles seront prêtes.')}</p>
          {autres.length > 0 && <p className="petit muet">{tr('Boutiques disponibles :')} {autres.map((p, i) => <span key={p.id}>{i ? ', ' : ''}<button type="button" className="lien" onClick={() => changerPays(p.id)}>{tt(p.nom)}</button></span>)}</p>}
          <p><Link prefetch={false} className="btn" href="/app/?inscription=1">{tr('Vous êtes commerçant ? Ouvrez votre boutique')}</Link></p>
        </div>
      </div>
    );
  }
  return (
    <div className="annuaire">
      {barre}
      {boutonCompte}
      {mesCommandes}
      {mesFavoris}
      {cible && (
        <p className="petit muet" role="status">
          {cible.produit ? tr('Résultats pour « {0} »', [boutiques.flatMap((b) => b.exemples).find((e) => slugSeo(e.nom) === cible.produit)?.nom || cible.produit.replace(/-/g, ' ')]) : cible.ville ? tr('Boutiques à {0}', [boutiques.find((b) => slugSeo(b.ville) === cible.ville)?.ville || cible.ville.replace(/-/g, ' ')]) : ''}
          {' · '}<button type="button" className="lien" onClick={() => { setCible(null); window.history.replaceState(null, '', '/'); }}>{tr('Voir toutes les boutiques')}</button>
        </p>
      )}
      <LieuVisiteur pays={pays} disponibles={disponibles} changer={changerPays} />
      <div className="annuaire-filtres">
        <input type="search" className="saisie" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={tr('Chercher un produit, une boutique, une ville…')} aria-label={tr('Chercher un produit, une boutique, une ville…')} />
      </div>
      {rayonsPresents.length > 1 && (
        <div className="vitrine-categories">
          <button className={'puce' + (!rayon ? ' actif' : '')} onClick={() => setRayon('')}>{tr('Tout')}</button>
          {rayonsPresents.map((c) => <button key={c.id} className={'puce' + (rayon === c.id ? ' actif' : '')} onClick={() => setRayon(c.id)}>{tt(c.nom)}</button>)}
        </div>
      )}
      {!filtrees.length && <p className="muet">{tr('Rien ne correspond à votre recherche.')}</p>}
      {villesAvecBoutiques}
      {produits.length > 0 && (
        <section className="annuaire-rayon">
          <h2>{position ? tr('Produits près de vous') : tr('Produits en vedette')}</h2>
          <div className="decouverte-produits">
            {produits.map(({ b, e }, i) => (
              <button key={b.slug + i} type="button" className="decouverte-produit" onClick={() => ouvrirBoutique(b.slug)}>
                <Vignette b={b} e={e} />
                <b className="petit">{e.nom}</b>
                <span className="petit">{formatPrix(e.promo ?? e.prix, b.devise)}</span>
                <span className="tres-petit muet">{b.nom}{b.distanceKm !== null && b.distanceKm !== undefined ? ' · ' + distance(b.distanceKm) : ''}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {filtrees.length > 0 && (
        <section className="annuaire-rayon">
          <h2>{position ? tr('Boutiques près de vous') : tr('Boutiques')} <span className="petit muet">({filtrees.length})</span></h2>
                    <div className="annuaire-grille">{filtrees.map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} />)}</div>
        </section>
      )}
    </div>
  );
}
