'use client';
// ------------------------------------------------------------
// MON COMPTE (client) : numéro + mot de passe. On y retrouve, sur tous ses appareils : ses adresses, ses boutiques favorites
// et l'historique de ses commandes. Pas de SMS : un code oublié se règle avec Kaislo (WhatsApp).
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { PAYS } from '@/lib/donnees/modeles';
import { ChampTelephone, ChampMotDePasse, Icone } from '@/components/ui';
import { CONTACT_WHATSAPP, chemin } from '@/config';
import { adresseRole } from '@/lib/role-url';
import { formatPrix } from '@/lib/utils/format';
import { lireCommandesSuivies } from '@/lib/commandes-client';
import { tr, tt } from '@/lib/i18n';
import { useCompteClient, ouvrirCompte, actualiserCompte, enregistrerProfil, commandesDuCompte, basculerFavoriProduit, rattacherCommandes, fermerCompte, supprimerCompte, demanderVerification } from '@/lib/compte-client';
import { ChampCodeWhatsApp, OubliCode } from '@/components/site/VerificationNumero';
import APropos from '@/components/site/APropos';
import PointsClient, { usePoints } from '@/components/site/PointsClient';
import ChatBoutique from '@/components/site/ChatBoutique';
import { useEnDirect } from '@/lib/rafraichir';
import { NoterKaislo, InviteAvisKaislo } from '@/components/AvisKaislo';
import { useHistorique, viderHistorique, retirerRecherche } from '@/lib/historique-client';
import { fixerTexteRecherche, demanderRetourAccueil } from '@/lib/accueil-etat';
import { appelApi } from '@/lib/api';

const erreurTexte = (e) => (e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message);

const ROLES = () => [['vendeur', tr('Vendeur')], ['livreur', tr('Livreur')], ['commercial', tr('Commercial')]];

const DESCRIPTIONS_ROLES = () => [
  ['vendeur', tr('Vendeur'), tr('Créez votre commerce ou votre restaurant sur Kaislo et vendez en ligne.')],
  ['livreur', tr('Livreur'), tr('Envoyez votre candidature : l’équipe Kaislo l’examine et vous confirme.')],
  ['commercial', tr('Commercial'), tr('Créez votre compte commercial et présentez Kaislo aux commerçants.')],
];

/** Envoie la personne vers le formulaire de son rôle (nom, numéro et pays déjà remplis). */
function allerAuFormulaire(role, c) {
  const adresse = adresseRole(role, { nom: c?.nom, telephone: c?.telephone, pays: c?.pays });
  if (adresse && typeof window !== 'undefined') window.location.assign(chemin(adresse));
}

// Choix facultatif à la création du compte : la personne arrive ensuite directement sur le formulaire de son rôle
function ChoixRole({ valeur, surChoix }) {
  return (
    <div className="pile" style={{ gap: 6 }}>
      <b className="petit">{tr('Je veux aussi devenir')}</b>
      <div className="acc-puces" style={{ justifyContent: 'flex-start' }}>
        {ROLES().map(([id, nom]) => <button key={id} type="button" className={'acc-puce' + (valeur === id ? ' actif' : '')} aria-pressed={valeur === id} onClick={() => surChoix(valeur === id ? '' : id)}>{nom}</button>)}
      </div>
    </div>
  );
}

