'use client';
// ------------------------------------------------------------
// ESPACE COMMERCIAL (/commercial/) : chaque commercial Kaislo voit
//  - son code parrain et son lien d'inscription à partager
//  - ses clients, leur ancienneté et le contrôle des 6 mois
//  - ses commissions (en attente, à payer, payées) et ses primes
// Inscription : le commercial crée lui-même sa demande (code parrain automatique) ; l'équipe Kaislo la valide.
// Connexion : pays + numéro de téléphone + mot de passe (choisi à l'inscription ; les anciens comptes gardent leur code à 6 chiffres).
// ------------------------------------------------------------
import { activerPushNatif } from '@/lib/push-natif';
import { quartiersExemples } from '@/lib/donnees/liste-pays';
import { trouverPays } from '@/lib/pays-visiteur';
import { useCallback, useEffect, useState } from 'react';
import Chargement from '@/components/Chargement';
import { NoterKaislo } from '@/components/AvisKaislo';
import Marque from '@/components/Marque';
import { API_ACTIVE, appelApi } from '@/lib/api';
import { PAYS } from '@/lib/donnees/modeles';
import { SITE_URL, CONTACT_WHATSAPP, chemin } from '@/config';
import { Icone, ChampTelephone, ChampVille, ChampMotDePasse } from '@/components/ui';
import { erreurMotDePasse } from '@/lib/mot-de-passe';
import { BonusHebdo, CarteClient, CarteContrat, totalDevises, deviseDe, vide } from './Commerciaux';
import BulleChat from '@/components/BulleChat';
import CarteProfil from '@/components/CarteProfil';
import { coordonneesDansUrl } from '@/lib/role-url';
import { EnTeteEspace, NavEspace } from '@/components/site/BarreEspace';
import { memoriserEspace, oublierEspace, enregistrerServiceWorker, ADRESSE_SITE, voirLeSite } from '@/lib/espace';

const CLE = 'kaislo-jeton-commercial';
const lireJeton = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
const garderJeton = (j) => { try { j ? localStorage.setItem(CLE, j) : localStorage.removeItem(CLE); } catch { /* rien */ } };

export default function EspaceCommercial() {
  const [etat, setEtat] = useState({ pret: false, jeton: null, infos: null });
  const charger = useCallback(async (jeton) => {
    try {
      const infos = await appelApi('GET', '/commercial/moi', null, jeton);
      memoriserEspace('commercial');
      setEtat({ pret: true, jeton, infos });
    } catch (e) {
      if (e.statut === 401 || e.statut === 403) garderJeton(null);
      setEtat({ pret: true, jeton: null, infos: null });
    }
  }, []);
  // Application Android : notifications natives du commercial (nouveau client avec son code, compte validé)
  useEffect(() => { if (etat.jeton && etat.infos) activerPushNatif(etat.jeton, '/commercial/push-natif'); }, [etat.jeton, etat.infos]);
  useEffect(() => {
    enregistrerServiceWorker(); // installation sur l'écran d'accueil
    const jeton = API_ACTIVE ? lireJeton() : null;
    if (jeton) charger(jeton);
    else setEtat({ pret: true, jeton: null, infos: null });
  }, [charger]);
  const sortir = () => {
    appelApi('POST', '/commercial/deconnexion', null, etat.jeton).catch(() => {});
    garderJeton(null);
    oublierEspace('commercial');
    setEtat({ pret: true, jeton: null, infos: null });
  };

  if (!etat.pret) return <Chargement texte="Ouverture de votre espace…" />;
  if (!API_ACTIVE) return <Cadre><p className="astuce">L’espace commercial fonctionne sur le site hébergé (kaislo.com).</p></Cadre>;
  return (
    <>
      {etat.infos ? <Tableau infos={etat.infos} sortir={sortir} actualiser={() => charger(etat.jeton)} /> : <ConnexionCommercial surConnexion={(jeton) => { garderJeton(jeton); charger(jeton); }} />}
      <BulleChat />
    </>
  );
}

function Cadre({ children }) {
  return (
    <div className="ecran-chargement" style={{ padding: 20 }}>
      <div className="carte pile" style={{ width: '100%', maxWidth: 440 }}>
        <span className="logo"><Marque /> Kaislo · Commerciaux</span>
        {children}
      </div>
    </div>
  );
}

