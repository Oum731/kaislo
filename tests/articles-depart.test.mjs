// Articles de départ par métier (démarrage guidé) : un jeu pour chaque métier, catégories existantes, jamais de prix. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARTICLES_DEPART, articlesDepart } from '../src/lib/donnees/articles-depart.js';
import { TYPES_COMMERCE, CATEGORIES_DEPART } from '../src/lib/donnees/modeles.js';

test('chaque métier a ses articles de départ', () => {
  for (const t of TYPES_COMMERCE) assert.ok((ARTICLES_DEPART[t.id] || []).length >= 3, 'articles pour ' + t.id);
  assert.deepEqual(Object.keys(ARTICLES_DEPART).sort(), TYPES_COMMERCE.map((t) => t.id).sort());
});

test('chaque article tombe dans une catégorie de départ de son métier', () => {
  for (const [type, liste] of Object.entries(ARTICLES_DEPART)) {
    const noms = (CATEGORIES_DEPART[type] || CATEGORIES_DEPART.autre).map((c) => c.nom);
    for (const a of liste) assert.ok(noms.includes(a.categorie), `${type} : catégorie « ${a.categorie} » absente`);
  }
});

test('noms français et anglais présents, pas de doublon, jamais de prix', () => {
  for (const [type, liste] of Object.entries(ARTICLES_DEPART)) {
    assert.equal(new Set(liste.map((a) => a.nom)).size, liste.length, 'doublon dans ' + type);
    for (const a of liste) {
      assert.ok(a.nom && a.nomEn && a.emoji, `${type} : champ manquant`);
      assert.equal('prix' in a, false);
    }
  }
});

test('articlesDepart : métier inconnu → « autre », identifiants uniques', () => {
  const l = articlesDepart('inconnu');
  assert.ok(l.length >= 3);
  assert.equal(new Set(l.map((a) => a.id)).size, l.length);
});
