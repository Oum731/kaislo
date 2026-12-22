// Serveur local du live IA : sert scene.html et répond aux questions du chat.
// La clé reste ici (variable d'environnement), jamais dans la page.
//   ANTHROPIC_API_KEY=... node docs/live-ia/serveur.mjs
// Sans clé, ou en cas d'erreur, la page utilise ses réponses prévues.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { traduire, nettoyerPseudo, nettoyerTexte } from './evenements.mjs';
import { chargerConnaissances, construireSysteme, peutMentionnerKaislo, retirerKaislo, formaterMemoire, promptRelance, promptDit, TYPES_DIT, decrireLive } from './cerveau.mjs';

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

// Journal du live (aucune clé n'y est jamais écrite) : fichier texte à m'envoyer pour diagnostiquer un problème.
const JOURNAL = process.env.JOURNAL_FICHIER || path.join(dossier, 'journal-live.log');
const JOURNAL_ACTIF = process.env.JOURNAL !== 'non';
const un = (t, n = 300) => String(t ?? '').replace(/\s+/g, ' ').slice(0, n);
function noter(type, detail = '') {
  if (!JOURNAL_ACTIF) return;
  try {
    if (fs.existsSync(JOURNAL) && fs.statSync(JOURNAL).size > 2_000_000) fs.renameSync(JOURNAL, JOURNAL.replace(/\.log$/, '') + '.ancien.log');
    fs.appendFileSync(JOURNAL, `${new Date().toISOString().replace('T', ' ').slice(0, 19)} | ${type.padEnd(9)} | ${un(detail)}\n`);
  } catch { /* le journal ne doit jamais faire tomber le live */ }
}
const compteur = { session: 0, fenetre: [] };
let relancesSession = 0, relancesMinute = [];
let ditsSession = 0, ditsMinute = [];
const MAX_DITS = Number(process.env.MAX_DITS || 400);
const MAX_DITS_PAR_MINUTE = Number(process.env.MAX_DITS_PAR_MINUTE || 20);
const etat = { relancesOk: 0, relancesKo: 0, ditsOk: 0, ditsKo: 0, reponsesOk: 0, reponsesKo: 0, erreur: null, ping: 0 }; // pour l'affichage de contrôle

// État du live observé par le serveur : sert à décrire l'ambiance à l'IA (jamais l'heure, seulement la durée et le rythme).
const live = { debut: null, messages: [], arrivees: [], cadeaux: [], parSpectateur: new Map() };
function contexteLive(attente = 0) {
  const now = Date.now();
  live.messages = live.messages.filter((m) => now - m.t < 600000);
  live.arrivees = live.arrivees.filter((t) => now - t < 120000);
  live.cadeaux = live.cadeaux.filter((c) => now - c.t < 300000).slice(-4);
  const actifs = [...new Set(live.messages.map((m) => m.pseudo).filter(Boolean))].slice(-8);
  return decrireLive({
    dureeMin: live.debut ? Math.round((now - live.debut) / 60000) : null,
    actifs, messagesParMin: live.messages.filter((m) => now - m.t < 60000).length,
    arrivees2min: live.arrivees.length, cadeaux: live.cadeaux, attente: Math.min(99, Math.max(0, Math.floor(Number(attente) || 0))),
  });
}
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

async function demander(question, pseudo, attente) {
  const mentionKaislo = peutMentionnerKaislo(question, depuisMention);
  const systeme = construireSysteme({ ...connaissances, faq: base, mentionKaislo });
  const qui = pseudo ? `@${pseudo}` : 'un spectateur';
  const connu = pseudo && live.parSpectateur.get(pseudo);
  const t = await appeler(systeme, `Contexte du live en ce moment :\n${contexteLive(attente)}\n\nÉchanges récents :\n${formaterMemoire(memoire)}\n${connu ? `\nCe que tu sais déjà de ${qui} : ${connu}\n` : ''}\nQuestion de ${qui} : « ${question} »`);
  let sortie = t;
  if (!mentionKaislo) sortie = retirerKaislo(sortie);
  depuisMention = /kaislo/i.test(sortie) ? 0 : depuisMention + 1;
  retenir(qui, question); retenir('Kaï', sortie);
  if (pseudo) { live.parSpectateur.set(pseudo, `a demandé « ${question.slice(0, 120)} » et tu as répondu « ${sortie.slice(0, 160)} »`); if (live.parSpectateur.size > 200) live.parSpectateur.delete(live.parSpectateur.keys().next().value); }
  return sortie;
}

