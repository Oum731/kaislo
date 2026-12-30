'use client';
// ------------------------------------------------------------
// BOUTIQUE EN LIGNE (côté commerçant) :
//  - « Boutique en ligne » : activer la vitrine, choisir son adresse et le WhatsApp qui reçoit les commandes, partager le lien ;
//  - « Commandes en ligne » : commandes envoyées par les clients (statut, WhatsApp au client, reprise dans la caisse).
// Les articles à publier se choisissent dans leur fiche (case « Vendre en ligne »).
// ------------------------------------------------------------
import { useEffect, useState } from 'react';
import { useKaislo } from '@/store/kaislo';
import { Feuille, Icone, ChampTelephone, ImageStockee, ZoneMessage, ChampMotDePasse } from '@/components/ui';
import { appelApi } from '@/lib/api';
import { useEnDirect } from '@/lib/rafraichir';
import { grosDisponible } from '@/lib/donnees/gros';
import { tr, localeIntl } from '@/lib/i18n';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import { preparerVideo } from '@/lib/stories';
import { NoterKaislo } from '@/components/AvisKaislo';
import { QrAfficheBoutique } from '../QrAfficheBoutique';
import { formatDate, formatHeure, formatPrix } from '@/lib/utils/format';
import { lienWhatsApp } from '@/lib/donnees/whatsapp';
import { Etapes, actionSuivante, PreveniClient } from '../EtapesCommande';
import { choixDepuisCommande, STATUTS_COMMANDE, articlesAPublier, messageAnnuaire, venteDeCommande } from '@/lib/donnees/boutique';
import { chemin } from '@/config';
import { livraisonActive, paiementEnLigneActif } from '@/lib/livraison';
import EditeurHoraires from '../EditeurHoraires';
import { BlocLivraison, BlocPaiement, ResumePaiements } from './LivraisonCommande';

const libelleStatut = (id) => ({ nouvelle: tr('Nouvelle'), confirmee: tr('Confirmée'), prete: tr('Prête'), en_route: tr('En route'), livree: tr('Livrée'), annulee: tr('Annulée') }[id] || id);

const messageErreur = (e) => (e.horsLigne ? tr('Pas de connexion internet : réessayez quand le réseau est revenu.') : e.message);

// Codes promo de la boutique : le commerçant les crée, le client les saisit dans son panier (le serveur calcule la remise)
function CodesPromo() {
  const s = useKaislo();
  const demo = s.estDemoActuel();
  const [duree, setDuree] = useState(0); // durée choisie en jours (0 = date précise ou sans fin)
  const [liste, setListe] = useState(null);
  const [f, setF] = useState({ code: '', type: 'pourcentage', valeur: '', minimum: '', expire: '', max: '', publique: false, titre: '', modeCible: 'tous' });
  const jeton = s.jetonServeur();
  const charger = () => appelApi('GET', '/coupons', null, jeton).then((r) => setListe(r.coupons)).catch(() => setListe([]));
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEnDirect(() => { if (!demo) charger(); }, 8000); // nouvelles commandes, livreur trouvé, position : sans recharger
  const creer = async () => {
    try {
      await appelApi('POST', '/coupons', { code: f.code, type: f.type, valeur: Number(String(f.valeur).replace(',', '.')) || 0, minimum: Number(String(f.minimum).replace(',', '.')) || 0, expire: duree ? undefined : f.expire, dureeJours: duree || undefined, max: f.max === '' ? null : Number(f.max), publique: f.publique, titre: f.titre, modeCible: f.modeCible }, jeton);
      setF({ code: '', type: 'pourcentage', valeur: '', minimum: '', expire: '', max: '', publique: false, titre: '', modeCible: 'tous' });
      setDuree(0);
      charger();
    } catch (e) { s.message(messageErreur(e), 'erreur'); }
  };
  const agir = (corps) => appelApi('POST', '/coupons', corps, jeton).then(charger).catch((e) => s.message(messageErreur(e), 'erreur'));
  const dev = s.devise();
  return (
    <div className="carte pile">
      <b>{tr('Codes promo')}</b>
      <p className="tres-petit muet">{tr('Offrez une remise à vos clients : ils saisissent le code dans leur panier. La remise porte sur les articles, pas sur la livraison, et elle est à votre charge.')}</p>
      {(liste || []).map((c) => (
        <div key={c.id} className="ligne" style={{ justifyContent: 'space-between', gap: 8 }}>
          <span className="petit"><b>{c.code}</b> · {c.type === 'pourcentage' ? c.valeur + ' %' : formatPrix(c.valeur, dev)}{c.minimum > 0 ? ' · ' + tr('dès {0}', [formatPrix(c.minimum, dev)]) : ''}{c.expire ? ' · ' + tr('jusqu’au {0}', [c.expire]) : ''} · {tr('{0} utilisation(s)', [c.utilisations])}{c.max ? '/' + c.max : ''}{c.actif ? '' : ' · ' + tr('désactivé')}</span>
          <span className="ligne" style={{ gap: 6 }}>
            <button type="button" className="btn secondaire petit" onClick={() => agir({ id: c.id, publique: !c.publique })}>{c.publique ? tr('Affichée') : tr('Masquée')}</button>
            <button type="button" className="btn secondaire petit" onClick={() => agir({ id: c.id, actif: !c.actif })}>{c.actif ? tr('Désactiver') : tr('Activer')}</button>
            <button type="button" className="icone-btn danger" aria-label={tr('Supprimer')} onClick={() => agir({ id: c.id, supprimer: true })}><Icone nom="poubelle" /></button>
          </span>
        </div>
      ))}
      <div className="grille-2">
        <label className="champ"><span>{tr('Code')}</span><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="BIENVENUE10" maxLength={24} autoCapitalize="characters" /></label>
        <label className="champ"><span>{tr('Remise')}</span>
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="pourcentage">{tr('en pourcentage (%)')}</option><option value="montant">{tr('en montant fixe')}</option></select>
        </label>
        <label className="champ"><span>{f.type === 'pourcentage' ? tr('Pourcentage') : tr('Montant')}</span><input inputMode="decimal" value={f.valeur} onChange={(e) => setF({ ...f, valeur: e.target.value })} /></label>
        <label className="champ"><span>{tr('Commande minimum (facultatif)')}</span><input inputMode="decimal" value={f.minimum} onChange={(e) => setF({ ...f, minimum: e.target.value })} /></label>
        <label className="champ"><span>{tr('Valable jusqu’au (facultatif)')}</span><input type="date" value={f.expire} onChange={(e) => { setDuree(0); setF({ ...f, expire: e.target.value }); }} /></label>
        <label className="champ"><span>{tr('Utilisations maximum (facultatif)')}</span><input inputMode="numeric" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></label>
        <label className="champ"><span>{tr('Réservé à (facultatif)')}</span>
          <select value={f.modeCible} onChange={(e) => setF({ ...f, modeCible: e.target.value })}><option value="tous">{tr('Toutes les commandes')}</option><option value="livraison">{tr('Commandes en livraison')}</option><option value="retrait">{tr('Commandes à emporter')}</option></select>
        </label>
        <label className="champ"><span>{tr('Titre de l’offre (facultatif)')}</span><input value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} placeholder={tr('Ex : -20 % le midi')} maxLength={60} /></label>
      </div>
      <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="tres-petit muet">{tr('Durée :')}</span>
        {[[1, tr('Aujourd’hui')], [3, tr('3 jours')], [7, tr('7 jours')], [30, tr('30 jours')]].map(([j, l]) => (
          <button key={j} type="button" className={'puce' + (duree === j ? ' actif' : '')} onClick={() => { setDuree(duree === j ? 0 : j); setF({ ...f, expire: '' }); }}>{l}</button>
        ))}
      </div>
      <label className="ligne" style={{ gap: 8 }}><input type="checkbox" checked={f.publique} onChange={(e) => setF({ ...f, publique: e.target.checked })} /><span className="petit">{tr('Afficher cette offre sur ma boutique et sur l’accueil Kaislo')}</span></label>
      <button type="button" className="btn secondaire bloc" onClick={creer} disabled={!f.code.trim() || !f.valeur}>{tr('Créer le code')}</button>
    </div>
  );
}

