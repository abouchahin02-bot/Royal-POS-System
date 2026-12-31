import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import {
  Search,
  ScanBarcode,
  Trash2,
  ShoppingBag,
  Plus,
  Minus,
  Banknote,
  HandCoins,
  X,
  Zap,
  ChevronDown,
  Undo2,
  Play,
  Building2,
  Check,
  Pencil,
  CheckCircle2,
  Copy,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
import type { Branch, CatalogCategory, Product, CartItem, PaymentMethod } from "../types";
import { UNCATEGORIZED_ID, getCartItemTotal } from "../types";
import {
  deleteBranch,
  duplicateBranchProductsOnly,
  getActiveBranchId,
  getReceipts,
  getBranches,
  saveBranches,
} from "../services/localDB";
import QuickAddModal from "./QuickAddModal";
import CartItemStrip from "./CartItemStrip";
import CameraScanner, { type ScanFlyoutData } from "./CameraScanner";
import { publishScanStats, registerScanCommit } from "../services/scanSessionBridge";

const NO_BARCODE_LABEL = "بدون باركود";
const FOUND_SOUND_STORAGE_KEY = "royal_pos_scan_found_sound_v1";
const NEW_SOUND_STORAGE_KEY = "royal_pos_scan_new_sound_v1";
const SCAN_SESSION_STORAGE_KEY = "royal_pos_scan_session_v1";

/* ===================== أصوات مسح الباركود ===================== */
interface SoundOption { file: string; label: string; description: string; }
const SOUND_FILES: SoundOption[] = [
  { file: "03_double_beep.mp3", label: "صفير مزدوج", description: "نغمة قصيرة مزدوجة كلاسيكية" },
  { file: "04_succes_montant.mp3", label: "نجاح / صاعد", description: "نغمة نجاح واضحة" },
  { file: "06_caisse.mp3", label: "جرس الصندوق", description: "صوت الكاشير الكلاسيكي" },
  { file: "09_erreur.mp3", label: "خطأ / تنبيه", description: "نغمة تحذير أو خطأ" },
  { file: "10_produit_inconnu.mp3", label: "منتج غير معروف", description: "تنبيه المادة غير المسجلة" },
];
const DEFAULT_FOUND_SOUND = "03_double_beep.mp3";
const DEFAULT_NEW_SOUND = "10_produit_inconnu.mp3";

function getSoundUrl(file: string): string {
  try { return new URL(file, window.location.href).href; } catch { return `./${file}`; }
}

let sharedAudioCtx: AudioContext | null = null;
const audioPool = new Map<string, HTMLAudioElement>();
const audioBufferCache = new Map<string, AudioBuffer>();
const pendingBufferLoads = new Map<string, Promise<AudioBuffer | null>>();

function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state !== "running") void sharedAudioCtx.resume();
    return sharedAudioCtx;
  } catch { return null; }
}
function getOrCreateAudio(file: string): HTMLAudioElement {
  let audio = audioPool.get(file);
  if (!audio) { audio = new Audio(getSoundUrl(file)); audio.preload = "auto"; audio.volume = 1; audioPool.set(file, audio); }
  return audio;
}
async function loadAudioBuffer(file: string): Promise<AudioBuffer | null> {
  if (audioBufferCache.has(file)) return audioBufferCache.get(file)!;
  if (pendingBufferLoads.has(file)) return pendingBufferLoads.get(file)!;
  const ctx = getAudioContext();
  if (!ctx) return null;
  const promise = (async () => {
    try {
      const response = await fetch(getSoundUrl(file));
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      audioBufferCache.set(file, decoded);
      return decoded;
    } catch { return null; } finally { pendingBufferLoads.delete(file); }
  })();
  pendingBufferLoads.set(file, promise);
  return promise;
}
function preloadAudioBuffers() { for (const sound of SOUND_FILES) void loadAudioBuffer(sound.file); }
function playAudioBuffer(buffer: AudioBuffer): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state !== "running") void ctx.resume();
    const source = ctx.createBufferSource(); source.buffer = buffer; source.connect(ctx.destination); source.start(0);
    return true;
  } catch { return false; }
}
function unlockAudioPlayback() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state !== "running") void ctx.resume();
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource(); source.buffer = buffer; source.connect(ctx.destination); source.start(0);
  } catch {}
  preloadAudioBuffers();
}
function playMp3Sound(file: string, kind: "found" | "new", options?: { vibrate?: boolean }) {
  if (options?.vibrate) {
    try { if (typeof navigator.vibrate === "function") navigator.vibrate(kind === "found" ? [30] : [45, 70, 45]); } catch {}
  }
  const cached = audioBufferCache.get(file);
  if (cached && playAudioBuffer(cached)) return;
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state !== "running") void ctx.resume();
    void loadAudioBuffer(file).then((buffer) => {
      if (buffer && playAudioBuffer(buffer)) return;
      try {
        const audio = getOrCreateAudio(file);
        try { if (audio.readyState > 0) audio.currentTime = 0; } catch {}
        audio.volume = 1;
        void audio.play().catch(() => {});
      } catch {}
    });
    return;
  }
  try {
    const audio = getOrCreateAudio(file);
    try { if (audio.readyState > 0) audio.currentTime = 0; } catch {}
    audio.volume = 1;
    void audio.play().catch(() => {});
  } catch {}
}

interface BarcodeMatch { item: CartItem; stock: number; }
interface SearchCandidate {
  key: string; productId: string; variantId?: string; name: string; displayName: string;
  price: number; cost: number; stock: number; stockAlert: number; barcode?: string; isWeighted: boolean; score: number;
}
interface ScanUndoEntry { key: string; productId: string; variantId?: string; name: string; prevQty: number; prevTotalOverride?: number; }
interface CartUndoEntry { productId: string; variantId?: string; name: string; prevQty: number; prevTotalOverride?: number; }

function normalizeDigits(value: string): string {
  return value.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).trim();
}
function normalizeArabicForSearch(value: string): string {
  return normalizeDigits(value).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
}
function toLatinDigits(value: string): string {
  return value.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}
function cleanDecimal(raw: string): string {
  const latin = toLatinDigits(raw).replace(/[\u066b\u060c,]/g, ".").replace(/[^0-9.]/g, "");
  const [head, ...rest] = latin.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : head;
}
function roundQty(value: number): number { return Math.round((value + Number.EPSILON) * 1000) / 1000; }
function roundMoney(value: number): number { return Math.round((value + Number.EPSILON) * 100) / 100; }

