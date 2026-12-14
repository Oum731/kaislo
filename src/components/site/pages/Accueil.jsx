// ------------------------------------------------------------
// ACCUEIL DU SITE (côté client) : les produits et les boutiques autour du client, par proximité.
// Pas de page ni de lien propre à chaque boutique. Deux boutons seulement, pour les vendeurs et les livreurs.
// La présentation de Kaislo pour les commerçants est sur /vendeurs/ ; les tutoriels et guides n'existent que de ce côté.
// ------------------------------------------------------------
import { metaPage } from '@/lib/seo';
import { tr, choisirLangue } from '@/lib/i18n';
import { alternates, lien } from '@/lib/site-routes';
import Link from 'next/link';
import Decouverte from '@/components/site/Decouverte';
import { EnTeteDecouverte, PiedSite } from '@/components/site/Site';

export function meta(lang) {
  choisirLangue(lang);
  return metaPage({
    title: lang === 'en' || lang === 'ar' ? { absolute: tr('Kaislo — Boutiques et produits près de chez vous') } : tr('Kaislo — Boutiques et produits près de chez vous'),
    description: tr('Trouvez les produits et les boutiques de votre quartier, de la plus proche à la plus lointaine, et commandez directement.'),
    alternates: { ...alternates('/', lang), ...(lang === 'fr' ? { types: { 'text/markdown': '/accueil.md' } } : {}) }, // version Markdown pour les agents
    langue: lang,
  });
}

