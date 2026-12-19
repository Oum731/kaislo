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
