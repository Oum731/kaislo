'use client';
// Page d'accueil publique : quelqu'un déjà connecté (application, espace Kaislo, espace commercial) est envoyé dans son espace.
// Le script placé en haut de la page (lib/espace.js) le fait au premier chargement, sans flash ; ce composant le fait aussi
// quand on arrive ici EN NAVIGUANT (bouton « retour » du navigateur depuis l'application), cas où le script ne s'exécute pas.
// replace : l'accueil public ne reste pas dans l'historique. Ajouter ?site=1 à l'adresse (bouton « Voir le site » des tableaux de bord) pour voir la page publique.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ADRESSES_ESPACES, enAppNative, espaceMemorise, siteVoulu } from '@/lib/espace';

export default function RedirectionEspace() {
  const router = useRouter();
  useEffect(() => {
    if (siteVoulu()) return; // « Voir le site » depuis un tableau de bord : on reste sur la page publique (dans l'application native, avec une barre de retour)
    // Application Android native : toujours son espace (le dernier utilisé, sinon l'application des commerces)
    if (enAppNative()) return router.replace(ADRESSES_ESPACES[espaceMemorise() || 'app']); // « Voir le site » depuis un tableau de bord : on reste sur la page publique
    const espace = espaceMemorise();
    // Seule une personne déjà connectée est envoyée chez elle ; un visiteur arrive sur l'accueil général
    if (espace) router.replace(ADRESSES_ESPACES[espace]);
  }, [router]);
  return null;
}
