import { Fragment, useMemo, useState } from "react";
import { ChevronDown, Layers, Minus, Plus, Search, ShoppingBag } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product, ProductVariant } from "../types";

interface SellProductsPageProps {
  categories: CatalogCategory[];
  onOpenSales: () => void;
}

type ExpiryTone = "expired" | "soon" | "ok";

const EXPIRY_CLASS: Record<ExpiryTone, string> = {
  expired: "text-red-400",
  soon: "text-amber-400",
  ok: "text-muted-foreground",
};

function expiryInfo(date?: string): { label: string; tone: ExpiryTone } | null {
  if (!date) return null;
  const end = new Date(`${date}T23:59:59`).getTime();
  if (Number.isNaN(end)) return null;
  const diff = end - Date.now();
  if (diff < 0) return { label: "منتهي الصلاحية", tone: "expired" };
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return { label: "ينتهي اليوم", tone: "soon" };
  if (days <= 30) return { label: `ينتهي بعد ${days} يوم`, tone: "soon" };
  return { label: `ينتهي ${date}`, tone: "ok" };
}

export default function SellProductsPage({ categories, onOpenSales }: SellProductsPageProps) {
  const { items, addItem, updateItemQty, removeItem, total, itemCount } = useCart();
  const { settings } = useSettings();
  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const cartQty = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(`${item.productId}:${item.variantId ?? ""}`, item.qty);
    }
    return map;
  }, [items]);

  const products = useMemo(() => {
    let list: Product[] = selectedCatId
      ? categories.find((cat) => cat.id === selectedCatId)?.items || []
      : categories.flatMap((cat) => cat.items);
    const term = searchTerm.trim().toLowerCase();
    if (term) {
      list = list.filter(
        (product) =>
          product.name.toLowerCase().includes(term) ||
          product.barcode?.includes(term) ||
          (product.variants ?? []).some(
            (variant) => variant.name.toLowerCase().includes(term) || variant.barcode?.includes(term),
          ),
      );
    }
    return list;
  }, [categories, selectedCatId, searchTerm]);

  const addProduct = (product: Product) => {
    if (product.stock <= 0 && !allowZeroStock) return;
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
    });
  };

  const addVariant = (product: Product, variant: ProductVariant) => {
    if (variant.stock <= 0 && !allowZeroStock) return;
    addItem({
      productId: product.id,
      variantId: variant.id,
      name: `${product.name} — ${variant.name}`,
      price: variant.price,
      cost: variant.cost,
      qty: 1,
      barcode: variant.barcode,
    });
  };

  const removeOneVariant = (product: Product, variant: ProductVariant) => {
    const qty = cartQty.get(`${product.id}:${variant.id}`) ?? 0;
    if (qty <= 1) removeItem(product.id, variant.id);
    else updateItemQty(product.id, qty - 1, variant.id);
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
              const variants = product.variants ?? [];
              const hasVariants = variants.length > 0;
              const stock = hasVariants ? variants.reduce((sum, v) => sum + v.stock, 0) : product.stock;
              const isOutOfStock = hasVariants ? variants.every((v) => v.stock === 0) : product.stock === 0;
              const disabledByStock = isOutOfStock && !allowZeroStock;
              const isLowStock = !isOutOfStock && stock <= product.stockAlert;
              const expiry = expiryInfo(product.expiryDate);
              const expanded = hasVariants && expandedId === product.id;
              const inCart = hasVariants
                ? variants.reduce((sum, v) => sum + (cartQty.get(`${product.id}:${v.id}`) ?? 0), 0)
                : (cartQty.get(`${product.id}:`) ?? 0);
              const prices = variants.map((v) => v.price);
              const minPrice = hasVariants ? Math.min(...prices) : product.price;
              const maxPrice = hasVariants ? Math.max(...prices) : product.price;

              return (
                <Fragment key={product.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasVariants) setExpandedId(expanded ? null : product.id);
                      else addProduct(product);
                    }}
                    disabled={disabledByStock}
                    className={`glass-card relative flex flex-col gap-1 rounded-xl p-3 text-right transition-all duration-150 active:scale-95 ${
                      disabledByStock
                        ? "cursor-not-allowed border-red-500/20 opacity-50"
                        : expanded
                          ? "border-gold/60"
                          : isOutOfStock
                            ? "border-amber-500/30 hover:border-gold/40"
                            : "hover:border-gold/40"
                    }`}
                  >
                    {isLowStock && (
                      <span className="absolute left-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    )}
                    {isOutOfStock && <span className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />}
                    {inCart > 0 && (
                      <span className="numeric absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-black">
                        {inCart}
                      </span>
                    )}
                    {product.imageUrl && (
                      <div className="mb-1 aspect-square w-full overflow-hidden rounded-lg">
                        <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                      </div>
                    )}
                    <p className="line-clamp-2 text-xs font-semibold leading-tight text-ivory">{product.name}</p>
                    <p className="numeric text-base font-bold leading-none text-gold">
                      {minPrice !== maxPrice ? `من ${minPrice.toFixed(2)}` : minPrice.toFixed(2)}
                      <span className="mr-0.5 text-[9px] font-normal text-gold/70">{settings.currency}</span>
                    </p>
                    <div className="flex items-center justify-between">
                      <span
                        className={`numeric text-[9px] font-medium ${
                          isOutOfStock ? "text-red-400" : isLowStock ? "text-amber-400" : "text-muted-foreground"
                        }`}
                      >
                        {isOutOfStock ? "نفذ" : `${stock}`}
                      </span>
                      {hasVariants && (
                        <span className="flex items-center gap-0.5 text-[9px] text-gold">
                          {variants.length} خيارات
                          <ChevronDown size={10} className={expanded ? "rotate-180" : ""} />
                        </span>
                      )}
                    </div>
                    {expiry && <span className={`text-[9px] ${EXPIRY_CLASS[expiry.tone]}`}>{expiry.label}</span>}
                  </button>

                  {expanded && (
                    <div className="glass-card col-span-full animate-slide-up space-y-1.5 rounded-xl border border-gold/25 p-2">
                      {variants.map((variant) => {
                        const qty = cartQty.get(`${product.id}:${variant.id}`) ?? 0;
                        const variantOut = variant.stock === 0;
                        const variantDisabled = variantOut && !allowZeroStock;
                        const variantLow = !variantOut && variant.stock <= (variant.stockAlert ?? product.stockAlert);
                        const variantExpiry = expiryInfo(variant.expiryDate);
                        return (
                          <div
                            key={variant.id}
                            className={`flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2 ${
                              variantDisabled ? "opacity-50" : ""
                            }`}
                          >
                            {variant.imageUrl && (
                              <img
                                src={variant.imageUrl}
                                alt={variant.name}
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-ivory">{variant.name}</p>
                              <p className="numeric text-[11px] font-bold text-gold">
                                {variant.price.toFixed(2)} {settings.currency}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9px]">
                                <span
                                  className={`numeric ${
                                    variantOut
                                      ? "text-red-400"
                                      : variantLow
                                        ? "text-amber-400"
                                        : "text-muted-foreground"
                                  }`}
                                >
                                  {variantOut ? "نفذ" : `المخزون: ${variant.stock}`}
                                </span>
                                {variantExpiry && (
                                  <span className={EXPIRY_CLASS[variantExpiry.tone]}>{variantExpiry.label}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => removeOneVariant(product, variant)}
                                disabled={qty === 0}
                                aria-label={`تقليل ${variant.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-ivory transition disabled:opacity-30"
                              >
                                <Minus size={14} />
                              </button>
                              <span className="numeric w-6 text-center text-sm font-bold text-ivory">{qty}</span>
                              <button
                                type="button"
                                onClick={() => addVariant(product, variant)}
                                disabled={variantDisabled}
                                aria-label={`زيادة ${variant.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold transition disabled:opacity-30"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Fragment>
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
