'use client';
// ------------------------------------------------------------
// ACCUEIL DE L'APPLICATION :
//  - créer un commerce (inscription en 3 étapes)
//  - se connecter avec son NUMÉRO DE TÉLÉPHONE + CODE PIN
//  - essayer une démo
// Tous les champs fonctionnent au clavier (ordinateur ou téléphone) :
// Entrée valide, Tab passe au champ suivant.
// ------------------------------------------------------------
import { coordonneesDansUrl } from '@/lib/role-url';
import { quartiersExemples } from '@/lib/donnees/liste-pays';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useKaislo } from '@/store/kaislo';
import { COMMERCES_DEMO } from '@/lib/donnees/demo';
import { telephoneDejaUtilise } from '@/lib/donnees/stockage';
import { TYPES_COMMERCE, PAYS, paysParId, paysDuNavigateur, cleTelephone } from '@/lib/donnees/modeles';
import { reglementRestauration, typeRefuse } from '@/lib/donnees/restauration';
import { ConfirmationRestauration } from './AvisRestauration';
import { symbole, NOMS_DEVISES } from '@/lib/utils/format';
import { CONTACT_WHATSAPP, chemin } from '@/config';
import { appelApi } from '@/lib/api';
import { memoriserEspace } from '@/lib/espace';
import { nomPropre, nomPropreSiUniforme } from '@/lib/donnees/saisie';
import { messageVillePays } from '@/lib/ville-pays';
import { Icone, Avatar, ImageStockee, ChampTelephone, ChampVille, ChampTypePrecis, ChampPaysPrecis, SelecteurLangueDiscret, ChampMotDePasse } from '@/components/ui';
import { erreurMotDePasse } from '@/lib/mot-de-passe';
import { normaliserTelephone } from '@/lib/donnees/telephone';
import { nomBiometrie } from '@/lib/biometrie';
import InstallerApp from './InstallerApp';
import { commercesDeLAppareil, fichierDeLAppareil } from '@/lib/donnees/recuperation';
import Marque from '@/components/Marque';
import { tr, tt, langueActive } from '@/lib/i18n';
import { trouverPays } from '@/lib/pays-visiteur';
import { lireInvitation } from '@/lib/invitation';
import { JOURS_BONUS_FILLEUL } from '@/lib/donnees/parrainage';
import { REGLES_TARIFS } from '@/lib/donnees/tarifs';

export default function Connexion() {
  const s = useKaislo();
  const e = s.etapeConnexion;
  return (
    <div className="connexion">
      <div className="connexion-panneau">
       <div className="connexion-haut">
        <i className="connexion-halo h1" aria-hidden="true" /><i className="connexion-halo h2" aria-hidden="true" /><i className="connexion-halo h3" aria-hidden="true" />
        <Link href="/" className="logo logo-haut"><Marque /> {tr('Kaislo')}</Link>
        <p className="connexion-accroche">{tr('Gérez vos ventes et votre stock, partout.')}</p>
        <p className="connexion-sous">{tr('Caisse, stock et boutique en ligne pour votre commerce')}</p>
       </div>
       <div className="connexion-carte">
        {(e === 'connexion' || e === 'inscription') && (
          <div className="connexion-onglets" data-actif={e} role="group" aria-label={tr('Connexion')}>
            <i className="connexion-curseur" aria-hidden="true" />
            <button type="button" aria-pressed={e === 'connexion'} className={e === 'connexion' ? 'actif' : ''} onClick={() => useKaislo.setState({ etapeConnexion: 'connexion' })}>{tr('Connexion')}</button>
            <button type="button" aria-pressed={e === 'inscription'} className={e === 'inscription' ? 'actif' : ''} onClick={() => useKaislo.setState({ etapeConnexion: 'inscription' })}>{tr('Inscription')}</button>
          </div>
        )}
        <div className="ligne espace connexion-barre">
          {e !== 'accueil' && (e === 'inscription' || !s.d || s.estDemoActuel()) ? (
            <button className="bouton-rond" onClick={s.retourConnexion} aria-label={tr('Retour')}>
              <Icone nom="gauche" />
            </button>
          ) : <span />}
          {/* Choix de la langue : discret, visible dès l'accueil */}
          <SelecteurLangueDiscret langue={langueActive()} surChanger={s.changerLangue} />
        </div>
        {e === 'accueil' && <Accueil />}
        {e === 'inscription' && <Inscription />}
        {e === 'connexion' && <ConnexionTelephone />}
        {e === 'suspendu' && s.d && <CommerceSuspendu />}
       </div>
       <p className="tres-petit muet centre connexion-pied">{tr('© {0} Amorac · Kaislo', [new Date().getFullYear()])}</p>
      </div>
    </div>
  );
}

