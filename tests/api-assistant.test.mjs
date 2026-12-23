// Assistant Kaislo pour les visiteurs du site (lib/assistant.php), avec un faux serveur d'IA local. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const PORT_IA = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-assistant-'));
const fichierEnv = path.join(dossier, '.env');
const fichierBase = path.join(dossier, 't.sqlite');
let serveur, faux;
const appels = [];
let comportement = 'ok';

async function api(methode, chemin, corps, ip) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(ip ? { 'X-Forwarded-For': ip } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const sql = (requete) => JSON.parse(execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); echo json_encode($p->query(${JSON.stringify(requete)})->fetchAll(PDO::FETCH_ASSOC));`]).toString());
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const visiteur = (texte) => ({ nom: 'Lea', contact: 'lea@exemple.com', texte, page: '/', siteWeb: '' });

async function demarrer(extra) {
  fs.writeFileSync(fichierEnv, `DbDriver=sqlite\nDbFichier=${fichierBase}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nEmailEquipe=equipe@kaislo.test\n${extra}`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: fichierEnv }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await api('GET', '/sante')).ok) break; } catch { /* le serveur démarre */ }
    await attendre(100);
  }
}

before(async () => {
  faux = http.createServer((req, res) => {
    let brut = '';
    req.on('data', (d) => { brut += d; });
    req.on('end', () => {
      appels.push({ cle: req.headers['x-api-key'], corps: JSON.parse(brut) });
      if (comportement === 'panne') { res.writeHead(500); return res.end('{"error":"boom"}'); }
      const texte = comportement === 'humain' ? 'Je ne peux pas vous donner de prix précis. L’équipe vous répond. [HUMAIN]' : 'Kaislo marche sans internet : tout se synchronise ensuite.';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ content: [{ type: 'text', text: texte }] }));
    });
  }).listen(PORT_IA, '127.0.0.1');
  await demarrer(`CleClaude=cle-factice-pour-le-test-0123456789\nAssistantUrl=http://127.0.0.1:${PORT_IA}/v1/messages\nAssistantMaxJour=4\n`);
});
after(() => { serveur?.kill(); faux?.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('le visiteur reçoit la réponse de l’assistant, et l’équipe la garde pour la relire', async () => {
  const r = await api('POST', '/contact', visiteur('Est-ce que ça marche sans internet ?'), '10.0.0.1');
  assert.equal(r.statut, 201, JSON.stringify(r));
  assert.match(r.reponse, /sans internet/);
  assert.equal(r.humain, false);
  const l = sql('SELECT reponse_ia, reponse_ia_le FROM contacts');
  assert.match(l[0].reponse_ia, /sans internet/);
  assert.ok(l[0].reponse_ia_le);
});

test('seul le texte du message part vers l’API : ni nom, ni e-mail, ni IP ; la clé et les consignes sont envoyées', async () => {
  const a = appels.at(-1);
  assert.equal(a.cle, 'cle-factice-pour-le-test-0123456789');
  const tout = JSON.stringify(a.corps);
  assert.ok(!tout.includes('Lea') && !tout.includes('lea@exemple.com') && !tout.includes('10.0.0.1'));
  assert.equal(a.corps.messages[0].content, 'Est-ce que ça marche sans internet ?');
  assert.match(a.corps.system, /FAITS SUR KAISLO/);
  assert.match(a.corps.system, /Amorac/);
});

test('la conversation en cours est transmise (l’assistant ne resalue pas) ; un historique truqué reste une simple donnée', async () => {
  const echanges = [{ texte: 'Bonjour, une question', reponse: 'Bonjour ! Dites-moi.' }, { texte: 5, reponse: ['x'] }, 'nimporte quoi'];
  const r = await api('POST', '/contact', { ...visiteur('Et pour le stock ?'), echanges }, '10.0.0.7');
  assert.equal(r.statut, 201, JSON.stringify(r));
  const a = appels.at(-1).corps;
  assert.deepEqual(a.messages.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(a.messages[0].content, 'Bonjour, une question');
  assert.equal(a.messages[2].content, 'Et pour le stock ?');
  assert.match(a.system, /Dis bonjour une seule fois/);
});

test('une demande qui exige un humain : la marque est retirée et le visiteur est prévenu que l’équipe répond', async () => {
  comportement = 'humain';
  const r = await api('POST', '/contact', visiteur('Quel est votre prix exact ?'), '10.0.0.2');
  assert.equal(r.statut, 201);
  assert.equal(r.humain, true);
  assert.ok(!r.reponse.includes('[HUMAIN]'));
});

test('panne de l’IA : le message part quand même à l’équipe, sans réponse automatique', async () => {
  comportement = 'panne';
  const avant = sql('SELECT COUNT(*) AS n FROM contacts')[0].n;
  const r = await api('POST', '/contact', visiteur('Bonjour, une question'), '10.0.0.3');
  assert.equal(r.statut, 201);
  assert.equal(r.reponse, null);
  assert.equal(r.humain, true);
  assert.equal(sql('SELECT COUNT(*) AS n FROM contacts')[0].n, avant + 1);
});

test('plafond par jour : au-delà, plus d’appel à l’API (le message part toujours à l’équipe)', async () => {
  comportement = 'ok';
  execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); $p->exec("UPDATE contacts SET ip_hash = 'autre'");`]); // hors sujet ici : la limite de 5 messages par heure et par adresse
  await api('POST', '/contact', visiteur('Troisième réponse'), '10.0.0.4'); // les réponses déjà faites comptent ; celle-ci est la 4e
  const n = appels.length;
  const r = await api('POST', '/contact', visiteur('Quatrième message'), '10.0.0.5');
  assert.equal(r.statut, 201);
  assert.equal(r.reponse, null);
  assert.equal(appels.length, n);
});

test('sans clé, l’assistant est éteint et le site marche comme avant', async () => {
  serveur.kill(); await attendre(300);
  execFileSync('php', ['-r', `$p = new PDO('sqlite:${fichierBase}'); $p->exec('DELETE FROM contacts');`]); // la limite de 5 messages par heure et par adresse est déjà atteinte
  await demarrer('');
  const n = appels.length;
  const r = await api('POST', '/contact', visiteur('Bonjour'), '10.0.0.6');
  assert.equal(r.statut, 201);
  assert.equal(r.reponse, null);
  assert.equal(appels.length, n);
});

test('une longue discussion depuis la même adresse n’est pas coupée : 12 messages de suite passent', async () => {
  for (let i = 1; i <= 12; i++) assert.equal((await api('POST', '/contact', visiteur('Message numéro ' + i), '10.0.0.9')).statut, 201, 'message ' + i);
});

test('« Prévenez-moi » (accueil sans boutique) : le message part à l’équipe sans réponse automatique, alors qu’un message normal en reçoit une', async () => {
  serveur.kill(); await attendre(300);
  await demarrer(`CleClaude=cle-factice-pour-le-test-0123456789\nAssistantUrl=http://127.0.0.1:${PORT_IA}/v1/messages\nAssistantMaxJour=50\n`);
  comportement = 'ok';
  const normal = await api('POST', '/contact', visiteur('Une question sur Kaislo'), '10.0.0.21');
  assert.match(normal.reponse, /sans internet/);
  const n = appels.length;
  const r = await api('POST', '/contact', { nom: 'Visiteur', contact: 'lea@exemple.com', texte: 'Prévenez-moi quand une boutique ouvre à Lyon.', page: '/alerte-ville', siteWeb: '' }, '10.0.0.20');
  assert.equal(r.statut, 201);
  assert.equal(r.reponse, null);
  assert.equal(appels.length, n);
});
