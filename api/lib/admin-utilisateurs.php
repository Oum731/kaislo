<?php
// ------------------------------------------------------------
// LISTE COMPLÈTE DES UTILISATEURS (espace équipe Kaislo)
//   GET  /api/admin/utilisateurs?type=&q=   comptes clients, gérants, vendeurs, livreurs, commerciaux
//   POST /api/admin/utilisateurs { type, id, actif }   active ou désactive un vendeur, un livreur ou un commercial (administrateur)
// Un gérant se gère par la suspension de son commerce (écran Commerces), pas ici.
// ------------------------------------------------------------

const TYPES_UTILISATEURS = ['client', 'gerant', 'vendeur', 'livreur', 'commercial'];

function routeAdminUtilisateurs(): never
{
    adminConnecte();
    $type = (string) ($_GET['type'] ?? '');
    if ($type !== '' && !in_array($type, TYPES_UTILISATEURS, true)) throw new ErreurApi('Type inconnu');
    $q = trim((string) ($_GET['q'] ?? ''));
    $mots = $q === '' ? null : '%' . strtolower($q) . '%';
    $filtre = fn (string $colonnes) => $mots === null ? ['', []] : [' AND (' . implode(' OR ', array_map(fn ($c) => "LOWER($c) LIKE ?", explode(',', $colonnes))) . ')', array_fill(0, count(explode(',', $colonnes)), $mots)];
    $liste = [];
    $max = 150;
    if ($type === '' || $type === 'client') {
        [$sql, $p] = $filtre('nom,telephone');
        foreach (requete('SELECT id, nom, telephone, pays, cree_le, derniere_le, role_souhaite, role_traite_le FROM clients WHERE 1 = 1' . $sql . ' ORDER BY cree_le DESC LIMIT ' . $max, $p)->fetchAll() as $r) {
            $liste[] = ['type' => 'client', 'id' => $r['id'], 'nom' => (string) $r['nom'], 'telephone' => (string) $r['telephone'], 'pays' => (string) $r['pays'], 'creeLe' => $r['cree_le'], 'vuLe' => $r['derniere_le'],
                'actif' => true, 'detail' => !empty($r['role_souhaite']) ? 'Demande : ' . $r['role_souhaite'] . (!empty($r['role_traite_le']) ? ' (traitée)' : ' (en attente)') : '', 'gerable' => false, 'demandeRole' => !empty($r['role_souhaite'])];
        }
    }
    if ($type === '' || $type === 'gerant' || $type === 'vendeur') {
        [$sql, $p] = $filtre('u.nom,u.telephone,c.nom');
        $roles = $type === 'gerant' ? "u.role = 'gerant'" : ($type === 'vendeur' ? "u.role = 'vendeur'" : "u.role IN ('gerant', 'vendeur')");
        foreach (requete("SELECT u.id, u.nom, u.telephone, u.role, u.actif, u.cree_le, c.nom AS commerce, c.pays FROM utilisateurs u JOIN commerces c ON c.id = u.commerce_id WHERE $roles" . $sql . ' ORDER BY u.cree_le DESC LIMIT ' . $max, $p)->fetchAll() as $r) {
            $liste[] = ['type' => $r['role'], 'id' => $r['id'], 'nom' => (string) $r['nom'], 'telephone' => (string) $r['telephone'], 'pays' => (string) $r['pays'], 'creeLe' => $r['cree_le'], 'vuLe' => null,
                'actif' => (int) $r['actif'] === 1, 'detail' => (string) $r['commerce'], 'gerable' => $r['role'] === 'vendeur', 'demandeRole' => false];
        }
    }
    if ($type === '' || $type === 'livreur') {
        [$sql, $p] = $filtre('l.nom,l.telephone,c.nom');
        foreach (requete('SELECT l.id, l.nom, l.telephone, l.actif, l.cree_le, l.vu_le, l.commerce_id, c.nom AS commerce, c.pays FROM livreurs l LEFT JOIN commerces c ON c.id = l.commerce_id WHERE 1 = 1' . $sql . ' ORDER BY l.cree_le DESC LIMIT ' . $max, $p)->fetchAll() as $r) {
            $liste[] = ['type' => 'livreur', 'id' => $r['id'], 'nom' => (string) $r['nom'], 'telephone' => (string) $r['telephone'], 'pays' => (string) ($r['pays'] ?? ''), 'creeLe' => $r['cree_le'], 'vuLe' => $r['vu_le'],
                'actif' => (int) $r['actif'] === 1, 'detail' => $r['commerce_id'] ? (string) $r['commerce'] : 'Indépendant (réseau Kaislo)', 'gerable' => true, 'demandeRole' => false];
        }
    }
    if ($type === '' || $type === 'commercial') {
        [$sql, $p] = $filtre('nom,telephone,ville');
        foreach (requete('SELECT id, nom, telephone, pays, ville, actif, cree_le, vu_le, valide_le FROM commerciaux WHERE 1 = 1' . $sql . ' ORDER BY cree_le DESC LIMIT ' . $max, $p)->fetchAll() as $r) {
            $liste[] = ['type' => 'commercial', 'id' => $r['id'], 'nom' => (string) $r['nom'], 'telephone' => (string) $r['telephone'], 'pays' => (string) $r['pays'], 'creeLe' => $r['cree_le'], 'vuLe' => $r['vu_le'],
                'actif' => (int) $r['actif'] === 1, 'detail' => trim((string) $r['ville']) . (empty($r['valide_le']) ? ' · inscription à valider' : ''), 'gerable' => !empty($r['valide_le']), 'demandeRole' => false];
        }
    }
    usort($liste, fn ($a, $b) => strcmp((string) $b['creeLe'], (string) $a['creeLe']));
    $total = [];
    foreach (['client' => 'SELECT COUNT(*) AS n FROM clients', 'gerant' => "SELECT COUNT(*) AS n FROM utilisateurs WHERE role = 'gerant'", 'vendeur' => "SELECT COUNT(*) AS n FROM utilisateurs WHERE role = 'vendeur'",
        'livreur' => 'SELECT COUNT(*) AS n FROM livreurs', 'commercial' => 'SELECT COUNT(*) AS n FROM commerciaux'] as $t => $sql) $total[$t] = (int) requete($sql)->fetch()['n'];
    repondre(['ok' => true, 'utilisateurs' => array_slice($liste, 0, 300), 'totaux' => $total]);
}

