'use client';
// ------------------------------------------------------------
// MON COMPTE (client) : numéro + code à 6 chiffres. On y retrouve, sur tous ses appareils : ses adresses, ses boutiques favorites
// et l'historique de ses commandes. Pas de SMS : un code oublié se règle avec Kaislo (WhatsApp).
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { PAYS } from '@/lib/donnees/modeles';
import { ChampTelephone, Icone } from '@/components/ui';
import { CONTACT_WHATSAPP } from '@/config';
import { formatPrix } from '@/lib/utils/format';
import { lireCommandesSuivies } from '@/lib/commandes-client';
import { tr, tt } from '@/lib/i18n';
import { useCompteClient, ouvrirCompte, actualiserCompte, enregistrerProfil, commandesDuCompte, rattacherCommandes, fermerCompte, supprimerCompte, demanderVerification, demanderRole } from '@/lib/compte-client';
import { ChampCodeWhatsApp, OubliCode } from '@/components/site/VerificationNumero';

const erreurTexte = (e) => (e.horsLigne ? tr('Pas de connexion internet : réessayez dans un instant.') : e.message);

const ROLES = () => [['vendeur', tr('Vendeur')], ['livreur', tr('Livreur')], ['commercial', tr('Commercial')]];

// Choix facultatif d'un rôle : l'équipe Kaislo contacte la personne et lui donne le rôle, qu'elle complète ensuite dans son profil
function ChoixRole({ valeur, surChoix }) {
  return (
    <div className="pile" style={{ gap: 6 }}>
      <b className="petit">{tr('Je veux aussi être')}</b>
      <div className="acc-puces" style={{ justifyContent: 'flex-start' }}>
        {ROLES().map(([id, nom]) => <button key={id} type="button" className={'acc-puce' + (valeur === id ? ' actif' : '')} aria-pressed={valeur === id} onClick={() => surChoix(valeur === id ? '' : id)}>{nom}</button>)}
      </div>
    </div>
  );
}

function Formulaire({ pays: paysDepart }) {
  const [mode, setMode] = useState('connexion');
  const [f, setF] = useState({ nom: '', telephone: '', pays: PAYS.some((p) => p.id === paysDepart && p.id !== 'XX') ? paysDepart : 'MA', code: '', roleSouhaite: '' });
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
      await ouvrirCompte(mode, mode === 'inscription' ? { ...f, ...(verif ? { codeVerif } : {}) } : { telephone: f.telephone, pays: f.pays, code: f.code });
      await rattacher();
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
      <label className="champ"><span>{mode === 'inscription' ? tr('Choisissez un code à 6 chiffres') : tr('Votre code à 6 chiffres')}</span>
        <input type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 6) })} autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'} required />
      </label>
      {mode === 'inscription' && <p className="tres-petit muet">{tr('Évitez 123456, 111111 ou votre date de naissance. Ne partagez ce code avec personne : Kaislo ne vous le demandera jamais.')}</p>}
      {mode === 'inscription' && <ChoixRole valeur={f.roleSouhaite} surChoix={(r) => setF({ ...f, roleSouhaite: r })} />}
      {mode === 'inscription' && verif && <ChampCodeWhatsApp numero={verif.numero} valeur={codeVerif} surChanger={setCodeVerif} renvoyer={envoyerCodeVerif} occupe={occupe} />}
      {erreur && <p className="alerte">{erreur}</p>}
      <button className="btn grand" disabled={occupe || f.code.length < 6 || (!!verif && codeVerif.length < 6)}>{mode === 'inscription' ? (verif ? tr('Valider et créer mon compte') : tr('Créer mon compte')) : tr('Me connecter')}</button>
      {mode === 'connexion' && <p className="tres-petit muet"><button type="button" className="lien" onClick={() => setMode('oubli')}>{tr('Code oublié ?')}</button></p>}
    </form>
  );
}

const ETAPE = () => ({ nouvelle: tr('Commande envoyée'), confirmee: tr('Acceptée par la boutique'), prete: tr('Prête'), en_route: tr('En route'), annulee: tr('Annulée') });

