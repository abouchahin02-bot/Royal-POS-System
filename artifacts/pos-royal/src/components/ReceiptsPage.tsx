import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Printer,
  Eye,
  Trash2,
  Calendar,
  Clock,
} from "lucide-react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
import { getReceiptNumber, type InvoiceUpdateResult } from "../services/invoiceService";
import InvoiceReceiptModal from "./InvoiceReceiptModal";
import InvoiceEditModal, { type InvoiceEditDraft } from "./InvoiceEditModal";
import { printReceipt } from "./ReceiptPrinter";

interface ReceiptsPageProps {
  receipts: Receipt[];
  categories: CatalogCategory[];
  onUpdateReceipt: (id: string, draft: InvoiceEditDraft) => InvoiceUpdateResult;
  onDeleteReceipt: (id: string) => InvoiceUpdateResult;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function formatLatinDateTime(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes}`;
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
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null);
  const [editError, setEditError] = useState<string>("");
  const pushedRef = useRef(false);

  useEffect(() => {
    const onPop = () => {
      if (pushedRef.current) {
        pushedRef.current = false;
        if (editingReceipt) setEditingReceipt(null);
        else setSelectedReceiptId(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [editingReceipt]);

  const openReceipt = (id: string) => {
    setSelectedReceiptId(id);
    if (!pushedRef.current) {
      pushedRef.current = true;
      window.history.pushState({ receiptModal: true }, "");
    }
  };

  const closeReceipt = () => {
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
    } else {
      setSelectedReceiptId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = toLatinDigits(searchTerm.trim().toLowerCase());
    return receipts.filter((r) => {
      if (filterType !== "all" && (r.paymentMethod ?? "cash") !== filterType) return false;
      if (!q) return true;
      const num = toLatinDigits(getReceiptNumber(r).toLowerCase());
      const debtor = toLatinDigits((r.debtorName ?? "").toLowerCase());
      const phone = toLatinDigits((r.customerPhone ?? "").toLowerCase());
      const items = toLatinDigits(r.items.map((i) => i.name.toLowerCase()).join(" "));
      return num.includes(q) || debtor.includes(q) || phone.includes(q) || items.includes(q);
    });
  }, [receipts, searchTerm, filterType]);

  const selectedReceipt = selectedReceiptId
    ? receipts.find((r) => r.id === selectedReceiptId) ?? null
    : null;

  const handleDelete = (id: string) => {
    const result = onDeleteReceipt(id);
    if (!result.ok) {
      window.alert(toLatinDigits(result.error ?? t("تعذر حذف الفاتورة.", "Could not delete invoice.")));
      return;
    }
    if (selectedReceiptId === id) setSelectedReceiptId(null);
    if (editingReceipt?.id === id) setEditingReceipt(null);
  };

  const handleSaveEdit = async (draft: InvoiceEditDraft) => {
    if (!editingReceipt) return;
    setEditError("");
    const result = onUpdateReceipt(editingReceipt.id, draft);
    if (!result.ok) {
      setEditError(toLatinDigits(result.error ?? t("تعذر حفظ التعديلات.", "Could not save changes.")));
      return;
    }
    setEditingReceipt(null);
  };

  if (selectedReceipt) {
    return (
      <>
        <InvoiceReceiptModal
          receipt={selectedReceipt}
          categories={categories}
          onClose={closeReceipt}
          onEdit={(r) => setEditingReceipt(r)}
          onDelete={(id) => handleDelete(id)}
          skipDeleteConfirm={false}
        />
        {editingReceipt && (
          <InvoiceEditModal
            receipt={editingReceipt}
            receiptNumber={toLatinDigits(getReceiptNumber(editingReceipt))}
            categories={categories}
            currency={settings.currency}
            onClose={() => {
              setEditingReceipt(null);
              setEditError("");
            }}
            onSave={handleSaveEdit}
            validationError={editError}
          />
        )}
      </>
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
            const receiptNum = toLatinDigits(getReceiptNumber(r));
            const totalStr = toLatinDigits(r.total.toFixed(2));
            const remainingStr = toLatinDigits(remaining.toFixed(2));
            const dateStr = formatLatinDateTime(r.createdAt);
            return (
              <div key={r.id} className="glass-card rounded-xl p-3 border border-white/10">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openReceipt(r.id)}
                    className="min-w-0 flex-1 text-right"
                  >
                    <p className="text-sm font-bold text-gold numeric" dir="ltr">{receiptNum}</p>
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5 flex items-center gap-1">
                      <Clock size={10} />
                      <span dir="ltr">{dateStr}</span>
                    </p>
                    {r.debtorName && (
                      <p className="text-[10px] text-ivory/80 truncate mt-0.5">{t("العميل:", "Customer:")} {r.debtorName}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5" dir="ltr">
                      {t(`${r.items.length} صنف`, `${r.items.length} items`)} · {totalStr} {settings.currency}
                    </p>
                  </button>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isSettled
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                        : "bg-red-500/15 text-red-300 border border-red-400/30"
                    }`} dir="ltr">
                      {isSettled ? t("مسددة", "Paid") : t(`متبقي ${remainingStr}`, `Due ${remainingStr}`)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openReceipt(r.id)}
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
