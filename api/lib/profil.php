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
