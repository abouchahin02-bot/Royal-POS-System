import { useState, useCallback, useEffect, useRef } from "react";
import { Lock } from "lucide-react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { SettingsProvider } from "./context/SettingsContext";
import { CartProvider } from "./context/CartContext";
import BottomNav, { type ActiveView } from "./components/BottomNav";
import DrawerToggle from "./components/DrawerToggle";
import SettingsDrawer from "./components/SettingsDrawer";
import SalesView from "./components/SalesView";
import ProductsPage from "./components/ProductsPage";
import SellProductsPage from "./components/SellProductsPage";
import ReceiptsPage from "./components/ReceiptsPage";
import ReportsPage from "./components/ReportsPage";
import MorePage from "./components/MorePage";
import ProductFormModal from "./components/ProductFormModal";
import SyncIndicator from "./components/SyncIndicator";
import BranchSelector from "./components/BranchSelector";
import type { Branch, CatalogCategory, Receipt, CartItem, PaymentMethod, Product } from "./types";
import {
  getActiveBranchId,
  getBranches,
  getCategories,
  getCategoriesUpdatedAt,
  getLastSyncedAt,
  getReceipts,
  getSettings,
  getSettingsUpdatedAt,
  renameBranch,
  saveActiveBranchId,
  saveCategories,
  saveReceipts,
  setCategoriesUpdatedAt,
  hydrateLocalDataFromIndexedDB,
  requestPersistentLocalStorage,
  generateId,
  generateReceiptNumber,
} from "./services/localDB";
import { createBranch, syncBranchDirectory } from "./services/branchService";
import { syncNow, pullSync, type SyncStatus } from "./services/syncService";
import { printReceipt } from "./components/ReceiptPrinter";
import { applyInvoiceEdit, reconcileReceiptInventory, type InvoiceUpdateResult } from "./services/invoiceService";
import type { InvoiceEditDraft } from "./components/InvoiceEditModal";

const SYNC_DEBOUNCE_MS = 3000;

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function BranchGate() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [localStorageReady, setLocalStorageReady] = useState(false);

  useEffect(() => {
    let active = true;
    let localReady = false;
    const handleOnline = () => { setOnline(true); if (localReady) void syncBranchDirectory().then((updated) => active && setBranches(updated)); };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    void (async () => {
      await hydrateLocalDataFromIndexedDB();
      if (!active) return;
      const localBranches = getBranches();
      const storedActive = getActiveBranchId();
      setBranches(localBranches);
      setActiveBranchId(storedActive);
      localReady = true;
      setLocalStorageReady(true);
      void requestPersistentLocalStorage();

      if (navigator.onLine) {
        const updated = await syncBranchDirectory();
        if (!active) return;
        setBranches(updated);
        if (storedActive && updated.some((branch) => branch.id === storedActive)) setActiveBranchId(storedActive);
      }
    })();

    return () => { active = false; window.removeEventListener("online", handleOnline); window.removeEventListener("offline", handleOffline); };
  }, []);

  useEffect(() => {
    const onBranchesChanged = () => {
      const updated = getBranches();
      setBranches(updated);
      const active = getActiveBranchId();
      if (!updated.some((b) => b.id === active)) setActiveBranchId(updated[0]?.id ?? null);
    };
    window.addEventListener("royal-pos:branches-changed", onBranchesChanged);
    return () => window.removeEventListener("royal-pos:branches-changed", onBranchesChanged);
  }, []);

  const handleCreate = useCallback(async (name: string) => {
    const branch = await createBranch(name);
    setBranches((current) => [...current.filter((item) => item.id !== branch.id), branch].sort((a, b) => a.createdAt - b.createdAt));
    window.dispatchEvent(new CustomEvent("royal-pos:branches-changed", { detail: { branchId: branch.id } }));
    return branch;
  }, []);

  const handleSelect = useCallback((branch: Branch) => { saveActiveBranchId(branch.id); setActiveBranchId(branch.id); }, []);
  const handleSwitchBranch = useCallback((branchId: string) => {
    const target = branches.find((b) => b.id === branchId);
    if (!target) return;
    saveActiveBranchId(target.id);
    setActiveBranchId(target.id);
  }, [branches]);
  const handleRenameBranch = useCallback((branchId: string, name: string) => { setBranches(renameBranch(branchId, name)); }, []);

  if (!localStorageReady) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-black text-ivory" dir="rtl">
        <div role="status" className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-gold/25 border-t-gold" />
          <p className="text-sm text-gold">جاري تجهيز بياناتك المحلية...</p>
        </div>
      </main>
    );
  }

  const activeBranch = branches.find((branch) => branch.id === activeBranchId);
  if (!activeBranch) return <BranchSelector branches={branches} online={online} onSelect={handleSelect} onCreate={handleCreate} />;

  return (
    <SettingsProvider key={activeBranch.id} branchId={activeBranch.id}>
      <CartProvider key={activeBranch.id} branchId={activeBranch.id}>
        <BranchWorkspace branch={activeBranch} branches={branches} onSwitchBranch={handleSwitchBranch} onCreateBranch={handleCreate} onRenameBranch={handleRenameBranch} />
      </CartProvider>
    </SettingsProvider>
  );
}

