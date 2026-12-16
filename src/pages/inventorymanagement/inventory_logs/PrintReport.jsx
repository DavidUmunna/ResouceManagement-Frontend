import { format } from "date-fns";

// Text typed by users goes into the print window as HTML, so escape it.
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : format(date, 'MMM dd, yyyy HH:mm');
};

const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '');

// Opens a print-ready report of the given logs. Call it from a click
// handler; it is not a component.
export default function printReport(logs = []) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert("Your browser blocked the report window. Allow pop-ups for this site and try again.");
    return;
  }

  const rows = logs.map((log) => `
    <tr>
      <td>${escapeHtml(formatDate(log.createdAt))}</td>
      <td>${escapeHtml(log.Staff_Name)}</td>
      <td>${escapeHtml(log.Department || 'N/A')}</td>
      <td>${escapeHtml(log.inventory_item)}</td>
      <td>${escapeHtml(log.quantity)}</td>
      <td>${escapeHtml(log.purpose || 'N/A')}</td>
      <td class="status-${escapeHtml(log.status)}">${escapeHtml(capitalize(log.status))}</td>
      <td>${escapeHtml(log.category || 'N/A')}</td>
    </tr>`).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Inventory Logs Report</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          h1 { color: #333; text-align: center; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f2f2f2; }
          .status-pending { color: #FF9800; font-weight: bold; }
          .status-completed { color: #16a34a; font-weight: bold; }
          .status-returned { color: #2563eb; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>Inventory Logs Report</h1>
        <p>Generated on: ${format(new Date(), 'MMMM dd, yyyy HH:mm')}</p>
        <table>
          <thead>
            <tr>
              <th>Date/Time</th><th>Person</th><th>Department</th><th>Item</th>
              <th>Quantity</th><th>Purpose</th><th>Status</th><th>Category</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  // Give the new window a moment to lay out before printing.
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 300);
}
