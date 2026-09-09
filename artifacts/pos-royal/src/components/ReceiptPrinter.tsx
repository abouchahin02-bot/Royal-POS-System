import type { Receipt, AppSettings } from "../types";

interface ReceiptPrinterProps {
  receipt: Receipt;
  settings: AppSettings;
}

/** Generates the thermal receipt HTML string (RTL Arabic, ~58mm width) */
function buildReceiptHTML(receipt: Receipt, settings: AppSettings): string {
  const paperWidth = settings.printer?.paperWidth ?? "58mm";
  const paperCssWidth = paperWidth === "80mm" ? "384px" : paperWidth === "A4" ? "100%" : "280px";
  const pageSize = paperWidth === "A4" ? "A4" : `${paperWidth} auto`;
  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleString("ar-EG", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const rows = receipt.items
    .map(
      (item) => `
    <tr>
      <td style="text-align:right;padding:2px 0;">${item.name}</td>
      <td style="text-align:center;padding:2px 4px;">${item.qty}</td>
      <td style="text-align:left;padding:2px 0;">${(item.price * item.qty).toFixed(2)}</td>
    </tr>`
    )
    .join("");

  const subtotal = receipt.items.reduce((s, i) => s + i.price * i.qty, 0);

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8"/>
  <title>فاتورة</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Courier New', monospace;
      font-size: 12px;
      color: #000;
      background: #fff;
      width: ${paperCssWidth};
      margin: 0 auto;
      padding: 8px 4px;
    }
    @page { size: ${pageSize}; margin: 0; }
    .store-name {
      font-size: 18px;
      font-weight: bold;
      text-align: center;
      margin-bottom: 4px;
      letter-spacing: 1px;
    }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .divider-solid { border-top: 2px solid #000; margin: 6px 0; }
    .center { text-align: center; }
    .left { text-align: left; }
    .right { text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    thead th { font-weight: bold; border-bottom: 1px solid #000; padding: 3px 0; font-size: 11px; }
    .total-row td { font-weight: bold; font-size: 14px; border-top: 1px dashed #000; padding-top: 4px; }
    .row-label { text-align: right; }
    .row-val { text-align: left; }
    .meta { font-size: 10px; color: #333; }
    .footer { margin-top: 10px; text-align: center; font-size: 10px; }
  </style>
</head>
<body>
  <p class="store-name">${settings.storeName}</p>
  <p class="center meta">${formatDate(receipt.createdAt)}</p>
  <p class="center meta">رقم الفاتورة: ${receipt.id.slice(-8).toUpperCase()}</p>
  ${receipt.customerName ? `<p class="center meta">العميل: ${receipt.customerName}</p>` : ""}

  <div class="divider-solid"></div>

  <table>
    <thead>
      <tr>
        <th style="text-align:right">الصنف</th>
        <th style="text-align:center">كمية</th>
        <th style="text-align:left">المبلغ</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="divider"></div>

  <table>
    <tr>
      <td class="row-label">المجموع الفرعي</td>
      <td class="row-val">${subtotal.toFixed(2)} ${settings.currency}</td>
    </tr>
    ${
      receipt.discount > 0
        ? `<tr>
        <td class="row-label">الخصم</td>
        <td class="row-val">- ${receipt.discount.toFixed(2)} ${settings.currency}</td>
      </tr>`
        : ""
    }
    <tr class="total-row">
      <td class="row-label">الإجمالي</td>
      <td class="row-val">${receipt.total.toFixed(2)} ${settings.currency}</td>
    </tr>
  </table>

  ${
    receipt.paymentMethod
      ? `<div class="divider"></div>
  <table>
    <tr>
      <td class="row-label">طريقة الدفع</td>
      <td class="row-val">${
        receipt.paymentMethod === "cash"
          ? "نقداً"
          : receipt.paymentMethod === "credit"
            ? "دين"
            : "دفع جزئي"
      }</td>
    </tr>
    ${
      receipt.paidAmount !== undefined
        ? `<tr>
      <td class="row-label">المدفوع</td>
      <td class="row-val">${receipt.paidAmount.toFixed(2)} ${settings.currency}</td>
    </tr>`
        : ""
    }
    ${
      receipt.remainingAmount !== undefined && receipt.remainingAmount > 0
        ? `<tr>
      <td class="row-label">المتبقي</td>
      <td class="row-val">${receipt.remainingAmount.toFixed(2)} ${settings.currency}</td>
    </tr>`
        : ""
    }
  </table>
  ${
    receipt.debtorName
      ? `<p class="center meta" style="margin-top:4px">المدين: ${receipt.debtorName}</p>`
      : ""
  }`
      : ""
  }

  <div class="divider-solid"></div>

  <p class="footer">شكراً لزيارتكم</p>
  <p class="footer" style="margin-top:4px">*** ${settings.storeName} ***</p>

  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;
}

/** Builds a plain-text receipt string suitable for copying */
export function buildReceiptText(receipt: Receipt, settings: AppSettings): string {
  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleString("ar-EG", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  const line = "─".repeat(28);
  const subtotal = receipt.items.reduce((s, i) => s + i.price * i.qty, 0);
  const rows = receipt.items
    .map((item) => `${item.name}\n  ${item.qty} × ${item.price.toFixed(2)} = ${(item.qty * item.price).toFixed(2)} ${settings.currency}`)
    .join("\n");
  return [
    `🏪 ${settings.storeName}`,
    `📅 ${formatDate(receipt.createdAt)}`,
    `🔖 رقم الفاتورة: ${receipt.id.slice(-8).toUpperCase()}`,
    receipt.customerName ? `👤 العميل: ${receipt.customerName}` : "",
    receipt.debtorName ? `👤 المدين: ${receipt.debtorName}` : "",
    receipt.paymentMethod === "credit"
      ? `طريقة الدفع: دين | المدفوع: ${(receipt.paidAmount ?? 0).toFixed(2)} | المتبقي: ${(receipt.remainingAmount ?? 0).toFixed(2)}`
      : receipt.paymentMethod === "partial"
        ? `طريقة الدفع: دفع جزئي | المدفوع: ${(receipt.paidAmount ?? 0).toFixed(2)} | المتبقي: ${(receipt.remainingAmount ?? 0).toFixed(2)}`
        : receipt.paymentMethod === "cash"
          ? `طريقة الدفع: نقداً`
          : "",
    line,
    rows,
    line,
    receipt.discount > 0 ? `المجموع الفرعي: ${subtotal.toFixed(2)} ${settings.currency}` : "",
    receipt.discount > 0 ? `الخصم: -${receipt.discount.toFixed(2)} ${settings.currency}` : "",
    `💰 الإجمالي: ${receipt.total.toFixed(2)} ${settings.currency}`,
    line,
    "شكراً لزيارتكم 🙏",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Opens a print popup with a thermal receipt */
export function printReceipt(receipt: Receipt, settings: AppSettings) {
  const html = buildReceiptHTML(receipt, settings);
  const win = window.open("", "_blank", "width=320,height=600");
  if (!win) {
    alert("يرجى السماح بالنوافذ المنبثقة لطباعة الفاتورة");
    return;
  }
  win.document.write(html);
  win.document.close();
}

export default function ReceiptPrinter({ receipt, settings }: ReceiptPrinterProps) {
  return null; // utility component — use printReceipt() directly
}
