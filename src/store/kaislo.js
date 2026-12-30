// ------------------------------------------------------------
// ÉTAT DE L'APPLICATION (bibliothèque "zustand")
//
// Tout ce que l'application sait (commerce ouvert, personne connectée,
// panier…) est rangé ici, avec les actions qui le modifient.
// Les écrans (dossier components/app) lisent cet état avec useKaislo().
//
// Le fichier est découpé en "tranches" pour rester lisible :
//   session.js    : connexion, inscription, droits
//   caisse.js     : panier, ventes, tables, annulation
//   gestion.js    : produits, stock, équipe, dépenses, clôtures, crédit
//   impression.js : imprimante Bluetooth et tickets
//   synchro.js    : envoi / réception des données (commerces inscrits en ligne)
// ------------------------------------------------------------
import { create } from 'zustand';
import { avecStocks } from '@/lib/donnees/stock.js';
import { passagesStockBas } from '@/lib/donnees/stock-bas.js';
import { garderCopie, copieDuJourFaite } from '@/lib/donnees/sauvegarde.js';
import { enregistrerCommerce, chargerPreferences, enregistrerPreferences, estDemo, initialiserStockage, surErreurStockage } from '@/lib/donnees/stockage.js';
import { PAYS, paysDuNavigateur } from '@/lib/donnees/modeles.js';
import { lirePaysChoisi, devinerPays, paysParIp } from '@/lib/pays-visiteur';
import { enModeApplication } from '@/lib/espace';
import { formatPrix, formatNombre } from '@/lib/utils/format.js';
import { trancheSession } from './session.js';
import { trancheCaisse } from './caisse.js';
import { trancheGestion } from './gestion.js';
import { trancheImpression } from './impression.js';
import { trancheSynchro } from './synchro.js';
import { estServeur, noterChangements } from '@/lib/donnees/synchro.js';
import { tr, choisirLangue, chargerLangue, langueAcharger, langueDuNavigateur, langueDuSite, CODES_APP } from '@/lib/i18n';
import { retenirInvitation } from '@/lib/invitation';

// ---------- Bouton « retour » du téléphone ----------
// Chaque écran et chaque fenêtre ajoutent une étape à l'historique du navigateur :
// le bouton retour (Android, geste sur iPhone, touche du navigateur) referme la fenêtre,
// sinon revient à l'écran d'accueil, puis quitte l'application.
let ignorerRetour = false; // retour déclenché par l'application elle-même (fermeture d'une fenêtre)
let ajouterApresRetour = false; // fenêtre ouverte pendant ce retour : son étape sera ajoutée ensuite
const navigateur = () => typeof window !== 'undefined';
// Next.js prend en charge l'historique un instant après le démarrage. Avant cela, une étape ajoutée
// lui serait inconnue et un « retour » rechargerait la page : on attend qu'il soit prêt.
const historiquePret = () => navigateur() && !String(window.history.pushState).includes('[native code]');
export const ajouterEtape = (etape) => { if (historiquePret()) window.history.pushState(etape, ''); };

// Garde-fou : une étape « racine » est posée sous l'écran d'accueil. Un retour depuis l'accueil ne quitte plus l'application :
// il demande d'appuyer une seconde fois dans les 2 secondes (évite de sortir par erreur).
let sortieDemandeeLe = 0;
export function garderRacine() {
  if (!navigateur()) return;
  let essais = 0;
  const poser = () => {
    if (window.history.state?.kaislo) return; // déjà dans l'historique de l'application
    if (historiquePret()) return window.history.pushState({ kaislo: 'racine' }, '');
    if (++essais < 15) setTimeout(poser, 300);
  };
  poser();
}

