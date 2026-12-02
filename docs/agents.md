# Kaislo pour les agents (IA)

| Ressource | Fichier / code | Remarque |
|---|---|---|
| `llms.txt` | `public/llms.txt` | Résumé et pages clés. À tenir à jour quand une page importante est ajoutée. |
| Accueil en Markdown | `public/accueil.md` | Servi à `https://kaislo.com/` quand l'en-tête `Accept: text/markdown` est présent (règle dans `public/.htaccess`). À garder fidèle au texte de `src/components/site/pages/Accueil.jsx`. |
| En-tête `Link` | `public/.htaccess` | L'accueil annonce `accueil.md` (alternate), `llms.txt` (describedby) et la carte du serveur MCP. |
| Serveur MCP | `api/lib/mcp.php` (`POST /api/mcp`) | Lecture seule, données publiques des pages « Découvrir ». Outils : `rechercher_boutiques`, `rechercher_produits`, `infos_kaislo`. |
| Carte du serveur MCP | `public/.well-known/mcp/server-card.json` | Générée à partir de `mcpOutils()` ; un test vérifie qu'elle reste identique. Régénérer : voir `tests/api-mcp.test.mjs`. |
| WebMCP | `src/components/site/OutilsAgents.jsx` | Mêmes outils pour les agents du navigateur (`navigator.modelContext`). |
| Signaux de contenu | `scripts/signaux-robots.mjs` | Ligne `Content-Signal` ajoutée au `robots.txt` à la construction : `search=yes, ai-input=yes, ai-train=no`. |
| Plans du site | `src/app/sitemap.js`, `api/lib/decouvrir.php` | `<lastmod>` : date du dernier changement git (pages du site) ou du dernier changement d'un article (pages Découvrir). |
| À propos, Contact | `/a-propos/`, `/contact/` | Liés depuis le pied de page. |
| Entreprise | `src/lib/layout-racine.js` | Organization : adresse, téléphone, e-mail, point de contact. |

À vérifier après chaque déploiement : `curl -I https://kaislo.com/` (en-tête `Link`), `curl -H 'Accept: text/markdown' https://kaislo.com/`, `https://kaislo.com/.well-known/mcp/server-card.json`.
