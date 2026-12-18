import type { Receipt, AppSettings } from "../types";
import { printInHiddenIframe, sendRawBytes } from "../services/printerService";
import { getReceiptNumber } from "../services/invoiceService";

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
  <p class="store-name">${receipt.storeName || settings.storeName}</p>
  ${(receipt.storePhone || settings.storePhone) ? `<p class="center meta">${receipt.storePhone || settings.storePhone}</p>` : ""}
  <p class="center meta">${formatDate(receipt.createdAt)}</p>
  <p class="center meta">رقم الفاتورة: ${getReceiptNumber(receipt)}</p>
  ${receipt.customerPhone ? `<p class="center meta">هاتف العميل: ${receipt.customerPhone}</p>` : ""}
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
    ${
      (receipt.paidAmount ?? 0) > receipt.total
        ? `<tr>
      <td class="row-label">الباقي للعميل</td>
      <td class="row-val">${((receipt.paidAmount ?? 0) - receipt.total).toFixed(2)} ${settings.currency}</td>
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

  ${receipt.notes ? `<p class="center meta" style="margin-top:4px">ملاحظات: ${receipt.notes}</p>` : ""}
  <div class="divider-solid"></div>

  <p class="footer">شكراً لزيارتكم</p>
  <p class="footer" style="margin-top:4px">*** ${receipt.storeName || settings.storeName} ***</p>

</body>
</html>`;
}
type ReceiptLine = { text: string; align: number; bold: boolean };

// Printable width in dots: 576 for 80mm printers (use 512 if the print is cut on a side)
const RECEIPT_WIDTH_DOTS = 576;

function wrapReceiptText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const words = value.split(" ");
  const parts: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      parts.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  parts.push(current);
  return parts;
}

function rasterizeReceipt(lines: ReceiptLine[]): Uint8Array {
  const width = RECEIPT_WIDTH_DOTS;
  const pad = 10;
  const lineHeight = 38;
  const fontFor = (bold: boolean) =>
    `${bold ? "bold " : ""}26px "Noto Naskh Arabic", "Droid Arabic Naskh", Tahoma, Arial, sans-serif`;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = 10;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot prepare receipt image.");
  ctx.direction = "rtl";

  const rows: { text: string; align: number; bold: boolean; rule: boolean }[] = [];
  for (const line of lines) {
    if (/^[-\u2014]{5,}$/.test(line.text.trim())) {
      rows.push({ text: "", align: line.align, bold: false, rule: true });
      continue;
    }
    ctx.font = fontFor(line.bold);
    for (const part of wrapReceiptText(ctx, line.text, width - pad * 2)) {
      rows.push({ text: part, align: line.align, bold: line.bold, rule: false });
    }
  }

  const height = rows.length * lineHeight + pad * 2 + 20;
  canvas.height = height;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  rows.forEach((row, index) => {
    const y = pad + index * lineHeight + lineHeight / 2;
    if (row.rule) {
      ctx.fillRect(pad, y, width - pad * 2, 2);
      return;
    }
    ctx.font = fontFor(row.bold);
    if (row.align === 1) {
      ctx.textAlign = "center";
      ctx.fillText(row.text, width / 2, y);
    } else {
      ctx.textAlign = "right";
      ctx.fillText(row.text, width - pad, y);
    }
  });

  const pixels = ctx.getImageData(0, 0, width, height).data;
  const bytesPerRow = width / 8;
  const strip = 192;
  const out: number[] = [0x1b, 0x40];
  for (let y0 = 0; y0 < height; y0 += strip) {
    const h = Math.min(strip, height - y0);
    out.push(0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff);
    for (let y = y0; y < y0 + h; y++) {
      for (let xb = 0; xb < bytesPerRow; xb++) {
        let value = 0;
        for (let bit = 0; bit < 8; bit++) {
          const i = (y * width + xb * 8 + bit) * 4;
          const luminance = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
          if (luminance < 160) value |= 0x80 >> bit;
        }
        out.push(value);
      }
    }
  }
  out.push(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x00);
  return new Uint8Array(out);
}