function Accueil() {
  const s = useKaislo();
  const pays = paysParId(s.prefs.paysDemo || 'MA');
  return (
    <div>
      <div className="intro">
        <h1>{tr('Gérez les ventes et le stock de votre commerce, partout dans le monde.')}</h1>
        <p>{tr('Restaurants, épiceries, boutiques, bars, boulangeries : enregistrez vos ventes en quelques touches, suivez votre stock et le crédit de vos clients, et sachez chaque soir ce que vous avez gagné. Toutes les devises. Vos clients vous paient comme d’habitude : Kaislo n’encaisse jamais l’argent.')}</p>
      </div>
      <button className="btn grand bloc" onClick={() => useKaislo.setState({ etapeConnexion: 'connexion' })}>
        <Icone nom="sortie" /> {tr('Se connecter')}</button>
      <button className="btn secondaire bloc" style={{ marginTop: 10 }} onClick={() => useKaislo.setState({ etapeConnexion: 'inscription' })}>
        <Icone nom="plus" /> {tr('Créer mon commerce')}</button>
      <p className="tres-petit muet centre" style={{ marginTop: 8 }}>{tr('Essai gratuit de 15 jours · 2 minutes · sans engagement')}</p>
      <div style={{ marginTop: 16 }}><InstallerApp /></div>

      <p className="section-titre">{tr('Essayer avec un commerce d’exemple')}</p>
      <label className="champ" style={{ marginBottom: 12 }}>
        <span>{tr('Pays de la démonstration (devise, ville, moyens de paiement)')}</span>
        <select value={pays.id} onChange={(e) => s.choisirPaysDemo(e.target.value, true)}>
          {PAYS.map((p) => <option key={p.id} value={p.id}>{tt(p.nom)} · {symbole(p.devise)}</option>)}
        </select>
      </label>
      {COMMERCES_DEMO.map((c) => (
        <button key={c.id} className="choix-carte" onClick={() => s.relierAppareil(c.id)}>
          <ImageStockee reference={c.logo} className="logo-commerce" alt="" secours={<span className="emoji-grand"><Icone nom="caisse" /></span>} />
          <span className="grandit">
            <h3>{c.nom}</h3>
            <span className="petit muet">{tt(c.sousTitre)}{pays.ville ? ' · ' + pays.ville : ''}</span>
          </span>
          <span className="badge safran">{tr('Démo')}</span>
        </button>
      ))}
      <p className="tres-petit muet centre" style={{ marginTop: 24 }}>{tr('Version de démonstration · les données restent sur cet appareil')}</p>
    </div>
  );
}

// Équipe Kaislo : e-mail + mot de passe, puis direction l'espace équipe (la session reste sur l'appareil)
function ConnexionEquipe({ retour }) {
  const [f, setF] = useState({ email: '', motDePasse: '' });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const valider = async (e) => {
    e.preventDefault();
    setOccupe(true);
    try {
      const r = await appelApi('POST', '/admin/connexion', f);
      try { localStorage.setItem('kaislo-jeton-admin', r.jeton); } catch { /* stockage bloqué */ }
      memoriserEspace('admin');
      window.location.replace(chemin('/admin/'));
    } catch (err) {
      setErreur(err.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : err.message);
      setOccupe(false);
    }
  };
  return (
    <div>
      <div className="intro">
        <h1>{tr('Équipe Kaislo')}</h1>
        <p>{tr('Entrez votre e-mail et votre mot de passe.')}</p>
      </div>
      <form className="pile" onSubmit={valider}>
        <label className="champ"><span>{tr('E-mail')}</span><input type="email" autoComplete="username" value={f.email} onChange={(e) => { setF({ ...f, email: e.target.value }); setErreur(''); }} autoFocus /></label>
        <ChampMotDePasse libelle={tr('Mot de passe')} valeur={f.motDePasse} surChanger={(v) => { setF({ ...f, motDePasse: v }); setErreur(''); }} />
        {erreur && <p className="alerte">{erreur}</p>}
        <button type="submit" className="btn grand bloc" disabled={occupe}>{occupe ? 'Connexion…' : tr('Se connecter')}</button>
      </form>
      <p className="tres-petit muet centre" style={{ marginTop: 12 }}><button type="button" className="lien" onClick={retour}>{tr('← Retour à la connexion')}</button></p>
    </div>
  );
}

