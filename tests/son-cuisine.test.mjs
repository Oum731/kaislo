// Son de la cuisine : qui est prévenu, et quand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evenementsCuisine } from '../src/lib/son-cuisine.js';

const maintenant = Date.parse('2026-12-05T12:00:00Z');
const il_y_a = (s) => new Date(maintenant - s * 1000).toISOString();
const billet = (id, statut, plus = {}) => ({ id, statut, le: il_y_a(10), appareil: 'tel-serveur', vendeurNom: 'Hassan', ...plus });
const opts = (plus = {}) => ({ appareil: 'tel-cuisine', nom: 'Chef', maintenant, ...plus });

test('le premier chargement ne sonne pas ; un billet qui arrive ensuite d’un autre appareil sonne', () => {
  const vus = new Map();
  assert.deepEqual(evenementsCuisine([billet('a', 'attente')], vus, opts({ initialise: false })), { nouveaux: 0, prets: 0 });
  assert.equal(vus.get('a'), 'attente');
  assert.equal(evenementsCuisine([billet('a', 'attente'), billet('b', 'attente')], vus, opts({ initialise: true })).nouveaux, 1);
  assert.equal(evenementsCuisine([billet('a', 'attente'), billet('b', 'attente')], vus, opts({ initialise: true })).nouveaux, 0, 'déjà vu : pas de second son');
});

test('ses propres envois et les vieux billets (récupérés à la connexion) ne sonnent pas', () => {
  const vus = new Map();
  const mien = billet('m', 'attente', { appareil: 'tel-cuisine' });
  const vieux = billet('v', 'attente', { le: il_y_a(600) });
  assert.equal(evenementsCuisine([mien, vieux], vus, opts({ initialise: true })).nouveaux, 0);
});

test('un plat prêt sonne pour le serveur qui l’a envoyé, pas pour les autres, et seulement s’il vient de passer à « prêt »', () => {
  const vus = new Map([['a', 'attente'], ['b', 'attente']]);
  const liste = [billet('a', 'pret', { pretLe: il_y_a(5) }), billet('b', 'pret', { pretLe: il_y_a(5), vendeurNom: 'Awa' })];
  assert.equal(evenementsCuisine(liste, vus, { appareil: 'tel-serveur', nom: 'Hassan', maintenant, initialise: true }).prets, 1);
  assert.equal(evenementsCuisine(liste, vus, { appareil: 'tel-serveur', nom: 'Hassan', maintenant, initialise: true }).prets, 0, 'déjà annoncé');
  const ancien = new Map([['c', 'attente']]);
  assert.equal(evenementsCuisine([billet('c', 'pret', { pretLe: il_y_a(900) })], ancien, { appareil: 'x', nom: 'Hassan', maintenant, initialise: true }).prets, 0, 'prêt depuis longtemps');
});
