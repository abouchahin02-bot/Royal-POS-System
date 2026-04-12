import type { CatalogCategory, Receipt, AppSettings, Product } from "../types";
import { DEFAULT_SETTINGS, UNCATEGORIZED_CATEGORY, SEED_CATEGORIES } from "../types";

const DB_PREFIX = "royal_pos_";

function getKey(key: string) {
  return `${DB_PREFIX}${key}`;
}

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(getKey(key));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown) {
  try {
    localStorage.setItem(getKey(key), JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function getCategories(): CatalogCategory[] {
  return safeGet<CatalogCategory[]>("categories", [UNCATEGORIZED_CATEGORY, ...SEED_CATEGORIES]);
}

export function saveCategories(cats: CatalogCategory[]) {
  safeSet("categories", cats);
}

export function getReceipts(): Receipt[] {
  return safeGet<Receipt[]>("receipts", []);
}

export function saveReceipts(receipts: Receipt[]) {
  safeSet("receipts", receipts);
}

export function getSettings(): AppSettings {
  return safeGet<AppSettings>("settings", DEFAULT_SETTINGS);
}

export function saveSettings(s: AppSettings) {
  safeSet("settings", s);
}

export function getCart(): { items: import("../types").CartItem[] } {
  return safeGet("cart", { items: [] });
}

export function saveCart(cart: { items: import("../types").CartItem[] }) {
  safeSet("cart", cart);
}

export function findProductByBarcode(categories: CatalogCategory[], barcode: string): { product: Product; categoryId: string } | null {
  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.barcode === barcode) return { product: item, categoryId: cat.id };
      for (const v of item.variants) {
        if (v.barcode === barcode) return { product: item, categoryId: cat.id };
      }
    }
  }
  return null;
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
