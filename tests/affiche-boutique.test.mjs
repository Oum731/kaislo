// Affiche imprimable d'une boutique : le nom d'un commerce ne peut pas injecter de code, le QR porte le lien direct.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageAffiche, lienDirectBoutique } from '../src/lib/affiche-boutique.js';
import { VILLES_SEO, lienVille } from '../src/lib/villes-seo.js';

test('affiche : nom échappé, textes présents, QR en image', () => {
  const h = pageAffiche({ nom: 'Chez <script>alert(1)</script> & Fils', lien: 'https://kaislo.com/?b=chez-fils', textes: { sous: 'Sous', titre: 'Scannez', lien: 'kaislo.com/?b=chez-fils', pied: 'Pied' } });
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('&lt;script&gt;'));
  assert.ok(h.includes('data:image/svg+xml'));
  assert.ok(h.includes('Scannez'));
});
test('lien direct et pages locales', () => {
  assert.equal(lienDirectBoutique('chez-karim'), 'https://kaislo.com/?b=chez-karim');
  assert.equal(lienDirectBoutique(''), '');
  assert.equal(lienVille(VILLES_SEO[0]), '/logiciel-de-caisse/casablanca/');
  assert.equal(new Set(VILLES_SEO.map((v) => v.slug)).size, VILLES_SEO.length);
});
