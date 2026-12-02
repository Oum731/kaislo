<?php
// ------------------------------------------------------------
// SERVEUR MCP (Model Context Protocol) en lecture seule, pour les agents : POST /api/mcp (JSON-RPC 2.0, transport « streamable HTTP » sans flux).
// Il ne donne que ce qui est déjà public sur les pages « Découvrir » : boutiques (nom, type, quartier) et prix des articles par ville, jamais un numéro,
// une adresse précise ou une donnée de client. Carte du serveur : /.well-known/mcp/server-card.json (public/.well-known/mcp/server-card.json).
// Outils : rechercher_boutiques · rechercher_produits · infos_kaislo.
// ------------------------------------------------------------

const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_RESULTATS_MAX = 20;

function mcpOutils(): array
{
    $pays = ['type' => 'string', 'description' => 'Code pays à 2 lettres (MA, CI, SN, FR…). Par défaut : MA.'];
    $ville = ['type' => 'string', 'description' => 'Nom de la ville (ex : Casablanca). Facultatif.'];
    $lecture = ['readOnlyHint' => true, 'destructiveHint' => false, 'idempotentHint' => true, 'openWorldHint' => false];
    return [
        ['name' => 'rechercher_boutiques', 'title' => 'Rechercher des boutiques', 'description' => 'Liste les boutiques publiées sur Kaislo (nom, type de commerce, quartier, nombre d’articles) pour un pays et, si voulu, une ville.',
            'inputSchema' => ['type' => 'object', 'properties' => ['pays' => $pays, 'ville' => $ville], 'additionalProperties' => false], 'annotations' => $lecture],
        ['name' => 'rechercher_produits', 'title' => 'Rechercher un produit ou un plat', 'description' => 'Cherche un produit, un plat ou une marque dans les boutiques publiées : renvoie, par ville, les boutiques qui le vendent et leurs prix.',
            'inputSchema' => ['type' => 'object', 'properties' => ['produit' => ['type' => 'string', 'description' => 'Texte à chercher (ex : poulet braisé).'], 'pays' => $pays, 'ville' => $ville], 'required' => ['produit'], 'additionalProperties' => false], 'annotations' => $lecture],
        ['name' => 'infos_kaislo', 'title' => 'Informations sur Kaislo', 'description' => 'Ce qu’est Kaislo, qui l’édite, comment le contacter et où trouver les pages principales.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass(), 'additionalProperties' => false], 'annotations' => $lecture],
    ];
}

function mcpTexte(string $texte, bool $erreur = false): array
{
    return ['content' => [['type' => 'text', 'text' => $texte]], 'isError' => $erreur];
}

/** Exécute un outil : renvoie le résultat MCP (contenu texte JSON). */
function mcpAppeler(string $nom, array $a): array
{
    $json = fn (array $x) => json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($nom === 'infos_kaislo') {
        return mcpTexte($json([
            'nom' => 'Kaislo', 'description' => 'Caisse et gestion de stock qui marchent sans internet pour les commerçants, et boutiques, produits et plats à découvrir près de chez soi pour les clients, avec commande en retrait ou en livraison. Chaque boutique est tenue par un commerçant indépendant ; Kaislo n’encaisse pas l’argent des clients.',
            'editeur' => 'Amorac SARL AU, 5 Rue Ennoussour, RDC, 20250 Casablanca, Maroc', 'contact' => ['email' => 'contact@kaislo.com', 'whatsapp' => '+212649318408'],
            'pages' => ['accueil' => 'https://kaislo.com/', 'vendeurs' => 'https://kaislo.com/vendeurs/', 'tarifs' => 'https://kaislo.com/tarifs/', 'a_propos' => 'https://kaislo.com/a-propos/', 'contact' => 'https://kaislo.com/contact/', 'llms' => 'https://kaislo.com/llms.txt'],
        ]));
    }
    if (!in_array($nom, ['rechercher_boutiques', 'rechercher_produits'], true)) throw new ErreurApi('Outil inconnu', 404);
    $pays = strtoupper(trim((string) ($a['pays'] ?? 'MA')));
    if (!preg_match('/^[A-Z]{2}$/', $pays)) return mcpTexte('Le pays doit être un code à 2 lettres (MA, CI, SN, FR…).', true);
    $villeDemandee = slugSeo((string) ($a['ville'] ?? ''));
    $produit = $nom === 'rechercher_produits' ? slugSeo((string) ($a['produit'] ?? '')) : '';
    if ($nom === 'rechercher_produits' && mb_strlen($produit) < 2) return mcpTexte('Indiquez le produit ou le plat à chercher.', true);
    $villes = indexDecouvrir()[$pays] ?? [];
    $sortie = [];
    foreach ($villes as $slug => $v) {
        if ($villeDemandee !== '' && $slug !== $villeDemandee) continue;
        if ($nom === 'rechercher_boutiques') {
            $sortie[] = ['ville' => $v['nom'], 'page' => 'https://kaislo.com/decouvrir/' . strtolower($pays) . '/' . $slug . '/', 'boutiques' => array_slice($v['boutiques'] ?? [], 0, MCP_RESULTATS_MAX)];
            continue;
        }
        $trouves = [];
        foreach ($v['produits'] ?? [] as $pSlug => $p) {
            if (!str_contains($pSlug, $produit)) continue;
            $trouves[] = ['produit' => $p['nom'], 'page' => 'https://kaislo.com/decouvrir/' . strtolower($pays) . '/' . $slug . '/' . $pSlug . '/', 'offres' => array_slice($p['offres'], 0, MCP_RESULTATS_MAX)];
        }
        if ($trouves) $sortie[] = ['ville' => $v['nom'], 'resultats' => array_slice($trouves, 0, MCP_RESULTATS_MAX)];
    }
    if (!$sortie) return mcpTexte('Aucun résultat pour cette recherche. Les boutiques apparaissent quand elles publient des articles en ligne.');
    return mcpTexte($json(['pays' => $pays, 'villes' => array_slice($sortie, 0, MCP_RESULTATS_MAX)]));
}

function mcpReponse(mixed $id, array|object $resultat): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'result' => $resultat];
}

