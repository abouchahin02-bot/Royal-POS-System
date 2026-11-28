import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Minus, Plus, X } from "lucide-react";
import type { CartItem, CatalogCategory, PaymentMethod, Receipt } from "../types";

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

const inputClass = "w-full rounded-xl border border-gold/20 bg-[#11120f] px-3 py-2.5 text-sm text-ivory outline-none transition placeholder:text-muted-foreground/50 focus:border-gold/55 focus:ring-2 focus:ring-gold/10";
const money = (value: number, currency: string) => `${value.toFixed(2)} ${currency}`;

export default function InvoiceEditModal({ receipt, receiptNumber, categories, currency, onClose, onSave, validationError }: InvoiceEditModalProps) {
  const [items, setItems] = useState<CartItem[]>(() => receipt.items.map((item) => ({ ...item })));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(receipt.paymentMethod ?? "cash");
  const initialPaidAmount = receipt.paidAmount ?? (receipt.paymentMethod === "cash" ? receipt.total : 0);
  const [paidAmount, setPaidAmount] = useState(String(initialPaidAmount));
  const paidAmountCustomizedRef = useRef(false);
  const [customerName, setCustomerName] = useState(receipt.customerName ?? "");
  const [debtorName, setDebtorName] = useState(receipt.debtorName ?? "");
  const [customerPhone, setCustomerPhone] = useState(receipt.customerPhone ?? "");
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const products = useMemo(() => categories.flatMap((category) => category.items.map((product) => ({ category, product }))), [categories]);
  const selectedEntry = products.find(({ product }) => product.id === selectedProduct);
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
      if (event.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  const updateItem = (index: number, changes: Partial<CartItem>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));
  };

  const addProduct = (variantId?: string) => {
    if (!selectedEntry) return;
    const { product } = selectedEntry;
    const variant = product.variants.find((candidate) => candidate.id === variantId);
    const item: CartItem = {
      productId: product.id,
      ...(variant ? { variantId: variant.id } : {}),
      name: variant ? `${product.name} — ${variant.name}` : product.name,
      price: variant?.price ?? product.price,
      cost: variant?.cost ?? product.cost,
      qty: 1,
      barcode: variant?.barcode ?? product.barcode,
    };
    setItems((current) => [...current, item]);
    setSelectedProduct("");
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
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" dir="rtl" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) onClose(); }} data-testid="overlay-invoice-edit">
      <section role="dialog" aria-modal="true" aria-labelledby="invoice-edit-title" className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-gold/20 bg-[#0c0d0b] shadow-[0_24px_80px_rgba(0,0,0,0.55)] sm:max-h-[90dvh] sm:rounded-3xl" data-testid="modal-invoice-edit">
        <header className="flex shrink-0 items-center justify-between border-b border-gold/15 px-4 py-4 sm:px-5">
          <div>
            <p className="text-[11px] text-muted-foreground">فاتورة {receiptNumber}</p>
            <h2 id="invoice-edit-title" className="mt-0.5 text-base font-bold text-gold">تعديل الفاتورة</h2>
          </div>
          <button type="button" onClick={onClose} disabled={isSaving} aria-label="إغلاق" data-testid="button-invoice-edit-close" className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-muted-foreground transition hover:border-gold/25 hover:text-ivory disabled:opacity-50">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
            <section aria-labelledby="invoice-edit-items-title">
              <div className="mb-3 flex items-center justify-between">
                <h3 id="invoice-edit-items-title" className="text-sm font-semibold">الأصناف</h3>
                <span className="text-[11px] text-muted-foreground">{items.length} أصناف</span>
              </div>
              <div className="space-y-2">
                {items.map((item, index) => (
                  <article key={`${item.productId}-${item.variantId ?? "base"}-${index}`} className="rounded-2xl border border-gold/15 bg-white/[0.025] p-3" data-testid={`row-edit-item-${index}`}>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 text-sm font-medium leading-5">{item.name}</p>
                      <button type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`حذف ${item.name}`} data-testid={`button-remove-item-${index}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-300/75 transition hover:bg-rose-400/10 hover:text-rose-300">
                        <X size={15} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-muted-foreground">الكمية / الوزن</span>
                        <input type="number" inputMode="decimal" min="0" step="any" value={item.qty} onChange={(event) => updateItem(index, { qty: event.target.value === "" ? 0 : Number(event.target.value) })} className={`${inputClass} py-2 text-left tabular-nums`} dir="ltr" aria-label={`كمية ${item.name}`} data-testid={`input-item-quantity-${index}`} />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-muted-foreground">سعر الوحدة</span>
                        <input type="number" inputMode="decimal" min="0" step="0.01" value={item.price} onChange={(event) => updateItem(index, { price: event.target.value === "" ? 0 : Number(event.target.value) })} className={`${inputClass} py-2 text-left tabular-nums`} dir="ltr" aria-label={`سعر ${item.name}`} data-testid={`input-item-price-${index}`} />
                      </label>
                    </div>
                    <p className="mt-2 text-left text-xs tabular-nums text-gold" dir="ltr" data-testid={`text-item-line-total-${index}`}>{money(item.qty * item.price, currency)}</p>
                  </article>
                ))}
                {items.length === 0 && <div className="rounded-2xl border border-dashed border-gold/20 px-4 py-6 text-center text-xs text-muted-foreground" data-testid="empty-invoice-items">لا توجد أصناف. أضف منتجاً للمتابعة.</div>}
              </div>
            </section>

            <section className="rounded-2xl border border-gold/15 bg-gold/[0.035] p-3" aria-labelledby="invoice-add-product-title">
              <h3 id="invoice-add-product-title" className="mb-2 text-xs font-semibold text-gold">إضافة منتج من مخزون الفرع</h3>
              <div className="relative">
                <select value={selectedProduct} onChange={(event) => setSelectedProduct(event.target.value)} className={`${inputClass} appearance-none pl-9`} aria-label="اختر منتجاً" data-testid="select-invoice-product">
                  <option value="">اختر منتجاً</option>
                  {products.map(({ category, product }) => <option key={product.id} value={product.id}>{category.name} · {product.name}</option>)}
                </select>
                <ChevronDown size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              </div>
              {selectedEntry?.product.variants.length ? (
                <div className="mt-2 grid grid-cols-1 gap-2">
                  {selectedEntry.product.variants.map((variant) => (
                    <button type="button" key={variant.id} onClick={() => addProduct(variant.id)} data-testid={`button-add-variant-${variant.id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-gold/15 bg-black/20 px-3 text-right transition hover:border-gold/40 hover:bg-gold/5">
                      <span className="flex min-w-0 items-center gap-2 text-xs"><Plus size={14} className="shrink-0 text-gold" /><span className="truncate">{variant.name}</span></span>
                      <span className="shrink-0 text-xs tabular-nums text-gold" dir="ltr">{money(variant.price, currency)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <button type="button" onClick={() => addProduct()} disabled={!selectedEntry} data-testid="button-add-invoice-product" className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-gold/25 bg-gold/10 text-xs font-semibold text-gold transition hover:bg-gold/15 disabled:cursor-not-allowed disabled:opacity-40">
                  <Plus size={15} /> إضافة المنتج
                </button>
              )}
            </section>

            <section className="space-y-3" aria-labelledby="invoice-edit-payment-title">
              <h3 id="invoice-edit-payment-title" className="text-sm font-semibold">الدفع والعميل</h3>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="طريقة الدفع">
                {([{ value: "cash", label: "نقداً" }, { value: "partial", label: "جزئي" }, { value: "credit", label: "آجل" }] as const).map((option) => (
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
                    className={`min-h-11 rounded-xl border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${paymentMethod === option.value ? "border-gold/45 bg-gold/10 text-gold" : "border-white/10 bg-white/[0.025] text-muted-foreground hover:border-gold/20"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">المبلغ المستلم</span>
                  <input type="number" inputMode="decimal" min="0" step="0.01" value={paidAmount} onChange={(event) => { paidAmountCustomizedRef.current = true; setPaidAmount(event.target.value); }} className={`${inputClass} text-left tabular-nums`} dir="ltr" data-testid="input-invoice-paid-amount" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">اسم العميل / المدين</span>
                  <input type="text" value={debtorName || customerName} onChange={(event) => { setDebtorName(event.target.value); setCustomerName(event.target.value); }} className={inputClass} placeholder="اسم العميل" data-testid="input-invoice-customer-name" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[10px] text-muted-foreground">هاتف العميل (اختياري)</span>
                <input type="tel" inputMode="tel" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} className={`${inputClass} text-left`} dir="ltr" placeholder="01xxxxxxxxx" data-testid="input-invoice-customer-phone" />
              </label>
            </section>

            <section className="space-y-2">
              <label htmlFor="invoice-edit-notes" className="text-sm font-semibold">ملاحظات الفاتورة</label>
              <textarea id="invoice-edit-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} className={`${inputClass} resize-y leading-6`} placeholder="أضف ملاحظة للفريق أو العميل" data-testid="input-invoice-notes" />
            </section>

            <section className="space-y-2 rounded-2xl border border-gold/15 bg-white/[0.025] p-3 text-xs" aria-label="إجمالي الفاتورة">
              <div className="flex justify-between text-muted-foreground"><span>المجموع الفرعي</span><span className="tabular-nums text-ivory" dir="ltr" data-testid="text-edit-subtotal">{money(subtotal, currency)}</span></div>
               <div className="flex justify-between text-muted-foreground"><span>الخصم</span><span className="tabular-nums text-rose-300" dir="ltr">{money(discount, currency)}</span></div>
              <div className="flex justify-between border-t border-gold/10 pt-2 font-semibold"><span>الإجمالي التقديري</span><span className="tabular-nums text-gold" dir="ltr" data-testid="text-edit-total">{money(total, currency)}</span></div>
              {remainingAmount > 0 && <div className="flex justify-between text-muted-foreground"><span>المتبقي بعد التعديل</span><span className="tabular-nums text-rose-300" dir="ltr">{money(remainingAmount, currency)}</span></div>}
              {changeAmount > 0 && <div className="flex justify-between text-muted-foreground"><span>الباقي للعميل</span><span className="tabular-nums text-emerald-300" dir="ltr">{money(changeAmount, currency)}</span></div>}
            </section>
            {(validationError || saveError) && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] px-3 py-2.5 text-xs leading-5 text-rose-200" data-testid="status-invoice-edit-error"><AlertCircle size={15} className="mt-0.5 shrink-0" />{validationError || saveError}</p>}
          </div>

          <footer className="flex shrink-0 gap-2 border-t border-gold/15 bg-[#0c0d0b] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            <button type="button" onClick={onClose} disabled={isSaving} data-testid="button-cancel-invoice-edit" className="min-h-12 flex-1 rounded-xl border border-white/10 bg-white/[0.03] text-sm font-semibold text-muted-foreground transition hover:text-ivory disabled:opacity-50">إلغاء</button>
            <button type="submit" disabled={isSaving} data-testid="button-save-invoice-edit" className="flex min-h-12 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-gold px-4 text-sm font-bold text-[#17140b] transition hover:bg-[#e3c34c] disabled:cursor-wait disabled:opacity-70">
              {isSaving ? <><Minus size={15} /> جارٍ الحفظ</> : <><Check size={16} /> حفظ التعديلات</>}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
