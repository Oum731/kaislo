// Addition séparée : une table paie par personne, le reste reste ouvert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separerLignes } from '../src/lib/donnees/vente.js';

const ligne = (id, nom, prixUnitaire, quantite, plus = {}) => ({ produitId: id, nom, prixUnitaire, quantite, total: prixUnitaire * quantite, ...plus });
const table = () => [ligne('p1', 'Poulet braisé', 60, 3, { envoyee: true }), ligne('p2', 'Bissap', 12, 2, { envoyee: true }), ligne('p3', 'Dêguê', 15, 1)];

test('une personne paie 1 poulet et 1 bissap : le reste de la table garde 2 poulets, 1 bissap et le dessert', () => {
  const { choisies, reste } = separerLignes(table(), { 0: 1, 1: 1 }, 'MAD');
  assert.deepEqual(choisies.map((l) => [l.nom, l.quantite, l.total]), [['Poulet braisé', 1, 60], ['Bissap', 1, 12]]);
  assert.deepEqual(reste.map((l) => [l.nom, l.quantite, l.total]), [['Poulet braisé', 2, 120], ['Bissap', 1, 12], ['Dêguê', 1, 15]]);
  assert.equal(choisies.concat(reste).reduce((x, l) => x + l.total, 0), 60 * 3 + 12 * 2 + 15, 'rien ne se perd, rien ne se crée');
});

test('quantités bornées ; tout payer ne laisse rien ; rien choisi donne une liste vide', () => {
  const tout = separerLignes(table(), { 0: 99, 1: 99, 2: 99 }, 'MAD');
  assert.equal(tout.reste.length, 0);
  assert.deepEqual(tout.choisies.map((l) => l.quantite), [3, 2, 1]);
  assert.equal(separerLignes(table(), {}, 'MAD').choisies.length, 0);
  assert.equal(separerLignes(table(), { 0: -2, 1: 'abc' }, 'MAD').choisies.length, 0);
});

test('les indicateurs de chaque ligne sont conservés (envoyée en cuisine ou non) et la table de départ n’est pas modifiée', () => {
  const depart = table();
  const { choisies, reste } = separerLignes(depart, { 2: 1 }, 'MAD');
  assert.equal(choisies[0].envoyee, undefined);
  assert.equal(reste[0].envoyee, true);
  assert.deepEqual(depart, table());
});

test('arrondi en francs CFA (sans centimes) et en dirhams (2 décimales)', () => {
  const l = [ligne('p', 'Jus', 1250.5, 3)];
  assert.equal(separerLignes(l, { 0: 1 }, 'FCFA').reste[0].total, Math.round(1250.5 * 2));
  assert.equal(separerLignes([ligne('p', 'Thé', 3.333, 3)], { 0: 1 }, 'MAD').reste[0].total, 6.67);
});
