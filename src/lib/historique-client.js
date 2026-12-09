'use client';
// ------------------------------------------------------------
// HISTORIQUE DU CLIENT : ses recherches et les boutiques ou produits qu'il a consultés, pour retrouver sa routine d'un coup d'œil.
// Connecté : gardé dans son compte (retrouvé sur tous ses appareils). Sinon : seulement sur cet appareil.
// Il peut tout effacer à tout moment. Rien n'est partagé : ni avec les boutiques, ni avec Kaislo à d'autres fins.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { lireCompte, enregistrerProfil } from '@/lib/compte-client';

const CLE = 'kaislo-historique';
const EVENEMENT = 'kaislo:historique';
const MAX = 30;

function lireLocal() {
  try { const h = JSON.parse(localStorage.getItem(CLE)); return { recherches: h?.recherches || [], vus: h?.vus || [] }; } catch { return { recherches: [], vus: [] }; }
}
const ecrireLocal = (h) => { try { localStorage.setItem(CLE, JSON.stringify(h)); } catch { /* stockage bloqué */ } };

/** L'historique à afficher : celui du compte quand le client est connecté, sinon celui de l'appareil. */
export function lireHistorique() {
  const local = lireLocal();
  const c = lireCompte();
  // Nouvel appareil, même compte : l'historique du compte reprend (tant que l'appareil n'a encore rien gardé)
  if (c && !local.recherches.length && !local.vus.length && (c.client.historique?.recherches?.length || c.client.historique?.vus?.length)) {
    const h = { recherches: c.client.historique.recherches || [], vus: c.client.historique.vus || [] };
    ecrireLocal(h);
    return h;
  }
  return local;
}

let minuterie = null;
function sauver(h) {
  if (lireCompte()) {
    // Connecté : copie locale immédiate (l'écran se met à jour), envoi au compte un instant après (pas à chaque lettre tapée)
    // (« viderHistorique » envoie tout de suite)
    ecrireLocal(h);
    clearTimeout(minuterie);
    minuterie = setTimeout(() => { enregistrerProfil({ recherches: h.recherches, vus: h.vus }).catch(() => {}); }, 1500);
  } else ecrireLocal(h);
  window.dispatchEvent(new Event(EVENEMENT));
}

const base = lireHistorique;

export function noterRecherche(q) {
  const texte = String(q || '').trim().slice(0, 80);
  if (texte.length < 3) return;
  const h = base();
  sauver({ ...h, recherches: [{ q: texte, le: new Date().toISOString() }, ...h.recherches.filter((r) => r.q.toLowerCase() !== texte.toLowerCase())].slice(0, MAX) });
}

export function retirerRecherche(q) {
  const h = base();
  sauver({ ...h, recherches: h.recherches.filter((r) => r.q !== q) });
}

/** Une boutique (et éventuellement un produit) consultée. */
export function noterVu({ slug, nom, produit = '' }) {
  if (!slug) return;
  const h = base();
  sauver({ ...h, vus: [{ slug, nom: nom || '', produit, le: new Date().toISOString() }, ...h.vus.filter((v) => !(v.slug === slug && v.produit === produit))].slice(0, MAX) });
}

export function viderHistorique(quoi = 'tout') {
  const h = base();
  const apres = { recherches: quoi === 'vus' ? h.recherches : [], vus: quoi === 'recherches' ? h.vus : [] };
  sauver(apres);
  if (lireCompte()) { clearTimeout(minuterie); enregistrerProfil(apres).catch(() => {}); } // effacer s'applique tout de suite au compte
}

export function useHistorique() {
  const [h, setH] = useState({ recherches: [], vus: [] });
  useEffect(() => {
    const maj = () => setH(lireHistorique());
    maj();
    window.addEventListener(EVENEMENT, maj);
    window.addEventListener('kaislo-compte-client', maj);
    return () => { window.removeEventListener(EVENEMENT, maj); window.removeEventListener('kaislo-compte-client', maj); };
  }, []);
  return h;
}
