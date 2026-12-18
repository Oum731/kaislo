// ------------------------------------------------------------
// SESSION : connexion par NUMÉRO DE TÉLÉPHONE + CODE PIN (ou empreinte / Face ID),
// inscription d'un commerce, droits.
//
// Deux sortes de commerces :
//   - démos (et version de test sans serveur) : tout reste dans l'appareil ;
//   - commerces inscrits en ligne (commerce.serveur) : le serveur vérifie le code PIN
//     et garde les données ; l'appareil en a une copie pour marcher sans internet.
// Le numéro de téléphone identifie la personne et son commerce.
// ------------------------------------------------------------
import { lireOrigine } from '@/lib/origine';
import { DUREE_ESSAI_JOURS } from '@/lib/donnees/abonnement.js';
import { formuleDuType, prixAbonnement, catalogueEnVigueur, REGLES_TARIFS } from '@/lib/donnees/tarifs.js';
import { chargerCommerce, creerCommerce, commerceDepuisServeur, enregistrerCommerce, estDemo, trouverParTelephone, supprimerCommerce } from '@/lib/donnees/stockage.js';
import { typeCommerce, cleTelephone } from '@/lib/donnees/modeles.js';
import { normaliserTelephone } from '@/lib/donnees/telephone.js';
import { etatAbonnement } from '@/lib/donnees/abonnement.js';
import { estServeur, noterTout, tailleFile } from '@/lib/donnees/synchro.js';
import { API_ACTIVE, appelApi, nomAppareil } from '@/lib/api.js';
import { biometrieDisponible, activerBiometrie, connexionBiometrie, nomBiometrie, verifierBiometrieLocale } from '@/lib/biometrie.js';
import { tr } from '@/lib/i18n';
import { erreurMotDePasse } from '@/lib/mot-de-passe.js';
import { choisirPays } from '@/lib/pays-visiteur';
import { memoriserEspace, oublierEspace } from '@/lib/espace';
import { chemin } from '@/config';
import { suivreInscription } from '@/lib/mesure';