function BranchWorkspace({ branch, branches, onSwitchBranch, onCreateBranch, onRenameBranch }: {
  branch: Branch; branches: Branch[]; onSwitchBranch: (branchId: string) => void; onCreateBranch: (name: string) => Promise<Branch | null>; onRenameBranch: (branchId: string, name: string) => void;
}) {
  const branchId = branch.id;
  const [activeView, setActiveView] = useState<ActiveView>("sales");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categories, setCategories] = useState<CatalogCategory[]>(() => getCategories(branchId));
  const [receipts, setReceipts] = useState<Receipt[]>(() => getReceipts(branchId));
  const [salesScannerOpen, setSalesScannerOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => getLastSyncedAt(branchId));
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const syncRunnerRef = useRef<() => Promise<void>>(async () => {});
  const pendingSyncRef = useRef(false);
  const categoriesRef = useRef(categories);
  const receiptsRef = useRef(receipts);
  const localVersionRef = useRef(0);

  const [editingSalesProduct, setEditingSalesProduct] = useState<Product | null>(null);
  const [editingSalesVariantId, setEditingSalesVariantId] = useState<string | undefined>(undefined);
  const [showManageProducts, setShowManageProducts] = useState(false);

  const [lockPrompt, setLockPrompt] = useState<{
    target: "reports" | "manage-products" | "edit-product";
    product?: Product;
    variantId?: string;
    password: string;
    entered: string;
    error: string;
  } | null>(null);

  categoriesRef.current = categories;
  receiptsRef.current = receipts;

  // ── Capacitor: التعامل مع زر الرجوع في أندرويد ──
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let listener: { remove: () => void } | null = null;

    const setup = async () => {
      try {
        listener = await CapacitorApp.addListener("backButton", ({ canGoBack }) => {
          // 1) إذا كان هناك مودال مفتوح (قفل أو إدارة منتجات أو تعديل منتج) → أغلقه
          if (lockPrompt) {
            setLockPrompt(null);
            return;
          }
          if (showManageProducts) {
            setShowManageProducts(false);
            return;
          }
          if (editingSalesProduct) {
            setEditingSalesProduct(null);
            setEditingSalesVariantId(undefined);
            return;
          }
          // 2) إذا كنا في تبويب غير "sales" → ارجع إلى "sales"
          if (activeView !== "sales") {
            setActiveView("sales");
            return;
          }
          // 3) إذا كان المتصفح يستطيع الرجوع → استخدم history.back()
          if (canGoBack) {
            window.history.back();
            return;
          }
          // 4) في الجذر → اخرج من التطبيق
          void CapacitorApp.exitApp();
        });
      } catch {
        // تجاهل الأخطاء إن لم يكن البلجن متاحاً
      }
    };

    void setup();

    return () => {
      listener?.remove();
    };
  }, [lockPrompt, showManageProducts, editingSalesProduct, activeView]);

  const getLocalState = useCallback(() => ({
    categories: categoriesRef.current, receipts: receiptsRef.current, settings: getSettings(branchId),
    categoriesUpdatedAt: getCategoriesUpdatedAt(branchId), settingsUpdatedAt: getSettingsUpdatedAt(branchId),
  }), [branchId]);

  const applyMerged = useCallback((merged: { categories: CatalogCategory[]; receipts: Receipt[]; } | null) => {
    if (!merged) return;
    setCategories(merged.categories); setReceipts(merged.receipts);
    categoriesRef.current = merged.categories; receiptsRef.current = merged.receipts;
    setLastSyncedAt(getLastSyncedAt(branchId));
  }, [branchId]);

  const scheduleSyncRetry = useCallback(() => {
    if (!navigator.onLine || retryTimerRef.current) return;
    const delay = Math.min(60_000, 1_500 * 2 ** retryAttemptRef.current);
    retryAttemptRef.current += 1;
    retryTimerRef.current = setTimeout(() => { retryTimerRef.current = null; if (navigator.onLine) void syncRunnerRef.current(); }, delay);
  }, []);

  const performSync = useCallback(async () => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    const versionAtStart = localVersionRef.current;
    try {
      const result = await syncNow(branchId, getLocalState(), setSyncStatus, () => localVersionRef.current === versionAtStart);
      if (!result) { pendingSyncRef.current = true; scheduleSyncRetry(); return; }
      retryAttemptRef.current = 0;
      setLastSyncedAt(getLastSyncedAt(branchId));
      if (localVersionRef.current === versionAtStart) { applyMerged(result); pendingSyncRef.current = false; }
      else { pendingSyncRef.current = true; scheduleSyncRetry(); }
    } catch { pendingSyncRef.current = true; setSyncStatus("error"); scheduleSyncRetry(); }
    finally { syncInFlightRef.current = false; }
  }, [branchId, getLocalState, applyMerged, scheduleSyncRetry]);
  syncRunnerRef.current = performSync;

  const handleManualSync = useCallback(async () => {
    pendingSyncRef.current = true;
    if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; }
    await performSync();
  }, [performSync]);

  useEffect(() => {
    const versionAtStart = localVersionRef.current;
    pullSync(branchId, getLocalState(), setSyncStatus, () => localVersionRef.current === versionAtStart).then((merged) => {
      if (merged && localVersionRef.current === versionAtStart) applyMerged(merged);
      else if (!merged) { pendingSyncRef.current = true; scheduleSyncRetry(); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, getLocalState, applyMerged, scheduleSyncRetry]);

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); setSyncStatus("idle"); if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; } pendingSyncRef.current = true; void syncBranchDirectory(); void handleManualSync(); };
    const handleOffline = () => { setIsOnline(false); setSyncStatus("offline"); };
    window.addEventListener("online", handleOnline); window.addEventListener("offline", handleOffline);
    if (!navigator.onLine) setSyncStatus("offline");
    return () => { window.removeEventListener("online", handleOnline); window.removeEventListener("offline", handleOffline); if (retryTimerRef.current) clearTimeout(retryTimerRef.current); };
  }, [handleManualSync]);

  const triggerDebouncedSync = useCallback(() => {
    pendingSyncRef.current = true; localVersionRef.current += 1;
    if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; }
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => { if (!pendingSyncRef.current) return; await performSync(); }, SYNC_DEBOUNCE_MS);
  }, [performSync]);

  useEffect(() => {
    const handleSettingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ branchId?: string }>).detail;
      if (detail?.branchId === branchId) triggerDebouncedSync();
    };
    window.addEventListener("royal-pos:settings-changed", handleSettingsChanged);
    return () => window.removeEventListener("royal-pos:settings-changed", handleSettingsChanged);
  }, [branchId, triggerDebouncedSync]);

  useEffect(() => () => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
  }, []);

  const handleCategoriesChange = useCallback((cats: CatalogCategory[]) => {
    setCategories(cats); saveCategories(cats, branchId); setCategoriesUpdatedAt(Date.now(), branchId); triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

  const getUnifiedPassword = useCallback(() => {
    const s = getSettings(branchId);
    return (s.inventoryPassword ?? "").trim() || (s.reportsPassword ?? "").trim();
  }, [branchId]);

  const requestManageProducts = useCallback(() => {
    const required = getUnifiedPassword();
    if (required.length > 0) {
      setLockPrompt({ target: "manage-products", password: required, entered: "", error: "" });
      return;
    }
    setShowManageProducts(true);
  }, [getUnifiedPassword]);

  const requestEditProduct = useCallback((product: Product, variantId?: string) => {
    const required = getUnifiedPassword();
    if (required.length > 0) {
      setLockPrompt({ target: "edit-product", product, variantId, password: required, entered: "", error: "" });
      return;
    }
    setEditingSalesVariantId(variantId);
    setEditingSalesProduct(product);
  }, [getUnifiedPassword]);

  const handleNavigate = useCallback((nextView: ActiveView) => {
    if (nextView === "reports") {
      const required = getUnifiedPassword();
      if (required.length > 0) {
        setLockPrompt({ target: "reports", password: required, entered: "", error: "" });
        return;
      }
    }
    setActiveView(nextView);
  }, [getUnifiedPassword]);

  const handleCompleteSale = useCallback((sale: {
    items: CartItem[]; total: number; profit: number; discount: number; paymentMethod: PaymentMethod;
    paidAmount: number; remainingAmount: number; debtorName?: string; customerName?: string; customerPhone?: string;
  }) => {
    const currentSettings = getSettings(branchId);
    const createdAt = Date.now();
    const receipt: Receipt = {
      id: generateId(),
      receiptNumber: generateReceiptNumber(branchId, getReceipts(branchId)),
      items: sale.items,
      subtotal: sale.items.reduce((sum, item) => sum + item.price * item.qty, 0),
      total: sale.total, profit: sale.profit, discount: sale.discount,
      storeName: currentSettings.storeName, storePhone: currentSettings.storePhone,
      customerName: sale.customerName, customerPhone: sale.customerPhone,
      paymentMethod: sale.paymentMethod, paidAmount: sale.paidAmount, remainingAmount: sale.remainingAmount,
      debtorName: sale.debtorName, createdAt, updatedAt: createdAt,
      paymentHistory: sale.paidAmount > 0 ? [{ id: generateId(), at: createdAt, amount: sale.paidAmount, kind: "sale" }] : [],
    };
    if (currentSettings.printer?.autoPrint) printReceipt(receipt, currentSettings);
    setReceipts((prev) => { const next = [receipt, ...prev]; saveReceipts(next, branchId); return next; });
    setCategories((prev) => {
      const productQuantities = new Map<string, number>();
      const variantQuantities = new Map<string, number>();
      for (const soldItem of sale.items) {
        if (soldItem.variantId) variantQuantities.set(soldItem.variantId, (variantQuantities.get(soldItem.variantId) ?? 0) + soldItem.qty);
        else productQuantities.set(soldItem.productId, (productQuantities.get(soldItem.productId) ?? 0) + soldItem.qty);
      }
      const next = prev.map((cat) => ({
        ...cat,
        items: cat.items.map((item) => ({
          ...item,
          stock: item.stock - (productQuantities.get(item.id) ?? 0),
          variants: item.variants.map((variant) => {
            const variantQuantity = variantQuantities.get(variant.id);
            return variantQuantity !== undefined ? { ...variant, stock: variant.stock - variantQuantity } : variant;
          }),
        })),
      }));
      saveCategories(next, branchId); setCategoriesUpdatedAt(Date.now(), branchId); return next;
    });
    triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

  const handleUpdateReceipt = useCallback((id: string, draft: InvoiceEditDraft): InvoiceUpdateResult => {
    const safeId = toLatinDigits(String(id ?? ""));
    const current = receipts.find((receipt) => receipt.id === id || receipt.id === safeId);
    if (!current) return { ok: false, error: "تعذر العثور على الفاتورة. أعد فتح سجل الفواتير." };
    const currentSettings = getSettings(branchId);
    const result = applyInvoiceEdit(categories, current, {
      items: draft.items,
      paymentMethod: draft.paymentMethod,
      paidAmount: draft.paidAmount,
      customerName: draft.customerName,
      debtorName: draft.debtorName,
      customerPhone: draft.customerPhone,
      notes: draft.notes,
      discount: draft.discount,
    }, Date.now(), { allowZeroStockSale: Boolean(currentSettings.allowZeroStockSale) });
    if (!result.ok) return result;
    const nextReceipts = receipts.map((receipt) => receipt.id === current.id ? result.receipt : receipt);
    const categoryUpdatedAt = Date.now();
    setCategories(result.categories); saveCategories(result.categories, branchId); setCategoriesUpdatedAt(categoryUpdatedAt, branchId);
    setReceipts(nextReceipts); saveReceipts(nextReceipts, branchId); triggerDebouncedSync();
    return result;
  }, [branchId, categories, receipts, triggerDebouncedSync]);

  const handleDeleteReceipt = useCallback((id: string): InvoiceUpdateResult => {
    const safeId = toLatinDigits(String(id ?? ""));
    const current = receipts.find((receipt) => receipt.id === id || receipt.id === safeId);
    if (!current) return { ok: false, error: "تعذر العثور على الفاتورة." };
    const currentSettings = getSettings(branchId);
    const inventory = reconcileReceiptInventory(categories, current.items, [], { allowZeroStockSale: Boolean(currentSettings.allowZeroStockSale) });
    if (!inventory.ok) return inventory;
    const nextReceipts = receipts.filter((receipt) => receipt.id !== current.id);
    setCategories(inventory.categories); saveCategories(inventory.categories, branchId); setCategoriesUpdatedAt(Date.now(), branchId);
    setReceipts(nextReceipts); saveReceipts(nextReceipts, branchId); triggerDebouncedSync();
    return { ok: true, receipt: current, categories: inventory.categories };
  }, [branchId, categories, receipts, triggerDebouncedSync]);

  const handleSaveSalesProduct = useCallback((updated: Product) => {
    const nextCategories = categories.map((cat) => ({ ...cat, items: cat.items.map((item) => (item.id === updated.id ? updated : item)) }));
    handleCategoriesChange(nextCategories);
    setEditingSalesProduct(null); setEditingSalesVariantId(undefined);
  }, [categories, handleCategoriesChange]);

  const handleDeleteSalesProduct = useCallback((productId: string) => {
    const nextCategories = categories.map((cat) => ({ ...cat, items: cat.items.filter((item) => item.id !== productId) }));
    handleCategoriesChange(nextCategories);
    setEditingSalesProduct(null); setEditingSalesVariantId(undefined);
  }, [categories, handleCategoriesChange]);

  return (
    <div dir="rtl" style={{ height: "100dvh", minHeight: "-webkit-fill-available", overflow: "hidden", position: "relative", background: "#000000" }}>
      <div className="absolute top-2 left-2 z-30">
        <SyncIndicator status={syncStatus} lastSyncedAt={lastSyncedAt} online={isOnline} onManualSync={handleManualSync} />
      </div>

      <DrawerToggle onClick={() => setSettingsOpen(true)} />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} branch={branch} onSwitchBranch={() => { setSettingsOpen(false); }} />

      <div className="h-full">
        {activeView === "sales" && (
          <SalesView
            categories={categories}
            onCategoriesChange={handleCategoriesChange}
            onCompleteSale={handleCompleteSale}
            externalScannerOpen={salesScannerOpen}
            onExternalScannerClose={() => setSalesScannerOpen(false)}
            onOpenProducts={() => setActiveView("products")}
            branches={branches}
            currentBranchId={branchId}
            onSwitchBranch={onSwitchBranch}
            onCreateBranch={onCreateBranch}
            onRenameBranch={onRenameBranch}
          />
        )}
        {activeView === "products" && (
          <SellProductsPage
            categories={categories}
            onCategoriesChange={handleCategoriesChange}
            onOpenSales={() => setActiveView("sales")}
            onEditProduct={(product) => requestEditProduct(product)}
            onEditVariant={(product, variant) => requestEditProduct(product, variant.id)}
          />
        )}
        {activeView === "receipts" && (
          <ReceiptsPage
            receipts={receipts}
            categories={categories}
            onUpdateReceipt={handleUpdateReceipt}
            onDeleteReceipt={handleDeleteReceipt}
          />
        )}
        {activeView === "reports" && <ReportsPage receipts={receipts} categories={categories} />}
        {activeView === "more" && (
          <MorePage
            categories={categories}
            receipts={receipts}
            onCategoriesChange={handleCategoriesChange}
            onReceiptsChange={(next) => { setReceipts(next); saveReceipts(next, branchId); triggerDebouncedSync(); }}
            onRequestManageProducts={requestManageProducts}
          />
        )}
      </div>

      <BottomNav
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenScanner={() => { setActiveView("sales"); setSalesScannerOpen(true); }}
        onCloseScanner={() => setSalesScannerOpen(false)}
        scannerOpen={salesScannerOpen}
      />

      {showManageProducts && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black animate-fade-in" dir="rtl">
          <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
            <button type="button" onClick={() => setShowManageProducts(false)} className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground" aria-label="العودة">←</button>
            <h2 className="text-lg font-bold gold-text">إدارة المنتجات</h2>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ProductsPage categories={categories} onCategoriesChange={handleCategoriesChange} />
          </div>
        </div>
      )}

      {editingSalesProduct && (
        <ProductFormModal
          product={editingSalesProduct}
          categories={categories}
          onSave={handleSaveSalesProduct}
          onDelete={handleDeleteSalesProduct}
          onClose={() => { setEditingSalesProduct(null); setEditingSalesVariantId(undefined); }}
          currency={getSettings(branchId).currency}
          initialVariantId={editingSalesVariantId}
        />
      )}

      {lockPrompt && (
        <div className="fixed inset-0 z-[200] flex items-start justify-center p-4 pt-6 bg-black/75" dir="rtl">
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center border border-gold/30">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 border border-gold/30 text-gold">
              <Lock size={22} />
            </div>
            <h3 className="text-base font-bold text-ivory mb-2">
              {lockPrompt.target === "reports" ? "صفحة التقارير مقفلة" : "إدارة المنتجات مقفلة"}
            </h3>
            <p className="text-xs text-muted-foreground mb-3">أدخل كلمة السر للمتابعة</p>
            <input
              type="password"
              autoFocus
              value={lockPrompt.entered}
              onChange={(e) => setLockPrompt((p) => p ? { ...p, entered: toLatinDigits(e.target.value), error: "" } : p)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (toLatinDigits(lockPrompt.entered) === toLatinDigits(lockPrompt.password)) {
                    const { target, product, variantId } = lockPrompt;
                    setLockPrompt(null);
                    if (target === "reports") setActiveView("reports");
                    else if (target === "manage-products") setShowManageProducts(true);
                    else if (target === "edit-product" && product) {
                      setEditingSalesVariantId(variantId);
                      setEditingSalesProduct(product);
                    }
                  } else {
                    setLockPrompt((p) => p ? { ...p, error: "كلمة السر غير صحيحة" } : p);
                  }
                }
              }}
              className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-2.5 text-sm text-ivory text-center numeric"
              dir="ltr"
              placeholder="••••••"
            />
            {lockPrompt.error && <p className="text-[11px] text-red-400 mt-2">{lockPrompt.error}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setLockPrompt(null)} className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-ivory text-xs font-bold">إلغاء</button>
              <button
                type="button"
                onClick={() => {
                  if (toLatinDigits(lockPrompt.entered) === toLatinDigits(lockPrompt.password)) {
                    const { target, product, variantId } = lockPrompt;
                    setLockPrompt(null);
                    if (target === "reports") setActiveView("reports");
                    else if (target === "manage-products") setShowManageProducts(true);
                    else if (target === "edit-product" && product) {
                      setEditingSalesVariantId(variantId);
                      setEditingSalesProduct(product);
                    }
                  } else {
                    setLockPrompt((p) => p ? { ...p, error: "كلمة السر غير صحيحة" } : p);
                  }
                }}
                className="py-2.5 rounded-xl gold-gradient text-black text-xs font-bold"
              >
                دخول
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return <BranchGate />;
}
