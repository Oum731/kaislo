// Les métiers réglementés (pharmacie) ne sont pas proposés ; un ancien commerce de ce type est traité comme « Autre ». Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES_COMMERCE, typeCommerce } from '../src/lib/donnees/modeles.js';
import { FORMULES, formuleDuType } from '../src/lib/donnees/tarifs.js';

test('ni pharmacie ni salon à l\'inscription', () => {
  assert.ok(!TYPES_COMMERCE.some((t) => t.id === 'pharmacie'));
  assert.ok(!TYPES_COMMERCE.some((t) => /salon/i.test(t.nom)));
  assert.ok(TYPES_COMMERCE.some((t) => t.id === 'epicerie'));
});

test('un type inconnu (ancienne pharmacie) devient « Autre » et garde une formule de prix', () => {
  assert.equal(typeCommerce('pharmacie').id, 'autre');
  assert.ok(formuleDuType('pharmacie', FORMULES));
  assert.equal(formuleDuType('grossiste', FORMULES).id, 'pro');
});
