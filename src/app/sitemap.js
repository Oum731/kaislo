// Plan du site pour Google (généré au moment du build : /sitemap.xml)
// Pas de date de modification : Google préfère aucune date à une fausse date (elle serait celle de la construction du site).
import { SITE_URL } from '@/config';
import { PAGES_LEGALES } from '@/components/site/Site';
import { ACTIVITES } from '@/components/site/activites';
import { PAYS_SEO, lienPays } from '@/lib/pays-seo';
import { PAGES, PAGES_AR } from '@/lib/site-routes';
import { GUIDES } from '@/lib/guides';

export const dynamic = 'force-static';

export default function sitemap() {
  const pages = [
    '/', '/gestion-restaurant/', '/gestion-epicerie/', '/gestion-stock/',
    ...Object.values(ACTIVITES()).map((a) => a.lien),
    '/vendeurs/', '/livreurs/', '/tarifs/', '/tutoriels/', '/guides/', ...GUIDES.map((g) => `/guides/${g.fr.slug}/`), ...PAYS_SEO.map(lienPays), '/devenir-commercial/',
    ...PAGES_LEGALES().map(([lien]) => lien),
  ];
  // Pages avec version anglaise : chacune indique son équivalent (hreflang) pour Google
  const anglais = new Map(PAGES);
  const arabe = new Map(PAGES_AR);
  const langues = (fr) => ({ fr: SITE_URL + fr, ...(anglais.has(fr) ? { en: SITE_URL + anglais.get(fr) } : {}), ...(arabe.has(fr) ? { ar: SITE_URL + arabe.get(fr) } : {}), 'x-default': SITE_URL + fr });
  return pages.map((lien) => {
    const en = anglais.get(lien);
    return en ? { url: SITE_URL + lien, alternates: { languages: langues(lien) } } : { url: SITE_URL + lien };
  }).concat(PAGES.map(([fr, en]) => ({ url: SITE_URL + en, alternates: { languages: langues(fr) } })), PAGES_AR.map(([fr, ar]) => ({ url: SITE_URL + ar, alternates: { languages: langues(fr) } })));
}
