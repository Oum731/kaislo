'use client';
// Télécharge la copie complète de la base (api/lib/export-base.php) : réservé aux administrateurs. Procédure : docs/sauvegardes.md
import { useState } from 'react';
import { chemin } from '@/config';

export function ExportBase({ jeton }) {
  const [etat, setEtat] = useState(null);
  const telecharger = async () => {
    setEtat('Préparation de la copie…');
    try {
      const r = await fetch(chemin('/api/admin/export-base'), { headers: { Authorization: 'Bearer ' + jeton, 'X-Kaislo-Jeton': jeton }, cache: 'no-store' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur || 'Copie impossible');
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url; a.download = `kaislo-base-${new Date().toISOString().slice(0, 10)}.json.gz`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setEtat('Copie téléchargée. Rangez-la hors du serveur et hors du dépôt Git.');
    } catch (e) { setEtat(e.message || 'Copie impossible'); }
  };
  return (
    <div className="carte pile">
      <h2>Copie complète de la base</h2>
      <p className="petit muet">À télécharger avant chaque grosse mise à jour et une fois par semaine. Elle contient les comptes et les commandes : gardez-la en lieu sûr. Voir docs/sauvegardes.md.</p>
      <button className="btn secondaire" onClick={telecharger}>Télécharger la copie (.json.gz)</button>
      {etat && <p className="petit" role="status">{etat}</p>}
    </div>
  );
}
