import ProductsPage, { OrderReceiptPage, buildOrderSlipItems } from "./ProductsPage";
import {
  Package, Download, Upload, Trash2, Info, Database, HandCoins, ChevronDown,
  ChevronLeft, ArrowRight, CheckCircle2, FileText, UserRound, CalendarDays,
  WalletCards, Search, X, ClipboardList, PackagePlus,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { useLanguage, translateCategoryName } from "../lib/language";
import { generateId, getActiveBranchId, saveCategories, saveReceipts } from "../services/localDB";
import { getReceiptNumber } from "../services/invoiceService";
import InvoiceDetailView from "./InvoiceDetailView";
import { printReceipt } from "./ReceiptPrinter";
import StockReceiptPage from "./StockReceiptPage";

interface MorePageProps {
  categories: CatalogCategory[];
  receipts: Receipt[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
  /** ✅ يُستدعى عند طلب فتح إدارة المنتجات (يُتحقق من القفل في App.tsx) */
  onRequestManageProducts?: () => void;
}

export default function MorePage({
  categories,
  receipts,
  onCategoriesChange,
  onReceiptsChange,
  onRequestManageProducts,
}: MorePageProps) {
  const { settings } = useSettings();
  const { t, language } = useLanguage();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showDebtors, setShowDebtors] = useState(false);
  const [showOrderReceipt, setShowOrderReceipt] = useState(false);
  const [showStockReceipt, setShowStockReceipt] = useState(false);

  const orderSlipCount = useMemo(
    () => buildOrderSlipItems(categories, Boolean(settings.allowZeroStockSale)).length,
    [categories, settings.allowZeroStockSale],
  );

  const debtorGroups = useMemo(() => {
    const groups = new Map<string, { name: string; receipts: Receipt[]; total: number }>();
    for (const receipt of receipts) {
      const name = normalizeDebtorName(receipt.debtorName);
      if (!name) continue;
      const remaining = Math.max(0, receipt.remainingAmount ?? 0);
      const key = name.toLocaleLowerCase();
      const current = groups.get(key) ?? { name, receipts: [], total: 0 };
      current.receipts.push(receipt);
      current.total += remaining;
      groups.set(key, current);
    }
    return [...groups.values()].sort((a, b) => b.total - a.total);
  }, [receipts]);

  const totalDebt = debtorGroups.reduce((sum, debtor) => sum + debtor.total, 0);
  const activeDebtorCount = debtorGroups.filter((debtor) => debtor.total > 0.005).length;
  const totalDebtorInvoices = debtorGroups.reduce((sum, debtor) => sum + debtor.receipts.length, 0);

  const handleExport = () => {
    const data = { categories, receipts, settings, exportedAt: new Date().toISOString() };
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
        alert(t("ملف غير صالح", "Invalid file"));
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

  // ✅ حساب إجمالي البيع والتكلفة من الفئات
  const { totalSalesValue, totalCostValue } = useMemo(() => {
    let sales = 0;
    let cost = 0;
    for (const cat of categories) {
      for (const p of cat.items) {
        if ((p.variants ?? []).length > 0) {
          for (const v of p.variants) {
            sales += (v.price || 0) * (v.stock || 0);
            cost += (v.cost || 0) * (v.stock || 0);
          }
        } else {
          sales += (p.price || 0) * (p.stock || 0);
          cost += (p.cost || 0) * (p.stock || 0);
        }
      }
    }
    return { totalSalesValue: sales, totalCostValue: cost };
  }, [categories]);

  return (
    <div className="flex flex-col h-full pb-16" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <h1 className="text-lg font-bold gold-text">{t("المزيد", "More")}</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {/* ملخص البيانات مع إجمالي البيع والتكلفة */}
        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3 flex items-center gap-2">
            <Database size={14} /> {t("ملخص البيانات", "Data Summary")}
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div><p className="text-lg font-bold text-gold numeric">{totalProducts}</p><p className="text-[10px] text-muted-foreground">{t("منتج", "Products")}</p></div>
            <div><p className="text-lg font-bold text-gold numeric">{categories.length}</p><p className="text-[10px] text-muted-foreground">{t("فئة", "Categories")}</p></div>
            <div><p className="text-lg font-bold text-gold numeric">{receipts.length}</p><p className="text-[10px] text-muted-foreground">{t("فاتورة", "Receipts")}</p></div>
          </div>
          <div className="h-px bg-white/10 my-3" />
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-lg bg-emerald-500/5 border border-emerald-400/20 p-2">
              <p className="text-[10px] text-muted-foreground">{t("إجمالي البيع", "Total Sales Value")}</p>
              <p className="text-base font-bold text-emerald-300 numeric mt-1">{totalSalesValue.toFixed(2)} {settings.currency}</p>
            </div>
            <div className="rounded-lg bg-amber-500/5 border border-amber-400/20 p-2">
              <p className="text-[10px] text-muted-foreground">{t("إجمالي التكلفة", "Total Cost Value")}</p>
              <p className="text-base font-bold text-amber-300 numeric mt-1">{totalCostValue.toFixed(2)} {settings.currency}</p>
            </div>
          </div>
        </div>

        {/* إدارة المنتجات - يفتحها App.tsx مع القفل */}
        <button
          type="button"
          onClick={() => onRequestManageProducts?.()}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0"><Package size={19} className="text-gold" /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">{t("إدارة المنتجات", "Manage Products")}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{t(`${totalProducts} منتج · ${categories.length} فئة`, `${totalProducts} products · ${categories.length} categories`)}</p>
              </div>
            </div>
            <ChevronLeft size={18} className="text-muted-foreground" />
          </div>
        </button>

        <button type="button" onClick={() => setShowOrderReceipt(true)} className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0"><ClipboardList size={19} className="text-amber-300" /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">{t("وصل الطلب (النواقص)", "Order Slip (Shortages)")}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{t(`منخفض المخزون ومنتهي الصلاحية${!settings.allowZeroStockSale ? " والمنعدم" : ""}`, `Low stock and expired${!settings.allowZeroStockSale ? " and out of stock" : ""}`)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {orderSlipCount > 0 && <span className="rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-xs font-bold text-red-300 numeric">{orderSlipCount}</span>}
              <ChevronLeft size={18} className="text-muted-foreground" />
            </div>
          </div>
        </button>

        <button type="button" onClick={() => setShowStockReceipt(true)} className="w-full glass-card rounded-xl p-4 text-right hover:border-emerald-400/40 transition-all">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0"><PackagePlus size={19} className="text-emerald-300" /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">{t("وصل الاستلام (إدخال مخزون)", "Stock Receipt (Add Stock)")}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{t("إضافة مخزون بالصناديق والوحدات أو بالكيلوغرام", "Add stock by boxes, units or kg")}</p>
              </div>
            </div>
            <ChevronLeft size={18} className="text-muted-foreground" />
          </div>
        </button>

        <button type="button" onClick={() => setShowDebtors(true)} className="w-full glass-card rounded-xl p-4 text-right hover:border-red-400/40 transition-all">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0"><HandCoins size={19} className="text-red-300" /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">{t("المدينون", "Debtors")}</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {totalDebtorInvoices === 0
                    ? t("لا توجد مبالغ مستحقة", "No outstanding amounts")
                    : t(`${activeDebtorCount} مدين · ${totalDebtorInvoices} فاتورة`, `${activeDebtorCount} debtors · ${totalDebtorInvoices} invoices`)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-left">
                <p className="text-[10px] text-muted-foreground">{t("إجمالي الدين", "Total Debt")}</p>
                <p className="text-sm font-bold text-red-300 numeric">{totalDebt.toFixed(2)} {settings.currency}</p>
              </div>
              <ChevronLeft size={18} className="text-muted-foreground" />
            </div>
          </div>
        </button>

        {/* البيانات (تصدير/استيراد/مسح) */}
        <div className="glass-card rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-gold flex items-center gap-2">
            <Database size={14} /> {t("البيانات", "Data")}
          </h3>
          <div className="space-y-2">
            <button type="button" onClick={handleExport} className="w-full flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-right hover:border-gold/30 transition-all">
              <div className="w-9 h-9 rounded-lg bg-green-500/10 flex items-center justify-center shrink-0"><Download size={17} className="text-green-400" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ivory">{t("تصدير البيانات", "Export Data")}</p>
                <p className="text-[10px] text-muted-foreground">{t("حفظ نسخة احتياطية", "Save backup")}</p>
              </div>
            </button>
            <button type="button" onClick={handleImport} className="w-full flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-right hover:border-gold/30 transition-all">
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0"><Upload size={17} className="text-blue-400" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ivory">{t("استيراد البيانات", "Import Data")}</p>
                <p className="text-[10px] text-muted-foreground">{t("استعادة نسخة احتياطية", "Restore backup")}</p>
              </div>
            </button>
            <button type="button" onClick={() => setShowConfirmClear(true)} className="w-full flex items-center gap-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-right hover:border-red-500/40 transition-all">
              <div className="w-9 h-9 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0"><Trash2 size={17} className="text-red-400" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ivory">{t("مسح جميع البيانات", "Clear All Data")}</p>
                <p className="text-[10px] text-muted-foreground">{t("حذف كل البيانات المحلية", "Delete all local data")}</p>
              </div>
            </button>
          </div>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2"><Info size={14} className="text-gold" /><h3 className="text-sm font-semibold text-gold">{t("حول التطبيق", "About")}</h3></div>
          <p className="text-xs text-muted-foreground">{t("Royal POS - النسخة الملكية", "Royal POS - Royal Edition")}</p>
          <p className="text-[10px] text-muted-foreground mt-1">{t("نظام نقاط البيع مع تخزين محلي آمن", "Point of sale system with secure local storage")}</p>
        </div>
      </div>

      {showConfirmClear && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-6 animate-fade-in" dir={language === "ar" ? "rtl" : "ltr"}>
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowConfirmClear(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center">
            <Trash2 size={32} className="text-red-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">{t("تأكيد الحذف", "Confirm Delete")}</h3>
            <p className="text-xs text-muted-foreground mb-4">{t("سيتم حذف جميع البيانات بشكل نهائي", "All data will be permanently deleted")}</p>
            <div className="flex gap-2">
              <button onClick={() => setShowConfirmClear(false)} className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-ivory">{t("إلغاء", "Cancel")}</button>
              <button onClick={handleClearData} className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold">{t("حذف الكل", "Delete All")}</button>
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

      {showOrderReceipt && <OrderReceiptPage categories={categories} onClose={() => setShowOrderReceipt(false)} />}

      {showStockReceipt && (
        <StockReceiptPage categories={categories} onCategoriesChange={onCategoriesChange} onClose={() => setShowStockReceipt(false)} />
      )}
    </div>
  );
}

function normalizeDebtorName(name?: string) {
  return name?.trim().replace(/\s+/g, " ") ?? "";
}

function DebtorsPage({
  debtors, receipts, totalDebt, currency, onClose, onReceiptsChange,
}: {
  debtors: { name: string; receipts: Receipt[]; total: number }[];
  receipts: Receipt[];
  totalDebt: number;
  currency: string;
  onClose: () => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
}) {
  const { settings } = useSettings();
  const { t, language } = useLanguage();
  const [expandedDebtor, setExpandedDebtor] = useState<string | null>(null);
  const [partialReceiptId, setPartialReceiptId] = useState<string | null>(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);

  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredDebtors = useMemo(() => {
    if (!normalizedQuery) return debtors;
    return debtors
      .map((debtor) => {
        const nameMatch = debtor.name.toLowerCase().includes(normalizedQuery);
        if (nameMatch) return debtor;
        const matchedReceipts = debtor.receipts.filter((receipt) => {
          const receiptNo = getReceiptNumber(receipt).toLowerCase();
          const phone = (receipt.customerPhone ?? "").toLowerCase();
          const itemsText = receipt.items.map((item) => item.name.toLowerCase()).join(" ");
          return receiptNo.includes(normalizedQuery) || phone.includes(normalizedQuery) || itemsText.includes(normalizedQuery);
        });
        if (matchedReceipts.length > 0) {
          return { ...debtor, receipts: matchedReceipts, total: matchedReceipts.reduce((sum, receipt) => sum + Math.max(0, receipt.remainingAmount ?? 0), 0) };
        }
        return null;
      })
      .filter((debtor): debtor is { name: string; receipts: Receipt[]; total: number } => debtor !== null);
  }, [debtors, normalizedQuery]);

  const activeDebtorsCount = debtors.filter((debtor) => debtor.total > 0.005).length;
  const selectedReceipt = selectedReceiptId ? receipts.find((receipt) => receipt.id === selectedReceiptId) ?? null : null;

  const settleReceipt = (receiptId: string) => {
    onReceiptsChange(updateReceiptBalances(receipts, (receipt) => receipt.id === receiptId));
    setPartialReceiptId(null); setPartialAmount(""); setPaymentError("");
  };

  const settleDebtor = (debtorName: string) => {
    const debtorKey = normalizeDebtorName(debtorName).toLocaleLowerCase();
    onReceiptsChange(updateReceiptBalances(receipts, (receipt) => normalizeDebtorName(receipt.debtorName).toLocaleLowerCase() === debtorKey));
    setPartialReceiptId(null); setPartialAmount(""); setPaymentError("");
  };

  const submitPartialPayment = (receiptId: string) => {
    const receipt = receipts.find((item) => item.id === receiptId);
    const amount = Number(partialAmount.replace(",", "."));
    const remaining = receipt?.remainingAmount ?? 0;
    if (!receipt || !Number.isFinite(amount) || amount <= 0) {
      setPaymentError(t("أدخل مبلغاً أكبر من صفر.", "Enter an amount greater than zero."));
      return;
    }
    if (amount > remaining + 0.005) {
      setPaymentError(t(`المبلغ لا يتجاوز ${remaining.toFixed(2)} ${currency}.`, `Amount cannot exceed ${remaining.toFixed(2)} ${currency}.`));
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
        paymentHistory: [...(item.paymentHistory ?? []), { id: generateId(), at: paidAt, amount, kind: "partial" as const }],
      };
    });
    onReceiptsChange(nextReceipts);
    setPartialReceiptId(null); setPartialAmount(""); setPaymentError("");
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black flex flex-col animate-fade-in" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
        <button type="button" onClick={onClose} className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-ivory hover:border-gold/40" aria-label={t("العودة", "Back")}><ArrowRight size={18} /></button>
        <div className="min-w-0">
          <h2 className="text-lg font-bold gold-text">{t("المدينون", "Debtors")}</h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">{t("متابعة وتسديد الأرصدة المستحقة", "Track and settle outstanding balances")}</p>
        </div>
      </div>

      <div className="px-4 pt-3 pb-2 shrink-0">
        <div className="glass-card rounded-xl px-3 py-2 flex items-center gap-2 border border-gold/25">
          <Search size={16} className="text-gold shrink-0" />
          <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={t("ابحث باسم المدين، رقم الفاتورة، الهاتف أو المنتج...", "Search by debtor, invoice no., phone or product...")} className="w-full bg-transparent text-xs text-ivory placeholder:text-muted-foreground/50 focus:outline-none" />
          {searchTerm && <button type="button" onClick={() => setSearchTerm("")} className="p-1 text-muted-foreground hover:text-ivory shrink-0" aria-label={t("مسح البحث", "Clear search")}><X size={14} /></button>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 pb-20 space-y-3">
        <div className="glass-card rounded-2xl p-4 border border-red-400/20 bg-red-500/5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-500/10 flex items-center justify-center"><HandCoins size={21} className="text-red-300" /></div>
              <div>
                <p className="text-xs text-muted-foreground">{t("إجمالي الدين", "Total Debt")}</p>
                <p className="text-xl font-bold text-red-300 numeric mt-1">{totalDebt.toFixed(2)} {currency}</p>
              </div>
            </div>
            <div className="text-left">
              <p className="text-xs text-muted-foreground numeric">{t(`${activeDebtorsCount} مدين`, `${activeDebtorsCount} debtors`)}</p>
              {activeDebtorsCount === 0 && debtors.length > 0 && <p className="text-[10px] text-green-400 mt-0.5">{t("جميع الحسابات مسددة", "All accounts settled")}</p>}
            </div>
          </div>
        </div>

        {filteredDebtors.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <CheckCircle2 size={34} className="text-green-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ivory">{normalizedQuery ? t("لا توجد نتائج مطابقة للبحث", "No results match search") : t("لا توجد ديون مستحقة", "No outstanding debts")}</p>
            <p className="text-xs text-muted-foreground mt-1">{normalizedQuery ? t("جرب كلمة بحث أخرى", "Try another search term") : t("تم تسديد جميع الأرصدة", "All balances are settled")}</p>
          </div>
        ) : (
          filteredDebtors.map((debtor) => {
            const debtorKey = normalizeDebtorName(debtor.name).toLocaleLowerCase();
            const isExpanded = expandedDebtor === debtorKey;
            const isDebtorSettled = debtor.total <= 0.005;
            return (
              <div key={debtorKey} className="glass-card rounded-2xl overflow-hidden border border-white/10">
                <button type="button" onClick={() => setExpandedDebtor(isExpanded ? null : debtorKey)} className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isDebtorSettled ? "bg-green-500/10" : "bg-red-500/10"}`}><UserRound size={18} className={isDebtorSettled ? "text-green-300" : "text-red-300"} /></div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ivory truncate">{debtor.name}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{t(`${debtor.receipts.length} فاتورة`, `${debtor.receipts.length} invoices`)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left">
                      <p className={`text-sm font-bold numeric ${isDebtorSettled ? "text-green-300" : "text-red-300"}`}>{debtor.total.toFixed(2)} {currency}</p>
                      <p className="text-[10px] text-muted-foreground">{isDebtorSettled ? t("مسدد بالكامل", "Fully Paid") : t("مستحق", "Due")}</p>
                    </div>
                    <ChevronDown size={18} className={`text-muted-foreground transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-white/10 px-3 pb-3">
                    <div className="flex items-center justify-between gap-2 py-3">
                      <p className="text-[10px] text-muted-foreground">{t(`فواتير ${debtor.name}`, `Invoices for ${debtor.name}`)}</p>
                      {!isDebtorSettled ? (
                        <button type="button" onClick={() => settleDebtor(debtor.name)} className="text-[11px] font-semibold text-green-300 hover:text-green-200 flex items-center gap-1"><CheckCircle2 size={14} /> {t("تسديد الكل", "Settle All")}</button>
                      ) : (
                        <span className="text-[10px] font-semibold text-green-300 flex items-center gap-1"><CheckCircle2 size={13} /> {t("جميع الفواتير مسددة", "All invoices paid")}</span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {debtor.receipts.map((receipt) => {
                        const receiptRemaining = Math.max(0, receipt.remainingAmount ?? 0);
                        const isReceiptSettled = receiptRemaining <= 0.005;
                        return (
                          <div key={receipt.id} className={`rounded-xl border p-3 ${isReceiptSettled ? "bg-green-500/[0.03] border-green-400/15" : "bg-white/[0.03] border-white/10"}`}>
                            <div className="flex items-start justify-between gap-3">
                              <button type="button" onClick={() => setSelectedReceiptId(receipt.id)} className="flex items-start gap-2 min-w-0 text-right flex-1 hover:opacity-80 transition-opacity">
                                <FileText size={15} className="text-gold mt-0.5 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs text-gold font-semibold underline decoration-gold/30 underline-offset-4">{t("فاتورة", "Invoice")} {getReceiptNumber(receipt)}</p>
                                  <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1"><CalendarDays size={11} />{new Date(receipt.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                                </div>
                              </button>
                              {isReceiptSettled ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 border border-green-400/25 px-2 py-0.5 text-[10px] font-semibold text-green-300 shrink-0"><CheckCircle2 size={11} /> {t("مسددة", "Paid")}</span>
                              ) : (
                                <p className="text-sm font-bold text-red-300 numeric shrink-0">{receiptRemaining.toFixed(2)} {currency}</p>
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                              <div className="rounded-lg bg-white/[0.03] px-2 py-2"><p className="text-[9px] text-muted-foreground">{t("الإجمالي", "Total")}</p><p className="text-[11px] text-ivory numeric mt-1">{receipt.total.toFixed(2)}</p></div>
                              <div className="rounded-lg bg-green-500/5 px-2 py-2"><p className="text-[9px] text-muted-foreground">{t("المدفوع", "Paid")}</p><p className="text-[11px] text-green-300 numeric mt-1">{(receipt.paidAmount ?? 0).toFixed(2)}</p></div>
                              <div className="rounded-lg bg-red-500/5 px-2 py-2"><p className="text-[9px] text-muted-foreground">{t("المتبقي", "Remaining")}</p><p className="text-[11px] text-red-300 numeric mt-1">{receiptRemaining.toFixed(2)}</p></div>
                            </div>

                            <div className="flex items-center justify-between gap-3 mt-3 pt-2 border-t border-white/10">
                              <p className="text-[10px] text-muted-foreground truncate">{receipt.items.map((item) => `${item.name} × ${item.qty}`).join("، ")}</p>
                              {isReceiptSettled ? (
                                <span className="text-[10px] text-green-300 font-medium shrink-0">{t("تم التسديد", "Settled")}</span>
                              ) : (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button type="button" onClick={() => { setPartialReceiptId(receipt.id); setPartialAmount(""); setPaymentError(""); }} className="rounded-lg bg-gold/10 border border-gold/20 text-gold px-2.5 py-1.5 text-[10px] font-semibold hover:bg-gold/20 flex items-center gap-1"><WalletCards size={12} /> {t("تسديد جزئي", "Partial")}</button>
                                  <button type="button" onClick={() => settleReceipt(receipt.id)} className="rounded-lg bg-green-500/10 border border-green-400/20 text-green-300 px-2.5 py-1.5 text-[10px] font-semibold hover:bg-green-500/20">{t("تسديد كامل", "Full")}</button>
                                </div>
                              )}
                            </div>

                            {partialReceiptId === receipt.id && !isReceiptSettled && (
                              <form className="mt-3 rounded-xl border border-gold/20 bg-gold/5 p-3" onSubmit={(event) => { event.preventDefault(); submitPartialPayment(receipt.id); }}>
                                <p className="text-[10px] text-gold mb-2">{t("أدخل قيمة الدفعة الجزئية", "Enter partial payment amount")}</p>
                                <div className="flex items-center gap-2">
                                  <input type="number" min="0.01" max={receiptRemaining} step="0.01" inputMode="decimal" value={partialAmount} onChange={(event) => { setPartialAmount(event.target.value); setPaymentError(""); }} placeholder={t(`حتى ${receiptRemaining.toFixed(2)}`, `Up to ${receiptRemaining.toFixed(2)}`)} className="min-w-0 flex-1 rounded-lg border border-gold/20 bg-black/30 px-3 py-2 text-sm text-ivory numeric focus:outline-none focus:border-gold/60" dir="ltr" autoFocus />
                                  <button type="submit" className="rounded-lg bg-green-500/15 border border-green-400/25 px-3 py-2 text-[10px] font-semibold text-green-300 hover:bg-green-500/25">{t("حفظ الدفعة", "Save Payment")}</button>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-2">
                                  <p className="text-[10px] text-red-300 min-h-4">{paymentError}</p>
                                  <button type="button" onClick={() => { setPartialReceiptId(null); setPartialAmount(""); setPaymentError(""); }} className="text-[10px] text-muted-foreground hover:text-ivory">{t("إلغاء", "Cancel")}</button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {selectedReceipt && (
        <div className="fixed inset-0 z-[100]">
          <InvoiceDetailView
            receipt={selectedReceipt}
            receiptNumber={getReceiptNumber(selectedReceipt)}
            settings={settings}
            currency={currency}
            editHistory={selectedReceipt.editHistory ?? []}
            onBack={() => setSelectedReceiptId(null)}
            onEdit={() => window.alert(t("لتعديل الفاتورة، يمكنك فتحها من صفحة الفواتير.", "To edit, open it from the invoices page."))}
            onDirectPrint={() => printReceipt(selectedReceipt, settings)}
            onDownload={() => {
              const lines = [
                `${t("فاتورة:", "Invoice:")} ${getReceiptNumber(selectedReceipt)}`,
                `${t("التاريخ:", "Date:")} ${new Date(selectedReceipt.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}`,
                `${t("الإجمالي:", "Total:")} ${selectedReceipt.total.toFixed(2)} ${currency}`,
                `${t("المدفوع:", "Paid:")} ${(selectedReceipt.paidAmount ?? 0).toFixed(2)} ${currency}`,
                `${t("المتبقي:", "Remaining:")} ${(selectedReceipt.remainingAmount ?? 0).toFixed(2)} ${currency}`,
                `--- ${t("الأصناف", "Items")} ---`,
                ...selectedReceipt.items.map((item) => `${item.name} × ${item.qty} = ${(item.price * item.qty).toFixed(2)} ${currency}`),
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
              const text = `${t("فاتورة", "Invoice")} ${getReceiptNumber(selectedReceipt)} - ${t("الإجمالي", "Total")}: ${selectedReceipt.total.toFixed(2)} ${currency} - ${t("المتبقي", "Remaining")}: ${(selectedReceipt.remainingAmount ?? 0).toFixed(2)} ${currency}`;
              if (typeof navigator.share === "function") {
                try { await navigator.share({ title: t("فاتورة", "Invoice"), text }); } catch {}
              } else window.alert(text);
            }}
          />
        </div>
      )}
    </div>
  );
}

function updateReceiptBalances(receipts: Receipt[], shouldSettle: (receipt: Receipt) => boolean) {
  return receipts.map((receipt) => {
    if (!shouldSettle(receipt)) return receipt;
    const amount = Math.max(0, receipt.remainingAmount ?? 0);
    if (amount <= 0) return receipt;
    const paidAt = Date.now();
    return {
      ...receipt,
      paidAmount: Math.min(receipt.total, (receipt.paidAmount ?? 0) + amount),
      remainingAmount: 0,
      updatedAt: paidAt,
      paymentHistory: [...(receipt.paymentHistory ?? []), { id: generateId(), at: paidAt, amount, kind: "full" as const }],
    };
  });
}
