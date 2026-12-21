import type { CatalogCategory, CartItem, PaymentMethod, Receipt } from "../types";
import { generateId } from "./localDB";

export interface InvoiceEditDraft {
  items: CartItem[];
  paymentMethod: PaymentMethod;
  paidAmount: number;
  customerName?: string;
  debtorName?: string;
  customerPhone?: string;
  notes?: string;
  discount: number;
}

export interface InvoiceEditOptions {
  allowZeroStockSale?: boolean;
}

export type InvoiceUpdateResult =
  | { ok: true; receipt: Receipt; categories: CatalogCategory[] }
  | { ok: false; error: string };

export type InventoryUpdateResult =
  | { ok: true; categories: CatalogCategory[] }
  | { ok: false; error: string };

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const roundQuantity = (value: number) => Math.round((value + Number.EPSILON) * 10_000) / 10_000;
const itemKey = (item: Pick<CartItem, "productId" | "variantId">) =>
  `${item.productId}\u0000${item.variantId ?? ""}`;

function collectQuantities(items: CartItem[]): Map<string, { productId: string; variantId?: string; qty: number }> {
  const totals = new Map<string, { productId: string; variantId?: string; qty: number }>();
  for (const item of items) {
    const key = itemKey(item);
    const existing = totals.get(key);
    totals.set(key, {
      productId: item.productId,
      ...(item.variantId ? { variantId: item.variantId } : {}),
      qty: roundQuantity((existing?.qty ?? 0) + item.qty),
    });
  }
  return totals;
}

/**
 * Applies only the quantity delta between the original and edited invoice.
 * A failed validation returns no changed catalog, so callers can persist the
 * receipt and stock together only after this transaction succeeds.
 */
export function reconcileReceiptInventory(
  categories: CatalogCategory[],
  previousItems: CartItem[],
  nextItems: CartItem[],
  options?: InvoiceEditOptions,
): InventoryUpdateResult {
  const allowZeroStockSale = Boolean(options?.allowZeroStockSale);
  const previous = collectQuantities(previousItems);
  const next = collectQuantities(nextItems);
  const keys = new Set([...previous.keys(), ...next.keys()]);
  let updatedCategories = categories;

  for (const key of keys) {
    const oldLine = previous.get(key);
    const newLine = next.get(key);
    const productId = oldLine?.productId ?? newLine?.productId;
    if (!productId) continue;
    const variantId = oldLine?.variantId ?? newLine?.variantId;
    const oldQty = oldLine?.qty ?? 0;
    const newQty = newLine?.qty ?? 0;
    const delta = roundQuantity(oldQty - newQty);
    if (Math.abs(delta) < 0.00005) continue;

    let foundTarget = false;
    let insufficientStock = false;
    updatedCategories = updatedCategories.map((category) => ({
      ...category,
      items: category.items.map((product) => {
        if (product.id !== productId) return product;

        if (variantId) {
          const variant = product.variants.find((candidate) => candidate.id === variantId);
          if (!variant) return product;
          foundTarget = true;
          const stock = roundQuantity(variant.stock + delta);
          if (stock < -0.00005 && !allowZeroStockSale) {
            insufficientStock = true;
            return product;
          }
          return {
            ...product,
            variants: product.variants.map((candidate) =>
              candidate.id === variantId ? { ...candidate, stock: Math.max(0, stock) } : candidate,
            ),
          };
        }

        foundTarget = true;
        const stock = roundQuantity(product.stock + delta);
        if (stock < -0.00005 && !allowZeroStockSale) {
          insufficientStock = true;
          return product;
        }
        return { ...product, stock: Math.max(0, stock) };
      }),
    }));

    if (!foundTarget) {
      return { ok: false, error: "تعذر تعديل المخزون لأن أحد المنتجات لم يعد موجوداً في كتالوج الفرع." };
    }
    if (insufficientStock) {
      return { ok: false, error: "المخزون الحالي لا يكفي للكمية الجديدة. خفّض الكمية أو حدّث المخزون أولاً." };
    }
  }

  return { ok: true, categories: updatedCategories };
}

