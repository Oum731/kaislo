// ------------------------------------------------------------
// PLANNING DE L'ÉQUIPE : un créneau par employé et par jour (collection « plannings », écrite par le gérant, lue par toute l'équipe).
//   créneau : { id, date: 'AAAA-MM-JJ', utilisateurId, debut: 'HH:MM', fin: 'HH:MM', note }
// Une fin avant le début = service de nuit (finit le lendemain). Deux créneaux d'un même employé ne peuvent pas se chevaucher.
// ------------------------------------------------------------

const minutes = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
export const heureValide = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t ?? ''));
const deux = (n) => String(n).padStart(2, '0');
export const jourIso = (date) => `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;

/** Durée d'un créneau en heures (service de nuit compris). */
export function dureeHeures(c) {
  let m = minutes(c.fin) - minutes(c.debut);
  if (m <= 0) m += 24 * 60;
  return Math.round(m / 60 * 100) / 100;
}

/** Les 7 jours (lundi → dimanche) de la semaine qui contient `ref` : [{ iso, date }]. */
export function joursDeLaSemaine(ref = new Date()) {
  const lundi = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - ((ref.getDay() + 6) % 7), 12);
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(lundi); d.setDate(lundi.getDate() + i); return { iso: jourIso(d), date: d }; });
}

/** Intervalle absolu [début, fin[ en minutes depuis le 1er jour du créneau (le lendemain compté en +1440). */
function intervalle(c) {
  const j = Date.UTC(...c.date.split('-').map((x, i) => (i === 1 ? Number(x) - 1 : Number(x)))) / 60000;
  const debut = j + minutes(c.debut);
  let fin = j + minutes(c.fin);
  if (fin <= debut) fin += 24 * 60;
  return [debut, fin];
}

/** Erreur à montrer pour un créneau à enregistrer, ou null. `existants` : les créneaux déjà planifiés (sans celui qu'on modifie). */
export function erreurCreneau(c, existants = []) {
  if (!c.utilisateurId) return 'Choisissez la personne';
  if (!/^\d{4}-\d\d-\d\d$/.test(c.date || '')) return 'Choisissez le jour';
  if (!heureValide(c.debut) || !heureValide(c.fin)) return 'Indiquez les heures de début et de fin (HH:MM)';
  if (c.debut === c.fin) return 'Le début et la fin ne peuvent pas être identiques';
  const [a, b] = intervalle(c);
  const autre = existants.find((x) => x.id !== c.id && x.utilisateurId === c.utilisateurId && (() => { const [d, f] = intervalle(x); return a < f && d < b; })());
  if (autre) return 'Cette personne a déjà un créneau qui se chevauche (' + autre.debut + '–' + autre.fin + ')';
  return null;
}

/** Heures planifiées d'une personne sur une liste de jours (iso). */
export function heuresPlanifiees(plannings, utilisateurId, jours) {
  const set = new Set(jours);
  return Math.round(plannings.filter((c) => c.utilisateurId === utilisateurId && set.has(c.date)).reduce((n, c) => n + dureeHeures(c), 0) * 100) / 100;
}

/** Prochains créneaux d'une personne à partir d'aujourd'hui (pour « Mon planning »). */
export function prochainsCreneaux(plannings, utilisateurId, aujourdhui = jourIso(new Date()), limite = 7) {
  return plannings.filter((c) => c.utilisateurId === utilisateurId && c.date >= aujourdhui).sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut)).slice(0, limite);
}
