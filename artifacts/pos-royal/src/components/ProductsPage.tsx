import { useState } from "react";
import { Plus, Search, Edit2, Trash2, X, ScanBarcode, AlertTriangle, ChevronDown } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { generateId } from "../services/localDB";
import { useSettings } from "../context/SettingsContext";
import CameraScanner from "./CameraScanner";
import ImagePicker from "./ImagePicker";

interface ProductsPageProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
}

export default function ProductsPage({ categories, onCategoriesChange }: ProductsPageProps) {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");

  const allProducts = categories.flatMap((c) => c.items);
  const filtered = (selectedCatId ? categories.find((c) => c.id === selectedCatId)?.items || [] : allProducts)
    .filter((p) => !searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.barcode?.includes(searchTerm));

  const handleDeleteProduct = (productId: string) => {
    onCategoriesChange(categories.map((c) => ({ ...c, items: c.items.filter((i) => i.id !== productId) })));
  };

  const handleSaveProduct = (product: Product) => {
    const nextCategories = categories.map((category) => ({
      ...category,
      items: category.items.filter((item) => item.id !== product.id),
    }));
    const targetCategoryIndex = nextCategories.findIndex(
      (category) => category.id === product.categoryId,
    );

    if (targetCategoryIndex === -1) {
      window.alert("الفئة المحددة غير موجودة. أعد اختيار الفئة ثم احفظ المنتج.");
      return;
    }

    const updatedProduct = { ...product, updatedAt: Date.now() };
    nextCategories[targetCategoryIndex] = {
      ...nextCategories[targetCategoryIndex],
      items: [...nextCategories[targetCategoryIndex].items, updatedProduct],
    };
    onCategoriesChange(nextCategories);
    setEditingProduct(null);
    setShowAddModal(false);
  };

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    onCategoriesChange([...categories, { id: generateId(), name: newCatName.trim(), items: [] }]);
    setNewCatName("");
    setShowAddCat(false);
  };

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      {/* Header */}
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">المنتجات</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setShowAddCat(true)}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-gold/20 text-xs text-gold"
            >
              + فئة
            </button>
            <button
              onClick={() => { setEditingProduct(null); setShowAddModal(true); }}
              className="px-3 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold flex items-center gap-1"
            >
              <Plus size={14} /> منتج
            </button>
          </div>
        </div>
        <div className="relative">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث في المنتجات..."
            className="w-full bg-white/5 border border-gold/20 rounded-xl pr-10 pl-4 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/40"
          />
        </div>
      </div>

      {/* Category filter */}
      <div className="flex gap-2 px-4 py-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <button
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            !selectedCatId ? "gold-gradient text-black" : "bg-white/5 text-muted-foreground border border-white/10"
          }`}
        >
          الكل ({allProducts.length})
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedCatId(c.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedCatId === c.id ? "gold-gradient text-black" : "bg-white/5 text-muted-foreground border border-white/10"
            }`}
          >
            {c.icon} {c.name} ({c.items.length})
          </button>
        ))}
      </div>

      {/* Product list */}
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {filtered.map((product) => (
          <div key={product.id} className="glass-card rounded-xl p-3">
            <div className="flex items-start justify-between gap-2">
              {product.imageUrl && (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-12 h-12 rounded-lg object-cover border border-gold/20 shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ivory truncate">{product.name}</p>
                {product.barcode && (
                  <p className="text-[10px] text-muted-foreground numeric mt-0.5" dir="ltr">{product.barcode}</p>
                )}
              </div>
              <div className="flex gap-1 shrink-0 mr-2">
                <button
                  onClick={() => { setEditingProduct(product); setShowAddModal(true); }}
                  className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"
                >
                  <Edit2 size={14} />
                </button>
                <button
                  onClick={() => handleDeleteProduct(product.id)}
                  className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400/60"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3 mt-2 text-[11px]">
              <span className="text-muted-foreground">تكلفة: <span className="numeric text-ivory">{product.cost.toFixed(2)}</span></span>
              <span className="text-muted-foreground">سعر: <span className="numeric text-gold font-bold">{product.price.toFixed(2)}</span></span>
              <span className={product.stock <= product.stockAlert ? "text-amber-400" : "text-muted-foreground"}>
                مخزون: <span className="numeric">{product.stock}</span>
                {product.stock <= product.stockAlert && <AlertTriangle size={10} className="inline mr-1" />}
              </span>
            </div>
            {product.variants.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {product.variants.map((v) => (
                  <span key={v.id} className="px-2 py-0.5 rounded-md bg-gold/10 border border-gold/15 text-[10px] text-gold">
                    {v.name}: <span className="numeric">{v.price.toFixed(2)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Product Edit/Add Modal */}
      {(showAddModal || editingProduct) && (
        <ProductEditModal
          product={editingProduct}
          categories={categories}
          onSave={handleSaveProduct}
          onClose={() => { setEditingProduct(null); setShowAddModal(false); }}
          currency={settings.currency}
        />
      )}

      {/* Add Category Modal */}
      {showAddCat && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 animate-fade-in">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowAddCat(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up">
            <h3 className="text-base font-bold gold-text mb-4">إضافة فئة</h3>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="اسم الفئة"
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory focus:outline-none focus:border-gold/50 mb-4"
              autoFocus
            />
            <button onClick={handleAddCategory} className="w-full py-2.5 rounded-xl gold-gradient text-black font-bold text-sm">
              إضافة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Product Edit Modal (with camera scanner)
// scannerTarget: "product" = product barcode, "new-variant" = new variant form barcode, number = existing variant index, null = closed
// ─────────────────────────────────────────────
type ScanTarget = "product" | "new-variant" | number | null;

function ProductEditModal({
  product,
  categories,
  onSave,
  onClose,
  currency,
}: {
  product: Product | null;
  categories: CatalogCategory[];
  onSave: (p: Product) => void;
  onClose: () => void;
  currency: string;
}) {
  const [name, setName] = useState(product?.name || "");
  const [barcode, setBarcode] = useState(product?.barcode || "");
  const [price, setPrice] = useState(product?.price?.toString() || "");
  const [cost, setCost] = useState(product?.cost?.toString() || "");
  const [stock, setStock] = useState(product?.stock?.toString() || "0");
  const [stockAlert, setStockAlert] = useState(product?.stockAlert?.toString() || "5");
  const [categoryId, setCategoryId] = useState(product?.categoryId || categories[0]?.id || "");
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [variants, setVariants] = useState<ProductVariant[]>(product?.variants || []);
  const [showVariantForm, setShowVariantForm] = useState(false);
  const [vName, setVName] = useState("");
  const [vBarcode, setVBarcode] = useState("");
  const [vImageUrl, setVImageUrl] = useState<string | undefined>();
  const [vPrice, setVPrice] = useState("");
  const [vCost, setVCost] = useState("");
  const [vStock, setVStock] = useState("0");
  const [vStockAlert, setVStockAlert] = useState("5");
  const [vExpiry, setVExpiry] = useState("");
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate || "");

  // Camera scanner state
  const [scannerTarget, setScannerTarget] = useState<ScanTarget>(null);

  const handleScanDetected = (code: string) => {
    if (scannerTarget === "product") {
      setBarcode(code);
    } else if (scannerTarget === "new-variant") {
      setVBarcode(code);
    } else if (typeof scannerTarget === "number") {
      setVariants((prev) =>
        prev.map((v, i) => (i === scannerTarget ? { ...v, barcode: code } : v))
      );
    }
    setScannerTarget(null);
  };

  const handleSave = () => {
    if (!name.trim() || !price) return;
    onSave({
      id: product?.id || generateId(),
      name: name.trim(),
      barcode: barcode.trim() || undefined,
      price: parseFloat(price) || 0,
      cost: parseFloat(cost) || 0,
      stock: parseInt(stock) || 0,
      stockAlert: parseInt(stockAlert) || 5,
      expiryDate: expiryDate || undefined,
      categoryId,
      imageUrl,
      variants,
      createdAt: product?.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
  };

  const addVariant = () => {
    if (!vName.trim()) return;
    setVariants([
      ...variants,
      {
        id: generateId(),
        name: vName.trim(),
        barcode: vBarcode.trim() || undefined,
        imageUrl: vImageUrl,
        price: parseFloat(vPrice) || 0,
        cost: parseFloat(vCost) || 0,
        stock: parseInt(vStock) || 0,
        stockAlert: parseInt(vStockAlert) || 5,
        expiryDate: vExpiry || undefined,
      },
    ]);
    setVName(""); setVBarcode(""); setVImageUrl(undefined); setVPrice(""); setVCost(""); setVStock("0");
    setVStockAlert("5"); setVExpiry("");
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center animate-fade-in">
        <div className="absolute inset-0 bg-black/70" onClick={onClose} />
        <div className="relative glass-card-strong rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[85vh] overflow-y-auto animate-slide-up">
          {/* Modal Header */}
          <div className="sticky top-0 glass-card-strong border-b border-gold/20 px-5 py-4 flex items-center justify-between z-10">
            <h3 className="text-base font-bold gold-text">{product ? "تعديل المنتج" : "إضافة منتج"}</h3>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground">
              <X size={18} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Product image + name row */}
            <div className="flex gap-3 items-start">
              <ImagePicker value={imageUrl} onChange={setImageUrl} />
              <div className="flex-1">
                <Field label="اسم المنتج" value={name} onChange={setName} autoFocus />
              </div>
            </div>

            {/* Product barcode with scanner */}
            <BarcodeField
              label="باركود المنتج"
              value={barcode}
              onChange={setBarcode}
              onScan={() => setScannerTarget("product")}
            />

            <div className="grid grid-cols-2 gap-3">
              <Field label="التكلفة" value={cost} onChange={setCost} type="number" dir="ltr" />
              <Field label="سعر البيع" value={price} onChange={setPrice} type="number" dir="ltr" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="المخزون" value={stock} onChange={setStock} type="number" dir="ltr" />
              <Field label="تنبيه المخزون" value={stockAlert} onChange={setStockAlert} type="number" dir="ltr" />
            </div>
            <Field label="نهاية الصلاحية" value={expiryDate} onChange={setExpiryDate} type="date" dir="ltr" />

            {/* Category */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">الفئة</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory focus:outline-none focus:border-gold/50 appearance-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-black text-ivory">
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Variants */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-muted-foreground">المتغيرات ({variants.length})</span>
                <button onClick={() => setShowVariantForm(!showVariantForm)} className="text-xs text-gold">
                  + إضافة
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
              {/* Existing variants */}
              {false && variants.map((v, i) => (
                <div key={v.id} className="mb-1.5 bg-white/3 rounded-lg px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center gap-2">
                    {/* Variant image thumbnail */}
                    <ImagePicker
                      value={v.imageUrl}
                      onChange={(url) =>
                        setVariants((prev) => prev.map((vv, j) => j === i ? { ...vv, imageUrl: url } : vv))
                      }
                      size="sm"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-ivory font-medium block truncate">{v.name}</span>
                      <span className="text-[10px] numeric text-gold">{v.price.toFixed(2)} {currency}</span>
                    </div>
                    <button
                      onClick={() => setVariants(variants.filter((_, j) => j !== i))}
                      className="text-red-400/60 p-0.5 shrink-0"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  {/* Variant barcode with scanner */}
                  <BarcodeField
                    label=""
                    value={v.barcode || ""}
                    onChange={(val) =>
                      setVariants((prev) => prev.map((vv, j) => j === i ? { ...vv, barcode: val } : vv))
                    }
                    onScan={() => setScannerTarget(i)}
                    compact
                    placeholder="باركود المتغير (اختياري)"
                  />
                </div>
              ))}

              {/* New variant form */}
              {showVariantForm && (
                <div className="glass-card rounded-lg p-3 mt-2 space-y-2 animate-slide-up">
                  <div className="flex gap-3 items-center">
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
                    <Field label="السعر" value={vPrice} onChange={setVPrice} type="number" dir="ltr" />
                    <Field label="التكلفة" value={vCost} onChange={setVCost} type="number" dir="ltr" />
                    <Field label="المخزون" value={vStock} onChange={setVStock} type="number" dir="ltr" />
                  </div>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="تنبيه المخزون" value={vStockAlert} onChange={setVStockAlert} type="number" dir="ltr" />
                    <Field label="نهاية الصلاحية" value={vExpiry} onChange={setVExpiry} type="date" dir="ltr" />
                  </div>
                  <button
                    onClick={addVariant}
                    className="w-full py-2 rounded-lg bg-gold/10 border border-gold/20 text-xs text-gold font-medium"
                  >
                    إضافة المتغير
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-0 glass-card-strong border-t border-gold/20 p-4">
            <button
              onClick={handleSave}
              disabled={!name.trim() || !price}
              className="w-full py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40 transition-opacity"
            >
              {product ? "حفظ التعديلات" : "إضافة المنتج"}
            </button>
          </div>
        </div>
      </div>

      {/* Camera Scanner overlay (z above modal) */}
      {scannerTarget !== null && (
        <CameraScanner
          onDetected={handleScanDetected}
          onClose={() => setScannerTarget(null)}
          label={
            scannerTarget === "product"
              ? "مسح باركود المنتج"
              : "مسح باركود المتغير"
          }
        />
      )}
    </>
  );
}

// ── BarcodeField: text input + camera scan button ──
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
      {label && <label className="text-xs text-muted-foreground mb-1 block">{label}</label>}
      <div className="flex gap-1.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || "أدخل الباركود يدوياً..."}
          className={`flex-1 bg-white/5 border border-gold/20 rounded-lg px-3 text-ivory numeric focus:outline-none focus:border-gold/50 ${
            compact ? "py-1.5 text-xs" : "py-2.5 text-sm"
          }`}
          dir="ltr"
        />
        <button
          type="button"
          onClick={onScan}
          title="مسح بالكاميرا"
          className={`flex items-center justify-center rounded-lg bg-gold/10 border border-gold/25 text-gold hover:bg-gold/20 transition-colors shrink-0 ${
            compact ? "w-8 h-8" : "w-10 h-10"
          }`}
        >
          <ScanBarcode size={compact ? 14 : 18} />
        </button>
      </div>
    </div>
  );
}

// ── Simple text/number Field ──
function Field({
  label,
  value,
  onChange,
  type = "text",
  dir = "rtl",
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  dir?: string;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory focus:outline-none focus:border-gold/50 ${
          type === "number" ? "numeric" : ""
        }`}
        dir={dir}
        autoFocus={autoFocus}
        step={type === "number" ? "0.01" : undefined}
      />
    </div>
  );
}

// ── Editable row for an existing variant ──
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
  const [price, setPrice] = useState(String(variant.price));
  const [cost, setCost] = useState(String(variant.cost));
  const [stock, setStock] = useState(String(variant.stock));
  const [alertLevel, setAlertLevel] = useState(String(variant.stockAlert ?? 5));
  const lowStock = variant.stock <= (variant.stockAlert ?? 5);

  return (
    <div className="mb-1.5 space-y-2 rounded-lg bg-white/3 px-2.5 py-2">
      <div className="flex items-center gap-2">
        <ImagePicker
          value={variant.imageUrl}
          onChange={(url) => onChange({ ...variant, imageUrl: url })}
          size="sm"
        />
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-right">
          <span className="block truncate text-xs font-medium text-ivory">{variant.name}</span>
          <span className="numeric text-[10px] text-gold">
            {variant.price.toFixed(2)} {currency}
          </span>
          <span className={`numeric mr-2 text-[10px] ${lowStock ? "text-amber-400" : "text-muted-foreground"}`}>
            مخزون: {variant.stock}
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
            value={variant.barcode || ""}
            onChange={(val) => onChange({ ...variant, barcode: val || undefined })}
            onScan={onScan}
            compact
            placeholder="(اختياري)"
          />
          <div className="grid grid-cols-3 gap-2">
            <Field
              label="السعر"
              value={price}
              onChange={(val) => {
                setPrice(val);
                onChange({ ...variant, price: parseFloat(val) || 0 });
              }}
              type="number"
              dir="ltr"
            />
            <Field
              label="التكلفة"
              value={cost}
              onChange={(val) => {
                setCost(val);
                onChange({ ...variant, cost: parseFloat(val) || 0 });
              }}
              type="number"
              dir="ltr"
            />
            <Field
              label="المخزون"
              value={stock}
              onChange={(val) => {
                setStock(val);
                onChange({ ...variant, stock: parseInt(val) || 0 });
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
                onChange({ ...variant, stockAlert: parseInt(val) || 0 });
              }}
              type="number"
              dir="ltr"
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
