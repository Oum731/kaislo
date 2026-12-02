// Planning de l'équipe : durées, nuit, chevauchements, semaine, heures. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dureeHeures, erreurCreneau, joursDeLaSemaine, heuresPlanifiees, prochainsCreneaux } from '../src/lib/donnees/planning.js';

const c = (id, date, debut, fin, utilisateurId = 'u1') => ({ id, date, debut, fin, utilisateurId });

test('durée : journée, demi-heures, service de nuit', () => {
  assert.equal(dureeHeures(c('1', '2026-11-02', '08:00', '16:30')), 8.5);
  assert.equal(dureeHeures(c('2', '2026-11-02', '22:00', '06:00')), 8);
});

test('chevauchement : même personne seulement, nuit comprise, modification de soi-même permise', () => {
  const existants = [c('a', '2026-11-02', '08:00', '12:00'), c('n', '2026-11-03', '22:00', '06:00')];
  assert.match(erreurCreneau(c('x', '2026-11-02', '11:00', '15:00'), existants), /chevauche/);
  assert.equal(erreurCreneau(c('x', '2026-11-02', '12:00', '15:00'), existants), null);
  assert.equal(erreurCreneau(c('x', '2026-11-02', '11:00', '15:00', 'u2'), existants), null, 'autre personne');
  assert.match(erreurCreneau(c('x', '2026-11-04', '05:00', '07:00'), existants), /chevauche/, 'le service de nuit finit le lendemain à 6 h');
  assert.equal(erreurCreneau(c('a', '2026-11-02', '09:00', '12:00'), existants), null, 'on modifie le créneau existant');
  assert.match(erreurCreneau(c('x', '2026-11-02', '8:00', '12:00'), []), /heures/);
  assert.match(erreurCreneau({ date: '2026-11-02', debut: '08:00', fin: '12:00' }, []), /personne/);
});

test('semaine du lundi au dimanche, heures planifiées, prochains créneaux', () => {
  const s = joursDeLaSemaine(new Date(2026, 10, 5, 12)); // jeudi 5 novembre 2026
  assert.equal(s[0].iso, '2026-11-02'); assert.equal(s[6].iso, '2026-11-08');
  const plan = [c('a', '2026-11-02', '08:00', '12:00'), c('b', '2026-11-03', '08:00', '12:30'), c('c', '2026-11-12', '08:00', '12:00')];
  assert.equal(heuresPlanifiees(plan, 'u1', s.map((j) => j.iso)), 8.5);
  assert.deepEqual(prochainsCreneaux(plan, 'u1', '2026-11-03').map((x) => x.id), ['b', 'c']);
});