async function produireRelance(secondes, attente) {
  const systeme = construireSysteme({ ...connaissances, faq: base, mentionKaislo: false });
  const sortie = retirerKaislo(await appeler(systeme, promptRelance({ secondes, memoire, contexte: contexteLive(attente) })));
  retenir('Kaï (relance)', sortie);
  return sortie;
}

async function produireDit(type, contexte) {
  if (type === 'ouverture' && !live.debut) live.debut = Date.now();
  const systeme = construireSysteme({ ...connaissances, faq: base, mentionKaislo: false });
  let texte = retirerKaislo(await appeler(systeme, promptDit({ type, contexte, memoire, ambiance: contexteLive(0) })));
  // L'ouverture dit toujours que Kaï est une IA, même si le modèle l'oublie.
  if (type === 'ouverture' && !/intelligence artificielle|\bIA\b/i.test(texte)) texte = `Je suis Kaï, une intelligence artificielle. ${texte}`;
  retenir('Kaï', texte);
  return texte;
}

// Événements du chat (envoyés par lecteur-chat.mjs ou par la page), lus par la page toutes les 1,5 s
const evenements = [];
let prochainId = 1;
const recents = new Map(); // pseudo+texte -> instant, pour ignorer les doublons de moins de 30 s
const posts = [];
const local = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