function ConnexionCommercial({ surConnexion }) {
  const [mode, setMode] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inscription') ? 'inscription' : 'connexion'));
  return (
    <Cadre>
      <div className="segment" role="tablist" style={{ marginBottom: 4 }}>
        <button role="tab" aria-selected={mode === 'connexion'} className={mode === 'connexion' ? 'actif' : ''} onClick={() => setMode('connexion')}>Se connecter</button>
        <button role="tab" aria-selected={mode === 'inscription'} className={mode === 'inscription' ? 'actif' : ''} onClick={() => setMode('inscription')}>Créer mon compte</button>
      </div>
      {mode === 'connexion' ? <FormulaireConnexion surConnexion={surConnexion} /> : <FormulaireInscription surConnexion={() => setMode('connexion')} />}
    </Cadre>
  );
}

// Pays du commercial : détecté tout seul (appareil, puis adresse IP), tant qu'il n'a rien saisi ; il peut le changer dans la liste
function usePaysDetecte(setF) {
  useEffect(() => {
    let actif = true;
    trouverPays((p) => { if (actif && p && p !== 'XX') setF((x) => (x.telephone === '' ? { ...x, pays: p } : x)); });
    return () => { actif = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

// Inscription d'un commercial : demande « en attente », l'équipe Kaislo la valide ; le code parrain est créé automatiquement
function FormulaireInscription() {
  const pre = coordonneesDansUrl(); // venu de « Devenir commercial » : nom, numéro et pays déjà remplis
  const [f, setF] = useState({ pays: pre.pays && PAYS.some((x) => x.id === pre.pays) ? pre.pays : 'CI', nom: pre.nom, telephone: pre.tel, ville: '', quartier: '', email: '', pin: '', pin2: '', accepte: false });
  usePaysDetecte(setF);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [envoye, setEnvoye] = useState(null);
  const maj = (c) => (e) => setF({ ...f, [c]: e.target.value });
  const valider = async (e) => {
    e.preventDefault();
    setErreur('');
    if (!f.nom.trim()) return setErreur('Indiquez votre nom');
    if (!f.ville.trim()) return setErreur('Indiquez votre ville');
    if (!f.quartier.trim()) return setErreur('Indiquez votre quartier');
    const faible = erreurMotDePasse(f.pin);
    if (faible) return setErreur(faible);
    if (f.pin !== f.pin2) return setErreur('Les deux mots de passe ne sont pas identiques');
    if (!f.accepte) return setErreur('Merci d’accepter les conditions du programme');
    setEnCours(true);
    try {
      const rep = await appelApi('POST', '/commercial/inscription', { nom: f.nom, telephone: f.telephone, pays: f.pays, ville: f.ville.trim(), quartier: f.quartier.trim(), email: f.email, motDePasse: f.pin, conditionsAcceptees: true });
      setEnvoye(rep);
    } catch (err) { setErreur(err.message); }
    setEnCours(false);
  };
  if (envoye) {
    return (
      <div className="pile">
        <h2>Demande envoyée</h2>
        <p className="info-verte">Merci ! L’équipe Kaislo vérifie votre demande et la valide rapidement. Votre code parrain est déjà réservé : <b>{envoye.code}</b>.</p>
        <p className="petit muet">Dès que votre compte est validé, vous pouvez vous connecter ici avec votre numéro et votre mot de passe, et votre code parrain est accepté par vos clients.</p>
      </div>
    );
  }
  return (
    <>
      <h2>Devenir commercial Kaislo</h2>
      <p className="petit muet">Créez votre compte en une minute. Votre code parrain est généré automatiquement ; l’équipe Kaislo valide ensuite votre demande.</p>
      <form className="pile" onSubmit={valider}>
        <label className="champ"><span>Votre nom et prénom</span><input value={f.nom} onChange={maj('nom')} autoComplete="name" /></label>
        <label className="champ"><span>Pays du numéro</span>
          <select value={f.pays} onChange={maj('pays')}>{PAYS.filter((p) => p.indicatif).map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select>
        </label>
        <ChampTelephone libelle="Votre numéro (WhatsApp de préférence)" pays={f.pays} valeur={f.telephone} surChanger={(v) => setF({ ...f, telephone: v })} />
        <div className="grille-2">
          <ChampVille libelle="Ville" pays={f.pays} valeur={f.ville} surChanger={(v) => setF({ ...f, ville: v })} />
          <label className="champ"><span>Quartier</span><input value={f.quartier} onChange={maj('quartier')} placeholder={'Ex : ' + quartiersExemples(f.pays).split(', ')[0]} /></label>
        </div>
        <label className="champ"><span>E-mail (facultatif)</span><input type="email" value={f.email} onChange={maj('email')} autoComplete="email" /></label>
        <ChampMotDePasse libelle="Choisissez un mot de passe" valeur={f.pin} autoComplete="new-password" surChanger={(v) => setF((x) => ({ ...x, pin: v }))} criteres />
        <ChampMotDePasse libelle="Confirmez le mot de passe" valeur={f.pin2} autoComplete="new-password" surChanger={(v) => setF((x) => ({ ...x, pin2: v }))} identiqueA={f.pin} />
        <label className="case-accord">
          <input type="checkbox" checked={f.accepte} onChange={(e) => setF({ ...f, accepte: e.target.checked })} />
          <span>J’ai lu <a className="lien" href="/devenir-commercial/" target="_blank" rel="noreferrer">les conditions du programme commercial</a> (commission, validation à 6 mois) et j’accepte la <a className="lien" href="/confidentialite/" target="_blank" rel="noreferrer">politique de confidentialité</a>.</span>
        </label>
        {erreur && <p className="alerte">{erreur}</p>}
        <button className="btn bloc" disabled={enCours || !f.accepte}>{enCours ? 'Envoi…' : 'Envoyer ma demande'}</button>
      </form>
    </>
  );
}

function FormulaireConnexion({ surConnexion }) {
  const [f, setF] = useState({ pays: 'CI', telephone: '', pin: '' });
  usePaysDetecte(setF);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const valider = async (e) => {
    e.preventDefault();
    setEnCours(true);
    try { surConnexion((await appelApi('POST', '/commercial/connexion', { pays: f.pays, telephone: f.telephone, motDePasse: f.pin })).jeton); } catch (err) { setErreur(err.message); }
    setEnCours(false);
  };
  return (
    <>
      <h2>Espace commercial</h2>
      <p className="petit muet">Vos clients, vos commissions et votre lien de parrainage.</p>
      <form className="pile" onSubmit={valider}>
        <label className="champ"><span>Pays du numéro</span>
          <select value={f.pays} onChange={(e) => setF({ ...f, pays: e.target.value })}>{PAYS.filter((p) => p.indicatif).map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</select>
        </label>
        <ChampTelephone libelle="Votre numéro" pays={f.pays} valeur={f.telephone} surChanger={(v) => setF({ ...f, telephone: v })} autoFocus />
        <ChampMotDePasse libelle="Mot de passe" valeur={f.pin} surChanger={(v) => setF((x) => ({ ...x, pin: v }))} aide="Les anciens comptes gardent leur code à 6 chiffres." />
        {erreur && <p className="alerte">{erreur}</p>}
        <button className="btn bloc" disabled={enCours}>{enCours ? 'Connexion…' : 'Se connecter'}</button>
      </form>
      <p className="tres-petit muet">Commerçant ou vendeur ? <a className="lien" href={chemin('/app/')}>Connexion Kaislo →</a></p>
      <p className="tres-petit muet">Une question avant de vous inscrire ? <a className="lien" href={'https://wa.me/' + CONTACT_WHATSAPP + '?text=' + encodeURIComponent('Bonjour, je souhaite devenir commercial Kaislo.')} target="_blank" rel="noreferrer">Écrivez-nous sur WhatsApp</a>.</p>
    </>
  );
}

function Tableau({ infos, sortir, actualiser }) {
  const { commercial: c, clients, primes, programme, bonusHebdo, contrat } = infos;
  const [copie, setCopie] = useState(false);
  const lien = SITE_URL + '/app/?inscription=1&ref=' + c.code;
  const remise = Math.round(programme.remiseParrain || 0);
  const texteWhatsApp = 'Bonjour ! Je vous présente Kaislo : la gestion des ventes et du stock, simple, sur téléphone. Essai gratuit de 15 jours' + (remise > 0 ? ', puis environ ' + remise + ' % de remise sur l’abonnement avec mon code ' + c.code : '') + ' : ' + lien;
  const copier = async () => { try { await navigator.clipboard.writeText(lien); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { /* rien */ } };
  const enEssai = clients.filter((x) => x.statut === 'essai').length;
  const abonnes = clients.filter((x) => x.statut === 'actif').length;

  return (
    <div className="site espace-page" style={{ minHeight: '100dvh', background: 'var(--fond)' }}>
      <EnTeteEspace role="Commercial Kaislo" nom={c.nom} actions={[
        { libelle: 'Voir le site', icone: 'lienExterne', href: ADRESSE_SITE, surLien: voirLeSite },
        { libelle: 'Actualiser', icone: 'horloge', surClic: actualiser },
        { libelle: 'Sortir', icone: 'sortie', surClic: sortir },
      ]} />
      <div className="contenu" style={{ maxWidth: 960, margin: '0 auto', paddingTop: 16 }}>
        <div className="carte pile" id="code">
          <p className="petit muet">Votre code parrain</p>
          <p style={{ fontSize: 30, fontWeight: 800, letterSpacing: 2 }}>{c.code}</p>
          <p className="tres-petit muet">Le commerçant le saisit à la création de son compte, ou s’inscrit directement avec votre lien :</p>
          <p className="petit" style={{ wordBreak: 'break-all' }}>{lien}</p>
          <div className="grille-2">
            <button className="btn secondaire" onClick={copier}><Icone nom={copie ? 'ok' : 'carnet'} /> {copie ? 'Lien copié' : 'Copier le lien'}</button>
            <a className="btn" href={'https://wa.me/?text=' + encodeURIComponent(texteWhatsApp)} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> WhatsApp</a>
          </div>
        </div>

        {(() => { // ce que Kaislo doit au commercial : à recevoir maintenant + en attente de validation (par devise)
          const dus = {};
          const dv = deviseDe(c.pays);
          const v = (t) => totalDevises(t, dv);
          for (const t of [c.totaux.a_payer, c.totaux.attente]) for (const [dev, m] of Object.entries(t || {})) dus[dev] = (dus[dev] || 0) + m;
          return (
            <div className="carte pile" style={{ marginTop: 14 }} id="gains">
              <div className="ligne espace" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h3>Kaislo vous doit</h3>
                <b className="vert-texte" style={{ fontSize: '1.3rem' }}>{totalDevises(dus, dv)}</b>
              </div>
              <p className="petit">dont <b>{v(c.totaux.a_payer)}</b> payable au prochain versement, et <b>{v(c.totaux.attente)}</b> en attente (validation du client, ou règlement du mois par le restaurant). Déjà reçu : {v(c.totaux.payee)}.</p>
              {Object.keys(c.totaux.encours || {}).length > 0 && (
                <p className="petit"><span className="badge safran">À venir</span> Ce mois-ci, vos restaurants à la commission vous rapportent déjà environ <b>{totalDevises(c.totaux.encours, deviseDe(c.pays))}</b> : ce n’est pas encore dû, cela le devient à la fin du mois, puis payable quand le restaurant a réglé.</p>
              )}
              <p className="tres-petit muet">Restaurants à la commission : votre part est calculée chaque mois terminé sur ce que Kaislo a gagné sur leurs commandes, et devient payable quand le restaurant a réglé son mois.</p>
            </div>
          );
        })()}

        <div className="kpis" style={{ marginTop: 14 }}>
          <div className="carte kpi"><p className="petit muet">Clients</p><p className="kpi-valeur">{clients.length}</p><p className="sous">{enEssai} en essai · {abonnes} abonné(s)</p></div>
          <div className="carte kpi"><p className="petit muet">Validés</p><p className="kpi-valeur vert-texte">{c.clientsValides}</p><p className="sous">{programme.moisValidation} mois payés et utilisés</p></div>
          <div className="carte kpi"><p className="petit muet">En attente</p><p className="kpi-valeur petit" style={{ fontSize: 17 }}>{totalDevises(c.totaux.attente, deviseDe(c.pays))}</p><p className="sous">avant validation</p></div>
          <div className="carte kpi"><p className="petit muet">À recevoir</p><p className="kpi-valeur petit vert-texte" style={{ fontSize: 17 }}>{totalDevises(c.totaux.a_payer, deviseDe(c.pays))}</p><p className="sous">prochain versement</p></div>
          <div className="carte kpi"><p className="petit muet">Déjà reçu</p><p className="kpi-valeur petit" style={{ fontSize: 17 }}>{totalDevises(c.totaux.payee, deviseDe(c.pays))}</p><p className="sous">depuis le début</p></div>
        </div>

        <div className="grille-ecran deux" style={{ marginTop: 14 }}>
          <div className="pile" id="clients">
            <h3>Vos clients</h3>
            {clients.map((cl) => <CarteClient key={cl.id} cl={cl} />)}
            {!clients.length && <p className="astuce">Pas encore de client. Partagez votre lien : chaque commerce inscrit avec votre code apparaît ici.</p>}
          </div>
          <div className="pile">
            <div className="carte pile" id="regles">
              <h3>Comment vous êtes payé</h3>
              <p className="petit">Vous touchez <b>{c.taux} %</b> de tout ce que paie chaque client pendant ses <b>{programme.dureeMois} premiers mois</b> (formule et postes supplémentaires compris).</p>
              <p className="petit">Au <b>{programme.moisValidation}e mois payé</b>, si le client a enregistré des ventes chaque semaine, vous recevez d’un coup les commissions des mois 1 à {programme.moisValidation}. Ensuite, chaque mois jusqu’au {programme.dureeMois}e.</p>
              <p className="petit muet">Si le client arrête avant {programme.moisValidation} mois, aucune commission n’est due.</p>
              <p className="petit"><b>Restaurants à la commission :</b> pas d’abonnement. Chaque mois terminé, vous touchez <b>{(programme.restaurant || {}).taux ?? 20} %</b> de ce que Kaislo gagne sur les commandes de ce restaurant, pendant <b>{(programme.restaurant || {}).dureeMois ?? 12} mois</b>. C’est versé une fois que le restaurant a réglé son mois à Kaislo.</p>
              <p className="tres-petit muet">Exemple : un restaurant à Abidjan avec 2 postes paie 12 000 + 4 000 = 16 000 FCFA par mois → {c.taux} % = {Math.round(16000 * c.taux / 100).toLocaleString('fr-FR')} FCFA par mois pour vous.</p>
            </div>
            <CarteContrat commercial={c} contrat={contrat} surAccepter={async () => { await appelApi('POST', '/commercial/contrat-accepter', null, lireJeton()); await actualiser(); }} />
            <BonusHebdo semaines={bonusHebdo} />
            <div className="carte pile">
              <h3>Primes</h3>
              {primes.map((p) => (
                <div key={p.clients} className="pile" style={{ gap: 4 }}>
                  <div className="ligne espace petit">
                    <span>{p.clients} clients validés{!vide(p.montant) ? ' · ' + totalDevises(p.montant, deviseDe(c.pays)) : ''}</span>
                    {p.payeeLe ? <span className="badge gris">reçue</span> : p.atteint ? <span className="badge">atteint</span> : <span className="badge safran">{c.clientsValides}/{p.clients}</span>}
                  </div>
                  <div className="jauge"><div style={{ width: Math.min(100, (c.clientsValides / p.clients) * 100) + '%' }} /></div>
                </div>
              ))}
            </div>
            <CarteProfil titre="Mon profil" valeurs={{ nom: c.nom, telephone: c.telephone, email: c.email || '', ville: c.ville || '', quartier: c.quartier || '' }}
              champs={[
                { cle: 'nom', libelle: 'Nom', obligatoire: true, autoComplete: 'name' },
                { cle: 'telephone', libelle: 'Téléphone', lecture: true, aide: 'Le numéro sert à vous connecter. Pour le changer, écrivez à l’équipe Kaislo.' },
                { cle: 'email', libelle: 'E-mail (facultatif)', type: 'email', autoComplete: 'email', placeholder: 'Ajouter une adresse' },
                { cle: 'ville', libelle: 'Ville' },
                { cle: 'quartier', libelle: 'Quartier' },
              ]}
              enregistrer={async (ch) => { try { await appelApi('POST', '/commercial/profil', ch, lireJeton()); actualiser(); return null; } catch (err) { return err.message; } }} />
            <ChangerPin />
        <details className="carte">
          <summary><b>Noter Kaislo</b></summary>
          <div style={{ marginTop: 10 }}><NoterKaislo jeton={lireJeton()} services={['kaislo', 'support']} /></div>
        </details>
          </div>
        </div>
      </div>
      <NavEspace liens={[['code', 'Code', 'utilisateur'], ['gains', 'Gains', 'billet'], ['clients', 'Clients', 'carnet'], ['regles', 'Règles', 'bouclier']]} />
    </div>
  );
}

function ChangerPin() {
  const [f, setF] = useState({ ancien: '', nouveau: '' });
  const [message, setMessage] = useState(null);
  const valider = async (e) => {
    e.preventDefault();
    try {
      await appelApi('POST', '/commercial/pin', f, lireJeton());
      setF({ ancien: '', nouveau: '' });
      setMessage({ ok: true, texte: 'Mot de passe changé' });
    } catch (err) { setMessage({ ok: false, texte: err.message }); }
  };
  return (
    <form className="carte pile" onSubmit={valider}>
      <h3>Changer mon mot de passe</h3>
      <ChampMotDePasse libelle="Mot de passe actuel" valeur={f.ancien} surChanger={(v) => setF((x) => ({ ...x, ancien: v }))} />
      <ChampMotDePasse libelle="Nouveau mot de passe" valeur={f.nouveau} autoComplete="new-password" surChanger={(v) => setF((x) => ({ ...x, nouveau: v }))} criteres />
      {message && <p className={message.ok ? 'info-verte' : 'alerte'}>{message.texte}</p>}
      <button className="btn secondaire">Changer</button>
    </form>
  );
}
