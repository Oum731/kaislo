// Réapprovisionnement : quoi commander à qui, sans doublon tant que la marchandise n'est pas arrivée. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aCommander, commandesEnAttente, fournisseurDe, texteBonDeCommande } from '../src/lib/donnees/reappro.js';

const p = (id, nom, extra = {}) => ({ id, nom, actif: true, suiviStock: true, stockActuel: 2, seuilAlerte: 5, unite: 'carton', ...extra });
const base = () => ({
  fournisseurs: [{ id: 'f1', nom: 'Grossiste A', telephone: '+212600000001' }, { id: 'f2', nom: 'Laiterie B', telephone: '' }],
  produits: [p('p1', 'Huile', { fournisseurId: 'f1', stockCible: 20 }), p('p2', 'Lait', { stockActuel: 0 }), p('p3', 'Sucre', { stockActuel: 50 }), p('p4', 'Thé', { stockActuel: 1, suiviStock: false }), p('p5', 'Farine')],
  achats: [{ id: 'a1', date: '2026-10-01T10:00:00.000Z', fournisseurId: 'f2', lignes: [{ produitId: 'p2' }] }],
  commandesFournisseurs: [],
});

test('articles bas : cible − stock, groupés par fournisseur (choisi ou dernier achat) ; les autres sont à part', () => {
  const r = aCommander(base());
  assert.deepEqual(r.commandes.map((c) => [c.fournisseurNom, c.lignes.map((l) => [l.produitNom, l.quantite])]), [['Grossiste A', [['Huile', 18]]], ['Laiterie B', [['Lait', 15]]]]);
  assert.deepEqual(r.sansFournisseur.map((l) => l.produitNom), ['Farine']);
  assert.equal(fournisseurDe(base().produits[1], base()), 'f2');
});

test('déjà commandé : plus proposé ; une fois reçu (achat enregistré), le stock réel décide', () => {
  const d = base();
  d.commandesFournisseurs = [{ id: 'c1', date: '2026-11-01T09:00:00.000Z', fournisseurId: 'f1', statut: 'envoyee', lignes: [{ produitId: 'p1', quantite: 18 }] }];
  assert.equal(aCommander(d).commandes.some((c) => c.fournisseurId === 'f1'), false);
  assert.equal(commandesEnAttente(d).length, 1);
  d.achats.push({ id: 'a2', date: '2026-11-03T09:00:00.000Z', fournisseurId: 'f1', lignes: [{ produitId: 'p1' }] });
  assert.equal(commandesEnAttente(d).length, 0);
  assert.equal(aCommander(d).commandes.some((c) => c.fournisseurId === 'f1'), true, 'le stock est toujours bas : on repropose');
});

test('bon de commande lisible', () => {
  const t = texteBonDeCommande({ nom: 'Épicerie Awa', telephone: '0600' }, aCommander(base()).commandes[0]);
  assert.match(t, /• Huile : 18 carton/);
  assert.match(t, /Épicerie Awa · 0600/);
});
