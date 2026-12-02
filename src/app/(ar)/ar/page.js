import '@/lib/i18n/charge-ar';
// النسخة العربية : le contenu est dans src/components/site/pages/Accueil.jsx
import Accueil, { meta } from '@/components/site/pages/Accueil';

export const metadata = meta('ar');

export default function Page() {
  return <Accueil lang="ar" />;
}
