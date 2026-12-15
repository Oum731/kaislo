<?php
// ------------------------------------------------------------
// ALERTES DE L'ÉQUIPE KAISLO : à chaque nouveau commerce, message d'un commerce, question d'un visiteur, avis ou commercial à valider,
// l'équipe reçoit un e-mail (EmailEquipe du .env) ET une notification sur les appareils où elle a activé les alertes
// (espace Kaislo Équipe → Accueil → « Alertes sur ce téléphone »). Les notifications réutilisent le push des commerçants (lib/push.php) :
// les appareils de l'équipe sont des abonnements dont commerce_id vaut ABONNES_EQUIPE.
//
//   GET  /api/admin/push              clé publique et nombre d'appareils de l'équipe
//   POST /api/admin/push/abonner      { endpoint, appareil }   (comme /api/push/abonner, pour un compte de l'équipe)
//   POST /api/admin/push/desabonner   { endpoint }
// ------------------------------------------------------------

const ABONNES_EQUIPE = 'amorac';

/** Appareils des comptes actifs de l'équipe qui ont activé les alertes. */
function appareilsEquipe(): array
{
    return requete('SELECT a.* FROM abonnements_push a JOIN admins d ON d.id = a.utilisateur_id WHERE a.commerce_id = ? AND d.actif = 1', [ABONNES_EQUIPE])->fetchAll();
}

/**
 * Prévient l'équipe : e-mail (si $sujet est donné) et notification sur ses appareils. Envoyés après la réponse : un échec ne gêne jamais l'action.
 * $type : 'inscription' | 'message' | 'visiteur' | 'avis' | 'commercial' (20 caractères au plus).
 */
function alerterEquipe(string $type, string $titre, string $texte, ?string $sujetEmail = null, ?string $corpsEmail = null, string $url = '/admin/'): void
{
    journalActivite($type, $titre, $texte);
    // Types mis en sourdine dans le .env (AlertesEquipeMuet=client,commande) : on les garde dans le journal, sans e-mail ni notification
    if (in_array($type, typesAlertesMuets(), true)) return;
    if ($sujetEmail !== null) envoyerEmail(lireFichierEnvCle('EmailEquipe') ?? 'contact@kaislo.com', $sujetEmail, (string) $corpsEmail);
    apresReponse(fn () => diffuserAlerteEquipe($type, $titre, $texte, $url));
}

/** Notification sur les appareils de l'équipe (web et application Android), tout de suite : sans e-mail ni journal. Jamais d'erreur visible. */
function diffuserAlerteEquipe(string $type, string $titre, string $texte, string $url = '/admin/'): void
{
    try {
        $appareils = appareilsEquipe();
        if ($appareils) diffuserPush($appareils, ABONNES_EQUIPE, $type, $titre, $texte, $url);
    } catch (Throwable) { /* l'alerte est un plus : jamais d'erreur visible */ }
    try { // application Android : vraie notification native (le navigateur de l'application ne reçoit pas les notifications web)
        $natifs = appareilsNatifsKaislo();
        if ($natifs) envoyerPushNatif($natifs, '', $type, $titre, $texte, $url, 'commandes');
    } catch (Throwable) { /* idem */ }
}

/** « 3 500 FCFA » pour les textes d'alerte. */
function formatMontantAlerte(float $m, string $devise): string
{
    return rtrim(rtrim(number_format($m, 2, ',', ' '), '0'), ',') . ' ' . $devise;
}

/** Types d'alertes sans e-mail ni notification (le journal les garde). */
function typesAlertesMuets(): array
{
    return array_values(array_filter(array_map('trim', explode(',', strtolower((string) (lireFichierEnvCle('AlertesEquipeMuet') ?? ''))))));
}

