'use client';
// ------------------------------------------------------------
// Suivi d'une commande en ligne pour le commerçant : les étapes en clair (Reçue → Acceptée → Prête → En route → Livrée),
// l'étape où l'on en est, et UN gros bouton qui dit exactement ce qu'on fait ensuite et ce que le client verra.
// Livrée (ou remise au client) : la commande est comptée dans les ventes.
// ------------------------------------------------------------
import { Icone } from '@/components/ui';
import { lienWhatsApp } from '@/lib/donnees/whatsapp';
import { tr } from '@/lib/i18n';

/** Les étapes à afficher : pas d'étape « En route » pour un retrait en boutique, ni quand la livraison suivie n'est pas activée. */
export function etapesDe(c, avecEnRoute = true) {
  const retrait = c.mode === 'retrait';
  return [
    ['nouvelle', tr('Reçue')],
    ['confirmee', tr('Acceptée')],
    ['prete', retrait ? tr('Prête à retirer') : tr('Prête')],
    ...(!retrait && avecEnRoute ? [['en_route', tr('En route')]] : []),
    ['livree', retrait ? tr('Retirée') : tr('Livrée')],
  ];
}

/** Ce qu'on fait ensuite : { statut, titre, aide } ou null (commande terminée). */
export function actionSuivante(c, avecEnRoute = true) {
  const retrait = c.mode === 'retrait';
  const suite = {
    nouvelle: { statut: 'confirmee', titre: tr('Accepter la commande'), aide: tr('Vous confirmez que vous la préparez. Le client est prévenu.') },
    confirmee: { statut: 'prete', titre: retrait ? tr('La commande est prête') : tr('La commande est prête à partir'), aide: retrait ? tr('Le client peut venir la chercher. Il est prévenu.') : tr('Elle attend d’être livrée. Le client est prévenu.') },
    prete: retrait || !avecEnRoute
      ? { statut: 'livree', titre: retrait ? tr('Le client a récupéré sa commande') : tr('La commande est livrée'), aide: tr('Terminé : la commande est comptée dans vos ventes.') }
      : { statut: 'en_route', titre: tr('La livraison est partie'), aide: tr('Le client est prévenu que sa commande est en route.') },
    en_route: { statut: 'livree', titre: tr('La commande est livrée'), aide: tr('Le client l’a reçue : elle est comptée dans vos ventes.') },
  }[c.statut];
  return suite || null;
}

export function Etapes({ c, avecEnRoute = true }) {
  const liste = etapesDe(c, avecEnRoute);
  const i = Math.max(0, liste.findIndex(([id]) => id === c.statut));
  if (c.statut === 'annulee') return <p className="petit"><b style={{ color: 'var(--rouge)' }}>{tr('Commande annulée')}</b></p>;
  return (
    <ol className="etapes-cmd" aria-label={tr('Étapes de la commande')}>
      {liste.map(([id, libelle], k) => (
        <li key={id} className={k < i || c.statut === 'livree' ? 'fait' : k === i ? 'en-cours' : ''} aria-current={k === i ? 'step' : undefined}>
          <i>{k < i || c.statut === 'livree' ? <Icone nom="ok" taille="sm" /> : k + 1}</i><span>{libelle}</span>
        </li>
      ))}
    </ol>
  );
}

/** Texte WhatsApp à envoyer au client pour une étape (quand il n'a pas activé les notifications). */
const MESSAGES = {
  confirmee: (c, b) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est acceptée. Merci !', [c.client.nom, b, c.numero]),
  prete: (c, b) => (c.mode === 'retrait' ? tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est prête : vous pouvez venir la retirer.', [c.client.nom, b, c.numero]) : tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est prête, elle va bientôt partir.', [c.client.nom, b, c.numero])),
  en_route: (c, b) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est en route.', [c.client.nom, b, c.numero]),
  livree: (c, b) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est livrée. Merci !', [c.client.nom, b, c.numero]),
};

/** Le client est-il prévenu tout seul ? Sinon, un bouton WhatsApp prêt à envoyer pour l'étape en cours. */
export function PreveniClient({ c, boutique, pays }) {
  if (['annulee'].includes(c.statut) || c.statut === 'nouvelle') return null;
  if (c.clientJoignable) return <p className="tres-petit tb-muet">✓ {tr('Le client est prévenu automatiquement à chaque étape.')}</p>;
  const texte = MESSAGES[c.statut]?.(c, boutique);
  return (
    <div className="prevenir-client">
      <span className="tres-petit">{tr('Ce client n’a pas activé les notifications : prévenez-le vous-même.')}</span>
      {texte && c.client?.telephone && <a className="btn secondaire petit" target="_blank" rel="noreferrer" href={lienWhatsApp(c.client.telephone, pays, texte)}><Icone nom="whatsapp" taille="sm" /> {tr('Le prévenir sur WhatsApp')}</a>}
    </div>
  );
}