function Connecte({ compte, boutiques, ouvrirBoutique, ouvrirSuivi }) {
  const c = compte.client;
  const [commandes, setCommandes] = useState(null);
  const [nom, setNom] = useState(c.nom);
  const [nouvelle, setNouvelle] = useState('');
  const [message, setMessage] = useState('');
  const [roleChoisi, setRoleChoisi] = useState('');
  const [suppression, setSuppression] = useState(null); // code saisi pendant la suppression
  useEffect(() => { actualiserCompte().catch(() => {}); commandesDuCompte().then(setCommandes).catch(() => setCommandes([])); }, []);
  const agir = async (promesse, ok) => { setMessage(''); try { await promesse; if (ok) setMessage(ok); } catch (e) { setMessage(erreurTexte(e)); } };
  const nomBoutique = (slug) => boutiques.find((b) => b.slug === slug)?.nom || slug;
  return (
    <div className="pile">
      <div className="carte pile">
        <b>{tr('Mon profil')}</b>
        <p className="petit muet">{c.telephone}</p>
        <label className="champ"><span>{tr('Votre nom')}</span><input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} /></label>
        {nom.trim() !== c.nom && nom.trim().length > 1 && <button className="btn secondaire" onClick={() => agir(enregistrerProfil({ nom }), tr('Nom enregistré.'))}>{tr('Enregistrer')}</button>}
      </div>
      <div className="carte pile">
        <b>{tr('Mes adresses')}</b>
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
      <div className="carte pile">
        <b>{tr('Mes boutiques favorites')}</b>
        {c.favoris.length === 0 && <p className="petit muet">{tr('Touchez le cœur sur la page d’une boutique pour la retrouver ici.')}</p>}
        {c.favoris.map((slug) => (
          <div key={slug} className="ligne espace">
            <button className="lien" onClick={() => ouvrirBoutique(slug)}><Icone nom="coeur" taille="sm" style={{ fill: 'currentColor', verticalAlign: '-2px' }} /> {nomBoutique(slug)}</button>
            <button className="lien petit" onClick={() => agir(enregistrerProfil({ favoris: c.favoris.filter((s) => s !== slug) }))}>{tr('Retirer')}</button>
          </div>
        ))}
      </div>
      <div className="carte pile">
        <b>{tr('Mes commandes')}</b>
        {commandes === null && <p className="petit muet">{tr('Chargement…')}</p>}
        {commandes?.length === 0 && <p className="petit muet">{tr('Vos prochaines commandes apparaîtront ici.')}</p>}
        {commandes?.map((o) => (
          <button key={o.cle} type="button" className="annuaire-carte decouverte-carte" onClick={() => ouvrirSuivi(o.cle)}>
            <b>{tr('Commande n° {0}', [o.numero])} · {o.boutique}</b>
            <span className="petit muet">{o.statut === 'livree' ? (o.mode === 'retrait' ? tr('Retirée') : tr('Livrée')) : ETAPE()[o.statut] || o.statut} · {formatPrix(o.total, o.devise)} · {new Date(o.creeLe).toLocaleDateString()}</span>
          </button>
        ))}
      </div>
      <div className="carte pile">
        {c.role?.souhaite ? (
          <>
            <div className="ligne espace"><b>{tr('Ma demande')} : {Object.fromEntries(ROLES())[c.role.souhaite]}</b><span className={'badge' + (c.role.traite ? '' : ' safran')}>{c.role.traite ? tr('Traitée') : tr('En cours')}</span></div>
            <div className="grille-2">
              <a className="btn secondaire petit" href={'https://wa.me/' + CONTACT_WHATSAPP + '?text=' + encodeURIComponent(tr('Bonjour, je souhaite devenir {0} sur Kaislo. Mon numéro : {1}', [Object.fromEntries(ROLES())[c.role.souhaite], c.telephone]))} target="_blank" rel="noreferrer"><Icone nom="whatsapp" taille="sm" /> {tr('Nous écrire')}</a>
              <button className="btn secondaire petit" onClick={() => agir(demanderRole(''))}>{tr('Annuler')}</button>
            </div>
          </>
        ) : (
          <>
            <ChoixRole valeur={roleChoisi} surChoix={setRoleChoisi} />
            <button className="btn secondaire" disabled={!roleChoisi} onClick={() => agir(demanderRole(roleChoisi).then(() => setRoleChoisi('')))}>{tr('Envoyer ma demande')}</button>
          </>
        )}
      </div>
      {message && <p className="petit" role="status">{message}</p>}
      <button className="btn secondaire bloc" onClick={() => fermerCompte()}>{tr('Me déconnecter')}</button>
      {suppression === null ? (
        <button className="lien petit" onClick={() => setSuppression('')}>{tr('Supprimer mon compte')}</button>
      ) : (
        <div className="carte pile">
          <p className="petit">{tr('Entrez votre code pour supprimer définitivement votre compte (adresses, favoris, historique). Les boutiques gardent leurs commandes.')}</p>
          <input className="saisie" type="password" inputMode="numeric" maxLength={6} value={suppression} onChange={(e) => setSuppression(e.target.value.replace(/\D/g, '').slice(0, 6))} aria-label={tr('Votre code à 6 chiffres')} />
          <div className="grille-2">
            <button className="btn secondaire" onClick={() => setSuppression(null)}>{tr('Annuler')}</button>
            <button className="btn danger" disabled={suppression.length < 6} onClick={() => agir(supprimerCompte(suppression))}>{tr('Supprimer')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CompteClient({ pays, boutiques = [], surFermer, ouvrirBoutique, ouvrirSuivi }) {
  const compte = useCompteClient();
  return (
    <div className="annuaire">
      <div className="ligne" style={{ gap: 8 }}>
        <button type="button" className="btn secondaire petit" onClick={surFermer}>← {tr('Retour aux boutiques')}</button>
        <h2 style={{ margin: 0 }}>{tr('Mon compte')}</h2>
      </div>
      {compte ? <Connecte compte={compte} boutiques={boutiques} ouvrirBoutique={ouvrirBoutique} ouvrirSuivi={ouvrirSuivi} /> : <Formulaire pays={pays} />}
    </div>
  );
}
