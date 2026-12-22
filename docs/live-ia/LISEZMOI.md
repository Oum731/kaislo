# Live IA Kaislo — prototype privé

Page unique `scene.html` : un animateur dessiné (Kaï), automatique, pour un live de 40 minutes.

- Il lit à voix haute (voix du navigateur, en français) un déroulé : accueil, chiffre du jour, questions, erreur de la semaine, démo, résumé.
- Une boîte de texte simule le chat : écrivez une question, il répond.
- Aucune IA externe, aucune clé, aucun compte : les réponses viennent d'une liste vérifiée (mots-clés).
- Garde-fous : refuse impôts, droit, placements, promesses de gains ; dit « je n'ai pas de réponse sûre » plutôt qu'inventer.
- Bandeau permanent « Animé par une IA ».
- Remerciements sans jamais réclamer de cadeaux (une seule phrase discrète à la fin : « si vous voulez soutenir ce live, vous pouvez envoyer un cadeau ») : après chaque question, au milieu et à la fin du live, et après un cadeau (bouton « Simuler un cadeau » pour tester ; la lecture des vrais cadeaux TikTok n’est pas branchée).

## Tester (sans public)
1. Ouvrir `scene.html` dans Chrome, cliquer **Démarrer** (la voix ne part qu'après un clic).
2. « test ×6 » accélère le temps pour parcourir le déroulé en quelques minutes.

## Étape suivante (non faite)
Diffuser vers TikTok : OBS ou TikTok LIVE Studio, depuis un ordinateur allumé. Capturer la **fenêtre de Chrome** (pas une « source navigateur » : le navigateur intégré d'OBS peut ne pas avoir de voix française) et le **son de l'ordinateur**. Faire d'abord un enregistrement local pour vérifier l'image et le son. Ne jamais partager la clé de diffusion. Lire le vrai chat TikTok et brancher un modèle d'IA exigent un serveur et une clé d'API payante.

## Branchement de l'IA (prêt, à activer avec ta clé)
`serveur.mjs` sert la page et envoie les questions du chat à l'API Claude. La clé reste sur l'ordinateur, jamais dans la page.

```
ANTHROPIC_API_KEY=ta_cle node docs/live-ia/serveur.mjs
```
Puis ouvrir http://127.0.0.1:8780/ (Node 18 ou plus récent).

- Sans clé, ou si l'API répond mal : la page utilise ses réponses prévues.
- L'IA doit s'appuyer sur la base vérifiée (même liste que la FAQ), répondre en 2-3 phrases, refuser impôts/droit/placements/hors sujet, ne rien promettre.
- Plafonds : 12 questions par minute, 300 par session (`MAX_PAR_MINUTE`, `MAX_PAR_SESSION`). Modèle : `MODELE_IA` (défaut claude-haiku-5-5).
- Non vérifié avec une vraie clé : testé uniquement contre un faux serveur. Les refus dépendent du comportement réel du modèle : à tester en privé avant tout public.

## Animateur Kaï et silences
- Kaï est un personnage dessiné (pas un humain réel) : la bouche bouge quand il parle, il cligne des yeux et salue à l'accueil et aux invitations.
- Quand le chat est vide, il enchaîne histoires drôles, astuces, défis et invitations à créer un compte (restaurant, commerce, client, commercial, livreur, chacun son tour), sans répétition dans un même live.
- Touche **H** : masque la barre de commandes (utile dans OBS).

## Dans OBS : masquer la barre de commandes
- Clique d'abord sur **Démarrer** (clic droit sur la source navigateur, puis **Interact**), puis appuie sur **H** pour masquer la barre. La barre masquée n'est plus cliquable : pour la rappeler ou arrêter, reviens en mode Interact et appuie de nouveau sur **H**.
- Autre méthode, sans toucher à la page : ajoute à la source un filtre **Recadrer/Redimensionner** (Crop/Pad) et rogne le bas de l'image. La barre reste cliquable en mode Interact mais n'apparaît plus dans le flux diffusé.

## Lancement en un double-clic (Windows)
Double-clique sur `docs/live-ia/lancer-live.bat` : il demande la clé API (masquée), ouvre la page et démarre le serveur. Ferme la fenêtre pour tout arrêter. Non testé sur Windows par l'auteur : en cas d'erreur, utiliser les commandes manuelles ci-dessus.

## Lecture du vrai chat TikTok (facultative, non officielle)
`lecteur-chat.mjs` envoie les commentaires, les arrivées et les cadeaux du live au serveur local. Kaï répond alors à des pseudos (« Kaï répond à @pseudo »), une file d'attente s'affiche et les nouveaux venus sont accueillis.

- **Risques :** la bibliothèque `tiktok-live-connector` (licence AGPL-3.0) est non officielle, faite par rétro-ingénierie. Elle peut cesser de marcher sans prévenir, et TikTok peut la juger contraire à ses conditions d'utilisation (risque pour le compte).
- **Installation :** `npm install --prefix docs/live-ia` (ou laisse `lancer-live.bat` le faire).
- **Lancement :** `lancer-live.bat` demande ta clé Claude, puis le compte TikTok (sans @) et, facultativement, une clé Euler Stream (palier gratuit). Sans compte indiqué, le chat reste manuel.
- **Manuel :** `TIKTOK_COMPTE=nom node docs/live-ia/lecteur-chat.mjs` (clé Euler : `EULER_API_KEY`). Le live doit être démarré avant.
- **Filtres :** les messages avec lien, les commandes (`!` ou `/`), les messages de moins de 3 caractères et les doublons de moins de 30 s sont ignorés ; les textes sont limités à 300 caractères.
- **Non testé contre TikTok** par l'auteur : seul le relais local (serveur et page) est testé. Si la connexion échoue 5 fois, le lecteur s'arrête et le live continue en chat manuel.

## Mode diffusion vertical (9:16)
Ouvre `http://127.0.0.1:8780/?diffusion=1` : une scène verticale (marché Kaislo, Kaï au centre, bannière de file d'attente, bannière des comptes à créer, sous-titres) remplit la fenêtre, avec des bandes sombres si la fenêtre n'est pas en 9:16. Pour une capture propre dans TikTok LIVE Studio (affichage mobile), donne à la fenêtre du navigateur une forme de téléphone (haute et étroite). Clique sur **Démarrer**, puis **H** masque la barre de commandes ; **H** la rappelle. La mention « Animé par une IA » reste affichée.

## Cerveau : sujet d'abord, Kaislo au bon moment
- **Sujet de conversation :** entrepreneuriat, innovation technologique (veille) et notions générales d'investissement. Kaislo n'est pas le sujet.
- **Kaislo :** l'IA ne le mentionne que si la question porte sur lancer ou gérer une activité, au plus une fois toutes les 4 réponses, en une seule phrase finale. Sinon, les phrases qui parlent de Kaislo sont retirées de la réponse. Les faits autorisés sont dans `connaissances/kaislo.md`. Dans le déroulé, une invitation à créer un compte ne revient qu'une fois sur 8 blocs.
- **Investissement :** éducation générale seulement. Aucun conseil personnalisé, aucune recommandation d'un produit, d'une action ou d'une crypto, aucune promesse de rendement, avertissement « ce n'est pas un conseil financier ».
- **Veille « tech innovante » :** `connaissances/veille.json` contient des tendances relevées par recherche web le 22 décembre 2026, avec leurs sources. Ce sont des analyses et des prévisions, présentées comme « d'après des articles récents ». Ce n'est pas un accès aux données de Google. Pour la mettre à jour, il faut refaire une recherche et remplacer le fichier.

## Mise à jour sans re-télécharger le ZIP
Double-clique sur `docs/live-ia/mettre-a-jour.bat` : il télécharge la dernière version depuis GitHub et remplace les fichiers de `docs/live-ia` (sans toucher à `node_modules`). `lancer-live.bat` propose aussi la mise à jour avant de démarrer. Les fichiers `.bat` et `mettre-a-jour.ps1` ne sont pas remplacés : pour les changer, re-télécharge le ZIP une fois. Alternative : installer Git, faire `git clone https://github.com/Oum731/kaislo`, puis `git pull` avant chaque live. Non testé sous Windows par l'auteur.

## Fenêtre propre pour la capture (sans onglets ni barre d'adresse)
Sinon la capture montre le navigateur (onglets, adresse 127.0.0.1) aux spectateurs. `lancer-live.bat` ouvre le mode vertical en **fenêtre d'application** (Edge ou Chrome, `--app`, 540 x 1000). À la main : `msedge --app="http://127.0.0.1:8780/?diffusion=1" --window-size=540,1000`. Dans TikTok LIVE Studio, capture cette fenêtre en **Affichage mobile** (vertical) et recadre la source pour qu'elle remplisse l'écran.

## Kaï 2 : plus vivant
- **Propos improvisés :** quand personne n'écrit, l'IA invente un court propos sur le sujet du jour (entrepreneuriat, innovation d'après la veille, histoire drôle, investissement général, gestion), sans répéter. Une préparation en avance évite les silences. Si l'IA ne répond pas, la page retombe sur les textes prévus.
- **Mémoire et personnalité :** Kaï garde les 10 derniers échanges, rebondit dessus, appelle les spectateurs par leur pseudo.
- **Réponses rapides :** il parle une phrase à la fois et s'interrompt entre deux phrases quand une question arrive.
- **Voix :** sur Edge, une voix française « naturelle / en ligne » est choisie par défaut. Menu pour en changer (choix mémorisé).
- **Bouche et regard :** la bouche suit les mots quand le navigateur fournit les limites de mots, sinon elle bat en continu. Kaï lève les yeux quand il réfléchit.
- **Coût :** un appel pour chaque propos et chaque réponse. Plafonds : 6 propos par minute et 250 par session (`MAX_SEGMENTS_PAR_MINUTE`, `MAX_SEGMENTS`), plus ceux des réponses. Pour un modèle plus fin : `MODELE_IA=claude-sonnet-5-5` (plus cher). À vérifier dans la console après un essai.

## Accueil parlé, remerciements et barre d'état
- **Accueil parlé :** les nouveaux venus sont salués à voix haute, jusqu'à 3 noms à la fois, au plus toutes les 12 secondes, en interrompant le propos en cours entre deux phrases. Chaque pseudo n'est salué qu'une fois par session. Bouton **Simuler une arrivée** pour tester sans lecteur.
- **Abonnements et partages** du live : remerciement par pseudo (en plus des cadeaux).
- **Barre d'état** (en bas, avec les commandes) : « IA : n propos, m réponses » ou l'erreur renvoyée, et « Chat TikTok : connecté / non connecté ». Si elle affiche une erreur ou « pas de clé », Kaï retombe sur ses textes prévus : c'est ce qui donne l'impression de boucle. Recopie-moi ce message en cas de problème.
