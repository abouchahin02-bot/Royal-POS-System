import { useState } from "react";
import { Check, ChevronDown, ScanBarcode, Trash2, X } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { generateId } from "../services/localDB";
import CameraScanner from "./CameraScanner";
import ImagePicker from "./ImagePicker";

type ScanTarget = "product" | "new-variant" | number | null;

interface ProductEditModalProps {
  product: Product | null;
  categories: CatalogCategory[];
  onSave: (p: Product) => void;
  onDelete?: (productId: string) => void;
  onClose: () => void;
  currency: string;
}

function toLatinDigits(value: string) {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export default function ProductEditModal({
  product,
  categories,
  onSave,
  onDelete,
  onClose,
  currency,
}: ProductEditModalProps) {
  const initialHasVariants = (product?.variants?.length ?? 0) > 0;

  const [name, setName] = useState(product?.name ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ? toLatinDigits(product.barcode) : "");
  const [price, setPrice] = useState(product ? toLatinDigits(String(product.price)) : "");
  const [cost, setCost] = useState(product ? toLatinDigits(String(product.cost)) : "");
  const [stock, setStock] = useState(product ? toLatinDigits(String(product.stock)) : "");
  const [stockAlert, setStockAlert] = useState(product ? toLatinDigits(String(product.stockAlert)) : "");
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId || categories[0]?.id || "");
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);

  const [hasVariants, setHasVariants] = useState(initialHasVariants);
  const [variants, setVariants] = useState<ProductVariant[]>(product?.variants ?? []);
  const [showVariantForm, setShowVariantForm] = useState(initialHasVariants);

  const [vName, setVName] = useState("");
  const [vBarcode, setVBarcode] = useState("");
  const [vImageUrl, setVImageUrl] = useState<string | undefined>();
  const [vPrice, setVPrice] = useState("");
  const [vCost, setVCost] = useState("");
  const [vStock, setVStock] = useState("");
  const [vStockAlert, setVStockAlert] = useState("");
  const [vExpiry, setVExpiry] = useState("");

  const [scannerTarget, setScannerTarget] = useState<ScanTarget>(null);

  const canSave = name.trim().length > 0 && (hasVariants ? variants.length > 0 : toLatinDigits(price).trim() !== "");

  const toggleVariants = (checked: boolean) => {
    setHasVariants(checked);
    setShowVariantForm(checked);
  };

  const handleScanDetected = (code: string) => {
    const cleanCode = toLatinDigits(code);
    if (scannerTarget === "product") {
      setBarcode(cleanCode);
    } else if (scannerTarget === "new-variant") {
      setVBarcode(cleanCode);
    } else if (typeof scannerTarget === "number") {
      setVariants((prev) => prev.map((v, i) => (i === scannerTarget ? { ...v, barcode: cleanCode } : v)));
    }
    setScannerTarget(null);
  };

  const handleSave = () => {
    if (!canSave) return;
    const activeVariants = hasVariants ? variants : [];
    const safeMinPrice =
      activeVariants.length > 0 ? Math.min(...activeVariants.map((v) => v.price)) : 0;
    const safeCost = activeVariants.length > 0 ? activeVariants[0].cost : 0;

    onSave({
      id: product?.id || generateId(),
      name: name.trim(),
      barcode: hasVariants ? undefined : toLatinDigits(barcode).trim() || undefined,
      price: hasVariants ? safeMinPrice : parseFloat(toLatinDigits(price)) || 0,
      cost: hasVariants ? safeCost : parseFloat(toLatinDigits(cost)) || 0,
      stock: hasVariants ? activeVariants.reduce((sum, v) => sum + v.stock, 0) : parseInt(toLatinDigits(stock), 10) || 0,
      stockAlert: parseInt(toLatinDigits(stockAlert), 10) || 5,
      expiryDate: hasVariants ? undefined : expiryDate || undefined,
      categoryId,
      imageUrl,
      variants: activeVariants,
      createdAt: product?.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleDelete = () => {
    if (!product || !onDelete) return;
    onDelete(product.id);
  };

  const addVariant = () => {
    if (!vName.trim()) return;
    setVariants((prev) => [
      ...prev,
      {
        id: generateId(),
        name: vName.trim(),
        barcode: toLatinDigits(vBarcode).trim() || undefined,
        imageUrl: vImageUrl,
        price: parseFloat(toLatinDigits(vPrice)) || 0,
        cost: parseFloat(toLatinDigits(vCost)) || 0,
        stock: parseInt(toLatinDigits(vStock), 10) || 0,
        stockAlert: parseInt(toLatinDigits(vStockAlert), 10) || 5,
        expiryDate: vExpiry || undefined,
      },
    ]);
    setVName("");
    setVBarcode("");
    setVImageUrl(undefined);
    setVPrice("");
    setVCost("");
    setVStock("");
    setVStockAlert("");
    setVExpiry("");
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] flex items-end justify-center animate-fade-in sm:items-center">
        <div className="absolute inset-0 bg-black/70" onClick={onClose} />
        <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl glass-card-strong animate-slide-up sm:rounded-2xl">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-gold/20 px-4 py-3 glass-card-strong">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                title="إغلاق"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/5"
              >
                <X size={18} />
              </button>
              <h3 className="text-base font-bold gold-text">{product ? "تعديل المادة" : "إضافة مادة"}</h3>
            </div>

            <div className="flex items-center gap-2">
              {product && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  title="حذف"
                  className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-500"
                >
                  <Trash2 size={14} />
                  حذف
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                title="حفظ"
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-40"
              >
                <Check size={14} />
                حفظ
              </button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <ImagePicker value={imageUrl} onChange={setImageUrl} />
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

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gold/20 bg-gold/5 px-3 py-2.5 text-xs text-ivory">
              <input
                type="checkbox"
                checked={hasVariants}
                onChange={(e) => toggleVariants(e.target.checked)}
                className="h-4 w-4 accent-[#d4af37]"
              />
              هذه المادة لها متغيرات (أحجام، ألوان، نكهات...)
            </label>
            {!hasVariants && variants.length > 0 && (
              <p className="text-[10px] text-amber-400">
                ستُحذف المتغيرات الحالية ({toLatinDigits(String(variants.length))}) عند الحفظ.
              </p>
            )}

            {!hasVariants && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="سعر البيع" value={price} onChange={setPrice} type="number" dir="ltr" placeholder="" />
                  <Field label="التكلفة" value={cost} onChange={setCost} type="number" dir="ltr" placeholder="" />
                </div>

                <BarcodeField
                  label="باركود المادة"
                  value={barcode}
                  onChange={setBarcode}
                  onScan={() => setScannerTarget("product")}
                />

                <div className="grid grid-cols-2 gap-3">
                  <Field label="المخزون" value={stock} onChange={setStock} type="number" dir="ltr" placeholder="" />
                  <Field
                    label="تنبيه المخزون"
                    value={stockAlert}
                    onChange={setStockAlert}
                    type="number"
                    dir="ltr"
                    placeholder=""
                  />
                </div>
                <Field label="نهاية الصلاحية" value={expiryDate} onChange={setExpiryDate} type="date" dir="ltr" />
              </>
            )}

            {hasVariants && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    المتغيرات ({toLatinDigits(String(variants.length))})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVariantForm(!showVariantForm)}
                    className="text-xs text-gold"
                  >
                    {showVariantForm ? "إغلاق" : "+ إضافة"}
                  </button>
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

                {variants.length === 0 && !showVariantForm && (
                  <p className="text-[11px] text-amber-400">أضف متغيراً واحداً على الأقل.</p>
                )}

                {showVariantForm && (
                  <div className="glass-card mt-2 animate-slide-up space-y-2 rounded-lg p-3">
                    <div className="flex items-center gap-3">
                      <ImagePicker value={vImageUrl} onChange={setVImageUrl} size="sm" />
                      <div className="flex-1">
                        <Field label="اسم المتغير" value={vName} onChange={setVName} autoFocus />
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
                      <Field label="السعر" value={vPrice} onChange={setVPrice} type="number" dir="ltr" placeholder="" />
                      <Field label="التكلفة" value={vCost} onChange={setVCost} type="number" dir="ltr" placeholder="" />
                      <Field label="المخزون" value={vStock} onChange={setVStock} type="number" dir="ltr" placeholder="" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field
                        label="تنبيه المخزون"
                        value={vStockAlert}
                        onChange={setVStockAlert}
                        type="number"
                        dir="ltr"
                        placeholder=""
                      />
                      <Field label="نهاية الصلاحية" value={vExpiry} onChange={setVExpiry} type="date" dir="ltr" />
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
                )}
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
  const [price, setPrice] = useState(toLatinDigits(String(variant.price)));
  const [cost, setCost] = useState(toLatinDigits(String(variant.cost)));
  const [stock, setStock] = useState(toLatinDigits(String(variant.stock)));
  const [alertLevel, setAlertLevel] = useState(toLatinDigits(String(variant.stockAlert ?? "")));
  const lowStock = variant.stock <= (variant.stockAlert ?? 5);

  return (
    <div className="mb-1.5 space-y-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
      <div className="flex items-center gap-2">
        <ImagePicker value={variant.imageUrl} onChange={(url) => onChange({ ...variant, imageUrl: url })} size="sm" />
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-right">
          <span className="block truncate text-xs font-medium text-ivory">{variant.name}</span>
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
                onChange({ ...variant, price: parseFloat(toLatinDigits(val)) || 0 });
              }}
              type="number"
              dir="ltr"
            />
            <Field
              label="التكلفة"
              value={cost}
              onChange={(val) => {
                setCost(val);
                onChange({ ...variant, cost: parseFloat(toLatinDigits(val)) || 0 });
              }}
              type="number"
              dir="ltr"
            />
            <Field
              label="المخزون"
              value={stock}
              onChange={(val) => {
                setStock(val);
                onChange({ ...variant, stock: parseInt(toLatinDigits(val), 10) || 0 });
              }}
              type="number"
              dir="ltr"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field
              label="تنبيه المخزون"
              value={alertLevel}
              onChange={(val) => {
                setAlertLevel(val);
                onChange({ ...variant, stockAlert: parseInt(toLatinDigits(val), 10) || 5 });
              }}
              type="number"
              dir="ltr"
              placeholder=""
            />
            <Field
              label="نهاية الصلاحية"
              value={variant.expiryDate || ""}
              onChange={(val) => onChange({ ...variant, expiryDate: val || undefined })}
              type="date"
              dir="ltr"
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
          value={value}
          onChange={(e) => onChange(toLatinDigits(e.target.value))}
          placeholder={placeholder || "أدخل الباركود يدوياً..."}
          lang="en"
          className={`numeric flex-1 rounded-lg border border-gold/20 bg-white/5 px-3 text-ivory focus:border-gold/50 focus:outline-none ${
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
  dir = "rtl",
  autoFocus,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  dir?: string;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const handleChange = (raw: string) => {
    onChange(type === "number" ? toLatinDigits(raw) : raw);
  };

  return (
    <div>
      <label className="mb-1 block text-xs text-muted-foreground">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        inputMode={type === "number" ? "decimal" : undefined}
        lang="en"
        className={`w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 text-sm text-ivory focus:border-gold/50 focus:outline-none ${
          type === "number" ? "numeric" : ""
        }`}
        dir={dir}
        autoFocus={autoFocus}
        placeholder={placeholder}
        step={type === "number" ? "0.01" : undefined}
      />
    </div>
  );
}
