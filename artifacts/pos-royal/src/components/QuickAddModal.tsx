import { useState } from "react";
import { X, Plus } from "lucide-react";
import type { Product } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { generateId } from "../services/localDB";
import { useSettings } from "../context/SettingsContext";

interface QuickAddModalProps {
  barcode: string;
  onSave: (product: Product, saveToCatalog?: boolean) => void;
  onClose: () => void;
}

export default function QuickAddModal({ barcode, onSave, onClose }: QuickAddModalProps) {
  const { settings } = useSettings();
  const hasBarcode = barcode !== "بدون باركود";
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [isWeighted, setIsWeighted] = useState(false);
  // معلَّمة تلقائيًا عند وجود باركود (بعد المسح)
  const [saveToCatalog, setSaveToCatalog] = useState(hasBarcode);

  const numericPrice = parseFloat(price) || 0;
  const numericCost = parseFloat(cost) || 0;
  const profit = numericPrice - numericCost;
  const marginPercent = numericPrice > 0 ? (profit / numericPrice) * 100 : 0;
  const isLoss = profit < 0;

  const handleSave = () => {
    if (!name.trim() || !price) return;
    const product: Product = {
      id: generateId(),
      name: name.trim(),
      barcode,
      price: numericPrice,
      cost: numericCost,
      stock: 0,
      stockAlert: 5,
      isWeighted,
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
              <label className="text-xs text-muted-foreground mb-1 block">
                {isWeighted ? "سعر الكيلو / الوحدة" : "سعر البيع"}
              </label>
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

          <div className="flex items-center justify-between rounded-lg border border-gold/20 bg-white/[0.04] px-3 py-2 text-xs">
            <span className="text-muted-foreground">نسبة الربح</span>
            <div className="flex items-center gap-2 numeric" dir="ltr">
              <span className={isLoss ? "font-bold text-red-400" : "font-bold text-emerald-400"}>
                {profit >= 0 ? "+" : ""}
                {profit.toFixed(2)} {settings.currency}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  isLoss ? "bg-red-500/15 text-red-300" : "bg-gold/15 text-gold"
                }`}
              >
                {marginPercent.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        <label className="mt-3 flex items-center gap-2 text-xs text-ivory">
          <input
            type="checkbox"
            checked={isWeighted}
            onChange={(e) => setIsWeighted(e.target.checked)}
            className="h-4 w-4 accent-[#d4af37]"
          />
          منتج بالوزن / ميزان (كمية كسرية)
        </label>

        <label className="mt-2.5 flex items-center gap-2 text-xs text-ivory">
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
