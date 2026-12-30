'use client';
// ------------------------------------------------------------
// VITRINE D'UN COMMERÇANT : kaislo.com/boutique/nom-du-commerce/ (ou /boutique/?b=nom-du-commerce)
// Le client choisit ses articles, saisit son nom et son numéro, puis la commande s'ouvre sur WhatsApp (message déjà écrit,
// à envoyer au commerçant). La commande est aussi enregistrée dans Kaislo (le commerçant la voit dans « Commandes en ligne »).
// Kaislo n'encaisse rien : le client paie le commerçant comme d'habitude. Aucun suivi publicitaire sur cette page.
// ------------------------------------------------------------
import { lienProduit, messageProduit, partagerTexte } from '@/lib/partage-produit';
import { useEffect, useMemo, useState } from 'react';
import Marque from '@/components/Marque';
import ChatBoutique from '@/components/site/ChatBoutique';
import { ChampTelephone, ChampMotDePasse, ZoneMessage, Icone } from '@/components/ui';
import { erreurMotDePasse } from '@/lib/mot-de-passe';
import { NoteMoyenne } from '@/components/site/NoteMoyenne';
import { pointsDuCompte } from '@/lib/compte-client';
import { REDUCTION_BON_POURCENT } from '@/lib/donnees/points';
import { useCompteClient, basculerFavori, basculerFavoriProduit, estProduitFavori, memoriserAdresse, ouvrirCompte, lireCompte, rattacherCommandes, demanderVerification } from '@/lib/compte-client';
import { ChampCodeWhatsApp, OubliCode } from '@/components/site/VerificationNumero';
import { livraisonActive } from '@/lib/livraison';
import { tr, localeIntl } from '@/lib/i18n';
import { suivreCommande, lireCommandesSuivies } from '@/lib/commandes-client';
import SuiviCommande from '@/components/site/SuiviCommande';
import { appelApi } from '@/lib/api';
import { signalerPanier } from '@/lib/accueil-etat';
import { chemin } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import VisionneuseStories from '@/components/site/VisionneuseStories';
import { normaliserTelephone } from '@/lib/donnees/telephone';
import { prixArticleBoutique, nomsOptions, cleLignePanier, totalPanier, nombreArticles, erreurOptions, lienCommandeWhatsApp, photosCommande } from '@/lib/donnees/boutique';

const cleStockage = (slug) => 'kaislo-panier-' + slug;
const lirePanier = (slug) => { try { return JSON.parse(localStorage.getItem(cleStockage(slug))) || []; } catch { return []; } };
const garderPanier = (slug, panier) => { try { localStorage.setItem(cleStockage(slug), JSON.stringify(panier)); } catch { /* panier gardé en mémoire seulement */ } signalerPanier(slug.replace(/-gros$/, '')); }; // l'icône du panier de l'en-tête de l'accueil se met à jour

// Les personnes qui ont déjà commandé dans cette boutique depuis cet appareil (nom, numéro, adresse) : proposées à la commande suivante.
// Gardé dans l'appareil seulement : la liste des clients d'une boutique n'est jamais montrée au public.
const cleClients = (slug) => 'kaislo-clients-' + slug;
const lireClients = (slug) => { try { const l = JSON.parse(localStorage.getItem(cleClients(slug))); return Array.isArray(l) ? l : []; } catch { return []; } };
const chiffres = (t) => String(t || '').replace(/\D/g, '').slice(-8);
const garderClient = (slug, c) => {
  try {
    const autres = lireClients(slug).filter((x) => chiffres(x.telephone) !== chiffres(c.telephone));
    localStorage.setItem(cleClients(slug), JSON.stringify([c, ...autres].slice(0, 5)));
  } catch { /* non gardé */ }
};

// slugFixe : la boutique s'ouvre dans l'accueil du site (sans adresse propre) ; sinon elle se lit dans l'adresse (démo, lien des grossistes)
// Comment payer le commerçant maintenant (numéros et liens qu'il a lui-même indiqués) : Kaislo n'encaisse rien
function PayerLeCommercant({ moyens, commande, devise, nom }) {
  const [copie, setCopie] = useState('');
  if (!Array.isArray(moyens) || !moyens.length) return null;
  const copier = (texte) => { try { navigator.clipboard?.writeText(texte); setCopie(texte); setTimeout(() => setCopie(''), 2000); } catch { /* pas de presse-papiers */ } };
  return (
    <div className="carte pile" style={{ textAlign: 'left' }}>
      <b>{tr('Payer {0} maintenant (facultatif)', [nom])}</b>
      <p className="petit">{tr('Montant : {0}. Indiquez « commande n° {1} » avec votre paiement.', [formatPrix(commande.total, devise), commande.numero])}</p>
      {moyens.map((m, i) => (
        <div key={i} className="ligne espace" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="petit"><b>{m.operateur || (m.lien ? tr('Lien de paiement') : tr('Paiement'))}</b>{m.numero ? <> · {m.numero}</> : null}{m.titulaire ? <span className="muet"> ({m.titulaire})</span> : null}</span>
          {m.numero && <button type="button" className="btn secondaire petit" onClick={() => copier(m.numero)}>{copie === m.numero ? tr('Copié') : tr('Copier')}</button>}
          {m.lien && <a className="btn secondaire petit" href={m.lien} target="_blank" rel="noopener noreferrer nofollow">{tr('Ouvrir le lien')}</a>}
        </div>
      ))}
      <p className="tres-petit muet">{tr('Vérifiez le nom du bénéficiaire avant de payer. Ce paiement va directement au commerçant : Kaislo ne le reçoit pas et ne peut pas le rembourser.')}</p>
    </div>
  );
}