function routeAdminUtilisateursAgir(): never
{
    $admin = adminConnecte(true);
    $e = entree();
    $type = (string) ($e['type'] ?? '');
    $id = (string) ($e['id'] ?? '');
    $actif = !empty($e['actif']) ? 1 : 0;
    $table = ['vendeur' => 'utilisateurs', 'livreur' => 'livreurs', 'commercial' => 'commerciaux'][$type] ?? throw new ErreurApi('Ce type de compte ne se gère pas ici');
    $ligne = requete("SELECT * FROM $table WHERE id = ?" . ($type === 'vendeur' ? " AND role = 'vendeur'" : ''), [$id])->fetch();
    if (!$ligne) throw new ErreurApi('Compte introuvable', 404);
    requete("UPDATE $table SET actif = ? WHERE id = ?", [$actif, $id]);
    // Un compte désactivé ne garde pas de session ouverte
    if (!$actif) {
        [$tj, $cj] = ['vendeur' => ['jetons', 'utilisateur_id'], 'livreur' => ['jetons_livreurs', 'livreur_id'], 'commercial' => ['jetons_commerciaux', 'commercial_id']][$type];
        requete("DELETE FROM $tj WHERE $cj = ?", [$id]);
    }
    journaliser($ligne['commerce_id'] ?? null, $admin['id'], $actif ? 'compte-active' : 'compte-desactive', ['type' => $type, 'id' => $id]);
    repondre(['ok' => true]);
}
