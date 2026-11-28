import { ArrowRight, Download, FileText, History, Pencil, Phone, Printer, Share2 } from "lucide-react";
import type { AppSettings, Receipt } from "../types";

export interface InvoiceEditHistoryEntry {
  editedAt: number;
  description: string;
  editor?: string;
}

type InvoiceDetailReceipt = Receipt & {
  notes?: string;
  customerPhone?: string;
};

interface InvoiceDetailViewProps {
  receipt: InvoiceDetailReceipt;
  receiptNumber: string;
  settings: AppSettings & { storePhone?: string };
  currency: string;
  editHistory?: InvoiceEditHistoryEntry[];
  onBack: () => void;
  onEdit: () => void;
  onDirectPrint: () => void;
  onDownload: () => void;
  onShare: () => void;
}

const money = (value: number, currency: string) => `${value.toFixed(2)} ${currency}`;

export default function InvoiceDetailView({
  receipt,
  receiptNumber,
  settings,
  currency,
  editHistory = [],
  onBack,
  onEdit,
  onDirectPrint,
  onDownload,
  onShare,
}: InvoiceDetailViewProps) {
  const subtotal = receipt.subtotal ?? receipt.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const paid = receipt.paidAmount ?? (receipt.paymentMethod === "cash" ? receipt.total : 0);
  const remaining = receipt.remainingAmount ?? Math.max(receipt.total - paid, 0);
  const change = Math.max(paid - receipt.total, 0);
  const itemCount = receipt.items.reduce((sum, item) => sum + item.qty, 0);
  const paymentLabel = receipt.paymentMethod === "credit"
    ? "آجل"
    : receipt.paymentMethod === "partial"
      ? "دفع جزئي"
      : receipt.paymentMethod === "cash"
        ? "نقداً"
        : "غير محدد";
  const date = new Date(receipt.createdAt);

  return (
    <main className="fixed inset-0 z-[65] mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col overflow-y-auto bg-[#090a09] pb-5 text-ivory" dir="rtl" data-testid="view-invoice-detail">
      <header className="sticky top-0 z-10 border-b border-gold/15 bg-[#090a09]/95 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3">
          <button type="button" onClick={onBack} aria-label="العودة للفواتير" data-testid="button-invoice-back" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/20 bg-white/[0.03] text-ivory transition hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            <ArrowRight size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">تفاصيل الفاتورة</p>
            <h1 className="truncate text-base font-bold text-gold" data-testid="text-invoice-number">رقم {receiptNumber}</h1>
          </div>
          <button type="button" onClick={onEdit} data-testid="button-invoice-edit" className="flex h-10 items-center gap-2 rounded-xl border border-gold/30 bg-gold/10 px-3 text-xs font-semibold text-gold transition hover:bg-gold/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            <Pencil size={14} /> تعديل الفاتورة
          </button>
        </div>
        <div className="mx-auto mt-3 grid w-full max-w-xl grid-cols-3 gap-2">
          <button type="button" onClick={onDirectPrint} data-testid="button-invoice-print" className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-gold/25 bg-gold/10 text-[11px] font-semibold text-gold transition hover:bg-gold/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"><Printer size={14} /> طباعة</button>
          <button type="button" onClick={onDownload} data-testid="button-invoice-download" className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-semibold text-ivory transition hover:border-gold/25 hover:bg-gold/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"><Download size={14} /> تنزيل</button>
          <button type="button" onClick={onShare} data-testid="button-invoice-share" className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-semibold text-ivory transition hover:border-gold/25 hover:bg-gold/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"><Share2 size={14} /> مشاركة</button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-5">
        <section className="relative overflow-hidden rounded-2xl border border-gold/20 bg-[linear-gradient(145deg,rgba(212,175,55,0.11),rgba(21,20,16,0.8)_45%,rgba(255,255,255,0.025))] p-5">
          <div className="absolute -left-10 -top-12 h-36 w-36 rounded-full border border-gold/10" aria-hidden="true" />
          <div className="relative text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/25 bg-gold/10 text-gold">
              <FileText size={22} />
            </div>
            <p className="text-xl font-bold tracking-wide text-ivory" data-testid="text-store-name">{receipt.storeName || settings.storeName}</p>
            {(receipt.storePhone || settings.storePhone) && (
              <a href={`tel:${receipt.storePhone || settings.storePhone}`} className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-gold" data-testid="text-store-phone">
                <Phone size={12} /> <span dir="ltr">{receipt.storePhone || settings.storePhone}</span>
              </a>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span data-testid="text-invoice-date">{date.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}</span>
              <span className="h-1 w-1 rounded-full bg-gold/50" aria-hidden="true" />
              <span data-testid="text-invoice-time">{date.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-gold/15 bg-white/[0.025]" aria-labelledby="invoice-items-title">
          <div className="flex items-center justify-between border-b border-gold/10 px-4 py-3">
            <h2 id="invoice-items-title" className="text-sm font-bold">الأصناف المباعة</h2>
            <span className="rounded-full bg-gold/10 px-2.5 py-1 text-[11px] text-gold" data-testid="text-invoice-item-count">{itemCount} قطعة</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[430px] table-fixed text-right text-xs">
              <thead className="bg-black/15 text-[10px] text-muted-foreground">
                <tr>
                  <th className="w-[40%] px-3 py-2.5 font-medium">الصنف</th>
                  <th className="w-[20%] px-2 py-2.5 font-medium">السعر</th>
                  <th className="w-[15%] px-2 py-2.5 font-medium">العدد</th>
                  <th className="w-[25%] px-3 py-2.5 text-left font-medium">المجموع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {receipt.items.map((item, index) => (
                  <tr key={`${item.productId}-${item.variantId ?? "base"}-${index}`} data-testid={`row-invoice-item-${index}`}>
                    <td className="break-words px-3 py-3 font-medium text-ivory">{item.name}</td>
                    <td className="px-2 py-3 tabular-nums text-muted-foreground" dir="ltr">{money(item.price, currency)}</td>
                    <td className="px-2 py-3 tabular-nums text-muted-foreground" dir="ltr">{item.qty}</td>
                    <td className="px-3 py-3 text-left font-semibold tabular-nums text-gold" dir="ltr">{money(item.price * item.qty, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {receipt.items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">لا توجد أصناف في هذه الفاتورة</p>}
          </div>
          <div className="space-y-2 border-t border-gold/10 bg-black/10 px-4 py-3 text-xs">
            <div className="flex justify-between text-muted-foreground">
              <span>المجموع الفرعي</span><span className="tabular-nums text-ivory" dir="ltr" data-testid="text-invoice-subtotal">{money(subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>الخصم</span><span className="tabular-nums text-rose-300" dir="ltr" data-testid="text-invoice-discount">−{money(receipt.discount, currency)}</span>
            </div>
            <div className="mt-3 flex items-end justify-between border-t border-gold/15 pt-3">
              <span className="font-semibold text-ivory">الإجمالي</span>
              <span className="text-xl font-bold tabular-nums text-gold" dir="ltr" data-testid="text-invoice-total">{money(receipt.total, currency)}</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-gold/15 bg-white/[0.025] p-4" aria-labelledby="invoice-payment-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="invoice-payment-title" className="text-sm font-bold">ملخص الدفع</h2>
            <span className="rounded-lg border border-gold/20 bg-gold/5 px-2.5 py-1 text-[11px] text-gold" data-testid="status-payment-method">{paymentLabel}</span>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between text-muted-foreground"><span>المبلغ المستلم</span><span className="tabular-nums text-ivory" dir="ltr" data-testid="text-invoice-paid">{money(paid, currency)}</span></div>
            {remaining > 0 && <div className="flex justify-between text-muted-foreground"><span>المتبقي</span><span className="tabular-nums text-rose-300" dir="ltr" data-testid="text-invoice-remaining">{money(remaining, currency)}</span></div>}
            {change > 0 && <div className="flex justify-between text-muted-foreground"><span>الباقي للعميل</span><span className="tabular-nums text-emerald-300" dir="ltr" data-testid="text-invoice-change">{money(change, currency)}</span></div>}
            {(receipt.debtorName || receipt.customerName) && <div className="flex justify-between gap-3 border-t border-white/[0.06] pt-2 text-muted-foreground"><span>العميل / المدين</span><span className="truncate text-ivory" data-testid="text-invoice-customer">{receipt.debtorName || receipt.customerName}</span></div>}
            {receipt.customerPhone && <div className="flex justify-between gap-3 text-muted-foreground"><span>الهاتف</span><span className="text-ivory" dir="ltr" data-testid="text-invoice-customer-phone">{receipt.customerPhone}</span></div>}
          </div>
        </section>

        {receipt.paymentHistory && receipt.paymentHistory.length > 0 && (
          <section className="rounded-2xl border border-gold/15 bg-white/[0.025] p-4">
            <h2 className="mb-3 text-xs font-semibold text-gold">حركات الدفع</h2>
            <ol className="space-y-2">
              {receipt.paymentHistory.map((entry, index) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 text-xs" data-testid={`row-invoice-payment-${index}`}>
                  <span className="text-muted-foreground">
                    {entry.kind === "sale" ? "دفعة وقت البيع" : entry.kind === "partial" ? "دفعة جزئية" : entry.kind === "full" ? "تسديد كامل" : "تعديل مبلغ مدفوع"}
                    {" · "}
                    {new Date(entry.at).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className={`shrink-0 tabular-nums ${entry.amount < 0 ? "text-rose-300" : "text-emerald-300"}`} dir="ltr">
                    {entry.amount < 0 ? "−" : "+"}{money(Math.abs(entry.amount), currency)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {(receipt.notes || editHistory.length > 0) && (
          <section className="space-y-3">
            {receipt.notes && <div className="rounded-2xl border border-gold/15 bg-white/[0.025] p-4" data-testid="text-invoice-notes">
              <h2 className="mb-2 text-xs font-semibold text-gold">ملاحظات</h2>
              <p className="whitespace-pre-wrap text-sm leading-6 text-ivory/85">{receipt.notes}</p>
            </div>}
            {editHistory.length > 0 && <div className="rounded-2xl border border-gold/15 bg-white/[0.025] p-4">
              <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold text-gold"><History size={14} /> سجل التعديلات</h2>
              <ol className="space-y-3">
                {editHistory.map((entry, index) => <li key={`${entry.editedAt}-${index}`} className="border-r border-gold/25 pr-3" data-testid={`row-invoice-history-${index}`}>
                  <p className="text-xs leading-5 text-ivory/85">{entry.description}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">{entry.editor ? `${entry.editor} · ` : ""}{new Date(entry.editedAt).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </li>)}
              </ol>
            </div>}
          </section>
        )}

        <p className="py-2 text-center text-sm text-muted-foreground" data-testid="text-invoice-thank-you">شكراً لثقتكم، ننتظركم دائماً</p>
      </div>

    </main>
  );
}
