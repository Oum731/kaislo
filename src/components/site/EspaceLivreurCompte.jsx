'use client';
// ------------------------------------------------------------
// ESPACE DU LIVREUR (compte donné par son restaurant) : en service / hors service, courses à prendre, courses en cours.
// Le livreur arrive ici en se connectant par l'écran unique de Kaislo (numéro + mot de passe). Alertes : notification Android native (application)
// et actualisation toutes les 8 secondes tant que l'écran est ouvert. La course elle-même (récupérée, position, livrée avec le code du client)
// se poursuit sur la page de course existante (/livraison/?c=…).
// ------------------------------------------------------------
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { appelApi } from '@/lib/api';
import { chemin } from '@/config';
import { tr } from '@/lib/i18n';
import { formatPrix } from '@/lib/utils/format';
import { oublierEspace } from '@/lib/espace';
import { activerPushNatif } from '@/lib/push-natif';
import Marque from '@/components/Marque';
import Chargement from '@/components/Chargement';
import { NoterKaislo } from '@/components/AvisKaislo';
import CarteProfil from '@/components/CarteProfil';

const CLE = 'kaislo-jeton-livreur';
const lireJeton = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
const garderJeton = (j) => { try { j ? localStorage.setItem(CLE, j) : localStorage.removeItem(CLE); } catch { /* stockage bloqué */ } };
const itineraire = (adresse) => 'geo:0,0?q=' + encodeURIComponent(adresse);

