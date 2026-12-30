// ------------------------------------------------------------
// GESTION : produits, catégories, équipe, commerce, tables,
// dépenses, clôtures, clients à crédit, remboursements, stock.
// Chaque action vérifie les données puis appelle majDonnees().
// ------------------------------------------------------------
import { genId, arrondir } from '@/lib/utils/format.js';
import { calculerCloture, caisseOuverte } from '@/lib/donnees/cloture.js';
import { soldeClient } from '@/lib/donnees/credit.js';
import { reinitialiserCommerce, majCompte, supprimerCommerce, telephoneDejaUtilise, enregistrerCommerce } from '@/lib/donnees/stockage.js';
import { estServeur } from '@/lib/donnees/synchro.js';
import { appelApi } from '@/lib/api.js';
import { cleTelephone, COULEURS } from '@/lib/donnees/modeles.js';
import { normaliserTelephone } from '@/lib/donnees/telephone.js';
import { nomPropre, nomPropreSiUniforme, nomAvecLettres } from '@/lib/donnees/saisie.js';
import { messageVillePays } from '@/lib/ville-pays';
import { supprimerImage } from '@/lib/donnees/images.js';
import { postesDe, postePlein, vendeursDuPoste } from '@/lib/donnees/postes.js';
import { VENDEURS_PAR_POSTE } from '@/lib/donnees/tarifs.js';

import { stockDe, departStock, groupeStock } from '@/lib/donnees/stock.js';
import { peutEtreAuPoids } from '@/lib/donnees/poids.js';
import { listeDeSeries } from '@/lib/donnees/series.js';
import { erreurCreneau } from '@/lib/donnees/planning.js';
import { erreurMotDePasse } from '@/lib/mot-de-passe.js';
import { nettoyerGros, grosDisponible } from '@/lib/donnees/gros.js';
import { articlesAPublier } from '@/lib/donnees/boutique.js';
import { ligneJournal, ajouterAuJournal } from '@/lib/donnees/journal.js';
import { verifierSauvegarde, appliquerSauvegarde, garderCopie, commerceVide } from '@/lib/donnees/sauvegarde.js';
import { creerAchat, creerReglement } from '@/lib/donnees/achats.js';
import { abonnementLimite } from '@/lib/donnees/abonnement.js';
import { tr } from '@/lib/i18n';

const nombre = (x) => (x === '' || x === null || x === undefined ? null : Number(x));

