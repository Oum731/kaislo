<?php
// ------------------------------------------------------------
// AVIS SUR KAISLO ET SES SERVICES : tout compte (client, gérant, vendeur, livreur, commercial) peut noter Kaislo (1 à 5) et ses services,
// avec un commentaire facultatif. Un avis par personne et par service, modifiable. Les commentaires sont lus par l'équipe Kaislo.
//   GET  /api/avis-kaislo           mes avis : { service: { note, texte } }
//   POST /api/avis-kaislo           { service, note, texte? }
//   GET  /api/admin/avis-kaislo     moyennes par service et derniers avis (équipe Kaislo)
// ------------------------------------------------------------

const SERVICES_AVIS = ['kaislo' => 'L’application Kaislo', 'commandes' => 'Les commandes en ligne', 'livraison' => 'La livraison', 'support' => 'L’aide et le support'];

/** Qui parle ? Retourne [type, id] d'après le jeton (n'importe quel type de compte), sans prolonger la session. */
function acteurAvis(): array
{
    $jeton = jetonRecu();
    if (!$jeton) throw new ErreurApi('Connexion nécessaire', 401);
    $h = hash('sha256', $jeton);
    $u = requete('SELECT u.id, u.role FROM jetons j JOIN utilisateurs u ON u.id = j.utilisateur_id WHERE j.jeton_hash = ? AND j.expire_le >= ? AND u.actif = 1', [$h, maintenant()])->fetch();
    if ($u) return [$u['role'] === 'gerant' ? 'gerant' : 'vendeur', $u['id']];
    foreach ([['client', 'jetons_client', 'client_id'], ['livreur', 'jetons_livreurs', 'livreur_id'], ['commercial', 'jetons_commerciaux', 'commercial_id']] as [$type, $table, $col]) {
        $r = requete("SELECT $col AS id FROM $table WHERE jeton_hash = ? AND expire_le >= ?", [$h, maintenant()])->fetch();
        if ($r) return [$type, $r['id']];
    }
    throw new ErreurApi('Session expirée : reconnectez-vous', 401);
}

function routeAvisKaisloLire(): never
{
    [$type, $id] = acteurAvis();
    $mes = [];
    foreach (requete('SELECT service, note, texte FROM avis_kaislo WHERE auteur_type = ? AND auteur_id = ?', [$type, $id])->fetchAll() as $r) $mes[$r['service']] = ['note' => (int) $r['note'], 'texte' => (string) ($r['texte'] ?? '')];
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'mes' => $mes, 'services' => SERVICES_AVIS]);
}

function routeAvisKaisloEcrire(): never
{
    [$type, $id] = acteurAvis();
    $e = entree();
    $service = (string) ($e['service'] ?? '');
    if (!isset(SERVICES_AVIS[$service])) throw new ErreurApi('Service inconnu');
    $note = noteValide($e['note'] ?? null, SERVICES_AVIS[$service]);
    $texte = mb_substr(trim((string) ($e['texte'] ?? '')), 0, 500);
    $existe = requete('SELECT id FROM avis_kaislo WHERE auteur_type = ? AND auteur_id = ? AND service = ?', [$type, $id, $service])->fetch();
    if ($existe) requete('UPDATE avis_kaislo SET note = ?, texte = ?, modifie_le = ? WHERE id = ?', [$note, $texte, maintenant(), $existe['id']]);
    else requete('INSERT INTO avis_kaislo (id, auteur_type, auteur_id, service, note, texte, cree_le, modifie_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [nouvelId('ak'), $type, $id, $service, $note, $texte, maintenant(), maintenant()]);
    // Une note basse avec un commentaire mérite une réponse : l'équipe est prévenue
    if (!$existe && $note <= 2 && $texte !== '') {
        try { alerterEquipe('avis', 'Avis sur Kaislo : ' . $note . '/5 (' . $type . ')', mb_substr($texte, 0, 140)); } catch (Throwable) { /* l'avis est enregistré */ }
    }
    repondre(['ok' => true]);
}

function routeAdminAvisKaislo(): never
{
    adminConnecte();
    $moyennes = [];
    foreach (requete('SELECT service, COUNT(*) AS n, AVG(note) AS m FROM avis_kaislo GROUP BY service')->fetchAll() as $r) $moyennes[$r['service']] = ['nombre' => (int) $r['n'], 'moyenne' => round((float) $r['m'], 1)];
    $derniers = requete('SELECT auteur_type, service, note, texte, modifie_le FROM avis_kaislo ORDER BY modifie_le DESC LIMIT 100')->fetchAll();
    repondre(['ok' => true, 'services' => SERVICES_AVIS, 'moyennes' => $moyennes, 'avis' => array_map(fn ($r) => ['de' => $r['auteur_type'], 'service' => $r['service'], 'note' => (int) $r['note'], 'texte' => (string) ($r['texte'] ?? ''), 'le' => $r['modifie_le']], $derniers)]);
}

/** Moyenne publique de Kaislo (service « kaislo »), seulement à partir de 10 avis : sert aux données structurées du site. */
function noteKaisloPublique(): ?array
{
    $r = requete("SELECT COUNT(*) AS n, AVG(note) AS m FROM avis_kaislo WHERE service = 'kaislo'")->fetch();
    return (int) $r['n'] >= 10 ? ['moyenne' => round((float) $r['m'], 1), 'nombre' => (int) $r['n']] : null;
}
