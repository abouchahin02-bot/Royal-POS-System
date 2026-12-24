import ProductsPage, { OrderReceiptPage, buildOrderSlipItems } from "./ProductsPage";
import {
  Package,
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
  Search,
  X,
  ClipboardList,
  Lock,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import {
  generateId,
  getActiveBranchId,
  getSettings,
  saveCategories,
  saveReceipts,
} from "../services/localDB";
import { getReceiptNumber } from "../services/invoiceService";
import InvoiceDetailView from "./InvoiceDetailView";
import { printReceipt } from "./ReceiptPrinter";
import InventoryTotals from "./InventoryTotals";

interface MorePageProps {
  categories: CatalogCategory[];
  receipts: Receipt[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
}

export default function MorePage({
  categories,
  receipts,
  onCategoriesChange,
  onReceiptsChange,
}: MorePageProps) {
  const { settings } = useSettings();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showDebtors, setShowDebtors] = useState(false);
  const [showProducts, setShowProducts] = useState(false);
  const [showOrderReceipt, setShowOrderReceipt] = useState(false);

  // ===== قفل المخزون بكلمة السر =====
  const branchId = getActiveBranchId();

  const readPassword = () => {
    const fromSettings = settings.inventoryPassword;
    const fromDb = branchId ? getSettings(branchId).inventoryPassword : "";
    return (fromSettings ?? fromDb ?? "").trim();
  };

  const [inventoryPassword, setInventoryPassword] = useState<string>(() =>
    readPassword(),
  );
  const [inventoryUnlocked, setInventoryUnlocked] = useState<boolean>(
    () => !readPassword(),
  );
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState("");

  // مزامنة عند تغيير كلمة السر من السياق
  useEffect(() => {
    const next = (settings.inventoryPassword ?? "").trim();
    setInventoryPassword(next);
    setInventoryUnlocked(!next);
  }, [settings.inventoryPassword]);

  // الاستماع لحدث تغيير كلمة السر من الإعدادات
  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{ password?: string; branchId?: string }>
      ).detail;
      if (detail?.branchId && branchId && detail.branchId !== branchId) return;
      const next = (detail?.password ?? "").trim();
      setInventoryPassword(next);
      setInventoryUnlocked(!next);
    };
    window.addEventListener("royal-pos:inventory-password-changed", onChange);
    return () =>
      window.removeEventListener(
        "royal-pos:inventory-password-changed",
        onChange,
      );
  }, [branchId]);

  const requiredPassword = inventoryPassword;
  const isInventoryLocked = Boolean(requiredPassword) && !inventoryUnlocked;

  const tryUnlock = () => {
    if (passwordInput.trim() === requiredPassword) {
      setInventoryUnlocked(true);
      setShowPasswordPrompt(false);
      setPasswordInput("");
      setPasswordError("");
    } else {
      setPasswordError("كلمة السر غير صحيحة");
    }
  };

  const handleOpenInventory = () => {
    if (!requiredPassword || inventoryUnlocked) {
      setShowProducts(true);
      return;
    }
    setPasswordInput("");
    setPasswordError("");
    setShowPasswordPrompt(true);
  };

  const orderSlipCount = useMemo(
    () =>
      buildOrderSlipItems(categories, Boolean(settings.allowZeroStockSale))
        .length,
    [categories, settings.allowZeroStockSale],
  );

  const debtorGroups = useMemo(() => {
    const groups = new Map<
      string,
      { name: string; receipts: Receipt[]; total: number }
    >();

    for (const receipt of receipts) {
      const name = normalizeDebtorName(receipt.debtorName);
      if (!name) continue;

      const remaining = Math.max(0, receipt.remainingAmount ?? 0);
      const key = name.toLocaleLowerCase();
      const current = groups.get(key) ?? {
        name,
        receipts: [],
        total: 0,
      };
      current.receipts.push(receipt);
      current.total += remaining;
      groups.set(key, current);
    }

    return [...groups.values()].sort((a, b) => b.total - a.total);
  }, [receipts]);

  const totalDebt = debtorGroups.reduce((sum, debtor) => sum + debtor.total, 0);
  const activeDebtorCount = debtorGroups.filter(
    (debtor) => debtor.total > 0.005,
  ).length;
  const totalDebtorInvoices = debtorGroups.reduce(
    (sum, debtor) => sum + debtor.receipts.length,
    0,
  );

  const handleExport = () => {
    const data = {
      categories,
      receipts,
      settings,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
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
              <p className="text-lg font-bold text-gold numeric">
                {totalProducts}
              </p>
              <p className="text-[10px] text-muted-foreground">منتج</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">
                {categories.length}
              </p>
              <p className="text-[10px] text-muted-foreground">فئة</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">
                {receipts.length}
              </p>
              <p className="text-[10px] text-muted-foreground">فاتورة</p>
            </div>
          </div>
        </div>

        {/* ===== إجمالي التكلفة وإجمالي البيع ===== */}
        {!isInventoryLocked ? (
          <InventoryTotals
            categories={categories}
            currency={settings.currency}
          />
        ) : (
          <div className="glass-card rounded-xl p-4 border border-gold/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0">
                  <Lock size={19} className="text-gold" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ivory">
                    إجمالي التكلفة والبيع
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    محمي بكلمة السر — اضغط للعرض
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasswordInput("");
                  setPasswordError("");
                  setShowPasswordPrompt(true);
                }}
                className="shrink-0 rounded-lg border border-gold/30 bg-gold/10 px-3 py-1.5 text-[11px] font-bold text-gold hover:bg-gold/20"
              >
                عرض
              </button>
            </div>
          </div>
        )}

        {/* ===== إدارة المنتجات ===== */}
        <button
          type="button"
          onClick={handleOpenInventory}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0">
                {isInventoryLocked ? (
                  <Lock size={19} className="text-gold" />
                ) : (
                  <Package size={19} className="text-gold" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">
                  إدارة المنتجات
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {isInventoryLocked
                    ? "محمية بكلمة السر — اضغط للدخول"
                    : `${totalProducts} منتج · ${categories.length} فئة`}
                </p>
              </div>
            </div>
            <ChevronLeft size={18} className="text-muted-foreground" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowOrderReceipt(true)}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
                <ClipboardList size={19} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">
                  وصل الطلب (النواقص)
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  منخفض المخزون ومنتهي الصلاحية
                  {!settings.allowZeroStockSale ? " والمنعدم" : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {orderSlipCount > 0 && (
                <span className="rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-xs font-bold text-red-300 numeric">
                  {orderSlipCount}
                </span>
              )}
              <ChevronLeft size={18} className="text-muted-foreground" />
            </div>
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
                  {totalDebtorInvoices === 0
                    ? "لا توجد مبالغ مستحقة"
                    : `${activeDebtorCount} مدين · ${totalDebtorInvoices} فاتورة`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-left">
                <p className="text-[10px] text-muted-foreground">
                  إجمالي الدين
                </p>
                <p className="text-sm font-bold text-red-300 numeric">
                  {totalDebt.toFixed(2)} {settings.currency}
                </p>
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
              <p className="text-[10px] text-muted-foreground">
                حفظ نسخة احتياطية
              </p>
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
              <p className="text-[10px] text-muted-foreground">
                استعادة نسخة احتياطية
              </p>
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
              <p className="text-sm font-medium text-ivory">
                مسح جميع البيانات
              </p>
              <p className="text-[10px] text-muted-foreground">
                حذف كل البيانات المحلية
              </p>
            </div>
          </button>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Info size={14} className="text-gold" />
            <h3 className="text-sm font-semibold text-gold">حول التطبيق</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Royal POS - النسخة الملكية
          </p>
          <p className="text-[10px] text-muted-foreground mt-1">
            نظام نقاط البيع مع تخزين محلي آمن
          </p>
        </div>
      </div>

      {/* ===== نافذة إدخال كلمة السر ===== */}
      {showPasswordPrompt && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 animate-fade-in"
          dir="rtl"
        >
          <div
            className="absolute inset-0 bg-black/75"
            onClick={() => setShowPasswordPrompt(false)}
          />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 text-center">
            <Lock size={30} className="text-gold mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">
              إدخال كلمة السر
            </h3>
            <p className="text-[11px] text-muted-foreground mb-4">
              هذه المنطقة محمية. أدخل كلمة السر للمتابعة.
            </p>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                setPasswordError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") tryUnlock();
              }}
              placeholder="كلمة السر"
              className="w-full bg-white/5 border border-gold/25 rounded-xl px-3 py-2.5 text-sm text-ivory text-center focus:outline-none focus:border-gold/60"
              dir="ltr"
              autoFocus
            />
            {passwordError && (
              <p className="text-[11px] text-red-400 mt-2">{passwordError}</p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowPasswordPrompt(false)}
                className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-ivory"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={tryUnlock}
                className="py-2.5 rounded-xl gold-gradient text-black text-xs font-bold"
              >
                فتح
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirmClear && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 animate-fade-in">
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setShowConfirmClear(false)}
          />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center">
            <Trash2 size={32} className="text-red-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">
              تأكيد الحذف
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              سيتم حذف جميع البيانات بشكل نهائي
            </p>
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

      {showOrderReceipt && (
        <OrderReceiptPage
          categories={categories}
          onClose={() => setShowOrderReceipt(false)}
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
            <ProductsPage
              categories={categories}
              onCategoriesChange={onCategoriesChange}
            />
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
  const { settings } = useSettings();
  const [expandedDebtor, setExpandedDebtor] = useState<string | null>(null);
  const [partialReceiptId, setPartialReceiptId] = useState<string | null>(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(
    null,
  );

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
          const itemsText = receipt.items
            .map((item) => item.name.toLowerCase())
            .join(" ");
          return (
            receiptNo.includes(normalizedQuery) ||
            phone.includes(normalizedQuery) ||
            itemsText.includes(normalizedQuery)
          );
        });

        if (matchedReceipts.length > 0) {
          return {
            ...debtor,
            receipts: matchedReceipts,
            total: matchedReceipts.reduce(
              (sum, receipt) => sum + Math.max(0, receipt.remainingAmount ?? 0),
              0,
            ),
          };
        }

        return null;
      })
      .filter(
        (debtor): debtor is { name: string; receipts: Receipt[]; total: number } =>
          debtor !== null,
      );
  }, [debtors, normalizedQuery]);

  const activeDebtorsCount = debtors.filter(
    (debtor) => debtor.total > 0.005,
  ).length;
  const selectedReceipt = selectedReceiptId
    ? receipts.find((receipt) => receipt.id === selectedReceiptId) ?? null
    : null;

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
        (receipt) =>
          normalizeDebtorName(receipt.debtorName).toLocaleLowerCase() ===
          debtorKey,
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

      <div className="px-4 pt-3 pb-2 shrink-0">
        <div className="glass-card rounded-xl px-3 py-2 flex items-center gap-2 border border-gold/25">
          <Search size={16} className="text-gold shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث باسم المدين، رقم الفاتورة، الهاتف أو المنتج..."
            className="w-full bg-transparent text-xs text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            dir="rtl"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="p-1 text-muted-foreground hover:text-ivory shrink-0"
              aria-label="مسح البحث"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 pb-20 space-y-3">
        <div className="glass-card rounded-2xl p-4 border border-red-400/20 bg-red-500/5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-500/10 flex items-center justify-center">
                <HandCoins size={21} className="text-red-300" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">إجمالي الدين</p>
                <p className="text-xl font-bold text-red-300 numeric mt-1">
                  {totalDebt.toFixed(2)} {currency}
                </p>
              </div>
            </div>
            <div className="text-left">
              <p className="text-xs text-muted-foreground numeric">
                {activeDebtorsCount} مدين
              </p>
              {activeDebtorsCount === 0 && debtors.length > 0 && (
                <p className="text-[10px] text-green-400 mt-0.5">
                  جميع الحسابات مسددة
                </p>
              )}
            </div>
          </div>
        </div>

        {filteredDebtors.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <CheckCircle2 size={34} className="text-green-400 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ivory">
              {normalizedQuery
                ? "لا توجد نتائج مطابقة للبحث"
                : "لا توجد ديون مستحقة"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {normalizedQuery
                ? "جرب كلمة بحث أخرى"
                : "تم تسديد جميع الأرصدة"}
            </p>
          </div>
        ) : (
          filteredDebtors.map((debtor) => {
            const debtorKey = normalizeDebtorName(debtor.name).toLocaleLowerCase();
            const isExpanded = expandedDebtor === debtorKey;
            const isDebtorSettled = debtor.total <= 0.005;

            return (
              <div
                key={debtorKey}
                className="glass-card rounded-2xl overflow-hidden border border-white/10"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedDebtor(isExpanded ? null : debtorKey)
                  }
                  className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isDebtorSettled ? "bg-green-500/10" : "bg-red-500/10"
                      }`}
                    >
                      <UserRound
                        size={18}
                        className={
                          isDebtorSettled ? "text-green-300" : "text-red-300"
                        }
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ivory truncate">
                        {debtor.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {debtor.receipts.length}{" "}
                        {debtor.receipts.length === 1 ? "فاتورة" : "فواتير"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left">
                      <p
                        className={`text-sm font-bold numeric ${
                          isDebtorSettled ? "text-green-300" : "text-red-300"
                        }`}
                      >
                        {debtor.total.toFixed(2)} {currency}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {isDebtorSettled ? "مسدد بالكامل" : "مستحق"}
                      </p>
                    </div>
                    <ChevronDown
                      size={18}
                      className={`text-muted-foreground transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-white/10 px-3 pb-3">
                    <div className="flex items-center justify-between gap-2 py-3">
                      <p className="text-[10px] text-muted-foreground">
                        فواتير {debtor.name}
                      </p>
                      {!isDebtorSettled ? (
                        <button
                          type="button"
                          onClick={() => settleDebtor(debtor.name)}
                          className="text-[11px] font-semibold text-green-300 hover:text-green-200 flex items-center gap-1"
                        >
                          <CheckCircle2 size={14} />
                          تسديد الكل
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-green-300 flex items-center gap-1">
                          <CheckCircle2 size={13} />
                          جميع الفواتير مسددة
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {debtor.receipts.map((receipt) => {
                        const receiptRemaining = Math.max(
                          0,
                          receipt.remainingAmount ?? 0,
                        );
                        const isReceiptSettled = receiptRemaining <= 0.005;

                        return (
                          <div
                            key={receipt.id}
                            className={`rounded-xl border p-3 ${
                              isReceiptSettled
                                ? "bg-green-500/[0.03] border-green-400/15"
                                : "bg-white/[0.03] border-white/10"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setSelectedReceiptId(receipt.id)}
                                className="flex items-start gap-2 min-w-0 text-right flex-1 hover:opacity-80 transition-opacity"
                              >
                                <FileText
                                  size={15}
                                  className="text-gold mt-0.5 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs text-gold font-semibold underline decoration-gold/30 underline-offset-4">
                                    فاتورة {getReceiptNumber(receipt)}
                                  </p>
                                  <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                                    <CalendarDays size={11} />
                                    {new Date(receipt.createdAt).toLocaleString(
                                      "ar-DZ",
                                      {
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      },
                                    )}
                                  </p>
                                </div>
                              </button>
                              {isReceiptSettled ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 border border-green-400/25 px-2 py-0.5 text-[10px] font-semibold text-green-300 shrink-0">
                                  <CheckCircle2 size={11} /> مسددة
                                </span>
                              ) : (
                                <p className="text-sm font-bold text-red-300 numeric shrink-0">
                                  {receiptRemaining.toFixed(2)} {currency}
                                </p>
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                              <div className="rounded-lg bg-white/[0.03] px-2 py-2">
                                <p className="text-[9px] text-muted-foreground">
                                  الإجمالي
                                </p>
                                <p className="text-[11px] text-ivory numeric mt-1">
                                  {receipt.total.toFixed(2)}
                                </p>
                              </div>
                              <div className="rounded-lg bg-green-500/5 px-2 py-2">
                                <p className="text-[9px] text-muted-foreground">
                                  المدفوع
                                </p>
                                <p className="text-[11px] text-green-300 numeric mt-1">
                                  {(receipt.paidAmount ?? 0).toFixed(2)}
                                </p>
                              </div>
                              <div className="rounded-lg bg-red-500/5 px-2 py-2">
                                <p className="text-[9px] text-muted-foreground">
                                  المتبقي
                                </p>
                                <p className="text-[11px] text-red-300 numeric mt-1">
                                  {receiptRemaining.toFixed(2)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 mt-3 pt-2 border-t border-white/10">
                              <p className="text-[10px] text-muted-foreground truncate">
                                {receipt.items
                                  .map((item) => `${item.name} × ${item.qty}`)
                                  .join("، ")}
                              </p>
                              {isReceiptSettled ? (
                                <span className="text-[10px] text-green-300 font-medium shrink-0">
                                  تم التسديد
                                </span>
                              ) : (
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
                              )}
                            </div>

                            {partialReceiptId === receipt.id &&
                              !isReceiptSettled && (
                                <form
                                  className="mt-3 rounded-xl border border-gold/20 bg-gold/5 p-3"
                                  onSubmit={(event) => {
                                    event.preventDefault();
                                    submitPartialPayment(receipt.id);
                                  }}
                                >
                                  <p className="text-[10px] text-gold mb-2">
                                    أدخل قيمة الدفعة الجزئية
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min="0.01"
                                      max={receiptRemaining}
                                      step="0.01"
                                      inputMode="decimal"
                                      value={partialAmount}
                                      onChange={(event) => {
                                        setPartialAmount(event.target.value);
                                        setPaymentError("");
                                      }}
                                      placeholder={`حتى ${receiptRemaining.toFixed(2)}`}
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
                                    <p className="text-[10px] text-red-300 min-h-4">
                                      {paymentError}
                                    </p>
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
            onEdit={() => {
              window.alert(
                "لتعديل الفاتورة، يمكنك فتحها من صفحة الفواتير.",
              );
            }}
            onDirectPrint={() => printReceipt(selectedReceipt, settings)}
            onDownload={() => {
              const lines = [
                `فاتورة: ${getReceiptNumber(selectedReceipt)}`,
                `التاريخ: ${new Date(
                  selectedReceipt.createdAt,
                ).toLocaleString("ar-DZ")}`,
                `الإجمالي: ${selectedReceipt.total.toFixed(2)} ${currency}`,
                `المدفوع: ${(selectedReceipt.paidAmount ?? 0).toFixed(2)} ${currency}`,
                `المتبقي: ${(selectedReceipt.remainingAmount ?? 0).toFixed(
                  2,
                )} ${currency}`,
                "--- الأصناف ---",
                ...selectedReceipt.items.map(
                  (item) =>
                    `${item.name} × ${item.qty} = ${(
                      item.price * item.qty
                    ).toFixed(2)} ${currency}`,
                ),
              ].join("\n");
              const blob = new Blob([lines], {
                type: "text/plain;charset=utf-8",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `invoice-${getReceiptNumber(
                selectedReceipt,
              )}.txt`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            onShare={async () => {
              const text = `فاتورة ${getReceiptNumber(
                selectedReceipt,
              )} - الإجمالي: ${selectedReceipt.total.toFixed(
                2,
              )} ${currency} - المتبقي: ${(
                selectedReceipt.remainingAmount ?? 0
              ).toFixed(2)} ${currency}`;
              if (typeof navigator.share === "function") {
                try {
                  await navigator.share({ title: "فاتورة", text });
                } catch {
                  // ignore cancel
                }
              } else {
                window.alert(text);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

function updateReceiptBalances(
  receipts: Receipt[],
  shouldSettle: (receipt: Receipt) => boolean,
) {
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
      paymentHistory: [
        ...(receipt.paymentHistory ?? []),
        { id: generateId(), at: paidAt, amount, kind: "full" as const },
      ],
    };
  });
}
