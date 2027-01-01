import { useState, useMemo } from "react";
import { X, Plus, ChevronDown, Check, Search } from "lucide-react";
import type { CatalogCategory, Product, ProductVariant } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { generateId } from "../services/localDB";
import { useSettings } from "../context/SettingsContext";
import { useLanguage, translateCategoryName } from "../lib/language";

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
  const { t, language } = useLanguage();
  const hasBarcode = barcode !== "بدون باركود";

  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [saveToCatalog, setSaveToCatalog] = useState(hasBarcode);

  // خيار الوزن للمنتج بدون متغير
  const [isWeightedProduct, setIsWeightedProduct] = useState(false);
  // خيار الوزن للمتغير
  const [isWeightedVariant, setIsWeightedVariant] = useState(false);

  // حقل اسم المنتج (بحث ذكي)
  const [productName, setProductName] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  // المنتج الأب (إذا تم اختيار منتج مسجل) + اسم المتغير
  const [parentProductId, setParentProductId] = useState<string>("");
  const [variantName, setVariantName] = useState("");

  const [categoryId, setCategoryId] = useState<string>(UNCATEGORIZED_ID);
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  const numericPrice = parseFloat(cleanNumber(price)) || 0;
  const numericCost = parseFloat(cleanNumber(cost)) || 0;
  const profit = numericPrice - numericCost;
  const marginPercent = numericPrice > 0 ? (profit / numericPrice) * 100 : 0;
  const isLoss = profit < 0;

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const selectedParent = existingProducts.find((p) => p.id === parentProductId);

  const hasVariantName = variantName.trim().length > 0;

  // اقتراحات المنتجات أثناء الكتابة
  const suggestions = useMemo(() => {
    const q = productName.trim().toLowerCase();
    if (!q) return existingProducts.slice(0, 8);
    return existingProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [existingProducts, productName]);

  const handleSelectSuggestion = (p: Product) => {
    setParentProductId(p.id);
    setProductName(p.name);
    setIsWeightedProduct(false);
    setShowSuggestions(false);
  };

  const handleClearParent = () => {
    setParentProductId("");
    setProductName("");
    setVariantName("");
    setIsWeightedVariant(false);
    setIsWeightedProduct(false);
    setShowSuggestions(false);
  };

  // شرط الحفظ
  const canSave = selectedParent
    ? hasVariantName && numericPrice > 0
    : productName.trim().length > 0 && numericPrice > 0;

  const handleSave = () => {
    if (!canSave) return;

    // 1) إضافة متغير لمنتج مسجل
    if (selectedParent) {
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
        // تحديث خاصية الوزن للمنتج الأب أيضاً
        isWeighted: Boolean(selectedParent.isWeighted || newVariant.isWeighted),
        updatedAt: Date.now(),
      };

      onSave(updatedProduct, true);
      return;
    }

    // 2) منتج جديد (مع متغير أو بدونه)
    const newProductVariants: ProductVariant[] = [];

    if (hasVariantName) {
      newProductVariants.push({
        id: generateId(),
        name: variantName.trim(),
        barcode: hasBarcode ? toLatinDigits(barcode) : undefined,
        price: numericPrice,
        cost: numericCost,
        stock: 0,
        stockAlert: 5,
        isWeighted: isWeightedVariant,
        unitsPerBox: 0,
      });
    }

    const product: Product = {
      id: generateId(),
      name: productName.trim(),
      barcode:
        newProductVariants.length > 0
          ? undefined
          : hasBarcode
            ? barcode
            : undefined,
      price: numericPrice,
      cost: numericCost,
      stock: 0,
      stockAlert: 5,
      categoryId: categoryId || UNCATEGORIZED_ID,
      isWeighted:
        newProductVariants.length > 0
          ? newProductVariants.some((v) => v.isWeighted)
          : isWeightedProduct,
      variants: newProductVariants,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    onSave(product, saveToCatalog);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        className="relative glass-card-strong rounded-2xl w-full max-w-sm p-6 animate-slide-up max-h-[90vh] overflow-y-auto"
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold gold-text">
            {t("إضافة منتج جديد", "Add New Product")}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div
          className={
            hasBarcode
              ? "mb-3 px-3 py-2 rounded-lg bg-gold/10 border border-gold/20"
              : "hidden"
          }
        >
          <span className="text-[10px] text-muted-foreground">
            {t("الباركود", "Barcode")}
          </span>
          <input
            type="text"
            value={barcode}
            readOnly
            aria-label={t("الباركود", "Barcode")}
            className="mt-1 w-full bg-transparent text-sm font-mono font-medium tracking-wider text-gold focus:outline-none"
            dir="ltr"
          />
        </div>

        <div className="space-y-3">
          {/* حقل اسم المنتج مع بحث ذكي */}
          <div className="relative">
            <label className="text-xs text-muted-foreground mb-1 block">
              {t(
                "اسم المنتج (ابحث أو اكتب اسماً جديداً)",
                "Product name (search or type new)",
              )}
            </label>
            <div className="relative">
              <input
                type="text"
                value={productName}
                onChange={(e) => {
                  setProductName(e.target.value);
                  setShowSuggestions(true);
                  if (parentProductId) setParentProductId("");
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                placeholder={t(
                  "اكتب أو ابحث عن منتج...",
                  "Type or search product...",
                )}
                className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2.5 pl-9 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
                autoFocus
                dir={language === "ar" ? "rtl" : "ltr"}
              />
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold"
              />
            </div>

            {/* قائمة الاقتراحات */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gold/30 bg-[#15130f] shadow-lg">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(p);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2 text-right text-xs transition hover:bg-gold/15 ${
                      parentProductId === p.id
                        ? "bg-gold/10 text-gold"
                        : "text-ivory"
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    {p.barcode && (
                      <span
                        className="numeric ml-2 text-[10px] text-muted-foreground"
                        dir="ltr"
                      >
                        {toLatinDigits(p.barcode)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* مؤشر المنتج الأب المختار */}
            {selectedParent && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-[11px]">
                <span className="truncate text-gold">
                  {t("منتج مسجل:", "Registered product:")} {selectedParent.name}
                </span>
                <button
                  type="button"
                  onClick={handleClearParent}
                  className="text-muted-foreground hover:text-red-300"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          {/* حقل اسم المتغير */}
          {productName.trim().length > 0 && (
            <div>
              <label className="text-xs text-gold mb-1 block">
                {selectedParent
                  ? t(
                      `اسم المتغير (داخل: ${selectedParent.name})`,
                      `Variant name (inside: ${selectedParent.name})`,
                    )
                  : t("اسم المتغير (اختياري)", "Variant name (optional)")}
              </label>
              <input
                type="text"
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                placeholder={t("أدخل اسم المتغير", "Enter variant name")}
                className="w-full bg-white/5 border border-gold/30 rounded-lg px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/60"
                dir={language === "ar" ? "rtl" : "ltr"}
              />
              {!selectedParent && (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {t(
                    "إذا تُرك فارغاً: يُحفظ المنتج فقط. إذا كُتب اسم: يُحفظ المنتج + المتغير.",
                    "If left empty: only the product is saved. If named: product + variant are saved.",
                  )}
                </p>
              )}
            </div>
          )}

          {/* السعر والتكلفة */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                {t("سعر البيع", "Sale Price")}
              </label>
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
              <label className="text-xs text-muted-foreground mb-1 block">
                {t("التكلفة", "Cost")}
              </label>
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

          {/* نسبة الربح */}
          <div className="flex items-center justify-between rounded-lg border border-gold/20 bg-white/[0.04] px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              {t("نسبة الربح", "Profit Margin")}
            </span>
            <div className="flex items-center gap-2 numeric" dir="ltr">
              <span
                className={
                  isLoss
                    ? "font-bold text-red-400"
                    : "font-bold text-emerald-400"
                }
              >
                {profit >= 0 ? "+" : ""}
                {profit.toFixed(2)} {settings.currency}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  isLoss
                    ? "bg-red-500/15 text-red-300"
                    : "bg-gold/15 text-gold"
                }`}
              >
                {marginPercent.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* الفئة */}
          {!selectedParent && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-muted-foreground block mb-1">
                  {t("الفئة (اختياري)", "Category (optional)")}
                </span>
                <span className="truncate text-xs font-medium text-ivory block">
                  {selectedCategory
                    ? `${
                        selectedCategory.icon ? `${selectedCategory.icon} ` : ""
                      }${translateCategoryName(selectedCategory.name, language)}`
                    : t("بدون فئة", "No category")}
                </span>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCategoryMenu((v) => !v)}
                  aria-label={t("اختيار الفئة", "Choose category")}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-gold shadow-[0_0_18px_rgba(212,175,55,0.18)] transition-all hover:bg-white/20 active:scale-95"
                >
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${
                      showCategoryMenu ? "rotate-180" : ""
                    }`}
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
                        <span>{t("بدون فئة", "No category")}</span>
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
                              categoryId === cat.id
                                ? "text-gold font-bold"
                                : "text-ivory"
                            }`}
                          >
                            <span className="truncate">
                              {cat.icon ? `${cat.icon} ` : ""}
                              {translateCategoryName(cat.name, language)}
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

        {/* إدراج في إدارة المنتجات */}
        {!selectedParent && (
          <label className="mt-3 flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={saveToCatalog}
              onChange={(e) => setSaveToCatalog(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            {t(
              "إدراج هذا المنتج في إدارة المنتجات",
              "Add this product to catalog",
            )}
          </label>
        )}

        {/* خيار الميزان: يظهر "متغير بالميزان" عند وجود متغير، و"منتج بالميزان" عند عدم وجوده */}
        {hasVariantName || selectedParent ? (
          <label className="mt-2 flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={isWeightedVariant}
              onChange={(e) => setIsWeightedVariant(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            {t("متغير بالميزان (بالوزن)", "Weighted variant (by scale)")}
          </label>
        ) : (
          <label className="mt-2 flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={isWeightedProduct}
              onChange={(e) => setIsWeightedProduct(e.target.checked)}
              className="h-4 w-4 accent-[#d4af37]"
            />
            {t("منتج بالميزان (بالوزن)", "Weighted product (by scale)")}
          </label>
        )}

        <button
          onClick={handleSave}
          disabled={!canSave}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          <Plus size={16} />
          {t("حفظ وإضافة للسلة", "Save & Add to Cart")}
        </button>
      </div>
    </div>
  );
}
