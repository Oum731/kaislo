'use client';
// ------------------------------------------------------------
// Application Android native (coque Capacitor) : comportements d'une vraie application.
//  - classe « natif » sur la page (styles dédiés : marges, pas de sélection de texte, pas de rebond) ;
//  - bouton « retour » d'Android : revient en arrière dans l'application, quitte seulement à l'écran de départ ;
//  - pages publiques (« Voir le site », guides…) : barre « Retour à mon espace » en haut, on ne reste jamais coincé sur le site.
// Ne fait rien dans un navigateur.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ADRESSES_ESPACES, enAppNative, espaceMemorise, quitterLeSite } from '@/lib/espace';
import { tr } from '@/lib/i18n';
import { useCompteClient } from '@/lib/compte-client';
import { activerPushNatif } from '@/lib/push-natif';
import { demanderRafraichissement } from '@/lib/rafraichir';

export default function InitNatif() {
  const chemin = usePathname() || '';
  const router = useRouter();
  const [natif, setNatif] = useState(false);
  const compte = useCompteClient();
  useEffect(() => { if (compte?.jeton) activerPushNatif(compte.jeton, '/public/client/push-natif'); }, [compte?.jeton]); // client connecté : notifications du suivi de ses commandes
  useEffect(() => {
    if (!enAppNative()) return undefined;
    setNatif(true);
    document.documentElement.classList.add('natif');
    let ecouteur = null;
    let annule = false;
    import('@capacitor/app').then(({ App }) => App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back(); else App.exitApp();
    }).then((h) => { if (annule) h.remove(); else ecouteur = h; })).catch(() => {});
    let ecouteurEtat = null;
    import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', ({ isActive }) => { if (isActive) demanderRafraichissement(); }))
      .then((h) => { if (annule) h.remove(); else ecouteurEtat = h; }).catch(() => {});
    return () => { annule = true; ecouteur?.remove(); ecouteurEtat?.remove(); };
  }, []);
  const dansEspace = /^\/(app|admin|commercial)(\/|$)/.test(chemin);
  if (!natif || dansEspace) return null;
  const retour = () => { quitterLeSite(); router.replace(ADRESSES_ESPACES[espaceMemorise() || 'app']); };
  return (
    <div className="barre-retour-natif">
      <button type="button" className="btn secondaire petit" onClick={retour}>← {tr('Retour à mon espace')}</button>
    </div>
  );
}
