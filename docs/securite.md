# Sécurité de Kaislo : état des lieux (30 décembre 2026)

Revue du code et du site en ligne. Rien ici n'est une garantie : c'est ce qui a été vérifié, ce qui a été corrigé, et ce qui reste à faire.

## Ce qui est déjà solide (vérifié dans le code ou sur kaislo.com)
- **HTTPS partout** avec HSTS d'un an ; en-têtes : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (micro et paiement coupés), **CSP** limitée au site et aux services utilisés.
- **Aucun accès croisé entre commerces** : les routes cherchent toujours avec le `commerce_id` de la personne connectée (ex. `boutique.php`, `livraison.php`). Pas de CORS ouvert sur l'API.
- **Requêtes SQL préparées** partout (les seuls noms de table construits en texte viennent du code, jamais d'une saisie).
- **Mots de passe et PIN** hachés (`password_hash`), jetons de session stockés sous forme d'empreinte SHA-256, session glissante.
- **Anti-force brute** : blocage par numéro (5 essais) et par adresse (30 essais) ; inscription, installation et connexion de l'espace Kaislo limitées ; même temps de réponse que le numéro existe ou non.
- **Aucune exécution dynamique** (`eval`, `exec`, `unserialize`…) ; `lib/` et les fichiers cachés (`.env`, `.sqlite`, `.log`) interdits depuis le web ; liste d'empreintes des fichiers PHP (alerte si un fichier inconnu apparaît).
- **Adresses appelées par le serveur** : les notifications ne partent que vers les services Google, Mozilla, Apple et Microsoft (liste fermée) ; l'adresse d'un abonnement ne peut pas viser le réseau interne.
- **Aucun secret dans le dépôt** : recherche de clés (Google, GitHub, Slack, AWS, clés privées) sans résultat ; clés Android et Firebase seulement dans les secrets GitHub ; le `.env` n'est pas versionné.
- Workflows GitHub avec permissions limitées, sans `pull_request_target`.

## Corrigé dans cette revue
- L'API ne montre plus la version de PHP (`X-Powered-By` retiré).
- Les appels du serveur vers le service de notification et vers la recherche d'adresse **ne suivent plus de redirection** (défense en profondeur contre une redirection vers une adresse interne).

## Reste à faire, par priorité
1. **Double authentification de l'espace Kaislo : faite (31 décembre 2026), facultative par compte.** Reste à **l'activer sur chaque compte de l'équipe** (Mon profil → Double authentification) et à vérifier que tous les administrateurs l'ont fait. Voir la section ci-dessous.
2. **Protéger vos comptes d'hébergement, pas seulement l'application.** Ce sont les voies d'attaque les plus courantes :
   - activer la double authentification sur le compte **GitHub** (le dépôt déploie le site en production) et sur le compte **Hostinger** ;
   - un mot de passe unique et long pour chacun, dans un gestionnaire de mots de passe ;
   - ne donner l'accès au dépôt qu'à ceux qui en ont besoin ; vérifier la liste des appareils et des jetons connectés.
3. **Mots de passe faibles des comptes existants.** Les anciens comptes peuvent avoir un PIN à 4 chiffres (accepté pour la compatibilité). Il est limité par le blocage, mais reste devinable : pousser les gérants à passer à un mot de passe (message dans l'application).
4. **Adresse IP derrière le réseau de Hostinger.** Le blocage par adresse lit `REMOTE_ADDR`. À vérifier une fois : si Hostinger place son réseau de distribution devant le site, cette adresse peut être la même pour tout le monde, et 30 essais ratés de quelqu'un bloqueraient tous les visiteurs. Un test en ligne depuis deux réseaux le dira.
5. **Dépendances (npm audit)** : 6 alertes sur les paquets de production, toutes dans la chaîne de fabrication ou dans la lecture de fichiers Excel faite dans le navigateur de la personne (PostCSS, semver, unzipper, uuid). Pas d'exploitation possible sur le serveur. À mettre à jour avec les versions majeures de Next.js et d'ExcelJS, en testant.
6. **CSP** : `script-src 'unsafe-inline'` est nécessaire au site actuel (pages générées par Next.js). Le retirer demande des empreintes (nonces) à chaque page.
7. **HSTS** : ajouter `includeSubDomains` (et `preload`) seulement après avoir vérifié qu'aucun sous-domaine ne reste en HTTP.
8. **Pare-feu devant le site** (service de filtrage des robots et des attaques) : utile à partir d'un certain trafic ; ce n'est pas un réglage du dépôt.

## Double authentification de l'espace Kaislo
- **Activer** (chaque membre de l'équipe, une fois) : Mon profil → « Activer la double authentification » → scanner le code QR avec une application d'authentification (Google Authenticator, Microsoft Authenticator, Aegis…) → taper le code à 6 chiffres et le mot de passe → **noter les 8 codes de secours** (montrés une seule fois).
- **Se connecter ensuite** : e-mail et mot de passe, puis le code à 6 chiffres (ou un code de secours, utilisable une fois). La connexion en cours expire après 5 minutes et 5 essais.
- **Téléphone perdu, codes de secours perdus** : un **autre administrateur** ouvre Équipe → le compte → coche « Retirer sa double authentification » → Enregistrer ; la personne la réactive ensuite.
- **Si c'est le seul administrateur qui est bloqué** : dans phpMyAdmin, table `admins`, ligne de ce compte : mettre `totp_actif` à `0` (et vider `totp_secret`), puis se reconnecter avec le mot de passe. Garder cette procédure à portée de main.
- La clé secrète de chaque compte est gardée dans la base ; les codes de secours sont gardés sous forme d'empreintes. Un code ne marche qu'une fois.
- Pas encore imposée : rien n'oblige un compte à l'activer. À rendre obligatoire quand toute l'équipe l'aura fait.

## À contrôler régulièrement
- `/api/sante` : `integrite` doit rester « ok » ; l'alerte « Panne détectée » prévient en cas de problème.
- Espace Kaislo → Équipe : comptes actifs, rôles (limiter le nombre d'administrateurs), alertes de visite.
- Copie de la base avant chaque grosse mise à jour (voir `docs/sauvegardes.md`).
- Rotation des clés (`CleAdmin`, `CleCron`, clés de paiement et de WhatsApp) si une personne quitte l'équipe ou si un doute existe. Ne jamais envoyer une clé dans une discussion : la mettre seulement dans le `.env` du serveur.
