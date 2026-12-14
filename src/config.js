// ------------------------------------------------------------
// Réglages généraux du site
// ------------------------------------------------------------

// Adresse définitive du site (domaine kaislo.com)
// (utilisée pour Google : sitemap, liens de partage…)
export const SITE_URL = 'https://kaislo.com';

// Google Search Console → Ajouter une propriété → balise HTML : coller ici le code « content » (sinon laisser vide)
export const GOOGLE_VERIFICATION = '';

// Google Ads : suivi des inscriptions venues de vos publicités (voir le README, « Suivi des inscriptions Google Ads »).
//  GOOGLE_ADS_ID          : identifiant de la balise, de la forme « AW-1234567890 » (Google Ads → Outils → Mesure → Conversions)
//  GOOGLE_ADS_INSCRIPTION : étiquette de la conversion « Inscription », de la forme « AbC-D_efG-h12345 »
// Tant que GOOGLE_ADS_ID est vide : rien n'est chargé, aucun bandeau de cookies n'apparaît. Quand il est rempli, la balise ne se charge
// qu'après l'accord du visiteur (bandeau « Accepter / Refuser »). Peut aussi être donné au build : NEXT_PUBLIC_GOOGLE_ADS_ID / NEXT_PUBLIC_GOOGLE_ADS_INSCRIPTION.
export const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || '';
export const GOOGLE_ADS_INSCRIPTION = process.env.NEXT_PUBLIC_GOOGLE_ADS_INSCRIPTION || '';

// Pixel Meta (Facebook et Instagram) : mesure des inscriptions venues de vos publicités Facebook / Instagram.
// Comme Google Ads : la balise ne se charge qu'APRÈS l'accord du visiteur (bandeau « Accepter / Refuser »), jamais dans /admin/ ni /commercial/.
// Pour le désactiver : NEXT_PUBLIC_FACEBOOK_PIXEL_ID= (vide) au build.
export const FACEBOOK_PIXEL_ID = process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID ?? '2023668061621044';
// Noms des régies publicitaires mesurées (pour le bandeau et les pages Cookies / Confidentialité)
export const REGIES_MESURE = [GOOGLE_ADS_ID && 'Google Ads', FACEBOOK_PIXEL_ID && 'Meta (Facebook et Instagram)'].filter(Boolean).join(' et ');

// Sous-dossier du site : vide sur Hostinger, "/kaislo" pour la version de test
// sur GitHub Pages (fixé au moment du build par NEXT_PUBLIC_BASE_PATH).
// Les <Link> de Next l'ajoutent tout seuls ; pour les images et fichiers
// de public/, utiliser chemin('/captures/…').
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
// Images et vidéos du site : l'adresse porte le numéro de la publication (« ?v=… », voir next.config.mjs).
// Elles peuvent alors être gardées 1 an par le navigateur (voir public/.htaccess) et une nouvelle image s'affiche
// tout de suite après une publication, puisque son adresse change.
const NUMERO_PUBLICATION = process.env.NEXT_PUBLIC_BUILD_ID || '';
const FICHIER_VERSIONNE = /^\/(captures|videos|icons|logo)\/.+\.(webp|png|jpg|svg|mp4)$/;
export const chemin = (p) => BASE_PATH + p + (NUMERO_PUBLICATION && FICHIER_VERSIONNE.test(p) ? '?v=' + NUMERO_PUBLICATION : '');

export const SITE_NOM = 'Kaislo';
export const SITE_SLOGAN = 'La gestion des ventes et du stock, simple, pour tous les commerces';
export const CONTACT_WHATSAPP = '212649318408'; // numéro WhatsApp de Kaislo, (sans +) : +212 649 31 84 08
export const CONTACT_WHATSAPP_AFFICHE = '+212 649 31 84 08'; // même numéro, tel qu'on l'écrit à l'écran
export const CONTACT_EMAIL = 'contact@kaislo.com';
export const CONTACT_TELEPHONE = '+212649318408'; // même numéro, au format international (données structurées du site)
// Pages officielles de Kaislo sur les réseaux (adresses publiques, sans suivi « ?si= »). Un champ vide n'est pas affiché.
// Données structurées « sameAs » (lues par Google) et pied de page. Facebook et LinkedIn : ajouter l'adresse de la PAGE de l'entreprise
// (facebook.com/…, linkedin.com/company/…) quand elle existe ; un profil personnel (linkedin.com/in/…) ne doit pas figurer ici.
export const RESEAUX = { youtube: 'https://www.youtube.com/@kaislo-amorac', facebook: 'https://www.facebook.com/profile.php?id=61594827136139', instagram: 'https://www.instagram.com/kaisloamorac/', linkedin: '' };

// Informations légales (pages Mentions légales, Confidentialité, Conditions…).
// À COMPLÉTER avant le lancement commercial : un champ vide n'est pas affiché.
export const SOCIETE = {
  nom: 'Amorac',
  formeJuridique: 'SARL AU (société à responsabilité limitée d’associé unique)',
  capital: '10 000 MAD', // « SARL au capital de 10 000 MAD » (comme sur le modèle de facture d'Amorac)
  adresse: '5 Rue Ennoussour, RDC, 20250 Casablanca, Maroc', // siège
  immatriculation: 'RC 690767 · ICE 003786356000083 · IF 68391830 · TP 34215251',
  directeurPublication: 'Oumar Sourougé Traoré, gérant d’Amorac SARL AU', // responsable de la publication : le gérant (associé unique), d'après les statuts
  recepisseCndp: '', // numéro du récépissé de déclaration à la CNDP (loi 09-08) : à remplir quand la déclaration est faite ; s'affiche alors sur la page Confidentialité
  emailDonnees: 'contact@kaislo.com', // demandes sur les données personnelles
  emailSecurite: 'contact@kaislo.com', // signalement de failles de sécurité
};

// Hébergeur du site et de la base de données
export const HEBERGEUR = {
  nom: 'Hostinger International Ltd',
  adresse: '61 Lordou Vironos Street, 6023 Larnaca, Chypre',
  site: 'https://www.hostinger.com',
};

// Date affichée en haut des pages légales (à changer à chaque modification)
export const DATE_PAGES_LEGALES = '25 novembre 2026';

// L'espace Amorac (/admin) est protégé par le serveur : comptes de l'équipe (e-mail + mot de passe).
// Premier compte : clé « CleAdmin » du fichier .env du serveur.
