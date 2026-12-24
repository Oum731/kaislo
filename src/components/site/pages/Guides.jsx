// ------------------------------------------------------------
// GUIDES PRATIQUES : page d'index (/guides/) et page d'un guide (/guides/<titre>/).
// Contenu : src/lib/guides.js (français et anglais). Données structurées Article + FAQ + fil d'Ariane.
// ------------------------------------------------------------
import Link from 'next/link';
import { EnTeteSite, PiedSite, Faq, AppelFinal, LIEN_DEMO_EPICERIE } from '@/components/site/Site';
import { metaPage, JsonLd, filAriane } from '@/lib/seo';
import { SITE_URL, SITE_NOM, chemin } from '@/config';
import { GUIDES, MODELES, DATE_GUIDES, adresseGuide, guideParSlug } from '@/lib/guides';
import { tr, choisirLangue } from '@/lib/i18n';
import { alternates, lien } from '@/lib/site-routes';

export function metaIndex(lang) {
  choisirLangue(lang);
  return metaPage({
    title: tr('Guides pour commerçants : stock, marges, crédit, caisse'),
    description: tr('Guides pratiques et modèles Excel gratuits pour gérer votre commerce : inventaire, marge, crédit clients, clôture de caisse, pertes de stock, mobile money.'),
    alternates: alternates('/guides/', lang),
    langue: lang,
  });
}

export function metaGuide(lang, slug) {
  choisirLangue(lang);
  const g = guideParSlug(slug, lang);
  return metaPage({ title: g[lang].seo || g[lang].titre, description: g[lang].description, alternates: alternates(`/guides/${g.fr.slug}/`, lang), langue: lang });
}

export const slugsGuides = (lang) => GUIDES.map((g) => ({ slug: g[lang].slug }));

function CarteModele({ g, lang }) {
  const m = MODELES[g.modele][lang];
  return (
    <aside className="guide-modele">
      <div>
        <b>{m.nom}</b>
        <p className="petit muet">{tr('Fichier Excel prêt à remplir, avec les calculs déjà faits. Gratuit, sans inscription.')}</p>
      </div>
      <a className="btn" href={chemin('/modeles/' + m.fichier)} download>{tr('Télécharger le modèle')}</a>
    </aside>
  );
}

