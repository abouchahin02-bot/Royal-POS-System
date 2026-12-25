import type { Branch, CatalogCategory, Receipt, AppSettings, PrinterSettings, Product, StockReceipt } from "../types";
import { DEFAULT_SETTINGS, UNCATEGORIZED_CATEGORY, SEED_CATEGORIES } from "../types";
import { openDB, type IDBPDatabase } from "idb";

const DB_PREFIX = "royal_pos_";
const LEGACY_BRANCH_ID = "main";
const LEGACY_BRANCH_NAME = "الفرع الرئيسي";
const INDEXED_DB_NAME = "royal-pos-local";
const INDEXED_DB_VERSION = 1;
const INDEXED_DB_STORE = "records";
const RECORD_MARKER = "__royalPosLocalRecord";

interface LocalRecord {
  key: string;
  updatedAt: number;
  value: unknown;
}

interface LocalStorageEnvelope {
  [RECORD_MARKER]: true;
  updatedAt: number;
  value: unknown;
}

let indexedDbPromise: Promise<IDBPDatabase | null> | null = null;
const memoryRecords = new Map<string, LocalRecord>();
const pendingIndexedDbWrites = new Map<string, Promise<void>>();

function reportStorageError(error: unknown) {
  console.warn("[local-storage] IndexedDB backup failed; LocalStorage remains active.", error);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("royal-pos-storage-error"));
  }
}

function getIndexedDb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!indexedDbPromise) {
    indexedDbPromise = openDB(INDEXED_DB_NAME, INDEXED_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(INDEXED_DB_STORE)) {
          db.createObjectStore(INDEXED_DB_STORE, { keyPath: "key" });
        }
      },
    }).catch((error: unknown) => {
      reportStorageError(error);
      return null;
    });
  }
  return indexedDbPromise;
}

function readLocalRecord(key: string): LocalRecord | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as Partial<LocalStorageEnvelope>)[RECORD_MARKER] === true
    ) {
      const envelope = parsed as LocalStorageEnvelope;
      return {
        key,
        updatedAt: Number(envelope.updatedAt) || 0,
        value: envelope.value,
      };
    }
    return { key, updatedAt: 0, value: parsed };
  } catch {
    return null;
  }
}

function writeLocalRecord(record: LocalRecord) {
  try {
    const envelope: LocalStorageEnvelope = {
      [RECORD_MARKER]: true,
      updatedAt: record.updatedAt,
      value: record.value,
    };
    localStorage.setItem(record.key, JSON.stringify(envelope));
  } catch {
    // IndexedDB and the in-memory mirror remain available if LocalStorage reaches quota.
  }
}

function queueIndexedDbWrite(record: LocalRecord): Promise<void> {
  const previous = pendingIndexedDbWrites.get(record.key) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      const db = await getIndexedDb();
      if (!db) throw new Error("IndexedDB is unavailable");
      await db.put(INDEXED_DB_STORE, record);
    })
    .catch((error: unknown) => {
      reportStorageError(error);
    });
  pendingIndexedDbWrites.set(record.key, next);
  return next;
}

export async function hydrateLocalDataFromIndexedDB(): Promise<void> {
  const db = await getIndexedDb();
  if (!db) return;

  try {
    const indexedRecords = (await db.getAll(INDEXED_DB_STORE)) as LocalRecord[];
    const recordsByKey = new Map<string, LocalRecord>();
    for (const record of indexedRecords) {
      if (record && typeof record.key === "string" && record.key.startsWith(DB_PREFIX)) {
        recordsByKey.set(record.key, record);
      }
    }

    const localKeys: string[] = [];
    try {
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(DB_PREFIX)) localKeys.push(key);
      }
    } catch {
      // An inaccessible LocalStorage can still be recovered from IndexedDB.
    }

    const keys = new Set([...recordsByKey.keys(), ...localKeys, ...memoryRecords.keys()]);
    const writes: Promise<void>[] = [];

    for (const key of keys) {
      const localRecord = readLocalRecord(key);
      const memoryRecord = memoryRecords.get(key);
      const indexedRecord = recordsByKey.get(key);
      const winner = [localRecord, memoryRecord, indexedRecord]
        .filter((record): record is LocalRecord => record !== null && record !== undefined)
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (!winner) continue;

      memoryRecords.set(key, winner);
      if (!localRecord || winner.updatedAt > localRecord.updatedAt) {
        writeLocalRecord(winner);
      }
      if (!indexedRecord || winner.updatedAt > indexedRecord.updatedAt) {
        writes.push(db.put(INDEXED_DB_STORE, winner).then(() => undefined));
      }
    }

    await Promise.all(writes);
  } catch (error) {
    reportStorageError(error);
  }
}

export async function requestPersistentLocalStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // Persistent storage is a browser-managed best effort; regular local storage still works.
  }
}

function getKey(key: string, branchId?: string) {
  return branchId ? `${DB_PREFIX}branch_${branchId}_${key}` : `${DB_PREFIX}${key}`;
}

