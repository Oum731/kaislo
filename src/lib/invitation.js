// ------------------------------------------------------------
// Lien d'invitation d'un client : https://kaislo.com/?inv=K123456. Le code est gardé dans cet appareil, puis envoyé quand la personne crée
// son compte client ou inscrit son commerce (code parrain) ; le serveur donne alors des points à celui qui l'a invitée (api/lib/points.php).
// ------------------------------------------------------------
const CLE = 'kaislo-invitation';

export const estCodeInvitation = (c) => /^K\d{6}$/.test(String(c || ''));

/** À appeler au chargement d'une page : retient le code du lien « ?inv=… » s'il y en a un. */
export function retenirInvitation() {
  try {
    const code = (new URLSearchParams(window.location.search).get('inv') || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (estCodeInvitation(code)) localStorage.setItem(CLE, code);
  } catch { /* stockage bloqué : l'invitation est simplement ignorée */ }
}

export function lireInvitation() {
  try { const c = localStorage.getItem(CLE); return estCodeInvitation(c) ? c : ''; } catch { return ''; }
}

export function oublierInvitation() {
  try { localStorage.removeItem(CLE); } catch { /* rien à faire */ }
}
