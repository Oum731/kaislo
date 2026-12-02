'use client';
// ------------------------------------------------------------
// Fenêtres liées à la vente : options d'un produit, panier (téléphone),
// ticket, annulation, ticket cuisine, remise, choix du client / de la
// table, scan de code-barres, clôture de la journée.
// ------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { creerLigne, choixComplets, prixDeBase } from '@/lib/donnees/vente';
import { clientsAvecSolde } from '@/lib/donnees/credit';
import { formatDate, formatHeure, formatJourLong, symbole, arrondir } from '@/lib/utils/format';
import { historiqueCaisse } from '@/lib/donnees/cloture';
import { Feuille, Icone, ApercuTicket, ChampMontant, Segment, ImageStockee, initiales } from '@/components/ui';
import { ContenuPanier } from '../ecrans/Caisse';
import BoutonContacts from '../BoutonContacts';
import { venteEnGros } from '@/lib/donnees/gros';
import { lirePoidsBalance } from '@/lib/donnees/poids';
import { seriesEnStock } from '@/lib/donnees/series';
import { estRetour, retoursDe, retourPossible, lignesRetournables, montantLigneRendue, resteARendre, CREDIT as MODE_CREDIT } from '@/lib/donnees/retours';
import { tr, tt } from '@/lib/i18n';

