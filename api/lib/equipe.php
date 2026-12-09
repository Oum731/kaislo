<?php
// ------------------------------------------------------------
// ÉQUIPE : vendeurs créés et modifiés par le gérant, et vérification
// du code PIN du gérant (annulation d'une vente).
// Les codes PIN ne sont jamais stockés sur les appareils, seulement ici (chiffrés).
//
//   POST /api/utilisateurs     créer ou modifier un vendeur (gérant seulement)
//   POST /api/verifier-gerant  { pin } : est-ce le code d'un gérant du commerce ?
// ------------------------------------------------------------

// ---------- POST /api/utilisateurs ----------
// { id?, nom, telephone, pin?, actif, peutGererProduits, peutFaireRemises, posteId }
function routeUtilisateur(): never
{
    $moi = utilisateurConnecte();
    if ($moi['role'] !== 'gerant') throw new ErreurApi('Réservé au gérant', 403);
    $e = entree();
    $id = (string) ($e['id'] ?? '');
    $existant = $id !== '' ? requete('SELECT * FROM utilisateurs WHERE id = ? AND commerce_id = ?', [$id, $moi['commerce_id']])->fetch() : null;
    if ($id !== '' && !$existant) throw new ErreurApi('Vendeur introuvable', 404);
    if (!$existant) exigerAbonnementPaye($moi['commerce_id'], 'Abonnement non payé : activez-le pour ajouter des vendeurs.');

    $nom = texte($e, 'nom', 'le nom', true, 120, 'personne');
    // Numéro au format international du pays du commerce, unique dans tout Kaislo
    $pays = (string) requete('SELECT pays FROM commerces WHERE id = ?', [$moi['commerce_id']])->fetch()['pays'];
    $numero = telephoneValide(texte($e, 'telephone', 'le numéro de téléphone', true, 40), $pays, 'numéro de téléphone');
    $telephone = $numero['affichage'];
    $cle = $numero['cle'];
    $autre = requete('SELECT id FROM utilisateurs WHERE cle_telephone = ? AND commerce_id = ?', [$cle, $moi['commerce_id']])->fetch();
    // Le gérant qui a plusieurs commerces garde le même numéro dans chacun : on ne vérifie ailleurs que si le numéro change
    $memeNumero = $existant && $existant['cle_telephone'] === $cle;
    if (($autre && $autre['id'] !== $id) || (!$memeNumero && numeroPrisAilleurs($cle, $moi['commerce_id']))) throw new ErreurApi('Ce numéro est déjà utilisé par un autre compte Kaislo', 409);

    // Gérant et vendeur : mot de passe (champ « motDePasse », 8 caractères au moins, une lettre et un chiffre). Les anciens vendeurs gardent leur code PIN
    // à 4 chiffres pour se connecter tant qu'on ne le change pas ; un nouveau secret est toujours un mot de passe.
    $estGerant = $existant && $existant['role'] === 'gerant';
    $pin = (string) ($e['motDePasse'] ?? '');
    if ($pin === '' && (string) ($e['pin'] ?? '') !== '') throw new ErreurApi('Choisissez un mot de passe (8 caractères au moins, une lettre et un chiffre) : le code PIN à 4 chiffres n’est plus utilisé pour un nouveau compte');
    if ($pin !== '' || !$existant) {
        if ($err = erreurMotDePasseGerant($pin)) throw new ErreurApi($err);
        // Un vendeur ne doit pas avoir le secret du gérant (qui valide les annulations)
        if (!$estGerant) {
            foreach (requete("SELECT pin_hash FROM utilisateurs WHERE commerce_id = ? AND role = 'gerant'", [$moi['commerce_id']])->fetchAll() as $g) {
                if (password_verify($pin, $g['pin_hash'])) throw new ErreurApi('Choisissez un mot de passe différent de celui du gérant');
            }
        }
    }
    $actif = array_key_exists('actif', $e) ? (bool) $e['actif'] : true;
    if ($existant && $existant['id'] === $moi['id'] && !$actif) throw new ErreurApi('Vous ne pouvez pas désactiver votre propre compte');
    // Poste du vendeur (point d'impression) : 5 vendeurs actifs au maximum par poste
    $estGerantModifie = $existant && $existant['role'] === 'gerant';
    $posteId = $estGerantModifie ? null : posteValide($moi['commerce_id'], (string) ($e['posteId'] ?? ''));
    if ($posteId && $actif) {
        $occupes = (int) requete("SELECT COUNT(*) AS n FROM utilisateurs WHERE commerce_id = ? AND role = 'vendeur' AND actif = 1 AND COALESCE(poste_id, 'principal') = ? AND id <> ?", [$moi['commerce_id'], $posteId, $id])->fetch()['n'];
        if ($occupes >= VENDEURS_PAR_POSTE) throw new ErreurApi('Ce poste a déjà ' . VENDEURS_PAR_POSTE . ' vendeurs : créez un autre poste (Réglages → Postes), ou affectez ce vendeur à un autre poste');
    }
    $produits = !empty($e['peutGererProduits']) ? 1 : 0;
    $remises = !empty($e['peutFaireRemises']) ? 1 : 0;

    if ($existant) {
        requete('UPDATE utilisateurs SET nom = ?, telephone = ?, cle_telephone = ?, actif = ?, peut_gerer_produits = ?, peut_faire_remises = ?, poste_id = ?, modifie_le = ? WHERE id = ?', [
            $nom, $telephone, $cle, $actif ? 1 : 0, $produits, $remises, $posteId, maintenant(), $id,
        ]);
        if ($pin !== '') {
            requete('UPDATE utilisateurs SET pin_hash = ? WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), $id]);
            // Un gérant a le même code PIN dans tous ses commerces
            if ($existant['role'] === 'gerant') requete("UPDATE utilisateurs SET pin_hash = ? WHERE cle_telephone = ? AND role = 'gerant'", [password_hash($pin, PASSWORD_DEFAULT), $cle]);
        }
        // Compte désactivé ou code changé : ses appareils sont déconnectés
        if (!$actif || $pin !== '') requete('DELETE FROM jetons WHERE utilisateur_id = ?', [$id]);
        journaliser($moi['commerce_id'], $moi['id'], 'vendeur-modifie', ['vendeur' => $id, 'actif' => $actif]);
    } else {
        $id = nouvelId('u');
        requete('INSERT INTO utilisateurs (id, commerce_id, nom, telephone, cle_telephone, pin_hash, role, actif, peut_gerer_produits, peut_faire_remises, poste_id, cree_le, modifie_le)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            $id, $moi['commerce_id'], $nom, $telephone, $cle, password_hash($pin, PASSWORD_DEFAULT), 'vendeur', $actif ? 1 : 0, $produits, $remises, $posteId, maintenant(), maintenant(),
        ]);
        journaliser($moi['commerce_id'], $moi['id'], 'vendeur-cree', ['vendeur' => $id]);
        alerterEquipe('vendeur', 'Nouveau vendeur : ' . $nom, (string) (requete('SELECT nom FROM commerces WHERE id = ?', [$moi['commerce_id']])->fetch()['nom'] ?? ''));
    }
    repondre(['ok' => true, 'id' => $id, 'utilisateurs' => equipe($moi['commerce_id'])]);
}

