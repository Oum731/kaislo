// ------------------------------------------------------------
// RÉCUPÉRATION DES DONNÉES DE L'APPAREIL (écran de connexion → « Problème pour vous connecter ? »)
// Les commerces ouverts sur cet appareil y gardent toutes leurs données (ventes, articles, clients, stock…), même si le serveur ne répond plus ou a été
// remis à zéro. On les met dans un fichier (une sauvegarde par commerce, sans code PIN) qu'on peut ensuite remettre dans un compte neuf
// (Réglages → Profil → Vos données → Sauvegardes). Les commerces de démonstration ne sont jamais inclus.
// ------------------------------------------------------------
import { listeComptes, lireLocal, estDemo } from './stockage.js';
import { instantane } from './sauvegarde.js';

/** Les sauvegardes de tous les vrais commerces de l'appareil : [{ ...sauvegarde, commerce }]. Vide s'il n'y en a pas. */
export function commercesDeLAppareil() {
  const sorties = [];
  for (const c of listeComptes()) {
    if (!c?.id || estDemo(c.id)) continue;
    const d = lireLocal('commerce:' + c.id);
    if (!d?.commerce || !Array.isArray(d.ventes) || !Array.isArray(d.produits)) continue;
    sorties.push(instantane(d));
  }
  return sorties;
}

/** Contenu du fichier : { kaislo: 'appareil', exporteLe, commerces: [sauvegarde…] }. */
export function fichierDeLAppareil(maintenant = new Date()) {
  return { kaislo: 'appareil', exporteLe: maintenant.toISOString(), commerces: commercesDeLAppareil() };
}

/**
 * Dans un fichier lu par l'utilisateur, trouve la sauvegarde à restaurer : le fichier d'un commerce seul tel quel ; pour un fichier d'appareil, le commerce
 * qui porte le même identifiant que le commerce ouvert, sinon l'unique commerce du fichier. Renvoie { sauvegarde } ou { choix: [{ id, nom }] } (plusieurs) ou null.
 */
export function sauvegardeDuFichier(contenu, commerceId = null) {
  if (contenu?.kaislo !== 'appareil') return contenu && typeof contenu === 'object' ? { sauvegarde: contenu } : null;
  const liste = Array.isArray(contenu.commerces) ? contenu.commerces : [];
  const meme = liste.find((s) => s?.commerce?.id === commerceId);
  if (meme) return { sauvegarde: meme };
  if (liste.length === 1) return { sauvegarde: liste[0] };
  return liste.length ? { choix: liste.map((s, i) => ({ index: i, nom: String(s?.commerce?.nom || '?').slice(0, 60), ventes: (s?.ventes || []).length })) } : null;
}