// Stories vidéo : de courtes vidéos (20 secondes, 24 heures) montrées en haut de l'accueil des clients, par proximité
export function StoriesGerant() {
  const s = useKaislo();
  const [liste, setListe] = useState(null);
  const [max, setMax] = useState(5);
  const [legende, setLegende] = useState('');
  const [etat, setEtat] = useState('');
  const [erreur, setErreur] = useState('');
  const jeton = s.jetonServeur();
  const charger = () => appelApi('GET', '/stories', null, jeton).then((r) => { setListe(r.stories); setMax(r.max); }).catch(() => setListe([]));
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const publier = async (fichier) => {
    if (!fichier) return;
    setErreur(''); setEtat(tr('Préparation de la vidéo…'));
    try {
      const video = await preparerVideo(fichier, setEtat);
      setEtat(tr('Envoi…'));
      await appelApi('POST', '/stories', { video, legende }, jeton);
      setLegende(''); setEtat(tr('Story publiée : elle reste visible 24 heures.'));
      charger();
    } catch (e) { setEtat(''); setErreur(messageErreur(e)); }
  };
  const retirer = (id) => appelApi('POST', '/stories', { id, supprimer: true }, jeton).then(charger).catch((e) => setErreur(messageErreur(e)));
  return (
    <div className="carte pile">
      <b>{tr('Stories vidéo')}</b>
      <p className="tres-petit muet">{tr('Filmez 15 secondes (le plat du jour, une promo, l’ambiance) : votre story apparaît en haut de l’accueil des clients proches de vous, pendant 24 heures. {0} stories au plus en même temps.', [max])}</p>
      {(liste || []).map((x) => (
        <div key={x.id} className="gerant-story">
          <div className="ligne espace"><span className="petit"><b>{x.legende || tr('Story')}</b> · {tr('{0} vue(s)', [x.vues])}</span>
            <button type="button" className="icone-btn danger" aria-label={tr('Supprimer')} onClick={() => retirer(x.id)}><Icone nom="poubelle" /></button></div>
          <span className="tres-petit muet">{tr('Expire le {0}', [new Date(x.expireLe).toLocaleString()])}</span>
        </div>
      ))}
      <label className="champ"><span>{tr('Légende (facultatif)')}</span><input value={legende} onChange={(e) => setLegende(e.target.value)} maxLength={80} placeholder={tr('Ex : Plat du jour à 2 500')} /></label>
      <label className="btn secondaire bloc" style={{ textAlign: 'center', cursor: 'pointer' }}>
        {tr('Filmer ou choisir une vidéo')}
        <input type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => { publier(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {etat && <p className="petit">{etat}</p>}
      {erreur && <p className="alerte">{erreur}</p>}
    </div>
  );
}

// Menu du jour : le restaurant indique les plats d'aujourd'hui ; ils s'affichent sur sa boutique et sur l'accueil du site, et disparaissent le lendemain
function MenuDuJour({ b, enregistrer }) {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const m = b.menuJour && b.menuJour.jour === aujourdhui ? b.menuJour : null;
  const [titre, setTitre] = useState(m?.titre || '');
  const [prix, setPrix] = useState(m?.prix ? String(m.prix) : '');
  const [plats, setPlats] = useState(m?.plats?.length ? m.plats.map((p) => ({ nom: p.nom, prix: p.prix ? String(p.prix) : '' })) : [{ nom: '', prix: '' }]);
  const publier = () => enregistrer({ jour: aujourdhui, titre, prix: Number(String(prix).replace(',', '.')) || null, plats: plats.filter((p) => p.nom.trim()).map((p) => ({ nom: p.nom.trim(), prix: Number(String(p.prix).replace(',', '.')) || null })) });
  return (
    <div className="carte pile">
      <b>{tr('Menu du jour')}</b>
      <p className="tres-petit muet">{tr('Indiquez les plats d’aujourd’hui : ils apparaissent sur votre boutique et sur l’accueil du site, et s’effacent demain.')}</p>
      <div className="grille-2">
        <label className="champ"><span>{tr('Titre (facultatif)')}</span><input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder={tr('Menu du jour')} maxLength={60} /></label>
        <label className="champ"><span>{tr('Prix de la formule (facultatif)')}</span><input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} /></label>
      </div>
      {plats.map((p, i) => (
        <div key={i} className="ligne" style={{ gap: 8 }}>
          <input style={{ flex: 1, minWidth: 0 }} value={p.nom} onChange={(e) => setPlats(plats.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)))} placeholder={tr('Plat')} maxLength={80} aria-label={tr('Plat')} />
          <input style={{ width: 90 }} inputMode="decimal" value={p.prix} onChange={(e) => setPlats(plats.map((x, j) => (j === i ? { ...x, prix: e.target.value } : x)))} placeholder={tr('Prix')} aria-label={tr('Prix')} />
          <button type="button" className="icone-btn danger" aria-label={tr('Supprimer')} onClick={() => setPlats(plats.length > 1 ? plats.filter((_, j) => j !== i) : [{ nom: '', prix: '' }])}><Icone nom="poubelle" /></button>
        </div>
      ))}
      <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
        {plats.length < 12 && <button type="button" className="btn secondaire petit" onClick={() => setPlats([...plats, { nom: '', prix: '' }])}>{tr('+ Ajouter un plat')}</button>}
        <button type="button" className="btn petit" onClick={publier} disabled={!plats.some((p) => p.nom.trim())}>{tr('Publier le menu du jour')}</button>
        {m && <button type="button" className="btn secondaire petit" onClick={() => { setPlats([{ nom: '', prix: '' }]); setTitre(''); setPrix(''); enregistrer(null); }}>{tr('Retirer')}</button>}
      </div>
    </div>
  );
}

// Avis sur Kaislo : ouvert par le gérant et par les vendeurs (menu Compte)
export function FeuilleAvisKaislo() {
  const s = useKaislo();
  return (
    <Feuille titre={tr('Noter Kaislo')} surFermer={s.fermer}>
      <div className="pile"><NoterKaislo jeton={s.jetonServeur()} services={['kaislo', 'commandes', 'livraison', 'support']} surEnvoye={() => {}} /></div>
    </Feuille>
  );
}

// Codes promo : feuille à part, ouverte par le gérant et par les vendeurs autorisés à faire des remises
export function FeuilleCodesPromo() {
  const s = useKaislo();
  return (
    <Feuille titre={tr('Codes promo')} surFermer={s.fermer}>
      <div className="pile"><CodesPromo /></div>
    </Feuille>
  );
}

