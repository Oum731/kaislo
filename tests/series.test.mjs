// Numéros de série et IMEI. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imeiValide, erreurSerie, serieVendue, seriesEnStock, listeDeSeries } from '../src/lib/donnees/series.js';
import { filtrerVentes } from '../src/lib/donnees/historique-ventes.js';

const vente = (numero, series, extra = {}) => ({ id: 'v' + numero, numero, date: '2026-10-10T10:00:00.000Z', total: 100, paiement: 'especes', lignes: [{ produitId: 'p1', produitNom: 'Téléphone X', quantite: 1, series }], ...extra });

test('IMEI : clé de contrôle (Luhn)', () => {
  assert.equal(imeiValide('490154203237518'), true);
  assert.equal(imeiValide('49-015420-323751-8'), true);
  assert.equal(imeiValide('490154203237519'), false);
  assert.equal(imeiValide('12345'), false);
});

test('numéro refusé : trop court, IMEI faux, déjà vendu ; un ticket annulé libère le numéro', () => {
  assert.match(erreurSerie('12'), /Indiquez/);
  assert.match(erreurSerie('490154203237519'), /pas valide/);
  const ventes = [vente(7, ['SN-ABC123']), vente(8, ['SN-ZZZ999'], { annulee: true })];
  assert.match(erreurSerie('sn abc123', ventes), /ticket n° 7/);
  assert.equal(erreurSerie('SN-ZZZ999', ventes), null);
  assert.equal(erreurSerie('490154203237518', ventes), null);
});

test('numéros en stock : reçus moins vendus', () => {
  const mouvements = [{ produitId: 'p1', series: ['A1111', 'B2222'] }, { produitId: 'p1', series: ['C3333'] }, { produitId: 'p2', series: ['D4444'] }];
  assert.deepEqual(seriesEnStock('p1', mouvements, [vente(1, ['B2222'])]), ['A1111', 'C3333']);
  assert.deepEqual(listeDeSeries('a1111\nB 2222, a1111; xy'), ['A1111', 'B2222']);
});

test('on retrouve une vente avec son IMEI dans l’historique', () => {
  const r = filtrerVentes([vente(1, ['490154203237518']), vente(2, ['SN-OTHER1'])], { periode: 'tout', recherche: '490154203237518' });
  assert.deepEqual(r.liste.map((v) => v.numero), [1]);
});
