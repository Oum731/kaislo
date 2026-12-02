// Classeur Excel de la comptabilité (récapitulatif de TVA, journaux des ventes et des achats, dépenses) : mêmes mises en forme que le rapport d'activité.
import { tr, localeIntl } from '../i18n/index.js';
import { versDateExcel, ecrireTableau, nomFeuille, mettreEnPage } from './rapport-excel.js';

const traduit = (t) => ({ ...t, titre: tr(t.titre), note: t.note ? tr(t.note) : undefined, colonnes: t.colonnes.map((c) => ({ ...c, titre: tr(c.titre) })) });

export async function octetsComptaExcel(compta) {
  const ExcelJS = (await import('exceljs')).default;
  const { meta, tableaux } = compta;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Kaislo';
  wb.created = versDateExcel(new Date());
  const noms = new Set();
  const titres = { recap: tr('TVA'), ventes: tr('Ventes'), achats: tr('Achats'), depenses: tr('Dépenses') };
  for (const brut of tableaux) {
    const t = traduit(brut);
    const f = wb.addWorksheet(nomFeuille(titres[t.id] || t.titre, noms));
    mettreEnPage(f, t.colonnes);
    let ligne = 1;
    if (t.id === 'recap') {
      f.getCell('A1').value = meta.commerce.nom + (meta.numeroTva ? ' — ' + tr('N° de TVA / identifiant fiscal : {0}', [meta.numeroTva]) : '');
      f.getCell('A1').font = { bold: true, size: 14 };
      f.getCell('A2').value = new Intl.DateTimeFormat(localeIntl(), { dateStyle: 'long' }).format(meta.debut) + ' → ' + new Intl.DateTimeFormat(localeIntl(), { dateStyle: 'long' }).format(new Date(meta.fin - 86400000)) + ' · ' + tr('Devise : {0}', [meta.devise]);
      f.getCell('A3').value = tr('Chiffres calculés par Kaislo à partir de vos ventes et de vos achats : à faire valider par votre comptable avant toute déclaration.');
      f.getCell('A3').font = { italic: true, size: 9, color: { argb: 'FF9A9A9A' } };
      ligne = 5;
    }
    const { entete, derniere } = ecrireTableau(f, t, ligne, meta.devise);
    if (t.id !== 'recap') {
      f.views = [{ state: 'frozen', ySplit: entete, xSplit: 0 }];
      if (t.lignes.length) f.autoFilter = { from: { row: entete, column: 1 }, to: { row: derniere, column: t.colonnes.length } };
    }
  }
  return wb.xlsx.writeBuffer();
}
