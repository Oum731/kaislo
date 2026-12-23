'use client';
// En-tête des écrans : sur-titre, titre, boutons à droite, avatar (téléphone)
import { useKaislo } from '@/store/kaislo';
import { Avatar, ImageStockee } from '@/components/ui';
import { estServeur } from '@/lib/donnees/synchro';
import { tr } from '@/lib/i18n';
import { ECRANS_SANS_BULLE } from '@/lib/ecrans-sans-bulle';

// Petit indicateur de sauvegarde en ligne (commerces inscrits) : touché, il ouvre le détail dans « Mon compte »
function PastilleSynchro() {
  const s = useKaislo();
  if (!estServeur(s.d)) return null;
  const { etat, enAttente } = s.synchro;
  const [classe, texte] = etat === 'hors-ligne' ? ['hors-ligne', tr('Hors ligne') + (enAttente ? ' · ' + enAttente : '')]
    : etat === 'erreur' ? ['erreur', tr('Non synchronisé')]
    : etat === 'envoi' || enAttente ? ['attente', tr('Envoi…')]
    : ['ok', tr('À jour')];
  return (
    <button className={'pastille-synchro ' + classe} onClick={() => s.ouvrir('compte')} title={tr('Sauvegarde en ligne')}>
      <span className="point" />{texte}
    </button>
  );
}

export function EnTete({ surTitre, titre, children, avecLogo = false }) {
  const s = useKaislo();
  return (
    <header className="barre-haut">
      {avecLogo && (
        <button type="button" className="logo-lien" onClick={s.allerAccueil} aria-label={tr('Accueil')}>
          <ImageStockee reference={s.d.commerce.logo} className="logo-commerce" alt={tr('Logo {0}', [s.d.commerce.nom])} />
        </button>
      )}
      <div className="titres">
        {surTitre && <p className="sur-titre">{surTitre}</p>}
        <h1>{titre}</h1>
      </div>
      {children}
      <PastilleSynchro />
      {estServeur(s.d) && !ECRANS_SANS_BULLE.includes(s.ecran) && (
        <button type="button" className="bouton-aide-haut seulement-mobile" aria-label={tr('Discuter avec l’équipe Kaislo')} onClick={() => window.dispatchEvent(new Event('kaislo-ouvrir-chat'))}>
          ?{s.messagesNonLus > 0 ? <span className="pastille-nb">{s.messagesNonLus}</span> : null}
        </button>
      )}
      <span className="seulement-mobile">
        <Avatar nom={s.utilisateur.nom} gerant={s.estGerant()} onClick={() => s.ouvrir('compte')} />
      </span>
    </header>
  );
}
