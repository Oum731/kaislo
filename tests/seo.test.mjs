// Adresses lisibles des pages « Découvrir » : mêmes règles en JS et en PHP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { slugSeo, adresseDecouvrir, lireAdresseDecouvrir } from '../src/lib/donnees/seo.js';

const EXEMPLES = [
  ['Poulet braisé', 'poulet-braise'], ['Brochettes de bœuf (x5)', 'brochettes-de-boeuf'], ['Saint-Louis', 'saint-louis'], ['  Thiéboudienne  ', 'thieboudienne'],
  ['Café Crème & Pâtisserie', 'cafe-creme-patisserie'], ['Jus d’orange 33cl', 'jus-d-orange-33cl'], ['Fès', 'fes'], ['N’Djamena', 'n-djamena'], ['!!!', ''], ['', ''],
];

test('slugSeo : minuscules, sans accents, sans parenthèses, tirets', () => {
  for (const [entree, attendu] of EXEMPLES) assert.equal(slugSeo(entree), attendu, entree);
});

test('le serveur PHP produit les mêmes adresses que l’application', () => {
  const code = `require 'api/lib/outils.php'; require 'api/lib/boutique-page.php'; require 'api/lib/decouvrir.php'; echo json_encode(array_map(fn($x) => slugSeo($x[0]), ${JSON.stringify(EXEMPLES)}));`;
  const r = JSON.parse(execFileSync('php', ['-r', code], { encoding: 'utf8' }));
  assert.deepEqual(r, EXEMPLES.map((x) => x[1]));
});

test('adresses : construction et lecture', () => {
  assert.equal(adresseDecouvrir('MA', 'casablanca', 'poulet-braise'), '/decouvrir/ma/casablanca/poulet-braise/');
  assert.equal(adresseDecouvrir('MA', 'casablanca'), '/decouvrir/ma/casablanca/');
  assert.equal(adresseDecouvrir('MA'), '/decouvrir/ma/');
  assert.deepEqual(lireAdresseDecouvrir('/decouvrir/ma/casablanca/poulet-braise/'), { pays: 'MA', ville: 'casablanca', produit: 'poulet-braise' });
  assert.deepEqual(lireAdresseDecouvrir('/decouvrir/ci'), { pays: 'CI', ville: '', produit: '' });
  assert.equal(lireAdresseDecouvrir('/vendeurs/'), null);
  assert.equal(lireAdresseDecouvrir('/decouvrir/maroc/'), null);
  assert.equal(lireAdresseDecouvrir('/decouvrir/ma/a/b/c/'), null);
});
