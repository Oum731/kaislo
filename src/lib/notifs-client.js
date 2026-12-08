'use client';
// ------------------------------------------------------------
// NOTIFICATIONS DU CLIENT : les changements de statut de ses commandes (acceptée, prête, en route, livrée, annulée).
// « Non lue » = le statut a changé depuis la dernière fois que le client a regardé (cloche ouverte, écran Commandes ou suivi).
// L'état est partagé par la cloche de l'en-tête et la pastille du menu : les deux se vident ensemble.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { appelApi } from '@/lib/api';
import { lireCommandesSuivies } from '@/lib/commandes-client';
import { commandesDuCompte, lireCompte } from '@/lib/compte-client';
import { tr } from '@/lib/i18n';

const CLE_VUES = 'kaislo-notifs-vues';
const EVENEMENT = 'kaislo:notifs';
let items = []; // [{ cle, numero, boutique, statut, mode }]

function lireVues() {
  try { const v = JSON.parse(localStorage.getItem(CLE_VUES)); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function ecrireVues(v) { try { localStorage.setItem(CLE_VUES, JSON.stringify(v)); } catch { /* stockage bloqué */ } }
const prevenir = () => window.dispatchEvent(new Event(EVENEMENT));

/** Une commande sans trace est « vue » tant qu'elle vient d'être envoyée ; sinon il faut que le statut ait changé. */
const nonLue = (o, vues) => (vues[o.cle] === undefined ? o.statut !== 'nouvelle' : vues[o.cle] !== o.statut);

export function texteNotification(o) {
  if (o.type === 'note') return tr('Commande n° {0} · {1}', [o.numero, o.boutique]) + ' — ' + tr('Donnez votre avis sur vos articles');
  const retrait = o.mode === 'retrait';
  const t = {
    nouvelle: tr('Commande envoyée'),
    confirmee: tr('Acceptée par la boutique'),
    prete: retrait ? tr('Prête à retirer') : tr('Prête, la livraison se prépare'),
    en_route: tr('En route'),
    livree: retrait ? tr('Retirée') : tr('Livrée'),
    annulee: tr('Annulée'),
  }[o.statut] || o.statut;
  return tr('Commande n° {0} · {1}', [o.numero, o.boutique]) + ' — ' + t;
}

export async function actualiserNotifications() {
  try {
    let liste;
    if (lireCompte()) {
      liste = (await commandesDuCompte()).map((c) => ({ cle: c.cle, numero: c.numero, boutique: c.boutique, statut: c.statut, mode: c.mode, anoter: !!c.notation?.ouvert && !c.aNote })).filter((c) => c.cle);
    } else {
      liste = (await Promise.all(lireCommandesSuivies().slice(0, 10).map((l) => appelApi('GET', '/public/commande-suivi?cle=' + encodeURIComponent(l.cle))
        .then((r) => ({ cle: l.cle, numero: l.numero, boutique: l.boutique, statut: r.commande?.statut, mode: r.commande?.mode, anoter: !!r.commande?.notationArticles?.ouvert && !Object.keys(r.commande.notationArticles.notes || {}).length })).catch(() => null)))).filter((x) => x && x.statut);
    }
    items = liste.slice(0, 20);
    prevenir();
  } catch { /* hors ligne : on garde ce qu'on a */ }
}

/** À appeler une seule fois (écran d'accueil) : relève les statuts toutes les 30 secondes et quand le réseau ou l'appli revient. */
export function useSurveillanceCommandes(actif) {
  useEffect(() => {
    if (!actif) return undefined;
    actualiserNotifications();
    const t = setInterval(() => { if (document.visibilityState === 'visible') actualiserNotifications(); }, 30000);
    window.addEventListener('kaislo:rafraichir', actualiserNotifications);
    return () => { clearInterval(t); window.removeEventListener('kaislo:rafraichir', actualiserNotifications); };
  }, [actif]);
}

/** Notifications à afficher (les plus récentes d'abord) et leur nombre de non lues. */
export function useNotifsClient() {
  const [, maj] = useState(0);
  useEffect(() => {
    const f = () => maj((n) => n + 1);
    window.addEventListener(EVENEMENT, f);
    return () => window.removeEventListener(EVENEMENT, f);
  }, []);
  const vues = typeof window === 'undefined' ? {} : lireVues();
  // Une commande livrée depuis plus de 24 h et pas encore notée donne une notification de plus (une seule, jamais répétée une fois vue)
  const notes = items.filter((o) => o.anoter).map((o) => ({ ...o, type: 'note', cle: o.cle, statut: 'a-noter', nonLue: vues[o.cle + ':note'] === undefined }));
  const liste = [...notes, ...items.map((o) => ({ ...o, nonLue: nonLue(o, vues) }))];
  return { liste, nonLues: liste.filter((o) => o.nonLue).length };
}

/** Le client a regardé : tout passe en « lu ». */
export function marquerNotificationsVues() {
  const vues = lireVues();
  let change = false;
  for (const o of items) {
    if (vues[o.cle] !== o.statut) { vues[o.cle] = o.statut; change = true; }
    if (o.anoter && vues[o.cle + ':note'] === undefined) { vues[o.cle + ':note'] = 1; change = true; }
  }
  if (change) { ecrireVues(vues); prevenir(); }
}
