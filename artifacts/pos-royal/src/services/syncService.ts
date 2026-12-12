/**
 * Offline-first sync service.
 * - localStorage is the primary source of truth (always works offline).
 * - When online, pushes local state to the server and pulls back the merged result.
 * - Uses "last-write-wins" per section (categories & settings).
 * - Receipts are merged by ID: local + server, deduplicated.
 */
import type { CatalogCategory, Receipt, AppSettings } from "../types";
import {
  saveCategories,
  saveReceipts,
  saveSettings,
  setCategoriesUpdatedAt,
  setSettingsUpdatedAt,
  setLastSyncedAt,
} from "./localDB";

const API_BASE = "https://عنوان-مشروعك.replit.app/api";
const SYNC_REQUEST_TIMEOUT_MS = 15_000;

export type SyncStatus = "idle" | "syncing" | "synced" | "error" | "offline";

export interface SyncResult {
  categories: CatalogCategory[];
  receipts: Receipt[];
  settings: AppSettings;
}

async function fetchSync(branchId: string): Promise<{
  categories: unknown[];
  receipts: unknown[];
  settings: Record<string, unknown>;
  categoriesUpdatedAt: number;
  settingsUpdatedAt: number;
}> {
  const res = await fetchWithTimeout(
    `${API_BASE}/pos/sync?branchId=${encodeURIComponent(branchId)}`,
    { headers: { "Content-Type": "application/json" } },
  );
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

async function pushSync(payload: {
  categories: CatalogCategory[];
  receipts: Receipt[];
  settings: AppSettings;
  categoriesUpdatedAt: number;
  settingsUpdatedAt: number;
}, branchId: string): Promise<{
  categories: unknown[];
  receipts: unknown[];
  settings: Record<string, unknown>;
  categoriesUpdatedAt: number;
  settingsUpdatedAt: number;
}> {
  const res = await fetchWithTimeout(
    `${API_BASE}/pos/sync?branchId=${encodeURIComponent(branchId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), SYNC_REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Full sync: push local state to server, get back merged state.
 * Returns merged data to update React state from.
 */
export async function syncNow(
  branchId: string,
  local: {
    categories: CatalogCategory[];
    receipts: Receipt[];
    settings: AppSettings;
    categoriesUpdatedAt: number;
    settingsUpdatedAt: number;
  },
  onStatus: (s: SyncStatus) => void,
  isStillCurrent: () => boolean = () => true,
): Promise<SyncResult | null> {
  if (!navigator.onLine) {
    onStatus("offline");
    return null;
  }

  onStatus("syncing");
  try {
    const merged = await pushSync(local, branchId);
    if (!isStillCurrent()) return null;

    const mergedCategories = merged.categories as CatalogCategory[];
    const mergedReceipts = merged.receipts as Receipt[];
    const mergedSettings = merged.settings as unknown as AppSettings;

    // Persist merged state locally
    saveCategories(mergedCategories, branchId);
    saveReceipts(mergedReceipts, branchId);
    saveSettings(mergedSettings, branchId);
    setCategoriesUpdatedAt(merged.categoriesUpdatedAt, branchId);
    setSettingsUpdatedAt(merged.settingsUpdatedAt, branchId);
    setLastSyncedAt(Date.now(), branchId);

    onStatus("synced");
    return {
      categories: mergedCategories,
      receipts: mergedReceipts,
      settings: mergedSettings,
    };
  } catch (err) {
    console.warn("[sync] failed:", err);
    onStatus("error");
    return null;
  }
}

/**
 * Pull-only: fetch server state and merge into local.
 * Local wins for categories/settings if local is newer.
 */
export async function pullSync(
  branchId: string,
  local: {
    categories: CatalogCategory[];
    receipts: Receipt[];
    settings: AppSettings;
    categoriesUpdatedAt: number;
    settingsUpdatedAt: number;
  },
  onStatus: (s: SyncStatus) => void,
  isStillCurrent: () => boolean = () => true,
): Promise<SyncResult | null> {
  if (!navigator.onLine) {
    onStatus("offline");
    return null;
  }

  onStatus("syncing");
  try {
    const server = await fetchSync(branchId);
    if (!isStillCurrent()) return null;

    const serverCats = server.categories as CatalogCategory[];
    const serverReceipts = server.receipts as Receipt[];
    const serverSettings = server.settings as unknown as AppSettings;

    // Last-write-wins for categories & settings
    const finalCats =
      local.categoriesUpdatedAt >= server.categoriesUpdatedAt
        ? local.categories
        : serverCats;
    const finalCatsTs = Math.max(local.categoriesUpdatedAt, server.categoriesUpdatedAt);

    const finalSettings =
      local.settingsUpdatedAt >= server.settingsUpdatedAt
        ? local.settings
        : serverSettings;
    const finalSetTs = Math.max(local.settingsUpdatedAt, server.settingsUpdatedAt);

    // Receipts: merge by ID
    const receiptMap = new Map<string, Receipt>();
    for (const r of serverReceipts) receiptMap.set(r.id, r);
    for (const r of local.receipts) receiptMap.set(r.id, r); // local wins on conflict
    const finalReceipts = [...receiptMap.values()].sort(
      (a, b) => b.createdAt - a.createdAt
    );

    saveCategories(finalCats, branchId);
    saveReceipts(finalReceipts, branchId);
    saveSettings(finalSettings, branchId);
    setCategoriesUpdatedAt(finalCatsTs, branchId);
    setSettingsUpdatedAt(finalSetTs, branchId);
    setLastSyncedAt(Date.now(), branchId);

    onStatus("synced");
    return { categories: finalCats, receipts: finalReceipts, settings: finalSettings };
  } catch (err) {
    console.warn("[sync] pull failed:", err);
    onStatus("error");
    return null;
  }
}
