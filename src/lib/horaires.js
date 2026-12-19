// Horaires d'ouverture d'une boutique : { de: 'HH:MM', a: 'HH:MM', jours: [1..7] } (1 = lundi … 7 = dimanche).
// Le calcul se fait avec l'heure de l'appareil du visiteur (le client est en général dans le pays de la boutique).
// Une plage qui finit « avant » son début (18:00 → 02:00) passe minuit : elle appartient au jour où elle commence.
const minutes = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const jourIso = (date) => (date.getDay() === 0 ? 7 : date.getDay());

/** { ouvert, heure } : « heure » = l'heure de fermeture si ouvert, d'ouverture sinon ; null si pas d'horaires ou fermé tous les jours à venir. */
export function etatHoraires(h, date = new Date()) {
  if (!h || !Array.isArray(h.jours) || !h.jours.length) return null;
  const t = date.getHours() * 60 + date.getMinutes();
  const de = minutes(h.de), a = minutes(h.a);
  const aujourdhui = jourIso(date), hier = aujourdhui === 1 ? 7 : aujourdhui - 1;
  const passeMinuit = a <= de;
  if (!passeMinuit) {
    if (h.jours.includes(aujourdhui) && t >= de && t < a) return { ouvert: true, heure: h.a };
  } else {
    if (h.jours.includes(aujourdhui) && t >= de) return { ouvert: true, heure: h.a };
    if (h.jours.includes(hier) && t < a) return { ouvert: true, heure: h.a };
  }
  // Fermé : prochaine ouverture (aujourd'hui si elle n'est pas encore passée, sinon le prochain jour ouvré)
  if (h.jours.includes(aujourdhui) && t < de) return { ouvert: false, heure: h.de, aujourdhui: true };
  for (let i = 1; i <= 7; i++) {
    const j = ((aujourdhui - 1 + i) % 7) + 1;
    if (h.jours.includes(j)) return { ouvert: false, heure: h.de, aujourdhui: false };
  }
  return null;
}
