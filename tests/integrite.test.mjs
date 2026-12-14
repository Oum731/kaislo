// Contrôle d'intégrité du site publié : le manifeste (Node) et la comparaison (PHP) s'accordent.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ecrireManifeste } from '../scripts/integrite-manifeste.mjs';

const lib = path.resolve('api/lib/integrite.php');
const controle = (racine) => JSON.parse(execFileSync('php', ['-r', `require '${lib}'; echo json_encode(controleIntegrite($argv[1]));`, racine]).toString());

function site() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-integrite-'));
  fs.mkdirSync(path.join(d, 'api'));
  fs.writeFileSync(path.join(d, 'api', 'index.php'), '<?php echo 1;');
  fs.writeFileSync(path.join(d, '.htaccess'), 'RewriteEngine On');
  fs.writeFileSync(path.join(d, 'index.html'), '<p>ok</p>');
  return d;
}

test('site conforme : état ok', () => {
  const d = site();
  assert.equal(ecrireManifeste(d), 2);
  const r = controle(d);
  assert.equal(r.etat, 'ok', JSON.stringify(r));
  fs.rmSync(d, { recursive: true, force: true });
});

test('un fichier PHP ajouté est signalé', () => {
  const d = site();
  ecrireManifeste(d);
  fs.writeFileSync(path.join(d, 'hasaneyoh.php'), '<?php system($_GET[1]);');
  const r = controle(d);
  assert.equal(r.etat, 'alerte');
  assert.deepEqual(r.inconnus, ['hasaneyoh.php']);
  fs.rmSync(d, { recursive: true, force: true });
});

test('un fichier PHP ou .htaccess modifié ou supprimé est signalé', () => {
  const d = site();
  ecrireManifeste(d);
  fs.appendFileSync(path.join(d, 'api', 'index.php'), '// x');
  fs.rmSync(path.join(d, '.htaccess'));
  const r = controle(d);
  assert.equal(r.etat, 'alerte');
  assert.deepEqual(r.modifies, ['api/index.php']);
  assert.deepEqual(r.manquants, ['.htaccess']);
  fs.rmSync(d, { recursive: true, force: true });
});

test('sans manifeste : état inconnue (pas de fausse alerte)', () => {
  const d = site();
  assert.equal(controle(d).etat, 'inconnue');
  fs.rmSync(d, { recursive: true, force: true });
});
