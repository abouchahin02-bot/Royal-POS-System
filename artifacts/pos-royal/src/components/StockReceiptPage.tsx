import { useMemo, useState } from "react";
import {
  ArrowRight,
  Search,
  ScanBarcode,
  Plus,
  Minus,
  Trash2,
  PackagePlus,
  Check,
  Calendar,
  Box,
  Layers,
} from "lucide-react";
import type { CatalogCategory, Product, ProductVariant, StockReceipt, StockReceiptItem } from "../types";
import { useSettings } from "../context/SettingsContext";
import CameraScanner from "./CameraScanner";
import {
  generateId,
  generateStockReceiptNumber,
  getActiveBranchId,
  getStockReceipts,
  saveCategories,
  saveStockReceipts,
} from "../services/localDB";

interface StockReceiptPageProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onClose: () => void;
}

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function cleanDecimal(raw: string): string {
  const latin = toLatinDigits(raw).replace(/[\u066b\u060c,]/g, ".").replace(/[^0-9.]/g, "");
  const [head, ...rest] = latin.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : head;
}

function roundQty(v: number): number {
  return Math.round((v + Number.EPSILON) * 1000) / 1000;
}

interface PickedTarget {
  product: Product;
  variant?: ProductVariant;
  categoryId: string;
}