// Connexion : numéro de téléphone + code PIN (clavier du PC ou du téléphone)
function ConnexionTelephone() {
  const s = useKaislo();
  const recents = s.d ? s.comptesRecents() : [];
  const demo = s.d && COMMERCES_DEMO.find((c) => c.id === s.d.commerce.id);
  const [telephone, setTelephone] = useState(recents[0]?.telephone || '');
  // Pays du numéro (indicatif) : le dernier utilisé sur cet appareil, sinon celui du commerce ou du navigateur
  const [pays, setPays] = useState(s.prefs.paysConnexion || s.d?.commerce.pays || paysDuNavigateur());
  // Pays par défaut : celui de la personne (position ou adresse IP), sauf s'il est connu (dernier pays utilisé, commerce de l'appareil) ou choisi à la main
  const paysChoisiAMain = useRef(!!(s.prefs.paysConnexion || s.d?.commerce.pays));
  useEffect(() => {
    if (paysChoisiAMain.current) return undefined;
    let actif = true;
    trouverPays((p) => { if (actif && !paysChoisiAMain.current && p && p !== 'XX') setPays(p); });
    return () => { actif = false; };
  }, []);
  const [pin, setPin] = useState('');
  // Gérant : mot de passe ; vendeur : code PIN (les démos restent au code PIN)
  const [mode, setMode] = useState(demo ? 'pin' : 'mdp');
  const [erreur, setErreur] = useState('');
  const champPin = useRef(null);
  const champTel = useRef(null);
  // Comptes de cet appareil avec l'empreinte / Face ID activé (même commerce, ou tous si aucun commerce ouvert)
  const biometrie = s.comptesBiometrie().filter((b) => !s.d || b.commerceId === s.d.commerce.id);

  // Le bouton reste éteint tant que le numéro et le mot de passe (ou le code PIN) ne sont pas remplis : aucun message d'erreur avant d'avoir essayé
  const complet = !!cleTelephone(telephone) && (mode === 'pin' ? pin.length === 4 : pin.length >= 4);
  const valider = async (tel = telephone, code = pin) => {
    if (s.connexionEnCours) return;
    if (!cleTelephone(tel) || (mode === 'pin' ? code.length !== 4 : code.length < 4)) { (cleTelephone(tel) ? champPin : champTel).current?.focus(); return; } // incomplet : on place le curseur sur le champ à remplir, sans message rouge
    const err = await s.connecterParTelephone(tel, code, pays, mode); // vérifié par le serveur pour un commerce en ligne
    if (err) {
      setErreur(err);
      setPin('');
      champPin.current?.focus();
      navigator.vibrate?.(200);
    }
  };
  // Choisir un compte récent (ou un compte de démo) remplit le numéro
  const choisir = (tel) => {
    setTelephone(tel);
    setErreur('');
    setTimeout(() => champPin.current?.focus(), 0);
  };

  if (mode === 'equipe') return <ConnexionEquipe retour={() => { setMode(s.prefs.modeConnexion || 'mdp'); setErreur(''); }} />;

  return (
    <div>
      <div className="intro">
        {s.d && (
          <div className="ligne carte-commerce-connexion">
            <ImageStockee reference={s.d.commerce.logo} className="logo-commerce" alt="" />
            <span className="grandit"><b className="nom-commerce-connexion">{s.d.commerce.nom}</b></span>
          </div>
        )}
        <h1>{tr('Connexion')}</h1>
        <p>{demo || mode === 'pin' ? tr('Entrez votre numéro de téléphone et votre code PIN.') : tr('Gérant, vendeur, commercial ou livreur : entrez votre numéro de téléphone et votre mot de passe.')}</p>
      </div>

      <form className="pile" onSubmit={(e) => { e.preventDefault(); valider(); }}>
        {!demo && (
          <label className="champ"><span>{tr('Pays du numéro')}</span>
            <select value={pays} onChange={(e) => { paysChoisiAMain.current = true; setPays(e.target.value); setErreur(''); }}>
              {PAYS.map((p) => <option key={p.id} value={p.id}>{tt(p.nom)}</option>)}
            </select>
          </label>
        )}
        <ChampTelephone
          libelle={tr('Numéro de téléphone')} pays={pays} verifier={!demo} valeur={telephone} autoFocus={!telephone} champRef={champTel}
          surChanger={(v) => { setTelephone(v); setErreur(''); }}
          onKeyDown={(e) => e.key === 'Enter' && cleTelephone(telephone) && (e.preventDefault(), champPin.current?.focus())}
        />
        {mode === 'pin' ? (
          <label className="champ"><span>{tr('Code PIN (4 chiffres)')}</span>
            <input
              ref={champPin} className="pin-saisie" type="password" inputMode="numeric" autoComplete="current-password"
              maxLength={4} placeholder="••••" value={pin} autoFocus={!!telephone}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPin(v);
                setErreur('');
                if (v.length === 4 && cleTelephone(telephone)) valider(telephone, v); // connexion dès le 4e chiffre
              }}
            />
          </label>
        ) : (
          <ChampMotDePasse libelle={tr('Mot de passe')} valeur={pin} champRef={champPin} autoFocus={!!telephone} surChanger={(v) => { setPin(v); setErreur(''); }} />
        )}
        {!demo && <p className="tres-petit muet">{tr('Vendeur qui avait un code PIN à 4 chiffres : entrez-le dans ce champ, puis choisissez un mot de passe dans Compte.')}</p>}
        {erreur && <p className="alerte">{erreur}</p>}
        <button type="submit" className="btn grand bloc" disabled={s.connexionEnCours || !complet}>{s.connexionEnCours ? 'Connexion…' : tr('Se connecter')}</button>
      </form>
      {!demo && <p className="tres-petit muet centre" style={{ marginTop: 12 }}><button type="button" className="lien" onClick={() => { setMode('equipe'); setErreur(''); }}>{tr('Équipe Kaislo ? Connexion par e-mail')}</button></p>}

      {biometrie.length > 0 && (
        <>
          <p className="section-titre">{tr('Ou avec {0}', [nomBiometrie()])}</p>
          {biometrie.map((b) => (
            <button key={b.credentialId} type="button" className="choix-carte" disabled={s.connexionEnCours}
              onClick={async () => { setErreur(''); const err = await s.connecterParBiometrie(b); if (err) setErreur(err); }}>
              <span className="mini-emoji teinte-vert"><Icone nom="bouclier" /></span>
              <span className="grandit"><h3>{b.nom}</h3><span className="petit muet">{masquerTelephone(b.telephone)}</span></span>
              <Icone nom="droite" className="muet" />
            </button>
          ))}
        </>
      )}

      {recents.length > 0 && !demo && (
        <>
          <p className="section-titre">{tr('Comptes récents sur cet appareil')}</p>
          <div className="puces" style={{ flexWrap: 'wrap' }}>
            {recents.map((r) => (
              <button key={r.telephone || r.nom} type="button" className={`puce ${cleTelephone(r.telephone) === cleTelephone(telephone) ? 'actif' : ''}`} onClick={() => choisir(r.telephone)}>{r.nom}</button>
            ))}
          </div>
        </>
      )}

      {demo && (
        <>
          <p className="section-titre">{tr('Comptes de démonstration (un clic pour remplir)')}</p>
          {demo.comptes.map(([nom, role, tel, code]) => (
            <button key={tel} type="button" className="choix-carte" onClick={() => { setTelephone(tel); setPin(code); setErreur(''); valider(tel, code); }}>
              <Avatar nom={nom} gerant={role.startsWith('Gérant')} />
              <span className="grandit">
                <h3>{nom}</h3>
                <span className="petit muet">{tr('{0} · {1} · PIN {2}', [tt(role), tel, code])}</span>
              </span>
              <Icone nom="droite" className="muet" />
            </button>
          ))}
          <button className="btn fantome bloc" style={{ marginTop: 10 }} onClick={s.delierAppareil}>{tr('Quitter la démo')}</button>
        </>
      )}

      <RecupererDonnees />

      {!s.d && (
        <p className="tres-petit muet centre" style={{ marginTop: 18 }}>{tr('Pas encore de compte ?')} <button className="lien" onClick={() => useKaislo.setState({ etapeConnexion: 'inscription' })}>{tr('Créer mon commerce')}</button>
        </p>
      )}
      {s.d && !demo && (
        <p className="tres-petit muet centre" style={{ marginTop: 18 }}>{tr('Numéro oublié ou nouveau vendeur ? Le gérant gère les comptes dans Réglages → Équipe.')}</p>
      )}
    </div>
  );
}

