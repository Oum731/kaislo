// ------------------------------------------------------------
// COMPTE CLIENT (site public, derrière « LivraisonActive ») : numéro + mot de passe (les anciens codes à 6 chiffres se connectent toujours).
// Le jeton de connexion reste dans cet appareil ; le profil (nom, adresses, boutiques favorites) vit sur le serveur.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { lireInvitation, oublierInvitation } from '@/lib/invitation';

const CLE = 'kaislo-compte-client';
const EVENEMENT = 'kaislo-compte-client';

export function lireCompte() {
  try { const c = JSON.parse(localStorage.getItem(CLE)); return c && c.jeton ? c : null; } catch { return null; }
}

function ecrireCompte(c) {
  try { if (c) localStorage.setItem(CLE, JSON.stringify(c)); else localStorage.removeItem(CLE); } catch { /* stockage bloqué : la connexion ne dure que cette page */ }
  window.dispatchEvent(new Event(EVENEMENT));
}

/** { jeton, client } ou null, mis à jour quand le compte change (connexion, profil, déconnexion). */
export function useCompteClient() {
  const [compte, setCompte] = useState(null);
  useEffect(() => {
    const maj = () => setCompte(lireCompte());
    maj();
    window.addEventListener(EVENEMENT, maj);
    window.addEventListener('storage', maj);
    return () => { window.removeEventListener(EVENEMENT, maj); window.removeEventListener('storage', maj); };
  }, []);
  return compte;
}

const appel = (methode, chemin, corps) => appelApi(methode, '/public/client' + chemin, corps, lireCompte()?.jeton || null);

export async function ouvrirCompte(mode, donnees) {
  const invitation = mode === 'inscription' ? lireInvitation() : '';
  const r = await appelApi('POST', '/public/client/' + (mode === 'inscription' ? 'inscription' : 'connexion'), invitation ? { ...donnees, invitation } : donnees);
  if (invitation) oublierInvitation(); // le serveur a lu le code (ou l'a ignoré s'il était faux)
  ecrireCompte({ jeton: r.jeton, client: r.client });
  return r.client;
}

/** Envoie un code de vérification par WhatsApp au numéro. { verification: false } quand WhatsApp n'est pas configuré (aucune vérification demandée). */
export const demanderVerification = (donnees) => appelApi('POST', '/public/client/verifier', donnees);

/** Code oublié : le numéro est prouvé par le code reçu sur WhatsApp, puis le client choisit un nouveau code et se retrouve connecté. */
export async function reinitialiserCode(donnees) {
  const r = await appelApi('POST', '/public/client/reinitialiser', donnees);
  ecrireCompte({ jeton: r.jeton, client: r.client });
  return r.client;
}

export async function actualiserCompte() {
  try {
    const r = await appel('GET', '/moi');
    ecrireCompte({ jeton: lireCompte().jeton, client: r.client });
    return r.client;
  } catch (e) {
    if (e.statut === 401) ecrireCompte(null); // session expirée ou compte supprimé
    throw e;
  }
}

export async function enregistrerProfil(modif) {
  const r = await appel('POST', '/profil', modif);
  ecrireCompte({ jeton: lireCompte().jeton, client: r.client });
  return r.client;
}

/** Demande un rôle (vendeur, livreur, commercial) à l'équipe Kaislo ; role = '' annule la demande. */
export async function demanderRole(role) {
  const r = await appel('POST', '/role', { role });
  ecrireCompte({ jeton: lireCompte().jeton, client: r.client });
  return r.client;
}

export const commandesDuCompte = () => appel('GET', '/commandes').then((r) => r.commandes);
export const rattacherCommandes = (cles) => appel('POST', '/rattacher', { cles });

export async function fermerCompte() {
  try { await appel('POST', '/deconnexion', {}); } catch { /* hors ligne : le jeton local est quand même effacé */ }
  ecrireCompte(null);
}

export async function supprimerCompte(code) {
  await appel('POST', '/supprimer', { code });
  ecrireCompte(null);
}

/** Ajoute ou retire une boutique des favoris du compte connecté. */
export async function basculerFavori(slug) {
  const actuel = lireCompte()?.client?.favoris || [];
  return enregistrerProfil({ favoris: actuel.includes(slug) ? actuel.filter((s) => s !== slug) : [...actuel, slug] });
}

// ---------- Produits favoris : indépendants des boutiques favorites ----------
const memeProduit = (p, slug, produitId) => p.slug === slug && p.produitId === produitId;

export const estProduitFavori = (compte, slug, produitId) => !!produitId && !!compte?.client?.favorisProduits?.some((p) => memeProduit(p, slug, produitId));

/** Ajoute ou retire UN produit des favoris du compte connecté, sans toucher à la boutique ni aux autres produits. */
export async function basculerFavoriProduit({ slug, produitId, nom, boutique }) {
  const actuel = lireCompte()?.client?.favorisProduits || [];
  const liste = actuel.some((p) => memeProduit(p, slug, produitId))
    ? actuel.filter((p) => !memeProduit(p, slug, produitId))
    : [...actuel, { slug, produitId, nom, boutique }];
  return enregistrerProfil({ favorisProduits: liste });
}

/** Garde une adresse de livraison dans le compte si elle n'y est pas déjà. */
export async function memoriserAdresse(adresse) {
  const c = lireCompte()?.client;
  if (!c || !adresse || adresse.trim().length < 3) return;
  if (c.adresses.some((a) => a.adresse.toLowerCase() === adresse.trim().toLowerCase()) || c.adresses.length >= 10) return;
  await enregistrerProfil({ adresses: [...c.adresses, { libelle: 'Adresse', adresse: adresse.trim() }] });
}

/** Points d'invitation : solde, code, lien, bons, historique (api/lib/points.php). */
export const pointsDuCompte = () => appel('GET', '/points');
export const convertirPoints = (type) => appel('POST', '/points/convertir', { type });
