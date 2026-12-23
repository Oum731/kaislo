// La carte de suivi de livraison (Leaflet) charge ses tuiles depuis OpenStreetMap : la politique de sécurité du site doit les autoriser,
// sinon le navigateur les bloque et la carte reste grise. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('les tuiles de la carte de suivi sont autorisées par la politique de sécurité (img-src)', () => {
  const carte = fs.readFileSync('src/components/site/CarteSuivi.jsx', 'utf8');
  const hotes = [...carte.matchAll(/tileLayer\('(https:\/\/[^/{]+)/g)].map((m) => m[1]);
  assert.ok(hotes.length, 'aucune couche de tuiles trouvée');
  const csp = fs.readFileSync('public/.htaccess', 'utf8').match(/Content-Security-Policy "([^"]+)"/)[1];
  const img = csp.split(';').map((x) => x.trim()).find((x) => x.startsWith('img-src'));
  for (const h of hotes) assert.ok(img.split(/\s+/).includes(h), `${h} absent de img-src`);
});
