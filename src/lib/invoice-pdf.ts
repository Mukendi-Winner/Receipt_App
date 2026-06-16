import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import {
  type Company,
  type Invoice,
  formatCdf,
  formatUsd,
  invoiceTotalCdf,
  invoiceTotalUsd,
  statusLabel,
} from './invoice-data';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function buildInvoiceHtml(company: Company, invoice: Invoice) {
  const rows = invoice.items
    .map((item, index) => {
      const total = item.quantity * item.unitPriceCdf;
      return `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(item.description || 'Article')}</td>
          <td>${escapeHtml(item.unit || '-')}</td>
          <td class="right">${item.quantity}</td>
          <td class="right">${formatCdf(item.unitPriceCdf)}</td>
          <td class="right">${formatCdf(total)}</td>
        </tr>`;
    })
    .join('');

  const totalCdf = invoiceTotalCdf(invoice.items);
  const totalUsd = invoiceTotalUsd(invoice.items, invoice.exchangeRate);
  const isGrid = invoice.format === 'grille';

  return `
    <!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Arial, sans-serif; color: #17211f; margin: 36px; }
          .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
          .brand { display: flex; gap: 14px; align-items: center; }
          .logo { width: 68px; height: 68px; object-fit: contain; border: 1px solid #d8e0dd; }
          h1 { margin: 0; font-size: 30px; letter-spacing: 0; }
          h2 { margin: 0 0 8px; font-size: 16px; }
          p { margin: 3px 0; font-size: 12px; line-height: 1.4; }
          .meta { text-align: right; border: 1px solid #d8e0dd; padding: 12px; min-width: 190px; }
          .band { margin: 28px 0 18px; padding: 14px; background: #f0f6f2; display: flex; justify-content: space-between; }
          .box { border: 1px solid #d8e0dd; padding: 12px; width: 46%; }
          table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 12px; }
          th { background: #183d36; color: white; padding: 9px; text-align: left; }
          td { padding: 9px; border-bottom: 1px solid #d8e0dd; }
          .grid td { border: 1px solid #cbd8d3; }
          .right { text-align: right; }
          .totals { margin-left: auto; margin-top: 18px; width: 280px; border: 1px solid #d8e0dd; }
          .total-row { display: flex; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid #d8e0dd; }
          .total-row:last-child { border-bottom: 0; background: #183d36; color: white; font-weight: bold; }
          .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 36px; }
          .stamp { width: 130px; max-height: 90px; object-fit: contain; }
          .muted { color: #65726e; }
        </style>
      </head>
      <body>
        <section class="top">
          <div class="brand">
            ${company.logoDataUri ? `<img class="logo" src="${company.logoDataUri}" />` : ''}
            <div>
              <h1>${escapeHtml(company.name || 'Entreprise')}</h1>
              <p>${escapeHtml(company.address)}</p>
              <p>${escapeHtml(company.phone)} ${company.email ? `- ${escapeHtml(company.email)}` : ''}</p>
              <p>RCCM: ${escapeHtml(company.rccm || '-')} | Impot: ${escapeHtml(company.taxNumber || '-')}</p>
            </div>
          </div>
          <div class="meta">
            <h2>Facture ${escapeHtml(invoice.number)}</h2>
            <p>Emission: ${escapeHtml(invoice.issuedAt)}</p>
            <p>Statut: ${statusLabel(invoice.status)}</p>
          </div>
        </section>

        <section class="band">
          <div class="box">
            <h2>Facture a</h2>
            <p>${escapeHtml(invoice.client.name || invoice.client.companyName || 'Client')}</p>
            <p>${escapeHtml(invoice.client.phone || '-')}</p>
          </div>
          <div class="box">
            <h2>Conditions</h2>
            <p>Taux utilise: 1 USD = ${formatCdf(invoice.exchangeRate)}</p>
          </div>
        </section>

        <table class="${isGrid ? 'grid' : ''}">
          <thead>
            <tr>
              <th>#</th>
              <th>Description</th>
              <th>Unite</th>
              <th class="right">Qte</th>
              <th class="right">Prix unitaire</th>
              <th class="right">Total</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <section class="totals">
          <div class="total-row"><span>Total CDF</span><span>${formatCdf(totalCdf)}</span></div>
          <div class="total-row"><span>Total USD</span><span>${formatUsd(totalUsd)}</span></div>
        </section>

        <section class="footer">
          <div>
            <h2>Notes</h2>
            <p class="muted">${escapeHtml(invoice.notes || 'Merci pour votre confiance.')}</p>
          </div>
          <div>
            ${company.stampDataUri ? `<img class="stamp" src="${company.stampDataUri}" />` : ''}
            <p>Signature / cachet</p>
          </div>
        </section>
      </body>
    </html>`;
}

export async function printOrShareInvoice(company: Company, invoice: Invoice) {
  const html = buildInvoiceHtml(company, invoice);
  const result = await Print.printToFileAsync({ html, base64: false });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Partager ${invoice.number}`,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}
