// Vente au poids : ligne de vente, lecture d'une balance, étiquette de balance, stock retiré en poids. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerLignePoids, lirePoidsBalance, lireEtiquetteBalance, produitDeEtiquette, peutEtreAuPoids } from '../src/lib/donnees/poids.js';
import { avecStocks, departStock } from '../src/lib/donnees/stock.js';
import { sousTotal } from '../src/lib/donnees/vente.js';

const tomates = { id: 'p1', nom: 'Tomates', prix: 12, promo: null, prixAchat: 8, unite: 'kg', auPoids: true, plu: '12', actif: true };

test('ligne au poids : prix × poids, quantité 1, détail lisible, coût proportionnel', () => {
  const l = creerLignePoids(tomates, 1.25, 'MAD');
  assert.equal(l.total, 15); assert.equal(l.quantite, 1); assert.equal(l.poids, 1.25); assert.equal(l.coutUnitaire, 10);
  assert.equal(l.details[0], '1,25 kg × 12 / kg');
  assert.equal(sousTotal([l, creerLignePoids(tomates, 0.5, 'MAD')], 'MAD'), 21);
  assert.equal(creerLignePoids(tomates, 0.333, 'FCFA').total, 4); // arrondi à la devise
  assert.ok(peutEtreAuPoids(tomates) && !peutEtreAuPoids({ unite: 'pièce' }));
});

test('balance série : formats courants, grammes, instable ou vide ignorés', () => {
  assert.equal(lirePoidsBalance('ST,GS,  1.250kg'), 1.25);
  assert.equal(lirePoidsBalance('  0,350 kg'), 0.35);
  assert.equal(lirePoidsBalance('750 g'), 0.75);
  assert.equal(lirePoidsBalance('750 g', 'g'), 750);
  assert.equal(lirePoidsBalance('W: 02.500'), 2.5);
  assert.equal(lirePoidsBalance('US,GS,  1.250kg'), null);
  assert.equal(lirePoidsBalance('0.000 kg'), null);
  assert.equal(lirePoidsBalance(''), null);
});

test('étiquette de balance EAN-13 : clé de contrôle, article trouvé par son code, poids en kg', () => {
  // 2 00012 01250 + clé
  const sans = '200012012500'; let s = 0; for (let i = 0; i < 12; i++) s += Number(sans[i]) * (i % 2 ? 3 : 1);
  const code = sans + String((10 - (s % 10)) % 10);
  assert.deepEqual(lireEtiquetteBalance(code), { plu: '00012', grammes: 1250 });
  assert.equal(lireEtiquetteBalance(code.slice(0, 12) + ((Number(code[12]) + 1) % 10)), null);
  assert.equal(lireEtiquetteBalance('6111234567890'), null);
  const r = produitDeEtiquette(code, [tomates]);
  assert.equal(r.produit.id, 'p1'); assert.equal(r.quantite, 1.25);
  assert.equal(produitDeEtiquette(code, [{ ...tomates, plu: '99' }]), null);
});

test('le stock retire le poids vendu, pas « 1 »', () => {
  const p = { ...tomates, suiviStock: true, ...departStock(20, '2026-10-10T08:00:00.000Z') };
  const l = creerLignePoids(p, 1.25, 'MAD');
  const d = avecStocks({ commerce: { id: 'c', serveur: true }, produits: [p], mouvements: [], ventes: [{ id: 'v1', date: '2026-10-10T09:00:00.000Z', lignes: [{ ...l, quantite: 2 }, creerLignePoids(p, 0.5, 'MAD')] }] });
  assert.equal(d.produits[0].stockActuel, 20 - 2.5 - 0.5);
});