function Formulaire({ pays: paysDepart }) {
  const [mode, setMode] = useState('connexion');
  const [f, setF] = useState({ nom: '', telephone: '', pays: PAYS.some((p) => p.id === paysDepart && p.id !== 'XX') ? paysDepart : 'MA', motDePasse: '', roleSouhaite: '' });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [verif, setVerif] = useState(null); // { numero } : code envoyé par WhatsApp, à saisir (le serveur ne le demande que si WhatsApp est configuré)
  const [codeVerif, setCodeVerif] = useState('');
  const rattacher = () => rattacherCommandes(lireCommandesSuivies().map((c) => c.cle)).catch(() => {}); // les commandes déjà passées depuis cet appareil rejoignent le compte
  const envoyerCodeVerif = async () => {
    setErreur(''); setOccupe(true);
    try { const v = await demanderVerification({ telephone: f.telephone, pays: f.pays }); if (v.verification) { setVerif({ numero: v.numero }); setCodeVerif(''); } return v.verification; } catch (x) { setErreur(erreurTexte(x)); return null; } finally { setOccupe(false); }
  };
  const envoyer = async (e) => {
    e.preventDefault();
    setErreur('');
    if (mode === 'inscription' && !verif) { // numéro à prouver : code envoyé par WhatsApp avant de créer le compte
      const requise = await envoyerCodeVerif();
      if (requise !== false) return; // code envoyé (true) ou erreur affichée (null) ; false : pas de vérification demandée, on crée le compte
    }
    setOccupe(true);
    try {
      const { roleSouhaite, ...sansRole } = f; // le rôle ne part plus au serveur : on envoie la personne vers le formulaire
      await ouvrirCompte(mode, mode === 'inscription' ? { ...sansRole, ...(verif ? { codeVerif } : {}) } : { telephone: f.telephone, pays: f.pays, motDePasse: f.motDePasse });
      await rattacher();
      if (mode === 'inscription' && roleSouhaite) allerAuFormulaire(roleSouhaite, { nom: f.nom, telephone: f.telephone, pays: f.pays });
    } catch (x) { setErreur(erreurTexte(x)); }
    setOccupe(false);
  };
  if (mode === 'oubli') return <OubliCode telephone={f.telephone} pays={f.pays} surFini={rattacher} surRetour={() => setMode('connexion')} />;
  return (
    <form className="pile" onSubmit={envoyer}>
      <div className="segment" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'connexion'} className={mode === 'connexion' ? 'actif' : ''} onClick={() => setMode('connexion')}>{tr('Me connecter')}</button>
        <button type="button" role="tab" aria-selected={mode === 'inscription'} className={mode === 'inscription' ? 'actif' : ''} onClick={() => setMode('inscription')}>{tr('Créer mon compte')}</button>
      </div>
      {mode === 'inscription' && <label className="champ"><span>{tr('Votre nom')}</span><input value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} maxLength={60} autoComplete="name" required /></label>}
      <label className="champ"><span>{tr('Pays')}</span>
        <select value={f.pays} onChange={(e) => setF({ ...f, pays: e.target.value })}>{PAYS.filter((p) => p.id !== 'XX').map((p) => <option key={p.id} value={p.id}>{tt(p.nom)}</option>)}</select>
      </label>
      <ChampTelephone libelle={tr('Votre numéro (WhatsApp)')} pays={f.pays} valeur={f.telephone} surChanger={(v) => setF({ ...f, telephone: v })} />
      <ChampMotDePasse libelle={tr('Mot de passe')} valeur={f.motDePasse} surChanger={(v) => setF({ ...f, motDePasse: v })} autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'} criteres={mode === 'inscription'} />
      {mode === 'inscription' && <ChoixRole valeur={f.roleSouhaite} surChoix={(r) => setF({ ...f, roleSouhaite: r })} />}
      {mode === 'inscription' && verif && <ChampCodeWhatsApp numero={verif.numero} valeur={codeVerif} surChanger={setCodeVerif} renvoyer={envoyerCodeVerif} occupe={occupe} />}
      {erreur && <p className="alerte">{erreur}</p>}
      <button className="btn grand" disabled={occupe || f.motDePasse.length < (mode === 'inscription' ? 8 : 4) || (!!verif && codeVerif.length < 6)}>{mode === 'inscription' ? (verif ? tr('Valider et créer mon compte') : tr('Créer mon compte')) : tr('Me connecter')}</button>
      {mode === 'connexion' && <p className="tres-petit muet"><button type="button" className="lien" onClick={() => setMode('oubli')}>{tr('Mot de passe oublié ?')}</button></p>}
    </form>
  );
}

const ETAPE = () => ({ nouvelle: tr('Commande envoyée'), confirmee: tr('Acceptée par la boutique'), prete: tr('Prête'), en_route: tr('En route'), annulee: tr('Annulée') });

const ETAPE_COURTE = () => ({ nouvelle: tr('Envoyée'), confirmee: tr('Acceptée'), prete: tr('Prête'), en_route: tr('En route'), annulee: tr('Annulée') });

