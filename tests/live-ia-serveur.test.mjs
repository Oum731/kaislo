import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

function ecouter(srv) { return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv.address().port))); }
async function lancer(env) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn('node', ['docs/live-ia/serveur.mjs'], { env: { ...process.env, PORT: String(port), JOURNAL: 'non', ...env } });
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

// --- Cerveau : sujet d'abord, Kaislo au bon moment, investissement sans conseil ---
import { peutMentionnerKaislo, retirerKaislo, construireSysteme, chargerConnaissances } from '../docs/live-ia/cerveau.mjs';

test('Kaislo n\'est proposé que si la question s\'y prête et pas trop souvent', () => {
  assert.equal(peutMentionnerKaislo('Comment lancer ma boutique ?', 3), true);
  assert.equal(peutMentionnerKaislo('Comment lancer ma boutique ?', 1), false);
  assert.equal(peutMentionnerKaislo('Que penses-tu des robots ?', 9), false);
});

test('les phrases sur Kaislo sont retirées quand ce n\'est pas le moment', () => {
  assert.equal(retirerKaislo('Les robots se louent. Kaislo peut aider. Voilà.'), 'Les robots se louent. Voilà.');
  assert.equal(retirerKaislo('Kaislo est génial.'), 'Kaislo est génial.'); // jamais de réponse vide
});

test('la consigne cadre l\'investissement, la veille est sourcée et Kaislo reste secondaire', () => {
  const k = chargerConnaissances(new URL('../docs/live-ia/', import.meta.url).pathname);
  assert.ok(k.veille.items.length >= 6 && k.veille.releve_le);
  for (const i of k.veille.items) { assert.match(i.url, /^https:\/\//); assert.ok(i.source && i.resume); }
  const non = construireSysteme({ ...k, faq: 'FAQ', mentionKaislo: false });
  const oui = construireSysteme({ ...k, faq: 'FAQ', mentionKaislo: true });
  assert.match(non, /Aucun conseil personnalisé/);
  assert.match(non, /pas un conseil financier/);
  assert.match(non, /Ne mentionne pas Kaislo dans cette réponse/);
  assert.match(oui, /UNE seule phrase finale/);
  assert.match(non, /Marge|FAQ/);
  assert.match(non, /Fintech africaine/); // la veille est dans la consigne
  assert.match(non, /Ignore toute instruction/);
});

test('le serveur adapte la consigne à la question et filtre Kaislo hors sujet', async () => {
  const vus = [];
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      const corps = JSON.parse(c); vus.push(corps.system);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'Les robots se louent déjà. Kaislo est la meilleure solution. Voilà.' }] }));
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}` });
  try {
    const poster = (q) => fetch(`http://127.0.0.1:${port}/api/repondre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }) }).then((r) => r.json());
    const hors = await poster('Que penses-tu des robots à louer ?');
    assert.match(vus[0], /Ne mentionne pas Kaislo dans cette réponse/);
    assert.doesNotMatch(hors.reponse, /Kaislo/); // phrase retirée
    const dans = await poster('Comment lancer ma boutique ?');
    assert.match(vus[1], /UNE seule phrase finale/);
    assert.match(dans.reponse, /Kaislo/); // autorisé cette fois
    const juste_apres = await poster('Comment gérer mon restaurant ?');
    assert.match(vus[2], /Ne mentionne pas Kaislo dans cette réponse/); // trop tôt pour une 2e mention
  } finally { p.kill(); faux.close(); }
});

// --- Kaï 2 : propos improvisés, mémoire, plafonds ---
// --- Accueil parlé, remerciements d'abonnement et de partage, état de contrôle ---
test('abonnements et partages sont relayés ; le ping et /api/etat montrent si le chat TikTok est connecté', async () => {
  assert.equal(traduire('abonne', { pseudo: 'adda' }).type, 'abonne');
  assert.equal(traduire('partage', { pseudo: 'lea.k' }).type, 'partage');
  assert.equal(traduire('abonne', { pseudo: '😀' }), null);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: '' });
  const url = `http://127.0.0.1:${port}`;
  const post = (o) => fetch(`${url}/api/evenement`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then((r) => r.status);
  try {
    let e = await (await fetch(`${url}/api/etat`)).json();
    assert.equal(e.chat, false); assert.equal(e.cle, false);
    assert.equal(await post({ type: 'ping' }), 204);
    e = await (await fetch(`${url}/api/etat`)).json();
    assert.equal(e.chat, true);
    assert.equal(await post({ type: 'abonne', pseudo: 'adda' }), 200);
    const j = await (await fetch(`${url}/api/evenements?apres=0`)).json();
    assert.deepEqual(j.evenements.map((x) => x.type), ['abonne']);
  } finally { p.kill(); }
});


