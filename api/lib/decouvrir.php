<?php
// ------------------------------------------------------------
// PAGES « DÉCOUVRIR » POUR GOOGLE : des pages qui répondent à ce que les gens cherchent, sans lien propre à chaque boutique.
//
//   /decouvrir/ma/                         un pays : ses villes
//   /decouvrir/ma/casablanca/              une ville : les boutiques et les produits, plats et boissons disponibles
//   /decouvrir/ma/casablanca/poulet-braise/   un produit ou un plat : les boutiques qui le vendent, avec les prix
//   /sitemap-decouvrir.xml                 toutes ces adresses (déclarées dans robots.txt)
//
// Le site est un export statique : comme pour la vitrine (boutique-page.php), on reprend la page d'accueil (index.html) et on y ajoute côté
// serveur le titre, la description, l'adresse canonique, les données structurées et le même contenu en HTML simple. Dès que l'application de
// l'accueil démarre, elle retire ce HTML et affiche les boutiques par proximité, déjà filtrées sur la ville ou le produit demandé.
// Seules les boutiques publiques, ouvertes, à jour de leur abonnement et avec au moins un article en ligne comptent. Une page sans boutique
// répond 404 : pas de page vide pour Google. Aucune adresse de boutique n'apparaît (pas de lien propre à chaque commerce).
//
//   GET /decouvrir/{pays}/…          (réécrit par .htaccess vers /api/page-decouvrir)
//   GET /sitemap-decouvrir.xml       (réécrit vers /api/plan-decouvrir)
// ------------------------------------------------------------

// Catégories de commerces pour les pages « restaurants à Casablanca », « épiceries à Abidjan »… : ce que les gens tapent vraiment dans Google
const CATEGORIES_SEO = [
    'restaurants' => ['nom' => 'Restaurants et cafés', 'court' => 'Restaurants', 'types' => ['restaurant', 'cafe'], 'schema' => 'Restaurant', 'atout' => 'menus, prix et livraison'],
    'bars-maquis' => ['nom' => 'Bars et maquis', 'court' => 'Bars et maquis', 'types' => ['maquis', 'bar'], 'schema' => 'BarOrPub', 'atout' => 'carte, boissons et livraison'],
    'epiceries-boulangeries' => ['nom' => 'Épiceries, boulangeries et grossistes', 'court' => 'Épiceries et boulangeries', 'types' => ['epicerie', 'grossiste', 'boulangerie'], 'schema' => 'GroceryStore', 'atout' => 'produits, prix et livraison'],
    'mode-beaute' => ['nom' => 'Mode, beauté et cosmétiques', 'court' => 'Boutiques de mode et beauté', 'types' => ['boutique', 'beaute'], 'schema' => 'ClothingStore', 'atout' => 'articles, prix et livraison'],
    'telephonie' => ['nom' => 'Téléphonie et électronique', 'court' => 'Boutiques de téléphonie', 'types' => ['telephonie'], 'schema' => 'ElectronicsStore', 'atout' => 'téléphones, accessoires et prix'],
    'quincaillerie' => ['nom' => 'Quincaillerie, outillage et matériaux', 'court' => 'Quincailleries', 'types' => ['quincaillerie'], 'schema' => 'HardwareStore', 'atout' => 'outillage, matériaux et prix'],
    'librairie-papeterie' => ['nom' => 'Livres et papeterie', 'court' => 'Librairies et papeteries', 'types' => ['librairie'], 'schema' => 'BookStore', 'atout' => 'livres, fournitures et prix'],
];

function categorieSeoDe(string $type): ?string
{
    foreach (CATEGORIES_SEO as $id => $c) if (in_array($type, $c['types'], true)) return $id;
    return null;
}

/** Note à montrer dans les données structurées : seulement avec au moins 3 avis (pas de note sur un seul avis). */
function aggregateRatingLd(?array $note): array
{
    return $note && $note['nombre'] >= 3 ? ['aggregateRating' => ['@type' => 'AggregateRating', 'ratingValue' => (string) $note['moyenne'], 'bestRating' => '5', 'worstRating' => '1', 'ratingCount' => (string) $note['nombre']]] : [];
}