export function Guide({ lang, slug }) {
  choisirLangue(lang);
  const g = guideParSlug(slug, lang);
  const c = g[lang];
  const adresse = adresseGuide(g, lang);
  // À lire aussi : d'abord les guides du même métier, puis les autres
  // À lire aussi : d'abord les guides du même métier, puis les autres ; un guide de pays propose deux guides généraux et deux autres pays
  const generaux = GUIDES.filter((x) => !x.groupe);
  const pays = GUIDES.filter((x) => x.groupe === 'pays');
  // Voisins dans la liste (en tournant) : chaque guide est ainsi proposé par quatre autres, au lieu de toujours les quatre premiers
  const suivants = (liste) => { const i = liste.indexOf(g); return [...liste.slice(i + 1), ...liste.slice(0, Math.max(i, 0))].filter((x) => x !== g); };
  const caissePays = GUIDES.filter((x) => x.groupe === 'caisse-pays');
  const belgique = GUIDES.filter((x) => x.groupe === 'belgique');
  // Belgique : les guides belges et les guides de pays et de caisse de la Belgique se renvoient les uns aux autres
  const estBe = g.cle === 'pays-be' || g.cle === 'caisse-be';
  const autres = estBe
    ? [...belgique.slice(0, 3), GUIDES.find((x) => x.cle === (g.cle === 'pays-be' ? 'caisse-be' : 'pays-be'))]
    : g.groupe === 'belgique'
    ? [...suivants(belgique), ...['pays-be', 'caisse-be'].map((c) => GUIDES.find((x) => x.cle === c))].slice(0, 4)
    : g.groupe === 'pays'
    // guide de pays : deux guides généraux, le guide de caisse du même pays et un autre pays
    ? [...['mobile-money', 'cloture'].map((c) => GUIDES.find((x) => x.cle === c)), GUIDES.find((x) => x.cle === 'caisse-' + g.cle.slice(5)), ...suivants(pays).slice(0, 1)]
    : g.groupe === 'caisse-pays'
      // guide de caisse d'un pays : les deux guides de caisse généraux, le guide du même pays et un autre pays
      ? [...['caisse-gratuite', 'caisse-ou-application', 'pays-' + g.cle.slice(7)].map((c) => GUIDES.find((x) => x.cle === c)), ...suivants(caissePays).slice(0, 1)]
      : (() => { const voisins = suivants(generaux); return [...voisins.filter((x) => x.metier === g.metier), ...voisins.filter((x) => x.metier !== g.metier)].slice(0, 4); })();
  const donnees = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: c.titre, description: c.description, inLanguage: lang,
    datePublished: DATE_GUIDES, dateModified: DATE_GUIDES,
    image: SITE_URL + '/og-accueil.png',
    mainEntityOfPage: SITE_URL + adresse,
    author: { '@type': 'Organization', name: 'Amorac', url: 'https://amorac.com' },
    publisher: { '@type': 'Organization', name: SITE_NOM, url: SITE_URL, logo: { '@type': 'ImageObject', url: SITE_URL + '/icons/icone-512.png' } },
  };
  return (
    <div className="site">
      <EnTeteSite lang={lang} />
      <main>
        <article>
          <section className="tutos-tete">
            <div className="site-largeur guide-colonne">
              <nav className="fil" aria-label={tr('Fil d’Ariane')}>
                <Link href={lien('/')}>{tr('Accueil')}</Link> › <Link href={lien('/guides/')}>{tr('Guides')}</Link>
              </nav>
              <h1>{c.titre}</h1>
              <p className="chapo">{c.chapo}</p>
            </div>
          </section>
          <section className="section">
            <div className="site-largeur guide-colonne guide">
              <nav className="guide-sommaire" aria-label={tr('Sommaire')}>
                <b>{tr('Dans ce guide')}</b>
                <ol>{c.sections.map((s, i) => <li key={s.h}><a href={'#e' + (i + 1)}>{s.h}</a></li>)}</ol>
              </nav>
              {c.sections.map((s, i) => (
                <div key={s.h} id={'e' + (i + 1)} className="guide-etape">
                  <h2>{s.h}</h2>
                  {(s.p || []).map((p) => <p key={p}>{p}</p>)}
                  {s.l && <ul>{s.l.map((x) => <li key={x}>{x}</li>)}</ul>}
                  {i === 1 && <CarteModele g={g} lang={lang} />}
                </div>
              ))}
              <div className="guide-cta">
                <b>{tr('Gagnez du temps avec Kaislo')}</b>
                <p>{tr('Ventes, stock, crédit clients et comptes du soir au même endroit, sur téléphone ou ordinateur. Essai gratuit de 15 jours.')}</p>
                <div className="ligne" style={{ gap: 10, flexWrap: 'wrap' }}>
                  <Link prefetch={false} className="btn" href="/app/?inscription=1">{tr('Essai gratuit')}</Link>
                  <Link className="btn secondaire" href={lien(g.metier)}>{tr('Découvrir la gestion de stock et de ventes')}</Link>
                </div>
              </div>
            </div>
          </section>
          <section className="section claire">
            <div className="site-largeur guide-colonne">
              <span className="etiquette">{tr('Questions fréquentes')}</span>
              <h2>{c.titre}</h2>
              <Faq questions={c.faq} />
            </div>
          </section>
          <section className="section">
            <div className="site-largeur guide-colonne">
              <h2>{tr('À lire aussi')}</h2>
              <ul className="guide-liens">
                {autres.map((x) => <li key={x.cle}><Link href={adresseGuide(x, lang)}>{x[lang].titre}</Link></li>)}
                <li><Link href={lien('/tarifs/')}>{tr('Voir les tarifs de votre pays')}</Link></li>
              </ul>
            </div>
          </section>
        </article>
        <AppelFinal titre={tr('Gérez votre commerce plus simplement.')} texte={tr('Essayez la démo, ou créez votre commerce en quelques minutes.')} lienDemo={LIEN_DEMO_EPICERIE} />
      </main>
      <PiedSite />
      <JsonLd donnees={donnees} />
      <JsonLd donnees={filAriane([[tr('Accueil'), lien('/')], [tr('Guides'), lien('/guides/')], [c.court, adresse]])} />
    </div>
  );
}

