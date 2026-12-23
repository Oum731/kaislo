# Assistant Kaislo pour les visiteurs du site

Réponse automatique, immédiate, dans la bulle « Discuter avec nous » (formulaire des visiteurs sans compte).

- Code : `api/lib/assistant.php`, appelé par `api/lib/contact.php`. Faits utilisés : `api/assistant-connaissances.md` (à tenir à jour).
- Le message part **toujours** aussi à l'équipe (e-mail, notification, écran Équipe → Messages → Visiteurs, où la réponse de l'assistant est affichée pour relecture).
- Il est éteint tant que la clé n'est pas dans le `.env` du serveur : le site marche alors comme avant.

## Activer (sur le serveur Hostinger, jamais dans le dépôt ni dans une conversation)

Ajouter dans le fichier `.env` du serveur :

```
CleClaude=<clé de l'API Anthropic>
AssistantMaxJour=200
```

Facultatif : `AssistantActif=non` (coupe sans retirer la clé), `AssistantModele=…` (défaut `claude-haiku-5-5`).

## Garde-fous

- Plafond de réponses automatiques par 24 h (`AssistantMaxJour`, défaut 200) et limite existante de 5 messages par heure et par adresse.
- Seul le texte du message est envoyé à l'API (jamais nom, WhatsApp, e-mail ni adresse IP).
- L'assistant se présente comme un assistant automatique, n'invente ni prix ni chiffre, ne s'engage sur aucun paiement, remboursement ou litige, ne demande jamais de mot de passe ni de code, et passe la main à l'équipe (marque interne `[HUMAIN]`, retirée avant l'affichage).
- En cas de panne ou de plafond atteint : le visiteur voit le message habituel de l'équipe.

## Pas encore fait

Messagerie des commerçants avec l'équipe (`lib/messages.php`) et discussion client ↔ boutique (`lib/chat.php`) : pas d'assistant pour l'instant.