// Poste existant du commerce (« principal » : le poste créé avec le commerce)
function posteValide(string $commerceId, string $posteId): string
{
    if ($posteId === '' || $posteId === 'principal') return 'principal';
    if (!requete("SELECT 1 FROM elements WHERE commerce_id = ? AND type = 'postes' AND id = ? AND supprime = 0", [$commerceId, $posteId])->fetch()) throw new ErreurApi('Poste introuvable : synchronisez puis réessayez');
    return $posteId;
}

// ---------- POST /api/mon-secret ----------
// { actuel, nouveau } : chacun change son propre secret depuis son profil. Gérant : mot de passe (8 caractères, une lettre et un chiffre) ;
// vendeur : code PIN à 4 chiffres. L'ancien secret est redemandé. Les autres appareils de la personne sont déconnectés (celui-ci reste ouvert).
function routeMonSecret(): never
{
    $moi = utilisateurConnecte();
    $e = entree();
    $actuel = (string) ($e['actuel'] ?? '');
    $nouveau = (string) ($e['nouveau'] ?? '');
    $cleBlocage = 'secret:' . $moi['id'];
    verifierBlocage($cleBlocage);
    if (!secretFournisPlausible($actuel) || !password_verify($actuel, (string) $moi['pin_hash'])) {
        if (noterEchec($cleBlocage)) throw new ErreurApi('Trop d’essais : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.', 429);
        throw new ErreurApi('Mot de passe actuel incorrect', 401);
    }
    effacerEchecs($cleBlocage);
    if ($moi['role'] === 'gerant') {
        if ($err = erreurMotDePasseGerant($nouveau)) throw new ErreurApi($err);
    } else {
        if ($err = erreurMotDePasseGerant($nouveau)) throw new ErreurApi($err);
        // Un vendeur ne doit pas avoir le secret du gérant (qui valide les annulations)
        foreach (requete("SELECT pin_hash FROM utilisateurs WHERE commerce_id = ? AND role = 'gerant'", [$moi['commerce_id']])->fetchAll() as $g) {
            if (password_verify($nouveau, $g['pin_hash'])) throw new ErreurApi('Choisissez un mot de passe différent de celui du gérant');
        }
    }
    if ($nouveau === $actuel) throw new ErreurApi('Le nouveau mot de passe doit être différent de l’ancien');
    $hash = password_hash($nouveau, PASSWORD_DEFAULT);
    if ($moi['role'] === 'gerant') {
        // Un gérant a le même mot de passe dans tous ses commerces ; ses autres appareils sont déconnectés
        requete("UPDATE utilisateurs SET pin_hash = ?, modifie_le = ? WHERE cle_telephone = ? AND role = 'gerant'", [$hash, maintenant(), $moi['cle_telephone']]);
        requete("DELETE FROM jetons WHERE jeton_hash <> ? AND utilisateur_id IN (SELECT id FROM utilisateurs WHERE cle_telephone = ? AND role = 'gerant')", [hash('sha256', (string) jetonRecu()), $moi['cle_telephone']]);
    } else {
        requete('UPDATE utilisateurs SET pin_hash = ?, modifie_le = ? WHERE id = ?', [$hash, maintenant(), $moi['id']]);
        requete('DELETE FROM jetons WHERE utilisateur_id = ? AND jeton_hash <> ?', [$moi['id'], hash('sha256', (string) jetonRecu())]);
    }
    journaliser($moi['commerce_id'], $moi['id'], 'secret-change', ['role' => $moi['role']]);
    repondre(['ok' => true]);
}