// Ce qu'on envoie au serveur pour enregistrer la boutique (le serveur remplace tout : toujours envoyer l'ensemble). Partagé avec les réglages rapides de l'accueil.
export function donneesBoutique(b, commerce, { l1, pay }, plus = {}) {
  return ({ actif: b.actif, conditionsAcceptees: !!b.accord, publique: b.publique !== false, chat: b.chat !== false, pro: !!b.proActif, slug: b.slug, whatsapp: b.whatsapp, ...(Array.isArray(b.moyensPaiement) ? { moyensPaiement: b.moyensPaiement } : {}), description: b.description, livraison: b.livraison, horaires: b.horaires || null, delai: b.delai || null, localisation: commerce.localisation || null, ...(l1 && b.commande ? { minimumCommande: b.commande.minimumCommande, livre: b.commande.livre, retrait: b.commande.retrait, ...(pay ? { paiementEnLigne: b.commande.paiementEnLigne, reversement: b.commande.reversement } : {}) } : {}), ...plus });
}

// Moyens de paiement que le commerçant montre à ses clients après leur commande (Kaislo n'encaisse rien : api/lib/boutique.php, moyensPaiementLus)
const OPERATEURS = ['Orange Money', 'Wave', 'MTN MoMo', 'Moov Money', 'Airtel Money', 'M-Pesa'];
function MoyensPaiement({ valeur, surChanger }) {
  const liste = valeur;
  const change = (i, partiel) => surChanger(liste.map((m, k) => (k === i ? { ...m, ...partiel } : m)));
  const ajouter = (type) => surChanger([...liste, { type, operateur: type === 'mobile' ? OPERATEURS[0] : '', numero: '', titulaire: '', lien: '' }].slice(0, 5));
  return (
    <div className="carte pile">
      <b>{tr('Recevoir les paiements de vos clients')}</b>
      <p className="tres-petit muet">{tr('Indiquez comment vos clients peuvent vous payer : ils voient ces informations après leur commande, avec le montant à payer. Kaislo n’encaisse pas cet argent : il va directement chez vous, et c’est vous qui vérifiez que vous l’avez reçu avant de livrer.')}</p>
      {liste.map((m, i) => (
        <div key={i} className="carte pile" style={{ gap: 8 }}>
          <div className="ligne espace">
            <b className="petit">{m.type === 'lien' ? tr('Lien de paiement') : m.type === 'banque' ? tr('Compte bancaire') : tr('Mobile money')}</b>
            <button type="button" className="btn fantome petit" onClick={() => surChanger(liste.filter((_, k) => k !== i))}>{tr('Retirer')}</button>
          </div>
          {m.type === 'mobile' && (
            <label className="champ"><span>{tr('Opérateur')}</span>
              <select value={m.operateur} onChange={(e) => change(i, { operateur: e.target.value })}>{[...new Set([...OPERATEURS, m.operateur].filter(Boolean))].map((o) => <option key={o} value={o}>{o}</option>)}</select>
            </label>
          )}
          {m.type === 'banque' && <label className="champ"><span>{tr('Banque')}</span><input value={m.operateur} onChange={(e) => change(i, { operateur: e.target.value })} maxLength={30} /></label>}
          {m.type !== 'lien' && <label className="champ"><span>{m.type === 'banque' ? tr('IBAN ou numéro de compte') : tr('Numéro')}</span><input value={m.numero} onChange={(e) => change(i, { numero: e.target.value })} maxLength={60} inputMode={m.type === 'mobile' ? 'tel' : 'text'} /></label>}
          {m.type === 'lien' && <label className="champ"><span>{tr('Lien de paiement (https://…)')}</span><input value={m.lien} onChange={(e) => change(i, { lien: e.target.value })} maxLength={300} inputMode="url" placeholder="https://pay.wave.com/m/…" /></label>}
          <label className="champ"><span>{tr('Nom du titulaire (facultatif)')}</span><input value={m.titulaire} onChange={(e) => change(i, { titulaire: e.target.value })} maxLength={80} /></label>
        </div>
      ))}
      {liste.length < 5 && (
        <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn secondaire petit" onClick={() => ajouter('mobile')}>{tr('+ Mobile money')}</button>
          <button type="button" className="btn secondaire petit" onClick={() => ajouter('lien')}>{tr('+ Lien de paiement')}</button>
          <button type="button" className="btn secondaire petit" onClick={() => ajouter('banque')}>{tr('+ Compte bancaire')}</button>
        </div>
      )}
      <p className="tres-petit muet">{tr('N’indiquez que des comptes qui vous appartiennent. Vérifiez bien les numéros : une erreur envoie l’argent à quelqu’un d’autre.')}</p>
    </div>
  );
}

