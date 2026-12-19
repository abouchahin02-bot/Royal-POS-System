import { useMemo, useState } from "react";
import { Layers, Search, ShoppingBag } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product } from "../types";

interface SellProductsPageProps {
  categories: CatalogCategory[];
  onOpenSales: () => void;
}

export default function SellProductsPage({ categories, onOpenSales }: SellProductsPageProps) {
  const { addItem, total, itemCount } = useCart();
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);

  const products = useMemo(() => {
    let list: Product[] = selectedCatId
      ? categories.find((cat) => cat.id === selectedCatId)?.items || []
      : categories.flatMap((cat) => cat.items);
    const term = searchTerm.trim().toLowerCase();
    if (term) {
      list = list.filter(
        (product) => product.name.toLowerCase().includes(term) || product.barcode?.includes(term),
      );
    }
    return list;
  }, [categories, selectedCatId, searchTerm]);

  const handleAdd = (product: Product) => {
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
    });
  };

  return (
    <div className="flex h-full flex-col pb-16" style={{ direction: "rtl" }}>
      <div className="glass-card-strong border-b border-gold/20 px-4 pb-2 pt-3">
        <h1 className="mb-3 text-lg font-bold gold-text">المنتجات</h1>
        <div className="flex items-center rounded-xl border border-gold/20 bg-white/5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground">
            <Search size={16} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث باسم المنتج أو الباركود..."
            className="flex-1 bg-transparent py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            dir="rtl"
          />
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto px-4 py-2" style={{ scrollbarWidth: "none" }}>
        <button
          type="button"
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
            !selectedCatId ? "gold-gradient text-black" : "border border-white/10 bg-white/5 text-muted-foreground"
          }`}
        >
          الكل
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCatId(cat.id)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              selectedCatId === cat.id
                ? "gold-gradient text-black"
                : "border border-white/10 bg-white/5 text-muted-foreground"
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {products.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">لا توجد منتجات</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {products.map((product) => {
              const isLowStock = product.stock > 0 && product.stock <= product.stockAlert;
              const isOutOfStock = product.stock === 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => handleAdd(product)}
                  disabled={isOutOfStock}
                  className={`glass-card relative flex flex-col gap-1 rounded-xl p-3 text-right transition-all duration-150 active:scale-95 ${
                    isOutOfStock ? "cursor-not-allowed border-red-500/20 opacity-50" : "hover:border-gold/40"
                  }`}
                >
                  {isLowStock && (
                    <span className="absolute left-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                  )}
                  {isOutOfStock && <span className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />}
                  {product.imageUrl && (
                    <div className="mb-1 aspect-square w-full overflow-hidden rounded-lg">
                      <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                    </div>
                  )}
                  <p className="line-clamp-2 text-xs font-semibold leading-tight text-ivory">{product.name}</p>
                  <p className="numeric text-base font-bold leading-none text-gold">
                    {product.price.toFixed(2)}
                    <span className="mr-0.5 text-[9px] font-normal text-gold/70">{settings.currency}</span>
                  </p>
                  <span
                    className={`numeric text-[9px] font-medium ${
                      isOutOfStock ? "text-red-400" : isLowStock ? "text-amber-400" : "text-muted-foreground"
                    }`}
                  >
                    {isOutOfStock ? "نفذ" : `${product.stock}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {itemCount > 0 && (
        <div className="shrink-0 border-t border-gold/20 bg-[#0b0b09] px-4 py-2">
          <button
            type="button"
            onClick={onOpenSales}
            className="gold-gradient flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 text-black"
          >
            <span className="flex items-center gap-2 text-sm font-bold">
              <ShoppingBag size={18} />
              الانتقال إلى الفاتورة
            </span>
            <span className="numeric text-xs font-medium">
              {itemCount} عنصر · {total.toFixed(2)} {settings.currency}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
