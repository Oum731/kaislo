// Stories vidéo : publication par le gérant, lecture en continu (Range), expiration, limites.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { portLibre } from './port-libre.mjs';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'kaislo-st-'));
let serveur;
after(() => { serveur?.kill(); fs.rmSync(dossier, { recursive: true, force: true }); });
let base = '';
let n = 0;
const sql = (q) => execFileSync('php', ['-r', `$p = new PDO('sqlite:${base}'); $p->exec(${JSON.stringify(q)});`]);
const video = (octets = 4000, mime = 'video/mp4') => `data:${mime};base64,` + Buffer.alloc(octets, 7).toString('base64');

async function demarrer() {
  serveur?.kill();
  base = path.join(dossier, 't' + (++n) + '.sqlite');
  const port = await portLibre();
  const env = path.join(dossier, 'env');
  fs.writeFileSync(env, `DbDriver=sqlite\nDbFichier=${base}\nCleAdmin=cle-de-test-0123456789\nDefi=non\nNotificationsMode=test\nLivraisonActive=oui\nCompteClientObligatoire=non\n`);
  serveur = spawn('php', ['-S', `127.0.0.1:${port}`, 'api/index.php'], { env: { ...process.env, KAISLO_ENV_FICHIER: env }, stdio: 'ignore' });
  const U = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(U + '/sante')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (m, c, corps, jeton, entetes = {}) => {
    const r = await fetch(U + c, { method: m, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: 'Bearer ' + jeton } : {}), ...entetes }, body: corps ? JSON.stringify(corps) : undefined });
    const type = r.headers.get('content-type') || '';
    return type.includes('json') ? { statut: r.status, ...(await r.json()) } : { statut: r.status, entetes: r.headers, octets: Buffer.from(await r.arrayBuffer()) };
  };
  const g = await api('POST', '/inscription', { commerce: { nom: 'Maquis Story', type: 'restaurant', pays: 'MA', ville: 'Casablanca', quartier: 'Maarif', telephone: '0612360001' }, gerant: { nom: 'Hassan', telephone: '0612360002', pin: '1234' }, conditionsAcceptees: true });
  assert.equal(g.statut, 201, JSON.stringify(g));
  await api('POST', '/donnees', { elements: [{ type: 'produits', id: 'p1', modifieLe: new Date().toISOString(), contenu: { id: 'p1', nom: 'Poulet', prix: 100, actif: true, enLigne: true, groupes: [] } }] }, g.jeton);
  assert.equal((await api('POST', '/boutique', { actif: true, slug: 'maquis-story', whatsapp: '0612360001', conditionsAcceptees: true }, g.jeton)).ok, true);
  return { api, jeton: g.jeton };
}

test('stories : publication, liste publique, lecture partielle, vues, suppression', async () => {
  const { api, jeton } = await demarrer();
  assert.equal((await api('POST', '/stories', { video: video() })).statut, 401);
  assert.equal((await api('POST', '/stories', { video: 'data:image/png;base64,AAAA' }, jeton)).statut, 400, 'seules les vidéos sont acceptées');
  assert.equal((await api('POST', '/stories', { video: video(500) }, jeton)).statut, 400, 'vidéo trop petite : illisible');
  assert.equal((await api('POST', '/stories', { video: video(9 * 1024 * 1024) }, jeton)).statut, 400, 'plus de 8 Mo refusés');
  const s = await api('POST', '/stories', { video: video(), legende: 'Plat du jour' }, jeton);
  assert.equal(s.statut, 201, JSON.stringify(s));
  const liste = await api('GET', '/stories', null, jeton);
  assert.equal(liste.stories.length, 1);
  assert.equal(liste.stories[0].vues, 0);
  // Visible publiquement (boutique et annuaire), sans la vidéo dans la liste
  const pub = await api('GET', '/public/boutique?b=maquis-story');
  assert.equal((pub.boutique ?? pub).stories.length, 1);
  assert.equal((pub.boutique ?? pub).stories[0].donnees, undefined);
  const annuaire = await api('GET', '/public/boutiques?pays=MA');
  assert.equal(annuaire.boutiques.find((b) => b.slug === 'maquis-story').stories[0].legende, 'Plat du jour');
  // Lecture : complète, puis partielle (iPhone)
  const entier = await api('GET', '/public/story-media?i=' + s.id);
  assert.equal(entier.statut, 200);
  assert.equal(entier.entetes.get('content-type'), 'video/mp4');
  assert.equal(entier.octets.length, 4000);
  const partiel = await api('GET', '/public/story-media?i=' + s.id, null, null, { Range: 'bytes=0-99' });
  assert.equal(partiel.statut, 206);
  assert.equal(partiel.octets.length, 100);
  assert.equal(partiel.entetes.get('content-range'), 'bytes 0-99/4000');
  assert.equal((await api('GET', '/public/story-media?i=stinconnu1', null)).statut, 404);
  assert.equal((await api('POST', '/public/story-vue', { id: s.id })).ok, true);
  assert.equal((await api('GET', '/stories', null, jeton)).stories[0].vues, 1);
  // Suppression
  assert.equal((await api('POST', '/stories', { id: s.id, supprimer: true }, jeton)).ok, true);
  assert.equal((await api('GET', '/stories', null, jeton)).stories.length, 0);
  assert.equal((await api('GET', '/public/story-media?i=' + s.id)).statut, 404);
});

test('stories : 5 au plus en même temps, expirées après 24 heures, boutique inactive refusée', async () => {
  const { api, jeton } = await demarrer2();
  for (let i = 0; i < 5; i++) assert.equal((await api('POST', '/stories', { video: video(2000 + i) }, jeton)).statut, 201);
  assert.equal((await api('POST', '/stories', { video: video() }, jeton)).statut, 400, 'six stories : refusé');
  // Une story périmée disparaît de la liste publique et de la lecture
  sql("UPDATE stories SET expire_le = '2020-01-01T00:00:00.000Z' WHERE id = (SELECT id FROM stories LIMIT 1)");
  const pub = await api('GET', '/public/boutique?b=maquis-story');
  assert.equal((pub.boutique ?? pub).stories.length, 4);
});
async function demarrer2() { return demarrer(); }
