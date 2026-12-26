import { useState, useMemo } from "react";
import { Check, ChevronDown, ScanBarcode, Trash2, X, Search } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { generateId } from "../services/localDB";
import CameraScanner from "./CameraScanner";
import ImagePicker from "./ImagePicker";

type ScanTarget = "product" | "new-variant" | number | null;
type AddMode = "new-product" | "new-variant";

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

function validDate(value?: string): string | undefined {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function numStr(value?: number): string {
  return value == null ? "" : toLatinDigits(String(value));
}

function calcProfitMargin(priceRaw: string, costRaw: string) {
  const price = parseFloat(cleanNumber(priceRaw)) || 0;
  const cost = parseFloat(cleanNumber(costRaw)) || 0;
  const profit = price - cost;
  const marginPercent = price > 0 ? (profit / price) * 100 : 0;
  return { profit, marginPercent, hasValues: price > 0 || cost > 0 };
}

function ProfitSummary({
  priceRaw,
  costRaw,
  currency,
  compact = false,
}: {
  priceRaw: string;
  costRaw: string;
  currency: string;
  compact?: boolean;
}) {
  const { profit, marginPercent, hasValues } = calcProfitMargin(priceRaw, costRaw);
  const isLoss = profit < 0;

  return (
    <div
      className={`flex items-center justify-between rounded-lg border border-gold/20 bg-white/[0.04] ${
        compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
      }`}
    >
      <span className="text-muted-foreground">نسبة الربح</span>
      <div className="flex items-center gap-2 numeric" dir="ltr">
        {hasValues ? (
          <>
            <span className={isLoss ? "font-bold text-red-400" : "font-bold text-emerald-400"}>
              {profit >= 0 ? "+" : ""}
              {toLatinDigits(profit.toFixed(2))} {currency}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                isLoss ? "bg-red-500/15 text-red-300" : "bg-gold/15 text-gold"
              }`}
            >
              {toLatinDigits(marginPercent.toFixed(1))}%
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">0.0%</span>
        )}
      </div>
    </div>
  );
}

interface ProductFormModalProps {
  product: Product | null;
  categories: CatalogCategory[];
  onSave: (p: Product) => void;
  onDelete?: (productId: string) => void;
  onClose: () => void;
  currency: string;
  existingProducts?: Product[];
}

export default function ProductFormModal({
  product,
  categories,
  onSave,
  onDelete,
  onClose,
  currency,
  existingProducts = [],
}: ProductFormModalProps) {
  const [mode, setMode] = useState<AddMode>(
    product && (product.variants ?? []).length > 0 ? "new-variant" : "new-product",
  );

  // حقول المنتج الجديد / تعديل منتج
  const [name, setName] = useState(product?.name || "");
  const [barcode, setBarcode] = useState(product?.barcode ? toLatinDigits(product.barcode) : "");
  const [price, setPrice] = useState(product ? numStr(product.price) : "");
  const [cost, setCost] = useState(product ? numStr(product.cost) : "");
  const [stock, setStock] = useState(product ? numStr(product.stock) : "");
  const [stockAlert, setStockAlert] = useState(product ? numStr(product.stockAlert) : "");
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate || "");
  const [isWeightedProduct, setIsWeightedProduct] = useState(Boolean(product?.isWeighted));
  const [unitsPerBox, setUnitsPerBox] = useState(product?.unitsPerBox ? numStr(product.unitsPerBox) : "");
  const [categoryId, setCategoryId] = useState(product?.categoryId || categories[0]?.id || "");
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [variants, setVariants] = useState<ProductVariant[]>(product?.variants ?? []);

  // حقول المتغير الجديد
  const [parentProductId, setParentProductId] = useState<string>(product?.id || "");
  const [variantName, setVariantName] = useState("");
  const [variantBarcode, setVariantBarcode] = useState("");
  const [variantPrice, setVariantPrice] = useState("");
  const [variantCost, setVariantCost] = useState("");
  const [variantStock, setVariantStock] = useState("");
  const [variantStockAlert, setVariantStockAlert] = useState("");
  const [variantExpiry, setVariantExpiry] = useState("");
  const [isWeightedVariant, setIsWeightedVariant] = useState(false);
  const [variantUnitsPerBox, setVariantUnitsPerBox] = useState("");

  const [scannerTarget, setScannerTarget] = useState<ScanTarget>(null);

  const handleScanDetected = (code: string) => {
    const latin = toLatinDigits(code);
    if (scannerTarget === "product") {
      setBarcode(latin);
    } else if (scannerTarget === "new-variant") {
      setVariantBarcode(latin);
    } else if (typeof scannerTarget === "number") {
      setVariants((prev) => prev.map((v, i) => (i === scannerTarget ? { ...v, barcode: latin } : v)));
    }
    setScannerTarget(null);
  };

  const canSave =
    mode === "new-product"
      ? name.trim().length > 0 && cleanNumber(price).trim().length > 0
      : parentProductId !== "" && variantName.trim().length > 0 && cleanNumber(variantPrice).trim().length > 0;

  const handleSave = () => {
    if (!canSave) return;

    if (mode === "new-product") {
      onSave({
        id: product?.id || generateId(),
        name: name.trim(),
        barcode: toLatinDigits(barcode).trim() || undefined,
        price: parseFloat(cleanNumber(price)) || 0,
        cost: parseFloat(cleanNumber(cost)) || 0,
        stock: parseFloat(cleanNumber(stock)) || 0,
        stockAlert: parseFloat(cleanNumber(stockAlert)) || 5,
        expiryDate: validDate(expiryDate),
        isWeighted: isWeightedProduct,
        categoryId,
        imageUrl,
        variants: variants, // الحفاظ على المتغيرات إن وجدت عند التعديل
        createdAt: product?.createdAt || Date.now(),
        updatedAt: Date.now(),
        unitsPerBox: isWeightedProduct ? undefined : parseFloat(cleanNumber(unitsPerBox)) || 0,
      });
    } else {
      // وضع "متغير جديد": إضافة المتغير فقط إلى المنتج الأب المختار
      const parentProduct =
        existingProducts.find((p) => p.id === parentProductId) ||
        (product && product.id === parentProductId ? product : undefined);

      if (!parentProduct) return;

      const newVariant: ProductVariant = {
        id: generateId(),
        name: variantName.trim(),
        barcode: toLatinDigits(variantBarcode).trim() || undefined,
        price: parseFloat(cleanNumber(variantPrice)) || 0,
        cost: parseFloat(cleanNumber(variantCost)) || 0,
        stock: parseFloat(cleanNumber(variantStock)) || 0,
        stockAlert: parseFloat(cleanNumber(variantStockAlert)) || 5,
        expiryDate: validDate(variantExpiry),
        isWeighted: isWeightedVariant,
        unitsPerBox: parseFloat(cleanNumber(variantUnitsPerBox)) || 0,
      };

      const updatedProduct: Product = {
        ...parentProduct,
        variants: [...(parentProduct.variants || []), newVariant],
        updatedAt: Date.now(),
      };

      onSave(updatedProduct);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] flex items-end justify-center animate-fade-in sm:items-center">
        <div className="absolute inset-0 bg-black/70" onClick={onClose} />
        <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl glass-card-strong animate-slide-up sm:rounded-2xl">
          
          {/* الهيدر */}
          <div
            dir="ltr"
            className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-gold/20 px-4 py-3 glass-card-strong"
          >
            <div className="flex items-center gap-2">
              {product && onDelete && mode === "new-product" && (
                <button
                  type="button"
                  onClick={() => onDelete(product.id)}
                  title="حذف المادة"
                  className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-500"
                >
                  <Trash2 size={14} />
                  حذف
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                title="إغلاق"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/5"
              >
                <X size={18} />
              </button>
            </div>

            <div dir="rtl" className="flex items-center gap-2.5">
              <h3 className="text-base font-bold gold-text">
                {mode === "new-product" ? "إضافة منتج جديد" : "إضافة متغير جديد"}
              </h3>
            </div>
          </div>

          <div className="space-y-4 p-5">
            
            {/* الأزرار العلوية للتبديل */}
            <div className="flex rounded-lg border border-gold/30 p-1 bg-black/40">
              <button
                type="button"
                onClick={() => setMode("new-product")}
                className={`flex-1 rounded-md py-2 text-xs font-bold transition ${
                  mode === "new-product"
                    ? "bg-gradient-to-r from-amber-500 to-yellow-600 text-black shadow"
                    : "text-muted-foreground hover:text-ivory"
                }`}
              >
                منتج جديد
              </button>
              <button
                type="button"
                onClick={() => setMode("new-variant")}
                className={`flex-1 rounded-md py-2 text-xs font-bold transition ${
                  mode === "new-variant"
                    ? "bg-gradient-to-r from-amber-500 to-yellow-600 text-black shadow"
                    : "text-muted-foreground hover:text-ivory"
                }`}
              >
                متغير جديد
              </button>
            </div>

            {/* ================= واجهة منتج جديد ================= */}
            {mode === "new-product" && (
              <>
                <BarcodeField
                  label="الباركود"
                  value={barcode}
                  onChange={setBarcode}
                  onScan={() => setScannerTarget("product")}
                />
                <Field label="اسم المنتج" value={name} onChange={setName} autoFocus />

                <div className="grid grid-cols-2 gap-3">
                  <Field label="التكلفة" value={cost} onChange={setCost} type="number" placeholder="0.00" />
                  <Field label="سعر البيع" value={price} onChange={setPrice} type="number" placeholder="0.00" />
                </div>
                <ProfitSummary priceRaw={price} costRaw={cost} currency={currency} />

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">الفئة (اختياري)</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 text-sm text-ivory focus:border-gold/50 focus:outline-none"
                  >
                    <option value="">منتجات غير مصنفة</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id} className="bg-black text-ivory">
                        {c.icon} {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="المخزون" value={stock} onChange={setStock} type="number" placeholder="0" />
                  <Field label="تنبيه المخزون" value={stockAlert} onChange={setStockAlert} type="number" placeholder="5" />
                </div>

                <Field label="نهاية الصلاحية (اختياري)" value={expiryDate} onChange={setExpiryDate} type="date" />

                <label className="flex items-center gap-2 text-xs text-ivory pt-2 border-t border-gold/10">
                  <input
                    type="checkbox"
                    checked={isWeightedProduct}
                    onChange={(e) => setIsWeightedProduct(e.target.checked)}
                    className="h-4 w-4 accent-[#d4af37]"
                  />
                  منتج بالميزان (بالوزن)
                </label>
              </>
            )}

            {/* ================= واجهة متغير جديد ================= */}
            {mode === "new-variant" && (
              <>
                {/* حقل البحث والاختيار للمنتج المسجل */}
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">المنتج المسجل (الأب)</label>
                  <SearchableProductSelect
                    products={existingProducts}
                    value={parentProductId}
                    onChange={(id) => setParentProductId(id)}
                    placeholder="ابحث عن منتج مسجل..."
                  />
                </div>

                <BarcodeField
                  label="باركود المتغير"
                  value={variantBarcode}
                  onChange={setVariantBarcode}
                  onScan={() => setScannerTarget("new-variant")}
                  placeholder="امسح أو أدخل الباركود..."
                />

                {/* إطار اسم المتغير مباشرة تحت الباركود */}
                <Field label="اسم المتغير" value={variantName} onChange={setVariantName} autoFocus />

                <div className="grid grid-cols-2 gap-3">
                  <Field label="التكلفة" value={variantCost} onChange={setVariantCost} type="number" placeholder="0.00" />
                  <Field label="سعر البيع" value={variantPrice} onChange={setVariantPrice} type="number" placeholder="0.00" />
                </div>
                <ProfitSummary priceRaw={variantPrice} costRaw={variantCost} currency={currency} />

                <div className="grid grid-cols-2 gap-3">
                  <Field label="المخزون" value={variantStock} onChange={setVariantStock} type="number" placeholder="0" />
                  <Field label="تنبيه المخزون" value={variantStockAlert} onChange={setVariantStockAlert} type="number" placeholder="5" />
                </div>

                <Field label="نهاية الصلاحية (اختياري)" value={variantExpiry} onChange={setVariantExpiry} type="date" />

                <label className="flex items-center gap-2 text-xs text-ivory pt-2 border-t border-gold/10">
                  <input
                    type="checkbox"
                    checked={isWeightedVariant}
                    onChange={(e) => setIsWeightedVariant(e.target.checked)}
                    className="h-4 w-4 accent-[#d4af37]"
                  />
                  متغير بالميزان (بالوزن)
                </label>
              </>
            )}

            {/* زر الحفظ والإضافة */}
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="w-full mt-4 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-600 py-3 text-sm font-bold text-black shadow-lg transition hover:brightness-110 disabled:opacity-40"
            >
              + حفظ وإضافة للسلة
            </button>

          </div>
        </div>
      </div>

      {scannerTarget !== null && (
        <CameraScanner
          onDetected={handleScanDetected}
          onClose={() => setScannerTarget(null)}
          label={scannerTarget === "product" ? "مسح باركود المنتج" : "مسح باركود المتغير"}
        />
      )}
    </>
  );
}

// ============== المكونات الفرعية ==============

function SearchableProductSelect({
  products,
  value,
  onChange,
  placeholder = "ابحث عن منتج...",
}: {
  products: Product[];
  value: string;
  onChange: (id: string) => void;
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
        (p.barcode && p.barcode.toLowerCase().includes(q))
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
            setQuery(e.target.value);
            setIsOpen(true);
            if (e.target.value === "") onChange("");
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
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gold/30 bg-black/90 shadow-lg backdrop-blur-sm">
          {filteredProducts.length > 0 ? (
            filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(p.id);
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
                    {p.barcode}
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-center text-xs text-muted-foreground">
              لا توجد نتائج مطابقة
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VariantRow({
  variant,
  currency,
  onChange,
  onRemove,
  onScan,
}: {
  variant: ProductVariant;
  currency: string;
  onChange: (next: ProductVariant) => void;
  onRemove: () => void;
  onScan: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(numStr(variant.price));
  const [cost, setCost] = useState(numStr(variant.cost));
  const [stock, setStock] = useState(numStr(variant.stock));
  const [alertLevel, setAlertLevel] = useState(numStr(variant.stockAlert ?? 5));
  const [unitsPerBox, setUnitsPerBox] = useState(numStr(variant.unitsPerBox ?? 0));
  const lowStock = variant.stock <= (variant.stockAlert ?? 5);

  return (
    <div className="mb-1.5 space-y-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
      <div className="flex items-center gap-2">
        <ImagePicker value={variant.imageUrl} onChange={(url) => onChange({ ...variant, imageUrl: url })} size="sm" />
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-right">
          <span className="block truncate text-xs font-medium text-ivory">
            {variant.name}
            {variant.isWeighted && (
              <span className="mr-1.5 rounded bg-gold/15 px-1.5 py-0.5 text-[9px] text-gold">ميزان</span>
            )}
          </span>
          <span className="numeric text-[10px] text-gold">
            {toLatinDigits(variant.price.toFixed(2))} {currency}
          </span>
          <span className={`numeric mr-2 text-[10px] ${lowStock ? "text-amber-400" : "text-muted-foreground"}`}>
            مخزون: {toLatinDigits(String(variant.stock))}
          </span>
          {variant.expiryDate && (
            <span className="numeric mr-2 text-[10px] text-muted-foreground">ينتهي: {variant.expiryDate}</span>
          )}
        </button>
        <button type="button" onClick={() => setOpen(!open)} className="shrink-0 p-1 text-muted-foreground">
          <ChevronDown size={14} className={open ? "rotate-180" : ""} />
        </button>
        <button type="button" onClick={onRemove} className="shrink-0 p-0.5 text-red-400/60">
          <X size={12} />
        </button>
      </div>

      {open && (
        <div className="space-y-2">
          <Field label="اسم المتغير" value={variant.name} onChange={(val) => onChange({ ...variant, name: val })} />
          <BarcodeField
            label="باركود المتغير"
            value={variant.barcode ? toLatinDigits(variant.barcode) : ""}
            onChange={(val) => onChange({ ...variant, barcode: val || undefined })}
            onScan={onScan}
            compact
            placeholder="اختياري"
          />
          <div className="grid grid-cols-3 gap-2">
            <Field
              label="السعر"
              value={price}
              onChange={(val) => {
                setPrice(val);
                onChange({ ...variant, price: parseFloat(cleanNumber(val)) || 0 });
              }}
              type="number"
              placeholder="0.00"
            />
            <Field
              label="التكلفة"
              value={cost}
              onChange={(val) => {
                setCost(val);
                onChange({ ...variant, cost: parseFloat(cleanNumber(val)) || 0 });
              }}
              type="number"
              placeholder="0.00"
            />
            <Field
              label="المخزون"
              value={stock}
              onChange={(val) => {
                setStock(val);
                onChange({ ...variant, stock: parseFloat(cleanNumber(val)) || 0 });
              }}
              type="number"
              placeholder="0"
            />
          </div>
          <ProfitSummary priceRaw={price} costRaw={cost} currency={currency} compact />
          <label className="flex items-center gap-2 text-[11px] text-ivory">
            <input
              type="checkbox"
              checked={Boolean(variant.isWeighted)}
              onChange={(e) => onChange({ ...variant, isWeighted: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#d4af37]"
            />
            متغير بالوزن / ميزان (كسر)
          </label>
          {!variant.isWeighted && (
            <Field
              label="عدد الوحدات في الصندوق"
              value={unitsPerBox}
              onChange={(val) => {
                setUnitsPerBox(val);
                onChange({ ...variant, unitsPerBox: parseFloat(cleanNumber(val)) || 0 });
              }}
              type="number"
              placeholder="مثال: 25"
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field
              label="تنبيه المخزون"
              value={alertLevel}
              onChange={(val) => {
                setAlertLevel(val);
                onChange({ ...variant, stockAlert: parseFloat(cleanNumber(val)) || 0 });
              }}
              type="number"
              placeholder="5"
            />
            <Field
              label="نهاية الصلاحية"
              value={variant.expiryDate || ""}
              onChange={(val) => onChange({ ...variant, expiryDate: val || undefined })}
              type="date"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function BarcodeField({
  label,
  value,
  onChange,
  onScan,
  compact = false,
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onScan: () => void;
  compact?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      {label && <label className="mb-1 block text-xs text-muted-foreground">{label}</label>}
      <div className="flex gap-1.5">
        <input
          type="text"
          lang="en"
          value={value}
          onChange={(e) => onChange(toLatinDigits(e.target.value))}
          placeholder={placeholder || "أدخل الباركود يدوياً..."}
          className={`numeric flex-1 rounded-lg border border-gold/20 bg-white/5 px-3 text-ivory placeholder:text-muted-foreground/50 focus:border-gold/50 focus:outline-none ${
            compact ? "py-1.5 text-xs" : "py-2.5 text-sm"
          }`}
          dir="ltr"
        />
        <button
          type="button"
          onClick={onScan}
          title="مسح بالكاميرا"
          className={`flex items-center justify-center rounded-lg border border-gold/25 bg-gold/10 text-gold hover:bg-gold/20 ${
            compact ? "h-8 w-8" : "h-10 w-10"
          }`}
        >
          <ScanBarcode size={compact ? 14 : 18} />
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  autoFocus,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "number" | "date";
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const handle = (raw: string) => {
    if (type === "number") onChange(cleanNumber(raw));
    else onChange(raw);
  };

  return (
    <div>
      <label className="mb-1 block text-xs text-muted-foreground">{label}</label>
      <input
        type={type === "date" ? "date" : "text"}
        inputMode={type === "number" ? "decimal" : undefined}
        lang={type === "text" ? undefined : "en"}
        value={value}
        onChange={(e) => handle(e.target.value)}
        placeholder={type === "date" ? undefined : placeholder}
        autoFocus={autoFocus}
        dir={type === "text" ? "rtl" : "ltr"}
        className={`w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:border-gold/50 focus:outline-none ${
          type === "text" ? "" : "numeric"
        }`}
      />
    </div>
  );
}
