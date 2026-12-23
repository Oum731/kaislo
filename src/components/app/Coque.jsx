'use client';
// ------------------------------------------------------------
// STRUCTURE de l'application connectée :
//  - menu (en bas sur téléphone, à gauche sur tablette/ordinateur)
//  - l'écran choisi
//  - la fenêtre ouverte (s'il y en a une)
// Le menu dépend du rôle et des droits de la personne connectée.
// ------------------------------------------------------------
import Livreurs from './ecrans/Livreurs';
import ALaUne from './ecrans/ALaUne';
import Stories from './ecrans/Stories';
import { useEffect, useRef } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Icone, Avatar } from '@/components/ui';
import Accueil from './ecrans/Accueil';
import Caisse from './ecrans/Caisse';
import Tables from './ecrans/Tables';
import Cuisine from './ecrans/Cuisine';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import { sonNouveauBillet, sonPlatPret, evenementsCuisine } from '@/lib/son-cuisine';
import Ventes from './ecrans/Ventes';
import Clients from './ecrans/Clients';
import Produits from './ecrans/Produits';
import Stock from './ecrans/Stock';
import Aide, { Messagerie } from './ecrans/Aide';
import Discussions from './ecrans/Discussions';
import CommandesLigne from './ecrans/CommandesLigne';
import BulleChat from '@/components/BulleChat';
import { ECRANS_SANS_BULLE } from '@/lib/ecrans-sans-bulle';
import { estServeur } from '@/lib/donnees/synchro';
import Reglages, { BlocImprimante } from './ecrans/Reglages';
import Feuilles from './feuilles/Feuilles';
import { EnTete } from './EnTete';
import Marque from '@/components/Marque';
import { tr } from '@/lib/i18n';
import { appelApi } from '@/lib/api';
import { useEnDirect } from '@/lib/rafraichir';

// Liste des liens du menu : [écran, libellé, icône, pastille]
export function liensMenu(s) {
  const gerant = s.estGerant();
  const liens = [];
  if (gerant) liens.push(['accueil', tr('Accueil'), 'accueil']);
  liens.push(['caisse', tr('Vendre'), 'caisse']);
  // Commandes passées sur la boutique en ligne : le gérant et les vendeurs les traitent (pastille : nouvelles commandes)
  if (estServeur(s.d) && !s.estDemoActuel()) liens.push(['commandes', tr('Commandes'), 'ventes', s.commandesLigneNouvelles || null]);
  if (s.aTables()) liens.push(['tables', tr('Tables'), 'tables', (s.d.commandes || []).filter((c) => c.lignes.length).length || null]);
  if (s.aTables() || TYPES_RESTAURATION.includes(s.d.commerce.type)) liens.push(['cuisine', tr('Cuisine'), 'cuisine', (s.d.ticketsCuisine || []).filter((t) => t.statut !== 'servi').length || null]);
  liens.push(['ventes', gerant ? tr('Ventes') : tr('Mes ventes'), 'ventes']);
  liens.push(['clients', tr('Crédit'), 'carnet']);
  if (s.peut('peutGererProduits')) liens.push(['produits', tr('Produits'), 'produits']);
  if (s.gereStock() && s.peut('peutGererProduits')) liens.push(['stock', tr('Stock'), 'stock']);
  // Livreurs du commerce : accès (numéro + mot de passe) et règle d'envoi des commandes
  if (gerant && estServeur(s.d) && !s.estDemoActuel()) liens.push(['livreurs', tr('Livreurs'), 'clients']);
  // Stories vidéo : le gérant et les vendeurs publient de courtes vidéos montrées aux clients en haut de l'accueil du site
  if (estServeur(s.d) && !s.estDemoActuel()) liens.push(['stories', tr('Stories'), 'photo']);
  // Journée « à la une » (récompense : parrainage, commandes livrées)
  if (gerant && estServeur(s.d) && !s.estDemoActuel()) liens.push(['une', tr('À la une'), 'etoile']);
  // Vendeur : pas d'onglet « Imprimante » (bouton imprimante en haut de l'écran de vente, et dans « Mon compte »),
  // pour que son menu tienne en 5 liens maximum, sans « Plus »
  if (gerant) liens.push(['reglages', tr('Réglages'), 'reglages']);
  // Discussions en direct avec les clients de la boutique en ligne (pastille : messages pas encore lus)
  if (gerant && estServeur(s.d)) liens.push(['discussions', tr('Messages clients'), 'bulles', s.chatsNonLus || null]);
  // Aide et messagerie avec l'équipe Kaislo (pastille : réponses pas encore lues)
  liens.push(['aide', tr('Aide et contact'), 'aide', s.messagesNonLus || null]);
  return liens;
}

const ECRANS = { une: ALaUne, livreurs: Livreurs, stories: Stories, accueil: Accueil, caisse: Caisse, tables: Tables, cuisine: Cuisine, ventes: Ventes, clients: Clients, produits: Produits, stock: Stock, reglages: Reglages, imprimante: EcranImprimante, aide: Aide, discussions: Discussions, commandes: CommandesLigne };

