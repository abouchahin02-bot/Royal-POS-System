import {
  import { Package } from "lucide-react";
import ProductsPage from "./ProductsPage";
  Download,
  Upload,
  Trash2,
  Info,
  Database,
  HandCoins,
  ChevronDown,
  ChevronLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  UserRound,
  CalendarDays,
  WalletCards,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { generateId, getActiveBranchId, saveCategories, saveReceipts } from "../services/localDB";
import { getReceiptNumber } from "../services/invoiceService";

interface MorePageProps {
  categories: CatalogCategory[];
  receipts: Receipt[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
}

export default function MorePage({ categories, receipts, onCategoriesChange, onReceiptsChange }: MorePageProps) {
  const { settings } = useSettings();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showDebtors, setShowDebtors] = useState(false);
  const [showProducts, setShowProducts] = useState(false);

  const debtorGroups = useMemo(() => {
    const groups = new Map<string, { name: string; receipts: Receipt[]; total: number }>();

    for (const receipt of receipts) {
      const remaining = receipt.remainingAmount ?? 0;
      const name = normalizeDebtorName(receipt.debtorName);
      if (remaining <= 0 || !name) continue;

      const key = name.toLocaleLowerCase();
      const current = groups.get(key) ?? { name, receipts: [], total: 0 };
      current.receipts.push(receipt);
      current.total += remaining;
      groups.set(key, current);
    }

    return [...groups.values()].sort((a, b) => b.total - a.total);
  }, [receipts]);

  const totalDebt = debtorGroups.reduce((sum, debtor) => sum + debtor.total, 0);

  const handleExport = () => {
    const data = {
      categories,
      receipts,
      settings,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `royal-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.categories) onCategoriesChange(data.categories);
        if (data.receipts) onReceiptsChange(data.receipts);
      } catch {
        alert("ملف غير صالح");
      }
    };
    input.click();
  };

  const handleClearData = () => {
    onCategoriesChange([]);
    onReceiptsChange([]);
    const branchId = getActiveBranchId();
    if (branchId) {
      saveCategories([], branchId);
      saveReceipts([], branchId);
    }
    setShowConfirmClear(false);
  };

  const totalProducts = categories.reduce((s, c) => s + c.items.length, 0);

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <h1 className="text-lg font-bold gold-text">المزيد</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3 flex items-center gap-2">
            <Database size={14} />
            ملخص البيانات
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-lg font-bold text-gold numeric">{totalProducts}</p>
              <p className="text-[10px] text-muted-foreground">منتج</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">{categories.length}</p>
              <p className="text-[10px] text-muted-foreground">فئة</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">{receipts.length}</p>
              <p className="text-[10px] text-muted-foreground">فاتورة</p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowProducts(true)}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0">
                <Package size={19} className="text-gold" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">إدارة المنتجات</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {totalProducts} منتج · {categories.length} فئة
                </p>
              </div>
            </div>
            <ChevronLeft size={18} className="text-muted-foreground" />
          </div>
        </button>
        <button
          type="button"
          onClick={() => setShowDebtors(true)}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-red-400/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
                <HandCoins size={19} className="text-red-300" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">المدينون</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {debtorGroups.length === 0
                    ? "لا توجد مبالغ مستحقة"
                    : `${debtorGroups.length} مدين · ${debtorGroups.reduce((sum, debtor) => sum + debtor.receipts.length, 0)} فاتورة`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-left">
                <p className="text-[10px] text-muted-foreground">إجمالي الدين</p>
                <p className="text-sm font-bold text-red-300 numeric">{totalDebt.toFixed(2)} {settings.currency}</p>
              </div>
              <ChevronLeft size={18} className="text-muted-foreground" />
            </div>
          </div>
        </button>

        <div className="space-y-2">
          <button
            onClick={handleExport}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-gold/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
              <Download size={18} className="text-green-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">تصدير البيانات</p>
              <p className="text-[10px] text-muted-foreground">حفظ نسخة احتياطية</p>
            </div>
          </button>

          <button
            onClick={handleImport}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-gold/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <Upload size={18} className="text-blue-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">استيراد البيانات</p>
              <p className="text-[10px] text-muted-foreground">استعادة نسخة احتياطية</p>
            </div>
          </button>

          <button
            onClick={() => setShowConfirmClear(true)}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-red-500/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
              <Trash2 size={18} className="text-red-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">مسح جميع البيانات</p>
              <p className="text-[10px] text-muted-foreground">حذف كل البيانات المحلية</p>
            </div>
          </button>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Info size={14} className="text-gold" />
            <h3 className="text-sm font-semibold text-gold">حول التطبيق</h3>
          </div>
          <p className="text-xs text-muted-foreground">Royal POS - النسخة الملكية</p>
          <p className="text-[10px] text-muted-foreground mt-1">نظام نقاط البيع مع تخزين محلي آمن</p>
        </div>
      </div>

      {showConfirmClear && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 animate-fade-in">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowConfirmClear(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center">
            <Trash2 size={32} className="text-red-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">تأكيد الحذف</h3>
            <p className="text-xs text-muted-foreground mb-4">سيتم حذف جميع البيانات بشكل نهائي</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConfirmClear(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-ivory"
              >
                إلغاء
              </button>
              <button
                onClick={handleClearData}
                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold"
              >
                حذف الكل
              </button>
            </div>
          </div>
        </div>
      )}

      {showDebtors && (
        <DebtorsPage
          debtors={debtorGroups}
          receipts={receipts}
          totalDebt={totalDebt}
          currency={settings.currency}
          onClose={() => setShowDebtors(false)}
          onReceiptsChange={onReceiptsChange}
        />
      )}
            {showProducts && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black animate-fade-in" dir="rtl">
          <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowProducts(false)}
              className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground"
              aria-label="العودة"
            >
              <ArrowRight size={18} />
            </button>
            <h2 className="text-lg font-bold gold-text">إدارة المنتجات</h2>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ProductsPage categories={categories} onCategoriesChange={onCategoriesChange} />
          </div>
        </div>
      )}
    </div>
  );
}

function normalizeDebtorName(name?: string) {
  return name?.trim().replace(/\s+/g, " ") ?? "";
}

function DebtorsPage({
  debtors,
  receipts,
  totalDebt,
  currency,
  onClose,
  onReceiptsChange,
}: {
  debtors: { name: string; receipts: Receipt[]; total: number }[];
  receipts: Receipt[];
  totalDebt: number;
  currency: string;
  onClose: () => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
}) {
  const [expandedDebtor, setExpandedDebtor] = useState<string | null>(null);
  const [partialReceiptId, setPartialReceiptId] = useState<string | null>(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");

  const settleReceipt = (receiptId: string) => {
    onReceiptsChange(
      updateReceiptBalances(receipts, (receipt) => receipt.id === receiptId),
    );
    setPartialReceiptId(null);
    setPartialAmount("");
    setPaymentError("");
  };

  const settleDebtor = (debtorName: string) => {
    const debtorKey = normalizeDebtorName(debtorName).toLocaleLowerCase();
    onReceiptsChange(
      updateReceiptBalances(
        receipts,
        (receipt) => normalizeDebtorName(receipt.debtorName).toLocaleLowerCase() === debtorKey,
      ),
    );
    setPartialReceiptId(null);
    setPartialAmount("");
    setPaymentError("");
  };

  const submitPartialPayment = (receiptId: string) => {
    const receipt = receipts.find((item) => item.id === receiptId);
    const amount = Number(partialAmount.replace(",", "."));
    const remaining = receipt?.remainingAmount ?? 0;

    if (!receipt || !Number.isFinite(amount) || amount <= 0) {
      setPaymentError("أدخل مبلغاً أكبر من صفر.");
      return;
    }
    if (amount > remaining + 0.005) {
      setPaymentError(`المبلغ لا يتجاوز ${remaining.toFixed(2)} ${currency}.`);
      return;
    }

    const nextReceipts = receipts.map((item) => {
      if (item.id !== receiptId) return item;
      const nextRemaining = Math.max(0, remaining - amount);
      const paidAt = Date.now();
      return {
        ...item,
        paymentMethod: "partial" as const,
        paidAmount: Math.min(item.total, (item.paidAmount ?? 0) + amount),
        remainingAmount: nextRemaining,
        updatedAt: paidAt,
        paymentHistory: [
          ...(item.paymentHistory ?? []),
          { id: generateId(), at: paidAt, amount, kind: "partial" as const },
        ],
      };
    });

    onReceiptsChange(nextReceipts);
    setPartialReceiptId(null);
    setPartialAmount("");
    setPaymentError("");
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black flex flex-col animate-fade-in" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-ivory hover:border-gold/40"
          aria-label="العودة"
        >
          <ArrowRight size={18} />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-bold gold-text">المدينون</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            متابعة وتسديد الأرصدة المستحقة
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-20 space-y-3">
        <div className="glass-card rounded-2xl p-4 border border-red-400/20 bg-red-500/5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-500/10 flex items-center justify-center">
                <HandCoins size={21} className="text-red-300" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">إجمالي الدين</p>
                <p className="text-xl font-bold text-red-300 numeric mt-1">{totalDebt.toFixed(2)} {currency}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground numeric">{debtors.length} مدين</p>
          </div>
        </div>

        {debtors.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <CheckCircle2 size={34} className="text-green-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ivory">لا توجد ديون مستحقة</p>
            <p className="text-xs text-muted-foreground mt-1">تم تسديد جميع الأرصدة</p>
          </div>
        ) : (
          debtors.map((debtor) => {
            const debtorKey = normalizeDebtorName(debtor.name).toLocaleLowerCase();
            const isExpanded = expandedDebtor === debtorKey;

            return (
              <div key={debtorKey} className="glass-card rounded-2xl overflow-hidden border border-white/10">
                <button
                  type="button"
                  onClick={() => setExpandedDebtor(isExpanded ? null : debtorKey)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                      <UserRound size={18} className="text-red-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ivory truncate">{debtor.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {debtor.receipts.length} {debtor.receipts.length === 1 ? "فاتورة" : "فواتير"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left">
                      <p className="text-sm font-bold text-red-300 numeric">{debtor.total.toFixed(2)} {currency}</p>
                      <p className="text-[10px] text-muted-foreground">مستحق</p>
                    </div>
                    <ChevronDown
                      size={18}
                      className={`text-muted-foreground transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-white/10 px-3 pb-3">
                    <div className="flex items-center justify-between gap-2 py-3">
                      <p className="text-[10px] text-muted-foreground">فواتير {debtor.name}</p>
                      <button
                        type="button"
                        onClick={() => settleDebtor(debtor.name)}
                        className="text-[11px] font-semibold text-green-300 hover:text-green-200 flex items-center gap-1"
                      >
                        <CheckCircle2 size={14} />
                        تسديد الكل
                      </button>
                    </div>
                    <div className="space-y-2">
                      {debtor.receipts.map((receipt) => (
                        <div key={receipt.id} className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2 min-w-0">
                              <FileText size={15} className="text-gold mt-0.5 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-ivory">
                                  فاتورة {getReceiptNumber(receipt)}
                                </p>
                                 <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                                   <CalendarDays size={11} />
                                   {new Date(receipt.createdAt).toLocaleString("ar-DZ", {
                                     day: "2-digit",
                                     month: "short",
                                     year: "numeric",
                                     hour: "2-digit",
                                     minute: "2-digit",
                                   })}
                                 </p>
                              </div>
                            </div>
                            <p className="text-sm font-bold text-red-300 numeric shrink-0">
                              {(receipt.remainingAmount ?? 0).toFixed(2)} {currency}
                            </p>
                          </div>
                           <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                             <div className="rounded-lg bg-white/[0.03] px-2 py-2">
                               <p className="text-[9px] text-muted-foreground">الإجمالي</p>
                               <p className="text-[11px] text-ivory numeric mt-1">
                                 {receipt.total.toFixed(2)}
                               </p>
                             </div>
                             <div className="rounded-lg bg-green-500/5 px-2 py-2">
                               <p className="text-[9px] text-muted-foreground">المدفوع</p>
                               <p className="text-[11px] text-green-300 numeric mt-1">
                                 {(receipt.paidAmount ?? 0).toFixed(2)}
                               </p>
                             </div>
                             <div className="rounded-lg bg-red-500/5 px-2 py-2">
                               <p className="text-[9px] text-muted-foreground">المتبقي</p>
                               <p className="text-[11px] text-red-300 numeric mt-1">
                                 {(receipt.remainingAmount ?? 0).toFixed(2)}
                               </p>
                             </div>
                           </div>
                          <div className="flex items-center justify-between gap-3 mt-3 pt-2 border-t border-white/10">
                            <p className="text-[10px] text-muted-foreground truncate">
                              {receipt.items.map((item) => `${item.name} × ${item.qty}`).join("، ")}
                            </p>
                             <div className="flex items-center gap-1.5 shrink-0">
                               <button
                                 type="button"
                                 onClick={() => {
                                   setPartialReceiptId(receipt.id);
                                   setPartialAmount("");
                                   setPaymentError("");
                                 }}
                                 className="rounded-lg bg-gold/10 border border-gold/20 text-gold px-2.5 py-1.5 text-[10px] font-semibold hover:bg-gold/20 flex items-center gap-1"
                               >
                                 <WalletCards size={12} />
                                 تسديد جزئي
                               </button>
                               <button
                                 type="button"
                                 onClick={() => settleReceipt(receipt.id)}
                                 className="rounded-lg bg-green-500/10 border border-green-400/20 text-green-300 px-2.5 py-1.5 text-[10px] font-semibold hover:bg-green-500/20"
                               >
                                 تسديد كامل
                               </button>
                             </div>
                          </div>
                           {partialReceiptId === receipt.id && (
                             <form
                               className="mt-3 rounded-xl border border-gold/20 bg-gold/5 p-3"
                               onSubmit={(event) => {
                                 event.preventDefault();
                                 submitPartialPayment(receipt.id);
                               }}
                             >
                               <p className="text-[10px] text-gold mb-2">أدخل قيمة الدفعة الجزئية</p>
                               <div className="flex items-center gap-2">
                                 <input
                                   type="number"
                                   min="0.01"
                                   max={receipt.remainingAmount ?? 0}
                                   step="0.01"
                                   inputMode="decimal"
                                   value={partialAmount}
                                   onChange={(event) => {
                                     setPartialAmount(event.target.value);
                                     setPaymentError("");
                                   }}
                                   placeholder={`حتى ${(receipt.remainingAmount ?? 0).toFixed(2)}`}
                                   className="min-w-0 flex-1 rounded-lg border border-gold/20 bg-black/30 px-3 py-2 text-sm text-ivory numeric focus:outline-none focus:border-gold/60"
                                   dir="ltr"
                                   autoFocus
                                 />
                                 <button
                                   type="submit"
                                   className="rounded-lg bg-green-500/15 border border-green-400/25 px-3 py-2 text-[10px] font-semibold text-green-300 hover:bg-green-500/25"
                                 >
                                   حفظ الدفعة
                                 </button>
                               </div>
                               <div className="flex items-center justify-between gap-2 mt-2">
                                 <p className="text-[10px] text-red-300 min-h-4">{paymentError}</p>
                                 <button
                                   type="button"
                                   onClick={() => {
                                     setPartialReceiptId(null);
                                     setPartialAmount("");
                                     setPaymentError("");
                                   }}
                                   className="text-[10px] text-muted-foreground hover:text-ivory"
                                 >
                                   إلغاء
                                 </button>
                               </div>
                             </form>
                           )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function updateReceiptBalances(
  receipts: Receipt[],
  shouldSettle: (receipt: Receipt) => boolean,
) {
  const settledIds = new Set(
    receipts
      .filter(shouldSettle)
      .map((receipt) => receipt.id),
  );

  return receipts
    .map((receipt) => {
      if (!settledIds.has(receipt.id)) return receipt;
      const amount = receipt.remainingAmount ?? 0;
      const paidAt = Date.now();
      return {
            ...receipt,
            paidAmount: (receipt.paidAmount ?? 0) + (receipt.remainingAmount ?? 0),
            remainingAmount: 0,
            updatedAt: paidAt,
            paymentHistory: amount > 0
              ? [
                  ...(receipt.paymentHistory ?? []),
                  { id: generateId(), at: paidAt, amount, kind: "full" as const },
                ]
              : receipt.paymentHistory,
          };
    });
}
