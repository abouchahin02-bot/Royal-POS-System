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
import BranchSelector from "./components/BranchSelector";
import type { Branch, CatalogCategory, Receipt, CartItem, PaymentMethod } from "./types";
import {
  getActiveBranchId,
  getBranches,
  getCategories,
  getCategoriesUpdatedAt,
  getLastSyncedAt,
  getReceipts,
  getSettings,
  getSettingsUpdatedAt,
  saveActiveBranchId,
  saveCategories,
  saveReceipts,
  setCategoriesUpdatedAt,
  generateId,
} from "./services/localDB";
import { createBranch, syncBranchDirectory } from "./services/branchService";
import { syncNow, pullSync, type SyncStatus } from "./services/syncService";
import { printReceipt } from "./components/ReceiptPrinter";

const SYNC_DEBOUNCE_MS = 3000;

function BranchGate() {
  const [branches, setBranches] = useState<Branch[]>(() => getBranches());
  const [activeBranchId, setActiveBranchId] = useState<string | null>(() => getActiveBranchId());
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      syncBranchDirectory().then(setBranches);
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (navigator.onLine) {
      syncBranchDirectory().then((updated) => {
        setBranches(updated);
        const storedActive = getActiveBranchId();
        if (storedActive && updated.some((branch) => branch.id === storedActive)) {
          setActiveBranchId(storedActive);
        }
      });
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleCreate = useCallback(async (name: string) => {
    const branch = await createBranch(name);
    setBranches((current) => [
      ...current.filter((item) => item.id !== branch.id),
      branch,
    ].sort((a, b) => a.createdAt - b.createdAt));
    return branch;
  }, []);

  const handleSelect = useCallback((branch: Branch) => {
    saveActiveBranchId(branch.id);
    setActiveBranchId(branch.id);
  }, []);

  const activeBranch = branches.find((branch) => branch.id === activeBranchId);
  if (!activeBranch) {
    return (
      <BranchSelector
        branches={branches}
        online={online}
        onSelect={handleSelect}
        onCreate={handleCreate}
      />
    );
  }

  return (
    <SettingsProvider key={activeBranch.id} branchId={activeBranch.id}>
      <CartProvider key={activeBranch.id} branchId={activeBranch.id}>
        <BranchWorkspace
          branch={activeBranch}
          onSwitchBranch={() => {
            saveActiveBranchId("");
            setActiveBranchId(null);
          }}
        />
      </CartProvider>
    </SettingsProvider>
  );
}

function BranchWorkspace({
  branch,
  onSwitchBranch,
}: {
  branch: Branch;
  onSwitchBranch: () => void;
}) {
  const branchId = branch.id;
  const [activeView, setActiveView] = useState<ActiveView>("sales");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categories, setCategories] = useState<CatalogCategory[]>(() => getCategories(branchId));
  const [receipts, setReceipts] = useState<Receipt[]>(() => getReceipts(branchId));
  const [salesScannerOpen, setSalesScannerOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => getLastSyncedAt(branchId));
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSyncRef = useRef(false);
  const categoriesRef = useRef(categories);
  const receiptsRef = useRef(receipts);
  const localVersionRef = useRef(0);

  // Keep async sync callbacks on the latest in-memory state. A callback
  // created by an earlier render must never push an older snapshot over a
  // product or receipt just added by the user.
  categoriesRef.current = categories;
  receiptsRef.current = receipts;

  const getLocalState = useCallback(() => ({
    categories: categoriesRef.current,
    receipts: receiptsRef.current,
    settings: getSettings(branchId),
    categoriesUpdatedAt: getCategoriesUpdatedAt(branchId),
    settingsUpdatedAt: getSettingsUpdatedAt(branchId),
  }), [branchId]);

  const applyMerged = useCallback((merged: {
    categories: CatalogCategory[];
    receipts: Receipt[];
  } | null) => {
    if (!merged) return;
    setCategories(merged.categories);
    setReceipts(merged.receipts);
    categoriesRef.current = merged.categories;
    receiptsRef.current = merged.receipts;
    setLastSyncedAt(getLastSyncedAt(branchId));
  }, [branchId]);

  const handleManualSync = useCallback(async () => {
    const result = await syncNow(branchId, getLocalState(), setSyncStatus);
    applyMerged(result);
    setLastSyncedAt(getLastSyncedAt(branchId));
  }, [branchId, getLocalState, applyMerged]);

  useEffect(() => {
    const versionAtStart = localVersionRef.current;
    pullSync(branchId, getLocalState(), setSyncStatus).then((merged) => {
      // Do not let the initial pull clobber a local edit made while it was
      // in flight. The pending push will send that edit afterwards.
      if (localVersionRef.current === versionAtStart) applyMerged(merged);
    });
    // The branch is stable for this mounted workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  useEffect(() => {
    const handleOnline = () => {
      setSyncStatus("idle");
      syncBranchDirectory().then(() => handleManualSync());
    };
    const handleOffline = () => setSyncStatus("offline");
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    if (!navigator.onLine) setSyncStatus("offline");
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [handleManualSync]);

  const triggerDebouncedSync = useCallback(() => {
    pendingSyncRef.current = true;
    localVersionRef.current += 1;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      if (!pendingSyncRef.current) return;
      pendingSyncRef.current = false;
      const result = await syncNow(branchId, getLocalState(), setSyncStatus);
      applyMerged(result);
      setLastSyncedAt(getLastSyncedAt(branchId));
    }, SYNC_DEBOUNCE_MS);
  }, [branchId, getLocalState, applyMerged]);

  const handleCategoriesChange = useCallback((cats: CatalogCategory[]) => {
    setCategories(cats);
    saveCategories(cats, branchId);
    setCategoriesUpdatedAt(Date.now(), branchId);
    triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

  const handleCompleteSale = useCallback((sale: {
    items: CartItem[];
    total: number;
    profit: number;
    discount: number;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
  }) => {
    const currentSettings = getSettings(branchId);
    const receipt: Receipt = {
      id: generateId(),
      items: sale.items,
      total: sale.total,
      profit: sale.profit,
      discount: sale.discount,
      paymentMethod: sale.paymentMethod,
      paidAmount: sale.paidAmount,
      remainingAmount: sale.remainingAmount,
      debtorName: sale.debtorName,
      createdAt: Date.now(),
    };
    if (currentSettings.printer?.autoPrint) {
      printReceipt(receipt, currentSettings);
    }
    setReceipts((prev) => {
      const next = [receipt, ...prev];
      saveReceipts(next, branchId);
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
            variants: item.variants.map((variant) => {
              const soldVariant = sale.items.find((s) => s.variantId === variant.id);
              return soldVariant
                ? { ...variant, stock: variant.stock - soldVariant.qty }
                : variant;
            }),
          };
        }),
      }));
      saveCategories(next, branchId);
      setCategoriesUpdatedAt(Date.now(), branchId);
      return next;
    });
    triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

  const handleUpdateReceipt = useCallback((updated: Receipt) => {
    setReceipts((prev) => {
      const next = prev.map((receipt) => receipt.id === updated.id ? updated : receipt);
      saveReceipts(next, branchId);
      return next;
    });
    triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

  const handleDeleteReceipt = useCallback((id: string) => {
    setReceipts((prev) => {
      const next = prev.filter((receipt) => receipt.id !== id);
      saveReceipts(next, branchId);
      return next;
    });
    triggerDebouncedSync();
  }, [branchId, triggerDebouncedSync]);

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
      <div className="absolute top-2 left-2 z-30">
        <SyncIndicator
          status={syncStatus}
          lastSyncedAt={lastSyncedAt}
          onManualSync={handleManualSync}
        />
      </div>

      <DrawerToggle onClick={() => setSettingsOpen(true)} />
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        branch={branch}
        onSwitchBranch={() => {
          setSettingsOpen(false);
          onSwitchBranch();
        }}
      />

      <div className="h-full">
        {activeView === "sales" && (
          <SalesView
            categories={categories}
            onCategoriesChange={handleCategoriesChange}
            onCompleteSale={handleCompleteSale}
            externalScannerOpen={salesScannerOpen}
            onExternalScannerClose={() => setSalesScannerOpen(false)}
          />
        )}
        {activeView === "products" && (
          <ProductsPage categories={categories} onCategoriesChange={handleCategoriesChange} />
        )}
        {activeView === "receipts" && (
          <ReceiptsPage
            receipts={receipts}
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
            onReceiptsChange={(next) => {
              setReceipts(next);
              saveReceipts(next, branchId);
              triggerDebouncedSync();
            }}
          />
        )}
      </div>

      <BottomNav
        activeView={activeView}
        onNavigate={setActiveView}
        onOpenScanner={() => setSalesScannerOpen(true)}
      />
    </div>
  );
}

export default function App() {
  return <BranchGate />;
}