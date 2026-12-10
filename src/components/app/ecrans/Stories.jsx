'use client';
// ------------------------------------------------------------
// ÉCRAN STORIES (gérant) : de courtes vidéos (15 à 20 secondes, visibles 24 heures) montrées en haut de l'accueil de kaislo.com
// aux clients proches du commerce. Le plat du jour, une promo, l'ambiance du soir : filmer, ajouter une légende, publier.
// Il faut une boutique en ligne ouverte (c'est elle que les clients ouvrent en touchant la story).
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { EnTete } from '../EnTete';
import { StoriesGerant } from '../feuilles/FeuillesBoutique';
import { Icone } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { tr } from '@/lib/i18n';

export default function Stories() {
  const s = useKaislo();
  const [ouverte, setOuverte] = useState(null); // null : chargement · true / false : boutique en ligne ouverte ou non
  useEffect(() => {
    appelApi('GET', '/boutique', null, s.jetonServeur()).then((r) => setOuverte(!!(r.boutique?.actif && r.boutique?.slug))).catch(() => setOuverte(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pile">
      <EnTete surTitre={s.d.commerce.nom} titre={tr('Stories vidéo')} />
      <div className="contenu pile" style={{ maxWidth: 640 }}>
        <div className="carte pile">
          <b><Icone nom="photo" taille="sm" /> {tr('Montrez ce qui se passe chez vous')}</b>
          <p className="petit">{tr('Filmez une courte vidéo : votre plat du jour, une promo, l’ambiance. Elle apparaît en haut de l’accueil de Kaislo pour les clients proches de vous, pendant 24 heures. En la touchant, ils arrivent sur votre boutique et peuvent commander.')}</p>
        </div>
        {ouverte === null && <p className="muet petit">{tr('Chargement…')}</p>}
        {ouverte === false && (
          <div className="carte pile">
            <p className="alerte petit">{tr('Votre boutique en ligne n’est pas ouverte : les clients ne peuvent pas voir vos stories. Ouvrez-la d’abord.')}</p>
            <button type="button" className="btn" onClick={() => s.ouvrir('boutique')}>{tr('Ouvrir ma boutique en ligne')}</button>
          </div>
        )}
        {ouverte && <StoriesGerant />}
      </div>
    </div>
  );
}
