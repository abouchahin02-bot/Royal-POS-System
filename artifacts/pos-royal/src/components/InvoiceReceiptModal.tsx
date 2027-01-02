import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Share2,
  MessageSquare,
  Send,
  Download,
  Printer,
  MoreVertical,
  Copy,
  FileText,
  Pencil,
  Trash2,
  Check,
  AlertCircle,
} from "lucide-react";
import type { CatalogCategory, Receipt } from "../types";
import { getReceiptNumber } from "../services/invoiceService";
import { useLanguage } from "../lib/language";

interface InvoiceReceiptModalProps {
  receipt: Receipt;
  categories?: CatalogCategory[];
  onClose: () => void;
  onEdit?: (receipt: Receipt) => void;
  onDelete?: (receiptId: string) => void;
  skipDeleteConfirm?: boolean;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function formatReceiptDate(ts: number): string {
  const d = new Date(ts);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const hourStr = String(hours).padStart(2, "0");
  return `${month} ${day} ${year} - ${hourStr}:${minutes} ${ampm}`;
}

function resolveVariantName(
  categories: CatalogCategory[] | undefined,
  productId: string,
  variantId?: string,
): string | null {
  if (!categories || !variantId) return null;
  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.id === productId) {
        const v = item.variants.find((vv) => vv.id === variantId);
        if (v) return v.name;
      }
    }
  }
  return null;
}

