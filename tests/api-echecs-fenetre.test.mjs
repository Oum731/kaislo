// Les échecs de connexion s'effacent après 1 heure sans nouvel échec (outils.php : noterEchec). Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-echecs-'));
const fichierEnv = path.join(dossier, '.env');
const fichierBase = path.join(dossier, 't.sqlite');
let serveur;
const api = async (chemin, corps) => {
  const r = await fetch(U + chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  return { statut: r.status, ...(await r.json()) };
};
const php = (code) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); ${code}`]).toString();
const mauvais = (tel) => api('/public/client/connexion', { telephone: tel, pays: 'MA', motDePasse: 'Faux123456' });

before(async () => {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('5 échecs d’affilée sur un numéro : blocage (comme avant)', async () => {
  const r = [];
  for (let i = 0; i < 5; i++) r.push((await mauvais('0661482701')).statut);
  assert.deepEqual(r, [401, 401, 401, 401, 429]);
  assert.equal((await mauvais('0661482701')).statut, 429, 'toujours bloqué juste après');
});

test('de vieux échecs (plus d’1 heure) ne comptent plus : le 5e échec espacé ne bloque pas', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await mauvais('0661482702')).statut, 401);
  const avant = JSON.parse(php("echo json_encode($p->query(\"SELECT echecs FROM tentatives WHERE cle LIKE 'client:%' AND echecs = 4\")->fetchAll());"));
  assert.equal(avant.length, 1, 'le numéro est à 4 échecs');
  php("$p->exec(\"UPDATE tentatives SET modifie_le = '2020-01-01T00:00:00Z' WHERE echecs = 4\");");
  assert.equal((await mauvais('0661482702')).statut, 401, 'compteur reparti de zéro, pas de blocage');
  const apres = JSON.parse(php("echo json_encode($p->query(\"SELECT echecs FROM tentatives WHERE cle LIKE 'client:%' AND echecs = 1\")->fetchAll());"));
  assert.equal(apres.length, 1, 'un seul échec compté');
});
