<?php
// ------------------------------------------------------------
// PAIEMENT EN LIGNE : prestataire Flutterwave (Mobile Money, cartes). INACTIF tant que le .env ne le demande pas.
// Kaislo ne touche jamais l'argent : Flutterwave encaisse, partage selon le sous-compte du commerce (la commission Kaislo reste chez Flutterwave
// et est versée sur le compte de l'entreprise) et reverse au commerçant.
//
// Activer (sur le serveur, jamais dans le dépôt) dans le .env au-dessus de public_html :
//   LivraisonOptions=…,paiement      PaiementEnLigne=flutterwave      PaiementCommission=<% retenu par Kaislo>
//   FlutterwaveSecret=<clé secrète>  FlutterwaveHash=<« secret hash » saisi dans le tableau de bord Flutterwave>
//   FlutterwaveBase=<facultatif, https://api.flutterwave.com/v3 par défaut>
// Dans Flutterwave : adresse du webhook = https://kaislo.com/api/paiement/flutterwave
// Chaque commerce reçoit son identifiant de sous-compte (équipe : POST /api/admin/paiement-sous-compte) ; sans lui, tout reste sur le compte Kaislo.
//
// Le webhook n'est jamais cru sur parole : l'en-tête « verif-hash » est comparé au secret, puis la transaction est revérifiée auprès de Flutterwave
// (statut, référence, montant, devise) avant de marquer la commande payée.
// ------------------------------------------------------------

final class PasserelleFlutterwave implements InterfacePasserelle
{
    public static function configuree(): bool
    {
        return strlen((string) (lireFichierEnvCle('FlutterwaveSecret') ?? '')) >= 12 && strlen((string) (lireFichierEnvCle('FlutterwaveHash') ?? '')) >= 12;
    }

    private static function base(): string
    {
        $b = trim((string) (lireFichierEnvCle('FlutterwaveBase') ?? ''));
        return rtrim($b !== '' ? $b : 'https://api.flutterwave.com/v3', '/');
    }

    /** Code devise Flutterwave d'une devise Kaislo ; null si non prise en charge. */
    public static function devise(string $devise): ?string
    {
        $d = strtoupper(trim($devise));
        return match ($d) { 'FCFA', 'XOF', 'CFA' => 'XOF', 'XAF' => 'XAF', 'MAD', 'EUR', 'USD', 'GHS', 'NGN', 'KES', 'UGX', 'RWF', 'TZS', 'ZAR', 'GBP' => $d, default => null };
    }

    /** Appel à l'API : le contenu décodé de la réponse, ou null en cas d'échec. */
    public static function appeler(string $methode, string $chemin, ?array $corps = null): ?array
    {
        $ctx = stream_context_create(['http' => [
            'method' => $methode, 'timeout' => 15, 'ignore_errors' => true,
            'header' => "Authorization: Bearer " . lireFichierEnvCle('FlutterwaveSecret') . "\r\nContent-Type: application/json\r\nAccept: application/json\r\n",
            'content' => $corps === null ? '' : json_encode($corps),
        ]]);
        $r = @file_get_contents(self::base() . $chemin, false, $ctx);
        $j = is_string($r) ? json_decode($r, true) : null;
        return is_array($j) ? $j : null;
    }

    public function creerSession(array $commande, string $retour): array
    {
        $devise = self::devise((string) $commande['devise']) ?? throw new ErreurApi('Cette devise n’est pas acceptée pour le paiement en ligne', 400);
        $ref = 'kfw_' . bin2hex(random_bytes(8));
        $corps = [
            'tx_ref' => $ref, 'amount' => (float) $commande['total'], 'currency' => $devise, 'redirect_url' => $retour,
            'customer' => ['email' => 'client@kaislo.com', 'name' => (string) $commande['client']['nom'], 'phonenumber' => (string) $commande['client']['telephone']],
            'customizations' => ['title' => mb_substr((string) $commande['boutique'], 0, 60), 'description' => 'Commande n° ' . (int) $commande['numero']],
            'meta' => ['commande' => (int) $commande['numero']],
        ];
        $sous = (string) (requete('SELECT paiement_sous_compte FROM commerces WHERE id = ?', [$commande['commerceId'] ?? ''])->fetch()['paiement_sous_compte'] ?? '');
        if ($sous !== '') {
            // Part de Kaislo = commission ; le reste va au sous-compte du commerce (Flutterwave reverse lui-même)
            $pourcent = max(0.0, min(30.0, (float) str_replace(',', '.', (string) (lireFichierEnvCle('PaiementCommission') ?? '0'))));
            $corps['subaccounts'] = [['id' => $sous, 'transaction_split_ratio' => 1, 'transaction_charge_type' => 'percentage', 'transaction_charge' => round($pourcent / 100, 4)]];
        }
        $r = self::appeler('POST', '/payments', $corps);
        $lien = $r['data']['link'] ?? null;
        if (($r['status'] ?? '') !== 'success' || !is_string($lien) || !preg_match('#^https://#', $lien)) {
            journaliser(null, null, 'paiement-flutterwave-erreur', ['numero' => (int) $commande['numero']]);
            throw new ErreurApi('Le paiement en ligne est momentanément indisponible, réessayez ou payez à la livraison', 502);
        }
        return [$ref, $lien];
    }

