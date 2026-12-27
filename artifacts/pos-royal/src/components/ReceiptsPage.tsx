import { useMemo, useState } from "react";
import {
  Search,
  ArrowRight,
  Printer,
  Eye,
  Trash2,
  Calendar,
  Filter,
  X,
  CheckCircle2,
  Clock,
  Banknote,
  HandCoins,
} from "lucide-react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
import { getReceiptNumber } from "../services/invoiceService";
import InvoiceDetailView from "./InvoiceDetailView";
import { printReceipt } from "./ReceiptPrinter";

interface ReceiptsPageProps {
  receipts: Receipt[];
  categories: CatalogCategory[];
  onUpdateReceipt: (updated: Receipt) => void;
  onDeleteReceipt: (id: string) => void;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export default function ReceiptsPage({
  receipts,
  categories,
  onUpdateReceipt,
  onDeleteReceipt,
}: ReceiptsPageProps) {
  const { settings } = useSettings();
  const { t, language } = useLanguage();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"all" | "cash" | "credit" | "partial">("all");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return receipts.filter((r) => {
      if (filterType !== "all" && (r.paymentMethod ?? "cash") !== filterType) return false;
      if (!q) return true;
      const num = getReceiptNumber(r).toLowerCase();
      const debtor = (r.debtorName ?? "").toLowerCase();
      const phone = (r.customerPhone ?? "").toLowerCase();
      const items = r.items.map((i) => i.name.toLowerCase()).join(" ");
      return num.includes(q) || debtor.includes(q) || phone.includes(q) || items.includes(q);
    });
  }, [receipts, searchTerm, filterType]);

  const selectedReceipt = selectedReceiptId
    ? receipts.find((r) => r.id === selectedReceiptId) ?? null
    : null;

  const handleDelete = (id: string) => {
    if (!window.confirm(t("هل أنت متأكد من حذف هذه الفاتورة؟ سيتم استرجاع المخزون.", "Delete this invoice? Stock will be restored."))) return;
    onDeleteReceipt(id);
    if (selectedReceiptId === id) setSelectedReceiptId(null);
  };

  if (selectedReceipt) {
    return (
      <InvoiceDetailView
        receipt={selectedReceipt}
        receiptNumber={getReceiptNumber(selectedReceipt)}
        settings={settings}
        currency={settings.currency}
        editHistory={selectedReceipt.editHistory ?? []}
        onBack={() => setSelectedReceiptId(null)}
        onEdit={() => {
          window.alert(t("لتعديل الفاتورة، يمكنك فتحها من صفحة الفواتير.", "To edit, open it from the invoices page."));
        }}
        onDirectPrint={() => printReceipt(selectedReceipt, settings)}
        onDownload={() => {
          const lines = [
            `${t("فاتورة:", "Invoice:")} ${getReceiptNumber(selectedReceipt)}`,
            `${t("التاريخ:", "Date:")} ${new Date(selectedReceipt.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}`,
            `${t("الإجمالي:", "Total:")} ${selectedReceipt.total.toFixed(2)} ${settings.currency}`,
            `${t("المدفوع:", "Paid:")} ${(selectedReceipt.paidAmount ?? 0).toFixed(2)} ${settings.currency}`,
            `${t("المتبقي:", "Remaining:")} ${(selectedReceipt.remainingAmount ?? 0).toFixed(2)} ${settings.currency}`,
            `--- ${t("الأصناف", "Items")} ---`,
            ...selectedReceipt.items.map((item) => `${item.name} × ${item.qty} = ${(item.price * item.qty).toFixed(2)} ${settings.currency}`),
          ].join("\n");
          const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `invoice-${getReceiptNumber(selectedReceipt)}.txt`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onShare={async () => {
          const text = `${t("فاتورة", "Invoice")} ${getReceiptNumber(selectedReceipt)} - ${t("الإجمالي", "Total")}: ${selectedReceipt.total.toFixed(2)} ${settings.currency} - ${t("المتبقي", "Remaining")}: ${(selectedReceipt.remainingAmount ?? 0).toFixed(2)} ${settings.currency}`;
          if (typeof navigator.share === "function") {
            try { await navigator.share({ title: t("فاتورة", "Invoice"), text }); } catch {}
          } else {
            window.alert(text);
          }
        }}
      />
    );
  }

  return (
    <div className="flex flex-col h-full pb-16" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <h1 className="text-lg font-bold gold-text mb-3">{t("الفواتير", "Receipts")}</h1>

        <div className="relative mb-2">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(toLatinDigits(e.target.value))}
            placeholder={t("بحث برقم الفاتورة، اسم العميل، الهاتف أو المنتج...", "Search by invoice no., customer, phone or item...")}
            className="w-full bg-white/5 border border-gold/20 rounded-xl pr-10 pl-4 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/40"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {[
            { id: "all" as const, label: t("الكل", "All") },
            { id: "cash" as const, label: t("نقداً", "Cash") },
            { id: "credit" as const, label: t("دين", "Credit") },
            { id: "partial" as const, label: t("جزئي", "Partial") },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                filterType === f.id
                  ? "gold-gradient text-black border-transparent"
                  : "bg-white/5 border-white/10 text-muted-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {filtered.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <Calendar size={34} className="text-gold/40 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ivory">{t("لا توجد فواتير", "No receipts")}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("لم يتم تسجيل أي فواتير بعد", "No receipts recorded yet")}</p>
          </div>
        ) : (
          filtered.map((r) => {
            const remaining = Math.max(0, r.remainingAmount ?? 0);
            const isSettled = remaining <= 0.005;
            return (
              <div key={r.id} className="glass-card rounded-xl p-3 border border-white/10">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedReceiptId(r.id)}
                    className="min-w-0 flex-1 text-right"
                  >
                    <p className="text-sm font-bold text-gold numeric">{getReceiptNumber(r)}</p>
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5 flex items-center gap-1">
                      <Clock size={10} />
                      {new Date(r.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB", {
                        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
                      })}
                    </p>
                    {r.debtorName && (
                      <p className="text-[10px] text-ivory/80 truncate mt-0.5">{t("العميل:", "Customer:")} {r.debtorName}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5">
                      {t(`${r.items.length} صنف`, `${r.items.length} items`)} · {r.total.toFixed(2)} {settings.currency}
                    </p>
                  </button>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isSettled
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                        : "bg-red-500/15 text-red-300 border border-red-400/30"
                    }`}>
                      {isSettled ? t("مسددة", "Paid") : t(`متبقي ${remaining.toFixed(2)}`, `Due ${remaining.toFixed(2)}`)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedReceiptId(r.id)}
                        className="p-1.5 rounded-lg bg-gold/10 border border-gold/25 text-gold"
                        title={t("عرض", "View")}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => printReceipt(r, settings)}
                        className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-ivory"
                        title={t("طباعة", "Print")}
                      >
                        <Printer size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300"
                        title={t("حذف", "Delete")}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
