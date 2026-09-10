import type { Branch, CatalogCategory, Receipt, AppSettings, PrinterSettings, Product } from "../types";
import { DEFAULT_SETTINGS, UNCATEGORIZED_CATEGORY, SEED_CATEGORIES } from "../types";

const DB_PREFIX = "royal_pos_";
const LEGACY_BRANCH_ID = "main";
const LEGACY_BRANCH_NAME = "الفرع الرئيسي";

function getKey(key: string, branchId?: string) {
  return branchId ? `${DB_PREFIX}branch_${branchId}_${key}` : `${DB_PREFIX}${key}`;
}

function safeGet<T>(key: string, fallback: T, branchId?: string): T {
  try {
    const raw = localStorage.getItem(getKey(key, branchId));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown, branchId?: string) {
  try {
    localStorage.setItem(getKey(key, branchId), JSON.stringify(value));
  } catch {
    // ignore
  }
}

function defaultCategories() {
  return [structuredClone(UNCATEGORIZED_CATEGORY), ...structuredClone(SEED_CATEGORIES)];
}

export function getBranches(): Branch[] {
  const stored = safeGet<Branch[]>("branches", []);
  if (stored.length > 0) return stored;

  // Migrate the pre-branch local installation into a named main branch.
  const hasLegacyData = Boolean(
    localStorage.getItem(getKey("categories")) ||
    localStorage.getItem(getKey("receipts")) ||
    localStorage.getItem(getKey("settings")),
  );
  const now = Date.now();
  const main: Branch = {
    id: LEGACY_BRANCH_ID,
    name: LEGACY_BRANCH_NAME,
    createdAt: now,
    updatedAt: now,
  };
  if (!hasLegacyData) return [];

  saveBranches([main]);
  saveCategories(safeGet("categories", defaultCategories()), main.id);
  saveReceipts(safeGet("receipts", []), main.id);
  saveSettings(safeGet("settings", DEFAULT_SETTINGS), main.id);
  setCategoriesUpdatedAt(safeGet("categories_updated_at", 0), main.id);
  setSettingsUpdatedAt(safeGet("settings_updated_at", 0), main.id);
  return [main];
}

export function saveBranches(branches: Branch[]) {
  safeSet("branches", branches);
}

export function getActiveBranchId(): string | null {
  return safeGet<string | null>("active_branch_id", null);
}

export function saveActiveBranchId(branchId: string) {
  safeSet("active_branch_id", branchId);
}

export function getCategories(branchId: string): CatalogCategory[] {
  return safeGet<CatalogCategory[]>("categories", defaultCategories(), branchId);
}

export function saveCategories(cats: CatalogCategory[], branchId: string) {
  safeSet("categories", cats, branchId);
}

export function getReceipts(branchId: string): Receipt[] {
  return safeGet<Receipt[]>("receipts", [], branchId);
}

export function saveReceipts(receipts: Receipt[], branchId: string) {
  safeSet("receipts", receipts, branchId);
}

export function getSettings(branchId: string): AppSettings {
  const stored = safeGet<Partial<AppSettings>>("settings", {}, branchId);
  const storedPrinter = (stored.printer ?? {}) as Partial<PrinterSettings>;
  const legacyName = typeof storedPrinter.name === "string" && storedPrinter.name.trim()
    ? storedPrinter.name.trim()
    : DEFAULT_SETTINGS.printer.name;
  const printers = Array.isArray(storedPrinter.printers) && storedPrinter.printers.length > 0
    ? storedPrinter.printers
    : [{
        ...DEFAULT_SETTINGS.printer.printers[0],
        id: `system-${branchId}`,
        name: legacyName,
      }];
  const defaultPrinterId = typeof storedPrinter.defaultPrinterId === "string" &&
      printers.some((printer) => printer.id === storedPrinter.defaultPrinterId)
    ? storedPrinter.defaultPrinterId
    : printers[0].id;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    printer: {
      ...DEFAULT_SETTINGS.printer,
      ...storedPrinter,
      name: legacyName,
      printers,
      defaultPrinterId,
    },
  };
}

export function saveSettings(s: AppSettings, branchId: string) {
  safeSet("settings", s, branchId);
  setSettingsUpdatedAt(Date.now(), branchId);
}

// ── Sync timestamps ──────────────────────────────────────────
export function getCategoriesUpdatedAt(branchId: string): number {
  return safeGet<number>("categories_updated_at", 0, branchId);
}

export function setCategoriesUpdatedAt(ts: number, branchId: string) {
  safeSet("categories_updated_at", ts, branchId);
}

export function getSettingsUpdatedAt(branchId: string): number {
  return safeGet<number>("settings_updated_at", 0, branchId);
}

export function setSettingsUpdatedAt(ts: number, branchId: string) {
  safeSet("settings_updated_at", ts, branchId);
}

export function getLastSyncedAt(branchId: string): number {
  return safeGet<number>("last_synced_at", 0, branchId);
}

export function setLastSyncedAt(ts: number, branchId: string) {
  safeSet("last_synced_at", ts, branchId);
}

export function getCart(branchId: string): { items: import("../types").CartItem[] } {
  return safeGet("cart", { items: [] }, branchId);
}

export function saveCart(cart: { items: import("../types").CartItem[] }, branchId: string) {
  safeSet("cart", cart, branchId);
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