function encodeEscPosImage(receipt: Receipt, settings: AppSettings): Uint8Array {
  const source = encodeEscPos(receipt, settings);
  const decoder = new TextDecoder("utf-8");
  const lines: ReceiptLine[] = [];
  let align = 0;
  let bold = false;
  let buffer: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const b = source[i];
    if (b === 0x1b) {
      const cmd = source[i + 1];
      if (cmd === 0x61) {
        align = source[i + 2];
        i += 2;
      } else if (cmd === 0x45) {
        bold = source[i + 2] === 1;
        i += 2;
      } else {
        i += 1;
      }
    } else if (b === 0x1d) {
      i += source[i + 1] === 0x56 ? 2 : 1;
    } else if (b === 0x0a) {
      lines.push({ text: decoder.decode(new Uint8Array(buffer)), align, bold });
      buffer = [];
    } else {
      buffer.push(b);
    }
  }
  while (lines.length > 0 && !lines[lines.length - 1].text.trim()) lines.pop();
  return rasterizeReceipt(lines);
}
function encodeEscPos(receipt: Receipt, settings: AppSettings): Uint8Array {
  const encoder = new TextEncoder();
  const bytes: number[] = [];
  const push = (...values: number[]) => bytes.push(...values);
  const text = (value: string) => bytes.push(...encoder.encode(`${value}\n`));
  const money = (value: number) => `${value.toFixed(2)} ${settings.currency}`;
  const payment = receipt.paymentMethod === "cash"
    ? "نقداً"
    : receipt.paymentMethod === "credit"
      ? "دين"
      : receipt.paymentMethod === "partial"
        ? "دفع جزئي"
        : "";

  push(0x1b, 0x40); // initialize
  push(0x1b, 0x61, 0x01); // center
  push(0x1b, 0x45, 0x01); // bold
  text(receipt.storeName || settings.storeName);
  if (receipt.storePhone || settings.storePhone) text(`هاتف المتجر: ${receipt.storePhone || settings.storePhone}`);
  push(0x1b, 0x45, 0x00);
  text(`فاتورة ${getReceiptNumber(receipt)}`);
  text(new Date(receipt.createdAt).toLocaleString("ar-EG"));
  if (receipt.customerPhone) text(`هاتف العميل: ${receipt.customerPhone}`);
  push(0x1b, 0x61, 0x00); // right / natural
  text("--------------------------------");
  for (const item of receipt.items) {
    text(`${item.name}  ${item.qty} × ${money(item.price * item.qty)}`);
  }
  text("--------------------------------");
  const subtotal = receipt.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  text(`المجموع الفرعي: ${money(subtotal)}`);
  if (receipt.discount > 0) text(`الخصم: -${money(receipt.discount)}`);
  text(`الإجمالي: ${money(receipt.total)}`);
  if (payment) text(`الدفع: ${payment}`);
  if (receipt.paidAmount !== undefined) text(`المدفوع: ${money(receipt.paidAmount)}`);
  if ((receipt.remainingAmount ?? 0) > 0) text(`المتبقي: ${money(receipt.remainingAmount ?? 0)}`);
  if ((receipt.paidAmount ?? 0) > receipt.total) text(`الباقي للعميل: ${money((receipt.paidAmount ?? 0) - receipt.total)}`);
  if (receipt.debtorName) text(`المدين: ${receipt.debtorName}`);
  if (receipt.notes) text(`ملاحظات: ${receipt.notes}`);
  if (receipt.notes) text(`ملاحظات: ${receipt.notes}`);
  push(0x1b, 0x61, 0x01);
  text("شكراً لزيارتكم");
  push(0x0a, 0x0a, 0x0a);
  push(0x1d, 0x56, 0x00); // cut
  return new Uint8Array(bytes);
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
    receipt.storeName || settings.storeName,
    (receipt.storePhone || settings.storePhone) ? `هاتف المتجر: ${receipt.storePhone || settings.storePhone}` : "",
    `📅 ${formatDate(receipt.createdAt)}`,
    `🔖 رقم الفاتورة: ${getReceiptNumber(receipt)}`,
    receipt.customerName ? `👤 العميل: ${receipt.customerName}` : "",
    receipt.customerPhone ? `هاتف العميل: ${receipt.customerPhone}` : "",
    receipt.debtorName ? `👤 المدين: ${receipt.debtorName}` : "",
    receipt.notes ? `ملاحظات: ${receipt.notes}` : "",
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
    `المجموع الفرعي: ${subtotal.toFixed(2)} ${settings.currency}`,
    receipt.discount > 0 ? `الخصم: -${receipt.discount.toFixed(2)} ${settings.currency}` : "",
    `💰 الإجمالي: ${receipt.total.toFixed(2)} ${settings.currency}`,
    (receipt.paidAmount ?? 0) > receipt.total
      ? `الباقي للعميل: ${((receipt.paidAmount ?? 0) - receipt.total).toFixed(2)} ${settings.currency}`
      : "",
    line,
    "شكراً لزيارتكم 🙏",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Routes the receipt to the configured in-app printer without opening a print popup. */
export async function printReceipt(receipt: Receipt, settings: AppSettings): Promise<void> {
  const html = buildReceiptHTML(receipt, settings);
  const printer = settings.printer.printers.find(
    (candidate) => candidate.id === settings.printer.defaultPrinterId,
  ) ?? settings.printer.printers[0];

  if (!printer || printer.type === "system") {
    printInHiddenIframe(html);
    return;
  }

  await sendRawBytes(printer, encodeEscPosImage(receipt, settings));
}

export default function ReceiptPrinter({ receipt, settings }: ReceiptPrinterProps) {
  return null; // utility component — use printReceipt() directly
}
