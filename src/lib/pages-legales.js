// Pages légales de Kaislo : pied de page, sitemap et écran « À propos » du compte client.
import { tr } from '@/lib/i18n';

export const PAGES_LEGALES = () => ([
  ['/conditions-utilisation/', tr('Conditions d’utilisation')],
  ['/confidentialite/', tr('Confidentialité')],
  ['/annexes-pays/', tr('Annexes par pays')],
  ['/conditions-vente-boutiques/', tr('Conditions de vente des boutiques')],
  ['/supprimer-mon-compte/', tr('Supprimer mon compte')],
  ['/cookies/', tr('Cookies et stockage')],
  ['/securite/', tr('Sécurité')],
  ['/mentions-legales/', tr('Mentions légales')],
]);