function mcpErreur(mixed $id, int $code, string $message): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]];
}

/** Traite un message JSON-RPC ; renvoie la réponse, ou null pour une notification. */
function mcpTraiter(mixed $m): ?array
{
    if (!is_array($m) || ($m['jsonrpc'] ?? '') !== '2.0' || !isset($m['method']) || !is_string($m['method'])) return mcpErreur($m['id'] ?? null, -32600, 'Requête invalide');
    $id = $m['id'] ?? null;
    $notification = !array_key_exists('id', $m);
    $p = is_array($m['params'] ?? null) ? $m['params'] : [];
    switch ($m['method']) {
        case 'initialize':
            $demande = (string) ($p['protocolVersion'] ?? '');
            return mcpReponse($id, [
                'protocolVersion' => in_array($demande, MCP_VERSIONS, true) ? $demande : MCP_VERSIONS[0],
                'capabilities' => ['tools' => ['listChanged' => false]],
                'serverInfo' => ['name' => 'kaislo', 'title' => 'Kaislo', 'version' => '1.0.0'],
                'instructions' => 'Serveur en lecture seule : boutiques et produits publiés sur Kaislo, par pays et par ville. Aucune donnée privée.',
            ]);
        case 'ping': return mcpReponse($id, new stdClass());
        case 'tools/list': return mcpReponse($id, ['tools' => mcpOutils()]);
        case 'tools/call':
            try {
                return mcpReponse($id, mcpAppeler((string) ($p['name'] ?? ''), is_array($p['arguments'] ?? null) ? $p['arguments'] : []));
            } catch (ErreurApi $e) {
                return mcpErreur($id, -32602, $e->getMessage());
            }
        default:
            if ($notification || str_starts_with($m['method'], 'notifications/')) return null;
            return mcpErreur($id, -32601, 'Méthode inconnue');
    }
}

function mcpEntetes(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *'); // données publiques, lecture seule
    header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version');
}

// POST /api/mcp
function routeMcp(): never
{
    mcpEntetes();
    $cle = 'mcp:' . adresseIp();
    verifierBlocage($cle);
    if (noterEchec($cle, 1000)) { http_response_code(429); echo json_encode(mcpErreur(null, -32000, 'Trop de demandes : réessayez plus tard.')); exit; }
    $corps = json_decode((string) file_get_contents('php://input'), true);
    if ($corps === null) { http_response_code(400); echo json_encode(mcpErreur(null, -32700, 'JSON invalide')); exit; }
    $messages = array_is_list($corps) ? $corps : [$corps];
    $reponses = array_values(array_filter(array_map('mcpTraiter', array_slice($messages, 0, 20))));
    if (!$reponses) { http_response_code(202); exit; } // notifications seulement
    echo json_encode(array_is_list($corps) ? $reponses : $reponses[0], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// GET et OPTIONS /api/mcp : pas de flux serveur ; les navigateurs vérifient les droits (CORS) avant d'écrire
function routeMcpAutres(): never
{
    mcpEntetes();
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
    header('Allow: POST, OPTIONS');
    http_response_code(405);
    echo json_encode(['erreur' => 'Utilisez POST (JSON-RPC 2.0). Carte du serveur : https://kaislo.com/.well-known/mcp/server-card.json']);
    exit;
}
