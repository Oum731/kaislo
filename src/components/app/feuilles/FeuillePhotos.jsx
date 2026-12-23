'use client';
// ------------------------------------------------------------
// PHOTOS EN SÉRIE : un article sans photo à la fois, appareil photo du téléphone (ou galerie), « Passer » possible.
// La photo est réduite (images.js) et gardée dans l'appareil ; les articles en ligne l'envoient au serveur avec le reste.
// ------------------------------------------------------------
import { useRef, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Icone } from '@/components/ui';
import { enregistrerImage, reduireImage } from '@/lib/donnees/images';
import { tr } from '@/lib/i18n';

export function FeuillePhotos() {
  const s = useKaislo();
  // La liste est figée à l'ouverture (les articles photographiés ne disparaissent pas sous les doigts)
  const [liste] = useState(() => s.d.produits.filter((p) => p.actif && !p.image).map((p) => p.id));
  const [i, setI] = useState(0);
  const [faites, setFaites] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const camera = useRef(null);
  const galerie = useRef(null);
  const produit = s.d.produits.find((p) => p.id === liste[i]);

  const choisir = async (e) => {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier || !produit) return;
    setOccupe(true);
    setErreur('');
    try {
      const url = await reduireImage(fichier, 600);
      const ref = await enregistrerImage(url, null);
      s.definirPhotoProduit(produit.id, ref);
      setFaites((n) => n + 1);
      setI((n) => n + 1);
    } catch (err) {
      setErreur(err?.message || tr('Impossible d’enregistrer la photo sur cet appareil'));
    }
    setOccupe(false);
  };

  if (!produit) {
    return (
      <Feuille titre={tr('Photos terminées')} surFermer={s.fermer}>
        <div className="carte pile" style={{ textAlign: 'center' }}>
          <p style={{ fontSize: 40, margin: 0 }} aria-hidden="true">📸</p>
          <h3>{faites ? tr('{0} photo(s) ajoutée(s)', [faites]) : tr('Aucune photo ajoutée')}</h3>
          <p className="petit muet">{tr('Vous pouvez en ajouter d’autres à tout moment : touchez un article dans Produits.')}</p>
        </div>
        <button className="btn bloc" style={{ marginTop: 14 }} onClick={s.fermer}>{tr('Terminer')}</button>
      </Feuille>
    );
  }
  return (
    <Feuille titre={produit.nom} sousTitre={tr('Photo {0} sur {1}', [i + 1, liste.length])} surFermer={s.fermer}>
      <div className="carte pile" style={{ textAlign: 'center', gap: 10 }}>
        <p style={{ fontSize: 72, margin: 0 }} aria-hidden="true">{produit.emoji || '📷'}</p>
        <p className="petit muet"><b>{tr('Astuce :')}</b> {tr('près d’une fenêtre, vu de dessus, sur une assiette propre.')}</p>
      </div>
      {erreur && <p className="alerte" style={{ marginTop: 10 }}>{erreur}</p>}
      <div className="pile" style={{ marginTop: 14, gap: 8 }}>
        <button className="btn grand bloc" disabled={occupe} onClick={() => camera.current.click()}><Icone nom="photo" /> {occupe ? tr('Enregistrement…') : tr('Prendre la photo')}</button>
        <button className="btn secondaire bloc" disabled={occupe} onClick={() => galerie.current.click()}>{tr('Choisir dans la galerie')}</button>
        <button className="btn fantome bloc" disabled={occupe} onClick={() => setI((n) => n + 1)}>{tr('Passer cet article')}</button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={choisir} />
      <input ref={galerie} type="file" accept="image/*" hidden onChange={choisir} />
    </Feuille>
  );
}
