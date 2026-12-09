// ------------------------------------------------------------
// AFFICHE IMPRIMABLE d'une boutique : code QR (lien direct) + « Scannez pour commander ». Page A4 autonome, sans service extérieur.
// Fonctions pures (texte seulement) : l'impression se fait dans le composant.
// ------------------------------------------------------------
import { qrDataUrl } from './qr.js';

const echapper = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Lien direct d'une boutique (celui du code QR). */
export const lienDirectBoutique = (slug) => (slug ? 'https://kaislo.com/?b=' + slug : '');

/**
 * Page HTML complète de l'affiche (A4). `textes` : { titre, sous, lien, pied } déjà traduits ; le nom et le lien viennent du commerce.
 * Tout texte inséré est échappé : le nom d'un commerce ne peut pas injecter de code dans la page imprimée.
 */
export function pageAffiche({ nom, lien, textes }) {
  const qr = qrDataUrl(lien, { cellule: 10 });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${echapper(nom)}</title><style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; font-family: system-ui, Arial, sans-serif; color: #1a1a1a; text-align: center }
.page { width: 210mm; height: 297mm; padding: 22mm 18mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between }
h1 { font-size: 46px; margin: 0 0 8px; line-height: 1.1 }
.sous { font-size: 26px; margin: 0; color: #444 }
.qr { width: 120mm; height: 120mm; border: 6px solid #1a1a1a; border-radius: 18px; padding: 6mm }
.qr img { width: 100%; height: 100% }
.cta { font-size: 34px; font-weight: 700; margin: 0 }
.lien { font-size: 20px; color: #444; word-break: break-all; margin: 6px 0 0 }
.pied { font-size: 15px; color: #777; margin: 0 }
</style></head><body><div class="page">
<div><h1>${echapper(nom)}</h1><p class="sous">${echapper(textes.sous)}</p></div>
<div class="qr"><img alt="QR" src="${qr}"></div>
<div><p class="cta">${echapper(textes.titre)}</p><p class="lien">${echapper(textes.lien)}</p></div>
<p class="pied">${echapper(textes.pied)}</p>
</div></body></html>`;
}