const PRODUITS_PAR_VILLE_MAX = 30;
const BOUTIQUES_PAR_PAGE_MAX = 40;
const PAGES_PRODUIT_MAX = 4000;

/** Adresse lisible : minuscules, sans accents, tirets. Même règle que slugSeo() de src/lib/donnees/seo.js. */
function slugSeo(string $t): string
{
    $t = strtr(mb_strtolower($t), ['à' => 'a', 'á' => 'a', 'â' => 'a', 'ä' => 'a', 'ã' => 'a', 'å' => 'a', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
        'ñ' => 'n', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'ö' => 'o', 'õ' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ý' => 'y', 'ÿ' => 'y', 'œ' => 'oe', 'æ' => 'ae']);
    $t = (string) preg_replace('/\([^)]*\)/u', ' ', $t); // « Brochettes de bœuf (x5) » → « brochettes de boeuf »
    return trim((string) preg_replace('/[^a-z0-9]+/', '-', $t), '-');
}

function nomPaysSeo(string $id): string
{
    foreach (LISTE_PAYS as $p) if ($p['id'] === $id) return $p['nom'];
    return $id;
}

/** Toutes les boutiques qui comptent, regroupées : [PAYS => [slugVille => ['nom', 'boutiques' => [...], 'produits' => [slugProduit => ['nom', 'offres' => [...]]]]]]. */
function indexDecouvrir(): array
{
    $lignes = requete("SELECT b.slug, c.* FROM boutiques b JOIN commerces c ON c.id = b.commerce_id
        WHERE b.actif = 1 AND (b.publique IS NULL OR b.publique = 1) AND c.statut <> 'suspendu' ORDER BY c.nom LIMIT 3000")->fetchAll();
    $index = [];
    foreach ($lignes as $c) {
        if (abonnementTermine($c)) continue;
        $articles = array_values(articlesPublies($c['id']));
        if (!$articles) continue;
        $villeSlug = slugSeo((string) $c['ville']);
        if ($villeSlug === '' || !isset(PAYS[$c['pays']])) continue;
        $genre = NOMS_TYPES_BOUTIQUE[$c['type']] ?? 'Commerce';
        // Date de la dernière modification d'un article de cette boutique (pour <lastmod> du plan du site)
        $maj = substr((string) (requete("SELECT MAX(modifie_le) AS m FROM elements WHERE commerce_id = ? AND type = 'produits' AND supprime = 0", [$c['id']])->fetch()['m'] ?? ''), 0, 10);
        $ville = &$index[$c['pays']][$villeSlug];
        if ($maj > ($ville['maj'] ?? '')) $ville['maj'] = $maj;
        $ville['nom'] = $ville['nom'] ?? (string) $c['ville'];
        $note = noteBoutique($c['id']);
        $notesArticles = notesArticlesBoutique($c['id']);
        $categorie = categorieSeoDe((string) $c['type']);
        $ville['boutiques'][] = ['nom' => (string) $c['nom'], 'genre' => $genre, 'type' => (string) $c['type'], 'cat' => $categorie, 'quartier' => (string) ($c['quartier'] ?? ''), 'devise' => (string) $c['devise'], 'nbArticles' => count($articles), 'note' => $note];
        foreach ($articles as $p) {
            $nom = trim((string) $p['nom']);
            $slug = slugSeo($nom);
            if ($slug === '' || mb_strlen($slug) < 3 || mb_strlen($nom) > 70 || count(explode('-', $slug)) > 7) continue;
            $prix = (float) (isset($p['promo']) && (float) $p['promo'] > 0 && (float) $p['promo'] < (float) $p['prix'] ? $p['promo'] : $p['prix']);
            if ($prix <= 0) continue;
            $produit = &$ville['produits'][$slug];
            $produit['nom'] = $produit['nom'] ?? $nom;
            if ($maj > ($produit['maj'] ?? '')) $produit['maj'] = $maj;
            $produit['offres'][] = ['boutique' => (string) $c['nom'], 'genre' => $genre, 'cat' => $categorie, 'quartier' => (string) ($c['quartier'] ?? ''), 'prix' => $prix, 'devise' => (string) $c['devise'], 'note' => $notesArticles[(string) $p['id']] ?? null];
            unset($produit);
        }
        unset($ville);
    }
    return $index;
}

function jsonLd(array $x): string
{
    return '<script type="application/ld+json">' . str_replace('</', '<\/', json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) . '</script>';
}

function fourchettePrix(array $offres): array
{
    $prix = array_column($offres, 'prix');
    return [min($prix), max($prix)];
}

/** Remplace titre, description, adresse canonique et aperçu de partage dans la page d'accueil, et ajoute le contenu et les données structurées. */
function pageDecouvrir(string $coque, string $titre, string $description, string $adresse, string $html, array $donneesStructurees): string
{
    $t = echapper($titre);
    $dsc = echapper($description);
    $motifs = [
        '#<title>.*?</title>#s' => '<title>' . $t . '</title>',
        '#<meta name="description" content="[^"]*"\s*/?>#' => '<meta name="description" content="' . $dsc . '">',
        '#<meta name="robots" content="[^"]*"\s*/?>#' => '<meta name="robots" content="index, follow, max-image-preview:large">',
        '#<link rel="canonical" href="[^"]*"\s*/?>#' => '<link rel="canonical" href="' . echapper($adresse) . '">',
        '#<meta property="og:title" content="[^"]*"\s*/?>#' => '<meta property="og:title" content="' . $t . '">',
        '#<meta property="og:description" content="[^"]*"\s*/?>#' => '<meta property="og:description" content="' . $dsc . '">',
        '#<meta property="og:url" content="[^"]*"\s*/?>#' => '<meta property="og:url" content="' . echapper($adresse) . '">',
    ];
    $page = $coque;
    foreach ($motifs as $motif => $remplacement) $page = preg_replace_callback($motif, fn () => $remplacement, $page, 1);
    // La page d'accueil porte déjà ses propres liens « langues » et son contenu : les pages découvrir n'ont pas de version en anglais ni en arabe
    $page = preg_replace('#<link rel="alternate" hrefLang="[^"]*" href="[^"]*"\s*/?>#i', '', $page);
    $donnees = implode('', array_map('jsonLd', $donneesStructurees));
    return (string) preg_replace_callback('#</body>#', fn () => $html . $donnees . '</body>', $page, 1);
}

function coqueAccueil(): string
{
    $coque = @file_get_contents(racineSite() . '/index.html');
    if ($coque === false || !str_contains($coque, '</body>')) throw new ErreurApi('Page d’accueil introuvable sur le serveur', 500);
    return $coque;
}

function listeLiens(array $liens): string
{
    return '<ul>' . implode('', array_map(fn ($l) => '<li><a href="' . echapper($l[0]) . '">' . echapper($l[1]) . '</a></li>', $liens)) . '</ul>';
}

function encadrerSeo(string $contenu): string
{
    return '<div id="seo-decouvrir" style="max-width:760px;margin:0 auto;padding:16px;font-family:system-ui,sans-serif">' . $contenu
        . '<p>Pour commander, activez JavaScript : les boutiques s’affichent de la plus proche à la plus lointaine et la commande se fait directement avec le commerçant. '
        . 'Kaislo est un outil qui relie les boutiques et leurs clients ; chaque boutique est seule responsable de ses articles, de ses prix et de ses ventes.</p></div>';
}

// GET /api/page-decouvrir?p=ma&v=casablanca&a=poulet-braise
function routePageDecouvrir(): never
{
    $coque = coqueAccueil();
    $pays = strtoupper((string) ($_GET['p'] ?? ''));
    $villeSlug = strtolower((string) ($_GET['v'] ?? ''));
    $produitSlug = strtolower((string) ($_GET['a'] ?? ''));
    $index = indexDecouvrir();
    $site = 'https://' . DOMAINE_OFFICIEL;
    $nomPays = nomPaysSeo($pays);
    $base = $site . '/decouvrir/' . strtolower($pays) . '/';
    if (!isset($index[$pays])) repondreHtml($coque, 404, 'no-store');

    // ---- Un pays : ses villes ----
    if ($villeSlug === '') {
        $villes = $index[$pays];
        uasort($villes, fn ($x, $y) => count($y['boutiques']) <=> count($x['boutiques']));
        $liens = [];
        $nb = 0;
        foreach ($villes as $slug => $v) { $liens[] = ['/decouvrir/' . strtolower($pays) . '/' . $slug . '/', $v['nom'] . ' (' . count($v['boutiques']) . ' boutique' . (count($v['boutiques']) > 1 ? 's' : '') . ')']; $nb += count($v['boutiques']); }
        $titre = couper('Boutiques et restaurants en ' . $nomPays . ' : produits et plats en ligne', 58) . ' | Kaislo';
        $description = couper($nb . ' boutique' . ($nb > 1 ? 's' : '') . ' et restaurant' . ($nb > 1 ? 's' : '') . ' en ' . $nomPays . ' sur Kaislo, dans ' . count($villes) . ' ville' . (count($villes) > 1 ? 's' : '') . ' : ' . implode(', ', array_map(fn ($v) => $v['nom'], array_slice($villes, 0, 5))) . '. Voyez les produits et les prix, commandez directement.', 158);
        $html = encadrerSeo('<nav aria-label="Fil d’Ariane"><a href="/">Kaislo</a> › ' . echapper($nomPays) . '</nav><h1>Boutiques et restaurants en ' . echapper($nomPays) . '</h1>'
            . '<p>Kaislo rassemble les commerces de ' . echapper($nomPays) . ' qui prennent les commandes en ligne : épiceries, restaurants, boulangeries, boutiques… Choisissez votre ville.</p>' . listeLiens($liens));
        $fil = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [
            ['@type' => 'ListItem', 'position' => 1, 'name' => 'Kaislo', 'item' => $site . '/'], ['@type' => 'ListItem', 'position' => 2, 'name' => 'Boutiques en ' . $nomPays, 'item' => $base]]];
        repondreHtml(pageDecouvrir($coque, $titre, $description, $base, $html, [$fil]));
    }

    $ville = $index[$pays][$villeSlug] ?? null;
    if (!$ville) repondreHtml($coque, 404, 'no-store');
    $nomVille = $ville['nom'];
    $adresseVille = $base . $villeSlug . '/';
    $filVille = [['@type' => 'ListItem', 'position' => 1, 'name' => 'Kaislo', 'item' => $site . '/'], ['@type' => 'ListItem', 'position' => 2, 'name' => $nomPays, 'item' => $base], ['@type' => 'ListItem', 'position' => 3, 'name' => $nomVille, 'item' => $adresseVille]];

    // ---- Une catégorie de commerces dans une ville (« restaurants à Casablanca ») ----
    $catSlug = strtolower((string) ($_GET['c'] ?? ''));
    if ($catSlug !== '') {
        $cat = CATEGORIES_SEO[$catSlug] ?? null;
        $bs = $cat ? array_values(array_filter($ville['boutiques'], fn ($b) => ($b['cat'] ?? null) === $catSlug)) : [];
        if (!$bs) repondreHtml($coque, 404, 'no-store');
        $nb = count($bs);
        $adresse = $adresseVille . 'categorie/' . $catSlug . '/';
        $produitsCat = [];
        foreach ($ville['produits'] as $slug => $p) {
            $off = array_values(array_filter($p['offres'], fn ($o) => ($o['cat'] ?? null) === $catSlug));
            if ($off) $produitsCat[] = [$slug, $p['nom'], count($off), min(array_column($off, 'prix')), $off[0]['devise']];
        }
        usort($produitsCat, fn ($x, $y) => [$y[2], $x[1]] <=> [$x[2], $y[1]]);
        $produitsCat = array_slice($produitsCat, 0, 24);
        $titre = couper($cat['court'] . ' à ' . $nomVille . ' : ' . $cat['atout'], 72) . ' | Kaislo';
        $exemples = implode(', ', array_map(fn ($p) => $p[1], array_slice($produitsCat, 0, 4)));
        $description = couper($cat['court'] . ' à ' . $nomVille . ' : ' . $nb . ' commerce' . ($nb > 1 ? 's' : '') . ' prennent vos commandes en ligne' . ($exemples !== '' ? ' : ' . $exemples . '…' : '') . '. Comparez les prix et commandez directement auprès du commerçant, en livraison ou à emporter.', 158);
        $liste = '<ul>' . implode('', array_map(fn ($b) => '<li><b>' . echapper($b['nom']) . '</b> · ' . echapper($b['genre']) . ($b['quartier'] !== '' ? ' · ' . echapper($b['quartier']) : '') . ' · ' . $b['nbArticles'] . ' article' . ($b['nbArticles'] > 1 ? 's' : '') . ' en ligne'
            . (!empty($b['note']) ? ' · note ' . echapper(number_format($b['note']['moyenne'], 1, ',', '')) . '/5 (' . $b['note']['nombre'] . ' avis)' : '') . '</li>', array_slice($bs, 0, BOUTIQUES_PAR_PAGE_MAX))) . '</ul>';
        $liensProduits = array_map(fn ($p) => ['/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/' . $p[0] . '/', $p[1] . ' — dès ' . montantPage($p[3], $p[4])], $produitsCat);
        $autresCats = [];
        foreach (CATEGORIES_SEO as $id => $c2) if ($id !== $catSlug && array_filter($ville['boutiques'], fn ($b) => ($b['cat'] ?? null) === $id)) $autresCats[] = ['/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/categorie/' . $id . '/', $c2['court'] . ' à ' . $nomVille];
        $questions = [
            ['Quels sont les commerces de cette catégorie à ' . $nomVille . ' qui prennent les commandes en ligne ?', $nb . ' commerce' . ($nb > 1 ? 's' : '') . ' (' . mb_strtolower($cat['court']) . ') de ' . $nomVille . ' ' . ($nb > 1 ? 'sont référencés' : 'est référencé') . ', avec ' . array_sum(array_column($bs, 'nbArticles')) . ' articles disponibles à la commande.'],
            ['Comment commander à ' . $nomVille . ' ?', 'Choisissez un commerce, ajoutez des articles au panier et envoyez la commande : le commerçant la confirme, puis la prépare pour une livraison ou un retrait sur place. Le paiement se règle avec le commerçant.'],
        ];
        $html = encadrerSeo('<nav aria-label="Fil d’Ariane"><a href="/">Kaislo</a> › <a href="/decouvrir/' . strtolower($pays) . '/">' . echapper($nomPays) . '</a> › <a href="/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/">' . echapper($nomVille) . '</a> › ' . echapper($cat['court']) . '</nav>'
            . '<h1>' . echapper($cat['court']) . ' à ' . echapper($nomVille) . '</h1>'
            . '<p>' . $nb . ' commerce' . ($nb > 1 ? 's' : '') . ' (' . echapper(mb_strtolower($cat['court'])) . ') de ' . echapper($nomVille) . ' prennent les commandes en ligne : ' . echapper($cat['atout']) . '. Choisissez, comparez et commandez directement auprès du commerçant.</p>'
            . '<h2>' . echapper($cat['court']) . ' à ' . echapper($nomVille) . '</h2>' . $liste
            . ($liensProduits ? '<h2>Les plus demandés</h2>' . listeLiens($liensProduits) : '')
            . '<h2>Questions fréquentes</h2>' . implode('', array_map(fn ($q) => '<h3>' . echapper($q[0]) . '</h3><p>' . echapper($q[1]) . '</p>', $questions))
            . ($autresCats ? '<h2>Autres commerces à ' . echapper($nomVille) . '</h2>' . listeLiens($autresCats) : ''));
        $elements = [];
        foreach (array_slice($bs, 0, BOUTIQUES_PAR_PAGE_MAX) as $i => $b) {
            $elements[] = ['@type' => 'ListItem', 'position' => $i + 1, 'item' => ['@type' => $cat['schema'], 'name' => $b['nom'], 'address' => ['@type' => 'PostalAddress', 'addressLocality' => $nomVille, 'addressCountry' => $pays] + ($b['quartier'] !== '' ? ['streetAddress' => $b['quartier']] : [])] + aggregateRatingLd($b['note'] ?? null)];
        }
        $listeLd = ['@context' => 'https://schema.org', '@type' => 'ItemList', 'name' => $cat['court'] . ' à ' . $nomVille, 'itemListElement' => $elements];
        $faqLd = ['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(fn ($q) => ['@type' => 'Question', 'name' => $q[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $q[1]]], $questions)];
        $filLd = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [...$filVille, ['@type' => 'ListItem', 'position' => 4, 'name' => $cat['court'], 'item' => $adresse]]];
        repondreHtml(pageDecouvrir($coque, $titre, $description, $adresse, $html, [$listeLd, $faqLd, $filLd]));
    }

    // ---- Un produit ou un plat dans une ville ----
    if ($produitSlug !== '') {
        $produit = $ville['produits'][$produitSlug] ?? null;
        if (!$produit) repondreHtml($coque, 404, 'no-store');
        $offres = $produit['offres'];
        usort($offres, fn ($x, $y) => $x['prix'] <=> $y['prix']);
        $devise = $offres[0]['devise'];
        [$bas, $haut] = fourchettePrix($offres);
        $nom = $produit['nom'];
        $nbOffres = count($offres);
        $adresse = $adresseVille . $produitSlug . '/';
        $titre = couper($nom . ' à ' . $nomVille . ' : prix et boutiques', 56) . ' | Kaislo';
        $description = couper($nom . ' à ' . $nomVille . ' : ' . $nbOffres . ' boutique' . ($nbOffres > 1 ? 's' : '') . ' le propose' . ($nbOffres > 1 ? 'nt' : '') . ', ' . ($bas === $haut ? 'à ' . montantPage($bas, $devise) : 'de ' . montantPage($bas, $devise) . ' à ' . montantPage($haut, $devise)) . '. Comparez les prix et commandez directement auprès du commerçant.', 158);
        $lignes = '';
        foreach (array_slice($offres, 0, BOUTIQUES_PAR_PAGE_MAX) as $o) {
            $noteTxt = !empty($o['note']) ? ' · note ' . echapper(number_format($o['note']['moyenne'], 1, ',', '')) . '/5 (' . $o['note']['nombre'] . ' avis)' : '';
            $lignes .= '<li><b>' . echapper($o['boutique']) . '</b> · ' . echapper($o['genre']) . ($o['quartier'] !== '' ? ' · ' . echapper($o['quartier']) : '') . ' — ' . echapper(montantPage($o['prix'], $o['devise'])) . $noteTxt . '</li>';
        }
        $autres = [];
        foreach ($ville['produits'] as $slug => $p) if ($slug !== $produitSlug) $autres[] = [$slug, $p['nom'], count($p['offres'])];
        usort($autres, fn ($x, $y) => $y[2] <=> $x[2]);
        $liensAutres = array_map(fn ($a) => ['/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/' . $a[0] . '/', $a[1] . ' à ' . $nomVille], array_slice($autres, 0, 12));
        $html = encadrerSeo('<nav aria-label="Fil d’Ariane"><a href="/">Kaislo</a> › <a href="/decouvrir/' . strtolower($pays) . '/">' . echapper($nomPays) . '</a> › <a href="/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/">' . echapper($nomVille) . '</a> › ' . echapper($nom) . '</nav>'
            . '<h1>' . echapper($nom) . ' à ' . echapper($nomVille) . '</h1>'
            . '<p>' . $nbOffres . ' boutique' . ($nbOffres > 1 ? 's' : '') . ' à ' . echapper($nomVille) . ' propose' . ($nbOffres > 1 ? 'nt' : '') . ' « ' . echapper($nom) . ' » sur Kaislo. Prix de ' . echapper(montantPage($bas, $devise)) . ($bas === $haut ? '' : ' à ' . echapper(montantPage($haut, $devise))) . '.</p>'
            . '<ul>' . $lignes . '</ul>'
            . ($liensAutres ? '<h2>Autres produits et plats à ' . echapper($nomVille) . '</h2>' . listeLiens($liensAutres) : ''));
        $nbNotes = 0; $somme = 0.0;
        foreach ($offres as $o) if (!empty($o['note'])) { $nbNotes += $o['note']['nombre']; $somme += $o['note']['moyenne'] * $o['note']['nombre']; }
        $noteProduit = $nbNotes > 0 ? ['moyenne' => round($somme / $nbNotes, 1), 'nombre' => $nbNotes] : null;
        $produitLd = ['@context' => 'https://schema.org', '@type' => 'Product', 'name' => $nom, 'url' => $adresse,
            'offers' => ['@type' => 'AggregateOffer', 'priceCurrency' => codeDevise($devise, $pays), 'lowPrice' => (string) $bas, 'highPrice' => (string) $haut, 'offerCount' => $nbOffres, 'availability' => 'https://schema.org/InStock']] + aggregateRatingLd($noteProduit);
        $filLd = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [...$filVille, ['@type' => 'ListItem', 'position' => 4, 'name' => $nom, 'item' => $adresse]]];
        repondreHtml(pageDecouvrir($coque, $titre, $description, $adresse, $html, [$produitLd, $filLd]));
    }

    // ---- Une ville : boutiques et produits ----
    $boutiques = $ville['boutiques'];
    $nb = count($boutiques);
    $genres = array_count_values(array_column($boutiques, 'genre'));
    arsort($genres);
    $produits = [];
    foreach ($ville['produits'] as $slug => $p) $produits[] = [$slug, $p['nom'], count($p['offres']), min(array_column($p['offres'], 'prix')), $p['offres'][0]['devise']];
    usort($produits, fn ($x, $y) => [$y[2], $x[1]] <=> [$x[2], $y[1]]);
    $produits = array_slice($produits, 0, PRODUITS_PAR_VILLE_MAX);
    $titre = couper('Boutiques, restaurants et produits à ' . $nomVille, 58) . ' | Kaislo';
    $exemples = implode(', ', array_map(fn ($p) => $p[1], array_slice($produits, 0, 4)));
    $description = couper($nb . ' boutique' . ($nb > 1 ? 's' : '') . ' et restaurant' . ($nb > 1 ? 's' : '') . ' à ' . $nomVille . ' (' . implode(', ', array_map('mb_strtolower', array_keys(array_slice($genres, 0, 3)))) . ')' . ($exemples !== '' ? ' : ' . $exemples . '…' : '') . ' Voyez les prix, commandez directement.', 158);
    $liensProduits = array_map(fn ($p) => ['/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/' . $p[0] . '/', $p[1] . ' — dès ' . montantPage($p[3], $p[4])], $produits);
    $liensCats = [];
    foreach (CATEGORIES_SEO as $id => $c2) { $n2 = count(array_filter($boutiques, fn ($b) => ($b['cat'] ?? null) === $id)); if ($n2) $liensCats[] = ['/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/categorie/' . $id . '/', $c2['court'] . ' à ' . $nomVille . ' (' . $n2 . ')']; }
    $liste = '<ul>' . implode('', array_map(fn ($b) => '<li><b>' . echapper($b['nom']) . '</b> · ' . echapper($b['genre']) . ($b['quartier'] !== '' ? ' · ' . echapper($b['quartier']) : '') . ' · ' . $b['nbArticles'] . ' article' . ($b['nbArticles'] > 1 ? 's' : '') . ' en ligne</li>', array_slice($boutiques, 0, BOUTIQUES_PAR_PAGE_MAX))) . '</ul>';
    $html = encadrerSeo('<nav aria-label="Fil d’Ariane"><a href="/">Kaislo</a> › <a href="/decouvrir/' . strtolower($pays) . '/">' . echapper($nomPays) . '</a> › ' . echapper($nomVille) . '</nav>'
        . '<h1>Boutiques, restaurants et produits à ' . echapper($nomVille) . '</h1>'
        . '<p>' . $nb . ' commerce' . ($nb > 1 ? 's' : '') . ' de ' . echapper($nomVille) . ' prennent les commandes en ligne sur Kaislo. Retrouvez ci-dessous les plats et produits disponibles, puis commandez directement auprès du commerçant.</p>'
        . ($liensCats ? '<h2>Par type de commerce à ' . echapper($nomVille) . '</h2>' . listeLiens($liensCats) : '')
        . ($liensProduits ? '<h2>Produits et plats à ' . echapper($nomVille) . '</h2>' . listeLiens($liensProduits) : '')
        . '<h2>Les boutiques à ' . echapper($nomVille) . '</h2>' . $liste);
    $elements = [];
    foreach (array_slice($boutiques, 0, BOUTIQUES_PAR_PAGE_MAX) as $i => $b) {
        $elements[] = ['@type' => 'ListItem', 'position' => $i + 1, 'item' => ['@type' => 'LocalBusiness', 'name' => $b['nom'], 'address' => ['@type' => 'PostalAddress', 'addressLocality' => $nomVille, 'streetAddress' => $b['quartier'], 'addressCountry' => $pays]]];
    }
    $listeLd = ['@context' => 'https://schema.org', '@type' => 'ItemList', 'name' => 'Boutiques à ' . $nomVille, 'itemListElement' => $elements];
    $filLd = ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => $filVille];
    repondreHtml(pageDecouvrir($coque, $titre, $description, $adresseVille, $html, [$listeLd, $filLd]));
}

