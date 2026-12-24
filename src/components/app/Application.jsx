'use client';
// ------------------------------------------------------------
// Point de départ de l'application (/app)
// ------------------------------------------------------------
import { useEffect } from 'react';
import { useKaislo, ajouterEtape, garderRacine } from '@/store/kaislo';
import Connexion from './Connexion';
import Coque from './Coque';
import { chemin } from '@/config';
import Chargement from '@/components/Chargement';
import Lancement from './Lancement';
import BulleChat from '@/components/BulleChat';
import { tr } from '@/lib/i18n';
import { memoriserEspace, espaceAvecSession, siteVoulu, ADRESSES_ESPACES } from '@/lib/espace';
import { activerPushNatif } from '@/lib/push-natif';
import VerrouApp from './VerrouApp';

// Après ce temps en arrière-plan, l'application se verrouille (empreinte / Face ID demandés au retour)
const DELAI_VERROU_MS = 2 * 60 * 1000;

export default function Application() {
  const pret = useKaislo((s) => s.pret);
  const connecte = useKaislo((s) => !!s.utilisateur && !!s.d);
  const toast = useKaislo((s) => s.toast);
  const langue = useKaislo((s) => s.langue);
  const estUneDemo = useKaislo((s) => !!s.d && s.estDemoActuel());
  const verrouille = useKaislo((s) => s.verrouille && !!s.utilisateur);

  // Les données sont dans le téléphone : on les lit une fois la page affichée
  useEffect(() => {
    useKaislo.getState().demarrer();
    // Installation sur l'écran d'accueil + ouverture hors connexion (version en ligne seulement)
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register(chemin('/sw.js')).catch(() => {});
    }
    // Bouton « retour » du téléphone (voir retourTelephone dans store/kaislo.js)
    const surRetour = (e) => useKaislo.getState().retourTelephone(e.state);
    window.addEventListener('popstate', surRetour);
    // Écrans de connexion / inscription : une étape d'historique pour pouvoir revenir à l'accueil
    const desabonner = useKaislo.subscribe((etat, avant) => {
      if (etat.utilisateur && !avant.utilisateur) garderRacine();
      if (!etat.utilisateur && etat.etapeConnexion !== avant.etapeConnexion && avant.etapeConnexion === 'accueil') {
        ajouterEtape({ kaislo: 'etape' });
      }
    });
    if (useKaislo.getState().utilisateur) garderRacine();
    // Garde les données de l'appareil : sans cela, un navigateur à court de place peut les effacer et déconnecter la personne
    navigator.storage?.persist?.().catch(() => {});
    // Verrouillage au retour dans l'application après un moment en arrière-plan
    let masqueLe = 0;
    const surVisibilite = () => {
      if (document.visibilityState === 'hidden') masqueLe = Date.now();
      else if (masqueLe && Date.now() - masqueLe >= DELAI_VERROU_MS) { masqueLe = 0; useKaislo.getState().verrouiller(); }
      else masqueLe = 0;
    };
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      window.removeEventListener('popstate', surRetour);
      document.removeEventListener('visibilitychange', surVisibilite);
      desabonner();
    };
  }, []);

  // Connecté avec un vrai compte : se souvenir que son espace est l'application (arrivée directe, voir lib/espace.js)
  useEffect(() => { if (connecte && !estUneDemo) memoriserEspace('app'); }, [connecte, estUneDemo]);
  // Application Android native : notifications natives (nouvelles commandes, messages) pour cette personne
  const jetonConnecte = useKaislo((s) => (connecte && !estUneDemo ? s.jetonServeur() : null));
  useEffect(() => { if (jetonConnecte) activerPushNatif(jetonConnecte); }, [jetonConnecte]);

  // Session ouverte dans un autre espace (équipe Kaislo, commercial, livreur) : on y va directement, sans repasser par l'écran de connexion
  useEffect(() => {
    if (!pret || connecte || siteVoulu()) return;
    const e = espaceAvecSession();
    if (e) window.location.replace(chemin(ADRESSES_ESPACES[e]));
  }, [pret, connecte]);

  // Écran de lancement : visible dès l'ouverture, avant même le chargement du JavaScript
  if (!pret) return <Chargement texte={tr('Ouverture de votre commerce…')} />;

  // Session ouverte dans un autre espace : l'écran de lancement reste affiché jusqu'au changement de page (pas de flash de l'écran de connexion)
  if (!connecte && !siteVoulu() && espaceAvecSession()) return <Chargement texte={tr('Ouverture de votre espace…')} />;

  return (
    <div className="app" key={langue}>
      <Lancement />
      {connecte ? <Coque /> : <><Connexion /><BulleChat /></>}
      {connecte && verrouille && <VerrouApp />}
      {toast && (
        <div key={toast.id} className={`toast ${toast.type === 'erreur' ? 'erreur' : ''}`} role="status">
          {toast.texte}
        </div>
      )}
    </div>
  );
}