function loadScanSession(branchId: string | null): CartItem[] {
  if (!branchId) return [];
  try {
    const raw = window.localStorage.getItem(`${SCAN_SESSION_STORAGE_KEY}_${branchId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch { return []; }
}
function saveScanSession(branchId: string | null, items: CartItem[]) {
  if (!branchId) return;
  try { window.localStorage.setItem(`${SCAN_SESSION_STORAGE_KEY}_${branchId}`, JSON.stringify(items)); } catch {}
}

function matchFromBarcode(categories: CatalogCategory[], barcode: string): BarcodeMatch | null {
  const target = normalizeDigits(barcode);
  for (const category of categories) {
    for (const product of category.items) {
      if (product.barcode && normalizeDigits(product.barcode) === target) {
        return {
          stock: product.stock,
          item: { productId: product.id, name: product.name, price: product.price, cost: product.cost, qty: 1, barcode: product.barcode, isWeighted: Boolean(product.isWeighted) },
        };
      }
      const variant = product.variants.find((item) => item.barcode && normalizeDigits(item.barcode) === target);
      if (variant) {
        return {
          stock: variant.stock,
          item: { productId: product.id, variantId: variant.id, name: `${product.name} — ${variant.name}`, price: variant.price, cost: variant.cost, qty: 1, barcode: variant.barcode, isWeighted: Boolean(variant.isWeighted ?? product.isWeighted) },
        };
      }
    }
  }
  return null;
}

function formatQty(item: CartItem): string {
  return item.isWeighted ? `${roundQty(item.qty)} kg` : `x${item.qty}`;
}

interface WeightedTargetProduct { productId: string; variantId?: string; name: string; price: number; cost: number; barcode?: string; }

interface SalesViewProps {
  categories: CatalogCategory[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onCompleteSale: (receipt: {
    items: CartItem[];
    total: number;
    profit: number;
    discount: number;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
    customerName?: string;
    customerPhone?: string;
  }) => void;
  externalScannerOpen?: boolean;
  onExternalScannerClose?: () => void;
  onOpenProducts?: () => void;
  branches?: Branch[];
  currentBranchId?: string;
  onSwitchBranch?: (branchId: string) => void;
  onCreateBranch?: (name: string) => Promise<Branch | null>;
  onRenameBranch?: (branchId: string, name: string) => void;
}

export default function SalesView({
  categories,
  onCategoriesChange,
  onCompleteSale,
  externalScannerOpen = false,
  onExternalScannerClose,
  onOpenProducts,
  branches = [],
  currentBranchId,
  onSwitchBranch,
  onCreateBranch,
  onRenameBranch,
}: SalesViewProps) {
  const { items, addItem, removeItem, updateItem, clearCart, total, totalProfit, itemCount } = useCart();
  const { settings } = useSettings();
  const { t, language } = useLanguage();
  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const [localBranches, setLocalBranches] = useState<Branch[]>(branches);
  useEffect(() => {
    setLocalBranches(branches);
  }, [branches]);

  const refreshBranches = useCallback(() => {
    setLocalBranches(getBranches());
  }, []);

  useEffect(() => {
    const onBranchesChanged = () => refreshBranches();
    window.addEventListener("royal-pos:branches-changed", onBranchesChanged);
    return () => window.removeEventListener("royal-pos:branches-changed", onBranchesChanged);
  }, [refreshBranches]);

  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);
  const [renamingBranchId, setRenamingBranchId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const currentBranch = localBranches.find((b) => b.id === currentBranchId) ?? localBranches[0] ?? null;

  const [foundSoundFile, setFoundSoundFile] = useState<string>(() => {
    try { const s = window.localStorage.getItem(FOUND_SOUND_STORAGE_KEY); if (s && SOUND_FILES.some((x) => x.file === s)) return s; } catch {}
    return DEFAULT_FOUND_SOUND;
  });
  const [newSoundFile, setNewSoundFile] = useState<string>(() => {
    try { const s = window.localStorage.getItem(NEW_SOUND_STORAGE_KEY); if (s && SOUND_FILES.some((x) => x.file === s)) return s; } catch {}
    return DEFAULT_NEW_SOUND;
  });

  useEffect(() => {
    const onSoundChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: "found" | "new"; file?: string }>).detail;
      if (!detail?.file) return;
      if (detail.kind === "found") setFoundSoundFile(detail.file);
      if (detail.kind === "new") setNewSoundFile(detail.file);
    };
    window.addEventListener("royal-pos:scan-sound-changed", onSoundChanged);
    return () => window.removeEventListener("royal-pos:scan-sound-changed", onSoundChanged);
  }, []);

  const [searchTerm, setSearchTerm] = useState("");
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [quickAddBarcode, setQuickAddBarcode] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [confirmClearCartOpen, setConfirmClearCartOpen] = useState(false);
  const [inlineScannerActive, setInlineScannerActive] = useState(false);
  const [scanSessionItems, setScanSessionItems] = useState<CartItem[]>(() => loadScanSession(getActiveBranchId()));
  const [scanSessionFeedback, setScanSessionFeedback] = useState("");
  const [lastScannedBarcode, setLastScannedBarcode] = useState("");
  const [scannerKey, setScannerKey] = useState(0);
  const [weightedModal, setWeightedModal] = useState<{ product: WeightedTargetProduct; target: "cart" | "scan"; } | null>(null);
  const [scanUndoStack, setScanUndoStack] = useState<ScanUndoEntry[]>([]);
  const [lastCartUndo, setLastCartUndo] = useState<CartUndoEntry | null>(null);
  const [scanFlyout, setScanFlyout] = useState<ScanFlyoutData | null>(null);
  const [lastScannedKeyNonce, setLastScannedKeyNonce] = useState<{ key: string; nonce: number } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const quickAddTimerRef = useRef<number | null>(null);
  const itemsRef = useRef(items); itemsRef.current = items;
  const scanSessionItemsRef = useRef(scanSessionItems); scanSessionItemsRef.current = scanSessionItems;

  const allProducts = useMemo(() => categories.flatMap((c) => c.items), [categories]);

  useEffect(() => {
    preloadAudioBuffers();
    const unlock = () => unlockAudioPlayback();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      if (quickAddTimerRef.current !== null) window.clearTimeout(quickAddTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const saved = loadScanSession(getActiveBranchId());
    if (saved.length > 0) setScanSessionItems(saved);
  }, []);

  useEffect(() => { saveScanSession(getActiveBranchId(), scanSessionItems); }, [scanSessionItems]);

  const scheduleQuickAdd = useCallback((barcode: string) => {
    if (quickAddTimerRef.current !== null) window.clearTimeout(quickAddTimerRef.current);
    quickAddTimerRef.current = window.setTimeout(() => { quickAddTimerRef.current = null; setQuickAddBarcode(barcode); }, 550);
  }, []);

  const handleUndoScan = useCallback(() => {
    setScanUndoStack((prevStack) => {
      if (prevStack.length === 0) return prevStack;
      const last = prevStack[prevStack.length - 1];
      setScanSessionItems((prevItems) => {
        if (last.prevQty <= 0) return prevItems.filter((item) => (item.variantId || item.productId) !== last.key);
        return prevItems.map((item) => (item.variantId || item.productId) === last.key ? { ...item, qty: last.prevQty, totalOverride: last.prevTotalOverride } : item);
      });
      setScanSessionFeedback(t(`تم التراجع عن مسح: ${last.name}`, `Undid scan: ${last.name}`));
      return prevStack.slice(0, -1);
    });
  }, [t]);

  const handleUndoCartScan = useCallback(() => {
    if (!lastCartUndo) return;
    if (lastCartUndo.prevQty <= 0) removeItem(lastCartUndo.productId, lastCartUndo.variantId);
    else updateItem(lastCartUndo.productId, { qty: lastCartUndo.prevQty, totalOverride: lastCartUndo.prevTotalOverride }, lastCartUndo.variantId);
    setLastCartUndo(null);
  }, [lastCartUndo, removeItem, updateItem]);

  const searchSuggestions = useMemo<SearchCandidate[]>(() => {
    const raw = normalizeArabicForSearch(searchTerm);
    if (!raw) return [];
    const results: SearchCandidate[] = [];
    for (const category of categories) {
      for (const product of category.items) {
        const productNameNorm = normalizeArabicForSearch(product.name);
        const productBarcodeNorm = product.barcode ? normalizeDigits(product.barcode).toLowerCase() : "";
        const variants = product.variants ?? [];
        if (variants.length > 0) {
          for (const variant of variants) {
            const displayName = `${product.name} — ${variant.name}`;
            const variantNameNorm = normalizeArabicForSearch(variant.name);
            const fullNameNorm = normalizeArabicForSearch(displayName);
            const barcode = variant.barcode || product.barcode;
            const barcodeNorm = barcode ? normalizeDigits(barcode).toLowerCase() : "";
            let score = 0;
            if (variantNameNorm.startsWith(raw)) score = 100;
            else if (productNameNorm.startsWith(raw)) score = 95;
            else if (fullNameNorm.startsWith(raw)) score = 92;
            else if (barcodeNorm && barcodeNorm.startsWith(raw)) score = 88;
            else if (variantNameNorm.includes(raw)) score = 72;
            else if (productNameNorm.includes(raw)) score = 68;
            else if (fullNameNorm.includes(raw)) score = 66;
            else if (barcodeNorm && barcodeNorm.includes(raw)) score = 62;
            if (score > 0) {
              results.push({
                key: `${product.id}:${variant.id}`, productId: product.id, variantId: variant.id,
                name: displayName, displayName, price: variant.price, cost: variant.cost, stock: variant.stock,
                stockAlert: variant.stockAlert ?? product.stockAlert ?? 5, barcode, isWeighted: Boolean(variant.isWeighted ?? product.isWeighted), score,
              });
            }
          }
        } else {
          let score = 0;
          if (productNameNorm.startsWith(raw)) score = 100;
          else if (productBarcodeNorm && productBarcodeNorm.startsWith(raw)) score = 90;
          else if (productNameNorm.includes(raw)) score = 70;
          else if (productBarcodeNorm && productBarcodeNorm.includes(raw)) score = 60;
          if (score > 0) {
            results.push({
              key: product.id, productId: product.id, name: product.name, displayName: product.name,
              price: product.price, cost: product.cost, stock: product.stock, stockAlert: product.stockAlert ?? 5,
              barcode: product.barcode, isWeighted: Boolean(product.isWeighted), score,
            });
          }
        }
      }
    }
    return results.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, language === "ar" ? "ar" : "en")).slice(0, 50);
  }, [categories, searchTerm, language]);

  const isSearchDropdownOpen = showSearchDropdown && searchTerm.trim().length > 0;

  const canSellStock = useCallback((stock: number, label: string) => {
    if (stock > 0 || allowZeroStock) return true;
    window.alert(t(
      `المخزون صفر للمادة "${label}". فعّل خيار السماح بالبيع عند نفاد المخزون من الإعدادات.`,
      `Zero stock for "${label}". Enable "Sell on zero stock" in settings.`
    ));
    return false;
  }, [allowZeroStock, t]);

  const openWeightedForProduct = (product: WeightedTargetProduct, target: "cart" | "scan") => setWeightedModal({ product, target });

  const handleBarcode = useCallback((barcode: string) => {
    const normalizedBarcode = normalizeDigits(barcode);
    if (!normalizedBarcode) return;
    setSearchTerm(""); setShowSearchDropdown(false); setInlineScannerActive(false);
    const match = matchFromBarcode(categories, normalizedBarcode);
    if (match) {
      playMp3Sound(foundSoundFile, "found", { vibrate: true });
      if (!canSellStock(match.stock, match.item.name)) { onExternalScannerClose?.(); return; }
      if (match.item.isWeighted) {
        setWeightedModal({ product: { productId: match.item.productId, variantId: match.item.variantId, name: match.item.name, price: match.item.price, cost: match.item.cost, barcode: match.item.barcode }, target: "cart" });
      } else {
        const key = match.item.variantId || match.item.productId;
        const existing = itemsRef.current.find((i) => (i.variantId || i.productId) === key);
        setLastCartUndo({ productId: match.item.productId, variantId: match.item.variantId, name: match.item.name, prevQty: existing?.qty ?? 0, prevTotalOverride: existing?.totalOverride });
        addItem(match.item);
      }
      onExternalScannerClose?.();
    } else {
      playMp3Sound(newSoundFile, "new", { vibrate: true });
      onExternalScannerClose?.();
      scheduleQuickAdd(normalizedBarcode);
    }
  }, [categories, addItem, onExternalScannerClose, canSellStock, scheduleQuickAdd, foundSoundFile, newSoundFile]);

  const handleSelectSuggestion = useCallback((candidate: SearchCandidate) => {
    if (!canSellStock(candidate.stock, candidate.displayName)) return;
    if (candidate.isWeighted) {
      openWeightedForProduct({ productId: candidate.productId, variantId: candidate.variantId, name: candidate.displayName, price: candidate.price, cost: candidate.cost, barcode: candidate.barcode }, "cart");
    } else {
      addItem({ productId: candidate.productId, variantId: candidate.variantId, name: candidate.displayName, price: candidate.price, cost: candidate.cost, qty: 1, barcode: candidate.barcode, isWeighted: false });
    }
    setSearchTerm(""); setShowSearchDropdown(false); setInlineScannerActive(false);
  }, [addItem, canSellStock]);

  const handleScannerBarcode = useCallback((barcode: string) => {
    const normalized = normalizeDigits(barcode);
    const match = matchFromBarcode(categories, normalized);
    if (!match) {
      playMp3Sound(newSoundFile, "new", { vibrate: true });
      onExternalScannerClose?.();
      scheduleQuickAdd(normalized);
      return;
    }
    playMp3Sound(foundSoundFile, "found", { vibrate: true });
    if (match.stock <= 0 && !allowZeroStock) {
      setScanSessionFeedback(t(`${match.item.name} — المخزون صفر (غير مسموح)`, `${match.item.name} — zero stock (not allowed)`));
      return;
    }
    if (match.item.isWeighted) {
      setWeightedModal({ product: { productId: match.item.productId, variantId: match.item.variantId, name: match.item.name, price: match.item.price, cost: match.item.cost, barcode: match.item.barcode }, target: "scan" });
      return;
    }
    const key = match.item.variantId || match.item.productId;
    const existing = scanSessionItemsRef.current.find((item) => (item.variantId || item.productId) === key);
    const nextQty = existing ? roundQty(existing.qty + 1) : 1;
    const nonce = Date.now();

    setScanUndoStack((prev) => [...prev, { key, productId: match.item.productId, variantId: match.item.variantId, name: match.item.name, prevQty: existing?.qty ?? 0, prevTotalOverride: existing?.totalOverride }]);
    setScanSessionItems((previous) => {
      const existingItem = previous.find((item) => (item.variantId || item.productId) === key);
      const others = previous.filter((item) => (item.variantId || item.productId) !== key);
      return [existingItem ? { ...existingItem, qty: roundQty(existingItem.qty + 1), isWeighted: false } : match.item, ...others];
    });
    setLastScannedKeyNonce({ key, nonce });
    setScanFlyout({ nonce, name: match.item.name, price: match.item.price, qty: nextQty, total: roundMoney(match.item.price * nextQty), isWeighted: false });
    setScanSessionFeedback(t(`${match.item.name} — تمت إضافته`, `${match.item.name} — added`));
  }, [categories, onExternalScannerClose, allowZeroStock, scheduleQuickAdd, foundSoundFile, newSoundFile, t]);

  const scanSessionCount = useMemo(() => scanSessionItems.reduce((sum, item) => sum + item.qty, 0), [scanSessionItems]);
  const scanSessionTotal = useMemo(() => scanSessionItems.reduce((sum, item) => sum + getCartItemTotal(item), 0), [scanSessionItems]);

  const updateScanSessionQty = (target: CartItem, delta: number) => {
    const targetKey = target.variantId || target.productId;
    setScanSessionItems((previous) =>
      previous.map((item) => (item.variantId || item.productId) === targetKey ? { ...item, qty: Math.max(0, roundQty(item.qty + delta)), totalOverride: undefined } : item).filter((item) => item.qty > 0)
    );
  };
  const removeScanSessionItem = (target: CartItem) => {
    const targetKey = target.variantId || target.productId;
    setScanSessionItems((previous) => previous.filter((item) => (item.variantId || item.productId) !== targetKey));
  };

  const commitScanSession = () => {
    if (scanSessionItems.length === 0) return;
    for (const scanItem of scanSessionItems) {
      const key = scanItem.variantId || scanItem.productId;
      const cartExisting = itemsRef.current.find((i) => (i.variantId || i.productId) === key);
      if (!cartExisting) { addItem({ ...scanItem, isWeighted: Boolean(scanItem.isWeighted) }); continue; }
      const sameQty = roundQty(cartExisting.qty) === roundQty(scanItem.qty);
      const sameTotalOverride = cartExisting.totalOverride === scanItem.totalOverride;
      if (!sameQty || !sameTotalOverride) {
        updateItem(scanItem.productId, { qty: scanItem.qty, totalOverride: scanItem.totalOverride }, scanItem.variantId);
      }
    }
    setScanSessionFeedback(t("تم إرسال المنتجات إلى السلة", "Items sent to cart"));
    setScanFlyout(null);
    onExternalScannerClose?.();
  };

  useEffect(() => { publishScanStats({ count: scanSessionItems.length, total: scanSessionTotal }); }, [scanSessionItems.length, scanSessionTotal]);
  useEffect(() => { registerScanCommit(() => commitScanSession()); });

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) handleBarcode(searchTerm.trim());
  };

  const handleQuickAddSave = (savedProduct: Product, saveToCatalog = true) => {
    const product = savedProduct.barcode === NO_BARCODE_LABEL ? { ...savedProduct, barcode: "" } : savedProduct;

    const existingParent = categories
      .flatMap((c) => c.items)
      .find((p) => p.id === product.id);

    if (existingParent) {
      const updatedCategories = categories.map((cat) => ({
        ...cat,
        items: cat.items.map((p) => (p.id === product.id ? product : p)),
      }));
      onCategoriesChange(updatedCategories);

      const newVariant = product.variants[product.variants.length - 1];
      if (!newVariant) { setQuickAddBarcode(null); return; }

      const cartItemName = `${product.name} — ${newVariant.name}`;
      if (externalScannerOpen) {
        if (newVariant.isWeighted) {
          setQuickAddBarcode(null);
          openWeightedForProduct(
            { productId: product.id, variantId: newVariant.id, name: cartItemName, price: newVariant.price, cost: newVariant.cost, barcode: newVariant.barcode },
            "scan",
          );
          return;
        }
        const newItem: CartItem = {
          productId: product.id,
          variantId: newVariant.id,
          name: cartItemName,
          price: newVariant.price,
          cost: newVariant.cost,
          qty: 1,
          barcode: newVariant.barcode,
          isWeighted: false,
        };
        const nonce = Date.now();
        setScanSessionItems((prev) => [newItem, ...prev]);
        setLastScannedKeyNonce({ key: newVariant.id, nonce });
        setScanFlyout({ nonce, name: newItem.name, price: newItem.price, qty: 1, total: newItem.price, isWeighted: false });
        setScanSessionFeedback(t(`${cartItemName} — تمت إضافة`, `${cartItemName} — added`));
        setLastScannedBarcode(newVariant.barcode ?? "");
        setQuickAddBarcode(null);
        setScannerKey((k) => k + 1);
        return;
      }

      if (newVariant.isWeighted) {
        setQuickAddBarcode(null);
        openWeightedForProduct(
          { productId: product.id, variantId: newVariant.id, name: cartItemName, price: newVariant.price, cost: newVariant.cost, barcode: newVariant.barcode },
          "cart",
        );
        return;
      }
      addItem({
        productId: product.id,
        variantId: newVariant.id,
        name: cartItemName,
        price: newVariant.price,
        cost: newVariant.cost,
        qty: 1,
        barcode: newVariant.barcode,
        isWeighted: false,
      });
      setQuickAddBarcode(null);
      return;
    }

    const targetCategoryId = product.categoryId || UNCATEGORIZED_ID;
    const updatedCategories = categories.map((cat) =>
      cat.id === targetCategoryId ? { ...cat, items: [...cat.items, product] } : cat,
    );

    if (externalScannerOpen) {
      if (saveToCatalog) onCategoriesChange(updatedCategories);
      if (product.isWeighted) {
        setQuickAddBarcode(null);
        openWeightedForProduct({ productId: product.id, name: product.name, price: product.price, cost: product.cost, barcode: product.barcode }, "scan");
        return;
      }
      const newItem: CartItem = { productId: product.id, name: product.name, price: product.price, cost: product.cost, qty: 1, barcode: product.barcode, isWeighted: false };
      const nonce = Date.now();
      setScanSessionItems((prev) => [newItem, ...prev]);
      setLastScannedKeyNonce({ key: newItem.productId, nonce });
      setScanFlyout({ nonce, name: newItem.name, price: newItem.price, qty: 1, total: newItem.price, isWeighted: false });
      setScanSessionFeedback(t(`${product.name} — تمت إضافة`, `${product.name} — added`));
      setLastScannedBarcode(product.barcode ?? "");
      setQuickAddBarcode(null);
      setScannerKey((k) => k + 1);
      return;
    }
    if (saveToCatalog) onCategoriesChange(updatedCategories);
    if (product.isWeighted) {
      setQuickAddBarcode(null);
      openWeightedForProduct({ productId: product.id, name: product.name, price: product.price, cost: product.cost, barcode: product.barcode }, "cart");
      return;
    }
    addItem({ productId: product.id, name: product.name, price: product.price, cost: product.cost, qty: 1, barcode: product.barcode, isWeighted: false });
    setQuickAddBarcode(null);
  };

  const handleWeightedConfirm = (data: { qty: number; price: number; totalOverride?: number }) => {
    if (!weightedModal) return;
    const { product, target } = weightedModal;
    const newItem: CartItem = {
      productId: product.productId,
      variantId: product.variantId,
      name: product.name,
      price: data.price,
      cost: product.cost,
      qty: data.qty,
      barcode: product.barcode,
      isWeighted: true,
      totalOverride: data.totalOverride,
    };

    if (target === "scan") {
      const key = newItem.variantId || newItem.productId;
      const existing = scanSessionItemsRef.current.find((item) => (item.variantId || item.productId) === key);
      const nonce = Date.now();
      const nextQty = existing ? roundQty(existing.qty + newItem.qty) : newItem.qty;
      const nextTotal = existing ? roundMoney(getCartItemTotal(existing) + getCartItemTotal(newItem)) : getCartItemTotal(newItem);

      setScanSessionItems((previous) => {
        const existingItem = previous.find((item) => (item.variantId || item.productId) === key);
        const others = previous.filter((item) => (item.variantId || item.productId) !== key);
        if (!existingItem) return [newItem, ...others];
        const existingTotal = getCartItemTotal(existingItem), addedTotal = getCartItemTotal(newItem);
        const hasOverride = existingItem.totalOverride !== undefined || newItem.totalOverride !== undefined;
        return [{
          ...existingItem,
          price: newItem.price,
          qty: roundQty(existingItem.qty + newItem.qty),
          totalOverride: hasOverride ? roundMoney(existingTotal + addedTotal) : undefined,
        }, ...others];
      });
      setLastScannedKeyNonce({ key, nonce });
      setScanFlyout({ nonce, name: newItem.name, price: newItem.price, qty: nextQty, total: nextTotal, isWeighted: true });
      setScanSessionFeedback(t(`${newItem.name} — تمت إضافة ${roundQty(newItem.qty)} كغ`, `${newItem.name} — added ${roundQty(newItem.qty)} kg`));
    } else {
      addItem(newItem);
    }
    setWeightedModal(null);
    setSearchTerm("");
    setShowSearchDropdown(false);
    setInlineScannerActive(false);
  };

  const handleMakePricePermanent = (item: CartItem, newPrice: number) => {
    const updated = categories.map((cat) => ({
      ...cat,
      items: cat.items.map((product) => {
        if (product.id !== item.productId) return product;
        if (item.variantId) return { ...product, variants: product.variants.map((variant) => variant.id === item.variantId ? { ...variant, price: newPrice } : variant) };
        return { ...product, price: newPrice };
      }),
    }));
    onCategoriesChange(updated);
  };

  const finalTotal = Math.max(0, total - discount);
  const handleCompleteSale = () => { if (items.length === 0) return; setPaymentModalOpen(true); };
  const handlePaymentConfirm = (payment: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
    customerName?: string;
    customerPhone?: string;
  }) => {
    onCompleteSale({
      items: [...items],
      total: finalTotal,
      profit: totalProfit - discount,
      discount,
      ...payment,
    });
    setPaymentModalOpen(false);
    clearCart();
    setDiscount(0);
    setLastCartUndo(null);
  };

  const handleCreateBranchInline = async () => {
    const name = newBranchName.trim();
    if (!name || isCreatingBranch) return;
    setIsCreatingBranch(true);
    try {
      const created = await onCreateBranch?.(name);
      if (created) {
        setNewBranchName("");
        refreshBranches();
        if (onSwitchBranch) onSwitchBranch(created.id);
      }
    } finally {
      setIsCreatingBranch(false);
    }
  };

  const handleSaveRename = (branchId: string) => {
    const name = renameValue.trim();
    if (!name) return;
    onRenameBranch?.(branchId, name);
    setRenamingBranchId(null);
    setRenameValue("");
    refreshBranches();
  };

  const handleDuplicateBranchInline = (source: Branch) => {
    const now = Date.now();
    const copyId = `${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const copyBranch: Branch = {
      id: copyId,
      name: `${source.name} - ${t("نسخة", "Copy")}`,
      createdAt: now,
      updatedAt: now,
    };
    const next = [...getBranches(), copyBranch];
    saveBranches(next);
    duplicateBranchProductsOnly(source.id, copyBranch.id);
    refreshBranches();
  };

  const handleDeleteBranchInline = (target: Branch) => {
    if (target.id === currentBranchId) return;
    const ok = window.confirm(t(
      `هل أنت متأكد من حذف الفرع "${target.name}" وجميع بياناته؟ لا يمكن التراجع.`,
      `Are you sure you want to delete branch "${target.name}" and all its data? This cannot be undone.`
    ));
    if (!ok) return;
    deleteBranch(target.id);
    refreshBranches();
  };

  const scanSessionPanel = useMemo(() => (
    <div className="flex h-full min-h-[150px] flex-col" dir={language === "ar" ? "rtl" : "ltr"}>
      <style>{`
        @keyframes scanCardArrived {
          0% { opacity: 0; transform: translateY(-44px) scale(0.86); box-shadow: 0 0 0 2px rgba(212, 175, 55, 0.85), 0 0 22px rgba(212, 175, 55, 0.45); }
          55% { opacity: 1; transform: translateY(4px) scale(1.02); box-shadow: 0 0 0 2px rgba(212, 175, 55, 0.9), 0 0 26px rgba(212, 175, 55, 0.55); }
          100% { opacity: 1; transform: translateY(0) scale(1); box-shadow: 0 0 0 0 rgba(212, 175, 55, 0); }
        }
        .scan-card-arrived { animation: scanCardArrived 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.15) both; }
      `}</style>
      <div className="flex shrink-0 items-center justify-between gap-3 px-3 pb-2 pt-3">
        <div>
          <h2 className="text-xs font-bold text-ivory">{t("المنتجات الممسوحة", "Scanned Products")}</h2>
          <p className="mt-0.5 text-[10px] text-muted-foreground">{t("انقر لزيادة الكمية · اضغط مطولاً لإنقاصها", "Tap to increase · long-press to decrease")}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {scanUndoStack.length > 0 && (
            <button type="button" onClick={handleUndoScan} className="rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-[10px] font-bold text-red-200 flex items-center gap-1">
              <Undo2 size={12} /> {t("تراجع", "Undo")}
            </button>
          )}
          <span className="rounded-full border border-gold/20 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold text-gold tabular-nums">
            {t(`${scanSessionItems.length} عنصر`, `${scanSessionItems.length} items`)}
          </span>
        </div>
      </div>
      {scanSessionItems.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 pb-4 text-center text-muted-foreground">
          <ScanBarcode size={30} className="text-gold/35" />
          <p className="text-xs">{t("امسح باركود منتج لإضافته إلى القائمة", "Scan a product barcode to add it")}</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-1">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
            {scanSessionItems.map((item) => {
              const key = item.variantId || item.productId;
              const step = item.isWeighted ? 0.25 : 1;
              const isJustScanned = lastScannedKeyNonce?.key === key;
              return (
                <ScannedProductCard key={key} item={item} highlightNonce={isJustScanned ? lastScannedKeyNonce.nonce : 0} onIncrease={() => updateScanSessionQty(item, step)} onDecrease={() => updateScanSessionQty(item, -step)} onRemove={() => removeScanSessionItem(item)} />
              );
            })}
          </div>
        </div>
      )}
      {scanSessionFeedback && (
        <p className="shrink-0 border-t border-white/[0.06] px-3 py-1.5 text-[10px] text-emerald-300">{scanSessionFeedback}</p>
      )}
    </div>
  ), [scanSessionCount, scanSessionFeedback, scanSessionItems, scanUndoStack.length, handleUndoScan, lastScannedKeyNonce, language, t]);

  return (
    <div
      className="flex flex-col h-full pb-16 gap-3 px-2 pt-2 bg-[#0b0d10]"
      style={{ direction: language === "ar" ? "rtl" : "ltr" }}
    >
      <div
        className={`glass-card-strong rounded-2xl border border-gold/25 px-4 pt-4 pb-3 relative shadow-lg ${
          isSearchDropdownOpen ? "z-[75]" : ""
        }`}
      >
        <div className="relative flex items-center justify-between gap-2 mb-3">
          <h1 className="text-xl font-extrabold gold-text truncate shrink-0 tracking-wide">
            POS ABDE
          </h1>

          <div className="flex items-center gap-2 min-w-0">
            {itemCount > 0 && (
              <div className="px-2.5 py-1 rounded-lg bg-gold/10 border border-gold/25 flex items-center gap-1.5 shrink-0">
                <ShoppingBag size={12} className="text-gold" />
                <span className="text-sm font-bold text-gold numeric">{itemCount}</span>
              </div>
            )}
            {onOpenProducts && items.length > 0 && (
              <button
                type="button"
                onClick={onOpenProducts}
                className="px-3 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Plus size={14} /> {t("إضافة", "Add")}
              </button>
            )}

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setBranchMenuOpen((v) => !v)}
                aria-label={t("تبديل الفرع", "Switch branch")}
                aria-expanded={branchMenuOpen}
                className="flex items-center gap-1.5 rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-gold hover:bg-gold/20 transition-colors"
              >
                <Building2 size={15} />
                <span className="text-xs font-bold max-w-[110px] truncate">
                  {currentBranch?.name ?? t("الفرع", "Branch")}
                </span>
                <ChevronDown
                  size={14}
                  className={`transition-transform ${branchMenuOpen ? "rotate-180" : ""}`}
                />
              </button>

              {branchMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-[80]"
                    onClick={() => setBranchMenuOpen(false)}
                  />
                  <div
                    className="fixed right-3 top-16 z-[90] w-64 max-w-[calc(100vw-1.5rem)] max-h-[70vh] overflow-y-auto rounded-2xl border border-gold/40 bg-[#12110d] p-2.5 shadow-2xl space-y-2"
                    style={{ direction: language === "ar" ? "rtl" : "ltr" }}
                  >
                    <p className="text-[11px] font-semibold text-gold px-1">
                      {t(`الفروع (${localBranches.length})`, `Branches (${localBranches.length})`)}
                    </p>

                    <div className="space-y-1.5">
                      {localBranches.map((b) => {
                        const isCurrent = b.id === currentBranchId;
                        const isRenaming = renamingBranchId === b.id;
                        return (
                          <div
                            key={b.id}
                            className={`rounded-xl border px-2 py-2 ${
                              isCurrent
                                ? "border-gold/60 bg-gold/10"
                                : "border-white/10 bg-white/[0.03]"
                            }`}
                          >
                            {isRenaming ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={renameValue}
                                  onChange={(e) => setRenameValue(e.target.value)}
                                  className="h-8 min-w-0 flex-1 rounded-lg border border-gold/40 bg-black/40 px-2 text-xs text-ivory focus:outline-none"
                                  dir="rtl"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(b.id)}
                                  className="p-1.5 rounded-lg bg-gold text-black"
                                  title={t("حفظ", "Save")}
                                >
                                  <CheckCircle2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingBranchId(null);
                                    setRenameValue("");
                                  }}
                                  className="p-1.5 rounded-lg bg-white/10 text-muted-foreground"
                                  title={t("إلغاء", "Cancel")}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBranchMenuOpen(false);
                                    if (!isCurrent) onSwitchBranch?.(b.id);
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-right"
                                >
                                  <Building2 size={13} className="shrink-0 text-gold" />
                                  <span
                                    className={`truncate text-[11px] font-bold ${
                                      isCurrent ? "text-gold" : "text-ivory"
                                    }`}
                                  >
                                    {b.name}
                                  </span>
                                  {isCurrent && (
                                    <Check size={12} className="shrink-0 text-gold" />
                                  )}
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingBranchId(b.id);
                                      setRenameValue(b.name);
                                    }}
                                    className="p-1 rounded-md border border-white/10 bg-white/5 text-muted-foreground hover:text-gold"
                                    title={t("تغيير الاسم", "Rename")}
                                  >
                                    <Pencil size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateBranchInline(b)}
                                    className="p-1 rounded-md border border-gold/30 bg-gold/10 text-gold hover:bg-gold/20"
                                    title={t("نسخ الفرع (منتجات ومتغيرات فقط)", "Duplicate branch (products/variants only)")}
                                  >
                                    <Copy size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBranchInline(b)}
                                    disabled={isCurrent}
                                    className="p-1 rounded-md border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-30"
                                    title={isCurrent ? t("لا يمكن حذف الفرع الحالي", "Cannot delete current branch") : t("حذف الفرع", "Delete branch")}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {onCreateBranch && (
                      <div className="border-t border-white/10 pt-2 space-y-1.5">
                        <p className="text-[10px] font-semibold text-gold px-1">
                          {t("إضافة فرع جديد", "Add new branch")}
                        </p>
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={newBranchName}
                            onChange={(e) => setNewBranchName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleCreateBranchInline();
                            }}
                            placeholder={t("اسم الفرع الجديد", "New branch name")}
                            className="h-8 min-w-0 flex-1 rounded-xl border border-gold/30 bg-black/40 px-2 text-[11px] text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold"
                            dir={language === "ar" ? "rtl" : "ltr"}
                          />
                          <button
                            type="button"
                            onClick={() => void handleCreateBranchInline()}
                            disabled={!newBranchName.trim() || isCreatingBranch}
                            className="shrink-0 rounded-xl gold-gradient px-2.5 text-black text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                          >
                            <Plus size={13} />
                            {t("إضافة", "Add")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className={`relative flex items-center rounded-2xl border shadow-inner transition-all ${
            inlineScannerActive
              ? "border-gold/70 bg-gold/10"
              : "border-white/10 bg-white/[0.04]"
          }`}
        >
          <button onClick={() => { setInlineScannerActive(true); barcodeInputRef.current?.focus(); }} className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0">
            <ScanBarcode size={18} />
          </button>
          <input ref={barcodeInputRef} type="text" value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setShowSearchDropdown(true); }} onKeyDown={handleSearchKeyDown} onFocus={() => { setInlineScannerActive(true); if (searchTerm.trim()) setShowSearchDropdown(true); }} placeholder={t("ابحث باسم المادة أو المتغير أو الباركود...", "Search by product, variant or barcode...")} className="flex-1 bg-transparent py-2.5 text-sm text-ivory focus:outline-none" dir={language === "ar" ? "rtl" : "ltr"} />
          {searchTerm && (
            <div className="flex items-center shrink-0">
              <button type="button" onClick={() => { setSearchTerm(""); setShowSearchDropdown(false); }} className="w-8 h-10 flex items-center justify-center"><X size={15} /></button>
              <button type="button" onClick={() => handleBarcode(searchTerm)} className="w-10 h-10 flex items-center justify-center"><Search size={16} className="text-gold" /></button>
            </div>
          )}
        </div>

        {isSearchDropdownOpen && (
          <div className="absolute right-4 left-4 top-full mt-2 z-[75] max-h-[55vh] overflow-y-auto rounded-2xl border border-gold/35 bg-[#12110d] shadow-2xl">
            {searchSuggestions.map((candidate) => (
              <button key={candidate.key} type="button" onClick={() => handleSelectSuggestion(candidate)} className="w-full px-3 py-2.5 text-right flex items-center justify-between gap-2 border-b border-white/5 last:border-b-0">
                <span className="text-xs text-ivory truncate">{candidate.displayName}</span>
                <span className="text-xs font-bold text-gold numeric">{candidate.price.toFixed(2)} {settings.currency}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {isSearchDropdownOpen && <div className="fixed inset-0 z-[70]" onClick={() => setShowSearchDropdown(false)} />}

      <div className="glass-card-strong flex min-h-0 flex-1 flex-col rounded-2xl border border-gold/20 px-4 py-4 shadow-lg">
        {lastCartUndo && !externalScannerOpen && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-1.5 shrink-0">
            <span className="text-[11px] text-ivory truncate">{t("تم مسح:", "Scanned:")} <span className="font-bold text-gold">{lastCartUndo.name}</span></span>
            <button type="button" onClick={handleUndoCartScan} className="shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[10px] font-bold text-red-200 flex items-center gap-1">
              <Undo2 size={12} /> {t("تراجع", "Undo")}
            </button>
          </div>
        )}
        {items.length > 0 && (
          <div className="min-h-0 flex-1 overflow-y-auto mb-3 space-y-1">
            {items.map((item) => (
              <CartItemStrip key={item.variantId || item.productId} item={item} onMakePricePermanent={handleMakePricePermanent} />
            ))}
          </div>
        )}
        {items.length === 0 && (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center text-muted-foreground px-4">
            <ShoppingBag size={40} className="mb-3 opacity-30 text-gold/50" />
            <p className="text-sm font-medium text-ivory/80">{t("لا توجد منتجات في الفاتورة", "No items in the invoice")}</p>
            {onOpenProducts && (
              <button type="button" onClick={onOpenProducts} className="mt-5 px-7 py-3 rounded-xl gold-gradient text-black text-sm font-bold flex items-center gap-2">
                <Plus size={18} /> {t("إضافة منتجات", "Add products")}
              </button>
            )}
          </div>
        )}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("خصم:", "Discount:")}</span>
            <input type="number" value={discount || ""} onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)} className="w-16 bg-white/5 border border-gold/20 rounded-lg px-2 py-1 text-xs text-ivory numeric" dir="ltr" placeholder="0" />
          </div>
          <div className="text-left">
            <p className="text-[10px] text-muted-foreground">{t("الإجمالي", "Total")}</p>
            <p className="text-xl font-bold text-gold numeric">{finalTotal.toFixed(2)}<span className="text-xs font-normal mr-1">{settings.currency}</span></p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirmClearCartOpen(true)} disabled={items.length === 0} className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 disabled:opacity-30">
            <Trash2 size={18} />
          </button>
          <button onClick={handleCompleteSale} disabled={items.length === 0} className="flex-1 py-3 px-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40">
            <ShoppingBag size={18} className="shrink-0" />
            <span>{t("إتمام البيع", "Complete Sale")}</span>
            {itemCount > 0 && <span className="numeric inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-black/20 text-black text-xs font-extrabold">{itemCount}</span>}
          </button>
          <button type="button" onClick={() => setQuickAddBarcode(NO_BARCODE_LABEL)} className="p-3 rounded-xl bg-gold/10 border border-gold/30 text-gold">
            <Zap size={18} />
          </button>
        </div>
      </div>

      {externalScannerOpen && (
        <CameraScanner
          key={scannerKey}
          onDetected={handleScannerBarcode}
          onClose={() => onExternalScannerClose?.()}
          onPreview={setLastScannedBarcode}
          isBarcodeKnown={(barcode) => Boolean(matchFromBarcode(categories, barcode))}
          onAddUnknownBarcode={(barcode) => scheduleQuickAdd(barcode)}
          onPlayFeedbackSound={(kind) => { if (kind === "new") playMp3Sound(newSoundFile, "new", { vibrate: true }); }}
          label={t("مسح منتج", "Scan Product")}
          continuous
          bottomPanel={scanSessionPanel}
          reserveBottomSpace
          scanFlyout={scanFlyout}
        />
      )}

      {quickAddBarcode && (
        <div className="relative z-[120]">
          <QuickAddModal
            barcode={quickAddBarcode}
            categories={categories}
            onSave={handleQuickAddSave}
            onClose={() => {
              setQuickAddBarcode(null);
              if (externalScannerOpen) setScannerKey((k) => k + 1);
            }}
            existingProducts={allProducts}
          />
        </div>
      )}

      {weightedModal && (
        <div className="relative z-[130]">
          <WeightEntryModal
            productName={weightedModal.product.name}
            unitPrice={weightedModal.product.price}
            currency={settings.currency}
            onConfirm={handleWeightedConfirm}
            onClose={() => setWeightedModal(null)}
          />
        </div>
      )}
      {confirmClearCartOpen && (
        <ConfirmClearCartModal
          onConfirm={() => { clearCart(); setDiscount(0); setLastCartUndo(null); setConfirmClearCartOpen(false); }}
          onCancel={() => setConfirmClearCartOpen(false)}
        />
      )}
      {paymentModalOpen && (
        <PaymentModal
          total={finalTotal}
          currency={settings.currency}
          onConfirm={handlePaymentConfirm}
          onClose={() => setPaymentModalOpen(false)}
        />
      )}
    </div>
  );
}

