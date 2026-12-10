// ------------------------------------------------------------
// PARTAGE D'UN PRODUIT (WhatsApp, statut WhatsApp, autres applications) : le lien est celui de la boutique avec le produit
// (kaislo.com/?b=nom&p=id). Le serveur lui donne un aperçu au nom du produit, avec son prix et sa photo (api/lib/boutique-page.php) ;
// la commande reste comptée « client direct » comme pour le lien de la boutique.
// Le statut WhatsApp est une image (photo, nom, prix, boutique) créée dans l'appareil et envoyée par le partage du téléphone.
// ------------------------------------------------------------
import { SITE_URL } from '../config.js';

/** Lien d'un produit (ou de la boutique si id est vide). */
export function lienProduit(slug, id = '') {
  if (!slug) return '';
  return SITE_URL + '/?b=' + encodeURIComponent(slug) + (id ? '&p=' + encodeURIComponent(id) : '');
}

/** Message prêt à envoyer : « Poulet braisé · 3 500 FCFA chez Maquis Awa. Commandez ici : lien » (le nom et le prix viennent déjà formatés). */
export function messageProduit({ nom, prix, boutique, lien }, modele) {
  return modele.replace('{0}', nom).replace('{1}', prix).replace('{2}', boutique).replace('{3}', lien);
}

export const adresseWhatsApp = (texte) => 'https://wa.me/?text=' + encodeURIComponent(texte);

/** Partage du téléphone (WhatsApp y est proposé) ; sans partage disponible, ouvre WhatsApp avec le message. */
export async function partagerTexte({ titre, texte, lien }) {
  try {
    if (typeof navigator !== 'undefined' && navigator.share) { await navigator.share({ title: titre, text: texte, url: lien }); return 'partage'; }
  } catch (e) { if (e?.name === 'AbortError') return 'annule'; }
  if (typeof window !== 'undefined') window.open(adresseWhatsApp(texte + ' ' + lien), '_blank', 'noopener');
  return 'whatsapp';
}

function charger(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function coupeLignes(ctx, texte, largeur, maxLignes) {
  const mots = String(texte).split(/\s+/);
  const lignes = [];
  let l = '';
  for (const m of mots) {
    const essai = l ? l + ' ' + m : m;
    if (ctx.measureText(essai).width > largeur && l) { lignes.push(l); l = m; } else l = essai;
  }
  if (l) lignes.push(l);
  if (lignes.length > maxLignes) { lignes.length = maxLignes; lignes[maxLignes - 1] = lignes[maxLignes - 1].replace(/\s*\S*$/, '') + '…'; }
  return lignes;
}

/**
 * Image verticale (1080 × 1920, le format des statuts) : photo du produit, nom, prix, boutique et lien. Renvoie un Blob PNG, ou null.
 * `source` : adresse de la photo (data: ou même site) ; sans photo, l'initiale du produit sert d'image.
 */
export async function creerImageStatut({ nom, prix, boutique, lien, source, couleur = '#04431A' }) {
  if (typeof document === 'undefined') return null;
  const L = 1080; const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = L; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = couleur; ctx.fillRect(0, 0, L, H);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
  // photo carrée aux coins arrondis
  const cote = 880; const x = (L - cote) / 2; const y = 190;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, cote, cote, 48); ctx.clip();
  const img = await charger(source);
  if (img) {
    const r = Math.max(cote / img.width, cote / img.height);
    ctx.drawImage(img, x + (cote - img.width * r) / 2, y + (cote - img.height * r) / 2, img.width * r, img.height * r);
  } else {
    ctx.fillStyle = '#e8f1ea'; ctx.fillRect(x, y, cote, cote);
    ctx.fillStyle = couleur; ctx.font = 'bold 380px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((nom || '?').trim().charAt(0).toUpperCase(), L / 2, y + cote / 2);
  }
  ctx.restore();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 84px sans-serif';
  const lignes = coupeLignes(ctx, nom, L - 160, 3);
  lignes.forEach((t, i) => ctx.fillText(t, L / 2, y + cote + 130 + i * 98));
  const yPrix = y + cote + 130 + lignes.length * 98 + 40;
  ctx.fillStyle = '#c8f06a'; ctx.font = 'bold 110px sans-serif';
  ctx.fillText(prix, L / 2, yPrix + 70);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '54px sans-serif';
  ctx.fillText(boutique, L / 2, yPrix + 170);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '44px sans-serif';
  ctx.fillText(String(lien).replace(/^https?:\/\//, ''), L / 2, H - 120);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Envoie l'image par le partage du téléphone (statut WhatsApp, discussion…). Sans partage de fichiers : l'image est téléchargée. */
export async function partagerImage(blob, { texte, nomFichier }) {
  const fichier = new File([blob], nomFichier, { type: 'image/png' });
  try {
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [fichier] })) { await navigator.share({ files: [fichier], text: texte }); return 'partage'; }
  } catch (e) { if (e?.name === 'AbortError') return 'annule'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nomFichier;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'telecharge';
}
