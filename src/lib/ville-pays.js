// Message (traduit) quand la ville écrite est d'un autre pays que celui choisi ; chaîne vide sinon. Règle : lib/donnees/saisie.js
import { DONNEES_PAYS } from '@/lib/donnees/liste-pays';
import { villeD_unAutrePays } from '@/lib/donnees/saisie';
import { tr, tt } from '@/lib/i18n';

export function messageVillePays(ville, paysId) {
  const r = villeD_unAutrePays(ville, paysId, DONNEES_PAYS);
  return r ? tr('« {0} » est une ville de {1}, alors que le pays choisi est {2} : changez le pays ou la ville.', [r.ville, tt(r.paysNom), tt(r.choisiNom)]) : '';
}
