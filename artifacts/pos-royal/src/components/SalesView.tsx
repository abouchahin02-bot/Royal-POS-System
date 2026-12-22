import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import {
  Search,
  ScanBarcode,
  Trash2,
  ShoppingBag,
  TrendingUp,
  Layers,
  Plus,
  Minus,
  Banknote,
  HandCoins,
  X,
  Zap,
  ChevronDown,
  Undo2,
  Volume2,
  Check,
  Play,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product, CartItem, PaymentMethod } from "../types";
import { UNCATEGORIZED_ID, getCartItemTotal } from "../types";
import { getActiveBranchId, getReceipts } from "../services/localDB";
import QuickAddModal from "./QuickAddModal";
import CartItemStrip from "./CartItemStrip";
import CameraScanner from "./CameraScanner";

const NO_BARCODE_LABEL = "بدون باركود";
const FOUND_SOUND_STORAGE_KEY = "royal_pos_scan_found_sound_v1";
const NEW_SOUND_STORAGE_KEY = "royal_pos_scan_new_sound_v1";

/* ===================== أصوات مسح الباركود (ملفات MP3) ===================== */
interface SoundOption {
  file: string;
  label: string;
  description: string;
}

const SOUND_FILES: SoundOption[] = [
  {
    file: "03_double_beep.mp3",
    label: "صفير مزدوج",
    description: "نغمة قصيرة مزدوجة كلاسيكية",
  },
  {
    file: "04_succes_montant.mp3",
    label: "نجاح / صاعد",
    description: "نغمة نجاح واضحة",
  },
  {
    file: "06_caisse.mp3",
    label: "جرس الصندوق",
    description: "صوت الكاشير الكلاسيكي",
  },
  {
    file: "09_erreur.mp3",
    label: "خطأ / تنبيه",
    description: "نغمة تحذير أو خطأ",
  },
  {
    file: "10_produit_inconnu.mp3",
    label: "منتج غير معروف",
    description: "تنبيه المادة غير المسجلة",
  },
];

const DEFAULT_FOUND_SOUND = "03_double_beep.mp3";
const DEFAULT_NEW_SOUND = "10_produit_inconnu.mp3";

function getSoundUrl(file: string): string {
  try {
    return new URL(file, window.location.href).href;
  } catch {
    return `./${file}`;
  }
}

let sharedAudioCtx: AudioContext | null = null;
const audioPool = new Map<string, HTMLAudioElement>();
const audioBufferCache = new Map<string, AudioBuffer>();
const pendingBufferLoads = new Map<string, Promise<AudioBuffer | null>>();

function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state !== "running") void sharedAudioCtx.resume();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getOrCreateAudio(file: string): HTMLAudioElement {
  let audio = audioPool.get(file);
  if (!audio) {
    audio = new Audio(getSoundUrl(file));
    audio.preload = "auto";
    audio.volume = 1;
    audioPool.set(file, audio);
  }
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
    } catch {
      return null;
    } finally {
      pendingBufferLoads.delete(file);
    }
  })();

  pendingBufferLoads.set(file, promise);
  return promise;
}

function preloadAudioBuffers() {
  for (const sound of SOUND_FILES) {
    void loadAudioBuffer(sound.file);
  }
}

function playAudioBuffer(buffer: AudioBuffer): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state !== "running") void ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

function unlockAudioPlayback() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state !== "running") void ctx.resume();
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
  preloadAudioBuffers();
}

function playSegmentsViaWebAudio(found: boolean) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state !== "running") void ctx.resume();
    if (found) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime;
      osc.type = "square";
      osc.frequency.setValueAtTime(2400, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.9, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    } else {
      const notes = [900, 600];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + idx * 0.17;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.9, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.2);
      });
    }
  } catch {
    // ignore
  }
}

function playMp3Sound(
  file: string,
  kind: "found" | "new",
  options?: { vibrate?: boolean },
) {
  if (options?.vibrate) {
    try {
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(kind === "found" ? [30] : [45, 70, 45]);
      }
    } catch {
      // ignore
    }
  }

  const cached = audioBufferCache.get(file);
  if (cached) {
    if (playAudioBuffer(cached)) return;
  }

  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state !== "running") void ctx.resume();
    void loadAudioBuffer(file).then((buffer) => {
      if (buffer) {
        if (!playAudioBuffer(buffer)) {
          playSegmentsViaWebAudio(kind === "found");
        }
      } else {
        // Fallback to HTMLAudio element if WebAudio decoding failed
        try {
          const audio = getOrCreateAudio(file);
          try {
            if (audio.readyState > 0) audio.currentTime = 0;
          } catch {
            // ignore currentTime errors
          }
          audio.volume = 1;
          const promise = audio.play();
          if (promise && typeof promise.catch === "function") {
            promise.catch(() => playSegmentsViaWebAudio(kind === "found"));
          }
        } catch {
          playSegmentsViaWebAudio(kind === "found");
        }
      }
    });
    return;
  }

  // No AudioContext available -> HTMLAudio fallback
  try {
    const audio = getOrCreateAudio(file);
    try {
      if (audio.readyState > 0) audio.currentTime = 0;
    } catch {
      // ignore
    }
    audio.volume = 1;
    const promise = audio.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(() => {
        playSegmentsViaWebAudio(kind === "found");
      });
    }
  } catch {
    playSegmentsViaWebAudio(kind === "found");
  }
}
/* ========================================================================= */

interface BarcodeMatch {
  item: CartItem;
  stock: number;
}

interface SearchCandidate {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  displayName: string;
  price: number;
  cost: number;
  stock: number;
  stockAlert: number;
  barcode?: string;
  isWeighted: boolean;
  score: number;
}

interface ScanUndoEntry {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  prevQty: number;
  prevTotalOverride?: number;
}

interface CartUndoEntry {
  productId: string;
  variantId?: string;
  name: string;
  prevQty: number;
  prevTotalOverride?: number;
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();
}

function normalizeArabicForSearch(value: string): string {
  return normalizeDigits(value)
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function cleanDecimal(raw: string): string {
  const latin = toLatinDigits(raw)
    .replace(/[\u066b\u060c,]/g, ".")
    .replace(/[^0-9.]/g, "");
  const [head, ...rest] = latin.split(".");
  return rest.length > 0 ? `${head}.${rest.join("")}` : head;
}

function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function matchFromBarcode(categories: CatalogCategory[], barcode: string): BarcodeMatch | null {
  const target = normalizeDigits(barcode);
  for (const category of categories) {
    for (const product of category.items) {
      if (product.barcode && normalizeDigits(product.barcode) === target) {
        return {
          stock: product.stock,
          item: {
            productId: product.id,
            name: product.name,
            price: product.price,
            cost: product.cost,
            qty: 1,
            barcode: product.barcode,
            isWeighted: Boolean(product.isWeighted),
          },
        };
      }
      const variant = product.variants.find(
        (item) => item.barcode && normalizeDigits(item.barcode) === target
      );
      if (variant) {
        return {
          stock: variant.stock,
          item: {
            productId: product.id,
            variantId: variant.id,
            name: `${product.name} — ${variant.name}`,
            price: variant.price,
            cost: variant.cost,
            qty: 1,
            barcode: variant.barcode,
            isWeighted: Boolean(variant.isWeighted ?? product.isWeighted),
          },
        };
      }
    }
  }
  return null;
}

function formatQty(item: CartItem): string {
  if (item.isWeighted) {
    return `${roundQty(item.qty)} كغ`;
  }
  return `x${item.qty}`;
}

interface WeightedTargetProduct {
  productId: string;
  variantId?: string;
  name: string;
  price: number;
  cost: number;
  barcode?: string;
}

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
    customerPhone?: string;
  }) => void;
  externalScannerOpen?: boolean;
  onExternalScannerClose?: () => void;
  onOpenProducts?: () => void;
}