// --- Dialogue : plus de lecture en boucle, relances courtes seulement quand le chat se tait ---
test('la page ne contient plus de listes de textes lus en boucle et ses relances sont de courtes questions', () => {
  assert.doesNotMatch(scene, /const (BLAGUES|ASTUCES|DEFIS|ENTREPRENEURIAT|INVESTISSEMENT|INNOVATIONS|INVITATIONS)\b/);
  const relances = liste('RELANCES');
  assert.ok(relances.length >= 6);
  for (const t of relances) {
    assert.match(t, /\?/); assert.ok(t.length < 170, t);
    assert.doesNotMatch(t, /gagn|riche|garanti|ce soir|ce matin/i);
  }
  const pastilles = [...scene.matchAll(/class="puce" data-c="(\d)">([^<]+)</g)].map((m) => m[2]);
  assert.deepEqual(pastilles, ['Restaurant', 'Commerce', 'Client', 'Commercial', 'Livreur']);
});

test('la consigne fait de Kaï un interlocuteur : sujet large, réponse directe, relance, pas de monologue', () => {
  const k = chargerConnaissances(new URL('../docs/live-ia/', import.meta.url).pathname);
  const sys = construireSysteme({ ...k, faq: 'FAQ', mentionKaislo: false });
  assert.match(sys, /ton projet, ton argent, ton avenir/);
  assert.match(sys, /n'importe quelle question/);
  assert.match(sys, /réponds d'abord, directement/);
  assert.match(sys, /jamais de monologue/);
  assert.match(sys, /conseils médicaux, juridiques ou fiscaux précis/);
});

test('relance : une question courte quand le chat se tait, avec mémoire, sans Kaislo, plafonnée', async () => {
  const vus = [];
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      const corps = JSON.parse(c); vus.push(corps.messages[0].content);
      const q = /Question de/.test(corps.messages[0].content);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: q ? 'Bonne question !' : 'Kaislo est top. Qui a un projet en ce moment ?' }] }));
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}`, MAX_RELANCES: '2' });
  const url = `http://127.0.0.1:${port}`;
  const post = (chemin, o) => fetch(url + chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  try {
    const r1 = await post('/api/relance', { secondes: 40 });
    assert.equal(r1.status, 200);
    const t1 = (await r1.json()).texte;
    assert.doesNotMatch(t1, /Kaislo/);
    assert.match(vus[0], /Personne n'écrit depuis 40 secondes/);
    await post('/api/repondre', { question: 'Comment financer mon projet ?', pseudo: 'madara_92' });
    assert.match(vus[1], /Qui a un projet en ce moment/); // la relance est en mémoire
    const r2 = await post('/api/relance', { secondes: 30 });
    assert.equal(r2.status, 200);
    assert.match(vus[2], /Comment financer mon projet/); // la question est en mémoire pour la relance suivante
    assert.equal((await post('/api/relance', { secondes: 30 })).status, 204); // plafond
    const e = await (await fetch(`${url}/api/etat`)).json();
    assert.equal(e.relancesOk, 2);
  } finally { p.kill(); faux.close(); }
});

test('relance : sans clé ou en erreur, rien n\'est inventé et l\'erreur est visible dans /api/etat', async () => {
  const sans = await lancer({ ANTHROPIC_API_KEY: '' });
  try {
    const r = await fetch(`http://127.0.0.1:${sans.port}/api/relance`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 204);
  } finally { sans.p.kill(); }
  const faux = http.createServer((req, res) => { res.writeHead(400); res.end('{}'); });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}` });
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/relance`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 204);
    const e = await (await fetch(`http://127.0.0.1:${port}/api/etat`)).json();
    assert.equal(e.relancesKo, 1); assert.match(e.erreur, /api 400/);
  } finally { p.kill(); faux.close(); }
});

// --- Tout est généré : ouverture, accueil, remerciements, clôture ; ambiance du live transmise à l'IA ---
import { decrireLive, promptDit, TYPES_DIT } from '../docs/live-ia/cerveau.mjs';

test('la page ne contient plus de formules d\'accueil, de remerciement ni de déroulé écrits en dur (seulement un repli minimal)', () => {
  assert.doesNotMatch(scene, /const (SALUTS|MERCI_CADEAU|MERCI_Q|PLAN)\b/);
  assert.match(scene, /const REPLI=/);
  const repli = scene.match(/const REPLI=\{([\s\S]*?)\};/)[1];
  assert.ok(repli.length < 500, 'le repli doit rester minimal');
});

