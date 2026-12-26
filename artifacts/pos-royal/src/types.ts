export interface ProductVariant {
  id: string;
  name: string;
  price: number;
  cost: number;
  stock: number;
  barcode?: string;
  imageUrl?: string;
  stockAlert?: number;
  expiryDate?: string;
  isWeighted?: boolean;
  unitsPerBox?: number;
}

export interface Product {
  id: string;
  name: string;
  barcode?: string;
  price: number;
  cost: number;
  stock: number;
  stockAlert: number;
  categoryId: string;
  variants: ProductVariant[];
  imageUrl?: string;
  createdAt: number;
  updatedAt: number;
  expiryDate?: string;
  isWeighted?: boolean;
  unitsPerBox?: number;
}

export interface CatalogCategory {
  id: string;
  name: string;
  icon?: string;
  isFavorite?: boolean;
  items: Product[];
}

export interface CartItem {
  productId: string;
  variantId?: string;
  name: string;
  price: number;
  cost: number;
  qty: number;
  barcode?: string;
  isWeighted?: boolean;
  totalOverride?: number;
}

export function getCartItemTotal(item: CartItem): number {
  return typeof item.totalOverride === "number"
    ? item.totalOverride
    : item.price * item.qty;
}

export interface Receipt {
  id: string;
  receiptNumber?: string;
  items: CartItem[];
  subtotal?: number;
  total: number;
  profit: number;
  discount: number;
  storeName?: string;
  storePhone?: string;
  customerName?: string;
  customerPhone?: string;
  paymentMethod?: PaymentMethod;
  paidAmount?: number;
  remainingAmount?: number;
  debtorName?: string;
  notes?: string;
  updatedAt?: number;
  editHistory?: ReceiptEditEntry[];
  paymentHistory?: ReceiptPaymentEntry[];
  createdAt: number;
}

export interface ReceiptEditEntry {
  editedAt: number;
  description: string;
  editor?: string;
}

export interface ReceiptPaymentEntry {
  id: string;
  at: number;
  amount: number;
  kind: "sale" | "partial" | "full" | "edit-adjustment";
}

export type PaymentMethod = "cash" | "credit" | "partial";

export type PrinterPaperWidth = "58mm" | "80mm" | "A4";

export type PrinterConnectionType = "bluetooth" | "network" | "system";

export interface PrinterDevice {
  id: string;
  name: string;
  type: PrinterConnectionType;
  address?: string;
  port?: number;
  serviceUuid?: string;
  characteristicUuid?: string;
  createdAt: number;
}

export interface PrinterSettings {
  name: string;
  paperWidth: PrinterPaperWidth;
  autoPrint: boolean;
  printers: PrinterDevice[];
  defaultPrinterId: string;
}

export interface AppSettings {
  fontFamily: "cairo" | "tajawal" | "naskh" | "kufi" | "ruqaa";
  fontSize: number;
  productsFontSize: number;
  buttonsFontSize: number;
  storeName: string;
  storePhone: string;
  currency: string;
  allowZeroStockSale: boolean;
  inventoryPassword?: string;
  reportsPassword?: string;
  printer: PrinterSettings;
  // ✅ إضافة الثيم
  appTheme?: "green" | "navy" | "maroon" | "black" | "cream";
}

export const FONT_FAMILIES: Record<AppSettings["fontFamily"], string> = {
  cairo: '"Cairo", sans-serif',
  tajawal: '"Tajawal", sans-serif',
  naskh: '"Amiri", serif',
  kufi: '"Reem Kufi", sans-serif',
  ruqaa: '"Aref Ruqaa", serif',
};

export interface Branch {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  fontFamily: "cairo",
  fontSize: 14,
  productsFontSize: 14,
  buttonsFontSize: 14,
  storeName: "Royal POS",
  storePhone: "",
  currency: "ج.م",
  allowZeroStockSale: true,
  inventoryPassword: "",
  reportsPassword: "",
  printer: {
    name: "طابعة الفواتير",
    paperWidth: "58mm",
    autoPrint: false,
    printers: [
      {
        id: "system-default",
        name: "طابعة داخلية A4",
        type: "system",
        createdAt: 0,
      },
    ],
    defaultPrinterId: "system-default",
  },
  // ✅ القيمة الافتراضية للثيم (الأخضر الملكي)
  appTheme: "green",
};

export const UNCATEGORIZED_ID = "uncategorized";
export const UNCATEGORIZED_CATEGORY: CatalogCategory = {
  id: UNCATEGORIZED_ID,
  name: "منتجات غير مصنفة",
  icon: "🆕",
  items: [],
};

export const SEED_CATEGORIES: CatalogCategory[] = [
  { id: "drinks", name: "مشروبات", icon: "🥤", items: [] },
  { id: "food", name: "طعام", icon: "🍔", items: [] },
  { id: "snacks", name: "وجبات خفيفة", icon: "🍫", items: [] },
];

/* ===================== وصل الاستلام ===================== */

export interface StockReceiptItem {
  productId: string;
  variantId?: string;
  name: string;
  isWeighted: boolean;
  units: number;
  boxes: number;
  unitsPerBox: number;
  total: number;
  receiveDate: string;
  expiryDate?: string;
}

export interface StockReceipt {
  id: string;
  receiptNumber: string;
  supplierName?: string;
  invoiceNumber?: string;
  items: StockReceiptItem[];
  totalUnits: number;
  note?: string;
  createdAt: number;
  branchId: string;
}
