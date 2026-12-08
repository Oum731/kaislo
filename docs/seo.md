# Référencement (SEO) de Kaislo

Objectif : (1) être **premier sur la recherche « Kaislo »**, (2) apparaître quand quelqu'un cherche **un produit ou un plat disponible** dans sa ville (« poulet braisé Casablanca », « riz Abidjan »…), (3) les commerçants et les livreurs nous trouvent aussi (pages métiers, guides, tarifs : déjà en place).
Personne ne peut promettre une position : elle dépend de Google, de la concurrence et des liens venus d'autres sites. Ce qui suit fait tout ce qui dépend de nous ; la deuxième partie liste ce que seul le propriétaire du site peut faire.

## 1. Ce qui est en place dans le code
- **Pages « Découvrir »** (`api/lib/decouvrir.php`) : un pays (`/decouvrir/ma/`), une ville (`/decouvrir/ma/casablanca/`), un produit ou un plat dans une ville (`/decouvrir/ma/casablanca/poulet-braise/`). Chaque page a son titre, sa description, son adresse canonique, son fil d'Ariane, ses données structurées (liste de commerces ; `Product` avec fourchette de prix `AggregateOffer`) et le même contenu en HTML pour Google. Elles se bâtissent seules à partir des boutiques **publiques, ouvertes, à jour de leur abonnement et avec au moins un article en ligne**. Une page sans contenu répond 404.
- **Pages « catégorie dans une ville »** (nouveau) : `/decouvrir/ma/casablanca/categorie/restaurants/` (aussi épiceries-boulangeries, mode-beaute, telephonie, quincaillerie, librairie-papeterie). Elles visent ce que les gens tapent vraiment, sans le mot « Kaislo » : « restaurants à Casablanca », « épiceries à Abidjan »… Titre commençant par la recherche visée, liste des commerces, produits les plus demandés, questions fréquentes (FAQPage), liens vers les autres catégories de la ville. Une catégorie sans commerce répond 404.
- **Notes affichées dans les données structurées** : une boutique ou un article avec au moins 3 avis reçoit `aggregateRating` (étoiles possibles dans Google) ; les notes viennent des vrais clients (article noté 24 h après la livraison, boutique notée après la livraison). Rien n'est affiché en dessous de 3 avis.
- **Aucun lien propre à une boutique** : les pages donnent les noms, les quartiers et les prix, mais ne mènent qu'à l'accueil par proximité (décision du produit conservée).
- **Plans du site** : `/sitemap.xml` (pages fixes) et `/sitemap-decouvrir.xml` (pays, villes, produits, mis à jour tout seul), tous deux dans `robots.txt`.
- **Accueil** : titre « Kaislo — … », `WebSite` avec nom alternatif et champ de recherche (`/?q=…`), `Organization` (éditeur Amorac, profils sociaux), adresse canonique unique, versions FR/EN/AR reliées (hreflang), 430 mots de texte, titres dans l'ordre, images avec texte alternatif, UTF-8, temps de réponse court. Les liens « Boutiques par ville » mènent aux pages Découvrir.
- L'accueil filtre tout seul quand on arrive sur une page Découvrir (ville, produit).
- **Déjà là avant** : pages métiers (restaurant, épicerie, boulangerie, bar, quincaillerie…), guides, tutoriels, pages par pays, anglais, arabe pour l'accueil.

## 2. Ce que vous devez faire (hors code)
1. **Google Search Console** (search.google.com/search-console) : ajouter `kaislo.com` en « Domaine », vérifier (enregistrement DNS), puis **envoyer les deux plans** : `https://kaislo.com/sitemap.xml` et `https://kaislo.com/sitemap-decouvrir.xml`. Dans « Inspection de l'URL », tester `https://kaislo.com/` et « Demander une indexation ». Revenir toutes les semaines : pages indexées, erreurs, requêtes.
2. **Bing Webmaster Tools** (importe le site depuis Search Console en un clic) : Bing alimente aussi DuckDuckGo et d'autres moteurs.
3. **Fiche Google Business Profile** (Amorac / Kaislo, catégorie « Éditeur de logiciels ») avec le site, le téléphone et l'adresse du registre (5 Rue Ennoussour, Casablanca) : aide à la recherche « Kaislo » et à la carte.
4. **Liens vers kaislo.com** (le point qui pèse le plus) : profils Facebook, Instagram, LinkedIn, YouTube avec le lien, annuaires d'entreprises marocains et africains, articles de presse locale et blogs, partenaires (comptables, banques, fournisseurs), chaque commerçant pilote qui parle de Kaislo. Les liens doivent venir de **sites réels** : n'en achetez pas, Google pénalise.
5. **Du contenu qui vit** : les pages Découvrir se remplissent quand des commerçants publient leurs articles. Demandez à chaque restaurant pilote de **publier ses plats avec photo, un nom clair (« Poulet braisé », pas « P1 ») et un prix**, de placer son commerce sur la carte et de rester visible dans l'annuaire.
6. **Mesure** : après 4 à 8 semaines, regarder dans Search Console les requêtes « kaislo », « logiciel de caisse Maroc », « poulet braisé casablanca »… et améliorer les titres des pages qui ont des affichages mais peu de clics.

## 3. Attentes réalistes
- La recherche « Kaislo » : le nom est peu courant, Google doit l'associer au site ; avec la Search Console, la fiche Google et quelques liens, la page d'accueil devrait sortir en premier en quelques semaines, mais ce n'est pas garanti.
- Les recherches de produits et plats dans une ville : la concurrence (annuaires, Glovo, Jumia…) est forte ; les pages Découvrir sont utiles surtout pour les villes et les plats où peu de sites répondent. Les premiers résultats arrivent en général après plusieurs semaines à quelques mois.

## 4. À surveiller
- Une boutique sans article en ligne, privée ou hors abonnement ne génère aucune page (voulu).
- Les noms d'articles très courts, ou avec des chiffres seulement, sont ignorés.
- Les adresses des pages ne changent plus une fois publiées : ne pas renommer les villes dans les listes sans redirection.

## 5. Chercher au-delà de la marque (priorités hors « Kaislo »)
- **Intention « logiciel »** (commerçants) : pages métiers et pays déjà en place (`docs/seo-mots-cles.md`). Prochaine étape utile : une page par grande ville (« logiciel de caisse Abidjan »), avec un contenu vraiment local (devise, moyens de paiement, exemples de commerces) pour éviter les pages en double.
- **Intention « commander / trouver »** (clients) : pages Découvrir (pays, ville, catégorie, produit). Elles se remplissent avec les commerçants : plats nommés clairement, photos, prix, menu du jour, avis. Plus il y a d'articles notés, plus les pages sont riches.
- **Mesure** : dans Search Console, filtrer les requêtes qui ne contiennent pas « kaislo » ; c'est le vrai indicateur de réussite hors marque.
- **À ne pas faire** : acheter des liens, copier des textes d'autres sites, multiplier des pages quasi identiques (Google les ignore et peut pénaliser le site).
