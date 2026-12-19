// Analyse des ventes du gérant : catégories, classement, évolution et alertes. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyserVentes, evolution } from '../src/lib/donnees/analyse-ventes.js';

const ref = new Date(2026, 10, 18, 12); // mercredi 18 novembre 2026 ; la semaine commence le lundi 16
const quand = (m, j, h = 12) => new Date(2026, m, j, h).toISOString();
const ligne = (produitId, nom, quantite, total, coutUnitaire = null) => ({ produitId, produitNom: nom, nom, quantite, total, coutUnitaire }); // le coût est par unité
let n = 0;
const vente = (date, lignes) => ({ id: 'v' + ++n, numero: n, date, total: lignes.reduce((s, l) => s + l.total, 0), remise: 0, paiement: 'Espèces', vendeurId: 'u1', vendeurNom: 'A', lignes });
const d = () => ({
  commerce: { nom: 'Resto', devise: 'FCFA', modesPaiement: ['Espèces'] },
  categories: [{ id: 'c1', nom: 'Plats' }, { id: 'c2', nom: 'Boissons' }],
  produits: [
    { id: 'p1', nom: 'Pizza', categorieId: 'c1', actif: true }, { id: 'p2', nom: 'Salade', categorieId: 'c1', actif: true },
    { id: 'p3', nom: 'Limonade', categorieId: 'c2', actif: true, suiviStock: true, stockActuel: 3, seuilAlerte: 5 },
  ],
  depenses: [], remboursements: [],
  ventes: [
    // semaine du 9 au 15 novembre (précédente)
    vente(quand(10, 10), [ligne('p1', 'Pizza', 10, 10000, 400), ligne('p2', 'Salade', 8, 4000, 125), ligne('p3', 'Limonade', 10, 3000, 50)]),
    // semaine du 16 au 22 (courante)
    vente(quand(10, 17), [ligne('p1', 'Pizza', 15, 15000, 400), ligne('p2', 'Salade', 2, 1000, 125), ligne('p3', 'Limonade', 20, 6000, 50)]),
  ],
});

test('évolution : pas de pourcentage quand il n’y avait rien avant', () => {
  assert.equal(evolution(150, 100), 50);
  assert.equal(evolution(50, 100), -50);
  assert.equal(evolution(50, 0), null);
});

test('catégories : part, montant et évolution par rapport à la semaine précédente', () => {
  const a = analyserVentes(d(), 'semaine', ref);
  assert.equal(a.total, 22000);
  assert.equal(a.evolutionTotal, 29); // 17 000 → 22 000
  assert.deepEqual(a.categories.map((c) => [c.nom, c.total, c.part, c.evolution]), [['Plats', 16000, 73, 14], ['Boissons', 6000, 27, 100]]);
});

test('articles : classement par chiffre d’affaires avec marge et évolution', () => {
  const a = analyserVentes(d(), 'semaine', ref);
  assert.deepEqual(a.classement.map((x) => x.nom), ['Pizza', 'Limonade', 'Salade']);
  const pizza = a.classement[0];
  assert.equal(pizza.marge, 9000);
  assert.equal(pizza.tauxMarge, 60);
  assert.equal(pizza.evolution, 50);
  assert.deepEqual(a.meilleureMarge.map((x) => x.nom), ['Pizza', 'Limonade']); // la salade (2 vendues, moins de 5) est trop peu vendue pour être citée
});

test('à surveiller : un article qui chute de 40 % ou plus, et le stock bas', () => {
  const a = analyserVentes(d(), 'semaine', ref);
  assert.deepEqual(a.enBaisse, [{ nom: 'Salade', quantite: 2, avant: 8 }]);
  assert.deepEqual(a.stockBas, [{ nom: 'Limonade', reste: 3 }]);
});

test('période en cours : comparée au même moment de la période précédente, pas à toute la période', () => {
  const donnees = d();
  donnees.ventes.push(vente(quand(10, 13), [ligne('p1', 'Pizza', 10, 10000, 400)])); // vendredi de la semaine précédente
  const mercredi = new Date(2026, 10, 18, 12);
  const enCours = analyserVentes(donnees, 'semaine', mercredi, mercredi);
  assert.equal(enCours.enCours, true);
  assert.equal(enCours.evolutionTotal, 29, 'le vendredi précédent n’est pas encore « arrivé » : 17 000 → 22 000');
  const terminee = analyserVentes(donnees, 'semaine', mercredi, new Date(2026, 10, 30, 12));
  assert.equal(terminee.enCours, false);
  assert.equal(terminee.evolutionTotal, -19, 'semaine finie : toute la semaine précédente (27 000) compte');
});

test('période sans vente : marqué vide, rien d’inventé', () => {
  const a = analyserVentes(d(), 'jour', new Date(2026, 10, 1, 12));
  assert.equal(a.vide, true);
  assert.deepEqual(a.categories, []);
  assert.equal(a.evolutionTotal, null);
});
