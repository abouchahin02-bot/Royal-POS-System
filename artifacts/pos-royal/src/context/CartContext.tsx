import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import type { CartItem } from "../types";
import { getCart, saveCart } from "../services/localDB";

function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (productId: string, variantId?: string) => void;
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
        return prev.map((i) =>
          (i.variantId || i.productId) === key
            ? {
                ...i,
                qty: roundQty(i.qty + item.qty),
                isWeighted: Boolean(item.isWeighted ?? i.isWeighted),
              }
            : i
        );
      }
      return [
        ...prev,
        {
          ...item,
          qty: roundQty(item.qty),
          isWeighted: Boolean(item.isWeighted),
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

  const updateItemQty = useCallback((productId: string, qty: number, variantId?: string) => {
    const rounded = roundQty(qty);
    if (rounded <= 0) {
      setItems((prev) => prev.filter((i) => (i.variantId || i.productId) !== (variantId || productId)));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        (i.variantId || i.productId) === (variantId || productId) ? { ...i, qty: rounded } : i
      )
    );
  }, []);

  const updateItemPrice = useCallback((productId: string, price: number, variantId?: string) => {
    setItems((prev) =>
      prev.map((i) =>
        (i.variantId || i.productId) === (variantId || productId) ? { ...i, price } : i
      )
    );
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const totalProfit = items.reduce((sum, i) => sum + (i.price - i.cost) * i.qty, 0);
  const itemCount = items.reduce((sum, i) => sum + (i.isWeighted ? 1 : i.qty), 0);

  return (
    <CartContext.Provider
      value={{ items, addItem, removeItem, updateItemQty, updateItemPrice, clearCart, total, totalProfit, itemCount }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
