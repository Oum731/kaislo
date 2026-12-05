# Kaislo pour Android, application native (Capacitor)

Vraie application Android (APK) : une coque **Capacitor** qui affiche `https://kaislo.com/app/` et ajoute ce qu'un site ne sait pas faire :

- **Bluetooth natif** pour l'imprimante de tickets (plugin `@capacitor-community/bluetooth-le`, code dans `src/lib/impression/bluetooth-natif.js`) ;
- icône, écran de démarrage, plein écran, comme une application installée ;
- **mises à jour automatiques** : le contenu vient toujours de kaislo.com, donc chaque déploiement du site arrive tout de suite, sans réinstaller l'APK.

Elle remplace l'ancienne coque TWA (`android-twa/`, gardée de côté) : même identifiant `com.kaislo.app`, même clé de signature, `versionCode` plus élevé ; une installation existante est donc mise à jour par-dessus.

## Fabrication (rien à installer chez vous)

Workflow GitHub **Application Android (APK)** (`.github/workflows/android.yml`) : Actions → *Run workflow*. Il compile, signe avec les secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, et publie `kaislo.apk` dans une release. kaislo.com propose ensuite le téléchargement sur les téléphones Android (`GET /api/android`). Il se relance tout seul quand `mobile/` change.

## En local (Android Studio, JDK 21)

```
cd mobile && npm ci && npx cap sync android && npx cap open android
```

## Réglages

- `capacitor.config.json` : adresse affichée (`server.url`), domaines autorisés, textes de la fenêtre Bluetooth.
- `android/app/src/main/AndroidManifest.xml` : permissions Bluetooth.
- Publier sur Google Play plus tard : même projet, `./gradlew bundleRelease`, puis ajouter l'empreinte de la clé Google dans `public/.well-known/assetlinks.json` n'est plus nécessaire (ce n'est plus une TWA).

## À tester sur un vrai téléphone

Installation par-dessus la coque TWA, connexion, vente, **impression Bluetooth** (envoi par paquets de 20 octets : prudent, un peu lent pour un logo), hors ligne puis retour du réseau, ouverture des liens WhatsApp, rotation de l'écran.