export default function EspaceLivreurCompte() {
  const [etat, setEtat] = useState({ pret: false, jeton: null, donnees: null });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const jetonRef = useRef(null);

  const charger = useCallback(async (jeton = jetonRef.current) => {
    if (!jeton) return;
    try {
      const donnees = await appelApi('GET', '/livreur/moi', null, jeton);
      setEtat({ pret: true, jeton, donnees });
      setErreur('');
    } catch (e) {
      if (e.statut === 401 || e.statut === 403) { garderJeton(null); jetonRef.current = null; oublierEspace('livreur'); setEtat({ pret: true, jeton: null, donnees: null }); setErreur(e.message); }
      else setErreur(e.horsLigne ? tr('Pas de connexion internet : réessayez quand le réseau est revenu.') : e.message);
    }
  }, []);

  useEffect(() => {
    const jeton = lireJeton();
    jetonRef.current = jeton;
    if (!jeton) { setEtat({ pret: true, jeton: null, donnees: null }); return undefined; }
    charger(jeton);
    activerPushNatif(jeton, '/livreur/push-natif'); // alertes natives « nouvelle course » (application Android)
    const t = setInterval(() => { if (document.visibilityState === 'visible') charger(); }, 8000);
    // Attention : un écouteur d'événement reçoit l'événement en paramètre ; sans cette enveloppe, il prenait pour « jeton » et déconnectait le livreur
    // à chaque alerte reçue ou retour dans l'application.
    const rafraichir = () => charger();
    window.addEventListener('kaislo:rafraichir', rafraichir);
    return () => { clearInterval(t); window.removeEventListener('kaislo:rafraichir', rafraichir); };
  }, [charger]);

  const agir = async (promesse) => {
    setOccupe(true);
    try { await promesse; await charger(); } catch (e) { setErreur(e.message); await charger(); }
    setOccupe(false);
  };
  const service = (actif) => agir(appelApi('POST', '/livreur/service', { actif }, etat.jeton));
  const prendre = (id) => agir(appelApi('POST', '/livreur/accepter', { id }, etat.jeton));
  const sortir = async () => {
    try { await appelApi('POST', '/livreur/deconnexion', null, etat.jeton); } catch { /* sans importance */ }
    garderJeton(null); oublierEspace('livreur');
    window.location.assign(chemin('/app/'));
  };

  if (!etat.pret) return <Chargement texte={tr('Ouverture de votre espace livreur…')} />;
  if (!etat.jeton) {
    return (
      <div className="ecran-chargement" style={{ padding: 20 }}>
        <div className="carte pile" style={{ width: '100%', maxWidth: 440 }}>
          <span className="logo"><Marque /> Kaislo</span>
          <h2>{tr('Espace livreur')}</h2>
          {erreur && <p className="alerte">{erreur}</p>}
          <p className="petit muet">{tr('Connectez-vous avec le numéro et le mot de passe donnés par votre restaurant.')}</p>
          <a className="btn grand bloc" href={chemin('/app/')}>{tr('Se connecter')}</a>
        </div>
      </div>
    );
  }
  const { livreur, commerce, offres, courses } = etat.donnees;
  return (
    <div className="site-largeur" style={{ maxWidth: 560, padding: '16px 16px 40px', display: 'grid', gap: 14 }}>
      <div className="ligne espace">
        <div><p className="petit muet">{commerce.nom}{commerce.lieu ? ' · ' + commerce.lieu : ''}</p><h1 style={{ fontSize: 24 }}>{tr('Bonjour, {0}', [livreur.nom.split(' ')[0]])}</h1></div>
        <button className="btn fantome petit" onClick={sortir}>{tr('Sortir')}</button>
      </div>

      <div className={'carte ligne espace ' + (livreur.enService ? 'info-verte' : '')}>
        <div><b>{livreur.enService ? tr('Vous êtes en service') : tr('Vous êtes hors service')}</b><p className="tres-petit muet">{livreur.enService ? tr('Vous recevez les alertes de nouvelles courses.') : tr('Passez en service pour recevoir les courses.')}</p></div>
        <button className={'btn petit ' + (livreur.enService ? 'secondaire' : '')} disabled={occupe} onClick={() => service(!livreur.enService)}>{livreur.enService ? tr('Arrêter') : tr('Me mettre en service')}</button>
      </div>
      {erreur && <p className="alerte">{erreur}</p>}

      <section className="pile">
        <h2>{tr('Mes courses')}</h2>
        {!courses.length && <p className="muet petit">{tr('Aucune course en cours.')}</p>}
        {courses.map((c) => (
          <div key={c.id} className="carte pile">
            <div className="ligne espace"><b>{tr('Commande n° {0}', [c.numero])}</b><span className="badge safran">{{ confirmee: tr('À préparer'), prete: tr('Prête : à récupérer'), en_route: tr('En route') }[c.statut] || c.statut}</span></div>
            <p>{c.client.nom} · <a href={'tel:' + c.client.telephone.replace(/\s/g, '')}>{c.client.telephone}</a></p>
            <p className="petit">{c.adresse}</p>
            {c.note && <p className="petit muet">{c.note}</p>}
            <p className="petit"><b>{formatPrix(c.total, c.devise)}</b> {tr('à encaisser comme convenu avec le restaurant')}</p>
            <div className="grille-2">
              <a className="btn secondaire petit" href={itineraire(c.adresse)}>{tr('Itinéraire')}</a>
              <a className="btn petit" href={chemin('/livraison/') + '?c=' + c.cle}>{c.statut === 'en_route' ? tr('Terminer la livraison') : tr('Ouvrir la course')}</a>
            </div>
          </div>
        ))}
      </section>

      <section className="pile">
        <h2>{tr('Courses à prendre')} {offres.length > 0 && <span className="badge safran">{offres.length}</span>}</h2>
        {!livreur.enService && <p className="muet petit">{tr('Passez en service pour voir les courses à prendre.')}</p>}
        {livreur.enService && !offres.length && <p className="muet petit">{tr('Rien à prendre pour le moment : vous serez alerté dès qu’une commande est acceptée.')}</p>}
        {offres.map((o) => (
          <div key={o.id} className="carte pile">
            <div className="ligne espace"><b>{tr('Commande n° {0}', [o.numero])}</b><span className="badge">{o.statut === 'prete' ? tr('Prête') : tr('En préparation')}</span></div>
            <p className="petit">{o.adresse}</p>
            <p className="tres-petit muet">{o.articles} {tr('article(s)')} · {formatPrix(o.total, o.devise)}</p>
            <button className="btn bloc" disabled={occupe} onClick={() => prendre(o.id)}>{tr('Je prends cette course')}</button>
          </div>
        ))}
      </section>
      <CarteProfil titre={tr('Mon profil')} valeurs={{ nom: livreur.nom, telephone: livreur.telephone, email: livreur.email || '' }}
        champs={[
          { cle: 'nom', libelle: tr('Nom'), obligatoire: true, autoComplete: 'name' },
          { cle: 'telephone', libelle: tr('Téléphone'), lecture: true, aide: tr('Le numéro sert à vous connecter. Pour le changer, écrivez à l’équipe Kaislo.') },
          { cle: 'email', libelle: tr('E-mail (facultatif)'), type: 'email', autoComplete: 'email', placeholder: tr('Ajouter une adresse') },
        ]}
        enregistrer={async (ch) => { try { await appelApi('POST', '/livreur/profil', ch, etat.jeton); charger(etat.jeton); return null; } catch (err) { return err.message; } }} />
      <details className="carte">
        <summary><b>{tr('Noter Kaislo')}</b></summary>
        <div style={{ marginTop: 10 }}><NoterKaislo jeton={etat.jeton} services={['kaislo', 'livraison', 'support']} /></div>
      </details>
      <p className="tres-petit muet centre"><Link href="/app/" prefetch={false}>{tr('Retour à Kaislo')}</Link></p>
    </div>
  );
}