export default function Guides({ lang }) {
  choisirLangue(lang);
  return (
    <div className="site">
      <EnTeteSite lang={lang} />
      <main>
        <section className="tutos-tete">
          <div className="site-largeur guide-colonne">
            <span className="etiquette">{tr('Guides')}</span>
            <h1>{tr('Guides pratiques pour gérer votre commerce')}</h1>
            <p className="chapo">{tr('Inventaire, marges, crédit clients, caisse du soir, pertes de stock, mobile money : des méthodes simples, avec des modèles Excel gratuits.')}</p>
          </div>
        </section>
        <section className="section">
          <div className="site-largeur">
            <div className="guide-grille">
              {GUIDES.filter((g) => !g.groupe).map((g) => (
                <Link key={g.cle} href={adresseGuide(g, lang)} className="guide-carte">
                  <b>{g[lang].titre}</b>
                  <span className="muet">{g[lang].description}</span>
                  <span className="guide-lire">{tr('Lire le guide')} →</span>
                </Link>
              ))}
            </div>
            <h2 id="belgique" style={{ margin: '48px 0 16px' }}>{tr('Guides pour la Belgique')}</h2>
            <p className="chapo">{tr('Logiciel de caisse gratuit, prix en euros, système de gestion de commerce et caisse enregistreuse certifiée : les questions des commerçants belges.')}</p>
            <div className="guide-grille" style={{ marginTop: 20 }}>
              {GUIDES.filter((g) => g.groupe === 'belgique').map((g) => (
                <Link key={g.cle} href={adresseGuide(g, lang)} className="guide-carte">
                  <b>{g[lang].titre}</b>
                  <span className="muet">{g[lang].description}</span>
                  <span className="guide-lire">{tr('Lire le guide')} →</span>
                </Link>
              ))}
            </div>
            <h2 id="pays" style={{ margin: '48px 0 16px' }}>{tr('Guides par pays')}</h2>
            <p className="chapo">{tr('Devise, moyens de paiement et suivi des ventes dans votre pays.')}</p>
            <div className="guide-grille" style={{ marginTop: 20 }}>
              {GUIDES.filter((g) => g.groupe === 'pays').map((g) => (
                <Link key={g.cle} href={adresseGuide(g, lang)} className="guide-carte">
                  <b>{g[lang].court}</b>
                  <span className="muet">{g[lang].description}</span>
                  <span className="guide-lire">{tr('Lire le guide')} →</span>
                </Link>
              ))}
            </div>
            <h2 id="caisse-pays" style={{ margin: '48px 0 16px' }}>{tr('Logiciel de caisse par pays')}</h2>
            <p className="chapo">{tr('Paiements à prendre en charge, fonctionnement sans internet et vérifications avant de choisir, dans votre pays.')}</p>
            <div className="guide-grille" style={{ marginTop: 20 }}>
              {GUIDES.filter((g) => g.groupe === 'caisse-pays').map((g) => (
                <Link key={g.cle} href={adresseGuide(g, lang)} className="guide-carte">
                  <b>{g[lang].court}</b>
                  <span className="muet">{g[lang].description}</span>
                  <span className="guide-lire">{tr('Lire le guide')} →</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section className="section claire" id="modeles">
          <div className="site-largeur guide-colonne">
            <span className="etiquette">{tr('Modèles Excel')}</span>
            <h2>{tr('Modèles Excel gratuits')}</h2>
            <p className="chapo">{tr('Deux fichiers prêts à remplir pour commencer aujourd’hui, sans inscription. Quand vous voudrez arrêter de tout recopier, Kaislo le fait pour vous.')}</p>
            {Object.keys(MODELES).map((k) => (
              <div key={k} className="guide-modele">
                <b>{MODELES[k][lang].nom}</b>
                <a className="btn" href={chemin('/modeles/' + MODELES[k][lang].fichier)} download>{tr('Télécharger le modèle')}</a>
              </div>
            ))}
          </div>
        </section>
        <AppelFinal titre={tr('Gérez votre commerce plus simplement.')} texte={tr('Essayez la démo, ou créez votre commerce en quelques minutes.')} lienDemo={LIEN_DEMO_EPICERIE} />
      </main>
      <PiedSite />
      <JsonLd donnees={filAriane([[tr('Accueil'), lien('/')], [tr('Guides'), lien('/guides/')]])} />
    </div>
  );
}
