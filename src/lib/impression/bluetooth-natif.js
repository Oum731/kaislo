// ------------------------------------------------------------
// Imprimante thermique Bluetooth BLE avec le Bluetooth NATIF du téléphone (application Android Kaislo, coque Capacitor,
// plugin @capacitor-community/bluetooth-le). Mêmes fonctions que bluetooth-web.js : etat, surChangement, connecter, deconnecter, envoyer.
// Chargé seulement dans l'application native (voir index.js) : le site ne télécharge jamais ce code.
// ------------------------------------------------------------
import { BleClient } from '@capacitor-community/bluetooth-le';
import { tr } from '../i18n/index.js';

const SERVICES_CONNUS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];
const TAILLE_PAQUET = 20; // taille sûre pour toutes les imprimantes (MTU par défaut) ; envoyée sans attendre de réponse
const PAUSE_MS = 12;

let initialise = false;
let appareil = null; // { deviceId, name }
let service = null;
let caracteristique = null; // { uuid, sansReponse }
let connecte = false;
const ecouteurs = new Set();
const prevenir = () => { for (const cb of ecouteurs) cb(etat()); };

export function etat() {
  return { disponible: true, connectee: !!(appareil && connecte && caracteristique), nom: appareil ? appareil.name || 'Imprimante' : '' };
}
export function surChangement(cb) {
  ecouteurs.add(cb);
  return () => ecouteurs.delete(cb);
}

async function preparer() {
  if (initialise) return;
  await BleClient.initialize({ androidNeverForLocation: true });
  initialise = true;
}

// Cherche la « caractéristique » sur laquelle on peut écrire (= l'entrée de l'imprimante)
async function trouverCaracteristique(deviceId) {
  const services = await BleClient.getServices(deviceId);
  for (const s of services) {
    for (const c of s.characteristics) {
      if (c.properties.write || c.properties.writeWithoutResponse) return { service: s.uuid, uuid: c.uuid, sansReponse: !!c.properties.writeWithoutResponse };
    }
  }
  throw new Error(tr('Cet appareil ne semble pas être une imprimante compatible.'));
}

async function ouvrirConnexion() {
  await BleClient.connect(appareil.deviceId, () => { connecte = false; caracteristique = null; prevenir(); });
  connecte = true;
  const c = await trouverCaracteristique(appareil.deviceId);
  service = c.service;
  caracteristique = { uuid: c.uuid, sansReponse: c.sansReponse };
  prevenir();
}

// Ouvre la liste Android des appareils Bluetooth à proximité
export async function connecter() {
  await preparer();
  appareil = await BleClient.requestDevice({ optionalServices: SERVICES_CONNUS });
  await ouvrirConnexion();
}

export function deconnecter() {
  const a = appareil;
  appareil = null; caracteristique = null; connecte = false;
  if (a) BleClient.disconnect(a.deviceId).catch(() => {});
  prevenir();
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Envoie les octets ESC/POS à l'imprimante
export async function envoyer(octets) {
  if (!appareil) throw new Error(tr('Aucune imprimante connectée.'));
  await preparer();
  if (!connecte || !caracteristique) await ouvrirConnexion(); // reconnexion auto
  for (let i = 0; i < octets.length; i += TAILLE_PAQUET) {
    const paquet = new DataView(octets.slice(i, i + TAILLE_PAQUET).buffer.slice(0));
    if (caracteristique.sansReponse) {
      await BleClient.writeWithoutResponse(appareil.deviceId, service, caracteristique.uuid, paquet);
      await pause(PAUSE_MS);
    } else {
      await BleClient.write(appareil.deviceId, service, caracteristique.uuid, paquet);
    }
  }
}
