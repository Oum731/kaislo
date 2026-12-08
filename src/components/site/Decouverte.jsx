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
const ICONE_RAYON = { restauration: 'cuisine', alimentation: 'caisse', mode: 'utilisateur', telephonie: 'telephone', maison: 'reglages', papeterie: 'carnet', autres: 'etoile' };
import { chemin } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { PAYS } from '@/lib/donnees/modeles';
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
    <button type="button" className="acc-boutique" onClick={() => ouvrir(b.slug)} aria-label={b.nom}>
      <div className="acc-boutique-tete">
        {logo(b) ? <img className="acc-logo" src={logo(b)} alt="" width="48" height="48" loading="lazy" /> : <span className="acc-logo acc-initiale" aria-hidden="true">{initiale(b.nom)}</span>}
        <div className="acc-boutique-nom">
          <b>{b.nom}</b>
          <span className="tres-petit muet">{[distance(b.distanceKm), lieu].filter(Boolean).join(' · ')}</span>
        </div>
        {b.note && <span className="acc-note"><Icone nom="etoile" taille="sm" /> {Number(b.note.moyenne ?? b.note).toLocaleString(localeIntl(), { maximumFractionDigits: 1 })}</span>}
      </div>
      <div className="acc-boutique-photos">
        {b.exemples.slice(0, 4).map((e, i) => (
          <div key={i} className="acc-mini">
            <Vignette b={b} e={e} />
            <b className="tres-petit">{formatPrix(e.promo ?? e.prix, b.devise)}</b>
          </div>
        ))}
      </div>
    </button>
  );
}

