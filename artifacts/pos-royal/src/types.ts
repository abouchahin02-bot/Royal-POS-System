export interface ProductVariant {
  id: string;
  name: string;
  barcode?: string;
  imageUrl?: string;
  price: number;
  cost: number;
  stock: number;
  stockAlert: number;
  expiryDate?: string;
  isWeighted?: boolean;
  unitsPerBox?: number;
}

export interface Product {
  id: string;
  name: string;
  barcode?: string;
  imageUrl?: string;
  price: number;
  cost: number;
  stock: number;
  stockAlert: number;
  expiryDate?: string;
  isWeighted?: boolean;
  categoryId: string;
  variants: ProductVariant[];
  createdAt: number;
  updatedAt: number;
  unitsPerBox?: number;
}

export interface CatalogCategory {
  id: string;
  name: string;
  icon?: string;
  isFavorite?: boolean;
  items: Product[];
}

export const UNCATEGORIZED_ID = "__uncategorized__";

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
  if (item.totalOverride !== undefined && item.totalOverride !== null) {
    return item.totalOverride;
  }
  return item.price * item.qty;
}

export type PaymentMethod = "cash" | "credit" | "partial";

export interface PaymentHistoryEntry {
  id: string;
  at: number;
  amount: number;
  kind: "partial" | "full";
}

export interface Receipt {
  id: string;
  receiptNumber?: string;
  items: CartItem[];
  total: number;
  profit: number;
  discount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  remainingAmount: number;
  debtorName?: string;
  customerPhone?: string;
  createdAt: number;
  branchId?: string;
  editHistory?: Array<{
    at: number;
    changes: string;
  }>;
  paymentHistory?: PaymentHistoryEntry[];
  updatedAt?: number;
  customerName?: string;
}

export interface Branch {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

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
  createdAt: number;
  branchId: string;
}

export interface AppSettings {
  storeName: string;
  storePhone: string;
  currency: string;
  fontFamily: "cairo" | "tajawal" | "naskh" | "kufi" | "ruqaa";
  fontSize: number;
  productsFontSize?: number;
  buttonsFontSize?: number;
  allowZeroStockSale?: boolean;
  inventoryPassword?: string;
  reportsPassword?: string;
  appTheme?: "green" | "navy" | "maroon" | "black" | "cream";
}

export const FONT_FAMILIES: Record<AppSettings["fontFamily"], string> = {
  cairo: '"Cairo", sans-serif',
  tajawal: '"Tajawal", sans-serif',
  naskh: '"Amiri", serif',
  kufi: '"Reem Kufi", sans-serif',
  ruqaa: '"Aref Ruqaa", serif',
};

export const DEFAULT_SETTINGS: AppSettings = {
  storeName: "Royal POS",
  storePhone: "",
  currency: "د.ج",
  fontFamily: "cairo",
  fontSize: 14,
  productsFontSize: 14,
  buttonsFontSize: 14,
  allowZeroStockSale: false,
  inventoryPassword: "",
  reportsPassword: "",
  appTheme: "green",
};
