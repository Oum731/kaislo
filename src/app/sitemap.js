// Plan du site pour Google (généré au moment du build : /sitemap.xml)
// <lastmod> : date du dernier changement du site enregistré dans git (voir lib/date-publication.js), pas la date de la construction ; absente sans historique git.
import { SITE_URL } from '@/config';
import { PAGES_LEGALES } from '@/components/site/Site';
import { ACTIVITES } from '@/components/site/activites';
import { PAYS_SEO, lienPays } from '@/lib/pays-seo';
import { VILLES_SEO, lienVille } from '@/lib/villes-seo';
import { PAGES, PAGES_AR } from '@/lib/site-routes';
import { GUIDES } from '@/lib/guides';
import { dateDerniereModification } from '@/lib/date-publication';

export const dynamic = 'force-static';

export default function sitemap() {
  const pages = [
    '/', '/gestion-restaurant/', '/gestion-epicerie/', '/gestion-stock/',
    ...Object.values(ACTIVITES()).map((a) => a.lien),
    '/a-propos/', '/contact/', '/vendeurs/', '/livreurs/', '/tarifs/', '/tutoriels/', '/guides/', ...GUIDES.map((g) => `/guides/${g.fr.slug}/`), ...PAYS_SEO.map(lienPays), ...VILLES_SEO.map(lienVille), '/devenir-commercial/',
    ...PAGES_LEGALES().map(([lien]) => lien),
  ];
  // Pages avec version anglaise : chacune indique son équivalent (hreflang) pour Google
  const anglais = new Map(PAGES);
  const arabe = new Map(PAGES_AR);
  const langues = (fr) => ({ fr: SITE_URL + fr, ...(anglais.has(fr) ? { en: SITE_URL + anglais.get(fr) } : {}), ...(arabe.has(fr) ? { ar: SITE_URL + arabe.get(fr) } : {}), 'x-default': SITE_URL + fr });
  const lastModified = dateDerniereModification();
  const maj = lastModified ? { lastModified } : {};
  return pages.map((lien) => {
    const en = anglais.get(lien);
    return en ? { url: SITE_URL + lien, ...maj, alternates: { languages: langues(lien) } } : { url: SITE_URL + lien, ...maj };
  }).concat(PAGES.map(([fr, en]) => ({ url: SITE_URL + en, ...maj, alternates: { languages: langues(fr) } })), PAGES_AR.map(([fr, ar]) => ({ url: SITE_URL + ar, ...maj, alternates: { languages: langues(fr) } })));
}
