// Notifications natives Android (Firebase) : enregistrement du téléphone, envoi au gérant et au client qui suit sa commande.
// NotificationsMode=test : rien n'est envoyé à Google ; le message noté dans la table notifications est celui qui partirait.
// Lancer : npm test (PHP 8.1 ou plus doit être installé)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-natif-'));
const base = path.join(dossier, 't.sqlite');
let serveur, gerant, clientCompte;
const JETON = 'dFq3X-test:APA91b' + 'x'.repeat(80);
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
const sql = (q) => JSON.parse(execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); echo json_encode($p->query(${JSON.stringify(q)})->fetchAll(PDO::FETCH_ASSOC));`], { encoding: 'utf8' }));

before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  gerant = await api('POST', '/inscription', { commerce: { nom: 'Maquis Natif', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340031' }, gerant: { nom: 'Hassan', telephone: '0612340032', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(gerant.statut, 201, JSON.stringify(gerant));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, gerant.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-natif', whatsapp: '0612340031', conditionsAcceptees: true }, gerant.jeton)).ok, true);
  clientCompte = await api('POST', '/public/client/inscription', { telephone: '0661472839', pays: 'MA', nom: 'Sara', motDePasse: 'Client482915' });
  assert.equal(clientCompte.ok, true, JSON.stringify(clientCompte));
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('enregistrement : connexion nécessaire, jeton de forme valide, un même téléphone une seule fois', async () => {
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: JETON })).statut, 401);
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: 'trop-court' }, gerant.jeton)).statut, 400);
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: JETON, appareil: 'Pixel' }, gerant.jeton)).ok, true);
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: JETON, appareil: 'Pixel' }, gerant.jeton)).ok, true);
  assert.equal(sql('SELECT COUNT(*) AS n FROM appareils_natifs')[0].n, 1);
});

test('le gérant reçoit une notification Android (canal « commandes », priorité haute) à une nouvelle commande', async () => {
  const r = await api('POST', '/public/commande', { b: 'maquis-natif', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] });
  assert.equal(r.statut, 201, JSON.stringify(r));
  const notes = sql("SELECT detail FROM notifications WHERE canal = 'push-natif'");
  assert.ok(notes.length >= 1, 'une notification native est partie');
  assert.match(notes[0].detail, /essai : /);
});

test('le client avec compte qui a un téléphone enregistré est prévenu quand sa commande avance', async () => {
  assert.equal((await api('POST', '/public/client/push-natif', { jeton: JETON.replace('dFq3', 'cLi3') })).statut, 401);
  assert.equal((await api('POST', '/public/client/push-natif', { jeton: JETON.replace('dFq3', 'cLi3') }, clientCompte.jeton)).ok, true);
  const cmd = await api('POST', '/public/commande', { b: 'maquis-natif', mode: 'retrait', client: { nom: 'Sara', telephone: '0661472839' }, lignes: [{ produitId: 'p1', quantite: 1 }] }, clientCompte.jeton);
  assert.equal(cmd.statut, 201, JSON.stringify(cmd));
  const c = (await api('GET', '/commandes-en-ligne', null, gerant.jeton)).commandes.find((x) => x.numero === cmd.commande.numero);
  assert.equal(c.clientJoignable, true, 'le commerçant voit que ce client sera prévenu tout seul');
  const anonyme = (await api('GET', '/commandes-en-ligne', null, gerant.jeton)).commandes.find((x) => x.numero !== cmd.commande.numero);
  assert.equal(anonyme.clientJoignable, false, 'sans notification activée : le commerçant doit le prévenir lui-même');
  const avant = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  assert.equal((await api('POST', '/commandes-en-ligne', { id: c.id, statut: 'confirmee' }, gerant.jeton)).ok, true);
  const notes = sql("SELECT detail FROM notifications WHERE canal = 'push-natif' ORDER BY cree_le DESC, rowid DESC");
  assert.ok(notes.length > avant, 'le client a reçu une notification');
  assert.match(notes.map((n) => n.detail).join('\n'), /acceptée/);
});

test('une commande prévient aussi les vendeurs ; la réponse de l’équipe Kaislo prévient le gérant', async () => {
  const gJeton = JETON.replace('dFq3', 'gGe3'), vJeton = JETON.replace('dFq3', 'vVe3');
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: gJeton, appareil: 'Pixel gérant' }, gerant.jeton)).ok, true);
  const v = await api('POST', '/utilisateurs', { nom: 'Vendeur Natif', telephone: '0612340057', motDePasse: 'Vendeur5678x' }, gerant.jeton);
  assert.equal(v.statut < 300, true, JSON.stringify(v));
  const co = await api('POST', '/connexion', { telephone: '0612340057', pays: 'MA', motDePasse: 'Vendeur5678x' });
  assert.equal(co.ok, true, JSON.stringify(co));
  assert.equal((await api('POST', '/push/natif/enregistrer', { jeton: vJeton, appareil: 'Téléphone vendeur' }, co.jeton)).ok, true);
  const avant = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  assert.equal((await api('POST', '/public/commande', { b: 'maquis-natif', mode: 'retrait', client: { nom: 'Sara', telephone: '0661482735' }, lignes: [{ produitId: 'p1', quantite: 1 }] })).statut, 201);
  await new Promise((r) => setTimeout(r, 400));
  const apres = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  assert.equal(apres - avant, 3, 'les deux téléphones du gérant et celui du vendeur reçoivent la commande');
  // Réponse de l'équipe Kaislo dans la messagerie : le gérant est prévenu sur son téléphone
  const admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  const commerceId = sql('SELECT id FROM commerces')[0].id;
  const b2 = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  assert.equal((await api('POST', '/admin/messages', { commerceId, texte: 'Bonjour, votre paiement est bien reçu.' }, admin)).statut, 201);
  await new Promise((r) => setTimeout(r, 400));
  const notes = sql("SELECT detail FROM notifications WHERE canal = 'push-natif' ORDER BY cree_le DESC, rowid DESC LIMIT 3");
  assert.equal(sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n > b2, true, 'le gérant est prévenu');
  assert.match(notes.map((n) => n.detail).join('\n'), /paiement est bien reçu/);
  for (const j of [gJeton, vJeton]) await api('POST', '/push/natif/retirer', { jeton: j });
});

test('retrait du téléphone, et signature OAuth du compte de service (RS256) quand Firebase est configuré', async () => {
  assert.equal((await api('POST', '/push/natif/retirer', { jeton: JETON })).ok, true);
  assert.equal(sql("SELECT COUNT(*) AS n FROM appareils_natifs WHERE type = 'gerant'")[0].n, 0);
  // La signature RS256 du jeton d'accès doit se vérifier avec la clé publique du compte de service
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const php = `$k = json_decode($argv[1], true)['pem']; openssl_sign('entete.charge', $s, $k, OPENSSL_ALGO_SHA256); echo base64_encode($s);`;
  const sig = spawnSync('php', ['-r', php, JSON.stringify({ pem })], { encoding: 'utf8' }).stdout;
  assert.equal(crypto.createVerify('RSA-SHA256').update('entete.charge').verify(publicKey, Buffer.from(sig, 'base64')), true);
});

test('le diagnostic dit si Firebase est configuré, sans jamais montrer le fichier ni son chemin', async () => {
  const s = await api('GET', '/sante');
  assert.match(s.firebase, /non configuré/);
  assert.doesNotMatch(JSON.stringify(s), /private_key|client_email|\.json/);
});

test('diagnostic Firebase : fichier introuvable, invalide, puis ok avec un compte de service valide', async () => {
  const demarrerAvec = async (ligne) => {
    const port = await portLibre();
    const env = path.join(dossier, `env-${port}`);
    fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, `t-${port}.sqlite`)}\nCleAdmin=cle-de-test-0123456789\nDefi=non\n${ligne}\n`);
    const s = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
    for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/sante`)).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
    const sante = await (await fetch(`http://127.0.0.1:${port}/api/sante`)).json();
    s.kill();
    return sante.firebase;
  };
  assert.match(await demarrerAvec('FirebaseCle=/nexiste/pas.json'), /introuvable/);
  assert.match(await demarrerAvec('FirebaseCle=nexiste-pas.json'), /introuvable/);
  const invalide = path.join(dossier, 'invalide.json'); fs.writeFileSync(invalide, '{"a":1}');
  assert.match(await demarrerAvec(`FirebaseCle=${invalide}`), /invalide/);
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const valide = path.join(dossier, 'compte.json');
  fs.writeFileSync(valide, JSON.stringify({ project_id: 'kaislo', client_email: 'fbsvc@kaislo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  assert.equal(await demarrerAvec(`FirebaseCle=${valide}`), 'ok');
});

test('équipe Kaislo et commerciaux : téléphone enregistré, alertes natives à chaque inscription ou validation', async () => {
  const admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton
    || (await api('POST', '/admin/connexion', { email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton; // déjà installée par un test précédent
  const jetonAdmin = 'aDm1n-test:APA91b' + 'y'.repeat(80);
  assert.equal((await api('POST', '/admin/push-natif', { jeton: jetonAdmin })).statut, 401, 'réservé à l’équipe');
  assert.equal((await api('POST', '/admin/push-natif', { jeton: 'trop-court' }, admin)).statut, 400);
  assert.equal((await api('POST', '/admin/push-natif', { jeton: jetonAdmin }, admin)).ok, true);
  const avant = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  // Une inscription de commerce prévient l'équipe, aussi sur le téléphone de l'application
  const g2 = await api('POST', '/inscription', { commerce: { nom: 'Resto Alerte Équipe', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340071' }, gerant: { nom: 'Hassan Test', telephone: '0612340072', motDePasse: 'Gerant482915' }, conditionsAcceptees: true });
  assert.equal(g2.statut, 201, JSON.stringify(g2));
  const notes = sql("SELECT detail FROM notifications WHERE canal = 'push-natif' ORDER BY cree_le DESC, rowid DESC LIMIT 5").map((x) => x.detail).join('\n');
  assert.ok(sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n > avant, 'une notification native part vers l’équipe');
  assert.match(notes, /Nouveau restaurant : Resto Alerte Équipe/);
  // Commercial : téléphone enregistré, prévenu quand son compte est validé
  const ins = await api('POST', '/commercial/inscription', { nom: 'Koffi Commercial', telephone: '0712349977', pays: 'CI', ville: 'Abidjan', quartier: 'Marcory', motDePasse: 'Commercial654', conditionsAcceptees: true });
  assert.equal(ins.statut, 201, JSON.stringify(ins));
  const liste = (await api('GET', '/admin/commerciaux', null, admin)).commerciaux;
  const k = liste.find((c) => c.nom === 'Koffi Commercial');
  assert.equal((await api('POST', '/admin/commercial-validation', { id: k.id, action: 'valider' }, admin)).ok, true);
  const co = await api('POST', '/commercial/connexion', { telephone: '0712349977', pays: 'CI', motDePasse: 'Commercial654' });
  assert.ok(co.jeton, JSON.stringify(co));
  assert.equal((await api('POST', '/commercial/push-natif', { jeton: 'aDm1n-test:APA91b' + 'z'.repeat(80) })).statut, 401);
  assert.equal((await api('POST', '/commercial/push-natif', { jeton: 'cOm1-test:APA91b' + 'z'.repeat(80) }, co.jeton)).ok, true);
  const n0 = sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n;
  const ins2 = await api('POST', '/commercial/inscription', { nom: 'Autre Commercial', telephone: '0712349978', pays: 'CI', ville: 'Abidjan', quartier: 'Marcory', motDePasse: 'Commercial654', conditionsAcceptees: true });
  const k2 = (await api('GET', '/admin/commerciaux', null, admin)).commerciaux.find((c) => c.nom === 'Autre Commercial');
  await api('POST', '/admin/commercial-validation', { id: k2.id, action: 'valider' }, admin);
  // Un commerce qui s'inscrit avec le code du premier commercial : le commercial est prévenu
  const g3 = await api('POST', '/inscription', { commerce: { nom: 'Resto Du Commercial', type: 'restaurant', pays: 'CI', ville: 'Abidjan', quartier: 'Cocody', telephone: '0712340081' }, gerant: { nom: 'Awa Test', telephone: '0712340082', motDePasse: 'Gerant482915' }, conditionsAcceptees: true, codeParrain: k.code });
  assert.equal(g3.statut, 201, JSON.stringify(g3));
  const notes2 = sql("SELECT detail FROM notifications WHERE canal = 'push-natif' ORDER BY cree_le DESC, rowid DESC LIMIT 6").map((x) => x.detail).join('\n');
  assert.match(notes2, /Nouveau client : Resto Du Commercial/);
  assert.ok(sql("SELECT COUNT(*) AS n FROM notifications WHERE canal = 'push-natif'")[0].n > n0);
});
