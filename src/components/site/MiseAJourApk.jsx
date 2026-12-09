'use client';
// ------------------------------------------------------------
// MISE À JOUR DE L'APPLICATION ANDROID : le site (kaislo.com/app/) se met à jour tout seul, à chaque ouverture, sans rien télécharger.
// Seule la coque native (notifications, Bluetooth, position…) demande d'installer une APK ; Android impose alors le téléchargement et
// l'avertissement d'installation, ce qu'on évite autant que possible : l'écran bloquant n'apparaît QUE si la version installée est plus
// ancienne que la version minimale exigée par le serveur (GET /api/android → minimum), c'est-à-dire quand le code natif a vraiment changé.
// Si la vérification échoue (pas de réseau, GitHub injoignable), on ne bloque jamais. Ne fait rien dans un navigateur.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { enAppNative } from '@/lib/espace';
import { tr } from '@/lib/i18n';
import Marque from '@/components/Marque';

/** Compare deux versions « 2.0.13 » : négatif si a < b. */
export function comparerVersions(a, b) {
  const x = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const y = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}

export default function MiseAJourApk() {
  const [maj, setMaj] = useState(null); // { installee, derniere, url }

  useEffect(() => {
    if (!enAppNative()) return undefined;
    let annule = false;
    let ecouteur = null;
    const verifier = async () => {
      try {
        const { App } = await import('@capacitor/app');
        const info = await App.getInfo();
        const r = await appelApi('GET', '/android');
        if (annule || !r?.disponible || !r.url || !info?.version) return;
        // Seulement sous la version minimale (code natif changé) ; sans « minimum » (ancien serveur), on ne force rien
        setMaj(r.minimum && comparerVersions(info.version, r.minimum) < 0 ? { installee: info.version, derniere: r.version, url: r.url } : null);
      } catch { /* hors ligne ou GitHub injoignable : on ne bloque jamais */ }
    };
    verifier();
    import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', ({ isActive }) => { if (isActive) verifier(); }))
      .then((h) => { if (annule) h.remove(); else ecouteur = h; }).catch(() => {});
    return () => { annule = true; ecouteur?.remove(); };
  }, []);

  if (!maj) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="maj-titre" className="maj-apk">
      <div className="carte pile" style={{ maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <span className="logo" style={{ justifyContent: 'center' }}><Marque /> Kaislo</span>
        <h2 id="maj-titre">{tr('Mise à jour obligatoire')}</h2>
        <p className="muet">{tr('Une nouvelle version de l’application Kaislo est disponible. Installez-la pour continuer : vos données ne sont pas perdues.')}</p>
        <p className="tres-petit muet">{tr('Version installée {0} · nouvelle version {1}', [maj.installee, maj.derniere])}</p>
        <a className="btn grand bloc" href={maj.url}>{tr('Télécharger la mise à jour')}</a>
        <p className="tres-petit muet">{tr('Ouvrez le fichier téléchargé, puis touchez « Installer ». Autorisez l’installation si Android le demande.')}</p>
      </div>
    </div>
  );
}
