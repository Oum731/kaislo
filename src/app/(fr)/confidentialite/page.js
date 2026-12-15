// ------------------------------------------------------------
// POLITIQUE DE CONFIDENTIALITÉ (données personnelles)
// Modèle à faire relire par un juriste avant le lancement commercial.
// ------------------------------------------------------------
import Link from 'next/link';
import PageLegale from '@/components/site/PageLegale';
import { SOCIETE, GOOGLE_ADS_ID, FACEBOOK_PIXEL_ID, REGIES_MESURE } from '@/config';
import { metaPage } from '@/lib/seo';
import { PROTECTION_DONNEES } from '@/lib/donnees/protection-donnees';

export const metadata = metaPage({
  title: 'Politique de confidentialité',
  description: 'Quelles données Kaislo utilise, pourquoi, combien de temps, avec qui elles sont partagées et comment exercer vos droits.',
  alternates: { canonical: '/confidentialite/' },
});

const mail = <a href={`mailto:${SOCIETE.emailDonnees}`}>{SOCIETE.emailDonnees}</a>;

const SECTIONS = [
  {
    id: 'qui',
    titre: 'Qui est responsable de vos données ?',
    contenu: (
      <>
        <p><b>{SOCIETE.nom}</b>, éditeur de Kaislo, est responsable des données des comptes (gérants, vendeurs), des abonnements et des visiteurs du site.</p>
        <p>Pour les données que le commerce enregistre sur <b>ses propres clients</b> (carnet de crédit, numéro pour l’envoi du ticket), le commerce est responsable du traitement et {SOCIETE.nom} agit comme sous-traitant : nous les hébergeons pour lui, sans les utiliser pour nous-mêmes.</p>
        <p>Contact pour toute question sur vos données : {mail}.</p>
      </>
    ),
  },
  {
    id: 'quelles',
    titre: 'Quelles données utilisons-nous ?',
    contenu: (
      <table className="tableau-legal">
        <tbody>
          <tr><th>Commerce</th><td>Nom, type, pays, ville, adresse, position sur la carte, téléphone, e-mail, logo, message du ticket.</td></tr>
          <tr><th>Utilisateurs</th><td>Nom, numéro de téléphone, rôle et droits, code PIN (enregistré sous forme chiffrée dans la version en ligne), dates de connexion.</td></tr>
          <tr><th>Activité</th><td>Articles, prix, ventes, tickets, remises, dépenses, stock, journées de vente, vendeur ayant fait chaque opération.</td></tr>
          <tr><th>Clients du commerce</th><td>Nom, téléphone, note, achats à crédit et remboursements ; numéro du client pour l’envoi du ticket par WhatsApp.</td></tr>
          <tr><th>Visiteurs du site</th><td>Nom, numéro WhatsApp ou e-mail et message laissés avec la bulle « Discuter avec nous », pour vous répondre. Supprimés sur simple demande.</td></tr>
          <tr><th>Commerciaux Kaislo</th><td>Nom, téléphone, e-mail, code parrain et commissions des commerciaux. Un commercial voit seulement le nom, l’activité, la ville et l’état d’abonnement des commerces inscrits avec son code : jamais leurs ventes ni leurs clients.</td></tr>
          <tr><th>Messages</th><td>Messages échangés avec l’équipe Kaislo depuis l’écran Aide (nom de l’auteur, date, lecture). L’équipe est prévenue par e-mail de chaque nouveau message.</td></tr>
          <tr><th>Parrainage et avis</th><td>Le code de parrainage de votre commerce. Un commerçant qui en parraine un autre voit le nom du commerce parrainé et si le mois offert est gagné, rien d’autre. Si vous laissez un avis sur Kaislo, il n’est publié sur le site qu’après relecture, avec votre prénom, la première lettre de votre nom, votre ville et votre activité, jamais votre numéro.</td></tr>
          <tr><th>Abonnement</th><td>Offre, dates, montants et références de paiement. Les numéros de carte sont saisis chez le prestataire de paiement et ne nous sont jamais transmis.</td></tr>
          <tr><th>Technique</th><td>Type d’appareil et de navigateur, journaux de connexion et d’erreurs, adresse IP (sécurité et lutte contre la fraude).</td></tr>
          <tr><th>Pays du visiteur</th><td>Pour afficher les tarifs et les boutiques de votre pays : pays déduit de votre adresse IP (sans la conserver), de votre fuseau horaire ou, si vous le demandez, de votre position GPS ; pays choisi, mémorisé dans un cookie d’un an (« kaislo_pays »). Détails dans la page Cookies et stockage.</td></tr>
          <tr><th>Mesure d’audience du site</th><td>À chaque arrivée sur le site : page d’arrivée, site d’où vous venez, paramètres du lien de campagne (par exemple d’une publicité), type d’appareil et pays déduit de votre adresse IP. Aucun cookie n’est posé et l’adresse IP n’est pas conservée : elle sert seulement à calculer une empreinte qui change chaque jour. Ces données, conservées 180 jours, servent à savoir quelles publicités et quels liens amènent des visiteurs. Les robots et l’équipe Kaislo ne sont pas comptés.</td></tr>
          {!!(GOOGLE_ADS_ID || FACEBOOK_PIXEL_ID) && <tr><th>Mesure des inscriptions</th><td>Seulement si vous acceptez le bandeau : cookies de mesure de {REGIES_MESURE} pour savoir quelles publicités amènent des inscriptions (clic sur une publicité, puis inscription). Aucune donnée de vente ni de client n’est envoyée à ces services. Vous pouvez refuser, et effacer le cookie dans votre navigateur. Détails dans la page Cookies et stockage.</td></tr>}
        </tbody>
      </table>
    ),
  },
  {
    id: 'pourquoi',
    titre: 'Pourquoi ?',
    contenu: (
      <ul>
        <li><b>Fournir le service</b> : ventes, tickets, statistiques, synchronisation entre vos appareils (exécution du contrat).</li>
        <li><b>Gérer l’abonnement</b> : essai, paiements, reçus, relances (exécution du contrat, obligations comptables).</li>
        <li><b>Sécuriser les comptes</b> : vérification des connexions, détection des abus (intérêt légitime).</li>
        <li><b>Vous assister</b> : réponses au support, information sur les évolutions importantes du service (exécution du contrat).</li>
        <li><b>Améliorer Kaislo</b> : statistiques globales et anonymes d’utilisation (intérêt légitime).</li>
      </ul>
    ),
  },
  {
    id: 'jamais',
    titre: 'Ce que nous ne faisons jamais',
    contenu: (
      <ul>
        <li>Vendre ou louer vos données, ou celles de vos clients.</li>
        <li>Utiliser vos chiffres de vente ou votre fichier clients pour faire de la publicité ou démarcher vos clients.</li>
        <li>Afficher de la publicité dans Kaislo.</li>
      </ul>
    ),
  },
  {
    id: 'partage',
    titre: 'Avec qui sont-elles partagées ?',
    contenu: (
      <>
        <p>Uniquement avec les prestataires nécessaires au service, tenus à la confidentialité :</p>
        <ul>
          <li><b>Équipe Kaislo</b> : seuls les membres de l’équipe, avec un compte personnel protégé par mot de passe, accèdent aux informations des commerces pour l’assistance et les abonnements. Chaque action est enregistrée.</li>
          <li><b>Hébergeur</b> du site et des données (voir les <Link href="/mentions-legales/">mentions légales</Link>).</li>
          <li><b>Moyens de paiement de l’abonnement</b> (Orange Money, Wave, MTN MoMo, banque) : vous payez directement l’opérateur ou la banque, qui applique ses propres règles ; nous recevons seulement la confirmation du paiement (montant, date, moyen).</li>
          <li><b>Messages de service</b> : e-mails (factures, rappels d’abonnement, résumé du soir), messages WhatsApp si vous les avez activés, et notifications sur vos appareils (acheminées par le service de notification de votre navigateur ou de votre téléphone).</li>
          <li><b>Position du visiteur</b> (accueil du site) : demandée à votre arrivée sur la page (vous pouvez refuser), arrondie à environ 100 m, gardée dans votre appareil et envoyée au serveur uniquement pour classer les boutiques de la plus proche à la plus lointaine. Elle n’est pas enregistrée par Kaislo.</li>
          <li><b>Position du livreur</b> (livraison par une boutique) : pendant une course en route seulement, le téléphone du livreur envoie sa position pour que le client la voie sur une carte. Une seule position est gardée par commande ; elle est effacée dès la livraison ou l’annulation, et jamais conservée plus de deux heures.</li>
          <li><b>Traduction automatique</b> : le texte d’un avis publié sur le site peut être traduit en anglais par un service de traduction (DeepL), sans votre nom de famille ni vos coordonnées.</li>
          <li><b>Cartographie</b> : OpenStreetMap affiche la carte lorsque vous placez votre commerce.</li>
          {!!(GOOGLE_ADS_ID || FACEBOOK_PIXEL_ID) && <li><b>Mesure publicitaire</b> — {REGIES_MESURE} : seulement si vous acceptez le bandeau, pour compter les inscriptions venues de nos publicités.</li>}
        </ul>
        <p>L’envoi d’un ticket par WhatsApp se fait depuis votre propre téléphone : c’est vous qui choisissez de l’envoyer.</p>
        <p>Nous pouvons aussi transmettre des données lorsque la loi l’impose (demande d’une autorité judiciaire, par exemple).</p>
      </>
    ),
  },
  {
    id: 'ou',
    titre: 'Où sont-elles stockées ?',
    contenu: (
      <p>Les données sont hébergées chez notre hébergeur, dans des centres de données sécurisés. Certains prestataires peuvent être situés hors de votre pays : nous choisissons des prestataires offrant des garanties de protection adaptées et nous respectons les règles de transfert prévues par la loi de votre pays.</p>
    ),
  },
  {
    id: 'duree',
    titre: 'Combien de temps ?',
    contenu: (
      <table className="tableau-legal">
        <tbody>
          <tr><th>Compte et activité</th><td>Tant que le compte est ouvert, puis 90 jours après la fin de l’abonnement (le temps de les exporter), avant suppression.</td></tr>
          <tr><th>Paiements d’abonnement</th><td>Durée imposée par la loi comptable de notre pays (en général 10 ans).</td></tr>
          <tr><th>Journaux techniques</th><td>12 mois maximum.</td></tr>
          <tr><th>Demandes de contact</th><td>3 ans après le dernier échange.</td></tr>
        </tbody>
      </table>
    ),
  },
  {
    id: 'droits',
    titre: 'Vos droits',
    contenu: (
      <>
        <p>Vous pouvez demander l’<b>accès</b> à vos données, leur <b>rectification</b>, leur <b>suppression</b>, la <b>limitation</b> ou l’<b>opposition</b> à leur utilisation, et leur <b>portabilité</b>. Le gérant peut déjà exporter les données de son commerce dans Réglages → Profil → Vos données.</p>
        <p>Écrivez à {mail} en précisant votre numéro de téléphone de connexion. Nous répondons dans un délai d’un mois. Nous pouvons vous demander de justifier votre identité.</p>
        <p>Pour supprimer votre compte et vos données : la marche à suivre est sur la page <Link href="/supprimer-mon-compte/">Supprimer mon compte</Link>.</p>
        <p>Les clients d’un commerce s’adressent d’abord au commerce, qui est responsable de leurs données ; nous l’aidons à répondre.</p>
        <p>Vous pouvez aussi saisir l’autorité de protection des données de votre pays : voir la section « La loi et l’autorité de votre pays » ci-dessous.</p>
      </>
    ),
  },
  {
    id: 'pays',
    titre: 'La loi et l’autorité de votre pays',
    contenu: (
      <>
        <p>{SOCIETE.nom} est établie au Maroc : ses traitements de données sont soumis à la loi marocaine n° 09-08 et au contrôle de la CNDP. Kaislo est utilisé dans plusieurs pays : nous appliquons les mêmes protections partout (finalités limitées, durée de conservation, sécurité, vos droits) et nous respectons la loi du pays du commerce lorsqu’elle prévoit davantage.</p>
        <table className="tableau-legal">
          <thead><tr><th>Pays</th><th>Loi</th><th>Autorité à qui vous adresser</th></tr></thead>
          <tbody>
            {PROTECTION_DONNEES.map((p) => (
              <tr key={p.pays}>
                <td>{p.pays}</td>
                <td>{p.loi}</td>
                <td>{p.autorite}{p.site ? <> — <a href={p.site} target="_blank" rel="noreferrer">{p.site.replace('https://www.', '')}</a></> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Autres pays (Mali, Bénin, Togo, Niger, Guinée, Cameroun, Gabon, Canada et tout autre pays) : la loi locale sur la protection des données et son autorité s’appliquent ; écrivez-nous à {mail} si vous ne trouvez pas laquelle saisir.</p>
        {SOCIETE.recepisseCndp ? <p>Déclaration à la CNDP : {SOCIETE.recepisseCndp}.</p> : null}
        <p>Ces informations sont données à titre d’orientation : les lois évoluent et seul le texte officiel de votre pays fait foi.</p>
      </>
    ),
  },
  {
    id: 'securite',
    titre: 'Sécurité',
    contenu: (
      <p>Nous protégeons vos données par des mesures techniques et organisationnelles adaptées, décrites sur la page <Link href="/securite/">Sécurité</Link>. En cas de violation de données susceptible de vous toucher, nous vous prévenons dans les meilleurs délais.</p>
    ),
  },
  {
    id: 'demo',
    titre: 'Version de démonstration',
    contenu: (
      <p>Dans la démo en ligne, toutes les données restent <b>dans votre navigateur</b> (aucun envoi vers nos serveurs). Elles disparaissent si vous effacez les données du site. N’y saisissez pas de vraies données de clients.</p>
    ),
  },
  {
    id: 'mineurs',
    titre: 'Mineurs',
    contenu: <p>Kaislo est un outil professionnel destiné aux personnes majeures. Nous ne collectons pas sciemment de données sur des mineurs pour notre propre compte.</p>,
  },
  {
    id: 'changements',
    titre: 'Modifications',
    contenu: <p>Nous pouvons mettre à jour cette politique. La date en haut de page indique la dernière version ; les changements importants sont annoncés dans l’application.</p>,
  },
];

export default function Page() {
  return (
    <PageLegale
      titre="Confidentialité"
      intro="Quelles données Kaislo utilise, pourquoi, combien de temps, et comment exercer vos droits. Sans jargon."
      sections={SECTIONS}
    />
  );
}
