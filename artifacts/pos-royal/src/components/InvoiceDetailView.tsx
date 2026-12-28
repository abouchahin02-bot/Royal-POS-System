import { useState } from "react";
import {
  ArrowRight,
  Printer,
  Download,
  Share2,
  Edit2,
  X,
  Check,
  Clock,
  User,
  Phone,
  Banknote,
  HandCoins,
  History,
  Calendar,
} from "lucide-react";
import type { Receipt, AppSettings, ReceiptEditEntry } from "../types";
import { useLanguage } from "../lib/language";
import { getCartItemTotal } from "../types";

interface InvoiceDetailViewProps {
  receipt: Receipt;
  receiptNumber: string;
  settings: AppSettings;
  currency: string;
  editHistory?: ReceiptEditEntry[];
  onBack: () => void;
  onEdit: () => void;
  onDirectPrint: () => void;
  onDownload: () => void;
  onShare: () => void | Promise<void>;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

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
  const { t, language } = useLanguage();
  const [showHistory, setShowHistory] = useState(false);

  const paid = receipt.paidAmount ?? 0;
  const remaining = Math.max(0, receipt.remainingAmount ?? 0);
  const isSettled = remaining <= 0.005;

  const methodLabels: Record<string, string> = {
    cash: t("نقداً", "Cash"),
    credit: t("دين", "Credit"),
    partial: t("جزئي", "Partial"),
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col animate-fade-in" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-ivory hover:border-gold/40 shrink-0"
            aria-label={t("العودة", "Back")}
          >
            <ArrowRight size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold gold-text truncate">{t("فاتورة", "Invoice")} {receiptNumber}</h2>
            <p className="text-[10px] text-muted-foreground numeric mt-0.5">
              {new Date(receipt.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onDirectPrint} className="p-2 rounded-lg bg-gold/10 border border-gold/25 text-gold" title={t("طباعة", "Print")}>
            <Printer size={16} />
          </button>
          <button type="button" onClick={onDownload} className="p-2 rounded-lg bg-white/5 border border-white/10 text-ivory" title={t("تنزيل", "Download")}>
            <Download size={16} />
          </button>
          <button type="button" onClick={() => void onShare()} className="p-2 rounded-lg bg-white/5 border border-white/10 text-ivory" title={t("مشاركة", "Share")}>
            <Share2 size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-20">
        {/* ملخص الفاتورة */}
        <div className="glass-card rounded-2xl p-4 border border-gold/25">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-muted-foreground">{t("الحالة", "Status")}</span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${isSettled ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30" : "bg-red-500/15 text-red-300 border border-red-400/30"}`}>
              {isSettled ? t("مسددة", "Paid") : t(`متبقي ${remaining.toFixed(2)} ${currency}`, `Due ${remaining.toFixed(2)} ${currency}`)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/[0.03] p-2">
              <p className="text-[10px] text-muted-foreground">{t("الإجمالي", "Total")}</p>
              <p className="text-base font-bold text-gold numeric mt-1">{receipt.total.toFixed(2)}</p>
            </div>
            <div className="rounded-xl bg-emerald-500/5 p-2">
              <p className="text-[10px] text-muted-foreground">{t("المدفوع", "Paid")}</p>
              <p className="text-base font-bold text-emerald-300 numeric mt-1">{paid.toFixed(2)}</p>
            </div>
            <div className="rounded-xl bg-red-500/5 p-2">
              <p className="text-[10px] text-muted-foreground">{t("المتبقي", "Remaining")}</p>
              <p className="text-base font-bold text-red-300 numeric mt-1">{remaining.toFixed(2)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3 text-[11px]">
            <div className="rounded-lg bg-white/[0.03] p-2 flex items-center gap-2">
              <Banknote size={14} className="text-gold shrink-0" />
              <span className="text-muted-foreground">{t("طريقة الدفع:", "Payment:")}</span>
              <span className="text-ivory font-semibold">{methodLabels[receipt.paymentMethod ?? "cash"] ?? receipt.paymentMethod}</span>
            </div>
            {receipt.discount > 0 && (
              <div className="rounded-lg bg-white/[0.03] p-2 flex items-center gap-2">
                <span className="text-muted-foreground">{t("الخصم:", "Discount:")}</span>
                <span className="text-ivory font-semibold numeric">{receipt.discount.toFixed(2)} {currency}</span>
              </div>
            )}
          </div>
        </div>

        {/* بيانات العميل */}
        {(receipt.debtorName || receipt.customerPhone) && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20 space-y-2">
            <p className="text-xs font-bold text-gold">{t("بيانات العميل", "Customer Info")}</p>
            {receipt.debtorName && (
              <div className="flex items-center gap-2 text-xs">
                <User size={14} className="text-gold shrink-0" />
                <span className="text-muted-foreground">{t("الاسم:", "Name:")}</span>
                <span className="text-ivory font-medium">{receipt.debtorName}</span>
              </div>
            )}
            {receipt.customerPhone && (
              <div className="flex items-center gap-2 text-xs">
                <Phone size={14} className="text-gold shrink-0" />
                <span className="text-muted-foreground">{t("الهاتف:", "Phone:")}</span>
                <span className="text-ivory font-medium numeric" dir="ltr">{receipt.customerPhone}</span>
              </div>
            )}
          </div>
        )}

        {/* الأصناف */}
        <div className="glass-card rounded-2xl p-4 border border-gold/20">
          <p className="text-xs font-bold text-gold mb-3">{t(`الأصناف (${receipt.items.length})`, `Items (${receipt.items.length})`)}</p>
          <div className="space-y-2">
            {receipt.items.map((item, idx) => {
              const lineTotal = getCartItemTotal(item);
              return (
                <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ivory truncate">{item.name}</p>
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5">
                      {item.isWeighted ? `${item.qty} ${t("كغ", "kg")}` : item.qty} × {item.price.toFixed(2)} {currency}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-gold numeric shrink-0">{lineTotal.toFixed(2)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* سجل الدفعات */}
        {receipt.paymentHistory && receipt.paymentHistory.length > 0 && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20">
            <p className="text-xs font-bold text-gold mb-2 flex items-center gap-1.5">
              <History size={13} /> {t("سجل الدفعات", "Payment History")}
            </p>
            <div className="space-y-1.5">
              {receipt.paymentHistory.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-2 text-[11px]">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar size={11} />
                    {new Date(p.at).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}
                  </span>
                  <span className="text-emerald-300 font-bold numeric">+{p.amount.toFixed(2)} {currency}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* سجل التعديلات */}
        {editHistory.length > 0 && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-xs font-bold text-gold"
            >
              <span className="flex items-center gap-1.5">
                <History size={13} /> {t("سجل التعديلات", "Edit History")}
              </span>
              <span>{showHistory ? "−" : "+"}</span>
            </button>
            {showHistory && (
              <div className="mt-2 space-y-1.5">
                {editHistory.map((e, idx) => (
                  <div key={idx} className="rounded-lg bg-white/[0.03] px-2.5 py-2 text-[11px]">
                    <p className="text-ivory">{e.description}</p>
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5">
                      {new Date(e.editedAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