export default function Boutique({ slugFixe = '', origine = 'accueil', panierOuvertDepart = false }) {
  const [slug, setSlug] = useState(null);
  const [boutique, setBoutique] = useState(null);
  const [erreur, setErreur] = useState('');
  const [categorie, setCategorie] = useState('');
  const [storiesOuvertes, setStoriesOuvertes] = useState(false);
  const [panier, setPanier] = useState([]);
  const [choix, setChoix] = useState(null); // { produit, options: [ids] } : article dont on choisit les options
  const [panierOuvert, setPanierOuvert] = useState(false);
  useEffect(() => { if (panierOuvertDepart && boutique && panier.length) setPanierOuvert(true); }, [panierOuvertDepart, boutique]); // eslint-disable-line react-hooks/exhaustive-deps
  const [envoi, setEnvoi] = useState(null); // commande envoyée : { commande, lien }
  const [occupe, setOccupe] = useState(false);
  const [accepte, setAccepte] = useState(false); // conditions de vente cochées (obligatoire avant de confirmer la commande)
  const [form, setForm] = useState({ nom: '', telephone: '', adresse: '', note: '', site: '' });
  const [message, setMessage] = useState('');
  const [l1, setL1] = useState(false); // commande dans Kaislo (retrait ou livraison, suivi) : seulement quand le chantier est activé
  const [mode, setMode] = useState('livraison');
  const [suiviCle, setSuiviCle] = useState('');
  const [etapeCompte, setEtapeCompte] = useState(null); // 'inscription' | 'connexion' : étape « compte » avant d'envoyer la commande
  const [codeCompte, setCodeCompte] = useState('');
  const [erreurCompte, setErreurCompte] = useState('');
  const [verif, setVerif] = useState(null); // { numero } : code de vérification envoyé par WhatsApp (quand le serveur l'exige), à saisir
  const [codeVerif, setCodeVerif] = useState('');
  const [codePromo, setCodePromo] = useState(''); // code saisi par le client
  const [promo, setPromo] = useState(null); // { code, remise } une fois vérifié par le serveur
  const [payer, setPayer] = useState('livraison'); // comment payer : à la réception, ou en ligne (lot L4, si la boutique l'accepte)
  useEffect(() => { livraisonActive().then(setL1); }, []);
  const compte = useCompteClient();
  // Client connecté : son nom et son numéro sont déjà remplis
  useEffect(() => {
    if (compte) setForm((f) => (f.nom || f.telephone ? f : { ...f, nom: compte.client.nom, telephone: compte.client.telephone }));
  }, [compte?.client?.telephone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [anciens, setAnciens] = useState([]); // clients déjà venus depuis cet appareil
  const [choisi, setChoisi] = useState(null); // numéro du client choisi dans la liste, '' = un autre numéro

  const [demo, setDemo] = useState(null); // identifiant du commerce de démo, ou null
  const [pro, setPro] = useState(''); // clé du lien privé des grossistes (?pro=…) : prix de gros, au carton
  useEffect(() => {
    const params = new URLSearchParams(slugFixe ? '' : window.location.search);
    // Démo : kaislo.com/boutique/?demo=resto-ivoire (articles de la démo, commande gardée dans l'appareil)
    const idDemo = params.get('demo');
    if (idDemo) {
      setDemo(idDemo);
      setSlug('demo-' + idDemo);
      setPanier(lirePanier('demo-' + idDemo));
      import('@/lib/donnees/boutique-demo').then(async (m) => {
        const b = m.estDemo(idDemo) ? await m.boutiqueDemo(idDemo) : null;
        if (b) setBoutique(b); else setErreur(tr('Cette démonstration n’existe pas.'));
      }).catch(() => setErreur(tr('La démonstration n’a pas pu se charger.')));
      return;
    }
    // /boutique/nom-du-commerce/ (page réécrite par le serveur, avec le contenu pour Google) ou ancienne forme /boutique/?b=nom
    const dansLAdresse = /^\/boutique\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(window.location.pathname);
    const s = (slugFixe || params.get('b') || (dansLAdresse ? dansLAdresse[1] : '')).toLowerCase();
    document.getElementById('seo-boutique')?.remove(); // contenu en HTML simple ajouté par le serveur pour Google : la vitrine prend le relais
    const cle = (params.get('pro') || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
    setPro(cle);
    const cleStock = s + (cle ? '-gros' : ''); // le panier de gros et celui du détail ne se mélangent jamais
    setSlug(s);
    if (!s) { setErreur(tr('Adresse de boutique incomplète.')); return; }
    setPanier(lirePanier(cleStock));
    const deja = lireClients(s);
    setAnciens(deja);
    if (deja[0]) { setChoisi(deja[0].telephone); setForm((f) => ({ ...f, nom: deja[0].nom, telephone: deja[0].telephone, adresse: deja[0].adresse || '' })); }
    appelApi('GET', '/public/boutique?b=' + encodeURIComponent(s) + (cle ? '&pro=' + encodeURIComponent(cle) : ''))
      .then((r) => setBoutique(r.boutique))
      .catch((e) => setErreur(e.statut === 404 ? tr('Cette boutique n’existe pas ou est fermée pour le moment.') : (e.horsLigne ? tr('Pas de connexion internet.') : e.message)));
  }, []);

  // Les photos des articles arrivent en vraies images en deux temps (WhatsApp ne permet pas de les joindre dans le lien) :
  // 1. la commande part par le lien WhatsApp (directement au numéro de la boutique) ; 2. « Joindre les photos » ouvre le partage du téléphone,
  // où la discussion avec la boutique est tout en haut puisqu'on vient de lui écrire. Téléphones qui savent partager des images seulement.
  const peutPartagerPhotos = typeof navigator !== 'undefined' && !!navigator.share && !!navigator.canShare;
  const [photosEnvoyees, setPhotosEnvoyees] = useState(false);
  const partagerPhotos = async () => {
    setMessage('');
    try {
      const fichiers = await Promise.all(photosCommande(envoi.commande).slice(0, 6).map(async (u, i) => {
        const blob = await (await fetch(u)).blob();
        return new File([blob], 'article-' + (i + 1) + '.jpg', { type: blob.type || 'image/jpeg' });
      }));
      if (!navigator.canShare({ files: fichiers })) return setMessage(tr('Votre téléphone ne permet pas de joindre les photos : elles s’affichent avec les liens du message.'));
      await navigator.share({ files: fichiers, text: tr('Photos de la commande n° {0}', [envoi.commande.numero]) });
      setPhotosEnvoyees(true);
    } catch (e) {
      if (e?.name !== 'AbortError') setMessage(tr('Impossible de joindre les photos : elles s’affichent avec les liens du message.'));
    }
  };

  const majPanier = (liste) => { setPanier(liste); garderPanier(slug + (pro ? '-gros' : ''), liste); };
  const devise = boutique?.devise;
  const ferme = !!boutique?.pauseJusqua && !demo; // « fermé pour aujourd'hui » : on regarde la carte, on ne commande plus
  // Produit partagé (kaislo.com/?b=nom&p=id) : la carte arrive au milieu de l'écran, mise en avant un instant
  useEffect(() => {
    if (!boutique) return undefined;
    const id = (new URLSearchParams(window.location.search).get('p') || '').slice(0, 60);
    if (!id) return undefined;
    const t = setTimeout(() => {
      const el = [...document.querySelectorAll('[data-produit]')].find((e) => e.getAttribute('data-produit') === id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('vitrine-article-cible');
      setTimeout(() => el.classList.remove('vitrine-article-cible'), 3500);
    }, 500);
    return () => clearTimeout(t);
  }, [boutique]);
  const partagerArticle = (p) => partagerTexte({ titre: p.nom, texte: messageProduit({ nom: p.nom, prix: formatPrix(p.promo ?? p.prix, boutique.devise), boutique: boutique.nom, lien: lienProduit(slug, p.id) }, tr('{0} · {1} chez {2}. Commandez ici : {3}')), lien: lienProduit(slug, p.id) });
  // Les articles avec photo d'abord (ordre du commerçant gardé à l'intérieur de chaque groupe : le tri est stable)
  const produits = useMemo(() => (boutique?.produits || []).filter((p) => !categorie || p.categorieId === categorie).sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0)), [boutique, categorie]);

  const ajouter = (produit, optionIds) => {
    const cle = cleLignePanier(produit.id, optionIds);
    const i = panier.findIndex((l) => l.cle === cle);
    if (i >= 0) majPanier(panier.map((l, j) => (j === i ? { ...l, quantite: Math.min(99, l.quantite + 1) } : l)));
    else majPanier([...panier, { cle, produitId: produit.id, nom: produit.nom, options: nomsOptions(produit, optionIds), optionIds, quantite: pro ? Math.max(1, produit.minimum || 1) : 1, minimum: pro ? Math.max(1, produit.minimum || 1) : 1, prixUnitaire: prixArticleBoutique(produit, optionIds) }]);
  };
  const toucher = (produit) => {
    if ((produit.groupes || []).length) setChoix({ produit, options: [] });
    else ajouter(produit, []);
  };
  // Au prix de gros, descendre sous le minimum retire l'article (le serveur refuse de toute façon une quantité plus petite)
  const changer = (cle, delta) => majPanier(panier.map((l) => (l.cle === cle ? { ...l, quantite: l.quantite + delta } : l)).filter((l) => l.quantite >= (l.minimum || 1)));
  const basculerOption = (g, o) => setChoix((c) => {
    const ids = c.options.includes(o.id) ? c.options.filter((x) => x !== o.id) : (g.type === 'unique' ? [...c.options.filter((x) => !g.options.some((y) => y.id === x)), o.id] : [...c.options, o.id]);
    return { ...c, options: ids };
  });
  const validerOptions = () => {
    const err = erreurOptions(choix.produit, choix.options);
    if (err) return setMessage(err);
    setMessage('');
    ajouter(choix.produit, choix.options);
    setChoix(null);
  };

  const cmd = l1 && !pro && !demo ? boutique?.commande || null : null;
  const modeEff = cmd ? (mode === 'retrait' ? (cmd.retrait ? 'retrait' : 'livraison') : (cmd.livre ? 'livraison' : 'retrait')) : 'livraison';
  // Prix de la livraison : calculé par le serveur selon la distance (base + prix au km), dès que l'adresse est saisie ; jamais saisi par personne
  const [devisLivraison, setDevisLivraison] = useState(null); // { adresse, frais }
  const adresseDevis = form.adresse.trim();
  useEffect(() => {
    if (!cmd || modeEff !== 'livraison' || adresseDevis.length < 6) { setDevisLivraison(null); return undefined; }
    let actif = true;
    const t = setTimeout(() => {
      appelApi('POST', '/public/livraison/devis', { b: slug, adresse: adresseDevis }).then((r) => { if (actif) setDevisLivraison({ adresse: adresseDevis, frais: r.frais }); }).catch(() => { if (actif) setDevisLivraison(null); });
    }, 700);
    return () => { actif = false; clearTimeout(t); };
  }, [cmd, modeEff, adresseDevis, slug]);
  const frais = cmd && modeEff === 'livraison' && devisLivraison?.adresse === adresseDevis ? devisLivraison.frais : 0;

  // Code promo : le serveur le vérifie et calcule la remise (il la recalcule à la commande)
  const verifierPromo = async () => {
    if (!codePromo.trim()) return;
    setMessage('');
    try {
      const r = await appelApi('GET', '/public/coupon?b=' + encodeURIComponent(slug) + '&code=' + encodeURIComponent(codePromo.trim()) + '&total=' + totalPanier(panier) + (cmd ? '&mode=' + modeEff : ''));
      setPromo(r.ok ? { code: r.code, remise: r.remise } : null);
    } catch (err) { setPromo(null); setMessage(err.message); }
  };
  const remise = cmd && promo ? Math.min(promo.remise, totalPanier(panier)) : 0;

  // Bon de points (livraison offerte ou réduction) : proposé aux clients connectés ; le serveur recalcule le montant exact (plafond compris)
  const [bons, setBons] = useState([]);
  const [bonId, setBonId] = useState('');
  useEffect(() => {
    if (!cmd || !compte) { setBons([]); setBonId(''); return undefined; }
    let actif = true;
    pointsDuCompte().then((r) => { if (actif) setBons(r.bons || []); }).catch(() => {});
    return () => { actif = false; };
  }, [cmd, compte?.jeton]); // eslint-disable-line react-hooks/exhaustive-deps
  const bon = bons.find((x) => x.id === bonId) || null;
  const bonValable = !!bon && (bon.type === 'reduction' || modeEff === 'livraison');
  const remiseBon = bonValable && bon.type === 'reduction' ? Math.round((totalPanier(panier) - remise) * REDUCTION_BON_POURCENT) / 100 : 0;
  const fraisOfferts = bonValable && bon.type === 'livraison' ? frais : 0;

  const commander = async (e) => {
    e.preventDefault();
    setMessage('');
    if (form.nom.trim().length < 2) return setMessage(tr('Indiquez votre nom.'));
    if (modeEff === 'livraison' && form.adresse.trim().length < 3) return setMessage(tr('Indiquez votre adresse de livraison (quartier, rue ou repère).'));
    if (cmd && cmd.minimum > 0 && totalPanier(panier) < cmd.minimum) return setMessage(tr('Commande minimum : {0}.', [formatPrix(cmd.minimum, devise)]));
    if (!accepte) return setMessage(tr('Cochez la case pour accepter les conditions de vente avant de confirmer.'));
    const n = normaliserTelephone(form.telephone, boutique.pays);
    if (!n.ok && !demo) return setMessage(n.erreur);
    // Commande dans Kaislo sans compte : on propose d'en créer un maintenant (la commande est gardée, elle part aussitôt après)
    if (!demo && cmd && !compte) { setErreurCompte(''); setCodeCompte(''); return setEtapeCompte('inscription'); }
    await envoyer(compte?.jeton || null, n);
  };

  // Envoie la commande au serveur (jeton : celui du compte client, s'il y en a un)
  const envoyer = async (jeton, n = normaliserTelephone(form.telephone, boutique.pays)) => {
    setOccupe(true);
    try {
      if (demo) {
        // Démonstration : la commande reste dans l'appareil (voir Compte → Commandes en ligne de l'application de démo)
        const m = await import('@/lib/donnees/boutique-demo');
        const commande = await m.passerCommandeDemo(demo, boutique, panier, { nom: form.nom.trim(), telephone: n.ok ? n.affichage : form.telephone, adresse: form.adresse.trim() }, form.note);
        majPanier([]);
        setPanierOuvert(false);
        setEnvoi({ commande, lien: lienCommandeWhatsApp(commande) });
        setOccupe(false);
        return;
      }
      const r = await appelApi('POST', '/public/commande', {
        b: slug, origine, ...(pro ? { pro } : {}), ...(cmd && promo ? { coupon: promo.code } : {}), ...(cmd && bonValable ? { bon: bonId } : {}), ...(cmd ? { mode: modeEff, paiement: cmd.paiementEnLigne && payer === 'en_ligne' ? 'en_ligne' : 'livraison' } : {}), site: form.site, note: form.note, client: { nom: form.nom.trim(), telephone: form.telephone, adresse: form.adresse.trim() },
        lignes: panier.map((l) => ({ produitId: l.produitId, quantite: l.quantite, options: l.optionIds })),
      }, jeton || null);
      if (!r.commande) { setOccupe(false); return; }
      if (jeton && modeEff === 'livraison') memoriserAdresse(form.adresse).catch(() => {}); // l'adresse de livraison rejoint le compte
      setEtapeCompte(null);
      garderClient(slug, { nom: form.nom.trim(), telephone: r.commande.client?.telephone || form.telephone, adresse: form.adresse.trim() });
      const lien = lienCommandeWhatsApp(r.commande);
      majPanier([]);
      if (bonId) { setBonId(''); pointsDuCompte().then((x) => setBons(x.bons || [])).catch(() => {}); } // le bon est consommé
      setPanierOuvert(false);
      setEnvoi({ commande: r.commande, lien });
      // Commande dans Kaislo : le client la suit ici ; WhatsApp reste un bouton pour prévenir la boutique. Sinon, WhatsApp s'ouvre avec le message déjà écrit
      if (r.commande.suivi) suivreCommande({ cle: r.commande.suivi, numero: r.commande.numero, boutique: boutique.nom, le: new Date().toISOString() });
      else window.location.href = lien;
      if (r.commande.paiementUrl) { window.location.href = r.commande.paiementUrl; return; } // paiement en ligne : la page du prestataire
    } catch (err) {
      if (err.statut === 401) { setErreurCompte(err.message); setEtapeCompte('connexion'); } // session expirée ou pas de compte : on le redemande, le panier est intact
      else { setMessage(err.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : err.message); setEtapeCompte(null); } // retour à la commande pour corriger
    }
    setOccupe(false);
  };

  // Créer le compte (ou se connecter) puis envoyer la commande tout de suite : le client ne recommence rien
  const creerCompteEtCommander = async (e) => {
    e.preventDefault();
    setErreurCompte('');
    const n = normaliserTelephone(form.telephone, boutique.pays);
    if (!n.ok) { setEtapeCompte(null); return setMessage(n.erreur); }
    if (etapeCompte === 'inscription' ? erreurMotDePasse(codeCompte) : codeCompte.length < 4) return setErreurCompte(etapeCompte === 'inscription' ? tr(erreurMotDePasse(codeCompte)) : tr('Entrez votre mot de passe.'));
    setOccupe(true);
    // Création : le numéro est d'abord prouvé par un code reçu sur WhatsApp (seulement si le serveur l'exige)
    if (etapeCompte === 'inscription' && !verif) {
      try {
        const v = await demanderVerification({ telephone: n.e164, pays: boutique.pays });
        if (v.verification) { setVerif({ numero: v.numero }); setCodeVerif(''); setOccupe(false); return; }
      } catch (err) { setOccupe(false); return setErreurCompte(err.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : err.message); }
    }
    try {
      await ouvrirCompte(etapeCompte, etapeCompte === 'inscription' ? { telephone: n.e164, pays: boutique.pays, nom: form.nom.trim(), motDePasse: codeCompte, ...(verif ? { codeVerif } : {}) } : { telephone: n.e164, pays: boutique.pays, motDePasse: codeCompte });
      rattacherCommandes(lireCommandesSuivies().map((c) => c.cle)).catch(() => {}); // ses commandes déjà passées depuis cet appareil rejoignent le compte
    } catch (err) {
      setOccupe(false);
      if (etapeCompte === 'inscription' && /déjà un compte/i.test(err.message || '')) { setEtapeCompte('connexion'); return setErreurCompte(tr('Ce numéro a déjà un compte : entrez votre code pour continuer.')); }
      return setErreurCompte(err.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : err.message);
    }
    await envoyer(lireCompte()?.jeton || null, n);
  };

  if (erreur) return <div className="vitrine"><div className="vitrine-centre"><h1>{tr('Boutique indisponible')}</h1><p className="muet">{erreur}</p></div></div>;
  if (!boutique) return <div className="vitrine"><div className="vitrine-centre"><p className="muet">{tr('Chargement…')}</p></div></div>;

  if (suiviCle) return <SuiviCommande cle={suiviCle} surFermer={() => setSuiviCle('')} />;

  if (envoi && envoi.commande.suivi) {
    return (
      <div className="vitrine">
        <div className="vitrine-centre">
          <h1>{tr('Commande n° {0} envoyée', [envoi.commande.numero])}</h1>
          <p>{tr('{0} a reçu votre commande. Suivez-la ici : vous voyez quand elle est acceptée, prête et {1}.', [boutique.nom, envoi.commande.mode === 'retrait' ? tr('retirée') : tr('livrée')])}</p>
          <button className="btn grand" onClick={() => setSuiviCle(envoi.commande.suivi)}>{tr('Suivre ma commande')}</button>
          <a className="btn secondaire" href={envoi.lien}>{tr('Prévenir la boutique sur WhatsApp')}</a>
          <PayerLeCommercant moyens={boutique.moyensPaiement} commande={envoi.commande} devise={devise} nom={boutique.nom} />
          <p className="petit muet">{tr('Total : {0}{1}. Vous payez {2} directement, à la {3} ou comme convenu avec le vendeur. Kaislo n’est pas le vendeur.', [formatPrix(envoi.commande.total, devise), envoi.commande.frais > 0 ? tr(' (livraison comprise)') : '', boutique.nom, envoi.commande.mode === 'retrait' ? tr('remise') : tr('livraison')])}</p>
          <button className="btn fantome" onClick={() => setEnvoi(null)}>{tr('Retour à la boutique')}</button>
        </div>
      </div>
    );
  }

  if (envoi) {
    return (
      <div className="vitrine">
        <div className="vitrine-centre">
          <h1>{tr('Commande n° {0}', [envoi.commande.numero])}</h1>
          <p>{demo ? tr('Dans la vraie boutique, WhatsApp s’ouvrirait ici avec la commande déjà écrite, à envoyer au commerçant. Essayez : le message s’ouvre sans destinataire, envoyez-le à vous-même.') : <>{tr('Il reste une étape :')} <b>{tr('envoyez la commande sur WhatsApp')}</b> {tr('à {0}. Le message est déjà écrit, appuyez sur « Envoyer ».', [boutique.nom])}</>}</p>
          <a className="btn grand" href={envoi.lien}>{peutPartagerPhotos && !demo && photosCommande(envoi.commande).length > 0 ? tr('1. Envoyer la commande sur WhatsApp') : tr('Ouvrir WhatsApp')}</a>
          {peutPartagerPhotos && !demo && photosCommande(envoi.commande).length > 0 && (
            <div className="pile" style={{ gap: 6 }}>
              <button className={'btn grand ' + (photosEnvoyees ? 'secondaire' : '')} onClick={partagerPhotos}>{photosEnvoyees ? tr('✓ Photos envoyées : en renvoyer') : tr('2. Joindre les photos des articles')}</button>
              <p className="petit muet">{tr('Une fois la commande envoyée, touchez ce bouton et choisissez la discussion avec {0} : elle est en haut de la liste. Les photos arrivent comme de vraies images.', [boutique.nom])}</p>
            </div>
          )}
          {message && <p className="alerte">{message}</p>}
          <PayerLeCommercant moyens={boutique.moyensPaiement} commande={envoi.commande} devise={devise} nom={boutique.nom} />
          <p className="petit muet">{tr('Total : {0}. Vous payez {1} directement, à la livraison ou comme convenu avec le vendeur. Kaislo n’est pas le vendeur.', [formatPrix(envoi.commande.total, devise), boutique.nom])}</p>
          <button className="btn secondaire" onClick={() => setEnvoi(null)}>{tr('Retour à la boutique')}</button>
        </div>
      </div>
    );
  }

  const total = totalPanier(panier);
  // Logo ou photo de profil de la boutique : fichier du site (démo) ou image envoyée par le gérant ; rien tant qu'il n'y en a pas
  const logo = !boutique.logo ? null : boutique.logo.startsWith('/') ? chemin(boutique.logo) : demo ? null : chemin('/api/public/boutique-image?b=' + encodeURIComponent(slug) + '&i=' + encodeURIComponent(boutique.logo));
  const image = (p) => (!p.image ? null : p.image.startsWith('/') ? chemin(p.image) : demo ? null : chemin('/api/public/boutique-image?b=' + encodeURIComponent(slug) + '&i=' + encodeURIComponent(p.image)));

  const resto = TYPES_RESTAURATION.includes(boutique.type); // restaurants : page sombre, avec bandeau et rayons en pastilles
  const photoHero = resto ? image(boutique.produits.find((p) => image(p)) || {}) : null;
  const photoRayon = (c) => { const p = boutique.produits.find((x) => x.categorieId === c.id && image(x)); return p ? image(p) : null; };
  return (
    <div className={'vitrine' + (resto ? ' vitrine-resto' : '')}>
      {demo && <p className="vitrine-demo petit">{tr('Boutique de démonstration : votre commande reste sur cet appareil. Vous la retrouvez dans l’application de démo, menu Compte → Commandes en ligne.')}</p>}
      {pro && boutique.gros && <p className="vitrine-demo petit"><b>{tr('Espace grossistes')}</b>{tr(' : prix de gros, vente au carton. Ce lien est réservé aux professionnels qui l’ont reçu de {0}.', [boutique.nom])}</p>}
      <header className="vitrine-tete">
        <div className="vitrine-largeur">
          <div className="vitrine-identite">
            {logo && <img className="vitrine-logo" src={logo} alt={tr('Logo {0}', [boutique.nom])} width="72" height="72" />}
            <div>
              <h1>{boutique.nom}</h1>
              <p className="muet">{[boutique.quartier, boutique.ville].filter(Boolean).join(', ')}</p>
              {boutique.note && <NoteMoyenne note={boutique.note} />}
              {compte && l1 && slug && <button type="button" className="lien petit" aria-pressed={compte.client.favoris.includes(slug)} onClick={() => basculerFavori(slug).catch(() => {})}><Icone nom="coeur" taille="sm" style={{ fill: compte.client.favoris.includes(slug) ? 'currentColor' : 'none', verticalAlign: '-2px' }} /> {compte.client.favoris.includes(slug) ? tr('Boutique favorite') : tr('Mettre la boutique en favori')}</button>}
            </div>
          </div>
          {boutique.description && <p style={{ whiteSpace: 'pre-line' }}>{boutique.description}</p>}
          {boutique.livraison && <p className="petit" style={{ whiteSpace: 'pre-line' }}><b>{tr('Livraison :')}</b> {boutique.livraison}</p>}
          {boutique.stories?.length > 0 && (
            <button type="button" className="vitrine-stories" onClick={() => setStoriesOuvertes(true)}>▶ {tr('Voir les stories ({0})', [boutique.stories.length])}</button>
          )}
          {boutique.menuJour?.plats?.length > 0 && (
            <div className="vitrine-menujour">
              <b>{boutique.menuJour.titre || tr('Menu du jour')}{boutique.menuJour.prix ? ' · ' + formatPrix(boutique.menuJour.prix, boutique.devise) : ''}</b>
              <ul>{boutique.menuJour.plats.map((x, i) => <li key={i}>{x.nom}{x.prix ? <span className="muet"> · {formatPrix(x.prix, boutique.devise)}</span> : null}</li>)}</ul>
            </div>
          )}
          {boutique.offres?.length > 0 && (
            <div className="vitrine-offres">
              {boutique.offres.map((o) => (
                <button key={o.code} type="button" className="vitrine-offre" onClick={() => { setCodePromo(o.code); setMessage(tr('Code {0} ajouté : validez-le dans votre panier', [o.code])); }}>
                  <b>{o.titre || (o.type === 'montant' ? '-' + formatPrix(o.valeur, boutique.devise) : '-' + o.valeur + ' %')}</b>
                  <span className="tres-petit">{[o.minimum > 0 ? tr('dès {0}', [formatPrix(o.minimum, boutique.devise)]) : tr('sans minimum'), o.modeCible === 'livraison' ? tr('en livraison') : o.modeCible === 'retrait' ? tr('à emporter') : null].filter(Boolean).join(' · ')} · {tr('Code {0}', [o.code])}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      {ferme && <p className="alerte vitrine-largeur" role="status">{tr('Cette boutique ne prend plus de commande pour le moment. Elle rouvre {0}.', [new Date(boutique.pauseJusqua).toLocaleString(localeIntl(), { weekday: 'long', hour: '2-digit', minute: '2-digit' })])}</p>}
      {resto && (
        <section className="vitrine-hero vitrine-largeur" style={photoHero ? { '--photo-hero': 'url(' + photoHero + ')' } : undefined}>
          <div className="vitrine-hero-texte">
            {boutique.menuJour?.plats?.length > 0 && <em>{boutique.menuJour.titre || tr('Menu du jour')}</em>}
            <h2>{boutique.menuJour?.plats?.length ? boutique.menuJour.plats.slice(0, 3).map((x) => x.nom).join(' · ') : boutique.nom}</h2>
            <button type="button" className="vitrine-hero-bouton" onClick={() => document.getElementById('vitrine-carte')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{tr('Commander')} →</button>
          </div>
        </section>
      )}
      <main className="vitrine-largeur">
        {resto && boutique.categories.length > 1 && (
          <div className="vitrine-rayons" role="group" aria-label={tr('Catégories')}>
            <button type="button" aria-pressed={!categorie} className={'vitrine-rayon' + (!categorie ? ' actif' : '')} onClick={() => setCategorie('')}><span className="vitrine-rond">✦</span><b>{tr('Tout')}</b></button>
            {boutique.categories.map((c) => (
              <button type="button" key={c.id} aria-pressed={categorie === c.id} className={'vitrine-rayon' + (categorie === c.id ? ' actif' : '')} onClick={() => setCategorie(categorie === c.id ? '' : c.id)}>
                <span className="vitrine-rond">{photoRayon(c) ? <img src={photoRayon(c)} alt="" loading="lazy" /> : (c.nom || '?').trim().charAt(0).toUpperCase()}</span><b>{c.nom}</b>
              </button>
            ))}
          </div>
        )}
        {!resto && boutique.categories.length > 1 && (
          <div className="vitrine-categories" role="group" aria-label={tr('Catégories')}>
            <button type="button" aria-pressed={!categorie} className={'puce' + (!categorie ? ' actif' : '')} onClick={() => setCategorie('')}>{tr('Tout')}</button>
            {boutique.categories.map((c) => <button type="button" key={c.id} aria-pressed={categorie === c.id} className={'puce' + (categorie === c.id ? ' actif' : '')} onClick={() => setCategorie(c.id)}>{c.nom}</button>)}
          </div>
        )}
        {!produits.length && <p className="muet">{tr('Aucun article pour le moment.')}</p>}
        {resto && <h2 id="vitrine-carte" className="vitrine-titre-carte">{tr('Notre carte')}</h2>}
        <div className="vitrine-grille">
          {produits.map((p) => (
            <article key={p.id} data-produit={p.id} className="vitrine-article">
              {slug && <button type="button" className="vitrine-partage" aria-label={tr('Partager ce produit')} onClick={() => partagerArticle(p)}><Icone nom="partager" taille="sm" /></button>}
              {compte && l1 && slug && <button type="button" className={'vitrine-coeur' + (estProduitFavori(compte, slug, p.id) ? ' actif' : '')} aria-pressed={estProduitFavori(compte, slug, p.id)} aria-label={estProduitFavori(compte, slug, p.id) ? tr('Retirer ce produit des favoris') : tr('Mettre ce produit en favori')} onClick={() => basculerFavoriProduit({ slug, produitId: p.id, nom: p.nom, boutique: boutique.nom }).catch(() => {})}>♥</button>}
              {p.promo ? <span className="vitrine-badge">{'−' + Math.round((1 - p.promo / p.prix) * 100) + ' %'}</span> : null}
              <div className="vitrine-photo">{image(p) ? <img src={image(p)} alt={p.nom} loading="lazy" /> : <span aria-hidden="true">{p.emoji || (p.nom || '?').trim().charAt(0).toUpperCase()}</span>}</div>
              <b>{p.nom}</b>
              {p.note && <span className="tres-petit vitrine-note" title={tr('{0} avis', [p.note.nombre])}>★ {p.note.moyenne.toLocaleString(undefined, { maximumFractionDigits: 1 })} <span className="muet">({p.note.nombre})</span></span>}
              <p className="vitrine-prix">
                {formatPrix(p.promo ?? p.prix, devise)}{p.promo ? <>{' '}<s className="muet">{formatPrix(p.prix, devise)}</s></> : null}
                {p.groupes.length ? <span className="petit muet"> · {tr('options')}</span> : null}
                {p.minimum > 1 ? <span className="petit muet"> · {tr('min.')} {p.minimum} {p.uniteGros}</span> : null}
              </p>
              <button className="btn petit bloc" disabled={ferme} onClick={() => toucher(p)}>{tr('Ajouter')}</button>
            </article>
          ))}
        </div>
        <p className="vitrine-pied petit muet"><Marque taille={16} /> {tr('Boutique propulsée par')} <a href="https://kaislo.com">Kaislo</a></p>
        <p className="vitrine-avertissement tres-petit muet">{tr('Cette boutique est tenue par un commerçant indépendant. Kaislo est un outil qui relie les boutiques et leurs clients : Kaislo n’est pas le vendeur et n’est en aucun cas responsable des articles, des photos et autres contenus publiés par la boutique, des prix, de la livraison ni de la vente. Confirmez le prix et la disponibilité avec la boutique avant de payer.')} <a href="/conditions-utilisation/#boutiques-en-ligne">{tr('Lire les règles des boutiques en ligne')}</a> · <a href="/conditions-vente-boutiques/">{tr('Conditions de vente')}</a></p>
      </main>

      {storiesOuvertes && <VisionneuseStories groupes={[{ slug, nom: boutique.nom, logo, stories: boutique.stories }]} surFermer={() => setStoriesOuvertes(false)} surBoutique={() => {}} />}
      {boutique.chat && !demo && !panierOuvert && !choix && <ChatBoutique slug={slug} nomBoutique={boutique.nom} releve={panier.length > 0} />}

      {panier.length > 0 && !panierOuvert && !ferme && (
        <button className="vitrine-barre btn grand bloc" onClick={() => setPanierOuvert(true)}>
          {tr('Voir mon panier ({0}) · {1}', [nombreArticles(panier), formatPrix(total, devise)])}
        </button>
      )}

      {choix && (
        <div className="vitrine-voile" onClick={() => setChoix(null)}>
          <div className="vitrine-feuille" role="dialog" aria-label={choix.produit.nom} onClick={(e) => e.stopPropagation()}>
            <h2>{choix.produit.nom}</h2>
            {choix.produit.groupes.map((g) => (
              <fieldset key={g.id} className="vitrine-groupe">
                <legend>{g.nom}{g.obligatoire ? ' ' + tr('(obligatoire)') : ''}</legend>
                {g.options.map((o) => (
                  <label key={o.id} className="case-accord">
                    <input type={g.type === 'unique' ? 'radio' : 'checkbox'} name={g.id} checked={choix.options.includes(o.id)} onChange={() => basculerOption(g, o)} />
                    <span>{o.nom}{o.prix ? ' (+' + formatPrix(o.prix, devise) + ')' : ''}</span>
                  </label>
                ))}
              </fieldset>
            ))}
            {message && <p className="alerte">{message}</p>}
            <button className="btn grand bloc" onClick={validerOptions}>{tr('Ajouter · {0}', [formatPrix(prixArticleBoutique(choix.produit, choix.options), devise)])}</button>
          </div>
        </div>
      )}

      {panierOuvert && (
        <div className="vitrine-voile" onClick={() => setPanierOuvert(false)}>
          {etapeCompte === 'oubli' ? (
          <div className="vitrine-feuille" role="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{tr('Mot de passe oublié ?')}</h2>
            <OubliCode telephone={normaliserTelephone(form.telephone, boutique.pays).e164 || form.telephone} pays={boutique.pays}
              surFini={() => { const n = normaliserTelephone(form.telephone, boutique.pays); setEtapeCompte(null); envoyer(lireCompte()?.jeton || null, n); }} surRetour={() => setEtapeCompte('connexion')} />
          </div>
          ) : etapeCompte ? (
          <form className="vitrine-feuille" onSubmit={creerCompteEtCommander} onClick={(e) => e.stopPropagation()}>
            <h2>{etapeCompte === 'inscription' ? tr('Dernière étape : créez votre compte') : tr('Connectez-vous pour finir')}</h2>
            <p className="petit muet">{tr('Votre commande est prête, rien n’est perdu : elle est envoyée dès que votre compte est créé. Un compte est nécessaire pour suivre votre commande et régler un éventuel problème.')}</p>
            <p><b>{form.nom || form.telephone}</b> · {normaliserTelephone(form.telephone, boutique.pays).affichage || form.telephone}</p>
            <ChampMotDePasse libelle={tr('Mot de passe')} valeur={codeCompte} surChanger={setCodeCompte} autoComplete={etapeCompte === 'inscription' ? 'new-password' : 'current-password'} criteres={etapeCompte === 'inscription'} autoFocus />
            {etapeCompte === 'inscription' && verif && <ChampCodeWhatsApp numero={verif.numero} valeur={codeVerif} surChanger={setCodeVerif} occupe={occupe}
              renvoyer={async () => { setErreurCompte(''); try { const n = normaliserTelephone(form.telephone, boutique.pays); await demanderVerification({ telephone: n.e164, pays: boutique.pays }); } catch (err) { setErreurCompte(err.message); } }} />}
            {erreurCompte && <p className="alerte">{erreurCompte}</p>}
            <button className="btn grand bloc" type="submit" disabled={occupe || (etapeCompte === 'inscription' && !!verif && codeVerif.length < 6)}>{occupe ? tr('Confirmation…') : etapeCompte === 'inscription' ? tr('Créer mon compte et envoyer la commande') : tr('Me connecter et envoyer la commande')}</button>
            {etapeCompte === 'connexion' && <button type="button" className="lien" disabled={occupe} onClick={() => { setErreurCompte(''); setEtapeCompte('oubli'); }}>{tr('Mot de passe oublié ?')}</button>}
            <button type="button" className="lien" disabled={occupe} onClick={() => { setErreurCompte(''); setCodeCompte(''); setVerif(null); setEtapeCompte(etapeCompte === 'inscription' ? 'connexion' : 'inscription'); }}>{etapeCompte === 'inscription' ? tr('J’ai déjà un compte : me connecter') : tr('Pas encore de compte : en créer un')}</button>
            <button type="button" className="btn fantome bloc" disabled={occupe} onClick={() => setEtapeCompte(null)}>{tr('Retour au panier')}</button>
          </form>
          ) : (
          <form className="vitrine-feuille" onSubmit={commander} onClick={(e) => e.stopPropagation()}>
            <h2>{tr('Mon panier')}</h2>
            {panier.map((l) => (
              <div key={l.cle} className="vitrine-ligne">
                <div className="grandit"><b>{l.nom}</b>{l.options.length ? <span className="petit muet"> ({l.options.join(', ')})</span> : null}<br /><span className="petit">{formatPrix(l.prixUnitaire * l.quantite, devise)}</span></div>
                <div className="vitrine-quantite">
                  <button type="button" className="icone-btn" onClick={() => changer(l.cle, -1)} aria-label={tr('Moins')}>−</button>
                  <b>{l.quantite}</b>
                  <button type="button" className="icone-btn" onClick={() => changer(l.cle, 1)} aria-label={tr('Plus')}>+</button>
                </div>
              </div>
            ))}
            {cmd && (cmd.livre && cmd.retrait) && (
              <div className="pile" role="group" aria-label={tr('Livraison ou retrait')}>
                <span className="petit"><b>{tr('Comment recevoir votre commande ?')}</b></span>
                <div className="ligne" style={{ gap: 8 }}>
                  <button type="button" className={'btn petit ' + (modeEff === 'livraison' ? '' : 'secondaire')} aria-pressed={modeEff === 'livraison'} onClick={() => setMode('livraison')}>{tr('Livraison')}{frais > 0 ? ' · ' + formatPrix(frais, devise) : ''}</button>
                  <button type="button" className={'btn petit ' + (modeEff === 'retrait' ? '' : 'secondaire')} aria-pressed={modeEff === 'retrait'} onClick={() => setMode('retrait')}>{tr('Retrait en boutique')}</button>
                </div>
              </div>
            )}
            {cmd?.paiementEnLigne && (
              <div className="pile" role="group" aria-label={tr('Comment payer ?')}>
                <span className="petit"><b>{tr('Comment payer ?')}</b></span>
                <div className="ligne" style={{ gap: 8 }}>
                  <button type="button" className={'btn petit ' + (payer === 'livraison' ? '' : 'secondaire')} aria-pressed={payer === 'livraison'} onClick={() => setPayer('livraison')}>{tr('À la réception')}</button>
                  <button type="button" className={'btn petit ' + (payer === 'en_ligne' ? '' : 'secondaire')} aria-pressed={payer === 'en_ligne'} onClick={() => setPayer('en_ligne')}>{tr('En ligne maintenant')}</button>
                </div>
              </div>
            )}
            {cmd && cmd.minimum > 0 && <p className="petit muet">{tr('Commande minimum : {0}.', [formatPrix(cmd.minimum, devise)])}</p>}
            {cmd && (
              <div className="pile">
                <div className="ligne" style={{ gap: 8 }}>
                  <input className="saisie grandit" value={codePromo} onChange={(e) => { setCodePromo(e.target.value); setPromo(null); }} placeholder={tr('Code promo')} aria-label={tr('Code promo')} autoCapitalize="characters" maxLength={24} />
                  <button type="button" className="btn secondaire petit" onClick={verifierPromo} disabled={!codePromo.trim()}>{tr('Appliquer')}</button>
                </div>
                {promo && <p className="petit info-verte">{tr('Code {0} appliqué : − {1}', [promo.code, formatPrix(remise, devise)])}</p>}
              </div>
            )}
            {cmd && bons.length > 0 && (
              <div className="pile" role="group" aria-label={tr('Utiliser un bon de points')}>
                <span className="petit"><b>{tr('Utiliser un bon de points')}</b></span>
                <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className={'btn petit ' + (!bonId ? '' : 'secondaire')} aria-pressed={!bonId} onClick={() => setBonId('')}>{tr('Aucun')}</button>
                  {bons.map((x) => (
                    <button key={x.id} type="button" className={'btn petit ' + (bonId === x.id ? '' : 'secondaire')} aria-pressed={bonId === x.id} onClick={() => setBonId(x.id)}>{x.type === 'livraison' ? tr('Livraison offerte') : tr('Réduction de {0} %', [REDUCTION_BON_POURCENT])}</button>
                  ))}
                </div>
                {bon && !bonValable && <p className="tres-petit muet">{tr('Ce bon offre la livraison : choisissez « Livraison » pour l’utiliser.')}</p>}
              </div>
            )}
            {remise > 0 && <p className="petit">{tr('Remise :')} <b>− {formatPrix(remise, devise)}</b></p>}
            {remiseBon > 0 && <p className="petit info-verte">{tr('Bon de points :')} <b>− {formatPrix(remiseBon, devise)}</b></p>}
            {frais > 0 && <p className="petit">{tr('Livraison :')} <b>{fraisOfferts > 0 ? tr('offerte') : formatPrix(frais, devise)}</b></p>}
            <p className="vitrine-total">{tr('Total :')} <b>{formatPrix(total - remise - remiseBon + frais - fraisOfferts, devise)}</b></p>
            {anciens.length > 0 && (
              <div className="pile" role="group" aria-label={tr('Qui commande ?')}>
                <span className="petit"><b>{tr('Qui commande ?')}</b></span>
                {anciens.map((c) => (
                  <button key={c.telephone} type="button" className={'btn petit ' + (choisi === c.telephone ? '' : 'secondaire')} aria-pressed={choisi === c.telephone}
                    onClick={() => { setChoisi(c.telephone); setForm({ ...form, nom: c.nom, telephone: c.telephone, adresse: c.adresse || form.adresse }); }}>{c.nom} · {c.telephone}</button>
                ))}
                <button type="button" className={'btn petit ' + (choisi === '' ? '' : 'secondaire')} aria-pressed={choisi === ''}
                  onClick={() => { setChoisi(''); setForm({ ...form, nom: '', telephone: '', adresse: '' }); }}>{tr('Un autre client, un autre numéro')}</button>
              </div>
            )}
            <label className="champ"><span>{tr('Votre nom')}</span><input value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} autoComplete="name" /></label>
            <ChampTelephone libelle={tr('Votre numéro (WhatsApp)')} pays={boutique.pays} valeur={form.telephone} surChanger={(v) => setForm({ ...form, telephone: v })} verifier={!demo} />
            {modeEff === 'livraison' && compte?.client.adresses.length > 0 && (
              <div className="vitrine-categories">
                {compte.client.adresses.map((a) => <button key={a.adresse} type="button" className={'puce' + (form.adresse === a.adresse ? ' actif' : '')} onClick={() => setForm({ ...form, adresse: a.adresse })}>{a.adresse}</button>)}
              </div>
            )}
            {modeEff === 'livraison' && <label className="champ"><span>{tr('Adresse de livraison')}</span><input value={form.adresse} onChange={(e) => setForm({ ...form, adresse: e.target.value })} autoComplete="street-address" /></label>}
            <label className="champ"><span>{tr('Note pour le vendeur (facultatif)')}</span><ZoneMessage lignes={2} valeur={form.note} surChanger={(v) => setForm((x) => ({ ...x, note: v }))} maxLength={500} /></label>
            <label className="case-accord"><input type="checkbox" checked={accepte} onChange={(e) => setAccepte(e.target.checked)} /><span>{tr('J’ai lu et j’accepte les')} <a href="/conditions-vente-boutiques/" target="_blank" rel="noreferrer">{tr('conditions de vente')}</a> {tr('de la boutique.')}</span></label>
            <input className="vitrine-piege" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} />
            {message && <p className="alerte">{message}</p>}
            {cmd?.paiementEnLigne && payer === 'en_ligne' ? <p className="tres-petit muet">{tr('Après avoir confirmé, vous êtes envoyé sur la page de paiement sécurisée de notre prestataire. {0} reçoit votre commande dès que le paiement est confirmé.', [boutique.nom])}</p> : cmd ? <p className="tres-petit muet">{tr('Après avoir confirmé, {0} reçoit votre commande tout de suite et vous pouvez la suivre ici.', [boutique.nom])}</p> : <p className="tres-petit muet">{tr('Après avoir confirmé, WhatsApp s’ouvre avec votre commande déjà écrite : il suffit de l’envoyer à {0} pour qu’elle soit prise en compte.', [boutique.nom])}</p>}
            <button className="btn grand bloc" type="submit" disabled={occupe}>{occupe ? tr('Confirmation…') : tr('Confirmer la commande')}</button>
            <button type="button" className="btn fantome bloc" onClick={() => setPanierOuvert(false)}>{tr('Continuer mes achats')}</button>
          </form>
          )}
        </div>
      )}
    </div>
  );
}
