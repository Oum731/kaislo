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
import { etatHoraires } from '@/lib/horaires';
import { Icone } from '@/components/ui';
const ICONE_RAYON = { restauration: 'cuisine', alimentation: 'caisse', mode: 'utilisateur', telephonie: 'telephone', maison: 'reglages', papeterie: 'carnet', autres: 'etoile' };
import { chemin } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { PAYS } from '@/lib/donnees/modeles';
import ImpasseAccueil from '@/components/site/ImpasseAccueil';
import { trouverPays, choisirPays, lirePaysChoisi, paysDePosition } from '@/lib/pays-visiteur';
import { CATEGORIES_ANNUAIRE, categorieAnnuaire } from '@/lib/donnees/boutique';
import { tr, tt, localeIntl } from '@/lib/i18n';
import Boutique from '@/components/site/Boutique';
import CompteClient, { CommandesClient } from '@/components/site/CompteClient';
import { useCompteClient, actualiserCompte, basculerFavori, basculerFavoriProduit, estProduitFavori, lireCompte as lireCompteLocal } from '@/lib/compte-client';
import { noterRecherche, noterVu } from '@/lib/historique-client';
import { useTexteRecherche, useOuvertureCompte, useFiltres, fixerFiltres, nombreFiltres, reinitialiserFiltres, useOuverturePanier, useOuvertureSuivi, useRetourAccueil } from '@/lib/accueil-etat';
import LogoLien from '@/components/site/LogoLien';
import Marque from '@/components/Marque';
import RailStories from '@/components/site/RailStories';
import { useNotifsClient, useSurveillanceCommandes, marquerNotificationsVues } from '@/lib/notifs-client';
import NavClient from '@/components/site/NavClient';
import CarrouselAccueil from '@/components/site/CarrouselAccueil';
import CommandezANouveau from '@/components/site/CommandezANouveau';
import CommandeEnCours from '@/components/site/CommandeEnCours';
import { NoteMoyenne } from '@/components/site/NoteMoyenne';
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

function CarteBoutique({ b, ouvrir, favori = false, surCoeur }) {
  const lieu = [b.quartier, b.ville].filter(Boolean).join(', ');
  const horaire = etatHoraires(b.horaires);
  return (
    <div className="acc-boutique-carte">
    <button type="button" className="acc-boutique" onClick={() => ouvrir(b.slug)} aria-label={b.nom}>
      <div className="acc-boutique-tete">
        {logo(b) ? <img className="acc-logo" src={logo(b)} alt="" width="48" height="48" loading="lazy" /> : <span className="acc-logo acc-initiale" aria-hidden="true">{initiale(b.nom)}</span>}
        <div className="acc-boutique-nom">
          <b>{b.nom}</b>
          <span className="tres-petit muet">{[distance(b.distanceKm), lieu].filter(Boolean).join(' · ')}</span>
          {b.pauseJusqua && <span className="tres-petit muet">{tr('Fermé pour aujourd’hui')}</span>}
          {!b.pauseJusqua && horaire && <span className={'tres-petit ' + (horaire.ouvert ? 'acc-ouvert' : 'muet')}>{horaire.ouvert ? tr('Ouvert · jusqu’à {0}', [horaire.heure]) : horaire.aujourdhui ? tr('Fermé · ouvre à {0}', [horaire.heure]) : tr('Fermé')}</span>}
          {b.aLaUne && <span className="badge safran">{tr('À la une')}</span>}
        </div>
        {b.note && <span className="acc-note"><Icone nom="etoile" taille="sm" /> {Number(b.note.moyenne ?? b.note).toLocaleString(localeIntl(), { maximumFractionDigits: 1 })}</span>}
      </div>
      {((b.commande && (b.commande.livre || b.commande.retrait)) || b.delai) && (
        <div className="acc-pastilles">
          {b.commande?.livre && <span className="acc-pastille-info">{b.commande.frais ? tr('Livraison {0}', [formatPrix(b.commande.frais, b.devise)]) : b.commande.frais === 0 ? tr('Livraison offerte') : tr('Livraison')}</span>}
          {b.commande?.retrait && <span className="acc-pastille-info">{tr('Retrait en boutique')}</span>}
          {b.delai > 0 && <span className="acc-pastille-info acc-pastille-delai">{tr('Env. {0} min', [b.delai])}</span>}
        </div>
      )}
      <div className="acc-boutique-photos">
        {b.exemples.slice(0, 4).map((e, i) => (
          <div key={i} className="acc-mini">
            <Vignette b={b} e={e} />
            <b className="tres-petit">{formatPrix(e.promo ?? e.prix, b.devise)}</b>
          </div>
        ))}
      </div>
    </button>
    {surCoeur && <button type="button" className={'acc-coeur acc-coeur-boutique' + (favori ? ' actif' : '')} onClick={(ev) => surCoeur(ev, b)} aria-pressed={favori} aria-label={favori ? tr('Retirer cette boutique des favoris') : tr('Mettre cette boutique en favori')}><Icone nom="coeur" taille="sm" /></button>}
    </div>
  );
}

