import { useState } from "react";
import { Minus, Plus, X, Check, Edit2 } from "lucide-react";
import { useCart } from "../context/CartContext";
import type { CartItem } from "../types";

interface CartItemStripProps {
  item: CartItem;
  onMakePricePermanent?: (item: CartItem, newPrice: number) => void;
}

export default function CartItemStrip({ item, onMakePricePermanent }: CartItemStripProps) {
  const { updateItemQty, updateItemPrice, removeItem } = useCart();
  const [editing, setEditing] = useState(false);
  const [editQty, setEditQty] = useState(item.qty.toString());
  const [editPrice, setEditPrice] = useState(item.price.toString());
  const [permanent, setPermanent] = useState(false);

  const key = item.variantId || item.productId;

  const handleSaveEdit = () => {
    const newQty = parseInt(editQty) || 0;
    const newPrice = parseFloat(editPrice) || 0;
    if (newQty > 0) {
      updateItemQty(item.productId, newQty, item.variantId);
      updateItemPrice(item.productId, newPrice, item.variantId);
      if (permanent && newPrice > 0) onMakePricePermanent?.(item, newPrice);
    } else {
      removeItem(item.productId, item.variantId);
    }
    setPermanent(false);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="glass-card rounded-lg p-2 border border-gold/30 animate-slide-up">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-ivory truncate flex-1">{item.name}</span>
          <button onClick={() => setEditing(false)} className="p-1 text-muted-foreground">
            <X size={14} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <label className="text-[9px] text-muted-foreground">الكمية</label>
            <input
              type="number"
              value={editQty}
              onChange={(e) => setEditQty(e.target.value)}
              className="w-full bg-white/5 border border-gold/20 rounded px-2 py-1 text-xs text-ivory numeric focus:outline-none focus:border-gold/40"
              dir="ltr"
              autoFocus
            />
          </div>
          <div className="flex-1">
            <label className="text-[9px] text-muted-foreground">السعر</label>
            <input
              type="number"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              className="w-full bg-white/5 border border-gold/20 rounded px-2 py-1 text-xs text-ivory numeric focus:outline-none focus:border-gold/40"
              dir="ltr"
              step="0.01"
            />
          </div>
          <button
            onClick={handleSaveEdit}
            className="self-end p-1.5 rounded-lg gold-gradient text-black"
          >
            <Check size={14} />
          </button>
        </div>
                {onMakePricePermanent && (
          <label className="mt-2 flex items-center gap-2 text-[10px] text-muted-foreground">
            <input
              type="checkbox"
              checked={permanent}
              onChange={(e) => setPermanent(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            حفظ هذا السعر كسعر دائم للمنتج
          </label>
        )}
      </div>
    );
  }

  return (
    <button
      onClick={() => {
        setEditQty(item.qty.toString());
        setEditPrice(item.price.toString());
        setPermanent(false);
        setEditing(true);
      }}
      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 bg-white/3 hover:bg-white/5 transition-colors group text-right"
    >
      <div className="flex-1 min-w-0">
        <span className="text-xs text-ivory truncate block">{item.name}</span>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-[10px] text-muted-foreground numeric">
          {item.qty} x {item.price.toFixed(2)}
        </span>
        <span className="text-xs font-bold text-gold numeric min-w-[50px] text-left">
          {(item.qty * item.price).toFixed(2)}
        </span>
        <Edit2 size={10} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </button>
  );
}
