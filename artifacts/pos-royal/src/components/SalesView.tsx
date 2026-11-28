import { useState, useRef, useMemo, useCallback } from "react";
import { Search, ScanBarcode, Trash2, ShoppingBag, TrendingUp, Layers, Plus, Package, Banknote, HandCoins, X } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import type { CatalogCategory, Product, CartItem, PaymentMethod } from "../types";
import { UNCATEGORIZED_ID } from "../types";
import { findProductByBarcode } from "../services/localDB";
import QuickAddModal from "./QuickAddModal";
import CartItemStrip from "./CartItemStrip";
import CameraScanner from "./CameraScanner";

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
}

export default function SalesView({
  categories,
  onCategoriesChange,
  onCompleteSale,
  externalScannerOpen = false,
  onExternalScannerClose,
}: SalesViewProps) {
  const { items, addItem, clearCart, total, totalProfit, itemCount } = useCart();
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [quickAddBarcode, setQuickAddBarcode] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [inlineScannerActive, setInlineScannerActive] = useState(false);
  // Product shown in scanner bottom panel
  const [scanPreviewBarcode, setScanPreviewBarcode] = useState<string | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const allProducts = useMemo(() => categories.flatMap((cat) => cat.items), [categories]);

  const filteredProducts = useMemo(() => {
    let prods = selectedCatId
      ? categories.find((c) => c.id === selectedCatId)?.items || []
      : allProducts;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      prods = prods.filter(
        (p) => p.name.toLowerCase().includes(term) || p.barcode?.includes(term)
      );
    }
    return prods;
  }, [categories, selectedCatId, searchTerm, allProducts]);

  const handleBarcode = useCallback(
    (barcode: string) => {
      if (!barcode.trim()) return;
      const found = findProductByBarcode(categories, barcode.trim());
      if (found) {
        addItem({
          productId: found.product.id,
          name: found.product.name,
          price: found.product.price,
          cost: found.product.cost,
          qty: 1,
          barcode: found.product.barcode,
        });
        onExternalScannerClose?.();
      } else {
        setQuickAddBarcode(barcode.trim());
        onExternalScannerClose?.();
      }
      setSearchTerm("");
      setInlineScannerActive(false);
      setScanPreviewBarcode(null);
    },
    [categories, addItem, onExternalScannerClose]
  );

  // Called by scanner on each detection — just updates the preview, doesn't add to cart
  const handleScanPreview = useCallback(
    (barcode: string) => {
      setScanPreviewBarcode(barcode.trim());
    },
    []
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) {
      handleBarcode(searchTerm.trim());
    }
  };

  const handleAddProduct = (product: Product) => {
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      cost: product.cost,
      qty: 1,
      barcode: product.barcode,
    });
  };

  const handleQuickAddSave = (product: Product) => {
    const updated = categories.map((cat) =>
      cat.id === UNCATEGORIZED_ID ? { ...cat, items: [...cat.items, product] } : cat
    );
    onCategoriesChange(updated);
    addItem({ productId: product.id, name: product.name, price: product.price, cost: product.cost, qty: 1, barcode: product.barcode });
    setQuickAddBarcode(null);
  };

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
  };

  const finalTotal = Math.max(0, total - discount);

  // Build the bottom panel for the sales scanner
  const scanPreviewPanel = useMemo(() => {
    if (!externalScannerOpen) return undefined;

    const found = scanPreviewBarcode ? findProductByBarcode(categories, scanPreviewBarcode) : null;
    const product = found?.product ?? null;

    return (
      <div className="flex flex-col h-full" style={{ direction: "rtl" }}>
        <div className="px-4 pt-3 pb-1">
          <p className="text-[11px] text-muted-foreground mb-1">المنتج الممسوح</p>
        </div>

        {!scanPreviewBarcode ? (
          /* waiting state */
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground px-6">
            <ScanBarcode size={36} className="text-gold/30" />
            <p className="text-sm text-center">وجّه الكاميرا فوق نحو الباركود</p>
          </div>
        ) : product ? (
          /* product found */
          <div className="flex-1 flex flex-col px-4 pb-4">
            <div className="glass-card rounded-2xl p-4 flex gap-4 mb-3">
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-16 h-16 rounded-xl object-cover border border-gold/20 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-gold/10 border border-gold/20 flex items-center justify-center shrink-0">
                  <Package size={24} className="text-gold/40" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-ivory mb-0.5">{product.name}</p>
                {scanPreviewBarcode && (
                  <p className="text-[10px] numeric text-muted-foreground mb-1" dir="ltr">{scanPreviewBarcode}</p>
                )}
                <p className="text-xl font-bold text-gold numeric">
                  {product.price.toFixed(2)}
                  <span className="text-xs font-normal mr-1">{settings.currency}</span>
                </p>
                {product.stock <= product.stockAlert && product.stock > 0 && (
                  <p className="text-[10px] text-amber-400 mt-1">⚠ مخزون منخفض ({product.stock})</p>
                )}
                {product.stock === 0 && (
                  <p className="text-[10px] text-red-400 mt-1">✕ نفذ المخزون</p>
                )}
              </div>
            </div>

            {/* Add to cart button */}
            <button
              onClick={() => { handleAddProduct(product); onExternalScannerClose?.(); setScanPreviewBarcode(null); }}
              disabled={product.stock === 0}
              className="w-full py-3.5 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-all"
            >
              <Plus size={18} />
              إضافة للسلة
            </button>

            {/* Scan again */}
            <button
              onClick={() => setScanPreviewBarcode(null)}
              className="w-full mt-2 py-2 text-xs text-muted-foreground hover:text-gold transition-colors"
            >
              مسح منتج آخر
            </button>
          </div>
        ) : (
          /* barcode not found */
          <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 pb-4">
            <div className="w-14 h-14 rounded-2xl bg-white/5 border border-gold/20 flex items-center justify-center">
              <ScanBarcode size={24} className="text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="text-sm text-ivory font-medium mb-0.5">باركود غير معروف</p>
              <p className="text-[11px] numeric text-muted-foreground" dir="ltr">{scanPreviewBarcode}</p>
            </div>
            <button
              onClick={() => { onExternalScannerClose?.(); setQuickAddBarcode(scanPreviewBarcode); setScanPreviewBarcode(null); }}
              className="px-5 py-2.5 rounded-xl gold-gradient text-black text-sm font-bold w-full"
            >
              إضافة كمنتج جديد
            </button>
            <button
              onClick={() => setScanPreviewBarcode(null)}
              className="text-xs text-muted-foreground hover:text-gold transition-colors"
            >
              مسح مرة أخرى
            </button>
          </div>
        )}

        {/* Manual entry row */}
        <div className="px-4 pb-3 border-t border-gold/10 pt-2 shrink-0">
          <p className="text-[9px] text-muted-foreground mb-1.5">أو أدخل الباركود يدوياً</p>
          <ManualBarcodeRow onSubmit={(code) => { handleBarcode(code); }} />
        </div>
      </div>
    );
  }, [externalScannerOpen, scanPreviewBarcode, categories, settings.currency, handleAddProduct, handleBarcode, onExternalScannerClose]);

  return (
    <div className="flex flex-col h-full pb-16" style={{ direction: "rtl" }}>

      {/* ── Top Bar ── */}
      <div className="glass-card-strong border-b border-gold/20 px-4 pt-3 pb-2">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">{settings.storeName}</h1>
          {itemCount > 0 && (
            <div className="px-2.5 py-1 rounded-lg bg-gold/10 border border-gold/25 flex items-center gap-1.5">
              <ShoppingBag size={12} className="text-gold" />
              <span className="text-sm font-bold text-gold numeric">{itemCount}</span>
            </div>
          )}
        </div>

        {/* Search / Barcode row */}
        <div
          className={`relative flex items-center rounded-xl border transition-all duration-200 ${
            inlineScannerActive
              ? "border-gold/60 shadow-[0_0_12px_rgba(212,175,55,0.2)] bg-gold/5"
              : "border-gold/20 bg-white/5"
          }`}
        >
          <button
            onClick={() => { setInlineScannerActive(true); barcodeInputRef.current?.focus(); }}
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
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            onFocus={() => setInlineScannerActive(true)}
            onBlur={() => { if (!searchTerm) setInlineScannerActive(false); }}
            placeholder="بحث أو اكتب باركود + Enter..."
            className="flex-1 bg-transparent py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none"
            dir="rtl"
          />

          {searchTerm && (
            <button onClick={() => handleBarcode(searchTerm)} className="flex items-center justify-center w-10 h-10 rounded-l-xl shrink-0">
              <Search size={16} className="text-gold" />
            </button>
          )}
        </div>
      </div>

      {/* ── Category Pills ── */}
      <div className="flex gap-2 px-4 py-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        <button
          onClick={() => setSelectedCatId(null)}
          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            !selectedCatId ? "gold-gradient text-black" : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
          }`}
        >
          الكل
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCatId(cat.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedCatId === cat.id ? "gold-gradient text-black" : "bg-white/5 text-muted-foreground border border-white/10 hover:border-gold/30"
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {/* ── Product Grid ── */}
      <div className="flex-1 overflow-y-auto px-4 py-2">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <Layers size={32} className="mb-2 opacity-30" />
            <p className="text-sm">لا توجد منتجات</p>
            {searchTerm && (
              <p className="text-[11px] mt-1 text-gold/50">اضغط Enter لإضافة "{searchTerm}" كمنتج جديد</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredProducts.map((product) => {
              const isLowStock = product.stock > 0 && product.stock <= product.stockAlert;
              const isOutOfStock = product.stock === 0;
              const profitMargin = product.price > 0 ? Math.round(((product.price - product.cost) / product.price) * 100) : 0;

              return (
                <button
                  key={product.id}
                  onClick={() => handleAddProduct(product)}
                  disabled={isOutOfStock}
                  className={`relative glass-card rounded-xl p-3 text-right transition-all duration-150 active:scale-95 flex flex-col gap-1 ${
                    isOutOfStock ? "opacity-50 cursor-not-allowed border-red-500/20" : "hover:border-gold/40"
                  }`}
                >
                  {isLowStock && <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />}
                  {isOutOfStock && <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-red-500" />}

                  {product.imageUrl && (
                    <div className="w-full aspect-square rounded-lg overflow-hidden mb-1">
                      <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                    </div>
                  )}

                  <p className="text-xs font-semibold text-ivory leading-tight line-clamp-2">{product.name}</p>
                  <p className="text-base font-bold text-gold numeric leading-none">
                    {product.price.toFixed(2)}
                    <span className="text-[9px] font-normal text-gold/70 mr-0.5">{settings.currency}</span>
                  </p>

                  {product.cost > 0 && (
                    <div className="flex items-center gap-1">
                      <TrendingUp size={9} className="text-green-400/70 shrink-0" />
                      <span className="text-[9px] numeric text-muted-foreground">تكلفة: {product.cost.toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-0.5">
                    <span className={`text-[9px] numeric font-medium ${isOutOfStock ? "text-red-400" : isLowStock ? "text-amber-400" : "text-muted-foreground"}`}>
                      {isOutOfStock ? "نفذ" : isLowStock ? `⚠ ${product.stock}` : `${product.stock}`}
                    </span>
                    {profitMargin > 0 && <span className="text-[9px] numeric text-green-400/80">{profitMargin}%</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Cart & Checkout ── */}
      <div className="glass-card-strong border-t border-gold/20 px-4 py-3">
        {items.length > 0 && (
          <div className="max-h-36 overflow-y-auto mb-3 space-y-1" style={{ scrollbarWidth: "thin" }}>
            {items.map((item) => (
              <CartItemStrip key={item.variantId || item.productId} item={item} />
            ))}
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
            onClick={() => { clearCart(); setDiscount(0); }}
            disabled={items.length === 0}
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 disabled:opacity-30 transition-opacity"
          >
            <Trash2 size={18} />
          </button>
          <button
            onClick={handleCompleteSale}
            disabled={items.length === 0}
            className="flex-1 py-3 rounded-xl gold-gradient text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity active:scale-[0.98]"
          >
            <ShoppingBag size={18} />
            إتمام البيع
          </button>
        </div>
      </div>

      {/* ── Camera Scanner with split layout ── */}
      {externalScannerOpen && (
        <CameraScanner
          onDetected={handleBarcode}
          onClose={() => { onExternalScannerClose?.(); setScanPreviewBarcode(null); }}
          onPreview={handleScanPreview}
          isBarcodeKnown={(barcode) => Boolean(findProductByBarcode(categories, barcode))}
          onAddUnknownBarcode={(barcode) => {
            onExternalScannerClose?.();
            setScanPreviewBarcode(null);
            setQuickAddBarcode(barcode);
          }}
          label="مسح منتج"
          bottomPanel={scanPreviewPanel}
        />
      )}

      {quickAddBarcode && (
        <QuickAddModal
          barcode={quickAddBarcode}
          onSave={handleQuickAddSave}
          onClose={() => setQuickAddBarcode(null)}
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
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paidInput, setPaidInput] = useState("");
  const [debtorName, setDebtorName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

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
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-muted-foreground">إتمام البيع</p>
            <h3 className="text-lg font-bold gold-text">اختر طريقة الدفع</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
            <X size={18} />
          </button>
        </div>

        <div className="rounded-xl border border-gold/20 bg-gold/5 p-3 mb-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">الإجمالي</span>
          <span className="text-xl font-bold text-gold numeric">{total.toFixed(2)} {currency}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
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
          <PaymentMethodButton
            active={method === "partial"}
            icon={Banknote}
            label="دفع جزئي"
            onClick={() => setMethod("partial")}
          />
        </div>

        <div className="mt-4">
          <label className="text-xs text-muted-foreground mb-1 block">هاتف العميل (اختياري)</label>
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

        {method !== "cash" && (
          <div className="mt-4 space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">المبلغ المدفوع</label>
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
              <label className="text-xs text-muted-foreground mb-1 block">اسم الزبون المدين</label>
              <input
                type="text"
                value={debtorName}
                onChange={(event) => setDebtorName(event.target.value)}
                placeholder="اكتب اسم الزبون"
                className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-3 text-sm text-ivory focus:outline-none focus:border-gold/50"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2">
              <span className="text-xs text-muted-foreground">المتبقي على الزبون</span>
              <span className="text-sm font-bold text-red-300 numeric">{remainingAmount.toFixed(2)} {currency}</span>
            </div>
          </div>
        )}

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

function ManualBarcodeRow({ onSubmit }: { onSubmit: (code: string) => void }) {
  const [val, setVal] = useState("");
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && val.trim()) { onSubmit(val.trim()); setVal(""); } }}
        placeholder="الباركود..."
        className="flex-1 bg-white/5 border border-gold/20 rounded-lg px-2.5 py-1.5 text-xs text-ivory numeric focus:outline-none focus:border-gold/50"
        dir="ltr"
      />
      <button
        onClick={() => { if (val.trim()) { onSubmit(val.trim()); setVal(""); } }}
        disabled={!val.trim()}
        className="px-3 py-1.5 rounded-lg gold-gradient text-black text-xs font-bold disabled:opacity-40"
      >
        إضافة
      </button>
    </div>
  );
}
