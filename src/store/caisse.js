// ------------------------------------------------------------
// CAISSE : panier, validation de la vente, remise, vente à crédit,
// commandes par table (restaurant), envoi en cuisine, annulation.
// ------------------------------------------------------------
import { stockDe } from '@/lib/donnees/stock.js';
import { creerLignePoids } from '@/lib/donnees/poids.js';
import { erreurSerie, nettoyerSerie } from '@/lib/donnees/series.js';
import { creerLigne, cleLigne, sousTotal, montantRemise, separerLignes } from '@/lib/donnees/vente.js';
import { produitPourMode, aPrixGros } from '@/lib/donnees/gros.js';
import { soldeClient } from '@/lib/donnees/credit.js';
import { CREDIT } from '@/lib/donnees/modeles.js';
import { arrondir, genId } from '@/lib/utils/format.js';
import { estServeur } from '@/lib/donnees/synchro.js';
import { appelApi } from '@/lib/api.js';
import { posteDuTicket } from '@/lib/donnees/postes.js';
import { creerRetour } from '@/lib/donnees/retours.js';
import { commandesARepertorier, venteDepuisCommande } from '@/lib/donnees/vente-en-ligne.js';
import { tr } from '@/lib/i18n';

// Billets de l'écran Cuisine pour des lignes envoyées : un billet par destination (cuisine, bar) d'après la catégorie de chaque article.
// Un seul billet (cuisine) si aucune catégorie n'a de destination « bar ».
function billetsDeLignes(d, lignes, base) {
  const destination = (l) => {
    const produit = d.produits.find((p) => p.id === l.produitId);
    return d.categories.find((c) => c.id === produit?.categorieId)?.destination === 'bar' ? 'bar' : 'cuisine';
  };
  const groupes = new Map();
  for (const l of lignes) {
    const dest = destination(l);
    if (!groupes.has(dest)) groupes.set(dest, []);
    groupes.get(dest).push({ quantite: l.quantite, nom: l.nom, details: l.details || [] });
  }
  return [...groupes].map(([dest, lg]) => ({ ...base, id: groupes.size > 1 ? base.id + '-' + dest : base.id, destination: dest, statut: 'attente', lignes: lg }));
}