/** Écran « Commandes » (onglet du menu) : les commandes avec leurs ARTICLES (photo, quantité), filtrables par boutique ; chacune ouvre son suivi et permet d'écrire à la boutique. */
export function CommandesClient({ ouvrirSuivi, surBoutiques, surCompte }) {
  const compte = useCompteClient();
  const [commandes, setCommandes] = useState(null);
  const [boutique, setBoutique] = useState(''); // filtre : nom de la boutique, '' = toutes
  const [ecrire, setEcrire] = useState(null); // { slug, nom } : discussion ouverte avec la boutique
  // Relevé à l'ouverture, puis toutes les 15 secondes : le statut d'une commande change sous les yeux du client
  const charger = () => {
    if (compte) { commandesDuCompte().then(setCommandes).catch(() => setCommandes((c) => c || [])); return; }
    // Sans compte : les commandes de cet appareil, relues une à une
    const locales = lireCommandesSuivies().slice(0, 10);
    Promise.all(locales.map((l) => appelApi('GET', '/public/commande-suivi?cle=' + encodeURIComponent(l.cle))
      .then((r) => ({ ...r.commande, cle: l.cle, numero: r.commande.numero ?? l.numero, boutique: r.commande.boutique || l.boutique, articles: r.commande.lignes || [] }))
      .catch(() => ({ cle: l.cle, numero: l.numero, boutique: l.boutique, statut: null, articles: [] })))).then(setCommandes);
  };
  useEffect(() => { charger(); }, [!!compte]); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(charger, 15000);
  const boutiques = [...new Set((commandes || []).map((o) => o.boutique).filter(Boolean))];
  const liste = (commandes || []).filter((o) => !boutique || o.boutique === boutique);
  const titre = (o) => { const a = o.articles || []; return a.length ? a[0].nom + (a.length > 1 ? ' ' + tr('et {0} autre(s)', [a.length - 1]) : '') : tr('Commande n° {0}', [o.numero]); };
  const libelleStatut = (o) => (o.statut === 'livree' ? (o.mode === 'retrait' ? tr('Retirée') : tr('Livrée')) : o.statut === 'annulee' ? tr('Annulée') : (ETAPE_COURTE()[o.statut] || o.statut));
  return (
    <div className="acc">
      <h1 className="acc-titre-ecran">{tr('Commandes')}</h1>
      {commandes === null && <p className="acc-rien">{tr('Chargement…')}</p>}
      {commandes?.length === 0 && (
        <div className="acc-vide">
          <span className="acc-vide-icone"><Icone nom="ventes" /></span>
          <h2>{tr('Aucune commande')}</h2>
          <button type="button" className="btn" onClick={surBoutiques}>{tr('Voir les commerces')}</button>
          {!compte && <button type="button" className="btn secondaire" onClick={surCompte}>{tr('Me connecter')}</button>}
        </div>
      )}
      {compte && (commandes || []).some((o) => o.statut === 'livree') && <InviteAvisKaislo jeton={compte.jeton} surOuvrir={surCompte} />}
      {boutiques.length > 1 && (
        <div className="acc-puces" role="group" aria-label={tr('Filtrer par boutique')}>
          <button type="button" className={'acc-puce' + (!boutique ? ' actif' : '')} onClick={() => setBoutique('')}>{tr('Toutes')}</button>
          {boutiques.map((b) => <button key={b} type="button" className={'acc-puce' + (boutique === b ? ' actif' : '')} onClick={() => setBoutique(boutique === b ? '' : b)}>{b}</button>)}
        </div>
      )}
      <div className="acc-liste">
        {liste.map((o) => (
          <div key={o.cle} className="acc-commande-carte">
            <button type="button" className="acc-commande-ligne" onClick={() => ouvrirSuivi(o.cle)}>
              <span className="acc-commande-photos">
                {(o.articles || []).slice(0, 3).map((a, i) => (a.photo ? <img key={i} src={a.photo} alt="" width="44" height="44" loading="lazy" /> : <span key={i} className="acc-commande-vignette">{(a.nom || '?').charAt(0).toUpperCase()}</span>))}
                {!(o.articles || []).length && <span className="acc-commande-icone"><Icone nom="ventes" /></span>}
              </span>
              <span className="acc-commande-infos">
                <b>{titre(o)}</b>
                <span className="tres-petit muet">{(o.articles || []).slice(0, 3).map((a) => a.quantite + ' × ' + a.nom).join(' · ')}</span>
                <span className="tres-petit muet">n° {o.numero}{o.creeLe ? ' · ' + new Date(o.creeLe).toLocaleDateString() : ''}{o.total != null ? ' · ' + formatPrix(o.total, o.devise) : ''}</span>
              </span>
              {o.statut && <span className={'badge' + (o.statut === 'livree' ? '' : o.statut === 'annulee' ? ' gris' : ' safran')}>{libelleStatut(o)}</span>}
            </button>
            <div className="acc-commande-pied">
              <span className="tres-petit muet">{o.boutique}</span>
              {(o.slug || o.whatsapp) && <button type="button" className="lien petit" onClick={() => (o.slug ? setEcrire({ slug: o.slug, nom: o.boutique }) : window.open('https://wa.me/' + o.whatsapp, '_blank'))}>{tr('Écrire à la boutique')}</button>}
            </div>
          </div>
        ))}
      </div>
      {ecrire && <ChatBoutique slug={ecrire.slug} nomBoutique={ecrire.nom} ouvertDepart sansBulle surFermer={() => setEcrire(null)} />}
    </div>
  );
}

