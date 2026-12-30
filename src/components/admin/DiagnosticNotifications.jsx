'use client';
// Diagnostic des notifications : ce qui manque pour que e-mails, WhatsApp et alertes arrivent, et un envoi d'essai à l'équipe (api/lib/diagnostic-notifications.php).
import { useCallback, useEffect, useState } from 'react';

const NOMS = { firebase: 'Notifications Android (Firebase)', whatsappToken: 'WhatsApp : jeton', whatsappNumero: 'WhatsApp : numéro', modeleResume: 'WhatsApp : modèle du résumé', modeleCommande: 'WhatsApp : modèle de commande', emailExpediteur: 'E-mail : expéditeur', emailEquipe: 'E-mail de l’équipe', cleCron: 'Clé du planificateur' };

export function DiagnosticNotifications({ ctx }) {
  const [d, setD] = useState(null);
  const [essai, setEssai] = useState(null);
  const [erreur, setErreur] = useState(null);
  const charger = useCallback(async () => setD(await ctx.api('GET', '/admin/diagnostic-notifications')), [ctx]);
  useEffect(() => { charger().catch((e) => setErreur(e.message)); }, [charger]);
  const tester = async () => {
    setEssai('Envoi…'); setErreur(null);
    try {
      const r = await ctx.api('POST', '/admin/diagnostic-notifications/tester');
      setEssai(`Appareils web : ${r.appareilsWeb} · Android : ${r.appareilsAndroid} · e-mail : ${r.email}. ${r.note}`);
      await charger();
    } catch (e) { setEssai(null); setErreur(e.message); }
  };
  return (
    <div className="carte pile">
      <h2>Diagnostic des notifications</h2>
      {erreur && <p className="alerte">{erreur}</p>}
      {!d ? <p className="muet petit">Chargement…</p> : (
        <>
          {d.problemes.length === 0 ? <p className="info-verte petit">Aucun manque détecté dans les réglages. Faites l’essai ci-dessous pour confirmer sur votre téléphone.</p> : (
            <ul className="pile petit">{d.problemes.map((p) => <li key={p}>⚠ {p}</li>)}</ul>
          )}
          <p className="tres-petit muet">
            {Object.entries(d.config).filter(([k]) => k !== 'modeEssai').map(([k, v]) => `${NOMS[k] || k} : ${v}`).join(' · ')}
          </p>
          <p className="tres-petit muet">
            Appareils de l’équipe : {d.appareilsEquipe.web} web, {d.appareilsEquipe.android} Android · Planificateur : {d.planificateur ? `passé il y a ${d.planificateur.ilYAMinutes} min` : 'jamais passé'} · 7 derniers jours : {d.envois7Jours.length ? d.envois7Jours.map((e) => `${e.canal} ${e.statut} ${e.nombre}`).join(', ') : 'aucun envoi'}
          </p>
          {d.paiement && (
            <p className="tres-petit muet">
              Paiement en ligne : {d.paiement.actif ? (d.paiement.modeleReel ? 'Flutterwave actif' : 'mode essai (simulation)') : 'coupé'} · clé secrète {d.paiement.secret} · code de notification {d.paiement.codeNotification} · commission Kaislo {d.paiement.commission} % · boutiques qui l’ont choisi : {d.paiement.boutiquesAvecPaiement} (sans sous-compte : {d.paiement.boutiquesSansSousCompte}) · adresse de notification à saisir chez Flutterwave : {d.paiement.adresseNotification}
            </p>
          )}
          {d.derniersEchecs.length > 0 && <ul className="pile tres-petit muet">{d.derniersEchecs.map((e, i) => <li key={i}>{e.canal} · {e.statut} · {e.detail}</li>)}</ul>}
          {ctx.estAdmin && <button className="btn secondaire" onClick={tester}>Envoyer un essai à l’équipe</button>}
          {essai && <p className="petit" role="status">{essai}</p>}
        </>
      )}
    </div>
  );
}