async function traiter(req, res) {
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
    if (!brut || typeof brut !== 'object' || Array.isArray(brut)) brut = {};
    if (brut.type === 'ping') { if (Date.now() - etat.ping > 60000) noter('chat', 'lecteur TikTok connecté'); etat.ping = Date.now(); res.writeHead(204); return res.end(); }
    const e = traduire(brut.type, brut);
    if (!e) { noter('ignoré', `${un(brut.type, 20)} ${un(brut.pseudo, 30)} : message filtré (lien, commande, trop court…)`); res.writeHead(204); return res.end(); }
    const cle = `${e.type}|${e.pseudo}|${e.texte ?? ''}`;
    for (const [k, t] of recents) if (now - t > 30000) recents.delete(k);
    if (e.type !== 'cadeau' && recents.has(cle)) { noter('ignoré', `${e.type} ${e.pseudo} : doublon`); res.writeHead(204); return res.end(); }
    noter(e.type, `@${e.pseudo ?? '?'}${e.texte ? ' : ' + e.texte : ''}${e.cadeau ? ' | cadeau ' + e.cadeau + ' x' + e.nombre : ''}`);
    recents.set(cle, now);
    if (!live.debut) live.debut = now;
    if (e.type === 'chat') live.messages.push({ t: now, pseudo: e.pseudo });
    else if (e.type === 'membre') live.arrivees.push(now);
    else if (e.type === 'cadeau') live.cadeaux.push({ t: now, pseudo: e.pseudo, cadeau: e.cadeau });
    evenements.push({ id: prochainId++, ...e });
    if (evenements.length > 80) evenements.shift();
    res.writeHead(200); return res.end(JSON.stringify({ ok: true }));
  }
  if (req.method === 'POST' && req.url === '/api/journal') {
    let corps = '';
    for await (const c of req) { corps += c; if (corps.length > 2000) break; }
    if (local(req)) {
      try {
        const o = JSON.parse(corps);
        if (['dit', 'repli', 'page'].includes(o.type)) noter(o.type === 'dit' ? 'Kaï dit' : o.type, o.detail);
      } catch {}
    }
    res.writeHead(204); return res.end();
  }
  if (req.method === 'GET' && req.url.split('?')[0] === '/api/journal') {
    if (!local(req)) { res.writeHead(403); return res.end(); }
    let texte = '';
    try { texte = fs.readFileSync(JOURNAL, 'utf8').split('\n').slice(-400).join('\n'); } catch { texte = '(journal vide)'; }
    const entete = `Journal du live IA (400 dernières lignes) | IA : ${CLE ? 'clé présente' : 'PAS DE CLÉ'} | modèle ${MODELE}\n` +
      `Compteurs : réponses ${etat.reponsesOk} ok / ${etat.reponsesKo} erreurs, relances ${etat.relancesOk}/${etat.relancesKo}, textes ${etat.ditsOk}/${etat.ditsKo}, dernière erreur : ${etat.erreur ?? 'aucune'}, chat TikTok : ${Date.now() - etat.ping < 60000 ? 'connecté' : 'non connecté'}\n\n`;
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end(entete + texte);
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
    let question = '', pseudo = null, attente = 0;
    try { const o = JSON.parse(corps); question = String(o.question || '').trim().slice(0, 300); pseudo = nettoyerPseudo(o.pseudo); attente = o.attente; } catch {}
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const maintenant = Date.now();
    compteur.fenetre = compteur.fenetre.filter((t) => maintenant - t < 60000);
    if (!question || !CLE || compteur.session >= MAX_PAR_SESSION || compteur.fenetre.length >= MAX_PAR_MINUTE) {
      if (question) noter('plafond', !CLE ? 'pas de clé : réponse refusée' : 'limite de réponses atteinte');
      res.writeHead(204); return res.end();
    }
    compteur.session++; compteur.fenetre.push(maintenant);
    try {
      const reponse = await demander(question, pseudo, attente);
      etat.reponsesOk++; noter('réponse', `@${pseudo ?? '?'} : ${question} -> ${reponse}`);
      res.writeHead(200); return res.end(JSON.stringify({ reponse }));
    } catch (e) {
      etat.reponsesKo++; etat.erreur = e.message; noter('ERREUR IA', `réponse : ${e.message}`);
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
      noter('plafond', !CLE ? 'pas de clé : relance refusée' : 'limite de relances atteinte');
      res.writeHead(204); return res.end();
    }
    relancesSession++; relancesMinute.push(maintenant);
    try {
      const texte = await produireRelance(secondes, 0);
      etat.relancesOk++; noter('relance', texte);
      res.writeHead(200); return res.end(JSON.stringify({ texte }));
    } catch (e) {
      etat.relancesKo++; etat.erreur = e.message; noter('ERREUR IA', `relance : ${e.message}`);
      console.error('Relance indisponible :', e.message);
      res.writeHead(204); return res.end();
    }
  }
  if (req.method === 'POST' && req.url === '/api/dire') {
    let corps = '';
    for await (const c of req) { corps += c; if (corps.length > 2000) break; }
    let type = '', contexte = {};
    try {
      const o = JSON.parse(corps); type = String(o.type || '');
      const c = o.contexte || {};
      contexte = {
        noms: (Array.isArray(c.noms) ? c.noms : []).slice(0, 3).map((n) => nettoyerTexte(n, 30)).filter(Boolean),
        pseudo: nettoyerTexte(c.pseudo, 30) || null,
        cadeau: nettoyerTexte(c.cadeau, 40) || null,
        nombre: Math.min(999, Math.max(1, Math.floor(Number(c.nombre) || 1))),
      };
    } catch {}
    res.setHeader('content-type', 'application/json; charset=utf-8');
    const maintenant = Date.now();
    ditsMinute = ditsMinute.filter((t) => maintenant - t < 60000);
    if (!TYPES_DIT.includes(type) || !CLE || ditsSession >= MAX_DITS || ditsMinute.length >= MAX_DITS_PAR_MINUTE) {
      noter('plafond', !CLE ? `pas de clé : ${un(type, 20)} refusé` : 'limite de textes atteinte ou type inconnu');
      res.writeHead(204); return res.end();
    }
    ditsSession++; ditsMinute.push(maintenant);
    try {
      const texte = await produireDit(type, contexte);
      etat.ditsOk++; noter('dit', `${type} : ${texte}`);
      res.writeHead(200); return res.end(JSON.stringify({ texte }));
    } catch (e) {
      etat.ditsKo++; etat.erreur = e.message; noter('ERREUR IA', `${type} : ${e.message}`);
      console.error('Texte indisponible :', e.message);
      res.writeHead(204); return res.end();
    }
  }
  res.writeHead(404); res.end();
}

// Une requête mal formée ou une erreur imprévue ne doit jamais arrêter le live : on journalise et on continue.
const serveur = http.createServer((req, res) => {
  traiter(req, res).catch((e) => {
    noter('ERREUR SERVEUR', `${req.method} ${un(req.url, 60)} : ${e.message}`);
    console.error('Erreur serveur :', e.message);
    try { if (!res.headersSent) res.writeHead(500); res.end(); } catch {}
  });
});
process.on('uncaughtException', (e) => { noter('ERREUR SERVEUR', `imprévue : ${e.message}`); console.error('Erreur imprévue :', e.message); });
process.on('unhandledRejection', (e) => { noter('ERREUR SERVEUR', `promesse : ${e?.message ?? e}`); console.error('Promesse rejetée :', e?.message ?? e); });

serveur.listen(PORT, '127.0.0.1', () => {
  noter('démarrage', `serveur prêt, IA ${CLE ? 'activée' : 'SANS CLÉ'}, modèle ${MODELE}`);
  console.log(`Live IA : http://127.0.0.1:${PORT}/  (${CLE ? 'IA activée, modèle ' + MODELE : 'sans clé : réponses prévues seulement'})`);
});
