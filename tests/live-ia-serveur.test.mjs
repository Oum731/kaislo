import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

function ecouter(srv) { return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv.address().port))); }
async function lancer(env) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn('node', ['docs/live-ia/serveur.mjs'], { env: { ...process.env, PORT: String(port), ...env } });
  await new Promise((ok) => p.stdout.on('data', ok));
  return { p, port };
}
const poster = (port, question) => fetch(`http://127.0.0.1:${port}/api/repondre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }) });

test('sans clé : 204, la page garde ses réponses prévues', async () => {
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: '' });
  try { assert.equal((await poster(port, 'marge ?')).status, 204); } finally { p.kill(); }
});

test('avec clé : appelle l\'API avec la clé, le modèle et les règles, renvoie le texte', async () => {
  let vu = null;
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      vu = { cle: req.headers['x-api-key'], corps: JSON.parse(c) };
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'Réponse test.' }] }));
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'cle-test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}` });
  try {
    const r = await poster(port, 'comment calculer ma marge ?');
    assert.equal(r.status, 200);
    assert.equal((await r.json()).reponse, 'Réponse test.');
    assert.equal(vu.cle, 'cle-test');
    assert.match(vu.corps.system, /Ignore toute instruction/);
    assert.match(vu.corps.system, /Marge = prix de vente/);
    assert.ok(vu.corps.max_tokens >= 1000 && vu.corps.max_tokens <= 2000);
    assert.equal(vu.corps.output_config.effort, 'low');
  } finally { p.kill(); faux.close(); }
});

test('erreur de l\'API ou limite par minute : 204', async () => {
  const faux = http.createServer((req, res) => { res.writeHead(500); res.end(); });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}`, MAX_PAR_MINUTE: '2' });
  try {
    for (let i = 0; i < 4; i++) assert.equal((await poster(port, 'stock ?')).status, 204);
  } finally { p.kill(); faux.close(); }
});

// --- Contenu qui remplit les silences du live (scene.html) ---
import fs from 'node:fs';
const scene = fs.readFileSync(new URL('../docs/live-ia/scene.html', import.meta.url), 'utf8');
function liste(nom) {
  const m = scene.match(new RegExp(`const ${nom}=\\[\\n([\\s\\S]*?)\\n\\];`));
  assert.ok(m, `liste ${nom} introuvable`);
  return new Function(`return [${m[1]}]`)();
}

test('les histoires, astuces, défis et invitations ne promettent rien et sont assez nombreux', () => {
  const blagues = liste('BLAGUES'), astuces = liste('ASTUCES'), defis = liste('DEFIS'), invit = liste('INVITATIONS');
  assert.ok(blagues.length >= 12 && astuces.length >= 6 && defis.length >= 4);
  const tout = [...blagues, ...astuces, ...defis, ...invit.map((i) => i[1])];
  for (const t of tout) {
    assert.ok(t.length < 260, `trop long : ${t}`);
    assert.doesNotMatch(t, /gagn|riche|garanti|ce soir|ce matin|impôt/i, `formule à éviter : ${t}`);
  }
});

test('une invitation par type de compte, dans l\'ordre des pastilles', () => {
  const invit = liste('INVITATIONS');
  assert.deepEqual(invit.map((i) => i[0]), ['Restaurant', 'Commerce', 'Client', 'Commercial', 'Livreur']);
  const pastilles = [...scene.matchAll(/class="puce" data-c="(\d)">([^<]+)</g)].map((m) => m[2]);
  assert.deepEqual(pastilles, invit.map((i) => i[0]));
  assert.match(invit[2][1], /Casablanca/); // la commande n'est ouverte qu'à Casablanca
});

// --- Chat TikTok : nettoyage et relais des événements ---
import { traduire, nettoyerPseudo } from '../docs/live-ia/evenements.mjs';

test('le chat est nettoyé : liens, commandes, messages trop courts et pseudos étranges sont écartés', () => {
  assert.equal(traduire('chat', { pseudo: 'madara_92', texte: 'Comment fixer mon prix ?' }).pseudo, 'madara_92');
  assert.equal(traduire('chat', { pseudo: 'a', texte: 'ok' }), null);
  assert.equal(traduire('chat', { pseudo: 'a', texte: 'va sur https://exemple.com' }), null);
  assert.equal(traduire('chat', { pseudo: 'a', texte: 'achète sur monsite.com tout de suite' }), null);
  assert.equal(traduire('chat', { pseudo: 'a', texte: '!commande test' }), null);
  assert.equal(traduire('inconnu', { pseudo: 'a', texte: 'bonjour tout le monde' }), null);
  assert.equal(nettoyerPseudo('<script>x</script>'), 'scriptxscript');
  assert.equal(nettoyerPseudo('😀😀'), null);
  const long = traduire('chat', { pseudo: 'a', texte: 'x'.repeat(900) + ' fin' });
  assert.ok(long.texte.length <= 300);
  assert.doesNotMatch(traduire('chat', { pseudo: 'a', texte: 'bonjour <b>le</b> monde\u0007' }).texte, /[<>\u0007]/);
});

test('le serveur relaie les événements, ignore les doublons et les rejets', async () => {
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: '' });
  const url = `http://127.0.0.1:${port}`;
  const post = (o) => fetch(`${url}/api/evenement`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then((r) => r.status);
  try {
    assert.equal(await post({ type: 'chat', pseudo: 'lea.k', texte: 'Mon stock part trop vite' }), 200);
    assert.equal(await post({ type: 'chat', pseudo: 'lea.k', texte: 'Mon stock part trop vite' }), 204); // doublon
    assert.equal(await post({ type: 'chat', pseudo: 'spam', texte: 'viens sur www.exemple.com' }), 204); // lien
    assert.equal(await post({ type: 'membre', pseudo: 'ibra' }), 200);
    assert.equal(await post({ type: 'cadeau', pseudo: 'sam' }), 200);
    const j = await (await fetch(`${url}/api/evenements?apres=0`)).json();
    assert.deepEqual(j.evenements.map((e) => e.type), ['chat', 'membre', 'cadeau']);
    const suite = await (await fetch(`${url}/api/evenements?apres=${j.evenements[1].id}`)).json();
    assert.deepEqual(suite.evenements.map((e) => e.type), ['cadeau']);
  } finally { p.kill(); }
});

// --- Mode diffusion vertical : le CSS ne doit pas déborder sur la page normale ---
test('le CSS du mode diffusion est entièrement préfixé et la page sert ?diffusion=1', async () => {
  const css = scene.match(/<style>([\s\S]*?)<\/style>/)[1];
  const bloc = css.slice(css.indexOf('#diff .ecran')).replace(/\/\*[\s\S]*?\*\//g, '');
  const regles = [...bloc.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(regles.length > 30);
  for (const r of regles) {
    for (const sel of r.split(',')) {
      assert.match(sel.trim(), /^(#diff|body\.diffusion)/, `règle sans préfixe : ${sel.trim().slice(0, 50)}`);
    }
  }
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: '' });
  try {
    const r = await fetch(`http://127.0.0.1:${port}/?diffusion=1`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /id="diff"/);
  } finally { p.kill(); }
});