// ---------- Options d'un produit (accompagnement, taille…) ----------
export function FeuilleOptions({ produit }) {
  const s = useKaislo();
  const [choix, setChoix] = useState(() =>
    // Groupe obligatoire avec une seule option : déjà cochée
    Object.fromEntries(produit.groupes.filter((g) => g.obligatoire && g.options.length === 1).map((g) => [g.id, [g.options[0].id]]))
  );
  const [quantite, setQuantite] = useState(1);
  const couleur = s.d.categories.find((c) => c.id === produit.categorieId)?.couleur || 'vert';
  const valide = choixComplets(produit, choix);
  const total = creerLigne(produit, choix, quantite, s.devise()).total;

  const basculer = (g, o) => {
    const actuels = choix[g.id] || [];
    let nouveaux;
    if (g.type === 'unique') nouveaux = actuels.includes(o.id) && !g.obligatoire ? [] : [o.id];
    else nouveaux = actuels.includes(o.id) ? actuels.filter((x) => x !== o.id) : [...actuels, o.id];
    setChoix({ ...choix, [g.id]: nouveaux });
  };

  return (
    <Feuille
      titre={produit.nom}
      sousTitre={s.prix(prixDeBase(produit)) + (prixDeBase(produit) < produit.prix ? ' (promo)' : '')}
      avant={<ImageStockee reference={produit.image} className="mini-photo" alt="" secours={<span className={`mini-emoji teinte-${couleur}`}>{initiales(produit.nom)}</span>} />}
      surFermer={s.fermer}
      pied={
        <div className="ligne">
          <div className="quantite">
            <button onClick={() => setQuantite(Math.max(1, quantite - 1))} aria-label={tr('Moins')}><Icone nom="moins" /></button>
            <span>{quantite}</span>
            <button onClick={() => setQuantite(quantite + 1)} aria-label={tr('Plus')}><Icone nom="plus" /></button>
          </div>
          <button className="btn grandit" disabled={!valide} onClick={() => { s.ajouterAuPanier(produit, choix, quantite); s.fermer(); }}>
            {valide ? tr('Ajouter · {0}', [s.prix(total)]) : tr('Faites un choix')}
          </button>
        </div>
      }
    >
      {produit.groupes.map((g) => {
        const fait = (choix[g.id] || []).length > 0;
        return (
          <div key={g.id} className="groupe-options">
            <div className="groupe-tete">
              <h3>{g.nom}</h3>
              <span className={`badge ${g.obligatoire ? (fait ? '' : 'safran') : 'gris'}`}>
                {g.obligatoire ? (fait ? 'OK' : tr('Obligatoire')) : g.type === 'multiple' ? tr('Plusieurs choix') : tr('Facultatif')}
              </span>
            </div>
            {g.options.map((o) => {
              const coche = (choix[g.id] || []).includes(o.id);
              return (
                <button key={o.id} className={`option ${coche ? 'choisie' : ''}`} onClick={() => basculer(g, o)}>
                  <span className={`coche ${g.type === 'multiple' ? 'carre' : ''}`}>{coche && <Icone nom="ok" taille="sm" style={{ strokeWidth: 3 }} />}</span>
                  <span>{o.nom}{g.stockParOption && produit.stockOptions?.[o.id] !== undefined && <small className={produit.stockOptions[o.id] <= 0 ? 'alerte-texte' : 'muet'}> · {produit.stockOptions[o.id] <= 0 ? tr('épuisé') : tr('reste {0}', [produit.stockOptions[o.id]])}</small>}</span>
                  <span className="supplement">{o.prix > 0 ? '+ ' + s.nombre(o.prix) : o.prix < 0 ? '− ' + s.nombre(-o.prix) : ''}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </Feuille>
  );
}

// ---------- Panier (téléphone) ----------
export function FeuillePanier() {
  const s = useKaislo();
  const t = s.totaux();
  const commande = s.commandeEnCours();
  useEffect(() => {
    if (!s.panier.length) s.fermer();
  }, [s.panier.length]);
  return (
    <Feuille
      titre={commande ? commande.table : tr('Commande')}
      sousTitre={tr('{0} article{1}', [t.nbArticles, t.nbArticles > 1 ? 's' : ''])}
      surFermer={s.fermer}
      pleine
    >
      <ContenuPanier dansFeuille />
    </Feuille>
  );
}

// ---------- Ticket de vente ----------
export function FeuilleTicket({ vente, nouvelle }) {
  const s = useKaislo();
  const retours = estRetour(vente) ? [] : retoursDe(s.d, vente);
  const peutRendre = retourPossible(s.d, vente);
  return (
    <Feuille
      titre={estRetour(vente) ? tr('Retour n° {0}', [vente.numero]) : tr('Ticket n° {0}', [vente.numero])}
      sousTitre={tr('{0} à {1}', [formatDate(vente.date), formatHeure(vente.date)]) + ' · ' + vente.vendeurNom}
      surFermer={s.fermer}
      pleine
      pied={
        <div className="grille-2">
          {s.doitEnvoyerAuPoste(vente) ? (
            <button className="btn secondaire" onClick={() => s.envoyerAuPoste(vente)}>
              <Icone nom="imprimante" /> <span className="tronque">{tr('Imprimer au poste « {0} »', [s.nomPoste(vente.posteId)])}</span>
            </button>
          ) : (
            <button className="btn secondaire" onClick={() => s.imprimerVente(vente)} disabled={s.impressionEnCours}>
              <Icone nom="imprimante" /> {s.impressionEnCours ? tr('Impression…') : tr('Imprimer')}
            </button>
          )}
          <button className="btn" onClick={s.fermer}>{nouvelle ? tr('Nouvelle vente') : tr('Fermer')}</button>
        </div>
      }
    >
      {nouvelle && (
        <div className="succes">
          <div className="rond"><Icone nom="ok" taille="lg" style={{ strokeWidth: 3 }} /></div>
          <h2>{vente.paiement === 'Crédit' ? tr('Noté dans le carnet') : tr('Vente enregistrée')}</h2>
          <p className="muet">{s.prix(vente.total)} · {vente.paiement === 'Crédit' ? vente.clientNom : tt(vente.paiement)}</p>
          {vente.recu > 0 && <p className="info-verte" style={{ marginTop: 12, display: 'inline-block' }}>{tr('Rendre {0}', [s.prix(vente.recu - vente.total)])}</p>}
        </div>
      )}
      {vente.annulee && (
        <p className="alerte" style={{ marginBottom: 14 }}>{tr('Vente annulée par {0} le {1} à {2}{3}', [vente.annulee.par, formatDate(vente.annulee.date), formatHeure(vente.annulee.date), vente.annulee.motif ? ' · ' + vente.annulee.motif : ''])}</p>
      )}
      {!vente.annulee && <EnvoiWhatsApp vente={vente} enAvant={nouvelle && vente.aDistance} />}
      <ApercuTicket lignes={s.lignesVente(vente)} largeur={s.prefs.largeurTicket} />
      {estRetour(vente) && (
        <p className="petit muet" style={{ marginTop: 14 }}>{tr('Retour sur le ticket n° {0} · {1}{2}', [vente.retourDeNumero, tt(vente.paiement), vente.motifRetour ? ' · ' + vente.motifRetour : ''])}</p>
      )}
      {retours.length > 0 && (
        <div className="carte pile" style={{ marginTop: 14 }}>
          <b className="petit">{tr('Articles déjà rendus')}</b>
          {retours.map((r) => <p key={r.id} className="petit">{r.numero} · {formatDate(r.date)} · {s.prix(-r.total)} ({tt(r.paiement)}) · {r.lignes.map((l) => -l.quantite + ' × ' + (l.produitNom || l.nom)).join(', ')}</p>)}
        </div>
      )}
      {peutRendre && (
        <button className="btn secondaire petit bloc" style={{ marginTop: 20 }} onClick={() => s.ouvrir('retourArticle', { vente })}>
          <Icone nom="fermer" taille="sm" /> {tr('Retour d’un article')}</button>
      )}
      {!vente.annulee && !estRetour(vente) && !retours.length && (
        <button className="btn danger petit bloc" style={{ marginTop: 20 }} onClick={() => s.ouvrir('annulation', { vente })}>
          <Icone nom="fermer" taille="sm" /> {tr('Annuler cette vente')}</button>
      )}
    </Feuille>
  );
}

// ---------- Envoi du reçu par WhatsApp (client qui n'est pas sur place) ----------
function EnvoiWhatsApp({ vente, enAvant }) {
  const s = useKaislo();
  const [telephone, setTelephone] = useState(vente.telephoneClient || '');
  const [ouvert, setOuvert] = useState(enAvant || !!vente.telephoneClient);
  const envoyer = () => {
    const lien = s.lienWhatsAppRecu(vente, telephone.trim());
    if (lien) window.open(lien, '_blank', 'noopener');
  };
  if (!ouvert) {
    return (
      <button className="btn secondaire bloc" style={{ marginBottom: 14 }} onClick={() => setOuvert(true)}>
        <Icone nom="whatsapp" /> {tr('Envoyer le reçu par WhatsApp')}</button>
    );
  }
  return (
    <div className={`carte pile ${enAvant ? 'premiers-pas' : ''}`} style={{ marginBottom: 14, padding: 14 }}>
      <b className="petit">{enAvant ? tr('Commande à distance : envoyez le reçu au client') : tr('Envoyer le reçu par WhatsApp')}</b>
      <div className="ligne">
        <input className="saisie grandit" type="tel" inputMode="tel" placeholder={tr('Numéro WhatsApp du client')} value={telephone} onChange={(e) => setTelephone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && envoyer()} />
        <button className="btn" onClick={envoyer} disabled={!telephone.trim()}><Icone nom="whatsapp" /> {tr('Envoyer')}</button>
      </div>
      <BoutonContacts surChoisir={(c) => setTelephone(c.telephone)} />
      <p className="tres-petit muet">{tr('WhatsApp s’ouvre avec le reçu déjà écrit : il ne reste qu’à appuyer sur Envoyer. Le numéro peut être tapé sans l’indicatif du pays.')}</p>
    </div>
  );
}

// ---------- Annulation (PIN du gérant) ----------
export function FeuilleAnnulation({ vente }) {
  const s = useKaislo();
  const [motif, setMotif] = useState('');
  const [pin, setPin] = useState('');
  const [enCours, setEnCours] = useState(false);
  const confirmer = async () => {
    if (enCours) return;
    setEnCours(true);
    const ok = await s.annulerVente(vente, pin, motif); // code vérifié par le serveur pour un commerce en ligne
    setEnCours(false);
    if (!ok) setPin('');
  };
  return (
    <Feuille
      titre={tr('Annuler la vente n° {0}', [vente.numero])}
      sousTitre={s.prix(vente.total) + ' · ' + vente.vendeurNom}
      surFermer={() => s.ouvrir('ticket', { vente })}
      pied={<button className="btn danger bloc" disabled={pin.length < 4 || enCours} onClick={confirmer}>{enCours ? tr('Vérification…') : tr('Confirmer l’annulation')}</button>}
    >
      <div className="pile">
        <label className="champ"><span>{tr('Motif')}</span><input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder={tr('Ex : erreur de saisie, client parti…')} /></label>
        <label className="champ"><span>{tr('Code PIN du gérant')}</span><input className="pin-saisie" type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" onKeyDown={(e) => e.key === 'Enter' && pin.length === 4 && confirmer()} /></label>
        <p className="tres-petit muet">{tr('La vente reste dans l’historique, marquée « Annulée ». Elle ne compte plus dans les totaux ni dans la clôture, et les articles reviennent dans le stock.')}</p>
      </div>
    </Feuille>
  );
}

// ---------- Retour d'un ou plusieurs articles (PIN du gérant) ----------
export function FeuilleRetourArticle({ vente }) {
  const s = useKaislo();
  const { d } = s;
  const lignes = lignesRetournables(d, vente).filter((l) => l.reste > 0);
  const [quantites, setQuantites] = useState({});
  const [mode, setMode] = useState(vente.paiement === MODE_CREDIT ? MODE_CREDIT : (d.commerce.modesPaiement.includes(vente.paiement) ? vente.paiement : d.commerce.modesPaiement[0]));
  const [motif, setMotif] = useState('');
  const [remettre, setRemettre] = useState(true);
  const [pin, setPin] = useState('');
  const [enCours, setEnCours] = useState(false);
  const dev = d.commerce.devise;
  const total = lignes.reduce((n, l) => n + montantLigneRendue(vente, l.ligne, Number(quantites[l.index]) || 0, dev), 0);
  const modes = [...d.commerce.modesPaiement, ...(vente.clientId ? [MODE_CREDIT] : [])];
  const regler = (index, reste, delta) => {
    const q = Math.min(reste, Math.max(0, Math.round(((Number(quantites[index]) || 0) + delta) * 1000) / 1000));
    setQuantites({ ...quantites, [index]: q });
  };
  const confirmer = async () => {
    if (enCours) return;
    setEnCours(true);
    const ok = await s.retournerArticles(vente, quantites, { mode, motif, remettreEnStock: remettre, pin });
    setEnCours(false);
    if (!ok) setPin('');
  };
  return (
    <Feuille
      titre={tr('Retour sur le ticket n° {0}', [vente.numero])}
      sousTitre={tr('Reste à rendre au plus : {0}', [s.prix(resteARendre(d, vente))])}
      surFermer={() => s.ouvrir('ticket', { vente })}
      pied={<button className="btn bloc" disabled={total <= 0 || !motif.trim() || pin.length < 4 || enCours} onClick={confirmer}>{enCours ? tr('Vérification…') : tr('Rendre {0}', [s.prix(total)])}</button>}
    >
      <div className="pile">
        <p className="petit muet">{tr('Choisissez ce que le client rapporte. Le montant rendu est le prix payé, remise comprise.')}</p>
        {lignes.map((l) => {
          const q = Number(quantites[l.index]) || 0;
          return (
            <div key={l.index} className="carte ligne espace" style={{ gap: 8, padding: '10px 12px' }}>
              <span className="grandit" style={{ minWidth: 0 }}>
                <b className="bloc-texte tronque">{l.ligne.nom}</b>
                <span className="tres-petit muet">{tr('{0} vendu(s), {1} déjà rendu(s)', [l.vendu, l.rendu])}{q > 0 ? ' · ' + s.prix(montantLigneRendue(vente, l.ligne, q, dev)) : ''}</span>
              </span>
              <span className="ligne" style={{ gap: 6 }}>
                <button className="btn secondaire petit" onClick={() => regler(l.index, l.reste, -1)} disabled={q <= 0} aria-label={tr('Moins')}>−</button>
                <b style={{ minWidth: 28, textAlign: 'center' }}>{q}</b>
                <button className="btn secondaire petit" onClick={() => regler(l.index, l.reste, 1)} disabled={q >= l.reste} aria-label={tr('Plus')}>+</button>
              </span>
            </div>
          );
        })}
        <label className="champ"><span>{tr('Remboursé par')}</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>{modes.map((m) => <option key={m} value={m}>{m === MODE_CREDIT ? tr('Déduit de sa dette (crédit)') : tt(m)}</option>)}</select>
        </label>
        <label className="champ"><span>{tr('Motif du retour')}</span><input value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={200} placeholder={tr('Ex : article abîmé, mauvaise taille…')} /></label>
        <label className="ligne" style={{ gap: 8 }}>
          <input type="checkbox" checked={remettre} onChange={(e) => setRemettre(e.target.checked)} />
          <span className="petit">{tr('Remettre les articles en stock (décochez s’ils sont abîmés)')}</span>
        </label>
        <label className="champ"><span>{tr('Code PIN du gérant')}</span><input className="pin-saisie" type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" onKeyDown={(e) => e.key === 'Enter' && pin.length === 4 && total > 0 && motif.trim() && confirmer()} /></label>
        <p className="tres-petit muet">{tr('La vente d’origine ne change pas. Le retour est noté en négatif : il baisse le chiffre d’affaires du jour et, si vous rendez des espèces, l’argent attendu en caisse.')}</p>
      </div>
    </Feuille>
  );
}

// ---------- Ticket cuisine ----------
export function FeuilleCuisine({ commande, lignes }) {
  const s = useKaislo();
  return (
    <Feuille
      titre={tr('Envoyé en cuisine')}
      sousTitre={commande.table + ' · ' + tr('{0} article(s)', [lignes.reduce((x, l) => x + l.quantite, 0)])}
      surFermer={() => { s.fermer(); s.allerA('tables'); }}
      pied={
        <div className="grille-2">
          <button className="btn secondaire" onClick={() => s.imprimerCuisine(commande, lignes)}><Icone nom="imprimante" /> {tr('Imprimer')}</button>
          <button className="btn" onClick={() => s.allerA('tables')}>{tr('Retour aux tables')}</button>
        </div>
      }
    >
      <ApercuTicket lignes={s.lignesCuisine(commande, lignes)} largeur={s.prefs.largeurTicket} />
    </Feuille>
  );
}

// ---------- Remise ----------
export function FeuilleRemise() {
  const s = useKaislo();
  const [type, setType] = useState(s.remise?.type || 'pourcent');
  const [valeur, setValeur] = useState(s.remise?.valeur ?? null);
  // Sur téléphone on revient au panier, sur grand écran le panier est déjà visible
  const retour = () => (window.innerWidth < 1024 ? s.ouvrir('panier') : s.fermer());
  const appliquer = (v = valeur) => {
    if (!(v > 0)) return s.message(tr('Indiquez la remise'), 'erreur');
    if (type === 'pourcent' && v > 100) return s.message(tr('La remise ne peut pas dépasser 100 %'), 'erreur');
    s.definirRemise({ type, valeur: v });
    retour();
  };
  return (
    <Feuille titre={tr('Remise sur la vente')} sousTitre={tr('Total actuel : {0}', [s.prix(s.totaux().sousTotal)])} surFermer={retour}
      pied={<button className="btn bloc" onClick={() => appliquer()}>{tr('Appliquer la remise')}</button>}>
      <div className="pile">
        <Segment options={[['pourcent', tr('En %')], ['montant', 'En ' + symbole(s.devise())]]} valeur={type} surChanger={setType} />
        <ChampMontant valeur={valeur} surChanger={setValeur} grand autoFocus placeholder={type === 'pourcent' ? '10' : '0'} />
        {type === 'pourcent' && (
          <div className="puces">
            {[5, 10, 15, 20, 50].map((p) => <button key={p} className="puce" onClick={() => { setValeur(p); }}>{p} %</button>)}
          </div>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Choisir (ou créer) le client pour une vente à crédit ----------
export function FeuilleChoixClient() {
  const s = useKaislo();
  const [recherche, setRecherche] = useState('');
  const [nouveau, setNouveau] = useState(null);
  const clients = clientsAvecSolde(s.d);
  const r = recherche.trim().toLowerCase();
  const liste = clients.filter((c) => !r || c.nom.toLowerCase().includes(r) || (c.telephone || '').includes(r));
  const retour = () => (window.innerWidth < 1024 ? s.ouvrir('panier') : s.fermer());
  const choisir = (c) => {
    useKaislo.setState({ clientCredit: c, paiementChoisi: 'Crédit' });
    // Client grossiste : on le rappelle, sans changer les prix du panier à son insu (le vendeur choisit « Gros » lui-même)
    if (c.gros && venteEnGros(s.d) && !s.modeGros) s.message(tr('{0} est grossiste : choisissez « Gros » pour lui appliquer les prix de gros', [c.nom]), 'erreur');
    retour();
  };
  const creer = () => {
    const res = s.enregistrerClient(nouveau);
    if (res.erreur) return s.message(res.erreur, 'erreur');
    choisir(res.client);
  };

  if (nouveau) {
    return (
      <Feuille titre={tr('Nouveau client')} surFermer={() => setNouveau(null)} pied={<button className="btn bloc" onClick={creer}>{tr('Créer et choisir')}</button>}>
        <div className="pile">
          <label className="champ"><span>{tr('Nom')}</span><input value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} autoFocus placeholder={tr('Ex : Kaislo')} /></label>
          <label className="champ"><span>{tr('Téléphone (pour le rappel WhatsApp)')}</span><input type="tel" value={nouveau.telephone} onChange={(e) => setNouveau({ ...nouveau, telephone: e.target.value })} placeholder={tr('Ex : 06 12 34 56 78')} /></label>
          <BoutonContacts avecNom surChoisir={(c) => setNouveau({ ...nouveau, telephone: c.telephone, nom: nouveau.nom.trim() ? nouveau.nom : c.nomContact })} />
        </div>
      </Feuille>
    );
  }
  return (
    <Feuille titre={tr('Vente à crédit')} sousTitre={tr('Pour quel client ?')} surFermer={retour}
      pied={<button className="btn safran bloc" onClick={() => setNouveau({ nom: recherche, telephone: '', note: '' })}><Icone nom="plus" /> {tr('Nouveau client')}</button>}>
      <label className="recherche" style={{ marginBottom: 12 }}>
        <Icone nom="recherche" taille="sm" />
        <input type="search" placeholder={tr('Rechercher un client…')} value={recherche} onChange={(e) => setRecherche(e.target.value)} autoFocus />
      </label>
      <div className="liste">
        {liste.map((c) => (
          <button key={c.id} className="liste-item" onClick={() => choisir(c)}>
            <span className="avatar gerant">{initiales(c.nom)}</span>
            <span className="grandit"><b className="bloc-texte tronque">{c.nom}</b><span className="tres-petit muet">{c.telephone || '—'}</span></span>
            {c.solde > 0 ? <span className="badge safran">{tr('doit {0}', [s.prix(c.solde)])}</span> : <span className="badge">{tr('À jour')}</span>}
          </button>
        ))}
        {!liste.length && <p className="muet petit" style={{ padding: 16 }}>{tr('Aucun client trouvé. Créez-le avec le bouton ci-dessous.')}</p>}
      </div>
    </Feuille>
  );
}

// ---------- Mettre la commande sur une table ----------
export function FeuilleChoixTable() {
  const s = useKaislo();
  const occupee = (t) => (s.d.commandes || []).some((c) => c.table === t && c.lignes.length);
  return (
    <Feuille titre={tr('Sur quelle table ?')} sousTitre={tr('Les plats partent en cuisine')} surFermer={() => (window.innerWidth < 1024 ? s.ouvrir('panier') : s.fermer())}>
      <div className="grille-tables">
        {s.d.commerce.tables.map((t) => (
          <button key={t} className={`table-carte ${occupee(t) ? 'occupee' : ''}`} style={{ minHeight: 84 }} onClick={() => s.mettreSurTable(t)}>
            <span className="nom">{t}</span>
            <span className="petit">{occupee(t) ? tr('Ajouter à la commande') : tr('Libre')}</span>
          </button>
        ))}
      </div>
    </Feuille>
  );
}

// ---------- Article vendu au poids : quantité pesée (saisie ou lue sur la balance) ----------
export function FeuillePoids({ produit }) {
  const s = useKaislo();
  const [poids, setPoids] = useState(null);
  const [lecture, setLecture] = useState(false);
  const prix = prixDeBase(produit);
  const total = poids > 0 ? arrondir(prix * poids, s.devise()) : 0;
  // Balance reliée en USB / série (navigateur compatible) : on lit son affichage stable
  const lireBalance = async () => {
    setLecture(true);
    let port = null;
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      const lecteur = port.readable.pipeThrough(new TextDecoderStream()).getReader();
      let tampon = '';
      const fin = Date.now() + 5000;
      let trouve = null;
      while (Date.now() < fin && trouve === null) {
        const { value, done } = await lecteur.read();
        if (done) break;
        tampon += value;
        const lignes = tampon.split(/[\r\n]+/);
        tampon = lignes.pop();
        for (const l of lignes) { const q = lirePoidsBalance(l, produit.unite === 'g' ? 'g' : 'kg'); if (q) trouve = q; }
      }
      await lecteur.cancel().catch(() => {});
      if (trouve) setPoids(trouve); else s.message(tr('La balance n’a rien envoyé de lisible : posez l’article et réessayez, ou saisissez le poids.'), 'erreur');
    } catch (e) {
      if (e?.name !== 'NotFoundError') s.message(tr('Balance inaccessible : saisissez le poids à la main.'), 'erreur');
    } finally {
      try { await port?.close(); } catch { /* déjà fermé */ }
      setLecture(false);
    }
  };
  const valider = () => { const err = s.ajouterAuPoids(produit, poids); err ? s.message(err, 'erreur') : s.fermer(); };
  return (
    <Feuille titre={produit.nom} sousTitre={s.prix(prix) + ' / ' + tr(produit.unite)} surFermer={s.fermer}
      pied={<button className="btn bloc" disabled={!(poids > 0)} onClick={valider}>{poids > 0 ? tr('Ajouter · {0}', [s.prix(total)]) : tr('Indiquez le poids')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Poids ou quantité ({0})', [tr(produit.unite)])}</span><ChampMontant valeur={poids} surChanger={setPoids} grand autoFocus /></label>
        {typeof navigator !== 'undefined' && navigator.serial && (
          <button type="button" className="btn secondaire bloc" onClick={lireBalance} disabled={lecture}>{lecture ? tr('Lecture de la balance…') : tr('Lire la balance')}</button>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Appareil avec numéro de série / IMEI : on saisit ou on scanne le numéro ----------
export function FeuilleSerie({ produit, depart = '' }) {
  const s = useKaislo();
  const [serie, setSerie] = useState(depart);
  const enStock = seriesEnStock(produit.id, s.d.mouvements, s.d.ventes);
  const valider = (n = serie) => { const err = s.ajouterAvecSerie(produit, n); err ? s.message(err, 'erreur') : s.fermer(); };
  return (
    <Feuille titre={produit.nom} sousTitre={s.prix(prixDeBase(produit))} surFermer={s.fermer}
      pied={<button className="btn bloc" disabled={!serie.trim()} onClick={() => valider()}>{tr('Ajouter l’appareil · {0}', [s.prix(prixDeBase(produit))])}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('IMEI ou numéro de série')}</span>
          <div className="ligne" style={{ gap: 8 }}>
            <input className="saisie grandit" inputMode="text" autoFocus autoCapitalize="characters" value={serie} onChange={(e) => setSerie(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && serie.trim() && valider()} placeholder={tr('15 chiffres (composez *#06# sur le téléphone)')} />
            <button type="button" className="icone-btn" aria-label={tr('Scanner un code-barres')} onClick={() => s.ouvrir('scan', { surCode: (code) => s.ouvrir('serie', { produit, depart: code }) })}><Icone nom="scan" /></button>
          </div>
        </label>
        {enStock.length > 0 && (
          <div className="pile">
            <span className="petit muet">{tr('Reçus en stock ({0}) : touchez pour choisir', [enStock.length])}</span>
            <div className="ligne" style={{ flexWrap: 'wrap', gap: 6 }}>
              {enStock.slice(0, 40).map((n) => <button key={n} type="button" className="badge" style={{ cursor: 'pointer' }} onClick={() => setSerie(n)}>{n}</button>)}
            </div>
          </div>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Scan de code-barres avec la caméra ----------
export function FeuilleScan({ surCode }) {
  const s = useKaislo();
  const video = useRef(null);
  const [supporte, setSupporte] = useState(true);
  const [code, setCode] = useState('');
  const valider = (c) => { s.fermer(); surCode(String(c).trim()); };

  useEffect(() => {
    let flux = null, actif = true;
    (async () => {
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return setSupporte(false);
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = flux;
        await video.current.play();
        const detecteur = new window.BarcodeDetector();
        const boucle = async () => {
          if (!actif) return;
          try {
            const codes = await detecteur.detect(video.current);
            if (codes.length) return valider(codes[0].rawValue);
          } catch { /* image pas encore prête */ }
          setTimeout(boucle, 250);
        };
        boucle();
      } catch {
        setSupporte(false);
      }
    })();
    return () => { actif = false; flux?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <Feuille titre={tr('Scanner un article')} sousTitre={tr('Visez le code-barres avec la caméra')} surFermer={s.fermer}>
      <div className="pile">
        {supporte ? (
          <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 16, background: '#000', aspectRatio: '4/3', objectFit: 'cover' }} />
        ) : (
          <p className="astuce">{tr('Le scan par caméra n’est pas disponible sur ce navigateur. Tapez le code, ou utilisez un lecteur de code-barres (il remplit la recherche tout seul).')}</p>
        )}
        <div className="ligne">
          <input className="saisie grandit" inputMode="numeric" placeholder={tr('Code-barres')} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && valider(code)} />
          <button className="btn" onClick={() => valider(code)}>{tr('OK')}</button>
        </div>
        {s.estDemoActuel() && <p className="tres-petit muet">{tr('Démo : essayez 6111000000011 (huile) ou 6111000000103 (lait).')}</p>}
      </div>
    </Feuille>
  );
}

// ---------- Ouverture de la caisse du jour ----------
export function FeuilleOuverture() {
  const s = useKaislo();
  const [fond, setFond] = useState(s.d.commerce.fondDeCaisse || 0);
  const [note, setNote] = useState('');
  const derniere = historiqueCaisse(s.d).find((x) => x.fermeLe);
  const ouvrir = () => {
    if (s.ouvrirCaisse(fond, note)) s.fermer();
  };
  return (
    <Feuille titre={tr('Ouverture de la journée')} sousTitre={formatJourLong(new Date()) + ' · ' + s.utilisateur.nom} surFermer={s.fermer}
      pied={<button className="btn grand bloc" onClick={ouvrir}><Icone nom="ok" /> {tr('Ouvrir la journée')}</button>}>
      <div className="pile">
        <p className="petit">{tr('Comptez l’argent liquide dont vous disposez avant la première vente.')}</p>
        <label className="champ"><span>{tr('Fond de départ compté')}</span><ChampMontant valeur={fond} surChanger={(v) => setFond(v || 0)} grand autoFocus /></label>
        {derniere && (
          <p className="tres-petit muet">{tr('Dernière fermeture : {0} à {1} par {2} · espèces comptées {3}', [formatDate(derniere.fermeLe), formatHeure(derniere.fermeLe), derniere.fermePar, s.prix(derniere.cloture?.compte ?? 0)])}</p>
        )}
        <label className="champ"><span>{tr('Note (facultatif)')}</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ex : billets de 200 manquants pour la monnaie')} /></label>
      </div>
    </Feuille>
  );
}

// ---------- Fermeture de la journée (avec le total vendu par article) ----------
export function FeuilleCloture() {
  const s = useKaislo();
  const [compte, setCompte] = useState(null);
  const [note, setNote] = useState('');
  const session = s.caisseOuverte();
  const c = s.calculClotureEnCours();
  if (!session || !c) {
    return (
      <Feuille titre={tr('Fermeture de la journée')} surFermer={s.fermer}>
        <p className="astuce">{tr('La journée n’est pas ouverte.')}</p>
      </Feuille>
    );
  }
  const ecart = compte === null ? null : Math.round((compte - c.attendu) * 100) / 100;

  return (
    <Feuille titre={tr('Fermeture de la journée')} sousTitre={tr('Ouverte à {0} par {1}', [formatHeure(session.ouverteLe), session.ouvertePar])} surFermer={s.fermer} pleine large
      pied={
        <button className="btn grand bloc" disabled={ecart === null} onClick={() => s.fermerCaisse(compte, note)}>
          <Icone nom={s.imprimante.connectee ? 'imprimante' : 'ok'} /> {s.imprimante.connectee ? tr('Fermer la journée et imprimer') : tr('Fermer la journée')}
        </button>
      }>
      <div className="grille-ecran deux">
        <div className="pile">
          <div className="carte">
            <div className="ligne espace"><b>{tr('Ventes ({0} tickets)', [c.nbVentes])}</b><b className="chiffre">{s.prix(c.totalVentes)}</b></div>
            {c.parPaiement.map((p) => (
              <div key={p.mode} className="ligne espace petit" style={{ marginTop: 8 }}>
                <span className="muet">{tt(p.mode)} ({p.nb}){p.rembourse > 0 ? tr(' + crédits remboursés {0}', [s.prix(p.rembourse)]) : ''}</span>
                <span className="chiffre">{s.prix(p.total + (p.rembourse || 0))}</span>
              </div>
            ))}
            {c.totalRecu !== undefined && <div className="ligne espace" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--bordure)' }}><b>{tr('Total reçu (hors crédit)')}</b><b className="chiffre">{s.prix(c.totalRecu)}</b></div>}
            {c.totalRemises > 0 && <div className="ligne espace petit" style={{ marginTop: 8 }}><span className="muet">{tr('Remises accordées')}</span><span className="chiffre">{s.prix(c.totalRemises)}</span></div>}
            {c.nbAnnulees > 0 && <p className="tres-petit muet" style={{ marginTop: 8 }}>{tr('{0} vente(s) annulée(s), non comptée(s)', [c.nbAnnulees])}</p>}
          </div>
          <ArticlesVendus c={c} />
        </div>
        <div className="pile">
          <div className="carte pile">
            <h3>{tr('Espèces en main')}</h3>
            <div className="ligne espace petit"><span className="muet">{tr('Fond de départ (ouverture)')}</span><span className="chiffre">{s.prix(c.fondDeCaisse)}</span></div>
            <div className="ligne espace petit"><span className="muet">{tr('+ Ventes en espèces')}</span><span className="chiffre">{s.prix(c.ventesEspeces)}</span></div>
            {c.remboursementsEspeces > 0 && <div className="ligne espace petit"><span className="muet">{tr('+ Crédits remboursés en espèces')}</span><span className="chiffre">{s.prix(c.remboursementsEspeces)}</span></div>}
            <div className="ligne espace petit"><span className="muet">{tr('− Dépenses payées avec les espèces')}</span><span className="chiffre">{s.prix(c.depensesCaisse)}</span></div>
            {c.attendu < 0 && <p className="astuce">{tr('Les dépenses payées avec les espèces dépassent les espèces reçues. Vérifiez les dépenses du jour.')}</p>}
            <div className="ligne espace" style={{ paddingTop: 10, borderTop: '1px solid var(--bordure)' }}><b>{tr('Espèces attendues')}</b><span className="kpi-valeur" style={{ margin: 0 }}>{s.prix(c.attendu)}</span></div>
          </div>
          <div className="carte pile">
            <h3>{tr('Comptez les billets et pièces')}</h3>
            <ChampMontant valeur={compte} surChanger={setCompte} grand placeholder={tr('Montant compté')} />
            {ecart !== null && (
              <div className={`ecart ${ecart === 0 ? 'juste' : ecart < 0 ? 'rouge' : 'safran'}`} style={{ marginTop: 0 }}>
                <Icone nom={ecart === 0 ? 'ok' : 'alerte'} />
                {ecart === 0 ? tr('Comptes justes') : ecart < 0 ? tr('Manque {0}', [s.prix(-ecart)]) : tr('Excédent {0}', [s.prix(ecart)])}
              </div>
            )}
            <label className="champ"><span>{tr('Note (facultatif)')}</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ex : 2 billets abîmés mis de côté')} /></label>
          </div>
        </div>
      </div>
    </Feuille>
  );
}

// Total vendu par article (quantité et montant)
function ArticlesVendus({ c }) {
  const s = useKaislo();
  const liste = c.parArticle || [];
  return (
    <div className="carte">
      <div className="ligne espace"><h3>{tr('Articles vendus')}</h3><span className="badge gris">{tr('{0} articles', [c.nbArticles ?? liste.reduce((x, a) => x + a.quantite, 0)])}</span></div>
      <div style={{ marginTop: 8 }}>
        {liste.map((a) => (
          <div key={a.nom} className="ligne espace petit article-vendu">
            <span className="tronque"><b className="chiffre">{a.quantite} ×</b> {a.nom}</span>
            <span className="chiffre">{s.prix(a.total)}</span>
          </div>
        ))}
        {!liste.length && <p className="muet petit">{tr('Aucun article vendu.')}</p>}
      </div>
    </div>
  );
}

// ---------- Résumé d'une journée de vente (après fermeture ou depuis l'historique) ----------
export function FeuilleTicketCloture({ cloture }) {
  const s = useKaislo();
  return (
    <Feuille titre={tr('Résumé de la journée de vente')} sousTitre={tr('Fermée le {0} à {1} · {2}', [formatDate(cloture.date), formatHeure(cloture.date), cloture.utilisateurNom])} surFermer={s.fermer} pleine large
      pied={
        <div className="pile" style={{ gap: 8 }}>
          <a className="btn secondaire bloc" href={s.lienResumeJournee(cloture)} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> {tr('M’envoyer le résumé sur WhatsApp')}</a>
          <div className="grille-2">
            <button className="btn secondaire" onClick={() => s.imprimerCloture(cloture)} disabled={s.impressionEnCours}><Icone nom="imprimante" /> {tr('Imprimer')}</button>
            <button className="btn" onClick={s.fermer}>{tr('Terminer')}</button>
          </div>
        </div>
      }>
      <div className="grille-ecran deux">
        <div className="pile">
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            <div className="carte kpi"><p className="petit muet">{tr('Ventes')}</p><p className="kpi-valeur">{s.prix(cloture.totalVentes)}</p><p className="sous">{tr('{0} tickets', [cloture.nbVentes])}</p></div>
            <div className="carte kpi"><p className="petit muet">{tr('Écart du jour')}</p><p className="kpi-valeur" style={{ color: cloture.ecart === 0 ? 'var(--vert)' : cloture.ecart < 0 ? 'var(--rouge)' : 'var(--safran-fonce)' }}>{cloture.ecart === 0 ? tr('Juste') : (cloture.ecart > 0 ? '+' : '') + s.prix(cloture.ecart)}</p><p className="sous">{tr('compté {0}', [s.prix(cloture.compte)])}</p></div>
          </div>
          <div className="carte petit pile">
            <p><b>{tr('Ouverture :')}</b> {formatDate(cloture.debut)} à {formatHeure(cloture.debut)}{cloture.ouvertePar ? ' par ' + cloture.ouvertePar : ''}</p>
            <p><b>{tr('Fermeture :')}</b> {tr('{0} à {1} par {2}', [formatDate(cloture.date), formatHeure(cloture.date), cloture.utilisateurNom])}</p>
            {cloture.note && <p><b>{tr('Note :')}</b> {cloture.note}</p>}
          </div>
          <ArticlesVendus c={cloture} />
        </div>
        <div>
          <p className="section-titre" style={{ marginTop: 0 }}>{tr('Ticket de fermeture')}</p>
          <ApercuTicket lignes={s.lignesCloture(cloture)} largeur={s.prefs.largeurTicket} />
        </div>
      </div>
    </Feuille>
  );
}

// ---------- Addition séparée : choisir les articles payés maintenant par un client de la table ----------
export function FeuilleDiviser() {
  const s = useKaislo();
  const [sel, setSel] = useState({});
  const total = s.panier.reduce((x, l, i) => x + (Number(sel[i]) || 0) * l.prixUnitaire, 0);
  const maj = (i, delta) => setSel((c) => ({ ...c, [i]: Math.max(0, Math.min(s.panier[i].quantite, (Number(c[i]) || 0) + delta)) }));
  const nb = Object.values(sel).reduce((x, q) => x + (Number(q) || 0), 0);
  return (
    <Feuille
      titre={tr('Diviser l’addition')}
      sousTitre={tr('Touchez + sur ce que cette personne paie maintenant')}
      surFermer={s.fermer}
      pied={<button className="btn grand bloc" disabled={!nb} onClick={() => { s.diviserTable(sel); s.fermer(); }}>{tr('Encaisser ces articles')} · {s.prix(total)}</button>}
    >
      <div className="pile">
        {s.panier.map((l, i) => (
          <div key={i} className="ligne espace">
            <span className="grandit">{l.nom}<br /><span className="petit muet">{s.prix(l.prixUnitaire)} × {l.quantite}</span></span>
            <span className="ligne" style={{ gap: 8 }}>
              <button type="button" className="icone-btn" aria-label={tr('Moins')} onClick={() => maj(i, -1)}>−</button>
              <b style={{ minWidth: 24, textAlign: 'center' }}>{Number(sel[i]) || 0}</b>
              <button type="button" className="icone-btn" aria-label={tr('Plus')} onClick={() => maj(i, 1)}>+</button>
            </span>
          </div>
        ))}
        <div className="grille-2">
          <button type="button" className="btn secondaire" onClick={() => setSel(Object.fromEntries(s.panier.map((l, i) => [i, l.quantite])))}>{tr('Tout')}</button>
          <button type="button" className="btn secondaire" onClick={() => setSel({})}>{tr('Rien')}</button>
        </div>
        <p className="tres-petit muet">{tr('Le reste de la table reste ouvert, avec ce qui n’est pas encore payé. Une remise éventuelle n’est pas reprise sur un paiement partiel.')}</p>
      </div>
    </Feuille>
  );
}
