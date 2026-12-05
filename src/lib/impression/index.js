// ------------------------------------------------------------
// POINT D'ENTRÉE UNIQUE de l'impression.
// Le reste de l'application n'utilise QUE ce fichier.
// Navigateur : Web Bluetooth (bluetooth-web.js, Chrome sur Android).
// Application Android native (coque Capacitor) : Bluetooth natif du téléphone (bluetooth-natif.js, chargé seulement là).
// ------------------------------------------------------------
import * as web from './bluetooth-web.js';
import { versEscPos, logoEnRaster } from './escpos.js';
import { lireImage } from '../donnees/images.js';

export {
  construireTicket,
  construireTicketCloture,
  construireTicketCuisine,
  construireTicketRemboursement,
  ticketEnTexteWhatsApp,
  ticketTest,
} from './ticket.js';

let bluetooth = web;
const abonnes = new Set();
const prevenir = () => abonnes.forEach((cb) => cb(bluetooth.etat()));
web.surChangement(() => { if (bluetooth === web) prevenir(); });
// Dans l'application native, le Bluetooth natif remplace Web Bluetooth dès qu'il est chargé
if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
  import('./bluetooth-natif.js').then((natif) => {
    bluetooth = natif;
    natif.surChangement(() => prevenir());
    prevenir();
  }).catch(() => {});
}

export const etatImprimante = () => bluetooth.etat();
export const surChangementImprimante = (cb) => { abonnes.add(cb); return () => abonnes.delete(cb); };
export const connecterImprimante = () => bluetooth.connecter();
export const deconnecterImprimante = () => bluetooth.deconnecter();

// Imprime n'importe quel ticket déjà mis en page (liste de lignes)
export async function imprimerLignes(lignes, prefs) {
  // Le logo (s'il y en a un) est converti en points noirs avant l'envoi
  let logo = null;
  const ligneLogo = lignes.find((l) => l.logo);
  if (ligneLogo) {
    try {
      const src = await lireImage(ligneLogo.ref);
      if (src) logo = await logoEnRaster(src, prefs.largeurTicket);
    } catch {
      logo = null; // logo illisible : on imprime le ticket sans
    }
  }
  await bluetooth.envoyer(versEscPos(lignes, prefs.accents, logo));
}