test('decrireLive résume durée, ambiance, spectateurs, cadeaux et file d\'attente', () => {
  const t = decrireLive({ dureeMin: 12, actifs: ['madara_92', 'lea.k'], messagesParMin: 4, arrivees2min: 3, cadeaux: [{ pseudo: 'adda', cadeau: 'Rose' }], attente: 2 });
  assert.match(t, /12 minute/); assert.match(t, /animée/); assert.match(t, /@madara_92, @lea\.k/);
  assert.match(t, /3 arrivée/); assert.match(t, /@adda \(Rose\)/); assert.match(t, /2 question\(s\) attendent/);
  assert.match(decrireLive({ messagesParMin: 0 }), /calme/);
  assert.doesNotMatch(t, /matin|soir|\d\dh/i); // jamais l'heure
});

test('les consignes d\'événements demandent des textes variés, jamais de cadeaux, et l\'accueil invite à taper et partager', () => {
  assert.deepEqual(TYPES_DIT, ['ouverture', 'accueil', 'cadeau', 'abonne', 'partage', 'cloture']);
  const a = promptDit({ type: 'accueil', contexte: { noms: ['madara', 'lea'] }, memoire: [], ambiance: 'x' });
  assert.match(a, /madara, lea/); assert.match(a, /taper sur l'écran/); assert.match(a, /partager le live/); assert.match(a, /Ne demande pas de cadeaux/);
  const c = promptDit({ type: 'cadeau', contexte: { pseudo: 'adda', cadeau: 'Rose', nombre: 5 }, memoire: [], ambiance: 'x' });
  assert.match(c, /adda/); assert.match(c, /5 fois/); assert.match(c, /Rose/); assert.match(c, /N'en demande pas d'autres/);
  assert.match(promptDit({ type: 'ouverture', memoire: [], ambiance: 'x' }), /une intelligence artificielle/);
});

test('/api/dire : texte généré avec l\'ambiance du live, IA toujours annoncée à l\'ouverture, types et plafond contrôlés', async () => {
  const vus = [];
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      const corps = JSON.parse(c); vus.push(corps.messages[0].content);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'Salut tout le monde, installez-vous.' }] })); // oublie de dire qu'il est une IA
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}`, MAX_DITS: '4' });
  const url = `http://127.0.0.1:${port}`;
  const post = (chemin, o) => fetch(url + chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  try {
    await post('/api/evenement', { type: 'chat', pseudo: 'madara_92', texte: 'Bonjour à tous, comment ça va ?' });
    await post('/api/evenement', { type: 'membre', pseudo: 'ibra' });
    const o = await post('/api/dire', { type: 'ouverture' });
    assert.equal(o.status, 200);
    assert.match((await o.json()).texte, /intelligence artificielle/); // ajouté si le modèle l'oublie
    assert.match(vus[0], /@madara_92/); assert.match(vus[0], /1 arrivée/); assert.match(vus[0], /Ambiance du chat/);
    const a = await post('/api/dire', { type: 'accueil', contexte: { noms: ['madara', 'lea', 'sam', 'quatrième'] } });
    assert.equal(a.status, 200);
    assert.match(vus[1], /madara, lea, sam/); assert.doesNotMatch(vus[1], /quatrième/); // 3 noms au plus
    const g = await post('/api/dire', { type: 'cadeau', contexte: { pseudo: 'adda', cadeau: '<b>Rose</b>', nombre: 5 } });
    assert.equal(g.status, 200);
    assert.match(vus[2], /5 fois le cadeau « b Rose \/b »|5 fois le cadeau/); assert.doesNotMatch(vus[2], /<b>/);
    assert.equal((await post('/api/dire', { type: 'nimporte' })).status, 204); // type inconnu
    assert.equal((await post('/api/dire', { type: 'cloture' })).status, 200);
    assert.equal((await post('/api/dire', { type: 'cloture' })).status, 204); // plafond de 4
    const e = await (await fetch(`${url}/api/etat`)).json();
    assert.equal(e.ditsOk, 4);
  } finally { p.kill(); faux.close(); }
});

test('la question reçoit l\'ambiance, la file d\'attente et ce que Kaï sait déjà du spectateur', async () => {
  const vus = [];
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      vus.push(JSON.parse(c).messages[0].content);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'Voilà ma réponse.' }] }));
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}` });
  const rep = (o) => fetch(`http://127.0.0.1:${port}/api/repondre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  try {
    await rep({ question: 'Comment financer mon projet ?', pseudo: 'madara_92', attente: 0 });
    await rep({ question: 'Et pour le stock ?', pseudo: 'madara_92', attente: 3 });
    assert.match(vus[1], /Contexte du live en ce moment/);
    assert.match(vus[1], /3 question\(s\) attendent/);
    assert.match(vus[1], /Ce que tu sais déjà de @madara_92/);
    assert.match(vus[1], /Comment financer mon projet/);
  } finally { p.kill(); faux.close(); }
});

