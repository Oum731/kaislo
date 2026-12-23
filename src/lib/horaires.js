// Horaires d'ouverture d'une boutique : un ou plusieurs créneaux { de: 'HH:MM', a: 'HH:MM', jours: [1..7] } (1 = lundi … 7 = dimanche).
// Format : { de, a, jours } pour un seul créneau (ancien format, toujours valable), et { de, a, jours, creneaux: [...] } quand il y en a
// plusieurs (midi et soir, week-end différent…) : de / a / jours recopient alors le premier créneau, pour les anciennes versions de l'application.
// Le calcul se fait avec l'heure de l'appareil du visiteur (le client est en général dans le pays de la boutique).
// Un créneau qui finit « avant » son début (18:00 → 02:00) passe minuit : il appartient au jour où il commence.
const minutes = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const jourIso = (date) => (date.getDay() === 0 ? 7 : date.getDay());
export const CRENEAUX_MAX = 4;

/** Les créneaux d'un horaire (tableau vide s'il n'y en a pas). */
export function creneauxDe(h) {
  if (!h) return [];
  const liste = Array.isArray(h.creneaux) && h.creneaux.length ? h.creneaux : [h];
  return liste.filter((c) => c && Array.isArray(c.jours) && c.jours.length && c.de && c.a);
}

/** Écrit les créneaux au format enregistré : null s'il n'y en a pas, l'ancien format pour un seul, avec « creneaux » pour plusieurs. */
export function horairesDepuisCreneaux(creneaux) {
  const l = (creneaux || []).filter((c) => c.jours?.length).map((c) => ({ de: c.de, a: c.a, jours: [...c.jours].sort() }));
  if (!l.length) return null;
  return l.length === 1 ? l[0] : { ...l[0], creneaux: l };
}

function ouvertMaintenant(c, t, aujourdhui, hier) {
  const de = minutes(c.de), a = minutes(c.a);
  if (a > de) return c.jours.includes(aujourdhui) && t >= de && t < a;
  return (c.jours.includes(aujourdhui) && t >= de) || (c.jours.includes(hier) && t < a);
}

/** Minutes avant la prochaine ouverture de ce créneau (et si c'est aujourd'hui), ou null. */
function prochaineOuverture(c, t, aujourdhui) {
  for (let i = 0; i <= 7; i++) {
    const j = ((aujourdhui - 1 + i) % 7) + 1;
    if (!c.jours.includes(j)) continue;
    const debut = i * 1440 + minutes(c.de);
    if (debut > t) return { attente: debut - t, heure: c.de, aujourdhui: i === 0 };
  }
  return null;
}

/** { ouvert, heure } : « heure » = l'heure de fermeture si ouvert, d'ouverture sinon ; null si pas d'horaires ou fermé tous les jours à venir. */
export function etatHoraires(h, date = new Date()) {
  const liste = creneauxDe(h);
  if (!liste.length) return null;
  const t = date.getHours() * 60 + date.getMinutes();
  const aujourdhui = jourIso(date), hier = aujourdhui === 1 ? 7 : aujourdhui - 1;
  const ouvert = liste.find((c) => ouvertMaintenant(c, t, aujourdhui, hier));
  if (ouvert) return { ouvert: true, heure: ouvert.a };
  // Fermé : la prochaine ouverture, tous créneaux confondus (aujourd'hui si elle n'est pas encore passée, sinon un autre jour)
  const suivantes = liste.map((c) => prochaineOuverture(c, t, aujourdhui)).filter(Boolean).sort((x, y) => x.attente - y.attente);
  return suivantes.length ? { ouvert: false, heure: suivantes[0].heure, aujourdhui: suivantes[0].aujourdhui } : null;
}

/** Lignes lisibles : « Tous les jours · 10:00–14:00 ». nomJour(j) donne le nom court d'un jour (1 = lundi). */
export function lignesHoraires(h, nomJour, texteTousLesJours) {
  return creneauxDe(h).map((c) => `${c.jours.length === 7 ? texteTousLesJours : c.jours.map(nomJour).join(', ')} · ${c.de}–${c.a}`);
}
