// ------------------------------------------------------------
// PAGES LOCALES « logiciel de caisse + ville » : /logiciel-de-caisse/casablanca/…
// Une ville n'a sa page que si on a de vrais éléments locaux à y dire (quartiers, habitudes des commerces, modes de paiement du pays) :
// pas de page en série avec seulement le nom de la ville changé (Google les traite comme du contenu en double).
// Aucun chiffre inventé : les prix viennent de FORMULES, la devise et les modes de paiement de modeles.js.
// Pour ajouter une ville : un bloc ici, avec des points vraiment propres à la ville.
// ------------------------------------------------------------

export const VILLES_SEO = [
  {
    slug: 'casablanca',
    nom: 'Casablanca',
    pays: 'MA',
    prep: 'à',
    quartiers: ['Maarif', 'Gauthier', 'Hay Hassani', 'Ain Diab', 'Ain Sebaâ', 'Derb Sultan', 'Sidi Maarouf', 'Bouskoura'],
    titre: 'Logiciel de caisse à Casablanca pour restaurants et commerces',
    description: 'Logiciel de caisse pour restaurants, cafés, snacks et commerces de Casablanca : ventes, stock, commandes en ligne et WhatsApp, en dirhams. Essai gratuit 15 jours.',
    h1: 'Logiciel de caisse à Casablanca : ventes, stock et commandes en ligne pour votre restaurant ou votre commerce.',
    chapo: 'De Maarif à Ain Sebaâ, en passant par Gauthier et Sidi Maarouf, Kaislo s’installe en deux minutes sur le téléphone ou la tablette que vous avez déjà : vous notez vos ventes, suivez votre stock et recevez les commandes de vos clients, en dirhams.',
    garanties: ['Essai gratuit de 15 jours', 'Prix en dirhams (MAD)', 'Marche sans internet'],
    // Sections propres à la ville : [titre, texte]
    points: [
      ['Restaurants, snacks et cafés', 'Carte, formules du midi et menu du jour : vous encaissez au comptoir ou en salle, vous voyez les plats qui partent le plus et ce qui manque en cuisine avant la rupture.'],
      ['Commandes par WhatsApp et en ligne', 'Une grande partie des commandes de quartier passe déjà par WhatsApp. Avec Kaislo, votre boutique a un lien et un code QR à coller en vitrine : le client commande, vous suivez chaque commande étape par étape.'],
      ['Livraison dans votre quartier', 'Vos propres livreurs, ou les livreurs du réseau Kaislo quand les vôtres sont occupés. Le client suit sa commande, et vous retrouvez les commandes livrées dans vos ventes du soir.'],
      ['Dirhams et paiement à la livraison', 'Prix, remises, tickets et comptes du soir en dirhams. Espèces ou carte : vous notez le mode de chaque vente, et le soir vous retrouvez le total de chacun. Kaislo n’encaisse jamais votre argent.'],
      ['Même pendant les coups de feu', 'Le midi et le soir, la caisse ne doit pas ralentir. Kaislo marche sans internet : les ventes sont gardées dans l’appareil et envoyées dès que le réseau revient.'],
      ['Aucun matériel à acheter', 'Un téléphone, une tablette ou un ordinateur suffit. L’imprimante de tickets est facultative.'],
    ],
    // Conseil d'honnêteté : pas d'affirmation juridique, seulement un rappel de vérifier
    avertissement: 'Kaislo est un outil de gestion des ventes, du stock et des commandes. Pour vos obligations de facturation, de caisse et de déclaration au Maroc, renseignez-vous auprès de votre comptable ou de la Direction générale des impôts (DGI).',
  },
];

export const lienVille = (v) => `/logiciel-de-caisse/${v.slug}/`;