const trancheCommune = (set, get) => ({
  pret: false, // devient true quand les données du téléphone sont chargées
  d: null, // données du commerce ouvert
  utilisateur: null, // personne connectée
  ecran: 'caisse', // écran affiché
  feuille: null, // fenêtre ouverte : { type: 'ticket', ...infos }
  toast: null,
  prefs: { largeurTicket: 58, accents: true },
  langue: 'fr',

  // Appelé une seule fois au démarrage, dans le navigateur
  async demarrer() {
    if (get().pret || get().demarrage) return;
    set({ demarrage: true });
    // Les données de l'appareil (IndexedDB) sont chargées d'abord ; les anciennes données (localStorage) sont reprises une fois
    surErreurStockage(() => get().message(tr('Mémoire de l’appareil pleine : libérez de la place, vos ventes ne sont plus enregistrées sur cet appareil'), 'erreur'));
    await initialiserStockage();
    // Langue : celle choisie par l'utilisateur, sinon celle du navigateur (le dictionnaire anglais est chargé avant d'afficher quoi que ce soit)
    const prefs = chargerPreferences();
    const choixSite = langueDuSite();
    const langue = (CODES_APP.includes(prefs.langue) ? prefs.langue : null) || (CODES_APP.includes(choixSite) ? choixSite : null) || langueDuNavigateur(CODES_APP);
    if (langueAcharger(langue)) await chargerLangue(langue);
    choisirLangue(langue);
    set({ prefs, langue });
    // Identifiant de cet appareil (sert à savoir quel appareil a fait une vente, pour l'impression au poste)
    if (!get().prefs.appareilId) get().sauverPrefs({ appareilId: 'app' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) });
    get().initImprimante();
    // Liens directs depuis le site :
    //   /app?demo=resto-ivoire&pays=CI   (pays facultatif : devise, ville, paiements)
    //   /app?inscription=1
    const params = new URLSearchParams(window.location.search);
    // Lien d'un commercial Kaislo : /app/?ref=CODE (code repris à l'inscription)
    retenirInvitation();
    if (params.get('ref')) get().sauverPrefs({ codeParrain: params.get('ref').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12) });
    // Pays des démos (devise, ville, paiements) : celui choisi par le visiteur (aussi sur le site), sinon celui de son appareil,
    // puis, dès que l'adresse IP répond, celui de sa connexion (sauf s'il a déjà choisi ou ouvert la démo)
    const choisiSurLeSite = lirePaysChoisi();
    if (choisiSurLeSite && !get().prefs.paysDemoManuel) get().choisirPaysDemo(choisiSurLeSite);
    else if (!get().prefs.paysDemo) get().choisirPaysDemo(devinerPays() || paysDuNavigateur());
    if (params.get('pays') && PAYS.some((p) => p.id === params.get('pays'))) get().choisirPaysDemo(params.get('pays'), true);
    if (!get().prefs.paysDemoManuel && !choisiSurLeSite) {
      paysParIp().then((p) => {
        if (p && p !== get().prefs.paysDemo && !get().utilisateur && !get().prefs.paysDemoManuel) get().choisirPaysDemo(p);
      });
    }
    let demo = params.get('demo');
    // Adresse de démo gardée par un rechargement ou un retour arrière alors qu'un vrai commerce est ouvert : on garde le vrai
    // commerce (un lien de démo cliqué volontairement est une nouvelle navigation, il reste respecté)
    const p0 = get().prefs;
    if (demo && p0.session && p0.commerceAppareil && !estDemo(p0.commerceAppareil)
      && ['reload', 'back_forward'].includes(window.performance?.getEntriesByType?.('navigation')?.[0]?.type)) {
      demo = null;
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
    // Lien de démo rouvert (ou page rechargée) : on garde la session en cours
    if (demo && estDemo(demo) && get().prefs.commerceAppareil === demo) get().restaurerSession();
    else if (demo && estDemo(demo)) get().relierAppareil(demo);
    // Adresse d'inscription rouverte par un retour en arrière alors qu'un compte est déjà ouvert : on garde la session, pas le formulaire
    else if (params.get('inscription') && !get().prefs.session) set({ etapeConnexion: 'inscription' });
    else get().restaurerSession();
    // Application installée sur le téléphone : une personne qui l'ouvre a déjà un compte (ou va le créer depuis l'écran de connexion),
    // elle ne repasse pas par la page de présentation destinée aux visiteurs
    if (!get().d && !get().utilisateur && get().etapeConnexion === 'accueil' && enModeApplication()) set({ etapeConnexion: 'connexion' });
    set({ pret: true });
  },

  /**
   * Modifie les données du commerce et les enregistre.
   * Exemple : majDonnees((d) => ({ ventes: [...d.ventes, vente] }))
   */
  majDonnees(recette) {
    const d = get().d;
    const nouvelles = avecStocks({ ...d, ...recette(d) });
    // Une copie de sauvegarde par jour, prise avant la première modification de la journée (voir lib/donnees/sauvegarde.js)
    try { if (!estDemo(d.commerce.id) && !copieDuJourFaite(d.commerce.id)) garderCopie(d); } catch { /* la vente passe avant la sauvegarde */ }
    enregistrerCommerce(nouvelles);
    // Commerce en ligne : la modification part dans la file d'attente, envoyée au serveur
    if (estServeur(nouvelles)) get().planifierSynchro(noterChangements(d, nouvelles));
    // Garde la personne connectée à jour (droits modifiés par le gérant…)
    const u = get().utilisateur;
    set({ d: nouvelles, utilisateur: u ? nouvelles.utilisateurs.find((x) => x.id === u.id) || u : u });
    // Un article vient de passer sous son seuil : alerte sur cet appareil, et sur le téléphone du gérant (voir alerterStockBas)
    try { const bas = passagesStockBas(d, nouvelles); if (bas.length) get().alerterStockBas(bas); } catch { /* une alerte ratée ne gêne jamais la vente */ }
    return nouvelles;
  },

  // Change la langue de l'application (l'écran se redessine entièrement)
  async changerLangue(l) {
    if (langueAcharger(l)) await chargerLangue(l);
    choisirLangue(l);
    get().sauverPrefs({ langue: l });
    set({ langue: l });
  },

  sauverPrefs(partiel) {
    const prefs = { ...get().prefs, ...partiel };
    enregistrerPreferences(prefs);
    set({ prefs });
  },

  // Clic sur le logo : l'accueil de la personne connectée (le gérant arrive sur le tableau de bord, un vendeur sur la caisse)
  allerAccueil() {
    get().fermer?.();
    get().allerA(get().estGerant() ? 'accueil' : 'caisse');
  },

  allerA(ecran) {
    const avant = get().ecran;
    set({ ecran, feuille: null });
    if (!navigateur()) return;
    window.scrollTo(0, 0);
    const etape = { kaislo: 'ecran', ecran };
    // Une fenêtre était ouverte : son étape devient celle du nouvel écran
    if (window.history.state?.kaislo === 'feuille') window.history.replaceState(etape, '');
    else if (ecran !== avant) ajouterEtape(etape);
  },

  ouvrir(type, infos = {}) {
    // Abonnement non payé : rapports, import et nouveaux articles / vendeurs sont suspendus jusqu'au paiement
    if (type === 'rapport' && get().limiteSiImpaye(tr('les rapports et exports'))) return;
    if (type === 'importProduits' && get().limiteSiImpaye(tr('importer des articles'))) return;
    if (type === 'produit' && !infos.produit && get().limiteSiImpaye(tr('ajouter des articles'))) return;
    if (type === 'utilisateur' && !infos.utilisateur && get().limiteSiImpaye(tr('ajouter des vendeurs'))) return;
    const dejaOuverte = !!get().feuille;
    // _id : chaque ouverture repart d'un formulaire neuf
    set({ feuille: { type, ...infos, _id: Date.now() } });
    if (!navigateur() || dejaOuverte) return; // une fenêtre en remplace une autre : même étape
    if (ignorerRetour) ajouterApresRetour = true;
    else ajouterEtape({ kaislo: 'feuille' });
  },

  fermer() {
    if (!get().feuille) return;
    set({ feuille: null });
    // Retire l'étape de la fenêtre, comme si on avait appuyé sur « retour »
    if (navigateur() && window.history.state?.kaislo === 'feuille') {
      ignorerRetour = true;
      window.history.back();
    }
  },

  // Appelé quand on appuie sur le bouton « retour » du téléphone (événement popstate)
  retourTelephone(etat) {
    if (ignorerRetour) {
      ignorerRetour = false;
      if (ajouterApresRetour) {
        ajouterApresRetour = false;
        ajouterEtape({ kaislo: 'feuille' });
      }
      return;
    }
    const s = get();
    if (s.feuille) return set({ feuille: null }); // 1. ferme la fenêtre ouverte
    if (s.utilisateur) {
      // Retour jusqu'à l'entrée d'origine (sous l'accueil) : on ne quitte qu'au deuxième appui rapproché
      if (!etat?.kaislo) {
        if (Date.now() - sortieDemandeeLe < 2000) { sortieDemandeeLe = 0; window.history.back(); return; }
        sortieDemandeeLe = Date.now();
        window.history.pushState({ kaislo: 'racine' }, '');
        const accueil0 = s.utilisateur.role === 'gerant' ? 'accueil' : 'caisse';
        set({ ecran: accueil0 });
        get().message(tr('Appuyez encore une fois sur retour pour quitter'));
        return;
      }
      // 2. revient à l'écran précédent (ou à l'accueil)
      const accueil = s.utilisateur.role === 'gerant' ? 'accueil' : 'caisse';
      set({ ecran: etat?.kaislo === 'ecran' ? etat.ecran : accueil });
      window.scrollTo(0, 0);
      return;
    }
    if (s.etapeConnexion === 'inscription' || s.etapeConnexion === 'connexion') s.retourConnexion(); // 3. écrans de connexion
  },

  // Petit message temporaire en haut de l'écran
  message(texte, type = 'ok') {
    set({ toast: { texte, type, id: Date.now() } });
    clearTimeout(get()._toastTimer);
    set({ _toastTimer: setTimeout(() => set({ toast: null }), 2800) });
  },

  // Mise en forme des montants dans la devise du commerce
  devise() {
    return get().d?.commerce.devise || 'MAD';
  },
  prix(m) {
    return formatPrix(m, get().devise());
  },
  nombre(m) {
    return formatNombre(m, get().devise());
  },
});

export const useKaislo = create((set, get) => ({
  ...trancheCommune(set, get),
  ...trancheSession(set, get),
  ...trancheCaisse(set, get),
  ...trancheGestion(set, get),
  ...trancheImpression(set, get),
  ...trancheSynchro(set, get),
}));
