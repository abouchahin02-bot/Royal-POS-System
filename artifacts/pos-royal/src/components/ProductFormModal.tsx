import { useState } from "react";
import { Check, ChevronDown, ScanBarcode, Trash2, X } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { generateId } from "../services/localDB";
import CameraScanner from "./CameraScanner";
import ImagePicker from "./ImagePicker";

type ScanTarget = "product" | "new-variant" | number | null;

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

function WeightScaleCalculator({
  priceRaw,
  currency,
  weightValue,
  totalValue,
  onWeightChange,
  onTotalChange,
  onApplyWeightToStock,
}: {
  priceRaw: string;
  currency: string;
  weightValue: string;
  totalValue: string;
  onWeightChange: (nextWeight: string, nextTotal: string) => void;
  onTotalChange: (nextTotal: string, nextWeight: string) => void;
  onApplyWeightToStock?: (weight: string) => void;
}) {
  const unitPrice = parseFloat(cleanNumber(priceRaw)) || 0;

  const handleWeightInput = (raw: string) => {
    const cleaned = cleanNumber(raw);
    const weightNum = parseFloat(cleaned);
    if (!cleaned || !Number.isFinite(weightNum)) {
      onWeightChange(cleaned, "");
      return;
    }
    const computedTotal = unitPrice > 0 ? toLatinDigits((weightNum * unitPrice).toFixed(2)) : "";
    onWeightChange(cleaned, computedTotal);
  };

  const handleTotalInput = (raw: string) => {
    const cleaned = cleanNumber(raw);
    const totalNum = parseFloat(cleaned);
    if (!cleaned || !Number.isFinite(totalNum)) {
      onTotalChange(cleaned, "");
      return;
    }
    const computedWeight =
      unitPrice > 0 ? toLatinDigits(String(Math.round((totalNum / unitPrice) * 1000) / 1000)) : "";
    onTotalChange(cleaned, computedWeight);
  };

  return (
    <div className="space-y-2 rounded-xl border border-gold/25 bg-gold/[0.04] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gold">حاسبة الميزان (اختياري)</span>
        {unitPrice <= 0 && (
          <span className="text-[10px] text-amber-400">أدخل سعر الكيلو أولاً للحساب التلقائي</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Field
          label="الوزن (كغ)"
          value={weightValue}
          onChange={handleWeightInput}
          type="number"
          placeholder="0.000"
        />
        <Field
          label={`إجمالي البيع (${currency})`}
          value={totalValue}
          onChange={handleTotalInput}
          type="number"
          placeholder="0.00"
        />
      </div>

      {onApplyWeightToStock && weightValue && (parseFloat(cleanNumber(weightValue)) || 0) > 0 && (
        <button
          type="button"
          onClick={() => onApplyWeightToStock(cleanNumber(weightValue))}
          className="w-full rounded-lg border border-gold/25 bg-gold/10 py-1.5 text-[11px] font-medium text-gold transition hover:bg-gold/20"
        >
          اعتماد الوزن ({toLatinDigits(weightValue)} كغ) في خانة المخزون
        </button>
      )}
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
}

export default function ProductFormModal({
  product,
  categories,
  onSave,
  onDelete,
  onClose,
  currency,
}: ProductFormModalProps) {
  const [name, setName] = useState(product?.name || "");
  const [barcode, setBarcode] = useState(product?.barcode ? toLatinDigits(product.barcode) : "");
  const [price, setPrice] = useState(product ? numStr(product.price) : "");
  const [cost, setCost] = useState(product ? numStr(product.cost) : "");
  const [stock, setStock] = useState(product ? numStr(product.stock) : "");
  const [stockAlert, setStockAlert] = useState(product ? numStr(product.stockAlert) : "");
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate || "");
  const [isWeighted, setIsWeighted] = useState(Boolean(product?.isWeighted));
  const [calcWeight, setCalcWeight] = useState(product?.isWeighted && product.stock ? numStr(product.stock) : "");
  const [calcTotal, setCalcTotal] = useState(
    product?.isWeighted && product.stock && product.price
      ? toLatinDigits((product.stock * product.price).toFixed(2))
      : "",
  );
  const [categoryId, setCategoryId] = useState(product?.categoryId || categories[0]?.id || "");
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [variants, setVariants] = useState<ProductVariant[]>(product?.variants ?? []);
  const [hasVariantsMode, setHasVariantsMode] = useState((product?.variants ?? []).length > 0);

  const [vName, setVName] = useState("");
  const [vBarcode, setVBarcode] = useState("");
  const [vImageUrl, setVImageUrl] = useState<string | undefined>();
  const [vPrice, setVPrice] = useState("");
  const [vCost, setVCost] = useState("");
  const [vStock, setVStock] = useState("");
  const [vStockAlert, setVStockAlert] = useState("");
  const [vExpiry, setVExpiry] = useState("");
  const [vWeighted, setVWeighted] = useState(false);

  const [scannerTarget, setScannerTarget] = useState<ScanTarget>(null);

  const handleScanDetected = (code: string) => {
    const latin = toLatinDigits(code);
    if (scannerTarget === "product") {
      setBarcode(latin);
    } else if (scannerTarget === "new-variant") {
      setVBarcode(latin);
    } else if (typeof scannerTarget === "number") {
      setVariants((prev) => prev.map((v, i) => (i === scannerTarget ? { ...v, barcode: latin } : v)));
    }
    setScannerTarget(null);
  };

  const buildVariant = (): ProductVariant => ({
    id: generateId(),
    name: vName.trim(),
    barcode: toLatinDigits(vBarcode).trim() || undefined,
    imageUrl: vImageUrl,
    price: parseFloat(cleanNumber(vPrice)) || 0,
    cost: parseFloat(cleanNumber(vCost)) || 0,
    stock: parseFloat(cleanNumber(vStock)) || 0,
    stockAlert: parseFloat(cleanNumber(vStockAlert)) || 5,
    expiryDate: validDate(vExpiry),
    isWeighted: vWeighted,
  });

  const resetVariantForm = () => {
    setVName("");
    setVBarcode("");
    setVImageUrl(undefined);
    setVPrice("");
    setVCost("");
    setVStock("");
    setVStockAlert("");
    setVExpiry("");
    setVWeighted(false);
  };

  const addVariant = () => {
    if (!vName.trim()) return;
    setVariants((prev) => [...prev, buildVariant()]);
    resetVariantForm();
  };

  const canSave =
    name.trim().length > 0 &&
    (hasVariantsMode ? variants.length > 0 || vName.trim().length > 0 : cleanNumber(price).trim().length > 0);

  const handleSave = () => {
    if (!canSave) return;
    const finalVariants: ProductVariant[] = hasVariantsMode
      ? [...variants, ...(vName.trim() ? [buildVariant()] : [])].map((v) => ({
          ...v,
          expiryDate: validDate(v.expiryDate),
        }))
      : [];
    const prices = finalVariants.map((v) => v.price);

    onSave({
      id: product?.id || generateId(),
      name: name.trim(),
      barcode: hasVariantsMode ? undefined : toLatinDigits(barcode).trim() || undefined,
      price: hasVariantsMode ? (prices.length > 0 ? Math.min(...prices) : 0) : parseFloat(cleanNumber(price)) || 0,
      cost: hasVariantsMode ? (finalVariants[0]?.cost ?? 0) : parseFloat(cleanNumber(cost)) || 0,
      stock: hasVariantsMode ? finalVariants.reduce((sum, v) => sum + v.stock, 0) : parseFloat(cleanNumber(stock)) || 0,
      stockAlert: parseFloat(cleanNumber(stockAlert)) || 5,
      expiryDate: hasVariantsMode ? undefined : validDate(expiryDate),
      isWeighted: hasVariantsMode ? finalVariants.some((v) => v.isWeighted) : isWeighted,
      categoryId,
      imageUrl: hasVariantsMode ? undefined : imageUrl,
      variants: finalVariants,
      createdAt: product?.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handlePriceChange = (nextPrice: string) => {
    setPrice(nextPrice);
    const unitPrice = parseFloat(cleanNumber(nextPrice)) || 0;
    const weightNum = parseFloat(cleanNumber(calcWeight)) || 0;
    if (isWeighted && unitPrice > 0 && weightNum > 0) {
      setCalcTotal(toLatinDigits((weightNum * unitPrice).toFixed(2)));
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] flex items-end justify-center animate-fade-in sm:items-center">
        <div className="absolute inset-0 bg-black/70" onClick={onClose} />
        <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl glass-card-strong animate-slide-up sm:rounded-2xl">
          <div
            dir="ltr"
            className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-gold/20 px-4 py-3 glass-card-strong"
          >
            <div className="flex items-center gap-2">
              {product && onDelete && (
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
              <h3 className="text-base font-bold gold-text">{product ? "تعديل المادة" : "إضافة مادة"}</h3>
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                title="حفظ المادة"
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-40"
              >
                <Check size={14} />
                حفظ
              </button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              {!hasVariantsMode && <ImagePicker value={imageUrl} onChange={setImageUrl} />}
              <div className="flex-1">
                <Field label="اسم المادة" value={name} onChange={setName} autoFocus />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">الفئة</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 text-sm text-ivory focus:border-gold/50 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-black text-ivory">
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs text-ivory">
                <input
                  type="checkbox"
                  checked={hasVariantsMode}
                  onChange={(e) => setHasVariantsMode(e.target.checked)}
                  className="h-4 w-4 accent-[#d4af37]"
                />
                هذه المادة لها متغيرات
              </label>

              {!hasVariantsMode && (
                <label className="flex items-center gap-2 text-xs text-ivory">
                  <input
                    type="checkbox"
                    checked={isWeighted}
                    onChange={(e) => setIsWeighted(e.target.checked)}
                    className="h-4 w-4 accent-[#d4af37]"
                  />
                  مادة بالوزن / ميزان (كسر)
                </label>
              )}
            </div>

            {!hasVariantsMode && variants.length > 0 && (
              <p className="text-[10px] text-amber-400">سيتم حذف المتغيرات الحالية عند حفظ المادة بهذه الصورة.</p>
            )}

            {!hasVariantsMode && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label={isWeighted ? "سعر الكيلو / الوحدة" : "سعر البيع"}
                    value={price}
                    onChange={handlePriceChange}
                    type="number"
                    placeholder="0.00"
                  />
                  <Field label="التكلفة" value={cost} onChange={setCost} type="number" placeholder="0.00" />
                </div>
                <ProfitSummary priceRaw={price} costRaw={cost} currency={currency} />

                {isWeighted && (
                  <WeightScaleCalculator
                    priceRaw={price}
                    currency={currency}
                    weightValue={calcWeight}
                    totalValue={calcTotal}
                    onWeightChange={(nextWeight, nextTotal) => {
                      setCalcWeight(nextWeight);
                      setCalcTotal(nextTotal);
                    }}
                    onTotalChange={(nextTotal, nextWeight) => {
                      setCalcTotal(nextTotal);
                      setCalcWeight(nextWeight);
                    }}
                    onApplyWeightToStock={(weight) => setStock(weight)}
                  />
                )}

                <BarcodeField
                  label="باركود المادة"
                  value={barcode}
                  onChange={setBarcode}
                  onScan={() => setScannerTarget("product")}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label={isWeighted ? "المخزون (اختياري · كغ)" : "المخزون"}
                    value={stock}
                    onChange={setStock}
                    type="number"
                    placeholder={isWeighted ? "0.000" : "0"}
                  />
                  <Field
                    label="تنبيه المخزون"
                    value={stockAlert}
                    onChange={setStockAlert}
                    type="number"
                    placeholder="5"
                  />
                </div>
                <Field label="نهاية الصلاحية" value={expiryDate} onChange={setExpiryDate} type="date" />
              </>
            )}

            {hasVariantsMode && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    المتغيرات ({toLatinDigits(String(variants.length))})
                  </span>
                </div>

                {variants.map((v, i) => (
                  <VariantRow
                    key={v.id}
                    variant={v}
                    currency={currency}
                    onChange={(next) => setVariants((prev) => prev.map((vv, j) => (j === i ? next : vv)))}
                    onRemove={() => setVariants((prev) => prev.filter((_, j) => j !== i))}
                    onScan={() => setScannerTarget(i)}
                  />
                ))}

                <div className="mt-2 space-y-2 rounded-lg border border-gold/15 p-3 glass-card">
                  <p className="text-xs font-semibold text-gold">متغير جديد</p>
                  <div className="flex items-center gap-3">
                    <ImagePicker value={vImageUrl} onChange={setVImageUrl} size="sm" />
                    <div className="flex-1">
                      <Field label="اسم المتغير" value={vName} onChange={setVName} />
                    </div>
                  </div>
                  <BarcodeField
                    label="باركود المتغير"
                    value={vBarcode}
                    onChange={setVBarcode}
                    onScan={() => setScannerTarget("new-variant")}
                    compact
                    placeholder="اختياري"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="السعر" value={vPrice} onChange={setVPrice} type="number" placeholder="0.00" />
                    <Field label="التكلفة" value={vCost} onChange={setVCost} type="number" placeholder="0.00" />
                    <Field label="المخزون" value={vStock} onChange={setVStock} type="number" placeholder="0" />
                  </div>
                  <ProfitSummary priceRaw={vPrice} costRaw={vCost} currency={currency} compact />
                  <label className="flex items-center gap-2 text-[11px] text-ivory">
                    <input
                      type="checkbox"
                      checked={vWeighted}
                      onChange={(e) => setVWeighted(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#d4af37]"
                    />
                    متغير بالوزن / ميزان (كسر)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Field
                      label="تنبيه المخزون"
                      value={vStockAlert}
                      onChange={setVStockAlert}
                      type="number"
                      placeholder="5"
                    />
                    <Field label="نهاية الصلاحية" value={vExpiry} onChange={setVExpiry} type="date" />
                  </div>
                  <button
                    type="button"
                    onClick={addVariant}
                    disabled={!vName.trim()}
                    className="w-full rounded-lg border border-gold/20 bg-gold/10 py-2 text-xs font-medium text-gold disabled:opacity-40"
                  >
                    إضافة المتغير
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {scannerTarget !== null && (
        <CameraScanner
          onDetected={handleScanDetected}
          onClose={() => setScannerTarget(null)}
          label={scannerTarget === "product" ? "مسح باركود المادة" : "مسح باركود المتغير"}
        />
      )}
    </>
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