export default function Decouverte() {
  const [pays, setPays] = useState(null); // pays du visiteur : choisi, sinon déduit (fuseau, puis adresse IP), 'XX' si inconnu
  const [position, setPosition] = useState(null);
  const [message, setMessage] = useState('');
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useTexteRecherche(); // la barre de recherche est dans l'en-tête de la page (HautAccueil)
  const [rayon, setRayon] = useState('');
  const [ouverte, setOuverte] = useState('');
  const [origine, setOrigine] = useState('accueil'); // 'direct' : le client est venu par le lien direct d'un commerçant (kaislo.com/?b=nom)
  const [commandes, setCommandes] = useState([]); // commandes passées depuis cet appareil (commande dans Kaislo, quand le chantier est activé)
  const [suivie, setSuivie] = useState('');
  const [ecran, setEcran] = useState('accueil'); // 'accueil' | 'boutiques' | 'promos' : chaque onglet du menu est un écran
  const [panierDepart, setPanierDepart] = useState(false); // la boutique s'ouvre avec son panier (icône du panier de l'en-tête)
  const filtres = useFiltres();
  const [compteOuvert, setCompteOuvert] = useState(false);
  const [comptes, setComptes] = useState(false); // comptes clients disponibles (même interrupteur que la commande dans Kaislo)
  const compte = useCompteClient();
  useOuvertureCompte(() => { setSuivie(''); setOuverte(''); setCompteOuvert(true); }); // icône de profil de l'en-tête
  useOuvertureSuivi((cle) => { setOuverte(''); setCompteOuvert(false); setSuivie(cle); }); // notification touchée : on ouvre le suivi de la commande
  const { nonLues } = useNotifsClient();
  useSurveillanceCommandes(comptes);
  useEffect(() => { if (ecran === 'commandes' || suivie) marquerNotificationsVues(); }, [ecran, suivie, nonLues]); // le client regarde ses commandes : les notifications passent en « lues »
  useOuverturePanier((slug) => { setOrigine('accueil'); setCompteOuvert(false); setSuivie(''); setPanierDepart(true); setOuverte(slug); }); // icône du panier de l'en-tête
  useEffect(() => { livraisonActive().then((a) => { setComptes(!!a); if (a && lireCompteLocal()) actualiserCompte().catch(() => {}); }); }, []);
  // Ouvre une boutique depuis l'accueil (client venu par Kaislo) ; le lien direct d'un commerçant est traité à part
  const ouvrirBoutique = (slug, produit = '') => {
    const b = (donnees?.boutiques || []).find((x) => x.slug === slug);
    noterVu({ slug, nom: b?.nom || '', produit }); // historique : boutiques et produits consultés
    setOrigine('accueil'); setCompteOuvert(false); setPanierDepart(false); setOuverte(slug);
  };
  // Historique des recherches : une recherche s'enregistre quand le client s'arrête de taper (3 lettres au moins)
  useEffect(() => { if (!texte || texte.trim().length < 3) return undefined; const t = setTimeout(() => noterRecherche(texte), 1500); return () => clearTimeout(t); }, [texte]);
  // Quelqu'un tape dans la recherche de l'en-tête depuis le compte ou le suivi : retour à la liste
  useEffect(() => { if (texte) { setCompteOuvert(false); setSuivie(''); } }, [texte]);
  useEffect(() => { livraisonActive().then((a) => { if (a) setCommandes(lireCommandesSuivies()); }); }, []);

  // Page « Découvrir » (kaislo.com/decouvrir/ma/casablanca/poulet-braise/) : le pays, la ville et le produit demandés filtrent l'accueil ; ?q=… remplit la recherche
  const [cible, setCible] = useState(null); // { pays, ville, produit } (adresses lisibles)
  useEffect(() => {
    const c = lireAdresseDecouvrir(window.location.pathname);
    const q = (new URLSearchParams(window.location.search).get('q') || '').slice(0, 80);
    document.getElementById('seo-decouvrir')?.remove(); // contenu en HTML simple ajouté par le serveur pour Google : l'accueil prend le relais
    if (q) setTexte(q);
    if (c) { setCible(c); choisirPays(c.pays); setPays(c.pays); } else trouverPays((p) => { if (!lireCompteLocal()?.client?.pays) setPays(p); }); // adresse IP, fuseau : seulement sans compte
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
    if (!position || lirePaysChoisi() || cible || lireCompteLocal()?.client?.pays) return;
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
  const fermer = () => { setPanierDepart(false); if (window.history.state?.boutique) window.history.back(); else setOuverte(''); };

  const boutiques = donnees?.boutiques || [];
  const menusDuJour = boutiques.filter((b) => b.menuJour?.plats?.length).slice(0, 10);
  const offres = boutiques.flatMap((b) => (b.offres || []).map((o) => ({ b, o }))).slice(0, 10);
  const normalise = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const filtrees = useMemo(() => {
    const q = normalise(texte).trim();
    return boutiques.filter((b) => {
      if (cible?.ville && slugSeo(b.ville) !== cible.ville) return false;
      if (cible?.produit && !(b.slugsArticles || []).includes(cible.produit)) return false;
      if (rayon && categorieAnnuaire(b.type).id !== rayon) return false;
      if (filtres.promo && !b.exemples.some((e) => e.promo != null && e.promo < e.prix)) return false;
      if (filtres.note && !(b.note && b.note.moyenne >= 4)) return false;
      if (filtres.ouvert && (b.pauseJusqua || !etatHoraires(b.horaires)?.ouvert)) return false; // « ouvert maintenant » : seulement les boutiques dont les horaires sont connus et ouverts
      if (filtres.livraison && !b.commande?.livre) return false;
      if (filtres.retrait && !b.commande?.retrait) return false;
      return !q || [b.nom, b.ville, b.quartier, b.description, ...b.exemples.map((e) => e.nom)].some((t) => normalise(t).includes(q));
    }).sort((x, y) => (y.aLaUne ? 1 : 0) - (x.aLaUne ? 1 : 0) || (filtres.tri === 'note' ? (y.note?.moyenne || 0) - (x.note?.moyenne || 0) : (x.distanceKm ?? Infinity) - (y.distanceKm ?? Infinity) || 0)); // par défaut : les plus proches d'abord (la distance n'existe que si le visiteur a donné sa position)
  }, [boutiques, texte, rayon, cible, filtres]);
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
      <nav className="acc-puces acc-villes" aria-label={tr('Commerces par ville')}>
        {[...villes].map(([s, nom]) => <a key={s} className="acc-puce" href={adresseDecouvrir(pays, s)}>{nom}</a>)}
      </nav>
    );
  })();
  const disponibles = Object.keys(donnees?.paysDisponibles || {});
  // Le pays n'est plus modifiable sur l'accueil : celui du compte client (choisi à l'inscription), sinon la position, sinon l'adresse IP
  useEffect(() => { const p = compte?.client?.pays; if (p && PAYS.some((x) => x.id === p)) setPays(p); }, [compte?.client?.pays]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Barre du bas : présente sur TOUS les écrans (accueil, boutique ouverte, compte, suivi de commande) ----------
  const toutFermer = () => { setCompteOuvert(false); setSuivie(''); setPanierDepart(false); };
  /** Revient à l'accueil (en fermant la boutique, le compte ou le suivi ouverts) puis fait l'action. */
  const allerAccueil = (action) => {
    const reste = () => { toutFermer(); setOuverte(''); setTimeout(action, 60); };
    if (ouverte && window.history.state?.boutique) { window.history.back(); setTimeout(reste, 80); } else reste();
  };
  useRetourAccueil(() => allerAccueil(() => { setEcran('accueil'); window.scrollTo({ top: 0 }); })); // clic sur le logo Kaislo
  const versEcran = (nom) => () => allerAccueil(() => { setEcran(nom); window.scrollTo({ top: 0 }); });
  const actifNav = compteOuvert ? 'compte' : suivie ? 'commandes' : ouverte ? 'boutiques' : ecran;
  const ouvrirCompteEcran = () => { setOuverte(''); setSuivie(''); setCompteOuvert(true); };
  const nav = (
    <NavClient actif={actifNav} comptes={comptes} nbCommandes={nonLues}
      surAccueil={versEcran('accueil')}
      surBoutiques={versEcran('boutiques')}
      surCommandes={versEcran('commandes')}
      surPromos={versEcran('promos')}
      surCompte={ouvrirCompteEcran} />
  );

  const corps = (() => {
  if (compteOuvert) return <CompteClient pays={pays} boutiques={boutiques} surFermer={() => setCompteOuvert(false)} ouvrirBoutique={ouvrirBoutique} surCommandes={() => { setCompteOuvert(false); setEcran('commandes'); window.scrollTo({ top: 0 }); }} ouvrirSuivi={(cle) => { setCompteOuvert(false); setSuivie(cle); }} />;

  if (suivie) return <SuiviCommande cle={suivie} surFermer={() => { setSuivie(''); livraisonActive().then((a) => a && setCommandes(lireCommandesSuivies())); }} />;

  if (ouverte) {
    return (
      <div className="decouverte-boutique" role="dialog" aria-modal="true">
        <div className="decouverte-boutique-barre"><button type="button" className="bouton-retour" onClick={fermer} aria-label={tr('Retour')}><Icone nom="gauche" /></button><LogoLien href={chemin('/')}><Marque taille={28} /> {tr('Kaislo')}</LogoLien></div>
        <Boutique slugFixe={ouverte} origine={origine} panierOuvertDepart={panierDepart} />
      </div>
    );
  }

  // ----- Écran « Commandes » (onglet du menu) : seulement les commandes -----
  if (ecran === 'commandes') return <CommandesClient ouvrirSuivi={(cle) => setSuivie(cle)} surBoutiques={() => { setEcran('boutiques'); window.scrollTo({ top: 0 }); }} surCompte={ouvrirCompteEcran} />;

  const favorites = compte ? boutiques.filter((b) => compte.client.favoris.includes(b.slug)) : [];
  const barreHaut = message ? <p className="acc-statut" role="status">{message}</p> : null;

  if (erreur) return <div className="acc">{barreHaut}<p className="alerte">{erreur}</p></div>;
  if (!pays || !donnees) {
    return (
      <div className="acc" aria-busy="true">
        {barreHaut}
        <div className="acc-squelette acc-banniere" />
        <div className="acc-squelette-ligne">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="acc-squelette acc-rond" />)}</div>
        <div className="acc-squelette-ligne">{[0, 1, 2].map((i) => <span key={i} className="acc-squelette acc-carte-sq" />)}</div>
      </div>
    );
  }
  if (!boutiques.length) {
    return (
      <div className="acc">
        {barreHaut}
        <ImpasseAccueil
          titre={paysActuel && paysActuel.id !== 'XX' ? tr('Pas encore de boutique ici ({0})', [tt(paysActuel.nom)]) : tr('Pas encore de boutique près de vous')}
          paysActuel={paysActuel}
          disponibles={donnees?.paysDisponibles || {}}
          surChoisirPays={(id) => { choisirPays(id); setPays(id); }} />
      </div>
    );
  }

  // Bannières : les plus fortes promotions, puis les boutiques les plus proches pour compléter (3 au moins quand c'est possible, 5 au plus)
  const pct = (e) => Math.round((1 - e.promo / e.prix) * 100);
  const promos = filtrees.flatMap((b) => b.exemples.filter((e) => e.promo != null && e.promo < e.prix).map((e) => ({ b, e }))).sort((x, y) => pct(y.e) - pct(x.e));
  const plusFortePromo = promos[0] ? pct(promos[0].e) : 0;
  const diapos = promos.slice(0, 4).map(({ b, e }) => ({ cle: 'p-' + b.slug + e.nom, slug: b.slug, titre: e.nom, etiquette: '−' + pct(e) + ' %', photo: photo(b, e), emoji: e.emoji || initiale(e.nom) }));
  // Les commerces « à la une » passent en premier dans le carrousel (au plus 2)
  for (const b of filtrees.filter((x) => x.aLaUne).slice(0, 2).reverse()) {
    const e = b.exemples.find((x) => photo(b, x)) || b.exemples[0];
    diapos.unshift({ cle: 'u-' + b.slug, slug: b.slug, titre: b.nom, etiquette: tr('À la une'), sous: distance(b.distanceKm), photo: e ? photo(b, e) : null, emoji: e?.emoji || initiale(b.nom) });
  }
  for (const b of filtrees) {
    if (diapos.length >= 3) break;
    if (diapos.some((d) => d.slug === b.slug)) continue;
    const e = b.exemples.find((x) => photo(b, x)) || b.exemples[0];
    diapos.push({ cle: 'b-' + b.slug, slug: b.slug, titre: b.nom, etiquette: '', sous: distance(b.distanceKm), photo: e ? photo(b, e) : null, emoji: e?.emoji || initiale(b.nom) });
  }
  // Une photo représente chaque catégorie quand une boutique en a une
  const photoRayon = (id) => { for (const b of boutiques) { if (categorieAnnuaire(b.type).id !== id) continue; const e = b.exemples.find((x) => photo(b, x)); if (e) return photo(b, e); } return null; };
  const badges = (b, e) => [
    e.promo != null && e.promo < e.prix ? { t: '−' + pct(e) + ' %', c: 'rouge' } : null,
    b.note && b.note.moyenne >= 4.5 && b.note.nombre >= 3 ? { t: tr('Top noté'), c: 'safran' } : null,
    b.distanceKm != null && b.distanceKm < 1.5 ? { t: tr('Près de vous'), c: 'vert' } : null,
  ].filter(Boolean).slice(0, 1);
  // Les cœurs sont indépendants : celui d'un produit ne touche que ce produit, celui d'une boutique que cette boutique
  const demanderCompte = (ev) => { ev.stopPropagation(); if (!comptes) return false; if (!compte) { setCompteOuvert(true); return false; } return true; };
  const coeurBoutique = async (ev, b) => {
    if (!demanderCompte(ev)) return;
    try { await basculerFavori(b.slug); } catch { /* hors ligne : le cœur ne change pas */ }
  };
  const coeurProduit = async (ev, b, e) => {
    if (!demanderCompte(ev) || !e.id) return;
    try { await basculerFavoriProduit({ slug: b.slug, produitId: e.id, nom: e.nom, boutique: b.nom }); } catch { /* hors ligne : le cœur ne change pas */ }
  };
  const carteProduit = ({ b, e }, i) => {
    const fav = estProduitFavori(compte, b.slug, e.id);
    const bg = badges(b, e)[0];
    return (
      <div key={b.slug + e.nom + i} className="acc-produit">
        <button type="button" className="acc-produit-ouvrir" onClick={() => ouvrirBoutique(b.slug, e.nom)} aria-label={e.nom + ' · ' + b.nom}>
          <Vignette b={b} e={e} />
          <b className="acc-produit-nom">{e.nom}</b>
          <span className="tres-petit muet acc-produit-boutique">{b.nom}</span>
          {b.note ? <span className="acc-produit-note"><NoteMoyenne note={b.note} /></span> : <span className="acc-produit-note" />}
          <span className="acc-produit-bas">
            <b>{formatPrix(e.promo ?? e.prix, b.devise)}</b>
            <span className="acc-plus" aria-hidden="true"><Icone nom="plus" /></span>
          </span>
        </button>
        {bg && <span className={'acc-badge ' + bg.c}>{bg.t}</span>}
        {comptes && e.id && <button type="button" className={'acc-coeur' + (fav ? ' actif' : '')} onClick={(ev) => coeurProduit(ev, b, e)} aria-pressed={fav} aria-label={fav ? tr('Retirer ce produit des favoris') : tr('Mettre ce produit en favori')}><Icone nom="coeur" /></button>}
      </div>
    );
  };
  const PUCES = [['ouvert', tr('Ouvert maintenant')], ['livraison', tr('Livraison')], ['retrait', tr('Retrait')], ['promo', tr('Promos')], ['note', '★ 4+']];
  const puces = (
    <div className="acc-puces-rapides" role="group" aria-label={tr('Filtres rapides')}>
      {PUCES.map(([cle, libelle]) => (
        <button key={cle} type="button" className={'acc-puce' + (filtres[cle] ? ' actif' : '')} aria-pressed={!!filtres[cle]} onClick={() => fixerFiltres({ [cle]: !filtres[cle] })}>{libelle}</button>
      ))}
    </div>
  );
  const rangeeRayons = rayonsPresents.length > 1 && (
    <div className="acc-rayons" role="tablist" aria-label={tr('Catégories')}>
      <button type="button" className={'acc-rayon' + (!rayon ? ' actif' : '')} onClick={() => setRayon('')}><span className="acc-rayon-rond"><Icone nom="produits" /></span><span>{tr('Tout')}</span></button>
      {rayonsPresents.map((c) => (
        <button key={c.id} type="button" className={'acc-rayon' + (rayon === c.id ? ' actif' : '')} onClick={() => setRayon(rayon === c.id ? '' : c.id)}>
          <span className="acc-rayon-rond">{photoRayon(c.id) ? <img src={photoRayon(c.id)} alt="" loading="lazy" /> : <Icone nom={ICONE_RAYON[c.id] || 'produits'} />}</span><span>{tt(c.nom).split(/,| et /)[0]}</span>
        </button>
      ))}
    </div>
  );

  // ----- Écran « Boutiques » (onglet du menu) -----
  if (ecran === 'boutiques') {
    return (
      <div className="acc">
        {barreHaut}
        <h1 className="acc-titre-ecran">{tr('Commerces')} <span className="muet">({filtrees.length})</span></h1>
        {puces}
        {rangeeRayons}
        {!filtrees.length && <p className="acc-rien">{tr('Rien ne correspond à votre recherche.')}{nombreFiltres(filtres) > 0 && <> <button type="button" className="lien" onClick={reinitialiserFiltres}>{tr('Retirer les filtres')}</button></>}</p>}
        <div className="acc-liste">{filtrees.map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} favori={!!compte?.client.favoris.includes(b.slug)} surCoeur={comptes ? coeurBoutique : undefined} />)}</div>
        {villesAvecBoutiques}
      </div>
    );
  }
  // ----- Écran « Promos » (onglet du menu) : tous les articles en promotion, les plus fortes d'abord -----
  if (ecran === 'promos') {
    return (
      <div className="acc">
        {barreHaut}
        <h1 className="acc-titre-ecran">{tr('Promos')} <span className="muet">({promos.length})</span></h1>
        {rangeeRayons}
        {!promos.length && <p className="acc-rien">{tr('Aucune promotion pour le moment.')}</p>}
        <div className="acc-grille-produits">{promos.map(carteProduit)}</div>
      </div>
    );
  }

  return (
    <div className="acc">
      {barreHaut}
      {cible && (
        <p className="acc-cible" role="status">
          {cible.produit ? boutiques.flatMap((b) => b.exemples).find((e) => slugSeo(e.nom) === cible.produit)?.nom || cible.produit.replace(/-/g, ' ') : cible.ville ? boutiques.find((b) => slugSeo(b.ville) === cible.ville)?.ville || cible.ville.replace(/-/g, ' ') : ''}
          <button type="button" className="acc-puce" onClick={() => { setCible(null); window.history.replaceState(null, '', '/'); }}>{tr('Tout voir')} <Icone nom="fermer" taille="sm" /></button>
        </p>
      )}

      {comptes && !texte && <CommandeEnCours surOuvrir={(cle) => { setOuverte(''); setCompteOuvert(false); setSuivie(cle); }} />}

      {!texte && <RailStories boutiques={filtrees} logo={logo} ouvrirBoutique={ouvrirBoutique} />}

      {diapos.length > 0 && !texte && <CarrouselAccueil diapos={diapos} surOuvrir={ouvrirBoutique} />}

      {comptes && !texte && <CommandezANouveau surOuvrir={(slug) => { setOrigine('accueil'); setCompteOuvert(false); setSuivie(''); setPanierDepart(true); setOuverte(slug); }} />}

      {puces}
      {rangeeRayons}

      {!filtrees.length && <p className="acc-rien">{tr('Rien ne correspond à votre recherche.')}{nombreFiltres(filtres) > 0 && <> <button type="button" className="lien" onClick={reinitialiserFiltres}>{tr('Retirer les filtres')}</button></>}</p>}

      {menusDuJour.length > 0 && (
        <section className="acc-section">
          <h2>{tr('Menu du jour')}</h2>
          <div className="acc-defile">
            {menusDuJour.map((b) => (
              <button key={b.slug} type="button" className="acc-menujour" onClick={() => ouvrirBoutique(b.slug)}>
                <span className="acc-menujour-tete">{logo(b) ? <img className="acc-logo" src={logo(b)} alt="" width="40" height="40" loading="lazy" /> : <span className="acc-logo acc-initiale" aria-hidden="true">{initiale(b.nom)}</span>}<b className="tronque">{b.nom}</b></span>
                <b className="acc-menujour-titre">{b.menuJour.titre || tr('Menu du jour')}{b.menuJour.prix ? ' · ' + formatPrix(b.menuJour.prix, b.devise) : ''}</b>
                <span className="tres-petit">{b.menuJour.plats.slice(0, 4).map((x) => x.nom).join(' · ')}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {offres.length > 0 && (
        <section className="acc-section">
          <h2>{tr('Offres du moment')}</h2>
          <div className="acc-defile">
            {offres.map(({ b, o }) => (
              <button key={b.slug + o.code} type="button" className="acc-offre" onClick={() => ouvrirBoutique(b.slug)}>
                <b>{o.titre || (o.type === 'montant' ? '-' + formatPrix(o.valeur, b.devise) : '-' + o.valeur + ' %')}</b>
                <span className="tres-petit">{b.nom}</span>
                <span className="tres-petit">{[o.minimum > 0 ? tr('dès {0}', [formatPrix(o.minimum, b.devise)]) : tr('sans minimum'), o.modeCible === 'livraison' ? tr('en livraison') : o.modeCible === 'retrait' ? tr('à emporter') : null].filter(Boolean).join(' · ')}</span>
                <span className="acc-offre-code">{tr('Code {0}', [o.code])}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {(compte?.client.favorisProduits || []).length > 0 && (
        <section className="acc-section">
          <h2>{tr('Mes produits favoris')}</h2>
          <div className="acc-defile">
            {compte.client.favorisProduits.slice(0, 12).map((p) => (
              <div key={p.slug + p.produitId} className="acc-favori-produit">
                <button type="button" className="acc-favori-ouvrir" onClick={() => ouvrirBoutique(p.slug, p.nom)}><b className="tronque">{p.nom || tr('Produit')}</b><span className="tres-petit muet tronque">{p.boutique}</span></button>
                <button type="button" className="acc-coeur actif acc-coeur-petit" aria-pressed="true" aria-label={tr('Retirer ce produit des favoris')} onClick={() => basculerFavoriProduit(p).catch(() => {})}><Icone nom="coeur" taille="sm" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      {favorites.length > 0 && (
        <section className="acc-section">
          <h2>{tr('Mes boutiques favorites')}</h2>
          <div className="acc-liste">{favorites.slice(0, 4).map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} favori surCoeur={coeurBoutique} />)}</div>
        </section>
      )}

      {produits.length > 0 && (
        <section className="acc-section">
          <h2>{position ? tr('Produits près de vous') : tr('Produits en vedette')}</h2>
          <div className="acc-defile">
            {produits.map(carteProduit)}
          </div>
        </section>
      )}

      {plusFortePromo > 0 && (
        <button type="button" className="acc-promo-bandeau" onClick={() => { setEcran('promos'); window.scrollTo({ top: 0 }); }}>
          <div className="acc-promo-texte"><b>{tr('Promos')}</b><span className="acc-banniere-go">{tr('Voir')} <Icone nom="droite" taille="sm" /></span></div>
          <span className="acc-promo-rond">−{plusFortePromo}<small>%</small></span>
        </button>
      )}

      {filtrees.length > 0 && (
        <section className="acc-section" id="acc-boutiques">
          <h2>{position ? tr('Boutiques près de vous') : tr('Commerces')}</h2>
          <div className="acc-liste">{filtrees.slice(0, 6).map((b) => <CarteBoutique key={b.slug} b={b} ouvrir={ouvrirBoutique} favori={!!compte?.client.favoris.includes(b.slug)} surCoeur={comptes ? coeurBoutique : undefined} />)}</div>
          {filtrees.length > 6 && <button type="button" className="btn secondaire bloc" onClick={() => { setEcran('boutiques'); window.scrollTo({ top: 0 }); }}>{tr('Voir toutes les boutiques')} ({filtrees.length})</button>}
        </section>
      )}

      {villesAvecBoutiques}
    </div>
  );
  })();
  return <>{corps}{nav}</>;
}