// « Problème pour vous connecter ? » : sauvegarde en fichier des données gardées dans cet appareil (utile si le serveur est en panne ou a été remis à zéro)
function RecupererDonnees() {
  const [etat, setEtat] = useState(null);
  const [message, setMessage] = useState('');
  const [nb, setNb] = useState(0);
  useEffect(() => { setNb(commercesDeLAppareil().length); }, []);
  if (!nb) return null;
  const exporter = async () => {
    setEtat('encours');
    setMessage('');
    try {
      const contenu = fichierDeLAppareil();
      if (!contenu.commerces.length) { setMessage(tr('Aucune donnée à récupérer sur cet appareil.')); return; }
      const jour = new Date().toISOString().slice(0, 10);
      const { livrerFichier } = await import('@/lib/export/livrer');
      const r = await livrerFichier(new TextEncoder().encode(JSON.stringify(contenu)), `kaislo-donnees-appareil-${jour}.json`, 'application/json');
      if (r !== 'annule') setMessage(tr('Fichier prêt : gardez-le précieusement et ne le partagez avec personne.'));
    } catch { setMessage(tr('Le fichier n’a pas pu être créé. Réessayez.')); } finally { setEtat(null); }
  };
  return (
    <details className="recuperer" style={{ marginTop: 18 }}>
      <summary className="tres-petit muet" style={{ cursor: 'pointer' }}>{tr('Problème pour vous connecter ?')}</summary>
      <div className="pile" style={{ marginTop: 10 }}>
        <p className="petit muet">{tr('Cet appareil garde les données de {0} commerce(s) : ventes, articles, clients, stock. Vous pouvez les enregistrer dans un fichier, puis les remettre dans un compte neuf (Réglages → Profil → Vos données).', [nb])}</p>
        <button type="button" className="btn secondaire bloc" disabled={etat === 'encours'} onClick={exporter}>{etat === 'encours' ? tr('Création…') : tr('Enregistrer les données de cet appareil')}</button>
        {message && <p className="petit info-verte">{message}</p>}
      </div>
    </details>
  );
}

