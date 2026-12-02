// ------------------------------------------------------------
// SON DE LA CUISINE : deux petits bips (un nouveau billet arrive, un plat est prêt) et une vibration.
// Un navigateur ne joue un son qu'après un premier toucher de l'écran : sans cela, seul le téléphone vibre (quand il sait le faire).
// ------------------------------------------------------------
let contexte = null;

function bip(frequences, duree = 0.16) {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    contexte = contexte || new Audio();
    if (contexte.state === 'suspended') contexte.resume().catch(() => {});
    let t = contexte.currentTime;
    for (const f of frequences) {
      const osc = contexte.createOscillator();
      const gain = contexte.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      osc.connect(gain).connect(contexte.destination);
      osc.start(t);
      osc.stop(t + duree + 0.02);
      t += duree + 0.04;
    }
  } catch { /* pas de son possible sur cet appareil : on ne casse rien */ }
}

/** Un nouveau billet arrive en cuisine : deux bips (grave, aigu) et une vibration longue. */
export function sonNouveauBillet() {
  bip([660, 880]);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* vibration indisponible */ }
}

/** Un plat envoyé par ce serveur est prêt : trois bips montants et une vibration courte. */
export function sonPlatPret() {
  bip([523, 659, 784], 0.12);
  try { navigator.vibrate?.([120]); } catch { /* vibration indisponible */ }
}

/**
 * Compare la liste des billets avec ce qu'on avait déjà vu et dit quoi annoncer.
 * vus : Map id → statut (modifiée par la fonction). appareil / nom : pour ne pas sonner pour ses propres envois.
 * Premier appel (vus vide et initialise = true) : on note l'état sans rien annoncer.
 */
export const RECENT_MS = 120000; // un billet plus vieux que 2 minutes n'est pas « nouveau » (ex : récupéré à la connexion)

export function evenementsCuisine(billets, vus, { appareil, nom, initialise, maintenant = Date.now() }) {
  const annonces = { nouveaux: 0, prets: 0 };
  for (const b of billets) {
    const avant = vus.get(b.id);
    if (initialise) {
      if (avant === undefined && b.statut === 'attente' && b.appareil !== appareil && maintenant - new Date(b.le) < RECENT_MS) annonces.nouveaux++;
      if (avant === 'attente' && b.statut === 'pret' && b.vendeurNom === nom && maintenant - new Date(b.pretLe || b.le) < RECENT_MS) annonces.prets++;
    }
    vus.set(b.id, b.statut);
  }
  return annonces;
}