export const trancheCaisse = (set, get) => ({
  panier: [], // lignes en cours
  remise: null, // { type: 'pourcent' | 'montant', valeur }
  commandeActive: null, // id de la commande (table) en cours de modification
  derniereVente: null,
  refPaiement: '', // virement : nom du client ou référence du virement (facultatif)
  modeGros: false, // « Détail » ou « Gros » : le prix affiché et vendu est celui du mode (voir lib/donnees/gros.js)
  // choix en cours dans le panier (gardés quand on passe d'une fenêtre à l'autre)
  paiementChoisi: null,
  montantRecu: null,
  clientCredit: null,
  // commande d'un client qui n'est pas sur place (reçu envoyé par WhatsApp)
  aDistance: false,
  telephoneDistance: '',
  nomDistance: '', // nom du client à distance : facultatif
  ongletVentes: null, // onglet à ouvrir dans l'écran Ventes (« depenses » depuis l'accueil) ; null = Tickets
  resteTable: null, // addition séparée : { commandeId, lignes } = ce qui reste sur la table pendant qu'on encaisse une partie
  commandeEnLigne: null, // commande de la boutique en ligne qu'on est en train d'encaisser : { id, numero } (gardée sur la vente)

  // --- Panier ---
  // plus.demi : un demi-carton (mode gros seulement, article qui a un prix de demi-carton)
  ajouterAuPanier(produit, choix, quantite, plus = {}) {
    const { d } = get();
    const cat = d.categories.find((c) => c.id === produit.categorieId);
    const vendu = produitPourMode(produit, get().modeGros, !!plus.demi); // au carton en mode gros (si l'article a un prix de gros)
    const ligne = creerLigne(vendu, choix, quantite, d.commerce.devise, cat?.nom);
    if (produit.recette?.length) {
      // Plat avec recette : ses ingrédients sont retirés du stock à la vente ; le coût de revient vient du prix d'achat des ingrédients
      ligne.recette = produit.recette.map((r) => ({ produitId: r.produitId, quantite: r.quantite }));
      const couts = produit.recette.map((r) => Number(d.produits.find((p) => p.id === r.produitId)?.prixAchat) * Number(r.quantite));
      if (couts.every((c) => c > 0)) ligne.coutUnitaire = couts.reduce((x, c) => x + c, 0);
    }
    const panier = [...get().panier];
    // Même article avec les mêmes options, pas encore envoyé en cuisine : on additionne
    const i = panier.findIndex((l) => !l.envoyee && cleLigne(l) === cleLigne(ligne));
    if (i >= 0) {
      const q = panier[i].quantite + quantite;
      panier[i] = { ...panier[i], quantite: q, total: arrondir(panier[i].prixUnitaire * q, d.commerce.devise) };
    } else {
      panier.push(ligne);
    }
    set({ panier });
    const contenance = vendu._gros?.contenance || 1;
    if (produit.suiviStock && stockDe(produit) <= 0) {
      get().message(tr('Stock de « {0} » à zéro : pensez à le mettre à jour', [produit.nom]), 'erreur');
    } else if (produit.suiviStock && contenance > 1 && panier[i >= 0 ? i : panier.length - 1].quantite * contenance > stockDe(produit)) {
      get().message(tr('Stock de « {0} » : {1} seulement', [produit.nom, stockDe(produit)]), 'erreur');
    }
    // Prix de gros : nombre de cartons conseillé (avertissement, jamais un blocage)
    const l = panier[i >= 0 ? i : panier.length - 1];
    if (vendu._gros && l.quantite === 1 && l.quantite < vendu._gros.minimum) {
      get().message(tr('Prix de gros à partir de {0} {1}', [vendu._gros.minimum, vendu._gros.unite]), 'erreur');
    }
    if (typeof navigator !== 'undefined') navigator.vibrate?.(15);
  },

  // Article vendu au poids : la quantité pesée donne une ligne dont le prix est « prix × poids » (voir lib/donnees/poids.js)
  ajouterAuPoids(produit, poids) {
    const q = Number(poids);
    if (!(q > 0)) return tr('Indiquez le poids');
    const { d } = get();
    const cat = d.categories.find((x) => x.id === produit.categorieId);
    const ligne = creerLignePoids(produit, q, d.commerce.devise, cat?.nom);
    const panier = [...get().panier];
    const i = panier.findIndex((l) => !l.envoyee && cleLigne(l) === cleLigne(ligne));
    if (i >= 0) panier[i] = { ...panier[i], quantite: panier[i].quantite + 1, total: arrondir(panier[i].prixUnitaire * (panier[i].quantite + 1), d.commerce.devise) };
    else panier.push(ligne);
    set({ panier });
    if (produit.suiviStock && stockDe(produit) < q) get().message(tr('Stock de « {0} » : {1} seulement', [produit.nom, stockDe(produit)]), 'erreur');
    if (typeof navigator !== 'undefined') navigator.vibrate?.(15);
    return null;
  },

  // Appareil avec numéro de série / IMEI : une ligne par appareil, le numéro est écrit sur le ticket (voir lib/donnees/series.js)
  ajouterAvecSerie(produit, serie) {
    const { d } = get();
    const n = nettoyerSerie(serie);
    const err = erreurSerie(n, d.ventes, produit.id);
    if (err) { const m = err.match(/^(.*) \(ticket n° (\d+)\)$/); return m ? tr(m[1]) + ' (' + tr('ticket n° {0}', [m[2]]) + ')' : tr(err); }
    if (get().panier.some((l) => (l.series || []).includes(n))) return tr('Ce numéro est déjà dans le panier');
    const cat = d.categories.find((x) => x.id === produit.categorieId);
    const ligne = creerLigne(produit, {}, 1, d.commerce.devise, cat?.nom);
    ligne.series = [n];
    ligne.details = [...ligne.details, (/^\d{15}$/.test(n) ? 'IMEI ' : tr('N° de série') + ' ') + n];
    set({ panier: [...get().panier, ligne] });
    if (produit.suiviStock && stockDe(produit) <= 0) get().message(tr('Stock de « {0} » à zéro : pensez à le mettre à jour', [produit.nom]), 'erreur');
    if (typeof navigator !== 'undefined') navigator.vibrate?.(15);
    return null;
  },

  changerQuantite(index, delta) {
    if (delta > 0 && get().panier[index]?.series?.length) return get().message(tr('Un numéro de série par appareil : ajoutez l’appareil suivant depuis la liste des articles'), 'erreur');
    const dev = get().devise();
    const panier = get().panier
      .map((l, i) => (i === index ? { ...l, quantite: l.quantite + delta, total: arrondir(l.prixUnitaire * (l.quantite + delta), dev) } : l))
      .filter((l) => l.quantite > 0);
    set({ panier });
  },

  // Passe de « Détail » à « Gros » (ou l'inverse) : les articles du panier qui ont un prix de gros sont refaits au nouveau prix.
  // Les quantités repartent à 1 (un carton n'est pas 24 pièces) : le message invite à les vérifier.
  choisirModeGros(gros) {
    if (get().modeGros === gros) return;
    const { d } = get();
    let change = false;
    const panier = get().panier.map((l) => {
      const p = d.produits.find((x) => x.id === l.produitId);
      if (!p || l.envoyee || !aPrixGros(p)) return l;
      change = true;
      const cat = d.categories.find((c) => c.id === p.categorieId);
      return creerLigne(produitPourMode(p, gros), {}, 1, d.commerce.devise, cat?.nom);
    });
    set({ modeGros: gros, panier });
    if (change) get().message(gros ? tr('Prix de gros appliqués : vérifiez les quantités (au carton)') : tr('Prix de détail appliqués : vérifiez les quantités (à la pièce)'), 'erreur');
  },

  viderPanier() {
    set({ resteTable: null, refPaiement: '', modeGros: false, panier: [], remise: null, commandeActive: null, paiementChoisi: null, montantRecu: null, clientCredit: null, aDistance: false, telephoneDistance: '', nomDistance: '', commandeEnLigne: null });
  },

  definirRemise(remise) {
    set({ remise });
  },

  // Totaux du panier
  totaux() {
    const { panier, remise } = get();
    const dev = get().devise();
    const st = sousTotal(panier, dev);
    const r = montantRemise(remise, st, dev);
    return { sousTotal: st, remise: r, total: arrondir(st - r, dev), nbArticles: panier.reduce((s, l) => s + l.quantite, 0) };
  },

  /**
   * Enregistre la vente.
   * paiement : 'Espèces' | 'Carte' | … | 'Crédit'
   * recu : montant donné par le client (espèces), client : pour le crédit
   */
  validerVente({ paiement, recu = 0, client = null }) {
    const { panier, remise, utilisateur, commandeActive } = get();
    if (!panier.length) return null;
    // On n'encaisse que si la caisse du jour est ouverte
    if (!get().caisseOuverte()) {
      get().message(tr('Ouvrez d’abord la journée'), 'erreur');
      get().ouvrir('ouverture');
      return null;
    }
    if (paiement === CREDIT && !client) {
      get().message(tr('Choisissez le client pour une vente à crédit'), 'erreur');
      return null;
    }
    const t = get().totaux();
    if (paiement === 'Espèces' && recu > 0 && recu < t.total) {
      get().message(tr('Le montant reçu est inférieur au total'), 'erreur');
      return null;
    }
    const d0 = get().d;
    const commande = commandeActive ? d0.commandes.find((c) => c.id === commandeActive) : null;
    const reste = commande && get().resteTable?.commandeId === commande.id ? get().resteTable.lignes : null;
    const vente = {
      id: genId('v'),
      numero: d0.prochainNumero,
      date: new Date().toISOString(),
      vendeurId: utilisateur.id,
      vendeurNom: utilisateur.nom,
      // Poste dont l'imprimante sort le ticket, et appareil qui a fait la vente
      posteId: posteDuTicket(d0, utilisateur, get().prefs.posteAppareil) || undefined,
      appareil: get().prefs.appareilId,
      paiement,
      recu: paiement === 'Espèces' && recu > 0 ? recu : 0,
      ...(paiement === 'Virement' && get().refPaiement.trim() ? { refPaiement: get().refPaiement.trim().slice(0, 60) } : {}),
      clientId: client?.id || null,
      clientNom: client?.nom || (get().aDistance && get().nomDistance.trim().slice(0, 60)) || null, // client à crédit, sinon le nom saisi pour un client à distance (facultatif)
      table: commande?.table || null,
      // Client à distance : on garde son numéro pour lui envoyer le reçu par WhatsApp
      aDistance: get().aDistance || undefined,
      ...(get().commandeEnLigne ? { commandeEnLigne: get().commandeEnLigne } : {}), // lien vente ↔ commande en ligne (modifier ou annuler l'une sait retrouver l'autre)
      telephoneClient: (get().aDistance && get().telephoneDistance.trim()) || client?.telephone || undefined,
      lignes: panier.map(({ envoyee, ...l }) => l),
      ...(panier.some((l) => l.gros) ? { gros: true } : {}), // vente avec des articles au carton (badge dans l'historique)
      sousTotal: t.sousTotal,
      remise: t.remise,
      remiseInfo: t.remise > 0 ? remise : null,
      total: t.total,
    };
    if (client) vente.soldeClientApres = soldeClient(d0, client.id) + vente.total;

    get().majDonnees((d) => ({
      ventes: [...d.ventes, vente],
      prochainNumero: d.prochainNumero + 1,
      // Le stock baisse tout seul : il se calcule à partir des ventes (voir lib/donnees/stock.js)
      // La table est libérée
      // Addition séparée : la table reste ouverte avec ce qui n'est pas encore payé ; sinon elle est libérée
      commandes: !commande ? d.commandes : reste?.length ? d.commandes.map((c) => (c.id === commande.id ? { ...c, lignes: reste } : c)) : d.commandes.filter((c) => c.id !== commande.id),
    }));
    set({ refPaiement: '', modeGros: false, panier: [], remise: null, commandeActive: null, derniereVente: vente, paiementChoisi: null, montantRecu: null, clientCredit: null, aDistance: false, telephoneDistance: '', nomDistance: '', commandeEnLigne: null });
    get().ouvrir('ticket', { vente, nouvelle: true });
    if (typeof navigator !== 'undefined') navigator.vibrate?.([30, 50, 30]);
    // Impression automatique seulement si une imprimante est connectée ET si l'option est active (facultatif)
    if (get().imprimante.connectee && get().prefs.impressionAuto !== false) get().imprimerVente(vente);
    return vente;
  },

  // Commandes de la boutique en ligne livrées ou retirées : répertoriées comme ventes (tableau de bord, rapports, stock). Renvoie le nombre ajouté.
  enregistrerVentesEnLigne(commandes) {
    const d0 = get().d;
    if (!estServeur(d0) || get().estDemoActuel?.() || !commandesARepertorier(d0, commandes).length) return 0;
    let ajoutees = 0;
    get().majDonnees((d) => {
      let n = d.prochainNumero;
      const ventes = commandesARepertorier(d, commandes).map((c) => venteDepuisCommande(d, c, n++, tr('Boutique en ligne')));
      ajoutees = ventes.length;
      return ventes.length ? { ventes: [...d.ventes, ...ventes], prochainNumero: n } : {};
    });
    return ajoutees;
  },

  // --- Annulation (code PIN du gérant obligatoire) ---
  // Commerce en ligne : le code est vérifié par le serveur (il n'est jamais dans l'appareil d'un vendeur).
  // Sans internet, seul le gérant peut annuler, sur un appareil où il s'est déjà connecté.
  async verifierPinGerant(pin) {
    const { d, prefs } = get();
    if (!estServeur(d)) return d.utilisateurs.find((u) => u.role === 'gerant' && u.actif && u.pin === pin) || null;
    try {
      const rep = await appelApi('POST', '/verifier-gerant', { pin }, get().jetonServeur());
      return rep.gerant;
    } catch (e) {
      if (!e.horsLigne) {
        get().message(e.message, 'erreur');
        return false;
      }
      for (const memo of Object.values(prefs.pinsHors || {})) {
        const g = d.utilisateurs.find((u) => u.id === memo.utilisateurId && u.role === 'gerant' && u.actif);
        if (!g) continue;
        const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(memo.sel + ':' + pin));
        if (Array.from(new Uint8Array(octets), (b) => b.toString(16).padStart(2, '0')).join('') === memo.hash) return g;
      }
      get().message(tr('Pas de connexion internet : le code du gérant ne peut pas être vérifié ici'), 'erreur');
      return false;
    }
  },

  // Annule la commande en ligne côté serveur (le client la voit « annulée » et est prévenu). Sans effet si elle l'est déjà ou hors ligne.
  async annulerCommandeEnLigne(id) {
    try {
      const { appelApi } = await import('@/lib/api');
      await appelApi('POST', '/commandes-en-ligne', { id, statut: 'annulee' }, get().jetonServeur());
    } catch { /* hors ligne ou déjà annulée : la vente reste annulée ici */ }
  },

  // ouvrirTicket : false quand l'annulation fait partie d'un autre geste (commande en ligne annulée ou refaite) ; annulerCommande : false quand la commande suit un autre chemin
  // (commande corrigée puis refaite, ou annulée par l'écran des commandes)
  async annulerVente(vente, pin, motif, { ouvrirTicket = true, annulerCommande = true } = {}) {
    const gerant = await get().verifierPinGerant(pin);
    if (gerant === false) return false; // message déjà affiché
    if (!gerant) {
      get().message(tr('Code PIN du gérant incorrect'), 'erreur');
      return false;
    }
    const annulee = { ...vente, annulee: { date: new Date().toISOString(), par: gerant.nom, motif: motif.trim() } };
    get().majDonnees((d) => ({
      ventes: d.ventes.map((v) => (v.id === vente.id ? annulee : v)),
      // Les articles reviennent dans le stock tout seuls : une vente annulée ne compte plus dans le calcul du stock
    }));
    // Vente d'une commande en ligne (reprise ou encaissée à la caisse) : la commande est annulée aussi, pour que le client le voie
    const idCommande = vente.commandeEnLigne?.id || (String(vente.id).startsWith('vo_') ? String(vente.id).slice(3) : '');
    if (idCommande && annulerCommande) get().annulerCommandeEnLigne?.(idCommande);
    if (ouvrirTicket) get().ouvrir('ticket', { vente: annulee });
    get().message(tr('Vente n° {0} annulée', [vente.numero]));
    return true;
  },

  // --- Retour d'un ou plusieurs articles d'une vente (code PIN du gérant obligatoire ; voir lib/donnees/retours.js) ---
  // Renvoie le retour enregistré, ou false (message déjà affiché)
  async retournerArticles(vente, quantites, { mode, motif, remettreEnStock, pin }) {
    const gerant = await get().verifierPinGerant(pin);
    if (gerant === false) return false;
    if (!gerant) {
      get().message(tr('Code PIN du gérant incorrect'), 'erreur');
      return false;
    }
    const { d, utilisateur, prefs } = get();
    if (!get().caisseOuverte()) {
      get().message(tr('Ouvrez d’abord la journée'), 'erreur');
      return false;
    }
    const r = creerRetour(d, vente, quantites, { mode, motif, remettreEnStock, vendeur: utilisateur, gerantNom: gerant.nom, posteId: posteDuTicket(d, utilisateur, prefs.posteAppareil) || undefined, appareil: prefs.appareilId });
    if (r.erreur) {
      get().message({ rien: tr('Choisissez au moins un article à rendre'), trop: tr('Quantité supérieure à ce qui reste à rendre'), motif: tr('Indiquez le motif du retour'), mode: tr('Le crédit n’est possible que pour une vente notée au nom d’un client'), montant: tr('Montant supérieur à ce qui reste à rendre') }[r.erreur], 'erreur');
      return false;
    }
    get().majDonnees((x) => ({ ventes: [...x.ventes, r.retour] }));
    get().ouvrir('ticket', { vente: r.retour });
    get().message(tr('Retour enregistré : {0} à rendre', [get().prix(-r.retour.total)]));
    return r.retour;
  },

  // --- Tables (restaurant) ---
  commandeDeTable(table) {
    return (get().d.commandes || []).find((c) => c.table === table) || null;
  },

  // Ouvre une table : sa commande en cours, ou une nouvelle
  ouvrirTable(table) {
    const commande = get().commandeDeTable(table);
    if (commande) {
      set({ panier: commande.lignes.map((l) => ({ ...l })), commandeActive: commande.id, remise: null, resteTable: null });
    } else {
      const nouvelle = {
        id: genId('cmd'),
        table,
        ouverteLe: new Date().toISOString(),
        vendeurId: get().utilisateur.id,
        vendeurNom: get().utilisateur.nom,
        lignes: [],
      };
      get().majDonnees((d) => ({ commandes: [...(d.commandes || []), nouvelle] }));
      set({ panier: [], commandeActive: nouvelle.id, remise: null });
    }
    get().allerA('caisse');
  },

  commandeEnCours() {
    const id = get().commandeActive;
    return id ? (get().d.commandes || []).find((c) => c.id === id) || null : null;
  },

  // Enregistre la commande de la table et imprime le ticket cuisine des nouveaux plats
  envoyerEnCuisine() {
    const commande = get().commandeEnCours();
    if (!commande) return;
    const nouvelles = get().panier.filter((l) => !l.envoyee);
    const lignes = get().panier.map((l) => ({ ...l, envoyee: true }));
    // Envoi noté sur la commande : le poste du serveur l'imprime s'il n'est pas sur cet appareil
    const envoi = nouvelles.length ? {
      id: genId('cu'), le: new Date().toISOString(), lignes: nouvelles.map(({ envoyee, ...l }) => l),
      posteId: posteDuTicket(get().d, get().utilisateur, get().prefs.posteAppareil) || undefined, appareil: get().prefs.appareilId,
    } : null;
    // Billet de l'écran Cuisine : un élément à lui, avec le même numéro que l'envoi imprimé (les billets de plus de 24 h disparaissent)
    const billets = envoi ? billetsDeLignes(get().d, envoi.lignes, { id: envoi.id, commandeId: commande.id, table: commande.table, vendeurNom: commande.vendeurNom || '', le: envoi.le, appareil: get().prefs.appareilId }) : [];
    get().majDonnees((d) => ({
      commandes: d.commandes.map((c) => (c.id === commande.id ? { ...c, lignes, ...(envoi ? { envoisCuisine: [...(c.envoisCuisine || []), envoi].slice(-10) } : {}) } : c)),
      ...(billets.length ? { ticketsCuisine: [...(d.ticketsCuisine || []).filter((t) => Date.now() - new Date(t.le) < 86400000), ...billets] } : {}),
    }));
    set({ panier: [], commandeActive: null, remise: null });
    if (nouvelles.length) {
      get().ouvrir('cuisine', { commande, lignes: nouvelles });
      if (get().imprimante.connectee) get().imprimerCuisine(commande, nouvelles);
    } else {
      get().message(tr('{0} enregistrée', [commande.table]));
      get().allerA('tables');
    }
  },

  // Commande de la boutique en ligne acceptée : elle arrive à l'écran Cuisine comme une commande de table (une seule fois par commande)
  billetCommandeEnLigne(commande) {
    const id = 'cl-' + commande.id;
    const d = get().d;
    if ((d.ticketsCuisine || []).some((t) => t.id === id || t.id.startsWith(id + '-'))) return;
    const etiquette = tr('En ligne n° {0}', [commande.numero]) + ' · ' + (commande.mode === 'retrait' ? tr('à emporter') : tr('livraison'));
    const lignes = (commande.lignes || []).map((l) => ({ produitId: l.produitId, quantite: l.quantite, nom: l.nom, details: l.options || [] }));
    const billets = billetsDeLignes(d, lignes, { id, commandeId: commande.id, table: etiquette, vendeurNom: '', le: new Date().toISOString(), appareil: get().prefs.appareilId, enLigne: true });
    if (billets.length) get().majDonnees((x) => ({ ticketsCuisine: [...(x.ticketsCuisine || []).filter((t) => Date.now() - new Date(t.le) < 86400000), ...billets] }));
  },

  // Écran Cuisine : « Prêt » (la cuisine) puis « Servi » (le serveur)
  changerStatutCuisine(id, statut) {
    if (!['attente', 'pret', 'servi'].includes(statut)) return;
    const t = new Date().toISOString();
    get().majDonnees((d) => ({
      ticketsCuisine: (d.ticketsCuisine || []).map((b) => (b.id === id ? { ...b, statut, ...(statut === 'pret' ? { pretLe: t } : {}), ...(statut === 'servi' ? { serviLe: t } : {}) } : b)),
    }));
  },

  // Range le panier sur une table (vente commencée en "direct")
  mettreSurTable(table) {
    const existante = get().commandeDeTable(table);
    const panier = get().panier;
    if (existante) {
      set({ commandeActive: existante.id, panier: [...existante.lignes.map((l) => ({ ...l })), ...panier] });
    } else {
      const nouvelle = {
        id: genId('cmd'),
        table,
        ouverteLe: new Date().toISOString(),
        vendeurId: get().utilisateur.id,
        vendeurNom: get().utilisateur.nom,
        lignes: [],
      };
      get().majDonnees((d) => ({ commandes: [...(d.commandes || []), nouvelle] }));
      set({ commandeActive: nouvelle.id });
    }
    get().envoyerEnCuisine();
  },

  // Addition séparée : on encaisse seulement une partie des articles de la table (selection : { index de ligne: quantité })
  diviserTable(selection) {
    const commande = get().commandeEnCours();
    if (!commande) return;
    const { choisies, reste } = separerLignes(get().panier, selection, get().devise());
    if (!choisies.length) return get().message(tr('Choisissez au moins un article à payer maintenant'), 'erreur');
    set({ panier: choisies, resteTable: { commandeId: commande.id, lignes: reste }, remise: null });
  },

  // Remet sur la table ce qui avait été mis de côté pour un paiement séparé
  annulerDivision() {
    const r = get().resteTable;
    if (!r) return;
    const panier = [...get().panier];
    for (const l of r.lignes) {
      const i = panier.findIndex((x) => cleLigne(x) === cleLigne(l) && !!x.envoyee === !!l.envoyee);
      if (i >= 0) panier[i] = { ...panier[i], quantite: panier[i].quantite + l.quantite, total: arrondir(panier[i].prixUnitaire * (panier[i].quantite + l.quantite), get().devise()) };
      else panier.push(l);
    }
    set({ panier, resteTable: null });
  },

  // Quitte la table sans rien changer
  quitterCommande() {
    const commande = get().commandeEnCours();
    // Une table ouverte puis laissée vide est supprimée
    if (commande && !commande.lignes.length) {
      get().majDonnees((d) => ({ commandes: d.commandes.filter((c) => c.id !== commande.id) }));
    }
    set({ panier: [], commandeActive: null, remise: null, resteTable: null });
  },

  // Libère une table sans terminer la vente (erreur, client parti) : gérant seulement
  libererTable(commandeId) {
    get().majDonnees((d) => ({ commandes: d.commandes.filter((c) => c.id !== commandeId) }));
    if (get().commandeActive === commandeId) set({ panier: [], commandeActive: null });
    get().message(tr('Table libérée'));
  },
});