export default function SalesView({
  categories,
  onCategoriesChange,
  onCompleteSale,
  externalScannerOpen = false,
  onExternalScannerClose,
  onOpenProducts,
}: SalesViewProps) {
  const {
    items,
    addItem,
    removeItem,
    updateItem,
    clearCart,
    total,
    totalProfit,
    itemCount,
  } = useCart();
  const { settings } = useSettings();
  const allowZeroStock = Boolean(settings.allowZeroStockSale);

  const [foundSoundFile, setFoundSoundFile] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(FOUND_SOUND_STORAGE_KEY);
      if (saved && SOUND_FILES.some((s) => s.file === saved)) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_FOUND_SOUND;
  });

  const [newSoundFile, setNewSoundFile] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(NEW_SOUND_STORAGE_KEY);
      if (saved && SOUND_FILES.some((s) => s.file === saved)) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_NEW_SOUND;
  });

  const [showSoundPicker, setShowSoundPicker] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [quickAddBarcode, setQuickAddBarcode] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [confirmClearCartOpen, setConfirmClearCartOpen] = useState(false);
  const [inlineScannerActive, setInlineScannerActive] = useState(false);
  const [scanSessionItems, setScanSessionItems] = useState<CartItem[]>([]);
  const [scanSessionFeedback, setScanSessionFeedback] = useState("");
  const [lastScannedBarcode, setLastScannedBarcode] = useState("");
  const [scannerKey, setScannerKey] = useState(0);
  const [weightedModal, setWeightedModal] = useState<{
    product: WeightedTargetProduct;
    target: "cart" | "scan";
  } | null>(null);
  const [scanUndoStack, setScanUndoStack] = useState<ScanUndoEntry[]>([]);
  const [lastCartUndo, setLastCartUndo] = useState<CartUndoEntry | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const quickAddTimerRef = useRef<number | null>(null);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const scanSessionItemsRef = useRef(scanSessionItems);
  scanSessionItemsRef.current = scanSessionItems;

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
      if (quickAddTimerRef.current !== null) {
        window.clearTimeout(quickAddTimerRef.current);
      }
    };
  }, []);

  const chooseFoundSound = (file: string) => {
    unlockAudioPlayback();
    setFoundSoundFile(file);
    try {
      window.localStorage.setItem(FOUND_SOUND_STORAGE_KEY, file);
    } catch {
      // ignore
    }
    playMp3Sound(file, "found");
  };

  const chooseNewSound = (file: string) => {
    unlockAudioPlayback();
    setNewSoundFile(file);
    try {
      window.localStorage.setItem(NEW_SOUND_STORAGE_KEY, file);
    } catch {
      // ignore
    }
    playMp3Sound(file, "new");
  };

  const scheduleQuickAdd = useCallback((barcode: string) => {
    if (quickAddTimerRef.current !== null) {
      window.clearTimeout(quickAddTimerRef.current);
    }
    quickAddTimerRef.current = window.setTimeout(() => {
      quickAddTimerRef.current = null;
      setQuickAddBarcode(barcode);
    }, 550);
  }, []);

  const handleUndoScan = useCallback(() => {
    setScanUndoStack((prevStack) => {
      if (prevStack.length === 0) return prevStack;
      const last = prevStack[prevStack.length - 1];
      setScanSessionItems((prevItems) => {
        if (last.prevQty <= 0) {
          return prevItems.filter(
            (item) => (item.variantId || item.productId) !== last.key
          );
        }
        return prevItems.map((item) =>
          (item.variantId || item.productId) === last.key
            ? {
                ...item,
                qty: last.prevQty,
                totalOverride: last.prevTotalOverride,
              }
            : item
        );
      });
      setScanSessionFeedback(`تم التراجع عن مسح: ${last.name}`);
      try {
        if (typeof navigator.vibrate === "function") navigator.vibrate(20);
      } catch {
        // ignore
      }
      return prevStack.slice(0, -1);
    });
  }, []);

  const handleUndoCartScan = useCallback(() => {
    if (!lastCartUndo) return;
    if (lastCartUndo.prevQty <= 0) {
      removeItem(lastCartUndo.productId, lastCartUndo.variantId);
    } else {
      updateItem(
        lastCartUndo.productId,
        {
          qty: lastCartUndo.prevQty,
          totalOverride: lastCartUndo.prevTotalOverride,
        },
        lastCartUndo.variantId
      );
    }
    setLastCartUndo(null);
  }, [lastCartUndo, removeItem, updateItem]);

  const allProducts = useMemo(
    () => categories.flatMap((cat) => cat.items),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    let prods = selectedCatId
      ? categories.find((c) => c.id === selectedCatId)?.items || []
      : allProducts;
    if (searchTerm.trim()) {
      const term = normalizeDigits(searchTerm).toLowerCase();
      prods = prods.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          (p.barcode ? normalizeDigits(p.barcode).includes(term) : false)
      );
    }
    return prods;
  }, [categories, selectedCatId, searchTerm, allProducts]);

  const searchSuggestions = useMemo<SearchCandidate[]>(() => {
    const raw = normalizeArabicForSearch(searchTerm);
    if (!raw) return [];

    const results: SearchCandidate[] = [];

    for (const category of categories) {
      for (const product of category.items) {
        const productNameNorm = normalizeArabicForSearch(product.name);
        const productBarcodeNorm = product.barcode
          ? normalizeDigits(product.barcode).toLowerCase()
          : "";
        const variants = product.variants ?? [];

        if (variants.length > 0) {
          for (const variant of variants) {
            const displayName = `${product.name} — ${variant.name}`;
            const variantNameNorm = normalizeArabicForSearch(variant.name);
            const fullNameNorm = normalizeArabicForSearch(displayName);
            const barcode = variant.barcode || product.barcode;
            const barcodeNorm = barcode
              ? normalizeDigits(barcode).toLowerCase()
              : "";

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
                key: `${product.id}:${variant.id}`,
                productId: product.id,
                variantId: variant.id,
                name: displayName,
                displayName,
                price: variant.price,
                cost: variant.cost,
                stock: variant.stock,
                stockAlert: variant.stockAlert ?? product.stockAlert ?? 5,
                barcode,
                isWeighted: Boolean(variant.isWeighted ?? product.isWeighted),
                score,
              });
            }
          }
        } else {
          const displayName = product.name;
          let score = 0;
          if (productNameNorm.startsWith(raw)) score = 100;
          else if (productBarcodeNorm && productBarcodeNorm.startsWith(raw)) score = 90;
          else if (productNameNorm.includes(raw)) score = 70;
          else if (productBarcodeNorm && productBarcodeNorm.includes(raw)) score = 60;

          if (score > 0) {
            results.push({
              key: product.id,
              productId: product.id,
              name: product.name,
              displayName,
              price: product.price,
              cost: product.cost,
              stock: product.stock,
              stockAlert: product.stockAlert ?? 5,
              barcode: product.barcode,
              isWeighted: Boolean(product.isWeighted),
              score,
            });
          }
        }
      }
    }

    return results
      .sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, "ar"))
      .slice(0, 50);
  }, [categories, searchTerm]);

  const isSearchDropdownOpen =
    showSearchDropdown && searchTerm.trim().length > 0;

  const canSellStock = useCallback(
    (stock: number, label: string) => {
      if (stock > 0 || allowZeroStock) return true;
      window.alert(
        `المخزون صفر للمادة "${label}". فعّل خيار السماح بالبيع عند نفاد المخزون من الإعدادات.`
      );
      return false;
    },
    [allowZeroStock]
  );

  const openWeightedForProduct = (product: WeightedTargetProduct, target: "cart" | "scan") => {
    setWeightedModal({ product, target });
  };

  const handleBarcode = useCallback(
    (barcode: string) => {
      const normalizedBarcode = normalizeDigits(barcode);
      if (!normalizedBarcode) return;

      setSearchTerm("");
      setShowSearchDropdown(false);
      setInlineScannerActive(false);

      const match = matchFromBarcode(categories, normalizedBarcode);
      if (match) {
        playMp3Sound(foundSoundFile, "found", { vibrate: true });
        if (!canSellStock(match.stock, match.item.name)) {
          onExternalScannerClose?.();
          return;
        }
        if (match.item.isWeighted) {
          setWeightedModal({
            product: {
              productId: match.item.productId,
              variantId: match.item.variantId,
              name: match.item.name,
              price: match.item.price,
              cost: match.item.cost,
              barcode: match.item.barcode,
            },
            target: "cart",
          });
        } else {
          const key = match.item.variantId || match.item.productId;
          const existing = itemsRef.current.find(
            (i) => (i.variantId || i.productId) === key
          );
          setLastCartUndo({
            productId: match.item.productId,
            variantId: match.item.variantId,
            name: match.item.name,
            prevQty: existing?.qty ?? 0,
            prevTotalOverride: existing?.totalOverride,
          });
          addItem(match.item);
        }
        onExternalScannerClose?.();
      } else {
        playMp3Sound(newSoundFile, "new", { vibrate: true });
        onExternalScannerClose?.();
        scheduleQuickAdd(normalizedBarcode);
      }
    },
    [
      categories,
      addItem,
      onExternalScannerClose,
      canSellStock,
      scheduleQuickAdd,
      foundSoundFile,
      newSoundFile,
    ]
  );

  const handleSelectSuggestion = useCallback(
    (candidate: SearchCandidate) => {
      if (!canSellStock(candidate.stock, candidate.displayName)) return;

      if (candidate.isWeighted) {
        openWeightedForProduct(
          {
            productId: candidate.productId,
            variantId: candidate.variantId,
            name: candidate.displayName,
            price: candidate.price,
            cost: candidate.cost,
            barcode: candidate.barcode,
          },
          "cart"
        );
      } else {
        addItem({
          productId: candidate.productId,
          variantId: candidate.variantId,
          name: candidate.displayName,
          price: candidate.price,
          cost: candidate.cost,
          qty: 1,
          barcode: candidate.barcode,
          isWeighted: false,
        });
      }

      setSearchTerm("");
      setShowSearchDropdown(false);
      setInlineScannerActive(false);
    },
    [addItem, canSellStock]
  );

  const handleScannerBarcode = useCallback(
    (barcode: string) => {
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
        setScanSessionFeedback(`${match.item.name} — المخزون صفر (غير مسموح)`);
        return;
      }
      if (match.item.isWeighted) {
        setWeightedModal({
          product: {
            productId: match.item.productId,
            variantId: match.item.variantId,
            name: match.item.name,
            price: match.item.price,
            cost: match.item.cost,
            barcode: match.item.barcode,
          },
          target: "scan",
        });
        return;
      }

      const key = match.item.variantId || match.item.productId;
      const existing = scanSessionItemsRef.current.find(
        (item) => (item.variantId || item.productId) === key
      );
      setScanUndoStack((prev) => [
        ...prev,
        {
          key,
          productId: match.item.productId,
          variantId: match.item.variantId,
          name: match.item.name,
          prevQty: existing?.qty ?? 0,
          prevTotalOverride: existing?.totalOverride,
        },
      ]);

      setScanSessionItems((previous) => {
        const existingItem = previous.find(
          (item) => (item.variantId || item.productId) === key
        );
        const others = previous.filter(
          (item) => (item.variantId || item.productId) !== key
        );
        return [
          existingItem
            ? { ...existingItem, qty: existingItem.qty + 1, isWeighted: false }
            : match.item,
          ...others,
        ];
      });
      setScanSessionFeedback(`${match.item.name} — تمت إضافته`);
    },
    [
      categories,
      onExternalScannerClose,
      allowZeroStock,
      scheduleQuickAdd,
      foundSoundFile,
      newSoundFile,
    ]
  );

  const scanSessionCount = useMemo(
    () => scanSessionItems.reduce((sum, item) => sum + item.qty, 0),
    [scanSessionItems]
  );

  const scanSessionTotal = useMemo(
    () => scanSessionItems.reduce((sum, item) => sum + getCartItemTotal(item), 0),
    [scanSessionItems]
  );

  const updateScanSessionQty = (target: CartItem, delta: number) => {
    const targetKey = target.variantId || target.productId;
    setScanSessionItems((previous) =>
      previous
        .map((item) =>
          (item.variantId || item.productId) === targetKey
            ? {
                ...item,
                qty: Math.max(0, roundQty(item.qty + delta)),
                totalOverride: undefined,
              }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const removeScanSessionItem = (target: CartItem) => {
    const targetKey = target.variantId || target.productId;
    setScanSessionItems((previous) =>
      previous.filter((item) => (item.variantId || item.productId) !== targetKey)
    );
  };

  const commitScanSession = () => {
    if (scanSessionItems.length === 0) return;
    scanSessionItems.forEach((item) =>
      addItem({ ...item, isWeighted: Boolean(item.isWeighted) })
    );
    setScanSessionItems([]);
    setScanUndoStack([]);
    setScanSessionFeedback("");
    setLastScannedBarcode("");
    onExternalScannerClose?.();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) {
      handleBarcode(searchTerm.trim());
    }
  };

  const handleAddProduct = (product: Product) => {
    if (!canSellStock(product.stock, product.name)) return;
    if (product.isWeighted) {
      openWeightedForProduct(
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          cost: product.cost,
          barcode: product.barcode,
        },
        "cart"
      );
      return;
    }
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
      isWeighted: false,
    });
  };

  const handleQuickAddSave = (savedProduct: Product, saveToCatalog = true) => {
    const product =
      savedProduct.barcode === NO_BARCODE_LABEL
        ? { ...savedProduct, barcode: "" }
        : savedProduct;

    if (externalScannerOpen) {
      if (saveToCatalog) {
        onCategoriesChange(
          categories.map((cat) =>
            cat.id === UNCATEGORIZED_ID
              ? { ...cat, items: [...cat.items, product] }
              : cat
          )
        );
      }
      if (product.isWeighted) {
        setQuickAddBarcode(null);
        openWeightedForProduct(
          {
            productId: product.id,
            name: product.name,
            price: product.price,
            cost: product.cost,
            barcode: product.barcode,
          },
          "scan"
        );
        return;
      }
      const newItem: CartItem = {
        productId: product.id,
        name: product.name,
        price: product.price,
        cost: product.cost,
        qty: 1,
        barcode: product.barcode,
        isWeighted: false,
      };
      setScanSessionItems((previous) => [newItem, ...previous]);
      setScanSessionFeedback(`${product.name} — تمت إضافة`);
      setLastScannedBarcode(product.barcode ?? "");
      setQuickAddBarcode(null);
      setScannerKey((key) => key + 1);
      return;
    }

    const updated = categories.map((cat) =>
      cat.id === UNCATEGORIZED_ID
        ? { ...cat, items: [...cat.items, product] }
        : cat
    );
    if (saveToCatalog) onCategoriesChange(updated);

    if (product.isWeighted) {
      setQuickAddBarcode(null);
      openWeightedForProduct(
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          cost: product.cost,
          barcode: product.barcode,
        },
        "cart"
      );
      return;
    }

    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
      isWeighted: false,
    });
    setQuickAddBarcode(null);
  };

  const handleWeightedConfirm = (data: {
    qty: number;
    price: number;
    totalOverride?: number;
  }) => {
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
      const existing = scanSessionItemsRef.current.find(
        (item) => (item.variantId || item.productId) === key
      );
      setScanUndoStack((prev) => [
        ...prev,
        {
          key,
          productId: newItem.productId,
          variantId: newItem.variantId,
          name: newItem.name,
          prevQty: existing?.qty ?? 0,
          prevTotalOverride: existing?.totalOverride,
        },
      ]);

      setScanSessionItems((previous) => {
        const existingItem = previous.find(
          (item) => (item.variantId || item.productId) === key
        );
        const others = previous.filter(
          (item) => (item.variantId || item.productId) !== key
        );
        if (!existingItem) return [newItem, ...others];

        const existingTotal = getCartItemTotal(existingItem);
        const addedTotal = getCartItemTotal(newItem);
        const hasOverride =
          existingItem.totalOverride !== undefined ||
          newItem.totalOverride !== undefined;

        return [
          {
            ...existingItem,
            price: newItem.price,
            qty: roundQty(existingItem.qty + newItem.qty),
            totalOverride: hasOverride
              ? roundMoney(existingTotal + addedTotal)
              : undefined,
          },
          ...others,
        ];
      });
      setScanSessionFeedback(`${newItem.name} — تمت إضافة ${roundQty(newItem.qty)} كغ`);
    } else {
      const key = newItem.variantId || newItem.productId;
      const existing = itemsRef.current.find(
        (i) => (i.variantId || i.productId) === key
      );
      setLastCartUndo({
        productId: newItem.productId,
        variantId: newItem.variantId,
        name: newItem.name,
        prevQty: existing?.qty ?? 0,
        prevTotalOverride: existing?.totalOverride,
      });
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
        if (item.variantId) {
          return {
            ...product,
            variants: product.variants.map((variant) =>
              variant.id === item.variantId ? { ...variant, price: newPrice } : variant
            ),
          };
        }
        return { ...product, price: newPrice };
      }),
    }));
    onCategoriesChange(updated);
  };

  const finalTotal = Math.max(0, total - discount);

  const handleCompleteSale = () => {
    if (items.length === 0) return;
    setPaymentModalOpen(true);
  };

  const handlePaymentConfirm = (payment: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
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

  const scanSessionPanel = useMemo(
    () => (
      <div className="flex h-full min-h-[150px] flex-col" dir="rtl">
        <div className="flex shrink-0 items-center justify-between gap-3 px-3 pb-2 pt-3">
          <div>
            <h2 className="text-xs font-bold text-ivory">المنتجات الممسوحة</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              انقر لزيادة الكمية · اضغط مطولاً لإنقاصها
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {scanUndoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndoScan}
                aria-label="التراجع عن آخر مسح"
                className="rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-[10px] font-bold text-red-200 flex items-center gap-1 active:scale-95 transition-transform"
              >
                <Undo2 size={12} />
                تراجع
              </button>
            )}
            <span
              className="rounded-full border border-gold/20 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold text-gold tabular-nums"
              data-testid="text-scan-session-count"
            >
              {scanSessionItems.length} عنصر
            </span>
          </div>
        </div>

        {lastScannedBarcode && (
          <p
            className="mx-3 mb-1 shrink-0 text-[9px] text-muted-foreground"
            dir="ltr"
            data-testid="text-last-scanned-barcode"
          >
            {lastScannedBarcode}
          </p>
        )}

        {scanSessionItems.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 pb-4 text-center text-muted-foreground">
            <ScanBarcode size={30} className="text-gold/35" />
            <p className="text-xs">امسح باركود منتج لإضافته إلى القائمة</p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
              {scanSessionItems.map((item) => {
                const key = item.variantId || item.productId;
                const step = item.isWeighted ? 0.25 : 1;
                return (
                  <ScannedProductCard
                    key={key}
                    item={item}
                    onIncrease={() => updateScanSessionQty(item, step)}
                    onDecrease={() => updateScanSessionQty(item, -step)}
                    onRemove={() => removeScanSessionItem(item)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {scanSessionFeedback && (
          <p
            role="status"
            className="shrink-0 border-t border-white/[0.06] px-3 py-1.5 text-[10px] text-emerald-300"
            data-testid="status-scan-session-feedback"
          >
            {scanSessionFeedback}
          </p>
        )}
      </div>
    ),
    [
      lastScannedBarcode,
      scanSessionCount,
      scanSessionFeedback,
      scanSessionItems,
      scanUndoStack.length,
      handleUndoScan,
    ]
  );

  const scanSessionAction = (
    <button
      type="button"
      onClick={commitScanSession}
      disabled={scanSessionCount <= 0}
      data-testid="button-commit-scan-session"
      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-gold px-4 text-right text-black transition hover:bg-[#e4c452] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold">الانتقال إلى السلة</span>
        <span className="mt-0.5 block text-[10px] font-medium opacity-75">
          {scanSessionItems.length} عنصر · {scanSessionTotal.toFixed(2)} {settings.currency}
        </span>
      </span>
      <ShoppingBag size={19} className="shrink-0" />
    </button>
  );

  return (
    <div className="flex flex-col h-full pb-16" style={{ direction: "rtl" }}>
      <div
        className={`glass-card-strong border-b border-gold/20 px-4 pt-3 pb-2 relative ${
          isSearchDropdownOpen ? "z-[75]" : ""
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">{settings.storeName}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                preloadAudioBuffers();
                setShowSoundPicker(true);
              }}
              aria-label="اختيار صوت الباركود"
              title="إعدادات صوت الباركود"
              className="p-1.5 rounded-lg bg-gold/10 border border-gold/25 text-gold active:scale-95 transition-transform"
            >
              <Volume2 size={15} />
            </button>
            {itemCount > 0 && (
              <div className="px-2.5 py-1 rounded-lg bg-gold/10 border border-gold/25 flex items-center gap-1.5">
                <ShoppingBag size={12} className="text-gold" />
                <span className="text-sm font-bold text-gold numeric">{itemCount}</span>
              </div>
            )}
            {onOpenProducts && items.length > 0 && (
              <button
                type="button"
                onClick={onOpenProducts}
                aria-label="إضافة منتجات"
                title="فتح صفحة المواد"
                className="px-3 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold flex items-center gap-1 active:scale-95 transition-transform"
              >
                <Plus size={14} />
                إضافة
              </button>
            )}
          </div>
        </div>

        <div
          className={`relative flex items-center rounded-xl border transition-all duration-200 ${
            inlineScannerActive
              ? "border-gold/60 shadow-[0_0_12px_rgba(212,175,55,0.2)] bg-gold/5"
              : "border-gold/20 bg-white/5"
          }`}
        >
          <button
            onClick={() => {
              setInlineScannerActive(true);
              barcodeInputRef.current?.focus();
            }}
            className={`flex items-center justify-center w-10 h-10 rounded-r-xl transition-colors shrink-0 ${
              inlineScannerActive ? "text-gold" : "text-muted-foreground"
            }`}
          >
            <ScanBarcode size={18} strokeWidth={inlineScannerActive ? 2.5 : 1.5} />
          </button>

          <input
            ref={barcodeInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setShowSearchDropdown(true);
            }}
            onKeyDown={handleSearchKeyDown}
            onFocus={() => {
              setInlineScannerActive(true);
              if (searchTerm.trim()) setShowSearchDropdown(true);
            }}
            placeholder="ابحث باسم المادة أو المتغير أو الباركود..."
            className="flex-1 bg-transparent py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            dir="rtl"
          />

          {searchTerm && (
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setShowSearchDropdown(false);
                }}
                aria-label="مسح البحث"
                className="flex items-center justify-center w-8 h-10 text-muted-foreground hover:text-ivory"
              >
                <X size={15} />
              </button>
              <button
                type="button"
                onClick={() => handleBarcode(searchTerm)}
                aria-label="بحث / إضافة بالباركود"
                className="flex items-center justify-center w-10 h-10 rounded-l-xl shrink-0"
              >
                <Search size={16} className="text-gold" />
              </button>
            </div>
          )}
        </div>

        {isSearchDropdownOpen && (
          <div className="absolute right-4 left-4 top-full mt-2 z-[75] max-h-[55vh] overflow-y-auto rounded-2xl border border-gold/35 bg-[#12110d] shadow-2xl">
            {searchSuggestions.length === 0 ? (
              <div className="px-4 py-4 text-center">
                <p className="text-xs text-muted-foreground">
                  لا توجد نتائج مطابقة لـ "{searchTerm}"
                </p>
                <p className="text-[10px] text-gold/60 mt-1">
                  اضغط Enter لإضافته كمنتج/باركود جديد
                </p>
              </div>
            ) : (
              <>
                <div className="sticky top-0 z-10 flex items-center justify-between bg-[#18160f] border-b border-gold/20 px-3 py-2">
                  <span className="text-[10px] font-semibold text-gold">
                    نتائج البحث ({searchSuggestions.length})
                  </span>
                  <span className="text-[9px] text-muted-foreground">
                    اضغط للإضافة
                  </span>
                </div>
                {searchSuggestions.map((candidate) => {
                  const isDisabled =
                    candidate.stock <= 0 && !allowZeroStock;
                  const isLowStock =
                    candidate.stock > 0 &&
                    candidate.stock <= candidate.stockAlert;

                  return (
                    <button
                      key={candidate.key}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleSelectSuggestion(candidate)}
                      className={`w-full px-3 py-2.5 text-right flex items-center justify-between gap-2 border-b border-white/5 last:border-b-0 hover:bg-gold/10 disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                        isDisabled ? "" : "active:bg-gold/15"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-ivory truncate">
                            {candidate.displayName}
                          </span>
                          {candidate.isWeighted && (
                            <span className="shrink-0 rounded bg-gold/15 px-1.5 py-0.5 text-[9px] font-semibold text-gold">
                              ميزان
                            </span>
                          )}
                          {isDisabled ? (
                            <span className="shrink-0 rounded bg-red-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-red-300">
                              نفذ
                            </span>
                          ) : isLowStock ? (
                            <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                              منخفض
                            </span>
                          ) : null}
                        </div>
                        {candidate.barcode && (
                          <p
                            className="text-[10px] text-muted-foreground numeric mt-0.5"
                            dir="ltr"
                          >
                            {candidate.barcode}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-left">
                        <p className="text-xs font-bold text-gold numeric">
                          {candidate.price.toFixed(2)} {settings.currency}
                        </p>
                        <p className="text-[9px] text-muted-foreground numeric mt-0.5">
                          المخزون:{" "}
                          {candidate.isWeighted
                            ? roundQty(candidate.stock)
                            : candidate.stock}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>

      {isSearchDropdownOpen && (
        <div
          className="fixed inset-0 z-[70]"
          onClick={() => setShowSearchDropdown(false)}
        />
      )}

      <div className="hidden" style={{ scrollbarWidth: "none" }}>
        <button
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            !selectedCatId
              ? "gold-gradient text-black"
              : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
          }`}
        >
          الكل
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCatId(cat.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedCatId === cat.id
                ? "gold-gradient text-black"
                : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      <div className="hidden">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">لا توجد منتجات</p>
            {searchTerm && (
              <p className="text-[11px] mt-1 text-gold/50">
                اضغط Enter لإضافة "{searchTerm}" كمنتج جديد
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredProducts.map((product) => {
              const isLowStock =
                product.stock > 0 && product.stock <= product.stockAlert;
              const isOutOfStock = product.stock === 0;
              const disabledByStock = isOutOfStock && !allowZeroStock;
              const profitMargin =
                product.price > 0
                  ? Math.round(
                      ((product.price - product.cost) / product.price) * 100
                    )
                  : 0;

              return (
                <button
                  key={product.id}
                  onClick={() => handleAddProduct(product)}
                  disabled={disabledByStock}
                  className={`relative glass-card rounded-xl p-3 text-right transition-all duration-150 active:scale-95 flex flex-col gap-1 ${
                    disabledByStock
                      ? "opacity-50 cursor-not-allowed border-red-500/20"
                      : isOutOfStock
                        ? "border-amber-500/30 hover:border-gold/40"
                        : "hover:border-gold/40"
                  }`}
                >
                  {isLowStock && (
                    <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  )}
                  {isOutOfStock && (
                    <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-red-500" />
                  )}

                  {product.imageUrl && (
                    <div className="w-full aspect-square rounded-lg overflow-hidden mb-1">
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <p className="text-xs font-semibold text-ivory leading-tight line-clamp-2">
                    {product.name}
                  </p>
                  <p className="text-base font-bold text-gold numeric leading-none">
                    {product.price.toFixed(2)}
                    <span className="text-[9px] font-normal text-gold/70 mr-0.5">
                      {settings.currency}
                    </span>
                  </p>

                  {product.cost > 0 && (
                    <div className="flex items-center gap-1">
                      <TrendingUp size={9} className="text-green-400/70 shrink-0" />
                      <span className="text-[9px] numeric text-muted-foreground">
                        تكلفة: {product.cost.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-0.5">
                    <span
                      className={`text-[9px] numeric font-medium ${
                        isOutOfStock
                          ? "text-red-400"
                          : isLowStock
                            ? "text-amber-400"
                            : "text-muted-foreground"
                      }`}
                    >
                      {isOutOfStock
                        ? "نفذ"
                        : isLowStock
                          ? `⚠ ${product.isWeighted ? roundQty(product.stock) : product.stock}`
                          : `${product.isWeighted ? roundQty(product.stock) : product.stock}`}
                    </span>
                    {profitMargin > 0 && (
                      <span className="text-[9px] numeric text-green-400/80">
                        {profitMargin}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="glass-card-strong flex min-h-0 flex-1 flex-col border-t border-gold/20 px-4 py-3">
        {lastCartUndo && !externalScannerOpen && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-1.5 shrink-0">
            <span className="text-[11px] text-ivory truncate">
              تم مسح: <span className="font-bold text-gold">{lastCartUndo.name}</span>
            </span>
            <button
              type="button"
              onClick={handleUndoCartScan}
              className="shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[10px] font-bold text-red-200 flex items-center gap-1 active:scale-95 transition-transform"
            >
              <Undo2 size={12} />
              تراجع
            </button>
          </div>
        )}

        {items.length > 0 && (
          <div
            className="min-h-0 flex-1 overflow-y-auto mb-3 space-y-1"
            style={{ scrollbarWidth: "thin" }}
          >
            {items.map((item) => (
              <CartItemStrip
                key={item.variantId || item.productId}
                item={item}
                onMakePricePermanent={handleMakePricePermanent}
              />
            ))}
          </div>
        )}

        {items.length === 0 && (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center text-muted-foreground px-4">
            <ShoppingBag size={40} className="mb-3 opacity-30 text-gold/50" />
            <p className="text-sm font-medium text-ivory/80">لا توجد منتجات في الفاتورة</p>
            <p className="mt-1 text-[11px] text-gold/60">
              امسح باركود أو أضف منتجات من صفحة المواد
            </p>
            {onOpenProducts && (
              <button
                type="button"
                onClick={onOpenProducts}
                className="mt-5 px-7 py-3 rounded-xl gold-gradient text-black text-sm font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-transform"
              >
                <Plus size={18} />
                إضافة منتجات
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">خصم:</span>
            <input
              type="number"
              value={discount || ""}
              onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
              className="w-16 bg-white/5 border border-gold/20 rounded-lg px-2 py-1 text-xs text-ivory numeric focus:outline-none focus:border-gold/40"
              dir="ltr"
              placeholder="0"
            />
          </div>
          <div className="text-left">
            <p className="text-[10px] text-muted-foreground">الإجمالي</p>
            <p className="text-xl font-bold text-gold numeric">
              {finalTotal.toFixed(2)}
              <span className="text-xs font-normal mr-1">{settings.currency}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmClearCartOpen(true)}
            disabled={items.length === 0}
            aria-label="حذف الفاتورة"
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 disabled:opacity-30 transition-opacity"
          >
            <Trash2 size={18} />
          </button>
          <button
            onClick={handleCompleteSale}
            disabled={items.length === 0}
            className="flex-1 py-3 px-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity active:scale-[0.98]"
          >
            <ShoppingBag size={18} className="shrink-0" />
            <span>إتمام البيع</span>
            {itemCount > 0 && (
              <span
                className="numeric inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-black/20 text-black text-xs font-extrabold"
                title="عدد المواد في السلة"
              >
                {itemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setQuickAddBarcode(NO_BARCODE_LABEL)}
            aria-label="إضافة منتج بدون باركود"
            title="إضافة منتج بدون باركود"
            className="p-3 rounded-xl bg-gold/10 border border-gold/30 text-gold transition-colors hover:bg-gold/20"
          >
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
          isBarcodeKnown={(barcode) =>
            Boolean(matchFromBarcode(categories, barcode))
          }
          onAddUnknownBarcode={(barcode) => {
            scheduleQuickAdd(barcode);
          }}
          onPlayFeedbackSound={(kind) => {
            if (kind === "new") {
              playMp3Sound(newSoundFile, "new", { vibrate: true });
            }
          }}
          label="مسح منتج"
          continuous
          bottomPanel={scanSessionPanel}
          bottomAction={scanSessionAction}
        />
      )}

      {quickAddBarcode && (
        <div className="relative z-[120]">
          <QuickAddModal
            barcode={quickAddBarcode}
            onSave={handleQuickAddSave}
            onClose={() => {
              setQuickAddBarcode(null);
              if (externalScannerOpen) setScannerKey((key) => key + 1);
            }}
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
          onConfirm={() => {
            clearCart();
            setDiscount(0);
            setLastCartUndo(null);
            setConfirmClearCartOpen(false);
          }}
          onCancel={() => setConfirmClearCartOpen(false)}
        />
      )}

      {showSoundPicker && (
        <SoundPickerModal
          foundFile={foundSoundFile}
          newFile={newSoundFile}
          onSelectFound={chooseFoundSound}
          onSelectNew={chooseNewSound}
          onClose={() => setShowSoundPicker(false)}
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

function SoundPickerModal({
  foundFile,
  newFile,
  onSelectFound,
  onSelectNew,
  onClose,
}: {
  foundFile: string;
  newFile: string;
  onSelectFound: (file: string) => void;
  onSelectNew: (file: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"found" | "new">("found");

  const currentFile = tab === "found" ? foundFile : newFile;
  const handleSelect = tab === "found" ? onSelectFound : onSelectNew;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-start justify-center p-4 pt-8 overflow-y-auto"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up border border-gold/30">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Volume2 size={18} className="text-gold" />
            <div>
              <h3 className="text-base font-bold gold-text">إعدادات صوت الباركود</h3>
              <p className="text-[10px] text-muted-foreground">
                اختر صوتاً للمادة المسجلة وصوتاً آخر للمادة الجديدة
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button
            type="button"
            onClick={() => setTab("found")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              tab === "found"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            المادة المسجلة
          </button>
          <button
            type="button"
            onClick={() => setTab("new")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              tab === "new"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            المادة غير المسجلة
          </button>
        </div>

        <div className="space-y-2 max-h-[52vh] overflow-y-auto">
          {SOUND_FILES.map((sound) => {
            const isSelected = currentFile === sound.file;
            return (
              <div
                key={sound.file}
                className={`rounded-xl border p-2.5 transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? "border-gold bg-gold/10"
                    : "border-white/10 bg-white/[0.03]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelect(sound.file)}
                  className="flex-1 text-right min-w-0"
                >
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-ivory">{sound.label}</p>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-[9px] font-bold text-gold">
                        <Check size={10} /> محدد
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {sound.description}
                  </p>
                  <p className="text-[9px] text-gold/60 numeric mt-0.5" dir="ltr">
                    {sound.file}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelect(sound.file);
                  }}
                  aria-label={`تجربة ${sound.label}`}
                  className="shrink-0 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-[10px] font-bold text-gold hover:bg-gold/20 flex items-center gap-1"
                >
                  <Play size={11} />
                  تجربة
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full mt-4 py-2.5 rounded-xl gold-gradient text-black font-bold text-sm"
        >
          تم
        </button>
      </div>
    </div>
  );
}

function ConfirmClearCartModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-4"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" onClick={onCancel} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up border border-red-500/25">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 border border-red-500/30 text-red-400">
            <Trash2 size={22} />
          </div>
          <div>
            <h3 className="text-base font-bold text-ivory">حذف الفاتورة الحالية</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              هل أنت متأكد من حذف جميع المنتجات من الفاتورة؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-ivory text-xs font-bold hover:bg-white/10 transition"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-500 transition"
          >
            تأكيد الحذف
          </button>
        </div>
      </div>
    </div>
  );
}

function WeightEntryModal({
  productName,
  unitPrice,
  currency,
  onConfirm,
  onClose,
}: {
  productName: string;
  unitPrice: number;
  currency: string;
  onConfirm: (data: { qty: number; price: number; totalOverride?: number }) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"qty" | "total">("total");
  const [priceInput, setPriceInput] = useState(toLatinDigits(String(unitPrice)));
  const [qtyInput, setQtyInput] = useState("");
  const [totalInput, setTotalInput] = useState("");

  const priceNum = parseFloat(cleanDecimal(priceInput)) || 0;
  const qtyNum = parseFloat(cleanDecimal(qtyInput)) || 0;
  const totalNum = parseFloat(cleanDecimal(totalInput)) || 0;

  const switchMode = (nextMode: "qty" | "total") => {
    setMode(nextMode);
    if (nextMode === "qty") {
      if (qtyInput.trim() && priceNum > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput(toLatinDigits((q * priceNum).toFixed(2)));
      } else {
        setTotalInput("");
      }
    } else {
      if (totalInput.trim() && priceNum > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(toLatinDigits(String(roundQty(t / priceNum))));
      } else {
        setQtyInput("");
      }
    }
  };

  const handleQtyChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setQtyInput(cleaned);
    setMode("qty");
    if (cleaned.trim() && priceNum > 0) {
      const q = parseFloat(cleaned) || 0;
      setTotalInput(toLatinDigits((q * priceNum).toFixed(2)));
    } else {
      setTotalInput("");
    }
  };

  const handleTotalChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setTotalInput(cleaned);
    setMode("total");
    if (cleaned.trim() && priceNum > 0) {
      const t = parseFloat(cleaned) || 0;
      setQtyInput(toLatinDigits(String(roundQty(t / priceNum))));
    } else {
      setQtyInput("");
    }
  };

  const handlePriceChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setPriceInput(cleaned);
    const p = parseFloat(cleaned) || 0;
    if (mode === "total") {
      if (totalInput.trim() && p > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(toLatinDigits(String(roundQty(t / p))));
      } else {
        setQtyInput("");
      }
    } else {
      if (qtyInput.trim() && p > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput(toLatinDigits((q * p).toFixed(2)));
      } else {
        setTotalInput("");
      }
    }
  };

  const canSubmit =
    priceNum > 0 && (mode === "qty" ? qtyNum > 0 : totalNum > 0);

  const confirm = () => {
    if (priceNum <= 0) return;

    if (mode === "total") {
      const enteredTotal = Math.max(0, totalNum);
      const computedQty = roundQty(enteredTotal / priceNum);
      if (computedQty <= 0) return;
      onConfirm({
        qty: computedQty,
        price: priceNum,
        totalOverride: roundMoney(enteredTotal),
      });
    } else {
      const enteredQty = roundQty(qtyNum);
      if (enteredQty <= 0) return;
      onConfirm({
        qty: enteredQty,
        price: priceNum,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-4"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-muted-foreground">إضافة مادة بالوزن / ميزان</p>
            <h3 className="text-base font-bold gold-text">{productName}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button
            type="button"
            onClick={() => switchMode("total")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "total"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالسعر الإجمالي
          </button>
          <button
            type="button"
            onClick={() => switchMode("qty")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "qty"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالوزن (كغ)
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              سعر الكيلو ({currency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={priceInput}
              onChange={(e) => handlePriceChange(e.target.value)}
              className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
              dir="ltr"
            />
          </div>

          {mode === "total" ? (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">
                  السعر الإجمالي ({currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={totalInput}
                  onChange={(e) => handleTotalChange(e.target.value)}
                  placeholder="0.00"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">الوزن المحسوب</span>
                <span className="text-base font-bold text-gold numeric">
                  {totalInput.trim() && priceNum > 0
                    ? `${roundQty(totalNum / priceNum)} كغ`
                    : "—"}
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">الوزن (كغ)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => handleQtyChange(e.target.value)}
                  placeholder="0.000"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">السعر الإجمالي</span>
                <span className="text-base font-bold text-gold numeric">
                  {qtyInput.trim() && priceNum > 0
                    ? `${(qtyNum * priceNum).toFixed(2)} ${currency}`
                    : `0.00 ${currency}`}
                </span>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={confirm}
          disabled={!canSubmit}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40"
        >
          إضافة إلى الفاتورة
        </button>
      </div>
    </div>
  );
}

function ScannedProductCard({
  item,
  onIncrease,
  onDecrease,
  onRemove,
}: {
  item: CartItem;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
}) {
  const [feedback, setFeedback] = useState<"increase" | "decrease" | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const key = item.variantId || item.productId;

  useEffect(
    () => () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    },
    []
  );

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const showFeedback = (action: "increase" | "decrease") => {
    setFeedback(action);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedback(null);
    }, 220);
    try {
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(action === "increase" ? 12 : [10, 18, 10]);
      }
    } catch {
      // Visual feedback remains available when vibration is unsupported.
    }
  };

  return (
    <article
      className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-gold/20 bg-gradient-to-br from-[#1a1710] to-[#10100e] p-2 shadow-[0_4px_14px_rgba(0,0,0,0.18)]"
      data-testid={`card-scan-session-${key}`}
    >
      <button
        type="button"
        aria-label={`${item.name}، الكمية ${item.qty}. انقر لزيادة الكمية أو اضغط مطولاً لإنقاصها`}
        title="انقر للزيادة أو اضغط مطولاً للإنقاص"
        data-testid={`button-scan-card-${key}`}
        className={`flex min-h-[72px] w-full items-start justify-between gap-2 rounded-lg p-2 text-right transition duration-150 active:scale-[0.98] ${
          feedback === "increase"
            ? "bg-gold/10 ring-1 ring-gold/50"
            : feedback === "decrease"
              ? "bg-rose-300/10 ring-1 ring-rose-300/40"
              : "hover:bg-white/[0.035]"
        }`}
        style={{ touchAction: "manipulation", userSelect: "none" }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          pointerOriginRef.current = { x: event.clientX, y: event.clientY };
          suppressClickRef.current = false;
          clearLongPress();
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            suppressClickRef.current = true;
            showFeedback("decrease");
            onDecrease();
          }, 450);
        }}
        onPointerMove={(event) => {
          const origin = pointerOriginRef.current;
          if (
            origin &&
            (Math.abs(event.clientX - origin.x) > 12 ||
              Math.abs(event.clientY - origin.y) > 12)
          ) {
            clearLongPress();
          }
        }}
        onPointerUp={() => {
          clearLongPress();
          pointerOriginRef.current = null;
          if (suppressClickRef.current) {
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 0);
          }
        }}
        onPointerCancel={() => {
          clearLongPress();
          pointerOriginRef.current = null;
        }}
        onPointerLeave={() => {
          clearLongPress();
          pointerOriginRef.current = null;
        }}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (suppressClickRef.current) {
            event.preventDefault();
            event.stopPropagation();
            suppressClickRef.current = false;
            return;
          }
          showFeedback("increase");
          onIncrease();
        }}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-ivory">
            {item.name}
          </span>
          <span
            className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-gold tabular-nums"
            dir="ltr"
            data-testid={`text-scan-price-${key}`}
          >
            <span>{item.price.toFixed(2)} DA</span>
            {item.isWeighted && (
              <span
                className="rounded bg-gold/15 px-1.5 py-0.5 text-[9px] text-gold"
                dir="rtl"
              >
                ميزان
              </span>
            )}
          </span>
          <span className="mt-1 block text-[10px] font-semibold text-ivory/80 tabular-nums" dir="ltr">
            {getCartItemTotal(item).toFixed(2)} DA
          </span>
        </span>
        <span
          className="shrink-0 rounded-full border border-gold/35 bg-gold/10 px-2 py-1 text-[11px] font-bold text-gold tabular-nums"
          dir="ltr"
          data-testid={`text-scan-quantity-${key}`}
        >
          {formatQty(item)}
        </span>
      </button>
      <div className="flex items-center justify-between gap-1 border-t border-white/[0.06] pt-1.5">
        <span className="truncate text-[9px] text-muted-foreground">
          {item.isWeighted ? "±0.25 كغ" : "زيادة / ضغط مطوّل للإنقاص"}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onDecrease}
            aria-label={`تقليل كمية ${item.name}`}
            data-testid={`button-scan-decrease-${key}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-ivory transition hover:border-gold/30 hover:text-gold"
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            onClick={onIncrease}
            aria-label={`زيادة كمية ${item.name}`}
            data-testid={`button-scan-increase-${key}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-gold/20 text-gold transition hover:bg-gold/10"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`حذف ${item.name} من قائمة المسح`}
            data-testid={`button-scan-remove-${key}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-rose-400/10 hover:text-rose-300"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}

function PaymentModal({
  total,
  currency,
  onConfirm,
  onClose,
}: {
  total: number;
  currency: string;
  onConfirm: (payment: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    remainingAmount: number;
    debtorName?: string;
    customerPhone?: string;
  }) => void;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<"cash" | "credit">("cash");
  const [paidInput, setPaidInput] = useState("");
  const [debtorName, setDebtorName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [showDebtorSuggestions, setShowDebtorSuggestions] = useState(false);

  const savedDebtorNames = useMemo(() => {
    const names = new Set<string>();
    const branchId = getActiveBranchId();
    const allReceipts = branchId ? getReceipts(branchId) : [];
    for (const receipt of allReceipts) {
      const debtor = receipt.debtorName?.trim();
      if (debtor) names.add(debtor);
      const customer = receipt.customerName?.trim();
      if (customer) names.add(customer);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "ar"));
  }, []);

  const filteredDebtorNames = useMemo(() => {
    const query = debtorName.trim().toLowerCase();
    if (!query) return savedDebtorNames;
    return savedDebtorNames.filter((name) =>
      name.toLowerCase().includes(query)
    );
  }, [savedDebtorNames, debtorName]);

  const paidAmount =
    method === "cash"
      ? total
      : Math.min(Math.max(parseFloat(paidInput) || 0, 0), total);
  const remainingAmount = Math.max(0, total - paidAmount);
  const needsDebtor = remainingAmount > 0;
  const canConfirm = !needsDebtor || debtorName.trim().length >= 2;

  const confirm = () => {
    if (!canConfirm) return;
    onConfirm({
      paymentMethod: method,
      paidAmount,
      remainingAmount,
      debtorName: needsDebtor ? debtorName.trim() : undefined,
      customerPhone: customerPhone.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-6 overflow-y-auto"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-muted-foreground">إتمام البيع</p>
            <h3 className="text-lg font-bold gold-text">اختر طريقة الدفع</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="rounded-xl border border-gold/20 bg-gold/5 p-3 mb-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">الإجمالي</span>
          <span className="text-xl font-bold text-gold numeric">
            {total.toFixed(2)} {currency}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <PaymentMethodButton
            active={method === "cash"}
            icon={Banknote}
            label="نقداً"
            onClick={() => setMethod("cash")}
          />
          <PaymentMethodButton
            active={method === "credit"}
            icon={HandCoins}
            label="دين"
            onClick={() => setMethod("credit")}
          />
        </div>

        {method === "credit" && (
          <div className="mt-4 space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                المبلغ المدفوع (اختياري - اتركه فارغاً للدين الكامل)
              </label>
              <input
                type="number"
                min="0"
                max={total}
                step="0.01"
                value={paidInput}
                onChange={(event) => setPaidInput(event.target.value)}
                placeholder="0.00"
                className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
                dir="ltr"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                اسم الزبون المدين
              </label>
              <div className="relative z-[120]">
                <input
                  type="text"
                  value={debtorName}
                  onChange={(event) => {
                    setDebtorName(event.target.value);
                    setShowDebtorSuggestions(true);
                  }}
                  onFocus={() => setShowDebtorSuggestions(true)}
                  placeholder="اكتب اسم الزبون أو اختر من القائمة"
                  className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 pl-10 text-sm text-ivory focus:outline-none focus:border-gold/50"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDebtorSuggestions((prev) => !prev);
                  }}
                  aria-label="عرض الزبائن المحفوظين"
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-gold hover:text-ivory transition-colors"
                >
                  <ChevronDown
                    size={18}
                    className={`transition-transform ${showDebtorSuggestions ? "rotate-180" : ""}`}
                  />
                </button>

                {showDebtorSuggestions && (
                  <>
                    <div
                      className="fixed inset-0 z-[110]"
                      onClick={() => setShowDebtorSuggestions(false)}
                    />
                    <div className="absolute right-0 left-0 top-full mt-1 z-[120] max-h-44 overflow-y-auto rounded-xl border border-gold/30 bg-[#14130f] shadow-2xl">
                      {filteredDebtorNames.length === 0 ? (
                        <p className="px-3 py-2.5 text-xs text-muted-foreground">
                          لا يوجد زبائن محفوظون سابقاً
                        </p>
                      ) : (
                        filteredDebtorNames.map((name) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => {
                              setDebtorName(name);
                              setShowDebtorSuggestions(false);
                            }}
                            className="w-full px-3 py-2.5 text-right text-xs text-ivory hover:bg-gold/15 border-b border-white/5 last:border-b-0 flex items-center justify-between transition-colors"
                          >
                            <span>{name}</span>
                            <span className="text-[10px] text-gold/70">اختيار</span>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2">
              <span className="text-xs text-muted-foreground">المتبقي على الزبون</span>
              <span className="text-sm font-bold text-red-300 numeric">
                {remainingAmount.toFixed(2)} {currency}
              </span>
            </div>
          </div>
        )}

        <div className="mt-4">
          <label className="text-xs text-muted-foreground mb-1 block">
            هاتف العميل (اختياري)
          </label>
          <input
            type="tel"
            inputMode="tel"
            value={customerPhone}
            onChange={(event) => setCustomerPhone(event.target.value)}
            placeholder="رقم الهاتف"
            className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
            dir="ltr"
            data-testid="input-sale-customer-phone"
          />
        </div>

        <button
          onClick={confirm}
          disabled={!canConfirm}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40"
        >
          تأكيد البيع
        </button>
      </div>
    </div>
  );
}

function PaymentMethodButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof Banknote;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl border px-2 py-3 flex flex-col items-center gap-1 text-xs transition-colors ${
        active
          ? "border-gold bg-gold/15 text-gold"
          : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/30"
      }`}
    >
      <Icon size={18} />
      {label}
    </button>
  );
}