/** Écrit l'événement dans le journal d'activité (jamais d'erreur visible ; on garde 90 jours). */
function journalActivite(string $type, string $titre, string $texte): void
{
    try {
        requete('INSERT INTO activite_equipe (id, type, titre, texte, cree_le) VALUES (?, ?, ?, ?, ?)', [nouvelId('ae'), mb_substr($type, 0, 20), mb_substr($titre, 0, 200), mb_substr($texte, 0, 300), maintenant()]);
        if (random_int(1, 50) === 1) requete('DELETE FROM activite_equipe WHERE cree_le < ?', [maintenant(-90 * 86400)]);
    } catch (Throwable) { /* le journal est un plus */ }
}

/** GET /api/admin/activite[?type=] : derniers événements (inscriptions, premières commandes, avis…) pour suivre l'évolution de Kaislo. */
function routeAdminActivite(): never
{
    adminConnecte();
    $type = trim((string) ($_GET['type'] ?? ''));
    $lignes = $type !== ''
        ? requete('SELECT type, titre, texte, cree_le FROM activite_equipe WHERE type = ? ORDER BY cree_le DESC LIMIT 200', [$type])->fetchAll()
        : requete('SELECT type, titre, texte, cree_le FROM activite_equipe ORDER BY cree_le DESC LIMIT 200')->fetchAll();
    $depuis = maintenant(-7 * 86400);
    $parType = [];
    foreach (requete('SELECT type, COUNT(*) AS n FROM activite_equipe WHERE cree_le >= ? GROUP BY type', [$depuis])->fetchAll() as $r) $parType[$r['type']] = (int) $r['n'];
    header('Cache-Control: private, no-store');
    repondre(['ok' => true, 'evenements' => array_map(fn ($r) => ['type' => $r['type'], 'titre' => $r['titre'], 'texte' => (string) $r['texte'], 'le' => $r['cree_le']], $lignes), 'parType7j' => $parType]);
}

function lienAdmin(): string
{
    return 'https://' . (domaineSite() ?: 'kaislo.com') . '/admin/';
}

function routeAdminPushEtat(): never
{
    adminConnecte();
    $cle = null;
    try { $cle = cleVapid()['publique']; } catch (Throwable) { /* pas de clé : notifications indisponibles */ }
    repondre(['ok' => true, 'clePublique' => $cle, 'appareils' => count(appareilsEquipe())]);
}

function routeAdminPushAbonner(): never
{
    $admin = adminConnecte();
    $e = entree();
    $endpoint = (string) ($e['endpoint'] ?? '');
    if (!adressePushAutorisee($endpoint)) throw new ErreurApi('Ce navigateur n’est pas pris en charge pour les notifications');
    $hash = hash('sha256', $endpoint);
    $appareil = mb_substr((string) ($e['appareil'] ?? ''), 0, 200);
    $existant = requete('SELECT id FROM abonnements_push WHERE endpoint_hash = ?', [$hash])->fetch();
    if ($existant) {
        requete('UPDATE abonnements_push SET commerce_id = ?, utilisateur_id = ?, appareil = ?, vu_le = ?, echecs = 0 WHERE id = ?', [ABONNES_EQUIPE, $admin['id'], $appareil, maintenant(), $existant['id']]);
    } else {
        $nb = (int) requete('SELECT COUNT(*) AS n FROM abonnements_push WHERE utilisateur_id = ?', [$admin['id']])->fetch()['n'];
        if ($nb >= 10) throw new ErreurApi('Trop d’appareils : désactivez les alertes sur un ancien appareil', 400);
        requete('INSERT INTO abonnements_push (id, commerce_id, utilisateur_id, endpoint_hash, endpoint, appareil, cree_le, vu_le, echecs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)', [
            nouvelId('ap'), ABONNES_EQUIPE, $admin['id'], $hash, $endpoint, $appareil, maintenant(), maintenant(),
        ]);
    }
    repondre(['ok' => true]);
}

function routeAdminPushDesabonner(): never
{
    $admin = adminConnecte();
    $endpoint = (string) (entree()['endpoint'] ?? '');
    requete('DELETE FROM abonnements_push WHERE endpoint_hash = ? AND utilisateur_id = ?', [hash('sha256', $endpoint), $admin['id']]);
    repondre(['ok' => true]);
}
