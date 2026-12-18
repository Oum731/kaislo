<?php
declare(strict_types=1);

// ------------------------------------------------------------
// PROFIL : chaque personne connectée (gérant ou vendeur) modifie ses propres informations, si elle le souhaite.
//   POST /api/moi/profil   { nom?, email? }   → { ok, utilisateur }
// Le numéro de téléphone sert à se connecter : il ne se change pas ici (il faut passer par l'équipe Kaislo).
// Les autres rôles ont leur propre route : commerciaux (/commercial/profil), livreurs (/livreur/profil).
// ------------------------------------------------------------

/** Valide un e-mail facultatif : '' (vide, pour l'effacer) ou une adresse correcte. */
function emailProfil(mixed $valeur): string
{
    $e = trim((string) $valeur);
    if ($e === '') return '';
    if (mb_strlen($e) > 120 || !filter_var($e, FILTER_VALIDATE_EMAIL)) throw new ErreurApi('Adresse e-mail incorrecte');
    return $e;
}

function routeMoiProfil(): never
{
    $u = utilisateurConnecte();
    $e = entree();
    $champs = [];
    if (array_key_exists('nom', $e)) $champs['nom'] = texte($e, 'nom', 'le nom', true, 120, 'personne');
    if (array_key_exists('email', $e)) $champs['email'] = emailProfil($e['email']);
    if (!$champs) throw new ErreurApi('Rien à modifier');
    $sets = []; $valeurs = [];
    foreach ($champs as $cle => $valeur) { $sets[] = "$cle = ?"; $valeurs[] = $valeur; }
    $sets[] = 'modifie_le = ?'; $valeurs[] = maintenant(); $valeurs[] = $u['id'];
    requete('UPDATE utilisateurs SET ' . implode(', ', $sets) . ' WHERE id = ?', $valeurs);
    journaliser($u['commerce_id'], $u['id'], 'profil-modifie', ['champs' => array_keys($champs)]);
    $moi = requete('SELECT * FROM utilisateurs WHERE id = ?', [$u['id']])->fetch();
    repondre(['ok' => true, 'utilisateur' => versUtilisateur($moi)]);
}

// POST /api/commercial/profil { nom?, email?, ville?, quartier? } : le commercial modifie ses informations (numéro, code et taux : par l'équipe)
function routeCommercialProfil(): never
{
    $c = commercialConnecte();
    $e = entree();
    $champs = [];
    if (array_key_exists('nom', $e)) $champs['nom'] = texte($e, 'nom', 'le nom', true, 120, 'personne');
    if (array_key_exists('email', $e)) $champs['email'] = emailProfil($e['email']);
    if (array_key_exists('ville', $e)) $champs['ville'] = texte($e, 'ville', 'la ville', false, 80);
    if (array_key_exists('quartier', $e)) $champs['quartier'] = texte($e, 'quartier', 'le quartier', false, 80);
    if (!$champs) throw new ErreurApi('Rien à modifier');
    $sets = []; $valeurs = [];
    foreach ($champs as $cle => $valeur) { $sets[] = "$cle = ?"; $valeurs[] = $valeur; }
    $valeurs[] = $c['id'];
    requete('UPDATE commerciaux SET ' . implode(', ', $sets) . ' WHERE id = ?', $valeurs);
    $a = requete('SELECT * FROM commerciaux WHERE id = ?', [$c['id']])->fetch();
    $infos = versCommercial($a);
    unset($infos['notes']);
    repondre(['ok' => true, 'commercial' => $infos]);
}

// POST /api/livreur/profil { nom?, email? } : le livreur modifie ses informations (le numéro sert à se connecter : par le restaurant)
function routeLivreurProfil(): never
{
    $l = livreurConnecte();
    $e = entree();
    $champs = [];
    if (array_key_exists('nom', $e)) $champs['nom'] = texte($e, 'nom', 'le nom', true, 120, 'personne');
    if (array_key_exists('email', $e)) $champs['email'] = emailProfil($e['email']);
    if (!$champs) throw new ErreurApi('Rien à modifier');
    $sets = []; $valeurs = [];
    foreach ($champs as $cle => $valeur) { $sets[] = "$cle = ?"; $valeurs[] = $valeur; }
    $valeurs[] = $l['id'];
    requete('UPDATE livreurs SET ' . implode(', ', $sets) . ' WHERE id = ?', $valeurs);
    $a = requete('SELECT * FROM livreurs WHERE id = ?', [$l['id']])->fetch();
    repondre(['ok' => true, 'livreur' => ['id' => $a['id'], 'nom' => $a['nom'], 'telephone' => $a['telephone'], 'email' => (string) ($a['email'] ?? ''), 'enService' => (bool) $a['en_service']]]);
}

// POST /api/admin/profil { nom?, motDePasseActuel?, nouveauMotDePasse? } : un membre de l'équipe modifie son nom et son mot de passe (l'e-mail sert à se connecter)
function routeAdminProfil(): never
{
    $a = adminConnecte();
    $e = entree();
    $champs = [];
    if (array_key_exists('nom', $e)) $champs['nom'] = texte($e, 'nom', 'le nom', true, 120, 'personne');
    $nouveau = (string) ($e['nouveauMotDePasse'] ?? '');
    if ($nouveau !== '') {
        verifierBlocage('admin-profil|' . $a['id']);
        $ligne = requete('SELECT mdp_hash FROM admins WHERE id = ?', [$a['id']])->fetch();
        if (!$ligne || !password_verify((string) ($e['motDePasseActuel'] ?? ''), (string) $ligne['mdp_hash'])) {
            noterEchec('admin-profil|' . $a['id'], 8);
            throw new ErreurApi('Mot de passe actuel incorrect', 403);
        }
        effacerEchecs('admin-profil|' . $a['id']);
        if ($err = erreurMotDePasseGerant($nouveau)) throw new ErreurApi($err);
        if ($nouveau === (string) $e['motDePasseActuel']) throw new ErreurApi('Le nouveau mot de passe doit être différent de l’ancien');
        $champs['mdp_hash'] = password_hash($nouveau, PASSWORD_DEFAULT);
    }
    if (!$champs) throw new ErreurApi('Rien à modifier');
    $sets = []; $valeurs = [];
    foreach ($champs as $cle => $valeur) { $sets[] = "$cle = ?"; $valeurs[] = $valeur; }
    $valeurs[] = $a['id'];
    requete('UPDATE admins SET ' . implode(', ', $sets) . ' WHERE id = ?', $valeurs);
    if (isset($champs['mdp_hash'])) { // autres appareils déconnectés, celui-ci reste connecté
        requete('DELETE FROM jetons_admin WHERE admin_id = ? AND jeton_hash <> ?', [$a['id'], hash('sha256', (string) jetonRecu())]);
    }
    $moi = requete('SELECT * FROM admins WHERE id = ?', [$a['id']])->fetch();
    unset($moi['mdp_hash']);
    repondre(['ok' => true, 'admin' => versAdmin($moi)]);
}
