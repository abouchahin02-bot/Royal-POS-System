import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  ClipboardList,
  ArrowRight,
  Printer,
  Share2,
  Download,
  X,
  Clock,
  Star,
  FolderPlus,
  Check,
} from "lucide-react";
import type { CatalogCategory, Product } from "../types";
import { generateId } from "../services/localDB";
import { useSettings } from "../context/SettingsContext";
import ProductFormModal from "./ProductFormModal";

interface ProductsPageProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
}

function toLatinDigits(value: string) {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function isDateExpired(date?: string): boolean {
  if (!date) return false;
  const end = new Date(`${date}T23:59:59`).getTime();
  if (Number.isNaN(end)) return false;
  return end < Date.now();
}

function sortCategories(categories: CatalogCategory[]): CatalogCategory[] {
  return [...categories].sort((a, b) => {
    const favA = a.isFavorite ? 1 : 0;
    const favB = b.isFavorite ? 1 : 0;
    return favB - favA;
  });
}

export interface OrderSlipItem {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  categoryName: string;
  stock: number;
  stockAlert: number;
  isWeighted: boolean;
  expiryDate?: string;
  reasons: Array<"out" | "low" | "expired">;
  suggestedQty: number;
}

export function buildOrderSlipItems(
  categories: CatalogCategory[],
  allowZeroStockSale: boolean,
): OrderSlipItem[] {
  const result: OrderSlipItem[] = [];

  for (const category of categories) {
    for (const product of category.items) {
      const hasVariants = (product.variants ?? []).length > 0;

      if (hasVariants) {
        for (const variant of product.variants) {
          const stock = variant.stock ?? 0;
          const alert = variant.stockAlert ?? product.stockAlert ?? 5;
          const isWeighted = Boolean(variant.isWeighted ?? product.isWeighted);
          const expiryDate = variant.expiryDate ?? product.expiryDate;
          const reasons: Array<"out" | "low" | "expired"> = [];

          if (stock <= 0 && !allowZeroStockSale) {
            reasons.push("out");
          } else if (stock > 0 && stock <= alert) {
            reasons.push("low");
          }
          if (isDateExpired(expiryDate)) {
            reasons.push("expired");
          }

          if (reasons.length > 0) {
            const deficit = Math.max(alert * 2 - stock, alert - stock, 1);
            result.push({
              key: `${product.id}:${variant.id}`,
              productId: product.id,
              variantId: variant.id,
              name: `${product.name} — ${variant.name}`,
              categoryName: category.name,
              stock,
              stockAlert: alert,
              isWeighted,
              expiryDate,
              reasons,
              suggestedQty: Math.max(1, Math.ceil(deficit)),
            });
          }
        }
      } else {
        const stock = product.stock ?? 0;
        const alert = product.stockAlert ?? 5;
        const isWeighted = Boolean(product.isWeighted);
        const expiryDate = product.expiryDate;
        const reasons: Array<"out" | "low" | "expired"> = [];

        if (stock <= 0 && !allowZeroStockSale) {
          reasons.push("out");
        } else if (stock > 0 && stock <= alert) {
          reasons.push("low");
        }
        if (isDateExpired(expiryDate)) {
          reasons.push("expired");
        }

        if (reasons.length > 0) {
          const deficit = Math.max(alert * 2 - stock, alert - stock, 1);
          result.push({
            key: product.id,
            productId: product.id,
            name: product.name,
            categoryName: category.name,
            stock,
            stockAlert: alert,
            isWeighted,
            expiryDate,
            reasons,
            suggestedQty: Math.max(1, Math.ceil(deficit)),
          });
        }
      }
    }
  }

  const priority = (item: OrderSlipItem) => {
    if (item.reasons.includes("out")) return 0;
    if (item.reasons.includes("expired")) return 1;
    return 2;
  };

  return result.sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name, "ar"));
}

