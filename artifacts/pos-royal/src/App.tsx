import { useState, useCallback, useEffect, useRef } from "react";
import { SettingsProvider } from "./context/SettingsContext";
import { CartProvider } from "./context/CartContext";
import BottomNav, { type ActiveView } from "./components/BottomNav";
import DrawerToggle from "./components/DrawerToggle";
import SettingsDrawer from "./components/SettingsDrawer";
import SalesView from "./components/SalesView";
import ProductsPage from "./components/ProductsPage";
import ReceiptsPage from "./components/ReceiptsPage";
import ReportsPage from "./components/ReportsPage";
import MorePage from "./components/MorePage";
import SyncIndicator from "./components/SyncIndicator";
import type { CatalogCategory, Receipt, CartItem } from "./types";
import {
  getCategories,
  saveCategories,
  getReceipts,
  saveReceipts,
  generateId,
  getCategoriesUpdatedAt,
  setCategoriesUpdatedAt,
  getSettingsUpdatedAt,
  getLastSyncedAt,
} from "./services/localDB";
import { getSettings } from "./services/localDB";
import { syncNow, pullSync, type SyncStatus } from "./services/syncService";

const SYNC_DEBOUNCE_MS = 3000;

function AppInner() {
  const [activeView, setActiveView] = useState<ActiveView>("sales");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categories, setCategories] = useState<CatalogCategory[]>(() => getCategories());
  const [receipts, setReceipts] = useState<Receipt[]>(() => getReceipts());
  const [salesScannerOpen, setSalesScannerOpen] = useState(false);

  // Sync state
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => getLastSyncedAt());
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSyncRef = useRef(false);

  const getLocalState = useCallback(() => ({
    categories,
    receipts,
    settings: getSettings(),
    categoriesUpdatedAt: getCategoriesUpdatedAt(),
    settingsUpdatedAt: getSettingsUpdatedAt(),
  }), [categories, receipts]);

  const applyMerged = useCallback((merged: { categories: CatalogCategory[]; receipts: Receipt[] } | null) => {
    if (!merged) return;
    setCategories(merged.categories);
    setReceipts(merged.receipts);
    setLastSyncedAt(getLastSyncedAt());
  }, []);

  const handleManualSync = useCallback(async () => {
    const result = await syncNow(getLocalState(), setSyncStatus);
    applyMerged(result);
    setLastSyncedAt(getLastSyncedAt());
  }, [getLocalState, applyMerged]);

  // Initial pull on mount
  useEffect(() => {
    pullSync(getLocalState(), setSyncStatus).then((result) => {
      applyMerged(result);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-sync when back online
  useEffect(() => {
    const onOnline = () => {
      setSyncStatus("idle");
      handleManualSync();
    };
    const onOffline = () => setSyncStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (!navigator.onLine) setSyncStatus("offline");
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [handleManualSync]);

  // Debounced push whenever categories or receipts change
  const triggerDebouncedSync = useCallback(() => {
    pendingSyncRef.current = true;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      if (!pendingSyncRef.current) return;
      pendingSyncRef.current = false;
      const result = await syncNow(getLocalState(), setSyncStatus);
      applyMerged(result);
      setLastSyncedAt(getLastSyncedAt());
    }, SYNC_DEBOUNCE_MS);
  }, [getLocalState, applyMerged]);

  // ── Data handlers ────────────────────────────────────────────────
  const handleCategoriesChange = useCallback((cats: CatalogCategory[]) => {
    setCategories(cats);
    saveCategories(cats);
    setCategoriesUpdatedAt(Date.now());
    triggerDebouncedSync();
  }, [triggerDebouncedSync]);

  const handleCompleteSale = useCallback((sale: { items: CartItem[]; total: number; profit: number; discount: number }) => {
    const receipt: Receipt = {
      id: generateId(),
      items: sale.items,
      total: sale.total,
      profit: sale.profit,
      discount: sale.discount,
      createdAt: Date.now(),
    };
    setReceipts((prev) => {
      const next = [receipt, ...prev];
      saveReceipts(next);
      return next;
    });
    setCategories((prev) => {
      const next = prev.map((cat) => ({
        ...cat,
        items: cat.items.map((item) => {
          const soldItem = sale.items.find((s) => s.productId === item.id);
          if (soldItem) return { ...item, stock: item.stock - soldItem.qty };
          return {
            ...item,
            variants: item.variants.map((v) => {
              const soldV = sale.items.find((s) => s.variantId === v.id);
              return soldV ? { ...v, stock: v.stock - soldV.qty } : v;
            }),
          };
        }),
      }));
      saveCategories(next);
      setCategoriesUpdatedAt(Date.now());
      return next;
    });
    triggerDebouncedSync();
  }, [triggerDebouncedSync]);

  const handleUpdateReceipt = useCallback((updated: Receipt) => {
    setReceipts((prev) => {
      const next = prev.map((r) => (r.id === updated.id ? updated : r));
      saveReceipts(next);
      return next;
    });
    triggerDebouncedSync();
  }, [triggerDebouncedSync]);

  const handleDeleteReceipt = useCallback((id: string) => {
    setReceipts((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveReceipts(next);
      return next;
    });
    triggerDebouncedSync();
  }, [triggerDebouncedSync]);

  const handleOpenScanner = useCallback(() => setSalesScannerOpen(true), []);
  const handleCloseScanner = useCallback(() => setSalesScannerOpen(false), []);

  return (
    <div
      dir="rtl"
      style={{
        height: "100dvh",
        minHeight: "-webkit-fill-available",
        overflow: "hidden",
        position: "relative",
        background: "#000000",
      }}
    >
      {/* Sync indicator — top-left corner */}
      <div className="absolute top-2 left-2 z-30">
        <SyncIndicator
          status={syncStatus}
          lastSyncedAt={lastSyncedAt}
          onManualSync={handleManualSync}
        />
      </div>

      <DrawerToggle onClick={() => setSettingsOpen(true)} />
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <div className="h-full">
        {activeView === "sales" && (
          <SalesView
            categories={categories}
            onCategoriesChange={handleCategoriesChange}
            onCompleteSale={handleCompleteSale}
            externalScannerOpen={salesScannerOpen}
            onExternalScannerClose={handleCloseScanner}
          />
        )}
        {activeView === "products" && (
          <ProductsPage categories={categories} onCategoriesChange={handleCategoriesChange} />
        )}
        {activeView === "receipts" && (
          <ReceiptsPage receipts={receipts} onUpdateReceipt={handleUpdateReceipt} onDeleteReceipt={handleDeleteReceipt} />
        )}
        {activeView === "reports" && (
          <ReportsPage receipts={receipts} categories={categories} />
        )}
        {activeView === "more" && (
          <MorePage categories={categories} receipts={receipts} onCategoriesChange={handleCategoriesChange} onReceiptsChange={setReceipts} />
        )}
      </div>

      <BottomNav
        activeView={activeView}
        onNavigate={setActiveView}
        onOpenScanner={handleOpenScanner}
      />
    </div>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <CartProvider>
        <AppInner />
      </CartProvider>
    </SettingsProvider>
  );
}
