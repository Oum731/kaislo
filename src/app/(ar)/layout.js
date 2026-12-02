// Mise en page arabe (de droite à gauche) : une page « racine » par langue, pour que lang et dir soient justes dès le HTML
import '@/lib/i18n/charge-ar';
import ChargerAr from '@/components/site/ChargerAr';
import { LayoutRacine, metadataRacine, viewport as vue } from '@/lib/layout-racine';

export const viewport = vue;
export const metadata = metadataRacine('ar');

export default function Layout({ children }) {
  return <LayoutRacine lang="ar"><ChargerAr />{children}</LayoutRacine>;
}
