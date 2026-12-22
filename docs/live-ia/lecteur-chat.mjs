// Lecteur de chat TikTok FACULTATIF : envoie les commentaires, les arrivées et les cadeaux au serveur local.
// Utilise une bibliothèque NON OFFICIELLE (tiktok-live-connector). Elle peut cesser de marcher à tout moment
// et TikTok peut la juger contraire à ses conditions d'utilisation : à utiliser en connaissance de cause.
//
//   TIKTOK_COMPTE=nom_du_compte  [EULER_API_KEY=...]  node docs/live-ia/lecteur-chat.mjs
//
// Le compte à lire est le tien (sans @). La clé Euler Stream (palier gratuit) est facultative ici et ne sort jamais de ton ordinateur.
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const compte = (process.env.TIKTOK_COMPTE || process.argv[2] || '').replace(/^@/, '').trim();
const port = Number(process.env.PORT || 8780);
if (!compte) { console.error('Indique le compte : TIKTOK_COMPTE=nom node docs/live-ia/lecteur-chat.mjs'); process.exit(1); }

const envoyer = (corps) => fetch(`http://127.0.0.1:${port}/api/evenement`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps),
}).catch(() => {});
const pseudoDe = (d) => d?.user?.uniqueId ?? d?.user?.nickname ?? null;

let essais = 0;
async function connecter() {
  const options = process.env.EULER_API_KEY ? { apiKey: process.env.EULER_API_KEY } : {};
  const c = new TikTokLiveConnection(compte, options);
  c.on(WebcastEvent.CHAT, (d) => envoyer({ type: 'chat', pseudo: pseudoDe(d), texte: d?.comment }));
  c.on(WebcastEvent.MEMBER, (d) => envoyer({ type: 'membre', pseudo: pseudoDe(d) }));
  c.on(WebcastEvent.GIFT, (d) => envoyer({ type: 'cadeau', pseudo: pseudoDe(d), cadeau: d?.giftDetails?.giftName ?? d?.giftName ?? null, nombre: d?.repeatCount ?? 1 }));
  c.on(WebcastEvent.FOLLOW, (d) => envoyer({ type: 'abonne', pseudo: pseudoDe(d) }));
  c.on(WebcastEvent.SHARE, (d) => envoyer({ type: 'partage', pseudo: pseudoDe(d) }));
  c.on(WebcastEvent.STREAM_END, () => { console.log('Le live est terminé.'); process.exit(0); });
  c.on(ControlEvent.DISCONNECTED, () => reessayer('Déconnecté'));
  c.on(ControlEvent.ERROR, (e) => console.error('Erreur :', e?.message ?? e));
  try {
    const etat = await c.connect();
    essais = 0;
    setInterval(() => envoyer({ type: 'ping' }), 20000); // la page affiche « chat TikTok connecté »
    envoyer({ type: 'ping' });
    console.log(`Connecté au live de @${compte} (salle ${etat.roomId}). Les commentaires arrivent dans la page.`);
  } catch (e) {
    reessayer(`Connexion impossible : ${e?.message ?? e}`);
  }
}
function reessayer(raison) {
  essais++;
  if (essais > 5) { console.error(`${raison}. Abandon après 5 essais : le live continue avec le chat manuel.`); process.exit(1); }
  console.error(`${raison}. Nouvel essai dans 15 secondes (${essais}/5). Le live doit être démarré.`);
  setTimeout(connecter, 15000);
}
connecter();
