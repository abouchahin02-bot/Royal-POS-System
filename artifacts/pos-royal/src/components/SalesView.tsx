import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { Search, ScanBarcode, Trash2, ShoppingBag, TrendingUp, Layers } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product, CartItem } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { findProductByBarcode } from "../services/localDB";
import QuickAddModal from "./QuickAddModal";
import CartItemStrip from "./CartItemStrip";
import CameraScanner from "./CameraScanner";

interface SalesViewProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onCompleteSale: (receipt: { items: CartItem[]; total: number; profit: number; discount: number }) => void;
  externalScannerOpen?: boolean;
  onExternalScannerClose?: () => void;
}

export default function SalesView({
  categories,
  onCategoriesChange,
  onCompleteSale,
  externalScannerOpen = false,
  onExternalScannerClose,
}: SalesViewProps) {
  const { items, addItem, clearCart, total, totalProfit, itemCount } = useCart();
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [quickAddBarcode, setQuickAddBarcode] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [inlineScannerActive, setInlineScannerActive] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Open camera scanner when triggered from BottomNav
  const showCameraScanner = externalScannerOpen;

  const allProducts = useMemo(() => categories.flatMap((cat) => cat.items), [categories]);

  const filteredProducts = useMemo(() => {
    let prods = selectedCatId
      ? categories.find((c) => c.id === selectedCatId)?.items || []
      : allProducts;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      prods = prods.filter(
        (p) => p.name.toLowerCase().includes(term) || p.barcode?.includes(term)
      );
    }
    return prods;
  }, [categories, selectedCatId, searchTerm, allProducts]);

  const handleBarcode = useCallback(
    (barcode: string) => {
      if (!barcode.trim()) return;
      const found = findProductByBarcode(categories, barcode.trim());
      if (found) {
        addItem({
          productId: found.product.id,
          name: found.product.name,
          price: found.product.price,
          cost: found.product.cost,
          qty: 1,
          barcode: found.product.barcode,
        });
        // close camera if open
        onExternalScannerClose?.();
      } else {
        setQuickAddBarcode(barcode.trim());
        onExternalScannerClose?.();
      }
      setSearchTerm("");
      setInlineScannerActive(false);
    },
    [categories, addItem, onExternalScannerClose]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) {
      handleBarcode(searchTerm.trim());
    }
  };

  const handleAddProduct = (product: Product) => {
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
    });
  };

  const handleQuickAddSave = (product: Product) => {
    const updated = categories.map((cat) =>
      cat.id === UNCATEGORIZED_ID ? { ...cat, items: [...cat.items, product] } : cat
    );
    onCategoriesChange(updated);
    addItem({ productId: product.id, name: product.name, price: product.price, cost: product.cost, qty: 1, barcode: product.barcode });
    setQuickAddBarcode(null);
  };

  const handleCompleteSale = () => {
    if (items.length === 0) return;
    onCompleteSale({ items: [...items], total: total - discount, profit: totalProfit - discount, discount });
    clearCart();
    setDiscount(0);
  };

  const finalTotal = total - discount;

  return (
    <div className="flex flex-col h-full pb-16" style={{ direction: "rtl" }}>

      {/* ── Top Bar ── */}
      <div className="glass-card-strong border-b border-gold/20 px-4 pt-3 pb-2">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">{settings.storeName}</h1>
          {itemCount > 0 && (
            <div className="px-2.5 py-1 rounded-lg bg-gold/10 border border-gold/25 flex items-center gap-1.5">
              <ShoppingBag size={12} className="text-gold" />
              <span className="text-sm font-bold text-gold numeric">{itemCount}</span>
            </div>
          )}
        </div>

        {/* ── Inline Search / Barcode Row ── */}
        <div
          className={`relative flex items-center rounded-xl border transition-all duration-200 ${
            inlineScannerActive
              ? "border-gold/60 shadow-[0_0_12px_rgba(212,175,55,0.2)] bg-gold/5"
              : "border-gold/20 bg-white/5"
          }`}
        >
          <button
            onClick={() => {
              setInlineScannerActive(true);
              barcodeInputRef.current?.focus();
            }}
            className={`flex items-center justify-center w-10 h-10 rounded-r-xl transition-colors shrink-0 ${
              inlineScannerActive ? "text-gold" : "text-muted-foreground"
            }`}
          >
            <ScanBarcode size={18} strokeWidth={inlineScannerActive ? 2.5 : 1.5} />
          </button>

          <input
            ref={barcodeInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            onFocus={() => setInlineScannerActive(true)}
            onBlur={() => { if (!searchTerm) setInlineScannerActive(false); }}
            placeholder="بحث أو اكتب باركود + Enter..."
            className="flex-1 bg-transparent py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            dir="rtl"
          />

          {searchTerm && (
            <button
              onClick={() => handleBarcode(searchTerm)}
              className="flex items-center justify-center w-10 h-10 rounded-l-xl shrink-0"
            >
              <Search size={16} className="text-gold" />
            </button>
          )}
        </div>

        {inlineScannerActive && (
          <p className="text-[10px] text-gold/50 mt-1 px-1 animate-fade-in">
            اضغط زر الماسح في الشريط السفلي للمسح بالكاميرا
          </p>
        )}
      </div>

      {/* ── Category Pills ── */}
      <div className="flex gap-2 px-4 py-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <button
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            !selectedCatId
              ? "gold-gradient text-black"
              : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
          }`}
        >
          الكل
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCatId(cat.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedCatId === cat.id
                ? "gold-gradient text-black"
                : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {/* ── Product Grid ── */}
      <div className="flex-1 overflow-y-auto px-4 py-2">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">لا توجد منتجات</p>
            {searchTerm && (
              <p className="text-[11px] mt-1 text-gold/50">
                اضغط Enter لإضافة "{searchTerm}" كمنتج جديد
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredProducts.map((product) => {
              const isLowStock = product.stock > 0 && product.stock <= product.stockAlert;
              const isOutOfStock = product.stock === 0;
              const profitMargin =
                product.price > 0
                  ? Math.round(((product.price - product.cost) / product.price) * 100)
                  : 0;

              return (
                <button
                  key={product.id}
                  onClick={() => handleAddProduct(product)}
                  disabled={isOutOfStock}
                  className={`relative glass-card rounded-xl p-3 text-right transition-all duration-150 active:scale-95 flex flex-col gap-1 ${
                    isOutOfStock
                      ? "opacity-50 cursor-not-allowed border-red-500/20"
                      : "hover:border-gold/40"
                  }`}
                >
                  {/* Stock dot */}
                  {isLowStock && (
                    <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  )}
                  {isOutOfStock && (
                    <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-red-500" />
                  )}

                  {/* Product image */}
                  {product.imageUrl && (
                    <div className="w-full aspect-square rounded-lg overflow-hidden mb-1 -mx-0.5">
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <p className="text-xs font-semibold text-ivory leading-tight line-clamp-2">
                    {product.name}
                  </p>

                  <p className="text-base font-bold text-gold numeric leading-none">
                    {product.price.toFixed(2)}
                    <span className="text-[9px] font-normal text-gold/70 mr-0.5">{settings.currency}</span>
                  </p>

                  {product.cost > 0 && (
                    <div className="flex items-center gap-1">
                      <TrendingUp size={9} className="text-green-400/70 shrink-0" />
                      <span className="text-[9px] numeric text-muted-foreground">
                        تكلفة: {product.cost.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-0.5">
                    <span
                      className={`text-[9px] numeric font-medium ${
                        isOutOfStock ? "text-red-400" : isLowStock ? "text-amber-400" : "text-muted-foreground"
                      }`}
                    >
                      {isOutOfStock
                        ? "نفذ المخزون"
                        : isLowStock
                        ? `⚠ ${product.stock} متبقي`
                        : `مخزون: ${product.stock}`}
                    </span>
                    {profitMargin > 0 && (
                      <span className="text-[9px] numeric text-green-400/80">{profitMargin}%</span>
                    )}
                  </div>

                  {product.variants.length > 0 && (
                    <div className="text-[9px] text-gold/50 flex items-center gap-0.5">
                      <span>•</span>
                      <span>{product.variants.length} متغيرات</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Cart & Checkout ── */}
      <div className="glass-card-strong border-t border-gold/20 px-4 py-3">
        {items.length > 0 && (
          <div className="max-h-36 overflow-y-auto mb-3 space-y-1" style={{ scrollbarWidth: "thin" }}>
            {items.map((item) => (
              <CartItemStrip key={item.variantId || item.productId} item={item} />
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">خصم:</span>
            <input
              type="number"
              value={discount || ""}
              onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
              className="w-16 bg-white/5 border border-gold/20 rounded-lg px-2 py-1 text-xs text-ivory numeric focus:outline-none focus:border-gold/40"
              dir="ltr"
              placeholder="0"
            />
          </div>
          <div className="text-left">
            <p className="text-[10px] text-muted-foreground">الإجمالي</p>
            <p className="text-xl font-bold text-gold numeric">
              {finalTotal.toFixed(2)}
              <span className="text-xs font-normal mr-1">{settings.currency}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => { clearCart(); setDiscount(0); }}
            disabled={items.length === 0}
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 disabled:opacity-30 transition-opacity"
          >
            <Trash2 size={18} />
          </button>
          <button
            onClick={handleCompleteSale}
            disabled={items.length === 0}
            className="flex-1 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity active:scale-[0.98]"
          >
            <ShoppingBag size={18} />
            إتمام البيع
          </button>
        </div>
      </div>

      {/* ── Camera Scanner (from BottomNav trigger) ── */}
      {showCameraScanner && (
        <CameraScanner
          onDetected={handleBarcode}
          onClose={() => onExternalScannerClose?.()}
          label="مسح منتج"
        />
      )}

      {/* ── Quick Add Modal for unknown barcodes ── */}
      {quickAddBarcode && (
        <QuickAddModal
          barcode={quickAddBarcode}
          onSave={handleQuickAddSave}
          onClose={() => setQuickAddBarcode(null)}
        />
      )}
    </div>
  );
}
