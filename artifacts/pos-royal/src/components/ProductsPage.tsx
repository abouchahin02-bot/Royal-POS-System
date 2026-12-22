import { useState } from "react";
import { Plus, Search, Edit2, Trash2, AlertTriangle } from "lucide-react";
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

export default function ProductsPage({ categories, onCategoriesChange }: ProductsPageProps) {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");

  const allProducts = categories.flatMap((c) => c.items);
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

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    onCategoriesChange([
      ...categories,
      { id: generateId(), name: newCatName.trim(), items: [] },
    ]);
    setNewCatName("");
    setShowAddCat(false);
  };

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">المواد</h1>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowAddCat(true)}
              className="px-3 py-1.5 rounded-lg bg-white/5 border border-gold/20 text-xs text-gold"
            >
              + فئة
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setShowAddModal(true);
              }}
              className="px-3 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold flex items-center gap-1"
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
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCatId(c.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedCatId === c.id
                ? "gold-gradient text-black"
                : "bg-white/5 text-muted-foreground border border-white/10"
            }`}
          >
            {c.icon} {c.name} ({toLatinDigits(String(c.items.length))})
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
          categories={categories}
          onSave={handleSaveProduct}
          onDelete={handleDeleteProduct}
          onClose={() => {
            setEditingProduct(null);
            setShowAddModal(false);
          }}
          currency={settings.currency}
        />
      )}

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
            <button
              type="button"
              onClick={handleAddCategory}
              className="w-full py-2.5 rounded-xl gold-gradient text-black font-bold text-sm"
            >
              إضافة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
