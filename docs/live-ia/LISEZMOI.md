# Live IA Kaislo — prototype privé

Page unique `scene.html` : un animateur automatique pour un live de 40 minutes.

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
Diffuser vers TikTok : OBS ou TikTok LIVE Studio avec cette page en « source navigateur » et le son du PC, depuis un ordinateur allumé. Lire le vrai chat TikTok et brancher un modèle d'IA exigent un serveur et une clé d'API payante.

### Masquer la barre de contrôle (Démarrer/Arrêter/chat de test) à l'écran
Ne pas la cacher en CSS : OBS doit pouvoir cliquer « Démarrer » via **clic droit sur la source → Interact**, donc un bouton caché en CSS devient aussi impossible à cliquer dans ce mode.
1. Cliquer « Démarrer » une fois, en mode Interact, juste avant d'être en direct.
2. Ajouter un filtre **Recadrer/Redimensionner (Crop/Pad)** sur la source navigateur, dans OBS, et rogner le bas de l'image (la hauteur de la barre de contrôle) : elle reste cliquable via Interact mais n'apparaît plus dans le flux diffusé.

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
