import { useMemo, useState } from "react";
import { CalendarDays, FileText, Phone, Receipt as ReceiptIcon, Search, Trash2 } from "lucide-react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { buildReceiptText, printReceipt } from "./ReceiptPrinter";
import InvoiceDetailView from "./InvoiceDetailView";
import InvoiceEditModal, { type InvoiceEditDraft } from "./InvoiceEditModal";
import { getReceiptNumber, type InvoiceUpdateResult } from "../services/invoiceService";

type PaymentFilter = "all" | "cash" | "due" | "partial";

interface ReceiptsPageProps {
  receipts: Receipt[];
  categories: CatalogCategory[];
  onUpdateReceipt: (receipt: Receipt) => InvoiceUpdateResult;
  onDeleteReceipt: (id: string) => InvoiceUpdateResult;
}

function normalizeSearch(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleString("ar-DZ", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function paymentStatus(receipt: Receipt) {
  if ((receipt.remainingAmount ?? 0) > 0) {
    return receipt.paymentMethod === "partial" ? "دفع جزئي" : "آجل";
  }
  return receipt.paymentMethod === "partial" ? "دفع جزئي" : "نقدي";
}

export default function ReceiptsPage({
  receipts,
  categories,
  onUpdateReceipt,
  onDeleteReceipt,
}: ReceiptsPageProps) {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [pageError, setPageError] = useState("");

  const sortedReceipts = useMemo(
    () => [...receipts].sort((a, b) => b.createdAt - a.createdAt),
    [receipts],
  );
  const filteredReceipts = useMemo(() => {
    const query = normalizeSearch(searchTerm);
    return sortedReceipts.filter((receipt) => {
      const remaining = receipt.remainingAmount ?? 0;
      const matchesPayment =
        paymentFilter === "all" ||
        (paymentFilter === "cash" && (receipt.paymentMethod === "cash" || !receipt.paymentMethod) && remaining <= 0) ||
        (paymentFilter === "due" && remaining > 0) ||
        (paymentFilter === "partial" && receipt.paymentMethod === "partial");
      if (!matchesPayment) return false;
      if (!query) return true;

      const date = new Date(receipt.createdAt);
      const searchableValues = [
        getReceiptNumber(receipt),
        receipt.id,
        receipt.storePhone,
        settings.storePhone,
        receipt.customerPhone,
        receipt.customerName,
        receipt.debtorName,
        receipt.notes,
        date.toISOString().slice(0, 10),
        date.toLocaleDateString("ar-DZ"),
        date.toLocaleDateString("ar-EG"),
        ...receipt.items.map((item) => item.name),
      ];
      return searchableValues.some((value) => normalizeSearch(value ?? "").includes(query));
    });
  }, [searchTerm, paymentFilter, sortedReceipts, settings.storePhone]);

  const todayTotal = sortedReceipts
    .filter((receipt) => new Date(receipt.createdAt).toDateString() === new Date().toDateString())
    .reduce((sum, receipt) => sum + receipt.total, 0);
  const selectedReceipt = selectedReceiptId
    ? receipts.find((receipt) => receipt.id === selectedReceiptId) ?? null
    : null;

  const handleDownload = (receipt: Receipt) => {
    const blob = new Blob([buildReceiptText(receipt, settings)], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${getReceiptNumber(receipt)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleShare = async (receipt: Receipt) => {
    const text = buildReceiptText(receipt, settings);
    const title = `فاتورة ${getReceiptNumber(receipt)}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setPageError("تم نسخ نص الفاتورة لمشاركته.");
    } catch {
      handleDownload(receipt);
      setPageError("تعذر فتح المشاركة؛ تم تنزيل نسخة نصية من الفاتورة.");
    }
  };

  const handleDelete = (receipt: Receipt) => {
    const number = getReceiptNumber(receipt);
    if (!window.confirm(`سيتم حذف ${number} وإرجاع أصنافها إلى مخزون الفرع وإزالة رصيد الدين المرتبط بها. هل تريد المتابعة؟`)) return;
    const result = onDeleteReceipt(receipt.id);
    if (!result.ok) {
      setPageError(result.error);
      return;
    }
    setPageError("");
    if (selectedReceiptId === receipt.id) setSelectedReceiptId(null);
  };

  const handleSaveEdit = (receipt: Receipt, draft: InvoiceEditDraft) => {
    setValidationError("");
    const result = onUpdateReceipt({
      ...receipt,
      ...draft,
      subtotal: draft.items.reduce((sum, item) => sum + item.price * item.qty, 0),
      customerName: draft.customerName || undefined,
      debtorName: draft.debtorName || undefined,
      customerPhone: draft.customerPhone || undefined,
      notes: draft.notes || undefined,
    });
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError("");
    setIsEditing(false);
    setPageError("");
  };

  if (selectedReceipt) {
    return (
      <>
        <InvoiceDetailView
          receipt={selectedReceipt}
          receiptNumber={getReceiptNumber(selectedReceipt)}
          settings={settings}
          currency={settings.currency}
          editHistory={selectedReceipt.editHistory}
          onBack={() => {
            setIsEditing(false);
            setValidationError("");
            setSelectedReceiptId(null);
          }}
          onEdit={() => {
            setValidationError("");
            setIsEditing(true);
          }}
          onDirectPrint={() => printReceipt(selectedReceipt, settings)}
          onDownload={() => handleDownload(selectedReceipt)}
          onShare={() => void handleShare(selectedReceipt)}
        />
        {isEditing && (
          <InvoiceEditModal
            receipt={selectedReceipt}
            receiptNumber={getReceiptNumber(selectedReceipt)}
            categories={categories}
            currency={settings.currency}
            validationError={validationError}
            onClose={() => {
              setIsEditing(false);
              setValidationError("");
            }}
            onSave={(draft) => handleSaveEdit(selectedReceipt, draft)}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex h-full flex-col pb-16" dir="rtl" data-testid="page-invoice-history">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold gold-text">الفواتير</h1>
            <p className="text-[10px] text-muted-foreground">{receipts.length} فاتورة محفوظة لهذا الفرع</p>
          </div>
          <div className="shrink-0 rounded-lg border border-gold/20 bg-gold/10 px-3 py-1.5">
            <span className="block text-[10px] text-muted-foreground">مبيعات اليوم</span>
            <span className="text-sm font-bold text-gold tabular-nums">
              {todayTotal.toFixed(2)} {settings.currency}
            </span>
          </div>
        </div>

        <label className="relative block">
          <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="ابحث برقم الفاتورة أو الهاتف أو التاريخ..."
            aria-label="البحث في الفواتير"
            data-testid="input-invoice-search"
            className="w-full rounded-xl border border-gold/20 bg-white/5 py-2.5 pr-9 pl-3 text-sm text-ivory placeholder:text-muted-foreground/50 focus:border-gold/40 focus:outline-none"
          />
        </label>

        <div className="mt-2 flex items-center gap-2">
          <span className="shrink-0 text-[10px] text-muted-foreground">حالة الدفع</span>
          <select
            value={paymentFilter}
            onChange={(event) => setPaymentFilter(event.target.value as PaymentFilter)}
            aria-label="تصفية الفواتير حسب الدفع"
            data-testid="select-invoice-payment-filter"
            className="min-w-0 flex-1 rounded-lg border border-gold/15 bg-[#11120f] px-3 py-2 text-xs text-ivory focus:border-gold/40 focus:outline-none"
          >
            <option value="all">كل الحالات</option>
            <option value="cash">نقدي / مكتمل</option>
            <option value="due">آجل / متبقٍ</option>
            <option value="partial">دفع جزئي</option>
          </select>
        </div>
      </div>

      {pageError && (
        <p role="status" className="mx-4 mt-3 rounded-xl border border-gold/20 bg-gold/5 px-3 py-2 text-xs text-gold" data-testid="status-invoice-action">
          {pageError}
        </p>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {filteredReceipts.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center text-center text-muted-foreground">
            <ReceiptIcon size={32} className="mb-2 opacity-40" />
            <p className="text-sm">{receipts.length ? "لا توجد فواتير تطابق البحث" : "لا توجد فواتير لهذا الفرع بعد"}</p>
            {searchTerm && <p className="mt-1 text-[11px]">جرّب رقم فاتورة أو هاتفاً أو تاريخاً مختلفاً.</p>}
          </div>
        ) : (
          filteredReceipts.map((receipt) => {
            const number = getReceiptNumber(receipt);
            const status = paymentStatus(receipt);
            return (
              <article
                key={receipt.id}
                className="glass-card overflow-hidden rounded-2xl border border-white/10 transition-colors hover:border-gold/25"
                data-testid={`card-invoice-${receipt.id}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setPageError("");
                    setSelectedReceiptId(receipt.id);
                  }}
                  className="w-full px-4 py-3 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
                  data-testid={`button-open-invoice-${receipt.id}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl gold-gradient text-black">
                        <FileText size={17} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ivory">{number}</p>
                        <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground" data-testid={`text-invoice-date-${receipt.id}`}>
                          <CalendarDays size={11} /> {formatDate(receipt.createdAt)}
                        </p>
                        {receipt.customerPhone && (
                          <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground" dir="ltr">
                            <Phone size={11} /> {receipt.customerPhone}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-left">
                      <p className="text-sm font-bold tabular-nums text-gold">
                        {receipt.total.toFixed(2)} {settings.currency}
                      </p>
                      <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] ${
                        (receipt.remainingAmount ?? 0) > 0
                          ? "bg-rose-400/10 text-rose-300"
                          : "bg-emerald-400/10 text-emerald-300"
                      }`}>
                        {status}
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 truncate text-[11px] text-muted-foreground">
                    {receipt.items.map((item) => `${item.name} × ${item.qty}`).join("، ")}
                  </p>
                </button>
                <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2">
                  <span className="text-[10px] text-muted-foreground">
                    {receipt.items.reduce((sum, item) => sum + item.qty, 0)} قطعة
                    {(receipt.remainingAmount ?? 0) > 0 && ` · متبقي ${(receipt.remainingAmount ?? 0).toFixed(2)} ${settings.currency}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(receipt)}
                    aria-label={`حذف الفاتورة ${number}`}
                    data-testid={`button-delete-invoice-${receipt.id}`}
                    className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-[10px] text-rose-300/80 transition hover:bg-rose-400/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                  >
                    <Trash2 size={13} /> حذف
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
