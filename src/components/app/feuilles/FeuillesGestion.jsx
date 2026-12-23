'use client';
// ------------------------------------------------------------
// Fenêtres de gestion : produit, catégorie, vendeur, dépense,
// client et remboursement, stock, compte, menu "Plus".
// ------------------------------------------------------------
import { groupesExistants, optionsConnues, prixHabituel } from '@/lib/donnees/options-existantes';
import { stockDe, groupeStock } from '@/lib/donnees/stock.js';
import { peutEtreAuPoids } from '@/lib/donnees/poids.js';
import { listeDeSeries } from '@/lib/donnees/series.js';
import { reglageTva } from '@/lib/donnees/compta.js';
import { Fragment, useEffect, useState } from 'react';
import { postesDe, vendeursDuPoste } from '@/lib/donnees/postes';
import { VENDEURS_PAR_POSTE } from '@/lib/donnees/tarifs';
import { useKaislo } from '@/store/kaislo';
import { genId, formatDate, formatHeure, symbole, quantiteUnite } from '@/lib/utils/format';
import { CATEGORIES_DEPENSES, COULEURS, UNITES, typeCommerce } from '@/lib/donnees/modeles';
import { historiqueClient, soldeClient, lienRappelWhatsApp } from '@/lib/donnees/credit';
import { Feuille, Icone, Segment, Reglage, ChampMontant, ApercuTicket, Avatar, ChoixImage, initiales, ChampTelephone, ZoneMessage, ChampMotDePasse } from '@/components/ui';
import { enregistrerImage, supprimerImage } from '@/lib/donnees/images';
import { UNITES_GROS, grosDisponible } from '@/lib/donnees/gros';
import { dire, voixDisponible } from '@/lib/voix';
import { exporterTout } from '@/lib/donnees/export';
import BoutonContacts from '../BoutonContacts';
import { liensMenu } from '../Coque';
import { biometrieDisponible, nomBiometrie } from '@/lib/biometrie';
import { cleTelephone } from '@/lib/donnees/modeles';
import { estServeur } from '@/lib/donnees/synchro';
import { useEnDirect } from '@/lib/rafraichir';
import { appelApi } from '@/lib/api';
import { tr, tt } from '@/lib/i18n';
import { livraisonActive } from '@/lib/livraison';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';

