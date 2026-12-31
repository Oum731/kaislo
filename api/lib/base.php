<?php
// ------------------------------------------------------------
// BASE DE DONNÉES : connexion (MySQL sur Hostinger, SQLite pour les tests)
// et création automatique des tables à la première utilisation.
//
// Pour ajouter une table : l'ajouter dans STRUCTURE et augmenter VERSION_BASE.
// Pour ajouter une colonne à une table existante : l'ajouter dans STRUCTURE
// ET écrire l'ALTER TABLE correspondant dans migrer() (bases déjà installées).
// ------------------------------------------------------------

const VERSION_BASE = 72;

// Types « neutres », traduits pour MySQL ou SQLite
//   ID : identifiant texte · TEXTE : texte court · LONG : texte long (JSON) · ENTIER · MONTANT · DATE (texte ISO)
const STRUCTURE = [
    // Les commerces inscrits
    'commerces' => [
        'colonnes' => [
            'invite_client_id' => 'ID', // client qui a invité ce commerce (points, lib/points.php)
            'id' => 'ID', 'code' => 'VARCHAR(10)', 'nom' => 'TEXTE', 'type' => 'VARCHAR(20)',
            'pays' => 'VARCHAR(4)', 'devise' => 'VARCHAR(6)', 'ville' => 'TEXTE', 'quartier' => 'TEXTE', 'telephone' => 'VARCHAR(40)',
            'offre' => 'VARCHAR(20)', 'statut' => 'VARCHAR(20)', 'essai_fin' => 'DATE', 'periode_fin' => 'DATE',
            'conditions_acceptees_le' => 'DATE', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
            'cle_telephone' => 'VARCHAR(20)', // numéro du commerce (chiffres du format international) : unique
            'notes' => 'LONG', // notes internes de l'équipe Kaislo
            'modele_tarif' => 'VARCHAR(12)', // 'abonnement' (par défaut) ou 'commission' : voir lib/commissions.php
            'type_precis' => 'VARCHAR(80)', // type écrit par le commerçant quand il a choisi « Autre commerce » (voir lib/catalogue.php)
            'pays_precis' => 'VARCHAR(80)', // nom du pays écrit par le commerçant quand il a choisi « Autre pays »
            'commercial_id' => 'ID', // commercial Kaislo qui a apporté le commerce (code parrain)
            'fondateur' => 'ENTIER', // 1 = tarif fondateur (remise à vie, 20 premiers clients)
            'commission_validee_le' => 'DATE', // 6 mois payés et utilisés : commissions du commercial débloquées
            'parrain_commerce_id' => 'ID', // commerce (d'un autre gérant) dont le code de parrainage a été saisi à l'inscription
            'paiement_sous_compte' => 'VARCHAR(60)', // identifiant du sous-compte Flutterwave du commerce (partage du paiement), voir lib/paiement-flutterwave.php
            'credits_une' => 'ENTIER', // journées « à la une » gagnées et pas encore utilisées (voir lib/a-la-une.php)
            'origine_source' => 'VARCHAR(60)', 'origine_campagne' => 'VARCHAR(120)', 'origine_pub' => 'ENTIER', // d'où venait le visiteur à l'inscription (voir lib/visites.php)
            'jours_offerts' => 'ENTIER', // jours offerts (parrainage) comptés dans le 1er mois payé : le client ne paie que les jours restants
            'parrain_recompense_le' => 'DATE', // date où le mois offert au parrain a été accordé (au 1er paiement de ce commerce)
            'avis_restauration_le' => 'DATE', // date où le commerçant a confirmé que Kaislo est un outil de gestion (pays aux règles particulières pour la restauration)
            'paiement_declare_le' => 'DATE', // « J'ai payé » touché par le gérant, pas encore enregistré par l'équipe : voir lib/messages.php
            'paiement_declare_moyen' => 'VARCHAR(40)',
            'suppression_demandee_le' => 'DATE', 'supprime_le' => 'DATE', // suppression du compte : voir lib/suppression.php
            'rappel_abo' => 'VARCHAR(50)', // dernier rappel d'abonnement envoyé (« fin|palier ») : voir lib/rappels.php
            'periode_provisoire' => 'ENTIER', // 1 = la période en cours vient d'une activation provisoire (à payer avant la fin) : voir lib/activation.php
            'activation_provisoire_le' => 'DATE', // dernière activation provisoire (un nouveau droit seulement après un paiement)
            'resume_envoye_le' => 'VARCHAR(10)', // dernier jour (date locale du commerce, AAAA-MM-JJ) où le résumé du soir a été envoyé
        ],
        // Le numéro d'un commerce n'est plus unique : un gérant peut avoir plusieurs commerces avec le même numéro
        // (l'unicité entre personnes différentes est vérifiée dans le code : voir numeroPrisAilleurs et numeroLibrePourGerant)
        'cle' => ['id'], 'uniques' => [['code']], 'index' => [['cle_telephone']],
    ],
    // Gérants et vendeurs : un numéro de téléphone = une personne. Un gérant qui a plusieurs commerces a une ligne par
    // commerce (même numéro, même code PIN) ; un vendeur n'a qu'un seul commerce.
    'utilisateurs' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'nom' => 'TEXTE', 'telephone' => 'VARCHAR(40)',
            'cle_telephone' => 'VARCHAR(20)', 'pin_hash' => 'TEXTE', 'role' => 'VARCHAR(10)', 'actif' => 'ENTIER',
            'peut_gerer_produits' => 'ENTIER', 'peut_faire_remises' => 'ENTIER', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
            'poste_id' => 'VARCHAR(40)', // poste (point d'impression) du vendeur : 5 vendeurs au maximum par poste
            'email' => 'VARCHAR(120)', // e-mail facultatif, modifiable par la personne dans son profil (voir lib/profil.php)
        ],
        'cle' => ['id'], 'uniques' => [['cle_telephone', 'commerce_id']], 'index' => [['commerce_id']],
    ],
    // Jetons de connexion (un par appareil connecté) ; seul leur empreinte est gardée
    'jetons' => [
        'colonnes' => [
            'jeton_hash' => 'VARCHAR(64)', 'utilisateur_id' => 'ID', 'commerce_id' => 'ID', 'appareil' => 'TEXTE',
            'cree_le' => 'DATE', 'vu_le' => 'DATE', 'expire_le' => 'DATE',
        ],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['utilisateur_id']],
    ],
    // Codes faux : blocage temporaire après plusieurs essais (par numéro et par adresse IP)
    'tentatives' => [
        'colonnes' => ['cle' => 'VARCHAR(80)', 'echecs' => 'ENTIER', 'bloque_jusqua' => 'DATE', 'modifie_le' => 'DATE'],
        'cle' => ['cle'], 'uniques' => [], 'index' => [],
    ],
    // Données synchronisées depuis les caisses (articles, ventes, clients…), en JSON
    'elements' => [
        'colonnes' => [
            'commerce_id' => 'ID', 'type' => 'VARCHAR(20)', 'id' => 'VARCHAR(40)', 'contenu' => 'LONG',
            'modifie_le' => 'DATE', 'supprime' => 'ENTIER',
            'recu_le' => 'DATE', // heure d'arrivée sur le serveur : sert à envoyer les nouveautés aux autres appareils
        ],
        'cle' => ['commerce_id', 'type', 'id'], 'uniques' => [], 'index' => [['commerce_id', 'modifie_le'], ['commerce_id', 'recu_le']],
    ],
    // Paiements des abonnements (enregistrés par l'équipe Kaislo ou le prestataire de paiement)
    'paiements' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'date' => 'DATE', 'montant' => 'MONTANT', 'devise' => 'VARCHAR(6)',
            'mois' => 'ENTIER', 'moyen' => 'VARCHAR(30)', 'note' => 'TEXTE', 'cree_par' => 'TEXTE',
            'postes' => 'ENTIER', 'details' => 'LONG', // nombre de postes payés ; formule, remise… (JSON)
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id']],
    ],
    // Factures d'abonnement émises par Amorac (une par paiement, numéro sans trou : FAC-2026-0001)
    'factures' => [
        'colonnes' => [
            'id' => 'ID', 'numero' => 'VARCHAR(20)', 'annee' => 'ENTIER', 'sequence' => 'ENTIER', 'paiement_id' => 'ID', 'commerce_id' => 'ID',
            'date' => 'DATE', 'devise' => 'VARCHAR(6)', 'total_ht' => 'MONTANT', 'tva_taux' => 'MONTANT', 'tva' => 'MONTANT', 'total_ttc' => 'MONTANT', 'contenu' => 'LONG',
        ],
        'cle' => ['id'], 'uniques' => [['numero'], ['paiement_id'], ['annee', 'sequence']], 'index' => [['commerce_id']],
    ],
    // Copies datées des données d'un commerce en ligne (voir lib/sauvegardes.php) : contenu = JSON compressé (gzip) en base64
    'sauvegardes' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'jour' => 'VARCHAR(10)', 'raison' => 'VARCHAR(20)', 'cree_le' => 'DATE', 'cree_par' => 'TEXTE',
            'nb_elements' => 'ENTIER', 'taille' => 'ENTIER', 'details' => 'LONG', 'contenu' => 'LONG',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id', 'cree_le']],
    ],
    // Factures d'avoir émises par Amorac (annulation ou remboursement, total ou partiel, d'une facture : AV-2026-0001)
    'avoirs' => [
        'colonnes' => [
            'id' => 'ID', 'numero' => 'VARCHAR(20)', 'annee' => 'ENTIER', 'sequence' => 'ENTIER', 'facture_id' => 'ID', 'commerce_id' => 'ID',
            'date' => 'DATE', 'devise' => 'VARCHAR(6)', 'total_ht' => 'MONTANT', 'tva_taux' => 'MONTANT', 'tva' => 'MONTANT', 'total_ttc' => 'MONTANT', 'contenu' => 'LONG',
        ],
        'cle' => ['id'], 'uniques' => [['numero'], ['annee', 'sequence']], 'index' => [['facture_id'], ['commerce_id']],
    ],
    // Empreinte / Face ID : clé publique de chaque appareil (la clé secrète ne quitte jamais le téléphone)
    'cles_biometriques' => [
        'colonnes' => [
            'id_hash' => 'VARCHAR(64)', 'credential_id' => 'LONG', 'utilisateur_id' => 'ID', 'commerce_id' => 'ID',
            'cle_publique' => 'LONG', 'algo' => 'ENTIER', 'compteur' => 'ENTIER', 'appareil' => 'TEXTE',
            'cree_le' => 'DATE', 'utilise_le' => 'DATE',
        ],
        'cle' => ['id_hash'], 'uniques' => [], 'index' => [['utilisateur_id']],
    ],
    // Défis à usage unique (5 minutes) pour l'empreinte / Face ID
    'defis' => [
        'colonnes' => ['defi_hash' => 'VARCHAR(64)', 'type' => 'VARCHAR(20)', 'utilisateur_id' => 'ID', 'expire_le' => 'DATE'],
        'cle' => ['defi_hash'], 'uniques' => [], 'index' => [],
    ],
    // Comptes de l'équipe Kaislo (espace /admin)
    'admins' => [
        'colonnes' => [
            'id' => 'ID', 'email' => 'VARCHAR(190)', 'nom' => 'TEXTE', 'mdp_hash' => 'TEXTE', 'cree_le' => 'DATE',
            'role' => 'VARCHAR(20)', 'actif' => 'ENTIER', 'vu_le' => 'DATE', // role : 'admin' (tout) ou 'support' (messages, consultation)
            'totp_secret' => 'VARCHAR(64)', 'totp_actif' => 'ENTIER', 'totp_dernier' => 'ENTIER', 'codes_secours' => 'LONG', // double authentification (lib/admin-2fa.php)
        ],
        'cle' => ['id'], 'uniques' => [['email']], 'index' => [],
    ],
    // Sessions de l'espace Kaislo (8 heures, empreinte du jeton seulement)
    'jetons_admin' => [
        'colonnes' => ['jeton_hash' => 'VARCHAR(64)', 'admin_id' => 'ID', 'cree_le' => 'DATE', 'expire_le' => 'DATE', 'appareil' => 'TEXTE'],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['admin_id']],
    ],
    // Connexion à l'espace Kaislo en cours (mot de passe bon, code de la double authentification attendu) : 5 minutes, 5 essais
    'defis_admin' => [
        'colonnes' => ['jeton_hash' => 'VARCHAR(64)', 'admin_id' => 'ID', 'expire_le' => 'DATE', 'essais' => 'ENTIER'],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['admin_id']],
    ],
    // Messagerie entre chaque commerce et l'équipe Kaislo
    'messages' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'auteur' => 'VARCHAR(10)', // 'commerce' ou 'amorac'
            'auteur_id' => 'ID', 'auteur_nom' => 'TEXTE', 'texte' => 'LONG', 'cree_le' => 'DATE', 'lu_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id', 'cree_le']],
    ],
    // Réglages de l'équipe Kaislo (offres d'abonnement…), en JSON
    'reglages_amorac' => [
        'colonnes' => ['cle' => 'VARCHAR(40)', 'valeur' => 'LONG', 'modifie_le' => 'DATE'],
        'cle' => ['cle'], 'uniques' => [], 'index' => [],
    ],
    // Défis anti-robot déjà utilisés (un défi ne sert qu'une fois) : voir lib/defi.php
    'defis_utilises' => [
        'colonnes' => ['sel' => 'VARCHAR(40)', 'expire' => 'ENTIER'],
        'cle' => ['sel'], 'uniques' => [], 'index' => [],
    ],
    // Notifications envoyées aux commerçants (résumé du soir, nouvelles commandes) : historique et limite des essais
    'notifications' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'type' => 'VARCHAR(12)', 'canal' => 'VARCHAR(10)', 'statut' => 'VARCHAR(10)',
            'detail' => 'LONG', 'cree_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id', 'cree_le']],
    ],
    // Appareils qui reçoivent les notifications push du gérant (l'adresse de l'abonnement est secrète : seule son empreinte sert à la retrouver)
    'abonnements_push' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'utilisateur_id' => 'ID', 'endpoint_hash' => 'VARCHAR(64)', 'endpoint' => 'LONG',
            'appareil' => 'TEXTE', 'cree_le' => 'DATE', 'vu_le' => 'DATE', 'echecs' => 'ENTIER',
            'langue' => 'VARCHAR(4)', // langue du client qui suit une commande (notification dans sa langue) ; vide pour le gérant et l'équipe
        ],
        'cle' => ['id'], 'uniques' => [['endpoint_hash']], 'index' => [['commerce_id']],
    ],
    // Textes des notifications push en attente de lecture par l'appareil (voir lib/push.php)
    'push_messages' => [
        'colonnes' => [
            'id' => 'ID', 'abonnement_id' => 'ID', 'titre' => 'TEXTE', 'texte' => 'LONG', 'url' => 'TEXTE', 'tag' => 'VARCHAR(20)',
            'cree_le' => 'DATE', 'livre_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['abonnement_id', 'livre_le']],
    ],
    // Discussion en direct entre les visiteurs d'une boutique et son commerçant (voir lib/chat.php)
    'chats_clients' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'visiteur_hash' => 'VARCHAR(64)', 'visiteur_nom' => 'TEXTE',
            'bloque' => 'ENTIER', 'cree_le' => 'DATE', 'dernier_le' => 'DATE', 'push_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [['commerce_id', 'visiteur_hash']], 'index' => [['commerce_id', 'dernier_le']],
    ],
    'chats_messages' => [
        'colonnes' => ['id' => 'ID', 'chat_id' => 'ID', 'commerce_id' => 'ID', 'auteur' => 'VARCHAR(10)', 'texte' => 'LONG', 'cree_le' => 'DATE', 'lu_le' => 'DATE'], // auteur : 'client' ou 'commerce'
        'cle' => ['id'], 'uniques' => [], 'index' => [['chat_id', 'cree_le'], ['commerce_id', 'lu_le']],
    ],
    // Messages laissés par les visiteurs du site (bulle « Discuter avec nous »)
    'contacts' => [
        'colonnes' => [
            'id' => 'ID', 'nom' => 'TEXTE', 'contact' => 'TEXTE', 'texte' => 'LONG', 'page' => 'TEXTE',
            'ip_hash' => 'VARCHAR(64)', 'cree_le' => 'DATE', 'traite_le' => 'DATE', 'traite_par' => 'TEXTE',
            'reponse_ia' => 'LONG', 'reponse_ia_le' => 'DATE', // réponse de l'assistant (lib/assistant.php), relue par l'équipe
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['cree_le']],
    ],
    // Avis des gérants sur Kaislo : un seul par commerce, publié sur le site seulement après validation par l'équipe
    'avis' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'utilisateur_id' => 'ID', 'note' => 'ENTIER', 'texte' => 'LONG',
            'nom_affiche' => 'TEXTE', 'activite' => 'VARCHAR(20)', 'ville' => 'TEXTE', 'pays' => 'VARCHAR(4)',
            'statut' => 'VARCHAR(12)', // 'attente', 'publie' ou 'refuse'
            'texte_en' => 'LONG', // traduction anglaise saisie par l'équipe (le site l'affiche en anglais)
            'cree_le' => 'DATE', 'modifie_le' => 'DATE', 'modere_le' => 'DATE', 'modere_par' => 'TEXTE',
        ],
        'cle' => ['id'], 'uniques' => [['commerce_id']], 'index' => [['statut', 'cree_le']],
    ],
    // Carnet des retours utilisateurs de l'équipe Kaislo (ce que disent les commerçants : manque, problème, ce qui plaît) : voir lib/retours.php
    'retours' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'nom_libre' => 'TEXTE', 'contact' => 'VARCHAR(40)',
            'canal' => 'VARCHAR(12)',  // 'whatsapp', 'appel', 'visite' ou 'autre'
            'type' => 'VARCHAR(12)',   // 'manque' (fonction demandée), 'probleme', 'aime' ou 'autre'
            'fonction' => 'TEXTE', 'texte' => 'LONG',
            'statut' => 'VARCHAR(12)', // 'recu', 'prevu', 'fait' ou 'refuse'
            'cree_par' => 'TEXTE', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['statut', 'cree_le'], ['commerce_id']],
    ],
    // Commerciaux Kaislo (code parrain, commission sur les abonnements de leurs clients)
    'commerciaux' => [
        'colonnes' => [
            'id' => 'ID', 'nom' => 'TEXTE', 'telephone' => 'VARCHAR(40)', 'cle_telephone' => 'VARCHAR(20)', 'email' => 'TEXTE',
            'pays' => 'VARCHAR(4)', 'ville' => 'TEXTE', 'quartier' => 'TEXTE', 'code' => 'VARCHAR(20)', 'pin_hash' => 'TEXTE', 'taux' => 'MONTANT', 'actif' => 'ENTIER',
            'notes' => 'LONG', 'cree_le' => 'DATE', 'vu_le' => 'DATE',
            'partenaire' => 'TEXTE', 'canal' => 'TEXTE', // organisation partenaire (ex : Nations Hub) et canal (site, WhatsApp, Telegram) : regroupe plusieurs comptes
            'contrat_numero' => 'VARCHAR(30)', 'contrat_envoye_le' => 'DATE', 'contrat_accepte_le' => 'DATE',
            'contrat_conditions' => 'LONG', // règles du programme au moment de l'envoi du contrat (JSON) : le PDF reste identique ensuite
            'valide_le' => 'DATE', // NULL + inactif = inscription en attente de validation par l'équipe Kaislo
        ],
        'cle' => ['id'], 'uniques' => [['code'], ['cle_telephone']], 'index' => [],
    ],
    // Sessions de l'espace commercial (30 jours, empreinte du jeton seulement)
    'jetons_commerciaux' => [
        'colonnes' => ['jeton_hash' => 'VARCHAR(64)', 'commercial_id' => 'ID', 'cree_le' => 'DATE', 'expire_le' => 'DATE'],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['commercial_id']],
    ],
    // Catalogue qui s'enrichit : types, villes et pays saisis librement (voir lib/catalogue.php). pays = '' pour les types et les pays.
    'suggestions_catalogue' => [
        'colonnes' => [
            'id' => 'ID', 'genre' => 'VARCHAR(8)', 'pays' => 'VARCHAR(4)', 'cle' => 'VARCHAR(80)', 'libelle' => 'VARCHAR(80)',
            'nb' => 'ENTIER', 'statut' => 'VARCHAR(8)', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [['genre', 'pays', 'cle']], 'index' => [['genre', 'statut']],
    ],
    // Commerces différents qui ont saisi la même chose (le seuil de validation compte ces lignes)
    'suggestions_commerces' => [
        'colonnes' => ['suggestion_id' => 'ID', 'commerce_id' => 'ID'],
        'cle' => ['suggestion_id', 'commerce_id'], 'uniques' => [], 'index' => [],
    ],
    // Codes de vérification de numéro envoyés par WhatsApp (voir lib/verification-telephone.php) : un seul code actif par numéro
    'verifications_telephone' => [
        'colonnes' => ['cle' => 'VARCHAR(24)', 'code_hash' => 'TEXTE', 'expire_le' => 'DATE', 'essais' => 'ENTIER', 'envoye_le' => 'DATE'],
        'cle' => ['cle'], 'uniques' => [], 'index' => [],
    ],
    // Téléphones Android qui reçoivent les notifications natives (Firebase) : jeton propre à chaque installation (voir lib/push-natif.php)
    'appareils_natifs' => [
        'colonnes' => [
            'id' => 'ID', 'jeton_hash' => 'VARCHAR(64)', 'jeton' => 'LONG', 'type' => 'VARCHAR(10)', 'proprietaire_id' => 'ID', 'commerce_id' => 'ID',
            'appareil' => 'TEXTE', 'cree_le' => 'DATE', 'vu_le' => 'DATE', 'echecs' => 'ENTIER',
        ],
        'cle' => ['id'], 'uniques' => [['jeton_hash']], 'index' => [['type', 'proprietaire_id'], ['commerce_id']],
    ],
    // Commissions : une ligne par mois payé par le client (12 premiers mois)
    // statut : attente (avant validation) · a_payer · payee · annulee
    'commissions' => [
        'colonnes' => [
            'id' => 'ID', 'commercial_id' => 'ID', 'commerce_id' => 'ID', 'paiement_id' => 'ID', 'rang' => 'ENTIER',
            'montant' => 'MONTANT', 'devise' => 'VARCHAR(6)', 'statut' => 'VARCHAR(12)', 'cree_le' => 'DATE',
            'paye_le' => 'DATE', 'paye_par' => 'TEXTE', 'moyen' => 'VARCHAR(30)',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commercial_id'], ['commerce_id']],
    ],
    // Primes des commerciaux (paliers de clients validés), enregistrées quand elles sont versées
    'primes' => [
        'colonnes' => [
            'id' => 'ID', 'commercial_id' => 'ID', 'palier' => 'ENTIER', 'montant' => 'MONTANT', 'devise' => 'VARCHAR(6)',
            'paye_le' => 'DATE', 'paye_par' => 'TEXTE', 'moyen' => 'VARCHAR(30)',
        ],
        'cle' => ['id'], 'uniques' => [['commercial_id', 'palier']], 'index' => [],
    ],
    // Bonus hebdomadaire des commerciaux (clients envoyés dans la semaine), enregistré quand il est versé
    'bonus_hebdo' => [
        'colonnes' => [
            'id' => 'ID', 'commercial_id' => 'ID', 'semaine' => 'VARCHAR(10)', 'clients' => 'ENTIER', 'montant' => 'MONTANT', 'devise' => 'VARCHAR(6)',
            'paye_le' => 'DATE', 'paye_par' => 'TEXTE', 'moyen' => 'VARCHAR(30)',
        ],
        'cle' => ['id'], 'uniques' => [['commercial_id', 'semaine']], 'index' => [],
    ],
    // Boutique en ligne d'un commerce (une vitrine : kaislo.com/b/<slug>) et commandes reçues par WhatsApp
    'boutiques' => [
        'colonnes' => [
            'commerce_id' => 'ID', 'slug' => 'VARCHAR(40)', 'actif' => 'ENTIER', 'whatsapp' => 'VARCHAR(40)', 'whatsapp_cle' => 'VARCHAR(20)', 'conditions_le' => 'DATE', // date d'acceptation du rôle de Kaislo (pont, pas vendeur) par le gérant
            'horaires' => 'LONG', // horaires d'ouverture (JSON : de, a, jours 1 = lundi … 7 = dimanche), affichés sur la carte de la boutique
            'delai' => 'ENTIER', // délai estimé d'une commande, en minutes (affiché « ≈ 30 min » sur la carte)
            'pause_jusqua' => 'DATE', // « fermé pour aujourd'hui » : la boutique ne prend plus de commande jusqu'à cette heure (au plus 48 h)
            'chat_off' => 'ENTIER', // 1 = le commerçant a désactivé la discussion en direct de sa boutique
            'pro_cle' => 'VARCHAR(40)', // clé du lien privé des grossistes (…/?pro=clé) ; vide = pas de lien de gros
            'publique' => 'ENTIER', // 1 = affichée sur l'accueil de kaislo.com (boutiques proches du client)
            'dispatch' => 'VARCHAR(8)', // règle d'envoi des commandes aux livreurs du restaurant : 'tous' (défaut) ou 'manuel' (voir lib/livreurs-compte.php)
            'reseau_prix' => 'MONTANT', 'reseau_delai' => 'ENTIER', // passage automatique au réseau de livreurs Kaislo : prix de la course proposé et délai (minutes) sans livreur du restaurant
            'moyens_paiement' => 'LONG', // moyens de paiement que le commerçant montre à ses clients (JSON : mobile money, lien de paiement, compte bancaire) : Kaislo ne touche pas cet argent
            'paiement_en_ligne' => 'ENTIER', 'reversement' => 'TEXTE', // lot L4 : la boutique accepte le paiement en ligne, et où le prestataire lui reverse l'argent
            'frais_livraison' => 'MONTANT', 'minimum_commande' => 'MONTANT', 'livraison_off' => 'ENTIER', 'retrait_off' => 'ENTIER', // commande dans Kaislo (lot L1)
            'menu_jour' => 'LONG', // menu du jour (JSON : jour, titre, prix, plats), affiché seulement le jour indiqué
            'lat' => 'DOUBLE', 'lng' => 'DOUBLE', // position de la boutique (sert seulement à classer par distance ; jamais montrée telle quelle)
            'description' => 'LONG', 'livraison' => 'LONG', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
        ],
        'cle' => ['commerce_id'], 'uniques' => [['slug']], 'index' => [],
    ],
    'commandes_en_ligne' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'numero' => 'ENTIER', 'client_nom' => 'TEXTE', 'client_telephone' => 'VARCHAR(40)',
            'adresse' => 'TEXTE', 'note' => 'LONG', 'lignes' => 'LONG', 'total' => 'MONTANT', 'devise' => 'VARCHAR(6)',
            'statut' => 'VARCHAR(12)', 'cree_le' => 'DATE', 'modifie_le' => 'DATE',
            'gros' => 'ENTIER', // 1 = commande passée par le lien des grossistes (prix de gros, au carton)
            'bon_points_id' => 'ID', 'remise_points' => 'MONTANT', 'frais_offerts' => 'MONTANT', 'points_regle_le' => 'DATE', // bon de points utilisé (lib/points.php) : réduction et livraison offertes, prises en charge par Kaislo
            'paiement' => 'VARCHAR(12)', 'paiement_statut' => 'VARCHAR(14)', 'paiement_ref' => 'VARCHAR(40)', 'commission' => 'MONTANT', // lot L4 : paiement en ligne (livraison | en_ligne), son état, la référence chez le prestataire, la commission
            'livreur_id' => 'ID', 'livreur_nom' => 'TEXTE', 'course_cle' => 'VARCHAR(24)', 'code_livraison' => 'VARCHAR(8)', // lot L2 : livreur du commerçant, lien de sa course, code que le client donne à la remise
            'client_id' => 'ID', // compte client qui a passé la commande (connecté ou rattachée par sa clé de suivi)
            'origine' => 'VARCHAR(10)', 'commission_plateforme' => 'MONTANT', 'commission_taux' => 'MONTANT', 'commission_plateforme_le' => 'DATE', // commission Kaislo sur la commande (modèle « commission »)
            'offre_le' => 'DATE', 'offre_prix' => 'MONTANT', 'gain_livreur' => 'MONTANT', 'commission_livraison' => 'MONTANT', 'commission_reglee_le' => 'DATE', // lot L5 : course proposée aux livreurs Kaislo (prix), gain net du livreur et commission Kaislo à la livraison
            'alerte_le' => 'DATE', 'dest_lat' => 'DOUBLE', 'dest_lng' => 'DOUBLE', 'dest_essai' => 'ENTIER', 'offre_n' => 'ENTIER', // offre_n : nombre de fois où la course a été proposée au réseau Kaislo (3 au plus)
            // alerte aux livreurs (départ du délai avant le réseau Kaislo), point de livraison localisé pour le suivi (minutes restantes)
            'remise' => 'MONTANT', 'coupon_code' => 'VARCHAR(20)', // code promo appliqué (remise déjà déduite du total)
            'mode' => 'VARCHAR(10)', 'frais' => 'MONTANT', 'suivi_cle' => 'VARCHAR(24)', // commande dans Kaislo (lot L1) : retrait ou livraison, frais de livraison, clé de suivi du client
        ],
        'cle' => ['id'], 'uniques' => [['commerce_id', 'numero']], 'index' => [['commerce_id', 'cree_le']],
    ],
    // Livreurs d'un commerçant (lot L2) : une fiche, sans compte ; la course se suit par un lien propre à chaque commande
    'livreurs' => [
        'colonnes' => ['id' => 'ID', 'commerce_id' => 'ID', 'nom' => 'TEXTE', 'telephone' => 'VARCHAR(40)', 'actif' => 'ENTIER', 'cree_le' => 'DATE',
            'cle_telephone' => 'VARCHAR(24)', 'mdp_hash' => 'TEXTE', // accès à l'application (voir lib/livreurs-compte.php) : numéro + mot de passe, donnés par le restaurant
            'en_service' => 'ENTIER', 'vu_le' => 'DATE', 'email' => 'VARCHAR(120)'], // email : facultatif, modifiable par le livreur dans son profil
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id'], ['cle_telephone']],
    ],
    // Sessions des livreurs du restaurant (comptes livreurs)
    'jetons_livreurs' => [
        'colonnes' => ['jeton_hash' => 'VARCHAR(64)', 'livreur_id' => 'ID', 'cree_le' => 'DATE', 'expire_le' => 'DATE'],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['livreur_id']],
    ],
    // Dernière position du livreur pendant une course (lot L3) : une ligne par commande, effacée dès que la course est finie
    'positions_course' => [
        'colonnes' => ['commande_id' => 'ID', 'lat' => 'DOUBLE', 'lng' => 'DOUBLE', 'precision_m' => 'ENTIER', 'maj_le' => 'DATE'],
        'cle' => ['commande_id'], 'uniques' => [], 'index' => [],
    ],
    // Comptes clients (numéro + code à 6 chiffres) : adresses et boutiques favorites en JSON, historique par commandes_en_ligne.client_id
    'clients' => [
        'colonnes' => ['id' => 'ID', 'telephone' => 'VARCHAR(40)', 'cle_telephone' => 'VARCHAR(40)', 'pays' => 'VARCHAR(4)', 'nom' => 'TEXTE', 'code_hash' => 'TEXTE', 'adresses' => 'LONG', 'favoris' => 'LONG', 'cree_le' => 'DATE', 'derniere_le' => 'DATE',
            'role_souhaite' => 'VARCHAR(12)', 'role_demande_le' => 'DATE', 'role_traite_le' => 'DATE',
            'favoris_produits' => 'LONG', 'historique' => 'LONG',
            'code_invitation' => 'VARCHAR(10)', 'invite_par_id' => 'ID', 'invite_commande_le' => 'DATE'], // code pour inviter ses proches (points), qui l'a invité, quand sa 1re commande a été récompensée // produits favoris (indépendants des boutiques favorites) ; historique : recherches et pages consultées // rôle demandé par le client (vendeur, livreur, commercial) : l'équipe le traite
        'cle' => ['id'], 'uniques' => [['cle_telephone']], 'index' => [],
    ],
    // Adresses déjà localisées (OpenStreetMap) : une adresse n'est cherchée qu'une fois (prix de la livraison, suivi). lat/lng vides = adresse introuvable.
    'geocodes' => [
        'colonnes' => ['cle' => 'VARCHAR(40)', 'lat' => 'DOUBLE', 'lng' => 'DOUBLE', 'cree_le' => 'DATE'],
        'cle' => ['cle'], 'uniques' => [], 'index' => [],
    ],
    'jetons_client' => [
        'colonnes' => ['jeton_hash' => 'VARCHAR(64)', 'client_id' => 'ID', 'cree_le' => 'DATE', 'expire_le' => 'DATE'],
        'cle' => ['jeton_hash'], 'uniques' => [], 'index' => [['client_id']],
    ],
    // Commissions du mois déjà réglées à Kaislo par un commerce (modèle « commission »)
    'commissions_reglees' => [
        'colonnes' => ['commerce_id' => 'ID', 'mois' => 'VARCHAR(7)', 'montant' => 'MONTANT', 'regle_le' => 'DATE', 'par' => 'TEXTE'],
        'cle' => ['commerce_id', 'mois'], 'uniques' => [], 'index' => [],
    ],
    // Codes promo des boutiques : pourcentage ou montant, minimum de commande, date de fin, nombre d'utilisations
    // Notes des articles par les clients, 24 heures après la livraison : une note par article et par commande
    'evaluations_produits' => [
        'colonnes' => ['commande_id' => 'ID', 'produit_id' => 'VARCHAR(40)', 'commerce_id' => 'ID', 'nom' => 'TEXTE', 'note' => 'ENTIER', 'texte' => 'TEXTE', 'cree_le' => 'DATE', 'modifie_le' => 'DATE'],
        'cle' => ['commande_id', 'produit_id'], 'uniques' => [], 'index' => [['commerce_id', 'produit_id']],
    ],
    // Avis sur Kaislo et ses services (application, livraison, commandes en ligne…) donnés par tous les types de comptes : un avis par personne et par service
    'avis_kaislo' => [
        'colonnes' => ['id' => 'ID', 'auteur_type' => 'VARCHAR(12)', 'auteur_id' => 'ID', 'service' => 'VARCHAR(16)', 'note' => 'ENTIER', 'texte' => 'TEXTE', 'cree_le' => 'DATE', 'modifie_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [['auteur_type', 'auteur_id', 'service']], 'index' => [['service']],
    ],
    // Journal d'activité de l'équipe Kaislo : chaque événement qui déclenche une alerte (inscriptions, premières commandes, avis…), lisible dans l'espace équipe
    'activite_equipe' => [
        'colonnes' => ['id' => 'ID', 'type' => 'VARCHAR(20)', 'titre' => 'TEXTE', 'texte' => 'TEXTE', 'cree_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [], 'index' => [['cree_le'], ['type']],
    ],
    // Journées « à la une » : un commerce en tête de sa ville pendant 24 heures (voir lib/a-la-une.php)
    'a_la_une' => [
        'colonnes' => ['id' => 'ID', 'commerce_id' => 'ID', 'debut' => 'DATE', 'fin' => 'DATE', 'source' => 'VARCHAR(20)', 'cree_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [], 'index' => [['fin'], ['commerce_id', 'debut']],
    ],
    // Visites du site (mesure d'audience anonyme, voir lib/visites.php) : une ligne par visite, sans adresse IP ni cookie
    'visites' => [
        'colonnes' => ['id' => 'ID', 'cree_le' => 'DATE', 'visiteur' => 'VARCHAR(24)', 'chemin' => 'TEXTE', 'source' => 'VARCHAR(60)', 'pub' => 'ENTIER',
            'support' => 'VARCHAR(60)', 'campagne' => 'VARCHAR(120)', 'contenu' => 'VARCHAR(120)', 'referent' => 'VARCHAR(120)', 'pays' => 'VARCHAR(4)', 'appareil' => 'VARCHAR(12)', 'langue' => 'VARCHAR(8)'],
        'cle' => ['id'], 'uniques' => [], 'index' => [['cree_le'], ['visiteur', 'cree_le'], ['source']],
    ],
    // Stories vidéo des commerçants (24 heures) : la vidéo est gardée en base64 dans « donnees »
    'stories' => [
        'colonnes' => ['id' => 'ID', 'commerce_id' => 'ID', 'type' => 'VARCHAR(20)', 'legende' => 'TEXTE', 'donnees' => 'LONG', 'octets' => 'ENTIER', 'vues' => 'ENTIER', 'cree_le' => 'DATE', 'expire_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id'], ['expire_le']],
    ],
    // Points d'invitation des clients (lib/points.php) : un mouvement par gain ou dépense (le solde est leur somme) ; un bon par conversion
    'points_mouvements' => [
        'colonnes' => ['id' => 'ID', 'client_id' => 'ID', 'points' => 'ENTIER', 'motif' => 'VARCHAR(24)', 'reference' => 'VARCHAR(40)', 'cree_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [['client_id', 'motif', 'reference']], 'index' => [['client_id']],
    ],
    'points_bons' => [
        'colonnes' => ['id' => 'ID', 'client_id' => 'ID', 'type' => 'VARCHAR(12)', 'points' => 'ENTIER', 'cree_le' => 'DATE', 'expire_le' => 'DATE', 'commande_id' => 'ID', 'utilise_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [], 'index' => [['client_id']],
    ],
    'coupons' => [
        'colonnes' => ['id' => 'ID', 'commerce_id' => 'ID', 'code' => 'VARCHAR(20)', 'type' => 'VARCHAR(12)', 'valeur' => 'MONTANT', 'minimum' => 'MONTANT', 'expire_le' => 'VARCHAR(10)', 'max_utilisations' => 'ENTIER', 'utilisations' => 'ENTIER', 'actif' => 'ENTIER', 'cree_le' => 'DATE',
            'publique' => 'ENTIER', 'titre' => 'VARCHAR(60)', 'mode_cible' => 'VARCHAR(10)'], // offre affichée sur la boutique, son titre, et le mode de commande visé (tous | livraison | retrait)
        'cle' => ['id'], 'uniques' => [['commerce_id', 'code']], 'index' => [],
    ],
    // Notes des clients après la livraison : une par commande (boutique, et livreur s'il y en a un)
    'evaluations' => [
        'colonnes' => ['commande_id' => 'ID', 'commerce_id' => 'ID', 'livreur_id' => 'ID', 'note_boutique' => 'ENTIER', 'texte_boutique' => 'TEXTE', 'note_livreur' => 'ENTIER', 'cree_le' => 'DATE', 'modifie_le' => 'DATE'],
        'cle' => ['commande_id'], 'uniques' => [], 'index' => [['commerce_id'], ['livreur_id']],
    ],
    // Livreurs indépendants Kaislo (lot L5) : inscrits publiquement, validés par l'équipe, accès par lien secret
    'livreurs_pool' => [
        'colonnes' => ['id' => 'ID', 'nom' => 'TEXTE', 'telephone' => 'VARCHAR(40)', 'cle_telephone' => 'VARCHAR(40)', 'pays' => 'VARCHAR(4)', 'ville' => 'TEXTE', 'vehicule' => 'VARCHAR(10)',
            'statut' => 'VARCHAR(10)', 'disponible' => 'ENTIER', 'lat' => 'DOUBLE', 'lng' => 'DOUBLE', 'position_le' => 'DATE', 'acces_cle' => 'VARCHAR(24)', 'valide_le' => 'DATE', 'valide_par' => 'TEXTE', 'cree_le' => 'DATE'],
        'cle' => ['id'], 'uniques' => [['cle_telephone']], 'index' => [['statut'], ['acces_cle']],
    ],
    // Autorisations données par le gérant (code PIN saisi sur l'appareil d'un vendeur : annuler une vente)
    'autorisations' => [
        'colonnes' => ['utilisateur_id' => 'ID', 'commerce_id' => 'ID', 'expire_le' => 'DATE'],
        'cle' => ['utilisateur_id'], 'uniques' => [], 'index' => [],
    ],
    // Journal des actions importantes (inscription, connexion, suspension…)
    'journal' => [
        'colonnes' => [
            'id' => 'ID', 'commerce_id' => 'ID', 'utilisateur_id' => 'ID', 'action' => 'VARCHAR(40)',
            'details' => 'LONG', 'cree_le' => 'DATE',
        ],
        'cle' => ['id'], 'uniques' => [], 'index' => [['commerce_id']],
    ],
];

// Connexion unique pour toute la requête
function base(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config();
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    if ($c['driver'] === 'sqlite') {
        $pdo = new PDO('sqlite:' . $c['fichierSqlite'], null, null, $options);
    } else {
        $pdo = new PDO("mysql:host={$c['serveur']};dbname={$c['base']};charset=utf8mb4", $c['utilisateur'], $c['motDePasse'], $options);
    }
    migrer($pdo, $c['driver']);
    return $pdo;
}

// Traduit un type neutre pour le moteur de base de données
function typeSql(string $type, string $driver): string
{
    $mysql = $driver !== 'sqlite';
    return match ($type) {
        'ID' => 'VARCHAR(32)',
        'TEXTE' => $mysql ? 'VARCHAR(255)' : 'TEXT',
        'LONG' => $mysql ? 'MEDIUMTEXT' : 'TEXT',
        'ENTIER' => 'INTEGER',
        'MONTANT' => $mysql ? 'DECIMAL(14,2)' : 'REAL',
        'DATE' => 'VARCHAR(30)',
        default => $type, // VARCHAR(n) tel quel
    };
}

// Crée les tables manquantes (une seule fois par version)
function migrer(PDO $pdo, string $driver): void
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS kaislo_version (version INTEGER NOT NULL)');
    $version = (int) ($pdo->query('SELECT MAX(version) AS v FROM kaislo_version')->fetch()['v'] ?? 0);
    if ($version === 0) $version = reprendreAncienneVersion($pdo);
    if ($version >= VERSION_BASE) return;

    // Base déjà installée en version 1 : colonne recu_le ajoutée aux éléments
    // (si deux visiteurs arrivent au même instant, le second ignore « colonne déjà ajoutée »)
    $essayer = function (string $sql) use ($pdo) { try { $pdo->exec($sql); } catch (PDOException) { /* déjà fait */ } };
    if ($version === 1) {
        $essayer('ALTER TABLE elements ADD COLUMN recu_le VARCHAR(30) NULL');
        $essayer('CREATE INDEX i_elements_1 ON elements (commerce_id, recu_le)');
    }
    // Bases en version 1 ou 2 : numéro du commerce, notes Amorac, rôles de l'équipe
    $texteLong = $driver !== 'sqlite' ? 'MEDIUMTEXT' : 'TEXT';
    if ($version >= 1 && $version < 3) {
        $essayer('ALTER TABLE commerces ADD COLUMN cle_telephone VARCHAR(20) NULL');
        $essayer("ALTER TABLE commerces ADD COLUMN notes $texteLong NULL");
        $essayer('CREATE UNIQUE INDEX u_commerces_1 ON commerces (cle_telephone)');
        $essayer('ALTER TABLE admins ADD COLUMN role VARCHAR(20) NULL');
        $essayer('ALTER TABLE admins ADD COLUMN actif INTEGER NULL');
        $essayer('ALTER TABLE admins ADD COLUMN vu_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 8 : parrainage entre commerçants
    if ($version >= 1 && $version < 9) {
        $essayer('ALTER TABLE commerces ADD COLUMN parrain_commerce_id VARCHAR(32) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN parrain_recompense_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 9 : jours offerts déduits du premier paiement
    if ($version >= 1 && $version < 10) {
        $essayer('ALTER TABLE commerces ADD COLUMN jours_offerts INTEGER NULL');
    }

    // Bases en version 1 à 11 : ville et quartier des commerces et des commerciaux
    if ($version >= 1 && $version < 12) {
        $essayer('ALTER TABLE commerces ADD COLUMN quartier TEXT NULL');
        $essayer('ALTER TABLE commerciaux ADD COLUMN ville TEXT NULL');
        $essayer('ALTER TABLE commerciaux ADD COLUMN quartier TEXT NULL');
    }

    // Bases en version 1 à 12 : contrat du commercial
    if ($version >= 1 && $version < 13) {
        $essayer('ALTER TABLE commerciaux ADD COLUMN contrat_numero VARCHAR(30) NULL');
        $essayer('ALTER TABLE commerciaux ADD COLUMN contrat_envoye_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE commerciaux ADD COLUMN contrat_accepte_le VARCHAR(30) NULL');
        $essayer("ALTER TABLE commerciaux ADD COLUMN contrat_conditions $texteLong NULL");
    }

    // Bases en version 1 à 14 : boutique visible dans l'annuaire des boutiques
    if ($version >= 1 && $version < 15) {
        $essayer('ALTER TABLE boutiques ADD COLUMN publique INTEGER NULL');
    }

    // Bases en version 1 à 15 : acceptation du rôle de Kaislo pour la boutique en ligne
    if ($version >= 1 && $version < 16) {
        $essayer('ALTER TABLE boutiques ADD COLUMN conditions_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 16 : résumé du soir (dernier jour envoyé)
    if ($version >= 1 && $version < 17) {
        $essayer('ALTER TABLE commerces ADD COLUMN resume_envoye_le VARCHAR(10) NULL');
    }

    // Bases en version 1 à 17 : confirmation « outil de gestion » pour la restauration
    if ($version >= 1 && $version < 18) {
        $essayer('ALTER TABLE commerces ADD COLUMN avis_restauration_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 50 : rôle demandé par un client (vendeur, livreur, commercial)
    if ($version >= 1 && $version < 51) {
        $essayer('ALTER TABLE clients ADD COLUMN role_souhaite VARCHAR(12) NULL');
        $essayer('ALTER TABLE clients ADD COLUMN role_demande_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE clients ADD COLUMN role_traite_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 49 : nombre de propositions au réseau Kaislo
    if ($version >= 1 && $version < 50) {
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN offre_n INTEGER NULL');
    }

    // Bases en version 1 à 48 : passage automatique au réseau Kaislo et localisation du point de livraison
    if ($version >= 1 && $version < 49) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $essayer("ALTER TABLE boutiques ADD COLUMN reseau_prix $montant NULL");
        $essayer('ALTER TABLE boutiques ADD COLUMN reseau_delai INTEGER NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN alerte_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN dest_lat DOUBLE NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN dest_lng DOUBLE NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN dest_essai INTEGER NULL');
    }

    // Bases en version 1 à 47 : comptes livreurs du restaurant et règle d'envoi (la table jetons_livreurs est créée plus bas)
    if ($version >= 1 && $version < 48) {
        $essayer('ALTER TABLE livreurs ADD COLUMN cle_telephone VARCHAR(24) NULL');
        $essayer('ALTER TABLE livreurs ADD COLUMN mdp_hash TEXT NULL');
        $essayer('ALTER TABLE livreurs ADD COLUMN en_service INTEGER NULL');
        $essayer('ALTER TABLE livreurs ADD COLUMN vu_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE boutiques ADD COLUMN dispatch VARCHAR(8) NULL');
    }

    // Bases en version 1 à 57 : les restaurants, cafés, bars et maquis passent à la commission (pas d'abonnement). Un restaurant qui a déjà payé
    // sa période d'abonnement garde son abonnement jusqu'au bout : l'équipe peut le changer à la main ensuite.
    if ($version >= 1 && $version < 58) {
        $essayer("UPDATE commerces SET modele_tarif = 'commission' WHERE type IN ('restaurant', 'cafe', 'maquis', 'bar') AND (modele_tarif IS NULL OR modele_tarif <> 'commission') AND (statut <> 'actif' OR periode_fin IS NULL)");
    }

    // Bases en version 1 à 60 : origine (publicité, réseau, recherche…) de l'inscription d'un commerce
    if ($version >= 1 && $version < 61) {
        $essayer('ALTER TABLE commerces ADD COLUMN origine_source VARCHAR(60) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN origine_campagne VARCHAR(120) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN origine_pub INTEGER NULL');
    }

    // Bases en version 1 à 66 : horaires et délai estimé de la boutique
    if ($version >= 1 && $version < 67) {
        $essayer('ALTER TABLE boutiques ADD COLUMN horaires TEXT NULL');
        $essayer('ALTER TABLE boutiques ADD COLUMN delai INT NULL');
    }

    // Bases en version 1 à 65 : sous-compte de paiement du commerce
    if ($version >= 1 && $version < 66) {
        $essayer('ALTER TABLE commerces ADD COLUMN paiement_sous_compte VARCHAR(60) NULL');
    }

    // Bases en version 1 à 64 : e-mail facultatif du livreur
    if ($version >= 1 && $version < 65) {
        $essayer('ALTER TABLE livreurs ADD COLUMN email VARCHAR(120) NULL');
    }

    // Bases en version 1 à 63 : e-mail facultatif du profil
    if ($version >= 1 && $version < 64) {
        $essayer('ALTER TABLE utilisateurs ADD COLUMN email VARCHAR(120) NULL');
    }

    // Bases en version 1 à 62 : journées « à la une » (crédits des commerces ; la table a_la_une est créée avec les autres)
    if ($version >= 1 && $version < 63) {
        $essayer('ALTER TABLE commerces ADD COLUMN credits_une INTEGER NULL');
    }

    // Bases en version 1 à 61 : les visites venues d'un assistant IA (ChatGPT…) sont regroupées sous « Assistants IA »
    if ($version >= 1 && $version < 62) {
        $essayer("UPDATE visites SET support = 'ChatGPT', source = 'Assistants IA' WHERE lower(source) IN ('chatgpt.com', 'chatgpt', 'site : chatgpt.com', 'site : chat.openai.com', 'chat.openai.com')");
        $essayer("UPDATE visites SET support = 'Perplexity', source = 'Assistants IA' WHERE lower(source) IN ('perplexity.ai', 'perplexity', 'site : perplexity.ai', 'site : www.perplexity.ai')");
        $essayer("UPDATE commerces SET origine_source = 'Assistants IA' WHERE lower(origine_source) IN ('chatgpt.com', 'chatgpt', 'site : chatgpt.com', 'site : chat.openai.com', 'perplexity.ai', 'perplexity', 'site : perplexity.ai')");
    }

    // Bases en version 1 à 58 : partenaire et canal des commerciaux
    if ($version >= 1 && $version < 59) {
        $essayer('ALTER TABLE commerciaux ADD COLUMN partenaire TEXT NULL');
        $essayer('ALTER TABLE commerciaux ADD COLUMN canal TEXT NULL');
    }

    // Bases en version 1 à 55 : produits favoris et historique du client
    if ($version >= 1 && $version < 56) {
        $essayer('ALTER TABLE clients ADD COLUMN favoris_produits TEXT NULL');
        $essayer('ALTER TABLE clients ADD COLUMN historique TEXT NULL');
    }

    // Bases en version 1 à 52 : menu du jour et offres affichées sur la boutique
    if ($version >= 1 && $version < 53) {
        $essayer('ALTER TABLE boutiques ADD COLUMN menu_jour TEXT NULL');
        $essayer('ALTER TABLE coupons ADD COLUMN publique INTEGER NULL');
        $essayer('ALTER TABLE coupons ADD COLUMN titre VARCHAR(60) NULL');
        $essayer('ALTER TABLE coupons ADD COLUMN mode_cible VARCHAR(10) NULL');
    }

    // Bases en version 1 à 44 : type et pays saisis librement (les tables du catalogue sont créées plus bas)
    if ($version >= 1 && $version < 45) {
        $essayer('ALTER TABLE commerces ADD COLUMN type_precis VARCHAR(80) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN pays_precis VARCHAR(80) NULL');
    }

    // Bases en version 1 à 43 : codes promo (table « coupons » créée plus haut) et remise sur les commandes
    if ($version >= 1 && $version < 44) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN remise $montant NULL");
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN coupon_code VARCHAR(20) NULL');
    }

    // Bases en version 1 à 42 : comptes clients
    if ($version >= 1 && $version < 43) {
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN client_id VARCHAR(32) NULL');
    }

    // Bases en version 1 à 41 : modèle « commission » (à la place de l'abonnement)
    if ($version >= 1 && $version < 42) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $essayer('ALTER TABLE commerces ADD COLUMN modele_tarif VARCHAR(12) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN origine VARCHAR(10) NULL');
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN commission_plateforme $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN commission_taux $montant NULL");
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN commission_plateforme_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 39 : livreurs indépendants (lot L5)
    if ($version >= 1 && $version < 40) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $date = 'VARCHAR(30)';
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN offre_le $date NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN offre_prix $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN gain_livreur $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN commission_livraison $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN commission_reglee_le $date NULL");
    }

    // Bases en version 1 à 38 : paiement en ligne (lot L4)
    if ($version >= 1 && $version < 39) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN paiement VARCHAR(12) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN paiement_statut VARCHAR(14) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN paiement_ref VARCHAR(40) NULL');
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN commission $montant NULL");
        $essayer('ALTER TABLE boutiques ADD COLUMN paiement_en_ligne INTEGER NULL');
        $essayer('ALTER TABLE boutiques ADD COLUMN reversement VARCHAR(255) NULL');
    }

    // Bases en version 1 à 36 : livreur du commerçant (lot L2)
    if ($version >= 1 && $version < 37) {
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN livreur_id VARCHAR(32) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN livreur_nom VARCHAR(255) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN course_cle VARCHAR(24) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN code_livraison VARCHAR(8) NULL');
    }

    // Bases en version 1 à 35 : langue des clients qui suivent une commande
    if ($version >= 1 && $version < 36) {
        $essayer('ALTER TABLE abonnements_push ADD COLUMN langue VARCHAR(4) NULL');
    }

    // Bases en version 1 à 34 : commande dans Kaislo (lot L1)
    if ($version >= 1 && $version < 35) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN mode VARCHAR(10) NULL');
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN frais $montant NULL");
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN suivi_cle VARCHAR(24) NULL');
        $essayer("ALTER TABLE boutiques ADD COLUMN frais_livraison $montant NULL");
        $essayer("ALTER TABLE boutiques ADD COLUMN minimum_commande $montant NULL");
        $essayer('ALTER TABLE boutiques ADD COLUMN livraison_off INTEGER NULL');
        $essayer('ALTER TABLE boutiques ADD COLUMN retrait_off INTEGER NULL');
    }

    // Bases en version 1 à 33 : position de la boutique (proximité)
    if ($version >= 1 && $version < 34) {
        $essayer('ALTER TABLE boutiques ADD COLUMN lat DOUBLE NULL');
        $essayer('ALTER TABLE boutiques ADD COLUMN lng DOUBLE NULL');
    }

    // Bases en version 1 à 32 : traduction anglaise des avis
    if ($version >= 1 && $version < 33) {
        $essayer("ALTER TABLE avis ADD COLUMN texte_en $texteLong NULL");
    }

    // Bases en version 1 à 31 : suppression du compte demandée par le gérant
    if ($version >= 1 && $version < 32) {
        $essayer('ALTER TABLE commerces ADD COLUMN suppression_demandee_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN supprime_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 30 : rappels d'abonnement (un message par palier)
    if ($version >= 1 && $version < 31) $essayer('ALTER TABLE commerces ADD COLUMN rappel_abo VARCHAR(50) NULL');

    // Bases en version 1 à 29 : paiement signalé par le gérant (« J'ai payé »), à vérifier par l'équipe
    if ($version >= 1 && $version < 30) {
        $essayer('ALTER TABLE commerces ADD COLUMN paiement_declare_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN paiement_declare_moyen VARCHAR(40) NULL');
    }

    // Bases en version 1 à 27 : activation provisoire de l'abonnement
    if ($version >= 1 && $version < 28) {
        $essayer('ALTER TABLE commerces ADD COLUMN periode_provisoire INTEGER NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN activation_provisoire_le VARCHAR(30) NULL');
    }

    // Bases en version 1 à 19 : discussion en direct de la boutique (activée par défaut)
    if ($version >= 1 && $version < 20) {
        $essayer('ALTER TABLE boutiques ADD COLUMN chat_off INTEGER NULL');
    }

    // Bases en version 1 à 20 : lien privé des grossistes et commandes de gros
    if ($version >= 1 && $version < 21) {
        $essayer('ALTER TABLE boutiques ADD COLUMN pro_cle VARCHAR(40) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN gros INTEGER NULL');
    }

    // Bases en version 1 à 3 : postes, commerciaux, tarif fondateur
    if ($version >= 1 && $version < 4) {
        $essayer('ALTER TABLE commerces ADD COLUMN commercial_id VARCHAR(32) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN fondateur INTEGER NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN commission_validee_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE utilisateurs ADD COLUMN poste_id VARCHAR(40) NULL');
        $essayer('ALTER TABLE paiements ADD COLUMN postes INTEGER NULL');
        $essayer("ALTER TABLE paiements ADD COLUMN details $texteLong NULL");
    }

    // Bases en version 4 ou 5 : validation des commerciaux (ceux qui existent déjà sont considérés comme validés)
    if ($version >= 4 && $version < 6) $essayer('ALTER TABLE commerciaux ADD COLUMN valide_le VARCHAR(30) NULL');

    // Bases en version 1 à 6 : un gérant peut avoir plusieurs commerces (le numéro n'est plus unique à lui seul)
    if ($version >= 1 && $version < 7 && $driver !== 'sqlite') {
        $essayer('ALTER TABLE utilisateurs DROP INDEX u_utilisateurs_0');
        $essayer('ALTER TABLE utilisateurs ADD CONSTRAINT u_utilisateurs_0 UNIQUE (cle_telephone, commerce_id)');
        $essayer('ALTER TABLE commerces DROP INDEX u_commerces_1');
        $essayer('ALTER TABLE commerces ADD INDEX i_commerces_0 (cle_telephone)');
    }

    foreach (STRUCTURE as $table => $t) {
        $lignes = [];
        foreach ($t['colonnes'] as $nom => $type) {
            $lignes[] = "$nom " . typeSql($type, $driver) . (in_array($nom, $t['cle'], true) ? ' NOT NULL' : ' NULL');
        }
        $lignes[] = 'PRIMARY KEY (' . implode(', ', $t['cle']) . ')';
        foreach ($t['uniques'] as $i => $cols) $lignes[] = "CONSTRAINT u_{$table}_$i UNIQUE (" . implode(', ', $cols) . ')';
        if ($driver !== 'sqlite') {
            // MySQL : les index sont déclarés dans la table
            foreach ($t['index'] as $i => $cols) $lignes[] = "INDEX i_{$table}_$i (" . implode(', ', $cols) . ')';
        }
        $suffixe = $driver !== 'sqlite' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
        $pdo->exec("CREATE TABLE IF NOT EXISTS $table (\n  " . implode(",\n  ", $lignes) . "\n)$suffixe");
        if ($driver === 'sqlite') {
            foreach ($t['index'] as $i => $cols) $pdo->exec("CREATE INDEX IF NOT EXISTS i_{$table}_$i ON $table (" . implode(', ', $cols) . ')');
        }
    }
    if ($version >= 4 && $version < 6) $essayer('UPDATE commerciaux SET valide_le = cree_le WHERE valide_le IS NULL');
    // Numéros déjà enregistrés : mis au format international (pays du commerce)
    if ($version >= 1 && $version < 3) normaliserNumerosExistants($pdo);
    // Bases en version 1 à 21 : nouvelle grille de tarifs (épicerie à part, toutes devises recalculées). Si l'équipe Kaislo
    // avait déjà enregistré ses tarifs, ils sont remplacés par la grille officielle (sinon les valeurs par défaut s'appliquent).
    if ($version >= 1 && $version < 22) {
        try {
            $existe = $pdo->query("SELECT 1 FROM reglages_amorac WHERE cle = 'formules'")->fetch();
            if ($existe) $pdo->prepare("UPDATE reglages_amorac SET valeur = ?, modifie_le = ? WHERE cle = 'formules'")
                ->execute([json_encode(FORMULES_DEFAUT, JSON_UNESCAPED_UNICODE), gmdate('Y-m-d\TH:i:s\Z')]);
        } catch (PDOException) { /* table absente : rien à mettre à jour */ }
    }
    // Bases en version 1 à 22 : les clients des commandes en ligne déjà reçues entrent dans le carnet de clients du commerce
    // (ensuite, chaque nouvelle commande y ajoute son client : voir ajouterClientDeCommande)
    if ($version >= 1 && $version < 23) clientsDesCommandesExistantes($pdo);
    // Bases en version 1 à 67 : réponse de l'assistant aux messages des visiteurs
    if ($version >= 1 && $version < 68) {
        $essayer("ALTER TABLE contacts ADD COLUMN reponse_ia $texteLong NULL");
        $essayer('ALTER TABLE contacts ADD COLUMN reponse_ia_le VARCHAR(30) NULL');
    }
    // Bases en version 1 à 68 : pause de la boutique (« fermé pour aujourd'hui »)
    if ($version >= 1 && $version < 69) $essayer('ALTER TABLE boutiques ADD COLUMN pause_jusqua VARCHAR(30) NULL');
    // Bases en version 1 à 69 : points d'invitation (tables créées plus haut), colonnes sur les clients, les commerces et les commandes
    if ($version >= 1 && $version < 70) {
        $montant = $driver !== 'sqlite' ? 'DECIMAL(14,2)' : 'REAL';
        $date = 'VARCHAR(30)';
        $essayer('ALTER TABLE clients ADD COLUMN code_invitation VARCHAR(10) NULL');
        $essayer('ALTER TABLE clients ADD COLUMN invite_par_id VARCHAR(32) NULL');
        $essayer('ALTER TABLE clients ADD COLUMN invite_commande_le VARCHAR(30) NULL');
        $essayer('ALTER TABLE commerces ADD COLUMN invite_client_id VARCHAR(32) NULL');
        $essayer('ALTER TABLE commandes_en_ligne ADD COLUMN bon_points_id VARCHAR(32) NULL');
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN remise_points $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN frais_offerts $montant NULL");
        $essayer("ALTER TABLE commandes_en_ligne ADD COLUMN points_regle_le $date NULL");
    }
    if ($version >= 1 && $version < 72) {
        $essayer('ALTER TABLE admins ADD COLUMN totp_secret VARCHAR(64) NULL');
        $essayer('ALTER TABLE admins ADD COLUMN totp_actif INTEGER NULL');
        $essayer('ALTER TABLE admins ADD COLUMN totp_dernier INTEGER NULL');
        $essayer('ALTER TABLE admins ADD COLUMN codes_secours ' . typeSql('LONG', $driver) . ' NULL');
    }
    if ($version >= 1 && $version < 71) {
        $essayer('ALTER TABLE boutiques ADD COLUMN moyens_paiement ' . typeSql('LONG', $driver) . ' NULL');
    }
    $pdo->prepare('INSERT INTO kaislo_version (version) VALUES (?)')->execute([VERSION_BASE]);
}

// Un client par numéro et par commerce, à partir des commandes en ligne déjà enregistrées (la plus ancienne en premier)
function clientsDesCommandesExistantes(PDO $pdo): void
{
    try {
        $fin = fn (string $t) => substr(preg_replace('/\D+/', '', $t), -8);
        $connus = []; // commerce -> [fin du numéro => true]
        foreach ($pdo->query("SELECT commerce_id, contenu FROM elements WHERE type = 'clients' AND supprime = 0")->fetchAll() as $l) {
            $k = json_decode($l['contenu'], true);
            if (is_array($k)) $connus[$l['commerce_id']][$fin((string) ($k['telephone'] ?? ''))] = true;
        }
        $ajout = $pdo->prepare("INSERT INTO elements (contenu, modifie_le, supprime, recu_le, commerce_id, type, id) VALUES (?, ?, 0, ?, ?, 'clients', ?)");
        foreach ($pdo->query('SELECT commerce_id, client_nom, client_telephone, adresse FROM commandes_en_ligne ORDER BY cree_le')->fetchAll() as $c) {
            $cle = $fin((string) $c['client_telephone']);
            if (strlen($cle) < 6 || isset($connus[$c['commerce_id']][$cle])) continue;
            $connus[$c['commerce_id']][$cle] = true;
            $id = 'kl' . bin2hex(random_bytes(10));
            $t = microtime(true);
            $maintenant = gmdate('Y-m-d\TH:i:s', (int) $t) . sprintf('.%06dZ', (int) (($t - floor($t)) * 1e6));
            $contenu = ['id' => $id, 'nom' => (string) $c['client_nom'], 'telephone' => (string) $c['client_telephone'], 'adresse' => (string) $c['adresse'], 'note' => 'Client de la boutique en ligne', 'source' => 'boutique'];
            $ajout->execute([json_encode($contenu, JSON_UNESCAPED_UNICODE), gmdate('Y-m-d\TH:i:s\Z'), $maintenant, $c['commerce_id'], $id]);
        }
    } catch (PDOException) { /* tables absentes (toute première installation) : rien à reprendre */ }
}

// Bases installées avant octobre 2026 : la table de version avait l'ancien nom du produit
function reprendreAncienneVersion(PDO $pdo): int
{
    $ancienne = 'kais' . 'ly_version';
    try { $v = (int) ($pdo->query("SELECT MAX(version) AS v FROM $ancienne")->fetch()['v'] ?? 0); } catch (PDOException) { return 0; }
    if ($v > 0) $pdo->prepare('INSERT INTO kaislo_version (version) VALUES (?)')->execute([$v]);
    $pdo->exec("DROP TABLE $ancienne");
    return $v;
}

// (migration v3) « 07 07 12 34 56 » -> « +225 07 07 12 34 56 » et clé unique sur le numéro complet
function normaliserNumerosExistants(PDO $pdo): void
{
    foreach ($pdo->query('SELECT u.id, u.telephone, c.pays FROM utilisateurs u JOIN commerces c ON c.id = u.commerce_id')->fetchAll() as $u) {
        $n = normaliserTelephone((string) $u['telephone'], (string) $u['pays']);
        if (!$n['ok']) continue;
        try { $pdo->prepare('UPDATE utilisateurs SET telephone = ?, cle_telephone = ? WHERE id = ?')->execute([$n['affichage'], $n['cle'], $u['id']]); } catch (PDOException) { /* doublon : on garde l'ancien */ }
    }
    foreach ($pdo->query('SELECT id, telephone, pays FROM commerces')->fetchAll() as $c) {
        $n = normaliserTelephone((string) $c['telephone'], (string) $c['pays']);
        if (!$n['ok']) continue;
        try { $pdo->prepare('UPDATE commerces SET telephone = ?, cle_telephone = ? WHERE id = ?')->execute([$n['affichage'], $n['cle'], $c['id']]); } catch (PDOException) { /* doublon */ }
    }
}
