import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adresseRole } from '../src/lib/role-url.js';

test('devenir vendeur, commercial ou livreur : adresse du bon formulaire avec les coordonnées', () => {
  const c = { nom: 'Armand Tamafouo', telephone: '+212 6 98 18 77 21', pays: 'MA' };
  assert.equal(adresseRole('vendeur', c), '/app/?inscription=1&nom=Armand+Tamafouo&tel=%2B212+6+98+18+77+21&pays=MA');
  assert.ok(adresseRole('commercial', c).startsWith('/commercial/?inscription=1&nom='));
  assert.ok(adresseRole('livreur', c).startsWith('/livreurs/?inscription=1&'));
  assert.equal(adresseRole('vendeur'), '/app/?inscription=1');
  assert.equal(adresseRole('inconnu', c), null);
});
