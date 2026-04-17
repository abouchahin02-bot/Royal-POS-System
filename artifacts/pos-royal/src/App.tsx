import { useState, useCallback, useEffect } from "react";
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
import type { CatalogCategory, Receipt, CartItem } from "./types";
import { getCategories, saveCategories, getReceipts, saveReceipts, generateId } from "./services/localDB";

function AppInner() {
  const [activeView, setActiveView] = useState<ActiveView>("sales");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categories, setCategories] = useState<CatalogCategory[]>(() => getCategories());
  const [receipts, setReceipts] = useState<Receipt[]>(() => getReceipts());
  // Camera scanner open state — triggered by BottomNav center button while on sales
  const [salesScannerOpen, setSalesScannerOpen] = useState(false);

  useEffect(() => { saveCategories(categories); }, [categories]);
  useEffect(() => { saveReceipts(receipts); }, [receipts]);

  const handleCategoriesChange = useCallback((cats: CatalogCategory[]) => setCategories(cats), []);

  const handleCompleteSale = useCallback((sale: { items: CartItem[]; total: number; profit: number; discount: number }) => {
    const receipt: Receipt = {
      id: generateId(),
      items: sale.items,
      total: sale.total,
      profit: sale.profit,
      discount: sale.discount,
      createdAt: Date.now(),
    };
    setReceipts((prev) => [receipt, ...prev]);
    setCategories((prev) =>
      prev.map((cat) => ({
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
      }))
    );
  }, []);

  const handleUpdateReceipt = useCallback((updated: Receipt) => {
    setReceipts((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  }, []);

  const handleDeleteReceipt = useCallback((id: string) => {
    setReceipts((prev) => prev.filter((r) => r.id !== id));
  }, []);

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
