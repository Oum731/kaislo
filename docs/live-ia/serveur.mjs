// Serveur local du live IA : sert scene.html et répond aux questions du chat.
// La clé reste ici (variable d'environnement), jamais dans la page.
//   ANTHROPIC_API_KEY=... node docs/live-ia/serveur.mjs
// Sans clé, ou en cas d'erreur, la page utilise ses réponses prévues.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { traduire, nettoyerPseudo } from './evenements.mjs';
import { chargerConnaissances, construireSysteme, peutMentionnerKaislo, retirerKaislo, formaterMemoire, promptRelance } from './cerveau.mjs';

const dossier = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8780);
const CLE = process.env.ANTHROPIC_API_KEY || '';
const BASE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
const MODELE = process.env.MODELE_IA || 'claude-haiku-5-5';
const MAX_PAR_MINUTE = Number(process.env.MAX_PAR_MINUTE || 12);
const MAX_PAR_SESSION = Number(process.env.MAX_PAR_SESSION || 300);
const MAX_RELANCES = Number(process.env.MAX_RELANCES || 80); // relances par session
const MAX_RELANCES_PAR_MINUTE = Number(process.env.MAX_RELANCES_PAR_MINUTE || 3);

// Réponses vérifiées, extraites de scene.html : l'IA doit s'y tenir.
const html = fs.readFileSync(path.join(dossier, 'scene.html'), 'utf8');
const faqTexte = (html.match(/const FAQ=\[\n([\s\S]*?)\n\];/) || [, ''])[1];
const faq = new Function(`return [${faqTexte}]`)();
const base = faq.map((f) => `- ${f[1]} → ${f[2]}${f[4] ? ' (Kaislo : ' + f[4] + ')' : ''}`).join('\n');

const connaissances = chargerConnaissances(dossier);
let depuisMention = 3; // réponses données depuis la dernière mention de Kaislo (3 = autorisé dès que la question s'y prête)

const compteur = { session: 0, fenetre: [] };
let relancesSession = 0, relancesMinute = [];
const etat = { relancesOk: 0, relancesKo: 0, reponsesOk: 0, reponsesKo: 0, erreur: null, ping: 0 }; // pour l'affichage de contrôle

const memoire = []; // derniers échanges et propos : { qui, texte }
const retenir = (qui, texte) => { memoire.push({ qui, texte: texte.slice(0, 220) }); while (memoire.length > 10) memoire.shift(); };