function ConfirmClearCartModal({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void; }) {
  const { t, language } = useLanguage();
  return (
    <div className="fixed inset-0 z-[140] flex items-start justify-center p-4 pt-6" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="absolute inset-0 bg-black/75" onClick={onCancel} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 border border-red-500/25 text-center animate-slide-up">
        <h3 className="text-base font-bold text-ivory mb-2">{t("حذف الفاتورة الحالية", "Clear current invoice")}</h3>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-ivory text-xs font-bold">{t("إلغاء", "Cancel")}</button>
          <button type="button" onClick={onConfirm} className="py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold">{t("تأكيد الحذف", "Confirm")}</button>
        </div>
      </div>
    </div>
  );
}

function WeightEntryModal({ productName, unitPrice, currency, onConfirm, onClose }: { productName: string; unitPrice: number; currency: string; onConfirm: (data: { qty: number; price: number; totalOverride?: number }) => void; onClose: () => void; }) {
  const { t, language } = useLanguage();
  const [mode, setMode] = useState<"qty" | "total">("total");
  const [priceInput, setPriceInput] = useState(toLatinDigits(String(unitPrice)));
  const [qtyInput, setQtyInput] = useState("");
  const [totalInput, setTotalInput] = useState("");
  const priceNum = parseFloat(cleanDecimal(priceInput)) || 0;
  const qtyNum = parseFloat(cleanDecimal(qtyInput)) || 0;
  const totalNum = parseFloat(cleanDecimal(totalInput)) || 0;
  const handleQtyChange = (raw: string) => { const c = cleanDecimal(raw); setQtyInput(c); setMode("qty"); setTotalInput(c.trim() && priceNum > 0 ? ((parseFloat(c) || 0) * priceNum).toFixed(2) : ""); };
  const handleTotalChange = (raw: string) => { const c = cleanDecimal(raw); setTotalInput(c); setMode("total"); if (c.trim() && priceNum > 0) setQtyInput(String(roundQty((parseFloat(c) || 0) / priceNum))); else setQtyInput(""); };
  const confirm = () => {
    if (priceNum <= 0) return;
    if (mode === "total") { const t2 = Math.max(0, totalNum); const q = roundQty(t2 / priceNum); if (q > 0) onConfirm({ qty: q, price: priceNum, totalOverride: roundMoney(t2) }); }
    else { const q = roundQty(qtyNum); if (q > 0) onConfirm({ qty: q, price: priceNum }); }
  };
  return (
    <div className="fixed inset-0 z-[130] flex items-start justify-center p-4 pt-4" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-3">
          <div><p className="text-xs text-muted-foreground">{t("إضافة مادة بالوزن / ميزان", "Add weighted item")}</p><h3 className="text-base font-bold gold-text">{productName}</h3></div>
          <button onClick={onClose} className="p-2 rounded-lg text-muted-foreground"><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-4 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button type="button" onClick={() => setMode("total")} className={`py-2 rounded-lg text-xs font-bold ${mode === "total" ? "gold-gradient text-black" : "text-muted-foreground"}`}>{t("إدخال بالسعر الإجمالي", "Enter total")}</button>
          <button type="button" onClick={() => setMode("qty")} className={`py-2 rounded-lg text-xs font-bold ${mode === "qty" ? "gold-gradient text-black" : "text-muted-foreground"}`}>{t("إدخال بالوزن (كغ)", "Enter weight (kg)")}</button>
        </div>
        <div className="space-y-3">
          <div><label className="text-xs text-muted-foreground mb-1 block">{t(`سعر الكيلو (${currency})`, `Price per kg (${currency})`)}</label><input type="text" inputMode="decimal" value={priceInput} onChange={(e) => setPriceInput(cleanDecimal(e.target.value))} className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-2.5 text-sm text-ivory numeric" dir="ltr" /></div>
          {mode === "total" ? (
            <><div><label className="text-xs text-gold mb-1 block">{t(`السعر الإجمالي (${currency})`, `Total price (${currency})`)}</label><input type="text" inputMode="decimal" value={totalInput} onChange={(e) => handleTotalChange(e.target.value)} placeholder="0.00" className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric" dir="ltr" /></div>
            <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex justify-between"><span className="text-xs text-muted-foreground">{t("الوزن المحسوب", "Computed weight")}</span><span className="text-base font-bold text-gold numeric">{totalInput.trim() && priceNum > 0 ? `${roundQty(totalNum / priceNum)} ${t("كغ", "kg")}` : "—"}</span></div></>
          ) : (
            <><div><label className="text-xs text-gold mb-1 block">{t("الوزن (كغ)", "Weight (kg)")}</label><input type="text" inputMode="decimal" value={qtyInput} onChange={(e) => handleQtyChange(e.target.value)} placeholder="0.000" className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric" dir="ltr" /></div>
            <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex justify-between"><span className="text-xs text-muted-foreground">{t("السعر الإجمالي", "Total price")}</span><span className="text-base font-bold text-gold numeric">{qtyInput.trim() && priceNum > 0 ? `${(qtyNum * priceNum).toFixed(2)} ${currency}` : `0.00 ${currency}`}</span></div></>
          )}
        </div>
        <button type="button" onClick={confirm} className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm">{t("إضافة إلى الفاتورة", "Add to invoice")}</button>
      </div>
    </div>
  );
}