// Pays du visiteur : détecté tout seul (position, adresse IP, fuseau), affiché en petit ; « Changer » ouvre la liste
function LieuVisiteur({ pays, disponibles, changer, ouvertDebut = false }) {
  const [ouvert, setOuvert] = useState(ouvertDebut);
  const actuel = PAYS.find((p) => p.id === pays);
  const connu = actuel && actuel.id !== 'XX';
  return (
    <p className="acc-lieu">
      {connu ? <><Icone nom="pin" taille="sm" /> {tt(actuel.nom)}{' · '}</> : <>{tr('Pays non détecté')}{' · '}</>}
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
      <nav className="acc-puces acc-villes" aria-label={tr('Boutiques par ville')}>
        {[...villes].map(([s, nom]) => <a key={s} className="acc-puce" href={adresseDecouvrir(pays, s)}>{nom}</a>)}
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

  const favorites = compte ? boutiques.filter((b) => compte.client.favoris.includes(b.slug)) : [];
  const versBoutiques = () => document.getElementById('acc-boutiques')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const ouvrirCommandes = () => (commandes.length === 1 ? setSuivie(commandes[0].cle) : setCompteOuvert(true));
  const barreHaut = (
    <>
    <div className="acc-haut">
      <label className="acc-recherche">
        <Icone nom="recherche" />
        <input type="search" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={tr('Produit, boutique, ville…')} aria-label={tr('Chercher un produit, une boutique, une ville…')} />
      </label>
      {comptes && (
        <button type="button" className="acc-compte" onClick={() => setCompteOuvert(true)} aria-label={tr('Mon compte')}>
          {compte ? <span>{initiale(compte.client.nom)}</span> : <Icone nom="utilisateur" />}
        </button>
      )}
    </div>
    {message && <p className="acc-statut" role="status">{message}</p>}
    </>
  );
  const navBas = comptes && (
    <nav className="acc-nav" aria-label={tr('Navigation')}>
      <button type="button" className="actif" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Icone nom="maison" /><span>{tr('Accueil')}</span></button>
      <button type="button" onClick={versBoutiques}><Icone nom="produits" /><span>{tr('Boutiques')}</span></button>
      <button type="button" onClick={ouvrirCommandes}><Icone nom="ventes" />{commandes.length > 0 && <i className="acc-pastille">{commandes.length}</i>}<span>{tr('Commandes')}</span></button>
      <button type="button" onClick={() => setCompteOuvert(true)}><Icone nom="utilisateur" /><span>{tr('Compte')}</span></button>
    </nav>
  );

  if (erreur) return <div className="acc">{barreHaut}<p className="alerte">{erreur}</p>{navBas}</div>;
  if (!pays || !donnees) {
    return (
      <div className="acc" aria-busy="true">
        {barreHaut}
        <div className="acc-squelette acc-banniere" />
        <div className="acc-squelette-ligne">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="acc-squelette acc-rond" />)}</div>
        <div className="acc-squelette-ligne">{[0, 1, 2].map((i) => <span key={i} className="acc-squelette acc-carte-sq" />)}</div>
        {navBas}
      </div>
    );
  }
  if (!boutiques.length) {
    const autres = disponibles.map((id) => PAYS.find((p) => p.id === id)).filter(Boolean);
    return (
      <div className="acc">
        {barreHaut}
        <LieuVisiteur pays={pays} disponibles={disponibles} changer={changerPays} ouvertDebut={!paysActuel || paysActuel.id === 'XX'} />
        <div className="acc-vide">
          <span className="acc-vide-icone"><Icone nom="produits" /></span>
          <h2>{paysActuel && paysActuel.id !== 'XX' ? tr('Pas encore de boutique ici ({0})', [tt(paysActuel.nom)]) : tr('Pas encore de boutique près de vous')}</h2>
          {autres.length > 0 && <div className="acc-puces">{autres.map((p) => <button key={p.id} type="button" className="acc-puce" onClick={() => changerPays(p.id)}>{tt(p.nom)}</button>)}</div>}
          <Link prefetch={false} className="btn" href="/app/?inscription=1">{tr('Vous êtes commerçant ? Ouvrez votre boutique')}</Link>
        </div>
        {navBas}
      </div>
    );
  }

  // Bannière : un produit en promotion s'il y en a, sinon la boutique la plus proche
  const promo = filtrees.flatMap((b) => b.exemples.filter((e) => e.promo != null && e.promo < e.prix).map((e) => ({ b, e }))).sort((x, y) => (y.e.prix - y.e.promo) / y.e.prix - (x.e.prix - x.e.promo) / x.e.prix)[0];
  const vedette = promo || (filtrees[0] ? { b: filtrees[0], e: filtrees[0].exemples[0] } : null);
  const pourcent = promo ? Math.round((1 - promo.e.promo / promo.e.prix) * 100) : 0;
  return (
    <div className="acc">
      {barreHaut}
      <LieuVisiteur pays={pays} disponibles={disponibles} changer={changerPays} />
      {cible && (
        <p className="acc-cible" role="status">
          {cible.produit ? boutiques.flatMap((b) => b.exemples).find((e) => slugSeo(e.nom) === cible.produit)?.nom || cible.produit.replace(/-/g, ' ') : cible.ville ? boutiques.find((b) => slugSeo(b.ville) === cible.ville)?.ville || cible.ville.replace(/-/g, ' ') : ''}
          <button type="button" className="acc-puce" onClick={() => { setCible(null); window.history.replaceState(null, '', '/'); }}>{tr('Tout voir')} <Icone nom="fermer" taille="sm" /></button>
        </p>
      )}

      {vedette && !texte && (
        <button type="button" className="acc-banniere acc-banniere-bouton" onClick={() => ouvrirBoutique(vedette.b.slug)}>
          <div className="acc-banniere-texte">
            {promo ? <span className="acc-banniere-badge">-{pourcent} %</span> : null}
            <b>{promo ? vedette.e.nom : vedette.b.nom}</b>
            <span className="acc-banniere-prix">{promo ? <>{formatPrix(vedette.e.promo, vedette.b.devise)} <s>{formatPrix(vedette.e.prix, vedette.b.devise)}</s></> : [distance(vedette.b.distanceKm)].filter(Boolean).join('')}</span>
            <span className="acc-banniere-go">{tr('Commander')} <Icone nom="droite" taille="sm" /></span>
          </div>
          <div className="acc-banniere-photo">
            {vedette.e && photo(vedette.b, vedette.e) ? <img src={photo(vedette.b, vedette.e)} alt="" /> : <span aria-hidden="true">{vedette.e?.emoji || initiale(vedette.b.nom)}</span>}
          </div>
        </button>
      )}

      {rayonsPresents.length > 1 && (
        <div className="acc-rayons" role="tablist" aria-label={tr('Catégories')}>
          <button type="button" className={'acc-rayon' + (!rayon ? ' actif' : '')} onClick={() => setRayon('')}><span className="acc-rayon-rond"><Icone nom="produits" /></span><span>{tr('Tout')}</span></button>
          {rayonsPresents.map((c) => (
            <button key={c.id} type="button" className={'acc-rayon' + (rayon === c.id ? ' actif' : '')} onClick={() => setRayon(rayon === c.id ? '' : c.id)}>
              <span className="acc-rayon-rond"><Icone nom={ICONE_RAYON[c.id] || 'produits'} /></span><span>{tt(c.nom).split(/,| et /)[0]}</span>
            </button>
          ))}
        </div>
      )}

      {!filtrees.length && <p className="acc-rien">{tr('Rien ne correspond à votre recherche.')}</p>}

      {commandes.length > 0 && (
        <section className="acc-section">
          <h2>{tr('Mes commandes')}</h2>
          <div className="acc-defile">
            {commandes.slice(0, 5).map((c) => (
              <button key={c.cle} type="button" className="acc-commande" onClick={() => setSuivie(c.cle)}>
                <span className="acc-commande-icone"><Icone nom="ventes" /></span>
                <b>n° {c.numero}</b><span className="tres-petit muet">{c.boutique}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {favorites.length > 0 && (
        <section className="acc-section">
          <h2>{tr('Mes boutiques favorites')}</h2>
          <div className="acc-liste">{favorites.slice(0, 4).map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} />)}</div>
        </section>
      )}

      {produits.length > 0 && (
        <section className="acc-section">
          <h2>{position ? tr('Produits près de vous') : tr('Produits en vedette')}</h2>
          <div className="acc-defile">
            {produits.map(({ b, e }, i) => (
              <button key={b.slug + i} type="button" className="acc-produit" onClick={() => ouvrirBoutique(b.slug)} aria-label={e.nom + ' · ' + b.nom}>
                <Vignette b={b} e={e} />
                {e.promo != null && e.promo < e.prix && <span className="acc-produit-promo">-{Math.round((1 - e.promo / e.prix) * 100)} %</span>}
                <b className="acc-produit-nom">{e.nom}</b>
                <span className="tres-petit muet acc-produit-boutique">{b.nom}</span>
                <span className="acc-produit-bas">
                  <b>{formatPrix(e.promo ?? e.prix, b.devise)}</b>
                  <span className="acc-plus" aria-hidden="true"><Icone nom="plus" /></span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {filtrees.length > 0 && (
        <section className="acc-section" id="acc-boutiques">
          <h2>{position ? tr('Boutiques près de vous') : tr('Boutiques')}</h2>
          <div className="acc-liste">{filtrees.map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} />)}</div>
        </section>
      )}

      {villesAvecBoutiques}
      {navBas}
    </div>
  );
}
