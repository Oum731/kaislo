// Suppléments déjà enregistrés : proposés à partir des articles du commerce seulement, sans doublon ni retour sur l'article en cours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupesExistants, optionsConnues, prixHabituel } from '../src/lib/donnees/options-existantes.js';

const sauces = { id: 'g1', nom: 'Suppléments', type: 'multiple', obligatoire: false, options: [{ id: 'o1', nom: 'Sauce piment', prix: 200 }, { id: 'o2', nom: 'Fromage', prix: 300 }] };
const produits = [
  { id: 'p1', nom: 'Poulet', groupes: [sauces, { id: 'g2', nom: 'Accompagnement', type: 'unique', obligatoire: true, options: [{ id: 'o3', nom: 'Riz', prix: 0 }, { id: 'o4', nom: 'Attiéké', prix: 0 }] }] },
  { id: 'p2', nom: 'Poisson', groupes: [{ ...sauces, id: 'g9' }] }, // même groupe, déjà vu sur un autre article
  { id: 'p3', nom: 'Alloco', groupes: [{ id: 'g3', nom: 'Vide', type: 'multiple', options: [{ id: 'x', nom: '  ', prix: 5 }] }] }, // sans option nommée : ignoré
  { id: 'p4', nom: 'Boisson' },
];

test('groupes déjà utilisés : sans doublon, du plus utilisé au moins utilisé, sans groupe vide', () => {
  const g = groupesExistants(produits);
  assert.deepEqual(g.map((x) => x.nom), ['Suppléments', 'Accompagnement']);
  assert.equal(g[0].nb, 2);
  assert.equal(g[0].options.length, 2);
  assert.ok(!('id' in g[0]) && !('id' in g[0].options[0]), 'aucun identifiant repris : le nouvel article crée les siens');
});

test('l’article en cours et ses groupes ne sont pas reproposés', () => {
  assert.deepEqual(groupesExistants(produits, { sauf: 'p1' }).map((x) => x.nom), ['Suppléments'], 'p2 garde le groupe Suppléments');
  assert.deepEqual(groupesExistants(produits, { deja: [sauces] }).map((x) => x.nom), ['Accompagnement']);
});

test('les propositions viennent uniquement des articles du commerce donné', () => {
  const autreCommerce = [{ id: 'q1', groupes: [{ nom: 'Boissons chères', type: 'multiple', options: [{ nom: 'Champagne', prix: 9999 }] }] }];
  assert.ok(!groupesExistants(produits).some((x) => x.nom === 'Boissons chères'));
  assert.ok(!optionsConnues(produits).some((o) => o.nom === 'Champagne'));
  assert.equal(groupesExistants(autreCommerce).length, 1, 'chaque commerce ne voit que les siens');
});

test('options connues : nom, prix le plus courant, recherche sans tenir compte de la casse', () => {
  const o = optionsConnues([...produits, { id: 'p5', groupes: [{ nom: 'S', type: 'multiple', options: [{ nom: 'fromage', prix: 300 }, { nom: 'Sauce piment', prix: 250 }] }] }]);
  assert.equal(prixHabituel(o, 'FROMAGE'), 300);
  assert.equal(prixHabituel(o, 'Sauce piment'), 200, '200 (2 fois) l’emporte sur 250 (1 fois)');
  assert.equal(prixHabituel(o, 'Inconnu'), null);
});