export default function StockReceiptPage({
  categories,
  onCategoriesChange,
  onClose,
}: StockReceiptPageProps) {
  const { settings } = useSettings();
  const branchId = getActiveBranchId() ?? "main";

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [picked, setPicked] = useState<PickedTarget | null>(null);

  const [receiveDate, setReceiveDate] = useState(todayStr());
  const [expiryDate, setExpiryDate] = useState("");
  const [unitsInput, setUnitsInput] = useState("");
  const [boxesInput, setBoxesInput] = useState("");

  const [items, setItems] = useState<StockReceiptItem[]>([]);
  const [supplierName, setSupplierName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const filteredProducts = useMemo(() => {
    const list: { product: Product; categoryId: string }[] = [];
    for (const cat of categories) {
      if (selectedCatId && cat.id !== selectedCatId) continue;
      for (const product of cat.items) list.push({ product, categoryId: cat.id });
    }
    const term = searchTerm.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      ({ product }) =>
        product.name.toLowerCase().includes(term) ||
        Boolean(product.barcode?.toLowerCase().includes(term)) ||
        (product.variants ?? []).some(
          (v) => v.name.toLowerCase().includes(term) || Boolean(v.barcode?.toLowerCase().includes(term)),
        ),
    );
  }, [categories, selectedCatId, searchTerm]);

  const pickedIsWeighted = picked
    ? Boolean(picked.variant?.isWeighted ?? picked.product.isWeighted)
    : false;

  const pickedUnitsPerBox = picked
    ? picked.variant?.unitsPerBox ?? picked.product.unitsPerBox ?? 0
    : 0;

  const computedTotal = picked
    ? pickedIsWeighted
      ? roundQty(parseFloat(cleanDecimal(unitsInput)) || 0)
      : roundQty(
          (parseFloat(cleanDecimal(boxesInput)) || 0) * pickedUnitsPerBox +
            (parseFloat(cleanDecimal(unitsInput)) || 0),
        )
    : 0;

  const pickProduct = (product: Product, categoryId: string, variant?: ProductVariant) => {
    setPicked({ product, variant, categoryId });
    setUnitsInput("");
    setBoxesInput("");
    setError("");
  };

  const handleBarcodeDetected = (code: string) => {
    const target = toLatinDigits(code).trim();
    if (!target) return;
    for (const cat of categories) {
      for (const product of cat.items) {
        if (product.barcode === target) {
          setScannerOpen(false);
          pickProduct(product, cat.id);
          return;
        }
        for (const v of product.variants ?? []) {
          if (v.barcode === target) {
            setScannerOpen(false);
            pickProduct(product, cat.id, v);
            return;
          }
        }
      }
    }
    setError("الباركود غير مسجل");
    setScannerOpen(false);
  };

  const handleAddItem = () => {
    if (!picked) return;
    if (computedTotal <= 0) {
      setError("أدخل كمية أكبر من صفر");
      return;
    }
    if (!pickedIsWeighted && pickedUnitsPerBox <= 0 && (parseFloat(cleanDecimal(boxesInput)) || 0) > 0) {
      setError("هذا المنتج لا يحتوي على عدد وحدات في الصندوق. أدخله من إدارة المنتجات.");
      return;
    }
    const label = picked.variant
      ? `${picked.product.name} — ${picked.variant.name}`
      : picked.product.name;
    const newItem: StockReceiptItem = {
      productId: picked.product.id,
      variantId: picked.variant?.id,
      name: label,
      isWeighted: pickedIsWeighted,
      units: parseFloat(cleanDecimal(unitsInput)) || 0,
      boxes: parseFloat(cleanDecimal(boxesInput)) || 0,
      unitsPerBox: pickedUnitsPerBox,
      total: computedTotal,
      receiveDate: receiveDate || todayStr(),
      expiryDate: expiryDate || undefined,
    };
    setItems((prev) => [newItem, ...prev]);
    setPicked(null);
    setUnitsInput("");
    setBoxesInput("");
    setExpiryDate("");
    setError("");
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totalUnits = items.reduce((sum, it) => sum + it.total, 0);

  const handleSaveReceipt = () => {
    if (items.length === 0) {
      setError("أضف منتجاً واحداً على الأقل");
      return;
    }

    // تحديث المخزون داخل الفئات
    const updatedCategories = categories.map((cat) => ({
      ...cat,
      items: cat.items.map((product) => {
        const related = items.filter((it) => it.productId === product.id);
        if (related.length === 0) return product;

        const variants = product.variants ?? [];
        if (variants.length > 0) {
          const nextVariants = variants.map((v) => {
            const add = related
              .filter((it) => it.variantId === v.id)
              .reduce((sum, it) => sum + it.total, 0);
            return add > 0 ? { ...v, stock: roundQty(v.stock + add) } : v;
          });
          return {
            ...product,
            variants: nextVariants,
            stock: nextVariants.reduce((sum, v) => sum + v.stock, 0),
            updatedAt: Date.now(),
          };
        }

        const add = related
          .filter((it) => !it.variantId)
          .reduce((sum, it) => sum + it.total, 0);
        return add > 0
          ? { ...product, stock: roundQty(product.stock + add), updatedAt: Date.now() }
          : product;
      }),
    }));

    onCategoriesChange(updatedCategories);
    saveCategories(updatedCategories, branchId);

    const receipt: StockReceipt = {
      id: generateId(),
      receiptNumber: generateStockReceiptNumber(branchId),
      supplierName: supplierName.trim() || undefined,
      invoiceNumber: invoiceNumber.trim() || undefined,
      items,
      totalUnits: roundQty(totalUnits),
      createdAt: Date.now(),
      branchId,
    };
    const existing = getStockReceipts(branchId);
    saveStockReceipts([receipt, ...existing], branchId);

    setSaved(true);
    setTimeout(() => {
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black animate-fade-in" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground"
          aria-label="العودة"
        >
          <ArrowRight size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold gold-text flex items-center gap-2">
            <PackagePlus size={18} className="text-gold" />
            وصل الاستلام
          </h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            إدخال مخزون جديد عن طريق الصناديق والوحدات
          </p>
        </div>
        <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold text-gold numeric shrink-0">
          {items.length} سطر · {totalUnits.toFixed(2)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-28">
        {/* بيانات الوصل */}
        <div className="glass-card rounded-2xl border border-gold/20 p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">المورّد (اختياري)</label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="اسم المورّد"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory focus:outline-none focus:border-gold/50"
                dir="rtl"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">رقم الفاتورة (اختياري)</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="رقم الفاتورة"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory focus:outline-none focus:border-gold/50"
                dir="ltr"
              />
            </div>
          </div>
        </div>

        {/* بحث + مسح */}
        <div className="glass-card rounded-2xl border border-gold/20 p-3 space-y-2">
          <div className="flex items-center gap-2 rounded-xl border border-gold/20 bg-white/5 px-3">
            <Search size={16} className="text-gold shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث باسم المادة أو الباركود..."
              className="flex-1 bg-transparent py-2.5 text-xs text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
              dir="rtl"
            />
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="p-1.5 rounded-lg bg-gold/10 border border-gold/30 text-gold shrink-0"
              aria-label="مسح بالكاميرا"
            >
              <ScanBarcode size={16} />
            </button>
          </div>

          {/* الفئات */}
          <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
            <button
              type="button"
              onClick={() => setSelectedCatId(null)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-medium border ${
                selectedCatId === null
                  ? "gold-gradient text-black border-transparent"
                  : "border-white/10 bg-white/5 text-muted-foreground"
              }`}
            >
              الكل
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCatId(cat.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-medium border ${
                  selectedCatId === cat.id
                    ? "gold-gradient text-black border-transparent"
                    : "border-white/10 bg-white/5 text-muted-foreground"
                }`}
              >
                {cat.icon} {cat.name}
              </button>
            ))}
          </div>

          {/* شبكة المنتجات */}
          <div className="grid grid-cols-2 gap-2 max-h-[35vh] overflow-y-auto pt-1">
            {filteredProducts.length === 0 ? (
              <p className="col-span-2 text-center text-[11px] text-muted-foreground py-4">
                لا توجد نتائج
              </p>
            ) : (
              filteredProducts.map(({ product, categoryId }) => {
                const hasVariants = (product.variants ?? []).length > 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => pickProduct(product, categoryId)}
                    className={`rounded-xl border p-2.5 text-right transition ${
                      picked?.product.id === product.id && !picked?.variant
                        ? "border-gold bg-gold/10"
                        : "border-white/10 bg-white/[0.03] hover:border-gold/40"
                    }`}
                  >
                    <p className="text-[11px] font-bold text-ivory truncate">{product.name}</p>
                    <p className="text-[9px] text-muted-foreground mt-0.5 numeric">
                      المخزون: {product.stock}
                      {product.unitsPerBox ? ` · ${product.unitsPerBox}/صندوق` : ""}
                    </p>
                    {hasVariants && (
                      <p className="text-[9px] text-gold mt-0.5">
                        {product.variants.length} متغير
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* المتغيرات عند اختيار منتج له متغيرات */}
        {picked && (picked.product.variants ?? []).length > 0 && !picked.variant && (
          <div className="glass-card rounded-2xl border border-gold/25 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-gold">اختر المتغير:</p>
            <div className="space-y-1.5">
              {(picked.product.variants ?? []).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => pickProduct(picked.product, picked.categoryId, v)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-right hover:border-gold/40"
                >
                  <span className="text-[11px] text-ivory truncate">{v.name}</span>
                  <span className="text-[10px] text-muted-foreground numeric shrink-0">
                    {v.stock} · {v.unitsPerBox ?? 0}/صندوق
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* بطاقة إدخال الكمية للمنتج/المتغير المختار */}
        {picked && ((picked.product.variants ?? []).length === 0 || picked.variant) && (
          <div className="glass-card rounded-2xl border border-gold/30 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gold truncate">
                {picked.variant
                  ? `${picked.product.name} — ${picked.variant.name}`
                  : picked.product.name}
              </p>
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="text-muted-foreground p-1"
              >
                <Minus size={14} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                  <Calendar size={11} /> تاريخ الاستلام
                </label>
                <input
                  type="date"
                  value={receiveDate}
                  onChange={(e) => setReceiveDate(e.target.value)}
                  className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory numeric focus:outline-none focus:border-gold/50"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                  <Calendar size={11} /> تاريخ الصلاحية
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory numeric focus:outline-none focus:border-gold/50"
                  dir="ltr"
                />
              </div>
            </div>

            {pickedIsWeighted ? (
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">
                  الوزن (كغ)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={unitsInput}
                  onChange={(e) => setUnitsInput(cleanDecimal(e.target.value))}
                  placeholder="0.000"
                  className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                    <Box size={11} /> الصناديق
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={boxesInput}
                    onChange={(e) => setBoxesInput(cleanDecimal(e.target.value))}
                    placeholder="0"
                    className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/60"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                    <Layers size={11} /> الوحدات
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={unitsInput}
                    onChange={(e) => setUnitsInput(cleanDecimal(e.target.value))}
                    placeholder="0"
                    className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/60"
                    dir="ltr"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl bg-gold/10 border border-gold/25 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">المجموع</span>
              <span className="text-base font-bold text-gold numeric">
                {computedTotal.toFixed(pickedIsWeighted ? 3 : 0)}{" "}
                {pickedIsWeighted ? "كغ" : "وحدة"}
              </span>
            </div>

            {!pickedIsWeighted && pickedUnitsPerBox > 0 && (
              <p className="text-[10px] text-muted-foreground">
                الصندوق يحتوي على {pickedUnitsPerBox} وحدة ({(parseFloat(cleanDecimal(boxesInput)) || 0)} × {pickedUnitsPerBox} + {parseFloat(cleanDecimal(unitsInput)) || 0})
              </p>
            )}

            <button
              type="button"
              onClick={handleAddItem}
              className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={14} /> إضافة إلى الوصل
            </button>
          </div>
        )}

        {error && <p className="text-[11px] text-red-400">{error}</p>}

        {/* جدول الوصل */}
        {items.length > 0 && (
          <div className="glass-card rounded-2xl border border-gold/25 p-3 space-y-2">
            <p className="text-xs font-bold text-gold">تفاصيل الوصل</p>
            <div className="space-y-1.5">
              {items.map((it, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-ivory truncate">{it.name}</p>
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5">
                      {it.isWeighted
                        ? `${it.total} كغ`
                        : `${it.boxes} صندوق × ${it.unitsPerBox} + ${it.units} = ${it.total} وحدة`}
                    </p>
                    <p className="text-[9px] text-muted-foreground numeric">
                      استلام: {it.receiveDate}
                      {it.expiryDate ? ` · صلاحية: ${it.expiryDate}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    className="p-1 text-red-400/70 shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* شريط الحفظ السفلي */}
      <div className="fixed bottom-0 inset-x-0 z-[80] glass-card-strong border-t border-gold/25 px-4 py-3">
        <button
          type="button"
          onClick={handleSaveReceipt}
          disabled={items.length === 0 || saved}
          className="w-full py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
        >
          {saved ? (
            <>
              <Check size={16} /> تم الحفظ بنجاح
            </>
          ) : (
            <>
              <PackagePlus size={16} /> تأكيد وحفظ الوصل ({totalUnits.toFixed(2)})
            </>
          )}
        </button>
      </div>

      {scannerOpen && (
        <CameraScanner
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
          label="مسح باركود المادة"
        />
      )}
    </div>
  );
}