// Numéro à demi masqué sur l'écran de connexion (« +212 6 ** ** 84 08 ») : on reconnaît son compte sans afficher le numéro complet à côté
export function masquerTelephone(tel) {
  const t = String(tel || '');
  const chiffres = t.replace(/\D/g, '').length;
  if (chiffres < 9) return t;
  let i = 0;
  return t.replace(/\d/g, (c) => (++i <= 4 || i > chiffres - 4 ? c : '*'));
}

// Le commerce a été suspendu par l'équipe Kaislo
function CommerceSuspendu() {
  const s = useKaislo();
  return (
    <div className="pin-zone">
      <ImageStockee reference={s.d.commerce.logo} className="logo-commerce" alt="" secours={<span className="emoji-grand"><Icone nom="bouclier" /></span>} />
      <h2 style={{ marginTop: 14 }}>{s.d.commerce.nom}</h2>
      <p className="alerte centre" style={{ marginTop: 16 }}>{tr('Ce compte est suspendu. Contactez l’équipe Kaislo pour le réactiver.')}</p>
      <a className="btn bloc" style={{ marginTop: 16 }} href={'https://wa.me/' + CONTACT_WHATSAPP} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> {tr('Contacter Kaislo')}</a>
      <button className="btn fantome" style={{ marginTop: 10 }} onClick={() => confirm(tr('Déconnecter cet appareil de « {0} » ?', [s.d.commerce.nom])) && s.delierAppareil()}>{tr('Déconnecter cet appareil')}</button>
    </div>
  );
}

