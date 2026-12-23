import { useState, useCallback, useEffect, useRef } from "react";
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
  hydrateLocalDataFromIndexedDB,
  requestPersistentLocalStorage,
  generateId,
  generateReceiptNumber,
} from "./services/localDB";
import { createBranch, syncBranchDirectory } from "./services/branchService";
import { syncNow, pullSync, type SyncStatus } from "./services/syncService";
import { printReceipt } from "./components/ReceiptPrinter";
import { applyInvoiceEdit, reconcileReceiptInventory, type InvoiceUpdateResult } from "./services/invoiceService";

const SYNC_DEBOUNCE_MS = 3000;

function BranchGate() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [localStorageReady, setLocalStorageReady] = useState(false);

  useEffect(() => {
    let active = true;
    let localReady = false;
    const handleOnline = () => {
      setOnline(true);
      if (localReady) void syncBranchDirectory().then((updated) => active && setBranches(updated));
    };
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
        if (storedActive && updated.some((branch) => branch.id === storedActive)) {
          setActiveBranchId(storedActive);
        }
      }
    })();

    return () => {
      active = false;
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

  const scheduleSyncRetry = useCallback(() => {
    if (!navigator.onLine || retryTimerRef.current)
