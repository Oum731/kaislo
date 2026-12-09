// ------------------------------------------------------------
// MODÈLES utilisés à la création d'un commerce :
// types de commerce, pays (devise + paiements), catégories de départ.
// ------------------------------------------------------------
import { normaliserTelephone } from './telephone.js';

// Mode de paiement spécial : la vente est notée dans le carnet du client
export const CREDIT = 'Crédit';
export const VIREMENT = 'Virement'; // moyen de paiement facultatif : un client paie la vendeuse par virement bancaire (Réglages → Profil)

// Types d'activité : chacun a ses catégories de départ, son unité habituelle,
// et le stock et/ou les tables activés par défaut (modifiables dans Réglages).
//  gereStock : scan code-barres + suivi du stock et inventaire
//  tables    : commandes ouvertes par table + ticket cuisine
//  unite     : unité proposée pour les nouveaux articles
// Métiers proposés à l'inscription. Les métiers soumis à une réglementation propre (pharmacie…) ne sont pas proposés ; un ancien commerce de ce type est traité comme « Autre ».
export const TYPES_COMMERCE = [
  { id: 'restaurant', nom: 'Restaurant / snack / fast-food', icone: 'cuisine', description: 'Tables, ticket cuisine, plats avec accompagnements', gereStock: false, tables: true, unite: 'portion' },
  { id: 'cafe', nom: 'Café / thé / pâtisserie', icone: 'tables', description: 'Boissons chaudes et froides, pâtisseries, tables', gereStock: true, tables: true, unite: 'pièce' },
  { id: 'maquis', nom: 'Maquis / buvette', icone: 'caisse', description: 'Grillades, boissons, service rapide', gereStock: true, tables: true, unite: 'portion' },
  { id: 'bar', nom: 'Bar / lounge', icone: 'tables', description: 'Tables, boissons, stock des bouteilles', gereStock: true, tables: true, unite: 'bouteille' },
  { id: 'boulangerie', nom: 'Boulangerie / pâtisserie', icone: 'etoile', description: 'Pains, viennoiseries, gâteaux sur commande', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'epicerie', nom: 'Épicerie / supérette / alimentation', icone: 'caisse', description: 'Code-barres, stock, carnet de crédit', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'grossiste', nom: 'Grossiste / dépôt / distributeur', icone: 'stock', description: 'Cartons, sacs, gros volumes, crédit clients', gereStock: true, tables: false, unite: 'carton' },
  { id: 'boutique', nom: 'Boutique de vêtements / chaussures', icone: 'produits', description: 'Tailles, couleurs, stock par article', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'quincaillerie', nom: 'Quincaillerie / matériaux', icone: 'reglages', description: 'Outillage, au mètre ou au kilo, gros stock', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'beaute', nom: 'Cosmétiques / beauté', icone: 'photo', description: 'Produits de beauté et cosmétiques', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'telephonie', nom: 'Téléphonie / électronique', icone: 'telephone', description: 'Téléphones, accessoires, crédit, réparations', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'librairie', nom: 'Librairie / papeterie', icone: 'carnet', description: 'Livres, fournitures scolaires et de bureau', gereStock: true, tables: false, unite: 'pièce' },
  { id: 'autre', nom: 'Autre commerce ou service', icone: 'menu', description: 'Tout ce qui se vend ou se stocke', gereStock: true, tables: false, unite: 'pièce' },
];


// Unités de mesure des articles (stock et inventaire, au détail ou en gros)
export const UNITES = ['pièce', 'kg', 'g', 'litre', 'mètre', 'carton', 'sac', 'paquet', 'boîte', 'bouteille', 'portion', 'lot', 'prestation'];

export function typeCommerce(id) {
  return TYPES_COMMERCE.find((t) => t.id === id) || TYPES_COMMERCE.find((t) => t.id === 'autre');
}

/** Nom du type d'un commerce : celui que le commerçant a écrit s'il a choisi « Autre commerce », sinon celui de la liste. */
export function nomTypeCommerce(commerce) {
  return commerce?.type === 'autre' && commerce.typePrecis ? commerce.typePrecis : typeCommerce(commerce?.type).nom;
}

// Pays proposés : la devise, les modes de paiement et l'indicatif
// téléphonique (pour WhatsApp) en découlent. "ville" sert aux démos.
// Liste des pays : voir liste-pays.js (un seul fichier à modifier pour ajouter un pays)
import { DONNEES_PAYS } from './liste-pays.js';
export const PAYS = DONNEES_PAYS.map(({ id, nom, devise, indicatif, ville, paiements }) => ({ id, nom, devise, indicatif, ville, paiements }));

export function paysParId(id) {
  return PAYS.find((p) => p.id === id) || PAYS[0];
}

// Pays deviné à partir de la langue du navigateur (fr-CI -> Côte d'Ivoire)
export function paysDuNavigateur() {
  if (typeof navigator === 'undefined') return 'MA';
  const region = (navigator.language || '').split('-')[1]?.toUpperCase();
  return PAYS.some((p) => p.id === region) ? region : 'MA';
}