export function applyInvoiceEdit(
  categories: CatalogCategory[],
  receipt: Receipt,
  draft: InvoiceEditDraft,
  now = Date.now(),
  options?: InvoiceEditOptions,
): InvoiceUpdateResult {
  if (draft.items.length === 0) {
    return { ok: false, error: "يجب أن تحتوي الفاتورة على صنف واحد على الأقل." };
  }
  if (draft.items.some((item) =>
    !item.productId ||
    !item.name.trim() ||
    !Number.isFinite(item.qty) ||
    item.qty <= 0 ||
    !Number.isFinite(item.price) ||
    item.price < 0 ||
    !Number.isFinite(item.cost) ||
    item.cost < 0,
  )) {
    return { ok: false, error: "تحقق من اسم كل صنف وكميته وسعره قبل الحفظ." };
  }

  const rawSubtotal = draft.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const subtotal = roundMoney(rawSubtotal);
  if (!Number.isFinite(draft.discount) || draft.discount < 0) {
    return { ok: false, error: "قيمة الخصم غير صالحة." };
  }
  const discount = roundMoney(Math.min(draft.discount, subtotal));
  const total = roundMoney(Math.max(0, subtotal - discount));
  const paidAmount = roundMoney(draft.paidAmount);

  if (!Number.isFinite(paidAmount) || paidAmount < 0) {
    return { ok: false, error: "قيمة المبلغ المستلم غير صالحة." };
  }
  if (draft.paymentMethod === "cash" && paidAmount + 0.005 < total) {
    return { ok: false, error: "في الدفع النقدي يجب ألا يقل المبلغ المستلم عن إجمالي الفاتورة." };
  }
  if (draft.paymentMethod !== "cash" && paidAmount > total + 0.005) {
    return { ok: false, error: "المبلغ المستلم لا يمكن أن يتجاوز إجمالي الفاتورة في الدفع الآجل أو الجزئي." };
  }

  const remainingAmount = roundMoney(Math.max(0, total - paidAmount));
  const debtorName = draft.debtorName?.trim() || "";
  if (remainingAmount > 0 && debtorName.length < 2) {
    return { ok: false, error: "أدخل اسم العميل إذا بقي مبلغ مستحق." };
  }

  const inventory = reconcileReceiptInventory(categories, receipt.items, draft.items, options);
  if (!inventory.ok) return inventory;

  const previousPaidAmount = roundMoney(
    receipt.paidAmount ?? (receipt.paymentMethod === "cash" ? receipt.total : 0),
  );
  const paymentDelta = roundMoney(paidAmount - previousPaidAmount);
  const paymentHistory = [...(receipt.paymentHistory ?? [])];
  if (paymentDelta !== 0) {
    paymentHistory.push({
      id: generateId(),
      at: now,
      amount: paymentDelta,
      kind: "edit-adjustment",
    });
  }

  const editedAt = new Date(now).toLocaleString("ar-DZ", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const updatedReceipt: Receipt = {
    ...receipt,
    items: draft.items.map((item) => ({ ...item })),
    subtotal,
    discount,
    total,
    profit: roundMoney(draft.items.reduce((sum, item) => sum + (item.price - item.cost) * item.qty, 0) - discount),
    paymentMethod: draft.paymentMethod,
    paidAmount,
    remainingAmount,
    customerName: draft.customerName?.trim() || undefined,
    debtorName: debtorName || undefined,
    customerPhone: draft.customerPhone?.trim() || undefined,
    notes: draft.notes?.trim() || undefined,
    updatedAt: now,
    editHistory: [
      ...(receipt.editHistory ?? []),
      { editedAt: now, description: `تم تعديل الفاتورة بتاريخ ${editedAt}.` },
    ],
    paymentHistory,
  };

  return { ok: true, receipt: updatedReceipt, categories: inventory.categories };
}

export function getReceiptNumber(receipt: Pick<Receipt, "id" | "receiptNumber">): string {
  return receipt.receiptNumber?.trim() || `TL-${receipt.id.slice(-8).toUpperCase()}`;
}
