// Commission des restaurants (cafés, bars, maquis) : pas d'abonnement, un pourcentage sur les commandes livrées ou retirées.
// Doit rester identique aux valeurs par défaut de api/lib/commissions.php (CommissionKaislo, CommissionDirecte) : un test le vérifie.
// L'application connectée affiche les taux réels envoyés par le serveur ; ce fichier sert aux pages publiques.
export const COMMISSION = {
  accueil: 12, // commande trouvée grâce à Kaislo (accueil par proximité)
  directe: 2.5, // commande d'un client du commerçant (lien direct, QR)
  joursSansCommission: 15, // essai : aucune commission les 15 premiers jours
};
const virgule = (n) => String(n).replace('.', ',');
export const tauxAccueil = virgule(COMMISSION.accueil);
export const tauxDirect = virgule(COMMISSION.directe);
