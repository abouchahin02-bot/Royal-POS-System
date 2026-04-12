import { useState, useRef, useMemo, useCallback } from "react";
import { Search, ScanBarcode, Trash2, ShoppingBag, Minus, Plus } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product, CartItem } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { findProductByBarcode, generateId } from "../services/localDB";
import QuickAddModal from "./QuickAddModal";
import CartItemStrip from "./CartItemStrip";

interface SalesViewProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onCompleteSale: (receipt: { items: CartItem[]; total: number; profit: number; discount: number }) => void;
}

export default function SalesView({ categories, onCategoriesChange, onCompleteSale }: SalesViewProps) {
  const { items, addItem, clearCart, total, totalProfit, itemCount } = useCart();
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [quickAddBarcode, setQuickAddBarcode] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const allProducts = useMemo(() => {
    return categories.flatMap((cat) => cat.items);
  }, [categories]);

  const filteredProducts = useMemo(() => {
    let prods = selectedCatId
      ? categories.find((c) => c.id === selectedCatId)?.items || []
      : allProducts;

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      prods = prods.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.barcode?.includes(term)
      );
    }
    return prods;
  }, [categories, selectedCatId, searchTerm, allProducts]);

  const handleBarcodeScan = useCallback(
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
      } else {
        setQuickAddBarcode(barcode.trim());
      }
      setSearchTerm("");
    },
    [categories, addItem]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) {
      handleBarcodeScan(searchTerm.trim());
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
    const updated = categories.map((cat) => {
      if (cat.id === UNCATEGORIZED_ID) {
        return { ...cat, items: [...cat.items, product] };
      }
      return cat;
    });
    onCategoriesChange(updated);
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
    });
    setQuickAddBarcode(null);
  };

  const handleCompleteSale = () => {
    if (items.length === 0) return;
    onCompleteSale({
      items: [...items],
      total: total - discount,
      profit: totalProfit - discount,
      discount,
    });
    clearCart();
    setDiscount(0);
  };

  const finalTotal = total - discount;

  return (
    <div className="flex flex-col h-full pb-16" style={{ direction: "rtl" }}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">{settings.storeName}</h1>
          <div className="flex items-center gap-2">
            <div className="px-2 py-1 rounded-lg bg-gold/10 border border-gold/20">
              <span className="text-[10px] text-muted-foreground">العناصر</span>
              <span className="text-sm font-bold text-gold numeric mr-1">{itemCount}</span>
            </div>
          </div>
        </div>

        <div className="relative">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={barcodeInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="بحث أو مسح باركود..."
            className="w-full bg-white/5 border border-gold/20 rounded-xl pr-10 pl-10 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/40"
            dir="rtl"
          />
          <button
            onClick={() => barcodeInputRef.current?.focus()}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gold"
          >
            <ScanBarcode size={16} />
          </button>
        </div>
      </div>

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

      <div className="flex-1 overflow-y-auto px-4 py-2">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <Package size={32} className="mb-2 opacity-40" />
            <p className="text-sm">لا توجد منتجات</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                onClick={() => handleAddProduct(product)}
                className="glass-card rounded-xl p-3 text-right hover:border-gold/40 transition-all active:scale-95 group"
              >
                <p className="text-xs font-medium text-ivory truncate mb-1">{product.name}</p>
                <p className="text-sm font-bold text-gold numeric">
                  {product.price.toFixed(2)}
                </p>
                {product.stock <= product.stockAlert && product.stock > 0 && (
                  <p className="text-[9px] text-amber-400 mt-0.5">مخزون منخفض</p>
                )}
                {product.stock === 0 && (
                  <p className="text-[9px] text-red-400 mt-0.5">نفذ المخزون</p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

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
            <span className="text-xs text-muted-foreground">الإجمالي</span>
            <p className="text-xl font-bold text-gold numeric">
              {finalTotal.toFixed(2)} <span className="text-xs">{settings.currency}</span>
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

function Package(props: { size: number; className?: string }) {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={props.className}>
      <path d="M12.89 1.45l8 4A2 2 0 0 1 22 7.24v9.53a2 2 0 0 1-1.11 1.79l-8 4a2 2 0 0 1-1.79 0l-8-4a2 2 0 0 1-1.1-1.8V7.24a2 2 0 0 1 1.11-1.79l8-4a2 2 0 0 1 1.78 0z"/>
      <polyline points="2.32 6.16 12 11 21.68 6.16"/>
      <line x1="12" y1="22.76" x2="12" y2="11"/>
    </svg>
  );
}