// Clé LOCALE d'un numéro (démos et comptes gardés dans l'appareil) : ses 9 derniers chiffres.
// Les comptes en ligne utilisent le format international (voir telephone.js).
// "06 12 34 56 78", "+212 6 12 34 56 78" et "00212612345678" donnent la même clé.
export function cleTelephone(telephone) {
  const chiffres = String(telephone || '').replace(/\D/g, '');
  return chiffres.length >= 8 ? chiffres.slice(-9) : '';
}

// Numéro au format international pour WhatsApp : « 06 12 34 56 78 » (Maroc) -> « 212612345678 »
export function numeroWhatsApp(telephone, paysId) {
  const n = normaliserTelephone(telephone, paysId);
  return n.ok ? n.e164.slice(1) : String(telephone || '').replace(/\D/g, '');
}

// Catégories créées automatiquement (le gérant peut les modifier ensuite)
export const CATEGORIES_DEPART = {
  restaurant: [
    { nom: 'Plats', couleur: 'vert' },
    { nom: 'Grillades', couleur: 'terre' },
    { nom: 'Boissons', couleur: 'bleu' },
    { nom: 'Desserts', couleur: 'safran' },
  ],
  cafe: [
    { nom: 'Cafés', couleur: 'terre' },
    { nom: 'Thés et infusions', couleur: 'vert' },
    { nom: 'Jus et boissons fraîches', couleur: 'bleu' },
    { nom: 'Pâtisseries', couleur: 'prune' },
    { nom: 'Petit-déjeuner', couleur: 'safran' },
  ],
  maquis: [
    { nom: 'Plats', couleur: 'vert' },
    { nom: 'Grillades', couleur: 'terre' },
    { nom: 'Accompagnements', couleur: 'safran' },
    { nom: 'Boissons', couleur: 'bleu' },
  ],
  bar: [
    { nom: 'Bières', couleur: 'safran' },
    { nom: 'Sodas et jus', couleur: 'bleu' },
    { nom: 'Vins et alcools', couleur: 'prune' },
    { nom: 'Cocktails', couleur: 'terre' },
    { nom: 'Grignotage', couleur: 'vert' },
  ],
  boulangerie: [
    { nom: 'Pains', couleur: 'safran' },
    { nom: 'Viennoiseries', couleur: 'terre' },
    { nom: 'Pâtisseries', couleur: 'prune' },
    { nom: 'Boissons', couleur: 'bleu' },
  ],
  epicerie: [
    { nom: 'Épicerie', couleur: 'safran' },
    { nom: 'Boissons', couleur: 'bleu' },
    { nom: 'Produits laitiers', couleur: 'vert' },
    { nom: 'Hygiène', couleur: 'prune' },
    { nom: 'Fruits & légumes', couleur: 'terre' },
  ],
  grossiste: [
    { nom: 'Alimentaire', couleur: 'safran' },
    { nom: 'Boissons', couleur: 'bleu' },
    { nom: 'Hygiène et entretien', couleur: 'prune' },
    { nom: 'Divers', couleur: 'vert' },
  ],
  boutique: [
    { nom: 'Femmes', couleur: 'prune' },
    { nom: 'Hommes', couleur: 'bleu' },
    { nom: 'Enfants', couleur: 'safran' },
    { nom: 'Chaussures', couleur: 'terre' },
    { nom: 'Accessoires', couleur: 'vert' },
  ],
  quincaillerie: [
    { nom: 'Outillage', couleur: 'terre' },
    { nom: 'Plomberie', couleur: 'bleu' },
    { nom: 'Électricité', couleur: 'safran' },
    { nom: 'Peinture', couleur: 'prune' },
    { nom: 'Matériaux', couleur: 'vert' },
  ],
  beaute: [
    { nom: 'Soins', couleur: 'vert' },
    { nom: 'Cheveux', couleur: 'terre' },
    { nom: 'Maquillage', couleur: 'prune' },
    { nom: 'Prestations', couleur: 'safran' },
  ],
  telephonie: [
    { nom: 'Téléphones', couleur: 'bleu' },
    { nom: 'Accessoires', couleur: 'vert' },
    { nom: 'Crédit et forfaits', couleur: 'safran' },
    { nom: 'Réparations', couleur: 'terre' },
  ],
  librairie: [
    { nom: 'Livres', couleur: 'terre' },
    { nom: 'Fournitures scolaires', couleur: 'safran' },
    { nom: 'Bureau', couleur: 'bleu' },
    { nom: 'Impression et photocopie', couleur: 'vert' },
  ],
  autre: [
    { nom: 'Articles', couleur: 'vert' },
    { nom: 'Accessoires', couleur: 'bleu' },
    { nom: 'Services', couleur: 'safran' },
  ],
};

// Tables proposées à un nouveau restaurant
export const TABLES_DEPART = ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5', 'Table 6', 'À emporter'];

export const CATEGORIES_DEPENSES = ['Achats / marchandises', 'Gaz / charbon', 'Transport', 'Salaires', 'Loyer / électricité', 'Autre'];

export const COULEURS = ['vert', 'safran', 'terre', 'bleu', 'prune'];
