import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Layers,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import { getActiveBranchId, getReceipts } from "../services/localDB";
import type { CatalogCategory, Product, ProductVariant } from "../types";

const BEST_SELLERS = "__virtual_best_sellers__";

interface SellProductsPageProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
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

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function cleanDecimal(raw: string): string {
  const latin = toLatinDigits(raw)
    .replace(/[\u066b\u060c,]/g, ".")
    .replace(/[^0-9.]/g, "");
  const [head, ...rest] = latin.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : head;
}

function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

interface WeightedTarget {
  productId: string;
  variantId?: string;
  name: string;
  price: number;
  cost: number;
  barcode?: string;
}

export default function SellProductsPage({
  categories,
  onCategoriesChange,
  onOpenSales,
}: SellProductsPageProps) {
  const { items, addItem, updateItemQty, removeItem, total, itemCount } = useCart();
  const { settings } = useSettings();
  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [weightedTarget, setWeightedTarget] = useState<WeightedTarget | null>(null);

  // ===== الأكثر مبيعاً =====
  const [salesCounts, setSalesCounts] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    const branchId = getActiveBranchId();
    if (!branchId) {
      setSalesCounts(new Map());
      return;
    }
    const receipts = getReceipts(branchId);
    const counts = new Map<string, number>();
    for (const r of receipts) {
      for (const item of r.items) {
        const key = item.variantId ? `${item.productId}:${item.variantId}` : item.productId;
        counts.set(key, (counts.get(key) || 0) + item.qty);
      }
    }
    setSalesCounts(counts);
  }, []);

  // ===== إعادة ترتيب الفئات بالسحب المطول =====
  const [draggingCatId, setDraggingCatId] = useState<string | null>(null);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);
  const [ghostLabel, setGhostLabel] = useState<string>("");
  const tabRefsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<{
    catId: string;
    startX: number;
    startY: number;
    active: boolean;
    timer: number | null;
    lastSwapTarget: string | null;
    rects: Map<string, DOMRect>;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;

  const snapshotRects = () => {
    const rects = new Map<string, DOMRect>();
    tabRefsRef.current.forEach((el, id) => {
      if (el) rects.set(id, el.getBoundingClientRect());
    });
    return rects;
  };

  const activateDrag = (cat: CatalogCategory, x: number, y: number) => {
    if (!dragRef.current || dragRef.current.catId !== cat.id) return;
    dragRef.current.active = true;
    dragRef.current.rects = snapshotRects();
    setDraggingCatId(cat.id);
    setGhostLabel(`${cat.icon ? `${cat.icon} ` : ""}${cat.name}`);
    setGhostPos({ x, y });
    suppressClickRef.current = true;
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(20);
    } catch {}
  };

  const handleDragMove = (x: number, y: number) => {
    const state = dragRef.current;
    if (!state || !state.active) return;
    setGhostPos({ x, y });

    let targetId: string | null = null;
    state.rects.forEach((rect, id) => {
      if (id === state.catId) return;
      if (
        x >= rect.left - 10 &&
        x <= rect.right + 10 &&
        y >= rect.top - 10 &&
        y <= rect.bottom + 10
      ) {
        targetId = id;
      }
    });

    if (targetId && targetId !== state.lastSwapTarget) {
      const current = categoriesRef.current;
      const fromIdx = current.findIndex((c) => c.id === state.catId);
      const toIdx = current.findIndex((c) => c.id === targetId);
      if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
        const next = [...current];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        onCategoriesChange(next);
        state.lastSwapTarget = targetId;
        state.rects = snapshotRects();
      }
    }
  };

  const finishDrag = () => {
    const state = dragRef.current;
    if (state?.timer != null) {
      window.clearTimeout(state.timer);
    }
    dragRef.current = null;
    setDraggingCatId(null);
    setGhostPos(null);
    setGhostLabel("");
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 250);
  };

  const handlePointerDown = (
    cat: CatalogCategory,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;

    const timer = window.setTimeout(() => {
      activateDrag(cat, startX, startY);
    }, 350);

    dragRef.current = {
      catId: cat.id,
      startX,
      startY,
      active: false,
      timer,
      lastSwapTarget: null,
      rects: new Map(),
    };

    const onMove = (ev: PointerEvent) => {
      const state = dragRef.current;
      if (!state || state.catId !== cat.id) return;

      if (!state.active) {
        const dx = Math.abs(ev.clientX - startX);
        const dy = Math.abs(ev.clientY - startY);
        if (dx > 10 || dy > 10) {
          if (state.timer !== null) {
            window.clearTimeout(state.timer);
            state.timer = null;
          }
          return;
        }
        return;
      }

      ev.preventDefault();
      handleDragMove(ev.clientX, ev.clientY);
    };

    const onUp = () => {
      finishDrag();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // ✅ دعم اللمس (لمتصفحات الهاتف التي قد تتعارض مع Pointer Events)
  const handleTouchStart = (
    cat: CatalogCategory,
    e: React.TouchEvent<HTMLButtonElement>,
  ) => {
    const touch = e.touches[0];
    if (!touch) return;
    const startX = touch.clientX;
    const startY = touch.clientY;

    const timer = window.setTimeout(() => {
      activateDrag(cat, startX, startY);
    }, 350);

    dragRef.current = {
      catId: cat.id,
      startX,
      startY,
      active: false,
      timer,
      lastSwapTarget: null,
      rects: new Map(),
    };

    const onMove = (ev: TouchEvent) => {
      const state = dragRef.current;
      if (!state || state.catId !== cat.id) return;
      const t = ev.touches[0];
      if (!t) return;

      if (!state.active) {
        const dx = Math.abs(t.clientX - startX);
        const dy = Math.abs(t.clientY - startY);
        if (dx > 10 || dy > 10) {
          if (state.timer !== null) {
            window.clearTimeout(state.timer);
            state.timer = null;
          }
        }
        return;
      }

      ev.preventDefault();
      handleDragMove(t.clientX, t.clientY);
    };

    const onEnd = () => {
      finishDrag();
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };

    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
  };

  const cartQty = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(`${item.productId}:${item.variantId ?? ""}`, item.qty);
    }
    return map;
  }, [items]);

  const productSoldCount = (p: Product): number => {
    let total = 0;
    total += salesCounts.get(p.id) || 0;
    for (const v of p.variants ?? []) {
      total += salesCounts.get(`${p.id}:${v.id}`) || 0;
    }
    return total;
  };

  const products = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const matchTerm = (product: Product): boolean => {
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        Boolean(product.barcode?.includes(term)) ||
        (product.variants ?? []).some(
          (variant) =>
            variant.name.toLowerCase().includes(term) ||
            Boolean(variant.barcode?.includes(term)),
        )
      );
    };

    if (selectedCatId === BEST_SELLERS) {
      const list = categories.flatMap((cat) => cat.items).filter(matchTerm);
      return [...list].sort((a, b) => {
        const diff = productSoldCount(b) - productSoldCount(a);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, "ar");
      });
    }

    let list: Product[] = selectedCatId
      ? categories.find((cat) => cat.id === selectedCatId)?.items || []
      : categories.flatMap((cat) => cat.items);
    if (term) {
      list = list.filter(matchTerm);
    }
    return list;
  }, [categories, selectedCatId, searchTerm, salesCounts]);

  const canSellProduct = (product: Product): boolean => {
    if (product.stock > 0 || allowZeroStock) return true;
    window.alert(
      `المخزون صفر للمادة "${product.name}". فعّل خيار السماح بالبيع عند نفاد المخزون من الإعدادات.`,
    );
    return false;
  };

  const addProduct = (product: Product) => {
    if (product.stock <= 0 && !allowZeroStock) return;
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
      isWeighted: Boolean(product.isWeighted),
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
      isWeighted: Boolean(variant.isWeighted ?? product.isWeighted),
    });
  };

  const removeOneVariant = (product: Product, variant: ProductVariant) => {
    const key = `${product.id}:${variant.id}`;
    const qty = cartQty.get(key) ?? 0;
    const isWeighted = Boolean(variant.isWeighted ?? product.isWeighted);
    const step = isWeighted ? 0.25 : 1;
    if (qty <= step) removeItem(product.id, variant.id);
    else updateItemQty(product.id, roundQty(qty - step), variant.id);
  };

  const handleWeightedConfirm = (data: { qty: number; price: number; totalOverride?: number }) => {
    if (!weightedTarget) return;
    addItem({
      productId: weightedTarget.productId,
      variantId: weightedTarget.variantId,
      name: weightedTarget.name,
      price: data.price,
      cost: weightedTarget.cost,
      qty: data.qty,
      barcode: weightedTarget.barcode,
      isWeighted: true,
      totalOverride: data.totalOverride,
    });
    setWeightedTarget(null);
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

      <div
        className="flex gap-2 overflow-x-auto px-4 py-2"
        style={{ scrollbarWidth: "none", position: "relative" }}
      >
        {/* الأكثر مبيعاً */}
        <button
          type="button"
          onClick={() => setSelectedCatId(BEST_SELLERS)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1 ${
            selectedCatId === BEST_SELLERS
              ? "gold-gradient text-black"
              : "border border-gold/25 bg-gold/10 text-gold"
          }`}
        >
          <TrendingUp size={12} />
          الأكثر مبيعاً
        </button>

        {/* الفئات القابلة للسحب */}
        {categories.map((cat) => {
          const isDragging = draggingCatId === cat.id;
          return (
            <div
              key={cat.id}
              ref={(el) => {
                if (el) tabRefsRef.current.set(cat.id, el);
                else tabRefsRef.current.delete(cat.id);
              }}
              className="shrink-0 flex items-center"
            >
              <button
                type="button"
                onClick={(e) => {
                  if (suppressClickRef.current) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                  }
                  setSelectedCatId(cat.id);
                }}
                onPointerDown={(e) => handlePointerDown(cat, e)}
                onTouchStart={(e) => handleTouchStart(cat, e)}
                style={{ touchAction: "manipulation" }}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all flex items-center gap-1 select-none ${
                  selectedCatId === cat.id
                    ? "gold-gradient text-black"
                    : "border border-white/10 bg-white/5 text-muted-foreground"
                } ${
                  isDragging
                    ? "ring-2 ring-gold shadow-[0_0_14px_rgba(212,175,55,0.55)] scale-110 z-10 relative opacity-80"
                    : ""
                }`}
              >
                {cat.isFavorite && (
                  <Star
                    size={11}
                    className={selectedCatId === cat.id ? "fill-black text-black" : "fill-gold text-gold"}
                  />
                )}
                <span>
                  {cat.icon} {cat.name}
                </span>
              </button>
            </div>
          );
        })}

        {/* الكل */}
        <button
          type="button"
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
            selectedCatId === null
              ? "gold-gradient text-black"
              : "border border-white/10 bg-white/5 text-muted-foreground"
          }`}
        >
          الكل
        </button>

        {/* نسخة عائمة أثناء السحب */}
        {draggingCatId && ghostPos && (
          <div
            className="fixed z-[999] pointer-events-none rounded-lg border border-gold/60 bg-[#11110f]/95 px-3 py-1.5 text-xs font-bold text-gold shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
            style={{
              left: ghostPos.x,
              top: ghostPos.y,
              transform: "translate(-50%, -130%)",
              direction: "rtl",
            }}
          >
            {ghostLabel}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {products.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">
              {selectedCatId === BEST_SELLERS ? "لا توجد مبيعات مسجلة بعد" : "لا توجد منتجات"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {products.map((product) => {
              const variants = product.variants ?? [];
              const hasVariants = variants.length > 0;
              const productIsWeighted = Boolean(
                product.isWeighted || variants.some((v) => v.isWeighted),
              );
              const stock = hasVariants
                ? variants.reduce((sum, v) => sum + v.stock, 0)
                : product.stock;
              const isOutOfStock = hasVariants
                ? variants.every((v) => v.stock === 0)
                : product.stock === 0;
              const disabledByStock = isOutOfStock && !allowZeroStock;
              const isLowStock = !isOutOfStock && stock <= product.stockAlert;
              const expiry = expiryInfo(product.expiryDate);
              const expanded = hasVariants && expandedId === product.id;
              const inCart = hasVariants
                ? variants.reduce(
                    (sum, v) => sum + (cartQty.get(`${product.id}:${v.id}`) ?? 0),
                    0,
                  )
                : cartQty.get(`${product.id}:`) ?? 0;
              const prices = variants.map((v) => v.price);
              const minPrice = hasVariants ? Math.min(...prices) : product.price;
              const maxPrice = hasVariants ? Math.max(...prices) : product.price;

              return (
                <Fragment key={product.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasVariants) {
                        setExpandedId(expanded ? null : product.id);
                      } else if (product.isWeighted) {
                        if (!canSellProduct(product)) return;
                        setWeightedTarget({
                          productId: product.id,
                          name: product.name,
                          price: product.price,
                          cost: product.cost,
                          barcode: product.barcode,
                        });
                      } else {
                        addProduct(product);
                      }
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
                    {isOutOfStock && (
                      <span className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
                    )}
                    {inCart > 0 && (
                      <span className="numeric absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-black">
                        {roundQty(inCart)}
                      </span>
                    )}
                    {product.imageUrl && (
                      <div className="mb-1 aspect-square w-full overflow-hidden rounded-lg">
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <p className="line-clamp-2 text-xs font-semibold leading-tight text-ivory">
                      {product.name}
                    </p>
                    {!hasVariants && product.isWeighted && (
                      <span className="w-fit rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold">
                        ميزان
                      </span>
                    )}
                    {hasVariants && productIsWeighted && (
                      <span className="w-fit rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold">
                        يحتوي ميزان
                      </span>
                    )}
                    <p className="numeric text-base font-bold leading-none text-gold">
                      {minPrice !== maxPrice ? `من ${minPrice.toFixed(2)}` : minPrice.toFixed(2)}
                      <span className="mr-0.5 text-[9px] font-normal text-gold/70">
                        {settings.currency}
                      </span>
                    </p>
                    <div className="flex items-center justify-between">
                      <span
                        className={`numeric text-[9px] font-medium ${
                          isOutOfStock
                            ? "text-red-400"
                            : isLowStock
                              ? "text-amber-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {isOutOfStock
                          ? "نفذ"
                          : `${productIsWeighted ? roundQty(stock) : stock}`}
                      </span>
                      {hasVariants && (
                        <span className="flex items-center gap-0.5 text-[9px] text-gold">
                          {variants.length} خيارات
                          <ChevronDown size={10} className={expanded ? "rotate-180" : ""} />
                        </span>
                      )}
                    </div>
                    {expiry && (
                      <span className={`text-[9px] ${EXPIRY_CLASS[expiry.tone]}`}>
                        {expiry.label}
                      </span>
                    )}
                  </button>

                  {expanded && (
                    <div className="glass-card col-span-full animate-slide-up space-y-1.5 rounded-xl border border-gold/25 p-2">
                      {variants.map((variant) => {
                        const qty = cartQty.get(`${product.id}:${variant.id}`) ?? 0;
                        const variantOut = variant.stock === 0;
                        const variantDisabled = variantOut && !allowZeroStock;
                        const variantLow =
                          !variantOut &&
                          variant.stock <= (variant.stockAlert ?? product.stockAlert);
                        const variantExpiry = expiryInfo(variant.expiryDate);
                        const variantIsWeighted = Boolean(
                          variant.isWeighted ?? product.isWeighted,
                        );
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
                              <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-ivory">
                                {variant.name}
                                {variantIsWeighted && (
                                  <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold">
                                    ميزان
                                  </span>
                                )}
                              </p>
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
                                  {variantOut
                                    ? "نفذ"
                                    : `المخزون: ${
                                        variantIsWeighted ? roundQty(variant.stock) : variant.stock
                                      }`}
                                </span>
                                {variantExpiry && (
                                  <span className={EXPIRY_CLASS[variantExpiry.tone]}>
                                    {variantExpiry.label}
                                  </span>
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
                              <span className="numeric w-10 text-center text-xs font-bold text-ivory">
                                {variantIsWeighted ? `${roundQty(qty)} كغ` : qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (variantDisabled) return;
                                  if (variantIsWeighted) {
                                    setWeightedTarget({
                                      productId: product.id,
                                      variantId: variant.id,
                                      name: `${product.name} — ${variant.name}`,
                                      price: variant.price,
                                      cost: variant.cost,
                                      barcode: variant.barcode,
                                    });
                                  } else {
                                    addVariant(product, variant);
                                  }
                                }}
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

      {weightedTarget && (
        <WeightEntryModal
          productName={weightedTarget.name}
          unitPrice={weightedTarget.price}
          currency={settings.currency}
          onConfirm={handleWeightedConfirm}
          onClose={() => setWeightedTarget(null)}
        />
      )}
    </div>
  );
}

function WeightEntryModal({
  productName,
  unitPrice,
  currency,
  onConfirm,
  onClose,
}: {
  productName: string;
  unitPrice: number;
  currency: string;
  onConfirm: (data: { qty: number; price: number; totalOverride?: number }) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"qty" | "total">("total");
  const [priceInput, setPriceInput] = useState(toLatinDigits(String(unitPrice)));
  const [qtyInput, setQtyInput] = useState("");
  const [totalInput, setTotalInput] = useState("");

  const priceNum = parseFloat(cleanDecimal(priceInput)) || 0;
  const qtyNum = parseFloat(cleanDecimal(qtyInput)) || 0;
  const totalNum = parseFloat(cleanDecimal(totalInput)) || 0;

  const switchMode = (nextMode: "qty" | "total") => {
    setMode(nextMode);
    if (nextMode === "qty") {
      if (qtyInput.trim() && priceNum > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput(toLatinDigits((q * priceNum).toFixed(2)));
      } else {
        setTotalInput("");
      }
    } else {
      if (totalInput.trim() && priceNum > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(toLatinDigits(String(roundQty(t / priceNum))));
      } else {
        setQtyInput("");
      }
    }
  };

  const handleQtyChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setQtyInput(cleaned);
    setMode("qty");
    if (cleaned.trim() && priceNum > 0) {
      const q = parseFloat(cleaned) || 0;
      setTotalInput(toLatinDigits((q * priceNum).toFixed(2)));
    } else {
      setTotalInput("");
    }
  };

  const handleTotalChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setTotalInput(cleaned);
    setMode("total");
    if (cleaned.trim() && priceNum > 0) {
      const t = parseFloat(cleaned) || 0;
      setQtyInput(toLatinDigits(String(roundQty(t / priceNum))));
    } else {
      setQtyInput("");
    }
  };

  const handlePriceChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setPriceInput(cleaned);
    const p = parseFloat(cleaned) || 0;
    if (mode === "total") {
      if (totalInput.trim() && p > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(toLatinDigits(String(roundQty(t / p))));
      } else {
        setQtyInput("");
      }
    } else {
      if (qtyInput.trim() && p > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput(toLatinDigits((q * p).toFixed(2)));
      } else {
        setTotalInput("");
      }
    }
  };

  const canSubmit =
    priceNum > 0 && (mode === "qty" ? qtyNum > 0 : totalNum > 0);

  const confirm = () => {
    if (priceNum <= 0) return;

    if (mode === "total") {
      const enteredTotal = Math.max(0, totalNum);
      const computedQty = roundQty(enteredTotal / priceNum);
      if (computedQty <= 0) return;
      onConfirm({
        qty: computedQty,
        price: priceNum,
        totalOverride: roundMoney(enteredTotal),
      });
    } else {
      const enteredQty = roundQty(qtyNum);
      if (enteredQty <= 0) return;
      onConfirm({
        qty: enteredQty,
        price: priceNum,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-4"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-muted-foreground">إضافة مادة بالوزن / ميزان</p>
            <h3 className="text-base font-bold gold-text">{productName}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button
            type="button"
            onClick={() => switchMode("total")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "total"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالسعر الإجمالي
          </button>
          <button
            type="button"
            onClick={() => switchMode("qty")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "qty"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالوزن (كغ)
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              سعر الكيلو ({currency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={priceInput}
              onChange={(e) => handlePriceChange(e.target.value)}
              className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
              dir="ltr"
            />
          </div>

          {mode === "total" ? (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">
                  السعر الإجمالي ({currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={totalInput}
                  onChange={(e) => handleTotalChange(e.target.value)}
                  placeholder="0.00"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">الوزن المحسوب</span>
                <span className="text-base font-bold text-gold numeric">
                  {totalInput.trim() && priceNum > 0
                    ? `${roundQty(totalNum / priceNum)} كغ`
                    : "—"}
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">الوزن (كغ)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => handleQtyChange(e.target.value)}
                  placeholder="0.000"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">السعر الإجمالي</span>
                <span className="text-base font-bold text-gold numeric">
                  {qtyInput.trim() && priceNum > 0
                    ? `${(qtyNum * priceNum).toFixed(2)} ${currency}`
                    : `0.00 ${currency}`}
                </span>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={confirm}
          disabled={!canSubmit}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40"
        >
          إضافة إلى الفاتورة
        </button>
      </div>
    </div>
  );
}
