// ------------------------------------------------------------
// NOTIFICATIONS NATIVES ANDROID dans l'application Kaislo (coque Capacitor, plugin @capacitor/push-notifications, Firebase).
// Le téléphone reçoit un jeton Firebase ; on le donne au serveur (api/lib/push-natif.php), qui envoie ensuite une vraie notification Android
// (son, vibration, application fermée) à chaque nouvelle commande, message ou changement de statut. Sans effet dans un navigateur.
// ------------------------------------------------------------
import { demanderRafraichissement } from '@/lib/rafraichir';
import { appelApi } from '@/lib/api';
import { enAppNative } from '@/lib/espace';

let ecouteursPoses = false;
let jetonFirebase = null;
const enAttente = new Set(); // inscriptions à envoyer au serveur : { route, jeton de connexion }

async function donnerAuServeur() {
  if (!jetonFirebase) return;
  for (const o of [...enAttente]) {
    try { await appelApi('POST', o.route, { jeton: jetonFirebase, appareil: (navigator.userAgent.match(/\(Linux; Android [^;]+; ([^)]+)\)/) || [])[1] || 'Android' }, o.jetonConnexion); enAttente.delete(o); } catch { /* sera réessayé à la prochaine connexion */ }
  }
}

/**
 * Active les notifications natives pour cette personne : demande l'autorisation Android (Android 13 et plus), crée les canaux de notification,
 * puis donne le jeton Firebase du téléphone au serveur. route : '/push/natif/enregistrer' (gérant, vendeur) ou '/public/client/push-natif' (client).
 */
export async function activerPushNatif(jetonConnexion, route = '/push/natif/enregistrer') {
  if (!enAppNative() || !jetonConnexion) return false;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') return false;
    await PushNotifications.createChannel({ id: 'commandes', name: 'Commandes et messages', description: 'Nouvelles commandes et messages des clients', importance: 5, visibility: 1, vibration: true, lights: true }).catch(() => {});
    await PushNotifications.createChannel({ id: 'courses', name: 'Courses à livrer', description: 'Nouvelles courses et commandes prêtes à récupérer', importance: 5, visibility: 1, vibration: true, lights: true }).catch(() => {});
    await PushNotifications.createChannel({ id: 'suivi', name: 'Suivi de vos commandes', description: 'Votre commande est acceptée, en route, livrée', importance: 4, visibility: 1, vibration: true }).catch(() => {});
    enAttente.add({ route, jetonConnexion });
    if (!ecouteursPoses) {
      ecouteursPoses = true;
      await PushNotifications.addListener('registration', (t) => { jetonFirebase = t.value; donnerAuServeur(); });
      await PushNotifications.addListener('registrationError', () => { /* Firebase non configuré dans cette version de l'application */ });
      // Notification reçue application ouverte : les écrans se rechargent tout de suite
      await PushNotifications.addListener('pushNotificationReceived', () => demanderRafraichissement());
      // Toucher la notification ouvre l'écran concerné
      await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
        const url = a?.notification?.data?.url;
        if (typeof url === 'string' && url.startsWith('/')) window.location.assign(url);
      });
    }
    if (jetonFirebase) donnerAuServeur(); else await PushNotifications.register();
    return true;
  } catch { return false; }
}

/** Coupe les notifications de ce téléphone (déconnexion) : le serveur oublie le jeton. */
export async function desactiverPushNatif() {
  if (!enAppNative() || !jetonFirebase) return;
  try { await appelApi('POST', '/push/natif/retirer', { jeton: jetonFirebase }); } catch { /* sans importance */ }
}
