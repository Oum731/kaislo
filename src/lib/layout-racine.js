// ------------------------------------------------------------
// Mise en page commune à toutes les pages (site + application)
// ------------------------------------------------------------
import localFont from 'next/font/local';
import { sensLangue } from '@/lib/i18n';
import { SITE_URL, SITE_NOM, SITE_SLOGAN, GOOGLE_VERIFICATION, BASE_PATH, RESEAUX, chemin, CONTACT_EMAIL, CONTACT_TELEPHONE } from '@/config';
import '@/app/globals.css';
import BandeauMesure from '@/components/site/BandeauMesure';
import SuiviVisite from '@/components/site/SuiviVisite';
import { SCRIPT_GARDE_BARRES } from '@/lib/garde-barres';
import InitNatif from '@/components/site/InitNatif';
import MiseAJourApk from '@/components/site/MiseAJourApk';
import ProposerApk from '@/components/site/ProposerApk';

// Polices hébergées dans le dépôt (src/app/fonts, licence SIL OFL : voir LICENSE.txt) : plus de téléchargement chez Google au moment du « build »,
// qui échouait de temps en temps sur GitHub Actions (« An error occurred in next/font »).
const titre = localFont({ src: [{ path: '../app/fonts/bricolage-grotesque-latin-wght-normal.woff2', weight: '200 800', style: 'normal' }], variable: '--font-titre', display: 'swap' });
const arabe = localFont({
  src: [
    { path: '../app/fonts/noto-sans-arabic-arabic-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../app/fonts/noto-sans-arabic-arabic-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../app/fonts/noto-sans-arabic-arabic-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../app/fonts/noto-sans-arabic-arabic-700-normal.woff2', weight: '700', style: 'normal' },
    { path: '../app/fonts/noto-sans-arabic-arabic-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-arabe', display: 'swap', preload: false,
});
const texte = localFont({ src: [{ path: '../app/fonts/dm-sans-latin-wght-normal.woff2', weight: '100 1000', style: 'normal' }], variable: '--font-texte', display: 'swap' });

// Informations lues par Google et par les réseaux sociaux
export function metadataRacine(lang) {
  const en = lang === 'en';
  const ar = lang === 'ar';
  return {
  metadataBase: new URL(SITE_URL),
  title: {
    default: en ? `${SITE_NOM} — POS and inventory management software` : `${SITE_NOM} — Logiciel de caisse et de gestion de stock`,
    template: `%s | ${SITE_NOM}`,
  },
  description: en
      ? 'Kaislo is simple sales and stock management software for phone, tablet and computer, for businesses in Africa and around the world: sales, inventory, receipts printed or sent via WhatsApp, customer credit book, tables, margins and statistics. Every currency. Free trial.'
      : 'Kaislo est l’outil de gestion des ventes et du stock, simple, sur téléphone, tablette et ordinateur, pour les commerces d’Afrique et du monde entier : ventes, inventaire, tickets imprimés ou envoyés par WhatsApp, carnet de crédit, tables, marges et statistiques. Toutes les devises. Essai gratuit.',
  applicationName: SITE_NOM,
  keywords: ['logiciel de gestion des ventes', 'gestion commerce', 'logiciel restaurant', 'logiciel épicerie', 'logiciel boutique', 'Afrique', 'Côte d’Ivoire', 'Sénégal', 'Maroc', 'Cameroun', 'France', 'carnet de crédit', 'ticket de vente', 'gestion de stock', 'logiciel inventaire', 'gestion d’inventaire', 'outil de gestion commerce', 'mobile money'],
  // Image affichée quand un lien est partagé (WhatsApp, Facebook, LinkedIn…) : npm run icones
  openGraph: { type: 'website', locale: en ? 'en_GB' : ar ? 'ar_MA' : 'fr_FR', siteName: SITE_NOM, title: en ? `${SITE_NOM} — POS and inventory management software` : `${SITE_NOM} — Logiciel de caisse et de gestion de stock`, url: SITE_URL + (en ? '/en/' : ar ? '/ar/' : ''), images: [{ url: chemin('/og-accueil.png'), width: 1200, height: 630, alt: en ? 'Kaislo: shops near you, POS and stock' : 'Kaislo : boutiques près de vous, caisse et stock' }] },
  twitter: { card: 'summary_large_image', images: [chemin('/og-accueil.png')] },
  manifest: chemin('/manifest.webmanifest'),
  // favicon.ico (16-48 px) pour Google et les anciens navigateurs, SVG pour les récents, PNG pour iPhone
  icons: {
    icon: [{ url: chemin('/favicon.ico'), sizes: '16x16 32x32 48x48' }, { url: chemin('/icons/icone.svg'), type: 'image/svg+xml' }, { url: chemin('/icons/icone-48.png'), sizes: '48x48', type: 'image/png' }],
    apple: chemin('/icons/icone-180.png'),
  },
  alternates: { canonical: en ? '/en/' : ar ? '/ar/' : '/' },
  // Code de Google Search Console (src/config.js)
  ...(GOOGLE_VERIFICATION ? { verification: { google: GOOGLE_VERIFICATION } } : {}),
  // La copie de test GitHub Pages ne doit pas apparaître dans Google (seul kaislo.com compte)
  ...(BASE_PATH ? { robots: { index: false, follow: false } } : {}),
  };
}

// Qui édite Kaislo et quel est le site officiel (lu par Google)
const donneesSite = (lang) => [
  { '@context': 'https://schema.org', '@type': 'Organization', name: SITE_NOM, url: SITE_URL, logo: SITE_URL + '/icons/icone-512.png', parentOrganization: { '@type': 'Organization', name: 'Amorac', legalName: 'Amorac SARL AU', url: 'https://amorac.com' }, legalName: 'Amorac SARL AU', email: CONTACT_EMAIL, telephone: CONTACT_TELEPHONE, address: { '@type': 'PostalAddress', streetAddress: '5 Rue Ennoussour, RDC', postalCode: '20250', addressLocality: 'Casablanca', addressCountry: 'MA' }, contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', telephone: CONTACT_TELEPHONE, email: CONTACT_EMAIL, availableLanguage: ['fr', 'en', 'ar'], url: SITE_URL + '/contact/' }], sameAs: Object.values(RESEAUX).filter(Boolean) },
  { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NOM, alternateName: ['Kaislo.com'], url: SITE_URL, inLanguage: lang, potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: SITE_URL + '/?q={search_term_string}' }, 'query-input': 'required name=search_term_string' } },
];

export const viewport = {
  themeColor: '#F6F4EE',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export function LayoutRacine({ lang, children }) {
  return (
    <html lang={lang} dir={sensLangue(lang)} className={`${titre.variable} ${texte.variable} ${arabe.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_GARDE_BARRES }} />
        <InitNatif />
        <MiseAJourApk />
        <ProposerApk />
        {children}
        <BandeauMesure />
        <SuiviVisite lang={lang} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesSite(lang)) }} />
      </body>
    </html>
  );
}