// GET /api/plan-decouvrir : toutes les adresses qui ont du contenu
function routePlanDecouvrir(): never
{
    $site = 'https://' . DOMAINE_OFFICIEL;
    $urls = []; // adresse => date de dernière modification (AAAA-MM-JJ) ou ''
    foreach (indexDecouvrir() as $pays => $villes) {
        $majPays = '';
        foreach ($villes as $v) if (($v['maj'] ?? '') > $majPays) $majPays = $v['maj'];
        $urls[$site . '/decouvrir/' . strtolower($pays) . '/'] = $majPays;
        foreach ($villes as $villeSlug => $v) {
            $urls[$site . '/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/'] = $v['maj'] ?? '';
            foreach (CATEGORIES_SEO as $catId => $c2) if (array_filter($v['boutiques'], fn ($b) => ($b['cat'] ?? null) === $catId)) $urls[$site . '/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/categorie/' . $catId . '/'] = $v['maj'] ?? '';
            foreach ($v['produits'] ?? [] as $produitSlug => $p) {
                if (count($urls) >= PAGES_PRODUIT_MAX) break 3;
                $urls[$site . '/decouvrir/' . strtolower($pays) . '/' . $villeSlug . '/' . $produitSlug . '/'] = $p['maj'] ?? '';
            }
        }
    }
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
    // Google refuse un plan sans aucune adresse : l'accueil y figure toujours, même quand aucune boutique n'est encore publiée
    $xml .= '<url><loc>' . echapper($site . '/') . '</loc><lastmod>' . gmdate('Y-m-d') . "</lastmod></url>\n";
    foreach ($urls as $u => $maj) $xml .= '<url><loc>' . echapper($u) . '</loc>' . (preg_match('/^\d{4}-\d\d-\d\d$/', $maj) ? '<lastmod>' . $maj . '</lastmod>' : '') . "</url>\n";
    http_response_code(200);
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    header('X-LiteSpeed-Cache-Control: no-cache');
    echo $xml . '</urlset>';
    exit;
}
