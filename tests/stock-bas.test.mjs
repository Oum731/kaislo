// Alerte de stock bas : un article n'est signalé qu'au moment où il passe sous son seuil. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passagesStockBas } from '../src/lib/donnees/stock-bas.js';

const p = (id, stockActuel, extra = {}) => ({ id, nom: 'Article ' + id, suiviStock: true, actif: true, seuilAlerte: 5, stockActuel, ...extra });
const d = (...produits) => ({ produits });

test('un article qui passe de 8 à 4 (seuil 5) est signalé', () => {
  const r = passagesStockBas(d(p('a', 8)), d(p('a', 4)));
  assert.deepEqual(r.map((x) => [x.id, x.stock, x.seuil]), [['a', 4, 5]]);
});

test('pas d’alerte tant qu’il reste au-dessus du seuil, ni quand il était déjà sous le seuil', () => {
  assert.deepEqual(passagesStockBas(d(p('a', 10)), d(p('a', 7))), []);
  assert.deepEqual(passagesStockBas(d(p('a', 4)), d(p('a', 3))), [], 'déjà bas : une seule alerte');
});

test('atteindre exactement le seuil ou la rupture est signalé ; une entrée de stock ne l’est pas', () => {
  assert.equal(passagesStockBas(d(p('a', 6)), d(p('a', 5))).length, 1);
  assert.equal(passagesStockBas(d(p('a', 2)), d(p('a', 0))).length, 0, 'déjà sous le seuil');
  assert.equal(passagesStockBas(d(p('a', 3)), d(p('a', 20))).length, 0);
});

test('stock non suivi, article désactivé, nouvel article ou seuil relevé : pas d’alerte', () => {
  assert.equal(passagesStockBas(d(p('a', 8, { suiviStock: false })), d(p('a', 2, { suiviStock: false }))).length, 0);
  assert.equal(passagesStockBas(d(p('a', 8)), d(p('a', 2, { actif: false }))).length, 0);
  assert.equal(passagesStockBas(d(), d(p('a', 1))).length, 0, 'article tout neuf');
  assert.equal(passagesStockBas(d(p('a', 8)), d(p('a', 8, { seuilAlerte: 10 }))).length, 0, 'stock inchangé');
});

test('plusieurs articles : le plus bas d’abord ; seuil propre à chaque article', () => {
  const r = passagesStockBas(d(p('a', 9), p('b', 5, { seuilAlerte: 3 }), p('c', 4)), d(p('a', 1), p('b', 2, { seuilAlerte: 3 }), p('c', 3)));
  assert.deepEqual(r.map((x) => x.id), ['a', 'b'], 'c était déjà sous son seuil');
});
