'use client';
// ------------------------------------------------------------
// MESURE D'AUDIENCE ANONYME : une fois par visite (onglet), envoie à Kaislo la page d'arrivée, le site d'où vient le visiteur et les
// paramètres de campagne du lien (utm_source, utm_medium, utm_campaign, utm_content, fbclid…). Aucun cookie, aucune adresse IP gardée (voir api/lib/visites.php).
// Ne compte pas : l'application, les boutiques, les espaces équipe/commerciaux, ni un navigateur où l'équipe Kaislo est connectée.
// ------------------------------------------------------------
import { useEffect } from 'react';
import { appelApi } from '@/lib/api';
import { pageSansMesure } from '@/lib/mesure';
import { BASE_PATH } from '@/config';
import { noterOrigine } from '@/lib/origine';
import { retenirInvitation } from '@/lib/invitation';

const CLICS = ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'];

export default function SuiviVisite({ lang = 'fr' }) {
  useEffect(() => {
    retenirInvitation(); // lien d'invitation d'un client (?inv=K123456) : retenu avant toute mesure, même sur localhost
    try {
      const h = window.location.hostname;
      if (BASE_PATH || h === 'localhost' || h === '127.0.0.1') return; // copie de test ou développement
      const chemin = window.location.pathname;
      if (pageSansMesure(chemin) || /^\/(livreur|espace-livreur|livraison)(\/|$)/.test(chemin)) return;
      if (sessionStorage.getItem('kaislo-visite')) return; // déjà comptée dans cet onglet
      if (localStorage.getItem('kaislo-jeton-admin')) return; // l'équipe Kaislo ne se compte pas
      sessionStorage.setItem('kaislo-visite', '1');
      const p = new URLSearchParams(window.location.search);
      let referent = '';
      try { referent = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* référent illisible */ }
      const utm = { source: p.get('utm_source') || '', medium: p.get('utm_medium') || '', campagne: p.get('utm_campaign') || '', contenu: p.get('utm_content') || '' };
      const clic = CLICS.find((c) => p.has(c)) || '';
      noterOrigine({ referent, utm, clic }); // reprise à l'inscription d'un commerce dans cet onglet
      const boutique = p.get('b');
      appelApi('POST', '/public/visite', {
        chemin: chemin + (boutique ? '?b=' + boutique.slice(0, 60) : ''),
        referent,
        utm,
        clic,
        langue: lang,
      }).catch(() => { /* la mesure ne doit jamais gêner */ });
    } catch { /* stockage bloqué ou navigateur ancien : rien à faire */ }
  }, [lang]);
  return null;
}