    /** Les notifications de Flutterwave n'ont pas la forme générique : voir routePaiementFlutterwave(). */
    public function signatureValide(string $ref, string $statut, string $signature): bool
    {
        return false;
    }

    public function rembourser(string $ref, float $montant): bool
    {
        $id = (int) (explode('|', $ref)[1] ?? 0);
        if ($id <= 0) return false;
        $r = self::appeler('POST', '/transactions/' . $id . '/refund', ['amount' => $montant]);
        return ($r['status'] ?? '') === 'success';
    }
}

// POST /api/paiement/flutterwave : webhook de Flutterwave (en-tête « verif-hash »)
function routePaiementFlutterwave(): never
{
    $p = passerelle();
    if (!$p instanceof PasserelleFlutterwave) throw new ErreurApi('Introuvable', 404);
    $cleIp = 'paiement-flutterwave:' . adresseIp();
    verifierBlocage($cleIp);
    $recu = (string) ($_SERVER['HTTP_VERIF_HASH'] ?? '');
    if (!hash_equals((string) lireFichierEnvCle('FlutterwaveHash'), $recu)) {
        if (noterEchec($cleIp, 20)) throw new ErreurApi('Trop de demandes', 429);
        throw new ErreurApi('Notification refusée', 403);
    }
    $e = entree();
    $d = is_array($e['data'] ?? null) ? $e['data'] : [];
    $id = (int) ($d['id'] ?? 0);
    $txRef = (string) ($d['tx_ref'] ?? '');
    if (!preg_match('/^kfw_[a-f0-9]{16}$/', $txRef) || $id <= 0) repondre(['ok' => true]); // autre événement : rien à faire
    $l = requete('SELECT * FROM commandes_en_ligne WHERE paiement_ref = ? OR paiement_ref LIKE ?', [$txRef, $txRef . '|%'])->fetch();
    if (!$l) throw new ErreurApi('Paiement inconnu', 404);
    if (in_array($l['paiement_statut'], ['paye', 'a_rembourser', 'rembourse'], true)) repondre(['ok' => true]); // déjà traité
    // On ne se fie pas au contenu du webhook : on interroge Flutterwave
    $v = PasserelleFlutterwave::appeler('GET', '/transactions/' . $id . '/verify');
    $t = is_array($v['data'] ?? null) ? $v['data'] : [];
    if (($v['status'] ?? '') !== 'success' || ($t['tx_ref'] ?? '') !== $txRef) throw new ErreurApi('Transaction non vérifiée', 502);
    $statut = (string) ($t['status'] ?? '');
    if ($statut === 'successful') {
        $devise = PasserelleFlutterwave::devise((string) $l['devise']);
        if ((float) ($t['amount'] ?? 0) + 0.005 < (float) $l['total'] || ($t['currency'] ?? '') !== $devise) {
            journaliser($l['commerce_id'], null, 'paiement-flutterwave-montant', ['numero' => (int) $l['numero']]);
            throw new ErreurApi('Montant ou devise différents de la commande', 409);
        }
        requete('UPDATE commandes_en_ligne SET paiement_ref = ? WHERE id = ?', [$txRef . '|' . $id, $l['id']]);
        paiementConfirme($l);
    } elseif ($statut === 'failed' && $l['paiement_statut'] === 'a_payer') {
        requete("UPDATE commandes_en_ligne SET paiement_statut = 'echoue', modifie_le = ? WHERE id = ?", [maintenant(), $l['id']]);
    }
    effacerEchecs($cleIp);
    repondre(['ok' => true]);
}

// POST /api/admin/paiement-sous-compte { commerceId, sousCompte } : l'équipe enregistre le sous-compte Flutterwave d'un commerce (vide = retire)
function routeAdminSousCompte(): never
{
    adminConnecte();
    $e = entree();
    $id = (string) ($e['commerceId'] ?? '');
    $sous = trim((string) ($e['sousCompte'] ?? ''));
    if ($sous !== '' && !preg_match('/^[A-Za-z0-9_\-]{4,60}$/', $sous)) throw new ErreurApi('Identifiant de sous-compte invalide');
    $c = requete('SELECT id FROM commerces WHERE id = ?', [$id])->fetch();
    if (!$c) throw new ErreurApi('Commerce introuvable', 404);
    requete('UPDATE commerces SET paiement_sous_compte = ?, modifie_le = ? WHERE id = ?', [$sous === '' ? null : $sous, maintenant(), $id]);
    journaliser($id, null, 'paiement-sous-compte', ['defini' => $sous !== '']);
    repondre(['ok' => true]);
}