function Rangee({ icone, titre, sous, surClic, danger }) {
  return (
    <button type="button" className={'acc-rangee' + (danger ? ' danger' : '')} onClick={surClic}>
      <span className="acc-rangee-icone"><Icone nom={icone} /></span>
      <span className="acc-rangee-texte"><b>{titre}</b>{sous && <span className="tres-petit muet">{sous}</span>}</span>
      <Icone nom="droite" className="muet" />
    </button>
  );
}

/** Écran « Compte » : un menu de rubriques (profil, adresses, favoris, rôle, à propos), chacune sur son écran. Les commandes ont leur propre onglet. */
function Connecte({ compte, boutiques, ouvrirBoutique, surCommandes }) {
  const c = compte.client;
  const hist = useHistorique();
  const [section, setSection] = useState(null); // null = le menu
  const [points] = usePoints();
  const [nom, setNom] = useState(c.nom);
  const [nouvelle, setNouvelle] = useState('');
  const [message, setMessage] = useState('');
  const [suppression, setSuppression] = useState(null); // mot de passe saisi pendant la suppression
  useEffect(() => { actualiserCompte().catch(() => {}); }, []);
  const agir = async (promesse, ok) => { setMessage(''); try { await promesse; if (ok) setMessage(ok); } catch (e) { setMessage(erreurTexte(e)); } };
  const nomBoutique = (slug) => boutiques.find((b) => b.slug === slug)?.nom || slug;

  const TITRES = { points: tr('Mes points'), profil: tr('Mon profil'), adresses: tr('Mes adresses'), favoris: tr('Mes favoris'), historique: tr('Mon historique'), role: tr('Devenir vendeur, livreur ou commercial'), avis: tr('Noter Kaislo'), apropos: tr('À propos') };
  if (section) {
    return (
      <div className="pile">
        <div className="ligne" style={{ gap: 10 }}>
          <button type="button" className="bouton-retour" onClick={() => { setSection(null); setMessage(''); }} aria-label={tr('Retour au compte')}><Icone nom="gauche" /></button>
          <h2 style={{ margin: 0 }}>{TITRES[section]}</h2>
        </div>
        {section === 'points' && <PointsClient />}
        {section === 'profil' && (
          <>
            <div className="carte pile">
              <p className="petit muet">{c.telephone}</p>
              <label className="champ"><span>{tr('Votre nom')}</span><input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} /></label>
              {nom.trim() !== c.nom && nom.trim().length > 1 && <button className="btn secondaire" onClick={() => agir(enregistrerProfil({ nom }), tr('Nom enregistré.'))}>{tr('Enregistrer')}</button>}
            </div>
            {suppression === null ? (
              <button className="lien petit" onClick={() => setSuppression('')}>{tr('Supprimer mon compte')}</button>
            ) : (
              <div className="carte pile">
                <p className="petit">{tr('Entrez votre mot de passe pour supprimer définitivement votre compte (adresses, favoris, historique). Les boutiques gardent leurs commandes.')}</p>
                <input className="saisie" type="password" autoComplete="current-password" value={suppression} onChange={(e) => setSuppression(e.target.value)} aria-label={tr('Mot de passe')} />
                <div className="grille-2">
                  <button className="btn secondaire" onClick={() => setSuppression(null)}>{tr('Annuler')}</button>
                  <button className="btn danger" disabled={suppression.length < 4} onClick={() => agir(supprimerCompte(suppression))}>{tr('Supprimer')}</button>
                </div>
              </div>
            )}
          </>
        )}
        {section === 'adresses' && (
          <div className="carte pile">
            {c.adresses.length === 0 && <p className="petit muet">{tr('Aucune adresse enregistrée : la prochaine adresse de livraison sera gardée ici.')}</p>}
            {c.adresses.map((a) => (
              <div key={a.adresse} className="ligne espace petit">
                <span>{a.adresse}</span>
                <button className="lien petit" onClick={() => agir(enregistrerProfil({ adresses: c.adresses.filter((x) => x.adresse !== a.adresse) }))}>{tr('Supprimer')}</button>
              </div>
            ))}
            <div className="ligne" style={{ gap: 8 }}>
              <input className="saisie grandit" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} placeholder={tr('Quartier, rue ou repère')} maxLength={200} aria-label={tr('Nouvelle adresse')} />
              <button className="btn secondaire" disabled={nouvelle.trim().length < 3} onClick={() => agir(enregistrerProfil({ adresses: [...c.adresses, { libelle: tr('Adresse'), adresse: nouvelle }] }).then(() => setNouvelle('')))}>{tr('Ajouter')}</button>
            </div>
          </div>
        )}
        {section === 'favoris' && (
          <div className="pile">
            <p className="petit muet">{tr('Le cœur d’un produit et celui d’une boutique sont indépendants : mettez en favori ce que vous voulez, séparément.')}</p>
            <div className="carte pile">
              <b>{tr('Boutiques')}</b>
              {c.favoris.length === 0 && <p className="petit muet">{tr('Aucune boutique en favori.')}</p>}
              {c.favoris.map((slug) => (
                <div key={slug} className="ligne espace">
                  <button className="lien" onClick={() => ouvrirBoutique(slug)}><Icone nom="coeur" taille="sm" style={{ fill: 'currentColor', verticalAlign: '-2px' }} /> {nomBoutique(slug)}</button>
                  <button className="lien petit" onClick={() => agir(enregistrerProfil({ favoris: c.favoris.filter((s) => s !== slug) }))}>{tr('Retirer')}</button>
                </div>
              ))}
            </div>
            <div className="carte pile">
              <b>{tr('Produits')}</b>
              {(c.favorisProduits || []).length === 0 && <p className="petit muet">{tr('Aucun produit en favori : touchez le cœur d’un produit.')}</p>}
              {(c.favorisProduits || []).map((p) => (
                <div key={p.slug + p.produitId} className="ligne espace">
                  <button className="lien" onClick={() => ouvrirBoutique(p.slug, p.nom)}><Icone nom="coeur" taille="sm" style={{ fill: 'currentColor', verticalAlign: '-2px' }} /> {p.nom || tr('Produit')} <span className="muet petit">· {p.boutique || nomBoutique(p.slug)}</span></button>
                  <button className="lien petit" onClick={() => agir(basculerFavoriProduit(p))}>{tr('Retirer')}</button>
                </div>
              ))}
            </div>
          </div>
        )}
        {section === 'historique' && (
          <div className="pile">
            <p className="petit muet">{tr('Vos dernières recherches et les boutiques ou produits que vous avez consultés, pour retrouver vos habitudes. Vous seul les voyez, et vous pouvez tout effacer.')}</p>
            <div className="carte pile">
              <div className="ligne espace"><b>{tr('Recherches récentes')}</b>{hist.recherches.length > 0 && <button className="lien petit" onClick={() => viderHistorique('recherches')}>{tr('Effacer')}</button>}</div>
              {hist.recherches.length === 0 && <p className="petit muet">{tr('Aucune recherche pour le moment.')}</p>}
              <div className="acc-puces">
                {hist.recherches.slice(0, 12).map((r) => (
                  <span key={r.q} className="acc-puce acc-puce-histo">
                    <button type="button" onClick={() => { fixerTexteRecherche(r.q); demanderRetourAccueil(); }}>{r.q}</button>
                    <button type="button" aria-label={tr('Retirer cette recherche')} onClick={() => retirerRecherche(r.q)}>×</button>
                  </span>
                ))}
              </div>
            </div>
            <div className="carte pile">
              <div className="ligne espace"><b>{tr('Consultés récemment')}</b>{hist.vus.length > 0 && <button className="lien petit" onClick={() => viderHistorique('vus')}>{tr('Effacer')}</button>}</div>
              {hist.vus.length === 0 && <p className="petit muet">{tr('Aucune boutique ni produit consulté pour le moment.')}</p>}
              {hist.vus.slice(0, 15).map((v, i) => (
                <div key={v.slug + v.produit + i} className="ligne espace">
                  <button className="lien" onClick={() => ouvrirBoutique(v.slug, v.produit)}>{v.produit ? v.produit + ' · ' : ''}{v.nom || nomBoutique(v.slug)}</button>
                  <span className="tres-petit muet">{new Date(v.le).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
            <div className="carte pile">
              <b>{tr('Mes commandes')}</b>
              <p className="petit muet">{tr('Retrouvez toutes vos commandes passées, avec leurs articles, dans l’onglet Commandes.')}</p>
              <button type="button" className="btn secondaire petit" onClick={surCommandes}>{tr('Voir mes commandes')}</button>
            </div>
            {(hist.recherches.length > 0 || hist.vus.length > 0) && <button type="button" className="btn danger petit" onClick={() => viderHistorique('tout')}>{tr('Effacer tout mon historique')}</button>}
          </div>
        )}
        {section === 'role' && (
          <div className="pile">
            <p className="petit muet">{tr('Choisissez ce que vous voulez devenir : vous arrivez directement sur le bon formulaire, avec votre nom et votre numéro déjà remplis.')}</p>
            {DESCRIPTIONS_ROLES().map(([id, nom, texte]) => (
              <button key={id} type="button" className="liste-item carte" style={{ textAlign: 'left', flexWrap: 'nowrap' }} onClick={() => allerAuFormulaire(id, c)}>
                <span className="texte-commerce"><b className="bloc-texte">{tr('Devenir {0}', [nom.toLowerCase()])}</b><span className="tres-petit muet bloc-texte">{texte}</span></span>
                <Icone nom="droite" className="muet" />
              </button>
            ))}
          </div>
        )}
        {section === 'avis' && <NoterKaislo jeton={compte.jeton} services={['kaislo', 'commandes', 'livraison', 'support']} />}
        {section === 'apropos' && <APropos toujours />}
        {message && <p className="petit" role="status">{message}</p>}
      </div>
    );
  }

  return (
    <div className="pile">
      <h1 className="acc-titre-ecran">{tr('Compte')}</h1>
      <div className="carte acc-profil-tete">
        <span className="acc-avatar" aria-hidden="true">{(c.nom || '?').trim().charAt(0).toUpperCase()}</span>
        <div><b>{c.nom}</b><p className="petit muet">{c.telephone}</p></div>
      </div>
      <div className="acc-rangees">
        <Rangee icone="etoile" titre={tr('Mes points')} sous={points ? tr('{0} points · inviter des amis', [points.solde]) : tr('Inviter des amis')} surClic={() => setSection('points')} />
        <Rangee icone="utilisateur" titre={tr('Mon profil')} surClic={() => setSection('profil')} />
        <Rangee icone="pin" titre={tr('Mes adresses')} sous={c.adresses.length ? String(c.adresses.length) : null} surClic={() => setSection('adresses')} />
        <Rangee icone="coeur" titre={tr('Mes favoris')} sous={(c.favoris.length + (c.favorisProduits || []).length) ? tr('{0} boutique(s) · {1} produit(s)', [c.favoris.length, (c.favorisProduits || []).length]) : null} surClic={() => setSection('favoris')} />
        <Rangee icone="horloge" titre={tr('Mon historique')} sous={tr('Recherches et consultations')} surClic={() => setSection('historique')} />
        <Rangee icone="clients" titre={tr('Devenir vendeur, livreur ou commercial')} surClic={() => setSection('role')} />
        <Rangee icone="etoile" titre={tr('Noter Kaislo')} sous={tr('Application, commandes, livraison')} surClic={() => setSection('avis')} />
        <Rangee icone="carnet" titre={tr('À propos')} surClic={() => setSection('apropos')} />
        <Rangee icone="sortie" titre={tr('Me déconnecter')} danger surClic={() => fermerCompte()} />
      </div>
    </div>
  );
}

export default function CompteClient({ pays, boutiques = [], surFermer, ouvrirBoutique, surCommandes }) {
  const compte = useCompteClient();
  return (
    <div className="annuaire">
      {!compte && <h1 className="acc-titre-ecran">{tr('Compte')}</h1>}
      {compte ? <Connecte compte={compte} boutiques={boutiques} ouvrirBoutique={ouvrirBoutique} surCommandes={surCommandes} /> : <><Formulaire pays={pays} /><APropos /></>}
    </div>
  );
}
