import { format } from 'date-fns';
// The square Halden mark (as in the navbar); haldenlogo_1.png is the same mark stretched sideways
import logo from '../../components/assets/halden-mark.png';

// Same company name as the printed leave form (pages/Leave/LeaveFormView.jsx)
export const COMPANY = 'Halden Nigeria Limited';

// Absolute, so it loads in the new window whatever URL the app is served from
const logoUrl = () => new URL(logo, window.location.href).href;

// The print window is a blank page with no icon of its own, so the browser shows whatever it has cached
// for the site's /favicon.ico (React's icon, for anyone who used the app before). Give it the Halden
// mark directly: its built URL changes with the file, so no browser has a stale copy.
const tabIcon = () => `<link rel="icon" type="image/png" href="${escapeHtml(logoUrl())}" />`;

// Item names and descriptions are typed by users and go into the print window as HTML.
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));

// "HSE_materials" -> "HSE Materials" (the table on screen shows the raw value)
export const categoryLabel = (category) =>
  String(category || '')
    .replace(/_/g, ' ')
    .replace(/(^|\s)\S/g, (l) => l.toUpperCase());

// Category first, then name, so items of one kind sit together on the paper
const byCategoryThenName = (a, b) =>
  categoryLabel(a.category).localeCompare(categoryLabel(b.category)) ||
  String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });

const STYLES = `
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; font-size: 12px; }
  .letterhead { display: flex; align-items: center; gap: 16px; padding-bottom: 10px; border-bottom: 2px solid #1f2937; }
  .letterhead img { height: 56px; width: 56px; }
  .company { font-size: 18px; font-weight: bold; margin: 0; }
  .title { font-size: 14px; margin: 2px 0 0; color: #374151; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 24px; margin: 12px 0; color: #374151; }
  .meta b { color: #111827; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; } /* headings repeat on every printed page */
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f3f4f6; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .desc { color: #6b7280; font-size: 11px; }
  tfoot td { font-weight: bold; background: #f9fafb; }
  .empty { padding: 24px; text-align: center; color: #6b7280; border: 1px dashed #d1d5db; }
  .footer { margin-top: 16px; font-size: 10px; color: #6b7280; text-align: center; }
`;

/**
 * Opens the print window. Call this directly inside the click handler, before any await:
 * browsers only allow pop-ups opened during the click itself. Shows "Preparing…" until
 * writeStockReport fills it in. Returns null when the pop-up was blocked.
 */
export function openPrintWindow() {
  const win = window.open('', '_blank');
  if (!win) return null;
  win.document.write(
    `<!DOCTYPE html><html><head><title>Preparing stock report…</title>${tabIcon()}</head>` +
    '<body><p style="font-family:Arial,sans-serif;padding:40px;text-align:center">' +
    'Preparing the stock report…</p></body></html>'
  );
  win.document.close();
  return win;
}

/**
 * Writes the stock report into a window from openPrintWindow, waits for the logo to load
 * (so it is never missing from the paper), then opens the print dialog. The window closes
 * itself once printing is done or cancelled.
 *
 * @param {Window} win
 * @param {object}   report
 * @param {Array}    report.items       inventory items: { name, description, sku, category, quantity }
 * @param {string}   report.department  e.g. "HSE_dep"
 * @param {string}   report.category    the category filter, or "All"
 * @param {string}   [report.search]    the search box text, if any
 * @param {string}   [report.printedBy] name of the person printing
 * @param {Date}     [report.printedAt]
 * @returns {Promise<void>} resolves once the print dialog has been opened
 */
export async function writeStockReport(win, { items = [], department, category, search, printedBy, printedAt = new Date() }) {
  const sorted = [...items].sort(byCategoryThenName);
  const totalUnits = sorted.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const printed = format(printedAt, 'dd MMM yyyy, HH:mm');

  const rows = sorted.map((item, index) => `
      <tr>
        <td class="num">${index + 1}</td>
        <td>${escapeHtml(item.name)}${item.description ? `<div class="desc">${escapeHtml(item.description)}</div>` : ''}</td>
        <td>${escapeHtml(item.sku)}</td>
        <td>${escapeHtml(categoryLabel(item.category))}</td>
        <td class="num">${escapeHtml((Number(item.quantity) || 0).toLocaleString())}</td>
      </tr>`).join('');

  const table = sorted.length === 0
    ? '<div class="empty">No items match these filters.</div>'
    : `
      <table>
        <thead>
          <tr><th class="num">#</th><th>Item</th><th>SKU</th><th>Category</th><th class="num">Quantity</th></tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr>
            <td colspan="4">${sorted.length.toLocaleString()} item${sorted.length === 1 ? '' : 's'}</td>
            <td class="num">${totalUnits.toLocaleString()}</td>
          </tr>
        </tfoot>
      </table>`;

  win.document.open();
  win.document.write(`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Inventory Stock Report – ${escapeHtml(COMPANY)}</title>
        ${tabIcon()}
        <style>${STYLES}</style>
      </head>
      <body>
        <header class="letterhead">
          <img id="company-logo" src="${escapeHtml(logoUrl())}" alt="${escapeHtml(COMPANY)} logo" />
          <div>
            <p class="company">${escapeHtml(COMPANY)}</p>
            <p class="title">Inventory Stock Report</p>
          </div>
        </header>
        <div class="meta">
          <span><b>Department:</b> ${escapeHtml(department || '—')}</span>
          <span><b>Category:</b> ${escapeHtml(category && category !== 'All' ? categoryLabel(category) : 'All categories')}</span>
          ${search ? `<span><b>Search:</b> “${escapeHtml(search)}”</span>` : ''}
          <span><b>Printed:</b> ${escapeHtml(printed)}${printedBy ? ` by ${escapeHtml(printedBy)}` : ''}</span>
        </div>
        ${table}
        <p class="footer">${escapeHtml(COMPANY)} · Inventory Stock Report · ${escapeHtml(printed)}</p>
      </body>
    </html>`);
  win.document.close();

  const img = win.document.getElementById('company-logo');
  if (img && !img.complete) {
    await new Promise((resolve) => {
      img.onload = resolve;
      img.onerror = resolve; // print without the logo rather than not at all
      setTimeout(resolve, 3000);
    });
  }

  win.addEventListener?.('afterprint', () => win.close());
  win.focus();
  win.print();
}