function safeGet<T>(key: string, fallback: T, branchId?: string): T {
  const storageKey = getKey(key, branchId);
  const localRecord = readLocalRecord(storageKey);
  const memoryRecord = memoryRecords.get(storageKey);
  const record = memoryRecord && (!localRecord || memoryRecord.updatedAt > localRecord.updatedAt)
    ? memoryRecord
    : localRecord;
  return record ? (record.value as T) : fallback;
}

function safeSet(key: string, value: unknown, branchId?: string) {
  const storageKey = getKey(key, branchId);
  const previousUpdatedAt = Math.max(
    memoryRecords.get(storageKey)?.updatedAt ?? 0,
    readLocalRecord(storageKey)?.updatedAt ?? 0,
  );
  const record: LocalRecord = {
    key: storageKey,
    updatedAt: Math.max(Date.now(), previousUpdatedAt + 1),
    value,
  };
  memoryRecords.set(storageKey, record);
  try {
    writeLocalRecord(record);
  } catch {
    // Keep going; IndexedDB may have enough space for the full record.
  }
  void queueIndexedDbWrite(record);
}

function hasLocalValue(key: string): boolean {
  if (memoryRecords.has(key)) return true;
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function defaultCategories() {
  return [structuredClone(UNCATEGORIZED_CATEGORY), ...structuredClone(SEED_CATEGORIES)];
}

export function getBranches(): Branch[] {
  const stored = safeGet<Branch[]>("branches", []);
  if (stored.length > 0) return stored;

  const hasLegacyData = Boolean(
    hasLocalValue(getKey("categories")) ||
    hasLocalValue(getKey("receipts")) ||
    hasLocalValue(getKey("settings")),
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

export function generateReceiptNumber(branchId: string, receipts: Receipt[]): string {
  const savedSequence = safeGet<number>("receipt_sequence", 0, branchId);
  const highestExisting = receipts.reduce((highest, receipt) => {
    const match = receipt.receiptNumber?.match(/^TL-(\d+)$/i);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  const nextSequence = Math.max(savedSequence, highestExisting) + 1;
  safeSet("receipt_sequence", nextSequence, branchId);
  return `TL-${String(nextSequence).padStart(4, "0")}`;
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
    allowZeroStockSale: Boolean(
      stored.allowZeroStockSale ?? DEFAULT_SETTINGS.allowZeroStockSale,
    ),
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

export function findProductByBarcode(
  categories: CatalogCategory[],
  barcode: string,
): { product: Product; categoryId: string } | null {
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

// ── إدارة الفروع: تعديل الاسم، الحذف، النسخ ──────────────────

export function renameBranch(branchId: string, newName: string): Branch[] {
  const name = newName.trim();
  if (!name) return getBranches();
  const branches = getBranches().map((b) =>
    b.id === branchId ? { ...b, name, updatedAt: Date.now() } : b,
  );
  saveBranches(branches);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("royal-pos:branches-changed", { detail: { branchId } }),
    );
  }
  return branches;
}

export function deleteBranchData(branchId: string): void {
  try {
    const prefix = `${DB_PREFIX}branch_${branchId}_`;
    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
      memoryRecords.delete(key);
    }

    void (async () => {
      const db = await getIndexedDb();
      if (!db) return;
      try {
        const all = (await db.getAll(INDEXED_DB_STORE)) as LocalRecord[];
        for (const rec of all) {
          if (rec.key && rec.key.startsWith(prefix)) {
            await db.delete(INDEXED_DB_STORE, rec.key);
          }
        }
      } catch (error) {
        reportStorageError(error);
      }
    })();
  } catch {
    // ignore
  }
}

export function deleteBranch(branchId: string): Branch[] {
  const branches = getBranches().filter((b) => b.id !== branchId);
  saveBranches(branches);
  deleteBranchData(branchId);
  if (getActiveBranchId() === branchId) {
    saveActiveBranchId("");
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("royal-pos:branches-changed", { detail: { branchId } }),
    );
  }
  return branches;
}

export function duplicateBranchProductsOnly(
  sourceBranchId: string,
  targetBranchId: string,
): void {
  const categories = getCategories(sourceBranchId);
  saveCategories(structuredClone(categories), targetBranchId);
  setCategoriesUpdatedAt(Date.now(), targetBranchId);

  const sourceSettings = getSettings(sourceBranchId);
  const targetSettings: AppSettings = {
    ...sourceSettings,
    inventoryPassword: "",
  };
  saveSettings(targetSettings, targetBranchId);

  saveReceipts([], targetBranchId);
  saveCart({ items: [] }, targetBranchId);
}

// ── وصل الاستلام (دخول المخزون) ──────────────────────────────

export function getStockReceipts(branchId: string): StockReceipt[] {
  return safeGet<StockReceipt[]>("stock_receipts", [], branchId);
}

export function saveStockReceipts(receipts: StockReceipt[], branchId: string) {
  safeSet("stock_receipts", receipts, branchId);
}

export function generateStockReceiptNumber(branchId: string): string {
  const sequence = safeGet<number>("stock_receipt_sequence", 0, branchId) + 1;
  safeSet("stock_receipt_sequence", sequence, branchId);
  return `SR-${String(sequence).padStart(4, "0")}`;
}