export const trancheGestion = (set, get) => ({
  // Note un geste dans le journal d'activité (Réglages → Journal) : à utiliser DANS la recette de majDonnees
  // Exemple : majDonnees((d) => ({ ..., journal: noterJournal(d, 'prix', { produit: 'Riz' }) }))
  noterJournal(d, type, details) {
    return ajouterAuJournal(d.journal, ligneJournal(get().utilisateur?.nom, type, details));
  },

  // ---------- Produits ----------
  // Renvoie un message d'erreur, ou null si tout va bien
  enregistrerProduit(brouillon) {
    const b = JSON.parse(JSON.stringify(brouillon));
    b.nom = b.nom.trim();
    if (!b.nom) return tr('Donnez un nom au produit');
    if (!get().d.categories.some((c) => c.id === b.categorieId)) return tr('Choisissez ou créez une catégorie');
    b.prix = nombre(b.prix);
    if (b.prix === null || b.prix < 0) return tr('Indiquez un prix');
    b.promo = nombre(b.promo);
    if (b.promo !== null && b.promo >= b.prix) return tr('Le prix promo doit être plus petit que le prix normal');
    b.prixAchat = nombre(b.prixAchat);
    // Vente en gros (carton, sac…) : voir lib/donnees/gros.js
    const g = grosDisponible(get().d.commerce) ? nettoyerGros(b.gros, tr) : { gros: null }; // jamais de gros pour la restauration
    if (g.erreur) return g.erreur;
    if (g.gros && (b.groupes || []).length) return tr('La vente en gros n’est pas possible pour un article avec options');
    if (g.gros) b.gros = g.gros; else delete b.gros;
    // Recette : [{ produitId, quantite }] ; un ingrédient est un autre article du commerce, sans recette lui-même
    if (Array.isArray(b.recette)) {
      b.recette = b.recette.map((r) => ({ produitId: r.produitId, quantite: nombre(r.quantite) })).filter((r) => r.produitId);
      for (const r of b.recette) {
        const ing = get().d.produits.find((p) => p.id === r.produitId);
        if (!ing || ing.id === b.id) return tr('Un ingrédient de la recette n’existe plus');
        if (ing.recette?.length) return tr('« {0} » a lui-même une recette : choisissez un ingrédient simple', [ing.nom]);
        if (!(r.quantite > 0)) return tr('Indiquez la quantité de « {0} » dans la recette', [ing.nom]);
      }
      if (!b.recette.length) delete b.recette;
    }
    if (b.suiviSerie && (b.auPoids || (b.groupes || []).length)) delete b.suiviSerie;
    if (!b.suiviSerie) delete b.suiviSerie;
    if (b.tva === null || b.tva === undefined || b.tva === '' || !(Number(b.tva) >= 0 && Number(b.tva) <= 100)) delete b.tva; else b.tva = Number(b.tva);
    // Réapprovisionnement : fournisseur habituel et stock à retrouver
    if (!b.suiviStock || !b.fournisseurId) delete b.fournisseurId;
    b.stockCible = nombre(b.stockCible);
    if (!b.suiviStock || !(b.stockCible > 0)) delete b.stockCible;
    // Vente au poids : seulement pour une unité mesurable, sans options ; code balance unique
    if (b.auPoids && (!peutEtreAuPoids(b) || (b.groupes || []).length)) delete b.auPoids;
    if (b.auPoids) b.enLigne = false; // la boutique en ligne vend à la pièce : pas d'article au poids
    if (!b.auPoids) { delete b.auPoids; delete b.plu; }
    else if (b.plu) {
      b.plu = String(b.plu).replace(/\D/g, '').slice(0, 5);
      if (get().d.produits.some((x) => x.id !== b.id && x.plu && Number(x.plu) === Number(b.plu))) return tr('Ce code balance est déjà utilisé par un autre article');
    } else delete b.plu;
    b.stock = nombre(b.stock) || 0;
    b.seuilAlerte = nombre(b.seuilAlerte) ?? 5;
    for (const g of b.groupes) {
      g.nom = g.nom.trim();
      g.options = g.options.filter((o) => o.nom.trim());
      if (!g.nom) return tr('Chaque groupe d’options doit avoir un nom');
      if (!g.options.length) return tr('Le groupe « {0} » n’a aucune option', [g.nom]);
      for (const o of g.options) o.prix = Number(o.prix) || 0;
      if (g.stockParOption && (g.type !== 'unique' || !g.obligatoire || !b.suiviStock || g !== b.groupes.find((x) => x.stockParOption))) delete g.stockParOption; // un seul groupe (choix unique obligatoire) et seulement si le stock est suivi
    }
    // Variantes : quantité saisie pour chaque option (o.qte, champ de l'éditeur) ; voir lib/donnees/stock.js
    const groupeVar = groupeStock(b);
    const quantitesOptions = {};
    for (const g of b.groupes) for (const o of g.options) { if (g.stockParOption) quantitesOptions[o.id] = Math.max(0, nombre(o.qte) || 0); delete o.qte; if (!g.stockParOption) delete o.stockBase; }
    // Stock : voir lib/donnees/stock.js. La fiche ne garde que la quantité de départ ; une correction faite ici devient un mouvement.
    const quantite = b.stock;
    delete b.stockActuel;
    const ancien = b.id ? get().d.produits.find((p) => p.id === b.id) : null;
    let mouvement = null;
    const mouvementsOptions = [];
    const ancienGroupe = ancien ? groupeStock(ancien) : null;
    if (groupeVar && ancien?.suiviStock && ancienGroupe?.id === groupeVar.id) {
      // Produit déjà suivi par option : départ inchangé ; une quantité modifiée devient une correction ; une option nouvelle démarre à sa quantité
      b.stockBase = ancien.stockBase; b.stockDepuis = ancien.stockDepuis;
      for (const c of ['stockBase', 'stockDepuis']) if (b[c] === undefined) delete b[c];
      delete b.stock;
      for (const o of groupeVar.options) {
        const avant = ancienGroupe.options.find((x) => x.id === o.id);
        if (!avant) { o.stockBase = quantitesOptions[o.id]; continue; }
        o.stockBase = avant.stockBase;
        const ecart = quantitesOptions[o.id] - (ancien.stockOptions?.[o.id] ?? Number(avant.stockBase) ?? 0);
        if (ecart !== 0) mouvementsOptions.push({ id: genId('m'), date: new Date().toISOString(), produitId: ancien.id, optionId: o.id, produitNom: b.nom + ' – ' + o.nom, type: 'ajustement', quantite: ecart, prixAchat: b.prixAchat, fournisseur: '', note: 'Correction à la fiche produit', utilisateurNom: get().utilisateur.nom });
      }
    } else if (groupeVar) {
      // Stock par option pour la première fois : chaque option démarre à sa quantité, on recompte à partir de maintenant
      delete b.stock;
      Object.assign(b, departStock(0));
      for (const o of groupeVar.options) o.stockBase = quantitesOptions[o.id];
    } else if (!b.suiviStock) {
      delete b.stock; delete b.stockBase; delete b.stockDepuis;
    } else if (ancien?.suiviStock) {
      // Produit déjà suivi : départ inchangé ; une quantité modifiée à la main devient une correction d'inventaire
      b.stock = ancien.stock; b.stockBase = ancien.stockBase; b.stockDepuis = ancien.stockDepuis;
      for (const c of ['stock', 'stockBase', 'stockDepuis']) if (b[c] === undefined) delete b[c];
      const ecart = quantite - stockDe(ancien);
      if (ecart !== 0) {
        mouvement = {
          id: genId('m'), date: new Date().toISOString(), produitId: ancien.id, produitNom: b.nom, type: 'ajustement',
          quantite: ecart, prixAchat: b.prixAchat, fournisseur: '', note: 'Correction à la fiche produit', utilisateurNom: get().utilisateur.nom,
        };
      }
    } else {
      // Nouveau produit, ou stock suivi pour la première fois : la quantité saisie est le départ
      delete b.stock;
      Object.assign(b, departStock(quantite));
    }
    const prixChange = ancien && Number(ancien.prix) !== Number(b.prix);
    get().majDonnees((d) => ({
      ...(b.id
        ? { produits: d.produits.map((p) => (p.id === b.id ? b : p)) }
        : { produits: [...d.produits, { ...b, id: genId('p') }] }),
      ...(mouvement || mouvementsOptions.length ? { mouvements: [...(d.mouvements || []), ...(mouvement ? [mouvement] : []), ...mouvementsOptions] } : {}),
      ...(prixChange ? { journal: get().noterJournal(d, 'prix', { produit: b.nom, avant: Number(ancien.prix), apres: Number(b.prix) }) } : {}),
    }));
    get().message(tr('Produit enregistré'));
    return null;
  },

  // Publie d'un geste tous les articles actifs qui ont un nom et un prix (case « Vendre en ligne ») ; renvoie leur nombre
  publierTousArticles() {
    const ids = new Set(articlesAPublier(get().d.produits).map((p) => p.id));
    if (ids.size) get().majDonnees((d) => ({ produits: d.produits.map((p) => (ids.has(p.id) ? { ...p, enLigne: true } : p)) }));
    return ids.size;
  },

  supprimerProduit(id) {
    const produit = get().d.produits.find((p) => p.id === id);
    supprimerImage(produit?.image); // sa photo aussi
    get().majDonnees((d) => ({ produits: d.produits.filter((p) => p.id !== id), ...(produit ? { journal: get().noterJournal(d, 'produit-supprime', { produit: produit.nom }) } : {}) }));
    get().message(tr('Produit supprimé'));
  },

  // Import d'articles depuis un tableur (voir lib/donnees/import-produits.js). Tout est enregistré en une seule fois.
  //   articles : lignes analysées (nouveaux et déjà présents) ; miseAJour : modifier aussi les articles déjà présents
  // Renvoie { crees, misAJour, ignores, categoriesCreees } ou { erreur }
  importerArticles(articles, { miseAJour = false } = {}) {
    if (!articles.length) return { erreur: tr('Aucun article à importer') };
    const d0 = get().d;
    const categories = [...d0.categories];
    const trouverCategorie = (nom) => {
      const cle = nom.trim().toLowerCase();
      if (!cle) return categories[0] || null;
      return categories.find((c) => c.nom.trim().toLowerCase() === cle) || null;
    };
    let categoriesCreees = 0;
    const idCategorie = (nom) => {
      let c = trouverCategorie(nom);
      if (!c) {
        c = { id: genId('c') + categories.length.toString(36), nom: nom.trim() || tr('Divers'), couleur: COULEURS[categories.length % COULEURS.length] };
        categories.push(c);
        categoriesCreees++;
      }
      return c.id;
    };
    const maintenant = new Date().toISOString();
    const nouveaux = [];
    const modifies = new Map();
    const mouvements = [];
    let ignores = 0;
    articles.forEach((a, i) => {
      if (a.etat === 'existant') {
        const ancien = d0.produits.find((p) => p.id === a.ancienId);
        if (!miseAJour || !ancien) { ignores++; return; }
        const p = { ...ancien, prix: a.prix };
        if (a.prixAchat !== null) p.prixAchat = a.prixAchat;
        if (a.promo !== null) p.promo = a.promo;
        if (a.codeBarre) p.codeBarre = a.codeBarre;
        if (a.seuilAlerte !== null) p.seuilAlerte = a.seuilAlerte;
        if (a.categorie) p.categorieId = idCategorie(a.categorie);
        if (a.stock !== null) {
          if (!ancien.suiviStock) { p.suiviStock = true; Object.assign(p, departStock(a.stock, maintenant)); }
          else {
            const ecart = a.stock - stockDe(ancien);
            if (ecart !== 0) {
              mouvements.push({ id: genId('m') + i.toString(36), date: maintenant, produitId: ancien.id, produitNom: ancien.nom, type: 'ajustement', quantite: ecart, prixAchat: p.prixAchat, fournisseur: '', note: 'Import Excel', utilisateurNom: get().utilisateur.nom });
            }
          }
        }
        modifies.set(ancien.id, p);
        return;
      }
      const p = {
        id: genId('p') + i.toString(36), categorieId: idCategorie(a.categorie), nom: a.nom, prix: a.prix, promo: a.promo, prixAchat: a.prixAchat,
        emoji: '', image: null, codeBarre: a.codeBarre || '', unite: a.unite, suiviStock: a.stock !== null, seuilAlerte: a.seuilAlerte ?? 5, actif: true, groupes: [],
      };
      if (a.stock !== null) Object.assign(p, departStock(a.stock, maintenant));
      nouveaux.push(p);
    });
    if (!nouveaux.length && !modifies.size) return { erreur: tr('Aucun article à importer') };
    get().majDonnees((d) => ({
      ...(categoriesCreees ? { categories } : {}),
      produits: [...d.produits.map((p) => modifies.get(p.id) || p), ...nouveaux],
      ...(mouvements.length ? { mouvements: [...(d.mouvements || []), ...mouvements] } : {}),
    }));
    return { crees: nouveaux.length, misAJour: modifies.size, ignores, categoriesCreees };
  },

  // Photo d'un article (mode photos en série) : la référence vient de enregistrerImage ; l'ancienne photo est supprimée
  definirPhotoProduit(id, reference) {
    const produit = get().d.produits.find((p) => p.id === id);
    if (!produit) return;
    if (produit.image && produit.image !== reference) supprimerImage(produit.image);
    get().majDonnees((d) => ({ produits: d.produits.map((p) => (p.id === id ? { ...p, image: reference } : p)) }));
  },

  basculerProduit(id) {
    get().majDonnees((d) => ({ produits: d.produits.map((p) => (p.id === id ? { ...p, actif: !p.actif } : p)) }));
  },

  // ---------- Catégories ----------
  // Gérant, et vendeurs qui ont le droit "produits". Renvoie { erreur } ou { categorie }
  enregistrerCategorie(b) {
    const nom = b.nom.trim();
    if (!nom) return { erreur: tr('Donnez un nom à la catégorie') };
    if (get().d.categories.some((c) => c.nom.toLowerCase() === nom.toLowerCase() && c.id !== b.id)) {
      return { erreur: tr('Cette catégorie existe déjà') };
    }
    const categorie = { ...b, nom, id: b.id || genId('c') };
    get().majDonnees((d) =>
      b.id
        ? { categories: d.categories.map((c) => (c.id === b.id ? categorie : c)) }
        : { categories: [...d.categories, categorie] }
    );
    get().message(tr('Catégorie « {0} » enregistrée', [nom]));
    return { categorie };
  },

  supprimerCategorie(id) {
    if (get().d.produits.some((p) => p.categorieId === id)) {
      return tr('Déplacez ou supprimez d’abord les produits de cette catégorie');
    }
    get().majDonnees((d) => ({ categories: d.categories.filter((c) => c.id !== id) }));
    return null;
  },

  deplacerCategorie(id, sens) {
    const cats = [...get().d.categories];
    const i = cats.findIndex((c) => c.id === id);
    const j = i + sens;
    if (j < 0 || j >= cats.length) return;
    [cats[i], cats[j]] = [cats[j], cats[i]];
    get().majDonnees(() => ({ categories: cats }));
  },

  // ---------- Équipe ----------
  // Commerce en ligne : les vendeurs sont créés par le serveur (qui garde les codes PIN chiffrés).
  // Renvoie (promesse) un message d'erreur, ou null.
  async enregistrerUtilisateur(b) {
    const nom = b.nom.trim();
    const pin = String(b.pin || '').trim();
    const telephone = String(b.telephone || '').trim();
    const { d } = get();
    if (!nom) return tr('Indiquez le nom');
    // Poste du vendeur : 5 vendeurs actifs au maximum par poste (le gérant ne compte pas)
    const posteId = b.role === 'gerant' ? undefined : b.posteId || postesDe(d)[0].id;
    if (posteId && b.actif !== false && postePlein(d, posteId, b.id)) return tr('Ce poste a déjà {0} vendeurs : créez un autre poste (Réglages → Postes) ou choisissez-en un autre', [VENDEURS_PAR_POSTE]);
    if (estServeur(d)) {
      // Numéro au format international du pays du commerce (le serveur vérifie qu'il est unique)
      const numero = normaliserTelephone(telephone, d.commerce.pays);
      if (!numero.ok) return numero.erreur;
      // Modification d'un vendeur : PIN vide = inchangé
      if (!b.id || pin) { const faible = erreurMotDePasse(pin); if (faible) return tr(faible); } // vide = inchangé (modification)
      return get().equipeServeur({ id: b.id || undefined, nom, telephone: numero.affichage, motDePasse: pin || undefined, actif: b.actif !== false, peutGererProduits: !!b.peutGererProduits, peutFaireRemises: !!b.peutFaireRemises, posteId }, tr('Vendeur enregistré'));
    }
    // Le numéro de téléphone sert d'identifiant de connexion : unique dans tout Kaislo
    if (!cleTelephone(telephone)) return tr('Indiquez le numéro de téléphone : il sert à se connecter');
    if (telephoneDejaUtilise(telephone, (b.id || 'nouveau') + '@' + d.commerce.id)) return tr('Ce numéro est déjà utilisé par un autre compte Kaislo');
    if (b.role === 'gerant') { const faible = erreurMotDePasse(pin); if (faible) return tr(faible); } else if (!/^\d{4}$/.test(pin)) return tr('Le code PIN doit contenir 4 chiffres');
    // Un vendeur ne doit pas avoir le PIN du gérant (qui valide les annulations)
    if (b.role !== 'gerant' && d.utilisateurs.some((u) => u.role === 'gerant' && u.pin === pin)) return tr('Choisissez un code PIN différent de celui du gérant');
    const u = { ...b, nom, pin, telephone, ...(posteId ? { posteId } : {}) };
    get().majDonnees((d) =>
      b.id
        ? { utilisateurs: d.utilisateurs.map((x) => (x.id === b.id ? u : x)) }
        : { utilisateurs: [...d.utilisateurs, { ...u, id: genId('u') }] }
    );
    get().message(tr('Vendeur enregistré'));
    return null;
  },

  async basculerUtilisateur(id) {
    if (id === get().utilisateur.id) return get().message(tr('Vous ne pouvez pas désactiver votre propre compte'), 'erreur');
    const u = get().d.utilisateurs.find((x) => x.id === id);
    if (estServeur(get().d)) {
      const erreur = await get().equipeServeur({ id, nom: u.nom, telephone: u.telephone, actif: !u.actif, peutGererProduits: !!u.peutGererProduits, peutFaireRemises: !!u.peutFaireRemises, posteId: u.posteId }, u.actif ? tr('Compte désactivé : ses appareils sont déconnectés') : tr('Compte réactivé'));
      if (erreur) get().message(erreur, 'erreur');
      return;
    }
    if (!u.actif && u.role !== 'gerant' && postePlein(get().d, u.posteId || 'principal', u.id)) return get().message(tr('Son poste a déjà {0} vendeurs : changez-le de poste avant de le réactiver', [VENDEURS_PAR_POSTE]), 'erreur');
    get().majDonnees((d) => ({ utilisateurs: d.utilisateurs.map((x) => (x.id === id ? { ...x, actif: !x.actif } : x)) }));
  },

  // ---------- Abonnement non payé ----------
  // Vrai (avec un message) si le délai pour payer est passé : à appeler avant une action suspendue. La caisse n'est jamais bloquée.
  limiteSiImpaye(action) {
    if (!abonnementLimite(get().d)) return false;
    get().message(tr('Abonnement non payé : payez-le pour {0}.', [action]), 'erreur');
    if (get().estGerant()) get().ouvrir('virement');
    return true;
  },

  // « J'ai payé » touché : l'application l'affiche tout de suite (« paiement en cours de vérification ») ; le serveur le garde jusqu'à l'enregistrement du paiement
  paiementSignale(moyen) {
    const d = get().d;
    if (!d?.commerce) return;
    const nouveau = { ...d, commerce: { ...d.commerce, abonnement: { ...(d.commerce.abonnement || {}), paiementDeclareLe: new Date().toISOString(), paiementDeclareMoyen: moyen } } };
    enregistrerCommerce(nouveau);
    set({ d: nouveau });
  },

  // Le gérant active son abonnement tout de suite ; il a quelques jours pour payer. Renvoie un message d'erreur, ou null
  async activerAbonnement() {
    try {
      const rep = await appelApi('POST', '/abonnement/activer', {}, get().jetonServeur());
      const d = get().d;
      const nouveau = { ...d, commerce: { ...d.commerce, abonnement: { ...(d.commerce.abonnement || {}), ...rep.commerce.abonnement, paiements: d.commerce.abonnement?.paiements || [] } } };
      enregistrerCommerce(nouveau);
      set({ d: nouveau });
      get().message(tr('Abonnement activé : vous avez {0} jours pour payer.', [rep.jours]));
      get().ouvrir('virement');
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Connexion internet nécessaire pour activer l’abonnement') : e.message;
    }
  },

  // ---------- Postes (points d'impression) ----------
  // Renvoie un message d'erreur, ou null
  enregistrerPoste(b) {
    const nom = (b.nom || '').trim();
    if (!nom) return tr('Donnez un nom au poste (ex : Comptoir, Terrasse, Comptoir 2)');
    if (!b.id && get().limiteSiImpaye(tr('ajouter un poste'))) return tr('Abonnement non payé');
    const actuels = postesDe(get().d);
    if (actuels.some((p) => p.id !== b.id && p.nom.toLowerCase() === nom.toLowerCase())) return tr('Un poste porte déjà ce nom');
    get().majDonnees((d) => {
      const liste = d.postes?.length ? d.postes : actuels; // le poste principal devient un vrai poste au premier changement
      return { postes: b.id ? liste.map((p) => (p.id === b.id ? { ...p, nom } : p)) : [...liste, { id: genId('poste'), nom }] };
    });
    get().message(b.id ? tr('Poste renommé') : tr('Poste « {0} » créé', [nom]));
    return null;
  },

  supprimerPoste(id) {
    const { d } = get();
    if (postesDe(d).length <= 1) return tr('Il faut au moins un poste');
    if (vendeursDuPoste(d, id).length) return tr('Des vendeurs sont affectés à ce poste : changez-les de poste d’abord');
    get().majDonnees((x) => ({ postes: postesDe(x).filter((p) => p.id !== id) }));
    if (get().prefs.posteAppareil === id) get().sauverPrefs({ posteAppareil: null });
    get().message(tr('Poste supprimé'));
    return null;
  },

  // Cet appareil (relié à l'imprimante) devient le poste choisi : il imprimera les tickets de ses vendeurs
  definirPosteAppareil(posteId) {
    get().sauverPrefs({ posteAppareil: posteId || null });
    get().message(posteId ? tr('Cet appareil imprime les tickets du poste') : tr('Cet appareil n’est plus un poste d’impression'));
    if (posteId) get().synchroniser?.();
  },

  // Envoie un vendeur au serveur et met à jour l'équipe de l'appareil (pas de file d'attente : internet obligatoire)
  async equipeServeur(vendeur, messageOk) {
    try {
      const rep = await appelApi('POST', '/utilisateurs', vendeur, get().jetonServeur());
      const d = { ...get().d, utilisateurs: rep.utilisateurs };
      enregistrerCommerce(d);
      const moi = rep.utilisateurs.find((x) => x.id === get().utilisateur.id);
      set({ d, utilisateur: moi || get().utilisateur });
      get().message(messageOk);
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Connexion internet nécessaire pour gérer l’équipe') : e.message;
    }
  },

  // ---------- Commerce ----------
  // TVA du commerce : activée ou non, taux par défaut (%), numéro d'identification fiscale (voir lib/donnees/compta.js)
  enregistrerTva({ actif, taux, numero }) {
    const t = Number(taux);
    if (actif && !(t >= 0 && t <= 100)) return tr('Indiquez un taux de TVA entre 0 et 100');
    const d = get().majDonnees((d) => ({ commerce: { ...d.commerce, tva: { actif: !!actif, taux: actif ? t : 0, numero: String(numero || '').trim().slice(0, 40) } } }));
    majCompte(d.commerce);
    return null;
  },

  enregistrerInfosCommerce(b) {
    if (!b.nom.trim()) return tr('Le nom du commerce est obligatoire');
    const incoherence = messageVillePays(b.ville, get().d.commerce.pays);
    if (incoherence) return incoherence;
    const d = get().majDonnees((d) => ({
      commerce: {
        ...d.commerce,
        nom: b.nom.trim(),
        adresse: b.adresse,
        ville: b.ville,
        telephone: b.telephone,
        piedTicket: b.piedTicket,
        fondDeCaisse: Number(b.fondDeCaisse) || 0,
        email: (b.email || '').trim(),
        logo: b.logo || null, // référence de l'image (voir images.js)
        logoSurTicket: b.logoSurTicket === true, // logo sur les reçus : seulement si demandé
        localisation: b.localisation || null, // { lat, lng }
        gestionStock: b.gestionStock, // stock et inventaire (sinon : choix par défaut selon le type de commerce)
        // Moyens de paiement : ceux du pays, avec ou sans « Virement » (réglage du gérant) ; « Espèces » reste toujours
        modesPaiement: Array.isArray(b.modesPaiement) && b.modesPaiement.includes('Espèces') ? b.modesPaiement : d.commerce.modesPaiement,
      },
    }));
    majCompte(d.commerce);
    get().message(tr('Informations enregistrées'));
    return null;
  },

  // Notifications (résumé du soir, commandes) : réglages du commerce, envoyés au serveur par la synchronisation habituelle
  // Articles qui viennent de passer sous leur seuil : message à l'écran (sauf si le gérant a coupé l'alerte) et notification sur ses appareils
  alerterStockBas(articles) {
    const d = get().d;
    if (!d?.commerce || d.commerce.notifications?.stockBas === false) return;
    const texte = (a) => (a.stock <= 0 ? tr('{0} : rupture', [a.nom]) : tr('{0} : {1} restant(s)', [a.nom, String(a.stock).replace('.', ',')]));
    // Un peu après : le message de la vente (« Vente enregistrée ») ne doit pas le recouvrir
    setTimeout(() => get().message(tr('Stock bas — {0}', [articles.slice(0, 3).map(texte).join(' · ')]), 'info'), 1600);
    if (estServeur(d) && !get().estDemoActuel()) {
      appelApi('POST', '/notifications/stock-bas', { articles: articles.slice(0, 5).map((a) => ({ nom: a.nom, stock: a.stock, seuil: a.seuil })) }, get().jetonServeur()).catch(() => {});
    }
  },

  enregistrerNotifications(partiel) {
    get().majDonnees((d) => ({ commerce: { ...d.commerce, notifications: { ...(d.commerce.notifications || {}), ...partiel } } }));
  },

  // E-mail du commerce (reçoit les notifications) : renvoie un message d'erreur, ou null
  enregistrerEmailCommerce(email) {
    const e = String(email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return tr('Adresse e-mail incorrecte');
    majCompte(get().majDonnees((d) => ({ commerce: { ...d.commerce, email: e } })).commerce);
    return null;
  },

  enregistrerTables(tables) {
    const propres = tables.map((t) => t.trim()).filter(Boolean);
    if (new Set(propres).size !== propres.length) return tr('Deux tables ont le même nom');
    get().majDonnees((d) => ({ commerce: { ...d.commerce, tables: propres } }));
    get().message(tr('Tables enregistrées'));
    return null;
  },

  reinitialiserDemo() {
    const d = reinitialiserCommerce(get().d.commerce.id);
    set({ d, utilisateur: d.utilisateurs.find((u) => u.role === 'gerant'), panier: [], commandeActive: null });
    get().message(tr('Démo réinitialisée'));
  },

  supprimerCeCommerce() {
    supprimerCommerce(get().d.commerce.id);
    get().changerDeCommerce();
    get().message(tr('Commerce supprimé'));
  },

  // Suppression du compte (commerce en ligne) : le gérant la demande avec son code PIN ; effacement définitif 30 jours plus tard, annulable
  async demanderSuppressionCompte(pin) {
    try {
      const rep = await appelApi('POST', '/compte/supprimer', { pin }, get().jetonServeur());
      get().majSuppressionCompte(rep.suppressionPrevueLe);
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Connexion internet nécessaire pour supprimer le compte') : e.message;
    }
  },

  async annulerSuppressionCompte() {
    try {
      await appelApi('POST', '/compte/supprimer/annuler', {}, get().jetonServeur());
      get().majSuppressionCompte(null);
      get().message(tr('Suppression annulée : votre compte est conservé'));
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Connexion internet nécessaire') : e.message;
    }
  },

  majSuppressionCompte(date) {
    const d = get().d;
    const nouveau = { ...d, commerce: { ...d.commerce, suppressionPrevueLe: date } };
    enregistrerCommerce(nouveau);
    set({ d: nouveau });
  },

  // ---------- Dépenses ----------
  enregistrerDepense(b) {
    const montant = Number(b.montant);
    if (!(montant > 0)) return tr('Indiquez le montant de la dépense');
    const x = { ...b, montant, note: (b.note || '').trim() };
    get().majDonnees((d) =>
      b.id
        ? { depenses: d.depenses.map((y) => (y.id === b.id ? x : y)) }
        : { depenses: [...d.depenses, { ...x, id: genId('d'), date: new Date().toISOString(), utilisateurNom: get().utilisateur.nom }] }
    );
    get().message(tr('Dépense enregistrée'));
    return null;
  },

  supprimerDepense(id) {
    get().majDonnees((d) => {
      const x = d.depenses.find((y) => y.id === id);
      return { depenses: d.depenses.filter((y) => y.id !== id), ...(x ? { journal: get().noterJournal(d, 'depense-supprimee', { montant: x.montant, note: x.note || '', categorie: x.categorie || '' }) } : {}) };
    });
  },

  // ---------- Journée de vente : ouverture et fermeture ----------
  caisseOuverte() {
    return caisseOuverte(get().d);
  },

  // Ouverture : on compte la monnaie du matin (fond de départ)
  ouvrirCaisse(fondDeCaisse, note = '') {
    if (caisseOuverte(get().d)) return get().message(tr('La journée est déjà ouverte'), 'erreur');
    const session = {
      id: genId('s'),
      ouverteLe: new Date().toISOString(),
      ouvertePar: get().utilisateur.nom,
      fondDeCaisse: Number(fondDeCaisse) || 0,
      noteOuverture: note.trim(),
      fermeLe: null,
      fermePar: null,
      cloture: null,
    };
    get().majDonnees((d) => ({ sessionsCaisse: [...(d.sessionsCaisse || []), session] }));
    get().message(tr('Journée ouverte · fond de départ {0}', [get().prix(session.fondDeCaisse)]));
    return session;
  },

  // Calcul de la fermeture pour la journée en cours (depuis l'ouverture)
  calculClotureEnCours() {
    const d = get().d;
    const session = caisseOuverte(d);
    if (!session) return null;
    return calculerCloture(d, new Date(session.ouverteLe), new Date(), session.fondDeCaisse);
  },

  // Fermeture : on compte les espèces, le résumé est gardé dans l'historique
  fermerCaisse(compte, note = '') {
    const session = caisseOuverte(get().d);
    if (!session) return null;
    const calcul = get().calculClotureEnCours();
    const maintenant = new Date().toISOString();
    const cl = {
      id: genId('z'),
      date: maintenant,
      utilisateurNom: get().utilisateur.nom,
      ouvertePar: session.ouvertePar,
      note: note.trim(),
      ...calcul,
      compte: Number(compte),
      ecart: arrondir(Number(compte) - calcul.attendu, get().devise()),
    };
    get().majDonnees((d) => ({
      sessionsCaisse: d.sessionsCaisse.map((x) => (x.id === session.id ? { ...x, fermeLe: maintenant, fermePar: cl.utilisateurNom, cloture: cl } : x)),
    }));
    get().ouvrir('ticketCloture', { cloture: cl });
    if (get().imprimante.connectee) get().imprimerCloture(cl);
    return cl;
  },

  // ---------- Clients à crédit ----------
  enregistrerClient(b) {
    const nom = nomPropre(b.nom || '');
    if (!nom) return { erreur: tr('Indiquez le nom du client') };
    if (!nomAvecLettres(nom)) return { erreur: tr('Indiquez un nom valide') };
    // Numéro facultatif, mais s'il est donné il doit être vrai : bon pays, bonne longueur, pas de 0000000 ni de 1234567
    const tel = (b.telephone || '').trim();
    const n = tel ? normaliserTelephone(tel, get().d.commerce.pays) : null;
    if (n && !n.ok) return { erreur: n.erreur };
    const client = { ...b, nom, telephone: n ? n.affichage : '', id: b.id || genId('k') };
    get().majDonnees((d) =>
      b.id
        ? { clients: d.clients.map((c) => (c.id === b.id ? client : c)) }
        : { clients: [...(d.clients || []), client] }
    );
    return { client };
  },

  supprimerClient(id) {
    if (soldeClient(get().d, id) > 0) return tr('Ce client doit encore de l’argent');
    get().majDonnees((d) => {
      const c = d.clients.find((x) => x.id === id);
      return { clients: d.clients.filter((x) => x.id !== id), ...(c ? { journal: get().noterJournal(d, 'client-supprime', { client: c.nom }) } : {}) };
    });
    return null;
  },

  // Noter un crédit qui ne vient pas d'une vente (ancien crédit du cahier, argent avancé…) : le solde du client augmente
  noterCredit(client, montant, note) {
    const m = Number(montant);
    if (!(m > 0)) return { erreur: tr('Indiquez le montant que le client doit') };
    if (m > 1e9) return { erreur: tr('Montant trop grand') };
    const u = get().utilisateur;
    const dette = { id: genId('dt'), date: new Date().toISOString(), clientId: client.id, montant: arrondir(m, get().devise()), note: String(note || '').trim().slice(0, 120), utilisateurId: u?.id || null, utilisateurNom: u?.nom || '' };
    get().majDonnees((d) => ({ dettes: [...(d.dettes || []), dette] }));
    return { dette };
  },

  // Le gérant annule un crédit noté par erreur (il reste visible dans l'historique, sans effet sur le solde)
  annulerCredit(id) {
    if (!get().estGerant()) return tr('Seul le gérant peut annuler un crédit noté');
    get().majDonnees((d) => ({ dettes: (d.dettes || []).map((x) => (x.id === id && !x.annulee ? { ...x, annulee: { date: new Date().toISOString(), par: get().utilisateur?.nom || '' } } : x)) }));
    return null;
  },

  // Le client rembourse tout ou partie de son crédit
  enregistrerRemboursement(client, montant, mode) {
    const m = Number(montant);
    const solde = soldeClient(get().d, client.id);
    if (!(m > 0)) return { erreur: tr('Indiquez le montant reçu') };
    if (m > solde + 0.001) return { erreur: tr('Le client ne doit que {0}', [get().prix(solde)]) };
    const r = { id: genId('r'), date: new Date().toISOString(), clientId: client.id, montant: m, mode, utilisateurNom: get().utilisateur.nom };
    get().majDonnees((d) => ({ remboursements: [...(d.remboursements || []), r] }));
    const soldeApres = arrondir(solde - m, get().devise());
    get().ouvrir('recuRemboursement', { remboursement: r, client, soldeApres });
    if (get().imprimante.connectee) get().imprimerRemboursement(r, client, soldeApres);
    return { remboursement: r };
  },

  // ---------- Fournisseurs et achats (voir lib/donnees/achats.js) ----------
  // Renvoie un message d'erreur, ou null ; la fiche créée est donnée à `surCree(fournisseur)`
  // Bon de commande envoyé à un fournisseur : on s'en souvient pour ne pas le redemander (lib/donnees/reappro.js)
  noterCommandeFournisseur({ fournisseurId, fournisseurNom, lignes }) {
    const l = (lignes || []).map((x) => ({ produitId: x.produitId, produitNom: x.produitNom, quantite: Number(x.quantite) })).filter((x) => x.quantite > 0);
    if (!l.length) return tr('Indiquez au moins une quantité');
    get().majDonnees((d) => ({ commandesFournisseurs: [...(d.commandesFournisseurs || []), { id: genId('cf'), date: new Date().toISOString(), fournisseurId, fournisseurNom, lignes: l, statut: 'envoyee' }] }));
    return null;
  },
  annulerCommandeFournisseur(id) {
    get().majDonnees((d) => ({ commandesFournisseurs: (d.commandesFournisseurs || []).map((c) => (c.id === id ? { ...c, statut: 'annulee' } : c)) }));
  },

  // Planning de l'équipe : un créneau par personne et par jour (lib/donnees/planning.js)
  enregistrerCreneau(c) {
    const creneau = { id: c.id || genId('pl'), date: c.date, utilisateurId: c.utilisateurId, debut: c.debut, fin: c.fin, note: String(c.note || '').trim().slice(0, 100) };
    const err = erreurCreneau(creneau, get().d.plannings || []);
    if (err) return tr(err.replace(/ \(.*\)$/, '')) + (err.match(/ \(.*\)$/)?.[0] || '');
    get().majDonnees((d) => ({ plannings: c.id ? (d.plannings || []).map((x) => (x.id === c.id ? creneau : x)) : [...(d.plannings || []), creneau] }));
    return null;
  },
  supprimerCreneau(id) {
    get().majDonnees((d) => ({ plannings: (d.plannings || []).filter((x) => x.id !== id) }));
  },

  enregistrerFournisseur(b, surCree) {
    const nom = nomPropreSiUniforme(b.nom || '');
    if (!nom) return tr('Indiquez le nom du fournisseur');
    const tel = (b.telephone || '').trim();
    const n = tel ? normaliserTelephone(tel, get().d.commerce.pays) : null;
    if (n && !n.ok) return n.erreur;
    const { d } = get();
    if ((d.fournisseurs || []).some((f) => f.id !== b.id && f.nom.toLowerCase() === nom.toLowerCase())) return tr('Ce fournisseur existe déjà');
    const f = { id: b.id || genId('f'), nom: nom.slice(0, 80), telephone: n ? n.affichage : '', note: (b.note || '').trim().slice(0, 200) };
    get().majDonnees((x) => ({ fournisseurs: b.id ? x.fournisseurs.map((y) => (y.id === b.id ? f : y)) : [...(x.fournisseurs || []), f] }));
    surCree?.(f);
    return null;
  },

  supprimerFournisseur(id) {
    const { d } = get();
    if ((d.achats || []).some((a) => a.fournisseurId === id)) return tr('Ce fournisseur a des achats : il reste dans la liste');
    get().majDonnees((x) => ({ fournisseurs: x.fournisseurs.filter((f) => f.id !== id) }));
    return null;
  },

  // Enregistre un achat : l'achat, les entrées de stock et le prix d'achat des articles. Renvoie un message d'erreur, ou null.
  enregistrerAchat(b) {
    const r = creerAchat(get().d, { ...b, utilisateurNom: get().utilisateur.nom });
    if (r.erreur) return { fournisseur: tr('Choisissez le fournisseur'), lignes: tr('Ajoutez au moins un article avec une quantité'), prix: tr('Indiquez le prix d’achat de chaque article'), paye: tr('Le montant payé ne peut pas dépasser le total') }[r.erreur];
    const prix = new Map(r.achat.lignes.map((l) => [l.produitId, l.prixAchat]));
    get().majDonnees((d) => ({
      achats: [...(d.achats || []), r.achat],
      mouvements: [...(d.mouvements || []), ...r.mouvements],
      // Même règle qu'une entrée de marchandise : le prix d'achat suit le dernier achat, le stock devient suivi
      produits: d.produits.map((x) => {
        if (!prix.has(x.id)) return x;
        const p = prix.get(x.id);
        if (x.suiviStock && p === x.prixAchat) return x;
        return { ...x, suiviStock: true, prixAchat: p, ...(x.suiviStock ? {} : departStock(0)) };
      }),
    }));
    get().message(tr('Achat enregistré : {0}', [get().prix(r.achat.total)]));
    return null;
  },

  reglerFournisseur(b) {
    const r = creerReglement(get().d, { ...b, utilisateurNom: get().utilisateur.nom });
    if (r.erreur) return { montant: tr('Indiquez le montant payé'), trop: tr('Le montant dépasse ce qui est dû à ce fournisseur'), fournisseur: tr('Choisissez le fournisseur') }[r.erreur];
    get().majDonnees((d) => ({ reglementsFournisseurs: [...(d.reglementsFournisseurs || []), r.reglement] }));
    get().message(tr('Paiement noté : {0}', [get().prix(r.reglement.montant)]));
    return null;
  },

  // ---------- Restauration ----------
  // Remet les listes du commerce comme dans une sauvegarde (voir lib/donnees/sauvegarde.js). Renvoie un message d'erreur, ou null.
  // L'état actuel est mis de côté avant (copie « avant restauration »).
  restaurerSauvegarde(sauvegarde, { autreCompte = false } = {}) {
    const d = get().d;
    if (autreCompte && !commerceVide(d)) return tr('Ce commerce a déjà des ventes ou des articles : on ne peut importer un ancien compte que dans un compte neuf.');
    const v = verifierSauvegarde(sauvegarde, d, { autreCompte });
    if (!v.ok) {
      if (v.code === 'autre') return tr('Cette sauvegarde est celle d’un autre commerce (« {0} »)', [v.nom]);
      return v.code === 'abimee' ? tr('Cette sauvegarde est abîmée') : tr('Ce fichier n’est pas une sauvegarde Kaislo');
    }
    try { garderCopie(d, 'avant-restauration'); } catch { return tr('Impossible de garder une copie de l’état actuel (mémoire de l’appareil pleine ?). Rien n’a été restauré.'); }
    get().majDonnees((x) => ({
      ...appliquerSauvegarde(x, sauvegarde),
      journal: ajouterAuJournal(sauvegarde.journal, ligneJournal(get().utilisateur?.nom, 'restauration', { le: v.resume.le, ventes: v.resume.ventes })),
    }));
    get().message(tr('Sauvegarde restaurée'));
    return null;
  },

  // ---------- Stock ----------
  // Arrivée de marchandise : le stock augmente, le prix d'achat peut être mis à jour
  entreeStock({ produitId, optionId, quantite, prixAchat, fournisseur, note, series }) {
    const q = Number(quantite);
    if (!(q > 0)) return tr('Indiquez la quantité reçue');
    const p = get().d.produits.find((x) => x.id === produitId);
    if (!p) return tr('Choisissez un produit');
    const pa = nombre(prixAchat);
    const gv = groupeStock(p);
    const option = gv?.options.find((o) => o.id === optionId);
    if (gv && !option) return tr('Choisissez {0}', [gv.nom.toLowerCase()]);
    const numeros = p.suiviSerie ? listeDeSeries(series) : [];
    if (numeros.length && numeros.length !== q) return tr('Vous avez saisi {0} numéro(s) pour une quantité de {1}', [numeros.length, q]);
    const mouvement = {
      id: genId('m'), date: new Date().toISOString(), produitId, ...(option ? { optionId } : {}), ...(numeros.length ? { series: numeros } : {}), produitNom: p.nom + (option ? ' – ' + option.nom : ''), type: 'entree',
      quantite: q, prixAchat: pa ?? p.prixAchat, fournisseur: (fournisseur || '').trim(), note: (note || '').trim(),
      utilisateurNom: get().utilisateur.nom,
    };
    get().majDonnees((d) => ({
      // Le stock augmente tout seul (mouvement) ; la fiche ne change que si le prix d'achat ou le suivi du stock change
      produits: d.produits.map((x) => {
        if (x.id !== produitId) return x;
        const prix = pa ?? x.prixAchat;
        if (x.suiviStock && prix === x.prixAchat) return x;
        return { ...x, suiviStock: true, prixAchat: prix, ...(x.suiviStock ? {} : departStock(0)) };
      }),
      mouvements: [...(d.mouvements || []), mouvement],
    }));
    get().message('+' + q + ' ' + p.nom + (option ? ' – ' + option.nom : ''));
    return null;
  },

  // Inventaire : on compte et on corrige la quantité réelle
  ajusterStock(produitId, quantiteReelle, note, optionId) {
    const q = Number(quantiteReelle);
    if (!(q >= 0)) return tr('Indiquez la quantité comptée');
    const p = get().d.produits.find((x) => x.id === produitId);
    const option = optionId ? groupeStock(p)?.options.find((o) => o.id === optionId) : null;
    const ecart = q - (option ? (p.stockOptions?.[optionId] ?? 0) : stockDe(p));
    const mouvement = {
      id: genId('m'), date: new Date().toISOString(), produitId, ...(option ? { optionId } : {}), produitNom: p.nom + (option ? ' – ' + option.nom : ''), type: 'ajustement',
      quantite: ecart, prixAchat: p.prixAchat, fournisseur: '', note: (note || '').trim() || 'Inventaire',
      utilisateurNom: get().utilisateur.nom,
    };
    get().majDonnees((d) => ({
      produits: d.produits.map((x) => (x.id === produitId && !x.suiviStock ? { ...x, suiviStock: true, ...departStock(0) } : x)),
      mouvements: [...(d.mouvements || []), mouvement],
    }));
    get().message(tr('Stock corrigé : {0} = {1}', [p.nom, q]));
    return null;
  },
});
