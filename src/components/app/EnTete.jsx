'use client';
// En-tête des écrans : sur-titre, titre, boutons à droite, avatar (téléphone)
import { useKaislo } from '@/store/kaislo';
import { Avatar, ImageStockee } from '@/components/ui';
import { estServeur } from '@/lib/donnees/synchro';
import { tr } from '@/lib/i18n';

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
      <span className="seulement-mobile">
        <Avatar nom={s.utilisateur.nom} gerant={s.estGerant()} onClick={() => s.ouvrir('compte')} />
      </span>
    </header>
  );
}