export function FeuilleBoutique() {
  const s = useKaislo();
  const demo = s.estDemoActuel();
  const [b, setB] = useState(null);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [l1, setL1] = useState(false); // commande dans Kaislo : réglages de livraison visibles seulement quand le chantier est activé
  useEffect(() => { livraisonActive().then(setL1); }, []);
  const [pay, setPay] = useState(false); // paiement en ligne disponible sur le serveur (lot L4)
  useEffect(() => { paiementEnLigneActif().then(setPay); }, []);

  useEffect(() => {
    if (demo) return;
    appelApi('GET', '/boutique', null, s.jetonServeur())
      .then((r) => setB({ ...r.boutique, slug: r.boutique.slug || r.boutique.suggestion, whatsapp: r.boutique.whatsapp || s.d.commerce.telephone || '' }))
      .catch((e) => setErreur(messageErreur(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const maj = (x) => setB({ ...b, ...x });
  // Ce qu'on envoie au serveur (le lien privé des grossistes : activé ou non ; « regenererPro » : nouvelle clé)
  const donnees = (plus = {}) => donneesBoutique(b, s.d.commerce, { l1, pay }, plus);
  const changerLienPro = async () => {
    if (!confirm(tr('Changer le lien des grossistes ? L’ancien lien ne marchera plus : il faudra envoyer le nouveau à vos grossistes.'))) return;
    setErreur(''); setOccupe(true);
    try {
      const r = await appelApi('POST', '/boutique', donnees({ regenererPro: true }), s.jetonServeur());
      setB({ ...b, ...r.boutique });
      setMessage(tr('Nouveau lien des grossistes créé. Envoyez-le à vos grossistes.'));
    } catch (e) { setErreur(messageErreur(e)); }
    setOccupe(false);
  };
  const lienDirect = b?.slug ? 'https://kaislo.com/?b=' + b.slug : '';
  const copierDirect = async () => {
    try { await navigator.clipboard.writeText(lienDirect); setMessage(tr('Lien direct copié.')); } catch { setErreur(tr('Copie impossible : utilisez le bouton WhatsApp.')); }
  };
  const copierPro = async () => {
    try { await navigator.clipboard.writeText(b.lienPro); setMessage(tr('Lien des grossistes copié.')); } catch { setErreur(tr('Copie impossible : utilisez le bouton WhatsApp.')); }
  };
  const enregistrer = async () => {
    setErreur('');
    setMessage('');
    if (b.actif && !b.conditionsAcceptees && !b.accord) return setErreur(tr('Pour activer votre boutique, cochez la case des conditions : Kaislo est un outil, vous restez seul responsable de vos articles et de vos ventes.'));
    setOccupe(true);
    try {
      const r = await appelApi('POST', '/boutique', donnees(), s.jetonServeur());
      setB({ ...r.boutique });
      setMessage(r.boutique.actif ? tr('Boutique enregistrée : elle est en ligne.') : tr('Boutique enregistrée (désactivée).'));
    } catch (e) { setErreur(messageErreur(e)); }
    setOccupe(false);
  };
  // Publie d'un geste les articles qui ne sont pas encore « Vendre en ligne » ; la boutique apparaît alors dans la liste du site
  const aPublier = articlesAPublier(s.d.produits).length;
  const publierTout = async () => {
    if (!confirm(tr('Publier {0} article(s) sur votre boutique en ligne ? Vous pourrez en retirer un à tout moment : ouvrez sa fiche et décochez « Vendre en ligne ».', [aPublier]))) return;
    setErreur(''); setMessage(''); setOccupe(true);
    try {
      s.publierTousArticles();
      await s.synchroniser?.();
      const r = await appelApi('GET', '/boutique', null, s.jetonServeur());
      setB((x) => ({ ...x, ...r.boutique, slug: r.boutique.slug || x.slug }));
      setMessage(tr('Articles publiés.'));
    } catch (e) { setErreur(messageErreur(e)); }
    setOccupe(false);
  };

  if (demo) {
    const lienDemo = chemin('/boutique/?demo=' + s.d.commerce.id);
    const publies = s.d.produits.filter((p) => p.enLigne).length;
    return (
      <Feuille titre={tr('Boutique en ligne')} surFermer={s.fermer}
        pied={<a className="btn grand bloc" href={lienDemo} target="_blank" rel="noreferrer"><Icone nom="lienExterne" /> {tr('Voir ma boutique (démo)')}</a>}>
        <div className="pile">
          <p className="petit muet">{tr('Vos clients proches de vous voient vos articles sur l’accueil de kaislo.com, puis la commande s’ouvre sur WhatsApp : ils vous l’envoient, vous la recevez aussi dans Compte → Commandes en ligne. Vous êtes payé comme d’habitude, Kaislo n’encaisse rien.')}</p>
          <p className="info-verte petit">{tr('Démo : la boutique est déjà activée avec {0} article(s) publié(s). Passez une commande, elle apparaît dans Compte → Commandes en ligne. Pour publier ou retirer un article : cochez « Vendre en ligne » dans sa fiche.', [publies])}</p>
          <div className="carte pile">
            <b>{tr('Votre lien')}</b>
            <p className="petit" style={{ wordBreak: 'break-all' }}>kaislo.com{lienDemo}</p>
          </div>
        </div>
      </Feuille>
    );
  }

  return (
    <Feuille titre={tr('Boutique en ligne')} surFermer={s.fermer}
      pied={b && <button className="btn grand bloc" disabled={occupe} onClick={enregistrer}>{occupe ? tr('Enregistrement…') : tr('Enregistrer')}</button>}>
      <div className="pile">
        {erreur && <p className="alerte">{erreur}</p>}
        {message && <p className="info-verte">{message}</p>}
        {!b && !erreur && !demo && <p className="muet petit">{tr('Chargement…')}</p>}
        {b && (
          <>
            <p className="petit muet">{tr('Vos clients proches de vous voient vos articles sur l’accueil de kaislo.com, puis la commande s’ouvre sur WhatsApp : ils vous l’envoient, vous la recevez aussi dans Compte → Commandes en ligne. Vous êtes payé comme d’habitude, Kaislo n’encaisse rien.')}</p>
            <label className="case-accord"><input type="checkbox" checked={!!b.actif} onChange={(e) => maj({ actif: e.target.checked })} /><span>{tr('Boutique en ligne activée')}</span></label>
            {!b.conditionsAcceptees && (
              <label className="case-accord"><input type="checkbox" checked={!!b.accord} onChange={(e) => maj({ accord: e.target.checked })} /><span>{tr('Je comprends que Kaislo est un outil, un pont entre les boutiques et leurs clients : je suis seul responsable de mes articles, de mes prix, de la livraison et de mes ventes. J’accepte les conditions de la boutique en ligne.')} <a href={chemin('/conditions-utilisation/#boutiques-en-ligne')} target="_blank" rel="noreferrer">{tr('Lire')}</a></span></label>
            )}
            <label className="case-accord"><input type="checkbox" checked={b.publique !== false} onChange={(e) => maj({ publique: e.target.checked })} /><span>{tr('Apparaître près de mes clients sur kaislo.com')}<br /><span className="tres-petit muet">{tr('Les clients voient d’abord les boutiques les plus proches d’eux, avec quelques articles. Placez votre commerce sur la carte pour être classé par distance.')}</span></span></label>
            <label className="case-accord"><input type="checkbox" checked={b.chat !== false} onChange={(e) => maj({ chat: e.target.checked })} /><span>{tr('Discussion en direct avec les clients')}<br /><span className="tres-petit muet">{tr('Une bulle « Discuter » sur votre boutique : les clients vous écrivent, vous répondez depuis l’écran Discussions et recevez une notification. Vous restez seul responsable de vos réponses.')}</span></span></label>
            <ChampTelephone libelle={tr('Numéro WhatsApp qui reçoit les commandes')} pays={s.d.commerce.pays} valeur={b.whatsapp} surChanger={(v) => maj({ whatsapp: v })} />
            <label className="champ"><span>{tr('Présentation (facultatif)')}</span><ZoneMessage lignes={3} valeur={b.description} surChanger={(v) => maj({ description: v })} maxLength={600} placeholder={tr('Ex : Boissons fraîches et jus naturels à Cocody')} /></label>
            <label className="champ"><span>{tr('Livraison (facultatif)')}</span><ZoneMessage lignes={3} valeur={b.livraison} surChanger={(v) => maj({ livraison: v })} maxLength={600} placeholder={tr('Ex : Livraison à Cocody et Marcory, 1 000 FCFA')} /></label>
            <div className="carte pile">
              <b>{tr('Horaires et délai')}</b>
              <p className="tres-petit muet">{tr('Affichés sur la carte de votre boutique : « Ouvert jusqu’à… » et le délai estimé d’une commande.')}</p>
              <EditeurHoraires valeur={b.horaires} surChanger={(h) => maj({ horaires: h })} />
              <label className="champ"><span>{tr('Délai estimé d’une commande, en minutes (facultatif)')}</span><input inputMode="numeric" value={b.delai ?? ''} onChange={(e) => maj({ delai: e.target.value === '' ? null : Math.min(240, Number(e.target.value.replace(/\D/g, '')) || 0) || null })} placeholder="30" /></label>
            </div>
            {l1 && b.commande && (
              <div className="carte pile">
                <b>{tr('Commande dans Kaislo')}</b>
                <p className="tres-petit muet">{tr('Vos clients commandent dans Kaislo et suivent leur commande. Vous restez payé directement : Kaislo n’encaisse rien.')}</p>
                <label className="case-accord"><input type="checkbox" checked={b.commande.livre} onChange={(e) => maj({ commande: { ...b.commande, livre: e.target.checked } })} /><span>{tr('Livraison à domicile')}</span></label>
                <label className="case-accord"><input type="checkbox" checked={b.commande.retrait} onChange={(e) => maj({ commande: { ...b.commande, retrait: e.target.checked } })} /><span>{tr('Retrait en boutique')}</span></label>
                {pay && (
                  <>
                    <label className="case-accord"><input type="checkbox" checked={!!b.commande.paiementEnLigne} onChange={(e) => maj({ commande: { ...b.commande, paiementEnLigne: e.target.checked } })} /><span>{tr('Accepter le paiement en ligne')}<br /><span className="tres-petit muet">{tr('Le client paie chez notre prestataire de paiement agréé, qui vous reverse l’argent. Kaislo ne touche pas l’argent de vos clients.')}</span></span></label>
                    {b.commande.paiementEnLigne && <label className="champ"><span>{tr('Où recevez-vous l’argent ? (mobile money ou compte bancaire)')}</span><input value={b.commande.reversement || ''} onChange={(e) => maj({ commande: { ...b.commande, reversement: e.target.value } })} maxLength={200} /></label>}
                  </>
                )}
                <label className="champ"><span>{tr('Commande minimum (facultatif)')}</span><input inputMode="decimal" value={b.commande.minimumCommande ?? ''} onChange={(e) => maj({ commande: { ...b.commande, minimumCommande: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) || 0 } })} /></label>
              </div>
            )}
            <MoyensPaiement valeur={b.moyensPaiement || []} surChanger={(m) => maj({ moyensPaiement: m })} />
            {b.actif && b.slug && <StoriesGerant />}
            {b.actif && b.slug && TYPES_RESTAURATION.includes(s.d.commerce.type) && <MenuDuJour b={b} enregistrer={async (menuJour) => { setErreur(''); setMessage(''); try { const r = await appelApi('POST', '/boutique', donnees({ menuJour }), s.jetonServeur()); setB((x) => ({ ...x, ...r.boutique })); setMessage(menuJour ? tr('Menu du jour publié.') : tr('Menu du jour retiré.')); } catch (e) { setErreur(messageErreur(e)); } }} />}
            {l1 && b.commande && <CodesPromo />}
            {b.actif && lienDirect && (
              <div className="carte pile">
                <b>{tr('Lien direct pour vos clients')}</b>
                <p className="petit" style={{ wordBreak: 'break-all' }}>{lienDirect}</p>
                <p className="tres-petit muet">{s.d.commerce.abonnement?.modele === 'commission' ? tr('Partagez-le à vos propres clients (WhatsApp, réseaux, affiche) : ils ouvrent directement votre boutique. Ces commandes portent la commission « clients directs », plus basse.') : tr('Partagez-le à vos propres clients (WhatsApp, réseaux, affiche) : ils ouvrent directement votre boutique.')}</p>
                <div className="grille-2">
                  <button className="btn secondaire" onClick={copierDirect}><Icone nom="ok" /> {tr('Copier le lien')}</button>
                  <a className="btn" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(tr('Commandez chez {0} sur Kaislo : {1}', [s.d.commerce.nom, lienDirect]))}>{tr('Envoyer par WhatsApp')}</a>
                </div>
              </div>
            )}
            {b.actif && lienDirect && <QrAfficheBoutique nom={s.d.commerce.nom} lien={lienDirect} />}
            <p className="petit">{tr('{0} article(s) publié(s) en ligne. Pour en publier d’autres : ouvrez la fiche de l’article et cochez « Vendre en ligne ».', [b.articlesPublies])}</p>
            {messageAnnuaire(b) && <p className={messageAnnuaire(b).ok ? 'info-verte petit' : 'alerte petit'}>{messageAnnuaire(b).texte}</p>}
            {aPublier > 0 && <button type="button" className="btn secondaire bloc" disabled={occupe} onClick={publierTout}>{tr('Publier mes {0} article(s) en ligne', [aPublier])}</button>}
            {!s.d.commerce.localisation && <p className="alerte petit">{tr('Votre commerce n’est pas placé sur la carte : les clients ne peuvent pas vous trouver par proximité. Ouvrez Compte → Informations du commerce → Localisation.')}</p>}
            {grosDisponible(s.d.commerce) && <label className="case-accord"><input type="checkbox" checked={!!b.proActif} onChange={(e) => maj({ proActif: e.target.checked })} /><span>{tr('Lien privé pour les grossistes')}<br /><span className="tres-petit muet">{tr('Un second lien, que vous envoyez vous-même à vos grossistes : ils y voient seulement les prix de gros (au carton). Vos clients au détail ne le voient jamais, et les grossistes ne voient pas vos prix de détail. Enregistrez pour le créer.')}</span></span></label>}
            {grosDisponible(s.d.commerce) && b.proActif && b.lienPro && (
              <div className="carte pile">
                <b>{tr('Lien des grossistes (privé)')}</b>
                <p className="petit" style={{ wordBreak: 'break-all' }}>{b.lienPro}</p>
                {!b.articlesGros && <p className="alerte petit">{tr('Aucun article n’a encore de prix de gros : ouvrez la fiche d’un article et activez « Vendre aussi en gros ». Seuls ces articles apparaissent sur ce lien.')}</p>}
                <div className="grille-2">
                  <button className="btn secondaire" onClick={copierPro}><Icone nom="ok" /> {tr('Copier le lien')}</button>
                  <a className="btn" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(tr('Prix de gros de {0} : {1}', [s.d.commerce.nom, b.lienPro]))}><Icone nom="whatsapp" /> {tr('Envoyer à un grossiste')}</a>
                </div>
                <button className="lien" onClick={changerLienPro} disabled={occupe}>{tr('Changer ce lien (l’ancien cessera de marcher)')}</button>
              </div>
            )}
          </>
        )}
      </div>
    </Feuille>
  );
}


const TEXTE_STATUT = {
  nouvelle: (c, boutique) => tr('Bonjour {0}, c’est {1}. Nous avons bien reçu votre commande n° {2}. Nous revenons vers vous très vite.', [c.client.nom, boutique, c.numero]),
  confirmee: (c, boutique) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est confirmée. Merci !', [c.client.nom, boutique, c.numero]),
  prete: (c, boutique) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est prête.', [c.client.nom, boutique, c.numero]),
  en_route: (c, boutique) => tr('Bonjour {0}, c’est {1}. Votre commande n° {2} est en route.', [c.client.nom, boutique, c.numero]),
  livree: (c, boutique) => tr('Bonjour {0}, c’est {1}. Merci pour votre commande n° {2} !', [c.client.nom, boutique, c.numero]),
  annulee: (c, boutique) => tr('Bonjour {0}, c’est {1}. Nous ne pouvons pas honorer votre commande n° {2}. Désolé, écrivez-nous pour en parler.', [c.client.nom, boutique, c.numero]),
};

export function FeuilleCommandesEnLigne() {
  const s = useKaislo();
  const demo = s.estDemoActuel();
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [edition, setEdition] = useState(null); // commande en cours de modification : { id, nom, telephone, adresse, note, quantites: [..] }
  const [modifiees, setModifiees] = useState([]); // commandes modifiées pendant cette ouverture : on propose de prévenir le client
  const [annulation, setAnnulation] = useState(null); // annulation d'une commande déjà encaissée : { id, pin } (le code du gérant annule aussi la vente)
  const [paiementOuvert, setPaiementOuvert] = useState(false); // paiement en ligne disponible : résumé de ce qui sera reversé
  useEffect(() => { paiementEnLigneActif().then(setPaiementOuvert); }, []);
  const [l2, setL2] = useState(false); // livraison par le commerçant (livreurs, statut « en route ») : seulement quand le chantier est activé
  useEffect(() => { livraisonActive().then(setL2); }, []);

  const charger = () => (demo
    ? import('@/lib/donnees/boutique-demo').then((m) => m.commandesDemo(s.d.commerce.id)).then(setListe)
    : appelApi('GET', '/commandes-en-ligne', null, s.jetonServeur()).then((r) => setListe(r.commandes)).catch((e) => setErreur(messageErreur(e))));
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changer = async (c, statut) => {
    setErreur('');
    if (demo) {
      const m = await import('@/lib/donnees/boutique-demo');
      setListe(await m.changerStatutDemo(s.d.commerce.id, c.id, statut));
      return;
    }
    try {
      const r = await appelApi('POST', '/commandes-en-ligne', { id: c.id, statut }, s.jetonServeur());
      setListe((l) => l.map((x) => (x.id === c.id ? r.commande : x)));
      if (statut === 'confirmee' && TYPES_RESTAURATION.includes(s.d.commerce.type)) s.billetCommandeEnLigne(r.commande); // arrive à l'écran Cuisine
    } catch (e) { setErreur(messageErreur(e)); }
  };

  // Articles qu'on peut ajouter à une commande : actifs, avec un prix, sans option obligatoire à choisir (ceux-là se prennent à la caisse)
  const produitsAjoutables = s.d.produits.filter((p) => p.actif !== false && Number(p.prix) > 0 && !(p.groupes || []).some((g) => g.obligatoire));
  const modifiable = (c) => !['livree', 'annulee'].includes(c.statut);
  const commencerModification = (c) => setEdition({ id: c.id, nom: c.client.nom, telephone: c.client.telephone, adresse: c.client.adresse || '', note: c.note || '', quantites: c.lignes.map((l) => l.quantite), ajouts: [], pin: '' });
  // Vente en caisse issue de cette commande (ticket déjà émis), si elle n'est pas annulée
  const venteDe = (c) => venteDeCommande(s.d.ventes, c.id);
  const enregistrerModification = async (refaire = false) => {
    setErreur('');
    const e = edition;
    if (e.quantites.every((q) => q === 0) && !e.ajouts.length) return setErreur(tr('Il doit rester au moins un article : pour tout retirer, annulez la commande.'));
    const avant = liste.find((x) => x.id === e.id);
    const vente = venteDe(avant);
    // Refaire la vente : le code du gérant est vérifié AVANT de toucher à la commande
    if (refaire && vente && !(await s.verifierPinGerant(e.pin || ''))) return s.message(tr('Code PIN du gérant incorrect'), 'erreur');
    const corps = { id: e.id, client: { nom: e.nom.trim(), telephone: e.telephone.trim(), adresse: e.adresse.trim() }, note: e.note.trim(), lignes: e.quantites.map((quantite, index) => ({ index, quantite })), ajouts: e.ajouts.map((a) => ({ produitId: a.produitId, quantite: a.quantite })) };
    let modifiee;
    try {
      if (demo) {
        const m = await import('@/lib/donnees/boutique-demo');
        const nouvelle = await m.modifierCommandeDemo(s.d.commerce.id, corps);
        setListe(nouvelle);
        modifiee = nouvelle.find((x) => x.id === e.id);
      } else {
        const r = await appelApi('POST', '/commandes-en-ligne', corps, s.jetonServeur());
        setListe((l) => l.map((x) => (x.id === e.id ? r.commande : x)));
        modifiee = r.commande;
      }
    } catch (err) { return setErreur(messageErreur(err)); }
    setModifiees((l) => [...l, e.id]);
    setEdition(null);
    if (refaire && vente) {
      // Ancienne vente annulée (stock et totaux remis à jour), puis la commande corrigée s'ouvre dans la caisse
      const ok = await s.annulerVente(vente, e.pin, tr('Commande en ligne n° {0} modifiée', [modifiee.numero]), { ouvrirTicket: false, annulerCommande: false });
      if (ok) return ouvrirDansCaisse(modifiee, true);
      return setMessage(tr('Commande modifiée, mais la vente n° {0} n’a pas pu être annulée.', [vente.numero]));
    }
    setMessage(vente ? tr('Commande modifiée. Le ticket n° {0} n’a pas changé : annulez ou refaites la vente si le montant n’est plus le bon.', [vente.numero]) : tr('Commande modifiée. Prévenez le client avec le bouton ci-dessous.'));
  };
  const annuler = async (c) => {
    if (venteDe(c)) return setAnnulation({ id: c.id, pin: '' }); // déjà encaissée : on demande le code du gérant pour annuler aussi la vente
    if (!confirm(tr('Annuler la commande n° {0} de {1} ?', [c.numero, c.client.nom]))) return;
    await changer(c, 'annulee');
    setEdition(null);
    setMessage(tr('Commande annulée. Prévenez le client avec le bouton « Écrire au client ».'));
  };
  const annulerAvecVente = async (c) => {
    const vente = venteDe(c);
    const ok = await s.annulerVente(vente, annulation.pin, tr('Commande en ligne n° {0} annulée', [c.numero]), { ouvrirTicket: false, annulerCommande: false });
    if (!ok) return setAnnulation({ ...annulation, pin: '' }); // message déjà affiché
    await changer(c, 'annulee');
    setAnnulation(null);
    setMessage(tr('Commande et vente n° {0} annulées. Prévenez le client avec le bouton « Écrire au client ».', [vente.numero]));
  };

  // Reprend les articles dans la caisse : le vendeur encaisse comme d'habitude (stock et comptes du soir restent justes)
  const ouvrirDansCaisse = (c, refaite = false) => {
    const deja = venteDe(c);
    if (deja && !refaite && !confirm(tr('Cette commande a déjà été encaissée (ticket n° {0}). L’encaisser une deuxième fois ?', [deja.numero]))) return;
    const manquants = [];
    s.viderPanier();
    if (c.gros) s.choisirModeGros(true); // commande de grossiste : au carton, au prix de gros
    for (const l of c.lignes) {
      const demi = String(l.produitId).endsWith(':demi'); // demi-carton d'une commande de gros
      const produit = s.d.produits.find((p) => p.id === String(l.produitId).replace(/:demi$/, ''));
      if (!produit) { manquants.push(l.nom); continue; }
      s.ajouterAuPanier(produit, choixDepuisCommande(produit, l.optionIds || []), l.quantite, { demi });
    }
    useKaislo.setState({ aDistance: true, telephoneDistance: c.client.telephone, nomDistance: c.client.nom || '', commandeEnLigne: { id: c.id, numero: c.numero } });
    if (c.statut === 'nouvelle') changer(c, 'confirmee');
    s.allerA('caisse');
    if (manquants.length) s.message(tr('Article(s) introuvable(s) dans votre catalogue : {0}', [manquants.join(', ')]), 'erreur');
    else setMessage('');
  };

  const nom = s.d.commerce.nom;
  const pays = s.d.commerce.pays;
  const dev = s.d.commerce.devise;

  return (
    <Feuille titre={tr('Commandes en ligne')} surFermer={s.fermer} pleine large
      avant={<span className="mini-emoji teinte-vert"><Icone nom="caisse" /></span>}
      pied={<button className="btn secondaire bloc" onClick={() => { setErreur(''); charger(); }}>{tr('Actualiser')}</button>}>
      <div className="pile">
        {demo && <p className="info-verte petit">{tr('Démo : les deux premières commandes sont des exemples. Passez-en une vous-même depuis la boutique de démo : elle apparaît ici.')}</p>}
        {erreur && <p className="alerte">{erreur}</p>}
        {paiementOuvert && !demo && <ResumePaiements jeton={s.jetonServeur()} />}
        {message && <p className="info-verte">{message}</p>}
        {liste && !liste.length && <p className="astuce">{tr('Aucune commande pour le moment. Partagez le lien de votre boutique (Compte → Boutique en ligne).')}</p>}
        {(liste || []).map((c) => (
          <div key={c.id} className="carte pile">
            <div className="ligne espace">
              <b>{tr('Commande n° {0}', [c.numero])}{c.gros && <span className="badge safran" style={{ marginLeft: 8 }}>{tr('Gros')}</span>}</b>
              <span className={'badge' + (c.statut === 'nouvelle' ? ' safran' : c.statut === 'annulee' ? ' gris' : '')}>{libelleStatut(c.statut)}</span>
            </div>
            <p className="tres-petit muet">{formatDate(c.creeLe)} {formatHeure(c.creeLe)}</p>
            {edition?.id === c.id ? (
              <div className="pile">
                <label className="champ"><span>{tr('Nom du client')}</span><input value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} /></label>
                <ChampTelephone libelle={tr('Téléphone du client')} pays={pays} valeur={edition.telephone} surChanger={(v) => setEdition({ ...edition, telephone: v })} verifier={!demo} />
                <label className="champ"><span>{tr('Adresse de livraison')}</span><input value={edition.adresse} onChange={(e) => setEdition({ ...edition, adresse: e.target.value })} /></label>
                <label className="champ"><span>{tr('Note')}</span><input value={edition.note} maxLength={500} onChange={(e) => setEdition({ ...edition, note: e.target.value })} /></label>
                {c.lignes.map((l, i) => (
                  <div key={i} className="ligne espace" style={{ opacity: edition.quantites[i] === 0 ? 0.5 : 1 }}>
                    <span className="petit grandit">{l.nom}{l.options?.length ? ' (' + l.options.join(', ') + ')' : ''} · {formatPrix(l.prixUnitaire, c.devise)}</span>
                    <span className="ligne" style={{ gap: 6 }}>
                      <button type="button" className="icone-btn" aria-label={tr('Moins')} onClick={() => setEdition({ ...edition, quantites: edition.quantites.map((q, j) => (j === i ? Math.max(0, q - 1) : q)) })}>−</button>
                      <b>{edition.quantites[i]}</b>
                      <button type="button" className="icone-btn" aria-label={tr('Plus')} onClick={() => setEdition({ ...edition, quantites: edition.quantites.map((q, j) => (j === i ? Math.min(99, q + 1) : q)) })}>+</button>
                    </span>
                  </div>
                ))}
                {edition.ajouts.map((a, i) => (
                  <div key={'a' + i} className="ligne espace">
                    <span className="petit grandit"><span className="badge safran">{tr('Ajouté')}</span> {a.nom} · {formatPrix(a.prix, c.devise)}</span>
                    <span className="ligne" style={{ gap: 6 }}>
                      <button type="button" className="icone-btn" aria-label={tr('Moins')} onClick={() => setEdition({ ...edition, ajouts: edition.ajouts.map((x, j) => (j === i ? { ...x, quantite: x.quantite - 1 } : x)).filter((x) => x.quantite > 0) })}>−</button>
                      <b>{a.quantite}</b>
                      <button type="button" className="icone-btn" aria-label={tr('Plus')} onClick={() => setEdition({ ...edition, ajouts: edition.ajouts.map((x, j) => (j === i ? { ...x, quantite: Math.min(99, x.quantite + 1) } : x)) })}>+</button>
                    </span>
                  </div>
                ))}
                {produitsAjoutables.length > 0 && (
                  <label className="champ"><span>{tr('Ajouter un article')}</span>
                    <select value="" onChange={(ev) => {
                      const p = produitsAjoutables.find((x) => x.id === ev.target.value);
                      if (!p) return;
                      const deja = edition.ajouts.findIndex((x) => x.produitId === p.id);
                      setEdition({ ...edition, ajouts: deja >= 0 ? edition.ajouts.map((x, j) => (j === deja ? { ...x, quantite: Math.min(99, x.quantite + 1) } : x)) : [...edition.ajouts, { produitId: p.id, nom: p.nom, prix: p.prix, quantite: 1 }] });
                    }}>
                      <option value="">{tr('Choisir dans votre catalogue…')}</option>
                      {produitsAjoutables.map((p) => <option key={p.id} value={p.id}>{p.nom} · {formatPrix(p.prix, dev)}</option>)}
                    </select>
                  </label>
                )}
                <p className="tres-petit muet">{tr('Mettez la quantité à 0 pour retirer un article. Les articles déjà commandés gardent leur prix ; un article ajouté prend son prix du jour. Le total est recalculé à l’enregistrement.')}</p>
                <div className="grille-2">
                  <button className="btn secondaire" onClick={() => setEdition(null)}>{tr('Fermer sans changer')}</button>
                  <button className="btn" onClick={() => enregistrerModification(false)}>{tr('Enregistrer')}</button>
                </div>
                {venteDe(c) && (
                  <div className="carte pile">
                    <p className="petit"><b>{tr('Déjà encaissée : ticket n° {0}', [venteDe(c).numero])}</b> · {tr('Enregistrer ne change pas le ticket. Pour que la vente corresponde à la commande modifiée, refaites-la :')}</p>
                    <ChampMotDePasse libelle={tr('Mot de passe du gérant')} valeur={edition.pin} surChanger={(v) => setEdition({ ...edition, pin: v })} />
                    <button className="btn danger bloc" disabled={edition.pin.length < 4} onClick={() => enregistrerModification(true)}>{tr('Enregistrer et refaire la vente')}</button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <p className="petit"><b>{c.client.nom}</b> · {c.client.telephone}{c.client.adresse ? ' · ' + c.client.adresse : ''}</p>
                {c.mode === 'retrait' && <p className="petit"><b>{tr('Retrait en boutique')}</b></p>}
                {c.frais > 0 && <p className="petit muet">{tr('Livraison : {0}', [formatPrix(c.frais, c.devise)])}</p>}
                <ul className="petit" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
                  {c.lignes.map((l, i) => {
                    const produit = s.d.produits.find((p) => p.id === String(l.produitId).replace(/:demi$/, ''));
                    return (
                      <li key={i} className="ligne-commande-photo">
                        <ImageStockee reference={produit?.image} className="mini-photo" alt={l.nom} secours={<span className="mini-photo mini-photo-vide" aria-hidden="true">{produit?.emoji || '🛍️'}</span>} />
                        <span>{l.quantite} × {l.nom}{l.options?.length ? ' (' + l.options.join(', ') + ')' : ''} : {formatPrix(l.total, dev)}</span>
                      </li>
                    );
                  })}
                </ul>
                {c.note && <p className="petit muet" style={{ whiteSpace: 'pre-line' }}>{tr('Note : {0}', [c.note])}</p>}
                {c.evaluation && (
                  <div className="info-verte pile">
                    <b>{tr('Note du client : {0}', ['★'.repeat(c.evaluation.boutique.note) + '☆'.repeat(5 - c.evaluation.boutique.note)])}</b>
                    {c.evaluation.boutique.texte && <p className="petit" style={{ whiteSpace: 'pre-line' }}>{c.evaluation.boutique.texte}</p>}
                    {c.evaluation.livreur && <p className="tres-petit muet">{tr('Livreur : {0}', ['★'.repeat(c.evaluation.livreur.note) + '☆'.repeat(5 - c.evaluation.livreur.note)])}</p>}
                  </div>
                )}
                {(c.remisePoints > 0 || c.fraisOfferts > 0) && (
                  <p className="info-verte petit">{tr('Bon de points du client : {0}. Pris en charge par Kaislo, vous êtes payé comme d’habitude.', [[c.remisePoints > 0 ? tr('réduction de {0}', [formatPrix(c.remisePoints, c.devise)]) : '', c.fraisOfferts > 0 ? tr('livraison offerte ({0})', [formatPrix(c.fraisOfferts, c.devise)]) : ''].filter(Boolean).join(' + ')])}</p>
                )}
                <p><b>{tr('Total : {0}', [formatPrix(c.total, c.devise)])}</b></p>
                {venteDe(c) && (
                  <div className="info-verte petit pile">
                    <p><b>{tr('Déjà encaissée : ticket n° {0}', [venteDe(c).numero])}</b> · {formatPrix(venteDe(c).total, c.devise)}</p>
                    {/* Le ticket porte sur les articles : ni la livraison (frais) ni le code promo n'y figurent */}
                    {Math.abs((venteDe(c).sousTotal ?? venteDe(c).total) - (c.total - (c.frais || 0) + (c.remise || 0) + (c.remisePoints || 0))) > 0.005 && <p className="alerte">{tr('Le total de la commande a changé depuis l’encaissement. Annulez le ticket ou refaites la vente.')}</p>}
                    <div><button type="button" className="lien" onClick={() => s.ouvrir('ticket', { vente: venteDe(c) })}>{tr('Voir le ticket')}</button></div>
                  </div>
                )}
                <div className="grille-2">
                  <a className="btn secondaire" target="_blank" rel="noreferrer" href={lienWhatsApp(c.client.telephone, pays, TEXTE_STATUT[c.statut](c, nom))}><Icone nom="whatsapp" /> {tr('Écrire au client')}</a>
                  <button className="btn" onClick={() => ouvrirDansCaisse(c)}><Icone nom="caisse" /> {tr('Ouvrir dans la caisse')}</button>
                </div>
                {modifiees.includes(c.id) && (
                  <a className="btn secondaire bloc" target="_blank" rel="noreferrer" href={lienWhatsApp(c.client.telephone, pays, tr('Bonjour {0}, c’est {1}. Votre commande n° {2} a été modifiée. Nouveau total : {3}. Dites-nous si cela vous convient.', [c.client.nom, nom, c.numero, formatPrix(c.total, c.devise)]))}><Icone nom="whatsapp" /> {tr('Prévenir le client de la modification')}</a>
                )}
                {annulation?.id === c.id && (
                  <div className="carte pile">
                    <b>{tr('Annuler la commande et la vente n° {0}', [venteDe(c)?.numero])}</b>
                    <p className="tres-petit muet">{tr('La vente reste dans l’historique, marquée « Annulée » ; les articles reviennent dans le stock.')}</p>
                    <ChampMotDePasse libelle={tr('Mot de passe du gérant')} valeur={annulation.pin} surChanger={(v) => setAnnulation({ ...annulation, pin: v })} />
                    <div className="grille-2">
                      <button className="btn secondaire" onClick={() => setAnnulation(null)}>{tr('Fermer sans changer')}</button>
                      <button className="btn danger" disabled={annulation.pin.length < 4} onClick={() => annulerAvecVente(c)}>{tr('Annuler commande et vente')}</button>
                    </div>
                  </div>
                )}
                {modifiable(c) && annulation?.id !== c.id && (
                  <div className="grille-2">
                    <button className="btn secondaire" onClick={() => commencerModification(c)}>{tr('Modifier la commande')}</button>
                    <button className="btn danger" onClick={() => annuler(c)}>{tr('Annuler la commande')}</button>
                  </div>
                )}
                {c.paiement?.mode === 'en_ligne' && !demo && <BlocPaiement commande={c} jeton={s.jetonServeur()} surChange={(x) => setListe((l) => l.map((y) => (y.id === x.id ? x : y)))} surErreur={setErreur} />}
                {l2 && !demo && <BlocLivraison commande={c} jeton={s.jetonServeur()} pays={s.d.commerce.pays} surChange={(x) => setListe((l) => l.map((y) => (y.id === x.id ? x : y)))} surErreur={setErreur} />}
                <Etapes c={c} avecEnRoute={l2 && !demo} />
                {actionSuivante(c, l2 && !demo) && (
                  <div className="etape-suivante">
                    <button className="btn grand bloc" onClick={() => changer(c, actionSuivante(c, l2 && !demo).statut)}>{actionSuivante(c, l2 && !demo).titre}</button>
                    <span className="tres-petit muet">{actionSuivante(c, l2 && !demo).aide}</span>
                  </div>
                )}
                <PreveniClient c={c} boutique={nom} pays={pays} />
                <details>
                  <summary className="petit muet">{tr('Changer l’étape à la main')}</summary>
                  <div className="puces enveloppe" style={{ marginTop: 8 }}>
                    {STATUTS_COMMANDE.filter(([id]) => id !== 'en_route' || (l2 && !demo && c.mode === 'livraison')).map(([id]) => <button key={id} className={'puce' + (c.statut === id ? ' actif' : '')} onClick={() => c.statut !== id && changer(c, id)}>{libelleStatut(id)}</button>)}
                  </div>
                </details>
              </>
            )}
          </div>
        ))}
      </div>
    </Feuille>
  );
}

// Feuille « Horaires » : ouverte depuis les réglages rapides de l'accueil. Le serveur remplace toute la fiche : on renvoie l'ensemble des champs.
export function FeuilleHoraires() {
  const s = useKaislo();
  const [b, setB] = useState(null);
  const [horaires, setHoraires] = useState(null);
  const [flags, setFlags] = useState({ l1: false, pay: false });
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    appelApi('GET', '/boutique', null, s.jetonServeur()).then((r) => { setB({ ...r.boutique, accord: !!r.boutique.conditionsAcceptees }); setHoraires(r.boutique.horaires || null); }).catch((e) => setMessage(messageErreur(e)));
    Promise.all([livraisonActive(), paiementEnLigneActif()]).then(([l1, pay]) => setFlags({ l1: !!l1, pay: !!pay }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const enregistrer = async () => {
    setOccupe(true); setMessage('');
    try {
      await appelApi('POST', '/boutique', donneesBoutique(b, s.d.commerce, flags, { horaires }), s.jetonServeur());
      s.message(tr('Horaires enregistrés'));
      window.dispatchEvent(new Event('kaislo-boutique-maj'));
      s.fermer();
    } catch (e) { setMessage(messageErreur(e)); }
    setOccupe(false);
  };
  return (
    <Feuille titre={tr('Horaires d’ouverture')} surFermer={s.fermer} pleine
      pied={<button className="btn bloc" disabled={!b || occupe} onClick={enregistrer}>{occupe ? tr('Enregistrement…') : tr('Enregistrer')}</button>}>
      {b ? (
        <>
          <p className="petit muet" style={{ marginBottom: 10 }}>{tr('Affichés sur la carte de votre boutique : « Ouvert jusqu’à… ». Plusieurs créneaux possibles (midi et soir, week-end).')}</p>
          <EditeurHoraires valeur={horaires} surChanger={setHoraires} />
        </>
      ) : <p className="muet">{message || tr('Chargement…')}</p>}
      {b && message && <p className="alerte" style={{ marginTop: 10 }}>{message}</p>}
    </Feuille>
  );
}
