// Demande de rôle (vendeur, livreur, commercial) faite par un client à la création de son compte ou depuis son profil ; traitée par l'équipe Kaislo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-role-'));
let serveur, admin;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\nVerificationNumero=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

let a, b;
test('à la création du compte, le client peut demander un rôle ; un rôle inconnu est ignoré', async () => {
  const x = await api('POST', '/public/client/inscription', { nom: 'Koffi Livreur', telephone: '0712340081', pays: 'CI', motDePasse: 'Client482915', roleSouhaite: 'livreur' });
  assert.equal(x.statut, 201, JSON.stringify(x));
  assert.deepEqual(x.client.role, { souhaite: 'livreur', traite: false });
  a = x.jeton;
  const y = await api('POST', '/public/client/inscription', { nom: 'Sans Rôle', telephone: '0712340082', pays: 'CI', motDePasse: 'Client593026', roleSouhaite: 'administrateur' });
  assert.equal(y.statut, 201);
  assert.deepEqual(y.client.role, { souhaite: null, traite: false }, 'un rôle inconnu (administrateur…) est ignoré');
  b = y.jeton;
});

test('plus tard, depuis le profil : demander, changer, annuler ; connexion obligatoire', async () => {
  assert.equal((await api('POST', '/public/client/role', { role: 'vendeur' })).statut, 401);
  assert.equal((await api('POST', '/public/client/role', { role: 'commercial' }, b)).client.role.souhaite, 'commercial');
  assert.equal((await api('POST', '/public/client/role', { role: 'vendeur' }, b)).client.role.souhaite, 'vendeur');
  assert.equal((await api('GET', '/public/client/moi', null, b)).client.role.souhaite, 'vendeur');
  assert.equal((await api('POST', '/public/client/role', { role: '' }, b)).client.role.souhaite, null);
  await api('POST', '/public/client/role', { role: 'vendeur' }, b);
});

test('l’équipe voit les demandes en attente, les traite et peut les rouvrir ; un client ne peut pas', async () => {
  assert.equal((await api('GET', '/admin/demandes-role')).statut, 401);
  assert.equal((await api('GET', '/admin/demandes-role', null, a)).statut, 401, 'un client n’est pas de l’équipe');
  const l = (await api('GET', '/admin/demandes-role', null, admin)).demandes;
  assert.deepEqual(l.map((d) => [d.nom, d.role, d.traiteLe]).sort(), [['Koffi Livreur', 'livreur', null], ['Sans Rôle', 'vendeur', null]].sort());
  const koffi = l.find((d) => d.role === 'livreur');
  assert.equal((await api('POST', '/admin/demandes-role', { id: koffi.id, action: 'traite' }, admin)).ok, true);
  const apres = (await api('GET', '/admin/demandes-role', null, admin)).demandes;
  assert.equal(apres[apres.length - 1].nom, 'Koffi Livreur', 'les demandes traitées passent après celles en attente');
  assert.notEqual(apres[apres.length - 1].traiteLe, null);
  assert.equal((await api('GET', '/public/client/moi', null, a)).client.role.traite, true);
  assert.equal((await api('POST', '/admin/demandes-role', { id: koffi.id, action: 'rouvrir' }, admin)).ok, true);
  assert.equal((await api('POST', '/admin/demandes-role', { id: 'inconnu', action: 'traite' }, admin)).statut, 404);
});

test('l’équipe peut annuler une demande de rôle, et voit la liste complète des utilisateurs', async () => {
  const l = (await api('GET', '/admin/demandes-role', null, admin)).demandes;
  const sans = l.find((d) => d.nom === 'Sans Rôle');
  assert.equal((await api('POST', '/admin/demandes-role', { id: sans.id, action: 'annuler' }, admin)).ok, true);
  assert.equal((await api('GET', '/admin/demandes-role', null, admin)).demandes.some((d) => d.nom === 'Sans Rôle'), false, 'la demande annulée disparaît');
  // Liste des utilisateurs : réservée à l'équipe, filtrable
  assert.equal((await api('GET', '/admin/utilisateurs')).statut, 401);
  assert.equal((await api('GET', '/admin/utilisateurs', null, a)).statut, 401);
  const tous = await api('GET', '/admin/utilisateurs', null, admin);
  assert.equal(tous.ok, true);
  assert.equal(tous.utilisateurs.some((u) => u.type === 'client' && u.nom === 'Sans Rôle'), true);
  assert.equal(tous.utilisateurs.find((u) => u.nom === 'Koffi Livreur').demandeRole, false, 'la liste des utilisateurs ne montre plus de « demande » : chaque rôle a son formulaire');
  const seulsClients = await api('GET', '/admin/utilisateurs?type=client&q=koffi', null, admin);
  assert.deepEqual(seulsClients.utilisateurs.map((u) => u.nom), ['Koffi Livreur']);
  assert.equal((await api('GET', '/admin/utilisateurs?type=inconnu', null, admin)).statut, 400);
  assert.equal((await api('POST', '/admin/utilisateurs', { type: 'client', id: 'x', actif: false }, admin)).statut, 400, 'un client ne se désactive pas ici');
});