async function appeler(systeme, utilisateur) {
  const r = await fetch(`${BASE}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': CLE, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: MODELE,
      max_tokens: 1200,
      output_config: { effort: 'low' },
      system: systeme,
      messages: [{ role: 'user', content: utilisateur }],
    }),
    signal: AbortSignal.timeout(7000),
  });
  if (!r.ok) throw new Error('api ' + r.status);
  const j = await r.json();
  const t = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
  if (!t) throw new Error('vide');
  return t.slice(0, 900);
}

async function demander(question, pseudo) {
  const mentionKaislo = peutMentionnerKaislo(question, depuisMention);
  const systeme = construireSysteme({ ...connaissances, faq: base, mentionKaislo });
  const qui = pseudo ? `@${pseudo}` : 'un spectateur';
  const t = await appeler(systeme, `Échanges récents :\n${formaterMemoire(memoire)}\n\nQuestion de ${qui} : « ${question} »`);
  let sortie = t;
  if (!mentionKaislo) sortie = retirerKaislo(sortie);
  depuisMention = /kaislo/i.test(sortie) ? 0 : depuisMention + 1;
  retenir(qui, question); retenir('Kaï', sortie);
  return sortie;
}

async function produireRelance(secondes) {
  const systeme = construireSysteme({ ...connaissances, faq: base, mentionKaislo: false });
  const sortie = retirerKaislo(await appeler(systeme, promptRelance({ secondes, memoire })));
  retenir('Kaï (relance)', sortie);
  return sortie;
}

// Événements du chat (envoyés par lecteur-chat.mjs ou par la page), lus par la page toutes les 1,5 s
const evenements = [];
let prochainId = 1;
const recents = new Map(); // pseudo+texte -> instant, pour ignorer les doublons de moins de 30 s
const posts = [];
const local = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

const serveur = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/evenement') {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const now = Date.now();
    while (posts.length && now - posts[0] > 60000) posts.shift();
    if (!local(req) || posts.length >= 120) { res.writeHead(429); return res.end('{}'); }
    posts.push(now);
    let corps = '';
    for await (const c of req) { corps += c; if (corps.length > 4000) break; }
    let brut = {};
    try { brut = JSON.parse(corps); } catch {}
    if (brut.type === 'ping') { etat.ping = Date.now(); res.writeHead(204); return res.end(); }
    const e = traduire(brut.type, brut);
    if (!e) { res.writeHead(204); return res.end(); }
    const cle = `${e.type}|${e.pseudo}|${e.texte ?? ''}`;
    for (const [k, t] of recents) if (now - t > 30000) recents.delete(k);
    if (e.type !== 'cadeau' && recents.has(cle)) { res.writeHead(204); return res.end(); }
    recents.set(cle, now);
    evenements.push({ id: prochainId++, ...e });
    if (evenements.length > 80) evenements.shift();
    res.writeHead(200); return res.end(JSON.stringify({ ok: true }));
  }
  if (req.method === 'GET' && req.url.split('?')[0] === '/api/etat') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ cle: !!CLE, modele: MODELE, ...etat, chat: Date.now() - etat.ping < 60000 }));
  }
  if (req.method === 'GET' && req.url.split('?')[0] === '/api/veille') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(connaissances.veille));
  }
  if (req.method === 'GET' && req.url.startsWith('/api/evenements')) {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const apres = Number(new URL(req.url, 'http://x').searchParams.get('apres')) || 0;
    res.writeHead(200);
    return res.end(JSON.stringify({ evenements: evenements.filter((e) => e.id > apres).slice(0, 30) }));
  }
  const chemin = new URL(req.url, 'http://x').pathname; // la page s'ouvre aussi avec ?diffusion=1
  if (req.method === 'GET' && (chemin === '/' || chemin === '/scene.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(dossier, 'scene.html')));
  }
  if (req.method === 'POST' && req.url === '/api/repondre') {
    let corps = '';
    for await (const c of req) { corps += c; if (corps.length > 4000) break; }
    let question = '', pseudo = null;
    try { const o = JSON.parse(corps); question = String(o.question || '').trim().slice(0, 300); pseudo = nettoyerPseudo(o.pseudo); } catch {}
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const maintenant = Date.now();
    compteur.fenetre = compteur.fenetre.filter((t) => maintenant - t < 60000);
    if (!question || !CLE || compteur.session >= MAX_PAR_SESSION || compteur.fenetre.length >= MAX_PAR_MINUTE) {
      res.writeHead(204); return res.end();
    }
    compteur.session++; compteur.fenetre.push(maintenant);
    try {
      const reponse = await demander(question, pseudo);
      etat.reponsesOk++;
      res.writeHead(200); return res.end(JSON.stringify({ reponse }));
    } catch (e) {
      etat.reponsesKo++; etat.erreur = e.message;
      console.error('IA indisponible :', e.message);
      res.writeHead(204); return res.end();
    }
  }
  if (req.method === 'POST' && req.url === '/api/relance') {
    let corps = '';
    for await (const c of req) { corps += c; if (corps.length > 2000) break; }
    let secondes = 30;
    try { secondes = Math.min(600, Math.max(5, Number(JSON.parse(corps).secondes) || 30)); } catch {}
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const maintenant = Date.now();
    relancesMinute = relancesMinute.filter((t) => maintenant - t < 60000);
    if (!CLE || relancesSession >= MAX_RELANCES || relancesMinute.length >= MAX_RELANCES_PAR_MINUTE) {
      res.writeHead(204); return res.end();
    }
    relancesSession++; relancesMinute.push(maintenant);
    try {
      const texte = await produireRelance(secondes);
      etat.relancesOk++;
      res.writeHead(200); return res.end(JSON.stringify({ texte }));
    } catch (e) {
      etat.relancesKo++; etat.erreur = e.message;
      console.error('Relance indisponible :', e.message);
      res.writeHead(204); return res.end();
    }
  }
  res.writeHead(404); res.end();
});

serveur.listen(PORT, '127.0.0.1', () => {
  console.log(`Live IA : http://127.0.0.1:${PORT}/  (${CLE ? 'IA activée, modèle ' + MODELE : 'sans clé : réponses prévues seulement'})`);
});
