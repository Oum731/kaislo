'use client';
// ------------------------------------------------------------
// Télécharger l'application Android (APK), pour les téléphones Android qui ne passent pas par Google Play.
// N'apparaît que sur Android, hors application déjà installée, et seulement quand une version est publiée (GET /api/android).
// L'application est une coque qui ouvre kaislo.com/app/ : son contenu se met à jour tout seul avec le site.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { tr } from '@/lib/i18n';

const estAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const estInstallee = () => typeof window !== 'undefined' && (!!window.Capacitor?.isNativePlatform?.() || window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://'));

// { android, charge, v } : `android` = téléphone Android hors application ; `charge` = la réponse du serveur est arrivée ; `v` = la version publiée (ou null)
export function useEtatAndroid() {
  const [etat, setEtat] = useState({ android: false, charge: false, v: null });
  useEffect(() => {
    if (!estAndroid() || estInstallee()) { setEtat({ android: false, charge: true, v: null }); return; }
    setEtat({ android: true, charge: false, v: null });
    appelApi('GET', '/android').then((r) => setEtat({ android: true, charge: true, v: r.disponible && r.url ? r : null })).catch(() => setEtat({ android: true, charge: true, v: null }));
  }, []);
  return etat;
}

export function useVersionAndroid() {
  return useEtatAndroid().v;
}

// compact : un simple lien sous les boutons de la page d'accueil ; sinon une carte avec les explications
export default function BoutonAndroid({ compact = false }) {
  const v = useVersionAndroid();
  if (!v) return null;
  const mo = v.taille ? ' · ' + Math.max(1, Math.round(v.taille / 1048576)) + ' Mo' : '';
  if (compact) {
    return <p className="accueil-client"><a href={v.url} download>{tr('Télécharger l’application Android')}</a></p>;
  }
  return (
    <div className="carte pile installer-app">
      <div className="ligne espace">
        <div>
          <b>{tr('Application Android')}</b>
          <p className="tres-petit muet">{tr('Sans Google Play : un fichier à installer, en plein écran, mise à jour automatique.')}</p>
        </div>
        <a className="btn petit" href={v.url} download>{tr('Télécharger')}{mo}</a>
      </div>
      <details className="tres-petit">
        <summary>{tr('Comment l’installer ?')}</summary>
        <ol>
          <li>{tr('Touchez Télécharger, puis ouvrez le fichier kaislo.apk.')}</li>
          <li>{tr('Si Android le demande, autorisez l’installation depuis ce navigateur (Paramètres → Applications inconnues).')}</li>
          <li>{tr('Touchez Installer, puis ouvrez Kaislo.')}</li>
        </ol>
      </details>
    </div>
  );
}
