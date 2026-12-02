// Comptabilité et TVA : HT/TVA par taux, remise au prorata, achats, récapitulatif, CSV. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tauxDe, sansTaxe, ventilerVente, construireCompta, bornesCompta, tableauEnCsv } from '../src/lib/donnees/compta.js';

const commerce = { devise: 'MAD', tva: { actif: true, taux: 20, numero: 'IF123' } };
const produits = new Map([['a', { id: 'a', tva: 10 }], ['b', { id: 'b' }], ['c', { id: 'c', tva: 0 }]]);
const jour = '2026-11-10T10:00:00.000Z';

test('taux : celui de l’article, sinon le taux par défaut ; zéro si la TVA est désactivée', () => {
  assert.equal(tauxDe(produits.get('a'), commerce), 10);
  assert.equal(tauxDe(produits.get('b'), commerce), 20);
  assert.equal(tauxDe(produits.get('c'), commerce), 0);
  assert.equal(tauxDe(produits.get('a'), { tva: { actif: false, taux: 20 } }), 0);
});

test('HT et TVA : 120 TTC à 20 % = 100 HT + 20 de TVA', () => {
  assert.deepEqual(sansTaxe(120, 20, 'MAD'), { ht: 100, tva: 20, ttc: 120 });
  assert.deepEqual(sansTaxe(110, 10, 'MAD'), { ht: 100, tva: 10, ttc: 110 });
});

test('un ticket à deux taux est ventilé ; une remise est répartie et le total TTC reste celui du ticket', () => {
  const v = { total: 198, lignes: [{ produitId: 'a', total: 110 }, { produitId: 'b', total: 120 }] }; // 230 − 32 de remise
  const r = ventilerVente(v, produits, commerce, 'MAD');
  assert.deepEqual(r.map((x) => x.taux), [10, 20]);
  assert.equal(Math.round(r.reduce((n, x) => n + x.ttc, 0) * 100) / 100, 198);
  assert.equal(Math.round(r.reduce((n, x) => n + x.ht + x.tva, 0) * 100) / 100, 198);
  const sansRemise = ventilerVente({ total: 230, lignes: v.lignes }, produits, commerce, 'MAD');
  assert.deepEqual(sansRemise.map((x) => [x.ht, x.tva]), [[100, 10], [100, 20]]);
});

test('compta du mois : ventes, achats, TVA à payer, ventes annulées ignorées, autre mois ignoré', () => {
  const d = {
    commerce, produits: [...produits.values()],
    ventes: [
      { id: 'v1', numero: 1, date: jour, total: 230, paiement: 'Espèces', lignes: [{ produitId: 'a', total: 110 }, { produitId: 'b', total: 120 }] },
      { id: 'v2', numero: 2, date: jour, total: 500, annulee: true, lignes: [{ produitId: 'b', total: 500 }] },
      { id: 'v3', numero: 3, date: '2026-10-10T10:00:00.000Z', total: 99, lignes: [{ produitId: 'b', total: 99 }] },
      { id: 'v4', numero: 4, date: jour, total: -120, retourDe: 'v1', lignes: [{ produitId: 'b', total: -120 }] },
    ],
    achats: [{ id: 'ac1', date: jour, fournisseurNom: 'Grossiste', numeroFacture: 'F-9', lignes: [{ produitId: 'b', total: 60 }] }],
    depenses: [{ id: 'd1', date: jour, categorie: 'loyer', note: 'Loyer', montant: 1000 }],
  };
  const c = construireCompta(d, 'mois', new Date('2026-11-15T12:00:00'));
  const recap = c.tableaux.find((t) => t.id === 'recap');
  assert.deepEqual(recap.lignes.map((l) => [l.taux, l.collectee, l.deductible]), [[10, 10, 0], [20, 0, 10]]);
  assert.equal(recap.total.collectee, 10); assert.equal(recap.total.deductible, 10); assert.equal(recap.total.aPayer, 0); // le retour annule la TVA collectée à 20 % ; l'achat la déduit
  assert.equal(c.tableaux.find((t) => t.id === 'ventes').lignes.length, 3);
  assert.equal(c.tableaux.find((t) => t.id === 'depenses').total.montant, 1000);
});

test('trimestre et CSV : dates, virgule décimale, pas de formule déguisée', () => {
  const { debut, fin } = bornesCompta('trimestre', new Date(2026, 4, 20));
  assert.equal(debut.getMonth(), 3); assert.equal(fin.getMonth(), 6);
  const csv = tableauEnCsv({ colonnes: [{ cle: 'n', titre: 'Nom', type: 'texte' }, { cle: 'm', titre: 'Montant', type: 'montant' }], lignes: [{ n: '=SOMME(A1)', m: 12.5 }, { n: 'a;b', m: 3 }] });
  assert.ok(csv.startsWith('﻿Nom;Montant'));
  assert.ok(csv.includes("'=SOMME(A1);12,5"));
  assert.ok(csv.includes('"a;b";3'));
});
