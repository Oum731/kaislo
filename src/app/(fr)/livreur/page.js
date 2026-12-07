// ------------------------------------------------------------
// Page /livreur : espace des livreurs d'un restaurant (compte donné par le restaurant). Non référencée par Google.
// ------------------------------------------------------------
import EspaceLivreurCompte from '@/components/site/EspaceLivreurCompte';
import { chemin } from '@/config';

export const metadata = {
  title: 'Espace livreur',
  robots: { index: false, follow: false },
  alternates: { canonical: '/livreur/' },
  manifest: chemin('/manifest.webmanifest'),
};

export default function PageLivreur() {
  return <EspaceLivreurCompte />;
}