export default function Accueil({ lang }) {
  choisirLangue(lang);
  return (
    <div className="site">
      <EnTeteDecouverte lang={lang} accueil />
      <main>
        <section className="section decouverte-section">
          <div className="site-largeur">
            <h1 className="acc-h1">{tr('Kaislo : boutiques et produits près de chez vous')}</h1>
            <Decouverte />
            <section className="acc-apropos" aria-labelledby="acc-apropos-titre">
            <div className="decouverte-texte" style={{ maxWidth: 720, margin: '14px auto 0' }}>
              <h2 id="acc-apropos-titre">{tr('Comment trouver les boutiques et produits près de chez vous')}</h2>
              <p>{tr('Kaislo classe les boutiques de votre quartier de la plus proche à la plus lointaine. Autorisez votre position, ou choisissez votre ville, et vous voyez tout de suite ce qui se vend autour de vous : épiceries, boulangeries, restaurants, boutiques de vêtements, de téléphones, de cosmétiques et bien d’autres.')}</p>
              <p>{tr('Chaque boutique est tenue par un commerçant indépendant. Vous consultez ses produits et ses prix, puis vous commandez directement auprès d’elle, en retrait en boutique ou en livraison quand elle la propose. Le commerçant confirme sa disponibilité et vous suivez l’état de votre commande.')}</p>
              <p>{tr('Vous êtes commerçant ? Kaislo est aussi une caisse et une gestion de stock qui marchent sans internet, sur un simple téléphone. Découvrez la présentation pour les vendeurs, ou devenez livreur pour gagner de l’argent près de chez vous.')}</p>
              <h2>{tr('Que trouve-t-on sur Kaislo ?')}</h2>
              <p>{tr("Des plats cuisinés, des produits d’épicerie, du pain frais, des vêtements, des téléphones, des produits de beauté et bien d’autres articles vendus par des commerçants de votre ville. Chaque boutique publie ses articles avec leur prix, et vous comparez avant de choisir. Vous pouvez chercher un produit précis, comme un plat ou une marque, et voir quelles boutiques le proposent près de vous.")}</p>
              <h2>{tr('Comment commander ?')}</h2>
              <p>{tr("Choisissez une boutique, ajoutez des articles à votre panier, puis envoyez votre commande. Le commerçant la reçoit tout de suite, confirme qu’il a les articles et prépare votre commande. Vous suivez chaque étape depuis votre téléphone, de la préparation jusqu’à la remise. Vous pouvez créer un compte client pour retrouver vos commandes, vos adresses et vos boutiques préférées.")}</p>
              <h2>{tr('Retrait en boutique ou livraison')}</h2>
              <p>{tr("Selon la boutique, vous récupérez votre commande sur place ou vous la recevez chez vous par un livreur. Le prix de la livraison et le moyen de paiement sont indiqués avant que vous validiez. Le suivi de la commande vous montre où elle en est, et vous pouvez noter la boutique et le livreur une fois la commande reçue.")}</p>
              <h2>{tr('Une application pour les commerçants et les livreurs')}</h2>
              <p>{tr("Kaislo aide aussi les commerçants à tenir leur caisse, leurs ventes et leur stock, même sans connexion internet, depuis un simple téléphone. Les boutiques peuvent ensuite recevoir des commandes en ligne et les préparer. Les livreurs indépendants s’inscrivent gratuitement et choisissent les courses près d’eux.")}</p>
              <h2>{tr('Pour les commerçants et les livreurs')}</h2>
              <ul className="acc-liens-seo">
                <li><Link href={lien('/vendeurs/')}>{tr('Kaislo pour les vendeurs : caisse et stock sans internet')}</Link></li>
                <li><Link href={lien('/livreurs/')}>{tr('Livrer avec Kaislo et gagner de l\'argent')}</Link></li>
                <li><Link href={lien('/tarifs/')}>{tr('Voir les tarifs Kaislo')}</Link></li>
                <li><Link href={lien('/guides/')}>{tr('Guides pour bien gérer son commerce')}</Link></li>
                <li><Link href={lien('/tutoriels/')}>{tr('Tutoriels pas à pas')}</Link></li>
                <li><Link href="/a-propos/">{tr('Qui sommes-nous ?')}</Link></li>
              </ul>
              <h2>{tr('Kaislo pour votre activité')}</h2>
              <ul className="acc-liens-seo">
                <li><Link href={lien('/gestion-restaurant/')}>{tr('Logiciel de gestion pour restaurant')}</Link></li>
                <li><Link href={lien('/gestion-epicerie/')}>{tr('Logiciel de gestion pour épicerie')}</Link></li>
                <li><Link href={lien('/gestion-boulangerie/')}>{tr('Logiciel de gestion pour boulangerie')}</Link></li>
                <li><Link href={lien('/gestion-boutique/')}>{tr('Logiciel de gestion pour boutique')}</Link></li>
                <li><Link href={lien('/logiciel-de-caisse/')}>{tr('Logiciel de caisse : toutes les fonctions')}</Link></li>
                <li><Link href="/logiciel-de-caisse/casablanca/">{tr('Logiciel de caisse à Casablanca')}</Link></li>
              </ul>
              <h2>{tr('Questions fréquentes')}</h2>
              <p>{tr("Kaislo est-il gratuit pour les clients ? Oui, consulter les boutiques et passer commande ne coûte rien de plus que le prix des articles et, le cas échéant, la livraison. Qui est responsable de ma commande ? La boutique prépare et vend les articles : Kaislo met en relation et n’encaisse aucun paiement à la place du commerçant. Que faire si un article manque ? Contactez la boutique depuis le suivi de commande pour convenir d’un remplacement ou d’un remboursement.")}</p>
            </div>
            </section>
            <nav className="acc-partage" aria-label={tr('Partager Kaislo')}>
              <b>{tr('Partager Kaislo')}</b>
              <a href={'https://wa.me/?text=' + encodeURIComponent('Kaislo : https://kaislo.com/')} target="_blank" rel="noopener noreferrer">Partager sur WhatsApp</a>
              <a href={'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent('https://kaislo.com/')} target="_blank" rel="noopener noreferrer">Partager sur Facebook</a>
              <a href={'https://twitter.com/intent/tweet?url=' + encodeURIComponent('https://kaislo.com/') + '&text=' + encodeURIComponent('Kaislo')} target="_blank" rel="noopener noreferrer">Partager sur X</a>
            </nav>
            <p className="tres-petit muet annuaire-avertissement">{tr('Les boutiques sont tenues par des commerçants indépendants. Kaislo est un outil qui relie les boutiques et leurs clients : il n’est pas le vendeur et n’encaisse aucun paiement. Confirmez le prix et la disponibilité avec la boutique.')}</p>
          </div>
        </section>
      </main>
      <PiedSite cote="client" />
    </div>
  );
}
