import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lienProduit, messageProduit, adresseWhatsApp } from '../src/lib/partage-produit.js';

test('lien et message de partage d’un produit', () => {
  assert.equal(lienProduit('chez-awa', 'p1'), 'https://kaislo.com/?b=chez-awa&p=p1');
  assert.equal(lienProduit('chez-awa'), 'https://kaislo.com/?b=chez-awa');
  assert.equal(lienProduit('', 'p1'), '');
  assert.equal(lienProduit('chez awa', 'a&b'), 'https://kaislo.com/?b=chez%20awa&p=a%26b');
  const m = messageProduit({ nom: 'Poulet braisé', prix: '3 500 FCFA', boutique: 'Chez Awa', lien: 'https://kaislo.com/?b=chez-awa&p=p1' }, '{0} · {1} chez {2}. Commandez ici : {3}');
  assert.equal(m, 'Poulet braisé · 3 500 FCFA chez Chez Awa. Commandez ici : https://kaislo.com/?b=chez-awa&p=p1');
  assert.ok(adresseWhatsApp('a b').startsWith('https://wa.me/?text=a%20b'));
});