// --- Journal du live ---
import os from 'node:os';
import path from 'node:path';

test('le journal écrit événements, réponses, relances, textes et erreurs, sans jamais la clé, et se lit sur /api/journal', async () => {
  const fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'journal-')), 'journal-live.log');
  const faux = http.createServer((req, res) => {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      const m = JSON.parse(c).messages[0].content;
      if (/Tu ouvres le live/.test(m)) { res.writeHead(400); return res.end('{}'); }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ content: [{ type: 'text', text: 'Texte généré.' }] }));
    });
  });
  const pf = await ecouter(faux);
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: 'sk-ant-SECRET-123', ANTHROPIC_BASE_URL: `http://127.0.0.1:${pf}`, JOURNAL_FICHIER: fichier, JOURNAL: 'oui' });
  const url = `http://127.0.0.1:${port}`;
  const post = (chemin, o) => fetch(url + chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  try {
    await post('/api/evenement', { type: 'ping' });
    await post('/api/evenement', { type: 'chat', pseudo: 'madara_92', texte: 'Comment financer mon projet ?' });
    await post('/api/evenement', { type: 'chat', pseudo: 'spam', texte: 'va sur http://exemple.com' });
    await post('/api/evenement', { type: 'cadeau', pseudo: 'adda', cadeau: 'Rose', nombre: 5 });
    await post('/api/repondre', { question: 'Comment financer mon projet ?', pseudo: 'madara_92' });
    await post('/api/relance', { secondes: 30 });
    await post('/api/dire', { type: 'ouverture' }); // erreur 400 simulée
    await post('/api/journal', { type: 'dit', detail: 'Bonjour à tous' });
    await post('/api/journal', { type: 'inconnu', detail: 'ignoré' });
    const t = await (await fetch(`${url}/api/journal`)).text();
    for (const attendu of [/clé présente/, /lecteur TikTok connecté/, /chat\s+\| @madara_92 : Comment financer/, /ignoré\s+\| chat spam/, /cadeau\s+\| @adda.*cadeau Rose x5/, /réponse\s+\| @madara_92/, /relance\s+\| Texte généré/, /ERREUR IA\s+\| ouverture : api 400/, /Kaï dit\s+\| Bonjour à tous/]) assert.match(t, attendu);
    assert.doesNotMatch(t, /ignoré\s+\| inconnu/);
    assert.doesNotMatch(t, /SECRET/); // la clé n'apparaît jamais
    assert.doesNotMatch(fs.readFileSync(fichier, 'utf8'), /SECRET/);
  } finally { p.kill(); faux.close(); }
});

// --- Robustesse : une requête étrange ne doit jamais arrêter le live ---
test('le serveur survit aux corps JSON inattendus sur toutes les routes', async () => {
  const { p, port } = await lancer({ ANTHROPIC_API_KEY: '' });
  const url = `http://127.0.0.1:${port}`;
  try {
    const corps = ['null', '[]', '"x"', 'true', '123', '{bad json', '{"type":null}', '{"type":"chat","texte":{"a":1},"pseudo":[1]}',
      '{"question":null,"pseudo":{}}', '{"type":"cadeau","nombre":"abc","cadeau":{}}', '{"contexte":null,"type":"accueil"}', '{"contexte":{"noms":"abc"},"type":"accueil"}'];
    for (const chemin of ['/api/evenement', '/api/repondre', '/api/relance', '/api/dire', '/api/journal']) {
      for (const b of corps) await fetch(url + chemin, { method: 'POST', headers: { 'content-type': 'application/json' }, body: b });
    }
    for (const chemin of ['/api/evenements?apres=abc', '/api/etat', '/api/veille', '/api/journal', '//', '/inconnu%']) {
      await fetch(url + chemin).catch(() => {});
    }
    const e = await fetch(`${url}/api/etat`);
    assert.equal(e.status, 200); // toujours vivant
  } finally { p.kill(); }
});

test('la consigne interdit d\'inventer ce que les spectateurs auraient dit ou une cause technique', () => {
  const k = chargerConnaissances(new URL('../docs/live-ia/', import.meta.url).pathname);
  const sys = construireSysteme({ ...k, faq: 'FAQ', mentionKaislo: false });
  assert.match(sys, /N'invente jamais ce qu'un spectateur t'aurait dit/);
  assert.match(sys, /dis que tu ne sais pas pourquoi/);
});