export default function Coque() {
  const s = useKaislo();
  // Notification push « nouveau message d'un client » : /app/?e=discussions ouvre directement l'écran
  useEffect(() => {
    const cible = new URLSearchParams(window.location.search).get('e');
    if (cible === 'discussions' && s.estGerant() && estServeur(s.d)) s.allerA('discussions');
    if (cible === 'aide' && estServeur(s.d)) s.allerA('aide');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Nouvelle commande en ligne pendant que l'application est ouverte : bip, vibration et message à l'écran (le gérant n'a pas à guetter la liste)
  const nouvellesVues = useRef(null);
  const veiller = () => {
    if (!estServeur(s.d) || s.estDemoActuel()) return;
    appelApi('GET', '/commandes-en-ligne', null, s.jetonServeur()).then((r) => {
      useKaislo.getState().enregistrerVentesEnLigne(r.commandes || []); // livrées : répertoriées comme ventes (chiffres, rapports, stock)
      const ouvertes = (r.commandes || []).filter((c) => !['livree', 'annulee'].includes(c.statut));
      useKaislo.setState({ commandesLigneEnCours: { nb: ouvertes.length, total: ouvertes.reduce((x, c) => x + (Number(c.total) || 0), 0) } });
      const n = r.nouvelles || 0;
      if (nouvellesVues.current !== null && n > nouvellesVues.current) {
        sonNouveauBillet();
        s.message(tr('Nouvelle commande en ligne ({0} à traiter)', [n]), 'info');
      }
      nouvellesVues.current = n;
      if (s.commandesLigneNouvelles !== n) useKaislo.setState({ commandesLigneNouvelles: n });
    }).catch(() => {});
  };
  useEffect(() => { veiller(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(veiller, 8000);
  // Son et vibration : nouveau billet venu d'un autre appareil, ou plat prêt pour ce serveur (réglable sur l'écran Cuisine)
  const vusCuisine = useRef(new Map());
  const cuisineLue = useRef(false);
  useEffect(() => {
    const a = evenementsCuisine(s.d.ticketsCuisine || [], vusCuisine.current, { appareil: s.prefs.appareilId, nom: s.utilisateur?.nom, initialise: cuisineLue.current });
    cuisineLue.current = true;
    if (s.prefs.sonCuisine === false) return;
    if (a.nouveaux) sonNouveauBillet();
    else if (a.prets) sonPlatPret();
  }, [s.d.ticketsCuisine]); // eslint-disable-line react-hooks/exhaustive-deps
  const liens = liensMenu(s);
  // Sur téléphone : 4 liens + "Plus" s'il y en a trop
  const tropDeLiens = liens.length > 5;
  const Ecran = ECRANS[s.ecran] || Caisse;

  return (
    <div className={'coque' + (s.prefs.modeIllustre ? ' illustre' : '')}>
      <nav className="menu" aria-label={tr('Menu principal')}>
        <div className="menu-marque">
          <button type="button" className="logo logo-lien" onClick={s.allerAccueil} aria-label={tr('Accueil')}><Marque /><span className="logo-texte">{tr('Kaislo')}</span></button>
        </div>
        <div className="menu-liens">
          {liens.map(([ecran, libelle, icone, pastille], i) => (
            <button
              key={ecran}
              className={`menu-lien ${s.ecran === ecran ? 'actif' : ''} ${tropDeLiens && i >= 4 ? 'cache-mobile' : ''}`}
              onClick={() => s.allerA(ecran)}
              aria-current={s.ecran === ecran ? 'page' : undefined}
            >
              <Icone nom={icone} />
              <span className="tronque">{libelle}</span>
              {pastille ? <span className="pastille-nb">{pastille}</span> : null}
            </button>
          ))}
          {tropDeLiens && (
            <button className={`menu-lien seulement-mobile ${liens.slice(4).some(([e]) => e === s.ecran) ? 'actif' : ''}`} onClick={() => s.ouvrir('menu')}>
              <Icone nom="menu" />
              <span>{tr('Plus')}</span>
            </button>
          )}
        </div>
        <div className="menu-pied">
          <button className="carte-utilisateur" onClick={() => s.ouvrir('compte')}>
            <Avatar nom={s.utilisateur.nom} gerant={s.estGerant()} />
            <span className="infos">
              <b className="bloc-texte tronque">{s.utilisateur.nom}</b>
              <span className="tres-petit tronque bloc-texte" style={{ opacity: 0.65 }}>{s.d.commerce.nom}</span>
            </span>
          </button>
        </div>
      </nav>
      <main className="principal">
        <Ecran />
      </main>
      {/* Bulle de discussion : pas sur l'écran de vente ni les tables (boutons de validation en bas), ni sur Aide (messagerie déjà affichée) */}
      {!ECRANS_SANS_BULLE.includes(s.ecran) && (
        <BulleChat position="app" nonLus={s.messagesNonLus} messagerie={estServeur(s.d) ? <Messagerie /> : null} />
      )}
      <Feuilles />
    </div>
  );
}

// Onglet "Imprimante" du vendeur
function EcranImprimante() {
  const d = useKaislo((s) => s.d);
  return (
    <>
      <EnTete surTitre={d.commerce.nom} titre={tr('Imprimante')} />
      <div className="contenu" style={{ maxWidth: 760 }}>
        <BlocImprimante />
      </div>
    </>
  );
}
