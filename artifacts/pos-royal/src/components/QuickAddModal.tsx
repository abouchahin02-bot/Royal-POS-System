import { useState, useMemo } from "react";
import { X, Plus, ChevronDown, Check } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { generateId } from "../services/localDB";
import { useSettings } from "../context/SettingsContext";

interface QuickAddModalProps {
  barcode: string;
  categories: CatalogCategory[];
  onSave: (product: Product, saveToCatalog?: boolean) => void;
  onClose: () => void;
  existingProducts?: Product[];
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function cleanNumber(raw: string): string {
  const latin = toLatinDigits(raw)
    .replace(/[\u066b\u060c,]/g, ".")
    .replace(/[^0-9.]/g, "");
  const [head, ...rest] = latin.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : head;
}

export default function QuickAddModal({
  barcode,
  categories,
  onSave,
  onClose,
  existingProducts = [],
}: QuickAddModalProps) {
  const { settings } = useSettings();
  const hasBarcode = barcode !== "بدون باركود";

  // ===== حقول المنتج / المتغير =====
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [saveToCatalog, setSaveToCatalog] = useState(hasBarcode);
  const [isWeightedProduct, setIsWeightedProduct] = useState(false);
  const [isWeightedVariant, setIsWeightedVariant] = useState(false);

  // ===== حقل البحث / المنتج الأب =====
  const [parentProductId, setParentProductId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState(""); // للنص المكتوب في البحث حتى لو لم يوجد
  const [variantName, setVariantName] = useState("");

  // ===== الفئة (اختياري) =====
  const [categoryId, setCategoryId] = useState<string>(UNCATEGORIZED_ID);
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  const numericPrice = parseFloat(cleanNumber(price)) || 0;
  const numericCost = parseFloat(cleanNumber(cost)) || 0;
  const profit = numericPrice - numericCost;
  const marginPercent = numericPrice > 0 ? (profit / numericPrice) * 100 : 0;
  const isLoss = profit < 0;

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const selectedParent = existingProducts.find((p) => p.id === parentProductId);

  // منطق الحفظ:
  // 1. إذا تم اختيار منتج أب من القائمة -> حفظ كمتغير (يتطلب اسم المتغير والسعر)
  // 2. إذا لم يتم اختيار منتج أب ولكن يوجد نص في البحث -> حفظ كمنتج جديد باسم البحث (حتى لو كان حقل اسم المتغير فارغاً)
  // 3. إذا لم يوجد بحث ولا منتج أب -> حفظ كمنتج جديد باسم الحقل العادي
  const canSave = selectedParent
    ? variantName.trim().length > 0 && numericPrice > 0
    : (searchQuery.trim().length > 0 || name.trim().length > 0) && numericPrice > 0;

  const handleSave = () => {
    if (!canSave) return;

    if (selectedParent) {
      // حفظ كمتغير داخل المنتج الأب
      const newVariant: ProductVariant = {
        id: generateId(),
        name: variantName.trim(),
        barcode: hasBarcode ? toLatinDigits(barcode) : undefined,
        price: numericPrice,
        cost: numericCost,
        stock: 0,
        stockAlert: 5,
        isWeighted: isWeightedVariant,
        unitsPerBox: 0,
      };

      const updatedProduct: Product = {
        ...selectedParent,
        variants: [...(selectedParent.variants || []), newVariant],
        updatedAt: Date.now(),
      };

      onSave(updatedProduct, true);
    } else {
      // حفظ كمنتج جديد: إذا كان هناك نص في البحث ولم يوجد في القائمة، نستخدمه كاسم للمنتج
      const finalProductName = searchQuery.trim() || name.trim();

      const product: Product = {
        id: generateId(),
        name: finalProductName,
        barcode: hasBarcode ? barcode : undefined,
        price: numericPrice,
        cost: numericCost,
        stock: 0,
        stockAlert: 5,
        categoryId: categoryId || UNCATEGORIZED_ID,
        isWeighted: isWeightedProduct,
        variants: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onSave(product, saveToCatalog);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-sm p-6 animate-slide-up max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold gold-text">إضافة منتج جديد</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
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
          {/* ✅ حقل البحث/الاختيار في المنتجات السابقة */}
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              البحث في المنتجات السابقة (اختياري)
            </label>
            <SearchableProductSelect
              products={existingProducts}
              value={parentProductId}
              onChange={(id, query) => {
                setParentProductId(id);
                setSearchQuery(query);
              }}
              placeholder="ابحث عن منتج مسجل..."
            />
          </div>

          {/* ✅ تغيير اسم المنتج إلى اسم المتغير */}
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              {selectedParent ? "اسم المتغير" : "اسم المنتج / المتغير"}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={selectedParent ? "أدخل اسم المتغير" : "أدخل اسم المنتج"}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
              autoFocus
              dir="rtl"
            />
          </div>

          {/* إطار اسم المتغير داخل المنتج الأب إذا تم اختياره */}
          {selectedParent && (
            <div>
              <label className="text-xs text-gold mb-1 block">
                اسم المتغير (داخل: {selectedParent.name})
              </label>
              <input
                type="text"
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                placeholder="أدخل اسم المتغير"
                className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/60"
                autoFocus
                dir="rtl"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">سعر البيع</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(cleanNumber(e.target.value))}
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
                onChange={(e) => setCost(cleanNumber(e.target.value))}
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

          {/* الفئة (تظهر فقط عند إنشاء منتج جديد غير مرتبط بمنتج أب) */}
          {!selectedParent && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-muted-foreground block mb-1">الفئة (اختياري)</span>
                <span className="truncate text-xs font-medium text-ivory block">
                  {selectedCategory
                    ? `${selectedCategory.icon ? `${selectedCategory.icon} ` : ""}${selectedCategory.name}`
                    : "بدون فئة"}
                </span>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCategoryMenu((v) => !v)}
                  aria-label="اختيار الفئة"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-gold shadow-[0_0_18px_rgba(212,175,55,0.18)] transition-all hover:bg-white/20 active:scale-95"
                >
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${showCategoryMenu ? "rotate-180" : ""}`}
                  />
                </button>

                {showCategoryMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-[85]"
                      onClick={() => setShowCategoryMenu(false)}
                    />
                    <div className="absolute left-0 z-[90] mt-2 max-h-48 w-44 overflow-y-auto rounded-xl border border-gold/30 bg-[#15130f] p-1 shadow-2xl backdrop-blur-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryId(UNCATEGORIZED_ID);
                          setShowCategoryMenu(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-[11px] text-muted-foreground hover:bg-white/5"
                      >
                        <span>بدون فئة</span>
                        {categoryId === UNCATEGORIZED_ID && (
                          <Check size={12} className="text-gold" />
                        )}
                      </button>

                      {categories
                        .filter((cat) => cat.id !== UNCATEGORIZED_ID)
                        .map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setCategoryId(cat.id);
                              setShowCategoryMenu(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-[11px] transition-colors hover:bg-gold/10 ${
                              categoryId === cat.id ? "text-gold font-bold" : "text-ivory"
                            }`}
                          >
                            <span className="truncate">
                              {cat.icon ? `${cat.icon} ` : ""}
                              {cat.name}
                            </span>
                            {categoryId === cat.id && (
                              <Check size={12} className="text-gold" />
                            )}
                          </button>
                        ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {!selectedParent ? (
          <>
            <label className="mt-3 flex items-center gap-2 text-xs text-ivory">
              <input
                type="checkbox"
                checked={saveToCatalog}
                onChange={(e) => setSaveToCatalog(e.target.checked)}
                className="h-4 w-4 accent-[#d4af37]"
              />
              إدراج هذا المنتج في إدارة المنتجات
            </label>

            <label className="mt-2 flex items-center gap-2 text-xs text-ivory">
              <input
                type="checkbox"
                checked={isWeightedProduct}
                onChange={(e) => setIsWeightedProduct(e.target.checked)}
                className="h-4 w-4 accent-[#d4af37]"
              />
              منتج بالميزان (بالوزن)
            </label>
          </>
        ) : (
          <label className="mt-3 flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={isWeightedVariant}
              onChange={(e) => setIsWeightedVariant(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            متغير بالميزان (بالوزن)
          </label>
        )}

        <button
          onClick={handleSave}
          disabled={!canSave}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          <Plus size={16} />
          حفظ وإضافة للسلة
        </button>
      </div>
    </div>
  );
}

function SearchableProductSelect({
  products,
  value,
  onChange,
  placeholder = "ابحث عن منتج...",
}: {
  products: Product[];
  value: string;
  onChange: (id: string, query: string) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    if (!query.trim()) return products;
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)),
    );
  }, [products, query]);

  const selectedProduct = products.find((p) => p.id === value);

  return (
    <div className="relative">
      <div className="relative">
        <input
          type="text"
          value={isOpen ? query : selectedProduct ? selectedProduct.name : query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(true);
            // إرسال النص المكتوب كقيمة للبحث حتى لو لم يتم اختيار منتج
            onChange("", val);
          }}
          onFocus={() => {
            setIsOpen(true);
            if (selectedProduct) setQuery("");
          }}
          onBlur={() => {
            setTimeout(() => setIsOpen(false), 150);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 pl-9 text-sm text-ivory placeholder:text-muted-foreground/50 focus:border-gold/50 focus:outline-none"
          dir="rtl"
        />
        <ChevronDown
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold"
        />
      </div>

      {isOpen && (
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gold/30 bg-[#15130f] shadow-lg">
          {filteredProducts.length > 0 ? (
            filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(p.id, p.name);
                  setQuery(p.name);
                  setIsOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-right text-xs transition hover:bg-gold/15 ${
                  value === p.id ? "bg-gold/10 text-gold" : "text-ivory"
                }`}
              >
                <span className="truncate">{p.name}</span>
                {p.barcode && (
                  <span className="numeric ml-2 text-[10px] text-muted-foreground" dir="ltr">
                    {toLatinDigits(p.barcode)}
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-center text-xs text-muted-foreground">
              لا توجد نتائج مطابقة (سيتم حفظه كمنتج جديد)
            </div>
          )}
        </div>
      )}
    </div>
  );
}
