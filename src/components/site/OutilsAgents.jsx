'use client';
// ------------------------------------------------------------
// WebMCP : expose aux agents du navigateur (navigator.modelContext) les mêmes outils en lecture seule que le serveur MCP (api/lib/mcp.php).
// Chaque outil appelle POST /api/mcp : mêmes données publiques, même limitation. Sans navigateur compatible, ce composant ne fait rien.
// ------------------------------------------------------------
import { useEffect } from 'react';
import { chemin } from '@/config';

const PAYS = { type: 'string', description: 'Code pays à 2 lettres (MA, CI, SN, FR…). Par défaut : MA.' };
const VILLE = { type: 'string', description: 'Nom de la ville (ex : Casablanca). Facultatif.' };
const LECTURE = { readOnlyHint: true };

async function appelerServeur(nom, args) {
  const r = await fetch(chemin('/api/mcp'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nom, arguments: args || {} } }) });
  const j = await r.json();
  if (j.error) return { content: [{ type: 'text', text: j.error.message }], isError: true };
  return j.result;
}

const OUTILS = [
  { name: 'rechercher_boutiques', description: 'Liste les boutiques publiées sur Kaislo (nom, type de commerce, quartier, nombre d’articles) pour un pays et, si voulu, une ville.', inputSchema: { type: 'object', properties: { pays: PAYS, ville: VILLE }, additionalProperties: false } },
  { name: 'rechercher_produits', description: 'Cherche un produit, un plat ou une marque dans les boutiques publiées : renvoie, par ville, les boutiques qui le vendent et leurs prix.', inputSchema: { type: 'object', properties: { produit: { type: 'string', description: 'Texte à chercher (ex : poulet braisé).' }, pays: PAYS, ville: VILLE }, required: ['produit'], additionalProperties: false } },
  { name: 'infos_kaislo', description: 'Ce qu’est Kaislo, qui l’édite, comment le contacter et où trouver les pages principales.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
];

export default function OutilsAgents() {
  useEffect(() => {
    const contexte = typeof navigator !== 'undefined' ? navigator.modelContext : null;
    if (!contexte?.registerTool) return undefined;
    const inscrits = [];
    for (const o of OUTILS) {
      try {
        contexte.registerTool({ ...o, annotations: LECTURE, execute: (args) => appelerServeur(o.name, args) });
        inscrits.push(o.name);
      } catch { /* outil déjà inscrit ou navigateur différent : sans importance */ }
    }
    return () => { for (const n of inscrits) { try { contexte.unregisterTool?.(n); } catch { /* ignoré */ } } };
  }, []);
  return null;
}