// Empreinte du code PIN gardée dans l'appareil : permet de se reconnecter SANS internet
// (seulement sur un appareil où la personne s'est déjà connectée en ligne)
async function empreintePin(sel, pin) {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sel + ':' + pin));
  return Array.from(new Uint8Array(octets), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Personnes qui ont dit « plus tard » à l'empreinte pendant CETTE ouverture de l'application : on le leur redemande à la prochaine
const reporteesCetteFois = new Set();

export const trancheSession = (set, get) => ({
  etapeConnexion: 'accueil', // 'accueil' | 'inscription' | 'connexion' | 'suspendu'
  connexionEnCours: false,
  commercesDemo: [], // démo : commerces ajoutés pour essayer (rien n'est enregistré)
  verrouille: false, // application verrouillée : empreinte / Face ID (ou code PIN) demandés avant de montrer le commerce

  // Au démarrage : rouvre le commerce relié à cet appareil (et la dernière session)
  restaurerSession() {
    const { commerceAppareil, session } = get().prefs;
    if (!commerceAppareil) return;
    const d = chargerCommerce(commerceAppareil);
    if (!d) return get().sauverPrefs({ commerceAppareil: null, session: null });
    set({ d });
    if (estServeur(d)) get().demarrerSynchro();
    if (get().commerceSuspendu()) return set({ etapeConnexion: 'suspendu' });
    const u = session && d.utilisateurs.find((x) => x.id === session.utilisateurId && x.actif);
    if (u) {
      get().ouvrirSession(u);
      // Session rouverte : la première connexion a eu lieu, les suivantes demandent l'empreinte / Face ID
      if (get().aVerrou(u)) set({ verrouille: true });
      else if (estServeur(d)) get().proposerBiometrie(u);
    } else set({ etapeConnexion: 'connexion' });
  },

  // ---------- Verrouillage par empreinte / Face ID ----------

  // Cette personne a-t-elle l'empreinte activée sur cet appareil (vrai commerce seulement) ?
  aVerrou(u = get().utilisateur) {
    const cle = cleTelephone(u?.telephone);
    return !!cle && !!get().prefs.biometrie?.[cle] && !!get().d && !estDemo(get().d.commerce.id);
  },

  verrouiller() {
    if (get().utilisateur && get().aVerrou()) set({ verrouille: true });
  },

  /** Déverrouille avec l'empreinte ou le visage. Renvoie un message d'erreur, ou null. */
  async deverrouillerParBiometrie() {
    const entree = get().prefs.biometrie?.[cleTelephone(get().utilisateur?.telephone)];
    if (!entree) return set({ verrouille: false }), null;
    try {
      await verifierBiometrieLocale(entree.credentialId);
      set({ verrouille: false });
      return null;
    } catch (e) {
      if (e.name === 'NotAllowedError') return tr('Non reconnu. Réessayez ou utilisez votre code PIN.');
      return e.message || tr('Non reconnu. Réessayez ou utilisez votre code PIN.');
    }
  },

  /** Déverrouille avec le code PIN (vérifié dans l'appareil, sans internet). Renvoie un message d'erreur, ou null. */
  async deverrouillerParPin(pin) {
    const u = get().utilisateur;
    const memo = get().prefs.pinsHors?.[cleTelephone(u?.telephone)];
    if (!memo) return tr('Code PIN indisponible sur cet appareil : changez de compte pour vous reconnecter.');
    if ((await empreintePin(memo.sel, pin)) !== memo.hash) return tr('Code PIN incorrect');
    set({ verrouille: false });
    return null;
  },

  // Démos : on relie l'appareil et on affiche l'écran de connexion
  relierAppareil(id) {
    const d = chargerCommerce(id);
    if (!d) return get().message(tr('Ce commerce n’existe pas'), 'erreur');
    get().sauverPrefs({ commerceAppareil: id, session: null });
    set({ d, utilisateur: null, etapeConnexion: get().commerceSuspendu() ? 'suspendu' : 'connexion' });
  },

  /**
   * Connexion avec le numéro de téléphone et le code PIN.
   * Renvoie (promesse) un message d'erreur, ou null si la connexion a réussi.
   */
  async connecterParTelephone(telephone, pin, pays, mode = 'pin') {
    const cle = cleTelephone(telephone);
    if (!cle) return tr('Entrez votre numéro de téléphone');
    // Mot de passe du gérant : 4 caractères au moins ici (un ancien gérant peut encore avoir un PIN) ; le serveur vérifie le reste
    if (mode === 'mdp' ? String(pin).length < 4 : !/^\d{4}$/.test(String(pin))) return mode === 'mdp' ? tr('Entrez votre mot de passe') : tr('Le code PIN contient 4 chiffres');

    // 1. Démos et comptes gardés seulement dans l'appareil
    const trouve = trouverParTelephone(telephone);
    if (trouve && !estServeur(trouve.d)) {
      const u = trouve.utilisateur;
      if (u.pin !== String(pin)) return tr('Numéro, mot de passe ou code PIN incorrect');
      if (!u.actif) return tr('Ce compte est désactivé. Demandez à votre gérant de le réactiver.');
      const d = chargerCommerce(trouve.d.commerce.id);
      set({ d });
      get().sauverPrefs({ commerceAppareil: d.commerce.id });
      if (get().commerceSuspendu()) {
        set({ etapeConnexion: 'suspendu' });
        return null;
      }
      get().ouvrirSession(d.utilisateurs.find((x) => x.id === u.id));
      return null;
    }
    if (!API_ACTIVE) return tr('Aucun compte Kaislo avec ce numéro');
    const numero = normaliserTelephone(telephone, pays);
    if (!numero.ok) return numero.erreur;
    get().sauverPrefs({ paysConnexion: pays });

    // 2. Comptes en ligne : le serveur vérifie le code
    set({ connexionEnCours: true });
    try {
      const rep = await appelApi('POST', '/connexion', { telephone: numero.e164, pays, ...(mode === 'mdp' ? { motDePasse: String(pin) } : { pin: String(pin) }), appareil: nomAppareil() });
      // Un livreur du restaurant passe par la même porte : espace livreur
      if (rep.role === 'livreur') {
        try { localStorage.setItem('kaislo-jeton-livreur', rep.jeton); } catch { /* stockage bloqué */ }
        memoriserEspace('livreur');
        window.location.replace(chemin('/livreur/'));
        return null;
      }
      // Un commercial Kaislo passe par la même porte : le serveur le reconnaît à son mot de passe et on l'envoie dans son espace
      if (rep.role === 'commercial') {
        try { localStorage.setItem('kaislo-jeton-commercial', rep.jeton); } catch { /* stockage bloqué */ }
        memoriserEspace('commercial');
        window.location.replace(chemin('/commercial/'));
        return null;
      }
      // Empreinte du PIN pour les reconnexions sans internet sur cet appareil
      const sel = crypto.getRandomValues(new Uint32Array(2)).join('-');
      const pinsHors = { ...(get().prefs.pinsHors || {}), [cle]: { sel, hash: await empreintePin(sel, pin), utilisateurId: rep.utilisateur.id, commerceId: rep.commerce.id } };
      get().sauverPrefs({ pinsHors });
      await get().ouvrirCompteServeur(rep);
      return null;
    } catch (e) {
      if (!e.horsLigne) return e.message;
      // Pas d'internet : reconnexion possible si cette personne s'est déjà connectée ici
      const memo = get().prefs.pinsHors?.[cle];
      if (!memo || !chargerCommerce(memo.commerceId)) return tr('Pas de connexion internet. La première connexion sur cet appareil demande internet.');
      if ((await empreintePin(memo.sel, pin)) !== memo.hash) return tr('Numéro, mot de passe ou code PIN incorrect');
      return get().ouvrirSessionHorsLigne(memo.commerceId, memo.utilisateurId);
    } finally {
      set({ connexionEnCours: false });
    }
  },

  /**
   * Changer son propre secret depuis son profil : mot de passe (gérant) ou code PIN (vendeur). L'ancien est redemandé.
   * Renvoie (promesse) un message d'erreur, ou null. Les autres appareils de la personne sont déconnectés par le serveur.
   */
  async changerMonSecret(actuel, nouveau, confirmation) {
    const { d, utilisateur } = get();
    const gerant = utilisateur?.role === 'gerant' || estServeur(d); // en ligne, tout le monde a un mot de passe
    if (!actuel) return gerant ? tr('Entrez votre mot de passe actuel') : tr('Entrez votre code PIN actuel');
    const faible = gerant ? erreurMotDePasse(nouveau) : (/^\d{4}$/.test(nouveau) ? null : 'Le code PIN doit contenir 4 chiffres');
    if (faible) return tr(faible);
    if (nouveau !== confirmation) return gerant ? tr('Les deux mots de passe ne sont pas identiques') : tr('Les deux codes PIN ne sont pas identiques');
    if (nouveau === actuel) return gerant ? tr('Le nouveau mot de passe doit être différent de l’ancien') : tr('Le nouveau code PIN doit être différent de l’ancien');
    if (!estServeur(d)) {
      // Compte gardé seulement dans l'appareil (démo ou hors serveur)
      if (get().estDemoActuel()) return tr('Démonstration : le mot de passe ne se change pas ici.');
      if (utilisateur.pin !== actuel) return gerant ? tr('Mot de passe actuel incorrect') : tr('Code PIN actuel incorrect');
      get().majDonnees((x) => ({ utilisateurs: x.utilisateurs.map((u) => (u.id === utilisateur.id ? { ...u, pin: nouveau } : u)) }));
      return null;
    }
    set({ connexionEnCours: true });
    try {
      await appelApi('POST', '/mon-secret', { actuel, nouveau }, get().jetonServeur());
      // Reconnexion sans internet : l'empreinte du nouveau secret remplace l'ancienne sur cet appareil
      const cle = cleTelephone(utilisateur.telephone);
      const sel = crypto.getRandomValues(new Uint32Array(2)).join('-');
      const memo = get().prefs.pinsHors?.[cle];
      if (memo) get().sauverPrefs({ pinsHors: { ...get().prefs.pinsHors, [cle]: { ...memo, sel, hash: await empreintePin(sel, nouveau) } } });
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Pas de connexion internet : le changement demande internet.') : e.message;
    } finally {
      set({ connexionEnCours: false });
    }
  },

  /**
   * Modifier ses propres informations depuis son profil (nom, e-mail facultatif). Renvoie (promesse) un message d'erreur, ou null.
   * En ligne : enregistré sur le serveur ; hors serveur : seulement sur cet appareil ; démonstration : refusé.
   */
  async changerMonProfil(champs) {
    const { d, utilisateur } = get();
    if (!estServeur(d)) {
      if (get().estDemoActuel()) return tr('Démonstration : le profil ne se change pas ici.');
      get().majDonnees((x) => ({ utilisateurs: x.utilisateurs.map((u) => (u.id === utilisateur.id ? { ...u, ...champs } : u)) }));
      set({ utilisateur: { ...utilisateur, ...champs } });
      return null;
    }
    try {
      const r = await appelApi('POST', '/moi/profil', champs, get().jetonServeur());
      const aJour = { ...get().d, utilisateurs: get().d.utilisateurs.map((u) => (u.id === r.utilisateur.id ? { ...u, ...r.utilisateur } : u)) };
      enregistrerCommerce(aJour);
      set({ d: aJour, utilisateur: { ...get().utilisateur, ...r.utilisateur } });
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Pas de connexion internet : le changement demande internet.') : e.message;
    }
  },

  /** Connexion réussie auprès du serveur (code PIN ou empreinte) : ouvre le commerce sur cet appareil. */
  async ouvrirCompteServeur(rep) {
    const nouveau = !chargerCommerce(rep.commerce.id);
    const d = commerceDepuisServeur(rep);
    const jetons = { ...(get().prefs.jetons || {}), [rep.utilisateur.id]: rep.jeton };
    get().sauverPrefs({ commerceAppareil: d.commerce.id, jetons });
    get().memoriserCommerces(rep.utilisateur, rep.commerces);
    const utilisateurs = d.utilisateurs.some((u) => u.id === rep.utilisateur.id) ? d.utilisateurs.map((u) => (u.id === rep.utilisateur.id ? rep.utilisateur : u)) : [...d.utilisateurs, rep.utilisateur];
    const aJour = { ...d, utilisateurs, commerce: { ...d.commerce, abonnement: { ...d.commerce.abonnement, ...rep.commerce.abonnement } } };
    enregistrerCommerce(aJour);
    set({ d: aJour, utilisateur: rep.utilisateur });
    // Nouvel appareil : on récupère les données du commerce avant d'ouvrir la journée
    if (nouveau) await get().synchroniser();
    get().demarrerSynchro();
    if (get().commerceSuspendu()) return set({ etapeConnexion: 'suspendu', utilisateur: null });
    get().ouvrirSession(get().d.utilisateurs.find((u) => u.id === rep.utilisateur.id) || rep.utilisateur);
    get().proposerBiometrie(rep.utilisateur);
  },

  // Sans internet, sur un appareil déjà utilisé : on ouvre la copie locale
  ouvrirSessionHorsLigne(commerceId, utilisateurId) {
    const d = chargerCommerce(commerceId);
    const u = d?.utilisateurs.find((x) => x.id === utilisateurId);
    if (!u) return tr('Compte introuvable sur cet appareil');
    if (!u.actif) return tr('Ce compte est désactivé. Demandez à votre gérant de le réactiver.');
    set({ d });
    get().sauverPrefs({ commerceAppareil: commerceId });
    get().demarrerSynchro();
    get().ouvrirSession(u);
    get().message(tr('Hors ligne : les ventes seront envoyées dès le retour d’internet'));
    return null;
  },

  // ---------- Empreinte / Face ID ----------

  // Après une connexion par code : propose d'activer l'empreinte (une seule fois par appareil)
  async proposerBiometrie(u) {
    const cle = cleTelephone(u.telephone);
    const { biometrie = {} } = get().prefs;
    if (!cle || biometrie[cle] || reporteesCetteFois.has(cle) || estDemo(get().d?.commerce.id)) return;
    if (await biometrieDisponible()) get().ouvrir('biometrie');
  },

  async activerBiometrie() {
    const u = get().utilisateur;
    const cle = cleTelephone(u.telephone);
    try {
      const credentialId = await activerBiometrie(get().jetonServeur());
      const entree = { credentialId, telephone: u.telephone, nom: u.nom, utilisateurId: u.id, commerceId: get().d.commerce.id };
      get().sauverPrefs({ biometrie: { ...(get().prefs.biometrie || {}), [cle]: entree } });
      get().fermer();
      get().message(tr('{0} activé pour vos prochaines connexions', [nomBiometrie()[0].toUpperCase() + nomBiometrie().slice(1)]));
    } catch (e) {
      // « NotAllowedError » : la personne a annulé
      if (e.name !== 'NotAllowedError') get().message(e.message || tr('Activation impossible'), 'erreur');
    }
  },

  refuserBiometrie() {
    const cle = cleTelephone(get().utilisateur?.telephone);
    if (cle) reporteesCetteFois.add(cle); // « plus tard » : redemandé à la prochaine ouverture, jamais définitivement refusé
    get().fermer();
  },

  desactiverBiometrie() {
    const cle = cleTelephone(get().utilisateur?.telephone);
    const biometrie = { ...(get().prefs.biometrie || {}) };
    delete biometrie[cle];
    get().sauverPrefs({ biometrie });
    get().message(tr('Connexion par empreinte désactivée sur cet appareil'));
  },

  // Comptes de cet appareil avec l'empreinte activée (boutons de l'écran de connexion)
  comptesBiometrie() {
    return Object.values(get().prefs.biometrie || {});
  },

  /** Connexion par empreinte. Renvoie un message d'erreur, ou null. */
  async connecterParBiometrie(entree) {
    set({ connexionEnCours: true });
    try {
      const rep = await connexionBiometrie(entree.credentialId);
      if (rep.horsLigne) return get().ouvrirSessionHorsLigne(entree.commerceId, entree.utilisateurId);
      await get().ouvrirCompteServeur(rep);
      return null;
    } catch (e) {
      if (e.name === 'NotAllowedError') return null; // annulé par la personne
      return e.message || tr('Empreinte non reconnue : utilisez votre code PIN');
    } finally {
      set({ connexionEnCours: false });
    }
  },

  // Démos : le visiteur choisit son pays (devise, ville, paiements)
  // manuel : le visiteur l'a choisi lui-même (on ne le change plus ensuite, et le site le retient aussi)
  choisirPaysDemo(pays, manuel = false) {
    get().sauverPrefs(manuel ? { paysDemo: pays, paysDemoManuel: true } : { paysDemo: pays });
    if (manuel) choisirPays(pays);
  },

  // Personnes déjà connectées sur cet appareil (pour remplir le numéro en un clic)
  comptesRecents() {
    const id = get().d?.commerce.id;
    return (get().prefs.recents || []).filter((r) => r.commerceId === id);
  },

  // Détache l'appareil de son commerce (retour à l'accueil)
  delierAppareil() {
    const d = get().d;
    if (estServeur(d)) {
      // Ventes pas encore envoyées : on ne les perd pas
      if (tailleFile(d.commerce.id) > 0) {
        get().message(tr('Des modifications ne sont pas encore envoyées : reconnectez-vous à internet d’abord'), 'erreur');
        get().synchroniser();
        return;
      }
      // Déconnecte chaque compte de cet appareil, efface la copie locale et les accès mémorisés
      const ids = new Set(d.utilisateurs.map((u) => u.id));
      const jetons = { ...(get().prefs.jetons || {}) };
      for (const [id, jeton] of Object.entries(jetons)) {
        if (!ids.has(id)) continue;
        appelApi('POST', '/deconnexion', null, jeton).catch(() => {});
        delete jetons[id];
      }
      const garder = (liste) => Object.fromEntries(Object.entries(liste || {}).filter(([, v]) => v.commerceId !== d.commerce.id));
      get().sauverPrefs({ jetons, pinsHors: garder(get().prefs.pinsHors), biometrie: garder(get().prefs.biometrie) });
      get().arreterSynchro();
      supprimerCommerce(d.commerce.id);
    }
    oublierEspace('app');
    get().sauverPrefs({ commerceAppareil: null, session: null });
    set({ d: null, utilisateur: null, verrouille: false, feuille: null, panier: [], commandeActive: null, etapeConnexion: 'accueil' });
  },

  commerceSuspendu() {
    return etatAbonnement(get().d?.commerce.abonnement).statut === 'suspendu';
  },

  ouvrirSession(u) {
    const id = get().d.commerce.id;
    // Mémorise ce compte comme "récent" sur cet appareil (numéro + nom, jamais le PIN)
    const recents = [{ commerceId: id, telephone: u.telephone || '', nom: u.nom }, ...(get().prefs.recents || []).filter((r) => !(r.commerceId === id && r.telephone === u.telephone))].slice(0, 8);
    get().sauverPrefs({ commerceAppareil: id, session: { commerceId: id, utilisateurId: u.id }, recents });
    if (!estDemo(id)) {
      memoriserEspace('app'); // arrivera directement dans l'application, pas sur la page publique du site
      // Compte ouvert depuis un lien d'inscription (?inscription=1&ref=…) : on retire ces paramètres de l'adresse,
      // pour qu'un rechargement ou un retour en avant ne ramène pas à l'écran d'inscription
      // (idem pour ?demo=… : une démo ouverte avant la connexion ne doit pas rester dans l'adresse d'un vrai commerce)
      if (typeof window !== 'undefined' && /[?&](inscription|ref|demo|pays)=/.test(window.location.search)) {
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
    }
    set({
      verrouille: false,
      utilisateur: u,
      ecran: u.role === 'gerant' ? 'accueil' : 'caisse',
      panier: [],
      commandeActive: null,
      remise: null,
      feuille: null,
    });
  },

  // Change de personne, l'appareil reste relié au commerce
  seDeconnecter() {
    oublierEspace('app');
    get().sauverPrefs({ session: null });
    set({ utilisateur: null, verrouille: false, feuille: null, etapeConnexion: 'connexion', panier: [], commandeActive: null });
  },

  // Fin de session imposée (session expirée, compte désactivé) : retour à l'écran de connexion
  finSession(message) {
    if (!get().utilisateur) return;
    get().seDeconnecter();
    get().message(message, 'erreur');
  },

  // ---------- Plusieurs commerces pour un gérant (un compte, un abonnement par activité) ----------

  // Liste des commerces du gérant connecté (mémorisée dans l'appareil pour pouvoir changer sans internet)
  commercesGerant() {
    const cle = cleTelephone(get().utilisateur?.telephone);
    return (cle && get().prefs.mesCommerces?.[cle]) || [];
  },

  memoriserCommerces(utilisateur, liste) {
    const cle = cleTelephone(utilisateur?.telephone);
    if (!cle || !Array.isArray(liste) || !liste.length) return;
    get().sauverPrefs({ mesCommerces: { ...(get().prefs.mesCommerces || {}), [cle]: liste } });
  },

  /** Rafraîchit la liste, les abonnements et le total (internet nécessaire). */
  async chargerMesCommerces() {
    if (!estServeur(get().d) || !get().estGerant()) return null;
    try {
      const rep = await appelApi('GET', '/mes-commerces', null, get().jetonServeur());
      get().memoriserCommerces(get().utilisateur, rep.commerces);
      return rep;
    } catch {
      return null;
    }
  },

  /** Ouvre un autre commerce du même gérant : ses ventes, son stock et ses comptes sont à part. Renvoie un message d'erreur, ou null. */
  async basculerCommerce(commerceId) {
    if (commerceId === get().d?.commerce.id) return get().fermer(), null;
    const cible = get().commercesGerant().find((c) => c.commerceId === commerceId);
    if (!cible) return tr('Commerce introuvable');
    set({ connexionEnCours: true });
    try {
      // Ce qui attend d'être envoyé part avant de quitter ce commerce
      if (estServeur(get().d)) await get().synchroniser().catch(() => {});
      const rep = await appelApi('POST', '/changer-commerce', { commerceId, appareil: nomAppareil() }, get().jetonServeur());
      get().fermer();
      get().arreterSynchro();
      await get().ouvrirCompteServeur(rep);
      return null;
    } catch (e) {
      // Pas d'internet : on ouvre la copie de ce commerce gardée dans l'appareil, s'il y en a une
      if (e.horsLigne && chargerCommerce(commerceId)) {
        get().fermer();
        get().arreterSynchro();
        return get().ouvrirSessionHorsLigne(commerceId, cible.utilisateurId);
      }
      return e.horsLigne ? tr('Pas de connexion internet : ce commerce n’a pas encore été ouvert sur cet appareil.') : e.message;
    } finally {
      set({ connexionEnCours: false });
    }
  },

  /** Crée un nouveau commerce pour le gérant (même numéro, même code PIN) et l'ouvre. Renvoie un message d'erreur, ou null. */
  async ajouterCommerce({ nom, type, typePrecis = '', ville, quartier = '', pin, avisResto = false }) {
    if (!nom.trim()) return tr('Entrez le nom du commerce');
    if (type === 'autre' && typePrecis.trim().length < 3) return tr('Indiquez votre type de commerce');
    if (!ville.trim()) return tr('Entrez la ville');
    if (!quartier.trim()) return tr('Entrez le quartier');
    if (estDemo(get().d?.commerce.id)) {
      // Démo : on montre le résultat sans rien créer sur le serveur
      const formule = formuleDuType(type);
      const tarif = prixAbonnement({ formule, devise: get().d.commerce.devise, multi: true, mode: catalogueEnVigueur() ? 'catalogue' : 'base' });
      set({ commercesDemo: [...get().commercesDemo, { commerceId: 'demo-' + (get().commercesDemo.length + 1), nom: nom.trim(), type, ville: ville.trim(), quartier: quartier.trim(), tarif: { parMois: tarif.parMois, devise: get().d.commerce.devise, remiseMulti: REGLES_TARIFS.remiseMultiCommerce }, abonnement: { offre: null, statut: 'essai', essaiFin: new Date(Date.now() + DUREE_ESSAI_JOURS * 86400000).toISOString(), periodeFin: null } }] });
      get().fermer();
      get().message(tr('Démo : « {0} » est ajouté pour l’exemple. Avec un vrai compte, il aurait son propre stock et ses propres ventes.', [nom.trim()]));
      return null;
    }
    if (String(pin).length < 4) return tr('Entrez votre mot de passe pour confirmer');
    set({ connexionEnCours: true });
    try {
      const rep = await appelApi('POST', '/ajouter-commerce', {
        commerce: { nom: nom.trim(), type, typePrecis: typePrecis.trim(), ville: ville.trim(), quartier: quartier.trim() }, pin: String(pin), conditionsAcceptees: true, avisRestauration: avisResto === true, appareil: nomAppareil(),
      }, get().jetonServeur());
      if (estServeur(get().d)) await get().synchroniser().catch(() => {});
      get().fermer();
      get().arreterSynchro();
      await get().ouvrirCompteServeur(rep);
      get().message(tr('Commerce « {0} » créé : essai gratuit de 15 jours', [rep.commerce.nom]));
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Pas de connexion internet : la création d’un commerce demande internet.') : e.message;
    } finally {
      set({ connexionEnCours: false });
    }
  },

  // (ancien nom, gardé pour les boutons existants)
  changerDeCommerce() {
    get().delierAppareil();
  },

  retourConnexion() {
    const e = get().etapeConnexion;
    if ((e === 'connexion' || e === 'suspendu') && get().d) {
      // Quitter une démo est libre ; un vrai commerce se détache depuis le compte du gérant
      if (estDemo(get().d.commerce.id)) get().delierAppareil();
      else set({ etapeConnexion: 'accueil', d: null });
    } else set({ etapeConnexion: 'accueil' });
  },

  /**
   * Inscription d'un nouveau commerce.
   * infos = { type, nom, pays, ville, telephone, gerantNom, gerantTelephone, gerantPin, conditionsAccepteesLe }
   * Renvoie (promesse) un message d'erreur, ou null.
   */
  async inscrire(infos) {
    if (!API_ACTIVE) {
      // Version de test sans serveur : commerce gardé dans le navigateur
      const d = creerCommerce(infos);
      set({ d });
      get().ouvrirSession(d.utilisateurs[0]);
      get().message(tr('Bienvenue sur Kaislo ! Essai gratuit de 15 jours activé.'));
      return null;
    }
    set({ connexionEnCours: true });
    try {
      const rep = await appelApi('POST', '/inscription', {
        commerce: { nom: infos.nom, type: infos.type, typePrecis: infos.typePrecis || '', paysPrecis: infos.paysPrecis || '', pays: infos.pays, ville: infos.ville, quartier: infos.quartier, telephone: infos.telephone },
        gerant: { nom: infos.gerantNom, telephone: infos.gerantTelephone, motDePasse: infos.gerantPin },
        conditionsAcceptees: !!infos.conditionsAccepteesLe,
        avisRestauration: infos.avisRestauration === true, // pays aux règles particulières pour les restaurants (voir restauration.js)
        codeParrain: infos.codeParrain || '', // commercial Kaislo qui a présenté l'application
        appareil: nomAppareil(),
        origine: lireOrigine(), // d'où venait le visiteur (publicité, réseau…) : mesure anonyme, voir lib/origine.js
      });
      const d = creerCommerce(infos, rep);
      noterTout(d); // catégories de départ et réglages envoyés au serveur
      const cle = cleTelephone(infos.gerantTelephone);
      const sel = crypto.getRandomValues(new Uint32Array(2)).join('-');
      get().sauverPrefs({
        commerceAppareil: d.commerce.id,
        jetons: { ...(get().prefs.jetons || {}), [rep.utilisateur.id]: rep.jeton },
        pinsHors: { ...(get().prefs.pinsHors || {}), [cle]: { sel, hash: await empreintePin(sel, infos.gerantPin), utilisateurId: rep.utilisateur.id, commerceId: d.commerce.id } },
      });
      if (get().prefs.codeParrain) get().sauverPrefs({ codeParrain: null }); // code utilisé
      set({ d });
      get().ouvrirSession(d.utilisateurs[0]);
      get().demarrerSynchro();
      get().message(tr('Bienvenue sur Kaislo ! Essai gratuit de 15 jours activé.'));
      suivreInscription(); // compte l'inscription dans Google Ads (seulement si le visiteur a accepté la mesure)
      get().proposerBiometrie(d.utilisateurs[0]);
      return null;
    } catch (e) {
      return e.horsLigne ? tr('Pas de connexion internet : l’inscription demande internet.') : e.message;
    } finally {
      set({ connexionEnCours: false });
    }
  },

  // --- Rôles et droits ---
  estGerant() {
    return get().utilisateur?.role === 'gerant';
  },

  // Droits donnés par le gérant à chaque vendeur :
  //   'peutGererProduits' : ajouter / modifier les produits et le stock
  //   'peutFaireRemises'  : accorder des remises
  peut(droit) {
    const u = get().utilisateur;
    return u?.role === 'gerant' || !!u?.[droit];
  },

  // Stock et inventaire : activés par défaut pour épiceries et boutiques,
  // et possibles pour tous (réglage « Gestion du stock et de l'inventaire »)
  gereStock() {
    const c = get().d?.commerce;
    return c?.gestionStock ?? typeCommerce(c?.type).gereStock;
  },

  aTables() {
    return (get().d?.commerce.tables || []).length > 0;
  },

  estDemoActuel() {
    return estDemo(get().d?.commerce.id);
  },
});