// Inscription en 3 étapes : type -> commerce -> gérant
function Inscription() {
  const s = useKaislo();
  const [etape, setEtape] = useState(1);
  const pre = coordonneesDansUrl(); // venu de « Devenir vendeur » : nom, numéro et pays déjà remplis
  const [f, setF] = useState({ type: '', typePrecis: '', paysPrecis: '', nom: '', pays: pre.pays && PAYS.some((x) => x.id === pre.pays) ? pre.pays : paysDuNavigateur(), ville: '', quartier: '', telephone: '', gerantNom: pre.nom, gerantTelephone: pre.tel, gerantPin: '', gerantPin2: '', accepte: false, avisResto: false, codeParrain: s.prefs.codeParrain || lireInvitation() || '' });
  const paysTouche = useRef(false);
  const maj = (champ) => (e) => { if (champ === 'pays') paysTouche.current = true; setF({ ...f, [champ]: e.target.value }); };
  // Pays pré-rempli : choix déjà fait, sinon adresse IP / fuseau horaire (sauf si la personne a déjà choisi elle-même)
  useEffect(() => {
    trouverPays((p) => { if (!paysTouche.current) setF((cur) => ({ ...cur, pays: p })); });
  }, []);

  const continuer = () => {
    if (!f.nom.trim()) return s.message(tr('Indiquez le nom de votre commerce'), 'erreur');
    if (f.type === 'autre' && f.typePrecis.trim().length < 3) return s.message(tr('Indiquez votre type de commerce'), 'erreur');
    if (f.pays === 'XX' && f.paysPrecis.trim().length < 3) return s.message(tr('Indiquez le nom de votre pays'), 'erreur');
    if (!f.ville.trim()) return s.message(tr('Indiquez la ville'), 'erreur');
    const incoherence = messageVillePays(f.ville, f.pays);
    if (incoherence) return s.message(incoherence, 'erreur');
    if (!f.quartier.trim()) return s.message(tr('Indiquez le quartier'), 'erreur');
    // Le numéro du commerce est obligatoire : il identifie le commerce (unique dans tout Kaislo)
    const n = normaliserTelephone(f.telephone, f.pays);
    if (!n.ok) return s.message(tr('Téléphone du commerce : {0}', [n.erreur.toLowerCase()]), 'erreur');
    setEtape(3);
  };
  const terminer = async () => {
    if (s.connexionEnCours) return;
    if (!f.gerantNom.trim()) return s.message(tr('Indiquez votre nom'), 'erreur');
    const numero = normaliserTelephone(f.gerantTelephone, f.pays);
    if (!numero.ok) return s.message(tr('Votre numéro : {0}', [numero.erreur.toLowerCase()]), 'erreur');
    if (telephoneDejaUtilise(f.gerantTelephone)) return s.message(tr('Ce numéro est déjà utilisé par un compte Kaislo. Connectez-vous plutôt.'), 'erreur');
    const numeroCommerce = normaliserTelephone(f.telephone, f.pays);
    const faible = erreurMotDePasse(f.gerantPin);
    if (faible) return s.message(tr(faible), 'erreur');
    if (f.gerantPin !== f.gerantPin2) return s.message(tr('Les deux mots de passe ne sont pas identiques'), 'erreur');
    if (!f.accepte) return s.message(tr('Merci d’accepter les conditions d’utilisation pour continuer'), 'erreur');
    if (typeRefuse(f.pays, f.type)) return s.message(tr('Ce type de commerce n’est pas proposé dans ce pays : revenez à l’étape 1 pour en choisir un autre.'), 'erreur');
    if (reglementRestauration(f.pays, f.type) === 'desactive') return s.message(tr('Les restaurants, cafés et bars ne sont pas encore proposés dans ce pays'), 'erreur');
    if (reglementRestauration(f.pays, f.type) === 'avis' && !f.avisResto) return s.message(tr('Merci de confirmer que vous restez responsable du respect des règles de votre pays'), 'erreur');
    // En ligne : le commerce est créé sur le serveur (le numéro y est vérifié dans tout Kaislo)
    const err = await s.inscrire({ ...f, avisRestauration: f.avisResto, conditionsAccepteesLe: new Date().toISOString(), nom: f.nom.trim(), ville: f.ville.trim(), quartier: f.quartier.trim(), telephone: numeroCommerce.affichage, gerantNom: f.gerantNom.trim(), gerantTelephone: numero.affichage });
    if (err) s.message(err, 'erreur');
  };
  const pays = paysParId(f.pays);

  return (
    <div>
      <div className="etapes">{[1, 2, 3].map((n) => <span key={n} className={etape >= n ? 'faite' : ''} />)}</div>
      {etape > 1 && (
        <button className="lien" style={{ marginTop: 14 }} onClick={() => setEtape(etape - 1)}>{tr('← Étape précédente')}</button>
      )}

      {etape === 1 && (
        <>
          <div className="intro"><p className="petit muet">{tr('Étape 1 sur 3')}</p><h1 style={{ marginTop: 4 }}>{tr('Quel est votre commerce ?')}</h1></div>
          {TYPES_COMMERCE.filter((t) => reglementRestauration(f.pays, t.id) !== 'desactive' && !typeRefuse(f.pays, t.id)).map((t) => (
            <button key={t.id} className="choix-carte" onClick={() => { setF({ ...f, type: t.id }); setEtape(2); }}>
              <span className="emoji-grand"><Icone nom={t.icone} /></span>
              <span className="grandit"><h3>{tt(t.nom)}</h3><span className="petit muet">{tt(t.description)}</span></span>
              <Icone nom="droite" className="muet" />
            </button>
          ))}
        </>
      )}

      {etape === 2 && (
        <form className="pile" onSubmit={(e) => { e.preventDefault(); continuer(); }}>
          <div className="intro"><p className="petit muet">{tr('Étape 2 sur 3')}</p><h1 style={{ marginTop: 4 }}>{tr('Votre commerce')}</h1></div>
          <label className="champ"><span>{tr('Nom du commerce')}</span><input value={f.nom} onChange={maj('nom')} onBlur={() => setF((c) => ({ ...c, nom: nomPropreSiUniforme(c.nom) }))} placeholder={tr('Ex : Kaislo')} autoFocus /></label>
          {f.type === 'autre' && <ChampTypePrecis valeur={f.typePrecis} surChanger={(v) => setF((c) => ({ ...c, typePrecis: v }))} />}
          <div className="grille-2">
            <label className="champ"><span>{tr('Pays')}</span>
              <select value={f.pays} onChange={maj('pays')}>
                {PAYS.map((p) => <option key={p.id} value={p.id}>{tt(p.nom)}</option>)}
              </select>
            </label>
            {typeRefuse(f.pays, f.type) && <p className="alerte petit">{tr('Ce type de commerce n’est pas proposé dans ce pays : revenez à l’étape 1 pour en choisir un autre.')}</p>}
            <ChampVille libelle={tr('Ville')} pays={f.pays} valeur={f.ville} surChanger={(v) => setF({ ...f, ville: v })} />
          </div>
          {f.pays === 'XX' && <ChampPaysPrecis valeur={f.paysPrecis} surChanger={(v) => setF((c) => ({ ...c, paysPrecis: v }))} />}
          <label className="champ"><span>{tr('Quartier')}</span><input value={f.quartier} onChange={maj('quartier')} onBlur={() => setF((c) => ({ ...c, quartier: nomPropreSiUniforme(c.quartier) }))} placeholder={tr('Ex : {0}', [quartiersExemples(f.pays)])} /></label>
          <ChampTelephone libelle={tr('Téléphone du commerce')} pays={f.pays} valeur={f.telephone} surChanger={(v) => setF({ ...f, telephone: v })}
            aide={tr('Il identifie votre commerce chez Kaislo et s’imprime sur le ticket. Ce peut être votre numéro personnel.')} />
          <p className="astuce">{tr('Devise :')} <b>{tr(NOMS_DEVISES[pays.devise] || pays.devise)}</b>{tr('. Paiements proposés : {0} et crédit client.', [pays.paiements.join(', ')])}</p>
          <button type="submit" className="btn bloc">{tr('Continuer')}</button>
        </form>
      )}

      {etape === 3 && (
        <form className="pile" onSubmit={(e) => { e.preventDefault(); terminer(); }}>
          <div className="intro">
            <p className="petit muet">{tr('Étape 3 sur 3')}</p>
            <h1 style={{ marginTop: 4 }}>{tr('Votre compte gérant')}</h1>
            <p>{tr('Vous vous connecterez avec votre numéro de téléphone et votre mot de passe.')}</p>
          </div>
          <label className="champ"><span>{tr('Votre nom et prénom')}</span><input value={f.gerantNom} onChange={maj('gerantNom')} onBlur={() => setF((c) => ({ ...c, gerantNom: nomPropre(c.gerantNom) }))} placeholder={tr('Ex : Kaislo')} autoFocus /></label>
          <ChampTelephone libelle={tr('Votre numéro de téléphone (pour vous connecter)')} pays={f.pays} valeur={f.gerantTelephone} surChanger={(v) => setF({ ...f, gerantTelephone: v })} />
          {!f.gerantTelephone && f.telephone && (
            <button type="button" className="lien tres-petit" style={{ textAlign: 'left' }} onClick={() => setF({ ...f, gerantTelephone: f.telephone })}>{tr('Utiliser le numéro du commerce')}</button>
          )}
          <ChampMotDePasse libelle={tr('Mot de passe')} valeur={f.gerantPin} autoComplete="new-password" surChanger={(v) => setF((x) => ({ ...x, gerantPin: v }))} criteres />
          <ChampMotDePasse libelle={tr('Confirmez le mot de passe')} valeur={f.gerantPin2} autoComplete="new-password" surChanger={(v) => setF((x) => ({ ...x, gerantPin2: v }))} identiqueA={f.gerantPin} />
          <p className="tres-petit muet">{tr('Ce mot de passe sert aussi à valider les annulations. Ne le donnez pas à vos vendeurs : chacun aura son propre numéro et son propre mot de passe.')}</p>
          {/* Code du commercial Kaislo qui vous a présenté l'application (rempli tout seul avec son lien) */}
          <label className="champ"><span>{tr('Code parrain (facultatif)')}</span>
            <input value={f.codeParrain} onChange={(e) => setF({ ...f, codeParrain: e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12) })} placeholder={tr('Ex : AWA25')} autoCapitalize="characters" />
          </label>
          <p className="tres-petit muet">{tr('Avec un code parrain valide, vous bénéficiez d’environ {0} % de remise sur l’abonnement.', [REGLES_TARIFS.remiseParrain])} {tr('Si c’est le code d’un autre commerçant (il commence par P), vous avez {0} jours d’essai en plus.', [JOURS_BONUS_FILLEUL])} {tr('Un code qui commence par K est celui d’un client qui vous invite : il gagne des points.')}</p>
          <ConfirmationRestauration pays={f.pays} type={f.type} accepte={f.avisResto} surChanger={(v) => setF({ ...f, avisResto: v })} />
          <label className="case-accord">
            <input type="checkbox" checked={f.accepte} onChange={(e) => setF({ ...f, accepte: e.target.checked })} />
            <span>{tr('J’accepte les')} <a href={chemin('/conditions-utilisation/')} target="_blank" rel="noreferrer">{tr('conditions d’utilisation')}</a> {tr('et la')} <a href={chemin('/confidentialite/')} target="_blank" rel="noreferrer">{tr('politique de confidentialité')}</a> {tr('de Kaislo.')}</span>
          </label>
          <button type="submit" className="btn grand bloc" disabled={s.connexionEnCours || !f.accepte}>{s.connexionEnCours ? tr('Création…') : tr('Créer mon commerce')}</button>
        </form>
      )}
    </div>
  );
}