function ScannedProductCard({ item, onIncrease, onDecrease, onRemove, highlightNonce = 0 }: { item: CartItem; onIncrease: () => void; onDecrease: () => void; onRemove: () => void; highlightNonce?: number; }) {
  const { t } = useLanguage();
  const [feedback, setFeedback] = useState<"increase" | "decrease" | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const clearLongPress = () => { if (longPressTimerRef.current !== null) { window.clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; } };
  useEffect(() => () => clearLongPress(), []);
  return (
    <article key={highlightNonce > 0 ? `hl-${highlightNonce}` : undefined} className={`flex min-w-0 flex-col gap-1.5 rounded-xl border border-gold/20 bg-gradient-to-br from-[#1a1710] to-[#10100e] p-2 ${highlightNonce > 0 ? "scan-card-arrived" : ""}`}>
      <button
        type="button"
        style={{ touchAction: "manipulation", userSelect: "none" }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          suppressClickRef.current = false; clearLongPress();
          longPressTimerRef.current = window.setTimeout(() => { longPressTimerRef.current = null; suppressClickRef.current = true; setFeedback("decrease"); onDecrease(); }, 450);
        }}
        onPointerUp={() => clearLongPress()}
        onPointerCancel={() => clearLongPress()}
        onClick={(e) => {
          if (suppressClickRef.current) { e.preventDefault(); e.stopPropagation(); suppressClickRef.current = false; return; }
          setFeedback("increase"); onIncrease();
        }}
        className={`flex min-h-[72px] w-full items-start justify-between gap-2 rounded-lg p-2 text-right ${feedback === "increase" ? "bg-gold/10 ring-1 ring-gold/50" : feedback === "decrease" ? "bg-rose-300/10 ring-1 ring-rose-300/40" : "hover:bg-white/[0.035]"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-ivory">{item.name}</span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-gold tabular-nums" dir="ltr">
            <span>{item.price.toFixed(2)} {t("د.ج", "DA")}</span>
            {item.isWeighted && <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[9px] text-gold" dir="rtl">{t("ميزان", "Scale")}</span>}
          </span>
          <span className="mt-1 block text-[10px] font-semibold text-ivory/80 tabular-nums" dir="ltr">{getCartItemTotal(item).toFixed(2)} {t("د.ج", "DA")}</span>
        </span>
        <span className="shrink-0 rounded-full border border-gold/35 bg-gold/10 px-2 py-1 text-[11px] font-bold text-gold tabular-nums" dir="ltr">{formatQty(item)}</span>
      </button>
      <div className="flex items-center justify-between gap-1 border-t border-white/[0.06] pt-1.5">
        <span className="truncate text-[9px] text-muted-foreground">{item.isWeighted ? t("±0.25 كغ", "±0.25 kg") : t("زيادة / ضغط مطوّل للإنقاص", "Tap to inc / long-press to dec")}</span>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={onDecrease} className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-ivory"><Minus size={13} /></button>
          <button type="button" onClick={onIncrease} className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/20 text-gold"><Plus size={13} /></button>
          <button type="button" onClick={onRemove} className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground"><Trash2 size={13} /></button>
        </div>
      </div>
    </article>
  );
}

function PaymentModal({ total, currency, onConfirm, onClose }: {
  total: number;
  currency: string;
  onConfirm: (payment: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
    customerName?: string;
    customerPhone?: string;
  }) => void;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const [method, setMethod] = useState<"cash" | "credit">("cash");
  const [paidInput, setPaidInput] = useState("");
  const [debtorName, setDebtorName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [showDebtorSuggestions, setShowDebtorSuggestions] = useState(false);

  const savedDebtorNames = useMemo(() => {
    const names = new Set<string>();
    const branchId = getActiveBranchId();
    const allReceipts = branchId ? getReceipts(branchId) : [];
    for (const r of allReceipts) {
      const d = r.debtorName?.trim();
      if (d) names.add(d);
      const c = r.customerName?.trim();
      if (c) names.add(c);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "ar"));
  }, []);

  const filteredDebtorNames = useMemo(() => {
    const q = debtorName.trim().toLowerCase();
    return q ? savedDebtorNames.filter((n) => n.toLowerCase().includes(q)) : savedDebtorNames;
  }, [savedDebtorNames, debtorName]);

  const paidAmount = method === "cash" ? total : Math.min(Math.max(parseFloat(paidInput) || 0, 0), total);
  const remainingAmount = Math.max(0, total - paidAmount);
  const needsDebtor = remainingAmount > 0;
  const canConfirm = !needsDebtor || debtorName.trim().length >= 2;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-4 overflow-y-auto" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-4">
          <div><p className="text-xs text-muted-foreground">{t("إتمام البيع", "Complete Sale")}</p><h3 className="text-lg font-bold gold-text">{t("اختر طريقة الدفع", "Choose payment method")}</h3></div>
          <button onClick={onClose} className="p-2 rounded-lg text-muted-foreground"><X size={18} /></button>
        </div>
        <div className="rounded-xl border border-gold/20 bg-gold/5 p-3 mb-4 flex justify-between"><span className="text-sm text-muted-foreground">{t("الإجمالي", "Total")}</span><span className="text-xl font-bold text-gold numeric">{total.toFixed(2)} {currency}</span></div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setMethod("cash")} className={`rounded-xl border px-2 py-3 flex flex-col items-center gap-1 text-xs ${method === "cash" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-white/5 text-muted-foreground"}`}><Banknote size={18} />{t("نقداً", "Cash")}</button>
          <button onClick={() => setMethod("credit")} className={`rounded-xl border px-2 py-3 flex flex-col items-center gap-1 text-xs ${method === "credit" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-white/5 text-muted-foreground"}`}><HandCoins size={18} />{t("دين", "Credit")}</button>
        </div>
        {method === "credit" && (
          <div className="mt-4 space-y-3">
            <div><label className="text-xs text-muted-foreground mb-1 block">{t("المبلغ المدفوع (اختياري)", "Paid amount (optional)")}</label><input type="number" min="0" max={total} step="0.01" value={paidInput} onChange={(e) => setPaidInput(e.target.value)} placeholder="0.00" className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory numeric" dir="ltr" /></div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">{t("اسم الزبون المدين", "Debtor name")}</label>
              <div className="relative z-[120]">
                <input type="text" value={debtorName} onChange={(e) => { setDebtorName(e.target.value); setShowDebtorSuggestions(true); }} onFocus={() => setShowDebtorSuggestions(true)} placeholder={t("اكتب اسم الزبون أو اختر من القائمة", "Type debtor name or choose from list")} className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 pl-10 text-sm text-ivory" />
                <button type="button" onClick={() => setShowDebtorSuggestions((p) => !p)} className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-gold"><ChevronDown size={18} /></button>
                {showDebtorSuggestions && (
                  <>
                    <div className="fixed inset-0 z-[110]" onClick={() => setShowDebtorSuggestions(false)} />
                    <div className="absolute right-0 left-0 top-full mt-1 z-[120] max-h-44 overflow-y-auto rounded-xl border border-gold/30 bg-[#14130f]">
                      {filteredDebtorNames.map((name) => (
                        <button key={name} type="button" onClick={() => { setDebtorName(name); setShowDebtorSuggestions(false); }} className="w-full px-3 py-2.5 text-right text-xs text-ivory hover:bg-gold/15 flex justify-between">{name}<span className="text-[10px] text-gold/70">{t("اختيار", "Select")}</span></button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="flex justify-between rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2"><span className="text-xs text-muted-foreground">{t("المتبقي على الزبون", "Remaining on debtor")}</span><span className="text-sm font-bold text-red-300 numeric">{remainingAmount.toFixed(2)} {currency}</span></div>
          </div>
        )}

        {/* ✅ اسم الزبون (اختياري) - يظهر عند الدفع النقدي أو الدين */}
        <div className="mt-4">
          <label className="text-xs text-muted-foreground mb-1 block">
            {t("اسم الزبون (اختياري)", "Customer name (optional)")}
          </label>
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={t("اسم الزبون", "Customer name")}
            className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory"
            dir={language === "ar" ? "rtl" : "ltr"}
          />
        </div>

        <div className="mt-4"><label className="text-xs text-muted-foreground mb-1 block">{t("هاتف العميل (اختياري)", "Customer phone (optional)")}</label><input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder={t("رقم الهاتف", "Phone number")} className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory numeric" dir="ltr" /></div>
        <button onClick={() => canConfirm && onConfirm({ paymentMethod: method, paidAmount, remainingAmount, debtorName: needsDebtor ? debtorName.trim() : undefined, customerName: customerName.trim() || undefined, customerPhone: customerPhone.trim() || undefined })} disabled={!canConfirm} className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40">{t("تأكيد البيع", "Confirm Sale")}</button>
      </div>
    </div>
  );
}
