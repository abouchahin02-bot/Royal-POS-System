import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import type { CartItem } from "../types";
import { getCartItemTotal } from "../types";
import { getCart, saveCart } from "../services/localDB";

function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (productId: string, variantId?: string) => void;
  updateItem: (
    productId: string,
    updates: Partial<Pick<CartItem, "qty" | "price" | "totalOverride">>,
    variantId?: string
  ) => void;
  updateItemQty: (productId: string, qty: number, variantId?: string) => void;
  updateItemPrice: (productId: string, price: number, variantId?: string) => void;
  clearCart: () => void;
  total: number;
  totalProfit: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType>({
  items: [],
  addItem: () => {},
  removeItem: () => {},
  updateItem: () => {},
  updateItemQty: () => {},
  updateItemPrice: () => {},
  clearCart: () => {},
  total: 0,
  totalProfit: 0,
  itemCount: 0,
});

export function CartProvider({ children, branchId }: { children: ReactNode; branchId: string }) {
  const [items, setItems] = useState<CartItem[]>(() => getCart(branchId).items);

  useEffect(() => {
    saveCart({ items }, branchId);
  }, [items, branchId]);

  const addItem = useCallback((item: CartItem) => {
    setItems((prev) => {
      const key = item.variantId || item.productId;
      const existing = prev.find((i) => (i.variantId || i.productId) === key);

      if (existing) {
        return prev.map((i) => {
          if ((i.variantId || i.productId) !== key) return i;
          const existingTotal = getCartItemTotal(i);
          const addedTotal = getCartItemTotal(item);
          const hasOverride =
            i.totalOverride !== undefined || item.totalOverride !== undefined;

          return {
            ...i,
            price: item.price ?? i.price,
            qty: roundQty(i.qty + item.qty),
            isWeighted: Boolean(item.isWeighted ?? i.isWeighted),
            totalOverride: hasOverride ? roundMoney(existingTotal + addedTotal) : undefined,
          };
        });
      }

      return [
        ...prev,
        {
          ...item,
          qty: roundQty(item.qty),
          isWeighted: Boolean(item.isWeighted),
          totalOverride:
            typeof item.totalOverride === "number"
              ? roundMoney(item.totalOverride)
              : undefined,
        },
      ];
    });
  }, []);

  const removeItem = useCallback((productId: string, variantId?: string) => {
    setItems((prev) =>
      prev.filter((i) => {
        const key = variantId || productId;
        return (i.variantId || i.productId) !== key;
      })
    );
  }, []);

  const updateItem = useCallback(
    (
      productId: string,
      updates: Partial<Pick<CartItem, "qty" | "price" | "totalOverride">>,
      variantId?: string
    ) => {
      const key = variantId || productId;
      setItems((prev) =>
        prev
          .map((i) => {
            if ((i.variantId || i.productId) !== key) return i;

            const nextQty =
              updates.qty !== undefined ? roundQty(updates.qty) : i.qty;
            const nextPrice =
              updates.price !== undefined ? updates.price : i.price;
            const nextOverride =
              updates.totalOverride !== undefined
                ? roundMoney(updates.totalOverride)
                : updates.qty !== undefined || updates.price !== undefined
                  ? undefined
                  : i.totalOverride;

            return {
              ...i,
              qty: nextQty,
              price: nextPrice,
              totalOverride: nextOverride,
            };
          })
          .filter((i) => i.qty > 0)
      );
    },
    []
  );

  const updateItemQty = useCallback(
    (productId: string, qty: number, variantId?: string) => {
      const rounded = roundQty(qty);
      if (rounded <= 0) {
        removeItem(productId, variantId);
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          (i.variantId || i.productId) === (variantId || productId)
            ? { ...i, qty: rounded, totalOverride: undefined }
            : i
        )
      );
    },
    [removeItem]
  );

  const updateItemPrice = useCallback(
    (productId: string, price: number, variantId?: string) => {
      setItems((prev) =>
        prev.map((i) =>
          (i.variantId || i.productId) === (variantId || productId)
            ? { ...i, price, totalOverride: undefined }
            : i
        )
      );
    },
    []
  );

  const clearCart = useCallback(() => setItems([]), []);

  const total = items.reduce((sum, i) => sum + getCartItemTotal(i), 0);
  const totalProfit = items.reduce(
    (sum, i) => sum + (getCartItemTotal(i) - i.cost * i.qty),
    0
  );
  // عدد المواد = عدد الأصناف/الأسماء المختلفة في السلة وليس مجموع الكميات
  const itemCount = items.length;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateItem,
        updateItemQty,
        updateItemPrice,
        clearCart,
        total,
        totalProfit,
        itemCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
