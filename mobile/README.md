# Kaislo pour Android, application native (Capacitor)

Vraie application Android (APK) : une coque **Capacitor** qui affiche `https://kaislo.com/app/` et ajoute ce qu'un site ne sait pas faire :

- **Position du livreur en arrière-plan** (plugin `@capacitor-community/background-geolocation`, service de premier plan avec notification « Livraison en cours ») : la position continue écran éteint pendant une course ; code dans `src/components/site/Course.jsx` (retombe sur la position du navigateur si l'APK n'a pas le module) ;
- **Bluetooth natif** pour l'imprimante de tickets (plugin `@capacitor-community/bluetooth-le`, code dans `src/lib/impression/bluetooth-natif.js`) ;
- icône, écran de démarrage, plein écran, comme une application installée ;
- **mises à jour automatiques** : le contenu vient toujours de kaislo.com, donc chaque déploiement du site arrive tout de suite, sans réinstaller l'APK.

Elle remplace l'ancienne coque TWA (`android-twa/`, gardée de côté) : même identifiant `com.kaislo.app`, même clé de signature, `versionCode` plus élevé ; une installation existante est donc mise à jour par-dessus.

## Fabrication (rien à installer chez vous)

Workflow GitHub **Application Android (APK)** (`.github/workflows/android.yml`) : Actions → *Run workflow*. Il compile, signe avec les secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, et publie `kaislo.apk` dans une release. kaislo.com propose ensuite le téléchargement sur les téléphones Android (`GET /api/android`). Il se relance tout seul quand `mobile/` change.

## Notifications natives (Firebase)

L'application reçoit de vraies notifications Android (nouvelles commandes, messages, suivi de commande) via Firebase Cloud Messaging, gratuit.
1. Console Firebase → Paramètres du projet → Général → « Vos applications » → ajouter une application **Android**, nom de package `com.kaislo.app` → télécharger `google-services.json`.
2. Encoder ce fichier en base64 et le mettre dans le secret GitHub **`GOOGLE_SERVICES_BASE64`** (même endroit que la clé de signature), puis relancer « Application Android (APK) ». Sans ce secret, l'APK se fabrique quand même, sans notifications natives.
3. Côté serveur : Console Firebase → Paramètres du projet → Comptes de service → « Générer une nouvelle clé privée » → fichier JSON à ranger **hors du dossier public** du serveur Hostinger, puis la ligne `FirebaseCle=nom-du-fichier.json` dans le `.env` (le nom seul suffit : le fichier est cherché juste au-dessus de `public_html`). Ce fichier est un secret : jamais dans le dépôt, jamais dans une discussion.
4. Les notifications arrivent sur l'APK installé **après** cette fabrication (réinstaller par-dessus l'ancien).

## En local (Android Studio, JDK 21)

```
cd mobile && npm ci && npx cap sync android && npx cap open android
```

## Réglages

- `capacitor.config.json` : adresse affichée (`server.url`), domaines autorisés, textes de la fenêtre Bluetooth.
- `android/app/src/main/AndroidManifest.xml` : permissions Bluetooth et position (la position de premier plan et d'arrière-plan sert à la course du livreur).
- Publier sur Google Play plus tard : même projet, `./gradlew bundleRelease`, puis ajouter l'empreinte de la clé Google dans `public/.well-known/assetlinks.json` n'est plus nécessaire (ce n'est plus une TWA).

## À tester sur un vrai téléphone

Installation par-dessus la coque TWA, connexion, vente, **impression Bluetooth** (envoi par paquets de 20 octets : prudent, un peu lent pour un logo), hors ligne puis retour du réseau, ouverture des liens WhatsApp, rotation de l'écran.
