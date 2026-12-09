// Les pourcentages affichés sur le site sont ceux du serveur (valeurs par défaut de commissions.php).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COMMISSION } from '../src/lib/donnees/commission.js';
import { TYPES_RESTAURATION } from '../src/lib/donnees/restauration.js';

test('commission : mêmes valeurs par défaut côté site et côté serveur', () => {
  const php = fs.readFileSync('api/lib/commissions.php', 'utf8');
  assert.match(php, new RegExp(`nombreEnv\\('CommissionDirecte', ${COMMISSION.directe}\\)`));
  assert.match(php, new RegExp(`nombreEnv\\('CommissionKaislo', ${COMMISSION.accueil}\\.0\\)`));
  const outils = fs.readFileSync('api/lib/outils.php', 'utf8');
  assert.match(outils, /const DUREE_ESSAI_JOURS = 15;/);
  assert.equal(COMMISSION.joursSansCommission, 15);
  assert.ok(TYPES_RESTAURATION.every((t) => outils.includes(`'${t}'`)));
});
