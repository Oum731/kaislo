// Profil des autres rôles : commercial, livreur, équipe Kaislo. Chacun modifie ses informations, si il ou elle le souhaite. Lancer : npm test (PHP 8.1 ou plus)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const PORT = await portLibre();
const U = `http://127.0.0.1:${PORT}/api`;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-profil-roles-'));
let serveur, admin, commercial, livreur;
async function api(methode, chemin, corps, jeton) {
  const r = await fetch(U + chemin, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { statut: r.status, ...(await r.json()) };
}
before(async () => {
  const env = path.join(dossier, '.env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${path.join(dossier, 't.sqlite')}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${PORT}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await api('GET', '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  admin = (await api('POST', '/admin/installer', { cle: 'cle-de-test-0123456789', nom: 'Équipe', email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.equal((await api('POST', '/admin/commercial', { nom: 'Awa Commerciale', telephone: '0712349501', pays: 'CI', code: 'AWA20', taux: 25, actif: true, motDePasse: 'Commercial123' }, admin)).ok, true);
  commercial = (await api('POST', '/commercial/connexion', { telephone: '0712349501', pays: 'CI', motDePasse: 'Commercial123' })).jeton;
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Profil', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612340051' }, gerant: { nom: 'Hassan', telephone: '0612340051', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  assert.equal((await api('POST', '/livreurs', { nom: 'Karim', telephone: '0661472839', motDePasse: 'Karim2026Moto' }, g.jeton)).ok, true);
  livreur = (await api('POST', '/connexion', { telephone: '0661472839', pays: 'MA', motDePasse: 'Karim2026Moto' })).jeton;
});
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });

test('commercial : modifie son nom, son e-mail, sa ville et son quartier ; code et taux restent', async () => {
  assert.ok(commercial);
  const r = await api('POST', '/commercial/profil', { nom: 'Awa Diop', email: 'awa@exemple.com', ville: 'Abidjan', quartier: 'Cocody' }, commercial);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.commercial.nom, r.commercial.email, r.commercial.ville, r.commercial.quartier], ['Awa Diop', 'awa@exemple.com', 'Abidjan', 'Cocody']);
  assert.equal(r.commercial.code, 'AWA20');
  assert.equal(r.commercial.taux, 25);
  assert.equal((await api('POST', '/commercial/profil', { email: 'faux' }, commercial)).statut, 400);
  assert.equal((await api('POST', '/commercial/profil', {}, commercial)).statut, 400);
  assert.equal((await api('POST', '/commercial/profil', { nom: 'X' })).statut, 401);
  assert.equal((await api('GET', '/commercial/moi', null, commercial)).commercial.nom, 'Awa Diop');
});

test('livreur : modifie son nom et son e-mail ; son numéro ne change pas', async () => {
  assert.ok(livreur);
  const r = await api('POST', '/livreur/profil', { nom: 'Karim Alaoui', email: 'karim@exemple.com', telephone: '0600000000' }, livreur);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.livreur.nom, 'Karim Alaoui');
  assert.equal(r.livreur.email, 'karim@exemple.com');
  assert.match(r.livreur.telephone.replace(/\D/g, ''), /661472839$/);
  assert.equal((await api('POST', '/livreur/profil', { email: 'faux' }, livreur)).statut, 400);
  assert.equal((await api('GET', '/livreur/moi', null, livreur)).livreur.email, 'karim@exemple.com');
});

test('équipe Kaislo : modifie son nom ; le mot de passe demande l’ancien et coupe les autres appareils', async () => {
  const r = await api('POST', '/admin/profil', { nom: 'Équipe Amorac' }, admin);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.admin.nom, 'Équipe Amorac');
  assert.equal(r.admin.email, 'equipe@kaislo.test', 'l’e-mail de connexion ne change pas ici');
  assert.equal((await api('POST', '/admin/profil', { nouveauMotDePasse: 'NouveauMdp2026', motDePasseActuel: 'faux' }, admin)).statut, 403);
  assert.equal((await api('POST', '/admin/profil', { nouveauMotDePasse: 'court', motDePasseActuel: 'MotDePasse2026' }, admin)).statut, 400);
  const autre = (await api('POST', '/admin/connexion', { email: 'equipe@kaislo.test', motDePasse: 'MotDePasse2026' })).jeton;
  assert.ok(autre);
  const ok = await api('POST', '/admin/profil', { nouveauMotDePasse: 'NouveauMdp2026', motDePasseActuel: 'MotDePasse2026' }, admin);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal((await api('GET', '/admin/moi', null, admin)).ok, true, 'cet appareil reste connecté');
  assert.equal((await api('GET', '/admin/moi', null, autre)).statut, 401, 'l’autre appareil est déconnecté');
  assert.ok((await api('POST', '/admin/connexion', { email: 'equipe@kaislo.test', motDePasse: 'NouveauMdp2026' })).jeton);
});
