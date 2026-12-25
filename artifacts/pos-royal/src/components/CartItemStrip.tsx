import { useState, useRef, useEffect } from "react";
import { X, Check, Edit2 } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import { getCartItemTotal, type CartItem } from "../types";

interface CartItemStripProps {
  item: CartItem;
  onMakePricePermanent?: (item: CartItem, newPrice: number) => void;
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

export default function CartItemStrip({ item, onMakePricePermanent }: CartItemStripProps) {
  const { updateItem, removeItem } = useCart();
  const { settings } = useSettings();
  const isWeighted = Boolean(item.isWeighted);

  // ✅ مقياس حجم الخط المطبق من الإعدادات
  const baseFont = settings.fontSize || 14;
  const scale = Math.max(0.8, Math.min(1.6, baseFont / 14));
  const px = (v: number) => `${(v * scale).toFixed(1)}px`;

  const [editing, setEditing] = useState(false);
  const [editQty, setEditQty] = useState(String(item.qty));
  const [editPrice, setEditPrice] = useState(String(item.price));
  const [editTotal, setEditTotal] = useState(getCartItemTotal(item).toFixed(2));
  const [calcMode, setCalcMode] = useState<"qty" | "total">(
    item.totalOverride !== undefined ? "total" : "qty"
  );
  const [permanent, setPermanent] = useState(false);

  // ===== حالة الضغط المطول للحذف المباشر =====
  const [pressing, setPressing] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      clearLongPressTimer();
    },
    []
  );

  const openEditor = () => {
    const itemTotal = getCartItemTotal(item);
    setEditQty(toLatinDigits(String(item.qty)));
    setEditPrice(toLatinDigits(String(item.price)));
    setEditTotal(toLatinDigits(itemTotal.toFixed(2)));
    setCalcMode(item.totalOverride !== undefined ? "total" : "qty");
    setPermanent(false);
    setEditing(true);
  };

  const switchMode = (mode: "qty" | "total") => {
    setCalcMode(mode);
    const priceNum = parseFloat(cleanDecimal(editPrice)) || 0;
    if (mode === "qty") {
      const qtyNum = parseFloat(cleanDecimal(editQty)) || 0;
      setEditTotal(toLatinDigits((qtyNum * priceNum).toFixed(2)));
    } else {
      const totalNum = parseFloat(cleanDecimal(editTotal)) || 0;
      if (priceNum > 0) {
        setEditQty(toLatinDigits(String(roundQty(totalNum / priceNum))));
      }
    }
  };

  const handleQtyChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setEditQty(cleaned);
    setCalcMode("qty");
    const qtyNum = parseFloat(cleaned) || 0;
    const priceNum = parseFloat(cleanDecimal(editPrice)) || 0;
    setEditTotal(toLatinDigits((qtyNum * priceNum).toFixed(2)));
  };

  const handleTotalChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setEditTotal(cleaned);
    setCalcMode("total");
    const totalNum = parseFloat(cleaned) || 0;
    const priceNum = parseFloat(cleanDecimal(editPrice)) || 0;
    if (priceNum > 0) {
      setEditQty(toLatinDigits(String(roundQty(totalNum / priceNum))));
    }
  };

  const handlePriceChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setEditPrice(cleaned);
    const priceNum = parseFloat(cleaned) || 0;
    if (!isWeighted) return;

    if (calcMode === "total") {
      const totalNum = parseFloat(cleanDecimal(editTotal)) || 0;
      if (priceNum > 0) {
        setEditQty(toLatinDigits(String(roundQty(totalNum / priceNum))));
      }
    } else {
      const qtyNum = parseFloat(cleanDecimal(editQty)) || 0;
      setEditTotal(toLatinDigits((qtyNum * priceNum).toFixed(2)));
    }
  };

  const handleSaveEdit = () => {
    const newPrice = parseFloat(cleanDecimal(editPrice)) || 0;
    const newQty = isWeighted
      ? roundQty(parseFloat(cleanDecimal(editQty)) || 0)
      : Math.max(0, parseInt(cleanDecimal(editQty), 10) || 0);

    let totalOverride: number | undefined = undefined;
    if (isWeighted && calcMode === "total") {
      const totalNum = parseFloat(cleanDecimal(editTotal)) || 0;
      if (totalNum > 0) totalOverride = roundMoney(totalNum);
    }

    if (newQty > 0) {
      updateItem(
        item.productId,
        { qty: newQty, price: newPrice, totalOverride },
        item.variantId
      );
      if (permanent && newPrice > 0) onMakePricePermanent?.(item, newPrice);
    } else {
      removeItem(item.productId, item.variantId);
    }
    setPermanent(false);
    setEditing(false);
  };

  if (editing) {
    return (
      <div
        className="glass-card rounded-lg p-2.5 border border-gold/30 animate-slide-up"
        style={{ fontSize: px(12) }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="font-medium text-ivory truncate" style={{ fontSize: px(12) }}>
              {item.name}
            </span>
            {isWeighted && (
              <span
                className="shrink-0 rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-gold"
                style={{ fontSize: px(9) }}
              >
                ميزان
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="p-1 text-muted-foreground"
            aria-label="إغلاق تعديل العنصر"
          >
            <X size={14} />
          </button>
        </div>

        {isWeighted && (
          <div className="grid grid-cols-2 gap-1 mb-2 p-0.5 rounded-lg bg-black/30 border border-gold/15">
            <button
              type="button"
              onClick={() => switchMode("qty")}
              className={`py-1 rounded-md font-bold transition ${
                calcMode === "qty"
                  ? "gold-gradient text-black"
                  : "text-muted-foreground hover:text-ivory"
              }`}
              style={{ fontSize: px(10) }}
            >
              إدخال بالوزن (كمية ← إجمالي)
            </button>
            <button
              type="button"
              onClick={() => switchMode("total")}
              className={`py-1 rounded-md font-bold transition ${
                calcMode === "total"
                  ? "gold-gradient text-black"
                  : "text-muted-foreground hover:text-ivory"
              }`}
              style={{ fontSize: px(10) }}
            >
              إدخال بالإجمالي (إجمالي ← وزن)
            </button>
          </div>
        )}

        <div className={`grid ${isWeighted ? "grid-cols-3" : "grid-cols-2"} gap-2 items-end`}>
          <div className="min-w-0">
            <label
              className="text-muted-foreground block mb-0.5"
              style={{ fontSize: px(9) }}
            >
              {isWeighted ? "الوزن (كغ)" : "الكمية"}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={editQty}
              onChange={(e) => handleQtyChange(e.target.value)}
              className={`w-full bg-white/5 border rounded px-2 py-1.5 text-ivory numeric focus:outline-none ${
                isWeighted && calcMode === "qty"
                  ? "border-gold/60 ring-1 ring-gold/30"
                  : "border-gold/20"
              }`}
              style={{ fontSize: px(12) }}
              dir="ltr"
              autoFocus={!isWeighted || calcMode === "qty"}
            />
          </div>

          {isWeighted && (
            <div className="min-w-0">
              <label className="text-gold block mb-0.5" style={{ fontSize: px(9) }}>
                الإجمالي ({settings.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={editTotal}
                onChange={(e) => handleTotalChange(e.target.value)}
                className={`w-full bg-gold/10 border rounded px-2 py-1.5 font-bold text-gold numeric focus:outline-none ${
                  calcMode === "total"
                    ? "border-gold/60 ring-1 ring-gold/30"
                    : "border-gold/35"
                }`}
                style={{ fontSize: px(12) }}
                dir="ltr"
                autoFocus={calcMode === "total"}
              />
            </div>
          )}

          <div className="min-w-0 flex items-end gap-1">
            <div className="flex-1 min-w-0">
              <label
                className="text-muted-foreground block mb-0.5"
                style={{ fontSize: px(9) }}
              >
                {isWeighted ? "سعر الكغ" : "السعر"}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={editPrice}
                onChange={(e) => handlePriceChange(e.target.value)}
                className="w-full bg-white/5 border border-gold/20 rounded px-2 py-1.5 text-ivory numeric focus:outline-none focus:border-gold/40"
                style={{ fontSize: px(12) }}
                dir="ltr"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveEdit}
              aria-label="تأكيد التعديل"
              className="p-1.5 rounded-lg gold-gradient text-black shrink-0"
            >
              <Check size={14} />
            </button>
          </div>
        </div>

        {onMakePricePermanent && (
          <label
            className="mt-2 flex items-center gap-2 text-muted-foreground"
            style={{ fontSize: px(10) }}
          >
            <input
              type="checkbox"
              checked={permanent}
              onChange={(e) => setPermanent(true)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            حفظ هذا السعر كسعر دائم للمنتج
          </label>
        )}
      </div>
    );
  }

  const itemTotal = getCartItemTotal(item);

  return (
    <button
      type="button"
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        openEditor();
      }}
      title="اضغط للتعديل · اضغط مطولاً للحذف المباشر"
      aria-label={`${item.name}. اضغط للتعديل أو اضغط مطولاً للحذف المباشر`}
      style={{ touchAction: "manipulation", userSelect: "none", fontSize: px(12) }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        pointerOriginRef.current = { x: event.clientX, y: event.clientY };
        suppressClickRef.current = false;
        clearLongPressTimer();
        setPressing(true);
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          suppressClickRef.current = true;
          setPressing(false);
          try {
            if (typeof navigator.vibrate === "function") {
              navigator.vibrate([15, 25, 15]);
            }
          } catch {
            // ignore vibration errors
          }
          removeItem(item.productId, item.variantId);
        }, 500);
      }}
      onPointerMove={(event) => {
        const origin = pointerOriginRef.current;
        if (
          origin &&
          (Math.abs(event.clientX - origin.x) > 12 ||
            Math.abs(event.clientY - origin.y) > 12)
        ) {
          clearLongPressTimer();
          setPressing(false);
        }
      }}
      onPointerUp={() => {
        clearLongPressTimer();
        setPressing(false);
        pointerOriginRef.current = null;
      }}
      onPointerCancel={() => {
        clearLongPressTimer();
        setPressing(false);
        pointerOriginRef.current = null;
      }}
      onPointerLeave={() => {
        clearLongPressTimer();
        setPressing(false);
        pointerOriginRef.current = null;
      }}
      onContextMenu={(event) => event.preventDefault()}
      className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 transition-colors group text-right ${
        pressing
          ? "bg-red-500/15 ring-1 ring-red-500/40"
          : "bg-white/3 hover:bg-white/5"
      }`}
    >
      <div className="flex-1 min-w-0 flex items-center gap-1.5">
        <span className="text-ivory truncate" style={{ fontSize: px(12) }}>
          {item.name}
        </span>
        {isWeighted && (
          <span
            className="shrink-0 rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-gold"
            style={{ fontSize: px(9) }}
          >
            ميزان
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span
          className="text-muted-foreground numeric"
          dir="ltr"
          style={{ fontSize: px(10) }}
        >
          {isWeighted ? `${roundQty(item.qty)} كغ` : item.qty} × {item.price.toFixed(2)}
        </span>
        <span
          className="font-bold text-gold numeric min-w-[50px] text-left"
          dir="ltr"
          style={{ fontSize: px(12) }}
        >
          {itemTotal.toFixed(2)}
        </span>
        <Edit2
          size={10}
          className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity"
        />
      </div>
    </button>
  );
}
