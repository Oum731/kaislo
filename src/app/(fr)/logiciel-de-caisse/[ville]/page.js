// ------------------------------------------------------------
// PAGE LOCALE : « Logiciel de caisse à Casablanca » (contenu réel de la ville + vraies données du pays : devise, modes de paiement, prix)
// ------------------------------------------------------------
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EnTeteSite, PiedSite, Hero, ListeFonctions, Faq, AppelFinal, DonneesLogiciel, LIEN_DEMO_RESTO } from '@/components/site/Site';
import { VILLES_SEO, lienVille } from '@/lib/villes-seo';
import { PAYS_SEO, lienPays } from '@/lib/pays-seo';
import { PAYS } from '@/lib/donnees/modeles';
import { FORMULES } from '@/lib/donnees/tarifs';
import { TYPES_RESTAURATION } from '@/lib/donnees/restauration';
import { COMMISSION, tauxAccueil, tauxDirect } from '@/lib/donnees/commission';
import { formatPrix } from '@/lib/utils/format';
import { metaPage, JsonLd, filAriane } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => VILLES_SEO.map((v) => ({ ville: v.slug }));

function donnees(slug) {
  const v = VILLES_SEO.find((x) => x.slug === slug);
  if (!v) return null;
  const pays = PAYS.find((p) => p.id === v.pays);
  const seoPays = PAYS_SEO.find((p) => p.id === v.pays);
  return { v, pays, seoPays, aPartirDe: Math.min(...FORMULES.map((f) => f.prix[pays.devise])) };
}

export async function generateMetadata({ params }) {
  const d = donnees((await params).ville);
  if (!d) return {};
  return metaPage({ title: d.v.titre, description: d.v.description, alternates: { canonical: lienVille(d.v) } });
}

export default async function PageVille({ params }) {
  const d = donnees((await params).ville);
  if (!d) notFound();
  const { v, pays, seoPays, aPartirDe } = d;
  const prix = `${formatPrix(aPartirDe, pays.devise)} par mois`;
  const prixFormules = FORMULES.filter((f) => f.types.some((t) => !TYPES_RESTAURATION.includes(t))).map((f) => `${f.id === 'maquis' ? 'Boulangerie' : f.nom} : ${formatPrix(f.prix[pays.devise], pays.devise)}`).join(' ; ') + ` (restaurants, cafés et bars : pas d’abonnement, ${tauxAccueil} % sur les commandes trouvées grâce à Kaislo et ${tauxDirect} % sur celles de vos clients directs)`;
  const lieu = `${v.prep} ${v.nom}`;
  const faq = [
    [`Quel logiciel de caisse choisir ${lieu} ?`, `Choisissez un outil qui marche sur le téléphone ou la tablette que vous avez déjà, qui continue sans internet et qui gère vos commandes en ligne. Kaislo réunit ces points. Pour un restaurant ou un café : pas d’abonnement, vous payez seulement un pourcentage sur les commandes en ligne (${tauxAccueil} % pour les clients venus de Kaislo, ${tauxDirect} % pour les vôtres), et rien les ${COMMISSION.joursSansCommission} premiers jours.`],
    [`Combien coûte un logiciel de caisse ${lieu} ?`, `Pour un restaurant ou un café, il n’y a pas d’abonnement : la caisse, les tables et le stock sont sans frais, et Kaislo prélève seulement ${tauxAccueil} % sur les commandes en ligne trouvées grâce à Kaislo et ${tauxDirect} % sur celles de vos propres clients (lien direct, code QR), hors frais de livraison, sans rien payer les ${COMMISSION.joursSansCommission} premiers jours. Pour les autres commerces, abonnement selon le métier : ${prixFormules}.`],
    [`Kaislo fonctionne-t-il sans internet ${lieu} ?`, 'Oui. Vous continuez à vendre même quand la connexion coupe : les ventes sont gardées dans l’appareil et envoyées dès que le réseau revient.'],
    ['Mes clients peuvent-ils commander en ligne ?', 'Oui. Votre boutique Kaislo a un lien et un code QR à partager par WhatsApp ou à coller en vitrine. Le client choisit ses plats ou ses articles, vous recevez la commande tout de suite et la faites avancer étape par étape jusqu’à la livraison ou au retrait.'],
    ['Kaislo encaisse-t-il l’argent de mes clients ?', 'Non, jamais. Vos clients vous paient comme d’habitude (espèces ou carte). Kaislo note les ventes, suit le stock et prépare vos comptes du soir.'],
    ['Kaislo remplace-t-il mon comptable ?', v.avertissement],
  ];
  return (
    <div className="site">
      <EnTeteSite />
      <main>
        <Hero titre={v.h1} chapo={v.chapo} lienDemo={LIEN_DEMO_RESTO} garanties={v.garanties}
          capture={{ src: '/captures/vente-ordi.webp', alt: 'Écran de vente Kaislo, prix en dirhams' }}
          captureMobile={{ src: '/captures/vente-mobile.webp', alt: 'Écran de vente Kaislo sur téléphone' }} />
        <section className="section">
          <div className="site-largeur">
            <span className="etiquette">{v.quartiers.join(' · ')}</span>
            <h2>Pensé pour les commerces de {v.nom}.</h2>
            <ListeFonctions fonctions={v.points} />
          </div>
        </section>
        <section className="section claire">
          <div className="site-largeur">
            <span className="etiquette">Tarifs {lieu}</span>
            <h2>Restaurants et cafés : pas d’abonnement.</h2>
            <p className="chapo">Vous payez seulement quand vous vendez : {tauxAccueil} % sur les commandes trouvées grâce à Kaislo, {tauxDirect} % sur celles de vos propres clients (lien direct, code QR), hors frais de livraison, et rien pendant les {COMMISSION.joursSansCommission} premiers jours. La caisse, le stock et les tables sont sans frais. Autres commerces : abonnement à partir de {prix}. <Link href="/tarifs/">Voir tous les tarifs</Link>.</p>
            <p className="petit muet" style={{ marginTop: 12 }}>{v.avertissement}</p>
          </div>
        </section>
        <section className="section">
          <div className="site-largeur">
            <span className="etiquette">Pour aller plus loin</span>
            <h2>Kaislo au Maroc.</h2>
            <ul className="guide-liens">
              {seoPays && <li><Link href={lienPays(seoPays)}>Logiciel de gestion de commerce au Maroc</Link></li>}
              <li><Link href="/logiciel-de-caisse/">Logiciel de caisse : toutes les fonctions</Link></li>
              <li><Link href="/guides/">Tous les guides</Link></li>
            </ul>
          </div>
        </section>
        <section className="section claire" id="questions">
          <div className="site-largeur">
            <span className="etiquette">Questions fréquentes</span>
            <h2>Kaislo {lieu} : vos questions.</h2>
            <Faq questions={faq} />
          </div>
        </section>
        <AppelFinal titre={`Essayez Kaislo ${lieu}.`} texte="Créez votre commerce en deux minutes, ou testez la démo avec un restaurant déjà rempli." lienDemo={LIEN_DEMO_RESTO} />
      </main>
      <PiedSite />
      <DonneesLogiciel description={`Logiciel de caisse et de commandes en ligne pour les restaurants et commerces ${lieu} : ventes, stock, livraison, comptes du soir en dirhams.`} />
      <JsonLd donnees={filAriane([['Accueil', '/'], ['Logiciel de caisse', '/logiciel-de-caisse/'], [`Kaislo ${lieu}`, lienVille(v)]])} />
    </div>
  );
}