function paymentMethodLabel(method: Receipt["paymentMethod"]): string {
  if (method === "credit") return "آجل";
  if (method === "partial") return "جزئي";
  return "نقداً";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function moneyStr(value: number): string {
  return toLatinDigits(value.toFixed(2));
}

export default function InvoiceReceiptModal({
  receipt,
  categories,
  onClose,
  onEdit,
  onDelete,
  skipDeleteConfirm = false,
}: InvoiceReceiptModalProps) {
  const { t } = useLanguage();
  const [showMore, setShowMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [printNotice, setPrintNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const historyPushedRef = useRef(false);

  const receiptNumber = toLatinDigits(getReceiptNumber(receipt));
  const storeName = receipt.storeName || "Royal POS";
  const storePhone = receipt.storePhone || "";
  const paidAmount = receipt.paidAmount ?? 0;
  const remainingAmount = receipt.remainingAmount ?? 0;
  const subtotal = receipt.subtotal ?? receipt.items.reduce((s, i) => s + i.price * i.qty, 0);
  const discount = receipt.discount ?? 0;
  const changeAmount = Math.max(0, paidAmount - receipt.total);

  useEffect(() => {
    const onPopState = () => {
      if (historyPushedRef.current) {
        historyPushedRef.current = false;
        onClose();
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [onClose]);

  const handleClose = () => {
    if (historyPushedRef.current) {
      historyPushedRef.current = false;
      window.history.back();
    } else {
      onClose();
    }
  };

  const showNotice = (kind: "ok" | "err", text: string) => {
    setPrintNotice({ kind, text });
    setTimeout(() => setPrintNotice(null), 2600);
  };

  const buildPlainText = (): string => {
    const lines: string[] = [];
    lines.push(`#${receiptNumber}`);
    lines.push(formatReceiptDate(receipt.createdAt));
    lines.push("------------------------------");
    lines.push(`${storeName}${storePhone ? " | " + storePhone : ""}`);
    lines.push("------------------------------");
    lines.push(`الوضع: ${paymentMethodLabel(receipt.paymentMethod)}`);
    lines.push(`العدد: ${toLatinDigits(String(receipt.items.length))}`);
    lines.push(`المبلغ: ${moneyStr(receipt.total)}`);
    lines.push("------------------------------");
    for (const item of receipt.items) {
      lines.push(`${item.name} x${toLatinDigits(String(item.qty))} = ${moneyStr(item.price * item.qty)}`);
    }
    lines.push("------------------------------");
    lines.push(`المجموع الفرعي: ${moneyStr(subtotal)}`);
    if (discount > 0) lines.push(`الخصم: ${moneyStr(discount)}`);
    lines.push(`الإجمالي: ${moneyStr(receipt.total)}`);
    lines.push(`المستلم: ${moneyStr(paidAmount)}`);
    if (changeAmount > 0) lines.push(`الباقي: ${moneyStr(changeAmount)}`);
    if (remainingAmount > 0) lines.push(`المتبقي: ${moneyStr(remainingAmount)}`);
    lines.push("------------------------------");
    lines.push("شكراً لك! قم بالزيارة مرة أخرى!");
    lines.push("Powered By Royal POS");
    return lines.join("\n");
  };

  const handleShare = async () => {
    const text = buildPlainText();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `فاتورة ${receiptNumber}`, text });
        return;
      } catch {
        // fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert(text);
    }
  };

  const handleSMS = () => {
    const text = encodeURIComponent(buildPlainText());
    window.location.href = `sms:?body=${text}`;
  };

  const handleWhatsApp = () => {
    const text = encodeURIComponent(buildPlainText());
    const phone = (receipt.customerPhone ?? "").replace(/\D/g, "");
    window.open(`https://wa.me/${phone}?text=${text}`, "_blank");
  };

  const buildHtmlDocument = (): string => {
    const rows = receipt.items
      .map((item) => {
        const variantName = resolveVariantName(categories, item.productId, item.variantId);
        const nameCell = variantName
          ? `<div>${escapeHtml(item.name)}</div><div class="variant">${escapeHtml(variantName)}</div>`
          : escapeHtml(item.name);
        return `<tr>
          <td>${nameCell}</td>
          <td class="num">${moneyStr(item.price)}</td>
          <td class="num">${toLatinDigits(String(item.qty))}</td>
          <td class="num">${moneyStr(item.price * item.qty)}</td>
        </tr>`;
      })
      .join("");
    return `<!doctype html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(receiptNumber)}</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; background: #fff; color: #111; margin: 0; padding: 24px; }
  .wrap { max-width: 420px; margin: 0 auto; }
  h1 { font-size: 18px; text-align: center; margin: 0 0 4px; }
  .phone { text-align: center; font-size: 12px; color: #555; margin-bottom: 12px; }
  .num { font-variant-numeric: tabular-nums; text-align: left; }
  .meta { display: flex; justify-content: space-between; font-size: 12px; margin: 8px 0; padding: 6px 0; border-top: 1px dashed #ccc; border-bottom: 1px dashed #ccc; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 8px 0; }
  th, td { padding: 6px 4px; border-bottom: 1px dashed #eee; text-align: right; }
  th { font-weight: 600; color: #555; }
  .variant { font-size: 10px; color: #888; margin-top: 2px; }
  .totals { font-size: 12px; margin-top: 12px; }
  .totals div { display: flex; justify-content: space-between; padding: 2px 0; }
  .totals .grand { font-weight: 700; font-size: 14px; border-top: 1px solid #111; padding-top: 6px; margin-top: 6px; }
  .footer { text-align: center; font-size: 11px; color: #777; margin-top: 18px; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHtml(storeName)}</h1>
  ${storePhone ? `<div class="phone">${escapeHtml(storePhone)}</div>` : ""}
  <div style="text-align:center;font-size:12px;margin-bottom:8px;">#${escapeHtml(receiptNumber)}</div>
  <div style="text-align:center;font-size:11px;color:#777;">${formatReceiptDate(receipt.createdAt)}</div>
  <div class="meta">
    <span>الوضع: ${paymentMethodLabel(receipt.paymentMethod)}</span>
    <span>العدد: ${toLatinDigits(String(receipt.items.length))}</span>
    <span>المبلغ: ${moneyStr(receipt.total)}</span>
  </div>
  <table>
    <thead><tr><th>الإسم</th><th class="num">السعر</th><th class="num">العدد</th><th class="num">المجموع</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>المجموع الفرعي</span><span class="num">${moneyStr(subtotal)}</span></div>
    ${discount > 0 ? `<div><span>الخصم</span><span class="num">-${moneyStr(discount)}</span></div>` : ""}
    <div class="grand"><span>المبلغ الإجمالي</span><span class="num">${moneyStr(receipt.total)}</span></div>
    <div><span>المبلغ المستلم</span><span class="num">${moneyStr(paidAmount)}</span></div>
    ${changeAmount > 0 ? `<div><span>الباقي</span><span class="num">${moneyStr(changeAmount)}</span></div>` : ""}
    ${remainingAmount > 0 ? `<div><span>المتبقي</span><span class="num">${moneyStr(remainingAmount)}</span></div>` : ""}
  </div>
  <div class="footer">شكراً لك! قم بالزيارة مرة أخرى!<br/>Powered By Royal POS</div>
</div>
</body>
</html>`;
  };

  const handleDownload = () => {
    const html = buildHtmlDocument();
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${receiptNumber}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    try {
      const html = buildHtmlDocument();
      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.visibility = "hidden";
      document.body.appendChild(iframe);

      const cleanup = () => {
        setTimeout(() => {
          try { document.body.removeChild(iframe); } catch { /* ignore */ }
        }, 800);
      };

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            showNotice("err", "تعذرت الطباعة");
            cleanup();
            return;
          }
          win.focus();
          const ok = win.print();
          if (ok === false) {
            showNotice("err", "تم إلغاء الطباعة");
          } else {
            showNotice("ok", "تم إرسال أمر الطباعة");
          }
        } catch {
          showNotice("err", "تعذرت الطباعة");
        } finally {
          cleanup();
        }
      };

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) {
        showNotice("err", "تعذرت الطباعة");
        cleanup();
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();
    } catch {
      showNotice("err", "تعذرت الطباعة");
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert(buildPlainText());
    }
  };

  const handleDeleteClick = () => {
    if (!onDelete) return;
    if (skipDeleteConfirm) {
      onDelete(receipt.id);
      return;
    }
    setDeleteConfirm(true);
  };

  const confirmDelete = () => {
    if (onDelete) onDelete(receipt.id);
    setDeleteConfirm(false);
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#0b0b0a]" dir="rtl">
      <header className="shrink-0 border-b border-gold/20 bg-[#0c0d0b] px-2 py-2 flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <button
          type="button"
          onClick={handleClose}
          aria-label="رجوع"
          className="flex h-10 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs font-semibold text-ivory shrink-0"
        >
          <ArrowRight size={16} /> رجوع
        </button>
        <ToolbarBtn icon={<Share2 size={15} />} label="مشاركة" onClick={handleShare} />
        <ToolbarBtn icon={<MessageSquare size={15} />} label="SMS" onClick={handleSMS} />
        <ToolbarBtn icon={<Send size={15} />} label="واتساب" onClick={handleWhatsApp} />
        <ToolbarBtn icon={<Download size={15} />} label="تحميل" onClick={handleDownload} />
        <ToolbarBtn icon={<Printer size={15} />} label="طباعة" onClick={handlePrint} />
        <div className="relative shrink-0">
          <ToolbarBtn icon={<MoreVertical size={15} />} label="المزيد" onClick={() => setShowMore((s) => !s)} />
          {showMore && (
            <div className="absolute right-0 top-12 z-50 w-44 rounded-xl border border-gold/25 bg-[#15140f] p-1 shadow-xl">
              <button
                type="button"
                onClick={() => { setShowMore(false); void handleCopyText(); }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-ivory hover:bg-white/5"
              >
                <Copy size={14} /> نسخ نص الفاتورة
              </button>
              <button
                type="button"
                onClick={() => { setShowMore(false); handleDownload(); }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-ivory hover:bg-white/5"
              >
                <FileText size={14} /> تحميل كملف
              </button>
            </div>
          )}
        </div>
        {copied && (
          <span className="shrink-0 flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] text-emerald-300">
            <Check size={12} /> تم النسخ
          </span>
        )}
      </header>

      {printNotice && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-[130] -translate-x-1/2">
          <div
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xl border ${
              printNotice.kind === "ok"
                ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                : "bg-rose-500/15 border-rose-400/30 text-rose-200"
            }`}
          >
            {printNotice.kind === "ok" ? <Check size={14} /> : <AlertCircle size={14} />}
            {printNotice.text}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-md rounded-2xl bg-white p-5 text-black shadow-lg">
          <div className="text-center">
            <h1 className="text-lg font-bold">{storeName}</h1>
            {storePhone && <p className="text-[11px] text-gray-500" dir="ltr">{toLatinDigits(storePhone)}</p>}
            <p className="mt-2 text-sm font-semibold" dir="ltr">#{receiptNumber}</p>
            <p className="text-[11px] text-gray-500" dir="ltr">{formatReceiptDate(receipt.createdAt)}</p>
          </div>

          <div className="mt-3 flex justify-between border-y border-dashed border-gray-300 py-2 text-[11px] text-gray-700">
            <span>الوضع: {paymentMethodLabel(receipt.paymentMethod)}</span>
            <span>العدد: <span dir="ltr">{toLatinDigits(String(receipt.items.length))}</span></span>
            <span>المبلغ: <span dir="ltr">{moneyStr(receipt.total)}</span></span>
          </div>

          <table className="mt-3 w-full border-collapse text-[12px]">
            <thead>
              <tr className="text-gray-500">
                <th className="border-b border-dashed border-gray-300 py-2 text-right font-semibold">الإسم</th>
                <th className="border-b border-dashed border-gray-300 py-2 text-left font-semibold">السعر</th>
                <th className="border-b border-dashed border-gray-300 py-2 text-left font-semibold">العدد</th>
                <th className="border-b border-dashed border-gray-300 py-2 text-left font-semibold">المجموع</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item, idx) => {
                const variantName = resolveVariantName(categories, item.productId, item.variantId);
                return (
                  <tr key={`${item.productId}-${item.variantId ?? "base"}-${idx}`} className="align-top">
                    <td className="border-b border-dashed border-gray-200 py-2 pl-1">
                      <div className="font-medium text-black">{item.name}</div>
                      {variantName && <div className="mt-0.5 text-[10px] text-gray-500">{variantName}</div>}
                    </td>
                    <td className="border-b border-dashed border-gray-200 py-2 text-left tabular-nums" dir="ltr">
                      {moneyStr(item.price)}
                    </td>
                    <td className="border-b border-dashed border-gray-200 py-2 text-left tabular-nums" dir="ltr">
                      {toLatinDigits(String(item.qty))}
                    </td>
                    <td className="border-b border-dashed border-gray-200 py-2 text-left tabular-nums" dir="ltr">
                      {moneyStr(item.price * item.qty)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-3 space-y-1 text-[12px]">
            <Row label="المجموع الفرعي" value={moneyStr(subtotal)} />
            {discount > 0 && <Row label="الخصم" value={`-${moneyStr(discount)}`} />}
            <div className="flex justify-between border-t border-black pt-1.5 font-bold text-[14px]">
              <span>المبلغ الإجمالي</span>
              <span className="tabular-nums" dir="ltr">{moneyStr(receipt.total)}</span>
            </div>
            <Row label="المبلغ المستلم" value={moneyStr(paidAmount)} />
            {changeAmount > 0 && <Row label="الباقي" value={moneyStr(changeAmount)} />}
            {remainingAmount > 0 && <Row label="المتبقي" value={moneyStr(remainingAmount)} />}
          </div>

          <div className="mt-5 text-center text-[11px] text-gray-500">
            <p className="font-semibold">شكراً لك! قم بالزيارة مرة أخرى!</p>
            <p className="mt-0.5">Powered By Royal POS</p>
          </div>
        </div>
      </div>

      <footer className="shrink-0 border-t border-gold/20 bg-[#0c0d0b] px-3 py-3 flex gap-2">
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(receipt)}
            className="flex-1 min-h-11 rounded-xl bg-gold/10 border border-gold/35 text-gold text-xs font-bold flex items-center justify-center gap-1"
          >
            <Pencil size={14} /> يحرر
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={handleDeleteClick}
            className="flex-1 min-h-11 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs font-bold flex items-center justify-center gap-1"
          >
            <Trash2 size={14} /> حذف
          </button>
        )}
        <button
          type="button"
          onClick={handleClose}
          className="flex-1 min-h-11 rounded-xl bg-white/5 border border-white/10 text-ivory text-xs font-bold"
        >
          يعود
        </button>
      </footer>

      {deleteConfirm && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4" dir="rtl">
          <div className="w-full max-w-xs rounded-2xl border border-red-400/30 bg-[#151310] p-5 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-300">
              <Trash2 size={22} />
            </div>
            <h3 className="text-sm font-bold text-ivory">تأكيد الحذف</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              سيتم حذف الفاتورة #{receiptNumber} واسترجاع المخزون. هل أنت متأكد؟
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(false)}
                className="min-h-10 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-ivory"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="min-h-10 rounded-xl bg-red-500/80 text-xs font-bold text-white"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolbarBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs font-semibold text-ivory"
    >
      {icon} {label}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-600">{label}</span>
      <span className="tabular-nums" dir="ltr">{value}</span>
    </div>
  );
}
