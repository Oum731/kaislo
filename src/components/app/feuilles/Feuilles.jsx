'use client';
// ------------------------------------------------------------
// Affiche la fenêtre demandée par s.ouvrir('type', infos)
// ------------------------------------------------------------
import { FeuillePartageProduit } from './FeuillePartageProduit';
import { useKaislo } from '@/store/kaislo';
import {
  FeuilleOptions, FeuillePanier, FeuilleTicket, FeuilleAnnulation, FeuilleRetourArticle, FeuilleCuisine, FeuilleDiviser, FeuilleRemise,
  FeuilleChoixClient, FeuilleChoixTable, FeuilleScan, FeuillePoids, FeuilleSerie, FeuilleCloture, FeuilleTicketCloture, FeuilleOuverture,
} from './FeuillesVente';
import {
  FeuilleProduit, FeuilleCategorie, FeuilleUtilisateur, FeuilleSecret, FeuilleDepense, FeuilleClient, FeuilleFicheClient,
  FeuilleCredit, FeuilleSuppressionCompte, FeuilleRemboursement, FeuilleRecuRemboursement, FeuilleEntreeStock, FeuilleAjustement, FeuilleCompte, FeuilleMenu, FeuilleBiometrie,
} from './FeuillesGestion';

import { FeuilleAchat, FeuilleFournisseur } from './FeuillesAchats';
import { FeuilleFactures } from './FeuilleFactures';
import { FeuilleRapport, FeuilleCompta } from './FeuilleRapport';
import { FeuilleAnalyse } from './FeuilleAnalyse';
import { FeuilleReappro, FeuillePlanning } from './FeuillesEquipeStock';
import { FeuilleImport } from './FeuilleImport';
import { FeuilleNotifications } from './FeuilleNotifications';
import { FeuilleCommerces, FeuilleAjoutCommerce } from './FeuillesCommerces';
import { FeuilleAvis } from './FeuilleAvis';
import { FeuilleParrainage } from './FeuilleParrainage';
import { FeuilleVirement } from './FeuilleVirement';
import { FeuilleBoutique, FeuilleCommandesEnLigne, FeuilleCodesPromo, FeuilleAvisKaislo, FeuilleHoraires } from './FeuillesBoutique';
import { FeuilleMesLivreurs } from './FeuillesLivreurs';
import { FeuilleDemarrage } from './FeuilleDemarrage';
import { FeuillePhotos } from './FeuillePhotos';

const FEUILLES = {
  rapport: FeuilleRapport,
  analyse: FeuilleAnalyse,
  compta: FeuilleCompta,
  reappro: FeuilleReappro,
  planning: FeuillePlanning,
  notifications: FeuilleNotifications,
  importProduits: FeuilleImport,
  options: FeuilleOptions,
  panier: FeuillePanier,
  ticket: FeuilleTicket,
  annulation: FeuilleAnnulation,
  retourArticle: FeuilleRetourArticle,
  cuisine: FeuilleCuisine,
  diviser: FeuilleDiviser,
  remise: FeuilleRemise,
  choixClient: FeuilleChoixClient,
  choixTable: FeuilleChoixTable,
  scan: FeuilleScan,
  poids: FeuillePoids,
  serie: FeuilleSerie,
  ouverture: FeuilleOuverture,
  cloture: FeuilleCloture,
  ticketCloture: FeuilleTicketCloture,
  produit: FeuilleProduit,
  categorie: FeuilleCategorie,
  utilisateur: FeuilleUtilisateur,
  secret: FeuilleSecret,
  depense: FeuilleDepense,
  client: FeuilleClient,
  ficheClient: FeuilleFicheClient,
  credit: FeuilleCredit,
  suppressionCompte: FeuilleSuppressionCompte,
  remboursement: FeuilleRemboursement,
  recuRemboursement: FeuilleRecuRemboursement,
  entreeStock: FeuilleEntreeStock,
  achat: FeuilleAchat,
  factures: FeuilleFactures,
  fournisseur: FeuilleFournisseur,
  ajustement: FeuilleAjustement,
  compte: FeuilleCompte,
  menu: FeuilleMenu,
  demarrage: FeuilleDemarrage,
  photos: FeuillePhotos,
  biometrie: FeuilleBiometrie,
  commerces: FeuilleCommerces,
  ajoutCommerce: FeuilleAjoutCommerce,
  avis: FeuilleAvis,
  parrainage: FeuilleParrainage,
  virement: FeuilleVirement,
  boutique: FeuilleBoutique,
  horaires: FeuilleHoraires,
  partageProduit: FeuillePartageProduit,
  commandesEnLigne: FeuilleCommandesEnLigne,
  codesPromo: FeuilleCodesPromo,
  avisKaislo: FeuilleAvisKaislo,
  mesLivreurs: FeuilleMesLivreurs,
};

export default function Feuilles() {
  const feuille = useKaislo((s) => s.feuille);
  if (!feuille) return null;
  const Composant = FEUILLES[feuille.type];
  if (!Composant) return null;
  const { type, _id, ...infos } = feuille;
  // "key" : une nouvelle fenêtre repart de zéro (formulaires vidés)
  return <Composant key={_id} {...infos} />;
}
