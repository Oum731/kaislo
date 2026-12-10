// ------------------------------------------------------------
// DEVENIR VENDEUR, LIVREUR OU COMMERCIAL : la personne qui a un compte client est envoyée directement vers le bon formulaire,
// avec son nom, son numéro et son pays déjà remplis (paramètres d'adresse nom, tel, pays). Plus de « demande » à envoyer à l'équipe :
//  - vendeur   : crée son commerce (kaislo.com/app/?inscription=1)
//  - commercial: crée son compte commercial (kaislo.com/commercial/?inscription=1)
//  - livreur   : remplit sa candidature (kaislo.com/livreurs/) ; l'équipe l'examine et la confirme.
// ------------------------------------------------------------
const CHEMINS = { vendeur: '/app/?inscription=1', commercial: '/commercial/?inscription=1', livreur: '/livreurs/?inscription=1' };

/** Adresse (relative au site) du formulaire d'un rôle, avec les coordonnées du client. */
export function adresseRole(role, client = {}) {
  const base = CHEMINS[role];
  if (!base) return null;
  const q = new URLSearchParams();
  if (client.nom) q.set('nom', client.nom);
  if (client.telephone) q.set('tel', client.telephone);
  if (client.pays) q.set('pays', client.pays);
  const texte = q.toString();
  const [chemin, requete] = base.split('?');
  return chemin + '?' + [requete, texte].filter(Boolean).join('&');
}

/** Lit nom, numéro et pays dans l'adresse de la page (vide si absents ou hors navigateur). */
export function coordonneesDansUrl() {
  if (typeof window === 'undefined') return { nom: '', tel: '', pays: '' };
  const q = new URLSearchParams(window.location.search);
  return { nom: (q.get('nom') || '').slice(0, 60), tel: (q.get('tel') || '').slice(0, 30), pays: (q.get('pays') || '').toUpperCase().slice(0, 2) };
}
