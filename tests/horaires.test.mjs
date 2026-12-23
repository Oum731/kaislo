// Horaires d'ouverture des boutiques : ouvert ou fermé selon l'heure, plage qui passe minuit. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etatHoraires } from '../src/lib/horaires.js';

// 2026-12-21 est un lundi
const quand = (jour, hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(2026, 11, 20 + jour, h, m); };
const semaine = { de: '08:00', a: '22:00', jours: [1, 2, 3, 4, 5, 6] };

test('ouvert pendant la plage, avec l’heure de fermeture', () => {
  assert.deepEqual(etatHoraires(semaine, quand(1, '12:30')), { ouvert: true, heure: '22:00' });
  assert.deepEqual(etatHoraires(semaine, quand(1, '08:00')), { ouvert: true, heure: '22:00' });
});
test('fermé avant l’ouverture (aujourd’hui) et après la fermeture (prochain jour ouvré)', () => {
  assert.deepEqual(etatHoraires(semaine, quand(1, '07:59')), { ouvert: false, heure: '08:00', aujourdhui: true });
  assert.deepEqual(etatHoraires(semaine, quand(1, '22:00')), { ouvert: false, heure: '08:00', aujourdhui: false });
});
test('fermé le dimanche, qui n’est pas dans les jours', () => {
  assert.deepEqual(etatHoraires(semaine, quand(7, '12:00')), { ouvert: false, heure: '08:00', aujourdhui: false });
});
test('plage qui passe minuit : ouverte tard le soir et tôt le lendemain', () => {
  const nuit = { de: '18:00', a: '02:00', jours: [5, 6] }; // vendredi et samedi soir
  assert.equal(etatHoraires(nuit, quand(5, '23:00')).ouvert, true);
  assert.equal(etatHoraires(nuit, quand(6, '01:00')).ouvert, true, 'samedi 1 h : encore la soirée du vendredi');
  assert.equal(etatHoraires(nuit, quand(7, '01:00')).ouvert, true, 'dimanche 1 h : encore la soirée du samedi');
  assert.equal(etatHoraires(nuit, quand(7, '03:00')).ouvert, false);
  assert.equal(etatHoraires(nuit, quand(1, '01:00')).ouvert, false, 'lundi 1 h : le dimanche soir n’est pas ouvert');
});
test('sans horaires ou sans jour : rien à afficher', () => {
  assert.equal(etatHoraires(null), null);
  assert.equal(etatHoraires({ de: '08:00', a: '22:00', jours: [] }), null);
});

// ---- Plusieurs créneaux (midi et soir, week-end différent)
import { creneauxDe, horairesDepuisCreneaux, lignesHoraires } from '../src/lib/horaires.js';
const midiSoir = { de: '11:30', a: '14:30', jours: [1, 2, 3, 4, 5, 6, 7], creneaux: [{ de: '11:30', a: '14:30', jours: [1, 2, 3, 4, 5, 6, 7] }, { de: '18:30', a: '23:00', jours: [1, 2, 3, 4, 5, 6, 7] }] };

test('midi et soir : ouvert à chaque service, fermé entre les deux', () => {
  assert.deepEqual(etatHoraires(midiSoir, quand(2, '12:00')), { ouvert: true, heure: '14:30' });
  assert.deepEqual(etatHoraires(midiSoir, quand(2, '19:00')), { ouvert: true, heure: '23:00' });
  assert.deepEqual(etatHoraires(midiSoir, quand(2, '16:00')), { ouvert: false, heure: '18:30', aujourdhui: true }, 'la prochaine ouverture est celle du soir');
  assert.deepEqual(etatHoraires(midiSoir, quand(2, '23:30')), { ouvert: false, heure: '11:30', aujourdhui: false }, 'après le soir : demain midi');
  assert.deepEqual(etatHoraires(midiSoir, quand(2, '09:00')), { ouvert: false, heure: '11:30', aujourdhui: true });
});

test('week-end différent : le samedi ouvre plus tard et ferme plus tard', () => {
  const h = horairesDepuisCreneaux([{ de: '10:00', a: '22:00', jours: [1, 2, 3, 4, 5] }, { de: '12:00', a: '01:00', jours: [6, 7] }]);
  assert.equal(etatHoraires(h, quand(3, '10:30')).ouvert, true);
  assert.equal(etatHoraires(h, quand(6, '10:30')).ouvert, false);
  assert.deepEqual(etatHoraires(h, quand(6, '10:30')), { ouvert: false, heure: '12:00', aujourdhui: true });
  assert.equal(etatHoraires(h, quand(6, '23:30')).ouvert, true);
  assert.equal(etatHoraires(h, quand(7, '00:30')).ouvert, true, 'dimanche 0 h 30 : encore la soirée du samedi');
});

test('format enregistré : un créneau = ancien format ; plusieurs = recopie du premier + liste', () => {
  assert.deepEqual(horairesDepuisCreneaux([{ de: '08:00', a: '22:00', jours: [3, 1] }]), { de: '08:00', a: '22:00', jours: [1, 3] });
  const deux = horairesDepuisCreneaux([{ de: '11:00', a: '14:00', jours: [1] }, { de: '18:00', a: '22:00', jours: [1] }]);
  assert.equal(deux.de, '11:00');
  assert.equal(deux.creneaux.length, 2);
  assert.equal(horairesDepuisCreneaux([{ de: '08:00', a: '22:00', jours: [] }]), null, 'un créneau sans jour est ignoré');
  assert.equal(horairesDepuisCreneaux([]), null);
  assert.deepEqual(creneauxDe({ de: '08:00', a: '22:00', jours: [1] }).length, 1, 'ancien format lu tel quel');
  assert.deepEqual(creneauxDe(null), []);
});

test('lignes lisibles', () => {
  const nom = (j) => 'J' + j;
  assert.deepEqual(lignesHoraires(midiSoir, nom, 'Tous les jours'), ['Tous les jours · 11:30–14:30', 'Tous les jours · 18:30–23:00']);
  assert.deepEqual(lignesHoraires({ de: '08:00', a: '12:00', jours: [1, 2] }, nom, 'Tous'), ['J1, J2 · 08:00–12:00']);
});