// ---------- POST /api/verifier-gerant ----------
function routeVerifierGerant(): never
{
    $moi = utilisateurConnecte();
    $pin = (string) (entree()['pin'] ?? '');
    $cleBlocage = 'gerant:' . $moi['commerce_id'];
    verifierBlocage($cleBlocage);
    foreach (requete("SELECT nom, pin_hash FROM utilisateurs WHERE commerce_id = ? AND role = 'gerant' AND actif = 1", [$moi['commerce_id']])->fetchAll() as $g) {
        if (secretFournisPlausible($pin) && password_verify($pin, $g['pin_hash'])) {
            effacerEchecs($cleBlocage);
            accorderAutorisation($moi);
            repondre(['ok' => true, 'gerant' => ['nom' => $g['nom']]]);
        }
    }
    if (noterEchec($cleBlocage)) throw new ErreurApi('Trop d’essais : réessayez dans ' . MINUTES_BLOCAGE . ' minutes.', 429);
    throw new ErreurApi('Mot de passe du gérant incorrect', 401);
}

// Le code du gérant vient d'être saisi sur l'appareil de cet utilisateur : il peut annuler des ventes pendant quelques heures
// (assez long pour qu'une annulation faite sans internet puisse encore être envoyée au retour de la connexion)
const HEURES_AUTORISATION = 6;
function accorderAutorisation(array $u): void
{
    $expire = maintenant(HEURES_AUTORISATION * 3600);
    if (requete('SELECT 1 FROM autorisations WHERE utilisateur_id = ?', [$u['id']])->fetch()) {
        requete('UPDATE autorisations SET expire_le = ?, commerce_id = ? WHERE utilisateur_id = ?', [$expire, $u['commerce_id'], $u['id']]);
    } else {
        requete('INSERT INTO autorisations (utilisateur_id, commerce_id, expire_le) VALUES (?, ?, ?)', [$u['id'], $u['commerce_id'], $expire]);
    }
}

function autorisationValide(array $u): bool
{
    $ligne = requete('SELECT expire_le FROM autorisations WHERE utilisateur_id = ? AND commerce_id = ?', [$u['id'], $u['commerce_id']])->fetch();
    return $ligne && $ligne['expire_le'] > maintenant();
}
