import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Layers,
  Minus,
  PackagePlus,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import type { CartItem, CatalogCategory, PaymentMethod, Product, ProductVariant, Receipt } from "../types";

export interface InvoiceEditDraft {
  items: CartItem[];
  paymentMethod: PaymentMethod;
  paidAmount: number;
  customerName: string;
  debtorName: string;
  customerPhone?: string;
  notes: string;
  discount: number;
}

interface InvoiceEditModalProps {
  receipt: Receipt & { notes?: string; customerPhone?: string };
  receiptNumber: string;
  categories: CatalogCategory[];
  currency: string;
  onClose: () => void;
  onSave: (draft: InvoiceEditDraft) => void | Promise<void>;
  validationError?: string;
}

const inputClass =
  "w-full rounded-xl border border-gold/20 bg-[#11120f] px-3 py-2.5 text-sm text-ivory outline-none transition placeholder:text-muted-foreground/50 focus:border-gold/55 focus:ring-2 focus:ring-gold/10";
const money = (value: number, currency: string) => `${value.toFixed(2)} ${currency}`;

function itemKey(productId: string, variantId?: string) {
  return `${productId}:${variantId ?? ""}`;
}

export default function InvoiceEditModal({
  receipt,
  receiptNumber,
  categories,
  currency,
  onClose,
  onSave,
  validationError,
}: InvoiceEditModalProps) {
  const [items, setItems] = useState<CartItem[]>(() => receipt.items.map((item) => ({ ...item })));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(receipt.paymentMethod ?? "cash");
  const initialPaidAmount = receipt.paidAmount ?? (receipt.paymentMethod === "cash" ? receipt.total : 0);
  const [paidAmount, setPaidAmount] = useState(String(initialPaidAmount));
  const paidAmountCustomizedRef = useRef(false);
  const [customerName, setCustomerName] = useState(receipt.customerName ?? "");
  const [debtorName, setDebtorName] = useState(receipt.debtorName ?? "");
  const [customerPhone, setCustomerPhone] = useState(receipt.customerPhone ?? "");
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const subtotal = items.reduce((sum, item) => sum + item.qty * item.price, 0);
  const discount = Math.min(receipt.discount ?? 0, subtotal);
  const total = Math.max(0, subtotal - discount);
  const receivedAmount = Number(paidAmount) || 0;
  const remainingAmount = Math.max(0, total - receivedAmount);
  const changeAmount = Math.max(0, receivedAmount - total);

  useEffect(() => {
    if (paymentMethod === "cash" && !paidAmountCustomizedRef.current) {
      setPaidAmount(total.toFixed(2));
    }
  }, [paymentMethod, total]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        if (catalogPickerOpen) setCatalogPickerOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose, catalogPickerOpen]);

  const updateItem = (index: number, changes: Partial<CartItem>) => {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...changes } : item)));
  };

  const mergeSelectedItems = (incoming: CartItem[]) => {
    if (incoming.length === 0) return;
    setItems((current) => {
      const next = current.map((item) => ({ ...item }));
      for (const add of incoming) {
        const key = itemKey(add.productId, add.variantId);
        const existingIndex = next.findIndex((item) => itemKey(item.productId, item.variantId) === key);
        if (existingIndex >= 0) {
          next[existingIndex] = {
            ...next[existingIndex],
            qty: next[existingIndex].qty + add.qty,
          };
        } else {
          next.push({ ...add });
        }
      }
      return next;
    });
    setCatalogPickerOpen(false);
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError("");
    setIsSaving(true);
    try {
      await onSave({
        items: items.map((item) => ({ ...item })),
        paymentMethod,
        paidAmount: Number(paidAmount) || 0,
        customerName: customerName.trim(),
        debtorName: debtorName.trim(),
        ...(customerPhone.trim() ? { customerPhone: customerPhone.trim() } : {}),
        notes: notes.trim(),
        discount,
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "تعذر حفظ التعديلات. حاول مرة أخرى.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        dir="rtl"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) onClose();
        }}
        data-testid="overlay-invoice-edit"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-edit-title"
          className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-gold/20 bg-[#0c0d0b] shadow-[0_24px_80px_rgba(0,0,0,0.55)] sm:max-h-[90dvh] sm:rounded-3xl"
          data-testid="modal-invoice-edit"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-gold/15 px-4 py-4 sm:px-5">
            <div>
              <p className="text-[11px] text-muted-foreground">فاتورة {receiptNumber}</p>
              <h2 id="invoice-edit-title" className="mt-0.5 text-base font-bold text-gold">
                تعديل الفاتورة
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              aria-label="إغلاق"
              data-testid="button-invoice-edit-close"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-muted-foreground transition hover:border-gold/25 hover:text-ivory disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </header>

          <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
              <section aria-labelledby="invoice-edit-items-title">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 id="invoice-edit-items-title" className="text-sm font-semibold">
                      الأصناف
                    </h3>
                    <span className="text-[11px] text-muted-foreground">{items.length} أصناف</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCatalogPickerOpen(true)}
                    data-testid="button-open-invoice-catalog"
                    className="flex min-h-10 items-center gap-2 rounded-xl border border-gold/35 bg-gold/12 px-3.5 text-xs font-bold text-gold transition hover:bg-gold/20"
                  >
                    <PackagePlus size={15} />
                    اختيار من المواد
                  </button>
                </div>

                <div className="space-y-2">
                  {items.map((item, index) => (
                    <article
                      key={`${item.productId}-${item.variantId ?? "base"}-${index}`}
                      className="rounded-2xl border border-gold/15 bg-white/[0.025] p-3"
                      data-testid={`row-edit-item-${index}`}
                    >
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 text-sm font-medium leading-5">{item.name}</p>
                        <button
                          type="button"
                          onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                          aria-label={`حذف ${item.name}`}
                          data-testid={`button-remove-item-${index}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-300/75 transition hover:bg-rose-400/10 hover:text-rose-300"
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-[10px] text-muted-foreground">الكمية / الوزن</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            value={item.qty}
                            onChange={(event) =>
                              updateItem(index, {
                                qty: event.target.value === "" ? 0 : Number(event.target.value),
                              })
                            }
                            className={`${inputClass} py-2 text-left tabular-nums`}
                            dir="ltr"
                            aria-label={`كمية ${item.name}`}
                            data-testid={`input-item-quantity-${index}`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] text-muted-foreground">سعر الوحدة</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={item.price}
                            onChange={(event) =>
                              updateItem(index, {
                                price: event.target.value === "" ? 0 : Number(event.target.value),
                              })
                            }
                            className={`${inputClass} py-2 text-left tabular-nums`}
                            dir="ltr"
                            aria-label={`سعر ${item.name}`}
                            data-testid={`input-item-price-${index}`}
                          />
                        </label>
                      </div>
                      <p className="mt-2 text-left text-xs tabular-nums text-gold" dir="ltr" data-testid={`text-item-line-total-${index}`}>
                        {money(item.qty * item.price, currency)}
                      </p>
                    </article>
                  ))}
                  {items.length === 0 && (
                    <div
                      className="rounded-2xl border border-dashed border-gold/20 px-4 py-6 text-center text-xs text-muted-foreground"
                      data-testid="empty-invoice-items"
                    >
                      لا توجد أصناف. اضغط «اختيار من المواد» لإضافة ما تشاء.
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-3" aria-labelledby="invoice-edit-payment-title">
                <h3 id="invoice-edit-payment-title" className="text-sm font-semibold">
                  الدفع والعميل
                </h3>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="طريقة الدفع">
                  {(
                    [
                      { value: "cash", label: "نقداً" },
                      { value: "partial", label: "جزئي" },
                      { value: "credit", label: "آجل" },
                    ] as const
                  ).map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      onClick={() => {
                        setPaymentMethod(option.value);
                        if (option.value === "cash") {
                          paidAmountCustomizedRef.current = false;
                          setPaidAmount(total.toFixed(2));
                        }
                        if (option.value === "credit") {
                          paidAmountCustomizedRef.current = false;
                          setPaidAmount("0");
                        }
                        if (option.value === "partial" && Number(paidAmount) > total) {
                          paidAmountCustomizedRef.current = false;
                          setPaidAmount(total.toFixed(2));
                        }
                      }}
                      aria-pressed={paymentMethod === option.value}
                      data-testid={`button-payment-${option.value}`}
                      className={`min-h-11 rounded-xl border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                        paymentMethod === option.value
                          ? "border-gold/45 bg-gold/10 text-gold"
                          : "border-white/10 bg-white/[0.025] text-muted-foreground hover:border-gold/20"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">المبلغ المستلم</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={paidAmount}
                      onChange={(event) => {
                        paidAmountCustomizedRef.current = true;
                        setPaidAmount(event.target.value);
                      }}
                      className={`${inputClass} text-left tabular-nums`}
                      dir="ltr"
                      data-testid="input-invoice-paid-amount"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">اسم العميل / المدين</span>
                    <input
                      type="text"
                      value={debtorName || customerName}
                      onChange={(event) => {
                        setDebtorName(event.target.value);
                        setCustomerName(event.target.value);
                      }}
                      className={inputClass}
                      placeholder="اسم العميل"
                      data-testid="input-invoice-customer-name"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] text-muted-foreground">هاتف العميل (اختياري)</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    className={`${inputClass} text-left`}
                    dir="ltr"
                    placeholder="01xxxxxxxxx"
                    data-testid="input-invoice-customer-phone"
                  />
                </label>
              </section>

              <section className="space-y-2">
                <label htmlFor="invoice-edit-notes" className="text-sm font-semibold">
                  ملاحظات الفاتورة
                </label>
                <textarea
                  id="invoice-edit-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={3}
                  className={`${inputClass} resize-y leading-6`}
                  placeholder="أضف ملاحظة للفريق أو العميل"
                  data-testid="input-invoice-notes"
                />
              </section>

              <section className="space-y-2 rounded-2xl border border-gold/15 bg-white/[0.025] p-3 text-xs" aria-label="إجمالي الفاتورة">
                <div className="flex justify-between text-muted-foreground">
                  <span>المجموع الفرعي</span>
                  <span className="tabular-nums text-ivory" dir="ltr" data-testid="text-edit-subtotal">
                    {money(subtotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>الخصم</span>
                  <span className="tabular-nums text-rose-300" dir="ltr">
                    {money(discount, currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-gold/10 pt-2 font-semibold">
                  <span>الإجمالي التقديري</span>
                  <span className="tabular-nums text-gold" dir="ltr" data-testid="text-edit-total">
                    {money(total, currency)}
                  </span>
                </div>
                {remainingAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>المتبقي بعد التعديل</span>
                    <span className="tabular-nums text-rose-300" dir="ltr">
                      {money(remainingAmount, currency)}
                    </span>
                  </div>
                )}
                {changeAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>الباقي للعميل</span>
                    <span className="tabular-nums text-emerald-300" dir="ltr">
                      {money(changeAmount, currency)}
                    </span>
                  </div>
                )}
              </section>

              {(validationError || saveError) && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] px-3 py-2.5 text-xs leading-5 text-rose-200"
                  data-testid="status-invoice-edit-error"
                >
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  {validationError || saveError}
                </p>
              )}
            </div>

            <footer className="flex shrink-0 gap-2 border-t border-gold/15 bg-[#0c0d0b] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                data-testid="button-cancel-invoice-edit"
                className="min-h-12 flex-1 rounded-xl border border-white/10 bg-white/[0.03] text-sm font-semibold text-muted-foreground transition hover:text-ivory disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSaving}
                data-testid="button-save-invoice-edit"
                className="flex min-h-12 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-gold px-4 text-sm font-bold text-[#17140b] transition hover:bg-[#e3c34c] disabled:cursor-wait disabled:opacity-70"
              >
                {isSaving ? (
                  <>
                    <Minus size={15} /> جارٍ الحفظ
                  </>
                ) : (
                  <>
                    <Check size={16} /> حفظ التعديلات
                  </>
                )}
              </button>
            </footer>
          </form>
        </section>
      </div>

      {catalogPickerOpen && (
        <CatalogPickerModal
          categories={categories}
          currency={currency}
          onClose={() => setCatalogPickerOpen(false)}
          onConfirm={mergeSelectedItems}
        />
      )}
    </>
  );
}

function CatalogPickerModal({
  categories,
  currency,
  onClose,
  onConfirm,
}: {
  categories: CatalogCategory[];
  currency: string;
  onClose: () => void;
  onConfirm: (items: CartItem[]) => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, CartItem>>({});

  const products = useMemo(() => {
    const list: Product[] = selectedCatId
      ? categories.find((cat) => cat.id === selectedCatId)?.items || []
      : categories.flatMap((cat) => cat.items);
    const term = searchTerm.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (product) =>
        product.name.toLowerCase().includes(term) ||
        product.barcode?.toLowerCase().includes(term) ||
        (product.variants ?? []).some(
          (variant) =>
            variant.name.toLowerCase().includes(term) || variant.barcode?.toLowerCase().includes(term),
        ),
    );
  }, [categories, selectedCatId, searchTerm]);

  const setQty = (item: CartItem, nextQty: number) => {
    const key = itemKey(item.productId, item.variantId);
    setPicked((current) => {
      const next = { ...current };
      if (nextQty <= 0) delete next[key];
      else next[key] = { ...item, qty: nextQty };
      return next;
    });
  };

  const addProduct = (product: Product) => {
    const key = itemKey(product.id);
    const currentQty = picked[key]?.qty ?? 0;
    setQty(
      {
        productId: product.id,
        name: product.name,
        price: product.price,
        cost: product.cost,
        qty: 1,
        barcode: product.barcode,
      },
      currentQty + 1,
    );
  };

  const addVariant = (product: Product, variant: ProductVariant) => {
    const key = itemKey(product.id, variant.id);
    const currentQty = picked[key]?.qty ?? 0;
    setQty(
      {
        productId: product.id,
        variantId: variant.id,
        name: `${product.name} — ${variant.name}`,
        price: variant.price,
        cost: variant.cost,
        qty: 1,
        barcode: variant.barcode,
      },
      currentQty + 1,
    );
  };

  const pickedList = Object.values(picked);
  const pickedCount = pickedList.reduce((sum, item) => sum + item.qty, 0);
  const pickedTotal = pickedList.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div
      className="fixed inset-0 z-[110] flex flex-col bg-[#090a08]"
      dir="rtl"
      data-testid="modal-invoice-catalog-picker"
    >
      <header className="glass-card-strong shrink-0 border-b border-gold/20 px-4 pb-3 pt-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold gold-text">اختيار المواد للفاتورة</h3>
            <p className="text-[11px] text-muted-foreground">أضف عدداً غير محدود من المنتجات أو المتغيرات</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق اختيار المواد"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-muted-foreground hover:text-ivory"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex items-center rounded-xl border border-gold/20 bg-white/5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground">
            <Search size={16} />
          </span>
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث باسم المادة أو المتغير أو الباركود..."
            className="flex-1 bg-transparent py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            autoFocus
          />
        </div>

        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          <button
            type="button"
            onClick={() => setSelectedCatId(null)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
              !selectedCatId ? "gold-gradient text-black" : "border border-white/10 bg-white/5 text-muted-foreground"
            }`}
          >
            الكل
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCatId(cat.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                selectedCatId === cat.id
                  ? "gold-gradient text-black"
                  : "border border-white/10 bg-white/5 text-muted-foreground"
              }`}
            >
              {cat.icon} {cat.name}
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {products.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">لا توجد مواد مطابقة</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {products.map((product) => {
              const variants = product.variants ?? [];
              const hasVariants = variants.length > 0;
              const expanded = hasVariants && expandedId === product.id;
              const qtyInPick = hasVariants
                ? variants.reduce((sum, v) => sum + (picked[itemKey(product.id, v.id)]?.qty ?? 0), 0)
                : (picked[itemKey(product.id)]?.qty ?? 0);
              const prices = variants.map((v) => v.price);
              const minPrice = hasVariants ? Math.min(...prices) : product.price;
              const maxPrice = hasVariants ? Math.max(...prices) : product.price;

              return (
                <Fragment key={product.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasVariants) setExpandedId(expanded ? null : product.id);
                      else addProduct(product);
                    }}
                    className={`glass-card relative flex flex-col gap-1 rounded-xl p-3 text-right transition active:scale-[0.98] ${
                      expanded ? "border-gold/60" : "hover:border-gold/40"
                    }`}
                  >
                    {qtyInPick > 0 && (
                      <span className="numeric absolute left-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-black">
                        {qtyInPick}
                      </span>
                    )}
                    {product.imageUrl && (
                      <div className="mb-1 aspect-square w-full overflow-hidden rounded-lg">
                        <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                      </div>
                    )}
                    <p className="line-clamp-2 text-xs font-semibold text-ivory">{product.name}</p>
                    <p className="numeric text-sm font-bold text-gold">
                      {minPrice !== maxPrice ? `من ${minPrice.toFixed(2)}` : minPrice.toFixed(2)}
                      <span className="mr-0.5 text-[9px] font-normal text-gold/70">{currency}</span>
                    </p>
                    {hasVariants && (
                      <span className="mt-auto flex items-center gap-0.5 text-[10px] text-gold">
                        {variants.length} متغيرات
                        <ChevronDown size={11} className={expanded ? "rotate-180" : ""} />
                      </span>
                    )}
                  </button>

                  {expanded && (
                    <div className="glass-card col-span-full space-y-1.5 rounded-xl border border-gold/25 p-2">
                      {variants.map((variant) => {
                        const key = itemKey(product.id, variant.id);
                        const qty = picked[key]?.qty ?? 0;
                        return (
                          <div
                            key={variant.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-ivory">{variant.name}</p>
                              <p className="numeric text-[11px] font-bold text-gold">
                                {variant.price.toFixed(2)} {currency}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setQty(
                                    {
                                      productId: product.id,
                                      variantId: variant.id,
                                      name: `${product.name} — ${variant.name}`,
                                      price: variant.price,
                                      cost: variant.cost,
                                      qty: 1,
                                      barcode: variant.barcode,
                                    },
                                    qty - 1,
                                  )
                                }
                                disabled={qty === 0}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-ivory disabled:opacity-30"
                              >
                                <Minus size={14} />
                              </button>
                              <span className="numeric w-7 text-center text-sm font-bold text-ivory">{qty}</span>
                              <button
                                type="button"
                                onClick={() => addVariant(product, variant)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-gold/20 bg-[#0c0d0b] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => onConfirm(pickedList)}
          disabled={pickedCount === 0}
          data-testid="button-confirm-invoice-catalog"
          className="gold-gradient flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 text-black disabled:opacity-40"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag size={18} />
            إضافة المحدد إلى الفاتورة
          </span>
          <span className="numeric text-xs font-semibold" dir="ltr">
            {pickedCount} · {money(pickedTotal, currency)}
          </span>
        </button>
      </footer>
    </div>
  );
}