export default function ProductsPage({ categories, onCategoriesChange }: ProductsPageProps) {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [showOrderReceipt, setShowOrderReceipt] = useState(false);

  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const sortedCategories = useMemo(() => sortCategories(categories), [categories]);

  const orderSlipCount = useMemo(
    () => buildOrderSlipItems(categories, allowZeroStock).length,
    [categories, allowZeroStock],
  );

  const allProducts = useMemo(() => categories.flatMap((c) => c.items), [categories]);
  const normalizedQuery = toLatinDigits(searchTerm).toLowerCase();
  const filtered = (
    selectedCatId ? categories.find((c) => c.id === selectedCatId)?.items || [] : allProducts
  ).filter(
    (p) =>
      !normalizedQuery ||
      p.name.toLowerCase().includes(normalizedQuery) ||
      (p.barcode ? toLatinDigits(p.barcode).includes(normalizedQuery) : false),
  );

  const handleDeleteProduct = (productId: string) => {
    onCategoriesChange(
      categories.map((c) => ({ ...c, items: c.items.filter((i) => i.id !== productId) })),
    );
    if (editingProduct?.id === productId) {
      setEditingProduct(null);
      setShowAddModal(false);
    }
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
      window.alert("الفئة المحددة غير موجودة. أعد اختيار الفئة ثم احفظ المادة.");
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

  const handleToggleFavorite = (catId: string) => {
    onCategoriesChange(
      categories.map((c) =>
        c.id === catId ? { ...c, isFavorite: !c.isFavorite } : c,
      ),
    );
  };

  const handleRenameCategory = (catId: string, newName: string, isFavorite: boolean) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCategoriesChange(
      categories.map((c) =>
        c.id === catId ? { ...c, name: trimmed, isFavorite } : c,
      ),
    );
  };

  const handleAddCategory = (name: string, isFavorite: boolean) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCategoriesChange([
      ...categories,
      { id: generateId(), name: trimmed, isFavorite, items: [] },
    ]);
  };

  const handleDeleteCategory = (catId: string) => {
    onCategoriesChange(categories.filter((c) => c.id !== catId));
    if (selectedCatId === catId) {
      setSelectedCatId(null);
    }
  };

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h1 className="text-lg font-bold gold-text shrink-0">المواد</h1>
          <div className="flex gap-1.5 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => setShowOrderReceipt(true)}
              className="px-2.5 py-1.5 rounded-lg bg-gold/10 border border-gold/30 text-xs font-bold text-gold flex items-center gap-1 relative"
            >
              <ClipboardList size={14} />
              وصل الطلب
              {orderSlipCount > 0 && (
                <span className="numeric mr-0.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  {toLatinDigits(String(orderSlipCount))}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowCategoriesModal(true)}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-gold/20 text-xs text-gold flex items-center gap-1"
            >
              <FolderPlus size={14} />
              الفئات
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setShowAddModal(true);
              }}
              className="px-2.5 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold flex items-center gap-1"
            >
              <Plus size={14} /> مادة
            </button>
          </div>
        </div>
        <div className="relative">
          <Search
            size={16}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(toLatinDigits(e.target.value))}
            placeholder="بحث في المواد..."
            lang="en"
            className="w-full bg-white/5 border border-gold/20 rounded-xl pr-10 pl-4 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/40"
          />
        </div>
      </div>

      <div className="flex gap-2 px-4 py-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <button
          type="button"
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            !selectedCatId
              ? "gold-gradient text-black"
              : "bg-white/5 text-muted-foreground border border-white/10"
          }`}
        >
          الكل ({toLatinDigits(String(allProducts.length))})
        </button>
        {sortedCategories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCatId(c.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1 ${
              selectedCatId === c.id
                ? "gold-gradient text-black"
                : "bg-white/5 text-muted-foreground border border-white/10"
            }`}
          >
            {c.isFavorite && (
              <Star
                size={11}
                className={selectedCatId === c.id ? "fill-black text-black" : "fill-gold text-gold"}
              />
            )}
            <span>
              {c.icon ? `${c.icon} ` : ""}
              {c.name} ({toLatinDigits(String(c.items.length))})
            </span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {filtered.map((product) => {
          const productIsWeighted = Boolean(
            product.isWeighted || product.variants.some((v) => v.isWeighted),
          );
          const displayStock = product.isWeighted
            ? roundQty(product.stock)
            : product.stock;

          return (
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
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-ivory truncate">{product.name}</p>
                    {product.isWeighted && (
                      <span className="shrink-0 rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold">
                        ميزان
                      </span>
                    )}
                  </div>
                  {product.barcode && (
                    <p className="text-[10px] text-muted-foreground numeric mt-0.5" dir="ltr" lang="en">
                      {toLatinDigits(product.barcode)}
                    </p>
                  )}
                </div>
                <div className="flex gap-1 shrink-0 mr-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(product);
                      setShowAddModal(true);
                    }}
                    className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400/60"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3 mt-2 text-[11px]">
                <span className="text-muted-foreground">
                  تكلفة:{" "}
                  <span className="numeric text-ivory">{toLatinDigits(product.cost.toFixed(2))}</span>
                </span>
                <span className="text-muted-foreground">
                  {product.isWeighted ? "سعر الكغ:" : "سعر:"}{" "}
                  <span className="numeric text-gold font-bold">
                    {toLatinDigits(product.price.toFixed(2))}
                  </span>
                </span>
                <span
                  className={
                    product.stock <= product.stockAlert ? "text-amber-400" : "text-muted-foreground"
                  }
                >
                  مخزون:{" "}
                  <span className="numeric">{toLatinDigits(String(displayStock))}</span>
                  {product.stock <= product.stockAlert && (
                    <AlertTriangle size={10} className="inline mr-1" />
                  )}
                </span>
              </div>
              {product.variants.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {product.variants.map((v) => (
                    <span
                      key={v.id}
                      className="px-2 py-0.5 rounded-md bg-gold/10 border border-gold/15 text-[10px] text-gold"
                    >
                      {v.name}
                      {v.isWeighted && (
                        <span className="mr-1 rounded bg-gold/20 px-1 text-[8px]">ميزان</span>
                      )}
                      : <span className="numeric">{toLatinDigits(v.price.toFixed(2))}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(showAddModal || editingProduct) && (
        <ProductFormModal
          product={editingProduct}
          categories={sortedCategories}
          onSave={handleSaveProduct}
          onDelete={handleDeleteProduct}
          onClose={() => {
            setEditingProduct(null);
            setShowAddModal(false);
          }}
          currency={settings.currency}
          existingProducts={allProducts}
        />
      )}

      {showCategoriesModal && (
        <CategoriesManagerModal
          categories={sortedCategories}
          onAdd={handleAddCategory}
          onRename={handleRenameCategory}
          onToggleFavorite={handleToggleFavorite}
          onDelete={handleDeleteCategory}
          onClose={() => setShowCategoriesModal(false)}
        />
      )}

      {showOrderReceipt && (
        <OrderReceiptPage
          categories={categories}
          onClose={() => setShowOrderReceipt(false)}
        />
      )}
    </div>
  );
}

function CategoriesManagerModal({
  categories,
  onAdd,
  onRename,
  onToggleFavorite,
  onDelete,
  onClose,
}: {
  categories: CatalogCategory[];
  onAdd: (name: string, isFavorite: boolean) => void;
  onRename: (catId: string, newName: string, isFavorite: boolean) => void;
  onToggleFavorite: (catId: string) => void;
  onDelete: (catId: string) => void;
  onClose: () => void;
}) {
  const [newName, setNewName] = useState("");
  const [newFavorite, setNewFavorite] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editFavorite, setEditFavorite] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CatalogCategory | null>(null);

  const handleCreate = () => {
    if (!newName.trim()) return;
    onAdd(newName, newFavorite);
    setNewName("");
    setNewFavorite(false);
  };

  const startEditing = (cat: CatalogCategory) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditFavorite(Boolean(cat.isFavorite));
  };

  const saveEditing = () => {
    if (!editingId || !editName.trim()) return;
    onRename(editingId, editName, editFavorite);
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-6 overflow-y-auto"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up border border-gold/30">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold gold-text">إدارة الفئات</h3>
            <p className="text-[10px] text-muted-foreground">
              إضافة، إعادة تسمية، تمييز كمفضلة ⭐، أو حذف الفئات
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="rounded-xl border border-gold/20 bg-white/[0.03] p-3 mb-4">
          <p className="text-xs font-semibold text-gold mb-2">إضافة فئة جديدة</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم الفئة"
              className="min-w-0 flex-1 bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
            />
            <button
              type="button"
              onClick={() => setNewFavorite((v) => !v)}
              aria-label="مفضلة"
              className={`shrink-0 px-3 rounded-lg border flex items-center justify-center ${
                newFavorite
                  ? "border-gold bg-gold/15 text-gold"
                  : "border-white/10 bg-white/5 text-muted-foreground"
              }`}
            >
              <Star size={16} className={newFavorite ? "fill-gold text-gold" : ""} />
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!newName.trim()}
              className="shrink-0 rounded-lg gold-gradient px-4 py-2 text-xs font-bold text-black disabled:opacity-40"
            >
              إضافة
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-[48vh] overflow-y-auto">
          {categories.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              لا توجد فئات بعد
            </p>
          ) : (
            categories.map((cat) => {
              const isEditing = editingId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        autoFocus
                        className="min-w-0 flex-1 bg-white/5 border border-gold/40 rounded-lg px-2.5 py-1.5 text-xs text-ivory focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setEditFavorite((v) => !v)}
                        className={`shrink-0 p-1.5 rounded-lg border ${
                          editFavorite
                            ? "border-gold bg-gold/15 text-gold"
                            : "border-white/10 text-muted-foreground"
                        }`}
                      >
                        <Star size={14} className={editFavorite ? "fill-gold text-gold" : ""} />
                      </button>
                      <button
                        type="button"
                        onClick={saveEditing}
                        className="shrink-0 p-1.5 rounded-lg gold-gradient text-black"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="shrink-0 p-1.5 rounded-lg bg-white/5 text-muted-foreground"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(cat.id)}
                        className="flex items-center gap-2 min-w-0 text-right flex-1"
                      >
                        <Star
                          size={16}
                          className={
                            cat.isFavorite
                              ? "shrink-0 fill-gold text-gold"
                              : "shrink-0 text-muted-foreground"
                          }
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ivory truncate">
                            {cat.icon ? `${cat.icon} ` : ""}
                            {cat.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {cat.items.length} مادة {cat.isFavorite ? "· مفضلة" : ""}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditing(cat)}
                          aria-label="تعديل اسم الفئة"
                          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gold"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cat)}
                          aria-label="حذف الفئة"
                          className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-4 py-2.5 rounded-xl gold-gradient text-black font-bold text-sm"
        >
          تم
        </button>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" dir="rtl">
          <div className="absolute inset-0 bg-black/80" onClick={() => setDeleteTarget(null)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 border border-red-500/30 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 border border-red-500/30 text-red-400">
              <Trash2 size={22} />
            </div>
            <h3 className="text-base font-bold text-ivory">حذف الفئة "{deleteTarget.name}"</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {deleteTarget.items.length > 0
                ? `تحتوي هذه الفئة على ${deleteTarget.items.length} مادة. سيتم حذف الفئة وجميع موادها نهائياً.`
                : "هل أنت متأكد من حذف هذه الفئة؟"}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-ivory text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function OrderReceiptPage({
  categories,
  onClose,
}: {
  categories: CatalogCategory[];
  onClose: () => void;
}) {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [customQty, setCustomQty] = useState<Record<string, string>>({});

  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const allSlipItems = useMemo(
    () => buildOrderSlipItems(categories, allowZeroStock),
    [categories, allowZeroStock],
  );

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allSlipItems;
    return allSlipItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q),
    );
  }, [allSlipItems, searchTerm]);

  const outCount = allSlipItems.filter((i) => i.reasons.includes("out")).length;
  const lowCount = allSlipItems.filter((i) => i.reasons.includes("low")).length;
  const expiredCount = allSlipItems.filter((i) => i.reasons.includes("expired")).length;

  const getQtyValue = (item: OrderSlipItem) =>
    customQty[item.key] !== undefined ? customQty[item.key] : String(item.suggestedQty);

  const getOrderedItems = () =>
    filteredItems.map((item) => ({
      ...item,
      orderQty: Math.max(0, parseFloat(toLatinDigits(getQtyValue(item))) || 0),
    }));

  const buildReceiptText = () => {
    const lines: string[] = [];
    lines.push(`وصل الطلب - ${settings.storeName || "Royal POS"}`);
    lines.push(`التاريخ: ${new Date().toLocaleString("ar-DZ")}`);
    lines.push(
      `عدد المواد: ${filteredItems.length} (منعدم: ${outCount} | منخفض: ${lowCount} | منتهي: ${expiredCount})`,
    );
    lines.push("----------------------------------------");
    getOrderedItems().forEach((item, idx) => {
      const reasonsText = item.reasons
        .map((r) =>
          r === "out" ? "مخزون منعدم" : r === "low" ? "مخزون منخفض" : "منتهي الصلاحية",
        )
        .join("، ");
      lines.push(
        `${idx + 1}. ${item.name} [${reasonsText}] - الحالي: ${item.stock}${item.isWeighted ? " كغ" : ""} - المطلوب: ${item.orderQty}`,
      );
    });
    return lines.join("\n");
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const blob = new Blob([buildReceiptText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `order-slip-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const text = buildReceiptText();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "وصل الطلب", text });
      } catch {
        // cancelled
      }
    } else {
      window.alert(text);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black flex flex-col animate-fade-in print:static print:bg-white print:text-black" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3 flex items-center justify-between gap-3 shrink-0 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-ivory hover:border-gold/40 shrink-0"
            aria-label="العودة"
          >
            <ArrowRight size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold gold-text">وصل الطلب</h2>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              النواقص: منخفض المخزون، منتهي الصلاحية{!allowZeroStock ? "، والمنعدم" : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="p-2 rounded-lg bg-gold/10 border border-gold/25 text-gold"
            title="طباعة"
          >
            <Printer size={16} />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="p-2 rounded-lg bg-white/5 border border-white/10 text-ivory"
            title="تنزيل"
          >
            <Download size={16} />
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="p-2 rounded-lg bg-white/5 border border-white/10 text-ivory"
            title="مشاركة"
          >
            <Share2 size={16} />
          </button>
        </div>
      </div>

      <div className="px-4 pt-3 pb-2 shrink-0 print:hidden">
        <div className="glass-card rounded-xl px-3 py-2 flex items-center gap-2 border border-gold/25">
          <Search size={16} className="text-gold shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث في وصل الطلب..."
            className="w-full bg-transparent text-xs text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="p-1 text-muted-foreground hover:text-ivory shrink-0"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 pb-16 space-y-3 print:overflow-visible print:p-0">
        <div className="hidden print:block mb-4 border-b border-black/20 pb-2">
          <h1 className="text-xl font-bold">{settings.storeName || "Royal POS"}</h1>
          <p className="text-xs mt-1">وصل الطلب / طلبية النواقص</p>
          <p className="text-xs mt-0.5">{new Date().toLocaleString("ar-DZ")}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 print:hidden">
          <div className="glass-card rounded-xl p-3 border border-red-500/25 text-center">
            <p className="text-lg font-bold text-red-300 numeric">{outCount}</p>
            <p className="text-[10px] text-muted-foreground">منعدم</p>
          </div>
          <div className="glass-card rounded-xl p-3 border border-amber-500/25 text-center">
            <p className="text-lg font-bold text-amber-300 numeric">{lowCount}</p>
            <p className="text-[10px] text-muted-foreground">منخفض</p>
          </div>
          <div className="glass-card rounded-xl p-3 border border-rose-500/25 text-center">
            <p className="text-lg font-bold text-rose-300 numeric">{expiredCount}</p>
            <p className="text-[10px] text-muted-foreground">منتهي الصلاحية</p>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center print:hidden">
            <ClipboardList size={34} className="text-gold/40 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ivory">لا توجد نواقص حالياً</p>
            <p className="text-xs text-muted-foreground mt-1">
              جميع المخزونات كافية وغير منتهية الصلاحية
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredItems.map((item) => (
              <div
                key={item.key}
                className="glass-card rounded-xl p-3 border border-white/10 print:border-black/20 print:bg-white print:text-black print:shadow-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-ivory print:text-black">{item.name}</p>
                      {item.isWeighted && (
                        <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold print:border print:border-black/30 print:bg-transparent print:text-black">
                          ميزان
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5 print:text-black/70">
                      الفئة: {item.categoryName}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {item.reasons.includes("out") && (
                        <span className="rounded-md bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-semibold text-red-300 print:border-black print:bg-transparent print:text-black">
                          مخزون منعدم
                        </span>
                      )}
                      {item.reasons.includes("low") && (
                        <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300 print:border-black print:bg-transparent print:text-black">
                          مخزون منخفض
                        </span>
                      )}
                      {item.reasons.includes("expired") && (
                        <span className="rounded-md bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-300 inline-flex items-center gap-1 print:border-black print:bg-transparent print:text-black">
                          <Clock size={10} />
                          منتهي الصلاحية
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[10px] text-muted-foreground print:text-black/80">
                      <span className="numeric">
                        المخزون الحالي: {roundQty(item.stock)} {item.isWeighted ? "كغ" : ""}
                      </span>
                      <span className="numeric">حد التنبيه: {roundQty(item.stockAlert)}</span>
                      {item.expiryDate && (
                        <span className="numeric">الصلاحية: {item.expiryDate}</span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-left">
                    <label className="text-[10px] text-gold block mb-1 print:text-black">
                      الكمية المطلوبة
                    </label>
                    <input
                      type="number"
                      min="0"
                      step={item.isWeighted ? "0.5" : "1"}
                      value={getQtyValue(item)}
                      onChange={(e) =>
                        setCustomQty((prev) => ({
                          ...prev,
                          [item.key]: e.target.value,
                        }))
                      }
                      className="w-20 rounded-lg border border-gold/30 bg-black/30 px-2 py-1.5 text-center text-sm font-bold text-gold numeric focus:outline-none focus:border-gold/60 print:w-16 print:border-black print:bg-transparent print:text-black"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!allowZeroStock && (
          <p className="text-[10px] text-muted-foreground text-center pt-1 print:text-black/70">
            ملاحظة: تم تضمين المواد ذات المخزون المنعدم لأن خيار البيع عند نفاد المخزون غير مفعّل.
          </p>
        )}
      </div>
    </div>
  );
}
