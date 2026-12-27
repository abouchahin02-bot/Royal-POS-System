import { useMemo, useState, useEffect } from "react";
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
  X,
  ChevronDown,
  ClipboardList,
  ChevronUp,
  Tag,
} from "lucide-react";
import type { CatalogCategory, Product, ProductVariant, StockReceipt, StockReceiptItem } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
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
  const { t, language } = useLanguage();
  const branchId = getActiveBranchId() ?? "main";

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [picked, setPicked] = useState<PickedTarget | null>(null);

  // ✅ رأس الوصل الموحّد
  const [currentReceiptNumber] = useState<string>(() =>
    generateStockReceiptNumber(branchId),
  );
  const [receiveDate, setReceiveDate] = useState(todayStr());
  const [supplierName, setSupplierName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [fieldCategoryId, setFieldCategoryId] = useState<string>(UNCATEGORIZED_ID);
  const [showFieldMenu, setShowFieldMenu] = useState(false);

  // بيانات المنتج الحالي
  const [expiryDate, setExpiryDate] = useState("");
  const [unitsInput, setUnitsInput] = useState("");
  const [boxesInput, setBoxesInput] = useState("");
  const [bagsInput, setBagsInput] = useState("");

  const [items, setItems] = useState<StockReceiptItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [showAddProductModal, setShowAddProductModal] = useState(false);

  // ✅ سجل وصلات الاستلام (نافذة منبثقة)
  const [receiptsHistory, setReceiptsHistory] = useState<StockReceipt[]>(() =>
    getStockReceipts(branchId),
  );
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  useEffect(() => {
    setReceiptsHistory(getStockReceipts(branchId));
  }, [branchId]);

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

  const pickedBagsCount = parseFloat(cleanDecimal(bagsInput)) || 0;

  const computedTotal = picked
    ? pickedIsWeighted
      ? roundQty(pickedBagsCount * pickedUnitsPerBox)
      : roundQty(
          (parseFloat(cleanDecimal(boxesInput)) || 0) * pickedUnitsPerBox +
            (parseFloat(cleanDecimal(unitsInput)) || 0),
        )
    : 0;

  const pickProduct = (product: Product, categoryId: string, variant?: ProductVariant) => {
    setPicked({ product, variant, categoryId });
    setUnitsInput("");
    setBoxesInput("");
    setBagsInput("");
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
    setError(t("الباركود غير مسجل", "Barcode not registered"));
    setScannerOpen(false);
  };

  const handleAddItem = () => {
    if (!picked) return;
    if (computedTotal <= 0) {
      setError(t("أدخل كمية أكبر من صفر", "Enter a quantity greater than zero"));
      return;
    }
    if (pickedIsWeighted && pickedUnitsPerBox <= 0) {
      setError(t(
        "هذا المنتج بالميزان ولا يحتوي على وزن الكيس (كم 1كغ في الكيس). أدخله من إدارة المنتجات.",
        "This weighted product has no bag weight (kg per bag). Set it in product management."
      ));
      return;
    }
    if (!pickedIsWeighted && pickedUnitsPerBox <= 0 && (parseFloat(cleanDecimal(boxesInput)) || 0) > 0) {
      setError(t(
        "هذا المنتج لا يحتوي على عدد وحدات في الصندوق. أدخله من إدارة المنتجات.",
        "This product has no units per box. Set it in product management."
      ));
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
      units: pickedIsWeighted ? 0 : parseFloat(cleanDecimal(unitsInput)) || 0,
      boxes: pickedIsWeighted ? pickedBagsCount : parseFloat(cleanDecimal(boxesInput)) || 0,
      unitsPerBox: pickedUnitsPerBox,
      total: computedTotal,
      receiveDate: receiveDate || todayStr(),
      expiryDate: expiryDate || undefined,
    };

    setItems((prev) => [newItem, ...prev]);
    setPicked(null);
    setUnitsInput("");
    setBoxesInput("");
    setBagsInput("");
    setExpiryDate("");
    setError("");
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totalUnits = items.reduce((sum, it) => sum + it.total, 0);

  const handleSaveReceipt = () => {
    if (items.length === 0) {
      setError(t("أضف منتجاً واحداً على الأقل", "Add at least one product"));
      return;
    }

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
      receiptNumber: currentReceiptNumber,
      supplierName: supplierName.trim() || undefined,
      invoiceNumber: invoiceNumber.trim() || undefined,
      items,
      totalUnits: roundQty(totalUnits),
      createdAt: Date.now(),
      branchId,
    };
    const existing = getStockReceipts(branchId);
    const nextReceipts = [receipt, ...existing];
    saveStockReceipts(nextReceipts, branchId);

    setReceiptsHistory(nextReceipts);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("royal-pos:stock-receipt-saved", { detail: { branchId } }),
      );
    }

    setItems([]);
    setSupplierName("");
    setInvoiceNumber("");
    setFieldCategoryId(UNCATEGORIZED_ID);
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  };

  const handleDeleteReceiptFromHistory = (receiptId: string) => {
    const next = receiptsHistory.filter((r) => r.id !== receiptId);
    setReceiptsHistory(next);
    saveStockReceipts(next, branchId);
  };

  const handleSaveNewProduct = (newProduct: Product) => {
    const targetCategoryId = newProduct.categoryId || UNCATEGORIZED_ID;
    const updatedCategories = categories.map((cat) =>
      cat.id === targetCategoryId
        ? { ...cat, items: [...cat.items, newProduct] }
        : cat,
    );
    onCategoriesChange(updatedCategories);
    saveCategories(updatedCategories, branchId);
    setShowAddProductModal(false);
    pickProduct(newProduct, targetCategoryId);
  };

  const allProducts = useMemo(() => categories.flatMap((c) => c.items), [categories]);
  const selectedFieldCategory = categories.find((c) => c.id === fieldCategoryId);

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-black animate-fade-in"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      {/* ✅ الشريط العلوي: زر سجل الوصلات على اليسار */}
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground"
          aria-label={t("العودة", "Back")}
        >
          <ArrowRight size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold gold-text flex items-center gap-2">
            <PackagePlus size={18} className="text-gold" />
            {t("وصل الاستلام", "Stock Receipt")}
          </h2>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {t("إدخال مخزون جديد عن طريق الصناديق والوحدات", "Add new stock by boxes and units")}
          </p>
        </div>

        {/* ✅ زر سجل الوصلات على اليسار */}
        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          className="shrink-0 flex items-center gap-1.5 rounded-xl border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-[10px] font-semibold text-gold hover:bg-gold/20 transition"
          title={t("سجل وصلات الاستلام", "Stock receipts history")}
        >
          <ClipboardList size={14} />
          <span>{t("سجل الوصلات", "History")}</span>
          {receiptsHistory.length > 0 && (
            <span className="rounded-full bg-gold/25 px-1.5 py-0.5 text-[9px] numeric">
              {toLatinDigits(String(receiptsHistory.length))}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-28">
        {/* ✅ رأس الوصل: رقم تسلسلي + المورد + المجال + التاريخ */}
        <div className="glass-card rounded-2xl border border-gold/20 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-gold flex items-center gap-1.5">
              <Tag size={13} /> {t("بيانات الوصل", "Receipt Info")}
            </p>
            <span className="text-[10px] text-gold numeric">{currentReceiptNumber}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">{t("المورّد (اختياري)", "Supplier (optional)")}</label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={t("اسم المورّد", "Supplier name")}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory focus:outline-none focus:border-gold/50"
                dir={language === "ar" ? "rtl" : "ltr"}
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">{t("رقم الفاتورة (اختياري)", "Invoice no. (optional)")}</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder={t("رقم الفاتورة", "Invoice number")}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory focus:outline-none focus:border-gold/50"
                dir="ltr"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                <Calendar size={11} /> {t("تاريخ الاستلام", "Receive date")}
              </label>
              <input
                type="date"
                value={receiveDate}
                onChange={(e) => setReceiveDate(e.target.value)}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
              />
            </div>

            {/* المجال (الفئة) */}
            <div className="relative">
              <label className="text-[10px] text-muted-foreground block mb-1">{t("المجال (الفئة)", "Field (Category)")}</label>
              <button
                type="button"
                onClick={() => setShowFieldMenu((v) => !v)}
                className="w-full flex items-center justify-between gap-1 bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory focus:outline-none focus:border-gold/50"
              >
                <span className="truncate">
                  {selectedFieldCategory
                    ? `${selectedFieldCategory.icon ? `${selectedFieldCategory.icon} ` : ""}${selectedFieldCategory.name}`
                    : t("بدون مجال", "No field")}
                </span>
                <ChevronDown size={14} className="text-gold shrink-0" />
              </button>

              {showFieldMenu && (
                <>
                  <div className="fixed inset-0 z-[75]" onClick={() => setShowFieldMenu(false)} />
                  <div className="absolute right-0 left-0 z-[80] mt-1 max-h-44 overflow-y-auto rounded-xl border border-gold/30 bg-[#15130f] p-1 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setFieldCategoryId(UNCATEGORIZED_ID);
                        setShowFieldMenu(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-[11px] text-muted-foreground hover:bg-white/5"
                    >
                      <span>{t("بدون مجال", "No field")}</span>
                      {fieldCategoryId === UNCATEGORIZED_ID && <Check size={12} className="text-gold" />}
                    </button>
                    {categories
                      .filter((c) => c.id !== UNCATEGORIZED_ID)
                      .map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setFieldCategoryId(cat.id);
                            setShowFieldMenu(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-[11px] hover:bg-gold/10 ${
                            fieldCategoryId === cat.id ? "text-gold font-bold" : "text-ivory"
                          }`}
                        >
                          <span className="truncate">
                            {cat.icon ? `${cat.icon} ` : ""}
                            {cat.name}
                          </span>
                          {fieldCategoryId === cat.id && <Check size={12} className="text-gold" />}
                        </button>
                      ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* بحث + مسح + زر إضافة منتج جديد */}
        <div className="glass-card rounded-2xl border border-gold/20 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-xl border border-gold/20 bg-white/5 px-3">
              <Search size={16} className="text-gold shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("ابحث باسم المادة أو الباركود...", "Search by product or barcode...")}
                className="flex-1 bg-transparent py-2.5 text-xs text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
                dir={language === "ar" ? "rtl" : "ltr"}
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="p-1.5 rounded-lg bg-gold/10 border border-gold/30 text-gold shrink-0"
                aria-label={t("مسح بالكاميرا", "Scan with camera")}
              >
                <ScanBarcode size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddProductModal(true)}
              className="shrink-0 h-10 px-3 rounded-xl gold-gradient text-black text-xs font-bold flex items-center gap-1"
            >
              <Plus size={15} />
              {t("منتج جديد", "New Product")}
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
              {t("الكل", "All")}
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
                {t("لا توجد نتائج", "No results")}
              </p>
            ) : (
              filteredProducts.map(({ product, categoryId }) => {
                const hasVariants = (product.variants ?? []).length > 0;
                const isW = Boolean(product.isWeighted);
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
                      {t("المخزون:", "Stock:")} {product.stock}
                      {product.unitsPerBox
                        ? isW
                          ? ` · ${product.unitsPerBox} ${t("كغ/كيس", "kg/bag")}`
                          : ` · ${product.unitsPerBox}${t("/صندوق", "/box")}`
                        : ""}
                    </p>
                    {hasVariants && (
                      <p className="text-[9px] text-gold mt-0.5">
                        {t(`${product.variants.length} متغير`, `${product.variants.length} variants`)}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* المتغيرات */}
        {picked && (picked.product.variants ?? []).length > 0 && !picked.variant && (
          <div className="glass-card rounded-2xl border border-gold/25 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-gold">{t("اختر المتغير:", "Choose variant:")}</p>
            <div className="space-y-1.5">
              {(picked.product.variants ?? []).map((v) => {
                const vIsW = Boolean(v.isWeighted ?? picked.product.isWeighted);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => pickProduct(picked.product, picked.categoryId, v)}
                    className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-right hover:border-gold/40"
                  >
                    <span className="text-[11px] text-ivory truncate">{v.name}</span>
                    <span className="text-[10px] text-muted-foreground numeric shrink-0">
                      {v.stock} · {v.unitsPerBox ?? 0}{vIsW ? t(" كغ/كيس", " kg/bag") : t("/صندوق", "/box")}
                    </span>
                  </button>
                );
              })}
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

            <div>
              <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                <Calendar size={11} /> {t("تاريخ الصلاحية (اختياري)", "Expiry date (optional)")}
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-2.5 py-2 text-xs text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
              />
            </div>

            {pickedIsWeighted ? (
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                  <Box size={11} /> {t("عدد الأكياس", "Number of bags")}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={bagsInput}
                  onChange={(e) => setBagsInput(cleanDecimal(e.target.value))}
                  placeholder="0"
                  className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                    <Box size={11} /> {t("الصناديق", "Boxes")}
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
                    <Layers size={11} /> {t("الوحدات", "Units")}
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
              <span className="text-[11px] text-muted-foreground">{t("المجموع", "Total")}</span>
              <span className="text-base font-bold text-gold" dir="ltr">
                {pickedIsWeighted
                  ? `${roundQty(computedTotal)} ${t("كغ", "kg")}`
                  : `${Math.round(computedTotal)} ${t("وحدة", "units")}`}
              </span>
            </div>

            {pickedIsWeighted && pickedUnitsPerBox > 0 && (
              <p className="text-[10px] text-muted-foreground">
                {t(
                  `الكيس يحتوي على ${pickedUnitsPerBox} كغ (${pickedBagsCount} × ${pickedUnitsPerBox} = ${roundQty(computedTotal)} كغ)`,
                  `Bag contains ${pickedUnitsPerBox} kg (${pickedBagsCount} × ${pickedUnitsPerBox} = ${roundQty(computedTotal)} kg)`
                )}
              </p>
            )}

            {!pickedIsWeighted && pickedUnitsPerBox > 0 && (
              <p className="text-[10px] text-muted-foreground">
                {t(
                  `الصندوق يحتوي على ${pickedUnitsPerBox} وحدة (${parseFloat(cleanDecimal(boxesInput)) || 0} × ${pickedUnitsPerBox} + ${parseFloat(cleanDecimal(unitsInput)) || 0})`,
                  `Box contains ${pickedUnitsPerBox} units (${parseFloat(cleanDecimal(boxesInput)) || 0} × ${pickedUnitsPerBox} + ${parseFloat(cleanDecimal(unitsInput)) || 0})`
                )}
              </p>
            )}

            <button
              type="button"
              onClick={handleAddItem}
              className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={14} /> {t("إضافة إلى الوصل", "Add to receipt")}
            </button>
          </div>
        )}

        {error && <p className="text-[11px] text-red-400">{error}</p>}

        {/* جدول الوصل الحالي */}
        {items.length > 0 && (
          <div className="glass-card rounded-2xl border border-gold/25 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gold">{t("تفاصيل الوصل الحالي", "Current Receipt Details")}</p>
              <span className="text-[10px] text-muted-foreground numeric">{t(`${items.length} صنف`, `${items.length} items`)}</span>
            </div>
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
                        ? t(`${it.boxes} كيس × ${it.unitsPerBox} كغ = ${it.total} كغ`, `${it.boxes} bags × ${it.unitsPerBox} kg = ${it.total} kg`)
                        : t(`${it.boxes} صندوق × ${it.unitsPerBox} + ${it.units} = ${it.total} وحدة`, `${it.boxes} boxes × ${it.unitsPerBox} + ${it.units} = ${it.total} units`)}
                    </p>
                    {it.expiryDate && (
                      <p className="text-[9px] text-muted-foreground numeric">
                        {t("صلاحية:", "Expiry:")} {it.expiryDate}
                      </p>
                    )}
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
              <Check size={16} /> {t("تم الحفظ بنجاح", "Saved successfully")}
            </>
          ) : (
            <>
              <PackagePlus size={16} /> {t(`تأكيد وحفظ الوصل (${totalUnits.toFixed(2)})`, `Confirm & Save Receipt (${totalUnits.toFixed(2)})`)}
            </>
          )}
        </button>
      </div>

      {scannerOpen && (
        <CameraScanner
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
          label={t("مسح باركود المادة", "Scan product barcode")}
        />
      )}

      {showAddProductModal && (
        <AddProductModal
          existingProducts={allProducts}
          categories={categories}
          onSave={handleSaveNewProduct}
          onClose={() => setShowAddProductModal(false)}
        />
      )}

      {/* ✅ نافذة سجل وصلات الاستلام المنبثقة */}
      {showHistoryModal && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-4 animate-fade-in"
          dir={language === "ar" ? "rtl" : "ltr"}
        >
          <div className="absolute inset-0 bg-black/75" onClick={() => setShowHistoryModal(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-4 animate-slide-up max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold gold-text flex items-center gap-1.5">
                <ClipboardList size={16} />
                {t(`سجل وصلات الاستلام (${toLatinDigits(String(receiptsHistory.length))})`, `Stock Receipts History (${receiptsHistory.length})`)}
              </h3>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"
              >
                <X size={18} />
              </button>
            </div>

            {receiptsHistory.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-8">
                {t("لا توجد وصلات استلام محفوظة بعد.", "No stock receipts saved yet.")}
              </p>
            ) : (
              <div className="space-y-1.5">
                {receiptsHistory.map((r) => {
                  const isExpanded = expandedReceiptId === r.id;
                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedReceiptId(isExpanded ? null : r.id)}
                        className="w-full flex items-center justify-between gap-2 p-2.5 text-right"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gold numeric">{r.receiptNumber}</p>
                          <p className="text-[9px] text-muted-foreground numeric mt-0.5">
                            {new Date(r.createdAt).toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")} · {t(`${r.items.length} صنف`, `${r.items.length} items`)} · {roundQty(r.totalUnits)} {t("إجمالي", "total")}
                          </p>
                          {r.supplierName && (
                            <p className="text-[9px] text-muted-foreground">{t("المورد:", "Supplier:")} {r.supplierName}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteReceiptFromHistory(r.id);
                            }}
                            className="p-1 text-red-400/70"
                          >
                            <Trash2 size={13} />
                          </button>
                          {isExpanded ? <ChevronUp size={15} className="text-muted-foreground" /> : <ChevronDown size={15} className="text-muted-foreground" />}
                        </div>
                      </button>
                      {isExpanded && (
                        <div className="border-t border-white/10 px-2.5 py-2 space-y-1.5">
                          {r.items.map((it, idx) => (
                            <div key={idx} className="rounded-lg bg-black/20 px-2 py-1.5">
                              <p className="text-[10px] font-semibold text-ivory">{it.name}</p>
                              <p className="text-[9px] text-muted-foreground numeric">
                                {it.isWeighted
                                  ? t(`${it.boxes} كيس × ${it.unitsPerBox} كغ = ${it.total} كغ`, `${it.boxes} bags × ${it.unitsPerBox} kg = ${it.total} kg`)
                                  : t(`${it.boxes} صندوق × ${it.unitsPerBox} + ${it.units} = ${it.total} وحدة`, `${it.boxes} boxes × ${it.unitsPerBox} + ${it.units} = ${it.total} units`)}
                              </p>
                              <p className="text-[9px] text-muted-foreground numeric">
                                {t("استلام:", "Received:")} {it.receiveDate}
                                {it.expiryDate ? ` · ${t("صلاحية:", "Expiry:")} ${it.expiryDate}` : ""}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// ✅ نافذة إضافة منتج جديد
// ============================================================
function AddProductModal({
  existingProducts,
  categories,
  onSave,
  onClose,
}: {
  existingProducts: Product[];
  categories: CatalogCategory[];
  onSave: (product: Product) => void;
  onClose: () => void;
}) {
  const { settings } = useSettings();
  const { t, language } = useLanguage();

  const [searchQuery, setSearchQuery] = useState("");
  const [parentProductId, setParentProductId] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [unitsPerBox, setUnitsPerBox] = useState("");
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [isWeightedProduct, setIsWeightedProduct] = useState(false);
  const [isWeightedVariant, setIsWeightedVariant] = useState(false);
  const [variantName, setVariantName] = useState("");

  const [categoryId, setCategoryId] = useState<string>(UNCATEGORIZED_ID);
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  const numericPrice = parseFloat(cleanDecimal(price)) || 0;
  const numericCost = parseFloat(cleanDecimal(cost)) || 0;
  const profit = numericPrice - numericCost;
  const marginPercent = numericPrice > 0 ? (profit / numericPrice) * 100 : 0;
  const isLoss = profit < 0;

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const selectedParent = existingProducts.find((p) => p.id === parentProductId);

  const isWeightedContext = selectedParent ? isWeightedVariant : isWeightedProduct;

  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return existingProducts;
    const q = searchQuery.trim().toLowerCase();
    return existingProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)),
    );
  }, [existingProducts, searchQuery]);

  const canSave = selectedParent
    ? variantName.trim().length > 0 && numericPrice > 0
    : searchQuery.trim().length > 0 && numericPrice > 0;

  const handleSave = () => {
    if (!canSave) return;

    if (selectedParent) {
      const newVariant: ProductVariant = {
        id: generateId(),
        name: variantName.trim(),
        price: numericPrice,
        cost: numericCost,
        stock: 0,
        stockAlert: 5,
        isWeighted: isWeightedVariant,
        unitsPerBox: parseFloat(cleanDecimal(unitsPerBox)) || 0,
      };
      const updatedProduct: Product = {
        ...selectedParent,
        variants: [...(selectedParent.variants || []), newVariant],
        updatedAt: Date.now(),
      };
      onSave(updatedProduct);
    } else {
      const product: Product = {
        id: generateId(),
        name: searchQuery.trim(),
        price: numericPrice,
        cost: numericCost,
        stock: 0,
        stockAlert: 5,
        categoryId: categoryId || UNCATEGORIZED_ID,
        isWeighted: isWeightedProduct,
        unitsPerBox: parseFloat(cleanDecimal(unitsPerBox)) || 0,
        variants: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onSave(product);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-4 animate-fade-in"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-sm p-6 animate-slide-up max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold gold-text">{t("إضافة منتج جديد", "Add New Product")}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              {t("البحث في المنتجات السابقة (اختياري)", "Search previous products (optional)")}
            </label>
            <div className="relative">
              <input
                type="text"
                value={isDropdownOpen ? searchQuery : selectedParent ? selectedParent.name : searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsDropdownOpen(true);
                  setParentProductId("");
                }}
                onFocus={() => {
                  setIsDropdownOpen(true);
                  if (selectedParent) setSearchQuery("");
                }}
                onBlur={() => setTimeout(() => setIsDropdownOpen(false), 150)}
                placeholder={t("ابحث عن منتج مسجل...", "Search for an existing product...")}
                className="w-full rounded-lg border border-gold/20 bg-white/5 px-3 py-2.5 pl-9 text-sm text-ivory placeholder:text-muted-foreground/50 focus:border-gold/50 focus:outline-none"
              />
              <ChevronDown size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold" />
              {isDropdownOpen && (
                <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gold/30 bg-[#15130f] shadow-lg">
                  {filteredProducts.length > 0 ? (
                    filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setParentProductId(p.id);
                          setSearchQuery(p.name);
                          setIsDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-right text-xs transition hover:bg-gold/15 ${
                          parentProductId === p.id ? "bg-gold/10 text-gold" : "text-ivory"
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
                      {t("لا توجد نتائج مطابقة (سيتم حفظه كمنتج جديد)", "No matches (will save as new product)")}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {selectedParent && (
            <div>
              <label className="text-xs text-gold mb-1 block">
                {t(`اسم المتغير (داخل: ${selectedParent.name})`, `Variant name (inside: ${selectedParent.name})`)}
              </label>
              <input
                type="text"
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                placeholder={t("أدخل اسم المتغير", "Enter variant name")}
                className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/60"
                autoFocus
                dir={language === "ar" ? "rtl" : "ltr"}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">{t("سعر البيع", "Sale Price")}</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(cleanDecimal(e.target.value))}
                placeholder="0.00"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
                step="0.01"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">{t("التكلفة", "Cost")}</label>
              <input
                type="number"
                value={cost}
                onChange={(e) => setCost(cleanDecimal(e.target.value))}
                placeholder="0.00"
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
                step="0.01"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              {isWeightedContext ? t("كم 1كغ في الكيس", "kg per bag") : t("عدد الوحدات في الصندوق", "Units per box")}
            </label>
            <input
              type="number"
              value={unitsPerBox}
              onChange={(e) => setUnitsPerBox(cleanDecimal(e.target.value))}
              placeholder={isWeightedContext ? t("مثال: 5 كغ", "e.g. 5 kg") : t("مثال: 25", "e.g. 25")}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
              dir="ltr"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-gold/20 bg-white/[0.04] px-3 py-2 text-xs">
            <span className="text-muted-foreground">{t("نسبة الربح", "Profit Margin")}</span>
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

          {!selectedParent && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-muted-foreground block mb-1">{t("الفئة (اختياري)", "Category (optional)")}</span>
                <span className="truncate text-xs font-medium text-ivory block">
                  {selectedCategory
                    ? `${selectedCategory.icon ? `${selectedCategory.icon} ` : ""}${selectedCategory.name}`
                    : t("بدون فئة", "No category")}
                </span>
              </div>
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCategoryMenu((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-gold shadow-[0_0_18px_rgba(212,175,55,0.18)] transition-all hover:bg-white/20 active:scale-95"
                >
                  <ChevronDown size={16} className={`transition-transform ${showCategoryMenu ? "rotate-180" : ""}`} />
                </button>
                {showCategoryMenu && (
                  <>
                    <div className="fixed inset-0 z-[95]" onClick={() => setShowCategoryMenu(false)} />
                    <div className="absolute left-0 z-[100] mt-2 max-h-48 w-44 overflow-y-auto rounded-xl border border-gold/30 bg-[#15130f] p-1 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryId(UNCATEGORIZED_ID);
                          setShowCategoryMenu(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-[11px] text-muted-foreground hover:bg-white/5"
                      >
                        <span>{t("بدون فئة", "No category")}</span>
                        {categoryId === UNCATEGORIZED_ID && <Check size={12} className="text-gold" />}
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
                            {categoryId === cat.id && <Check size={12} className="text-gold" />}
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
              {t("إدراج هذا المنتج في إدارة المنتجات", "Add this product to catalog")}
            </label>
            <label className="mt-2 flex items-center gap-2 text-xs text-ivory">
              <input
                type="checkbox"
                checked={isWeightedProduct}
                onChange={(e) => setIsWeightedProduct(e.target.checked)}
                className="h-4 w-4 accent-[#d4af37]"
              />
              {t("منتج بالميزان (بالوزن)", "Weighted product (by scale)")}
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
            {t("متغير بالميزان (بالوزن)", "Weighted variant (by scale)")}
          </label>
        )}

        <button
          onClick={handleSave}
          disabled={!canSave}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          <Plus size={16} />
          {t("حفظ وإضافة للوصل", "Save & Add to Receipt")}
        </button>
      </div>
    </div>
  );
}
