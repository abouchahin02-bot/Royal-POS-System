import { useState } from "react";
import { X, Plus } from "lucide-react";
import type { Product } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { generateId } from "../services/localDB";

interface QuickAddModalProps {
  barcode: string;
  onSave: (product: Product, saveToCatalog?: boolean) => void;
  onClose: () => void;
}

export default function QuickAddModal({ barcode, onSave, onClose }: QuickAddModalProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [saveToCatalog, setSaveToCatalog] = useState(false);
  const hasBarcode = barcode !== "بدون باركود";

  const handleSave = () => {
    if (!name.trim() || !price) return;
    const product: Product = {
      id: generateId(),
      name: name.trim(),
      barcode,
      price: parseFloat(price) || 0,
      cost: parseFloat(cost) || 0,
      stock: 0,
      stockAlert: 5,
      categoryId: UNCATEGORIZED_ID,
      variants: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
        onSave(product, saveToCatalog);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-sm p-6 animate-slide-up">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold gold-text">إضافة منتج جديد</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground">
            <X size={18} />
          </button>
        </div>

              <div className={hasBarcode ? "mb-3 px-3 py-2 rounded-lg bg-gold/10 border border-gold/20" : "hidden"}>
          <span className="text-[10px] text-muted-foreground">الباركود</span>
          <input
            type="text"
            value={barcode}
            readOnly
            aria-label="الباركود"
            className="mt-1 w-full bg-transparent text-sm font-mono font-medium tracking-wider text-gold focus:outline-none"
            dir="ltr"
          />
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">اسم المنتج</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="أدخل اسم المنتج"
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
              autoFocus
              dir="rtl"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">سعر البيع</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
                step="0.01"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">التكلفة</label>
              <input
                type="number"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0.00"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
                step="0.01"
              />
            </div>
          </div>
        </div>
          <label className="mt-4 flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={saveToCatalog}
              onChange={(e) => setSaveToCatalog(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            إدراج هذا المنتج في إدارة المنتجات
          </label>
        <button
          onClick={handleSave}
          disabled={!name.trim() || !price}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          <Plus size={16} />
          حفظ وإضافة للسلة
        </button>
      </div>
    </div>
  );
}
