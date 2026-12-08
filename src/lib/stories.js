'use client';
// ------------------------------------------------------------
// STORIES VIDÉO : adresse de lecture et préparation de la vidéo avant l'envoi (8 Mo et 20 secondes au plus).
// Une vidéo légère est envoyée telle quelle ; une vidéo trop lourde ou trop longue est recompressée dans le navigateur
// (première partie seulement) quand l'appareil le permet.
// ------------------------------------------------------------
import { chemin } from '@/config';
import { tr } from '@/lib/i18n';

export const STORY_OCTETS_MAX = 8 * 1024 * 1024;
export const STORY_SECONDES_MAX = 20;

export const urlStory = (id) => chemin('/api/public/story-media?i=' + encodeURIComponent(id));

const lireDataUrl = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(new Error(tr('Lecture de la vidéo impossible'))); r.readAsDataURL(blob); });

function ouvrirVideo(fichier) {
  return new Promise((ok, ko) => {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.playsInline = true;
    v.onloadedmetadata = () => ok(v);
    v.onerror = () => ko(new Error(tr('Ce format de vidéo n’est pas lisible sur cet appareil : filmez directement avec l’appareil photo.')));
    v.src = URL.createObjectURL(fichier);
  });
}

// Recompression : on rejoue la vidéo dans le navigateur en la réenregistrant à faible débit (jusqu'à 15 secondes)
async function recompresser(video, secondes) {
  if (typeof MediaRecorder === 'undefined' || !video.captureStream) throw new Error(tr('Vidéo trop lourde ou trop longue (20 secondes et 8 Mo au plus) : filmez 15 secondes en qualité normale.'));
  const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const type = types.find((t) => MediaRecorder.isTypeSupported?.(t));
  if (!type) throw new Error(tr('Vidéo trop lourde ou trop longue (20 secondes et 8 Mo au plus) : filmez 15 secondes en qualité normale.'));
  video.muted = false; video.volume = 0.01; // le son est gardé dans le flux ; il est à peine audible pendant la compression
  const flux = video.captureStream();
  const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 1_100_000, audioBitsPerSecond: 64_000 });
  const morceaux = [];
  rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
  const fini = new Promise((ok) => { rec.onstop = ok; });
  rec.start(500);
  await video.play();
  await new Promise((ok) => { const t = setTimeout(ok, Math.min(secondes, 15) * 1000 + 300); video.onended = () => { clearTimeout(t); ok(); }; });
  video.pause();
  rec.stop();
  await fini;
  return new Blob(morceaux, { type: type.split(';')[0] });
}

/** Renvoie l'adresse de données (data:video/…;base64,…) prête à envoyer, ou lève une erreur lisible par le commerçant. */
export async function preparerVideo(fichier, surEtat = () => {}) {
  if (!fichier || !/^video\//.test(fichier.type)) throw new Error(tr('Choisissez un fichier vidéo.'));
  const video = await ouvrirVideo(fichier);
  const duree = video.duration;
  if (fichier.size <= STORY_OCTETS_MAX * 0.9 && duree <= STORY_SECONDES_MAX + 1 && /^video\/(mp4|webm|quicktime)$/.test(fichier.type)) return lireDataUrl(fichier);
  surEtat(tr('Compression de la vidéo…'));
  const blob = await recompresser(video, Math.min(duree || 15, 15));
  if (blob.size > STORY_OCTETS_MAX) throw new Error(tr('Vidéo encore trop lourde après compression : filmez 15 secondes.'));
  if (blob.size < 1500) throw new Error(tr('La compression a échoué : filmez directement une vidéo courte avec l’appareil photo.'));
  return lireDataUrl(blob);
}
