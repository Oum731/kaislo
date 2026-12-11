'use client';
// ------------------------------------------------------------
// ÉCRAN « LIVREURS » (gérant) : ajouter ses livreurs (nom, numéro, mot de passe), leur donner ou retirer l'accès, choisir comment les commandes
// leur sont envoyées. Le livreur installe Kaislo, se connecte avec son numéro et son mot de passe, et reçoit les courses et les alertes en direct.
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { EnTete } from '../EnTete';
import { ContenuLivreurs } from '../feuilles/FeuillesLivreurs';
import { livraisonActive } from '@/lib/livraison';
import { tr } from '@/lib/i18n';

export default function Livreurs() {
  const s = useKaislo();
  const [ouverte, setOuverte] = useState(null); // null : chargement · false : la livraison n'est pas ouverte sur le serveur
  useEffect(() => { livraisonActive().then(setOuverte); }, []);
  return (
    <div className="pile">
      <EnTete surTitre={s.d.commerce.nom} titre={tr('Mes livreurs')} />
      <div className="contenu pile" style={{ maxWidth: 640 }}>
        {ouverte === null && <p className="muet petit">{tr('Chargement…')}</p>}
        {ouverte === false && <p className="alerte petit">{tr('La livraison n’est pas encore ouverte sur Kaislo : vous pourrez ajouter vos livreurs dès son ouverture.')}</p>}
        {ouverte && <ContenuLivreurs />}
      </div>
    </div>
  );
}
