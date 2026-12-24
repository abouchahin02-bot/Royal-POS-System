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
import { useMemo, useState } from "react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { generateId, getActiveBranchId, saveCategories, saveReceipts } from "../services/localDB";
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

export default function MorePage({ categories, receipts, onCategoriesChange, onReceiptsChange }: MorePageProps) {
  const { settings } = useSettings();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showDebtors, setShowDebtors] = useState(false);
  const [showProducts, setShowProducts] = useState(false);
  const [showOrderReceipt, setShowOrderReceipt] = useState(false);

  // ===== قفل المخزون =====
  const requiredPassword = (settings.inventoryPassword ?? "").trim();
  const [inventoryUnlocked, setInventoryUnlocked] = useState(!requiredPassword);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState("");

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
    if (!requiredPassword) {
      setShowProducts(true);
      return;
    }
    if (inventoryUnlocked) {
      setShowProducts(true);
      return;
    }
    setPasswordInput("");
    setPasswordError("");
    setShowPasswordPrompt(true);
  };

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

        {/* ===== إجمالي التكلفة وإجمالي البيع (مقفل بكلمة السر) ===== */}
        {(!requiredPassword || inventoryUnlocked) ? (
          <InventoryTotals categories={categories} currency={settings.currency} />
        ) : (
          <div className="glass-card rounded-xl p-4 border border-gold/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0">
                  <Lock size={19} className="text-gold" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ivory">إجمالي التكلفة والبيع</p>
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

        {/* ===== إدارة المنتجات (مقفلة بكلمة السر) ===== */}
        <button
          type="button"
          onClick={handleOpenInventory}
          className="w-full glass-card rounded-xl p-4 text-right hover:border-gold/40 transition-all"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-gold/10 flex items-center justify-center shrink-0">
                {(!requiredPassword || inventoryUnlocked) ? (
                  <Package size={19} className="text-gold" />
                ) : (
                  <Lock size={19} className="text-gold" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">إدارة المنتجات</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {(!requiredPassword || inventoryUnlocked)
                    ? `${totalProducts} منتج · ${categories.length} فئة`
                    : "محمية بكلمة السر — اضغط للدخول"}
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
                <p className="text-sm font-semibold text-ivory">وصل الطلب (النواقص)</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  منخفض المخزون ومنتهي الصلاحية{!settings.allowZeroStockSale ? " والمنعدم" : ""}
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

      {/* ===== نافذة طلب كلمة السر ===== */}
      {showPasswordPrompt && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 animate-fade-in" dir="rtl">
          <div
            className="absolute inset-0 bg-black/75"
            onClick={() => setShowPasswordPrompt(false)}
          />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 text-center">
            <Lock size={30} className="text-gold mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">إدخال كلمة السر</h3>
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
            <ProductsPage categories={categories} onCategoriesChange={onCategoriesChange} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ===== باقي المكونات المساعدة (DebtorsPage وما بعدها) كما هي بدون تغيير ===== */