// ---------- Produit ----------
export function FeuilleProduit({ produit, categorieId }) {
  const s = useKaislo();
  const { d } = s;
  const [b, setB] = useState(() =>
    produit
      ? (() => { const c = { ...JSON.parse(JSON.stringify(produit)), stock: stockDe(produit) }; for (const g of c.groupes || []) if (g.stockParOption) g.options = g.options.map((o) => ({ ...o, qte: produit.stockOptions?.[o.id] ?? 0 })); return c; })() // le champ « stock » du formulaire montre le stock actuel (calculé)
      : { id: null, categorieId: categorieId || d.categories[0]?.id, nom: '', prix: null, promo: null, prixAchat: null, emoji: '', image: null, codeBarre: '', unite: typeCommerce(d.commerce.type).unite, suiviStock: false, stock: 0, seuilAlerte: 5, actif: true, groupes: [] }
  );
  const [nouvelleImage, setNouvelleImage] = useState(null); // photo choisie, pas encore enregistrée
  const [imageRetiree, setImageRetiree] = useState(false);
  const [nouvelleCategorie, setNouvelleCategorie] = useState(null); // nom tapé, ou null
  const maj = (x) => setB({ ...b, ...x });
  const majGroupe = (gi, x) => setB({ ...b, groupes: b.groupes.map((g, i) => (i === gi ? { ...g, ...x } : g)) });
  const majOption = (gi, oi, x) => majGroupe(gi, { options: b.groupes[gi].options.map((o, i) => (i === oi ? { ...o, ...x } : o)) });
  const prixVente = b.promo > 0 && b.promo < b.prix ? b.promo : b.prix;
  const marge = b.prixAchat > 0 && prixVente > 0 ? prixVente - b.prixAchat : null;
  // Recette : les ingrédients possibles sont les autres articles dont le stock est suivi (et qui n'ont pas eux-mêmes de recette)
  const ingredientsPossibles = d.produits.filter((p) => p.id !== b.id && p.suiviStock && !p.recette?.length);
  const coutsRecette = (b.recette || []).map((r) => Number(ingredientsPossibles.find((p) => p.id === r.produitId)?.prixAchat) * Number(r.quantite));
  const coutRecette = b.recette?.length && coutsRecette.every((c) => c > 0) ? coutsRecette.reduce((x, c) => x + c, 0) : null;

  const enregistrer = async () => {
    let p = b;
    try {
      // La photo est enregistrée d'abord, l'article garde sa référence
      if (nouvelleImage) p = { ...b, image: await enregistrerImage(nouvelleImage, b.image) };
      else if (imageRetiree && b.image) {
        await supprimerImage(b.image);
        p = { ...b, image: null };
      }
    } catch {
      return s.message(tr('Impossible d’enregistrer la photo sur cet appareil'), 'erreur');
    }
    const err = s.enregistrerProduit(p);
    if (err) s.message(err, 'erreur');
    else s.fermer();
  };
  // Création d'une catégorie sans quitter la fiche
  const creerCategorie = () => {
    const r = s.enregistrerCategorie({ id: null, nom: nouvelleCategorie || '', couleur: COULEURS[d.categories.length % COULEURS.length] });
    if (r.erreur) return s.message(r.erreur, 'erreur');
    maj({ categorieId: r.categorie.id });
    setNouvelleCategorie(null);
  };
  const ajouterGroupe = (type) =>
    maj({ groupes: [...b.groupes, { id: genId('g'), nom: type === 'unique' ? tr('Accompagnement') : tr('Suppléments'), type, obligatoire: type === 'unique', options: [{ id: genId('o'), nom: '', prix: 0 }] }] });
  const dev = symbole(s.devise());
  // Suppléments et options déjà créés par CE commerce (jamais ceux d'un autre) : proposés pour ne pas tout retaper
  const suggestions = groupesExistants(d.produits, { sauf: b.id, deja: b.groupes }).slice(0, 8);
  const connues = optionsConnues(d.produits);
  const reutiliser = (g) => maj({ groupes: [...b.groupes, { id: genId('g'), nom: g.nom, type: g.type, obligatoire: g.obligatoire, options: g.options.map((o) => ({ id: genId('o'), nom: o.nom, prix: o.prix })) }] });

  return (
    <Feuille titre={b.id ? tr('Modifier l’article') : tr('Nouvel article')} surFermer={s.fermer} pleine large
      pied={<button className="btn bloc" onClick={enregistrer}>{tr('Enregistrer')}</button>}>
      <div className="carte pile">
        <div className="champ">
          <span>{tr('Photo (facultatif)')}</span>
          <ChoixImage
            reference={b.image}
            nouvelle={nouvelleImage}
            retiree={imageRetiree}
            surChoisir={(x) => { setNouvelleImage(x); setImageRetiree(false); }}
            surRetirer={() => { setNouvelleImage(null); setImageRetiree(true); }}
            libelle={tr('Photo de l’article')}
          />
          <p className="aide">{tr('Prenez la photo avec le téléphone ou choisissez-la dans la galerie. Sans photo, l’icône est affichée.')}</p>
        </div>
        <div className="ligne" style={{ alignItems: 'flex-end' }}>
          <label className="champ grandit"><span>{tr('Nom')}</span><input value={b.nom} onChange={(e) => maj({ nom: e.target.value })} placeholder={tr('Ex : Attiéké')} autoFocus={!b.id} /></label>
        </div>
        <div className="champ">
          <span>{tr('Catégorie')}</span>
          {nouvelleCategorie === null ? (
            <div className="ligne">
              <select className="saisie grandit" value={b.categorieId} onChange={(e) => maj({ categorieId: e.target.value })}>
                {d.categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
              </select>
              <button type="button" className="btn secondaire" onClick={() => setNouvelleCategorie('')}><Icone nom="plus" taille="sm" /> {tr('Nouvelle')}</button>
            </div>
          ) : (
            <div className="ligne">
              <input className="saisie grandit" autoFocus value={nouvelleCategorie} onChange={(e) => setNouvelleCategorie(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && creerCategorie()} placeholder={tr('Ex : Jus frais, Sandwichs…')} />
              <button type="button" className="btn" onClick={creerCategorie}>{tr('Créer')}</button>
              <button type="button" className="icone-btn" onClick={() => setNouvelleCategorie(null)} aria-label={tr('Annuler')}><Icone nom="fermer" taille="sm" /></button>
            </div>
          )}
        </div>
        <label className="case-accord">
          <input type="checkbox" checked={!!b.enLigne} onChange={(e) => maj({ enLigne: e.target.checked })} />
          <span>{tr('Vendre en ligne')}<br /><span className="tres-petit muet">{tr('L’article apparaît dans votre boutique en ligne (Compte → Boutique en ligne).')}</span></span>
        </label>
        <div className="grille-3">
          <label className="champ"><span>{tr('Prix ({0})', [dev])}</span><ChampMontant valeur={b.prix} surChanger={(v) => maj({ prix: v })} /></label>
          <label className="champ"><span>{tr('Prix promo')}</span><ChampMontant valeur={b.promo} surChanger={(v) => maj({ promo: v })} placeholder="—" /></label>
          <label className="champ"><span>{tr('Prix d’achat')}</span><ChampMontant valeur={b.prixAchat} surChanger={(v) => maj({ prixAchat: v })} placeholder="—" /></label>
        </div>
        {marge !== null && (
          <p className={marge >= 0 ? 'info-verte' : 'alerte'}>{tr('Marge : {0} par article ({1} %)', [s.prix(marge), Math.round((marge / prixVente) * 100)])}</p>
        )}
        <p className="tres-petit muet">{tr('Prix promo : affiché barré au moment de la vente tant qu’il est rempli. Prix d’achat : sert à calculer vos marges (jamais montré au client).')}</p>

        <div className="grille-2">
          <label className="champ"><span>{tr('Unité de vente et de stock')}</span>
            <select value={b.unite || tr('pièce')} onChange={(e) => maj({ unite: e.target.value })}>
              {UNITES.map((u) => <option key={u} value={u}>{tt(u)}</option>)}
            </select>
          </label>
          {s.gereStock() && <label className="champ"><span>{tr('Code-barres')}</span><input inputMode="numeric" value={b.codeBarre} onChange={(e) => maj({ codeBarre: e.target.value })} placeholder={tr('Facultatif')} /></label>}
        </div>
        {reglageTva(s.d.commerce).actif && (
          <label className="champ"><span>{tr('TVA de cet article (%) — vide = taux par défaut ({0} %)', [reglageTva(s.d.commerce).taux])}</span>
            <input inputMode="decimal" value={b.tva ?? ''} onChange={(e) => maj({ tva: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) })} placeholder={String(reglageTva(s.d.commerce).taux)} /></label>
        )}
        {!b.groupes.length && !b.auPoids && (
          <Reglage titre={tr('Numéro de série / IMEI')} aide={tr('Chaque appareil vendu garde son numéro sur le ticket (garantie, réparation). Un numéro déjà vendu est refusé.')} actif={!!b.suiviSerie} surChanger={(v) => maj({ suiviSerie: v })} />
        )}
        {peutEtreAuPoids(b) && !b.groupes.length && !b.suiviSerie && (
          <>
            <Reglage titre={tr('Vendu au poids')} aide={tr('À la caisse, vous indiquez le poids (ou la balance l’envoie) : le prix est celui d’une unité ({0}) × la quantité pesée.', [tr(b.unite)])} actif={!!b.auPoids} surChanger={(v) => maj({ auPoids: v })} />
            {b.auPoids && (
              <label className="champ"><span>{tr('Code balance (facultatif, 1 à 5 chiffres)')}</span><input inputMode="numeric" value={b.plu || ''} maxLength={5} onChange={(e) => maj({ plu: e.target.value.replace(/\D/g, '') })} placeholder="12" />
                <small className="tres-petit muet">{tr('Si votre balance imprime des étiquettes code-barres (commençant par 2), scannez-les à la caisse : l’article et le poids sont reconnus.')}</small></label>
            )}
          </>
        )}
        <Reglage titre={tr('Suivre le stock')} aide={tr('Le stock baisse à chaque vente ; alerte quand il devient bas.')} actif={b.suiviStock} surChanger={(v) => maj({ suiviStock: v })} />
        {b.suiviStock && (
          <div className="grille-2">
            {b.groupes.some((x) => x.stockParOption)
              ? <div className="champ"><span>{tr('Quantité en stock ({0})', [b.unite || tr('pièce')])}</span><p className="petit muet" style={{ margin: 0 }}>{tr('Total de toutes les options : {0}', [b.groupes.filter((x) => x.stockParOption).flatMap((x) => x.options).reduce((t, o) => t + (Number(o.qte) || 0), 0)])}</p></div>
              : <label className="champ"><span>{tr('Quantité en stock ({0})', [b.unite || tr('pièce')])}</span><ChampMontant valeur={b.stock} surChanger={(v) => maj({ stock: v })} /></label>}
            <label className="champ"><span>{tr('Alerte à partir de')}</span><ChampMontant valeur={b.seuilAlerte} surChanger={(v) => maj({ seuilAlerte: v })} /></label>
          </div>
        )}
        {b.suiviStock && (
          <div className="grille-2">
            <label className="champ"><span>{tr('Fournisseur habituel')}</span>
              <select value={b.fournisseurId || ''} onChange={(e) => maj({ fournisseurId: e.target.value })}>
                <option value="">{tr('— (celui du dernier achat)')}</option>
                {(d.fournisseurs || []).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
              </select>
            </label>
            <label className="champ"><span>{tr('Stock à retrouver (pour recommander)')}</span><ChampMontant valeur={b.stockCible ?? null} surChanger={(v) => maj({ stockCible: v })} placeholder={String(Math.max(Number(b.seuilAlerte ?? 5) * 3, 1))} /></label>
          </div>
        )}
        {ingredientsPossibles.length > 0 && (
          <div className="pile">
            <Reglage titre={tr('Recette (ingrédients)')} aide={tr('Quand ce plat est vendu, le stock de ses ingrédients baisse tout seul. Les ingrédients sont des articles dont vous suivez le stock (farine, poulet, huile…).')}
              actif={!!b.recette} surChanger={(v) => maj({ recette: v ? [{ produitId: ingredientsPossibles[0].id, quantite: null }] : null })} />
            {b.recette && (
              <>
                {b.recette.map((r, i) => {
                  const ing = ingredientsPossibles.find((p) => p.id === r.produitId);
                  return (
                    <div key={i} className="ligne" style={{ gap: 8, alignItems: 'flex-end' }}>
                      <label className="champ grandit"><span>{tr('Ingrédient')}</span>
                        <select value={r.produitId} onChange={(e) => maj({ recette: b.recette.map((x, j) => (j === i ? { ...x, produitId: e.target.value } : x)) })}>
                          {ingredientsPossibles.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                        </select>
                      </label>
                      <label className="champ" style={{ width: 110 }}><span>{tr('Par plat ({0})', [ing?.unite || tr('pièce')])}</span><ChampMontant valeur={r.quantite} surChanger={(v) => maj({ recette: b.recette.map((x, j) => (j === i ? { ...x, quantite: v } : x)) })} /></label>
                      <button type="button" className="icone-btn" onClick={() => maj({ recette: b.recette.filter((_, j) => j !== i).length ? b.recette.filter((_, j) => j !== i) : null })} aria-label={tr('Retirer cet ingrédient')}><Icone nom="fermer" taille="sm" /></button>
                    </div>
                  );
                })}
                <button type="button" className="btn secondaire" onClick={() => maj({ recette: [...b.recette, { produitId: ingredientsPossibles[0].id, quantite: null }] })}><Icone nom="plus" taille="sm" /> {tr('Ajouter un ingrédient')}</button>
                {coutRecette !== null && <p className="info-verte petit">{tr('Coût de revient estimé : {0} par plat', [s.prix(coutRecette)])}{prixVente > 0 ? ' · ' + tr('marge {0}', [s.prix(prixVente - coutRecette)]) : ''}</p>}
              </>
            )}
          </div>
        )}
        {!b.groupes.length && grosDisponible(d.commerce) && (
          <>
            <Reglage titre={tr('Vendre aussi en gros')} aide={tr('Un prix pour les clients qui achètent par carton, sac ou colis. À la caisse, vous choisissez « Gros » pour les servir : ils ne voient jamais vos prix de détail, et vos clients au détail ne voient pas ceux du gros.')}
              actif={!!b.gros} surChanger={(v) => maj({ gros: v ? { prix: null, unite: 'carton', contenance: null, minimum: null } : null })} />
            {b.gros && (
              <div className="pile">
                <div className="grille-2">
                  <label className="champ"><span>{tr('Vendu par')}</span>
                    <select value={b.gros.unite || 'carton'} onChange={(e) => maj({ gros: { ...b.gros, unite: e.target.value } })}>
                      {UNITES_GROS.map((u) => <option key={u} value={u}>{tt(u)}</option>)}
                    </select>
                  </label>
                  <label className="champ"><span>{tr('Contenu d’un {0} (en {1})', [b.gros.unite || 'carton', b.unite || tr('pièce')])}</span><ChampMontant valeur={b.gros.contenance} surChanger={(v) => maj({ gros: { ...b.gros, contenance: v } })} placeholder="24" /></label>
                </div>
                <div className="grille-2">
                  <label className="champ"><span>{tr('Prix de gros ({0}) par {1}', [dev, b.gros.unite || 'carton'])}</span><ChampMontant valeur={b.gros.prix} surChanger={(v) => maj({ gros: { ...b.gros, prix: v } })} /></label>
                  <label className="champ"><span>{tr('Minimum conseillé')}</span><ChampMontant valeur={b.gros.minimum} surChanger={(v) => maj({ gros: { ...b.gros, minimum: v } })} placeholder="1" /></label>
                </div>
                <Reglage titre={tr('Vendre aussi au demi-carton')} aide={tr('Un bouton « ½ » apparaît sur l’article en mode Gros. Sans prix saisi, le demi-carton coûte la moitié du carton.')}
                  actif={!!b.gros.demi} surChanger={(v) => maj({ gros: { ...b.gros, demi: v ? { prix: null } : null } })} />
                {b.gros.demi && (
                  <label className="champ"><span>{tr('Prix du demi-carton ({0})', [dev])}</span>
                    <ChampMontant valeur={b.gros.demi.prix} surChanger={(v) => maj({ gros: { ...b.gros, demi: { prix: v } } })} placeholder={b.gros.prix > 0 ? String(Math.round(b.gros.prix / 2)) : ''} />
                  </label>
                )}
                {b.gros.prix > 0 && b.gros.contenance >= 1 && (() => {
                  const parPiece = b.gros.prix / b.gros.contenance;
                  const margeGros = b.prixAchat > 0 ? b.gros.prix - b.prixAchat * b.gros.contenance : null;
                  return (
                    <p className={margeGros !== null && margeGros < 0 ? 'alerte' : 'info-verte'}>
                      {tr('Soit {0} la pièce.', [s.prix(parPiece)])}{margeGros !== null ? ' ' + (margeGros < 0 ? tr('Attention : vous vendez sous le prix d’achat ({0} de perte par {1}).', [s.prix(-margeGros), b.gros.unite]) : tr('Marge : {0} par {1}.', [s.prix(margeGros), b.gros.unite])) : ''}
                    </p>
                  );
                })()}
              </div>
            )}
          </>
        )}
        <Reglage titre={tr('Visible à la vente')} actif={b.actif} surChanger={(v) => maj({ actif: v })} />
      </div>

      <p className="section-titre">{tr('Options (accompagnements, tailles, suppléments…)')}</p>
      {b.groupes.map((g, gi) => (
        <div key={g.id} className="groupe-edition pile">
          <div className="ligne">
            <input className="saisie grandit" style={{ fontWeight: 700 }} value={g.nom} onChange={(e) => majGroupe(gi, { nom: e.target.value })} placeholder={tr('Nom du groupe')} />
            <button className="icone-btn danger" onClick={() => maj({ groupes: b.groupes.filter((_, i) => i !== gi) })} aria-label={tr('Supprimer le groupe')}><Icone nom="poubelle" /></button>
          </div>
          <Segment options={[['unique', tr('Un seul choix')], ['multiple', tr('Plusieurs choix')]]} valeur={g.type} surChanger={(v) => majGroupe(gi, { type: v })} />
          <Reglage titre={tr('Choix obligatoire')} actif={g.obligatoire} surChanger={(v) => majGroupe(gi, { obligatoire: v, ...(v ? {} : { stockParOption: false }) })} />
          {b.suiviStock && g.type === 'unique' && g.obligatoire && (!b.groupes.some((x) => x.stockParOption) || g.stockParOption) && (
            <Reglage titre={tr('Stock de chaque option')} aide={tr('Pour les tailles, pointures ou couleurs : chaque option a sa propre quantité et baisse quand elle est vendue.')} actif={!!g.stockParOption}
              surChanger={(v) => majGroupe(gi, { stockParOption: v, options: g.options.map((o) => ({ ...o, qte: o.qte ?? (produit?.stockOptions?.[o.id] ?? 0) })) })} />
          )}
          <div>
            <div className="option-edition tres-petit muet" style={{ marginTop: 0 }}><span>{tr('Option')}</span><span>{tr('Supplément')}</span><span /></div>
            {g.options.map((o, oi) => (
              <Fragment key={o.id}>
              <div className="option-edition">
                <input className="saisie" list="options-du-commerce" value={o.nom} onChange={(e) => { const nom = e.target.value; const habituel = !o.prix ? prixHabituel(connues, nom) : null; majOption(gi, oi, habituel ? { nom, prix: habituel } : { nom }); }} placeholder={tr('Ex : Poisson grillé')} />
                <input className="saisie chiffre" type="number" inputMode="decimal" step="any" value={o.prix} onChange={(e) => majOption(gi, oi, { prix: e.target.value === '' ? 0 : Number(e.target.value) })} />
                <button className="icone-btn danger" onClick={() => majGroupe(gi, { options: g.options.filter((_, i) => i !== oi) })} aria-label={tr('Supprimer l’option')}><Icone nom="fermer" taille="sm" /></button>
              </div>
              {g.stockParOption && (
                <label className="tres-petit muet" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px 4px' }}>{tr('En stock')}
                  <input className="saisie chiffre" style={{ maxWidth: 90 }} type="number" inputMode="decimal" min="0" step="any" value={o.qte ?? 0} onChange={(e) => majOption(gi, oi, { qte: e.target.value === '' ? 0 : Number(e.target.value) })} />
                </label>
              )}
              </Fragment>
            ))}
            <button className="lien" style={{ marginTop: 10 }} onClick={() => majGroupe(gi, { options: [...g.options, { id: genId('o'), nom: '', prix: 0 }] })}>{tr('+ Ajouter une option')}</button>
          </div>
        </div>
      ))}
      <datalist id="options-du-commerce">{connues.map((o) => <option key={o.nom} value={o.nom}>{o.prix ? '+' + o.prix : ''}</option>)}</datalist>
      {suggestions.length > 0 && (
        <div className="carte pile" style={{ marginTop: 12 }}>
          <b className="petit">{tr('Déjà enregistrés pour {0}', [d.commerce.nom])}</b>
          <p className="tres-petit muet" style={{ margin: 0 }}>{tr('Touchez un groupe pour l’ajouter à cet article : ses options et leurs prix sont repris, vous pouvez les modifier.')}</p>
          {suggestions.map((g) => (
            <button key={g.nom + g.options.map((o) => o.nom).join()} type="button" className="liste-item" style={{ border: '1px solid var(--bordure)', borderRadius: 12, textAlign: 'left', flexWrap: 'nowrap' }} onClick={() => reutiliser(g)}>
              <span className="texte-commerce">
                <b className="bloc-texte">{g.nom}</b>
                <span className="tres-petit muet bloc-texte">{g.options.map((o) => o.nom + (o.prix ? ' +' + o.prix : '')).join(' · ')}</span>
              </span>
              <span className="badge">{g.type === 'unique' ? tr('Un seul choix') : tr('Plusieurs choix')}</span>
              <Icone nom="plus" taille="sm" />
            </button>
          ))}
        </div>
      )}
      <div className="grille-2" style={{ marginTop: 12 }}>
        <button className="btn secondaire petit" onClick={() => ajouterGroupe('unique')}>{tr('+ Choix unique')}</button>
        <button className="btn secondaire petit" onClick={() => ajouterGroupe('multiple')}>{tr('+ Suppléments')}</button>
      </div>
      <p className="tres-petit muet" style={{ marginTop: 10 }}>{tr('Ex : « Accompagnement » en choix unique obligatoire, « Suppléments » en choix multiple facultatif. Le supplément s’ajoute au prix de base.')}</p>
      {b.id && s.estGerant() && (
        <button className="btn danger bloc" style={{ marginTop: 24 }} onClick={() => { if (confirm(tr('Supprimer « {0} » ? Les ventes passées restent intactes.', [b.nom]))) { s.supprimerProduit(b.id); s.fermer(); } }}>{tr('Supprimer l’article')}</button>
      )}
    </Feuille>
  );
}

// ---------- Catégorie ----------
export function FeuilleCategorie({ categorie }) {
  const s = useKaislo();
  const [b, setB] = useState(categorie ? { ...categorie } : { id: null, nom: '', couleur: COULEURS[s.d.categories.length % COULEURS.length] });
  const enregistrer = () => { const r = s.enregistrerCategorie(b); r.erreur ? s.message(r.erreur, 'erreur') : s.fermer(); };
  const supprimer = () => { const err = s.supprimerCategorie(b.id); err ? s.message(err, 'erreur') : s.fermer(); };
  return (
    <Feuille titre={b.id ? tr('Modifier la catégorie') : tr('Nouvelle catégorie')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={enregistrer}>{tr('Enregistrer')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Nom')}</span><input value={b.nom} onChange={(e) => setB({ ...b, nom: e.target.value })} placeholder={tr('Ex : Boissons')} autoFocus /></label>
        <div className="champ"><span>{tr('Couleur')}</span>
          <div className="choix-couleurs">
            {COULEURS.map((c) => <button key={c} className={`teinte-${c} ${b.couleur === c ? 'actif' : ''}`} onClick={() => setB({ ...b, couleur: c })} aria-label={c} />)}
          </div>
        </div>
        {TYPES_RESTAURATION.includes(s.d.commerce.type) && (
          <label className="champ"><span>{tr('Préparée à')}</span>
            <select value={b.destination === 'bar' ? 'bar' : 'cuisine'} onChange={(e) => setB({ ...b, destination: e.target.value })}>
              <option value="cuisine">{tr('La cuisine')}</option>
              <option value="bar">{tr('Le bar')}</option>
            </select>
            <span className="tres-petit muet">{tr('Les plats de cette catégorie arrivent sur l’écran Cuisine, dans l’onglet correspondant.')}</span>
          </label>
        )}
        {b.id && s.estGerant() && <button className="btn danger bloc" onClick={supprimer}>{tr('Supprimer la catégorie')}</button>}
      </div>
    </Feuille>
  );
}

// ---------- Mon profil : changer son mot de passe (gérant) ou son code PIN (vendeur) ----------
export function FeuilleSecret() {
  const s = useKaislo();
  const gerant = s.utilisateur?.role === 'gerant' || estServeur(s.d); // en ligne, le vendeur a lui aussi un mot de passe (le code PIN reste pour la démo)
  const [f, setF] = useState({ actuel: '', nouveau: '', confirmation: '' });
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const enregistrer = async () => {
    setEnCours(true);
    setErreur('');
    const err = await s.changerMonSecret(f.actuel, f.nouveau, f.confirmation);
    setEnCours(false);
    if (err) return setErreur(err);
    s.message(gerant ? tr('Mot de passe changé') : tr('Code PIN changé'));
    s.fermer();
  };
  const maj = (cle) => (v) => { setF((x) => ({ ...x, [cle]: v })); setErreur(''); };
  const champPin = (cle, libelle, complete) => (
    <label className="champ"><span>{libelle}</span>
      <input className="pin-saisie" type="password" inputMode="numeric" autoComplete={complete} maxLength={4} placeholder="••••" value={f[cle]} onChange={(e) => maj(cle)(e.target.value.replace(/\D/g, '').slice(0, 4))} />
    </label>
  );
  return (
    <Feuille titre={gerant ? tr('Changer mon mot de passe') : tr('Changer mon code PIN')} sousTitre={s.utilisateur?.nom} surFermer={s.fermer}
      pied={<button className="btn bloc" onClick={enregistrer} disabled={enCours || !f.actuel || !f.nouveau || !f.confirmation}>{enCours ? tr('Enregistrement…') : tr('Enregistrer')}</button>}>
      <form className="pile" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
        {gerant ? (
          <>
            <ChampMotDePasse libelle={tr('Mot de passe actuel')} valeur={f.actuel} surChanger={maj('actuel')} autoFocus />
            <ChampMotDePasse libelle={tr('Nouveau mot de passe')} valeur={f.nouveau} autoComplete="new-password" surChanger={maj('nouveau')} criteres />
            <ChampMotDePasse libelle={tr('Confirmez le nouveau mot de passe')} valeur={f.confirmation} autoComplete="new-password" surChanger={maj('confirmation')} identiqueA={f.nouveau} />
          </>
        ) : (
          <>
            {champPin('actuel', tr('Code PIN actuel'), 'current-password')}
            {champPin('nouveau', tr('Nouveau code PIN (4 chiffres)'), 'new-password')}
            {champPin('confirmation', tr('Confirmez le nouveau code PIN'), 'new-password')}
          </>
        )}
        {erreur && <p className="alerte">{erreur}</p>}
        <p className="tres-petit muet">{tr('Vos autres appareils seront déconnectés : vous devrez y entrer le nouveau secret.')}</p>
      </form>
    </Feuille>
  );
}

// ---------- Vendeur (mot de passe en ligne, PIN en démonstration + droits) ----------
export function FeuilleUtilisateur({ utilisateur }) {
  const s = useKaislo();
  const [b, setB] = useState(utilisateur ? { ...utilisateur } : { id: null, nom: '', role: 'vendeur', telephone: '', pin: '', actif: true, peutGererProduits: false, peutFaireRemises: false });
  const [enCours, setEnCours] = useState(false);
  const enLigne = estServeur(s.d);
  const enregistrer = async () => {
    setEnCours(true);
    const err = await s.enregistrerUtilisateur(b); // commerce en ligne : envoyé au serveur
    setEnCours(false);
    err ? s.message(err, 'erreur') : s.fermer();
  };
  return (
    <Feuille titre={b.id ? b.nom : tr('Nouveau vendeur')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={enregistrer} disabled={enCours}>{enCours ? tr('Enregistrement…') : tr('Enregistrer')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Nom et prénom')}</span><input value={b.nom} onChange={(e) => setB({ ...b, nom: e.target.value })} placeholder={tr('Ex : Kaislo')} /></label>
        <ChampTelephone libelle={tr('Numéro de téléphone (pour se connecter)')} pays={s.d.commerce.pays} verifier={!s.estDemoActuel()} valeur={b.telephone || ''} surChanger={(v) => setB({ ...b, telephone: v })} />
        {b.role === 'gerant' || enLigne ? (
          <ChampMotDePasse libelle={tr('Mot de passe')} valeur={b.pin || ''} autoComplete="new-password" surChanger={(v) => setB({ ...b, pin: v })} criteres />
        ) : (
          <label className="champ"><span>{tr('Code PIN (4 chiffres)')}</span><input className="pin-saisie" inputMode="numeric" maxLength={4} value={b.pin || ''} onChange={(e) => setB({ ...b, pin: e.target.value })} placeholder="••••" /></label>
        )}
        {enLigne && b.id && <p className="tres-petit muet">{tr('Laissez vide pour garder le mot de passe actuel. Les codes sont gardés chiffrés sur le serveur : personne ne peut les lire.')}</p>}
        <p className="tres-petit muet">{b.role === 'gerant' ? tr('Vous vous connectez avec ce numéro et ce mot de passe, sur n’importe quel appareil.') : enLigne ? tr('Il se connectera avec ce numéro et ce mot de passe, sur n’importe quel appareil du commerce. Ne lui donnez pas le vôtre.') : tr('Il se connectera avec ce numéro et ce code PIN, sur n’importe quel appareil du commerce.')}</p>
        {b.role !== 'gerant' && (
          <>
            <label className="champ"><span>{tr('Poste (imprimante où sortent ses tickets)')}</span>
              <select value={b.posteId || postesDe(s.d)[0].id} onChange={(e) => setB({ ...b, posteId: e.target.value })}>
                {postesDe(s.d).map((p) => {
                  const n = vendeursDuPoste(s.d, p.id, b.id).length;
                  return <option key={p.id} value={p.id} disabled={n >= VENDEURS_PAR_POSTE}>{tr('{0} · {1}/{2} vendeurs{3}', [p.nom, n, VENDEURS_PAR_POSTE, n >= VENDEURS_PAR_POSTE ? ' (complet)' : ''])}</option>;
                })}
              </select>
            </label>
            <p className="tres-petit muet">{tr('{0} vendeurs au maximum par poste. Pour en ajouter : Réglages → Postes → « + Poste ».', [VENDEURS_PAR_POSTE])}</p>
            <p className="section-titre">{tr('Ce que ce vendeur peut faire')}</p>
            <div className="carte pile">
              <p className="petit">{tr('✓ Enregistrer les ventes, imprimer les tickets, vendre à crédit, clôturer sa journée')}</p>
              <Reglage titre={tr('Ajouter et modifier des produits')} aide={b.peutGererProduits ? tr('Il voit Produits et Stock : articles, prix, options, entrées de marchandise. Il ne peut rien supprimer.') : tr('Il ne peut pas toucher aux produits ni aux prix.')} actif={!!b.peutGererProduits} surChanger={(v) => setB({ ...b, peutGererProduits: v })} />
              <Reglage titre={tr('Faire des remises')} aide={tr('Remise en % ou en montant sur une vente.')} actif={!!b.peutFaireRemises} surChanger={(v) => setB({ ...b, peutFaireRemises: v })} />
              <p className="tres-petit muet">{tr('Annuler une vente demande toujours votre code PIN de gérant.')}</p>
            </div>
          </>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Dépense ----------
export function FeuilleDepense({ depense }) {
  const s = useKaislo();
  const [b, setB] = useState(depense ? { ...depense } : { id: null, montant: null, categorie: CATEGORIES_DEPENSES[0], note: '', depuisCaisse: true });
  const enregistrer = () => { const err = s.enregistrerDepense(b); err ? s.message(err, 'erreur') : s.fermer(); };
  return (
    <Feuille titre={b.id ? tr('Modifier la dépense') : tr('Nouvelle dépense')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={enregistrer}>{tr('Enregistrer')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Montant')}</span><ChampMontant valeur={b.montant} surChanger={(v) => setB({ ...b, montant: v })} grand autoFocus /></label>
        <div className="champ"><span>{tr('Catégorie')}</span>
          <div className="choix-grille">
            {CATEGORIES_DEPENSES.map((c) => <button key={c} className={b.categorie === c ? 'actif' : ''} onClick={() => setB({ ...b, categorie: c })} style={{ fontSize: 13 }}>{tt(c)}</button>)}
          </div>
        </div>
        <label className="champ"><span>{tr('Note (facultatif)')}</span><input value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} placeholder={tr('Ex : marché, poisson et légumes')} /></label>
        <Reglage titre={tr('Payée avec les espèces du jour')} aide={tr('Elle sera déduite des espèces attendues à la clôture.')} actif={b.depuisCaisse} surChanger={(v) => setB({ ...b, depuisCaisse: v })} />
        {b.id && <button className="btn danger bloc" onClick={() => { if (confirm(tr('Supprimer cette dépense ?'))) { s.supprimerDepense(b.id); s.fermer(); } }}>{tr('Supprimer la dépense')}</button>}
      </div>
    </Feuille>
  );
}

// ---------- Client (création / modification) ----------
export function FeuilleClient({ client }) {
  const s = useKaislo();
  const [b, setB] = useState(client ? { ...client } : { id: null, nom: '', telephone: '', note: '' });
  const [doitDeja, setDoitDeja] = useState(''); // nouveau client : ce qu'il doit déjà (ancien crédit du cahier)
  const enregistrer = () => {
    const res = s.enregistrerClient(b);
    if (res.erreur) return s.message(res.erreur, 'erreur');
    if (!b.id && Number(doitDeja) > 0) {
      const c = s.noterCredit(res.client, doitDeja, tr('Crédit de départ'));
      if (c.erreur) s.message(c.erreur, 'erreur');
    }
    s.ouvrir('ficheClient', { clientId: res.client.id });
  };
  return (
    <Feuille titre={b.id ? tr('Modifier le client') : tr('Nouveau client')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={enregistrer}>{tr('Enregistrer')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Nom')}</span><input value={b.nom} onChange={(e) => setB({ ...b, nom: e.target.value })} placeholder={tr('Ex : Kaislo')} autoFocus /></label>
        <label className="champ"><span>{tr('Téléphone (pour le rappel WhatsApp)')}</span><input type="tel" value={b.telephone} onChange={(e) => setB({ ...b, telephone: e.target.value })} placeholder={tr('Ex : 06 12 34 56 78')} /></label>
        <BoutonContacts avecNom surChoisir={(c) => setB({ ...b, telephone: c.telephone, nom: b.nom.trim() ? b.nom : c.nomContact })} />
        <label className="champ"><span>{tr('Note')}</span><input value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} placeholder={tr('Ex : paie en fin de mois')} /></label>
        {!b.id && <label className="champ"><span>{tr('Il vous doit déjà (facultatif)')}</span><ChampMontant valeur={doitDeja} surChanger={setDoitDeja} /><span className="tres-petit muet">{tr('Ancien crédit de votre cahier : il sera ajouté à son compte.')}</span></label>}
        {grosDisponible(s.d.commerce) && <Reglage titre={tr('Client grossiste')} aide={tr('Pour vous rappeler qu’il achète en gros : choisissez « Gros » à la caisse pour lui appliquer vos prix de gros.')} actif={!!b.gros} surChanger={(v) => setB({ ...b, gros: v })} />}
        {b.id && s.estGerant() && (
          <button className="btn danger bloc" onClick={() => { const err = s.supprimerClient(b.id); err ? s.message(err, 'erreur') : s.fermer(); }}>{tr('Supprimer le client')}</button>
        )}
      </div>
    </Feuille>
  );
}

// ---------- Fiche d'un client : solde, historique, remboursement, rappel ----------
export function FeuilleFicheClient({ clientId }) {
  const s = useKaislo();
  const client = s.d.clients.find((c) => c.id === clientId);
  if (!client) return null;
  const solde = soldeClient(s.d, client.id);
  const historique = historiqueClient(s.d, client.id);
  return (
    <Feuille titre={client.nom} sousTitre={client.telephone || tr('Pas de téléphone')} surFermer={s.fermer} pleine
      avant={<span className="avatar gerant">{initiales(client.nom)}</span>}
      pied={
        <div className="grille-2">
          {client.telephone && solde > 0 ? (
            <a className="btn secondaire" href={lienRappelWhatsApp(client, solde, s.d.commerce, s.prix(solde), s.signatureWhatsApp())} target="_blank" rel="noreferrer"><Icone nom="whatsapp" /> {tr('Rappel WhatsApp')}</a>
          ) : (
            <button className="btn secondaire" onClick={() => s.ouvrir('client', { client })}>{tr('Modifier')}</button>
          )}
          <button className="btn" disabled={solde <= 0} onClick={() => s.ouvrir('remboursement', { clientId: client.id })}>{tr('Remboursement')}</button>
          <button className="btn secondaire" style={{ gridColumn: '1 / -1' }} onClick={() => s.ouvrir('credit', { clientId: client.id })}><Icone nom="plus" /> {tr('Noter un crédit')}</button>
        </div>
      }>
      <div className="carte centre">
        <p className="petit muet">{solde > 0 ? tr('Doit actuellement') : tr('Compte à jour')}</p>
        <p className="solde-client" style={{ color: solde > 0 ? 'var(--safran-fonce)' : 'var(--vert)' }}>{s.prix(solde)}</p>
        {client.note && <p className="tres-petit muet">{client.note}</p>}
        {client.telephone && solde > 0 && <button className="lien" style={{ marginTop: 8 }} onClick={() => s.ouvrir('client', { client })}>{tr('Modifier le client')}</button>}
      </div>
      <p className="section-titre">{tr('Historique')}</p>
      <div className="liste">
        {historique.map((h) => (
          <div key={h.type + (h.vente?.id || h.remboursement?.id || h.dette?.id)} className={`liste-item ${h.vente ? 'cliquable' : ''}`} onClick={() => h.vente && s.ouvrir('ticket', { vente: h.vente })}>
            <span className="grandit">
              <b className="bloc-texte petit">{h.type === 'achat' ? tr('Achat à crédit · ticket n° {0}', [h.vente.numero]) : h.type === 'dette' ? tr('Crédit noté{0}', [h.dette.note ? ' · ' + h.dette.note : '']) : tr('Remboursement · {0}', [h.remboursement.mode])}{h.dette?.annulee ? <span className="badge rouge" style={{ marginLeft: 6 }}>{tr('Annulé')}</span> : null}</b>
              <span className="tres-petit muet">{formatDate(h.date)} à {formatHeure(h.date)}{h.vente ? ' · ' + h.vente.lignes.map((l) => l.produitNom).join(', ') : ''}{h.dette?.utilisateurNom ? ' · ' + tr('noté par {0}', [h.dette.utilisateurNom]) : ''}</span>
              {h.dette && !h.dette.annulee && s.estGerant() && (
                <button className="lien" style={{ display: 'block', marginTop: 4 }} onClick={(e) => { e.stopPropagation(); if (confirm(tr('Annuler ce crédit de {0} ?', [s.prix(h.montant)]))) { const err = s.annulerCredit(h.dette.id); if (err) s.message(err, 'erreur'); } }}>{tr('Annuler ce crédit')}</button>
              )}
            </span>
            <span className={h.type === 'remboursement' ? 'mouvement-plus' : 'mouvement-moins'} style={h.dette?.annulee ? { textDecoration: 'line-through', opacity: 0.5 } : undefined}>{h.type === 'remboursement' ? '−' : '+'}{s.prix(h.montant)}</span>
          </div>
        ))}
        {!historique.length && <p className="muet petit" style={{ padding: 16 }}>{tr('Aucun crédit pour l’instant : touchez « Noter un crédit » pour ajouter ce que ce client vous doit.')}</p>}
      </div>
    </Feuille>
  );
}

// Noter un crédit qui ne vient pas d'une vente (ancien crédit du cahier, argent avancé…)
export function FeuilleCredit({ clientId }) {
  const s = useKaislo();
  const client = s.d.clients.find((c) => c.id === clientId);
  const solde = soldeClient(s.d, clientId);
  const [montant, setMontant] = useState('');
  const [note, setNote] = useState('');
  if (!client) return null;
  const valider = () => {
    const res = s.noterCredit(client, montant, note);
    if (res.erreur) return s.message(res.erreur, 'erreur');
    s.message(tr('Crédit noté : {0} doit maintenant {1}', [client.nom, s.prix(solde + res.dette.montant)]));
    s.ouvrir('ficheClient', { clientId });
  };
  return (
    <Feuille titre={tr('Noter un crédit')} sousTitre={client.nom + (solde > 0 ? ' · ' + tr('doit déjà {0}', [s.prix(solde)]) : '')} surFermer={() => s.ouvrir('ficheClient', { clientId })}
      pied={<button className="btn grand bloc" onClick={valider} disabled={!(Number(montant) > 0)}><Icone nom="ok" /> {tr('Ajouter {0} au crédit', [Number(montant) > 0 ? s.prix(Number(montant)) : ''])}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Montant que le client vous doit')}</span><ChampMontant valeur={montant} surChanger={setMontant} grand autoFocus /></label>
        <label className="champ"><span>{tr('Pourquoi ? (facultatif)')}</span><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ex : ancien crédit du cahier, riz du 5 novembre')} /></label>
        <p className="tres-petit muet">{tr('Pour un crédit qui ne vient pas d’une vente de Kaislo : ancien crédit du cahier, argent avancé… Il s’ajoute à ce que le client doit et apparaît dans son historique avec votre nom. Seul le gérant peut l’annuler.')}</p>
      </div>
    </Feuille>
  );
}

// Suppression du compte : ce qui est effacé, ce qui est gardé, code PIN du gérant, puis délai de 30 jours pour changer d'avis
export function FeuilleSuppressionCompte() {
  const s = useKaislo();
  const [pin, setPin] = useState('');
  const [compris, setCompris] = useState(false);
  const [attente, setAttente] = useState(false);
  const [erreur, setErreur] = useState('');
  const demander = async () => {
    setAttente(true);
    setErreur('');
    const err = await s.demanderSuppressionCompte(pin);
    setAttente(false);
    if (err) return setErreur(err);
    s.message(tr('Suppression demandée : vous avez 30 jours pour changer d’avis'));
    s.fermer();
  };
  return (
    <Feuille titre={tr('Supprimer mon compte')} sousTitre={s.d.commerce.nom} surFermer={s.fermer}
      pied={<button className="btn grand bloc danger" disabled={attente || !compris || pin.length !== 4} onClick={demander}>{attente ? tr('Envoi…') : tr('Demander la suppression')}</button>}>
      <div className="pile">
        <p className="alerte petit">{tr('Dans 30 jours, le commerce et toutes ses données seront effacés pour de bon : articles, ventes, clients, crédits, vendeurs, appareils. Vous pouvez annuler pendant ces 30 jours.')}</p>
        <p className="petit">{tr('Ce que la loi nous oblige à garder : les factures et les paiements de votre abonnement.')}</p>
        <button className="btn secondaire bloc" onClick={() => exporterTout(s.d)}>{tr('Télécharger mes données d’abord (sauvegarde complète)')}</button>
        <label className="champ"><span>{tr('Votre code PIN de gérant')}</span><input type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••" /></label>
        <label className="case-accord"><input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} /><span>{tr('Je comprends que la suppression est définitive après 30 jours.')}</span></label>
        {erreur && <p className="alerte">{erreur}</p>}
      </div>
    </Feuille>
  );
}

export function FeuilleRemboursement({ clientId }) {
  const s = useKaislo();
  const client = s.d.clients.find((c) => c.id === clientId);
  const solde = soldeClient(s.d, clientId);
  const [montant, setMontant] = useState(solde);
  const [mode, setMode] = useState('Espèces');
  const valider = () => {
    const res = s.enregistrerRemboursement(client, montant, mode);
    if (res.erreur) s.message(res.erreur, 'erreur');
  };
  return (
    <Feuille titre={tr('Remboursement')} sousTitre={client.nom + ' doit ' + s.prix(solde)} surFermer={() => s.ouvrir('ficheClient', { clientId })}
      pied={<button className="btn grand bloc" onClick={valider}><Icone nom="ok" /> {tr('Enregistrer {0}', [montant > 0 ? s.prix(montant) : ''])}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Montant reçu')}</span><ChampMontant valeur={montant} surChanger={setMontant} grand autoFocus /></label>
        <div className="puces">
          <button className="puce" onClick={() => setMontant(solde)}>{tr('Tout ({0})', [s.nombre(solde)])}</button>
          {[0.5, 0.25].map((p) => <button key={p} className="puce" onClick={() => setMontant(Math.round(solde * p))}>{p * 100} %</button>)}
        </div>
        <div className="champ"><span>{tr('Mode')}</span>
          <div className="choix-grille">
            {s.d.commerce.modesPaiement.map((m) => <button key={m} className={mode === m ? 'actif' : ''} onClick={() => setMode(m)}>{tt(m)}</button>)}
          </div>
        </div>
        <p className="tres-petit muet">{tr('Un reçu est imprimé. Les remboursements en espèces comptent dans la clôture de la journée.')}</p>
      </div>
    </Feuille>
  );
}

export function FeuilleRecuRemboursement({ remboursement, client, soldeApres }) {
  const s = useKaislo();
  return (
    <Feuille titre={tr('Remboursement enregistré')} sousTitre={client.nom + ' · ' + tr('reste {0}', [s.prix(soldeApres)])} surFermer={() => s.ouvrir('ficheClient', { clientId: client.id })}
      pied={
        <div className="grille-2">
          <button className="btn secondaire" onClick={() => s.imprimerRemboursement(remboursement, client, soldeApres)}><Icone nom="imprimante" /> {tr('Imprimer')}</button>
          <button className="btn" onClick={() => s.ouvrir('ficheClient', { clientId: client.id })}>{tr('Terminer')}</button>
        </div>
      }>
      <ApercuTicket lignes={s.lignesRemboursement(remboursement, client, soldeApres)} largeur={s.prefs.largeurTicket} />
    </Feuille>
  );
}

// ---------- Stock : entrée de marchandise ----------
export function FeuilleEntreeStock({ produitId }) {
  const s = useKaislo();
  const produits = [...s.d.produits].sort((a, b) => a.nom.localeCompare(b.nom));
  const [b, setB] = useState({ produitId: produitId || '', optionId: '', series: '', quantite: null, prixAchat: null, fournisseur: '', note: '' });
  const p = s.d.produits.find((x) => x.id === b.produitId);
  const valider = () => { const err = s.entreeStock(b); err ? s.message(err, 'erreur') : s.fermer(); };
  const fournisseurs = [...new Set((s.d.mouvements || []).map((m) => m.fournisseur).filter(Boolean))];
  return (
    <Feuille titre={tr('Entrée de marchandise')} sousTitre={tr('Le stock augmente')} surFermer={s.fermer} pied={<button className="btn bloc" onClick={valider}>{tr('Ajouter au stock')}</button>}>
      <div className="pile">
        <label className="champ"><span>{tr('Article')}</span>
          <select value={b.produitId} onChange={(e) => setB({ ...b, produitId: e.target.value })}>
            <option value="">{tr('Choisir…')}</option>
            {produits.map((x) => <option key={x.id} value={x.id}>{x.nom}{x.suiviStock ? ' (' + tr('stock {0}', [stockDe(x)]) + ')' : ''}</option>)}
          </select>
        </label>
        {p && groupeStock(p) && (
          <label className="champ"><span>{groupeStock(p).nom}</span>
            <select value={b.optionId} onChange={(e) => setB({ ...b, optionId: e.target.value })}>
              <option value="">{tr('Choisir…')}</option>
              {groupeStock(p).options.map((o) => <option key={o.id} value={o.id}>{o.nom} ({tr('stock {0}', [p.stockOptions?.[o.id] ?? 0])})</option>)}
            </select>
          </label>
        )}
        {p?.suiviSerie && (
          <label className="champ"><span>{tr('IMEI / numéros de série reçus (un par ligne, facultatif)')}</span>
            <ZoneMessage lignes={4} valeur={b.series} surChanger={(v) => setB({ ...b, series: v, quantite: listeDeSeries(v).length || b.quantite })} maxLength={6000} placeholder={tr('Un numéro par ligne. La quantité se calcule toute seule.')} />
          </label>
        )}
        <div className="grille-2">
          <label className="champ"><span>{tr('Quantité reçue')}</span><ChampMontant valeur={b.quantite} surChanger={(v) => setB({ ...b, quantite: v })} /></label>
          <label className="champ"><span>{tr('Prix d’achat unitaire')}</span><ChampMontant valeur={b.prixAchat} surChanger={(v) => setB({ ...b, prixAchat: v })} placeholder={p?.prixAchat ? String(p.prixAchat) : '—'} /></label>
        </div>
        <label className="champ"><span>{tr('Fournisseur')}</span><input list="fournisseurs" value={b.fournisseur} onChange={(e) => setB({ ...b, fournisseur: e.target.value })} placeholder={tr('Ex : Grossiste Derb Omar')} /></label>
        <datalist id="fournisseurs">{fournisseurs.map((f) => <option key={f} value={f} />)}</datalist>
        {p && b.quantite > 0 && <p className="info-verte">{tr('Nouveau stock : {0}{1}', [quantiteUnite(stockDe(p) + Number(b.quantite), p.unite), (b.prixAchat || p.prixAchat) ? tr(' · coût {0}', [s.prix(b.quantite * (b.prixAchat || p.prixAchat))]) : ''])}</p>}
      </div>
    </Feuille>
  );
}

// ---------- Stock : inventaire ----------
export function FeuilleAjustement({ produit }) {
  const s = useKaislo();
  const gv = groupeStock(produit);
  const [optionId, setOptionId] = useState(gv?.options[0]?.id || '');
  const actuel = gv ? (produit.stockOptions?.[optionId] ?? 0) : stockDe(produit);
  const [q, setQ] = useState(actuel);
  const [note, setNote] = useState('');
  const valider = () => { const err = s.ajusterStock(produit.id, q, note, gv ? optionId : undefined); err ? s.message(err, 'erreur') : s.fermer(); };
  return (
    <Feuille titre={tr('Inventaire')} sousTitre={produit.nom + ' · ' + tr('stock actuel {0}', [stockDe(produit)])} surFermer={s.fermer} pied={<button className="btn bloc" onClick={valider}>{tr('Corriger le stock')}</button>}>
      <div className="pile">
        {gv && (
          <label className="champ"><span>{gv.nom}</span>
            <select value={optionId} onChange={(e) => { setOptionId(e.target.value); setQ(produit.stockOptions?.[e.target.value] ?? 0); }}>
              {gv.options.map((o) => <option key={o.id} value={o.id}>{o.nom} ({tr('stock {0}', [produit.stockOptions?.[o.id] ?? 0])})</option>)}
            </select>
          </label>
        )}
        <label className="champ"><span>{tr('Quantité réellement comptée')}</span><ChampMontant valeur={q} surChanger={setQ} grand autoFocus /></label>
        {q !== null && q !== actuel && <p className={q > actuel ? 'info-verte' : 'alerte'}>{tr('Écart : {0}{1}', [q > actuel ? '+' : '', q - actuel])}</p>}
        <label className="champ"><span>{tr('Raison (facultatif)')}</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Ex : casse, périmé, erreur de comptage')} /></label>
      </div>
    </Feuille>
  );
}

// ---------- Mon compte ----------
// « Mes informations » : chaque personne modifie son nom et son e-mail (facultatif) si elle le souhaite. Le numéro sert à se connecter : il ne change pas ici.
function ProfilInfos() {
  const s = useKaislo();
  const u = s.utilisateur;
  const [f, setF] = useState({ nom: u.nom || '', email: u.email || '' });
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState(false);
  const modifie = f.nom.trim() !== (u.nom || '') || f.email.trim() !== (u.email || '');
  const enregistrer = async () => {
    setEnCours(true); setErreur(''); setFait(false);
    const err = await s.changerMonProfil({ nom: f.nom.trim(), email: f.email.trim() });
    setEnCours(false);
    if (err) return setErreur(err);
    setFait(true);
    setTimeout(() => setFait(false), 2200);
  };
  return (
    <form className="carte pile profil-infos" style={{ marginTop: 18 }} onSubmit={(e) => { e.preventDefault(); if (modifie && f.nom.trim()) enregistrer(); }}>
      <p className="section-titre" style={{ margin: 0 }}>{tr('Mes informations')}</p>
      <label className="champ"><span>{tr('Nom')}</span><input value={f.nom} maxLength={120} autoComplete="name" onChange={(e) => { setF({ ...f, nom: e.target.value }); setErreur(''); }} /></label>
      <label className="champ"><span>{tr('Téléphone')}</span><input value={u.telephone || ''} disabled readOnly /><span className="tres-petit muet">{tr('Le numéro sert à vous connecter. Pour le changer, écrivez à l’équipe Kaislo.')}</span></label>
      <label className="champ"><span>{tr('E-mail (facultatif)')}</span><input type="email" inputMode="email" autoComplete="email" value={f.email} maxLength={120} placeholder={tr('Ajouter une adresse')} onChange={(e) => { setF({ ...f, email: e.target.value }); setErreur(''); }} /></label>
      {erreur && <p className="alerte petit">{erreur}</p>}
      {fait && <p className="profil-enregistre"><Icone nom="ok" taille="sm" /> {tr('Modifications enregistrées')}</p>}
      <button type="submit" className="btn bloc" disabled={enCours || !modifie || !f.nom.trim()}>{enCours ? tr('Enregistrement…') : tr('Enregistrer les modifications')}</button>
    </form>
  );
}

export function FeuilleCompte() {
  const [livraisonOuverte, setLivraisonOuverte] = useState(false); // commande et livraison dans Kaislo : « Mes livreurs » n'apparaît que quand c'est ouvert
  useEffect(() => { livraisonActive().then(setLivraisonOuverte); }, []);
  const s = useKaislo();
  const enLigne = estServeur(s.d);
  const [biometrie, setBiometrie] = useState(false); // l'appareil a-t-il une empreinte / Face ID ?
  useEffect(() => { if (enLigne) biometrieDisponible().then(setBiometrie); }, [enLigne]);
  // Commandes en ligne à traiter (pastille)
  const [nouvellesCommandes, setNouvellesCommandes] = useState(0);
  useEffect(() => {
    if (s.estDemoActuel()) {
      import('@/lib/donnees/boutique-demo').then((m) => m.commandesDemo(s.d.commerce.id)).then((l) => setNouvellesCommandes(l.filter((c) => c.statut === 'nouvelle').length)).catch(() => {});
      return;
    }
    if (!enLigne || !s.estGerant()) return;
    appelApi('GET', '/commandes-en-ligne', null, s.jetonServeur()).then((r) => setNouvellesCommandes(r.nouvelles || 0)).catch(() => {});
  }, [enLigne]); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(() => { if (enLigne && s.estGerant() && !s.estDemoActuel()) appelApi('GET', '/commandes-en-ligne', null, s.jetonServeur()).then((r) => setNouvellesCommandes(r.nouvelles || 0)).catch(() => {}); }, 15000);
  const empreinteActive = !!s.prefs.biometrie?.[cleTelephone(s.utilisateur.telephone)];
  const confirmerDeconnexion = () =>
    confirm(tr('Déconnecter cet appareil de « {0} » ?{1}', [s.d.commerce.nom, enLigne
      ? ' La copie des données sera retirée de cet appareil (elles restent sur le serveur). Pour revenir : votre numéro et votre code PIN.'
      : ' Pour le reconnecter, il faudra le code du commerce (' + s.d.commerce.code + ').'])) && s.delierAppareil();
  return (
    <Feuille surFermer={s.fermer} pied={
      <div className="pile">
        <button className="btn secondaire bloc" onClick={s.seDeconnecter}><Icone nom="sortie" /> {tr('Changer d’utilisateur')}</button>
        {s.estDemoActuel() ? (
          <button className="btn fantome bloc" onClick={s.delierAppareil}>{tr('Quitter la démo')}</button>
        ) : (
          s.estGerant() && <button className="btn fantome bloc" onClick={confirmerDeconnexion}>{tr('Déconnecter cet appareil du commerce')}</button>
        )}
      </div>
    }>
      <div className="profil-haut">
        <span style={{ display: 'inline-block' }}><Avatar nom={s.utilisateur.nom} gerant={s.estGerant()} grand /></span>
        <h2 style={{ marginTop: 12 }}>{s.utilisateur.nom}</h2>
        <span className="profil-role">{s.estGerant() ? tr('Gérant') : tr('Vendeur')} · {s.d.commerce.nom}</span>
      </div>
      <ProfilInfos />
      <div className="carte pile" style={{ marginTop: 18 }}>
        <Reglage titre={tr('Mode illustré')} aide={tr('Grandes photos, gros chiffres et voix : pour utiliser Kaislo sans lire. Réglage de ce téléphone.')} actif={!!s.prefs.modeIllustre} surChanger={(v) => s.sauverPrefs({ modeIllustre: v })} />
        {s.prefs.modeIllustre && voixDisponible() && (
          <Reglage titre={tr('Voix')} aide={tr('Dit l’article touché, le total, la monnaie à rendre.')} actif={s.prefs.voix !== false} surChanger={(v) => { s.sauverPrefs({ voix: v }); if (v) dire('La voix est activée'); }} />
        )}
      </div>
      {!s.estGerant() && (
        <div className="liste" style={{ marginTop: 18 }}>
          <button className="liste-item" onClick={() => s.allerA('imprimante')}>
            <span className="mini-emoji teinte-vert"><Icone nom="imprimante" /></span>
            <b className="grandit">{tr('Imprimante')}</b>
            <span className="petit muet">{s.imprimante.connectee ? tr('Connectée') : tr('Non connectée')}</span>
            <Icone nom="droite" className="muet" />
          </button>
        </div>
      )}
      {enLigne && !s.estGerant() && s.peut('peutFaireRemises') && (
        <div className="liste" style={{ marginTop: 18 }}>
          <button className="liste-item" onClick={() => s.ouvrir('codesPromo')}>
            <span className="mini-emoji teinte-safran"><Icone nom="remise" /></span>
            <b className="grandit">{tr('Codes promo')}</b>
            <span className="petit muet">{tr('Remises sur la boutique')}</span>
            <Icone nom="droite" className="muet" />
          </button>
        </div>
      )}
      {(enLigne || s.estDemoActuel()) && s.estGerant() && (
        <div className="liste" style={{ marginTop: 18 }}>
          <button className="liste-item" onClick={() => s.ouvrir('commerces')}>
            <span className="mini-emoji teinte-vert"><Icone nom="caisse" /></span>
            <b className="grandit">{(s.estDemoActuel() ? s.commercesDemo.length + 1 : s.commercesGerant().length) > 1 ? tr('Mes commerces ({0})', [s.estDemoActuel() ? s.commercesDemo.length + 1 : s.commercesGerant().length]) : tr('Mes commerces')}</b>
            <span className="petit muet">{tr('Ajouter un commerce')}</span>
            <Icone nom="droite" className="muet" />
          </button>
          {enLigne && !s.estDemoActuel() && (
            <button className="liste-item" onClick={() => s.ouvrir('notifications')}>
              <span className="mini-emoji teinte-bleu"><Icone nom="cloche" /></span>
              <b className="grandit">{tr('Notifications')}</b>
              <span className="petit muet">{tr('Résumé du soir')}</span>
              <Icone nom="droite" className="muet" />
            </button>
          )}
          {enLigne && !s.estDemoActuel() && (
            <button className="liste-item" onClick={() => s.ouvrir('avisKaislo')}>
              <span className="mini-emoji teinte-safran"><Icone nom="etoile" /></span>
              <b className="grandit">{tr('Noter Kaislo')}</b>
              <span className="petit muet">{tr('Votre avis compte')}</span>
              <Icone nom="droite" className="muet" />
            </button>
          )}
          <button className="liste-item" onClick={() => s.ouvrir('secret')}>
            <span className="mini-emoji teinte-safran"><Icone nom="bouclier" /></span>
            <b className="grandit">{s.estGerant() || estServeur(s.d) ? tr('Changer mon mot de passe') : tr('Changer mon code PIN')}</b>
            <span className="petit muet">{tr('Sécurité')}</span>
            <Icone nom="droite" className="muet" />
          </button>
          <button className="liste-item" onClick={() => s.ouvrir('planning')}>
            <span className="mini-emoji teinte-vert"><Icone nom="clients" /></span>
            <b className="grandit">{s.estGerant() ? tr('Planning de l’équipe') : tr('Mon planning')}</b>
            <span className="petit muet">{tr('Horaires')}</span>
            <Icone nom="droite" className="muet" />
          </button>
          <button className="liste-item" onClick={() => s.ouvrir('boutique')}>
            <span className="mini-emoji teinte-safran"><Icone nom="produits" /></span>
            <b className="grandit">{tr('Boutique en ligne')}</b>
            <span className="petit muet">{tr('Vendre sur WhatsApp')}</span>
            <Icone nom="droite" className="muet" />
          </button>
          <button className="liste-item" onClick={() => s.ouvrir('commandesEnLigne')}>
            <span className="mini-emoji teinte-vert"><Icone nom="caisse" /></span>
            <b className="grandit">{tr('Commandes en ligne')}</b>
            {nouvellesCommandes > 0 ? <span className="badge safran">{nouvellesCommandes}</span> : <span className="petit muet">{tr('Reçues par WhatsApp')}</span>}
            <Icone nom="droite" className="muet" />
          </button>
          {livraisonOuverte && !s.estDemoActuel() && (
            <button className="liste-item" onClick={() => s.ouvrir('mesLivreurs')}>
              <span className="mini-emoji teinte-vert"><Icone nom="clients" /></span>
              <b className="grandit">{tr('Mes livreurs')}</b>
              <span className="petit muet">{tr('Accès et alertes')}</span>
              <Icone nom="droite" className="muet" />
            </button>
          )}
          <button className="liste-item" onClick={() => s.ouvrir('parrainage')}>
            <span className="mini-emoji teinte-vert"><Icone nom="clients" /></span>
            <b className="grandit">{tr('Parrainer un commerçant')}</b>
            <span className="petit muet">{tr('Jours offerts')}</span>
            <Icone nom="droite" className="muet" />
          </button>
          <button className="liste-item" onClick={() => s.ouvrir('avis')}>
            <span className="mini-emoji teinte-safran"><Icone nom="etoile" /></span>
            <b className="grandit">{tr('Donner mon avis sur Kaislo')}</b>
            <Icone nom="droite" className="muet" />
          </button>
        </div>
      )}
      {enLigne && (
        <div className="carte pile" style={{ marginTop: 18 }}>
          <EtatSynchroDetail />
          {biometrie && (
            <Reglage
              titre={tr('Connexion avec {0}', [nomBiometrie()])}
              aide={tr('Sur cet appareil seulement. Le code PIN reste toujours possible.')}
              actif={empreinteActive}
              surChanger={(v) => (v ? s.activerBiometrie() : s.desactiverBiometrie())}
            />
          )}
        </div>
      )}
    </Feuille>
  );
}

// État de la synchronisation, avec un bouton pour la relancer
export function EtatSynchroDetail() {
  const s = useKaislo();
  const { etat, enAttente, derniere, message } = s.synchro;
  const texte = etat === 'envoi' ? tr('Synchronisation en cours…')
    : etat === 'hors-ligne' ? tr('Hors ligne : {0}', [enAttente ? enAttente + ' modification(s) en attente' : 'tout est enregistré sur l’appareil'])
    : etat === 'erreur' ? tr('Erreur : {0}', [message])
    : enAttente ? tr('{0} modification(s) à envoyer', [enAttente])
    : derniere ? tr('Données à jour ({0})', [formatHeure(derniere)]) : tr('Données enregistrées sur l’appareil');
  return (
    <div className="ligne espace">
      <div>
        <b>{tr('Sauvegarde en ligne')}</b>
        <p className="tres-petit muet">{texte}</p>
      </div>
      <button className="btn secondaire petit" onClick={() => s.synchroniser()} disabled={etat === 'envoi'}>{tr('Synchroniser')}</button>
    </div>
  );
}

// ---------- Proposition d'activer l'empreinte / Face ID (après la 1re connexion par code) ----------
export function FeuilleBiometrie() {
  const s = useKaislo();
  const nom = nomBiometrie();
  return (
    <Feuille titre={tr('Se connecter avec {0} ?', [nom])} surFermer={s.refuserBiometrie} pied={
      <div className="grille-2">
        <button className="btn secondaire" onClick={s.refuserBiometrie}>{tr('Plus tard')}</button>
        <button className="btn" onClick={s.activerBiometrie}>{tr('Activer')}</button>
      </div>
    }>
      <div className="centre pile" style={{ paddingTop: 8 }}>
        <span className="mini-emoji teinte-vert" style={{ margin: '0 auto', width: 56, height: 56 }}><Icone nom="bouclier" taille="lg" /></span>
        <p>{tr('Protégez votre commerce : à chaque ouverture de Kaislo, {0} sera demandé à la place du code PIN.', [nom])}</p>
        <p className="tres-petit muet">{tr('Votre empreinte ou votre visage ne quittent jamais votre téléphone. Le code PIN reste toujours possible.')}</p>
      </div>
    </Feuille>
  );
}

// ---------- Menu "Plus" (téléphone) ----------
// Groupes du menu : les écrans non listés ici vont dans « Au quotidien »
const GROUPES_MENU = () => [
  [tr('Au quotidien'), ['tables', 'ventes', 'clients', 'produits', 'stock']],
  [tr('Ma boutique en ligne'), ['livreurs', 'stories', 'une']],
  [tr('Messages'), ['discussions']],
  [tr('Réglages et aide'), ['reglages', 'aide']],
];

export function FeuilleMenu() {
  const s = useKaislo();
  const liens = liensMenu(s).slice(4);
  const groupes = GROUPES_MENU().map(([titre, ecrans]) => [titre, liens.filter(([e]) => ecrans.includes(e))]);
  const classes = new Set(GROUPES_MENU().flatMap(([, e]) => e));
  groupes[0][1].push(...liens.filter(([e]) => !classes.has(e)));
  return (
    <Feuille titre={tr('Menu')} surFermer={s.fermer}>
      {groupes.filter(([, l]) => l.length).map(([titre, l]) => (
        <section key={titre} aria-label={titre}>
          <h3 className="titre-groupe-menu">{titre}</h3>
          <div className="tuiles-menu">
            {l.map(([ecran, libelle, icone, pastille]) => (
              <button key={ecran} className={'tuile-menu' + (s.ecran === ecran ? ' actif' : '')} onClick={() => s.allerA(ecran)}>
                <span className="tuile-menu-icone"><Icone nom={icone} />{pastille ? <i className="tuile-menu-pastille">{pastille}</i> : null}</span>
                <b>{libelle}</b>
              </button>
            ))}
          </div>
        </section>
      ))}
    </Feuille>
  );
}
