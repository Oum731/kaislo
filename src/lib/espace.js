// ------------------------------------------------------------
// MON ESPACE : retient où la personne est connectée sur cet appareil (application, espace Kaislo ou espace commercial)
// pour qu'elle arrive directement chez elle, et non sur la page d'accueil publique du site.
// Seul le NOM de l'espace est gardé (jamais de code ni de jeton). Effacé à la déconnexion.
// ------------------------------------------------------------
import { BASE_PATH, chemin } from '@/config';

const CLE = 'kaislo-espace';
export const ADRESSES_ESPACES = { app: '/app/', admin: '/admin/', commercial: '/commercial/', livreur: '/livreur/' };

export function memoriserEspace(espace) {
  try { if (ADRESSES_ESPACES[espace]) localStorage.setItem(CLE, espace); } catch { /* stockage bloqué */ }
}

// Efface le souvenir (seulement s'il concerne cet espace, pour ne pas écraser un autre espace connecté)
export function oublierEspace(espace) {
  try { if (!espace || localStorage.getItem(CLE) === espace) localStorage.removeItem(CLE); } catch { /* stockage bloqué */ }
}

// « Voir le site » : une personne connectée qui veut voir la page d'accueil publique (depuis son tableau de bord) n'est pas renvoyée
// aussitôt dans son espace. On le retient pour l'onglet en cours seulement ; « Mon espace » remet le comportement normal.
const CLE_SITE = 'kaislo-site';
export const ADRESSE_SITE = '/?site=1';
export const voirLeSite = () => { try { sessionStorage.setItem(CLE_SITE, '1'); } catch { /* stockage bloqué */ } };
export const quitterLeSite = () => { try { sessionStorage.removeItem(CLE_SITE); } catch { /* stockage bloqué */ } };
export const siteVoulu = () => {
  try {
    if (/[?&]site\b/.test(window.location.search)) { sessionStorage.setItem(CLE_SITE, '1'); return true; }
    return sessionStorage.getItem(CLE_SITE) === '1';
  } catch { return /[?&]site\b/.test(window.location.search); }
};

// Espace (équipe Kaislo, commercial, livreur) où une session est encore ouverte sur cet appareil : l'application l'ouvre directement au lieu de
// l'écran de connexion des commerces. Il faut le souvenir de l'espace ET son jeton (un jeton périmé est effacé par l'espace lui-même : pas de boucle).
const JETONS_ESPACES = { admin: 'kaislo-jeton-admin', commercial: 'kaislo-jeton-commercial', livreur: 'kaislo-jeton-livreur' };
export function espaceAvecSession() {
  try {
    const e = localStorage.getItem(CLE);
    return e && JETONS_ESPACES[e] && localStorage.getItem(JETONS_ESPACES[e]) ? e : null;
  } catch { return null; }
}

export function espaceMemorise() {
  try { const e = localStorage.getItem(CLE); return ADRESSES_ESPACES[e] ? e : null; } catch { return null; }
}

// Kaislo ouvert comme une application installée (écran d'accueil du téléphone, Chrome/Edge « Installer », Safari « Sur l'écran d'accueil »)
// Application Android native (coque Capacitor) : elle ouvre toujours un espace ; la page publique n'y est montrée que par « Voir le site », avec une barre de retour
export const enAppNative = () => typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();

export const enModeApplication = () => typeof window !== 'undefined' && (!!window.Capacitor?.isNativePlatform?.() || !!window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

// Petit script placé tout en haut de la page d'accueil du site : redirige avant l'affichage (pas de flash).
//  - quelqu'un de connecté (application installée ou navigateur) : dans son espace, le dernier où il s'est connecté
//  - un visiteur qui n'est connecté nulle part : il reste sur l'accueil général du site
// Ajouter ?site=1 à l'adresse pour voir quand même la page publique.
export const SCRIPT_REDIRECTION_ESPACE =
  `try{var s=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true,e=localStorage.getItem('${CLE}'),a=${JSON.stringify(ADRESSES_ESPACES)},v=/[?&]site\\b/.test(location.search);if(v)sessionStorage.setItem('kaislo-site','1');v=v||sessionStorage.getItem('kaislo-site')==='1';var n=window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform();if(!v){if(n)location.replace('${BASE_PATH}'+a[e&&a[e]?e:'app']);else if(e&&a[e])location.replace('${BASE_PATH}'+a[e])}}catch(_){}`;

// Service worker du site : nécessaire à l'installation sur l'écran d'accueil et à l'ouverture rapide (espaces Kaislo Équipe et commercial)
export function enregistrerServiceWorker() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
    navigator.serviceWorker.register(chemin('/sw.js')).catch(() => {});
  }
}
