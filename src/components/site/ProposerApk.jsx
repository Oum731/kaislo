'use client';
// ------------------------------------------------------------
// PROPOSER L'APPLICATION ANDROID (APK) dès l'arrivée sur le site : sur un téléphone Android, hors application déjà installée, une bande en bas
// de l'écran propose de télécharger kaislo.apk (la dernière version publiée, GET /api/android) puis explique l'installation en trois gestes.
// La croix la masque : elle revient après 3 jours, puis 30 jours, puis plus jamais ; « J'ai déjà l'application » la masque pour de bon
// (le navigateur ne peut pas savoir si l'application est installée). Elle ne s'affiche pas dans les espaces connectés (ils ont leur propre carte).
// Quand elle est proposée, la proposition d'installer le site comme application (ProposerInstallation) s'efface : une seule offre à la fois.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icone } from '@/components/ui';
import { chemin } from '@/config';
import { tr } from '@/lib/i18n';
import { doitProposer } from '@/lib/installer-pwa';
import { useEtatAndroid } from '@/components/BoutonAndroid';

const CLE = 'kaislo_apk';
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch { return null; } };
const ecrire = (e) => { try { localStorage.setItem(CLE, JSON.stringify(e)); } catch { /* stockage bloqué */ } };
const ESPACES = /^\/(app|admin|commercial|livreur|livraison)(\/|$)/;

export default function ProposerApk() {
  const chemin_ = usePathname() || '';
  const { v } = useEtatAndroid();
  const [visible, setVisible] = useState(false);
  const [etapes, setEtapes] = useState(false); // touché « Télécharger » : on montre l'installation
  useEffect(() => { setVisible(!!v && doitProposer(lire())); }, [v]);
  if (!visible || ESPACES.test(chemin_.replace(/^\/(en|ar)(?=\/)/, ''))) return null;
  const mo = v.taille ? ' · ' + Math.max(1, Math.round(v.taille / 1048576)) + ' Mo' : '';
  const plusTard = () => { const e = lire() || {}; ecrire({ ...e, refus: (e.refus || 0) + 1, dernier: Date.now() }); setVisible(false); };
  const dejaInstallee = () => { ecrire({ ...(lire() || {}), installe: true }); setVisible(false); };
  return (
    <div className="proposer-apk" role="region" aria-label={tr('Application Android Kaislo')}>
      <button type="button" className="proposer-install-fermer icone-btn" onClick={plusTard} aria-label={tr('Masquer')}><Icone nom="fermer" taille="sm" /></button>
      <div className="proposer-install-tete">
        <img src={chemin('/icons/icone-192.png')} alt="Kaislo" width="44" height="44" />
        <div>
          <b>{tr('Téléchargez l’application Kaislo')}</b>
          <p className="petit muet">{tr('Plein écran, notifications des commandes, impression Bluetooth. Mise à jour proposée à chaque nouvelle version.')}</p>
        </div>
      </div>
      <a className="btn grand bloc" href={v.url} download onClick={() => setEtapes(true)}>{tr('Télécharger l’application')}{mo}</a>
      {etapes && (
        <ol className="proposer-install-etapes">
          <li>{tr('Ouvrez le fichier kaislo.apk téléchargé (notification, ou dossier Téléchargements).')}</li>
          <li>{tr('Si Android le demande, autorisez l’installation depuis ce navigateur (Paramètres → Applications inconnues).')}</li>
          <li>{tr('Touchez Installer, puis ouvrez Kaislo.')}</li>
        </ol>
      )}
      <button type="button" className="lien tres-petit" style={{ justifySelf: 'center' }} onClick={dejaInstallee}>{tr('J’ai déjà l’application')}</button>
    </div>
  );
}
